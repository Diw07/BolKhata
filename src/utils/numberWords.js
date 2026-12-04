/**
 * numberWords.js — Hindi / Hinglish / English number words → numbers. Pure, no I/O.
 *
 * Supports:
 *  - digits ("340", "2.5")
 *  - the full irregular Hindi 0–100 table, romanized variants + Devanagari
 *  - multipliers sau (100), hazaar (1,000), lakh (1,00,000) in Indian order
 *    "teen sau chalis" = 340, "do hazaar paanch sau" = 2500, "ek lakh bees hazaar" = 120000
 *  - fractions: aadha 0.5, paav 0.25, dedh 1.5, dhai 2.5,
 *    sawa X = X + 0.25, saadhe X = X + 0.5, paune X = X − 0.25
 *  - units: kg/kilo, gram/gm (→ kg), L/litre/liter, ml (→ L), packet/pkt, rs/rupaye/rupees/₹
 */

/** [value, romanized variants (space-separated), Devanagari variants (space-separated)] */
const NUMBER_ROWS = [
  [0, 'shunya sunya zero', 'शून्य'],
  [1, 'ek one', 'एक'],
  [2, 'do two', 'दो'],
  [3, 'teen three', 'तीन'],
  [4, 'char chaar four', 'चार'],
  [5, 'paanch panch paach five', 'पांच पाँच'],
  [6, 'chhe chhah chah chheh chhah six', 'छह छः छे'],
  [7, 'saat seven', 'सात'],
  [8, 'aath eight', 'आठ'],
  [9, 'nau naw nine', 'नौ'],
  [10, 'das dus ten', 'दस'],
  [11, 'gyarah gyara gyaarah eleven', 'ग्यारह'],
  [12, 'barah baarah bara twelve', 'बारह'],
  [13, 'terah tera thirteen', 'तेरह'],
  [14, 'chaudah chauda chodah fourteen', 'चौदह'],
  [15, 'pandrah pandra pundrah fifteen', 'पंद्रह पन्द्रह'],
  [16, 'solah sola sixteen', 'सोलह'],
  [17, 'satrah satra sattrah seventeen', 'सत्रह'],
  [18, 'atharah athara attharah eighteen', 'अठारह'],
  [19, 'unnis unees unnees nineteen', 'उन्नीस'],
  [20, 'bees bis twenty', 'बीस'],
  [21, 'ikkis ikkees', 'इक्कीस'],
  [22, 'bais baees baais', 'बाईस'],
  [23, 'teis teyis teyees', 'तेईस'],
  [24, 'chaubis chaubees chobis', 'चौबीस'],
  [25, 'pachchis pachis pacchis pachees', 'पच्चीस'],
  [26, 'chhabbis chabbis chhabbees', 'छब्बीस'],
  [27, 'sattais sattaees sataais', 'सत्ताईस'],
  [28, 'atthais athais atthaees', 'अट्ठाईस'],
  [29, 'unattis untees unatis', 'उनतीस'],
  [30, 'tees tis thirty', 'तीस'],
  [31, 'ikattis iktees ikatis', 'इकतीस'],
  [32, 'battis battees', 'बत्तीस'],
  [33, 'taintis taintees tetis', 'तैंतीस'],
  [34, 'chautis chauntis chautees', 'चौंतीस'],
  [35, 'paintis paitis paintees', 'पैंतीस'],
  [36, 'chhattis chattis chhattees', 'छत्तीस'],
  [37, 'saintis saitees saintees', 'सैंतीस'],
  [38, 'adtis artees adtees arthis', 'अड़तीस'],
  [39, 'untalis untaalis unchalis', 'उनतालीस'],
  [40, 'chalis chaalis chalees forty', 'चालीस'],
  [41, 'iktalis iktaalis', 'इकतालीस'],
  [42, 'bayalis byalis bayaalis', 'बयालीस'],
  [43, 'taitalis tetalis taintalis', 'तैंतालीस'],
  [44, 'chavalis chauvalis chawalis', 'चवालीस'],
  [45, 'paintalis pentalis paitalis', 'पैंतालीस'],
  [46, 'chhiyalis chiyalis', 'छियालीस'],
  [47, 'saintalis saitalis', 'सैंतालीस'],
  [48, 'adtalis artalis artaalis', 'अड़तालीस'],
  [49, 'unchas unchaas', 'उनचास'],
  [50, 'pachas pachaas fifty', 'पचास'],
  [51, 'ikyavan ikyaavan ekyavan', 'इक्यावन'],
  [52, 'bavan baavan', 'बावन'],
  [53, 'tirpan tirepan', 'तिरेपन'],
  [54, 'chauvan chauvaan', 'चौवन'],
  [55, 'pachpan', 'पचपन'],
  [56, 'chhappan chappan', 'छप्पन'],
  [57, 'sattavan sataavan', 'सत्तावन'],
  [58, 'atthavan athaavan', 'अट्ठावन'],
  [59, 'unsath unsaath', 'उनसठ'],
  [60, 'saath sixty', 'साठ'],
  [61, 'iksath iksaath', 'इकसठ'],
  [62, 'basath baasath', 'बासठ'],
  [63, 'tirsath tiresath', 'तिरसठ'],
  [64, 'chausath chaunsath', 'चौंसठ'],
  [65, 'painsath paisath', 'पैंसठ'],
  [66, 'chhiyasath chiyasath', 'छियासठ'],
  [67, 'sadsath sarsath', 'सड़सठ'],
  [68, 'adsath arsath', 'अड़सठ'],
  [69, 'unhattar', 'उनहत्तर'],
  [70, 'sattar sattaar seventy', 'सत्तर'],
  [71, 'ikhattar', 'इकहत्तर'],
  [72, 'bahattar', 'बहत्तर'],
  [73, 'tihattar', 'तिहत्तर'],
  [74, 'chauhattar', 'चौहत्तर'],
  [75, 'pachhattar pachattar', 'पचहत्तर'],
  [76, 'chhihattar', 'छिहत्तर'],
  [77, 'satattar sathattar', 'सतहत्तर'],
  [78, 'athhattar athattar', 'अठहत्तर'],
  [79, 'unasi unaasi', 'उन्यासी'],
  [80, 'assi eighty', 'अस्सी'],
  [81, 'ikyasi ikyaasi', 'इक्यासी'],
  [82, 'bayasi byasi', 'बयासी'],
  [83, 'tirasi tiraasi', 'तिरासी'],
  [84, 'chaurasi chauraasi', 'चौरासी'],
  [85, 'pachasi pachaasi', 'पचासी'],
  [86, 'chhiyasi chiyasi', 'छियासी'],
  [87, 'sattasi sataasi', 'सत्तासी'],
  [88, 'atthasi athaasi', 'अट्ठासी'],
  [89, 'navasi nawasi', 'नवासी'],
  [90, 'nabbe nabbey ninety', 'नब्बे'],
  [91, 'ikyanve ikyaanve', 'इक्यानवे'],
  [92, 'baanve banve', 'बानवे'],
  [93, 'tiranve tiraanve', 'तिरानवे'],
  [94, 'chauranve', 'चौरानवे'],
  [95, 'pachanve pachaanve', 'पचानवे'],
  [96, 'chhiyanve chiyanve', 'छियानवे'],
  [97, 'sattanve', 'सत्तानवे'],
  [98, 'atthanve athanve', 'अट्ठानवे'],
  [99, 'ninyanve ninanve ninnyanave', 'निन्यानवे'],
];

const nfc = (s) => s.normalize('NFC');

/** word → value, for 0–99 (100 is the multiplier "sau"). Includes romanized + Devanagari keys. */
export const HINDI_NUMBERS = {};
/** Devanagari number word → canonical romanized word (used by normalize). */
export const DEVANAGARI_NUMBER_TO_ROMAN = {};

for (const [value, roman, deva] of NUMBER_ROWS) {
  const romans = roman.split(' ').filter(Boolean);
  romans.forEach((w) => {
    HINDI_NUMBERS[w] = value;
  });
  deva
    .split(' ')
    .filter(Boolean)
    .forEach((w) => {
      HINDI_NUMBERS[nfc(w)] = value;
      DEVANAGARI_NUMBER_TO_ROMAN[nfc(w)] = romans[0];
    });
}

/** Multipliers (Indian system). */
export const MULTIPLIERS = {
  sau: 100,
  hundred: 100,
  hazaar: 1000,
  hazar: 1000,
  hajar: 1000,
  hajaar: 1000,
  thousand: 1000,
  lakh: 100000,
  lac: 100000,
  lakhs: 100000,
};
export const DEVANAGARI_MULTIPLIERS = { सौ: 'sau', हज़ार: 'hazaar', हजार: 'hazaar', लाख: 'lakh' };

/** Stand-alone fractions. */
export const FRACTIONS = {
  aadha: 0.5,
  adha: 0.5,
  aadhaa: 0.5,
  half: 0.5,
  paav: 0.25,
  pav: 0.25,
  paao: 0.25,
  dedh: 1.5,
  dhedh: 1.5,
  derh: 1.5,
  dhai: 2.5,
  dhaai: 2.5,
  adhai: 2.5,
};
/** Prefix modifiers applied to the following number. */
export const FRACTION_PREFIXES = {
  sawa: (x) => x + 0.25,
  sava: (x) => x + 0.25,
  saadhe: (x) => x + 0.5,
  sadhe: (x) => x + 0.5,
  saade: (x) => x + 0.5,
  sade: (x) => x + 0.5,
  paune: (x) => x - 0.25,
  pone: (x) => x - 0.25,
};
export const DEVANAGARI_FRACTIONS = {
  आधा: 'aadha',
  पाव: 'paav',
  डेढ़: 'dedh',
  डेढ: 'dedh',
  ढाई: 'dhai',
  सवा: 'sawa',
  साढ़े: 'saadhe',
  साढे: 'saadhe',
  पौने: 'paune',
};

/**
 * Words that are also common Hinglish verbs/words ("likh do", "saath mein", "ek aur").
 * They count as numbers only when followed by a unit or a multiplier, or after a fraction prefix.
 */
export const AMBIGUOUS_NUMBER_WORDS = new Set(['do', 'ek', 'saath', 'das', 'one', 'nau']);

/** Unit words → canonical unit + factor into that unit. */
export const UNIT_WORDS = {
  // money
  rs: { unit: 'rs', factor: 1 },
  rupaye: { unit: 'rs', factor: 1 },
  rupaiye: { unit: 'rs', factor: 1 },
  rupay: { unit: 'rs', factor: 1 },
  rupaya: { unit: 'rs', factor: 1 },
  rupiya: { unit: 'rs', factor: 1 },
  rupya: { unit: 'rs', factor: 1 },
  rupee: { unit: 'rs', factor: 1 },
  rupees: { unit: 'rs', factor: 1 },
  rupe: { unit: 'rs', factor: 1 },
  inr: { unit: 'rs', factor: 1 },
  // weight
  kg: { unit: 'kg', factor: 1 },
  kgs: { unit: 'kg', factor: 1 },
  kilo: { unit: 'kg', factor: 1 },
  kilos: { unit: 'kg', factor: 1 },
  kilogram: { unit: 'kg', factor: 1 },
  kilograms: { unit: 'kg', factor: 1 },
  gram: { unit: 'kg', factor: 0.001 },
  grams: { unit: 'kg', factor: 0.001 },
  gm: { unit: 'kg', factor: 0.001 },
  gms: { unit: 'kg', factor: 0.001 },
  gr: { unit: 'kg', factor: 0.001 },
  g: { unit: 'kg', factor: 0.001 },
  // volume
  l: { unit: 'L', factor: 1 },
  ltr: { unit: 'L', factor: 1 },
  litre: { unit: 'L', factor: 1 },
  liter: { unit: 'L', factor: 1 },
  litres: { unit: 'L', factor: 1 },
  liters: { unit: 'L', factor: 1 },
  ml: { unit: 'L', factor: 0.001 },
  // count
  packet: { unit: 'packet', factor: 1 },
  packets: { unit: 'packet', factor: 1 },
  paket: { unit: 'packet', factor: 1 },
  pkt: { unit: 'packet', factor: 1 },
  pkts: { unit: 'packet', factor: 1 },
  pack: { unit: 'packet', factor: 1 },
  packs: { unit: 'packet', factor: 1 },
  piece: { unit: 'packet', factor: 1 },
  pieces: { unit: 'packet', factor: 1 },
  pc: { unit: 'packet', factor: 1 },
  pcs: { unit: 'packet', factor: 1 },
};
export const DEVANAGARI_UNITS = {
  रुपये: 'rupaye',
  रुपए: 'rupaye',
  रुपया: 'rupaye',
  रूपये: 'rupaye',
  रूपए: 'rupaye',
  किलो: 'kilo',
  ग्राम: 'gram',
  लीटर: 'litre',
  पैकेट: 'packet',
};

const DIGIT_RE = /^\d+(?:\.\d+)?$/;

/** @param {string} t */
export const isDigitToken = (t) => DIGIT_RE.test(t);
/** @param {string} t */
export const isUnitToken = (t) => Object.prototype.hasOwnProperty.call(UNIT_WORDS, t);
/** @param {string} t */
export const isNumberWord = (t) =>
  Object.prototype.hasOwnProperty.call(HINDI_NUMBERS, t) ||
  Object.prototype.hasOwnProperty.call(MULTIPLIERS, t) ||
  Object.prototype.hasOwnProperty.call(FRACTIONS, t) ||
  Object.prototype.hasOwnProperty.call(FRACTION_PREFIXES, t);

const round3 = (n) => Math.round(n * 1000) / 1000;

/**
 * Parse one number phrase starting at tokens[i].
 * @param {string[]} tokens normalized tokens
 * @param {number} i start index
 * @returns {{ value:number, next:number } | null}  next = index after the phrase
 */
export function wordsToNumber(tokens, i) {
  let total = 0;
  let current = 0;
  let any = false;
  let mod = null; // pending fraction prefix fn
  let lastKind = null; // 'num' | 'mult' | 'prefix'
  let j = i;

  const has = (obj, k) => Object.prototype.hasOwnProperty.call(obj, k);

  while (j < tokens.length) {
    const t = tokens[j];

    if (has(FRACTION_PREFIXES, t) && lastKind !== 'num' && mod === null) {
      mod = FRACTION_PREFIXES[t];
      lastKind = 'prefix';
      j += 1;
      continue;
    }

    if (has(FRACTIONS, t) && lastKind !== 'num' && mod === null) {
      current += FRACTIONS[t];
      any = true;
      lastKind = 'num';
      j += 1;
      continue;
    }

    if (isDigitToken(t) || has(HINDI_NUMBERS, t)) {
      if (lastKind === 'num') break; // "500 2" are two separate numbers
      if (!isDigitToken(t) && AMBIGUOUS_NUMBER_WORDS.has(t) && mod === null && lastKind !== 'mult') {
        const nxt = tokens[j + 1];
        const nxtOk = nxt !== undefined && (isUnitToken(nxt) || has(MULTIPLIERS, nxt));
        if (!nxtOk) break;
      }
      let v = isDigitToken(t) ? parseFloat(t) : HINDI_NUMBERS[t];
      if (mod) {
        v = mod(v);
        mod = null;
      }
      current += v;
      any = true;
      lastKind = 'num';
      j += 1;
      continue;
    }

    if (has(MULTIPLIERS, t)) {
      const m = MULTIPLIERS[t];
      let base = current;
      if (mod) {
        base = mod(base || 1);
        mod = null;
      }
      if (!base) base = 1;
      if (m === 100) {
        current = base * 100;
      } else {
        total += base * m;
        current = 0;
      }
      any = true;
      lastKind = 'mult';
      j += 1;
      continue;
    }

    break;
  }

  if (!any) return null;
  // A dangling prefix ("sawa" with nothing after) is not consumed.
  if (lastKind === 'prefix') j -= 1;
  return { value: round3(total + current), next: j };
}

/**
 * @typedef {{ value:number, unit:'rs'|'kg'|'L'|'packet'|null, start:number, end:number, rawUnit:string|null }} Quantity
 * start/end are token indices; end is exclusive and includes unit tokens.
 */

/**
 * Find every quantity in a token list. Grams convert to kg, ml to L.
 * Handles prefix money ("rs 340") and suffix units ("340 rupaye", "2 kilo").
 * @param {string[]} tokens
 * @returns {Quantity[]}
 */
export function extractQuantities(tokens) {
  /** @type {Quantity[]} */
  const out = [];
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    // prefix money: "rs 340"
    if (UNIT_WORDS[t] && UNIT_WORDS[t].unit === 'rs' && i + 1 < tokens.length) {
      const n = wordsToNumber(tokens, i + 1);
      if (n) {
        let end = n.next;
        if (tokens[end] && UNIT_WORDS[tokens[end]] && UNIT_WORDS[tokens[end]].unit === 'rs') end += 1;
        out.push({ value: n.value, unit: 'rs', start: i, end, rawUnit: t });
        i = end;
        continue;
      }
    }
    const n = wordsToNumber(tokens, i);
    if (n) {
      const unitTok = tokens[n.next];
      if (unitTok && isUnitToken(unitTok)) {
        const { unit, factor } = UNIT_WORDS[unitTok];
        out.push({ value: round3(n.value * factor), unit, start: i, end: n.next + 1, rawUnit: unitTok });
        i = n.next + 1;
      } else {
        out.push({ value: n.value, unit: null, start: i, end: n.next, rawUnit: null });
        i = n.next;
      }
      continue;
    }
    i += 1;
  }
  return out;
}

/** Convenience for tests and UI: parse a whole string that is just a number phrase. */
export function parseNumberText(text) {
  const tokens = String(text).toLowerCase().trim().split(/\s+/).filter(Boolean);
  const r = wordsToNumber(tokens, 0);
  return r && r.next === tokens.length ? r.value : null;
}
