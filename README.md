# BolKhata · बोलखाता

**A voice-first udhaar (customer credit) and stock ledger for Indian kirana stores.**
The shopkeeper says *"Ramesh Sharma ke naam pe 340 rupaye udhaar likh do, aur 2 kilo chini kam ho gayi hai"*. BolKhata adds ₹340 to Ramesh Sharma's khata, takes 2 kg off the sugar stock, and confirms out loud in Hinglish.

> **What this is:** a client-side SPA, demo-grade, built for a hackathon.
> It is **not** full-stack or production-ready. There is no backend and no database, and data lives in the browser's `localStorage`.

---

## Quick start

```bash
# Docker: no .env, no database, no API keys needed
docker compose up --build
# → http://localhost:3000
```

```bash
# Local dev (Node 20+)
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest: parser + ledger acceptance tests
npm run build      # static build in dist/
```

Use **Chrome or Edge** for voice. Every browser can use the typed command bar and the sample chips.

---

## Honest limitations

| Area | Reality |
|---|---|
| **Voice recognition** | Uses the browser's Web Speech API. In Chrome and Edge, **audio is sent to the browser vendor's cloud speech service**, so it **needs internet**. **Firefox has no support.** It is *not* "100% offline". |
| What runs locally | The Hinglish/Devanagari parser, the ledger and undo logic, text-to-speech replies (`speechSynthesis`), and persistence (`localStorage`). |
| "No API keys required" | True. The optional Whisper hook below is off by default. |
| Storage | `localStorage` only (key `bolkhata:v1`): one browser, one device, no sync, no backup. Clearing site data wipes it. **Reset Demo Data** restores the seed. |
| Microphone | Needs a secure context: `localhost` or HTTPS. Opening the app over a LAN IP on plain http will block the mic. |
| Phone numbers | Fake demo numbers (+91 90000 00001–00006). |

### Optional cloud STT (demo-only)

`src/utils/cloudStt.js` can record with `MediaRecorder` and post to a Whisper-compatible endpoint. The transcript then goes through **the same parser** as browser speech and typed input.

```bash
cp .env.example .env          # then put a throwaway key in VITE_OPENAI_API_KEY
docker compose up --build     # compose passes it as a build arg (empty by default)
```

> ⚠️ **Every `VITE_*` variable is baked into the public JavaScript bundle.** Anyone who opens the page can read the key. Use a throwaway demo key only. A real deployment needs a **backend proxy** that keeps the key on the server.

Without a key, the UI shows: `Optional cloud STT key not set — running local browser voice engine`.

---

## Verify against the seed data (for judges)

Seed: **₹4,500 total pending** (Ramesh Sharma 1,250 · Ramesh Verma 480 · Suresh Patel 850 · Priya Nair 320 · Imran Khan 1,600 · Sunita Devi 0) and **₹500 collected today** (seeded: Imran jama ₹300 + Priya jama ₹200). Low stock at the start: Sugar 4/5 kg, Toor Dal 3/5 kg, Bath Soap 5/8 pkt.

Run the commands from a fresh **Reset Demo**, in this order. Every one is also a one-click chip.

| # | Say / type | Expected outcome |
|---|---|---|
| 1 | `Ramesh Sharma ke naam pe 340 rupaye udhaar likh do, aur 2 kilo chini kam ho gayi hai` | Ramesh Sharma **₹1,250 → ₹1,590**; Sugar **4 → 2 kg**. One log entry with stamps `+UDHAAR` and `−STOCK`. Speaks *"Ramesh Sharma: 340 rupaye udhaar likh diya, chini 2 kilo kam."* |
| 2 | `340 nahi 430 tha` | The last entry is corrected: Ramesh Sharma **₹1,590 → ₹1,680**. A `SUDHAAR` stamp appears. |
| 3 | `Pichli entry cancel karo` | The correction is undone: back to **₹1,590**. |
| 4 | `Undo karo` | Entry 1 is undone **as a group**: Ramesh **₹1,250**, Sugar **4 kg**. |
| 5 | `Suresh ne 500 rupaye jama kar diye` | Suresh Patel **₹850 → ₹350**. Speaks *"Suresh Patel: 500 rupaye jama ho gaye."* |
| 6 | `3 packet chai patti bik gayi` | Tea Leaves **6 → 3 pkt** (now LOW). |
| 7 | `10 kilo atta stock mein add karo` | Wheat Flour **18 → 28 kg**. |
| 8 | `Ramesh ke naam pe 200 rupaye udhaar likh do` | Nothing is written yet. Both Ramesh cards get an amber outline and the app asks *"Do Ramesh hain — Sharma ya Verma? Naam bolein ya tap karein."* |
| 9 | `Sharma` (or tap the card) | Ramesh Sharma **₹1,250 → ₹1,450**. |
| 10 | `Aaj ka total udhaar aur kal kya mangwana hai batao` | The End-of-Day modal opens and the app speaks the totals. The reorder list includes **Sugar, Toor Dal, Bath Soap** (plus Tea Leaves after step 6). |
| 11 | `Bhaiya dhaniya dena` | Status: `Ignored background chatter — no ledger action detected`. **No data changes.** |
| 12 | `इमरान ने ३०० रुपये जमा कर दिए` (Devanagari) | Imran Khan **₹1,600 → ₹1,300**. |

More flows to try:

- `Priya ne 1000 rupaye jama kar diye` → only **₹320** is applied (capped at the pending balance), and the app warns about the excess.
- `10 kilo chini bik gayi` → stock is clamped at **0**, and the app says *"Stock khatam ho gaya"*.
- `Suresh Patel 200 rupaye` → it asks **"Udhaar ya jama?"**. Answering `jama` completes the entry.
- `Priya ka udhaar likh do` → it asks **"Kitne rupaye?"**. Answering `150` completes the entry.
- `Ramesh ke naam pe 200…` followed by `cancel karo` → the question is cleared and **no ledger entry is undone**.
- `Mohan ko 100 rupaye udhaar likh do` → `Naam nahi mila: mohan`, and nothing changes.

---

## Intent lexicon

Matching runs after normalization. Devanagari words are mapped to these romanized forms first. Intents are checked **in this priority order**:

| Intent | Effect | Keywords |
|---|---|---|
| **SUMMARY** | Opens the End-of-Day modal and speaks a summary | aaj ka total, total udhaar, kul udhaar, kal kya mangwana, kya mangwana, mangwana hai, mangwaya, summary, hisaab, report |
| **UNDO** | Reverts the latest group | undo, pichli entry cancel, cancel karo, cancel kar do, wapas karo, wapas lo |
| **CORRECTION** | Fixes the last entry | the pattern `X nahi Y tha` (also thi/the/hai) |
| **STOCK_OUT** | Reduces stock | kam ho gaya/gayi, kam hua, bik gaya/gayi, bika, nikla, becha, sold, khatam hua (needs a quantity) |
| **STOCK_IN** | Adds stock | add karo, stock mein add, mangwa liya, received, jod do; weaker: aaya, aa gaya, add, jod |
| **UDHAAR** | Adds to the customer's balance | udhaar, udhar, उधार, likh do, khata mein likho, chadha do, baki likho |
| **JAMA** | Records a payment received | jama, जमा, chuka diye, wapas diye, paid; weaker: de diye, diye, diya |

- `mangwana` / `mangwaya` is a **reorder question**, never a stock add. `mangwa liya` is STOCK_IN.
- If a clause contains both, a core JAMA word beats UDHAAR words. For example, "udhaar wapas diye" counts as a payment.
- **Numbers** supported:
  - digits, and the full irregular Hindi 0–99 table in roman and Devanagari spellings
  - sau, hazaar and lakh (`teen sau chalis` = 340, `do hazaar paanch sau` = 2500)
  - aadha, paav, dedh, dhai, sawa X, saadhe X and paune X
- **Units:** kg/kilo, gram/gm (converted to kg), L/litre, ml (converted to L), packet/pkt, and rs/rupaye/₹.
- `do` in "likh do" is **not** read as the number 2. Ambiguous number words only count before a unit or a multiplier.
- **Clause split:** the text splits on aur / and / , / phir **only when both sides carry their own intent or quantity+unit**. So "Ramesh aur Suresh ko…" stays as one clause.
- **Noise rule:** text is ignored only when there is no intent keyword and no recognized customer or item with a number. Ignored text never mutates data.

---

## Architecture

```
 ┌────────────┐  ┌──────────────┐  ┌───────────┐
 │ Web Speech │  │ Typed input  │  │ Sample    │   (optional) MediaRecorder → Whisper
 │ en-IN/hi-IN│  │ command bar  │  │ chips     │──────────────────────┐
 └─────┬──────┘  └──────┬───────┘  └─────┬─────┘                      │
       └─────────────── text ────────────┴────────────────────────────┘
                              │
                              ▼
        utils/voiceParser.js   normalize → numbers → clauses → intent → entities
        (pure, deterministic,  uses numberWords.js · devanagari.js · matcher.js)
                              │  ParseResult {actions, pending, unknowns, …}
                              ▼
        state/commands.js      plan: clamp, build ONE group per utterance,
        (pure)                 exact inverse for undo, speech text, status pills
                              │  reducer actions
                              ▼
        state/reducer.js  ──▶  StoreContext ──▶ localStorage (bolkhata:v1)
                              │
                 ┌────────────┴────────────┐
                 ▼                         ▼
            React UI                 TTS (speechSynthesis, hi-IN → en-IN → default)
                                     recognition is paused while TTS speaks
```

- **Undo:** each entry stores the delta that was actually applied, after clamping. Undo applies the exact inverse.
  - A multi-intent utterance is **one group**, and undoing it reverts every part together.
  - Undo depth is unlimited.
  - Seeded entries can be seen but not undone.
- **Disambiguation:** when an action is ambiguous, it is held as `pending` in state, and the next utterance or card tap completes it.
  - In a multi-intent utterance, the unambiguous parts apply right away. Only the ambiguous part is held.
- **Speech loop:**
  - Recognition runs in continuous mode and restarts automatically on `onend` while listening is ON, with a guard against restart loops.
  - Hold Space to talk when no input has focus.
  - Recognition is aborted while TTS speaks, and any result within 350 ms after TTS ends is dropped. This stops the app from transcribing its own voice.

```
src/
  main.jsx  App.jsx  index.css  config.js
  data/seed.js
  state/   reducer.js  commands.js  storage.js  StoreContext.jsx
  utils/   voiceParser.js  voiceParser.test.js  numberWords.js  devanagari.js
           matcher.js  speech.js  cloudStt.js  format.js
  hooks/   useSpeechRecognition.js  useCloudStt.js  useTTS.js  usePushToTalk.js  useMediaQuery.js
  components/  Header  VoiceBar  MicSeal  SampleChips  Banners  StatusPill
               LedgerColumn  CustomerRow  ActivityTape  Stamp  StockColumn  TickBar
               MobileDock  Modal  EndOfDayModal  WhatsAppPreviewModal  Toast
```

---

## Design rationale: "Bahi-khata at night"

The design is a traditional red-bound ledger book, reworked as a calm, dark, high-contrast tool for the shop counter. It is meant to feel like an object, not a SaaS template.

- **Ledger motifs:**
  - The customer column has ruled 44 px lines, a thin sindoor margin line, and a double vertical rule before the balance column.
  - The activity log is a **thermal receipt tape**, with a torn edge, mono type, dashed separators and the spoken phrase in quotes.
  - Intent tags are bordered **rubber stamps**, rotated 1–2°.
  - Stock levels are drawn as **ruler ticks** with a red minimum marker and a `LOW STOCK` stamp.
  - The mic is a **neel seal** whose ring ticks pulse while it listens.
- **Palette** (WCAG AA for all text):

  | Role | Colour |
  |---|---|
  | Background (ink) | `#14110F` |
  | Raised surface | `#1B1714` |
  | Hairline rules | `#2E2823` |
  | Text (paper-cream) | `#EDE6D8` |
  | Muted text | `#9A9083` |
  | Primary actions and mic (neel) | `#8E9CF5` |
  | Udhaar and low stock (sindoor) | `#D9482B` |
  | Small sindoor text | `#E8603F` |
  | Jama (tulsi) | `#7FAF86` |
  | Disambiguation only (amber) | `#F2B84B` |

  There is no purple, no glassmorphism, no glow and no soft shadow. Edges are hard 2 px offsets, and the corner radius never exceeds 4 px.
- **Type** (self-hosted with `@fontsource`, so nothing loads from Google Fonts and the app looks right offline and in Docker):
  - **Fraunces** for headings and the big serif totals
  - **Hanken Grotesk** for body text
  - **JetBrains Mono** for rupees, quantities and timestamps (tabular, right-aligned)
  - **Noto Sans Devanagari** for Hindi
  - Labels are bilingual throughout ("Udhaar Khata / उधार खाता").
- **Mobile-first:** there is a sticky bottom dock with the mic and Khata / Log / Stock tabs. At 1024 px and wider, the layout switches to an asymmetric three-column ledger.
- **Accessibility:**
  - Status and banners use `aria-live="polite"`.
  - Focus rings are visible.
  - Disambiguation can be completed from the keyboard.
  - Tap targets are at least 44 px.
  - `prefers-reduced-motion` replaces pulses with a static ring and a text state.

---

## End-of-day, WhatsApp and reorder

- The **End-of-Day modal** shows:
  - total pending udhaar
  - money collected today (seeded entries included)
  - udhaar given today
  - low-stock reorder suggestions, where need = `ceil(min − stock) + ceil(min × 0.5)`
- **WhatsApp reminders:**
  - Each customer gets a **separate** `wa.me/919000000001?text=…` link, built with `encodeURIComponent`. Links are never opened in bulk, because popup blockers would stop them.
  - The preview shows a polite Hindi line, then an English line.
  - The shop name is set in one constant, `SHOP_NAME`, in `src/config.js`.
- **Copy Distributor Reorder List** uses `navigator.clipboard`, falls back to `textarea` + `execCommand`, and shows a toast for success or failure.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| **Mic blocked** | Click the lock icon in the address bar, set Microphone to **Allow**, and reload. The app uses `localhost` or HTTPS. A plain-http LAN IP is not a secure context, so the browser will block the mic. |
| **"Network" banner** | Chrome/Edge speech recognition needs internet. Use the typed command bar or the chips until the connection is back. |
| **"Kuch sunai nahi diya" (no-speech)** | Speak closer to the mic. Chrome stops after silence, and BolKhata restarts listening automatically. |
| **No sound** | Check the mute toggle (speaker icon) and your system volume. Some browsers have no hi-IN voice; BolKhata then falls back to en-IN or the default voice. On iOS, tap anything once so audio is unlocked. |
| **Firefox** | No Web Speech recognition. Typing and chips work fully. Optionally, build with a demo Whisper key. |
| **Hindi mode** | Switch the header toggle to **हि** (hi-IN). Recognition then returns Devanagari, which the parser understands. |
| **Stale data** | Click **Reset Demo** twice (it asks to confirm). |
| **Port 3000 busy** | Change the left side of `3000:80` in `docker-compose.yml`. |
