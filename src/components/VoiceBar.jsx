import { useState } from 'react';
import { CornerDownLeft } from 'lucide-react';
import MicSeal from './MicSeal.jsx';
import SampleChips from './SampleChips.jsx';
import { CLOUD_MISSING_MESSAGE } from '../utils/cloudStt.js';

/**
 * Hero voice bar: neel mic seal (desktop), live interim transcript in large type,
 * typed command input and one-click sample chips.
 */
export default function VoiceBar({
  lang,
  mic,
  interim,
  lastHeard,
  onRun,
  engine,
  onEngine,
  cloudAvailable,
  browserSupported,
}) {
  const [text, setText] = useState('');

  const submit = (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    onRun(t, 'typed');
    setText('');
  };

  const state = mic.busy ? 'Transcribing…' : mic.listening ? (mic.active ? 'Sun raha hoon' : 'Mic chalu · ruka hua') : 'Mic band';

  return (
    <section aria-label="Voice command bar" className="edge mt-4 border border-rule bg-surface p-4 sm:p-5 lg:p-6">
      <div className="lg:grid lg:grid-cols-[auto_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="hidden flex-col items-center gap-2 lg:flex">
          <MicSeal size={132} listening={mic.listening} busy={mic.busy} onClick={mic.toggle} disabled={!mic.available} />
          <span className="num text-[11px] uppercase tracking-[0.12em] text-muted">{engine === 'cloud' ? 'tap: record/stop' : 'hands-free'}</span>
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="eyebrow flex items-center gap-2">
              <span
                aria-hidden="true"
                className={`inline-block h-2 w-2 ${mic.listening ? 'bg-neel' : 'border border-muted'}`}
              />
              <span aria-live="polite">{state}</span>
              <span className="text-rule-strong">/</span>
              <span>{lang}</span>
            </span>
            {cloudAvailable && (
              <span className="flex border border-rule-strong" role="radiogroup" aria-label="Speech engine">
                {[
                  ['browser', 'Browser'],
                  ['cloud', 'Whisper'],
                ].map(([v, l]) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={engine === v}
                    disabled={v === 'browser' && !browserSupported}
                    onClick={() => onEngine(v)}
                    className={`num min-h-[32px] px-2 text-[12px] ${engine === v ? 'bg-paper text-ink' : 'text-muted'} disabled:opacity-40`}
                  >
                    {l}
                  </button>
                ))}
              </span>
            )}
          </div>

          <p className="serif mt-2 min-h-[2.5em] text-[24px] leading-[1.2] sm:text-[30px] lg:text-[38px]">
            {interim ? (
              <span className="text-muted">{interim}</span>
            ) : lastHeard ? (
              <span>“{lastHeard}”</span>
            ) : (
              <span className="text-muted">
                Boliye — <span className="italic">“Suresh ne 500 rupaye jama kar diye”</span>
              </span>
            )}
          </p>

          <form onSubmit={submit} className="mt-3 flex gap-2">
            <label htmlFor="cmd" className="sr-only">
              Type a command
            </label>
            <input
              id="cmd"
              value={text}
              onChange={(e) => setText(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="send"
              placeholder="Likh ke chalaiye… e.g. 2 kilo chini bik gayi"
              className="min-h-[48px] w-full min-w-0 border border-rule-strong bg-ink px-3 text-[17px] text-paper placeholder:text-muted focus:border-neel focus:outline-none"
            />
            <button type="submit" className="btn btn-primary shrink-0 px-4">
              <CornerDownLeft size={18} strokeWidth={1.5} aria-hidden="true" />
              <span>Chalao</span>
            </button>
          </form>

          <SampleChips onRun={onRun} />

          <p className="mt-3 text-[13px] leading-snug text-muted">
            {cloudAvailable ? 'Optional cloud STT (Whisper) key is set — demo only, key is in the bundle.' : CLOUD_MISSING_MESSAGE}
            <span className="hidden lg:inline"> · Space dabaake rakhein = push-to-talk.</span>
          </p>
        </div>
      </div>
    </section>
  );
}
