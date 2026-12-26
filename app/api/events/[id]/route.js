import { handler, int, str, fail } from '@pillar/core/route';
import { db, nums, plain } from '@/lib/db';
import { EVENT_COLS, getEvent } from '@/lib/db';
import { eventFields } from '@/lib/fields';
export const dynamic = 'force-dynamic';
export const GET = handler(db, async ({ user, params }) => {
  const r = await getEvent(user.id, int(params.id));
  if (!r) throw fail(404, 'Event not found.');
  return r;
});
export const PATCH = handler(db, async ({ user, params, body }) => {
  const ev = await db.one('SELECT * FROM tk_events WHERE id = $1 AND user_id = $2', [
    int(params.id),
    user.id,
  ]);
  if (!ev) throw fail(404, 'Event not found.');
  const f = eventFields(body, ev);
  if (f.status === 'on_sale' && ev.status !== 'on_sale') {
    const { n } = await db.one(
      'SELECT count(*)::int AS n FROM tk_tiers WHERE event_id = $1 AND NOT hidden AND quantity > 0',
      [ev.id],
    );
    if (!n) throw fail(400, 'Add a ticket tier with stock before putting the event on sale.');
  }
  const r = await db.one(
    `UPDATE tk_events SET ${EVENT_COLS.map((k, i) => `${k} = $${i + 1}`).join(', ')} WHERE id = $${EVENT_COLS.length + 1} RETURNING *`,
    [...EVENT_COLS.map((k) => f[k]), ev.id],
  );
  return { event: nums(r) };
});
export const DELETE = handler(db, async ({ user, params }) => {
  const ev = await db.one('SELECT * FROM tk_events WHERE id = $1 AND user_id = $2', [
    int(params.id),
    user.id,
  ]);
  if (!ev) throw fail(404, 'Event not found.');
  const { n } = await db.one('SELECT count(*)::int AS n FROM tk_orders WHERE event_id = $1', [
    ev.id,
  ]);
  if (n)
    throw fail(
      409,
      `This event has ${n} order${n > 1 ? 's' : ''}. Close it instead, so the records stay.`,
    );
  await db.q('DELETE FROM tk_events WHERE id = $1', [ev.id]);
  return { ok: true };
});
