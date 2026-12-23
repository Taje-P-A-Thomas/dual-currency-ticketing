import { handler, str, fail } from '@pillar/core/route';
import { db, nums } from '@/lib/db';
import { createOrder } from '@/lib/orders';
export const dynamic = 'force-dynamic';
// Public, no sign-in. Two ways to pay, neither moves real money:
// - demo: simulated; nothing is charged.
// - PayPal sandbox (only when NEXT_PUBLIC_PAYPAL_CLIENT_ID is set): the browser captures a PayPal test payment
//   first and sends its order id here. The id is checked for shape and used once; it is not verified with PayPal,
//   which would need a server secret. Fine for test money; verify server-side before taking real payments.
export const POST = handler(db, async ({ body }) => {
  const ev = await db.one('SELECT * FROM tk_events WHERE slug = $1', [str(body.slug, 80)]); if (!ev) throw fail(404, 'Event not found.');
  if (ev.status !== 'on_sale') throw fail(409, 'Tickets for this event are not on sale.');
  if (new Date(ev.ends_at) < new Date()) throw fail(409, 'This event has ended.');
  let payment = null;
  if (body.payment === 'paypal') {
    if (!process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID) throw fail(400, 'PayPal is not connected for this shop.');
    const ref = str(body.paypal_order_id, 40);
    if (!/^[A-Z0-9-]{8,40}$/.test(ref)) throw fail(400, 'The PayPal payment reference is missing.');
    const usd = Number(body.paypal_amount_usd);
    payment = { method: 'paypal_sandbox', ref, usd: Number.isFinite(usd) && usd > 0 ? Math.round(usd * 100) / 100 : null };
  } else if (body.demo_payment !== true) throw fail(400, 'Confirm the demo payment.');
  const r = await db.tx((c) => createOrder(c, nums(ev), body, { source: 'online', uid: ev.user_id, payment }));
  return { ref: r.order.ref };
}, { auth: false });
