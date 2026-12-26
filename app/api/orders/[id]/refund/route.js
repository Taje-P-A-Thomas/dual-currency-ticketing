import { handler, int, str, fail } from '@pillar/core/route';
import { db, nums, plain } from '@/lib/db';
export const dynamic = 'force-dynamic';
export const POST = handler(db, async ({ user, params }) => {
  return await db.tx(async (c) => {
    const o = (
      await c.query('SELECT * FROM tk_orders WHERE id = $1 AND user_id = $2 FOR UPDATE', [
        int(params.id),
        user.id,
      ])
    ).rows[0];
    if (!o) throw fail(404, 'Order not found.');
    if (o.status === 'refunded') throw fail(409, 'This order is already refunded.');
    const { n } = (
      await c.query(
        'SELECT count(*)::int AS n FROM tk_tickets WHERE order_id = $1 AND checked_in_at IS NOT NULL',
        [o.id],
      )
    ).rows[0];
    if (n)
      throw fail(
        409,
        `${n} ticket${n > 1 ? 's' : ''} on this order ${n > 1 ? 'were' : 'was'} already scanned in, so it can't be refunded.`,
      );
    await c.query("UPDATE tk_tickets SET status = 'void' WHERE order_id = $1", [o.id]);
    return {
      order: nums(
        (
          await c.query(
            "UPDATE tk_orders SET status = 'refunded', refunded_at = now() WHERE id = $1 RETURNING *",
            [o.id],
          )
        ).rows[0],
      ),
    };
  });
});
