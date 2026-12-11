/* Branded email shell shared by the server (sending) and Control Room (live preview).
   Table layout and inline styles so it renders in every mail client. No server-only imports. */

export const INK = '#16231F';
export const MUTED = '#5F6B67';
export const LINE = '#E3E7E5';
export const PAPER = '#F6F7F5';
export const SAGE = '#A9C0AF';
export const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
export const SERIF = "Georgia,'Times New Roman',serif";

export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

export function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || 'https://emirate08.ae').replace(/\/$/, '');
}

export const ACCOUNT_FOOTER = 'You received this email because an Emirate08 account was created with this address.';

export function layout({ preheader, body, footer = ACCOUNT_FOOTER, hero = '' }: { preheader: string; body: string; footer?: string; hero?: string }) {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Emirate08</title></head>
<body style="margin:0;padding:0;background:${PAPER};">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER};padding:32px 16px;">
  <tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
      <tr><td style="padding:0 4px 20px;font-family:${SERIF};font-size:20px;font-weight:600;color:${INK};">
        Emirate<span style="font-style:italic;font-weight:400;">08</span>
      </td></tr>
      ${hero}
      <tr><td style="background:#FFFFFF;border:1px solid ${LINE};border-radius:${hero ? '0 0 12px 12px' : '12px'};${hero ? 'border-top:0;' : ''}padding:32px 28px;font-family:${FONT};color:${INK};">
        ${body}
      </td></tr>
      <tr><td style="padding:20px 4px 0;font-family:${FONT};font-size:12px;line-height:1.6;color:${MUTED};">
        ${escapeHtml(footer)}<br>
        <a href="${siteUrl()}" style="color:${MUTED};">${siteUrl().replace(/^https?:\/\//, '')}</a>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}
