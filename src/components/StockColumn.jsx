import { Minus, Plus } from 'lucide-react';
import TickBar from './TickBar.jsx';
import { fmtNum, unitShort, rateLabel } from '../utils/format.js';
import { STOCK_STEP } from '../config.js';

function StockRow({ item, touchedKey, onAdjust }) {
  const low = item.stock < item.min;
  return (
    <li className="border-b border-rule">
      <div key={touchedKey} className={`px-4 pb-4 pt-5 sm:px-6 ${touchedKey ? 'touched' : ''}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-[17px] font-semibold leading-tight">{item.name}</p>
            <p className="truncate text-[14px] text-muted">
              {item.local}
              {item.nameHi && item.nameHi !== item.local && (
                <>
                  {' · '}
                  <span lang="hi" className="deva">{item.nameHi}</span>
                </>
              )}
            </p>
            <p className="num mt-0.5 text-[13px] text-neel" title="Rate used to price udhaar like “2 kilo chini udhaar”">
              {rateLabel(item.price, item.unit) || 'rate nahi — “… ka rate 40 kar do”'}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className={`num text-[24px] leading-none ${low ? 'text-sindoor-tx' : 'text-paper'}`}>
              {fmtNum(item.stock)}
              <span className="ml-1 text-[14px] text-muted">{unitShort(item.unit)}</span>
            </p>
            {low && <span className="stamp stamp-lg mt-1.5 text-sindoor-tx">Low stock</span>}
          </div>
        </div>
        <div className="mt-5 flex items-end gap-3">
          <TickBar item={item} />
          <div className="flex shrink-0 gap-1.5">
            <button
              type="button"
              className="btn min-w-[44px] px-0"
              onClick={() => onAdjust(item.id, -1)}
              disabled={item.stock <= 0}
              aria-label={`Remove ${STOCK_STEP} ${unitShort(item.unit)} of ${item.name}`}
            >
              <Minus size={18} strokeWidth={1.5} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="btn min-w-[44px] px-0"
              onClick={() => onAdjust(item.id, 1)}
              aria-label={`Add ${STOCK_STEP} ${unitShort(item.unit)} of ${item.name}`}
            >
              <Plus size={18} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </li>
  );
}

/** Stock column drawn as weighing-scale rulers. */
export default function StockColumn({ items, touched, onAdjust }) {
  const lowCount = items.filter((i) => i.stock < i.min).length;
  return (
    <section aria-labelledby="stock-h" className="min-w-0">
      <header className="flex items-end justify-between px-4 pb-3 pt-5 sm:px-6">
        <div>
          <h2 id="stock-h" className="flex items-baseline gap-2">
            <span className="serif text-[22px] font-semibold">Stock</span>
            <span lang="hi" className="deva text-[15px] text-muted">
              / भंडार
            </span>
          </h2>
          <p className="eyebrow mt-1">Ruler = stock · red line = minimum</p>
        </div>
        <p className="num shrink-0 whitespace-nowrap text-[13px] text-sindoor-tx">{lowCount} low</p>
      </header>
      <ul className="border-t border-rule">
        {items.map((i) => (
          <StockRow key={i.id} item={i} touchedKey={touched.items.includes(i.id) ? touched.seq : 0} onAdjust={onAdjust} />
        ))}
      </ul>
    </section>
  );
}
