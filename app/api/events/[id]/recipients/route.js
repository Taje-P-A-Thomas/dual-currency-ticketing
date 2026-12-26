import { handler, int, str, fail } from '@pillar/core/route';
import { db, nums, plain } from '@/lib/db';
import { recipientFields } from '@/lib/fields';
export const dynamic = 'force-dynamic';
export const POST = handler(db, async ({ user, params, body }) => {
  const ev = await db.one('SELECT * FROM tk_events WHERE id = $1 AND user_id = $2', [
    int(params.id),
    user.id,
  ]);
  if (!ev) throw fail(404, 'Event not found.');
  const { n } = await db.one('SELECT count(*)::int AS n FROM tk_recipients WHERE event_id = $1', [
    ev.id,
  ]);
  if (n >= 10) throw fail(400, 'Up to 10 people can share a payout.');
  const r = recipientFields(body);
  return {
    recipient: nums(
      await db.one(
        'INSERT INTO tk_recipients (user_id, event_id, name, role, pct, currency) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
        [user.id, ev.id, r.name, r.role, r.pct, r.currency],
      ),
    ),
  };
});
