'use client';

import { userMessage } from '@/lib/userError';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';
import { AiOrb3D, tiltHandlers } from '@/components/ai/AiScene';
import { AiCreditsBadge, AiCreditsCard, readAiResponse, useAiCredits } from '@/components/ai/AiCredits';
import { autofillUploads, isListingPdf, LISTING_ATTACHMENTS_MB, LISTING_PDF_MB, MIB } from '@/lib/listingBrochure';
import { autofillProfileContext } from '@/lib/profileAutofill';
import './profiles.css';

/* "Fill Profile with AI" / "Create Listing with AI" — React port of UI_Changes/emirate8-page-updates/js/ai-autofill.js.
 * New-feature banner first; the CTA reveals a chat-style resource composer (documents, links, pasted text — no
 * conversation), then processing steps and a result summary. Unlike the demo, resources are really processed by
 * /api/profile-autofill or /api/listing-autofill. The page adapter (`onApply`) writes values into ITS form and
 * returns what it did, so the summary reports real counts. Styles: ./profiles.css (ai.css + ai-autofill.css). */

export type AiContext = 'listing' | 'broker-profile' | 'agency-profile' | 'developer-portfolio';
export type AiSummary = { filled: number; missing: number; kept?: number; errors?: number; review?: number };
/** `other`: found on the page outside the listing itself (similar listings, articles, area photos). */
export type AiFoundPhotos = { files: File[]; links: { url: string; source: string; other?: boolean }[] };
type Candidates = Record<string, { value: unknown; sources: string[] }[]>;
type Props = {
  context: AiContext;
  /** Current form values, sent only so the model can avoid duplicate suggestions. */
  current: Record<string, any>;
  /** `photos`: image files the user attached and photos found on the linked pages, for the page to offer. */
  onApply: (suggestions: Record<string, any>, selected: string[], candidates: Candidates, photos: AiFoundPhotos) => AiSummary | Promise<AiSummary>;
  onReview?: () => void;
  onUndo?: () => void;
  onManual?: () => void;
  listingReview?: { filled: number; edited: number; missing: number; review: number };
  chatReply?: ReactNode;
  id?: string;
  /** Start with the resource panel open (e.g. arriving via #autofill). */
  defaultOpen?: boolean;
  /** Full-height assistant panel (listing editor): header, scrolling thread, composer pinned to the bottom. */
  sidebar?: boolean;
  onClose?: () => void;
};

const DEVELOPER_COPY = {
  heading: 'Complete Your Developer Profile Faster with AI',
  desc: 'Upload your company profile or project brochures, paste company information, or add links to your website and social pages. Our AI-assisted workflow helps extract available details and fill your developer profile form.',
  cta: 'Fill Profile with AI',
  panel: 'Fill Developer Profile with AI',
  support: 'Add your company information, documents, or links to automatically populate your developer profile form.',
  ph: 'Paste company information, e.g. “Established in 2005. 40+ projects delivered across Dubai Hills Estate and Business Bay. Apartments, villas and master communities.”',
  action: 'Process & Autofill Profile',
  upload: 'Upload company profile',
  typeHint: 'PDF, TXT, JPG or PNG — company profile, brochures, fact sheets',
  linkHint: 'Your company website or public developer page',
  steps: ['Reading uploaded documents', 'Checking links', 'Extracting company details', 'Matching extracted values to form fields'],
  noun: 'profile',
  thing: 'company',
};
const COPY = {
  listing: {
    heading: 'Create Property Listings Faster with AI',
    desc: 'Upload property documents, paste listing information, or provide relevant links. Our AI-assisted workflow helps extract available details and automatically fill your property listing form.',
    cta: 'Create Listing with AI',
    panel: 'Create Listing with AI',
    support: 'Add your property information, documents, or links to automatically populate your listing form.',
    ph: 'Paste property information, e.g. “2-bedroom apartment at Marina Gate 2, Dubai Marina. Size 1,245 sqft. Asking price AED 3,150,000.”',
    action: 'Process & Autofill Listing',
    upload: 'Upload documents',
    typeHint: 'PDF, TXT, JPG, PNG or WebP — brochures, floor plans, title deeds, photos',
    linkHint: 'Listing page, website or shared document',
    steps: ['Reading uploaded documents', 'Fetching supported information', 'Extracting property details', 'Matching extracted values to form fields'],
    noun: 'listing',
    thing: 'property',
  },
  'broker-profile': {
    heading: 'Complete Your Profile Faster with AI',
    desc: 'Upload your CV or professional documents, paste your profile information, or add links to your website and social profiles. Our AI-assisted workflow helps extract available details and fill your profile form.',
    cta: 'Fill Profile with AI',
    panel: 'Fill Profile with AI',
    support: 'Add your professional information, documents, or links to automatically populate your profile form.',
    ph: 'Paste profile information, e.g. “Senior Real Estate Consultant, 9 years in Dubai Marina and Business Bay. BRN 48213. Speaks English and Arabic.”',
    action: 'Process & Autofill Profile',
    upload: 'Upload CV',
    typeHint: 'PDF, TXT, JPG or PNG — CV, certificates, business card',
    linkHint: 'Your website, agency team page or public profile',
    steps: ['Reading uploaded documents', 'Checking links', 'Extracting profile details', 'Matching extracted values to form fields'],
    noun: 'profile',
    thing: 'profile',
  },
  'agency-profile': {
    heading: 'Complete Your Agency Profile Faster with AI',
    desc: 'Upload your company profile or documents, paste agency information, or add links to your website and social pages. Our AI-assisted workflow helps extract available details and fill your agency profile form.',
    cta: 'Fill Profile with AI',
    panel: 'Fill Agency Profile with AI',
    support: 'Add your agency information, documents, or links to automatically populate your agency profile form.',
    ph: 'Paste agency information, e.g. “Founded in 2014. ORN 30418. Sales, off-plan and leasing teams covering Palm Jumeirah and Dubai Marina.”',
    action: 'Process & Autofill Profile',
    upload: 'Upload company profile',
    typeHint: 'PDF, TXT, JPG or PNG — company profile, licences, brochures',
    linkHint: 'Your agency website or public company page',
    steps: ['Reading uploaded documents', 'Checking links', 'Extracting profile details', 'Matching extracted values to form fields'],
    noun: 'profile',
    thing: 'agency',
  },
  // Developers use the same portfolio builder as agencies, with developer wording.
  'developer-portfolio': DEVELOPER_COPY,
};
const TYPES: Record<string, string> = { pdf: 'PDF', txt: 'Text', jpg: 'Image', jpeg: 'Image', png: 'Image', webp: 'Image' };
const TYPE_ICON: Record<string, string> = { PDF: 'file-earmark-pdf', Text: 'file-earmark-text', Image: 'file-earmark-image' };
const MAX_ITEMS = 12, MAX_LINKS = 5, MAX_TEXT = 60000;

type Res = { id: string; kind: 'file' | 'link'; name: string; size?: number; type?: string; file?: File; url?: string; state: 'ready' | 'error' | 'processing' | 'read' | 'used' | 'notread'; msg?: string };
type StepState = 'wait' | 'run' | 'ok' | 'warn' | 'err' | 'skip';
const STATE: Record<Res['state'], [string, string, string]> = {
  ready: ['aif-st--ready', 'check2', 'Ready'],
  error: ['aif-st--error', 'x-octagon', 'Error'],
  read: ['aif-st--ok', 'check2-circle', 'Read'],
  used: ['aif-st--ok', 'check2-circle', 'Added'],
  notread: ['aif-st--error', 'x-octagon', 'Not read'],
  processing: ['aif-st--busy', 'arrow-repeat', 'Processing'],
};
const STEP_ICON: Record<StepState, string> = { wait: 'circle', run: 'arrow-repeat', ok: 'check-circle-fill', warn: 'exclamation-triangle-fill', err: 'x-octagon-fill', skip: 'dash-circle' };
const STEP_LABEL: Record<StepState, string> = { wait: 'Waiting', run: 'In progress', ok: 'Done', warn: 'Partly done', err: 'Failed', skip: 'Nothing to do' };
const fmtSize = (b: number) => (b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
let n = 0;
const uid = () => 'res' + ++n + Date.now().toString(36);
const URL_RX = /\bhttps?:\/\/[^\s<>"')]+|\bwww\.[^\s<>"')]+/gi;

function collectCandidates(sources: { label: string; suggestions: Record<string, unknown> }[]) {
  const cmp = (v: unknown) =>
    Array.isArray(v) ? v.map((x: any) => (x && typeof x === 'object' ? `${x.label || ''}:${x.value || ''}` : String(x)).trim().toLowerCase()).sort().join('|') : v && typeof v === 'object' ? JSON.stringify(v) : String(v ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  const out: Candidates = {};
  for (const s of sources)
    for (const [k, v] of Object.entries(s.suggestions || {})) {
      out[k] ||= [];
      const hit = out[k].find((c) => cmp(c.value) === cmp(v));
      if (hit) hit.sources.push(s.label);
      else out[k].push({ value: v, sources: [s.label] });
    }
  return out;
}

/** The glowing "working" card: a light travels round the border only (Star Border), the label shimmers (Shiny Text). */
function ThinkingCard({ label, detail, live = false }: { label: ReactNode; detail?: string; live?: boolean }) {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="aif-think__card">
      <span className="aif-think__ring" aria-hidden="true" />
      <span className="aif-think__text" {...(live ? { role: 'status', 'aria-live': 'polite' as const, 'aria-atomic': true } : {})}>
        <span key={String(label)} className="aif-think__label"><span className="aif-shiny">{label}</span></span>
        {detail && <small key={detail} className="aif-think__detail">{detail}</small>}
      </span>
      <span className="aif-think__time" aria-hidden="true">{secs}s</span>
    </div>
  );
}

/** An assistant message in the listing sidebar. `loading` shows the thinking card; `label`/`title` give it a heading. */
export function AiChatMessage({ loading = false, label, title, tone, children }: { loading?: boolean; label?: string; title?: ReactNode; tone?: 'error'; children?: ReactNode }) {
  if (loading) return <ThinkingCard label={children} />;
  return (
    <div className={'aif-msg' + (tone === 'error' ? ' aif-msg--error' : '')}>
      {label && <span className="aif-msg__label">{label}</span>}
      {title && <strong className="aif-msg__title">{title}</strong>}
      {children && <div className="aif-msg__body">{children}</div>}
    </div>
  );
}

/** Listing assistant "thinking" state: a glowing card with the live step (shiny text), elapsed time, a compact
 * step checklist and progress. Patterns: Fabric / ClickUp loading states (Mobbin); Shiny Text + Star Border
 * (React Bits), re-done in plain CSS so no dependency is added. */
function AiThinking({ steps, labels, onCancel }: { steps: [StepState, string][]; labels: string[]; onCancel: () => void }) {
  const active = steps.findIndex(([s]) => s === 'run');
  const settled = steps.filter(([s]) => s !== 'wait' && s !== 'run').length;
  const pct = Math.min(96, Math.round(((settled + (active >= 0 ? 0.5 : 0)) / steps.length) * 100));
  const label = active >= 0 ? labels[active] : 'Processing your resources';
  const detail = active >= 0 ? steps[active][1] : '';
  return (
    <div className="aif-think">
      <ThinkingCard label={label + '…'} detail={detail} live />
      <ol className="aif-think__steps" aria-label="Progress">
        {steps.map(([s], i) => (
          <li key={i} className={'aif-think__step is-' + s}>
            <span className="aif-think__dot" aria-hidden="true">{s === 'ok' || s === 'warn' ? <Icon name="check-lg" /> : s === 'skip' ? <Icon name="dash" /> : null}</span>
            <span>{labels[i]}<span className="sr-only"> — {STEP_LABEL[s]}</span></span>
          </li>
        ))}
      </ol>
      <div className="aif-think__foot">
        <span className="aif-think__bar" aria-hidden="true"><i style={{ width: pct + '%' }} /></span>
        <span className="aif-think__count">Step {Math.min(steps.length, (active >= 0 ? active : settled) + 1)} of {steps.length}</span>
        <button type="button" className="aif-think__cancel" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

export function AiAutofill({ context, current, onApply, onReview, onUndo, onManual, listingReview, chatReply, id = 'ai-autofill', defaultOpen = false, sidebar = false, onClose }: Props) {
  const C = COPY[context];
  const totalLimitMB = context === 'listing' ? LISTING_ATTACHMENTS_MB : 22;
  const { out: noCredits } = useAiCredits();
  const [bannerOpen, setOpen] = useState(defaultOpen);
  const open = sidebar || bannerOpen;
  const [entering, setEntering] = useState(false);
  const [res, setRes] = useState<Res[]>([]);
  const [text, setText] = useState('');
  const [menu, setMenu] = useState(false);
  const [urlOpen, setUrlOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [err, setErr] = useState('');
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [steps, setSteps] = useState<[StepState, string][] | null>(null);
  const [result, setResult] = useState<null | { ok: true; sum: AiSummary; notes: number } | { ok: false; message: string }>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const fileIn = useRef<HTMLInputElement>(null);
  const urlIn = useRef<HTMLInputElement>(null);
  const plusWrap = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => () => {
    request.current?.abort();
    timers.current.forEach(clearTimeout);
  }, []);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => !plusWrap.current?.contains(e.target as Node) && setMenu(false);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [menu]);
  /* auto-grow the textarea (76–240px) */
  useEffect(() => {
    const t = ta.current;
    if (!t) return;
    t.style.height = 'auto';
    t.style.height = Math.min(Math.max(t.scrollHeight, 76), 240) + 'px';
  }, [text, open]);
  /* keep the newest message in view in the sidebar thread */
  useEffect(() => {
    const thread = threadRef.current;
    if (sidebar && thread && (busy || result)) thread.scrollTop = thread.scrollHeight;
  }, [sidebar, busy, steps, result]);

  const reduce = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const toggle = (on: boolean) => {
    setOpen(on);
    if (on) {
      setEntering(!reduce());
      setTimeout(() => {
        ta.current?.focus();
        document.getElementById(id + '-panel')?.scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth', block: 'nearest' });
      }, 30);
    }
  };
  const valid = res.filter((r) => r.state !== 'error');

  const addFiles = (list: FileList | File[]) => {
    const errs: string[] = [];
    const next = res.slice();
    Array.from(list).forEach((f) => {
      const ext = (f.name.split('.').pop() || '').toLowerCase(), type = TYPES[ext];
      if (next.length >= MAX_ITEMS) return errs.push(`You can add up to ${MAX_ITEMS} items.`);
      if (next.some((r) => r.kind === 'file' && r.name === f.name && r.size === f.size)) return errs.push(f.name + ' is already attached.');
      const r: Res = { id: uid(), kind: 'file', name: f.name, size: f.size, type: type || ext.toUpperCase() || 'File', file: f, state: 'ready' };
      const total = next.reduce((s, x) => s + (x.state !== 'error' ? x.size || 0 : 0), 0);
      const fileLimitMB = context === 'listing' && isListingPdf(f) ? LISTING_PDF_MB : 20;
      if (!type) Object.assign(r, { state: 'error', msg: 'Unsupported format. Use ' + C.typeHint.split(' — ')[0] + '.' });
      else if (f.size > fileLimitMB * MIB) Object.assign(r, { state: 'error', msg: `Larger than ${fileLimitMB} MB.` });
      else if (total + f.size > totalLimitMB * MIB) Object.assign(r, { state: 'error', msg: `Attachments can total up to ${totalLimitMB} MB.` });
      next.push(r);
    });
    setRes(next);
    setErr(errs.filter((x, i) => errs.indexOf(x) === i).join(' '));
  };
  /** Returns an error message, or '' when the link was added. */
  const addLink = (raw: string, list = res): [string, Res[]] => {
    let v = (raw || '').trim();
    if (!v) return ['Paste a link first.', list];
    if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
    let u: URL;
    try {
      u = new URL(v);
    } catch {
      return ['That isn’t a valid web address.', list];
    }
    if (!/^https?:$/.test(u.protocol) || !/\.[a-z]{2,}$/i.test(u.hostname) || /^(localhost|127\.|10\.|192\.168\.)/.test(u.hostname)) return ['Use a public web address, like https://example.com/property.', list];
    if (list.some((r) => r.url === u.href)) return ['That link is already added.', list];
    if (list.length >= MAX_ITEMS) return [`You can add up to ${MAX_ITEMS} items.`, list];
    if (list.filter((r) => r.kind === 'link').length >= MAX_LINKS) return [`You can add up to ${MAX_LINKS} links per run.`, list];
    const h = u.hostname.replace(/^www\./, '');
    return ['', [...list, { id: uid(), kind: 'link', url: u.href, name: h + (u.pathname.length > 1 ? u.pathname.replace(/\/$/, '') : ''), state: 'ready' }]];
  };
  const submitLink = () => {
    const [m, next] = addLink(url);
    setErr(m);
    if (!m) {
      setRes(next);
      setUrl('');
      urlIn.current?.focus();
    }
  };

  /* ---------------- processing ---------------- */
  const cancel = () => {
    request.current?.abort();
    request.current = null;
    timers.current.forEach(clearTimeout);
    setBusy(false);
    setSteps(null);
    setStatus('');
    setRes((rs) => rs.map((r) => (r.state === 'processing' ? { ...r, state: 'ready', msg: '' } : r)));
  };
  const process = async () => {
    if (busy) return;
    let list = res;
    if (urlOpen && url.trim()) {
      const [m, next] = addLink(url, list);
      if (m) return setErr(m);
      list = next;
      setUrl('');
      setUrlOpen(false);
    }
    /* URLs typed or pasted into the text become link resources too */
    for (const u of text.match(URL_RX) || []) list = addLink(u.replace(/[.,;]+$/, ''), list)[1];
    const body = text.replace(URL_RX, ' ').trim();
    const items = list.filter((r) => r.state !== 'error');
    if (!body && !items.length) {
      setErr(`Add documents, paste ${C.thing} information or add a link first.`);
      ta.current?.focus();
      return;
    }
    const files = items.filter((r) => r.kind === 'file');
    const links = items.filter((r) => r.kind === 'link');
    setErr('');
    setResult(null);
    setBusy(true);
    setRes(list.map((r) => (r.state !== 'error' ? { ...r, state: 'processing', msg: '' } : r)));
    setStatus('Processing your resources…');
    const st: [StepState, string][] = C.steps.map(() => ['wait', ''] as [StepState, string]);
    const paint = () => setSteps(st.map((s) => [...s] as [StepState, string]));
    const docsDetail = [files.length ? files.length + (files.length === 1 ? ' document' : ' documents') : '', body ? 'your pasted text' : ''].filter(Boolean).join(' and ');
    st[0] = files.length || body ? ['run', 'Reading ' + docsDetail] : ['skip', 'No documents attached'];
    if (st[0][0] === 'skip') st[1] = links.length ? ['run', ''] : ['skip', 'No links added'];
    paint();
    /* Advance the extraction steps once the browser has finished preparing the documents. */
    const later = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, reduce() ? 0 : ms));
    const startAnalysisSteps = () => {
      later(1400, () => {
        if (st[0][0] === 'run') st[0] = ['ok', docsDetail + ' prepared for reading'];
        st[1] = links.length ? ['run', 'Opening ' + links.length + (links.length === 1 ? ' link' : ' links')] : ['skip', 'No links added'];
        paint();
      });
      later(3200, () => {
        if (st[1][0] === 'run') st[1] = ['ok', links.length + (links.length === 1 ? ' link' : ' links') + ' requested'];
        st[2] = ['run', 'Reading the details in your sources'];
        paint();
      });
    };

    const controller = new AbortController();
    request.current = controller;
    try {
      const form = new FormData();
      const attachments = files.map((r) => r.file as File);
      for (const r of links) form.append('website', r.url as string);
      if (body) form.set('text', body.slice(0, MAX_TEXT));
      if (context !== 'listing') {
        form.set('profile', JSON.stringify(autofillProfileContext(current, false)));
        // Every profile builder (broker, agency, developer) takes the portfolio field set.
        form.set('kind', 'professional');
      }
      const uploads = await autofillUploads(attachments, form, controller.signal);
      const sources: { label: string; suggestions: Record<string, unknown> }[] = [];
      const foundImages: AiFoundPhotos['links'] = [];
      let notes = 0;
      startAnalysisSteps();
      for (const [index, upload] of uploads.entries()) {
        if (uploads.length > 1) setStatus(`Analyzing document group ${index + 1} of ${uploads.length}…`);
        const response = await fetch(context === 'listing' ? '/api/listing-autofill' : '/api/profile-autofill', { method: 'POST', body: upload, credentials: 'same-origin', signal: controller.signal });
        const out = await readAiResponse(response);
        controller.signal.throwIfAborted();
        if (response.status === 422 && uploads.length > 1) { notes++; continue; }
        if (!response.ok) throw new Error(out.error || (response.status === 413 ? 'The server rejected the prepared upload because of its size.' : 'Could not analyze those resources.'));
        for (const source of Array.isArray(out.sources) ? out.sources : []) {
          if (!source || typeof source.label !== 'string' || !source.suggestions || typeof source.suggestions !== 'object') continue;
          let label = source.label;
          for (let n = 2; sources.some((s) => s.label === label); n++) label = `${source.label} (${n})`;
          sources.push({ label, suggestions: source.suggestions });
        }
        if (Array.isArray(out.images)) foundImages.push(...out.images.filter((i: any) => i && typeof i.url === 'string' && /^https?:\/\//.test(i.url)).map((i: any) => ({ url: i.url, source: String(i.source || ''), other: i.other === true })));
        notes += out.warnings?.length || 0;
      }
      const candidates = collectCandidates(sources);
      const chosen: Record<string, any> = {};
      for (const [k, v] of Object.entries(candidates)) chosen[k] = v[0].value;
      timers.current.forEach(clearTimeout);
      st[0] = files.length || body ? ['ok', docsDetail + ' read'] : ['skip', 'No documents attached'];
      st[1] = links.length ? ['ok', links.length + (links.length === 1 ? ' link' : ' links') + ' read'] : ['skip', 'No links added'];
      const found = Object.keys(chosen).length;
      if (!found) throw new Error(`No ${C.thing} details were recognised in what you shared.`);
      const conflicting = Object.values(candidates).filter((v) => v.length > 1).length;
      st[2] = ['ok', found + ' detail' + (found === 1 ? '' : 's') + ' found' + (sources.length > 1 ? ' across ' + sources.length + ' sources' : '') + (conflicting ? ' · ' + conflicting + ' differ between sources' : '')];
      st[3] = ['run', ''];
      paint();
      setRes((rs) => rs.map((r) => (r.state === 'processing' ? { ...r, state: r.kind === 'link' ? 'used' : 'read' } : r)));
      const photos: AiFoundPhotos = {
        files: files.filter((r) => r.type === 'Image' && r.file).map((r) => r.file as File),
        links: foundImages,
      };
      const sum = await onApply(chosen, Object.keys(chosen), candidates, photos);
      if (controller.signal.aborted) return;
      const review = (sum.missing || 0) + (sum.review || 0);
      st[3] = [review || sum.errors ? 'warn' : 'ok', sum.filled + ' filled · ' + review + ' need your input' + (sum.errors ? ' · ' + sum.errors + ' error' + (sum.errors === 1 ? '' : 's') : '') + (sum.kept ? ' · ' + sum.kept + ' of your entries kept' : '')];
      paint();
      setStatus('Processing finished.');
      setResult({ ok: true, sum: { ...sum, missing: review }, notes });
    } catch (e) {
      if (controller.signal.aborted) return;
      timers.current.forEach(clearTimeout);
      const message = userMessage(e, 'Could not analyze those resources.');
      const i = st.findIndex((s) => s[0] === 'run');
      if (i > -1) st[i] = ['err', message];
      paint();
      setRes((rs) => rs.map((r) => (r.state === 'processing' ? { ...r, state: 'notread', msg: 'Nothing from this resource was used.' } : r)));
      setStatus('Processing finished — nothing was added to your form.');
      setResult({ ok: false, message });
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
        setTimeout(() => resultRef.current?.focus({ preventScroll: true }), 30);
      }
    }
  };

  const undo = () => {
    onUndo?.();
    setResult(null);
    setSteps(null);
    setStatus('');
    setRes((rs) => rs.map((r) => (r.state !== 'error' ? { ...r, state: 'ready', msg: '' } : r)));
  };
  const onMenuKey = (e: React.KeyboardEvent) => {
    const b = Array.from(menuRef.current?.querySelectorAll('button') || []);
    const i = b.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      setMenu(false);
      plusWrap.current?.querySelector<HTMLButtonElement>('.aif-circle')?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      b[(i + 1) % b.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      b[(i - 1 + b.length) % b.length]?.focus();
    }
  };
  const pick = (what: 'file' | 'url') => {
    setMenu(false);
    if (what === 'url') {
      setUrlOpen(true);
      setErr('');
      setTimeout(() => urlIn.current?.focus(), 0);
    } else fileIn.current?.click();
  };
  const canGo = !busy && !noCredits && (!!text.trim() || !!valid.length || (urlOpen && !!url.trim()));

  const tag = (cls: string, icon: string, label: ReactNode) => (
    <li className={'ai-tag ' + cls + ' is-static'}>
      <Icon name={icon} />
      {label}
    </li>
  );

  const bannerVisual = (
    <div className="ai-banner__visual" aria-hidden="true">
      <div className="ai-doc">
        <i />
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>
      <div className="ai-orb-wrap">
        <div className="ai-orb">
          <span className="ai-orb__rim" />
        </div>
      </div>
      <span className="ai-sparkle" style={{ left: '72%', top: '16%', '--s': '11px', '--d': '.6s' } as React.CSSProperties} />
      <span className="ai-sparkle" style={{ left: '88%', top: '52%', '--s': '8px', '--d': '2.4s' } as React.CSSProperties} />
    </div>
  );

  const listingChat = sidebar && context === 'listing';
  const showReview = listingChat && !busy && (listingReview || result?.ok);
  const activeStep = steps?.findIndex(([state]) => state === 'run') ?? -1;
  let chatMessage = activeStep >= 0 ? C.steps[activeStep] + '…' : 'Processing your resources…';
  if (showReview) {
    const filled = listingReview?.filled ?? (result?.ok ? result.sum.filled : 0);
    chatMessage = `I filled ${filled} listing ${filled === 1 ? 'field' : 'fields'}.`;
    if (listingReview?.edited) chatMessage += ` You edited ${listingReview.edited}.`;
    if (listingReview?.missing) chatMessage += ` ${listingReview.missing} required ${listingReview.missing === 1 ? 'field still needs' : 'fields still need'} your input.`;
    if (listingReview?.review) chatMessage += ` I have ${listingReview.review} ${listingReview.review === 1 ? 'suggestion' : 'suggestions'} for you to review.`;
    if (result?.ok && result.sum.errors) chatMessage += ' Check the flagged fields for errors.';
  }
  if (result && 'message' in result) chatMessage = result.message;

  return (
    <div className={'e8p e8p--ai' + (sidebar ? ' aif-sidebar' : '') + (open ? ' is-open' : '') + (busy ? ' is-busy' : '')} data-ai-autofill={context} {...(sidebar ? tiltHandlers : {})}>
      {sidebar ? (
        <header className="aif-sidebar__bar">
          <AiOrb3D size={38} busy={busy} />
          <h2 id={id + '-sidebar-title'} className="aif-sidebar__title">AI assistant</h2>
          {onClose && <button type="button" className="aif-x" aria-label="Close AI assistant" title="Close" onClick={onClose}>
            <Icon name="x-lg" />
          </button>}
        </header>
      ) : <section className="ai-banner ai-banner--listing aif-banner" aria-labelledby={id + '-bt'}>
        <div className="ai-banner__aura" aria-hidden="true" />
        <AiCreditsCard />
        <div className="ai-banner__content">
          <div className="ai-banner__badges">
            <span className="ai-badge ai-badge--new">
              <Icon name="stars" />
              New feature
            </span>
          </div>
          <h2 className="ai-banner__title" id={id + '-bt'}>
            {C.heading}
          </h2>
          <p className="ai-banner__desc">{C.desc}</p>
          <div className="ai-banner__actions">
            <button className="btn btn-lg btn-ai" type="button" aria-expanded={open} aria-controls={id + '-panel'} onClick={() => toggle(!open)}>
              <Icon name="stars" />
              {C.cta}
            </button>
            {onManual && (
              <button className="btn btn-lg btn-outline" type="button" onClick={onManual}>
                Enter details manually
                <Icon name="arrow-right" />
              </button>
            )}
          </div>
          <p className="ai-banner__note">
            <Icon name="shield-check" />
            Review the extracted details before publishing.
          </p>
        </div>
        {bannerVisual}
      </section>}

      <div className={'aif-panel' + (entering ? ' is-entering' : '')} id={id + '-panel'} hidden={!open} onAnimationEnd={() => setEntering(false)}>
        <div className="aif-panel__head" ref={threadRef}>
          {!sidebar && <span className="aif-orb" aria-hidden="true" />}
          <div className={listingChat ? 'aif-chat' : undefined}>
            {!sidebar && <h3 id={id + '-pt'} tabIndex={-1}>
              {C.panel}
            </h3>}
            {listingChat && (busy || (!steps && !showReview && !chatReply)) && <div className="aif-hero"><AiOrb3D size={148} busy={busy} /></div>}
            {listingChat && busy && steps && <AiThinking steps={steps} labels={C.steps} onCancel={cancel} />}
            {listingChat && <div role="status" aria-live="polite" aria-atomic="true">
              {!busy && (steps || showReview) && <AiChatMessage key="reply">{chatMessage}</AiChatMessage>}
            </div>}
            {showReview && listingReview && onUndo && <div className="aif-chat__actions">
              {onReview && (listingReview.review > 0 || listingReview.filled > 0) && <button type="button" className="btn btn-sm aif-chat__review" onClick={onReview}>
                {listingReview.review > 0 ? 'Review suggestions' : 'Review filled fields'}
              </button>}
              <button type="button" className="btn btn-ghost btn-sm" onClick={undo}><Icon name="arrow-counterclockwise" /> Undo AI changes</button>
            </div>}
            {listingChat && <div role="status" aria-atomic="true" className="aif-chat__reply">{chatReply}</div>}
            {!listingChat && <p>{C.support}</p>}
            {listingChat && !steps && !showReview && !chatReply && <div className="aif-start">
              <h3>What do you have on this property?</h3>
              <p>I’ll fill the empty fields and ask before changing anything you’ve entered.</p>
              <ul>
                <li>
                  <button type="button" onClick={() => pick('file')}>
                    <span className="aif-start__ic"><Icon name="file-earmark-arrow-up" /></span>
                    <span>Upload documents<small>Brochure, floor plan, title deed or photos</small></span>
                    <Icon name="chevron-right" className="aif-start__go" />
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => pick('url')}>
                    <span className="aif-start__ic"><Icon name="link-45deg" /></span>
                    <span>Import from a link<small>Listing page or shared document</small></span>
                    <Icon name="chevron-right" className="aif-start__go" />
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => ta.current?.focus()}>
                    <span className="aif-start__ic"><Icon name="card-text" /></span>
                    <span>Paste the details<small>Any notes, message or listing text</small></span>
                    <Icon name="chevron-right" className="aif-start__go" />
                  </button>
                </li>
              </ul>
            </div>}
          </div>
          {!sidebar && <button type="button" className="aif-x" aria-label={'Close ' + C.panel} onClick={() => toggle(false)}>
            <Icon name="x-lg" />
          </button>}
        </div>
        <form
          className={'aif-composer' + (drag ? ' is-drag' : '')}
          noValidate
          aria-labelledby={id + (sidebar ? '-sidebar-title' : '-pt')}
          aria-busy={busy || undefined}
          onSubmit={(e) => {
            e.preventDefault();
            process();
          }}
          onDragEnter={(e) => {
            if (Array.from(e.dataTransfer.types).includes('Files')) {
              e.preventDefault();
              setDrag(true);
            }
          }}
          onDragOver={(e) => {
            if (Array.from(e.dataTransfer.types).includes('Files')) e.preventDefault();
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            if (!busy && e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
          }}
        >
          <div className="aif-drop" aria-hidden="true">
            <span>
              <Icon name="cloud-arrow-up" />
              Drop files to attach
            </span>
          </div>
          {!!res.length && (
            <ul className="aif-res" aria-label="Attached resources">
              {res.map((r) => {
                const s = STATE[r.state];
                const bad = r.state === 'error' || r.state === 'notread';
                return (
                  <li key={r.id} className={'aif-chip' + (bad ? ' is-error' : '')}>
                    <Icon name={r.kind === 'link' ? 'link-45deg' : TYPE_ICON[r.type || ''] || 'file-earmark'} className="aif-chip__ic" />
                    <span className="aif-chip__txt">
                      <b title={r.name}>{r.name}</b>
                      <span className="aif-chip__meta">
                        <span className={'aif-st ' + s[0]}>
                          <Icon name={s[1]} />
                          {s[2]}
                        </span>
                        <small>{r.kind === 'link' ? 'Link' : r.type + ' · ' + fmtSize(r.size || 0)}</small>
                      </span>
                      {r.msg && <small className="aif-chip__msg">{r.msg}</small>}
                    </span>
                    {!busy && (
                      <button type="button" className="aif-chip__rm" aria-label={'Remove ' + r.name} onClick={() => { setRes(res.filter((x) => x.id !== r.id)); ta.current?.focus(); }}>
                        <Icon name="x" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {urlOpen && (
            <div className="aif-url">
              <label className="sr-only" htmlFor={id + '-u'}>
                Link to add
              </label>
              <input
                ref={urlIn}
                id={id + '-u'}
                type="url"
                inputMode="url"
                placeholder={'https://… ' + C.linkHint.toLowerCase()}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    submitLink();
                  }
                  if (e.key === 'Escape') {
                    e.preventDefault(); // closes only the link field, not the drawer around it
                    setUrlOpen(false);
                    setUrl('');
                    setErr('');
                    ta.current?.focus();
                  }
                }}
              />
              <button type="button" className="btn btn-dark btn-sm" onClick={submitLink}>
                Add
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setUrlOpen(false); setUrl(''); setErr(''); ta.current?.focus(); }}>
                Cancel
              </button>
            </div>
          )}
          {err && (
            <p className="aif-err" role="alert">
              {err}
            </p>
          )}
          <label className="sr-only" htmlFor={id + '-t'}>
            {context === 'listing' ? 'Property information to extract from' : 'Profile information to extract from'}
          </label>
          <textarea
            ref={ta}
            id={id + '-t'}
            rows={3}
            placeholder={sidebar ? 'Paste property details or a listing link…' : C.ph}
            value={text}
            disabled={busy}
            onChange={(e) => setText(e.target.value)}
            onPaste={(e) => {
              const s = e.clipboardData.getData('text');
              if (s && /^\s*(?:(?:https?:\/\/|www\.)\S+\s*)+$/i.test(s)) {
                e.preventDefault();
                let list = res;
                const errs: string[] = [];
                s.trim().split(/\s+/).forEach((u) => {
                  const [m, next] = addLink(u, list);
                  if (m) errs.push(m);
                  list = next;
                });
                setRes(list);
                setErr(errs.join(' '));
              }
            }}
          />
          <div className="aif-row">
            {!sidebar && <div className="aif-plus" ref={plusWrap}>
              <button type="button" className="aif-circle" aria-label="Add documents or links" aria-haspopup="menu" aria-expanded={menu} aria-controls={id + '-m'} disabled={busy} onClick={() => { setMenu(!menu); if (!menu) setTimeout(() => menuRef.current?.querySelector('button')?.focus(), 0); }}>
                <Icon name="plus-lg" />
              </button>
              <div className="aif-menu" id={id + '-m'} role="menu" hidden={!menu} ref={menuRef} onKeyDown={onMenuKey}>
                <button type="button" role="menuitem" onClick={() => pick('file')}>
                  <Icon name="file-earmark-arrow-up" />
                  <span>
                    Upload documents<small>{C.typeHint}</small>
                  </span>
                </button>
                <button type="button" role="menuitem" onClick={() => pick('url')}>
                  <Icon name="link-45deg" />
                  <span>
                    Paste a link<small>{C.linkHint}</small>
                  </span>
                </button>
              </div>
            </div>}
            <button type="button" className="aif-pill" disabled={busy} title={sidebar ? 'Add link' : undefined} onClick={() => pick('url')}>
              <Icon name="link-45deg" />
              <span className={sidebar ? 'sr-only' : undefined}>Add link</span>
            </button>
            <button type="button" className="aif-pill" disabled={busy} title={sidebar ? 'Upload documents' : undefined} onClick={() => pick('file')}>
              <Icon name={sidebar ? 'paperclip' : 'file-earmark-arrow-up'} />
              <span className={sidebar ? 'sr-only' : undefined}>{sidebar ? 'Upload documents' : C.upload}</span>
            </button>
            <button type="submit" className="aif-go" disabled={!canGo}>
              <Icon name="stars" />
              <span>{busy ? 'Processing' : sidebar ? 'Autofill listing' : C.action}</span>
            </button>
          </div>
          <input
            ref={fileIn}
            type="file"
            className="file-hidden"
            multiple
            accept={Object.keys(TYPES).map((x) => '.' + x).join(',')}
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              if (e.target.files) addFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </form>
        <p className="aif-limits">
          Up to {MAX_ITEMS} items ({MAX_LINKS} links) · {context === 'listing' ? `${LISTING_PDF_MB} MB per PDF, 20 MB per other file` : '20 MB per file'} · {totalLimitMB} MB total.{!sidebar && ' Pasted text is input for extraction, not a message.'}
        </p>
        <AiCreditsBadge className="aif-credits" />

        {steps && !listingChat && (
          <div className="aif-progress">
            <p className="aif-progress__t" role="status" aria-live="polite">
              {status}
              {busy && (
                <button type="button" className="linkish" style={{ marginLeft: 10, fontSize: 12.5, fontWeight: 600, textDecoration: 'underline' }} onClick={cancel}>
                  Cancel
                </button>
              )}
            </p>
            <ol>
              {steps.map(([s, detail], i) => (
                <li key={i} className={'aif-step aif-step--' + s}>
                  <Icon name={STEP_ICON[s]} />
                  <span>
                    <b>{C.steps[i]}</b>
                    <span className="sr-only"> — {STEP_LABEL[s]}</span>
                    {detail && <small>{detail}</small>}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}

        {result && !listingChat && (
          <div className="aif-result" tabIndex={-1} ref={resultRef}>
            {result.ok ? (
              <div className="aif-sum">
                <Icon name="check2-circle" className="aif-sum__ic" />
                <div>
                  <b>Your {C.noun} form has been filled where values were found.</b>
                  <p>Review the highlighted fields before you save or publish. Nothing is published automatically.</p>
                  <ul className="aif-counts">
                    {tag('ai-tag--filled', 'stars', result.sum.filled + ' AI-Filled')}
                    {tag('ai-tag--missing', 'exclamation-triangle-fill', result.sum.missing + ' Needs Your Input')}
                    {!!result.sum.errors && tag('ai-tag--error', 'x-octagon-fill', result.sum.errors + ' Error')}
                    {!!result.sum.kept && tag('ai-tag--edited', 'pencil', result.sum.kept + ' Edited — kept')}
                  </ul>
                  {!!result.notes && (
                    <p className="aif-sum__warn">
                      <Icon name="info-circle" />
                      Some resources could only be partly read. Check the form for anything missing.
                    </p>
                  )}
                  <div className="aif-sum__act">
                    {onReview && (
                      <button type="button" className="btn btn-dark btn-sm" onClick={onReview}>
                        <Icon name="arrow-down" />
                        Review the form
                      </button>
                    )}
                    {onUndo && (
                      <button type="button" className="btn btn-ghost btn-sm" onClick={undo}>
                        <Icon name="arrow-counterclockwise" />
                        Undo autofill
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="aif-sum aif-sum--error" role="alert">
                <Icon name="x-octagon-fill" className="aif-sum__ic" />
                <div>
                  <b>Error: nothing could be extracted</b>
                  <p>
                    {'message' in result ? result.message : ''} Paste the {C.thing} details as text and process again, or fill in the form yourself. Your form hasn’t been changed.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
