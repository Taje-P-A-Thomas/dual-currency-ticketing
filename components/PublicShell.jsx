import { APP } from '@/lib/app';
import { t } from '@/lib/i18n';
import LangSwitch from './LangSwitch';
/** @param {{ color?: string, lang: import('@/lib/i18n').Lang, children: import('react').ReactNode }} props */
export default function PublicShell({ color, lang, children }) {
  const d = t(lang);
  return (
    <div className="pub" style={color ? { '--brand': color } : undefined}>
      <header className="pub-top">
        <span>
          {APP.icon} {d.shop}
        </span>
        <span className="note">
          {process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID ? d.shopNoteP : d.shopNote}
        </span>
        <LangSwitch lang={lang} />
      </header>
      <main className="pub-main">{children}</main>
    </div>
  );
}
