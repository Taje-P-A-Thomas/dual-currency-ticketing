import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  orderMatches,
  paypalApiBase,
  paypalCredentials,
  paypalPaymentStatus,
  verifyPaypalOrder,
} from '../lib/paypalVerify.js';

const ID = '5O190127TN364715T';
const env = { PAYPAL_CLIENT_ID: 'client', PAYPAL_CLIENT_SECRET: 'secret' };
const order = (over = {}) => ({
  id: ID,
  status: 'COMPLETED',
  purchase_units: [
    {
      amount: { currency_code: 'USD', value: '420.00' },
      payments: { captures: [{ status: 'COMPLETED' }] },
    },
  ],
  ...over,
});

// A stand-in for fetch that answers the token call, then the order call, and records both.
/**
 * @param {() => Response} orderAnswer
 * @param {() => Response} [tokenAnswer]
 */
function fakeFetch(orderAnswer, tokenAnswer = () => Response.json({ access_token: 'tok' })) {
  /** @type {{ url: string, init: any }[]} */
  const calls = [];
  /** @type {any} */
  const fn = async (/** @type {string | URL} */ url, /** @type {any} */ init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).endsWith('/v1/oauth2/token')) return tokenAnswer();
    return orderAnswer();
  };
  return { fn, calls };
}

test('uses the sandbox unless PAYPAL_ENV is live', () => {
  assert.equal(paypalApiBase({}), 'https://api-m.sandbox.paypal.com');
  assert.equal(paypalApiBase({ PAYPAL_ENV: 'Live' }), 'https://api-m.paypal.com');
});

test('needs both a client ID and a secret; the public client ID counts', () => {
  assert.equal(paypalCredentials({}), null);
  assert.equal(paypalCredentials({ NEXT_PUBLIC_PAYPAL_CLIENT_ID: 'pub' }), null);
  assert.deepEqual(
    paypalCredentials({ NEXT_PUBLIC_PAYPAL_CLIENT_ID: 'pub', PAYPAL_CLIENT_SECRET: 's' }),
    {
      clientId: 'pub',
      secret: 's',
    },
  );
});

test('an order matches only when completed, in USD, for exactly the total', () => {
  assert.equal(orderMatches(order(), ID, 420), null);
  assert.match(String(orderMatches(order(), ID, 421)), /amount/);
  assert.match(String(orderMatches(order({ id: 'OTHER1234' }), ID, 420)), /order id/);
  assert.match(String(orderMatches(order({ status: 'APPROVED' }), ID, 420)), /APPROVED/);
  const eur = order();
  eur.purchase_units[0].amount.currency_code = 'EUR';
  assert.match(String(orderMatches(eur, ID, 420)), /USD/);
  const two = order();
  two.purchase_units.push(two.purchase_units[0]);
  assert.match(String(orderMatches(two, ID, 420)), /one purchase unit/);
  const declined = order();
  declined.purchase_units[0].payments.captures = [{ status: 'DECLINED' }];
  assert.match(String(orderMatches(declined, ID, 420)), /capture/);
});

test('verified: signs in with client credentials, then reads the order', async () => {
  const f = fakeFetch(() => Response.json(order()));
  assert.deepEqual(await verifyPaypalOrder(ID, 420, { env, fetchImpl: f.fn }), {
    ok: true,
    status: 'verified',
  });
  assert.equal(f.calls[0].url, 'https://api-m.sandbox.paypal.com/v1/oauth2/token');
  assert.equal(f.calls[0].init.method, 'POST');
  assert.equal(
    f.calls[0].init.headers.authorization,
    `Basic ${Buffer.from('client:secret').toString('base64')}`,
  );
  assert.equal(f.calls[0].init.body, 'grant_type=client_credentials');
  assert.equal(f.calls[1].url, `https://api-m.sandbox.paypal.com/v2/checkout/orders/${ID}`);
  assert.equal(f.calls[1].init.headers.authorization, 'Bearer tok');
});

test('rejected: PayPal says the order is unknown or does not pay this total', async () => {
  let f = fakeFetch(() => new Response('', { status: 404 }));
  assert.equal((await verifyPaypalOrder(ID, 420, { env, fetchImpl: f.fn })).ok, false);
  f = fakeFetch(() => Response.json(order()));
  assert.equal((await verifyPaypalOrder(ID, 999, { env, fetchImpl: f.fn })).ok, false);
});

test('unverified (order kept, flagged not verified) when PayPal cannot be asked', async () => {
  const unverified = (/** @type {import('../lib/paypalVerify.js').PaypalCheck} */ r) =>
    assert.equal(r.ok && r.status, 'unverified');
  const never = fakeFetch(() => assert.fail('PayPal should not be called'));
  unverified(await verifyPaypalOrder(ID, 420, { env: {}, fetchImpl: never.fn }));
  assert.equal(never.calls.length, 0);
  unverified(
    await verifyPaypalOrder(ID, 420, {
      env,
      fetchImpl: fakeFetch(
        () => Response.json(order()),
        () => new Response('', { status: 401 }),
      ).fn,
    }),
  );
  unverified(
    await verifyPaypalOrder(ID, 420, {
      env,
      fetchImpl: fakeFetch(
        () => Response.json(order()),
        () => Response.json({}),
      ).fn,
    }),
  );
  unverified(
    await verifyPaypalOrder(ID, 420, {
      env,
      fetchImpl: fakeFetch(() => new Response('', { status: 503 })).fn,
    }),
  );
  const offline = async () => {
    throw new TypeError('fetch failed');
  };
  unverified(await verifyPaypalOrder(ID, 420, { env, fetchImpl: offline }));
});

test('the checkout keeps verified and unverified orders, and refuses the rest', async () => {
  const quiet = () => {};
  /** @type {{ orderId: string, usd: number }[]} */
  const asked = [];
  const answer =
    (/** @type {import('../lib/paypalVerify.js').PaypalCheck} */ a) =>
    async (/** @type {string} */ orderId, /** @type {number} */ usd) => {
      asked.push({ orderId, usd });
      return a;
    };
  assert.equal(
    await paypalPaymentStatus(ID, 12.34, {
      verify: answer({ ok: true, status: 'verified' }),
      log: quiet,
    }),
    'verified',
  );
  assert.deepEqual(asked, [{ orderId: ID, usd: 12.34 }]);
  assert.equal(
    await paypalPaymentStatus(ID, 1, {
      verify: answer({ ok: true, status: 'unverified', reason: 'no secret' }),
      log: quiet,
    }),
    'unverified',
  );
  /** @type {string[]} */
  const logs = [];
  assert.equal(
    await paypalPaymentStatus(ID, 1, {
      verify: answer({ ok: false, reason: 'amount' }),
      log: (m) => logs.push(m),
    }),
    null,
  );
  assert.match(logs[0], /refused: amount/);
});

test('cents count: a J$ total converted to US$ must match to the cent', () => {
  const o = order();
  o.purchase_units[0].amount.value = '27.23';
  assert.equal(orderMatches(o, ID, 27.23), null);
  assert.match(String(orderMatches(o, ID, 27.24)), /amount/);
});
