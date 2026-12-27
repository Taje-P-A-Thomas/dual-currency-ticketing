'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { PageHead, Card, Kpi, Chart, Empty } from '@pillar/core/ui';
import { toCSV, download } from '@pillar/core/fmt';
import { statement, CUR } from '@/lib/money';
import { money, n0 } from './util';

/** @typedef {import('@/lib/types').EventRow} EventRow */
/**
 * @param {{ events: EventRow[],
 *   orders: (Pick<import('@/lib/types').Order, 'event_id' | 'pay_currency' | 'total' | 'platform_fee'
 *     | 'processing_fee' | 'status'>)[],
 *   recipients: import('@/lib/types').Recipient[], initialEvent: number | null }} props
 */
export default function Payouts({ events, orders, recipients, initialEvent }) {
  const live = events.filter((e) => orders.some((o) => o.event_id === e.id));
  const [eid, setEid] = useState(
    initialEvent && events.some((e) => e.id === initialEvent)
      ? initialEvent
      : (live[0] || events[0])?.id || null,
  );
  // ev is only read once st is set, and st is set only when there is an event.
  const ev = /** @type {EventRow} */ (events.find((e) => e.id === eid));
  const R = recipients.filter((r) => r.event_id === eid);
  const st = useMemo(
    () =>
      ev
        ? statement(
            orders.filter((o) => o.event_id === eid),
            R,
            ev,
          )
        : null,
    [ev, eid, orders, R],
  ); // eslint-disable-line
  if (!events.length)
    return (
      <>
        <PageHead title="Payouts" />
        <Empty title="No events yet">
          <Link href="/">Create an event</Link> to see how its money is split.
        </Empty>
      </>
    );
  const csv = () => {
    if (!st) return;
    /** @type {unknown[][]} */
    const rows = [
      [
        'Recipient',
        'Role',
        'Share %',
        'Paid in',
        'Entitled',
        'From same-currency sales',
        'Converted from',
        'Converted amount used',
        'After conversion',
        'Payout',
      ],
    ];
    st.recipients.forEach((r) =>
      rows.push([
        r.name,
        r.role,
        r.pct,
        r.currency,
        r.entitled.toFixed(2),
        r.same.toFixed(2),
        r.converted_from.currency,
        r.converted_from.amount.toFixed(2),
        r.converted.toFixed(2),
        r.payout.toFixed(2),
      ]),
    );
    download(`${ev.slug}-payouts.csv`, toCSV(rows), 'text/csv');
  };
  return (
    <>
      <PageHead
        title="Payouts"
        sub="Concept only: how ticket money in two currencies would be split. Nothing here moves money."
      >
        <select
          value={eid || ''}
          onChange={(e) => setEid(+e.target.value)}
          style={{ width: 'auto' }}
          aria-label="Event"
        >
          {events.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
        {st && R.length > 0 && (
          <button className="btn ghost" onClick={csv}>
            CSV
          </button>
        )}
      </PageHead>
      {!st ? null : (
        <>
          <div className="grid g4" style={{ marginBottom: 16 }}>
            <Kpi
              label="Net to split"
              value={money(st.totalJ, 'JMD')}
              note={`≈ ${money(st.totalU, 'USD')} at J$${ev.fx} per US$`}
              tone={st.negative ? 'bad' : ''}
            />
            <Kpi
              label="Platform fees kept"
              value={money(st.pot.JMD.platform + st.pot.USD.platform * ev.fx, 'JMD')}
              note="Returned on refunds"
            />
            <Kpi
              label="Card processing"
              value={money(st.pot.JMD.processing + st.pot.USD.processing * ev.fx, 'JMD')}
              note="Not returned on refunds"
            />
            <Kpi
              label="Conversion cost"
              value={money(st.fxCostJ, 'JMD')}
              note={`${ev.spread_pct}% spread on money paid out in the other currency`}
              tone={st.fxCostJ > 0 ? 'warn' : ''}
            />
          </div>
          {st.negative && (
            <div className="err" style={{ marginBottom: 12 }}>
              Refunds and fees are more than sales, so there is nothing to pay out.
            </div>
          )}
          <div className="grid g2" style={{ alignItems: 'start' }}>
            <Card
              title="Money in, by currency"
              sub="Buyers choose JMD or USD at checkout. Each currency is its own pot."
            >
              <div className="tbl-wrap">
                <table>
                  <thead>
                    <tr>
                      <th />
                      <th>JMD</th>
                      <th>USD</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Orders</td>
                      {CUR.map((c) => (
                        <td key={c}>{n0(st.pot[c].orders)}</td>
                      ))}
                    </tr>
                    <tr>
                      <td>Collected from buyers</td>
                      {CUR.map((c) => (
                        <td key={c}>{money(st.pot[c].gross, c)}</td>
                      ))}
                    </tr>
                    <tr>
                      <td>Refunded ({n0(st.pot.JMD.refunds + st.pot.USD.refunds)})</td>
                      {CUR.map((c) => (
                        <td key={c} className="neg">
                          −{money(st.pot[c].refunded, c)}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td>Platform fee</td>
                      {CUR.map((c) => (
                        <td key={c} className="neg">
                          −{money(st.pot[c].platform, c)}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td>Card processing</td>
                      {CUR.map((c) => (
                        <td key={c} className="neg">
                          −{money(st.pot[c].processing, c)}
                        </td>
                      ))}
                    </tr>
                    <tr className="tot">
                      <td>Net in this currency</td>
                      {CUR.map((c) => (
                        <td key={c}>{money(st.pot[c].net, c)}</td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="note">
                When buyers pay fees on top, the collected amount includes those fees, so the net is
                close to the ticket price.
              </p>
            </Card>
            <Card
              title="Who gets what"
              sub={
                R.length
                  ? 'Each share is of the combined net. Same-currency money is used first; any gap is converted.'
                  : ''
              }
              right={
                <Link className="btn sm ghost" href={`/events/${eid}?tab=settings`}>
                  Edit split
                </Link>
              }
            >
              {!R.length ? (
                <Empty title="No one to pay">Add recipients on the event's settings tab.</Empty>
              ) : (
                <>
                  <div className="tbl-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Recipient</th>
                          <th>Share</th>
                          <th>Payout</th>
                          <th>How it's made up</th>
                        </tr>
                      </thead>
                      <tbody>
                        {st.recipients.map((r) => (
                          <tr key={r.id}>
                            <td>
                              {r.name}
                              <div className="note">{r.role}</div>
                            </td>
                            <td>{st.pctSum ? Math.round(r.share * 1000) / 10 : 0}%</td>
                            <td>
                              <b>{money(r.payout, r.currency)}</b>
                            </td>
                            <td className="note">
                              {money(r.same, r.currency)} from {r.currency} sales
                              {r.converted > 0 && (
                                <>
                                  <br />+ {money(r.converted, r.currency)} converted from{' '}
                                  {money(r.converted_from.amount, r.converted_from.currency)}
                                </>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {Math.abs(st.pctSum - 100) > 0.01 && (
                    <p className="note warn-text">
                      Shares add up to {st.pctSum}%, so they are scaled to 100%.
                    </p>
                  )}
                  {st.recipients.some((r) => r.payout > 0) && (
                    <Chart
                      kind="hbar"
                      labels={st.recipients.map((r) => r.name)}
                      values={st.recipients.map((r) =>
                        r.currency === 'USD' ? r.payout * ev.fx : r.payout,
                      )}
                      color={ev.color}
                      xFmt={(v) => money(v, 'JMD')}
                    />
                  )}
                  <p className="note">
                    Bar lengths are in J$ at the event's mid rate so USD and JMD payouts can be
                    compared.
                  </p>
                </>
              )}
            </Card>
          </div>
        </>
      )}
    </>
  );
}
