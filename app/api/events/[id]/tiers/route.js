import { handler, int, str, fail } from '@pillar/core/route';
import { db, nums, plain } from '@/lib/db';
import { tierFields } from '@/lib/fields';
import { tiersFor } from '@/lib/db';
export const dynamic = 'force-dynamic';
export const POST = handler(db, async ({ user, params, body }) => {
  const ev = await db.one('SELECT * FROM tk_events WHERE id = $1 AND user_id = $2', [
    int(params.id),
    user.id,
  ]);
  if (!ev) throw fail(404, 'Event not found.');
  const { n } = await db.one('SELECT count(*)::int AS n FROM tk_tiers WHERE event_id = $1', [
    ev.id,
  ]);
  if (n >= 12) throw fail(400, 'An event can have up to 12 ticket tiers.');
  const t = tierFields(body);
  t.pool = [];
  const r = await db.one(
    'INSERT INTO tk_tiers (user_id, event_id, name, kind, currency, price, quantity, max_per_order, perks, pool, position) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id',
    [
      user.id,
      ev.id,
      t.name,
      t.kind,
      t.currency,
      t.price,
      t.quantity,
      t.max_per_order,
      t.perks,
      '[]',
      n,
    ],
  );
  return { tier: (await tiersFor(ev.id)).find((x) => x.id === r.id) };
});
