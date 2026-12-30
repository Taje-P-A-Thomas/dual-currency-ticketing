// The tables that hold each account's own records: used for "Download my data" and the
// owner view's record counts (see @pillar/core/account and @pillar/core/admin).
/** @type {import('@pillar/core/db').OwnedTable[]} */
export const OWNED = [
  { key: 'events', label: 'Events', table: 'tk_events' },
  { key: 'tiers', label: 'Ticket tiers', table: 'tk_tiers' },
  { key: 'recipients', label: 'Payout split', table: 'tk_recipients' },
  { key: 'orders', label: 'Orders', table: 'tk_orders' },
  { key: 'tickets', label: 'Tickets', table: 'tk_tickets' },
  { key: 'scans', label: 'Gate scans', table: 'tk_scans' },
];
