'use client';
// Ticketing: an event's Orders tab (search, refunds, comps and door sales).
import { useEffect, useState } from 'react';
import { Card, Modal, Empty } from '@pillar/core/ui';
import { api } from '@pillar/core/fmt';
import { quote } from '@/lib/money';
import { t } from '@/lib/i18n';
import { money, n0, when, day } from './util';

// The organiser's dashboard stays in English; its PayPal wording lives with the other PayPal text.
const dash = t('en');

/** @typedef {import('@/lib/types').Cur} Cur */
/** @typedef {import('@/lib/types').OrderRow} OrderRow */
/** One page of orders, as GET /api/events/[id]/orders sends it. */
/** @typedef {{ total: number, per: number, page: number, orders: OrderRow[] }} OrdersPage */
/**
 * A door sale or comp tickets being entered: quantities by tier id.
 * @typedef {{ source: 'door' | 'comp', name: string, email: string, pay: Cur,
 *   qty: Record<number, number> }} Sale
 */
/**
 * @param {{ ev: import('@/lib/types').TicketEvent, tiers: import('@/lib/types').TierRow[],
 *   onChanged: () => unknown }} props
 */
export function Orders({ ev, tiers, onChanged }) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [d, setD] = useState(/** @type {OrdersPage | null} */ (null));
  const [err, setErr] = useState('');
  const [open, setOpen] = useState(/** @type {number | null} */ (null));
  const [sell, setSell] = useState(/** @type {Sale | null} */ (null));
  const load = async (p = page) => {
    setErr('');
    try {
      setD(
        await api(
          `/api/events/${ev.id}/orders?${new URLSearchParams({ q, status, page: String(p) })}`,
        ),
      );
    } catch (x) {
      setErr(/** @type {Error} */ (x).message);
    }
  };
  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      load(1);
    }, 250);
    return () => clearTimeout(t);
  }, [q, status]); // eslint-disable-line
  /** @param {number | null} id */
  const tierName = (id) => tiers.find((t) => t.id === id)?.name || 'Deleted tier';
  /** @param {OrderRow} o */
  const refund = async (o) => {
    if (
      !confirm(
        `Refund order ${o.ref} (${money(o.total, o.pay_currency)}) to ${o.buyer_name}? Its tickets stop working at the gate. The card processing fee is not returned.`,
      )
    )
      return;
    setErr('');
    try {
      await api(`/api/orders/${o.id}/refund`, { method: 'POST' });
      load();
      onChanged();
    } catch (x) {
      setErr(/** @type {Error} */ (x).message);
    }
  };
  /** @param {import('react').FormEvent} e */
  const issue = async (e) => {
    e.preventDefault();
    if (!sell) return; // the form only shows while a sale is being entered
    setErr('');
    try {
      await api(`/api/events/${ev.id}/orders`, {
        method: 'POST',
        body: {
          source: sell.source,
          buyer_name: sell.name,
          buyer_email: sell.email,
          pay_currency: sell.pay,
          items: Object.entries(sell.qty).map(([tier_id, qty]) => ({ tier_id, qty })),
        },
      });
      setSell(null);
      setQ('');
      load(1);
      onChanged();
    } catch (x) {
      setErr(/** @type {Error} */ (x).message);
    }
  };
  const sq = sell
    ? quote(
        tiers
          .filter((t) => sell.qty[t.id] > 0)
          .map((t) => ({
            price: sell.source === 'comp' ? 0 : t.price,
            currency: t.currency,
            qty: sell.qty[t.id],
          })),
        sell.pay,
        { ...ev, fee_mode: /** @type {'absorb'} */ ('absorb') },
      )
    : null;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.per)) : 1;
  return (
    <>
      <div className="row" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
        <input
          placeholder="Search buyer, email, order or ticket code"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ maxWidth: 320 }}
        />
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          style={{ width: 'auto' }}
        >
          <option value="">All orders</option>
          <option value="paid">Paid</option>
          <option value="refunded">Refunded</option>
          <option value="online">Online</option>
          <option value="door">Door sales</option>
          <option value="comp">Complimentary</option>
        </select>
        <span className="sp" />
        {ev.status !== 'draft' && (
          <>
            <button
              className="btn sm ghost"
              onClick={() => setSell({ source: 'door', name: '', email: '', pay: 'JMD', qty: {} })}
            >
              Door sale
            </button>
            <button
              className="btn sm ghost"
              onClick={() => setSell({ source: 'comp', name: '', email: '', pay: 'JMD', qty: {} })}
            >
              Comp tickets
            </button>
          </>
        )}
        <a className="btn sm ghost" href={`/api/events/${ev.id}/export`}>
          CSV
        </a>
      </div>
      {err && (
        <div className="err" style={{ marginBottom: 8 }}>
          {err}
        </div>
      )}
      {!d ? (
        <p className="note">Loading…</p>
      ) : !d.orders.length ? (
        <Empty title="No orders">
          {q || status
            ? 'Nothing matches that search.'
            : 'Orders from the public page, the door and comps show up here.'}
        </Empty>
      ) : (
        <>
          <div className="tbl-wrap">
            <table>
              <thead>
                <tr>
                  <th>When</th>
                  <th>Order</th>
                  <th>Buyer</th>
                  <th>Tickets</th>
                  <th>Paid</th>
                  <th>Source</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {d.orders.map((o) => (
                  <>
                    <tr
                      key={o.id}
                      onClick={() => setOpen(open === o.id ? null : o.id)}
                      style={{ cursor: 'pointer' }}
                    >
                      <td className="note">{when(o.created_at)}</td>
                      <td className="mono">{o.ref}</td>
                      <td>
                        {o.buyer_name}
                        <div className="note">{o.buyer_email}</div>
                      </td>
                      <td>{o.tickets?.length || 0}</td>
                      <td>{o.total > 0 ? money(o.total, o.pay_currency) : 'Free'}</td>
                      <td>
                        {o.source === 'online' ? 'Online' : o.source === 'door' ? 'Door' : 'Comp'}
                      </td>
                      <td>
                        {o.status === 'paid' && o.payment_status === 'unverified' ? (
                          <span
                            className="tag warn"
                            title={dash.notVerifiedTitle(String(o.payment_ref))}
                          >
                            {dash.notVerifiedTag}
                          </span>
                        ) : (
                          <span className={`tag ${o.status === 'paid' ? 'ok' : 'bad'}`}>
                            {o.status === 'paid' ? 'Paid' : 'Refunded'}
                          </span>
                        )}
                      </td>
                      <td className="btns" onClick={(e) => e.stopPropagation()}>
                        <a
                          className="btn sm ghost"
                          href={`/o/${o.ref}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Passes
                        </a>
                        {o.status === 'paid' && o.total > 0 && (
                          <button className="btn sm ghost" onClick={() => refund(o)}>
                            Refund
                          </button>
                        )}
                      </td>
                    </tr>
                    {open === o.id && (
                      <tr key={`${o.id}-x`}>
                        <td colSpan={8} className="sub-row">
                          <div className="row note" style={{ flexWrap: 'wrap', gap: 14 }}>
                            <span>Subtotal {money(o.subtotal, o.pay_currency)}</span>
                            <span>Buyer fees {money(o.buyer_fees, o.pay_currency)}</span>
                            <span>Platform fee {money(o.platform_fee, o.pay_currency)}</span>
                            <span>Card processing {money(o.processing_fee, o.pay_currency)}</span>
                          </div>
                          <table className="mini-tbl">
                            <tbody>
                              {(o.tickets || []).map((k) => (
                                <tr key={k.id}>
                                  <td className="mono">{k.code}</td>
                                  <td>
                                    {tierName(k.tier_id)}
                                    {k.revealed_tier_id && (
                                      <>
                                        {' '}
                                        → <b>{tierName(k.revealed_tier_id)}</b>
                                      </>
                                    )}
                                  </td>
                                  <td>
                                    {k.status === 'void'
                                      ? 'Void'
                                      : k.checked_in_at
                                        ? `In at ${when(k.checked_in_at, { day: undefined, month: undefined, year: undefined })}`
                                        : 'Not scanned'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </td>
                      </tr>
                    )}
                  </>
                ))}
              </tbody>
            </table>
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <span className="note">{n0(d.total)} orders</span>
            <span className="sp" />
            <button
              className="btn sm ghost"
              disabled={page <= 1}
              onClick={() => {
                setPage(page - 1);
                load(page - 1);
              }}
            >
              Previous
            </button>
            <span className="note">
              Page {page} of {pages}
            </span>
            <button
              className="btn sm ghost"
              disabled={page >= pages}
              onClick={() => {
                setPage(page + 1);
                load(page + 1);
              }}
            >
              Next
            </button>
          </div>
        </>
      )}
      <Modal
        open={!!sell}
        onClose={() => setSell(null)}
        title={sell?.source === 'comp' ? 'Issue complimentary tickets' : 'Record a door sale'}
      >
        {sell && (
          <form className="stack" onSubmit={issue}>
            {tiers.map((t) => (
              <div key={t.id} className="row">
                <span style={{ flex: 1 }}>
                  {t.name}{' '}
                  <span className="note">
                    {money(t.price, t.currency)} · {n0(t.quantity - t.sold)} left
                  </span>
                </span>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={sell.qty[t.id] || 0}
                  onChange={(e) =>
                    setSell({ ...sell, qty: { ...sell.qty, [t.id]: +e.target.value } })
                  }
                  style={{ width: 70 }}
                />
              </div>
            ))}
            <label className="f">Name</label>
            <input
              value={sell.name}
              onChange={(e) => setSell({ ...sell, name: e.target.value })}
              required
              maxLength={80}
            />
            <label className="f">Email (optional)</label>
            <input
              type="email"
              value={sell.email}
              onChange={(e) => setSell({ ...sell, email: e.target.value })}
              maxLength={120}
            />
            {sell.source === 'door' && (
              <div className="row">
                <span className="f">Paid in</span>
                <div className="seg">
                  {
                    /** @type {Cur[]} */ (['JMD', 'USD']).map((c) => (
                      <button
                        type="button"
                        key={c}
                        className={sell.pay === c ? 'on' : ''}
                        onClick={() => setSell({ ...sell, pay: c })}
                      >
                        {c}
                      </button>
                    ))
                  }
                </div>
                <span className="sp" />
                {/* sq is set whenever a sale is being entered */}
                <b>{money(/** @type {import('@/lib/types').Quote} */ (sq).total, sell.pay)}</b>
              </div>
            )}
            <p className="note">
              {sell.source === 'comp'
                ? 'Comp tickets are free and count against stock.'
                : 'Door sales are recorded as cash at the gate: no service or card fee for the buyer, and the platform fee still applies.'}
            </p>
            {err && <div className="err">{err}</div>}
            <div className="row">
              <span className="sp" />
              <button type="button" className="btn ghost" onClick={() => setSell(null)}>
                Cancel
              </button>
              <button className="btn p" disabled={!sq?.n}>
                Issue {sq?.n || ''} ticket{sq?.n === 1 ? '' : 's'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
