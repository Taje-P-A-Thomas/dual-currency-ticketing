import { handler, int, str, fail } from '@pillar/core/route';
import { db, nums, plain } from '@/lib/db';
import { recipientFields } from '@/lib/fields';
export const dynamic = 'force-dynamic';
export const PATCH = handler(db, async ({ user, params, body }) => {
  const cur = await db.one('SELECT * FROM tk_recipients WHERE id = $1 AND user_id = $2', [
    int(params.id),
    user.id,
  ]);
  if (!cur) throw fail(404, 'Recipient not found.');
  const r = recipientFields(body, nums(cur));
  return {
    recipient: nums(
      await db.one(
        'UPDATE tk_recipients SET name=$1, role=$2, pct=$3, currency=$4 WHERE id=$5 RETURNING *',
        [r.name, r.role, r.pct, r.currency, cur.id],
      ),
    ),
  };
});
export const DELETE = handler(db, async ({ user, params }) => {
  const r = await db.q('DELETE FROM tk_recipients WHERE id = $1 AND user_id = $2 RETURNING id', [
    int(params.id),
    user.id,
  ]);
  if (!r.length) throw fail(404, 'Recipient not found.');
  return { ok: true };
});
