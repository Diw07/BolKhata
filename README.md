# BolKhata (बोलखाता)

BolKhata is a voice-first ledger for small Indian grocery (kirana) stores. It keeps track of customer credit (udhaar), payments (jama) and stock, and it is operated by speaking in Hindi, Hinglish or English.

For example, the shopkeeper says:

> Ramesh Sharma ke naam pe 340 rupaye udhaar likh do, aur 2 kilo chini kam ho gayi hai

BolKhata adds ₹340 to Ramesh Sharma's account, reduces sugar stock by 2 kg, and reads the result back aloud.

This repository is a hackathon prototype. It is a client-side single-page app with no backend or database; all data is stored in the browser's `localStorage`.

## Contents

- [Features](#features)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Demo walkthrough](#demo-walkthrough)
- [Supported commands](#supported-commands)
- [How it works](#how-it-works)
- [Project structure](#project-structure)
- [Testing](#testing)
- [Known limitations](#known-limitations)
- [Troubleshooting](#troubleshooting)

## Features

**Ledger**
- Record udhaar, jama, stock sales and stock arrivals by voice, typing, or one-click sample commands.
- Several actions in one sentence are saved together as a single entry.
- Undo any entry, or say "340 nahi 430 tha" to correct the last amount.
- When a name is ambiguous ("Ramesh" matches two customers), the app asks which one before writing anything.
- Background chatter that contains no ledger action is ignored.

**Pricing and stock**
- Each item has a rate. "Suresh ko 2 kilo chini udhaar" is charged at 2 × ₹44 = ₹88 and reduces stock in the same step.
- Rates can be changed by voice ("chini ka rate 46 kar do").
- Items below their minimum level are flagged and appear in a reorder list that can be copied for the distributor.

**Customers**
- Add customers and items by voice ("Naya customer Mohan Gupta jodo").
- Ask questions without changing data: "Ramesh ka kitna baaki hai?", "Chini kitni bachi?", "Sabse zyada udhaar kiska hai?".
- Credit outstanding for 15 days or more is marked as overdue and listed in the end-of-day report.

**Reminders and payments**
- Bilingual (Hindi and English) WhatsApp payment reminders, one link per customer.
- Each reminder includes the shop's UPI ID, and the preview shows a UPI QR code and a payment link for the exact amount due.

**App**
- Installable as a Progressive Web App. After the first visit it opens without an internet connection, and typed commands keep working.
- Hindi recognition mode returns Devanagari, which the parser understands directly.

## Getting started

### With Docker (recommended)

```bash
docker compose up --build
```

Open http://localhost:3000. No `.env` file, database or API key is needed.

### Local development

Requires Node.js 20 or later.

```bash
npm install
npm run dev       # development server on http://localhost:5173
npm test          # unit and acceptance tests (Vitest)
npm run build     # production build in dist/
npm run preview   # serve the production build on http://localhost:4173
```

### Browser support

| Browser | Voice input | Typing, chips, everything else |
|---|---|---|
| Chrome, Edge (desktop and Android) | Yes | Yes |
| Safari | Partial (varies by version) | Yes |
| Firefox | No | Yes |

The microphone only works on `localhost` or over HTTPS. Opening the app on a LAN IP address over plain HTTP will block it.

## Configuration

Shop settings live in `src/config.js`:

| Constant | Default | Purpose |
|---|---|---|
| `SHOP_NAME`, `SHOP_NAME_HI` | Sharma Kirana Store | Shown in reminders and the reorder list |
| `SHOP_UPI_ID` | `sharma.kirana@demo` | UPI ID used in reminders and QR codes (placeholder, not a real account) |
| `OVERDUE_DAYS` | `15` | Days after which outstanding credit is marked overdue |
| `REORDER_BUFFER_RATIO` | `0.5` | Extra stock added to reorder suggestions, as a fraction of the minimum |

Seed customers, items and prices are in `src/data/seed.js`. All seed phone numbers are fictitious (+91 90000 00001 to 00006).

### Optional cloud speech-to-text

`src/utils/cloudStt.js` can record audio with `MediaRecorder` and send it to a Whisper-compatible transcription endpoint. The transcript goes through the same parser as browser speech and typed input. This is off by default.

```bash
cp .env.example .env    # add a demo key to VITE_OPENAI_API_KEY
docker compose up --build
```

> **Warning:** Vite embeds every `VITE_*` variable in the public JavaScript bundle, so anyone who opens the app can read the key. Only use a disposable demo key. A real deployment needs a backend proxy that keeps the key on the server.

When no key is set, the app shows:
`Optional cloud STT key not set — running local browser voice engine`

## Demo walkthrough

The app starts with seed data:

- Total outstanding: ₹4,500
  - Ramesh Sharma 1,250
  - Ramesh Verma 480
  - Suresh Patel 850
  - Priya Nair 320
  - Imran Khan 1,600
  - Sunita Devi 0
- Collected today: ₹500
- Low stock: sugar, toor dal, bath soap

Seed dates are relative to the current day, so Imran Khan (28 days) and Ramesh Sharma (19 days) always appear as overdue.

Click **Reset Demo** before each table, then run the commands in order. Each command is also available as a sample chip.

### Core flows

| # | Command | Expected result |
|---|---|---|
| 1 | `Ramesh Sharma ke naam pe 340 rupaye udhaar likh do, aur 2 kilo chini kam ho gayi hai` | Ramesh Sharma ₹1,250 to ₹1,590; sugar 4 to 2 kg; one log entry tagged Udhaar and Stock |
| 2 | `340 nahi 430 tha` | Last entry corrected; Ramesh Sharma ₹1,680 |
| 3 | `Pichli entry cancel karo` | Correction undone; back to ₹1,590 |
| 4 | `Undo karo` | Entry 1 undone as a whole; ₹1,250 and 4 kg |
| 5 | `Suresh ne 500 rupaye jama kar diye` | Suresh Patel ₹850 to ₹350 |
| 6 | `3 packet chai patti bik gayi` | Tea leaves 6 to 3 packets (now low) |
| 7 | `10 kilo atta stock mein add karo` | Wheat flour 18 to 28 kg |
| 8 | `Ramesh ke naam pe 200 rupaye udhaar likh do` | Nothing saved yet; app asks "Sharma ya Verma?" and highlights both |
| 9 | `Sharma` (or tap the row) | Ramesh Sharma ₹1,250 to ₹1,450 |
| 10 | `Aaj ka total udhaar aur kal kya mangwana hai batao` | End-of-day report opens and totals are read aloud |
| 11 | `Bhaiya dhaniya dena` | Ignored; no data changes |
| 12 | `इमरान ने ३०० रुपये जमा कर दिए` | Imran Khan ₹1,600 to ₹1,300 |

### Pricing, questions, customers and offline use

| # | Command | Expected result |
|---|---|---|
| 13 | `Suresh ko 2 kilo chini udhaar likh do` | Priced at 2 × ₹44 = ₹88; Suresh Patel ₹850 to ₹938; sugar 4 to 2 kg |
| 14 | `Imran ka kitna baaki hai?` | Spoken answer: ₹1,600 outstanding; the status line adds "28 din se"; nothing saved |
| 15 | `Chini kitni bachi?` | "Chini 2 kilo bachi hai. Minimum 5 hai, mangwana padega." |
| 16 | `Chini ka rate 46 kar do` | Sugar rate ₹44 to ₹46/kg; undo restores ₹44 |
| 17 | `Naya customer Mohan Gupta jodo`, then `Mohan ko 1 kilo atta udhaar` | New account at ₹0, then ₹40; flour 18 to 17 kg |
| 18 | `Purane baaki batao` | Lists Imran Khan (28 days) and Ramesh Sharma (19 days) |
| 19 | WhatsApp icon on a customer row | Reminder with UPI ID, QR code and "Pay via UPI" link for the balance |
| 20 | Install the app (header button or browser menu), go offline and reopen | App loads, shows an offline notice, and typed commands still work |

### Edge cases

| Command | Behaviour |
|---|---|
| `Priya ne 1000 rupaye jama kar diye` | Only ₹320 (the balance) is applied, with a warning |
| `10 kilo chini bik gayi` | Stock stops at 0 |
| `Suresh Patel 200 rupaye` | Asks "Udhaar ya jama?"; answer `jama` |
| `Priya ka udhaar likh do` | Asks for the amount; answer `150` |
| `cancel karo` while a question is open | Clears the question without undoing any entry |
| `Priya 2 kilo atta 90 rupaye udhaar` | A spoken amount overrides the price list (₹90) |
| `naya grahak Ramesh Sharma jodo` | Refused: the customer already exists |

## Supported commands

Input is normalised first: Devanagari words are mapped to roman spellings and number words are converted to digits. Intents are then checked in this order.

| Intent | Example keywords |
|---|---|
| Add customer / item | naya + customer, grahak, khata / item, saman |
| Question (read-only) | kitna, kitni, kya, batao, baaki; sabse zyada; purane baaki |
| Set price | rate, daam, bhav, keemat + a number |
| Summary | aaj ka total, total udhaar, kya mangwana, hisaab, report |
| Undo | undo, pichli entry cancel, cancel karo, wapas lo |
| Correction | `X nahi Y tha` |
| Stock out | bik gaya, kam ho gaya, becha, sold |
| Stock in | add karo, stock mein add, mangwa liya, aa gaya |
| Udhaar | udhaar, udhar, likh do, khata mein likho, chadha do |
| Jama | jama, chuka diye, wapas diye, paid |

Notes:
- **Numbers:** digits, all Hindi numbers from 0 to 99, *sau / hazaar / lakh* ("teen sau chalis" = 340), and fractions such as *aadha*, *dedh*, *dhai*, *sawa* and *saadhe*.
- **Units:** kg, gram, litre, ml, packet and rupees. Grams and ml are converted.
- **"do":** the *do* in "likh do" is not read as the number 2.
- **Splitting sentences:** a sentence is split on *aur*, *and*, *phir* or a comma only when both halves contain an action. So "Ramesh aur Suresh ko..." stays one command.
- **Udhaar for goods:** if a customer is given goods with *di* or *diya* ("Suresh ko 1 kilo dal di"), it is recorded as udhaar, not jama.
- **Questions vs commands:** a question that contains a number is treated as a command.

## How it works

```
 Speech (Web Speech API)   Typed input   Sample chips   [optional cloud STT]
            \                   |              /              /
             +------------------+-------------+--------------+
                                |
                     voiceParser.js   text -> actions
                                |
                     commands.js      actions -> one ledger entry
                                |     (validation, spoken reply)
                     reducer.js       apply entry -> new state
                                |
              React UI   +   localStorage   +   speech synthesis
```

- **Parser** (`src/utils/voiceParser.js`): pure and deterministic. It uses fuzzy matching for customer and item names, so common speech-recognition misspellings still match.
- **Ledger entries:** each entry records the exact change it applied, including previous rates, notes and overdue dates. Undo applies the exact inverse, so it is always reliable and has no depth limit. Seed entries are read-only.
- **Ambiguity:** an incomplete or ambiguous command is held as a pending question until the next phrase or a tap completes it. Questions asked in the meantime do not cancel it.
- **Speech loop:** recognition restarts automatically while listening is on and pauses while the app speaks, so the app does not transcribe its own replies. Hold Space to talk when no input has focus.
- **Offline:** a service worker caches the app shell and build assets. It is registered only in production builds.

## Project structure

```
src/
  App.jsx, main.jsx, config.js, pwa.js
  data/        seed.js
  state/       reducer.js, commands.js, storage.js, StoreContext.jsx
  utils/       voiceParser.js, numberWords.js, devanagari.js, matcher.js,
               format.js, speech.js, cloudStt.js, *.test.js
  hooks/       useSpeechRecognition, useCloudStt, useTTS, usePushToTalk, useMediaQuery
  components/  Header, VoiceBar, LedgerColumn, CustomerRow, ActivityTape,
               StockColumn, EndOfDayModal, WhatsAppPreviewModal, UpiQr, ...
public/        manifest.webmanifest, sw.js, favicon.svg, icons/
Dockerfile     two-stage build: Node 20 builds, nginx 1.27 serves
nginx.conf     caching, security headers, SPA fallback
```

**Stack:** React 18, Vite 5, Tailwind CSS 3, lucide-react, qrcode-generator, Vitest.

**Fonts:** self-hosted through `@fontsource`, so the app needs no external requests to render.

## Testing

```bash
npm test
```

There are 81 tests covering:

- number parsing, Devanagari input and fuzzy matching
- every row of the demo walkthrough above
- undo, correction and ambiguity handling
- pricing, questions, adding customers and items, and overdue tracking

## Known limitations

- **Voice needs internet.** In Chrome and Edge, the Web Speech API sends audio to the browser vendor's speech service. Parsing, the ledger, spoken replies and storage all run locally, but recognition itself does not work offline.
- **Single device.** Data lives in one browser's `localStorage`, with no sync or backup. Clearing site data erases it.
- **No payment verification.** BolKhata creates UPI links and QR codes, but it cannot see incoming payments. Record payments with a "jama" command. Whether a `upi://` link is clickable inside WhatsApp depends on the phone, so the UPI ID is also written in the message text.
- **No phone numbers for new customers.** Customers added by voice have no phone number, so WhatsApp asks you to choose the contact.
- **Demo data only.** Phone numbers and the UPI ID are placeholders.
- **Cloud STT key is public.** The optional key is embedded in the client bundle (see [Configuration](#configuration)).

## Troubleshooting

| Problem | Solution |
|---|---|
| Microphone blocked | Allow microphone access from the address-bar lock icon and reload. Use `localhost` or HTTPS. |
| "Network" error banner | Speech recognition needs internet. Use typing or the sample chips until you are back online. |
| No spoken replies | Check the mute button and system volume. If no Hindi voice is installed, an English (India) voice is used. On iOS, tap the page once to enable audio. |
| Hindi input | Switch the header toggle to हि to receive Devanagari from the recogniser. |
| "Install app" button missing | It appears only when the browser supports installation (Chrome or Edge, production build, `localhost` or HTTPS). On iPhone, use Share, then Add to Home Screen. |
| Old version after an update | Close all BolKhata tabs or windows and reopen the app. |
| Port 3000 already in use | Change `3000:80` in `docker-compose.yml`, for example to `8080:80`. |
| Start over | Click Reset Demo, then confirm. |
