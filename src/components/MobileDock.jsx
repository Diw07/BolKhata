import MicSeal from './MicSeal.jsx';

const TABS = [
  { id: 'khata', label: 'Khata', hi: 'खाता' },
  { id: 'log', label: 'Log', hi: 'लेन-देन' },
  { id: 'stock', label: 'Stock', hi: 'भंडार' },
];

/** Sticky bottom dock (mobile/tablet): 3-tab switcher + mic seal. */
export default function MobileDock({ tab, onTab, mic, badges }) {
  const tabBtn = (t) => (
    <button
      key={t.id}
      type="button"
      role="tab"
      aria-selected={tab === t.id}
      aria-controls={`panel-${t.id}`}
      onClick={() => onTab(t.id)}
      className={`relative flex h-full min-h-[44px] flex-col items-center justify-center border-t-2 ${
        tab === t.id ? 'border-neel text-paper' : 'border-transparent text-muted'
      }`}
    >
      <span className="text-[15px] font-semibold leading-tight">{t.label}</span>
      <span lang="hi" className="deva text-[11px] leading-tight">
        {t.hi}
      </span>
      {badges[t.id] ? (
        <span className="num absolute right-2 top-1.5 text-[10px] text-sindoor-tx" aria-label={`${badges[t.id]} alerts`}>
          {badges[t.id]}
        </span>
      ) : null}
    </button>
  );

  return (
    <nav
      aria-label="Sections and mic"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-rule-strong bg-ink pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div className="mx-auto grid h-[var(--dock-h)] max-w-[640px] grid-cols-[1fr_1fr_auto_1fr] items-stretch" role="tablist">
        {tabBtn(TABS[0])}
        {tabBtn(TABS[1])}
        <div className="flex items-start justify-center px-2">
          <div className="-mt-5">
            <MicSeal size={72} compact listening={mic.listening} busy={mic.busy} onClick={mic.toggle} disabled={!mic.available} />
          </div>
        </div>
        {tabBtn(TABS[2])}
      </div>
    </nav>
  );
}
