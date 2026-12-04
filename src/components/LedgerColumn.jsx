import CustomerRow from './CustomerRow.jsx';
import { inr } from '../utils/format.js';
import { OVERDUE_DAYS } from '../config.js';

/** Wide ledger column: big serif pending total + customers as ruled rows. */
export default function LedgerColumn({ customers, summary, pending, touched, onPick, onRemind }) {
  const candidates = pending && pending.reason === 'AMBIGUOUS_CUSTOMER' ? pending.candidates : [];
  return (
    <section aria-labelledby="khata-h" className="min-w-0">
      <header className="px-4 pb-4 pt-5 sm:px-6">
        <h2 id="khata-h" className="flex items-baseline gap-2">
          <span className="serif text-[22px] font-semibold">Udhaar Khata</span>
          <span lang="hi" className="deva text-[15px] text-muted">
            / उधार खाता
          </span>
        </h2>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div>
            <p className="eyebrow">Kul baaki · Total pending</p>
            <p
              className="serif mt-1 inline-block border-b border-muted pb-1 text-[46px] font-medium leading-none sm:text-[60px]"
              style={{ fontVariantNumeric: 'lining-nums tabular-nums' }}
              aria-live="polite"
            >
              {inr(summary.pendingTotal)}
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-right">
            <dt className="eyebrow">Aaj jama</dt>
            <dt className="eyebrow">Aaj udhaar</dt>
            <dd className="num text-[20px] text-tulsi">{inr(summary.collectedToday)}</dd>
            <dd className="num text-[20px] text-sindoor-tx">{inr(summary.udhaarToday)}</dd>
          </dl>
        </div>
        <div className="mt-3 flex min-h-[20px] items-center gap-2 text-[13px]">
          {summary.overdue.length ? (
            <span className="num text-sindoor-tx">
              {summary.overdue.length} purane baaki ({OVERDUE_DAYS}+ din) ·{' '}
              {inr(summary.overdue.reduce((t, o) => t + o.customer.balance, 0))}
            </span>
          ) : (
            <span className="text-muted">Koi {OVERDUE_DAYS}+ din purana baaki nahi</span>
          )}
        </div>
      </header>
      <ol className="ledger-page border-y border-rule" aria-label="Customers">
        {customers.map((c) => (
          <CustomerRow
            key={c.id}
            customer={c}
            candidate={candidates.includes(c.id)}
            touchedKey={touched.customers.includes(c.id) ? touched.seq : 0}
            onPick={onPick}
            onRemind={onRemind}
          />
        ))}
      </ol>
      <p className="px-4 py-3 text-[13px] text-muted sm:px-6">
        Demo phone numbers (+91 90000 0000x) — fake. Data stays in this browser (localStorage).
      </p>
    </section>
  );
}
