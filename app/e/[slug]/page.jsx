import { notFound } from 'next/navigation';
import { db, nums, tiersFor } from '@/lib/db';
import PublicShell from '@/components/PublicShell';
import Checkout from '@/components/Checkout';
import { t } from '@/lib/i18n';
import { pageLang } from '@/lib/lang-server';
export const dynamic = 'force-dynamic';
/** @param {Pick<import('@pillar/core/meta').PageProps, 'params'>} props */
export async function generateMetadata({ params }) {
  const { slug } = await params;
  await db.ready();
  const e = await db.one('SELECT name FROM tk_events WHERE slug = $1', [slug]);
  const d = t(await pageLang());
  return { title: e ? `${e.name} · ${d.titleTickets}` : d.notFound };
}
/** @param {Pick<import('@pillar/core/meta').PageProps, 'params'>} props */
export default async function Page({ params }) {
  const { slug } = await params;
  await db.ready();
  const e = await db.one('SELECT * FROM tk_events WHERE slug = $1', [slug]);
  if (!e) notFound();
  const ev = nums(e);
  const tiers = ev.status === 'draft' ? [] : (await tiersFor(ev.id)).filter((t) => !t.hidden);
  const ended = new Date(ev.ends_at) < new Date();
  const lang = await pageLang();
  const pub = {
    slug: ev.slug,
    name: ev.name,
    venue: ev.venue,
    city: ev.city,
    description: ev.description,
    starts_at: ev.starts_at,
    ends_at: ev.ends_at,
    status: ev.status,
    color: ev.color,
    fx: ev.fx,
    platform_fee_pct: ev.platform_fee_pct,
    platform_fee_fixed_jmd: ev.platform_fee_fixed_jmd,
    processing_pct: ev.processing_pct,
    fee_mode: ev.fee_mode,
  };
  const T = tiers.map((t) => ({
    id: t.id,
    name: t.name,
    kind: t.kind,
    currency: t.currency,
    price: t.price,
    max_per_order: t.max_per_order,
    perks: t.perks,
    left: Math.max(0, t.quantity - t.sold),
    // Prizes whose tier is gone are left out, so every prize has a name.
    pool: /** @type {import('@/components/Checkout').PublicPrize[]} */ (
      t.pool
        .map((p) => ({ ...p, name: tiers.find((x) => x.id === p.tier_id)?.name }))
        .filter((p) => p.name)
    ),
  }));
  return (
    <PublicShell color={ev.color} lang={lang}>
      <Checkout event={pub} tiers={T} open={ev.status === 'on_sale' && !ended} lang={lang} />
    </PublicShell>
  );
}
