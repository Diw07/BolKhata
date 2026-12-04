/** One chip per flow. Clicking runs the phrase through the exact same parser path as speech. */
export const SAMPLES = [
  {
    label: 'Udhaar + stock',
    phrase: 'Ramesh Sharma ke naam pe 340 rupaye udhaar likh do, aur 2 kilo chini kam ho gayi hai',
  },
  { label: 'Jama', phrase: 'Suresh ne 500 rupaye jama kar diye' },
  { label: 'Stock bika', phrase: '3 packet chai patti bik gayi' },
  { label: 'Stock aaya', phrase: '10 kilo atta stock mein add karo' },
  { label: 'Aaj ka hisaab', phrase: 'Aaj ka total udhaar aur kal kya mangwana hai batao' },
  { label: 'Do Ramesh?', phrase: 'Ramesh ke naam pe 200 rupaye udhaar likh do' },
  { label: '…Sharma', phrase: 'Sharma' },
  { label: 'Undo', phrase: 'Pichli entry cancel karo' },
  { label: '340 nahi 430', phrase: '340 nahi 430 tha' },
  { label: 'Shor (noise)', phrase: 'Bhaiya dhaniya dena' },
  { label: 'देवनागरी', phrase: 'इमरान ने ३०० रुपये जमा कर दिए', hi: true },
  // Tier-1 additions
  { label: 'Rate se udhaar', phrase: 'Suresh ko 2 kilo chini udhaar likh do' },
  { label: 'Kitna baaki?', phrase: 'Imran ka kitna baaki hai?' },
  { label: 'Stock kitna?', phrase: 'Chini kitni bachi?' },
  { label: 'Rate badlo', phrase: 'Chini ka rate 46 kar do' },
  { label: 'Naya customer', phrase: 'Naya customer Mohan Gupta jodo' },
  { label: 'Purane baaki', phrase: 'Purane baaki batao' },
];

export default function SampleChips({ onRun }) {
  return (
    <div className="mt-3">
      <p className="eyebrow mb-1.5">Sample commands · ek click mein chalaiye</p>
      <ul className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:flex-wrap lg:overflow-visible">
        {SAMPLES.map((s, i) => (
          <li key={s.label} className="shrink-0">
            <button
              type="button"
              onClick={() => onRun(s.phrase, 'chip')}
              title={s.phrase}
              className="group relative flex min-h-[40px] items-center gap-2 border border-rule-strong bg-ink px-2.5 text-[14px] text-paper hover:border-neel"
            >
              <span className="num text-[11px] text-muted group-hover:text-neel">{String(i + 1).padStart(2, '0')}</span>
              <span lang={s.hi ? 'hi' : undefined} className={s.hi ? 'deva' : undefined}>
                {s.label}
              </span>
              <span className="sr-only">: {s.phrase}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
