import { handler, int, str, fail } from '@pillar/core/route';
import { db, nums, plain } from '@/lib/db';
import { ordersFor } from '@/lib/db';
import { createOrder } from '@/lib/orders';
export const dynamic = 'force-dynamic';
export const GET = handler(db, async ({ user, params, url }) => {
  const ev = await db.one('SELECT * FROM tk_events WHERE id = $1 AND user_id = $2', [
    int(params.id),
    user.id,
  ]);
  if (!ev) throw fail(404, 'Event not found.');
  const sp = url.searchParams;
  return ordersFor(ev.id, {
    q: str(sp.get('q'), 60),
    page: Number.parseInt(sp.get('page') ?? '', 10) || 1,
    status: sp.get('status') || '',
  });
});
// Door sales and complimentary tickets, entered by the promoter.
export const POST = handler(db, async ({ user, params, body }) => {
  const ev = await db.one('SELECT * FROM tk_events WHERE id = $1 AND user_id = $2', [
    int(params.id),
    user.id,
  ]);
  if (!ev) throw fail(404, 'Event not found.');
  if (ev.status === 'draft')
    throw fail(400, 'Put the event on sale (or close it) before issuing tickets.');
  const source = body.source === 'comp' ? 'comp' : 'door';
  return await db.tx((c) => createOrder(c, nums(ev), body, { source, uid: user.id }));
});
