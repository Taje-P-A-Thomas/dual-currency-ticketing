'use client';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { quote, conv, odds, paypalUsd } from '@/lib/money';
import {
  approx,
  fmtMoney,
  fmtWhen,
  localWhen,
  payCurrency,
  t as tr,
  VIEW_CURS,
  viewForTag,
} from '@/lib/i18n';
import PayPalPay, { PAYPAL_ON } from './PayPalPay';

/** @typedef {import('@/lib/types').Cur} Cur */
/** @typedef {import('@/lib/i18n').ViewCur} ViewCur */
const LONG = /** @type {const} */ ({ weekday: 'long', month: 'long' });
// True only in the browser after hydration, so the visitor's clock and currency never cause a mismatch.
const noop = () => () => {};
const useMounted = () =>
  useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );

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

/** @param {{ event: PublicEvent, tiers: PublicTier[], open: boolean, lang: import('@/lib/i18n').Lang }} props */
export default function Checkout({ event: e, tiers, open, lang }) {
  const d = tr(lang);
  const mounted = useMounted();
  const [qty, setQty] = useState(/** @type {Record<number, number>} */ ({}));
  // Display currency: chosen by the visitor, else a guess from the browser's region (J$ on the server).
  const [picked, setPicked] = useState(/** @type {ViewCur | null} */ (null));
  const view = picked ?? (mounted ? viewForTag(navigator.language) : 'JMD');
  const pay = payCurrency(view);
  const foreign = view === 'CAD' || view === 'EUR' || view === 'GBP' ? view : null;
  /** @param {number} v @param {Cur} c */
  const money = (v, c) => fmtMoney(v, c, lang);
  /** A US$ amount with its approximate value in the visitor's currency. @param {number} v @param {Cur} c */
  const shown = (v, c) =>
    foreign && c === 'USD' ? `${approx(v, foreign, lang)} (${money(v, c)})` : money(v, c);
  const yourTime = mounted
    ? localWhen(e.starts_at, lang, Intl.DateTimeFormat().resolvedOptions().timeZone)
    : null;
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
  // PayPal charges in US dollars: a JMD cart is converted at the event's own rate, and a CAD, EUR or
  // GBP view is charged in US$ already. The server works out the same figure with the same helper.
  const usd = q.n ? paypalUsd(q.total, pay, e.fx) : 0;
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
        lang,
        ...extra,
      }),
    }).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || d.checkoutFailed);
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
      ? d.needTickets
      : !buyer.name.trim()
        ? d.needName
        : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyer.email.trim())
          ? d.needEmail
          : '';
  /** @param {import('./PayPalPay').PayPalCapture} p */
  const paidWithPayPal = async (p) => {
    if (p?.status !== 'COMPLETED' || !p.id) {
      setErr(d.paypalIncomplete);
      return;
    }
    setBusy(true);
    setErr('');
    try {
      // The server asks PayPal about this order itself before issuing tickets.
      const j = await order({ payment: 'paypal', paypal_order_id: p.id });
      location.href = `/o/${j.ref}`;
    } catch (x) {
      setErr(d.paypalOrderFailed(p.id, /** @type {Error} */ (x).message));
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
          <b>{fmtWhen(e.starts_at, lang, LONG)}</b> <span className="note">({d.venueTime})</span>
        </p>
        {yourTime && (
          <p className="note" style={{ margin: '2px 0 0' }}>
            {d.yourTime(yourTime)}
          </p>
        )}
        {e.description && <p style={{ whiteSpace: 'pre-wrap' }}>{e.description}</p>}
        {!open && (
          <div className="callout">
            {e.status === 'draft'
              ? d.notOnSale
              : new Date(e.ends_at) < new Date()
                ? d.ended
                : d.closed}
          </div>
        )}
      </div>
      {open && (
        <form className="pub-grid" onSubmit={buy}>
          <div className="stack" style={{ gap: 12 }}>
            <div className="row seg-wrap">
              <b>{d.choose}</b>
              <span className="sp" />
              <span className="note">{d.pricesIn}</span>
              <div className="seg" role="group" aria-label={d.pricesIn}>
                {VIEW_CURS.map((c) => (
                  <button
                    type="button"
                    key={c}
                    className={view === c ? 'on' : ''}
                    aria-pressed={view === c}
                    onClick={() => setPicked(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
            {tiers.map((t) => (
              <div key={t.id} className={'card tier-card ' + t.kind}>
                <div className="row" style={{ alignItems: 'flex-start' }}>
                  <div style={{ flex: 1 }}>
                    <div className="row" style={{ gap: 6 }}>
                      <b>{t.name}</b>
                      {t.kind === 'vip' && <span className="tag">VIP</span>}
                      {t.kind === 'mystery' && <span className="tag warn">{d.mystery}</span>}
                    </div>
                    <div className="price">
                      {money(t.price, t.currency)}
                      {(t.currency !== pay || foreign) && (
                        <span className="note">
                          {' '}
                          {foreign
                            ? approx(conv(t.price, t.currency, 'USD', e.fx), foreign, lang)
                            : `≈ ${money(conv(t.price, t.currency, pay, e.fx), pay)}`}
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
                        aria-label={d.oneFewer(t.name)}
                      >
                        −
                      </button>
                      <span>{qty[t.id] || 0}</span>
                      <button
                        type="button"
                        className="btn sm ghost"
                        onClick={() => setQ(t, (qty[t.id] || 0) + 1)}
                        aria-label={d.oneMore(t.name)}
                      >
                        +
                      </button>
                    </div>
                  ) : (
                    <span className="tag bad">{d.soldOut}</span>
                  )}
                </div>
                {t.left > 0 && t.left <= 20 && (
                  <div className="note" style={{ color: '#b45309' }}>
                    {d.onlyLeft(t.left)}
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="card pub-card summary">
            <b>{d.yourOrder}</b>
            {lines.length ? (
              lines.map((l) => (
                <div key={l.id} className="row">
                  <span>
                    {l.qty} × {l.name}
                  </span>
                  <span className="sp" />
                  <span>{shown(conv(l.price, l.currency, pay, e.fx) * l.qty, pay)}</span>
                </div>
              ))
            ) : (
              <p className="note">{d.noneYet}</p>
            )}
            {q.n > 0 && (
              <>
                {q.buyer_fees > 0 && (
                  <div className="row note">
                    <span>{d.fees}</span>
                    <span className="sp" />
                    <span>{shown(q.buyer_fees, pay)}</span>
                  </div>
                )}
                <div className="row total">
                  <span>{d.total}</span>
                  <span className="sp" />
                  <span>{shown(q.total, pay)}</span>
                </div>
                {lines.some((l) => l.currency !== pay) && (
                  <p className="note">{d.convertedAt(String(e.fx))}</p>
                )}
                {foreign && <p className="note">{d.approxNote(money(q.total, 'USD'))}</p>}
              </>
            )}
            <label className="f" htmlFor="buyer-name">
              {d.name}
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
              {d.email}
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
                <b>{d.payPaypal}</b> <span className="tag warn">{d.testOnly}</span>
                <div className="note">
                  {d.sandbox}
                  {pay === 'JMD' && q.n > 0
                    ? d.paypalUsd(money(usd, 'USD'), money(q.total, 'JMD'), String(e.fx))
                    : ''}
                </div>
                {q.n > 0 && usd > 0 ? (
                  <PayPalPay
                    getOrder={() => ({
                      value: usd.toFixed(2),
                      description: `${d.ticketsCount(q.n)} · ${e.name}`,
                    })}
                    validate={checkBuyer}
                    onPaid={paidWithPayPal}
                    onError={setErr}
                    lang={lang}
                  />
                ) : (
                  <p className="note">{q.n > 0 ? d.freeOrder : d.chooseToPay}</p>
                )}
              </div>
            ) : (
              <p className="note">{d.sandboxLater}</p>
            )}
            <div className="callout demo-pay">
              <b>{PAYPAL_ON ? d.orDemo : d.demoPay}</b>
              <div className="note">{PAYPAL_ON ? d.demoNoteP : d.demoNote}</div>
              <label className="row" style={{ gap: 8, marginTop: 6 }}>
                <input
                  type="checkbox"
                  checked={ok}
                  onChange={(x) => setOk(x.target.checked)}
                  style={{ width: 'auto' }}
                />{' '}
                {d.understand}
              </label>
            </div>
            {err && <div className="err">{err}</div>}
            <button className="btn p" disabled={busy || !q.n || !ok}>
              {busy ? d.placing : q.n ? d.place(money(q.total, pay)) : d.choose}
            </button>
          </div>
        </form>
      )}
    </>
  );
}
