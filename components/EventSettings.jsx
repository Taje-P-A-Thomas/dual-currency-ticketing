'use client';
// Ticketing: an event's Settings tab (details, fees and payout recipients).
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card } from '@pillar/core/ui';
import { api } from '@pillar/core/fmt';
import { toLocalInput, fromLocalInput } from './util';

/** @typedef {import('@/lib/types').TicketEvent} TicketEvent */
/** @typedef {import('@/lib/types').Recipient} Recipient */
/** @typedef {import('react').ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>} FieldChange */
/**
 * @param {{ ev: TicketEvent, setEv: (ev: TicketEvent) => void, recipients: Recipient[],
 *   setRecipients: (rs: Recipient[]) => void }} props
 */
export function Settings({ ev, setEv, recipients, setRecipients }) {
  const router = useRouter();
  const [f, setF] = useState({
    ...ev,
    starts_at: toLocalInput(ev.starts_at),
    ends_at: toLocalInput(ev.ends_at),
  });
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  /** @param {keyof TicketEvent} k @param {1} [num] read the field as a number */
  const set = (k, num) => (/** @type {FieldChange} */ e) =>
    setF((s) => ({ ...s, [k]: num ? +e.target.value : e.target.value }));
  /** @param {import('react').FormEvent} e */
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
      setErr(/** @type {Error} */ (x).message);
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
      setErr(/** @type {Error} */ (x).message);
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
      setErr(/** @type {Error} */ (x).message);
    }
  };
  /** @param {Recipient} r @param {Partial<Recipient>} b */
  const patchR = async (r, b) => {
    setErr('');
    try {
      const x = await api(`/api/recipients/${r.id}`, { method: 'PATCH', body: b });
      setRecipients(recipients.map((y) => (y.id === r.id ? x.recipient : y)));
    } catch (x) {
      setErr(/** @type {Error} */ (x).message);
    }
  };
  /** @param {Recipient} r */
  const delR = async (r) => {
    setErr('');
    try {
      await api(`/api/recipients/${r.id}`, { method: 'DELETE' });
      setRecipients(recipients.filter((y) => y.id !== r.id));
    } catch (x) {
      setErr(/** @type {Error} */ (x).message);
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

/**
 * @param {{ r: Recipient, onSave: (b: Recipient) => unknown, onDelete: () => unknown }} props
 */
function RecipientRow({ r, onSave, onDelete }) {
  const [f, setF] = useState(r);
  useEffect(() => setF(r), [r]);
  const dirty = /** @type {(keyof Recipient)[]} */ (['name', 'role', 'pct', 'currency']).some(
    (k) => f[k] !== r[k],
  );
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
        onChange={(e) =>
          setF({ ...f, currency: /** @type {import('@/lib/types').Cur} */ (e.target.value) })
        }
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
