import { notFound } from 'next/navigation';
import { requireUser } from '@pillar/core/auth';
import { db, getEvent } from '@/lib/db';
import EventDetail from '@/components/EventDetail';
export const dynamic = 'force-dynamic';
/** @param {import('@pillar/core/meta').PageProps} props */
export default async function Page({ params, searchParams }) {
  const user = await requireUser(db);
  const { id } = await params;
  const sp = await searchParams;
  if (!/^\d+$/.test(id)) notFound();
  const d = await getEvent(user.id, Number(id));
  if (!d) notFound();
  return (
    <EventDetail
      data={d}
      initialTab={
        ['overview', 'tiers', 'orders', 'settings'].includes(/** @type {string} */ (sp?.tab))
          ? /** @type {string} */ (sp.tab)
          : 'overview'
      }
    />
  );
}
