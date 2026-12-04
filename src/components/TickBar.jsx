import { fmtNum, unitShort } from '../utils/format.js';

const N = 30;

function niceMax(v) {
  if (v <= 10) return 10;
  if (v <= 20) return 20;
  if (v <= 30) return 30;
  if (v <= 50) return 50;
  return Math.ceil(v / 25) * 25;
}

/** Segmented ruler (no rounded progress bar) with a sindoor threshold marker at the minimum. */
export default function TickBar({ item }) {
  const max = niceMax(Math.max(item.min * 2, item.stock, 1));
  const low = item.stock < item.min;
  const filled = Math.round((Math.min(item.stock, max) / max) * N);
  const pct = (item.min / max) * 100;
  return (
    <div
      className="relative min-w-0 flex-1"
      role="meter"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={item.stock}
      aria-label={`${item.name}: ${fmtNum(item.stock)} ${unitShort(item.unit)} in stock, minimum ${fmtNum(item.min)}`}
    >
      <div className="flex h-[22px] items-end gap-[2px]" aria-hidden="true">
        {Array.from({ length: N }, (_, i) => (
          <span
            key={i}
            className={`tick ${i < filled ? (low ? 'tick-low' : 'tick-on') : ''}`}
            style={{ height: i % 5 === 4 ? '100%' : i % 5 === 2 ? '62%' : '45%' }}
          />
        ))}
      </div>
      <div className="absolute -bottom-[3px] top-[-6px] border-l-2 border-sindoor" style={{ left: `${pct}%` }} aria-hidden="true">
        <span className="num absolute -top-[13px] left-[3px] text-[10px] leading-none text-sindoor-tx">min {fmtNum(item.min)}</span>
      </div>
      <div className="num mt-1 flex justify-between text-[11px] text-muted" aria-hidden="true">
        <span>0</span>
        <span>
          {max} {unitShort(item.unit)}
        </span>
      </div>
    </div>
  );
}
