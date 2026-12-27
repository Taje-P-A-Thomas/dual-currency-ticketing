'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PageHead, Card, Kpi, Chart, Tabs, Empty } from '@pillar/core/ui';
import { api } from '@pillar/core/fmt';
import { odds } from '@/lib/money';
import { money, n0, day, STATUS } from './util';
import { TierEditor } from './TierEditor';
import { Orders } from './EventOrders';
import { Settings } from './EventSettings';

/** @param {{ data: import('@/lib/types').EventData, initialTab: string }} props */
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
      setErr(/** @type {Error} */ (x).message);
    }
  };
  /** @param {import('@/lib/types').TicketEvent['status']} status */
  const setStatus = async (status) => {
    setErr('');
    try {
      const r = await api(`/api/events/${ev.id}`, { method: 'PATCH', body: { status } });
      setEv(r.event);
      router.refresh();
    } catch (x) {
      setErr(/** @type {Error} */ (x).message);
    }
  };
  /** @param {number | null} id */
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
                    }, /** @type {Record<number, import('@/lib/types').Reveal[]>} */ ({})),
                  ).map(([mid, rs]) => {
                    const tot = rs.reduce((a, r) => a + r.n, 0);
                    const t = tiers.find((x) => x.id === +mid);
                    return (
                      <div key={mid} className="note">
                        {tierName(+mid)}:{' '}
                        {rs
                          .map((r) => {
                            const share = Math.round((r.n / tot) * 100);
                            const p = t
                              ? odds(t.pool).find((o) => o.tier_id === r.revealed_tier_id)?.p
                              : 0;
                            const chance = t ? `, odds ${Math.round((p || 0) * 100)}%` : '';
                            return `${tierName(r.revealed_tier_id)} ${r.n} (${share}%${chance})`;
                          })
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
