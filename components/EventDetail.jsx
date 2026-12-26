'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PageHead, Card, Kpi, Chart, Tabs, Modal, Empty } from '@pillar/core/ui';
import { api } from '@pillar/core/fmt';
import { quote, odds, conv } from '@/lib/money';
import { money, n0, when, day, STATUS, toLocalInput, fromLocalInput } from './util';

function TierEditor({ t, tiers, onSaved, onDeleted }) {
  const [f, setF] = useState(t);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => setF(t), [t]);
  const set = (k, num) => (e) =>
    setF((s) => ({
      ...s,
      [k]: e.target.type === 'checkbox' ? e.target.checked : num ? +e.target.value : e.target.value,
    }));
  const dirty =
    ['name', 'kind', 'currency', 'price', 'quantity', 'max_per_order', 'perks', 'hidden'].some(
      (k) => f[k] !== t[k],
    ) || JSON.stringify(f.pool) !== JSON.stringify(t.pool);
  const others = tiers.filter((x) => x.id !== t.id && x.kind !== 'mystery');
  const w = (id) => f.pool.find((p) => p.tier_id === id)?.weight || 0;
  const setW = (id, v) =>
    setF((s) => ({
      ...s,
      pool: [
        ...s.pool.filter((p) => p.tier_id !== id),
        ...(v > 0 ? [{ tier_id: id, weight: v }] : []),
      ].sort((a, b) => a.tier_id - b.tier_id),
    }));
  const save = async () => {
    setErr('');
    setBusy(true);
    try {
      onSaved((await api(`/api/tiers/${t.id}`, { method: 'PATCH', body: f })).tier);
    } catch (x) {
      setErr(x.message);
    }
    setBusy(false);
  };
  const del = async () => {
    if (!confirm(`Delete the tier "${t.name}"?`)) return;
    setErr('');
    try {
      await api(`/api/tiers/${t.id}`, { method: 'DELETE' });
      onDeleted(t.id);
    } catch (x) {
      setErr(x.message);
    }
  };
  const locked = t.sold > 0;
  return (
    <Card
      title={
        <span className="row" style={{ gap: 6 }}>
          {t.name}
          {t.kind !== 'standard' && (
            <span className={`tag ${t.kind === 'mystery' ? 'warn' : ''}`}>
              {t.kind === 'vip' ? 'VIP' : 'Mystery'}
            </span>
          )}
          {t.hidden && <span className="tag">Hidden</span>}
        </span>
      }
      sub={`${n0(t.sold)} sold of ${n0(t.quantity)}${t.checked_in ? ` · ${n0(t.checked_in)} scanned in` : ''}`}
      right={
        <div className="btns">
          {dirty && (
            <button className="btn sm p" onClick={save} disabled={busy}>
              Save
            </button>
          )}
          <button className="btn sm ghost" onClick={del}>
            Delete
          </button>
        </div>
      }
    >
      <div className="grid g4">
        <div className="stack">
          <label className="f">Name</label>
          <input value={f.name} onChange={set('name')} maxLength={60} />
        </div>
        <div className="stack">
          <label className="f">Kind</label>
          <select value={f.kind} onChange={set('kind')} disabled={locked}>
            <option value="standard">Standard</option>
            <option value="vip">VIP</option>
            <option value="mystery">Mystery box</option>
          </select>
        </div>
        <div className="stack">
          <label className="f">Price</label>
          <div className="row" style={{ gap: 4 }}>
            <select
              value={f.currency}
              onChange={set('currency')}
              disabled={locked}
              style={{ width: 80 }}
            >
              <option>JMD</option>
              <option>USD</option>
            </select>
            <input
              type="number"
              min={0}
              step={f.currency === 'USD' ? 1 : 100}
              value={f.price}
              onChange={set('price', 1)}
              disabled={locked}
            />
          </div>
        </div>
        <div className="stack">
          <label className="f">Quantity</label>
          <input type="number" min={t.sold} value={f.quantity} onChange={set('quantity', 1)} />
        </div>
        <div className="stack">
          <label className="f">Max per order</label>
          <input
            type="number"
            min={1}
            max={20}
            value={f.max_per_order}
            onChange={set('max_per_order', 1)}
          />
        </div>
        <div className="stack" style={{ gridColumn: 'span 2' }}>
          <label className="f">Perks shown to buyers</label>
          <input value={f.perks} onChange={set('perks')} maxLength={300} />
        </div>
        <label className="row" style={{ gap: 8, alignSelf: 'end' }}>
          <input
            type="checkbox"
            checked={f.hidden}
            onChange={set('hidden')}
            style={{ width: 'auto' }}
          />{' '}
          Hide from sale
        </label>
      </div>
      {locked && (
        <p className="note">
          Price, currency and kind are fixed once tickets are sold. Add a new tier for a new price.
        </p>
      )}
      {f.kind === 'mystery' && (
        <div className="pool">
          <b>What the box can reveal</b>{' '}
          <span className="note">
            Weights are relative; buyers see the odds as percentages before they pay. A reveal
            doesn't use up stock in the revealed tier.
          </span>
          {others.length ? (
            <div className="grid g3" style={{ marginTop: 8 }}>
              {others.map((o) => (
                <div key={o.id} className="stack">
                  <label className="f">
                    {o.name}{' '}
                    <span className="note">
                      {odds(f.pool).find((p) => p.tier_id === o.id)
                        ? `${(odds(f.pool).find((p) => p.tier_id === o.id).p * 100).toFixed(0)}%`
                        : '0%'}
                    </span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={w(o.id)}
                    onChange={(e) => setW(o.id, +e.target.value)}
                  />
                </div>
              ))}
            </div>
          ) : (
            <p className="note">Add a standard or VIP tier first.</p>
          )}
          {f.pool.length > 0 && (
            <p className="note">
              Average value of a box at list price:{' '}
              {money(
                odds(f.pool).reduce((a, p) => {
                  const x = tiers.find((y) => y.id === p.tier_id);
                  return a + (x ? conv(x.price, x.currency, f.currency, 157) * p.p : 0);
                }, 0),
                f.currency,
              )}{' '}
              against a price of {money(f.price, f.currency)}.
            </p>
          )}
        </div>
      )}
      {err && (
        <div className="err" style={{ marginTop: 8 }}>
          {err}
        </div>
      )}
    </Card>
  );
}

function Orders({ ev, tiers, onChanged }) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState(null);
  const [sell, setSell] = useState(null);
  const load = async (p = page) => {
    setErr('');
    try {
      setD(await api(`/api/events/${ev.id}/orders?${new URLSearchParams({ q, status, page: p })}`));
    } catch (x) {
      setErr(x.message);
    }
  };
  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      load(1);
    }, 250);
    return () => clearTimeout(t);
  }, [q, status]); // eslint-disable-line
  const tierName = (id) => tiers.find((t) => t.id === id)?.name || 'Deleted tier';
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
      setErr(x.message);
    }
  };
  const issue = async (e) => {
    e.preventDefault();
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
      setErr(x.message);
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
        { ...ev, fee_mode: 'absorb' },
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
                        <span className={`tag ${o.status === 'paid' ? 'ok' : 'bad'}`}>
                          {o.status === 'paid' ? 'Paid' : 'Refunded'}
                        </span>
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
                  {['JMD', 'USD'].map((c) => (
                    <button
                      type="button"
                      key={c}
                      className={sell.pay === c ? 'on' : ''}
                      onClick={() => setSell({ ...sell, pay: c })}
                    >
                      {c}
                    </button>
                  ))}
                </div>
                <span className="sp" />
                <b>{money(sq.total, sell.pay)}</b>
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

function Settings({ ev, setEv, recipients, setRecipients }) {
  const router = useRouter();
  const [f, setF] = useState({
    ...ev,
    starts_at: toLocalInput(ev.starts_at),
    ends_at: toLocalInput(ev.ends_at),
  });
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const set = (k, num) => (e) =>
    setF((s) => ({ ...s, [k]: num ? +e.target.value : e.target.value }));
  const save = async (e) => {
    e.preventDefault();
    setErr('');
    setOk('');
    try {
      const r = await api(`/api/events/${ev.id}`, {
        method: 'PATCH',
        body: { ...f, starts_at: fromLocalInput(f.starts_at), ends_at: fromLocalInput(f.ends_at) },
      });
      setEv(r.event);
      setOk('Saved.');
      router.refresh();
    } catch (x) {
      setErr(x.message);
    }
  };
  const del = async () => {
    if (!confirm(`Delete ${ev.name}?`)) return;
    setErr('');
    try {
      await api(`/api/events/${ev.id}`, { method: 'DELETE' });
      router.push('/');
      router.refresh();
    } catch (x) {
      setErr(x.message);
    }
  };
  const sum = recipients.reduce((a, r) => a + r.pct, 0);
  const addR = async () => {
    setErr('');
    try {
      const r = await api(`/api/events/${ev.id}/recipients`, {
        method: 'POST',
        body: {
          name: 'New partner',
          role: 'Partner',
          pct: Math.max(0, 100 - sum),
          currency: 'JMD',
        },
      });
      setRecipients([...recipients, r.recipient]);
    } catch (x) {
      setErr(x.message);
    }
  };
  const patchR = async (r, b) => {
    setErr('');
    try {
      const x = await api(`/api/recipients/${r.id}`, { method: 'PATCH', body: b });
      setRecipients(recipients.map((y) => (y.id === r.id ? x.recipient : y)));
    } catch (x) {
      setErr(x.message);
    }
  };
  const delR = async (r) => {
    setErr('');
    try {
      await api(`/api/recipients/${r.id}`, { method: 'DELETE' });
      setRecipients(recipients.filter((y) => y.id !== r.id));
    } catch (x) {
      setErr(x.message);
    }
  };
  return (
    <div className="grid g2" style={{ alignItems: 'start' }}>
      <Card title="Event details and fees">
        <form className="stack" onSubmit={save}>
          <label className="f">Name</label>
          <input value={f.name} onChange={set('name')} maxLength={100} required />
          <div className="grid g2">
            <div className="stack">
              <label className="f">Venue</label>
              <input value={f.venue} onChange={set('venue')} />
            </div>
            <div className="stack">
              <label className="f">City</label>
              <input value={f.city} onChange={set('city')} />
            </div>
            <div className="stack">
              <label className="f">Starts (Jamaica time)</label>
              <input
                type="datetime-local"
                value={f.starts_at}
                onChange={set('starts_at')}
                required
              />
            </div>
            <div className="stack">
              <label className="f">Ends</label>
              <input type="datetime-local" value={f.ends_at} onChange={set('ends_at')} required />
            </div>
          </div>
          <label className="f">Description</label>
          <textarea rows={3} value={f.description} onChange={set('description')} maxLength={2000} />
          <div className="grid g2">
            <div className="stack">
              <label className="f">Status</label>
              <select value={f.status} onChange={set('status')}>
                <option value="draft">Draft (public page closed)</option>
                <option value="on_sale">On sale</option>
                <option value="closed">Closed</option>
              </select>
            </div>
            <div className="stack">
              <label className="f">Fees</label>
              <select value={f.fee_mode} onChange={set('fee_mode')}>
                <option value="pass">Buyer pays fees on top</option>
                <option value="absorb">Promoter absorbs fees</option>
              </select>
            </div>
            <div className="stack">
              <label className="f">J$ per US$ (mid rate)</label>
              <input type="number" step={0.1} min={1} value={f.fx} onChange={set('fx', 1)} />
            </div>
            <div className="stack">
              <label className="f">Bank conversion spread %</label>
              <input
                type="number"
                step={0.1}
                min={0}
                max={20}
                value={f.spread_pct}
                onChange={set('spread_pct', 1)}
              />
            </div>
            <div className="stack">
              <label className="f">Platform fee %</label>
              <input
                type="number"
                step={0.1}
                min={0}
                max={50}
                value={f.platform_fee_pct}
                onChange={set('platform_fee_pct', 1)}
              />
            </div>
            <div className="stack">
              <label className="f">Platform fee per ticket (J$)</label>
              <input
                type="number"
                min={0}
                value={f.platform_fee_fixed_jmd}
                onChange={set('platform_fee_fixed_jmd', 1)}
              />
            </div>
            <div className="stack">
              <label className="f">Card processing %</label>
              <input
                type="number"
                step={0.1}
                min={0}
                max={20}
                value={f.processing_pct}
                onChange={set('processing_pct', 1)}
              />
            </div>
            <div className="stack">
              <label className="f">Colour</label>
              <input type="color" value={f.color} onChange={set('color')} />
            </div>
          </div>
          <p className="note">
            Fee changes apply to new orders. Orders already placed keep the fees they were charged.
          </p>
          {err && <div className="err">{err}</div>}
          {ok && (
            <div className="note" style={{ color: '#15803d' }}>
              {ok}
            </div>
          )}
          <div className="row">
            <button type="button" className="btn sm danger" onClick={del}>
              Delete event
            </button>
            <span className="sp" />
            <button className="btn p">Save</button>
          </div>
        </form>
      </Card>
      <Card
        title="Who gets paid"
        sub="Net ticket revenue is split by these shares. Each person is paid in the currency they choose."
        right={
          <button className="btn sm ghost" onClick={addR}>
            Add
          </button>
        }
      >
        <div className="stack">
          {recipients.map((r) => (
            <RecipientRow key={r.id} r={r} onSave={(b) => patchR(r, b)} onDelete={() => delR(r)} />
          ))}
        </div>
        <p className={'note' + (Math.abs(sum - 100) > 0.01 ? ' warn-text' : '')}>
          Shares add up to {sum}%
          {Math.abs(sum - 100) > 0.01
            ? '. The statement scales them to 100%, but you may want to fix this.'
            : '.'}
        </p>
        <Link className="btn sm ghost" href={`/payouts?event=${ev.id}`}>
          See the payout statement
        </Link>
      </Card>
    </div>
  );
}
function RecipientRow({ r, onSave, onDelete }) {
  const [f, setF] = useState(r);
  useEffect(() => setF(r), [r]);
  const dirty = ['name', 'role', 'pct', 'currency'].some((k) => f[k] !== r[k]);
  return (
    <div className="row recip">
      <input
        value={f.name}
        onChange={(e) => setF({ ...f, name: e.target.value })}
        maxLength={80}
        style={{ flex: 2 }}
        aria-label="Name"
      />
      <input
        value={f.role}
        onChange={(e) => setF({ ...f, role: e.target.value })}
        maxLength={40}
        style={{ flex: 1 }}
        aria-label="Role"
      />
      <input
        type="number"
        min={0}
        max={100}
        value={f.pct}
        onChange={(e) => setF({ ...f, pct: +e.target.value })}
        style={{ width: 70 }}
        aria-label="Share %"
      />
      <select
        value={f.currency}
        onChange={(e) => setF({ ...f, currency: e.target.value })}
        style={{ width: 80 }}
        aria-label="Paid in"
      >
        <option>JMD</option>
        <option>USD</option>
      </select>
      {dirty && (
        <button className="btn sm p" onClick={() => onSave(f)}>
          Save
        </button>
      )}
      <button className="btn sm ghost" onClick={onDelete} aria-label="Remove">
        ✕
      </button>
    </div>
  );
}

export default function EventDetail({ data, initialTab }) {
  const router = useRouter();
  const [ev, setEv] = useState(data.event);
  const [tiers, setTiers] = useState(data.tiers);
  const [recipients, setRecipients] = useState(data.recipients);
  const [tab, setTab] = useState(initialTab);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  const refresh = async () => {
    const r = await api(`/api/events/${ev.id}`);
    setTiers(r.tiers);
    setEv(r.event);
  };
  const cap = tiers.reduce((a, t) => a + t.quantity, 0),
    sold = tiers.reduce((a, t) => a + t.sold, 0),
    inside = tiers.reduce((a, t) => a + t.checked_in, 0);
  const salesJ = data.daily.reduce((a, d) => a + d.sales_jmd, 0);
  const daily = useMemo(() => {
    const D = data.daily.slice(-45);
    return { labels: D.map((d) => d.day.slice(5)), values: D.map((d) => d.tickets) };
  }, [data.daily]);
  const [tone, label] = STATUS[ev.status];
  const url = typeof window !== 'undefined' ? `${location.origin}/e/${ev.slug}` : `/e/${ev.slug}`;
  const addTier = async () => {
    setErr('');
    try {
      const r = await api(`/api/events/${ev.id}/tiers`, {
        method: 'POST',
        body: { name: 'New tier', price: 5000, quantity: 100 },
      });
      setTiers([...tiers, r.tier]);
    } catch (x) {
      setErr(x.message);
    }
  };
  const setStatus = async (status) => {
    setErr('');
    try {
      const r = await api(`/api/events/${ev.id}`, { method: 'PATCH', body: { status } });
      setEv(r.event);
      router.refresh();
    } catch (x) {
      setErr(x.message);
    }
  };
  const tierName = (id) => tiers.find((t) => t.id === id)?.name || 'Deleted tier';
  return (
    <>
      <PageHead
        title={ev.name}
        sub={`${day(ev.starts_at)} · ${ev.venue}${ev.city ? `, ${ev.city}` : ''}`}
      >
        <span className={`tag ${tone}`}>{label}</span>
        {ev.status === 'draft' && (
          <button className="btn p" onClick={() => setStatus('on_sale')}>
            Put on sale
          </button>
        )}
        {ev.status === 'on_sale' && (
          <button className="btn ghost" onClick={() => setStatus('closed')}>
            Close sales
          </button>
        )}
        {ev.status !== 'draft' && (
          <a className="btn ghost" href={`/e/${ev.slug}`} target="_blank" rel="noreferrer">
            Public page
          </a>
        )}
      </PageHead>
      {err && (
        <div className="err" style={{ marginBottom: 12 }}>
          {err}
        </div>
      )}
      <Tabs
        tabs={[
          ['overview', 'Overview'],
          ['tiers', `Tickets (${tiers.length})`],
          ['orders', 'Orders'],
          ['settings', 'Settings and split'],
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'overview' && (
        <>
          <div className="grid g4" style={{ margin: '16px 0' }}>
            <Kpi
              label="Tickets sold"
              value={n0(sold)}
              note={`of ${n0(cap)} (${cap ? Math.round((sold / cap) * 100) : 0}%)`}
            />
            <Kpi
              label="Ticket sales"
              value={money(salesJ, 'JMD')}
              note="Before fees, in JMD at the event rate"
            />
            <Kpi
              label="Scanned in"
              value={n0(inside)}
              note={sold ? `${Math.round((inside / sold) * 100)}% of valid tickets` : ''}
            />
            <Kpi
              label="Public checkout"
              value={ev.status === 'on_sale' ? 'Open' : 'Closed'}
              tone={ev.status === 'on_sale' ? 'ok' : ''}
              note={ev.status === 'draft' ? 'Put the event on sale to open it' : ''}
            />
          </div>
          {ev.status !== 'draft' && (
            <div className="callout row" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
              <span>Public checkout link:</span>
              <span className="mono">{url}</span>
              <button
                className="btn sm ghost"
                onClick={() => {
                  navigator.clipboard?.writeText(url);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
              >
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          )}
          <div className="grid g2" style={{ alignItems: 'start' }}>
            <Card title="Tickets sold per day">
              {daily.values.length ? (
                <Chart
                  kind="bar"
                  labels={daily.labels}
                  values={daily.values}
                  color={ev.color}
                  yFmt={(v) => n0(v)}
                />
              ) : (
                <Empty title="No sales yet" />
              )}
            </Card>
            <Card title="By tier">
              <div className="tbl-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Tier</th>
                      <th>Price</th>
                      <th>Sold</th>
                      <th>Left</th>
                      <th>In</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tiers.map((t) => (
                      <tr key={t.id}>
                        <td>
                          {t.name}
                          {t.hidden && <span className="note"> (hidden)</span>}
                        </td>
                        <td>{money(t.price, t.currency)}</td>
                        <td>{n0(t.sold)}</td>
                        <td>{n0(t.quantity - t.sold)}</td>
                        <td>{n0(t.checked_in)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {data.reveals.length > 0 && (
                <div style={{ marginTop: 10 }}>
                  <b>Mystery box reveals so far</b>
                  {Object.entries(
                    data.reveals.reduce((a, r) => {
                      (a[r.tier_id] ||= []).push(r);
                      return a;
                    }, {}),
                  ).map(([mid, rs]) => {
                    const tot = rs.reduce((a, r) => a + r.n, 0);
                    const t = tiers.find((x) => x.id === +mid);
                    return (
                      <div key={mid} className="note">
                        {tierName(+mid)}:{' '}
                        {rs
                          .map(
                            (r) =>
                              `${tierName(r.revealed_tier_id)} ${r.n} (${Math.round((r.n / tot) * 100)}%${t ? `, odds ${Math.round((odds(t.pool).find((p) => p.tier_id === r.revealed_tier_id)?.p || 0) * 100)}%` : ''})`,
                          )
                          .join(' · ')}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
      {tab === 'tiers' && (
        <div className="stack" style={{ gap: 12, marginTop: 16 }}>
          {tiers.map((t) => (
            <TierEditor
              key={t.id}
              t={t}
              tiers={tiers}
              onSaved={(nt) => setTiers(tiers.map((x) => (x.id === nt.id ? nt : x)))}
              onDeleted={(id) => refresh().catch(() => setTiers(tiers.filter((x) => x.id !== id)))}
            />
          ))}
          <div>
            <button className="btn ghost" onClick={addTier}>
              Add a ticket tier
            </button>
          </div>
        </div>
      )}
      {tab === 'orders' && (
        <div style={{ marginTop: 16 }}>
          <Orders ev={ev} tiers={tiers} onChanged={refresh} />
        </div>
      )}
      {tab === 'settings' && (
        <div style={{ marginTop: 16 }}>
          <Settings ev={ev} setEv={setEv} recipients={recipients} setRecipients={setRecipients} />
        </div>
      )}
    </>
  );
}
