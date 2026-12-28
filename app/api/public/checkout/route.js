import { handler, str, fail } from '@pillar/core/route';
import { db, nums } from '@/lib/db';
import { createOrder } from '@/lib/orders';
import { paypalPaymentStatus } from '@/lib/paypalVerify';
import { isLang, t } from '@/lib/i18n';
import { pageLang } from '@/lib/lang-server';
export const dynamic = 'force-dynamic';
// Public, no sign-in. Two ways to pay, neither moves real money:
// - demo: simulated; nothing is charged.
// - PayPal sandbox (only when NEXT_PUBLIC_PAYPAL_CLIENT_ID is set): the browser captures a PayPal test payment
//   first and sends its order id here. The id is used once, and the server asks PayPal (with PAYPAL_CLIENT_SECRET)
//   whether it is COMPLETED for exactly the order total in US$ that this server works out. Any amount the browser
//   sends is ignored. Without the secret, or when PayPal can't be reached, the order is kept as "PayPal not
//   verified"; when PayPal says the order doesn't match, no tickets are issued.
export const POST = handler(db, async ({ body }) => {
  const ev = await db.one('SELECT * FROM tk_events WHERE slug = $1', [str(body.slug, 80)]); if (!ev) throw fail(404, 'Event not found.');
  if (ev.status !== 'on_sale') throw fail(409, 'Tickets for this event are not on sale.');
  if (new Date(ev.ends_at) < new Date()) throw fail(409, 'This event has ended.');
  let payment = null;
  if (body.payment === 'paypal') {
    if (!process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID) throw fail(400, 'PayPal is not connected for this shop.');
    const ref = str(body.paypal_order_id, 40);
    if (!/^[A-Z0-9-]{8,40}$/.test(ref)) throw fail(400, 'The PayPal payment reference is missing.');
    payment = {
      method: 'paypal_sandbox',
      ref,
      /** @param {number} usd */
      verify: async (usd) => {
        const status = await paypalPaymentStatus(ref, usd);
        if (!status)
          throw fail(402, t(isLang(body.lang) ? body.lang : await pageLang()).paypalNotConfirmed);
        return status;
      },
    };
  } else if (body.demo_payment !== true) throw fail(400, 'Confirm the demo payment.');
  const r = await db.tx((c) => createOrder(c, nums(ev), body, { source: 'online', uid: ev.user_id, payment }));
  return { ref: r.order.ref };
}, { auth: false });
