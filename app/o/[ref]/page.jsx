import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { orderView } from '@/lib/orders';
import { qrSvg } from '@/lib/qr';
import PublicShell from '@/components/PublicShell';
import { fmtMoney, fmtWhen, t } from '@/lib/i18n';
import { pageLang } from '@/lib/lang-server';
export const dynamic = 'force-dynamic';
export async function generateMetadata() {
  return { title: t(await pageLang()).yourTickets, robots: { index: false } };
}
/** @param {Pick<import('@pillar/core/meta').PageProps, 'params'>} props */
export default async function Page({ params }) {
  const { ref } = await params;
  if (!/^[A-Z0-9]{12}$/.test(ref)) notFound();
  await db.ready();
  const v = await orderView(ref, db.q);
  if (!v) notFound();
  const { order: o, tickets } = v;
  const cur = o.pay_currency;
  const lang = await pageLang();
  const d = t(lang);
  /** @param {string} x */
  const when = (x) => fmtWhen(x, lang);
  /** @param {number} v */
  const m = (v) => fmtMoney(v, cur, lang);
  // What PayPal charged, in US$, as " (US$27.23)" (or nothing for older orders without it).
  const paidUsd = o.payment_usd != null ? ` (${fmtMoney(o.payment_usd, 'USD', lang)})` : '';
  return (
    <PublicShell color={o.color} lang={lang}>
      <div className="card pub-card">
        <p className="note">{d.order(o.ref, when(o.created_at))}</p>
        <h1 style={{ margin: '4px 0' }}>{o.status === 'refunded' ? d.refundedTitle : d.going}</h1>
        <p>
          <b>{o.event_name}</b>
          <br />
          {o.venue}
          {o.city ? `, ${o.city}` : ''}
          <br />
          {when(o.starts_at)} <span className="note">({d.venueTime})</span>
        </p>
        <div className="row" style={{ gap: 18, flexWrap: 'wrap' }}>
          <span>
            {d.tickets}: <b>{tickets.length}</b>
          </span>
          <span>
            {d.subtotal}: <b>{m(o.subtotal)}</b>
          </span>
          {o.buyer_fees > 0 && (
            <span>
              {d.feesShort}: <b>{m(o.buyer_fees)}</b>
            </span>
          )}
          <span>
            {d.totalPaid(o.payment_method === 'paypal_sandbox')}: <b>{m(o.total)}</b>
          </span>
        </div>
        {o.payment_method === 'paypal_sandbox' &&
          (o.payment_status === 'unverified' ? (
            <div className="callout" style={{ marginTop: 12 }}>
              {d.paypalUnverified(String(o.payment_ref), paidUsd)}
            </div>
          ) : (
            <p className="note">
              {d.paidPaypal(paidUsd, String(o.payment_ref), o.payment_status === 'verified')}
            </p>
          ))}
        {o.status === 'refunded' && (
          <div className="callout" style={{ marginTop: 12 }}>
            {d.refundedNote}
          </div>
        )}
        <p className="note">{d.keep}</p>
      </div>
      <div className="passes">
        {tickets.map((tk, i) => (
          <div key={tk.id} className={'pass' + (tk.status !== 'valid' ? ' void' : '')}>
            <div className="pass-head">
              <span>{o.event_name}</span>
              <span className="note">{d.of(i + 1, tickets.length)}</span>
            </div>
            <div
              className="pass-qr"
              dangerouslySetInnerHTML={{ __html: qrSvg(tk.code, d.qrFor(tk.code)) }}
            />
            <div className="mono pass-code">{tk.code}</div>
            <div>
              <b>{tk.tier}</b>
              {tk.kind === 'vip' && (
                <span className="tag" style={{ marginLeft: 6 }}>
                  VIP
                </span>
              )}
            </div>
            {tk.kind === 'mystery' && tk.revealed && (
              <div className="reveal">
                {d.mysteryBox} <b>{tk.revealed}</b>
                {tk.revealed_perks && <div className="note">{tk.revealed_perks}</div>}
              </div>
            )}
            {tk.kind !== 'mystery' && tk.perks && <div className="note">{tk.perks}</div>}
            {tk.holder_name && (
              <div className="note">
                {d.holder} {tk.holder_name}
              </div>
            )}
            <div className="note">
              {tk.status !== 'valid'
                ? d.cancelled
                : tk.checked_in_at
                  ? d.scanned(when(tk.checked_in_at))
                  : d.notScanned}
            </div>
          </div>
        ))}
      </div>
      <p className="note" style={{ textAlign: 'center' }}>
        <a href={`/e/${o.slug}`}>{d.back}</a>
      </p>
    </PublicShell>
  );
}
