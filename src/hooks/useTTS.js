import { useCallback, useEffect, useState } from 'react';
import { tts } from '../utils/speech.js';
import { readPref, writePref } from '../state/storage.js';
import { PREF_MUTE_KEY } from '../config.js';

/** Text-to-speech with a persisted mute toggle and a live "speaking" flag. */
export function useTTS() {
  const [muted, setMutedState] = useState(() => !!readPref(PREF_MUTE_KEY, false));
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    tts.init();
    tts.setMuted(muted);
    return tts.subscribe(setSpeaking);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setMuted = useCallback((m) => {
    setMutedState(m);
    tts.setMuted(m);
    writePref(PREF_MUTE_KEY, m);
  }, []);

  const speak = useCallback((text) => {
    tts.prime();
    tts.speak(text);
  }, []);

  return { supported: tts.supported(), muted, setMuted, speaking, speak };
}
