import { handler, int, str, fail } from '@pillar/core/route';
import { db, nums, plain } from '@/lib/db';
import { statement } from '@/lib/money';
export const dynamic = 'force-dynamic';
export const GET = handler(db, async ({ user, params }) => {
  const ev = await db.one('SELECT * FROM tk_events WHERE id = $1 AND user_id = $2', [
    int(params.id),
    user.id,
  ]);
  if (!ev) throw fail(404, 'Event not found.');
  const [orders, recipients] = await Promise.all([
    db.q(
      'SELECT pay_currency, total, platform_fee, processing_fee, status FROM tk_orders WHERE event_id = $1',
      [ev.id],
    ),
    db.q('SELECT * FROM tk_recipients WHERE event_id = $1 ORDER BY id', [ev.id]),
  ]);
  return {
    event: { id: ev.id, name: ev.name },
    statement: statement(orders.map(nums), recipients.map(nums), nums(ev)),
  };
});
