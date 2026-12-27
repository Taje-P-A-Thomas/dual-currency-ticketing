import { F, noSept } from '@pillar/core/fmt';
/** @param {number} v @param {import('@/lib/types').Cur} c @param {number} [d] decimals */
export const money = (v, c, d) =>
  Number.isFinite(v) ? F.m(v, c, d ?? (c === 'USD' ? 2 : 0)) : '—';
/** @param {number} v */
export const n0 = (v) => (Number.isFinite(v) ? Math.round(v).toLocaleString() : '—');
/** @param {string | number | Date} d @param {Intl.DateTimeFormatOptions} [o] */
export const when = (d, o = {}) =>
  noSept(
    new Date(d).toLocaleString('en-JM', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: 'America/Jamaica',
      ...o,
    }),
  );
/** @param {string | number | Date} d */
export const day = (d) =>
  noSept(
    new Date(d).toLocaleDateString('en-JM', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'America/Jamaica',
    }),
  );
/** @type {Record<import('@/lib/types').TicketEvent['status'], [string, string]>} tone, label */
export const STATUS = {
  draft: ['', 'Draft'],
  on_sale: ['ok', 'On sale'],
  closed: ['warn', 'Closed'],
};
// <input type="datetime-local"> works in local time; the app treats every time as Jamaica time (UTC-5, no DST).
/** @param {string | number | Date} iso */
export const toLocalInput = (iso) =>
  new Date(new Date(iso).getTime() - 5 * 36e5).toISOString().slice(0, 16);
/** @param {string} v */
export const fromLocalInput = (v) => (v ? new Date(`${v}:00-05:00`).toISOString() : '');
