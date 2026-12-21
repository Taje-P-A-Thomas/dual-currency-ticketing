import { handler, str, fail } from '@pillar/core/route';
import { db, nums } from '@/lib/db';
import { createOrder } from '@/lib/orders';
export const dynamic = 'force-dynamic';
// Public, no sign-in. Payment is simulated: nothing is charged and no card details are taken.
export const POST = handler(db, async ({ body }) => {
  const ev = await db.one('SELECT * FROM tk_events WHERE slug = $1', [str(body.slug, 80)]); if (!ev) throw fail(404, 'Event not found.');
  if (ev.status !== 'on_sale') throw fail(409, 'Tickets for this event are not on sale.');
  if (new Date(ev.ends_at) < new Date()) throw fail(409, 'This event has ended.');
  if (body.demo_payment !== true) throw fail(400, 'Confirm the demo payment.');
  const r = await db.tx((c) => createOrder(c, nums(ev), body, { source: 'online', uid: ev.user_id }));
  return { ref: r.order.ref };
}, { auth: false });
