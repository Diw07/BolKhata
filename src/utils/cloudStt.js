/**
 * cloudStt.js — OPTIONAL cloud speech-to-text hook (OpenAI Whisper-compatible endpoint).
 *
 * Only active if VITE_OPENAI_API_KEY was set at build time. VITE_* variables are baked into the
 * public JS bundle, so this is demo-only: a real deployment must proxy through a backend that holds
 * the key. The transcript goes through exactly the same parser as browser speech and typed input.
 */

const env = (typeof import.meta !== 'undefined' && import.meta.env) || {};

export const CLOUD_KEY = String(env.VITE_OPENAI_API_KEY || '').trim();
export const STT_ENDPOINT = String(env.VITE_STT_ENDPOINT || 'https://api.openai.com/v1/audio/transcriptions').trim();
export const CLOUD_MISSING_MESSAGE = 'Optional cloud STT key not set — running local browser voice engine';
export const MAX_RECORD_MS = 15000;

export const hasCloudKey = () => CLOUD_KEY.length > 0 && CLOUD_KEY !== 'your_optional_key_here';

export const recorderSupported = () =>
  typeof window !== 'undefined' &&
  typeof window.MediaRecorder !== 'undefined' &&
  !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

function pickMime() {
  const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  for (const m of options) {
    try {
      if (window.MediaRecorder.isTypeSupported(m)) return m;
    } catch {
      /* ignore */
    }
  }
  return '';
}

/**
 * Start recording from the mic. Resolves to a controller whose stop() returns the audio Blob.
 * Recording stops automatically after MAX_RECORD_MS.
 * @returns {Promise<{ stop: () => Promise<Blob>, cancel: () => void }>}
 */
export async function startCloudRecording() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mimeType = pickMime();
  const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  const chunks = [];
  rec.ondataavailable = (e) => {
    if (e.data && e.data.size) chunks.push(e.data);
  };
  let resolveStop;
  const stopped = new Promise((res) => {
    resolveStop = res;
  });
  rec.onstop = () => {
    stream.getTracks().forEach((t) => t.stop());
    resolveStop(new Blob(chunks, { type: rec.mimeType || mimeType || 'audio/webm' }));
  };
  rec.start();
  const timer = setTimeout(() => {
    if (rec.state === 'recording') rec.stop();
  }, MAX_RECORD_MS);

  return {
    stop: () => {
      clearTimeout(timer);
      if (rec.state === 'recording') rec.stop();
      return stopped;
    },
    cancel: () => {
      clearTimeout(timer);
      if (rec.state === 'recording') rec.stop();
    },
  };
}

/**
 * POST audio to the Whisper endpoint and return the transcript text.
 * @param {Blob} blob
 * @param {'en-IN'|'hi-IN'} lang
 */
export async function transcribe(blob, lang) {
  if (!hasCloudKey()) throw new Error(CLOUD_MISSING_MESSAGE);
  const ext = /mp4/.test(blob.type) ? 'm4a' : /ogg/.test(blob.type) ? 'ogg' : 'webm';
  const form = new FormData();
  form.append('file', blob, `speech.${ext}`);
  form.append('model', 'whisper-1');
  form.append('language', lang === 'hi-IN' ? 'hi' : 'en');
  form.append(
    'prompt',
    'Kirana ledger: udhaar, jama, rupaye, kilo, packet, chini, atta, dal, tel, chai patti, namak, chawal, sabun, Ramesh Sharma, Ramesh Verma, Suresh Patel, Priya Nair, Imran Khan, Sunita Devi.',
  );
  const res = await fetch(STT_ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${CLOUD_KEY}` },
    body: form,
  });
  if (!res.ok) throw new Error(`Cloud STT failed: HTTP ${res.status}`);
  const data = await res.json();
  return String(data.text || '').trim();
}
