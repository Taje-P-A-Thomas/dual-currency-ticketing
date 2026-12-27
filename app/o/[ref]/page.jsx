import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { orderView } from '@/lib/orders';
import { qrSvg } from '@/lib/qr';
import PublicShell from '@/components/PublicShell';
import { F, noSept } from '@pillar/core/fmt';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Your tickets', robots: { index: false } };
/** @param {string} d */
const when = (d) =>
  noSept(
    new Date(d).toLocaleString('en-JM', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: 'America/Jamaica',
    }),
  );
/** @param {Pick<import('@pillar/core/meta').PageProps, 'params'>} props */
export default async function Page({ params }) {
  const { ref } = await params;
  if (!/^[A-Z0-9]{12}$/.test(ref)) notFound();
  await db.ready();
  const v = await orderView(ref, db.q);
  if (!v) notFound();
  const { order: o, tickets } = v;
  const cur = o.pay_currency;
  return (
    <PublicShell color={o.color}>
      <div className="card pub-card">
        <p className="note">
          Order {o.ref} · {when(o.created_at)}
        </p>
        <h1 style={{ margin: '4px 0' }}>
          {o.status === 'refunded' ? 'Refunded order' : 'You’re going!'}
        </h1>
        <p>
          <b>{o.event_name}</b>
          <br />
          {o.venue}
          {o.city ? `, ${o.city}` : ''}
          <br />
          {when(o.starts_at)}
        </p>
        <div className="row" style={{ gap: 18, flexWrap: 'wrap' }}>
          <span>
            Tickets: <b>{tickets.length}</b>
          </span>
          <span>
            Subtotal: <b>{F.m(o.subtotal, cur, cur === 'USD' ? 2 : 0)}</b>
          </span>
          {o.buyer_fees > 0 && (
            <span>
              Fees: <b>{F.m(o.buyer_fees, cur, cur === 'USD' ? 2 : 0)}</b>
            </span>
          )}
          <span>
            Total paid (
            {o.payment_method === 'paypal_sandbox' ? 'PayPal sandbox, test money' : 'simulated'}):{' '}
            <b>{F.m(o.total, cur, cur === 'USD' ? 2 : 0)}</b>
          </span>
        </div>
        {o.payment_method === 'paypal_sandbox' && (
          <p className="note">
            Paid through PayPal's test sandbox
            {o.payment_usd != null ? ` (${F.m(o.payment_usd, 'USD', 2)})` : ''}. PayPal reference{' '}
            {o.payment_ref}.
          </p>
        )}
        {o.status === 'refunded' && (
          <div className="callout" style={{ marginTop: 12 }}>
            This order was refunded, so these passes no longer work at the gate.
          </div>
        )}
        <p className="note">
          Keep this page. Its link is the only copy of your passes in this demo; nothing is emailed.
        </p>
      </div>
      <div className="passes">
        {tickets.map((t, i) => (
          <div key={t.id} className={'pass' + (t.status !== 'valid' ? ' void' : '')}>
            <div className="pass-head">
              <span>{o.event_name}</span>
              <span className="note">
                {i + 1} of {tickets.length}
              </span>
            </div>
            <div
              className="pass-qr"
              dangerouslySetInnerHTML={{ __html: qrSvg(t.code, `QR code for ticket ${t.code}`) }}
            />
            <div className="mono pass-code">{t.code}</div>
            <div>
              <b>{t.tier}</b>
              {t.kind === 'vip' && (
                <span className="tag" style={{ marginLeft: 6 }}>
                  VIP
                </span>
              )}
            </div>
            {t.kind === 'mystery' && t.revealed && (
              <div className="reveal">
                Your mystery box: <b>{t.revealed}</b>
                {t.revealed_perks && <div className="note">{t.revealed_perks}</div>}
              </div>
            )}
            {t.kind !== 'mystery' && t.perks && <div className="note">{t.perks}</div>}
            {t.holder_name && <div className="note">Holder: {t.holder_name}</div>}
            <div className="note">
              {t.status !== 'valid'
                ? 'Cancelled'
                : t.checked_in_at
                  ? `Scanned in ${when(t.checked_in_at)}`
                  : 'Not yet scanned'}
            </div>
          </div>
        ))}
      </div>
      <p className="note" style={{ textAlign: 'center' }}>
        <a href={`/e/${o.slug}`}>Back to the event page</a>
      </p>
    </PublicShell>
  );
}
