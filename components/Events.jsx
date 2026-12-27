'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PageHead, Card, Kpi, Modal, Empty } from '@pillar/core/ui';
import { api } from '@pillar/core/fmt';
import { money, n0, day, STATUS, toLocalInput, fromLocalInput } from './util';

/** @typedef {import('@/lib/types').EventRow} EventRow */
/** @param {{ events: EventRow[] }} props */
export default function Events({ events }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const soon = new Date(Date.now() + 30 * 864e5);
  soon.setUTCHours(1, 0, 0, 0);
  const [f, setF] = useState({
    name: '',
    venue: '',
    city: 'Kingston',
    starts_at: toLocalInput(soon.toISOString()),
    hours: 6,
  });
  const sold = events.reduce((a, e) => a + e.sold, 0);
  const sales = events.reduce((a, e) => a + e.sales_jmd, 0);
  const live = events.filter((e) => e.status === 'on_sale').length;
  const past = events.filter((e) => new Date(e.ends_at) < new Date());
  const pIn = past.reduce((a, e) => a + e.checked_in, 0),
    pSold = past.reduce((a, e) => a + e.sold, 0);
  /** @param {import('react').FormEvent} ev */
  const create = async (ev) => {
    ev.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const s = fromLocalInput(f.starts_at);
      const r = await api('/api/events', {
        method: 'POST',
        body: {
          ...f,
          starts_at: s,
          ends_at: new Date(new Date(s).getTime() + f.hours * 36e5).toISOString(),
        },
      });
      router.push(`/events/${r.event.id}?tab=tiers`);
    } catch (x) {
      setErr(/** @type {Error} */ (x).message);
      setBusy(false);
    }
  };
  return (
    <>
      <PageHead title="Events" sub="Your fictional events, their sales and how many people got in.">
        <button className="btn p" onClick={() => setOpen(true)}>
          New event
        </button>
      </PageHead>
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <Kpi label="Tickets sold" value={n0(sold)} note={`${events.length} events`} />
        <Kpi
          label="Ticket sales"
          value={money(sales, 'JMD')}
          note="Before fees, USD converted at each event's rate"
        />
        <Kpi label="On sale now" value={live} />
        <Kpi
          label="Turn-up at past events"
          value={pSold ? `${Math.round((pIn / pSold) * 100)}%` : '—'}
          note={pSold ? `${n0(pIn)} of ${n0(pSold)} scanned in` : 'No past events yet'}
        />
      </div>
      {!events.length ? (
        <Empty title="No events yet">
          Create one to set up tickets and a public checkout page.
        </Empty>
      ) : (
        <div className="grid g3">
          {events.map((e) => {
            const [tone, label] = STATUS[e.status];
            const pct = e.capacity ? e.sold / e.capacity : 0;
            const ended = new Date(e.ends_at) < new Date();
            return (
              <Card
                key={e.id}
                title={<Link href={`/events/${e.id}`}>{e.name}</Link>}
                sub={`${day(e.starts_at)} · ${e.venue}${e.city ? `, ${e.city}` : ''}`}
                right={
                  <span className={`tag ${tone}`}>
                    {ended && e.status !== 'closed' ? 'Ended' : label}
                  </span>
                }
                style={{ borderTop: `4px solid ${e.color}` }}
              >
                <div className="bar">
                  <i style={{ width: `${Math.min(100, pct * 100)}%`, background: e.color }} />
                </div>
                <div className="row note" style={{ marginTop: 6 }}>
                  <span>
                    {n0(e.sold)} of {n0(e.capacity)} sold ({Math.round(pct * 100)}%)
                  </span>
                  <span className="sp" />
                  <span>{money(e.sales_jmd, 'JMD')}</span>
                </div>
                {e.checked_in > 0 && <div className="note">{n0(e.checked_in)} scanned in</div>}
                <div className="btns" style={{ marginTop: 10 }}>
                  <Link className="btn sm p" href={`/events/${e.id}`}>
                    Manage
                  </Link>
                  {e.status !== 'draft' && (
                    <a
                      className="btn sm ghost"
                      href={`/e/${e.slug}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Public page
                    </a>
                  )}
                  {!ended && e.status !== 'draft' && (
                    <Link className="btn sm ghost" href={`/checkin?event=${e.id}`}>
                      Check-in
                    </Link>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="New event">
        <form className="stack" onSubmit={create}>
          <label className="f">Name</label>
          <input
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
            maxLength={100}
            required
            autoFocus
          />
          <div className="grid g2">
            <div className="stack">
              <label className="f">Venue</label>
              <input
                value={f.venue}
                onChange={(e) => setF({ ...f, venue: e.target.value })}
                maxLength={100}
              />
            </div>
            <div className="stack">
              <label className="f">City</label>
              <input
                value={f.city}
                onChange={(e) => setF({ ...f, city: e.target.value })}
                maxLength={60}
              />
            </div>
          </div>
          <div className="grid g2">
            <div className="stack">
              <label className="f">Starts (Jamaica time)</label>
              <input
                type="datetime-local"
                value={f.starts_at}
                onChange={(e) => setF({ ...f, starts_at: e.target.value })}
                required
              />
            </div>
            <div className="stack">
              <label className="f">Length (hours)</label>
              <input
                type="number"
                min={1}
                max={72}
                value={f.hours}
                onChange={(e) => setF({ ...f, hours: +e.target.value || 1 })}
              />
            </div>
          </div>
          <p className="note">
            It starts as a draft with two sample tiers. You can change everything before putting it
            on sale.
          </p>
          {err && <div className="err">{err}</div>}
          <div className="row">
            <span className="sp" />
            <button type="button" className="btn ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button className="btn p" disabled={busy}>
              {busy ? 'Creating…' : 'Create event'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
