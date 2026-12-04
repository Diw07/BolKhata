import { useRef } from 'react';
import { Undo2 } from 'lucide-react';
import Stamp from './Stamp.jsx';
import { inr, fmtQty, timeLabel, dayLabel, rateLabel } from '../utils/format.js';
import { SHOP_NAME } from '../config.js';

const SOURCE = { voice: 'VOICE', typed: 'TYPED', chip: 'CHIP', tap: 'TAP', manual: 'BUTTON', seed: 'SEED' };
const MAX_SHOWN = 80;

function entryValue(e) {
  if (e.price !== undefined) {
    const from = e.prevPrice ? rateLabel(e.prevPrice, e.unit) : '—';
    return `${from} → ${e.price ? rateLabel(e.price, e.unit) : '—'}`;
  }
  if (e.tag === 'NEW') return e.undoOf ? 'hataya' : 'jod diya';
  if (e.tag === 'SUDHAAR') {
    return e.kind === 'customer' ? `${inr(e.from)} → ${inr(e.to)}` : `${fmtQty(e.from, e.unit)} → ${fmtQty(e.to, e.unit)}`;
  }
  if (e.kind === 'customer') {
    const sign = e.delta > 0 ? '+' : '−';
    return `${sign}${inr(Math.abs(e.delta))}`;
  }
  const sign = e.delta > 0 ? '+' : e.delta < 0 ? '−' : '±';
  return `${sign}${fmtQty(Math.abs(e.delta), e.unit)}`;
}

function valueColor(e) {
  if (e.price !== undefined || e.tag === 'NEW') return 'text-neel';
  if (e.tag === 'SUDHAAR') return 'text-amber';
  if (e.kind === 'customer') return e.delta > 0 ? 'text-sindoor-tx' : 'text-tulsi';
  return e.delta < 0 ? 'text-sindoor-tx' : 'text-paper';
}

function ReceiptEntry({ g, isNew, onUndo }) {
  const undoable = !g.seeded && !g.undone && g.kind !== 'undo';
  const tags = Array.from(new Set(g.entries.map((e) => e.tag)));
  return (
    <li className={`receipt-sep py-3 ${isNew ? 'receipt-feed' : ''} ${g.undone ? 'opacity-55' : ''}`}>
      <div className="num flex items-center justify-between text-[12px] text-muted">
        <span>
          {timeLabel(g.ts)} · {dayLabel(g.ts)}
        </span>
        <span className="tracking-[0.1em]">{SOURCE[g.source] || 'TYPED'}</span>
      </div>
      <p className={`mt-1 text-[15px] leading-snug ${g.undone ? 'line-through decoration-muted' : ''}`}>“{g.phrase}”</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {tags.map((t) => (
          <Stamp key={t} tag={t} />
        ))}
        {g.undone && <Stamp tag="UNDONE" />}
        {g.seeded && <Stamp tag="SEED" />}
      </div>
      <ul className="num mt-2 space-y-0.5 text-[13px]">
        {g.entries.map((e) => (
          <li key={e.id} className="flex items-baseline gap-2">
            <span className="min-w-0 truncate text-paper">{e.label}</span>
            <span className="min-w-[12px] flex-1 border-b border-dotted border-rule-strong" aria-hidden="true" />
            <span className={`shrink-0 ${valueColor(e)}`}>{entryValue(e)}</span>
          </li>
        ))}
        {g.entries
          .filter((e) => e.correctedFrom !== undefined && e.correctedFrom !== null)
          .map((e) => (
            <li key={`${e.id}-c`} className="text-[12px] text-amber">
              sudhaar: pehle {e.kind === 'customer' ? inr(e.correctedFrom) : fmtQty(e.correctedFrom, e.unit)} tha
            </li>
          ))}
      </ul>
      {g.kind !== 'undo' && (
        <div className="mt-1.5 flex justify-end">
          <button
            type="button"
            className="btn btn-ghost min-h-[36px] px-2 text-[13px] text-muted hover:text-paper"
            disabled={!undoable}
            onClick={() => onUndo(g.id)}
            title={g.seeded ? 'Seeded demo entries cannot be undone' : g.undone ? 'Already cancelled' : 'Undo this entry'}
            aria-label={`Undo entry: ${g.phrase}`}
          >
            <Undo2 size={15} strokeWidth={1.5} aria-hidden="true" />
            {g.undone ? 'Undone' : 'Undo'}
          </button>
        </div>
      )}
    </li>
  );
}

/** Narrow "receipt tape" activity column. */
export default function ActivityTape({ activity, onUndo }) {
  const mountedAt = useRef(Date.now() - 1000);
  const shown = activity.slice(0, MAX_SHOWN);
  return (
    <section aria-labelledby="log-h" className="min-w-0">
      <header className="px-4 pb-2 pt-5 sm:px-6">
        <h2 id="log-h" className="flex items-baseline gap-2">
          <span className="serif text-[22px] font-semibold">Roznamcha</span>
          <span lang="hi" className="deva text-[15px] text-muted">
            / लेन-देन
          </span>
        </h2>
        <p className="eyebrow mt-1">Activity log · receipt tape</p>
      </header>
      <div className="receipt mx-3 mb-6 mt-4 px-4 pb-4 pt-3 sm:mx-5">
        <p className="num text-center text-[12px] uppercase tracking-[0.14em] text-muted">{SHOP_NAME}</p>
        <p className="num text-center text-[12px] text-muted">{dayLabel(Date.now())} · BolKhata</p>
        <ol className="mt-3" aria-label="Activity entries, newest first">
          {shown.map((g) => (
            <ReceiptEntry key={g.id} g={g} isNew={g.ts > mountedAt.current} onUndo={onUndo} />
          ))}
        </ol>
        {activity.length > MAX_SHOWN && (
          <p className="num receipt-sep pt-2 text-center text-[12px] text-muted">
            + {activity.length - MAX_SHOWN} purani entries
          </p>
        )}
        <p className="num receipt-sep mt-1 pt-2 text-center text-[12px] text-muted">— — — end of tape — — —</p>
      </div>
    </section>
  );
}
