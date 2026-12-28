export const APP = {
  id: 'ticketing-engine',
  name: 'Dual-Currency Ticketing',
  icon: '🎟️',
  tagline: 'Events, tiered checkout, QR passes and JMD/USD payouts',
  headline:
    'Sell tickets in JMD and US dollars, scan them at the gate, and pay everyone out in the currency they want.',
  lede:
    'A working ticketing engine for promoters: build events with standard, VIP and mystery ' +
    'tiers, share a public checkout page, issue QR passes, check people in at the door, ' +
    'and produce a payout statement that splits net revenue between partners in JMD and ' +
    'USD with the conversion cost shown. Buyers pay with PayPal’s test sandbox or place a demo order; no real money moves.',
  features: [
    'Events with standard, VIP and mystery-upgrade tiers',
    'Public checkout in JMD or USD, with fees passed on or absorbed',
    'QR passes and a gate check-in screen with duplicate detection',
    'Refunds, door sales and complimentary tickets',
    'Payout statements split between partners in JMD and USD',
  ],
  brand: '#6d28d9',
  brand2: '#4c1d95',
  soft: '#f5f3ff',
  disclaimer:
    'Concept app. Events, buyers and amounts are invented. Checkout takes PayPal test-sandbox payments or demo orders, so no real money moves.',
  nav: [
    { href: '/', label: 'Events', match: ['/events'] },
    { href: '/checkin', label: 'Check-in' },
    { href: '/payouts', label: 'Payouts' },
  ],
};
