import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DICT,
  LANGS,
  approx,
  fmtMoney,
  fmtWhen,
  localWhen,
  payCurrency,
  pickLang,
  viewForTag,
} from '../lib/i18n.js';

test('every language has the same text keys as English', () => {
  const keys = /** @type {(keyof typeof DICT.en)[]} */ (Object.keys(DICT.en).sort());
  for (const l of LANGS) {
    assert.deepEqual(Object.keys(DICT[l]).sort(), keys, l);
    for (const k of keys) assert.equal(typeof DICT[l][k], typeof DICT.en[k], `${l}.${k}`);
  }
});

test('the page language follows a saved choice, then the browser, then English', () => {
  assert.equal(pickLang('fr', 'es-ES'), 'fr');
  assert.equal(pickLang(null, 'es-MX,es;q=0.9,en;q=0.8'), 'es');
  assert.equal(pickLang(undefined, 'de-DE,fr;q=0.7,en;q=0.5'), 'fr');
  assert.equal(pickLang('xx', 'ja-JP'), 'en');
  assert.equal(pickLang('', ''), 'en');
});

test('display currencies start from the browser region and pay in J$ or US$', () => {
  assert.equal(viewForTag('en-JM'), 'JMD');
  assert.equal(viewForTag('en'), 'JMD');
  assert.equal(viewForTag('en-US'), 'USD');
  assert.equal(viewForTag('fr-CA'), 'CAD');
  assert.equal(viewForTag('en-GB'), 'GBP');
  assert.equal(viewForTag('es-ES'), 'EUR');
  assert.equal(payCurrency('JMD'), 'JMD');
  for (const v of /** @type {const} */ (['USD', 'CAD', 'EUR', 'GBP']))
    assert.equal(payCurrency(v), 'USD');
});

test('money reads naturally in each language', () => {
  assert.equal(fmtMoney(4559.59, 'JMD', 'en'), 'J$4,560');
  assert.equal(fmtMoney(29.05, 'USD', 'en'), 'US$29.05');
  assert.match(fmtMoney(29.05, 'USD', 'fr'), /^29,05\s\$US$/);
  assert.match(fmtMoney(4560, 'JMD', 'es'), /^JMD\s4,560$/);
  assert.match(approx(100, 'EUR', 'fr'), /^≈ 94\s€$/);
  assert.equal(approx(100, 'GBP', 'en'), '≈ £78');
});

test('event times are on the venue clock, and on the visitor clock when it differs', () => {
  const at = '2027-03-06T01:00:00.000Z'; // 8 PM Friday in Jamaica
  assert.match(fmtWhen(at, 'en'), /Fri.*5 Mar.*2027.*8:00/);
  assert.match(fmtWhen(at, 'fr').toLowerCase(), /ven.*5 mars 2027.*20:00/);
  assert.equal(localWhen(at, 'en', 'America/Jamaica'), null);
  assert.match(String(localWhen(at, 'en', 'Europe/London')), /Sat.*6 Mar.*1:00/);
});
