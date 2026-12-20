// Local-time date helpers. NEVER use toISOString().slice(0,10) for "today":
// it returns the UTC date, which is the previous day in Pakistan (UTC+5) between 00:00 and 05:00.

const pad = (n: number) => String(n).padStart(2, '0');

/** YYYY-MM-DD in the device's local time zone. */
export function localDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** HH:mm in local time. */
export function localTime(d: Date = new Date()): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** YYYY-MM for the given local date. */
export function localMonth(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** Parse YYYY-MM-DD as a local Date (midnight). */
export function parseLocalDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** Add days to a YYYY-MM-DD string, returns YYYY-MM-DD. */
export function addDays(s: string, days: number): string {
  const d = parseLocalDate(s);
  d.setDate(d.getDate() + days);
  return localDate(d);
}

const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

/** Stable display only. Keep ISO values for sorting, calculations and storage. */
export function displayDate(iso: string, ...options: [lang?: string, withYear?: boolean]): string {
  void options;
  const month = months[Number(iso.slice(5,7))-1];
  if (!month) return iso;
  return (iso.length > 7 ? iso.slice(8,10) + '-' : '') + month + '-' + iso.slice(0,4);
}
