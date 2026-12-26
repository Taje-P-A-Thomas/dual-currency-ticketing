import { APP } from '@/lib/app';
export default function PublicShell({ color, children }) {
  return (
    <div className="pub" style={color ? { '--brand': color } : undefined}>
      <header className="pub-top">
        <span>{APP.icon} Demo ticket shop</span>
        <span className="note">Concept app. Checkout is simulated and no money moves.</span>
      </header>
      <main className="pub-main">{children}</main>
    </div>
  );
}
