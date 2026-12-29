/*
 * Viewing scheduling (B5), shared by the server, the broker inbox and the buyer's Saved › Enquiries.
 * All times are stored as UTC ISO strings and shown in Dubai time (UTC+4, no daylight saving), whatever
 * the viewer's own time zone is.
 */

export type ViewingSlot = { start: string; end: string };
export type ViewingState = 'requested' | 'proposed' | 'confirmed' | 'reschedule_requested' | 'cancelled';
export type Viewing = {
  state: ViewingState;
  slots: ViewingSlot[];
  confirmed: ViewingSlot | null;
  note: string;
  cancelledBy: 'buyer' | 'broker' | null;
  updatedAt: string;
  history: { at: string; by: 'buyer' | 'broker'; action: string }[];
};

export const DUBAI_TZ = 'Asia/Dubai';
export const VIEWING_DURATIONS = [30, 45, 60, 90];
export const MAX_SLOTS = 3;

export const ENQUIRY_STATUS_LABELS: Record<string, string> = {
  new: 'New',
  in_progress: 'In progress',
  replied: 'Replied',
  closed: 'Closed',
};

/** What the buyer sees for each enquiry status. */
export const BUYER_STATUS_LABELS: Record<string, string> = {
  new: 'Sent · not opened yet',
  in_progress: 'Broker is working on it',
  replied: 'Broker replied',
  closed: 'Closed',
};

export const VIEWING_STATE_LABELS: Record<ViewingState, string> = {
  requested: 'Viewing requested',
  proposed: 'Times proposed',
  confirmed: 'Viewing confirmed',
  reschedule_requested: 'Reschedule requested',
  cancelled: 'Viewing cancelled',
};

/** `2027-01-05T10:30` entered as Dubai time → UTC ISO string, or null when invalid. */
export function dubaiLocalToIso(local: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(local || ''))) return null;
  const date = new Date(`${local}:00+04:00`);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

/** UTC ISO → `YYYY-MM-DDTHH:mm` in Dubai time, for a datetime-local input. */
export function isoToDubaiLocal(iso: string) {
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? new Date(t + 4 * 3600 * 1000).toISOString().slice(0, 16) : '';
}

/** “Tue 6 Jan 2027, 10:30–11:30 (Dubai time)”. */
export function fmtSlot(slot: ViewingSlot | null | undefined) {
  if (!slot) return '';
  const start = new Date(slot.start);
  const end = new Date(slot.end);
  if (!Number.isFinite(start.getTime())) return '';
  const day = start.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: DUBAI_TZ });
  const time = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: DUBAI_TZ });
  return `${day}, ${time(start)}${Number.isFinite(end.getTime()) ? '–' + time(end) : ''} (Dubai time)`;
}

const icsDate = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsText = (value: string) =>
  String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/([,;])/g, '\\$1');
/** Lines longer than 75 octets are folded (RFC 5545 §3.1). */
const fold = (line: string) => line.match(/.{1,73}/g)!.join('\r\n ');

/** An iCalendar invite for a confirmed viewing. `sequence` grows with each reschedule so calendars update it. */
export function viewingIcs({
  uid,
  slot,
  title,
  description = '',
  location = '',
  url = '',
  sequence = 0,
  cancelled = false,
}: {
  uid: string;
  slot: ViewingSlot;
  title: string;
  description?: string;
  location?: string;
  url?: string;
  sequence?: number;
  cancelled?: boolean;
}) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Emirate08//Viewings//EN',
    'CALSCALE:GREGORIAN',
    `METHOD:${cancelled ? 'CANCEL' : 'PUBLISH'}`,
    'BEGIN:VEVENT',
    `UID:${uid}@emirate08`,
    `DTSTAMP:${icsDate(new Date().toISOString())}`,
    `DTSTART:${icsDate(slot.start)}`,
    `DTEND:${icsDate(slot.end)}`,
    `SEQUENCE:${sequence}`,
    `STATUS:${cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
    `SUMMARY:${icsText(title)}`,
    ...(description ? [`DESCRIPTION:${icsText(description)}`] : []),
    ...(location ? [`LOCATION:${icsText(location)}`] : []),
    ...(url ? [`URL:${url}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}

/** Browser download of an .ics file. */
export function downloadIcs(filename: string, ics: string) {
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
