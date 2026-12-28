// Server-only: creates an order and its tickets inside a transaction, with stock checks.
import { fail, str } from '@pillar/core/route';
import { quote, drawFrom, paypalUsd, chargeCurrency } from './money.js';
import { orderRef, ticketCode, rand01 } from './codes.js';
import { nums } from './db.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/**
 * @param {import('@pillar/core/db').PgClient} c a client inside a transaction
 * @param {import('./types.js').TicketEvent} ev
 * @param {Record<string, unknown>} body the checkout form as sent: items, pay_currency, buyer_name,
 *   buyer_email, holders
 * @param {{ source?: 'online' | 'door' | 'comp', uid: number,
 *   payment?: { method: string, ref: string,
 *     verify: (usd: number) => Promise<import('./paypalVerify.js').PaymentStatus> } | null }} opts
 *   payment.verify gets the order total in US$ as this server works it out, asks PayPal about it,
 *   and returns 'verified' or 'unverified' (or throws when PayPal refuses it).
 */
export async function createOrder(c, ev, body, { source = 'online', uid, payment = null }) {
  const items = (Array.isArray(body.items) ? body.items : [])
    .map((/** @type {{ tier_id?: unknown, qty?: unknown }} */ i) => ({
      tier_id: Number.parseInt(/** @type {string} */ (i.tier_id), 10),
      qty: Number.parseInt(/** @type {string} */ (i.qty), 10),
    }))
    .filter((/** @type {{ tier_id: number, qty: number }} */ i) => i.qty > 0);
  if (!items.length) throw fail(400, 'Choose at least one ticket.');
  if (items.some((i) => !Number.isFinite(i.tier_id) || i.qty > 50))
    throw fail(400, 'Bad ticket selection.');
  const n = items.reduce((a, i) => a + i.qty, 0);
  if (n > 20) throw fail(400, 'One order can hold up to 20 tickets.');
  /** @type {import('./types.js').Cur} */
  const pay = chargeCurrency(body.pay_currency);
  const buyer_name = str(body.buyer_name, 80);
  if (!buyer_name) throw fail(400, "Enter the buyer's name.");
  const buyer_email = str(body.buyer_email, 120).toLowerCase();
  if (source === 'online' && !EMAIL.test(buyer_email))
    throw fail(400, 'Enter a valid email address for the tickets.');
  if (buyer_email && !EMAIL.test(buyer_email))
    throw fail(400, "That email address doesn't look right.");
  // Lock the event's tiers so two buyers can't take the last ticket at once.
  /** @type {import('./types.js').Tier[]} */
  const tiers = (
    await c.query('SELECT * FROM tk_tiers WHERE event_id = $1 ORDER BY id FOR UPDATE', [ev.id])
  ).rows.map(nums);
  const sold = Object.fromEntries(
    (
      await c.query(
        "SELECT tier_id, count(*)::int AS n FROM tk_tickets WHERE event_id = $1 AND status = 'valid' GROUP BY tier_id",
        [ev.id],
      )
    ).rows.map((r) => [r.tier_id, r.n]),
  );
  /** @type {{ t: import('./types.js').Tier, qty: number, price: number, currency: import('./types.js').Cur }[]} */
  const lines = [];
  for (const it of items) {
    const t = tiers.find((x) => x.id === it.tier_id);
    if (!t || (t.hidden && source === 'online'))
      throw fail(400, 'One of those tickets is no longer available.');
    if (it.qty > t.max_per_order && source === 'online')
      throw fail(400, `${t.name}: up to ${t.max_per_order} per order.`);
    const left = t.quantity - (sold[t.id] || 0);
    if (it.qty > left)
      throw fail(409, left > 0 ? `${t.name}: only ${left} left.` : `${t.name} is sold out.`);
    if (
      t.kind === 'mystery' &&
      !t.pool.some((p) => tiers.some((x) => x.id === p.tier_id) && p.weight > 0)
    )
      throw fail(400, `${t.name} has no prizes set up yet.`);
    lines.push({ t, qty: it.qty, price: source === 'comp' ? 0 : t.price, currency: t.currency });
  }
  const q = quote(
    lines.map((l) => ({ price: l.price, currency: l.currency, qty: l.qty })),
    pay,
    source === 'online'
      ? ev
      : { ...ev, fee_mode: /** @type {'absorb'} */ ('absorb'), processing_pct: 0 },
  );
  if (
    payment?.ref &&
    (await c.query('SELECT 1 FROM tk_orders WHERE payment_ref = $1', [payment.ref])).rows.length
  )
    throw fail(409, 'That PayPal payment has already been used for an order.');
  /** @type {number | null} */
  let payment_usd = null;
  let payment_status = '';
  if (payment) {
    payment_usd = paypalUsd(q.total, pay, ev.fx);
    if (!(payment_usd > 0)) throw fail(400, 'This order is free, so place it without PayPal.');
    payment_status = await payment.verify(payment_usd);
  }
  const o = (
    await c.query(
      `INSERT INTO tk_orders (user_id, event_id, ref, buyer_name, buyer_email, pay_currency, subtotal,
        buyer_fees, total, platform_fee, processing_fee, source, payment_method, payment_ref, payment_usd,
        payment_status)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
      [
        uid,
        ev.id,
        orderRef(),
        buyer_name,
        buyer_email,
        pay,
        q.subtotal,
        q.buyer_fees,
        q.total,
        q.platform_fee,
        q.processing_fee,
        source,
        payment?.method || 'demo',
        payment?.ref || '',
        payment_usd,
        payment_status,
      ],
    )
  ).rows[0];
  const holders = Array.isArray(body.holders) ? body.holders : [];
  /** @type {import('pg').QueryResultRow[]} */
  const tickets = [];
  let h = 0;
  for (const l of lines)
    for (let k = 0; k < l.qty; k++) {
      const pool =
        l.t.kind === 'mystery'
          ? l.t.pool.filter((p) => tiers.some((x) => x.id === p.tier_id))
          : null;
      const rev = pool ? drawFrom(pool, rand01()) : null;
      tickets.push(
        (
          await c.query(
            'INSERT INTO tk_tickets (user_id, event_id, order_id, tier_id, revealed_tier_id, code, price, currency, holder_name) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *',
            [
              uid,
              ev.id,
              o.id,
              l.t.id,
              rev,
              ticketCode(),
              l.price,
              l.currency,
              str(holders[h++], 80) || (h === 1 ? buyer_name : ''),
            ],
          )
        ).rows[0],
      );
    }
  return { order: nums(o), tickets: tickets.map(nums) };
}
/**
 * An order and its tickets for the buyer's ticket page.
 * @param {string} ref
 * @param {import('@pillar/core/db').Db['q']} q runs the query
 */
export async function orderView(ref, q) {
  const o = (
    await q(
      'SELECT o.*, e.name AS event_name, e.venue, e.city, e.starts_at, e.ends_at, e.color, e.slug FROM tk_orders o JOIN tk_events e ON e.id = o.event_id WHERE o.ref = $1',
      [ref],
    )
  )[0];
  if (!o) return null;
  const tickets = await q(
    `SELECT k.id, k.code, k.status, k.checked_in_at, k.holder_name, k.price, k.currency, t.name AS tier, t.kind, t.perks, r.name AS revealed, r.perks AS revealed_perks
    FROM tk_tickets k LEFT JOIN tk_tiers t ON t.id = k.tier_id LEFT JOIN tk_tiers r ON r.id = k.revealed_tier_id WHERE k.order_id = $1 ORDER BY k.id`,
    [o.id],
  );
  return { order: nums(o), tickets: tickets.map(nums) };
}
