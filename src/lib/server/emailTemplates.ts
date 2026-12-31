import 'server-only';

/* Branded account emails. The shared shell lives in lib/emailLayout.ts. */

import { INK, LINE, MUTED, PAPER, SAGE, escapeHtml, layout, siteUrl } from '@/lib/emailLayout';

export { promotionEmail } from '@/lib/promotionEmail';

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

/** Password reset link for a member. The link opens the reset form on the website (not the Payload admin). */
export function passwordResetEmail({ name, token, expiresMinutes }: { name: string; token: string; expiresMinutes: number }) {
  const first = escapeHtml((name || '').trim().split(/\s+/)[0] || 'there');
  const link = `${siteUrl()}/forgot-password?token=${encodeURIComponent(token)}`;
  return {
    subject: 'Reset your Emirate08 password',
    text: `Hi ${first},\n\nWe received a request to reset the password for your Emirate08 account.\n\nChoose a new password: ${link}\n\nThe link expires in ${expiresMinutes} minutes and works once. If you didn't ask for this, you can ignore this email and your password stays the same.`,
    html: layout({
      preheader: 'Use this link to choose a new password.',
      body: `
        <h1 style="margin:0 0 8px;font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:600;">Reset your password</h1>
        <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:${MUTED};">Hi ${first}, we received a request to reset the password for your Emirate08 account. Use the button below to choose a new one.</p>
        <a href="${escapeHtml(link)}" style="display:inline-block;background:${INK};color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:600;padding:13px 22px;border-radius:8px;">Choose a new password &rarr;</a>
        <p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:${MUTED};">The link expires in ${expiresMinutes} minutes and works once. If you didn't ask for this, you can safely ignore this email and your password stays the same.</p>`,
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

/** Saved-search alert (B1): new or reduced listings for one saved search. Sent only with email consent. */
export function savedSearchAlertEmail({
  name,
  searchName,
  searchUrl,
  manageUrl,
  matches,
  more = 0,
}: {
  name: string;
  searchName: string;
  searchUrl: string;
  manageUrl: string;
  matches: { title: string; url: string; price?: number; purpose?: string; area?: string; reason: 'new' | 'price' }[];
  more?: number;
}) {
  const first = escapeHtml((name || '').trim().split(/\s+/)[0] || 'there');
  const search = escapeHtml(searchName);
  const price = (m: (typeof matches)[number]) =>
    Number(m.price) > 0 ? `AED ${Number(m.price).toLocaleString('en-AE')}${m.purpose === 'rent' ? ' /yr' : ''}` : 'Price on request';
  const subject =
    matches.length === 1
      ? `${matches[0].reason === 'price' ? 'Price reduced' : 'New match'}: ${matches[0].title}`
      : `${matches.length + more} new matches for “${searchName}”`;
  const rows = matches
    .map(
      (m) => `
        <tr><td style="padding:14px 0;border-top:1px solid ${LINE};">
          <p style="margin:0 0 2px;font-size:11px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:${m.reason === 'price' ? '#3f7a52' : MUTED};">${m.reason === 'price' ? 'Price reduced' : 'New listing'}</p>
          <a href="${escapeHtml(m.url)}" style="font-size:15px;font-weight:600;color:${INK};text-decoration:none;">${escapeHtml(m.title)}</a>
          <p style="margin:2px 0 0;font-size:13px;color:${MUTED};">${escapeHtml(price(m))}${m.area ? ' · ' + escapeHtml(m.area) : ''}</p>
        </td></tr>`,
    )
    .join('');
  const text = [
    `Hi ${first},`,
    '',
    `New and reduced properties for your saved search "${searchName}":`,
    '',
    ...matches.map((m) => `${m.reason === 'price' ? '[Price reduced] ' : ''}${m.title} — ${price(m)}\n${m.url}`),
    more ? `\n…and ${more} more: ${searchUrl}` : `\nSee all results: ${searchUrl}`,
    '',
    `Change or turn off these emails: ${manageUrl}`,
  ].join('\n');
  return {
    subject,
    text,
    html: layout({
      preheader: `${matches.length + more} update${matches.length + more === 1 ? '' : 's'} for “${searchName}”`,
      footer: 'You received this email because you turned on email alerts for a saved search on Emirate08.',
      body: `
        <h1 style="margin:0 0 8px;font-family:Georgia,'Times New Roman',serif;font-size:22px;font-weight:600;">Your saved search: ${search}</h1>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:${MUTED};">Hi ${first}, these properties match your search.</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>
        ${more ? `<p style="margin:8px 0 0;font-size:13px;color:${MUTED};">…and ${more} more.</p>` : ''}
        <a href="${escapeHtml(searchUrl)}" style="display:inline-block;margin-top:20px;background:${INK};color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 20px;border-radius:8px;">See all results &rarr;</a>
        <p style="margin:24px 0 0;padding:12px;border-radius:8px;background:${PAPER};font-size:12px;line-height:1.6;color:${MUTED};">Prices and availability are set by the listing broker. <a href="${escapeHtml(manageUrl)}" style="color:${MUTED};">Change how often you hear from us, or turn these emails off</a>.</p>`,
    }),
  };
}

/** Viewing update for the buyer (B5): proposed times, a confirmed time (with an .ics attached) or a cancellation. */
export function viewingUpdateEmail({
  name,
  propertyTitle,
  action,
  slots,
  confirmed,
  note,
  manageUrl,
  hasAccount,
}: {
  name: string;
  propertyTitle: string;
  action: string;
  slots: string[];
  confirmed: string;
  note: string;
  manageUrl: string;
  hasAccount: boolean;
}) {
  const first = escapeHtml((name || '').trim().split(/\s+/)[0] || 'there');
  const property = escapeHtml(propertyTitle);
  const heading =
    action === 'propose' ? 'Choose a viewing time' : action === 'cancel' ? 'Viewing cancelled' : 'Your viewing is confirmed';
  const subject =
    action === 'propose' ? `Viewing times for ${propertyTitle}` : action === 'cancel' ? `Viewing cancelled: ${propertyTitle}` : `Viewing confirmed: ${propertyTitle}`;
  const intro =
    action === 'propose'
      ? hasAccount
        ? `The broker proposed these times to view <strong style="color:${INK};">${property}</strong>. Choose one in Emirate08 and you will get a calendar invite.`
        : `The broker proposed these times to view <strong style="color:${INK};">${property}</strong>. Reply to the broker with the time that suits you.`
      : action === 'cancel'
        ? `The viewing of <strong style="color:${INK};">${property}</strong> has been cancelled.`
        : `Your viewing of <strong style="color:${INK};">${property}</strong> is booked. The calendar invite is attached.`;
  const list = (action === 'propose' ? slots : confirmed ? [confirmed] : [])
    .map((s) => `<li style="margin:0 0 6px;font-size:14px;color:${INK};">${escapeHtml(s)}</li>`)
    .join('');
  const text = [
    `Hi ${first},`,
    '',
    intro.replace(/<[^>]+>/g, ''),
    ...(action === 'propose' ? slots.map((s) => `- ${s}`) : confirmed ? [`- ${confirmed}`] : []),
    ...(note ? ['', `Note: ${note}`] : []),
    ...(hasAccount ? ['', `Manage this viewing: ${manageUrl}`] : []),
  ].join('\n');
  return {
    subject,
    text,
    html: layout({
      preheader: subject,
      footer: 'You received this email because you asked to view a property on Emirate08.',
      body: `
        <h1 style="margin:0 0 8px;font-family:Georgia,'Times New Roman',serif;font-size:22px;font-weight:600;">${heading}</h1>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:${MUTED};">Hi ${first}, ${intro}</p>
        ${list ? `<ul style="margin:0 0 16px;padding:12px 12px 6px 30px;border-radius:8px;background:${PAPER};border:1px solid ${LINE};">${list}</ul>` : ''}
        ${note ? `<p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:${MUTED};">Note: ${escapeHtml(note)}</p>` : ''}
        ${hasAccount ? `<a href="${escapeHtml(manageUrl)}" style="display:inline-block;background:${INK};color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 20px;border-radius:8px;">${action === 'propose' ? 'Choose a time' : 'View in Emirate08'} &rarr;</a>` : ''}`,
    }),
  };
}
