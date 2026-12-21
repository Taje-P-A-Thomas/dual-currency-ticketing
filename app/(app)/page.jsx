import { requireUser } from '@pillar/core/auth';
import { db, listEvents } from '@/lib/db';
import Events from '@/components/Events';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const user = await requireUser(db);
  return <Events events={await listEvents(user.id)} />;
}
