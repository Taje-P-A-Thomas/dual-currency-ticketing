'use client';
import { useRouter } from 'next/navigation';
import { LANG_COOKIE, LANG_NAMES, LANGS, t } from '@/lib/i18n';
/** Language picker for the public pages. The choice is saved for a year. */
/** @param {{ lang: import('@/lib/i18n').Lang }} props */
export default function LangSwitch({ lang }) {
  const router = useRouter();
  return (
    <label className="lang-switch">
      <span className="sr-only">{t(lang).language}</span>
      <select
        value={lang}
        onChange={(e) => {
          document.cookie = `${LANG_COOKIE}=${e.target.value};path=/;max-age=31536000;samesite=lax`;
          router.refresh();
        }}
      >
        {LANGS.map((l) => (
          <option key={l} value={l} lang={l}>
            {l.toUpperCase()} · {LANG_NAMES[l]}
          </option>
        ))}
      </select>
    </label>
  );
}
