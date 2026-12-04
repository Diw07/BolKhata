import { Mic, MicOff, Loader } from 'lucide-react';

const TICKS = Array.from({ length: 60 }, (_, i) => i);

/**
 * Large round stamp-like seal in neel with concentric ring ticks.
 * While listening the rings pulse (static ring + text state under prefers-reduced-motion).
 */
export default function MicSeal({ size = 120, listening = false, busy = false, disabled = false, onClick, compact = false }) {
  const label = busy ? 'Likh raha…' : listening ? 'Sun raha' : 'Bolo';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={listening}
      aria-label={listening ? 'Stop listening (mic on)' : 'Start listening (mic off)'}
      className={`relative shrink-0 rounded-full disabled:opacity-50 ${listening ? 'seal-listening' : ''}`}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <g className="seal-ticks">
          {TICKS.map((i) => {
            const a = (i / TICKS.length) * Math.PI * 2;
            const major = i % 5 === 0;
            const r1 = major ? 51 : 53.5;
            const r2 = 58;
            return (
              <line
                key={i}
                x1={60 + r1 * Math.cos(a)}
                y1={60 + r1 * Math.sin(a)}
                x2={60 + r2 * Math.cos(a)}
                y2={60 + r2 * Math.sin(a)}
                stroke={listening ? 'var(--neel)' : 'var(--rule-strong)'}
                strokeWidth={major ? 1.6 : 1}
              />
            );
          })}
        </g>
        <circle className="seal-ring seal-ring-a" cx="60" cy="60" r="46" fill="none" stroke="var(--neel)" strokeWidth="1.5" opacity="0" />
        <circle className="seal-ring seal-ring-b" cx="60" cy="60" r="46" fill="none" stroke="var(--neel)" strokeWidth="1.5" opacity="0" />
        {listening && <circle cx="60" cy="60" r="48.5" fill="none" stroke="var(--neel)" strokeWidth="1.5" />}
        <circle cx="60" cy="60" r="45" fill="var(--neel)" />
        <circle cx="60" cy="60" r="39.5" fill="none" stroke="var(--ink)" strokeOpacity="0.55" strokeWidth="1" strokeDasharray="2 2.6" />
      </svg>
      <span className="relative flex h-full w-full flex-col items-center justify-center gap-0.5 text-ink">
        {busy ? (
          <Loader size={compact ? 20 : 26} strokeWidth={1.5} aria-hidden="true" />
        ) : listening ? (
          <Mic size={compact ? 20 : 28} strokeWidth={1.5} aria-hidden="true" />
        ) : (
          <MicOff size={compact ? 20 : 28} strokeWidth={1.5} aria-hidden="true" />
        )}
        <span className={`num font-bold uppercase tracking-[0.14em] ${compact ? 'text-[9px]' : 'text-[11px]'}`}>{label}</span>
      </span>
    </button>
  );
}
