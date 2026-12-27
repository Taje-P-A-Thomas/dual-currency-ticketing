import crypto from 'node:crypto';
const AL = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
/** @param {number} n */
export const randCode = (n) => {
  const b = crypto.randomBytes(n);
  let s = '';
  for (let i = 0; i < n; i++) s += AL[b[i] % 32];
  return s;
};
export const ticketCode = () => `TK-${randCode(4)}-${randCode(5)}`;
export const orderRef = () => randCode(12);
/** @param {string} s */
export const slugify = (s) =>
  String(s)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'event';
/** @param {string} name */
export const eventSlug = (name) => `${slugify(name)}-${randCode(5).toLowerCase()}`;
export const rand01 = () => crypto.randomInt(0, 2 ** 32) / 2 ** 32;
/** A typed or scanned ticket code in its TK-XXXX-XXXXX form. @param {unknown} s */
export const normCode = (s) =>
  String(s || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/^TK/, '')
    .replace(/^(.{4})(.{5})$/, 'TK-$1-$2');
