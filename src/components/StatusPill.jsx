const TONES = {
  ok: 'border-l-tulsi',
  warn: 'border-l-neel',
  error: 'border-l-sindoor',
  muted: 'border-l-rule-strong',
  amber: 'border-l-amber',
};
const MARK = { ok: 'OK', warn: 'DHYAAN', error: 'NAHI MILA', muted: 'INFO', amber: 'SAWAAL' };
const MARK_COLOR = { ok: 'text-tulsi', warn: 'text-neel', error: 'text-sindoor-tx', muted: 'text-muted', amber: 'text-amber' };

/** Latest parser/ledger feedback as slim slips. aria-live so screen readers hear each result. */
export default function StatusPill({ feedback }) {
  // amber (pending question) is shown by the pending banner instead
  const pills = feedback ? feedback.pills.filter((p) => p.tone !== 'amber') : [];
  return (
    <div aria-live="polite" aria-atomic="true" className="mt-3 flex flex-col gap-1.5">
      {pills.map((p, i) => (
        <p
          key={`${feedback.seq}-${i}`}
          className={`flex items-start gap-3 border border-rule border-l-4 ${TONES[p.tone] || TONES.muted} bg-surface px-3 py-2 text-[15px]`}
        >
          <span className={`num mt-[3px] shrink-0 text-[10px] font-bold tracking-[0.12em] ${MARK_COLOR[p.tone] || 'text-muted'}`}>
            {MARK[p.tone] || 'INFO'}
          </span>
          <span className="min-w-0">{p.text}</span>
        </p>
      ))}
    </div>
  );
}
