import { handler, int, str, fail } from '@pillar/core/route';
import { db, nums, plain } from '@/lib/db';
import { tierFields } from '@/lib/fields';
import { tiersFor } from '@/lib/db';
export const dynamic = 'force-dynamic';
export const PATCH = handler(db, async ({ user, params, body }) => {
  const cur = await db.one('SELECT * FROM tk_tiers WHERE id = $1 AND user_id = $2', [
    int(params.id),
    user.id,
  ]);
  if (!cur) throw fail(404, 'Tier not found.');
  const t = tierFields(body, nums(cur));
  const { sold } = await db.one(
    "SELECT count(*)::int AS sold FROM tk_tickets WHERE tier_id = $1 AND status = 'valid'",
    [cur.id],
  );
  if (t.quantity < sold)
    throw fail(400, `${sold} are already sold, so the quantity can't go below that.`);
  if (sold && (t.price !== +cur.price || t.currency !== cur.currency))
    throw fail(
      409,
      'Tickets in this tier are already sold. Add a new tier for a new price instead.',
    );
  if (sold && t.kind !== cur.kind)
    throw fail(409, 'Tickets in this tier are already sold, so its kind is fixed.');
  if (t.kind === 'mystery') {
    const ids = (
      await db.q("SELECT id FROM tk_tiers WHERE event_id = $1 AND id <> $2 AND kind <> 'mystery'", [
        cur.event_id,
        cur.id,
      ])
    ).map((r) => r.id);
    if (t.pool.some((p) => !ids.includes(p.tier_id)))
      throw fail(400, 'A mystery box can only reveal other, non-mystery tiers of this event.');
  } else t.pool = [];
  await db.q(
    'UPDATE tk_tiers SET name=$1, kind=$2, currency=$3, price=$4, quantity=$5, max_per_order=$6, perks=$7, pool=$8, hidden=$9 WHERE id=$10',
    [
      t.name,
      t.kind,
      t.currency,
      t.price,
      t.quantity,
      t.max_per_order,
      t.perks,
      JSON.stringify(t.pool),
      t.hidden,
      cur.id,
    ],
  );
  return { tier: (await tiersFor(cur.event_id)).find((x) => x.id === cur.id) };
});
export const DELETE = handler(db, async ({ user, params }) => {
  const cur = await db.one('SELECT * FROM tk_tiers WHERE id = $1 AND user_id = $2', [
    int(params.id),
    user.id,
  ]);
  if (!cur) throw fail(404, 'Tier not found.');
  const { n } = await db.one(
    'SELECT count(*)::int AS n FROM tk_tickets WHERE tier_id = $1 OR revealed_tier_id = $1',
    [cur.id],
  );
  if (n) throw fail(409, 'Tickets exist for this tier. Hide it from sale instead.');
  await db.tx(async (c) => {
    await c.query('DELETE FROM tk_tiers WHERE id = $1', [cur.id]);
    // Drop it from any mystery pools.
    for (const m of (
      await c.query("SELECT id, pool FROM tk_tiers WHERE event_id = $1 AND kind = 'mystery'", [
        cur.event_id,
      ])
    ).rows)
      await c.query('UPDATE tk_tiers SET pool = $1 WHERE id = $2', [
        JSON.stringify(
          m.pool.filter((/** @type {import('@/lib/types').PoolEntry} */ p) => p.tier_id !== cur.id),
        ),
        m.id,
      ]);
  });
  return { ok: true };
});
