'use client';
// Ticketing: editing one ticket tier of an event.
import { useEffect, useState } from 'react';
import { Card } from '@pillar/core/ui';
import { api } from '@pillar/core/fmt';
import { odds, conv } from '@/lib/money';
import { money, n0 } from './util';

export function TierEditor({ t, tiers, onSaved, onDeleted }) {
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
