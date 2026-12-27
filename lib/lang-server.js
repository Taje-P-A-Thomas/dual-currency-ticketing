import { cookies, headers } from 'next/headers';
import { LANG_COOKIE, pickLang } from './i18n.js';

/** The visitor's language for a public page: their saved choice, else their browser's. */
export async function pageLang() {
  const [c, h] = await Promise.all([cookies(), headers()]);
  return pickLang(c.get(LANG_COOKIE)?.value, h.get('accept-language'));
}
