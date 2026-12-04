import { useCallback, useEffect, useRef, useState } from 'react';
import { getRecognitionCtor, recognitionSupported, tts, ECHO_GUARD_MS } from '../utils/speech.js';

/**
 * Hands-free browser speech recognition.
 *  - continuous mode; Chrome ends sessions after silence, so onend auto-restarts while listening is ON
 *  - pauses (abort) while TTS speaks and resumes after, so the app never parses its own voice
 *  - push-to-talk sessions (Spacebar) via pttStart/pttEnd
 *  - errors surface as codes: not-allowed | network | no-speech | audio-capture | restart-loop
 *
 * @param {{ lang:'en-IN'|'hi-IN', onFinal:(text:string)=>void }} opts
 */
export function useSpeechRecognition({ lang, onFinal }) {
  const supported = recognitionSupported();
  const [listening, setListening] = useState(false); // user intent (hands-free ON)
  const [active, setActive] = useState(false); // engine currently capturing
  const [ptt, setPtt] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState(null);

  const recRef = useRef(null);
  const wantRef = useRef(false);
  const modeRef = useRef('handsfree');
  const pausedRef = useRef(false);
  const langRef = useRef(lang);
  const onFinalRef = useRef(onFinal);
  const restartsRef = useRef([]);
  const pttStopTimer = useRef(null);

  onFinalRef.current = onFinal;

  const startEngine = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor || recRef.current) return;
    const rec = new Ctor();
    rec.lang = langRef.current;
    rec.continuous = modeRef.current === 'handsfree';
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onstart = () => setActive(true);
    rec.onresult = (e) => {
      if (tts.inEchoWindow()) {
        setInterim('');
        return;
      }
      let interimText = '';
      const finals = [];
      for (let i = e.resultIndex; i < e.results.length; i += 1) {
        const r = e.results[i];
        const t = r[0] ? r[0].transcript : '';
        if (r.isFinal) finals.push(t);
        else interimText += t;
      }
      setInterim(interimText);
      if (interimText || finals.length) setError((cur) => (cur === 'no-speech' ? null : cur));
      finals.forEach((t) => {
        const clean = t.trim();
        if (clean) onFinalRef.current?.(clean);
      });
    };
    rec.onerror = (e) => {
      const code = e.error;
      if (code === 'aborted') return;
      if (code === 'no-speech') {
        setError('no-speech');
        return;
      }
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        wantRef.current = false;
        setListening(false);
        setError('not-allowed');
      } else if (code === 'network') {
        wantRef.current = false;
        setListening(false);
        setError('network');
      } else if (code === 'audio-capture') {
        wantRef.current = false;
        setListening(false);
        setError('audio-capture');
      } else {
        setError(code || 'unknown');
        return;
      }
      // fatal: don't rely on the browser firing onend — close the session ourselves
      try {
        rec.abort();
      } catch {
        /* ignore */
      }
    };
    rec.onend = () => {
      if (recRef.current !== rec) return; // stale instance
      recRef.current = null;
      setActive(false);
      setInterim('');
      if (modeRef.current === 'ptt') {
        modeRef.current = 'handsfree';
        setPtt(false);
        return;
      }
      if (wantRef.current && !pausedRef.current) {
        const now = Date.now();
        restartsRef.current = restartsRef.current.filter((t) => now - t < 5000);
        restartsRef.current.push(now);
        if (restartsRef.current.length > 8) {
          wantRef.current = false;
          setListening(false);
          setError('restart-loop');
          return;
        }
        setTimeout(() => {
          if (wantRef.current && !pausedRef.current && !recRef.current) startEngine();
        }, 250);
      }
    };

    recRef.current = rec;
    try {
      rec.start();
    } catch {
      recRef.current = null;
    }
  }, []);

  const stopEngine = useCallback((abort = false) => {
    const rec = recRef.current;
    if (!rec) return;
    try {
      if (abort) rec.abort();
      else rec.stop();
    } catch {
      /* ignore */
    }
  }, []);

  const start = useCallback(() => {
    if (!supported) {
      setError('unsupported');
      return;
    }
    tts.prime();
    setError(null);
    restartsRef.current = [];
    modeRef.current = 'handsfree';
    wantRef.current = true;
    setListening(true);
    if (tts.isSpeaking()) pausedRef.current = true;
    else startEngine();
  }, [supported, startEngine]);

  const stop = useCallback(() => {
    wantRef.current = false;
    setListening(false);
    stopEngine(false);
  }, [stopEngine]);

  const toggle = useCallback(() => {
    if (wantRef.current) stop();
    else start();
  }, [start, stop]);

  /** Spacebar push-to-talk: one non-continuous session while the key is held. */
  const pttStart = useCallback(() => {
    if (!supported || wantRef.current || recRef.current) return;
    tts.prime();
    tts.cancel();
    clearTimeout(pttStopTimer.current);
    setError(null);
    modeRef.current = 'ptt';
    setPtt(true);
    startEngine();
  }, [supported, startEngine]);

  const pttEnd = useCallback(() => {
    if (modeRef.current !== 'ptt') return;
    clearTimeout(pttStopTimer.current);
    // small grace period so the tail of the sentence is captured
    pttStopTimer.current = setTimeout(() => stopEngine(false), 400);
  }, [stopEngine]);

  // Pause while TTS speaks; resume afterwards.
  useEffect(
    () =>
      tts.subscribe((isSpeaking) => {
        if (isSpeaking) {
          pausedRef.current = true;
          if (recRef.current && modeRef.current === 'handsfree') stopEngine(true);
        } else {
          setTimeout(() => {
            pausedRef.current = false;
            if (wantRef.current && modeRef.current === 'handsfree' && !recRef.current) startEngine();
          }, ECHO_GUARD_MS);
        }
      }),
    [startEngine, stopEngine],
  );

  // Language switch: restart the running session with the new language.
  useEffect(() => {
    langRef.current = lang;
    if (recRef.current) stopEngine(true);
  }, [lang, stopEngine]);

  // Cleanup on unmount.
  useEffect(
    () => () => {
      wantRef.current = false;
      clearTimeout(pttStopTimer.current);
      if (recRef.current) {
        try {
          recRef.current.abort();
        } catch {
          /* ignore */
        }
      }
    },
    [],
  );

  const clearError = useCallback(() => setError(null), []);

  return { supported, listening, active, ptt, interim, error, start, stop, toggle, pttStart, pttEnd, clearError };
}
