import { handler, int, str, fail } from '@pillar/core/route';
import { db, nums, plain } from '@/lib/db';
import { listEvents, EVENT_COLS } from '@/lib/db';
import { eventFields } from '@/lib/fields';
import { eventSlug } from '@/lib/codes';
export const dynamic = 'force-dynamic';
export const GET = handler(db, async ({ user }) => ({ events: await listEvents(user.id) }));
export const POST = handler(db, async ({ user, body }) => {
  const { n } = await db.one('SELECT count(*)::int AS n FROM tk_events WHERE user_id = $1', [
    user.id,
  ]);
  if (n >= 30) throw fail(400, 'You can keep up to 30 events.');
  const f = eventFields({ ...body, status: 'draft' });
  return await db.tx(async (c) => {
    const ev = (
      await c.query(
        `INSERT INTO tk_events (user_id, slug, ${EVENT_COLS.join(', ')}) VALUES ($1, $2, ${EVENT_COLS.map((_, i) => `$${i + 3}`).join(', ')}) RETURNING *`,
        [user.id, eventSlug(f.name), ...EVENT_COLS.map((k) => f[k])],
      )
    ).rows[0];
    await c.query(
      'INSERT INTO tk_tiers (user_id, event_id, name, kind, currency, price, quantity, ' +
        "max_per_order, position) VALUES ($1,$2,'General admission','standard','JMD',5000,500,8,0),($1,$2,'VIP','vip','JMD',12000,80,4,1)",
      [user.id, ev.id],
    );
    await c.query(
      "INSERT INTO tk_recipients (user_id, event_id, name, role, pct, currency) VALUES ($1,$2,'You','Promoter',100,'JMD')",
      [user.id, ev.id],
    );
    return { event: nums(ev) };
  });
});
