import { useState } from 'react';
import { TriangleAlert, WifiOff, MicOff, X } from 'lucide-react';
import { RECOGNITION_ERRORS } from '../utils/speech.js';
import { inr } from '../utils/format.js';

const ICONS = { network: WifiOff, 'not-allowed': MicOff, 'audio-capture': MicOff };

/** Non-blocking environment banner (unsupported browser, mic denied, network, no-speech, audio-capture). */
function EnvBanner({ code, onClose }) {
  const info = RECOGNITION_ERRORS[code] || {
    title: `Voice error: ${code}`,
    body: 'Typed command bar ya sample chips use karein.',
  };
  const Icon = ICONS[code] || TriangleAlert;
  const tone = code === 'no-speech' ? 'border-l-muted' : 'border-l-sindoor';
  return (
    <div className={`flex items-start gap-3 border border-rule border-l-4 ${tone} bg-surface px-3 py-2.5`}>
      <Icon size={20} strokeWidth={1.5} className="mt-0.5 shrink-0 text-sindoor-tx" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{info.title}</p>
        <p className="text-[14px] text-muted">{info.body}</p>
      </div>
      {onClose && (
        <button type="button" className="btn btn-ghost min-h-[36px] px-1.5" onClick={onClose} aria-label="Dismiss">
          <X size={18} strokeWidth={1.5} />
        </button>
      )}
    </div>
  );
}

/** Amber banner for a pending question (disambiguation / missing intent / missing amount). */
function PendingBanner({ pending, customers, onPick, onRun }) {
  const [amount, setAmount] = useState('');
  const cands = pending.candidates.map((id) => customers.find((c) => c.id === id)).filter(Boolean);
  const held = customers.find((c) => c.id === pending.held.customerId);
  let title;
  if (pending.reason === 'AMBIGUOUS_CUSTOMER') {
    const first = cands[0] ? cands[0].name.split(' ')[0] : '';
    title = `${cands.length === 2 ? 'Do' : cands.length} ${first} hain — ${cands.map((c) => c.name.split(' ').slice(1).join(' ')).join(' ya ')}?`;
  } else if (pending.reason === 'MISSING_INTENT') {
    title = `${held ? held.name : ''} ${inr(pending.held.amount)} — udhaar ya jama?`;
  } else {
    title = `${held ? held.name : ''} ${pending.held.type === 'JAMA' ? 'jama' : 'udhaar'} — kitne rupaye?`;
  }

  return (
    <div className="border-2 border-dashed border-amber bg-[var(--amber-tint)] px-3 py-3" role="group" aria-label="Pending question">
      <p className="eyebrow text-amber">Sawaal · pending</p>
      <p className="mt-0.5 text-[18px] font-semibold text-paper">{title}</p>
      <p className="text-[14px] text-muted">
        Heard: “{pending.utterance}”. Naam/jawaab bolein, ya neeche tap karein.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {pending.reason === 'AMBIGUOUS_CUSTOMER' &&
          cands.map((c) => (
            <button key={c.id} type="button" className="btn border-amber" onClick={() => onPick(c.id)}>
              <span className="font-semibold">{c.name}</span>
              <span className="num text-[13px] text-muted">{inr(c.balance)}</span>
            </button>
          ))}
        {pending.reason === 'MISSING_INTENT' && (
          <>
            <button type="button" className="btn border-sindoor" onClick={() => onRun('udhaar', 'tap')}>
              Udhaar <span lang="hi" className="deva text-muted">उधार</span>
            </button>
            <button type="button" className="btn border-tulsi" onClick={() => onRun('jama', 'tap')}>
              Jama <span lang="hi" className="deva text-muted">जमा</span>
            </button>
          </>
        )}
        {pending.reason === 'MISSING_AMOUNT' && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (amount.trim()) onRun(`${amount.trim()} rupaye`, 'typed');
              setAmount('');
            }}
          >
            <label htmlFor="pending-amt" className="sr-only">
              Amount in rupees
            </label>
            <input
              id="pending-amt"
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))}
              placeholder="₹"
              className="num min-h-[44px] w-28 border border-rule-strong bg-ink px-2 text-[17px] focus:border-neel focus:outline-none"
            />
            <button type="submit" className="btn btn-primary">
              Likho
            </button>
          </form>
        )}
        <button type="button" className="btn btn-ghost" onClick={() => onRun('cancel karo', 'tap')}>
          Cancel karo
        </button>
      </div>
    </div>
  );
}

export default function Banners({ envError, onDismissEnv, pending, customers, onPick, onRun }) {
  return (
    <div aria-live="polite" className="mt-3 space-y-2 empty:hidden">
      {envError && <EnvBanner code={envError} onClose={envError === 'unsupported' ? null : onDismissEnv} />}
      {pending && <PendingBanner pending={pending} customers={customers} onPick={onPick} onRun={onRun} />}
    </div>
  );
}
