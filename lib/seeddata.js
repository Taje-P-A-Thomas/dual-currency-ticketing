// Fictional events for the demo. Day offsets are relative to today.
export const EVENTS = [
  { name: 'Midsummer Soundclash', venue: 'Harbourside Lawn', city: 'Kingston', day: -58, hour: 20, hours: 6, status: 'closed', color: '#db2777', sold: 0.9, checked: 0.86,
    description: 'Four sound systems, one lawn, judges on the stage. A fictional event used to show a finished night: sales, scans and the final payout.',
    settings: { fx: 156.2, platform_fee_pct: 5, platform_fee_fixed_jmd: 100, processing_pct: 3.5, fee_mode: 'pass', spread_pct: 1.5 },
    tiers: [['Early bird', 'standard', 'JMD', 3500, 300, 6, ''], ['General admission', 'standard', 'JMD', 5000, 900, 8, ''], ['VIP deck', 'vip', 'JMD', 12000, 150, 4, 'Raised deck, private bar, fast-lane entry'], ['Overseas VIP', 'vip', 'USD', 95, 80, 4, 'VIP deck plus a welcome drink and parking']],
    recipients: [['Bassline Promotions (you)', 'Promoter', 55, 'USD'], ['Harbourside Lawn Ltd', 'Venue', 25, 'JMD'], ['Sound system collective', 'Talent', 20, 'JMD']] },
  { name: 'Harbour Lights Festival 2027', venue: 'Old Wharf Square', city: 'Port Antonio', day: 24, hour: 18, hours: 7, status: 'on_sale', color: '#6d28d9', sold: 0.42, checked: 0,
    description: 'A sunset-to-midnight music and food festival on the old wharf. Fictional event, currently on sale, with VIP, a diaspora package and a mystery upgrade box.',
    settings: { fx: 157.4, platform_fee_pct: 5, platform_fee_fixed_jmd: 120, processing_pct: 3.5, fee_mode: 'pass', spread_pct: 1.5 },
    tiers: [['General admission', 'standard', 'JMD', 6000, 1200, 8, ''], ['VIP terrace', 'vip', 'JMD', 15000, 200, 4, 'Terrace view, lounge seating, dedicated bar'], ['Diaspora package', 'vip', 'USD', 120, 100, 4, 'VIP terrace plus airport shuttle and a festival tee'], ['Mystery box', 'mystery', 'JMD', 8000, 150, 2, 'Every box is at least General admission. Odds are published below.']],
    pool: [[0, 60], [1, 30], [2, 10]],
    recipients: [['Bassline Promotions (you)', 'Promoter', 50, 'USD'], ['Wharf Square Trust', 'Venue', 20, 'JMD'], ['Headline artists', 'Talent', 22, 'USD'], ['Food village vendors fund', 'Partner', 8, 'JMD']] },
  { name: 'Hillside Jazz Brunch', venue: 'Hillside Amphitheatre', city: 'St. Andrew', day: 87, hour: 11, hours: 4, status: 'draft', color: '#0f766e', sold: 0, checked: 0,
    description: 'A seated Sunday brunch with a jazz trio. Still a draft, so its public page is not open yet.',
    settings: { fx: 157.4, platform_fee_pct: 5, platform_fee_fixed_jmd: 100, processing_pct: 3.5, fee_mode: 'absorb', spread_pct: 1.5 },
    tiers: [['Brunch seat', 'standard', 'JMD', 9500, 250, 6, 'Three-course brunch included'], ['Patron table', 'vip', 'USD', 85, 40, 4, 'Front tables, bottomless sorrel and coffee']],
    recipients: [['Bassline Promotions (you)', 'Promoter', 70, 'JMD'], ['Hillside Amphitheatre', 'Venue', 30, 'JMD']] },
];
export const FIRST = ['Aaliyah', 'Andre', 'Brianna', 'Chad', 'Danielle', 'Dwayne', 'Ellie', 'Fabian', 'Gabrielle', 'Garfield', 'Hailey', 'Ian', 'Jada', 'Jermaine', 'Kadian', 'Kemar', 'Lisa', 'Marlon', 'Monique', 'Nadia', 'Nicholas', 'Odane', 'Paula', 'Romario', 'Shanice', 'Shane', 'Tanisha', 'Tyrone', 'Vanessa', 'Wayne', 'Yanique', 'Zane'];
export const LAST = ['Allen', 'Barrett', 'Campbell', 'Clarke', 'Douglas', 'Ellis', 'Francis', 'Grant', 'Henry', 'Hylton', 'James', 'Johnson', 'Lewis', 'McKenzie', 'Morgan', 'Nelson', 'Powell', 'Reid', 'Richards', 'Robinson', 'Scott', 'Shaw', 'Thompson', 'Walker', 'Williams', 'Wright'];
