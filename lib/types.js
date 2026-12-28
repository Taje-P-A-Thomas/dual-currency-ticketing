// Shapes of the records this app reads and sends (type checking only; nothing here runs).
// Amounts are plain numbers in the named currency.

/** @typedef {'JMD' | 'USD'} Cur */

/**
 * The fee and exchange settings an event's prices use.
 * @typedef {object} Settings
 * @property {number} fx J$ per US$
 * @property {number} platform_fee_pct
 * @property {number} platform_fee_fixed_jmd per ticket
 * @property {number} processing_pct card processing
 * @property {'pass' | 'absorb'} fee_mode pass fees to buyers or absorb them
 * @property {number} spread_pct the bank's cut when converting a payout
 */

/**
 * @typedef {Settings & { id: number, slug: string, name: string, venue: string, city: string,
 *   description: string, starts_at: string, ends_at: string, status: 'draft' | 'on_sale' | 'closed',
 *   color: string, created_at: string }} TicketEvent
 */
/** An event in the list, with its counts. */
/** @typedef {TicketEvent & { sold: number, capacity: number, checked_in: number, sales_jmd: number }} EventRow */

/** One prize in a mystery tier and how likely it is. */
/** @typedef {{ tier_id: number, weight: number }} PoolEntry */
/**
 * A ticket tier, with live counts.
 * @typedef {object} Tier
 * @property {number} id
 * @property {number} event_id
 * @property {string} name
 * @property {'standard' | 'vip' | 'mystery'} kind
 * @property {Cur} currency
 * @property {number} price
 * @property {number} quantity
 * @property {number} max_per_order
 * @property {string} perks
 * @property {PoolEntry[]} pool what a mystery ticket can turn out to be
 * @property {number} position
 * @property {boolean} hidden
 */
/** A tier with how many valid tickets it has sold and checked in. */
/** @typedef {Tier & { sold: number, checked_in: number }} TierRow */

/** Who gets a share of the payout, and in which currency. */
/** @typedef {{ id: number, event_id: number, name: string, role: string, pct: number, currency: Cur }} Recipient */

/**
 * @typedef {object} Order
 * @property {number} id
 * @property {number} event_id
 * @property {string} ref
 * @property {string} buyer_name
 * @property {string} buyer_email
 * @property {Cur} pay_currency
 * @property {number} subtotal
 * @property {number} buyer_fees
 * @property {number} total
 * @property {number} platform_fee
 * @property {number} processing_fee
 * @property {'online' | 'door' | 'comp'} source
 * @property {'paid' | 'refunded'} status
 * @property {string} created_at
 * @property {string | null} refunded_at
 * @property {string} [payment_method] 'demo' or 'paypal_sandbox'
 * @property {string} [payment_ref]
 * @property {number | null} [payment_usd] what PayPal was asked to charge, in US$
 * @property {'' | 'verified' | 'unverified'} [payment_status] the server's check with PayPal
 */
/**
 * @typedef {{ id: number, code: string, tier_id: number | null, revealed_tier_id: number | null,
 *   status: 'valid' | 'void', checked_in_at: string | null, price: number, currency: Cur }} OrderTicket
 */
/** @typedef {Order & { tickets: OrderTicket[] | null }} OrderRow */

/** @typedef {{ day: string, orders: number, tickets: number, sales_jmd: number }} DaySales */
/** How many mystery tickets of a tier turned out to be each prize. */
/** @typedef {{ tier_id: number, revealed_tier_id: number, n: number }} Reveal */
/**
 * One event with what its screens need.
 * @typedef {{ event: TicketEvent, tiers: TierRow[], recipients: Recipient[], daily: DaySales[],
 *   reveals: Reveal[] }} EventData
 */

/** A cart line for pricing. */
/** @typedef {{ price: number, currency: Cur, qty: number }} Line */
/**
 * A priced cart, in the pay currency.
 * @typedef {{ n: number, subtotal: number, buyer_fees: number, total: number, platform_fee: number,
 *   processing_fee: number, net: number }} Quote
 */

export {};
