import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import { pipeline, Readable } from 'node:stream';
import zlib from 'node:zlib';

/*
 * Fetching user-supplied URLs without SSRF (security audit L-1).
 *
 * Checking a host name's DNS answers and then calling fetch() resolves the name twice, so a rebinding DNS
 * server can answer "public" to the check and "private" to the connection. pinnedFetch connects with a
 * `lookup` hook instead: the address check runs on exactly the address the socket connects to.
 * It returns a standard Response (redirects are not followed; callers check each hop).
 */

function ipv6Groups(raw: string): number[] | null {
  let ip = raw;
  const dotted = ip.match(/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (dotted) {
    const [a, b, c, d] = dotted.slice(1).map(Number);
    if ([a, b, c, d].some((n) => n > 255)) return null;
    ip = ip.slice(0, -dotted[0].length) + `${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const parts = ip.split('::');
  if (parts.length > 2) return null;
  const head = parts[0] ? parts[0].split(':') : [];
  const tail = parts.length === 2 ? (parts[1] ? parts[1].split(':') : []) : [];
  const fill = parts.length === 2 ? 8 - head.length - tail.length : 0;
  if (fill < 0 || (parts.length === 1 && head.length !== 8)) return null;
  const groups = [...head, ...Array(fill).fill('0'), ...tail].map((part) => (/^[0-9a-f]{1,4}$/i.test(part) ? parseInt(part, 16) : NaN));
  return groups.length === 8 && groups.every(Number.isFinite) ? groups : null;
}

const embeddedV4 = (hi: number, lo: number) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;

/** True for loopback, private, link-local, CGNAT, benchmark, multicast and other non-public addresses. */
export function isPrivateAddress(address: string): boolean {
  let ip = address.replace(/^\[|\]$/g, '').toLowerCase();
  const zone = ip.indexOf('%');
  if (zone >= 0) ip = ip.slice(0, zone);
  if (isIP(ip) === 4) {
    const [a, b, c] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) || // CGNAT 100.64/10
      (a === 169 && b === 254) || // link-local, cloud metadata
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0 && c === 0) || // IETF protocol assignments
      (a === 198 && (b === 18 || b === 19)); // benchmarking 198.18/15
  }
  if (isIP(ip) !== 6) return true; // not an address: refuse
  const g = ipv6Groups(ip);
  if (!g) return true;
  if (g.slice(0, 7).every((x) => x === 0) && g[7] <= 1) return true; // :: and ::1
  if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0)) return isPrivateAddress(embeddedV4(g[6], g[7])); // IPv4-mapped / -compatible
  if (g[0] === 0x64 && g[1] === 0xff9b) return g[2] !== 0 || isPrivateAddress(embeddedV4(g[6], g[7])); // NAT64 (local-use /48 refused)
  if (g[0] === 0x2002) return isPrivateAddress(embeddedV4(g[1], g[2])); // 6to4
  if (g[0] === 0x2001 && (g[1] === 0 || g[1] === 0xdb8)) return true; // Teredo, documentation
  return (g[0] & 0xfe00) === 0xfc00 || // unique local fc00::/7
    (g[0] & 0xffc0) === 0xfe80 || // link-local
    (g[0] & 0xffc0) === 0xfec0 || // site-local (deprecated)
    (g[0] & 0xff00) === 0xff00; // multicast
}

/** dns.lookup that refuses names resolving to any non-public address. Used as the socket's lookup. */
export function guardedLookup(hostname: string, options: any, callback: any) {
  if (typeof options === 'function') {
    callback = options;
    options = {};
  }
  const opts = typeof options === 'number' ? { family: options } : options || {};
  dnsLookup(hostname, { ...opts, all: true }, (error, addresses: LookupAddress[]) => {
    if (error) return callback(error);
    if (!addresses.length || addresses.some((entry) => isPrivateAddress(entry.address))) {
      const refused = new Error('Not a public URL.') as NodeJS.ErrnoException;
      refused.code = 'EPRIVATEADDR';
      return callback(refused);
    }
    if (opts.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
}

/** Throws unless the URL is http(s) without credentials and not a literal private address. */
export function assertFetchableUrl(raw: string | URL) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('Not a public URL.');
  }
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Not a public URL.');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) throw new Error('Not a public URL.');
  // A literal IP skips DNS, so it is checked here; names are checked when the socket connects.
  if (isIP(host) && isPrivateAddress(host)) throw new Error('Not a public URL.');
  return url;
}

/** GET a public URL. Every connection's address is checked; redirects are returned, not followed. */
export function pinnedFetch(raw: string | URL, init: { headers?: Record<string, string>; signal?: AbortSignal } = {}): Promise<Response> {
  let url: URL;
  try {
    url = assertFetchableUrl(raw);
  } catch (error) {
    return Promise.reject(error);
  }
  const client = url.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const request = client.request(
      url,
      {
        method: 'GET',
        agent: false,
        lookup: guardedLookup as any,
        signal: init.signal,
        headers: { 'accept-encoding': 'gzip, deflate, br', ...(init.headers || {}) },
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status < 200 || status > 599) {
          res.resume();
          return reject(new Error(`Unexpected response status ${status}.`));
        }
        const headers = new Headers();
        for (const [key, value] of Object.entries(res.headers)) {
          if (value == null) continue;
          for (const item of Array.isArray(value) ? value : [value]) headers.append(key, String(item));
        }
        if ([204, 205, 304].includes(status)) {
          res.resume();
          return resolve(Object.defineProperty(new Response(null, { status, headers }), 'url', { value: url.href }));
        }
        // fetch() decodes compressed bodies; do the same.
        const encoding = String(res.headers['content-encoding'] || '').toLowerCase().trim();
        const decoder =
          encoding === 'gzip' || encoding === 'x-gzip' ? zlib.createGunzip()
            : encoding === 'deflate' ? zlib.createInflate()
              : encoding === 'br' ? zlib.createBrotliDecompress()
                : null;
        let body: Readable = res;
        if (decoder) {
          body = pipeline(res, decoder, () => {}) as unknown as Readable;
          headers.delete('content-encoding');
          headers.delete('content-length');
        }
        const response = new Response(Readable.toWeb(body) as ReadableStream, { status, headers });
        resolve(Object.defineProperty(response, 'url', { value: url.href }));
      },
    );
    request.on('error', reject);
    request.end();
  });
}
