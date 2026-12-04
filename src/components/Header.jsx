import { useEffect, useState } from 'react';
import { Volume2, VolumeX, RotateCcw, ReceiptText, Download } from 'lucide-react';

function LangToggle({ lang, onChange }) {
  const opts = [
    { v: 'en-IN', label: 'EN', full: 'English (India) recognition' },
    { v: 'hi-IN', label: 'हि', full: 'Hindi (India) recognition — Devanagari' },
  ];
  return (
    <div role="radiogroup" aria-label="Recognition language" className="flex border border-rule-strong">
      {opts.map((o) => (
        <button
          key={o.v}
          type="button"
          role="radio"
          aria-checked={lang === o.v}
          title={o.full}
          onClick={() => onChange(o.v)}
          className={`min-h-[40px] min-w-[40px] px-2 text-[13px] font-semibold num ${
            lang === o.v ? 'bg-paper text-ink' : 'text-muted hover:text-paper'
          } ${o.v === 'hi-IN' ? 'deva' : ''}`}
        >
          {o.label}
          <span className="sr-only"> {o.full}</span>
        </button>
      ))}
    </div>
  );
}

export default function Header({ lang, onLang, muted, onMute, onReset, onReport, canInstall, onInstall }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return undefined;
    const t = setTimeout(() => setArmed(false), 3500);
    return () => clearTimeout(t);
  }, [armed]);

  return (
    <header className="border-b border-rule">
      <div className="mx-auto flex max-w-[1440px] items-center gap-2 px-3 py-3 sm:gap-3 sm:px-5 lg:px-8">
        <div className="flex min-w-0 items-baseline gap-2">
          <h1 className="serif text-[25px] font-semibold leading-none tracking-tight sm:text-[34px]">
            Bol<span className="text-neel">Khata</span>
          </h1>
          <span lang="hi" className="deva hidden text-[13px] text-muted xs:inline">
            बोलखाता
          </span>
        </div>
        <p className="eyebrow ml-2 hidden border-l border-rule pl-3 md:block">Voice-First Kirana Ledger · demo</p>

        <div className="ml-auto flex items-center gap-1.5">
          {canInstall && (
            <button
              type="button"
              className="btn btn-ghost min-w-[40px] px-2"
              onClick={onInstall}
              title="Install BolKhata on this device (home-screen icon, opens without internet)"
            >
              <Download size={18} strokeWidth={1.5} aria-hidden="true" />
              <span className="hidden text-[14px] lg:inline">Install app</span>
              <span className="sr-only lg:hidden">Install app</span>
            </button>
          )}
          <LangToggle lang={lang} onChange={onLang} />
          <button
            type="button"
            className="btn btn-ghost min-w-[40px] px-2"
            aria-pressed={muted}
            aria-label={muted ? 'Unmute spoken confirmations' : 'Mute spoken confirmations'}
            title={muted ? 'Awaaz band (muted)' : 'Awaaz chalu'}
            onClick={() => onMute(!muted)}
          >
            {muted ? <VolumeX size={20} strokeWidth={1.5} /> : <Volume2 size={20} strokeWidth={1.5} />}
          </button>
          <button
            type="button"
            className={`btn min-w-[40px] px-2 ${armed ? 'border-sindoor text-sindoor-tx' : 'btn-ghost'}`}
            onClick={() => {
              if (armed) {
                setArmed(false);
                onReset();
              } else setArmed(true);
            }}
            aria-label={armed ? 'Confirm: reset demo data' : 'Reset demo data'}
            title="Reset Demo Data"
          >
            <RotateCcw size={18} strokeWidth={1.5} aria-hidden="true" />
            <span className={`${armed ? 'inline' : 'hidden xl:inline'} text-[14px]`}>{armed ? 'Pakka?' : 'Reset Demo'}</span>
          </button>
          <button type="button" className="btn btn-primary px-2.5 sm:px-3" onClick={onReport} title="End-of-Day Report">
            <ReceiptText size={18} strokeWidth={1.5} aria-hidden="true" />
            <span className="hidden text-[14px] sm:inline">End-of-Day</span>
            <span className="sr-only sm:hidden">End-of-Day Report</span>
          </button>
        </div>
      </div>
    </header>
  );
}
