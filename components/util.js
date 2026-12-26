import { F, noSept } from '@pillar/core/fmt';
export const money = (v, c, d) =>
  Number.isFinite(v) ? F.m(v, c, d ?? (c === 'USD' ? 2 : 0)) : '—';
export const n0 = (v) => (Number.isFinite(v) ? Math.round(v).toLocaleString() : '—');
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
export const STATUS = {
  draft: ['', 'Draft'],
  on_sale: ['ok', 'On sale'],
  closed: ['warn', 'Closed'],
};
// <input type="datetime-local"> works in local time; the app treats every time as Jamaica time (UTC-5, no DST).
export const toLocalInput = (iso) =>
  new Date(new Date(iso).getTime() - 5 * 36e5).toISOString().slice(0, 16);
export const fromLocalInput = (v) => (v ? new Date(`${v}:00-05:00`).toISOString() : '');
