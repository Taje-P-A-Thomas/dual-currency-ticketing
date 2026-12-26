// Pure money logic shared by the server and the browser. All amounts are plain numbers in the named currency.
export const CUR = ['JMD', 'USD'];
export const round2 = (v) => Math.round(v * 100) / 100;
export const conv = (amt, from, to, fx) =>
  from === to ? amt : from === 'USD' ? amt * fx : amt / fx;
export const DEFAULT_SETTINGS = {
  fx: 157,
  platform_fee_pct: 5,
  platform_fee_fixed_jmd: 100,
  processing_pct: 3.5,
  fee_mode: 'pass',
  spread_pct: 1.5,
};

// Prices a cart. lines: [{ price, currency, qty, comp }]. Returns amounts in the pay currency.
export function quote(lines, pay, s) {
  const n = lines.reduce((a, l) => a + l.qty, 0);
  const subtotal = round2(
    lines.reduce((a, l) => a + conv(l.price, l.currency, pay, s.fx) * l.qty, 0),
  );
  if (subtotal <= 0)
    return { n, subtotal: 0, buyer_fees: 0, total: 0, platform_fee: 0, processing_fee: 0, net: 0 };
  const platform = round2(
    subtotal * (s.platform_fee_pct / 100) + conv(s.platform_fee_fixed_jmd, 'JMD', pay, s.fx) * n,
  );
  const p = s.processing_pct / 100;
  if (s.fee_mode === 'pass') {
    // Processing is charged on the whole card amount, so gross it up.
    const processing = round2(((subtotal + platform) * p) / (1 - p));
    const buyer_fees = round2(platform + processing);
    return {
      n,
      subtotal,
      buyer_fees,
      total: round2(subtotal + buyer_fees),
      platform_fee: platform,
      processing_fee: processing,
      net: subtotal,
    };
  }
  const processing = round2(subtotal * p);
  return {
    n,
    subtotal,
    buyer_fees: 0,
    total: subtotal,
    platform_fee: platform,
    processing_fee: processing,
    net: round2(subtotal - platform - processing),
  };
}

// Summarises orders into a payout statement and splits the result between recipients.
// orders: [{ pay_currency, total, platform_fee, processing_fee, status }]
// recipients: [{ name, pct, currency }]
export function statement(orders, recipients, s) {
  const pot = {
    JMD: { gross: 0, platform: 0, processing: 0, refunded: 0, orders: 0, refunds: 0 },
    USD: { gross: 0, platform: 0, processing: 0, refunded: 0, orders: 0, refunds: 0 },
  };
  for (const o of orders) {
    const P = pot[o.pay_currency];
    if (!P || +o.total <= 0) continue;
    P.gross += +o.total;
    P.processing += +o.processing_fee;
    P.orders++;
    if (o.status === 'refunded') {
      P.refunded += +o.total;
      P.refunds++;
    } // platform fee is returned on refund; processing is not
    else P.platform += +o.platform_fee;
  }
  for (const c of CUR) {
    const P = pot[c];
    for (const k of ['gross', 'platform', 'processing', 'refunded']) P[k] = round2(P[k]);
    P.net = round2(P.gross - P.refunded - P.platform - P.processing);
  }
  const fx = s.fx,
    spread = s.spread_pct / 100;
  const totalJ = pot.JMD.net + pot.USD.net * fx;
  const pctSum = recipients.reduce((a, r) => a + Math.max(0, +r.pct), 0);
  const R = recipients.map((r) => ({ ...r, share: pctSum ? Math.max(0, +r.pct) / pctSum : 0 }));
  // Each recipient is owed a share of the combined pot (valued at the mid rate). Same-currency money is used first;
  // the rest is converted from the other pot at the bank's spread, which is the cost of paying in a currency you didn't sell in.
  const want = { JMD: 0, USD: 0 };
  for (const r of R) {
    r.entitled_jmd = totalJ * r.share;
    r.entitled = r.currency === 'USD' ? r.entitled_jmd / fx : r.entitled_jmd;
    want[r.currency] += Math.max(0, r.entitled);
  }
  const use = { JMD: Math.max(0, pot.JMD.net), USD: Math.max(0, pot.USD.net) };
  const sameFrac = {
    JMD: want.JMD ? Math.min(1, use.JMD / want.JMD) : 0,
    USD: want.USD ? Math.min(1, use.USD / want.USD) : 0,
  };
  const left = { JMD: use.JMD - want.JMD * sameFrac.JMD, USD: use.USD - want.USD * sameFrac.USD };
  let fxCostJ = 0;
  for (const r of R) {
    const c = r.currency,
      o = c === 'USD' ? 'JMD' : 'USD';
    r.same = Math.max(0, r.entitled) * sameFrac[c];
    const short = Math.max(0, r.entitled) - r.same; // in c
    const need = conv(short, c, o, fx); // mid-rate amount needed from the other pot
    const otherWant = R.filter((x) => x.currency === c).reduce(
      (a, x) => a + conv(Math.max(0, x.entitled) * (1 - sameFrac[c]), c, o, fx),
      0,
    );
    const avail = left[o] > 0 && otherWant > 0 ? Math.min(1, left[o] / otherWant) : 0;
    const taken = need * avail;
    r.converted_from = { currency: o, amount: round2(taken) };
    r.converted = round2(conv(taken, o, c, fx) * (1 - spread));
    fxCostJ += conv(conv(taken, o, c, fx) * spread, c, 'JMD', fx);
    r.payout = round2(r.same + r.converted);
    r.same = round2(r.same);
  }
  const negative = totalJ < 0;
  return {
    pot,
    totalJ: round2(totalJ),
    totalU: round2(totalJ / fx),
    recipients: R,
    fxCostJ: round2(fxCostJ),
    pctSum,
    negative,
  };
}

// Fair-odds draw for a mystery tier. pool: [{ tier_id, weight }]. r in [0,1).
export function drawFrom(pool, r) {
  const tot = pool.reduce((a, p) => a + Math.max(0, +p.weight), 0);
  if (!tot) return null;
  let x = r * tot;
  for (const p of pool) {
    x -= Math.max(0, +p.weight);
    if (x < 0) return p.tier_id;
  }
  return pool[pool.length - 1].tier_id;
}
export const odds = (pool) => {
  const tot = pool.reduce((a, p) => a + Math.max(0, +p.weight), 0) || 1;
  return pool.map((p) => ({ ...p, p: Math.max(0, +p.weight) / tot }));
};
