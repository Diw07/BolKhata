/**
 * speech.js — thin wrappers over the Web Speech API.
 *
 * Recognition: SpeechRecognition / webkitSpeechRecognition. In Chrome and Edge this sends audio to a
 * cloud service, so it needs internet; Firefox has no implementation. Only TTS (speechSynthesis) runs
 * locally on the device.
 *
 * TTS emits speaking start/end events so the recognition hook can pause while the app talks and
 * never parse its own voice. Results arriving within ECHO_GUARD_MS of TTS ending are dropped.
 */

export const ECHO_GUARD_MS = 350;

export function getRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export const recognitionSupported = () => !!getRecognitionCtor();

/** Human-readable reason for each recognition error banner. */
export const RECOGNITION_ERRORS = {
  unsupported: {
    title: 'Voice recognition is browser mein nahi hai',
    body: 'Chrome ya Edge (desktop/Android) use karein. Tab tak neeche typed command bar ya sample chips se chalaiye.',
  },
  'not-allowed': {
    title: 'Mic permission blocked',
    body: 'Address bar ke lock icon se microphone allow karein, phir mic dabayein. Tab tak typed command bar ya sample chips use karein.',
  },
  network: {
    title: 'Voice service tak nahi pahunch paaye (network)',
    body: 'Browser voice recognition ko internet chahiye. Connection check karein, ya typed command bar / sample chips use karein.',
  },
  'no-speech': {
    title: 'Kuch sunai nahi diya',
    body: 'Mic ke paas saaf boliye. Ya typed command bar / sample chips use karein.',
  },
  'audio-capture': {
    title: 'Microphone nahi mila',
    body: 'Mic connect hai? Doosra app mic use to nahi kar raha? Tab tak typed command bar ya sample chips use karein.',
  },
  'restart-loop': {
    title: 'Voice engine baar-baar ruk raha hai',
    body: 'Mic dobara dabayein. Problem rahe to typed command bar ya sample chips use karein.',
  },
  'cloud-failed': {
    title: 'Cloud transcription fail hua',
    body: 'Key/endpoint check karein, ya typed command bar / sample chips use karein.',
  },
};

/* ------------------------------------------------------------------ TTS */

const listeners = new Set();
let speaking = false;
let lastEnd = 0;
let voices = [];
let muted = false;
let primed = false;
let finishTimer = null;
let initDone = false;

const synth = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null);

function setSpeaking(v) {
  if (speaking === v) return;
  speaking = v;
  if (!v) lastEnd = Date.now();
  listeners.forEach((fn) => {
    try {
      fn(v);
    } catch {
      /* listener errors never break TTS */
    }
  });
}

function loadVoices() {
  const s = synth();
  if (!s) return;
  try {
    voices = s.getVoices() || [];
  } catch {
    voices = [];
  }
}

/** Prefer hi-IN, then en-IN, then any Hindi/English voice, then the default. */
export function pickVoice(list = voices) {
  const by = (fn) => list.find(fn);
  return (
    by((v) => v.lang === 'hi-IN') ||
    by((v) => /^hi/i.test(v.lang)) ||
    by((v) => v.lang === 'en-IN') ||
    by((v) => /en[-_]IN/i.test(v.lang)) ||
    by((v) => v.default) ||
    list[0] ||
    null
  );
}

export const tts = {
  supported: () => !!synth(),

  init() {
    const s = synth();
    if (!s || initDone) return;
    initDone = true;
    loadVoices();
    if (typeof s.addEventListener === 'function') s.addEventListener('voiceschanged', loadVoices);
    else s.onvoiceschanged = loadVoices;
  },

  /** iOS/Safari: the first speak() must happen inside a user gesture. Call from a click/keydown. */
  prime() {
    const s = synth();
    if (!s || primed) return;
    primed = true;
    try {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      s.speak(u);
    } catch {
      /* ignore */
    }
  },

  speak(text) {
    const s = synth();
    if (!s || muted || !text) return;
    loadVoices();
    try {
      s.cancel();
    } catch {
      /* ignore */
    }
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice();
    if (v) u.voice = v;
    u.lang = v ? v.lang : 'hi-IN';
    u.rate = 1;
    u.pitch = 1;
    const finish = () => {
      clearTimeout(finishTimer);
      setSpeaking(false);
    };
    u.onend = finish;
    u.onerror = finish;
    setSpeaking(true);
    clearTimeout(finishTimer);
    // Chrome sometimes never fires onend; never leave recognition paused forever.
    finishTimer = setTimeout(finish, 2000 + text.length * 95);
    try {
      s.speak(u);
    } catch {
      finish();
    }
  },

  cancel() {
    const s = synth();
    if (s) {
      try {
        s.cancel();
      } catch {
        /* ignore */
      }
    }
    clearTimeout(finishTimer);
    setSpeaking(false);
  },

  setMuted(m) {
    muted = !!m;
    if (muted) tts.cancel();
  },

  isMuted: () => muted,
  isSpeaking: () => speaking,
  /** True while speaking or just after — results in this window are treated as echo. */
  inEchoWindow: () => speaking || Date.now() - lastEnd < ECHO_GUARD_MS,

  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
