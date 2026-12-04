import { useCallback, useEffect, useRef, useState } from 'react';
import { hasCloudKey, recorderSupported, startCloudRecording, transcribe } from '../utils/cloudStt.js';
import { tts } from '../utils/speech.js';

/**
 * Optional cloud STT (tap to start, tap to stop, max 15 s). Inactive unless a key was built in.
 * @param {{ lang:'en-IN'|'hi-IN', onFinal:(text:string)=>void }} opts
 */
export function useCloudStt({ lang, onFinal }) {
  const available = hasCloudKey() && recorderSupported();
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const ctrlRef = useRef(null);
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  const stop = useCallback(async () => {
    const ctrl = ctrlRef.current;
    if (!ctrl) return;
    ctrlRef.current = null;
    setRecording(false);
    setBusy(true);
    try {
      const blob = await ctrl.stop();
      const text = await transcribe(blob, lang);
      if (text) onFinalRef.current?.(text);
    } catch {
      setError('cloud-failed');
    } finally {
      setBusy(false);
    }
  }, [lang]);

  const start = useCallback(async () => {
    if (!available || ctrlRef.current) return;
    tts.prime();
    tts.cancel();
    setError(null);
    try {
      ctrlRef.current = await startCloudRecording();
      setRecording(true);
    } catch (e) {
      setError(e && e.name === 'NotAllowedError' ? 'not-allowed' : 'audio-capture');
    }
  }, [available]);

  const toggle = useCallback(() => (ctrlRef.current ? stop() : start()), [start, stop]);

  useEffect(
    () => () => {
      if (ctrlRef.current) ctrlRef.current.cancel();
    },
    [],
  );

  return { available, recording, busy, error, start, stop, toggle, clearError: () => setError(null) };
}
