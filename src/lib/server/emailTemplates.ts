import 'server-only';

/* Branded account emails. Table layout and inline styles so they render in every mail client. */

const INK = '#16231F';
const MUTED = '#5F6B67';
const LINE = '#E3E7E5';
const PAPER = '#F6F7F5';
const SAGE = '#A9C0AF';

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || 'https://emirate08.ae').replace(/\/$/, '');
}

const ACCOUNT_FOOTER = 'You received this email because an Emirate08 account was created with this address.';

function layout({ preheader, body, footer = ACCOUNT_FOOTER }: { preheader: string; body: string; footer?: string }) {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Emirate08</title></head>
<body style="margin:0;padding:0;background:${PAPER};">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER};padding:32px 16px;">
  <tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
      <tr><td style="padding:0 4px 20px;font-family:Georgia,'Times New Roman',serif;font-size:20px;font-weight:600;color:${INK};">
        Emirate<span style="font-style:italic;font-weight:400;">08</span>
      </td></tr>
      <tr><td style="background:#FFFFFF;border:1px solid ${LINE};border-radius:12px;padding:32px 28px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:${INK};">
        ${body}
      </td></tr>
      <tr><td style="padding:20px 4px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:1.6;color:${MUTED};">
        ${escapeHtml(footer)}<br>
        <a href="${siteUrl()}" style="color:${MUTED};">${siteUrl().replace(/^https?:\/\//, '')}</a>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

export function confirmationCodeEmail({ name, code }: { name: string; code: string }) {
  const first = escapeHtml((name || '').trim().split(/\s+/)[0] || 'there');
  return {
    subject: `${code} is your Emirate08 confirmation code`,
    text: `Hi ${first},\n\nYour Emirate08 confirmation code is ${code}.\nIt expires in 15 minutes.\n\nIf you didn't create an account, you can ignore this email.`,
    html: layout({
      preheader: `Your confirmation code is ${code}`,
      body: `
        <h1 style="margin:0 0 8px;font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:600;">Confirm your email</h1>
        <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:${MUTED};">Hi ${first}, enter this code to confirm your email address and finish creating your account.</p>
        <div style="margin:0 0 24px;padding:18px 0;border-radius:10px;background:${PAPER};border:1px solid ${LINE};text-align:center;font-family:'SFMono-Regular',Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:10px;color:${INK};">${code}</div>
        <p style="margin:0;font-size:13px;line-height:1.6;color:${MUTED};">The code expires in 15 minutes. If you didn't create an Emirate08 account, you can safely ignore this email.</p>`,
    }),
  };
}

/** Payment receipt for a membership payment (first payment and monthly renewals). */
export function paymentReceiptEmail({
  name,
  email,
  planName,
  accountLabel,
  amount,
  currency,
  reference,
  paidAt,
  invoiceNumber,
  invoiceUrl,
  invoicePdf,
  renewal = false,
}: {
  name: string;
  email: string;
  planName: string;
  accountLabel: string;
  amount: number;
  currency: string;
  reference: string;
  paidAt: Date;
  invoiceNumber?: string | null;
  invoiceUrl?: string | null;
  invoicePdf?: string | null;
  renewal?: boolean;
}) {
  const first = escapeHtml((name || '').trim().split(/\s+/)[0] || 'there');
  const cur = (currency || 'AED').toUpperCase();
  const total = `${cur} ${amount.toLocaleString('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const date = paidAt.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Dubai' });
  const description = `${planName} membership — ${accountLabel}${renewal ? ' (monthly renewal)' : ''}`;
  const receiptNo = invoiceNumber || reference;
  const rows: Array<[string, string]> = [
    ['Receipt number', receiptNo],
    ['Date paid', date],
    ['Billed to', `${name} · ${email}`],
    ['Description', description],
    ['Billing period', 'Monthly'],
  ];
  const cell = (first: boolean) => `padding:11px 16px;${first ? '' : `border-top:1px solid ${LINE};`}`;
  const accountUrl = `${siteUrl()}/account#plan`;
  return {
    subject: `Your Emirate08 receipt — ${total}`,
    text: [
      `Hi ${first},`,
      '',
      `Thank you for your payment. Here is your receipt.`,
      '',
      ...rows.map(([k, v]) => `${k}: ${v}`),
      `Amount paid: ${total}`,
      '',
      invoiceUrl ? `View invoice: ${invoiceUrl}` : '',
      invoicePdf ? `Download PDF: ${invoicePdf}` : '',
      `Manage your membership: ${accountUrl}`,
      '',
      'Payments are processed securely by Stripe.',
    ]
      .filter((line, i, all) => line || all[i - 1])
      .join('\n'),
    html: layout({
      preheader: `Receipt ${receiptNo} · ${total} paid on ${date}`,
      body: `
        <p style="margin:0 0 6px;font-size:12px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:${MUTED};">Payment receipt</p>
        <h1 style="margin:0 0 8px;font-family:Georgia,'Times New Roman',serif;font-size:30px;font-weight:600;">${escapeHtml(total)}</h1>
        <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:${MUTED};">Hi ${first}, thank you for your payment. Keep this email for your records.</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border:1px solid ${LINE};border-radius:10px;font-size:14px;">
          ${rows
            .map(
              ([k, v], i) =>
                `<tr><td style="${cell(i === 0)}color:${MUTED};white-space:nowrap;">${escapeHtml(k)}</td><td align="right" style="${cell(i === 0)}font-weight:600;">${escapeHtml(v)}</td></tr>`,
            )
            .join('')}
          <tr><td style="padding:13px 16px;border-top:1px solid ${LINE};background:${PAPER};font-weight:600;">Amount paid</td><td align="right" style="padding:13px 16px;border-top:1px solid ${LINE};background:${PAPER};font-weight:700;">${escapeHtml(total)}</td></tr>
        </table>
        ${
          invoiceUrl || invoicePdf
            ? `<p style="margin:0 0 22px;font-size:14px;line-height:1.6;">${[
                invoiceUrl ? `<a href="${escapeHtml(invoiceUrl)}" style="color:${INK};font-weight:600;">View invoice</a>` : '',
                invoicePdf ? `<a href="${escapeHtml(invoicePdf)}" style="color:${INK};font-weight:600;">Download PDF</a>` : '',
              ]
                .filter(Boolean)
                .join(' &nbsp;·&nbsp; ')}</p>`
            : ''
        }
        <a href="${accountUrl}" style="display:inline-block;background:${INK};color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:600;padding:13px 22px;border-radius:8px;">Manage membership &rarr;</a>
        <p style="margin:22px 0 0;font-size:12px;line-height:1.6;color:${MUTED};">Payments are processed securely by Stripe. Questions about this charge? Reply to this email or visit <a href="${siteUrl()}/help" style="color:${MUTED};">our help centre</a>.</p>`,
    }),
  };
}

export function professionalWelcomeEmail({
  name,
  accountLabel,
  planName,
  amount,
}: {
  name: string;
  accountLabel: string;
  planName: string;
  amount: number | null;
}) {
  const first = escapeHtml((name || '').trim().split(/\s+/)[0] || 'there');
  const price = amount ? `AED ${amount.toLocaleString('en-AE')} / month` : '';
  const dashboard = `${siteUrl()}/dashboard`;
  return {
    subject: `Your Emirate08 ${accountLabel} account is ready`,
    text: `Hi ${first},\n\nYour Emirate08 account is now a ${accountLabel} account on the ${planName} plan${price ? ` (${price})` : ''}.\n\nOur team is reviewing your credentials. While review is pending you can complete your profile and prepare listing drafts. Publishing unlocks once your credentials are verified.\n\nOpen your dashboard: ${dashboard}`,
    html: layout({
      preheader: `Your ${accountLabel} account is ready. Credentials are under review.`,
      body: `
        <div style="width:44px;height:44px;border-radius:22px;background:${SAGE};text-align:center;line-height:44px;font-size:20px;margin:0 0 20px;">&#10003;</div>
        <h1 style="margin:0 0 8px;font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:600;">Welcome to Emirate08 Pro</h1>
        <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:${MUTED};">Hi ${first}, your account is now a <strong style="color:${INK};">${escapeHtml(accountLabel)}</strong> account.</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;border:1px solid ${LINE};border-radius:10px;font-size:14px;">
          <tr><td style="padding:12px 16px;color:${MUTED};">Plan</td><td align="right" style="padding:12px 16px;font-weight:600;">${escapeHtml(planName)}</td></tr>
          ${price ? `<tr><td style="padding:12px 16px;border-top:1px solid ${LINE};color:${MUTED};">Membership</td><td align="right" style="padding:12px 16px;border-top:1px solid ${LINE};font-weight:600;">${price}</td></tr>` : ''}
          <tr><td style="padding:12px 16px;border-top:1px solid ${LINE};color:${MUTED};">Credential review</td><td align="right" style="padding:12px 16px;border-top:1px solid ${LINE};font-weight:600;color:#8A5A12;">Pending</td></tr>
        </table>
        <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:${MUTED};">While we review your credentials you can complete your profile and prepare listing drafts. Publishing unlocks once you're verified — we'll email you when that happens.</p>
        <a href="${dashboard}" style="display:inline-block;background:${INK};color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:600;padding:13px 22px;border-radius:8px;">Open your dashboard &rarr;</a>`,
    }),
  };
}

/** Sent a few days before the free trial ends (Stripe `customer.subscription.trial_will_end`). */
export function trialEndingEmail({ name, endsAt, amount }: { name: string; endsAt: Date | null; amount: number | null }) {
  const first = escapeHtml((name || '').trim().split(/\s+/)[0] || 'there');
  const when = endsAt ? endsAt.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Dubai' }) : 'in a few days';
  const price = amount ? `AED ${amount.toLocaleString('en-AE')} / month` : 'your plan price';
  const subscription = `${siteUrl()}/subscription`;
  return {
    subject: `Your Emirate08 free trial ends ${endsAt ? `on ${when}` : 'soon'}`,
    text: `Hi ${first},\n\nYour free month on Emirate08 ends on ${when}. After that, your membership continues at ${price} and the card you added is charged.\n\nTo change plan or cancel before you are charged, open: ${subscription}`,
    html: layout({
      preheader: `Your free trial ends on ${when}.`,
      body: `
        <h1 style="margin:0 0 8px;font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:600;">Your free trial ends soon</h1>
        <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:${MUTED};">Hi ${first}, your free month ends on <strong style="color:${INK};">${escapeHtml(when)}</strong>. After that your membership continues at <strong style="color:${INK};">${escapeHtml(price)}</strong> and the card you added is charged.</p>
        <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:${MUTED};">You can switch plan or cancel from your subscription page before then. Cancelling keeps your access until the trial ends.</p>
        <a href="${subscription}" style="display:inline-block;background:${INK};color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:600;padding:13px 22px;border-radius:8px;">Manage subscription &rarr;</a>`,
    }),
  };
}

/** Help-centre contact form message, sent to the team inbox. Reply-To is the visitor, so "Reply" answers them. */
export function contactMessageEmail({ name, email, topic, message, page }: { name: string; email: string; topic: string; message: string; page?: string }) {
  const row = (label: string, value: string) =>
    `<tr><td style="padding:6px 0;width:90px;vertical-align:top;font-size:13px;color:${MUTED};">${label}</td><td style="padding:6px 0;font-size:14px;color:${INK};overflow-wrap:anywhere;">${value}</td></tr>`;
  const safeEmail = escapeHtml(email);
  return {
    subject: `Contact form: ${topic} — ${name}`,
    text: [`New message from the Emirate08 contact form`, '', `Name: ${name}`, `Email: ${email}`, `Topic: ${topic}`, ...(page ? [`Page: ${page}`] : []), '', message, '', 'Reply to this email to answer the sender directly.'].join('\n'),
    html: layout({
      preheader: `${topic} — ${name}`,
      footer: 'Sent from the contact form on the Emirate08 help centre. Reply to this email to answer the sender directly.',
      body: `
        <h1 style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-size:22px;font-weight:600;">New contact message</h1>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border-collapse:collapse;">
          ${row('Name', escapeHtml(name))}
          ${row('Email', `<a href="mailto:${safeEmail}" style="color:${INK};">${safeEmail}</a>`)}
          ${row('Topic', escapeHtml(topic))}
          ${page ? row('Page', escapeHtml(page)) : ''}
        </table>
        <div style="padding:16px 18px;border-radius:10px;background:${PAPER};border:1px solid ${LINE};font-size:14px;line-height:1.65;color:${INK};white-space:pre-wrap;">${escapeHtml(message)}</div>`,
    }),
  };
}

/** Membership offer sent from Control Room → Promotions. `body` is plain text written by the team. */
export function promotionEmail({
  name,
  subject,
  body,
  headline,
  summary,
  link,
  endsAt,
}: {
  name?: string;
  subject: string;
  body: string;
  headline: string;
  summary: string;
  link: string;
  endsAt: Date | null;
}) {
  const first = escapeHtml((name || '').trim().split(/\s+/)[0] || 'there');
  const until = endsAt
    ? `Offer ends ${endsAt.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Dubai' })}.`
    : '';
  const paragraphs = body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${MUTED};">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
  return {
    subject,
    text: [`Hi ${first},`, '', headline, summary, '', body.trim(), '', `Claim the offer: ${link}`, ...(until ? ['', until] : [])].join('\n'),
    html: layout({
      preheader: `${summary} — ${headline}`,
      footer: 'You received this email because you signed up for Emirate08 updates. Reply to this email to stop receiving offers.',
      body: `
        <p style="margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#4F6B57;">${escapeHtml(summary)}</p>
        <h1 style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:600;">${escapeHtml(headline)}</h1>
        <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${MUTED};">Hi ${first},</p>
        ${paragraphs}
        <a href="${escapeHtml(link)}" style="display:inline-block;margin:8px 0 0;background:${INK};color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:600;padding:13px 22px;border-radius:8px;">Claim the offer &rarr;</a>
        ${until ? `<p style="margin:20px 0 0;font-size:12px;line-height:1.6;color:${MUTED};">${escapeHtml(until)}</p>` : ''}`,
    }),
  };
}
