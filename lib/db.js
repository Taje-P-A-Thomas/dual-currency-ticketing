import { createDb } from '@pillar/core/db';
import { OWNED } from './owned.js';
import { rng } from '@pillar/core/fmt';
import { EVENTS, FIRST, LAST } from './seeddata.js';
import { quote, drawFrom } from './money.js';
import { eventSlug, orderRef, ticketCode } from './codes.js';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS tk_events (
  id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES tk_users(id) ON DELETE CASCADE, slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL, venue TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '',
  starts_at TIMESTAMPTZ NOT NULL, ends_at TIMESTAMPTZ NOT NULL, status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','on_sale','closed')),
  fx REAL NOT NULL DEFAULT 157, platform_fee_pct REAL NOT NULL DEFAULT 5, platform_fee_fixed_jmd REAL NOT NULL DEFAULT 100, processing_pct REAL NOT NULL DEFAULT 3.5,
  fee_mode TEXT NOT NULL DEFAULT 'pass' CHECK (fee_mode IN ('pass','absorb')), spread_pct REAL NOT NULL DEFAULT 1.5, color TEXT NOT NULL DEFAULT '#6d28d9',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS tk_tiers (
  id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES tk_users(id) ON DELETE CASCADE, event_id INT NOT NULL REFERENCES tk_events(id) ON DELETE CASCADE,
  name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'standard' CHECK (kind IN ('standard','vip','mystery')), currency TEXT NOT NULL DEFAULT 'JMD' CHECK (currency IN ('JMD','USD')),
  price NUMERIC(12,2) NOT NULL DEFAULT 0, quantity INT NOT NULL DEFAULT 100, max_per_order INT NOT NULL DEFAULT 8, perks TEXT NOT NULL DEFAULT '',
  pool JSONB NOT NULL DEFAULT '[]', position INT NOT NULL DEFAULT 0, hidden BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE TABLE IF NOT EXISTS tk_recipients (
  id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES tk_users(id) ON DELETE CASCADE, event_id INT NOT NULL REFERENCES tk_events(id) ON DELETE CASCADE,
  name TEXT NOT NULL, role TEXT NOT NULL DEFAULT '', pct REAL NOT NULL DEFAULT 0, currency TEXT NOT NULL DEFAULT 'JMD' CHECK (currency IN ('JMD','USD'))
);
CREATE TABLE IF NOT EXISTS tk_orders (
  id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES tk_users(id) ON DELETE CASCADE, event_id INT NOT NULL REFERENCES tk_events(id) ON DELETE CASCADE,
  ref TEXT NOT NULL UNIQUE, buyer_name TEXT NOT NULL, buyer_email TEXT NOT NULL DEFAULT '', pay_currency TEXT NOT NULL CHECK (pay_currency IN ('JMD','USD')),
  subtotal NUMERIC(14,2) NOT NULL, buyer_fees NUMERIC(14,2) NOT NULL DEFAULT 0, total NUMERIC(14,2) NOT
  NULL, platform_fee NUMERIC(14,2) NOT NULL DEFAULT 0, processing_fee NUMERIC(14,2) NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'online' CHECK (source IN ('online','door','comp')), status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('paid','refunded')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(), refunded_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS tk_orders_event ON tk_orders (event_id, created_at);
-- How an online order was paid: 'demo' (simulated) or 'paypal_sandbox' (PayPal test money), with PayPal's order id.
ALTER TABLE tk_orders ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'demo';
ALTER TABLE tk_orders ADD COLUMN IF NOT EXISTS payment_ref TEXT NOT NULL DEFAULT '';
ALTER TABLE tk_orders ADD COLUMN IF NOT EXISTS payment_usd NUMERIC(14,2);
CREATE UNIQUE INDEX IF NOT EXISTS tk_orders_payment_ref ON tk_orders (payment_ref) WHERE payment_ref <> '';
-- For PayPal orders, the server's check with PayPal: 'verified' (PayPal confirmed the exact US$ total) or
-- 'unverified' (PayPal couldn't be asked; the order is kept but not counted as paid). Empty for other orders.
ALTER TABLE tk_orders ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS tk_tickets (
  id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES tk_users(id) ON DELETE CASCADE, event_id INT NOT NULL REFERENCES tk_events(id) ON DELETE CASCADE,
  order_id INT NOT NULL REFERENCES tk_orders(id) ON DELETE CASCADE, tier_id INT REFERENCES tk_tiers(id) ON DELETE SET NULL, revealed_tier_id INT REFERENCES tk_tiers(id) ON DELETE SET NULL,
  code TEXT NOT NULL UNIQUE, price NUMERIC(12,2) NOT NULL, currency TEXT NOT NULL, holder_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'valid' CHECK (status IN ('valid','void')), checked_in_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS tk_tickets_event ON tk_tickets (event_id, tier_id);
CREATE INDEX IF NOT EXISTS tk_tickets_order ON tk_tickets (order_id);
CREATE TABLE IF NOT EXISTS tk_scans (
  id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES tk_users(id) ON DELETE CASCADE, event_id INT NOT NULL REFERENCES tk_events(id) ON DELETE CASCADE,
  ticket_id INT REFERENCES tk_tickets(id) ON DELETE SET NULL, code TEXT NOT NULL, result TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tk_scans_event ON tk_scans (event_id, at DESC);
`;
/** The event columns a promoter can set, in the order the INSERT and UPDATE queries list them. */
/** @type {(keyof ReturnType<typeof import('./fields.js').eventFields>)[]} */
export const EVENT_COLS = [
  'name',
  'venue',
  'city',
  'description',
  'starts_at',
  'ends_at',
  'status',
  'fx',
  'platform_fee_pct',
  'platform_fee_fixed_jmd',
  'processing_pct',
  'fee_mode',
  'spread_pct',
  'color',
];

/**
 * @param {import('@pillar/core/db').PgClient} c
 * @param {number} uid
 * @param {import('./seeddata.js').SeedEvent} E
 * @param {() => number} R random numbers from 0 to 1
 */
async function seedEvent(c, uid, E, R) {
  const DAY = 864e5;
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const start = new Date(today.getTime() + E.day * DAY + (E.hour + 5) * 36e5);
  const end = new Date(start.getTime() + E.hours * 36e5);
  const ev = (
    await c.query(
      `INSERT INTO tk_events (user_id, slug, ${EVENT_COLS.join(', ')}) VALUES ($1, $2, ${EVENT_COLS.map((_, i) => `$${i + 3}`).join(', ')}) RETURNING *`,
      [
        uid,
        eventSlug(E.name),
        E.name,
        E.venue,
        E.city,
        E.description,
        start,
        end,
        E.status,
        ...[
          'fx',
          'platform_fee_pct',
          'platform_fee_fixed_jmd',
          'processing_pct',
          'fee_mode',
          'spread_pct',
        ].map((k) => E.settings[/** @type {keyof import('./types.js').Settings} */ (k)]),
        E.color,
      ],
    )
  ).rows[0];
  /** @type {import('./types.js').Tier[]} */
  const tiers = [];
  for (const [i, [name, kind, currency, price, quantity, max, perks]] of E.tiers.entries())
    tiers.push(
      (
        await c.query(
          'INSERT INTO tk_tiers (user_id, event_id, name, kind, currency, price, quantity, max_per_order, perks, position) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *',
          [uid, ev.id, name, kind, currency, price, quantity, max, perks, i],
        )
      ).rows[0],
    );
  const myst = tiers.find((t) => t.kind === 'mystery');
  if (myst && E.pool) {
    myst.pool = E.pool.map(([i, w]) => ({ tier_id: tiers[i].id, weight: w }));
    await c.query('UPDATE tk_tiers SET pool = $1 WHERE id = $2', [
      JSON.stringify(myst.pool),
      myst.id,
    ]);
  }
  for (const [name, role, pct, cur] of E.recipients)
    await c.query(
      'INSERT INTO tk_recipients (user_id, event_id, name, role, pct, currency) VALUES ($1,$2,$3,$4,$5,$6)',
      [uid, ev.id, name, role, pct, cur],
    );
  if (!E.sold) return;
  // Build orders until each tier reaches roughly its target sell-through.
  const sold = E.sold;
  const left = tiers.map((t) => Math.round(t.quantity * sold * (0.75 + R() * 0.3)));
  const saleStart = today.getTime() - (E.day < 0 ? 60 - E.day : 40) * DAY;
  const saleEnd = Math.min(Date.now() - 36e5, start.getTime());
  /** @type {unknown[][]} order rows */
  const O = [];
  /** @type {unknown[][]} ticket rows */
  const T = [];
  /** @type {string[][]} scans: code, result, time */
  const S = [];
  while (left.some((x) => x > 0)) {
    const avail = left.map((x, i) => (x > 0 ? x : 0));
    const tot = avail.reduce((a, b) => a + b, 0);
    let pick = R() * tot,
      ti = 0;
    while (pick > avail[ti]) {
      pick -= avail[ti];
      ti++;
    }
    const t = tiers[ti];
    const qty = Math.max(1, Math.min(left[ti], t.max_per_order, 1 + Math.floor(R() ** 1.8 * 4)));
    left[ti] -= qty;
    const u = R();
    const src = E.day < 0 && u < 0.07 ? 'door' : u > 0.97 ? 'comp' : 'online';
    /** @type {import('./types.js').Cur} */
    const pay = t.currency === 'USD' ? (R() < 0.85 ? 'USD' : 'JMD') : R() < 0.93 ? 'JMD' : 'USD';
    const q =
      src === 'comp'
        ? quote([], pay, ev)
        : quote(
            [{ price: +t.price, currency: t.currency, qty }],
            pay,
            src === 'door' ? { ...ev, fee_mode: /** @type {'absorb'} */ ('absorb') } : ev,
          );
    // Sales ramp up towards the event; door sales happen on the night.
    const at =
      src === 'door'
        ? new Date(start.getTime() + R() * 2.5 * 36e5)
        : new Date(saleStart + (saleEnd - saleStart) * Math.sqrt(R()));
    const refunded = src === 'online' && R() < 0.02;
    const fn = FIRST[Math.floor(R() * FIRST.length)],
      ln = LAST[Math.floor(R() * LAST.length)];
    const ref = orderRef();
    O.push([
      ref,
      `${fn} ${ln}`,
      src === 'door' ? '' : `${fn}.${ln}${Math.floor(R() * 90 + 10)}@example.com`.toLowerCase(),
      pay,
      q.subtotal,
      q.buyer_fees,
      q.total,
      q.platform_fee,
      q.processing_fee,
      src,
      refunded ? 'refunded' : 'paid',
      at.toISOString(),
      refunded ? new Date(at.getTime() + 3 * DAY).toISOString() : null,
    ]);
    for (let k = 0; k < qty; k++) {
      const rev = t.kind === 'mystery' ? drawFrom(t.pool, R()) : null;
      const valid = !refunded;
      const chk =
        valid && E.checked && R() < E.checked
          ? new Date(start.getTime() + R() * 3 * 36e5).toISOString()
          : null;
      const code = ticketCode();
      T.push([
        ref,
        t.id,
        rev,
        code,
        src === 'comp' ? 0 : +t.price,
        t.currency,
        k === 0 ? `${fn} ${ln}` : '',
        valid ? 'valid' : 'void',
        chk,
      ]);
      if (chk) S.push([code, 'ok', chk]);
    }
  }
  /** @param {unknown[][]} A @param {number} i */
  const col = (A, i) => A.map((r) => r[i]);
  await c.query(
    `INSERT INTO tk_orders (user_id, event_id, ref, buyer_name, buyer_email, pay_currency, subtotal, buyer_fees, total, platform_fee, processing_fee, source, status, created_at, refunded_at)
    SELECT $1, $2, * FROM unnest($3::text[], $4::text[], $5::text[], $6::text[], $7::numeric[], $8::numeric[],
    $9::numeric[], $10::numeric[], $11::numeric[], $12::text[], $13::text[], $14::timestamptz[], $15::timestamptz[])`,
    [uid, ev.id, ...O[0].map((_, i) => col(O, i))],
  );
  await c.query(
    `INSERT INTO tk_tickets (user_id, event_id, order_id, tier_id, revealed_tier_id, code, price, currency, holder_name, status, checked_in_at)
    SELECT $1, $2, o.id, t.tier, t.rev, t.code, t.price, t.cur, t.holder, t.st, t.chk FROM unnest($3::text[], $4::int[], $5::int[],
    $6::text[], $7::numeric[], $8::text[], $9::text[], $10::text[], $11::timestamptz[]) AS t(ref, tier, rev, code, price, cur, holder, st, chk)
    JOIN tk_orders o ON o.ref = t.ref`,
    [uid, ev.id, ...T[0].map((_, i) => col(T, i))],
  );
  if (S.length) {
    // A few problem scans at the gate: repeats and codes that don't exist.
    for (let k = 0; k < Math.round(S.length * 0.02); k++) {
      const s = S[Math.floor(R() * S.length)];
      S.push([s[0], 'duplicate', new Date(new Date(s[2]).getTime() + 6e5).toISOString()]);
    }
    for (let k = 0; k < 6; k++)
      S.push([
        `TK-FAKE-${10000 + k}`,
        'unknown',
        new Date(start.getTime() + R() * 2 * 36e5).toISOString(),
      ]);
    await c.query(
      `INSERT INTO tk_scans (user_id, event_id, ticket_id, code, result, at)
      SELECT $1, $2, tk.id, s.code, s.res, s.at FROM unnest($3::text[], $4::text[], $5::timestamptz[]) AS s(code, res, at) LEFT JOIN tk_tickets tk ON tk.code = s.code`,
      [uid, ev.id, col(S, 0), col(S, 1), col(S, 2)],
    );
  }
}
/** @type {import('@pillar/core/db').SeedUser} */
export async function seedUser(c, uid) {
  const R = rng(uid * 7919 + 3);
  for (const E of EVENTS) await seedEvent(c, uid, E, R);
}
export const db = createDb({
  app: 'ticketing-engine',
  prefix: 'tk_',
  schema: SCHEMA,
  seedUser,
  owned: OWNED,
});
/** @template T @param {T} x @returns {T} */
export const plain = (x) => JSON.parse(JSON.stringify(x));
const NUMS = [
  'price',
  'subtotal',
  'buyer_fees',
  'total',
  'platform_fee',
  'processing_fee',
  'fx',
  'platform_fee_pct',
  'platform_fee_fixed_jmd',
  'processing_pct',
  'spread_pct',
  'pct',
  'payment_usd',
];
/**
 * The record with its NUMERIC columns (which Postgres sends as text) as numbers, as plain JSON.
 * @template T
 * @param {T} o
 * @returns {T}
 */
export const nums = (o) => {
  const r = /** @type {Record<string, unknown>} */ ({ ...o });
  for (const k of NUMS) if (r[k] != null) r[k] = +r[k];
  return /** @type {T} */ (plain(r));
};

// Tiers with live counts. Sold counts valid tickets; mystery tickets also count toward the tier they revealed as.
/**
 * @param {number} eventId
 * @param {import('@pillar/core/db').Db['q']} [q] runs the query
 * @returns {Promise<import('./types.js').TierRow[]>}
 */
export async function tiersFor(eventId, q = db.q) {
  return (
    await q(
      `SELECT t.*, (SELECT count(*)::int FROM tk_tickets k WHERE k.tier_id = t.id AND k.status = 'valid') AS sold,
      (SELECT count(*)::int FROM tk_tickets k WHERE k.tier_id = t.id AND k.status = 'valid' AND k.checked_in_at IS NOT NULL) AS checked_in
    FROM tk_tiers t WHERE t.event_id = $1 ORDER BY t.position, t.id`,
      [eventId],
    )
  ).map(nums);
}
/** @param {number} uid @returns {Promise<import('./types.js').EventRow[]>} */
export async function listEvents(uid) {
  return (
    await db.q(
      `SELECT e.*, (SELECT count(*)::int FROM tk_tickets k WHERE k.event_id = e.id AND k.status = 'valid') AS sold,
      (SELECT coalesce(sum(quantity),0)::int FROM tk_tiers t WHERE t.event_id = e.id) AS capacity,
      (SELECT count(*)::int FROM tk_tickets k WHERE k.event_id = e.id AND k.checked_in_at IS NOT NULL AND k.status = 'valid') AS checked_in,
      (SELECT coalesce(sum(CASE WHEN o.pay_currency = 'USD' THEN o.subtotal * e.fx ELSE o.subtotal END),0)::float FROM tk_orders o WHERE o.event_id = e.id AND o.status = 'paid') AS sales_jmd
    FROM tk_events e WHERE e.user_id = $1 ORDER BY e.starts_at`,
      [uid],
    )
  ).map(nums);
}
/** @param {number} uid @param {number} id @returns {Promise<import('./types.js').EventData | null>} */
export async function getEvent(uid, id) {
  const e = await db.one('SELECT * FROM tk_events WHERE id = $1 AND user_id = $2', [id, uid]);
  if (!e) return null;
  const [tiers, recipients, daily, reveals] = await Promise.all([
    tiersFor(id),
    db.q('SELECT * FROM tk_recipients WHERE event_id = $1 ORDER BY id', [id]),
    db.q(
      `SELECT day, count(*)::int AS orders, sum(n)::int AS tickets, sum(jmd)::float AS sales_jmd FROM (
        SELECT to_char((o.created_at AT TIME ZONE 'America/Jamaica')::date, 'YYYY-MM-DD') AS day, (SELECT count(*) FROM tk_tickets k WHERE k.order_id = o.id) AS n,
          CASE WHEN o.pay_currency = 'USD' THEN o.subtotal * $2 ELSE o.subtotal END AS jmd FROM tk_orders o WHERE o.event_id = $1 AND o.status = 'paid') d GROUP BY day ORDER BY day`,
      [id, e.fx],
    ),
    db.q(
      "SELECT tier_id, revealed_tier_id, count(*)::int AS n FROM tk_tickets WHERE event_id = $1 AND revealed_tier_id IS NOT NULL AND status = 'valid' GROUP BY 1, 2",
      [id],
    ),
  ]);
  return {
    event: nums(e),
    tiers,
    recipients: recipients.map(nums),
    daily: plain(daily),
    reveals: plain(reveals),
  };
}
/**
 * One page of an event's orders, newest first.
 * @param {number} eventId
 * @param {{ q?: string, page?: number, status?: string }} [opts] search text, page from 1, status or source
 * @returns {Promise<{ total: number, per: number, page: number, orders: import('./types.js').OrderRow[] }>}
 */
export async function ordersFor(eventId, { q = '', page = 1, status = '' } = {}) {
  const per = 25;
  /** @type {unknown[]} */
  const args = [eventId];
  let where = 'o.event_id = $1';
  if (q) {
    args.push(`%${q}%`);
    where +=
      ` AND (o.buyer_name ILIKE $${args.length} OR o.buyer_email ILIKE $${args.length} ` +
      `OR o.ref ILIKE $${args.length} OR EXISTS (SELECT 1 FROM tk_tickets k WHERE k.order_id ` +
      `= o.id AND k.code ILIKE $${args.length}))`;
  }
  if (['paid', 'refunded'].includes(status)) {
    args.push(status);
    where += ` AND o.status = $${args.length}`;
  }
  if (['door', 'comp', 'online'].includes(status)) {
    args.push(status);
    where += ` AND o.source = $${args.length}`;
  }
  const { n } = await db.one(`SELECT count(*)::int AS n FROM tk_orders o WHERE ${where}`, args);
  const rows = await db.q(
    `SELECT o.*, (SELECT json_agg(json_build_object('id', k.id, 'code', k.code, 'tier_id', k.tier_id, 'revealed_tier_id', k.revealed_tier_id, 'status',
      k.status, 'checked_in_at', k.checked_in_at, 'price', k.price, 'currency', k.currency) ORDER BY k.id) FROM tk_tickets k WHERE k.order_id = o.id) AS tickets
    FROM tk_orders o WHERE ${where} ORDER BY o.created_at DESC LIMIT ${per} OFFSET ${(Math.max(1, page) - 1) * per}`,
    args,
  );
  return { total: n, per, page: Math.max(1, page), orders: rows.map(nums) };
}
