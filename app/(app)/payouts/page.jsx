import { requireUser } from '@pillar/core/auth';
import { db, listEvents, nums } from '@/lib/db';
import Payouts from '@/components/Payouts';
export const dynamic = 'force-dynamic';
/** @param {Pick<import('@pillar/core/meta').PageProps, 'searchParams'>} props */
export default async function Page({ searchParams }) {
  const user = await requireUser(db);
  const sp = await searchParams;
  const events = await listEvents(user.id);
  const [orders, recipients] = await Promise.all([
    db.q(
      'SELECT event_id, pay_currency, total, platform_fee, processing_fee, status FROM tk_orders WHERE user_id = $1',
      [user.id],
    ),
    db.q('SELECT * FROM tk_recipients WHERE user_id = $1 ORDER BY id', [user.id]),
  ]);
  return (
    <Payouts
      events={events}
      orders={orders.map(nums)}
      recipients={recipients.map(nums)}
      initialEvent={Number(sp?.event) || null}
    />
  );
}
