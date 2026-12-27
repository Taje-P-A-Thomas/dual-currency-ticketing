'use client';
import { useMemo, useState } from 'react';
import { F } from '@pillar/core/fmt';
import { quote, conv, odds, round2 } from '@/lib/money';
import PayPalPay, { PAYPAL_ON } from './PayPalPay';

/** @typedef {import('@/lib/types').Cur} Cur */
/** @param {string} d */
const when = (d) =>
  new Date(d).toLocaleString('en-JM', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/Jamaica',
  });
/** @param {number} v @param {Cur} c */
const money = (v, c) => F.m(v, c, c === 'USD' ? 2 : 0);

/**
 * The event as its public page shows it (no owner-only fields).
 * @typedef {Pick<import('@/lib/types').TicketEvent, 'slug' | 'name' | 'venue' | 'city' | 'description'
 *   | 'starts_at' | 'ends_at' | 'status' | 'color' | 'fx' | 'platform_fee_pct'
 *   | 'platform_fee_fixed_jmd' | 'processing_pct' | 'fee_mode'>} PublicEvent
 */
/** A prize a mystery ticket can turn out to be, with the prize tier's name. */
/** @typedef {import('@/lib/types').PoolEntry & { name: string }} PublicPrize */
/**
 * A tier as the public page shows it, with how many tickets are left.
 * @typedef {Pick<import('@/lib/types').Tier, 'id' | 'name' | 'kind' | 'currency' | 'price'
 *   | 'max_per_order' | 'perks'> & { left: number, pool: PublicPrize[] }} PublicTier
 */

/** @param {{ event: PublicEvent, tiers: PublicTier[], open: boolean }} props */
export default function Checkout({ event: e, tiers, open }) {
  const [qty, setQty] = useState(/** @type {Record<number, number>} */ ({}));
  const [pay, setPay] = useState(/** @type {Cur} */ ('JMD'));
  const [buyer, setBuyer] = useState({ name: '', email: '' });
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const lines = tiers.filter((t) => qty[t.id] > 0).map((t) => ({ ...t, qty: qty[t.id] }));
  const q = useMemo(
    () =>
      quote(
        lines.map((l) => ({ price: l.price, currency: l.currency, qty: l.qty })),
        pay,
        e,
      ),
    [lines, pay, e],
  );
  /** @param {PublicTier} t @param {number} v */
  const setQ = (t, v) =>
    setQty((s) => ({ ...s, [t.id]: Math.max(0, Math.min(v, t.max_per_order, t.left)) }));
  // PayPal charges in US dollars: a JMD cart is converted at the event's own rate.
  const usd = q.n ? round2(pay === 'USD' ? q.total : conv(q.total, 'JMD', 'USD', e.fx)) : 0;
  /** @param {Record<string, unknown>} extra @returns {Promise<{ ref: string }>} */
  const order = (extra) =>
    fetch('/api/public/checkout', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        slug: e.slug,
        items: lines.map((l) => ({ tier_id: l.id, qty: l.qty })),
        pay_currency: pay,
        buyer_name: buyer.name,
        buyer_email: buyer.email,
        ...extra,
      }),
    }).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Checkout failed.');
      return j;
    });
  /** @param {import('react').FormEvent} ev */
  const buy = async (ev) => {
    ev.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const j = await order({ demo_payment: ok });
      location.href = `/o/${j.ref}`;
    } catch (x) {
      setErr(/** @type {Error} */ (x).message);
      setBusy(false);
    }
  };
  const checkBuyer = () =>
    !q.n
      ? 'Choose tickets first.'
      : !buyer.name.trim()
        ? 'Enter your name first.'
        : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyer.email.trim())
          ? 'Enter a valid email for the tickets first.'
          : '';
  /** @param {import('./PayPalPay').PayPalCapture} d */
  const paidWithPayPal = async (d) => {
    const cap = d?.purchase_units?.[0]?.payments?.captures?.[0];
    if (d?.status !== 'COMPLETED' || !d.id) {
      setErr('PayPal did not complete the payment. Nothing was ordered.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const j = await order({
        payment: 'paypal',
        paypal_order_id: d.id,
        paypal_amount_usd: cap?.amount?.value ?? usd,
      });
      location.href = `/o/${j.ref}`;
    } catch (x) {
      setErr(
        `PayPal took the test payment (${d.id}) but the order failed: ${/** @type {Error} */ (x).message} No real money moved; refund it in the PayPal sandbox if needed.`,
      );
      setBusy(false);
    }
  };
  return (
    <>
      <div className="card pub-card pub-hero">
        <p className="note">
          {e.venue}
          {e.city ? `, ${e.city}` : ''}
        </p>
        <h1 style={{ margin: '4px 0 6px' }}>{e.name}</h1>
        <p style={{ margin: 0 }}>
          <b>{when(e.starts_at)}</b>
        </p>
        {e.description && <p style={{ whiteSpace: 'pre-wrap' }}>{e.description}</p>}
        {!open && (
          <div className="callout">
            {e.status === 'draft'
              ? 'Tickets for this event are not on sale yet.'
              : new Date(e.ends_at) < new Date()
                ? 'This event has ended.'
                : 'Ticket sales for this event are closed.'}
          </div>
        )}
      </div>
      {open && (
        <form className="pub-grid" onSubmit={buy}>
          <div className="stack" style={{ gap: 12 }}>
            <div className="row">
              <b>Choose tickets</b>
              <span className="sp" />
              <span className="note">Pay in</span>
              <div className="seg" role="group" aria-label="Currency">
                {
                  /** @type {Cur[]} */ (['JMD', 'USD']).map((c) => (
                    <button
                      type="button"
                      key={c}
                      className={pay === c ? 'on' : ''}
                      aria-pressed={pay === c}
                      aria-label={`Pay in ${c}`}
                      onClick={() => setPay(c)}
                    >
                      {c}
                    </button>
                  ))
                }
              </div>
            </div>
            {tiers.map((t) => (
              <div key={t.id} className={'card tier-card ' + t.kind}>
                <div className="row" style={{ alignItems: 'flex-start' }}>
                  <div style={{ flex: 1 }}>
                    <div className="row" style={{ gap: 6 }}>
                      <b>{t.name}</b>
                      {t.kind === 'vip' && <span className="tag">VIP</span>}
                      {t.kind === 'mystery' && <span className="tag warn">Mystery</span>}
                    </div>
                    <div className="price">
                      {money(t.price, t.currency)}
                      {t.currency !== pay && (
                        <span className="note">
                          {' '}
                          ≈ {money(conv(t.price, t.currency, pay, e.fx), pay)}
                        </span>
                      )}
                    </div>
                    {t.perks && <div className="note">{t.perks}</div>}
                    {t.kind === 'mystery' && t.pool.length > 0 && (
                      <div className="odds">
                        {odds(t.pool).map((p) => (
                          <span key={p.tier_id}>
                            {p.name} <b>{(p.p * 100).toFixed(0)}%</b>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  {t.left > 0 ? (
                    <div className="qty">
                      <button
                        type="button"
                        className="btn sm ghost"
                        onClick={() => setQ(t, (qty[t.id] || 0) - 1)}
                        aria-label={`One fewer ${t.name}`}
                      >
                        −
                      </button>
                      <span>{qty[t.id] || 0}</span>
                      <button
                        type="button"
                        className="btn sm ghost"
                        onClick={() => setQ(t, (qty[t.id] || 0) + 1)}
                        aria-label={`One more ${t.name}`}
                      >
                        +
                      </button>
                    </div>
                  ) : (
                    <span className="tag bad">Sold out</span>
                  )}
                </div>
                {t.left > 0 && t.left <= 20 && (
                  <div className="note" style={{ color: '#b45309' }}>
                    Only {t.left} left
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="card pub-card summary">
            <b>Your order</b>
            {lines.length ? (
              lines.map((l) => (
                <div key={l.id} className="row">
                  <span>
                    {l.qty} × {l.name}
                  </span>
                  <span className="sp" />
                  <span>{money(conv(l.price, l.currency, pay, e.fx) * l.qty, pay)}</span>
                </div>
              ))
            ) : (
              <p className="note">No tickets chosen yet.</p>
            )}
            {q.n > 0 && (
              <>
                {q.buyer_fees > 0 && (
                  <div className="row note">
                    <span>Service and card fees</span>
                    <span className="sp" />
                    <span>{money(q.buyer_fees, pay)}</span>
                  </div>
                )}
                <div className="row total">
                  <span>Total</span>
                  <span className="sp" />
                  <span>{money(q.total, pay)}</span>
                </div>
                {lines.some((l) => l.currency !== pay) && (
                  <p className="note">Converted at J${e.fx} per US$.</p>
                )}
              </>
            )}
            <label className="f" htmlFor="buyer-name">
              Name
            </label>
            <input
              id="buyer-name"
              value={buyer.name}
              onChange={(x) => setBuyer({ ...buyer, name: x.target.value })}
              maxLength={80}
              required
              autoComplete="name"
            />
            <label className="f" htmlFor="buyer-email">
              Email for the tickets
            </label>
            <input
              id="buyer-email"
              type="email"
              value={buyer.email}
              onChange={(x) => setBuyer({ ...buyer, email: x.target.value })}
              maxLength={120}
              required
              autoComplete="email"
            />
            {PAYPAL_ON ? (
              <div className="paypal-pay">
                <b>Pay with PayPal or a card</b>
                <div className="note">
                  Uses PayPal's test sandbox: sign in with a sandbox buyer account or a test card.
                  No real money moves.
                  {pay === 'JMD' && q.n > 0
                    ? ` PayPal charges in US$: ${money(usd, 'USD')} for ${money(q.total, 'JMD')} at J$${e.fx} per US$.`
                    : ''}
                </div>
                {q.n > 0 ? (
                  <PayPalPay
                    getOrder={() => ({
                      value: usd.toFixed(2),
                      description: `${q.n} ticket${q.n === 1 ? '' : 's'} · ${e.name}`,
                    })}
                    validate={checkBuyer}
                    onPaid={paidWithPayPal}
                    onError={setErr}
                  />
                ) : (
                  <p className="note">Choose tickets to pay.</p>
                )}
              </div>
            ) : (
              <p className="note">Card payments use PayPal's test sandbox once it's connected.</p>
            )}
            <div className="callout demo-pay">
              <b>{PAYPAL_ON ? 'Or place a demo order' : 'Demo payment'}</b>
              <div className="note">
                {PAYPAL_ON
                  ? 'Nothing is charged and no email is sent. Your passes appear on the next page.'
                  : 'This shop is a simulation. There is no card form, nothing is charged, and no email is sent. Your passes appear on the next page.'}
              </div>
              <label className="row" style={{ gap: 8, marginTop: 6 }}>
                <input
                  type="checkbox"
                  checked={ok}
                  onChange={(x) => setOk(x.target.checked)}
                  style={{ width: 'auto' }}
                />{' '}
                I understand this is a demo order
              </label>
            </div>
            {err && <div className="err">{err}</div>}
            <button className="btn p" disabled={busy || !q.n || !ok}>
              {busy
                ? 'Placing order…'
                : q.n
                  ? `Place demo order · ${money(q.total, pay)}`
                  : 'Choose tickets'}
            </button>
          </div>
        </form>
      )}
    </>
  );
}
