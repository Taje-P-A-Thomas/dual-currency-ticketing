// Server-side check of a PayPal order before an online order counts as paid.
// The browser captures the PayPal order; the server then asks PayPal itself whether that order is
// really COMPLETED for the order's exact total in US dollars, so a made-up order id can't buy tickets.

/** @typedef {'verified' | 'unverified'} PaymentStatus */
/** @typedef {{ ok: true, status: PaymentStatus, reason?: string } | { ok: false, reason: string }} PaypalCheck */
/** @typedef {Record<string, string | undefined>} Env */

/** PayPal's REST API host: the test sandbox unless PAYPAL_ENV is "live". @param {Env} [env] */
export function paypalApiBase(env = process.env) {
  return (env.PAYPAL_ENV || '').trim().toLowerCase() === 'live'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';
}

/**
 * The client ID and secret the server needs to ask PayPal about an order, or null when not set up.
 * @param {Env} [env]
 */
export function paypalCredentials(env = process.env) {
  const clientId = (env.PAYPAL_CLIENT_ID || env.NEXT_PUBLIC_PAYPAL_CLIENT_ID || '').trim();
  const secret = (env.PAYPAL_CLIENT_SECRET || '').trim();
  return clientId && secret ? { clientId, secret } : null;
}

/**
 * The parts of PayPal's order answer this file reads.
 * @typedef {{ id?: unknown, status?: unknown, purchase_units?: { amount?: { currency_code?: unknown,
 *   value?: unknown }, payments?: { captures?: { status?: unknown }[] } }[] }} PaypalOrder
 */

/**
 * Checks PayPal's answer for an order against the amount due in US dollars. Null means it matches.
 * @param {PaypalOrder} order
 * @param {string} orderId
 * @param {number} usd
 * @returns {string | null}
 */
export function orderMatches(order, orderId, usd) {
  if (order.id !== orderId) return 'order id does not match';
  if (order.status !== 'COMPLETED') return `order status is ${String(order.status)}`;
  const units = order.purchase_units || [];
  const unit = units[0];
  if (!unit || units.length !== 1) return 'expected exactly one purchase unit';
  if (unit.amount?.currency_code !== 'USD') return 'currency is not USD';
  if (unit.amount?.value !== usd.toFixed(2)) return 'amount does not match the order total';
  const captures = unit.payments?.captures;
  if (captures && !captures.some((c) => c.status === 'COMPLETED')) return 'no completed capture';
  return null;
}

/**
 * Asks PayPal about `orderId` and compares it with the `usd` total the server worked out itself.
 * - verified: PayPal confirms a completed payment for exactly this total.
 * - unverified: the server can't ask PayPal (no secret set, PayPal unreachable or erroring), so the
 *   order is kept but flagged "PayPal not verified" for the promoter to check.
 * - rejected (ok: false): PayPal answered and the order doesn't pay this total.
 * @param {string} orderId
 * @param {number} usd
 * @param {{ env?: Env, fetchImpl?: typeof fetch }} [opts]
 * @returns {Promise<PaypalCheck>}
 */
export async function verifyPaypalOrder(
  orderId,
  usd,
  { env = process.env, fetchImpl = fetch } = {},
) {
  const creds = paypalCredentials(env);
  if (!creds) return { ok: true, status: 'unverified', reason: 'PAYPAL_CLIENT_SECRET is not set' };
  const base = paypalApiBase(env);
  const signal = AbortSignal.timeout(8000);
  try {
    const tokenRes = await fetchImpl(`${base}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        authorization: `Basic ${Buffer.from(`${creds.clientId}:${creds.secret}`).toString('base64')}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
      signal,
    });
    if (!tokenRes.ok)
      return {
        ok: true,
        status: 'unverified',
        reason: `PayPal sign-in failed (${tokenRes.status})`,
      };
    const { access_token: token } = /** @type {{ access_token?: string }} */ (
      await tokenRes.json()
    );
    if (!token) return { ok: true, status: 'unverified', reason: 'PayPal gave no access token' };
    const orderRes = await fetchImpl(`${base}/v2/checkout/orders/${encodeURIComponent(orderId)}`, {
      headers: { authorization: `Bearer ${token}` },
      signal,
    });
    if (orderRes.status === 404) return { ok: false, reason: 'PayPal has no such order' };
    if (!orderRes.ok)
      return {
        ok: true,
        status: 'unverified',
        reason: `PayPal order lookup failed (${orderRes.status})`,
      };
    const problem = orderMatches(/** @type {PaypalOrder} */ (await orderRes.json()), orderId, usd);
    return problem ? { ok: false, reason: problem } : { ok: true, status: 'verified' };
  } catch (e) {
    return {
      ok: true,
      status: 'unverified',
      reason: `PayPal could not be reached (${/** @type {Error} */ (e).name})`,
    };
  }
}

/**
 * What the checkout stores for a PayPal order: 'verified' or 'unverified', or null when PayPal
 * refused it (then no order is made). The check is passed in so tests can stand in for PayPal.
 * @param {string} orderId
 * @param {number} usd the order total in US$, worked out by the server
 * @param {{ verify?: typeof verifyPaypalOrder, log?: (msg: string) => void }} [opts]
 * @returns {Promise<PaymentStatus | null>}
 */
export async function paypalPaymentStatus(
  orderId,
  usd,
  { verify = verifyPaypalOrder, log = console.warn } = {},
) {
  const check = await verify(orderId, usd);
  if (!check.ok) {
    log(`PayPal order ${orderId} refused: ${check.reason}`);
    return null;
  }
  if (check.status === 'unverified')
    log(`PayPal order ${orderId} kept as "PayPal not verified": ${check.reason}`);
  return check.status;
}
