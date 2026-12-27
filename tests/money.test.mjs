import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quote, statement, drawFrom, odds, conv, round2, DEFAULT_SETTINGS } from '../lib/money.js';
import { normCode, slugify, ticketCode, orderRef } from '../lib/codes.js';

const s = DEFAULT_SETTINGS; // J$157 to US$1, 5% + J$100 platform fee, 3.5% processing

test('conv and round2', () => {
  assert.equal(conv(10, 'USD', 'JMD', 157), 1570);
  assert.equal(round2(10 / 3), 3.33);
  assert.equal(round2(2.5551), 2.56);
});

test('quote passes fees to the buyer, grossing up processing', () => {
  const q = quote([{ price: 2000, currency: 'JMD', qty: 2 }], 'JMD', s);
  assert.equal(q.subtotal, 4000);
  assert.equal(q.platform_fee, 400); // 5% of 4,000 + J$100 x 2 tickets
  assert.equal(q.processing_fee, 159.59); // 4,400 x 3.5% / 96.5%
  assert.equal(q.buyer_fees, 559.59);
  assert.equal(q.total, 4559.59);
  assert.equal(q.net, 4000);
});

test('quote can absorb fees and price a US$ cart in J$', () => {
  const q = quote([{ price: 2000, currency: 'JMD', qty: 2 }], 'JMD', { ...s, fee_mode: 'absorb' });
  assert.equal(q.total, 4000);
  assert.equal(q.processing_fee, 140);
  assert.equal(q.net, 3460);
  const usd = quote([{ price: 25, currency: 'USD', qty: 1 }], 'JMD', { ...s, fee_mode: 'absorb' });
  assert.equal(usd.subtotal, 3925);
  assert.deepEqual(quote([{ price: 0, currency: 'JMD', qty: 3 }], 'JMD', s).total, 0);
});

test('statement nets refunds and fees, then splits the payout', () => {
  /** @type {Pick<import('../lib/types.js').Order, 'pay_currency' | 'total' | 'platform_fee' | 'processing_fee' | 'status'>[]} */
  const orders = [
    { pay_currency: 'JMD', total: 10000, platform_fee: 600, processing_fee: 350, status: 'paid' },
    {
      pay_currency: 'JMD',
      total: 5000,
      platform_fee: 300,
      processing_fee: 175,
      status: 'refunded',
    },
  ];
  const r = statement(
    orders,
    [
      { name: 'Promoter', pct: 75, currency: 'JMD' },
      { name: 'Venue', pct: 25, currency: 'JMD' },
    ],
    s,
  );
  // 15,000 taken - 5,000 refunded - 600 platform (refund's fee returned) - 525 processing
  assert.equal(r.pot.JMD.net, 8875);
  assert.equal(r.totalJ, 8875);
  assert.equal(r.recipients[0].payout, 6656.25);
  assert.equal(r.recipients[1].payout, 2218.75);
  assert.equal(r.fxCostJ, 0);
  assert.equal(r.negative, false);
});

test('statement converts at the bank spread when a recipient wants the other currency', () => {
  /** @type {Pick<import('../lib/types.js').Order, 'pay_currency' | 'total' | 'platform_fee' | 'processing_fee' | 'status'>[]} */
  const orders = [
    { pay_currency: 'JMD', total: 15700, platform_fee: 0, processing_fee: 0, status: 'paid' },
  ];
  const r = statement(orders, [{ name: 'Artist', pct: 100, currency: 'USD' }], s);
  assert.equal(r.recipients[0].payout, 98.5); // US$100 less the 1.5% spread
  assert.equal(r.fxCostJ, 235.5);
});

test('mystery draws follow their weights', () => {
  const pool = [
    { tier_id: 'gold', weight: 1 },
    { tier_id: 'silver', weight: 3 },
  ];
  assert.equal(drawFrom(pool, 0.2), 'gold');
  assert.equal(drawFrom(pool, 0.25), 'silver');
  assert.equal(drawFrom(pool, 0.99), 'silver');
  assert.equal(drawFrom([{ tier_id: 'x', weight: 0 }], 0.5), null);
  assert.deepEqual(
    odds(pool).map((p) => p.p),
    [0.25, 0.75],
  );
});

test('ticket codes and slugs', () => {
  assert.match(ticketCode(), /^TK-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{5}$/);
  assert.equal(orderRef().length, 12);
  assert.equal(normCode('tk abcd efghj'), 'TK-ABCD-EFGHJ');
  assert.equal(slugify('Reggae Sumfest 2027!'), 'reggae-sumfest-2027');
  assert.equal(slugify('***'), 'event');
});
