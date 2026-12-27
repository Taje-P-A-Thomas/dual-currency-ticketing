import { handler, int, str, fail } from '@pillar/core/route';
import { db, nums, plain } from '@/lib/db';
import { normCode } from '@/lib/codes';
export const dynamic = 'force-dynamic';
export const POST = handler(db, async ({ user, body }) => {
  const ev = await db.one('SELECT * FROM tk_events WHERE id = $1 AND user_id = $2', [
    int(body.event_id),
    user.id,
  ]);
  if (!ev) throw fail(404, 'Event not found.');
  const raw = str(body.code, 200);
  const m = raw.match(/TK-?[A-Z0-9]{4}-?[A-Z0-9]{5}/i);
  const code = normCode(m ? m[0] : raw);
  if (!code) throw fail(400, 'Enter or scan a ticket code.');
  return await db.tx(async (c) => {
    const t = (
      await c.query(
        `SELECT k.*, t.name AS tier, r.name AS revealed, o.buyer_name, o.status AS order_status FROM
          tk_tickets k LEFT JOIN tk_tiers t ON t.id = k.tier_id LEFT JOIN tk_tiers r ON r.id = k.revealed_tier_id
      JOIN tk_orders o ON o.id = k.order_id WHERE k.code = $1 AND k.user_id = $2 FOR UPDATE OF k`,
        [code, user.id],
      )
    ).rows[0];
    let result, message;
    if (!t) {
      result = 'unknown';
      message = 'No ticket has this code. Check it was typed correctly.';
    } else if (t.event_id !== ev.id) {
      result = 'wrong_event';
      message = 'This ticket is for a different event.';
    } else if (t.status !== 'valid') {
      result = 'void';
      message = 'This ticket was refunded or cancelled. Do not admit.';
    } else if (t.checked_in_at) {
      result = 'duplicate';
      message = `Already scanned in at ${new Date(t.checked_in_at).toLocaleTimeString('en-JM', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Jamaica' })}.`;
    } else {
      result = 'ok';
      message = 'Admit.';
      await c.query('UPDATE tk_tickets SET checked_in_at = now() WHERE id = $1', [t.id]);
    }
    await c.query(
      'INSERT INTO tk_scans (user_id, event_id, ticket_id, code, result) VALUES ($1,$2,$3,$4,$5)',
      [user.id, ev.id, t?.id || null, code, result],
    );
    const { n, k } = (
      await c.query(
        "SELECT count(*) FILTER (WHERE checked_in_at IS NOT NULL)::int AS k, count(*)::int AS n FROM tk_tickets WHERE event_id = $1 AND status = 'valid'",
        [ev.id],
      )
    ).rows[0];
    return {
      result,
      message,
      code,
      ticket: t
        ? {
            id: t.id,
            tier: t.tier,
            revealed: t.revealed,
            holder: t.holder_name || t.buyer_name,
            buyer: t.buyer_name,
          }
        : null,
      inside: k,
      valid: n,
    };
  });
});
