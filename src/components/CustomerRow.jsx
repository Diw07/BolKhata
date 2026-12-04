import { MessageCircle } from 'lucide-react';
import { inr, daysSince } from '../utils/format.js';
import { OVERDUE_DAYS } from '../config.js';

/**
 * One ruled ledger row (exactly two 44px rule lines tall). Balance sits on the right in large mono.
 * During disambiguation the candidate rows get an amber dashed outline and the name becomes a button.
 */
export default function CustomerRow({ customer, candidate, touchedKey, onPick, onRemind, now }) {
  const c = customer;
  const due = c.balance > 0;
  const age = due && typeof c.since === 'number' ? daysSince(c.since, now) : 0;
  const overdue = age >= OVERDUE_DAYS;
  const NameTag = candidate ? 'button' : 'div';
  return (
    <li className={`relative h-[88px] ${candidate ? 'amber-target' : ''}`}>
      <div key={touchedKey} className={`flex h-full items-stretch ${touchedKey ? 'touched' : ''}`}>
        <NameTag
          {...(candidate
            ? {
                type: 'button',
                onClick: () => onPick(c.id),
                'aria-label': `Choose ${c.name} for the pending entry`,
              }
            : {})}
          className="flex min-w-0 flex-1 flex-col pl-9 pr-2 text-left sm:pl-12"
        >
          <span className="flex h-[44px] min-w-0 items-end gap-2 pb-[6px]">
            <span className="truncate pb-[1px] text-[18px] font-semibold leading-[1.15]">{c.name}</span>
            <span lang="hi" className="deva hidden min-w-0 truncate text-[14px] leading-[1.6] text-muted xs:inline">
              {c.nameHi}
            </span>
            {candidate && <span className="stamp ml-1 text-amber">Tap</span>}
          </span>
          <span className="flex h-[44px] min-w-0 items-start gap-2 pt-[8px] text-[14px] leading-none text-muted">
            {overdue && (
              <span className="stamp shrink-0 text-sindoor-tx" title={`Udhaar ${age} din se baaki (${OVERDUE_DAYS}+ = purana)`}>
                {age} din se
              </span>
            )}
            <span className="truncate">{c.note}</span>
          </span>
        </NameTag>
        <div className="double-rule-l flex w-[148px] shrink-0 items-center justify-end gap-1 pl-2 pr-1 sm:w-[196px] sm:pr-3">
          <div className="text-right">
            <p className={`num text-[24px] font-medium leading-none sm:text-[28px] ${due ? 'text-sindoor-tx' : 'text-tulsi'}`}>
              {inr(c.balance)}
            </p>
            <p className="num mt-1.5 text-[11px] uppercase tracking-[0.1em] text-muted">{due ? 'baaki' : 'saaf'}</p>
          </div>
          <button
            type="button"
            className="btn btn-ghost ml-1 min-w-[44px] px-0 text-muted hover:text-paper"
            disabled={!due}
            onClick={() => onRemind(c)}
            aria-label={`WhatsApp reminder for ${c.name}`}
            title="WhatsApp reminder"
          >
            <MessageCircle size={19} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      </div>
    </li>
  );
}
