import { handler, int, str, fail } from '@pillar/core/route';
import { db, nums, plain } from '@/lib/db';
export const dynamic = 'force-dynamic';
export const PATCH = handler(db, async ({ user, params, body }) => {
  const t = await db.one('SELECT * FROM tk_tickets WHERE id = $1 AND user_id = $2', [
    int(params.id),
    user.id,
  ]);
  if (!t) throw fail(404, 'Ticket not found.');
  const holder = body.holder_name !== undefined ? str(body.holder_name, 80) : t.holder_name;
  const undo = body.undo_checkin === true;
  const r = await db.one(
    'UPDATE tk_tickets SET holder_name = $1, checked_in_at = CASE WHEN $2 THEN NULL ELSE checked_in_at END WHERE id = $3 RETURNING *',
    [holder, undo, t.id],
  );
  if (undo && t.checked_in_at)
    await db.q(
      "INSERT INTO tk_scans (user_id, event_id, ticket_id, code, result) VALUES ($1,$2,$3,$4,'undone')",
      [user.id, t.event_id, t.id, t.code],
    );
  return { ticket: nums(r) };
});
