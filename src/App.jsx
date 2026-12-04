import { useCallback, useEffect, useMemo, useState } from 'react';
import Header from './components/Header.jsx';
import VoiceBar from './components/VoiceBar.jsx';
import Banners from './components/Banners.jsx';
import StatusPill from './components/StatusPill.jsx';
import LedgerColumn from './components/LedgerColumn.jsx';
import ActivityTape from './components/ActivityTape.jsx';
import StockColumn from './components/StockColumn.jsx';
import MobileDock from './components/MobileDock.jsx';
import EndOfDayModal from './components/EndOfDayModal.jsx';
import WhatsAppPreviewModal from './components/WhatsAppPreviewModal.jsx';
import Toast from './components/Toast.jsx';
import { useStore } from './state/StoreContext.jsx';
import { computeSummary } from './state/commands.js';
import { readPref, writePref } from './state/storage.js';
import { PREF_LANG_KEY } from './config.js';
import { useSpeechRecognition } from './hooks/useSpeechRecognition.js';
import { useCloudStt } from './hooks/useCloudStt.js';
import { useTTS } from './hooks/useTTS.js';
import { usePushToTalk } from './hooks/usePushToTalk.js';
import { recognitionSupported, tts } from './utils/speech.js';
import { hasCloudKey, recorderSupported } from './utils/cloudStt.js';
import { useInstallPrompt, useOnline } from './pwa.js';
import { WifiOff } from 'lucide-react';

/**
 * Data flow:  speech / typed / chip ─▶ parser ─▶ commands (plan) ─▶ reducer ─▶ UI + TTS
 */
export default function App() {
  const { state, feedback, run, pick, undo, adjust, reset } = useStore();
  const [lang, setLangState] = useState(() => (readPref(PREF_LANG_KEY, 'en-IN') === 'hi-IN' ? 'hi-IN' : 'en-IN'));
  const { muted, setMuted, speak } = useTTS();
  const [tab, setTab] = useState('khata');
  const [canInstall, promptInstall] = useInstallPrompt();
  const online = useOnline();
  const [eodOpen, setEodOpen] = useState(false);
  const [waCustomer, setWaCustomer] = useState(null);
  const [toast, setToast] = useState(null);
  const [lastHeard, setLastHeard] = useState('');
  const [dismissedErr, setDismissedErr] = useState(null);

  const cloudAvailable = hasCloudKey() && recorderSupported();
  const browserSupported = recognitionSupported();
  const [engine, setEngine] = useState(() => (cloudAvailable && !browserSupported ? 'cloud' : 'browser'));

  const setLang = useCallback((l) => {
    setLangState(l);
    writePref(PREF_LANG_KEY, l);
  }, []);

  const afterFeedback = useCallback(
    (fb) => {
      if (!fb) return;
      if (fb.speech) speak(fb.speech);
      if (fb.openSummary) setEodOpen(true);
      if (fb.touched.customers.length || fb.kind === 'pending') setTab('khata');
      else if (fb.touched.items.length) setTab('stock');
    },
    [speak],
  );

  const handle = useCallback(
    (text, source) => {
      tts.prime();
      setLastHeard(text);
      afterFeedback(run(text, source));
    },
    [run, afterFeedback],
  );

  const onPick = useCallback((id) => afterFeedback(pick(id)), [pick, afterFeedback]);
  const onUndo = useCallback((id) => afterFeedback(undo(id)), [undo, afterFeedback]);
  const onAdjust = useCallback((id, sign) => adjust(id, sign), [adjust]);
  const onReset = useCallback(() => {
    setLastHeard('');
    const fb = reset();
    speak(fb.speech);
  }, [reset, speak]);

  const rec = useSpeechRecognition({ lang, onFinal: (t) => handle(t, 'voice') });
  const cloud = useCloudStt({ lang, onFinal: (t) => handle(t, 'voice') });

  usePushToTalk({
    enabled: engine === 'browser' && browserSupported && !eodOpen && !waCustomer,
    onDown: rec.pttStart,
    onUp: rec.pttEnd,
  });

  const mic =
    engine === 'cloud'
      ? { available: cloud.available, listening: cloud.recording, active: cloud.recording, busy: cloud.busy, toggle: cloud.toggle }
      : {
          available: browserSupported,
          listening: rec.listening || rec.ptt,
          active: rec.active,
          busy: false,
          toggle: () => {
            tts.prime();
            rec.toggle();
          },
        };

  // Environment banner: unsupported browser (when no cloud fallback) or the live engine's error.
  const rawErr =
    engine === 'cloud' ? cloud.error : !browserSupported && !cloudAvailable ? 'unsupported' : rec.error;
  const envError = rawErr && rawErr !== dismissedErr ? rawErr : null;
  useEffect(() => {
    if (!rawErr) setDismissedErr(null);
  }, [rawErr]);

  const summary = useMemo(() => computeSummary(state), [state]);
  const touched = useMemo(
    () => ({
      customers: feedback ? feedback.touched.customers : [],
      items: feedback ? feedback.touched.items : [],
      seq: feedback ? feedback.seq : 0,
    }),
    [feedback],
  );

  const closeEod = useCallback(() => setEodOpen(false), []);
  const closeWa = useCallback(() => setWaCustomer(null), []);
  const showToast = useCallback((text, tone = 'ok') => setToast({ text, tone, at: Date.now() }), []);
  const clearToast = useCallback(() => setToast(null), []);
  const openReport = useCallback(() => {
    tts.prime();
    setEodOpen(true);
  }, []);

  const panel = (id) => (tab === id ? 'block' : 'hidden lg:block');

  return (
    <div className="min-h-dvh pb-[calc(var(--dock-h)+env(safe-area-inset-bottom)+8px)] lg:pb-10">
      <a
        href="#cmd"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:bg-neel focus:px-3 focus:py-2 focus:text-ink"
      >
        Skip to command input
      </a>
      <Header
        lang={lang}
        onLang={setLang}
        muted={muted}
        onMute={setMuted}
        onReset={onReset}
        onReport={openReport}
        canInstall={canInstall}
        onInstall={promptInstall}
      />

      <main className="mx-auto max-w-[1440px] px-3 sm:px-5 lg:px-8">
        <VoiceBar
          lang={lang}
          mic={mic}
          interim={engine === 'browser' ? rec.interim : ''}
          lastHeard={lastHeard}
          onRun={handle}
          engine={engine}
          onEngine={setEngine}
          cloudAvailable={cloudAvailable}
          browserSupported={browserSupported}
        />

        {!online && (
          <div role="status" className="mt-3 flex items-start gap-3 border border-rule border-l-4 border-l-amber bg-surface px-3 py-2.5">
            <WifiOff size={20} strokeWidth={1.5} className="mt-0.5 shrink-0 text-amber" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-semibold">Offline — typing aur buttons chalte rahenge</p>
              <p className="text-[14px] text-muted">
                Khata isi phone mein save hai. Browser voice recognition ko internet chahiye ho sakta hai — tab tak likh ke chalaiye.
              </p>
            </div>
          </div>
        )}
        <Banners
          envError={envError}
          onDismissEnv={() => {
            setDismissedErr(rawErr);
            if (engine === 'cloud') cloud.clearError();
            else rec.clearError();
          }}
          pending={state.pending}
          customers={state.customers}
          onPick={onPick}
          onRun={handle}
        />
        <StatusPill feedback={feedback} />

        <div className="mt-5 border border-rule bg-ink lg:grid lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.12fr)]">
          <div id="panel-khata" role="tabpanel" aria-label="Khata" className={panel('khata')}>
            <LedgerColumn
              customers={state.customers}
              summary={summary}
              pending={state.pending}
              touched={touched}
              onPick={onPick}
              onRemind={setWaCustomer}
            />
          </div>
          <div id="panel-log" role="tabpanel" aria-label="Log" className={`${panel('log')} lg:double-rule-l lg:double-rule-r`}>
            <ActivityTape activity={state.activity} onUndo={onUndo} />
          </div>
          <div id="panel-stock" role="tabpanel" aria-label="Stock" className={panel('stock')}>
            <StockColumn items={state.items} touched={touched} onAdjust={onAdjust} />
          </div>
        </div>

        <footer className="mt-6 pb-4 text-[13px] leading-relaxed text-muted">
          Client-side SPA, demo-grade. No API keys required. Browser voice recognition (Chrome/Edge) uses the
          browser vendor&apos;s cloud speech service and needs internet; the parser, ledger, voice replies and storage
          run locally.
        </footer>
      </main>

      <MobileDock
        tab={tab}
        onTab={setTab}
        mic={mic}
        badges={{ stock: summary.reorder.length, khata: state.pending ? '!' : 0 }}
      />

      <EndOfDayModal
        open={eodOpen}
        onClose={closeEod}
        summary={summary}
        onPreview={(c) => {
          setEodOpen(false);
          setWaCustomer(c);
        }}
        onToast={showToast}
      />
      <WhatsAppPreviewModal customer={waCustomer} onClose={closeWa} onToast={showToast} />
      <Toast toast={toast} onDone={clearToast} />
    </div>
  );
}
