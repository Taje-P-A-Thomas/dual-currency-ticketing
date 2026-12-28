// Languages, display currencies and event times for the public ticket pages (event page, checkout
// and order passes). The organiser's dashboard stays in English. Pure code: it runs on the server
// and in the browser, and the tests import it directly.

/** @typedef {'en' | 'es' | 'fr'} Lang */
/** @typedef {import('./types.js').Cur} Cur */
/** @typedef {'JMD' | 'USD' | 'CAD' | 'EUR' | 'GBP'} ViewCur */

/** @type {Lang[]} */
export const LANGS = ['en', 'es', 'fr'];
/** @type {Record<Lang, string>} */
export const LANG_NAMES = { en: 'English', es: 'Español', fr: 'Français' };
/** @type {Record<Lang, string>} The Intl tag for numbers and dates in each language. */
export const INTL = { en: 'en-JM', es: 'es-419', fr: 'fr-FR' };
export const LANG_COOKIE = 'tk-lang';

/** @param {unknown} s @returns {s is Lang} */
export const isLang = (s) => typeof s === 'string' && /** @type {string[]} */ (LANGS).includes(s);

/**
 * The page language: a saved choice wins, else the first language in the browser's list that the
 * shop speaks, else English.
 * @param {string | undefined | null} saved
 * @param {string | undefined | null} accept the Accept-Language header
 * @returns {Lang}
 */
export function pickLang(saved, accept) {
  if (isLang(saved)) return saved;
  const tags = String(accept || '')
    .split(',')
    .map((part) => {
      const [tag, q] = part.trim().split(';q=');
      return { lang: tag.toLowerCase().split('-')[0], q: q === undefined ? 1 : Number(q) || 0 };
    })
    .filter((x) => x.lang && x.q > 0)
    .sort((a, b) => b.q - a.q);
  for (const { lang } of tags) if (isLang(lang)) return lang;
  return 'en';
}

// Display currencies. Tickets are sold and paid in J$ or US$; CAD, EUR and GBP are shown as
// approximate conversions of the US$ price, at reference rates from December 23, 2026
// (Banque de France daily parities). Update together with RATES_DATE.
/** @type {ViewCur[]} */
export const VIEW_CURS = ['JMD', 'USD', 'CAD', 'EUR', 'GBP'];
/** @type {Record<'CAD' | 'EUR' | 'GBP', number>} units per US dollar */
export const RATES = { CAD: 1.438, EUR: 0.9365, GBP: 0.7836 };
export const RATES_DATE = '2026-12-23';
/** The currency actually charged for a display currency. @param {ViewCur} v @returns {Cur} */
export const payCurrency = (v) => (v === 'JMD' ? 'JMD' : 'USD');

const EURO = new Set(
  'AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK MC SM VA AD ME GP MQ GF RE YT PM BL MF'.split(
    ' ',
  ),
);
/**
 * A starting display currency from a browser language tag such as "en-JM" or "fr-CA".
 * @param {string | undefined | null} tag
 * @returns {ViewCur}
 */
export function viewForTag(tag) {
  const region = String(tag || '')
    .split(/[-_]/)[1]
    ?.toUpperCase();
  if (!region || region === 'JM') return 'JMD';
  if (region === 'CA') return 'CAD';
  if (region === 'GB') return 'GBP';
  if (EURO.has(region)) return 'EUR';
  return 'USD';
}

/**
 * Money in the page language. English keeps the shop's own J$ / US$ style.
 * @param {number} v @param {ViewCur} cur @param {Lang} lang @param {number} [d] decimals
 */
export function fmtMoney(v, cur, lang, d) {
  if (!Number.isFinite(v)) return '—';
  const digits = d ?? (cur === 'JMD' ? 0 : 2);
  const x = Math.abs(v) < 0.005 ? 0 : v;
  if (lang === 'en' && (cur === 'JMD' || cur === 'USD')) {
    const n = Math.abs(x).toLocaleString('en-US', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    return `${x < 0 ? '-' : ''}${cur === 'JMD' ? 'J$' : 'US$'}${n}`;
  }
  return new Intl.NumberFormat(INTL[lang], {
    style: 'currency',
    currency: cur,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(x);
}

/** An approximate CAD, EUR or GBP amount for a US$ amount. @param {number} usd @param {'CAD' | 'EUR' | 'GBP'} cur @param {Lang} lang */
export const approx = (usd, cur, lang) => `≈ ${fmtMoney(usd * RATES[cur], cur, lang, 0)}`;

/**
 * A date and time in the page language, on a given clock (the venue's by default).
 * @param {string | number | Date} d @param {Lang} lang @param {Intl.DateTimeFormatOptions} [o]
 * @param {string} [timeZone]
 */
export function fmtWhen(d, lang, o = {}, timeZone = 'America/Jamaica') {
  return new Date(d)
    .toLocaleString(INTL[lang], {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone,
      ...o,
    })
    .replace(/\bSept\b/g, 'Sep');
}

/**
 * The event start on the visitor's own clock, or null when their clock matches the venue's.
 * @param {string | number | Date} d @param {Lang} lang @param {string} timeZone the visitor's zone
 */
export function localWhen(d, lang, timeZone) {
  const mine = fmtWhen(d, lang, { timeZoneName: 'short' }, timeZone);
  const venue = fmtWhen(d, lang, { timeZoneName: 'short' });
  return mine.replace(/\S+$/, '') === venue.replace(/\S+$/, '') ? null : mine;
}

const en = {
  shop: 'Demo ticket shop',
  shopNote: 'Concept app. Checkout is simulated and no money moves.',
  shopNoteP:
    'Concept app. Pay with PayPal’s test sandbox or place a demo order. No real money moves.',
  language: 'Language',
  venueTime: 'Jamaica time',
  yourTime: /** @param {string} t */ (t) => `Your time: ${t}`,
  notOnSale: 'Tickets for this event are not on sale yet.',
  ended: 'This event has ended.',
  closed: 'Ticket sales for this event are closed.',
  choose: 'Choose tickets',
  pricesIn: 'Prices in',
  mystery: 'Mystery',
  oneFewer: /** @param {string} n */ (n) => `One fewer ${n}`,
  oneMore: /** @param {string} n */ (n) => `One more ${n}`,
  soldOut: 'Sold out',
  onlyLeft: /** @param {number} n */ (n) => `Only ${n} left`,
  yourOrder: 'Your order',
  noneYet: 'No tickets chosen yet.',
  fees: 'Service and card fees',
  total: 'Total',
  convertedAt: /** @param {string} fx */ (fx) => `Converted at J$${fx} per US$.`,
  approxNote: /** @param {string} usd */ (usd) =>
    `You pay in US dollars (${usd}). Other currencies are approximate, at reference rates from December 23, 2026.`,
  name: 'Name',
  email: 'Email for the tickets',
  needTickets: 'Choose tickets first.',
  needName: 'Enter your name first.',
  needEmail: 'Enter a valid email for the tickets first.',
  checkoutFailed: 'Checkout failed.',
  paypalIncomplete: 'PayPal did not complete the payment. Nothing was ordered.',
  paypalOrderFailed: /** @param {string} id @param {string} msg */ (id, msg) =>
    `PayPal sandbox payment ${id} went through, but the order failed: ${msg} It was test money, so no real money moved; refund it in the PayPal sandbox if needed.`,
  paypalNotConfirmed:
    'PayPal did not confirm this payment for this order, so no tickets were issued.',
  payPaypal: 'Pay with PayPal or a card',
  testOnly: 'Test only · PayPal sandbox',
  sandbox:
    'This is a PayPal sandbox test with no real money: sign in with a PayPal sandbox buyer account or use a sandbox test card. Real cards and accounts won’t work.',
  paypalUsd: /** @param {string} usd @param {string} jmd @param {string} fx */ (usd, jmd, fx) =>
    ` PayPal charges in US$: ${usd} for ${jmd} at J$${fx} per US$.`,
  ticketsCount: /** @param {number} n */ (n) => `${n} ticket${n === 1 ? '' : 's'}`,
  chooseToPay: 'Choose tickets to pay.',
  freeOrder: 'This order is free: place it below.',
  sandboxLater: 'Card payments use PayPal’s test sandbox once it’s connected.',
  orDemo: 'Or place a demo order',
  demoPay: 'Demo payment',
  demoNoteP: 'Nothing is charged and no email is sent. Your passes appear on the next page.',
  demoNote:
    'This shop is a simulation. There is no card form, nothing is charged, and no email is sent. Your passes appear on the next page.',
  understand: 'I understand this is a demo order',
  placing: 'Placing order…',
  place: /** @param {string} t */ (t) => `Place demo order · ${t}`,
  paypalLoading: 'Loading PayPal…',
  paypalCancelled: 'PayPal payment cancelled. Nothing was charged.',
  paypalFailed: 'PayPal could not finish the payment.',
  paypalNoLoad: 'PayPal could not load. Check your connection, or place a demo order below.',
  // Order page
  order: /** @param {string} ref @param {string} when */ (ref, when) => `Order ${ref} · ${when}`,
  refundedTitle: 'Refunded order',
  going: 'You’re going!',
  tickets: 'Tickets',
  subtotal: 'Subtotal',
  feesShort: 'Fees',
  totalPaid: /** @param {boolean} paypal */ (paypal) =>
    `Total paid (${paypal ? 'PayPal sandbox, test money' : 'simulated'})`,
  paidPaypal: /** @param {string} amt @param {string} ref @param {boolean} verified */ (
    amt,
    ref,
    verified,
  ) =>
    `Paid through PayPal’s test sandbox${amt}${verified ? ', confirmed with PayPal' : ''}. Test money only. PayPal reference ${ref}.`,
  paypalUnverified: /** @param {string} ref @param {string} amt */ (ref, amt) =>
    `PayPal sandbox payment not verified yet: the server couldn’t check order ${ref}${amt} with PayPal, so the promoter will confirm it. Test money only.`,
  refundedNote: 'This order was refunded, so these passes no longer work at the gate.',
  keep: 'Keep this page. Its link is the only copy of your passes in this demo; nothing is emailed.',
  of: /** @param {number} i @param {number} n */ (i, n) => `${i} of ${n}`,
  qrFor: /** @param {string} c */ (c) => `QR code for ticket ${c}`,
  mysteryBox: 'Your mystery box:',
  holder: 'Holder:',
  cancelled: 'Cancelled',
  scanned: /** @param {string} w */ (w) => `Scanned in ${w}`,
  notScanned: 'Not yet scanned',
  back: 'Back to the event page',
  titleTickets: 'tickets',
  yourTickets: 'Your tickets',
  notFound: 'Event not found',
  // Organiser's orders list (the dashboard itself stays in English)
  notVerifiedTag: 'PayPal not verified',
  notVerifiedTitle: /** @param {string} ref */ (ref) =>
    `PayPal sandbox order ${ref} could not be checked with PayPal. Check it in the PayPal sandbox.`,
};

/** @typedef {typeof en} Dict */

/** @type {Dict} */
const es = {
  shop: 'Tienda de entradas de demostración',
  shopNote: 'App conceptual. El pago es simulado y no se mueve dinero.',
  shopNoteP:
    'App conceptual. Paga con el sandbox de prueba de PayPal o haz un pedido de demostración. No se mueve dinero real.',
  language: 'Idioma',
  venueTime: 'hora de Jamaica',
  yourTime: (t) => `Tu hora: ${t}`,
  notOnSale: 'Las entradas para este evento aún no están a la venta.',
  ended: 'Este evento ya terminó.',
  closed: 'La venta de entradas para este evento está cerrada.',
  choose: 'Elige tus entradas',
  pricesIn: 'Precios en',
  mystery: 'Sorpresa',
  oneFewer: (n) => `Una ${n} menos`,
  oneMore: (n) => `Una ${n} más`,
  soldOut: 'Agotado',
  onlyLeft: (n) => (n === 1 ? 'Solo queda 1' : `Solo quedan ${n}`),
  yourOrder: 'Tu pedido',
  noneYet: 'Aún no has elegido entradas.',
  fees: 'Cargos de servicio y tarjeta',
  total: 'Total',
  convertedAt: (fx) => `Convertido a J$${fx} por US$.`,
  approxNote: (usd) =>
    `Pagas en dólares estadounidenses (${usd}). Las otras monedas son aproximadas, con tipos de cambio de referencia del 23 de diciembre de 2026.`,
  name: 'Nombre',
  email: 'Correo para las entradas',
  needTickets: 'Primero elige tus entradas.',
  needName: 'Primero escribe tu nombre.',
  needEmail: 'Primero escribe un correo válido para las entradas.',
  checkoutFailed: 'No se pudo completar la compra.',
  paypalIncomplete: 'PayPal no completó el pago. No se hizo ningún pedido.',
  paypalOrderFailed: (id, msg) =>
    `El pago ${id} en el sandbox de PayPal se hizo, pero el pedido falló: ${msg} Era dinero de prueba, así que no se movió dinero real; reembólsalo en el sandbox de PayPal si hace falta.`,
  paypalNotConfirmed:
    'PayPal no confirmó este pago para este pedido, así que no se emitieron entradas.',
  payPaypal: 'Paga con PayPal o tarjeta',
  testOnly: 'Solo prueba · sandbox de PayPal',
  sandbox:
    'Esto es una prueba en el sandbox de PayPal, sin dinero real: entra con una cuenta de comprador sandbox de PayPal o usa una tarjeta de prueba sandbox. Las tarjetas y cuentas reales no funcionan.',
  paypalUsd: (usd, jmd, fx) => ` PayPal cobra en US$: ${usd} por ${jmd} a J$${fx} por US$.`,
  ticketsCount: (n) => `${n} entrada${n === 1 ? '' : 's'}`,
  chooseToPay: 'Elige entradas para pagar.',
  freeOrder: 'Este pedido es gratis: hazlo abajo.',
  sandboxLater: 'Los pagos con tarjeta usan el sandbox de prueba de PayPal cuando esté conectado.',
  orDemo: 'O haz un pedido de demostración',
  demoPay: 'Pago de demostración',
  demoNoteP: 'No se cobra nada ni se envía correo. Tus pases aparecen en la siguiente página.',
  demoNote:
    'Esta tienda es una simulación. No hay formulario de tarjeta, no se cobra nada ni se envía correo. Tus pases aparecen en la siguiente página.',
  understand: 'Entiendo que es un pedido de demostración',
  placing: 'Haciendo el pedido…',
  place: (t) => `Hacer pedido de demostración · ${t}`,
  paypalLoading: 'Cargando PayPal…',
  paypalCancelled: 'Pago con PayPal cancelado. No se cobró nada.',
  paypalFailed: 'PayPal no pudo completar el pago.',
  paypalNoLoad:
    'PayPal no pudo cargarse. Revisa tu conexión o haz un pedido de demostración abajo.',
  order: (ref, when) => `Pedido ${ref} · ${when}`,
  refundedTitle: 'Pedido reembolsado',
  going: '¡Nos vemos allí!',
  tickets: 'Entradas',
  subtotal: 'Subtotal',
  feesShort: 'Cargos',
  totalPaid: (paypal) =>
    `Total pagado (${paypal ? 'sandbox de PayPal, dinero de prueba' : 'simulado'})`,
  paidPaypal: (amt, ref, verified) =>
    `Pagado con el sandbox de prueba de PayPal${amt}${verified ? ', confirmado con PayPal' : ''}. Solo dinero de prueba. Referencia de PayPal ${ref}.`,
  paypalUnverified: (ref, amt) =>
    `Pago en el sandbox de PayPal aún sin verificar: el servidor no pudo comprobar el pedido ${ref}${amt} con PayPal, así que el organizador lo confirmará. Solo dinero de prueba.`,
  refundedNote: 'Este pedido fue reembolsado, así que estos pases ya no sirven en la entrada.',
  keep: 'Guarda esta página. Su enlace es la única copia de tus pases en esta demo; no se envía nada por correo.',
  of: (i, n) => `${i} de ${n}`,
  qrFor: (c) => `Código QR de la entrada ${c}`,
  mysteryBox: 'Tu caja sorpresa:',
  holder: 'Titular:',
  cancelled: 'Cancelada',
  scanned: (w) => `Escaneada el ${w}`,
  notScanned: 'Aún sin escanear',
  back: 'Volver a la página del evento',
  titleTickets: 'entradas',
  yourTickets: 'Tus entradas',
  notFound: 'Evento no encontrado',
  notVerifiedTag: 'PayPal sin verificar',
  notVerifiedTitle: (ref) =>
    `No se pudo comprobar el pedido ${ref} del sandbox de PayPal con PayPal. Revísalo en el sandbox de PayPal.`,
};

/** @type {Dict} */
const fr = {
  shop: 'Billetterie de démonstration',
  shopNote: 'Application conceptuelle. Le paiement est simulé et aucun argent ne circule.',
  shopNoteP:
    'Application conceptuelle. Payez avec le sandbox de test de PayPal ou passez une commande de démonstration. Aucun argent réel ne circule.',
  language: 'Langue',
  venueTime: 'heure de la Jamaïque',
  yourTime: (t) => `Chez vous : ${t}`,
  notOnSale: 'Les billets pour cet événement ne sont pas encore en vente.',
  ended: 'Cet événement est terminé.',
  closed: 'La vente de billets pour cet événement est fermée.',
  choose: 'Choisissez vos billets',
  pricesIn: 'Prix en',
  mystery: 'Mystère',
  oneFewer: (n) => `Un ${n} de moins`,
  oneMore: (n) => `Un ${n} de plus`,
  soldOut: 'Complet',
  onlyLeft: (n) => (n === 1 ? 'Plus qu’un' : `Plus que ${n}`),
  yourOrder: 'Votre commande',
  noneYet: 'Aucun billet choisi pour l’instant.',
  fees: 'Frais de service et de carte',
  total: 'Total',
  convertedAt: (fx) => `Converti à ${fx} J$ pour 1 $US.`,
  approxNote: (usd) =>
    `Vous payez en dollars américains (${usd}). Les autres devises sont approximatives, aux taux de référence du 23 décembre 2026.`,
  name: 'Nom',
  email: 'E-mail pour les billets',
  needTickets: 'Choisissez d’abord vos billets.',
  needName: 'Saisissez d’abord votre nom.',
  needEmail: 'Saisissez d’abord un e-mail valide pour les billets.',
  checkoutFailed: 'La commande a échoué.',
  paypalIncomplete: 'PayPal n’a pas terminé le paiement. Rien n’a été commandé.',
  paypalOrderFailed: (id, msg) =>
    `Le paiement ${id} dans la sandbox PayPal est passé, mais la commande a échoué : ${msg} C’était de l’argent de test, donc aucun argent réel n’a circulé ; remboursez-le dans la sandbox PayPal si besoin.`,
  paypalNotConfirmed:
    'PayPal n’a pas confirmé ce paiement pour cette commande : aucun billet n’a été émis.',
  payPaypal: 'Payer avec PayPal ou une carte',
  testOnly: 'Test uniquement · sandbox PayPal',
  sandbox:
    'Ceci est un test dans la sandbox PayPal, sans argent réel : connectez-vous avec un compte acheteur sandbox PayPal ou utilisez une carte de test sandbox. Les vraies cartes et les vrais comptes ne fonctionnent pas.',
  paypalUsd: (usd, jmd, fx) => ` PayPal débite en $US : ${usd} pour ${jmd} à ${fx} J$ pour 1 $US.`,
  ticketsCount: (n) => `${n} billet${n === 1 ? '' : 's'}`,
  chooseToPay: 'Choisissez des billets pour payer.',
  freeOrder: 'Cette commande est gratuite : passez-la ci-dessous.',
  sandboxLater: 'Les paiements par carte passent par la sandbox de test PayPal une fois connectée.',
  orDemo: 'Ou passez une commande de démonstration',
  demoPay: 'Paiement de démonstration',
  demoNoteP:
    'Rien n’est débité et aucun e-mail n’est envoyé. Vos billets s’affichent à la page suivante.',
  demoNote:
    'Cette billetterie est une simulation. Il n’y a pas de formulaire de carte, rien n’est débité et aucun e-mail n’est envoyé. Vos billets s’affichent à la page suivante.',
  understand: 'Je comprends qu’il s’agit d’une commande de démonstration',
  placing: 'Commande en cours…',
  place: (t) => `Passer la commande de démo · ${t}`,
  paypalLoading: 'Chargement de PayPal…',
  paypalCancelled: 'Paiement PayPal annulé. Rien n’a été débité.',
  paypalFailed: 'PayPal n’a pas pu terminer le paiement.',
  paypalNoLoad:
    'PayPal n’a pas pu se charger. Vérifiez votre connexion ou passez une commande de démonstration ci-dessous.',
  order: (ref, when) => `Commande ${ref} · ${when}`,
  refundedTitle: 'Commande remboursée',
  going: 'À vous la fête !',
  tickets: 'Billets',
  subtotal: 'Sous-total',
  feesShort: 'Frais',
  totalPaid: (paypal) => `Total payé (${paypal ? 'sandbox PayPal, argent de test' : 'simulé'})`,
  paidPaypal: (amt, ref, verified) =>
    `Payé via la sandbox de test PayPal${amt}${verified ? ', confirmé avec PayPal' : ''}. Argent de test uniquement. Référence PayPal ${ref}.`,
  paypalUnverified: (ref, amt) =>
    `Paiement sandbox PayPal pas encore vérifié : le serveur n’a pas pu vérifier la commande ${ref}${amt} auprès de PayPal, l’organisateur la confirmera donc. Argent de test uniquement.`,
  refundedNote: 'Cette commande a été remboursée : ces billets ne fonctionnent plus à l’entrée.',
  keep: 'Gardez cette page. Son lien est la seule copie de vos billets dans cette démo ; rien n’est envoyé par e-mail.',
  of: (i, n) => `${i} sur ${n}`,
  qrFor: (c) => `Code QR du billet ${c}`,
  mysteryBox: 'Votre boîte mystère :',
  holder: 'Titulaire :',
  cancelled: 'Annulé',
  scanned: (w) => `Scanné le ${w}`,
  notScanned: 'Pas encore scanné',
  back: 'Retour à la page de l’événement',
  titleTickets: 'billets',
  yourTickets: 'Vos billets',
  notFound: 'Événement introuvable',
  notVerifiedTag: 'PayPal non vérifié',
  notVerifiedTitle: (ref) =>
    `La commande ${ref} de la sandbox PayPal n’a pas pu être vérifiée auprès de PayPal. Vérifiez-la dans la sandbox PayPal.`,
};

/** @type {Record<Lang, Dict>} */
export const DICT = { en, es, fr };
/** @param {Lang} l */
export const t = (l) => DICT[l];
