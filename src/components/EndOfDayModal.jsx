import { Copy, ExternalLink, MessageCircle } from 'lucide-react';
import Modal from './Modal.jsx';
import { inr, fmtQty, reorderText, reminderMessage, waLink, copyText } from '../utils/format.js';
import { SHOP_NAME, REORDER_BUFFER_RATIO, OVERDUE_DAYS } from '../config.js';

/** End-of-day report: totals, reorder list, and one separate wa.me link per customer. */
export default function EndOfDayModal({ open, onClose, summary, onPreview, onToast }) {
  const copyReorder = async () => {
    const ok = await copyText(reorderText(summary.reorder, SHOP_NAME));
    onToast(ok ? 'Reorder list copy ho gayi' : 'Copy nahi hua — browser ne mana kiya', ok ? 'ok' : 'error');
  };

  return (
    <Modal open={open} onClose={onClose} title="End-of-Day" titleHi="आज का हिसाब" wide>
      <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
        <div className="col-span-2 sm:col-span-1">
          <p className="eyebrow">Total pending udhaar</p>
          <p
            className="serif mt-1 inline-block border-b border-muted pb-1 text-[44px] font-medium leading-none"
            style={{ fontVariantNumeric: 'lining-nums tabular-nums' }}
          >
            {inr(summary.pendingTotal)}
          </p>
        </div>
        <div>
          <p className="eyebrow">Collected today</p>
          <p className="num mt-2 text-[26px] text-tulsi">{inr(summary.collectedToday)}</p>
        </div>
        <div>
          <p className="eyebrow">Udhaar given today</p>
          <p className="num mt-2 text-[26px] text-sindoor-tx">{inr(summary.udhaarToday)}</p>
        </div>
      </div>

      <section className="mt-6 border-t border-rule pt-4" aria-labelledby="overdue-h">
        <h3 id="overdue-h" className="serif text-[19px] font-semibold">
          Purane baaki <span className="eyebrow ml-1 align-middle">{OVERDUE_DAYS}+ din · overdue</span>
        </h3>
        {summary.overdue.length ? (
          <ul className="mt-2">
            {summary.overdue.map(({ customer: c, days }) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 border-t border-dashed border-rule-strong py-2">
                <span className="min-w-0 flex-1 truncate text-[16px]">{c.name}</span>
                <span className="stamp text-sindoor-tx">{days} din se</span>
                <span className="num text-sindoor-tx">{inr(c.balance)}</span>
                <button type="button" className="btn min-h-[40px] text-[14px]" onClick={() => onPreview(c)}>
                  <MessageCircle size={16} strokeWidth={1.5} aria-hidden="true" />
                  Remind
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-muted">Koi udhaar {OVERDUE_DAYS} din se purana nahi.</p>
        )}
        <p className="mt-1 text-[12px] text-muted">
          Counted from the day the current udhaar started (balance went from ₹0 to more than ₹0).
        </p>
      </section>

      <section className="mt-6 border-t border-rule pt-4" aria-labelledby="reorder-h">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h3 id="reorder-h" className="serif text-[19px] font-semibold">
            Kal kya mangwana hai <span className="eyebrow ml-1 align-middle">Reorder</span>
          </h3>
          <button type="button" className="btn" onClick={copyReorder}>
            <Copy size={16} strokeWidth={1.5} aria-hidden="true" />
            Copy Distributor Reorder List
          </button>
        </div>
        {summary.reorder.length ? (
          <table className="num mt-3 w-full text-[14px]">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-[0.1em] text-muted">
                <th className="py-1 font-normal">Item</th>
                <th className="py-1 text-right font-normal">Stock</th>
                <th className="py-1 text-right font-normal">Min</th>
                <th className="py-1 text-right font-normal">Mangwao</th>
              </tr>
            </thead>
            <tbody>
              {summary.reorder.map((r) => (
                <tr key={r.id} className="border-t border-dashed border-rule-strong">
                  <td className="py-2 font-sans text-[15px]">
                    {r.name} <span className="text-muted">({r.local})</span>
                  </td>
                  <td className="py-2 text-right text-sindoor-tx">{fmtQty(r.stock, r.unit)}</td>
                  <td className="py-2 text-right text-muted">{fmtQty(r.min, r.unit)}</td>
                  <td className="py-2 text-right text-neel">{fmtQty(r.need, r.unit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="mt-3 text-muted">Sab stock minimum se upar hai.</p>
        )}
        <p className="mt-2 text-[12px] text-muted">
          Need = (min − stock, rounded up) + buffer of {Math.round(REORDER_BUFFER_RATIO * 100)}% of min.
        </p>
      </section>

      <section className="mt-6 border-t border-rule pt-4" aria-labelledby="wa-h">
        <h3 id="wa-h" className="serif text-[19px] font-semibold">
          Send WhatsApp Reminders
        </h3>
        <p className="text-[13px] text-muted">
          One link per customer — open them one at a time (browsers block many popups at once).
        </p>
        <ul className="mt-3">
          {summary.debtors.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 border-t border-dashed border-rule-strong py-2">
              <span className="min-w-0 flex-1 truncate text-[16px]">{c.name}</span>
              <span className="num text-sindoor-tx">{inr(c.balance)}</span>
              <button type="button" className="btn min-h-[40px] text-[14px]" onClick={() => onPreview(c)}>
                <MessageCircle size={16} strokeWidth={1.5} aria-hidden="true" />
                Preview
              </button>
              <a
                className="btn min-h-[40px] text-[14px]"
                href={waLink(c.phone, reminderMessage(c, SHOP_NAME))}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open WhatsApp reminder for ${c.name}`}
              >
                <ExternalLink size={16} strokeWidth={1.5} aria-hidden="true" />
                wa.me
              </a>
            </li>
          ))}
          {!summary.debtors.length && <li className="text-muted">Kisi ka udhaar baaki nahi.</li>}
        </ul>
      </section>
    </Modal>
  );
}
