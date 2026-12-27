import { str, num, fail } from '@pillar/core/route';
/** @param {unknown} v @param {number} d @param {number} lo @param {number} hi */
const clamp = (v, d, lo, hi) => Math.min(hi, Math.max(lo, num(v, d)));
/** @param {unknown} v @param {string} label @returns {string} */
const when = (v, label) => {
  const d = new Date(/** @type {string} */ (v));
  if (!v || Number.isNaN(d.getTime())) throw fail(400, `${label} is not a valid date and time.`);
  return d.toISOString();
};
/**
 * An event's fields from a request body, checked and kept in range.
 * @param {Record<string, unknown>} b
 * @param {Partial<import('./types.js').TicketEvent>} [cur]
 */
export function eventFields(b, cur = {}) {
  /** @type {Record<string, unknown>} */
  const v = { ...cur, ...b };
  const name = str(v.name, 100);
  if (!name) throw fail(400, 'Name the event.');
  const starts_at = when(v.starts_at, 'Start');
  const ends_at = v.ends_at
    ? when(v.ends_at, 'End')
    : new Date(new Date(starts_at).getTime() + 5 * 36e5).toISOString();
  if (ends_at <= starts_at) throw fail(400, 'The event has to end after it starts.');
  return {
    name,
    venue: str(v.venue, 100),
    city: str(v.city, 60),
    description: str(v.description, 2000),
    starts_at,
    ends_at,
    status: /** @type {import('./types.js').TicketEvent['status']} */ (
      ['draft', 'on_sale', 'closed'].includes(/** @type {string} */ (v.status)) ? v.status : 'draft'
    ),
    fx: clamp(v.fx, 157, 1, 10000),
    platform_fee_pct: clamp(v.platform_fee_pct, 5, 0, 50),
    platform_fee_fixed_jmd: clamp(v.platform_fee_fixed_jmd, 100, 0, 1e5),
    processing_pct: clamp(v.processing_pct, 3.5, 0, 20),
    fee_mode: /** @type {'pass' | 'absorb'} */ (v.fee_mode === 'absorb' ? 'absorb' : 'pass'),
    spread_pct: clamp(v.spread_pct, 1.5, 0, 20),
    color: /^#[0-9a-f]{6}$/i.test(/** @type {string} */ (v.color || ''))
      ? /** @type {string} */ (v.color)
      : '#6d28d9',
  };
}
/**
 * @param {Record<string, unknown>} b
 * @param {Partial<import('./types.js').Tier>} [cur]
 */
export function tierFields(b, cur = {}) {
  /** @type {Record<string, unknown>} */
  const v = { ...cur, ...b };
  const name = str(v.name, 60);
  if (!name) throw fail(400, 'Name the ticket tier.');
  const pool = (Array.isArray(v.pool) ? v.pool : [])
    .map((/** @type {{ tier_id?: unknown, weight?: unknown }} */ p) => ({
      tier_id: Number.parseInt(/** @type {string} */ (p.tier_id), 10),
      weight: clamp(p.weight, 0, 0, 1000),
    }))
    .filter(
      (/** @type {import('./types.js').PoolEntry} */ p) =>
        Number.isFinite(p.tier_id) && p.weight > 0,
    )
    .slice(0, 10);
  return {
    name,
    kind: /** @type {import('./types.js').Tier['kind']} */ (
      ['standard', 'vip', 'mystery'].includes(/** @type {string} */ (v.kind)) ? v.kind : 'standard'
    ),
    currency: /** @type {import('./types.js').Cur} */ (v.currency === 'USD' ? 'USD' : 'JMD'),
    price: Math.round(clamp(v.price, 0, 0, 1e7) * 100) / 100,
    quantity: Math.round(clamp(v.quantity, 100, 0, 200000)),
    max_per_order: Math.round(clamp(v.max_per_order, 8, 1, 20)),
    perks: str(v.perks, 300),
    pool,
    hidden: !!v.hidden,
  };
}
/**
 * @param {Record<string, unknown>} b
 * @param {Partial<import('./types.js').Recipient>} [cur]
 */
export function recipientFields(b, cur = {}) {
  /** @type {Record<string, unknown>} */
  const v = { ...cur, ...b };
  const name = str(v.name, 80);
  if (!name) throw fail(400, 'Name who gets paid.');
  return {
    name,
    role: str(v.role, 40),
    pct: clamp(v.pct, 0, 0, 100),
    currency: /** @type {import('./types.js').Cur} */ (v.currency === 'USD' ? 'USD' : 'JMD'),
  };
}
