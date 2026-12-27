import { handler, int, str, fail } from '@pillar/core/route';
import { db, nums, plain } from '@/lib/db';
export const dynamic = 'force-dynamic';
export const GET = handler(db, async ({ user, params }) => {
  const ev = await db.one('SELECT * FROM tk_events WHERE id = $1 AND user_id = $2', [
    int(params.id),
    user.id,
  ]);
  if (!ev) throw fail(404, 'Event not found.');
  const [scans, byTier, hourly, totals] = await Promise.all([
    db.q(
      'SELECT s.id, s.code, s.result, s.at, t.name AS tier, coalesce(nullif(k.holder_name, ' +
        "''), o.buyer_name) AS holder FROM tk_scans s LEFT JOIN tk_tickets k ON k.id = s.ticket_id " +
        'LEFT JOIN tk_tiers t ON t.id = k.tier_id LEFT JOIN tk_orders o ON o.id = k.order_id ' +
        'WHERE s.event_id = $1 ORDER BY s.at DESC, s.id DESC LIMIT 30',
      [ev.id],
    ),
    db.q(
      "SELECT t.id, t.name, count(k.id) FILTER (WHERE k.status = 'valid')::int AS valid, " +
        "count(k.checked_in_at) FILTER (WHERE k.status = 'valid')::int AS inside FROM tk_tiers " +
        't LEFT JOIN tk_tickets k ON k.tier_id = t.id WHERE t.event_id = $1 GROUP BY t.id ' +
        'ORDER BY t.position',
      [ev.id],
    ),
    db.q(
      "SELECT to_char(date_trunc('hour', checked_in_at AT TIME ZONE 'America/Jamaica'), " +
        "'HH24:00') AS h, count(*)::int AS n FROM tk_tickets WHERE event_id = $1 AND checked_in_at " +
        "IS NOT NULL AND status = 'valid' GROUP BY 1 ORDER BY 1",
      [ev.id],
    ),
    db.one(
      "SELECT count(*) FILTER (WHERE result = 'ok')::int AS ok, count(*) FILTER (WHERE result IN ('duplicate','void','unknown','wrong_event'))::int AS problems FROM tk_scans WHERE event_id = $1",
      [ev.id],
    ),
  ]);
  return plain({ scans, byTier, hourly, totals });
});
