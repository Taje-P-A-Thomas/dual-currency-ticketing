import { handler, int, fail } from '@pillar/core/route';
import { db } from '@/lib/db';
import { toCSV } from '@pillar/core/fmt';
export const dynamic = 'force-dynamic';
export const GET = handler(db, async ({ user, params }) => {
  const ev = await db.one('SELECT * FROM tk_events WHERE id = $1 AND user_id = $2', [
    int(params.id),
    user.id,
  ]);
  if (!ev) throw fail(404, 'Event not found.');
  const rows = await db.q(
    `SELECT o.ref, o.created_at, o.source, o.status, o.buyer_name, o.buyer_email, o.pay_currency, o.subtotal, o.buyer_fees,
      o.total, o.platform_fee, o.processing_fee, k.code, t.name AS tier, r.name AS revealed, k.price, k.currency, k.checked_in_at
    FROM tk_orders o JOIN tk_tickets k ON k.order_id = o.id LEFT JOIN tk_tiers t ON t.id = k.tier_id
    LEFT JOIN tk_tiers r ON r.id = k.revealed_tier_id WHERE o.event_id = $1 ORDER BY o.created_at, k.id`,
    [ev.id],
  );
  const head = [
    'order_ref',
    'ordered_at',
    'source',
    'status',
    'buyer',
    'email',
    'paid_in',
    'subtotal',
    'buyer_fees',
    'total',
    'platform_fee',
    'processing_fee',
    'ticket_code',
    'tier',
    'mystery_revealed',
    'ticket_price',
    'ticket_currency',
    'checked_in_at',
  ];
  const csv = toCSV([
    head,
    ...rows.map((r) =>
      head.map((_, i) => {
        const v = Object.values(r)[i];
        return v instanceof Date ? v.toISOString() : (v ?? '');
      }),
    ),
  ]);
  return new Response(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${ev.slug}-orders.csv"`,
    },
  });
});
