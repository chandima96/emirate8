/* Membership offer email (Control Room → Promotions). Used by the server to send and by the
   editor to show a live preview, so both always match. */

import { FONT, INK, LINE, MUTED, PAPER, SERIF, escapeHtml, layout } from './emailLayout';

export type EmailTheme = 'ink' | 'sage' | 'sand';

/** Optional design settings stored with the offer (`emailDesign`). Blank values fall back to defaults. */
export type PromotionEmailDesign = {
  preheader: string;
  eyebrow: string;
  ctaLabel: string;
  highlights: string[];
  theme: EmailTheme;
  showBanner: boolean;
  showCode: boolean;
  signOff: string;
};

export const EMAIL_THEMES: Record<EmailTheme, { label: string; bg: string; fg: string; accent: string; button: string; buttonText: string; check: string }> = {
  ink: { label: 'Ink', bg: INK, fg: '#FFFFFF', accent: '#A9C0AF', button: INK, buttonText: '#FFFFFF', check: '#3F5E49' },
  sage: { label: 'Sage', bg: '#DCE7DF', fg: INK, accent: '#3F5E49', button: '#2F4A39', buttonText: '#FFFFFF', check: '#3F5E49' },
  sand: { label: 'Sand', bg: '#F3E9D8', fg: INK, accent: '#8A5A12', button: INK, buttonText: '#FFFFFF', check: '#8A5A12' },
};

export const DEFAULT_EMAIL_DESIGN: PromotionEmailDesign = {
  preheader: '',
  eyebrow: '',
  ctaLabel: '',
  highlights: [],
  theme: 'ink',
  showBanner: true,
  showCode: true,
  signOff: 'The Emirate08 team',
};

export const MERGE_TAGS = ['{{first_name}}', '{{code}}', '{{offer}}', '{{ends}}', '{{link}}'] as const;

/** Cleans untrusted input into a design object (used on save and when reading old offers). */
export function readEmailDesign(value: unknown): PromotionEmailDesign {
  const v = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const text = (x: unknown, max: number) => (typeof x === 'string' ? x.trim().slice(0, max) : '');
  return {
    preheader: text(v.preheader, 150),
    eyebrow: text(v.eyebrow, 60),
    ctaLabel: text(v.ctaLabel, 40),
    highlights: Array.isArray(v.highlights) ? v.highlights.map((h) => text(h, 120)).filter(Boolean).slice(0, 6) : [],
    theme: typeof v.theme === 'string' && v.theme in EMAIL_THEMES ? (v.theme as EmailTheme) : DEFAULT_EMAIL_DESIGN.theme,
    showBanner: v.showBanner !== false,
    showCode: v.showCode !== false,
    signOff: typeof v.signOff === 'string' ? v.signOff.trim().slice(0, 80) : DEFAULT_EMAIL_DESIGN.signOff,
  };
}

const formatDay = (date: Date) => date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Dubai' });

/** Replaces {{merge_tags}} in plain text. */
function merge(text: string, tags: Record<string, string>) {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (all, key: string) => (key in tags ? tags[key] : all));
}

/** Minimal formatting for the team's plain-text message: **bold**, [label](https://link), bare links, "- " bullet lists. */
function inline(text: string) {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, `<strong style="color:${INK};">$1</strong>`)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, `<a href="$2" style="color:${INK};font-weight:600;">$1</a>`)
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, `$1<a href="$2" style="color:${INK};">$2</a>`)
    .replace(/\n/g, '<br>');
}

function renderBody(body: string) {
  return body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((block) => {
      const lines = block.split('\n');
      if (lines.every((l) => /^\s*[-*•]\s+/.test(l))) {
        const items = lines.map((l) => `<li style="margin:0 0 6px;">${inline(l.replace(/^\s*[-*•]\s+/, ''))}</li>`).join('');
        return `<ul style="margin:0 0 16px;padding-left:20px;font-size:15px;line-height:1.6;color:${MUTED};">${items}</ul>`;
      }
      return `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${MUTED};">${inline(block)}</p>`;
    })
    .join('');
}

export function promotionEmail({
  name,
  subject,
  body,
  headline,
  summary,
  scope,
  code,
  link,
  endsAt,
  design: rawDesign,
}: {
  name?: string;
  subject: string;
  body: string;
  headline: string;
  summary: string;
  scope?: string;
  code?: string;
  link: string;
  endsAt: Date | null;
  design?: Partial<PromotionEmailDesign> | null;
}) {
  const design = readEmailDesign({ ...DEFAULT_EMAIL_DESIGN, ...(rawDesign || {}) });
  const theme = EMAIL_THEMES[design.theme];
  const firstName = (name || '').trim().split(/\s+/)[0] || 'there';
  const ends = endsAt ? formatDay(endsAt) : '';
  const tags = { first_name: firstName, code: code || '', offer: summary, ends, link };
  const mergedSubject = merge(subject, tags);
  const message = merge(body, tags).trim();
  const eyebrow = merge(design.eyebrow, tags) || summary;
  const cta = merge(design.ctaLabel, tags) || 'Claim the offer';
  const preheader = merge(design.preheader, tags) || `${summary} — ${headline}`;
  const highlights = design.highlights.map((h) => merge(h, tags));
  const signOff = merge(design.signOff, tags);
  const until = ends ? `Offer ends ${ends}.` : '';
  const big = summary.replace(/^./, (c) => c.toUpperCase());

  const hero = design.showBanner
    ? `<tr><td style="background:${theme.bg};border-radius:12px 12px 0 0;padding:30px 28px;font-family:${FONT};color:${theme.fg};">
        <p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:${theme.accent};">${escapeHtml(eyebrow)}</p>
        <p style="margin:0;font-family:${SERIF};font-size:34px;line-height:1.15;font-weight:600;color:${theme.fg};">${escapeHtml(big)}</p>
        ${scope ? `<p style="margin:10px 0 0;font-size:14px;line-height:1.5;color:${theme.fg};opacity:.8;">On ${escapeHtml(scope)}</p>` : ''}
      </td></tr>`
    : '';

  const highlightRows = highlights.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 20px;border:1px solid ${LINE};border-radius:10px;background:${PAPER};">
        ${highlights
          .map(
            (h, i) =>
              `<tr><td width="28" valign="top" style="padding:12px 0 12px 16px;${i ? `border-top:1px solid ${LINE};` : ''}font-size:15px;color:${theme.check};font-weight:700;">&#10003;</td><td style="padding:12px 16px 12px 8px;${i ? `border-top:1px solid ${LINE};` : ''}font-size:14px;line-height:1.5;color:${INK};">${escapeHtml(h)}</td></tr>`,
          )
          .join('')}
      </table>`
    : '';

  const codeBox =
    design.showCode && code
      ? `<p style="margin:20px 0 0;font-size:13px;line-height:1.6;color:${MUTED};">Your offer code: <span style="display:inline-block;padding:3px 10px;border:1px dashed ${MUTED};border-radius:6px;font-family:'SFMono-Regular',Consolas,monospace;font-weight:700;letter-spacing:.08em;color:${INK};">${escapeHtml(code)}</span> — applied automatically from the button above.</p>`
      : '';

  const text = [
    `Hi ${firstName},`,
    '',
    design.showBanner ? `${big}${scope ? ` on ${scope}` : ''}` : summary,
    headline,
    '',
    message,
    ...(highlights.length ? ['', ...highlights.map((h) => `✓ ${h}`)] : []),
    '',
    `${cta}: ${link}`,
    ...(design.showCode && code ? [`Offer code: ${code}`] : []),
    ...(until ? ['', until] : []),
    ...(signOff ? ['', signOff] : []),
  ].join('\n');

  return {
    subject: mergedSubject,
    preheader,
    text,
    html: layout({
      preheader,
      hero,
      footer: 'You received this email because you signed up for Emirate08 updates. Reply to this email to stop receiving offers.',
      body: `
        ${design.showBanner ? '' : `<p style="margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#4F6B57;">${escapeHtml(eyebrow)}</p>`}
        <h1 style="margin:0 0 16px;font-family:${SERIF};font-size:24px;line-height:1.3;font-weight:600;">${escapeHtml(headline)}</h1>
        <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${MUTED};">Hi ${escapeHtml(firstName)},</p>
        ${renderBody(message)}
        ${highlightRows}
        <a href="${escapeHtml(link)}" style="display:inline-block;margin:8px 0 0;background:${theme.button};color:${theme.buttonText};text-decoration:none;font-size:15px;font-weight:600;padding:14px 24px;border-radius:8px;">${escapeHtml(cta)} &rarr;</a>
        ${codeBox}
        ${until ? `<p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:${MUTED};">${escapeHtml(until)}</p>` : ''}
        ${signOff ? `<p style="margin:24px 0 0;padding-top:18px;border-top:1px solid ${LINE};font-size:14px;line-height:1.6;color:${INK};">${escapeHtml(signOff)}</p>` : ''}`,
    }),
  };
}
