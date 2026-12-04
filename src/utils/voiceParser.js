/**
 * voiceParser.js — deterministic Hinglish / Devanagari command parser. Pure functions, zero network.
 *
 * Pipeline:
 *   normalize (lowercase, strip punctuation, Devanagari digits/words → roman)
 *   → numbers (numberWords.extractQuantities)
 *   → clause split (aur / and / , / phir — only when both sides carry an intent or qty+unit)
 *   → intent detect per clause (INTENT_LEXICON, priority ordered)
 *   → entity resolve (matcher.matchCustomer / matchItem)
 *   → action objects, a pending disambiguation, unknowns, or "ignored"
 *
 * @typedef {'UDHAAR'|'JAMA'|'STOCK_OUT'|'STOCK_IN'|'SUMMARY'|'UNDO'|'CORRECTION'} Intent
 * @typedef {{type:'UDHAAR'|'JAMA', customerId:string, amount:number}
 *   | {type:'STOCK_OUT'|'STOCK_IN', itemId:string, qty:number}
 *   | {type:'SUMMARY'} | {type:'UNDO'} | {type:'CORRECTION', from:number, to:number}} Action
 * @typedef {{ type?:'UDHAAR'|'JAMA', customerId?:string, amount?:number }} HeldMoney
 * @typedef {{ reason:'AMBIGUOUS_CUSTOMER'|'MISSING_INTENT'|'MISSING_AMOUNT',
 *   held:HeldMoney, candidates:string[], heard:string }} Pending
 * @typedef {{ kind:'actions'|'pending'|'ignored'|'unknown'|'ask'|'cancelled',
 *   actions:Action[], pending:Pending|null,
 *   unknowns:{heard:string, suggestions:string[], what:'customer'|'item'}[],
 *   asks:{text:string, speech:string}[], notes:string[],
 *   normalized:string, clauses:string[], droppedPending:boolean, keepPending:boolean }} ParseResult
 */
import { DEVANAGARI_WORDS, devanagariDigitsToAscii } from './devanagari.js';
import {
  extractQuantities,
  HINDI_NUMBERS,
  MULTIPLIERS,
  FRACTIONS,
  FRACTION_PREFIXES,
  UNIT_WORDS,
} from './numberWords.js';
import { matchCustomer, matchItem, suggest, STOPWORDS } from './matcher.js';

/**
 * INTENT LEXICON (romanized; Devanagari is mapped to these words by normalize()).
 * Checked in priority order: SUMMARY → UNDO → CORRECTION → STOCK → MONEY.
 * "strong" phrases are intent on their own; "weak" ones only count next to an entity or number.
 * NOTE: mangwana / mangwaya is a reorder QUERY (SUMMARY), never STOCK_IN. "mangwa liya" is STOCK_IN.
 */
export const INTENT_LEXICON = {
  SUMMARY: {
    strong: [
      'aaj ka total', 'aaj ka hisaab', 'aaj ka hisab', 'total udhaar', 'total udhar', 'kul udhaar',
      'kul udhar', 'kal kya mangwana', 'kya mangwana', 'kya kya mangwana', 'kya mangwaya',
      'mangwana hai', 'mangwana padega', 'kya mangwana padega', 'mangwaya', 'mangwana', 'summary',
      'hisaab', 'hisab', 'end of day', 'din ka hisaab', 'report',
    ],
    weak: [],
  },
  UNDO: {
    strong: [
      'undo', 'pichli entry cancel', 'pichhli entry cancel', 'pichli entry hatao', 'pichli entry mita do',
      'cancel karo', 'cancel kar do', 'cancel kardo', 'cancel kar dijiye', 'wapas karo', 'wapas lo',
      'galti ho gayi',
    ],
    weak: ['cancel'],
  },
  STOCK_OUT: {
    strong: [
      'kam ho gaya', 'kam ho gayi', 'kam ho gai', 'kam ho gaye', 'kam hua', 'kam hui', 'kam karo',
      'kam kar do', 'bik gaya', 'bik gayi', 'bik gai', 'bik gaye', 'bika', 'biki', 'bike', 'becha',
      'bech diya', 'bech di', 'beche', 'sold', 'khatam hua', 'khatam ho gaya', 'khatam ho gayi',
      'nikla', 'nikli', 'nikal gaya', 'nikal gayi',
    ],
    weak: ['kam', 'khatam'],
  },
  STOCK_IN: {
    strong: [
      'stock mein add', 'stock me add', 'stock main add', 'add karo', 'add kar do', 'add kardo',
      'mangwa liya', 'mangwa li', 'mangwa liye', 'received', 'jod do', 'jod dijiye', 'stock in',
    ],
    weak: ['aaya', 'aayi', 'aaye', 'aa gaya', 'aa gayi', 'aa gaye', 'add', 'jod', 'jodo'],
  },
  UDHAAR: {
    strong: [
      'udhaar', 'udhar', 'udhaari', 'udhari', 'likh do', 'likh dena', 'likh lo', 'likh dijiye',
      'khata mein likho', 'khate mein likho', 'khaate mein likho', 'chadha do', 'chadhao',
      'chada do', 'baki likho', 'baaki likho',
    ],
    weak: ['likho', 'likha'],
  },
  JAMA: {
    // "core" JAMA phrases win over UDHAAR words ("udhaar wapas diye" is a payment)
    strong: [
      'jama', 'chuka diye', 'chuka diya', 'chukaye', 'chuka', 'wapas diye', 'wapas de diye',
      'wapas kiye', 'paid', 'payment', 'pay kiya', 'pay kar diya', 'bhar diye',
    ],
    weak: ['de diye', 'de diya', 'de di', 'diye', 'diya', 'di', 'deke gaye'],
  },
};

/** Words that close a CORRECTION ("340 nahi 430 tha"). */
const CORRECTION_TAIL = new Set(['tha', 'thi', 'the', 'hai', 'tha na']);
const NEGATIONS = new Set(['nahi', 'nahin', 'nhi', 'na', 'not']);
/** Words that cancel a pending question. */
const CANCEL_WORDS = ['cancel', 'rehne do', 'rahne do', 'chhodo', 'chodo', 'mat karo', 'nahi chahiye', 'undo'];

const SEPARATORS = new Set([',', 'aur', 'and', 'phir', 'fir', 'tatha']);

/** Price words: "chini ka rate 46 kar do", "atta ka bhav 42". */
export const RATE_WORDS = new Set(['rate', 'rates', 'daam', 'dam', 'bhav', 'bhaav', 'bhaw', 'price', 'keemat', 'kimat']);

/** Question words: "Ramesh ka kitna baaki hai?", "chini kitni bachi?". */
const QUESTION_WORDS = new Set(['kitna', 'kitni', 'kitne', 'kitnaa', 'kya', 'batao', 'bata', 'bataiye', 'bataao',
  'kaun', 'kiska', 'kiske', 'kiski', 'kis']);
const BALANCE_WORDS = new Set(['baki', 'baaki', 'bakaya', 'bakaaya', 'balance']);
const LEFT_WORDS = new Set(['bacha', 'bachi', 'bache', 'bachaa', 'left', 'stock']);
const OLD_WORDS = new Set(['purane', 'purana', 'purani', 'overdue']);
const MOST_WORDS = new Set(['zyada', 'jyada', 'jada', 'zyaada', 'jyaada', 'most']);

/** "Naya customer Mohan Gupta jodo" / "naya item Maggi packet 14 rupaye". */
const NEW_WORDS = new Set(['naya', 'nayi', 'naye', 'nai', 'new']);
const NEW_CUSTOMER_WORDS = new Set(['customer', 'grahak', 'graahak', 'khata', 'account', 'gahak']);
const NEW_ITEM_WORDS = new Set(['item', 'saman', 'saaman', 'samaan', 'product', 'cheez', 'chiz', 'maal']);
const ADD_FILLER = new Set(['jodo', 'jod', 'jodiye', 'jodna', 'banao', 'banaiye', 'banana', 'kholo', 'kholiye', 'add',
  'karo', 'kar', 'do', 'dijiye', 'de', 'ka', 'ki', 'ke', 'ko', 'naam', 'se', 'hai', 'ek', 'likho', 'please', 'ji',
  'rate', 'price', 'daam', 'bhav', 'stock', 'minimum', 'min', 'wala', 'wali', 'and', 'aur', 'per', 'har', 'mein']);

/** Every word that is vocabulary (not a potential name). Used to extract "heard" text. */
const VOCAB = (() => {
  const set = new Set(STOPWORDS);
  for (const { strong, weak } of Object.values(INTENT_LEXICON)) {
    [...strong, ...weak].forEach((p) => p.split(' ').forEach((w) => set.add(w)));
  }
  [HINDI_NUMBERS, MULTIPLIERS, FRACTIONS, FRACTION_PREFIXES, UNIT_WORDS].forEach((o) =>
    Object.keys(o).forEach((w) => set.add(w)),
  );
  ['stock', 'entry', 'pichli', 'ho', 'hua', 'gaya', 'gayi', 'liya', 'karo', 'kar', 'dena', 'nahi',
    'tha', 'naam', 'wapas', 'khata', 'rupaye', 'batao', 'total', 'aaj', 'kal', 'mein', 'saman',
    'saaman', 'ne', 'ko', 'ki', 'ka', 'ke', 'pe', ','].forEach((w) => set.add(w));
  [RATE_WORDS, QUESTION_WORDS, BALANCE_WORDS, LEFT_WORDS, OLD_WORDS, MOST_WORDS].forEach((ws) =>
    ws.forEach((w) => set.add(w)),
  );
  ['sabse', 'hai', 'hain'].forEach((w) => set.add(w));
  return set;
})();

const pad = (s) => ` ${s} `;
const containsPhrase = (text, phrase) => pad(text).includes(pad(phrase));

/**
 * Normalize raw speech/typed text into space-separated romanized tokens.
 * Keeps combining marks (\p{M}) so Devanagari matras survive; keeps "," as a token for clause split.
 * @param {string} text
 * @returns {string}
 */
export function normalize(text) {
  let s = String(text ?? '').normalize('NFC').toLowerCase();
  s = devanagariDigitsToAscii(s);
  s = s.replace(/₹/g, ' rs ');
  // digit grouping: 1,250 / 1,00,000
  let prev;
  do {
    prev = s;
    s = s.replace(/(\d),(\d{2,3})(?!\d)/, '$1$2');
  } while (s !== prev);
  s = s.replace(/(\d)\.(\d)/g, '$1qdotq$2');
  s = s.replace(/[।॥;]/g, ' , ');
  s = s.replace(/,/g, ' , ');
  s = s.replace(/&/g, ' and ');
  s = s.replace(/[^\p{L}\p{M}\p{N}\s,]/gu, ' ');
  s = s.replace(/(\d)qdotq(\d)/g, '$1.$2');
  // split glued numbers and units: "2kg", "rs340", "500gm"
  s = s.replace(/(\d)(?=[\p{L}])/gu, '$1 ').replace(/([\p{L}\p{M}])(?=\d)/gu, '$1 ');
  const tokens = s
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => DEVANAGARI_WORDS[t] ?? t);
  // collapse duplicate commas
  const out = [];
  for (const t of tokens) {
    if (t === ',' && (out.length === 0 || out[out.length - 1] === ',')) continue;
    out.push(t);
  }
  while (out.length && out[out.length - 1] === ',') out.pop();
  return out.join(' ');
}

/**
 * Detect which intents a clause mentions.
 * @param {string} clause normalized clause
 * @returns {Record<Intent, 'strong'|'weak'|null>}
 */
export function detectIntents(clause) {
  const res = {};
  for (const [intent, { strong, weak }] of Object.entries(INTENT_LEXICON)) {
    if (strong.some((p) => containsPhrase(clause, p))) res[intent] = 'strong';
    else if (weak.some((p) => containsPhrase(clause, p))) res[intent] = 'weak';
    else res[intent] = null;
  }
  return res;
}

/** Pick the money intent of a clause, with JAMA-core > UDHAAR strong > UDHAAR weak > JAMA weak. */
export function moneyIntentOf(clause) {
  const it = detectIntents(clause);
  if (it.JAMA === 'strong') return { intent: 'JAMA', strength: 'strong' };
  if (it.UDHAAR === 'strong') return { intent: 'UDHAAR', strength: 'strong' };
  if (it.UDHAAR === 'weak') return { intent: 'UDHAAR', strength: 'weak' };
  if (it.JAMA === 'weak') return { intent: 'JAMA', strength: 'weak' };
  return null;
}

/** Pick the stock intent of a clause (OUT strong > IN strong > OUT weak > IN weak). */
export function stockIntentOf(clause) {
  const it = detectIntents(clause);
  if (it.STOCK_OUT === 'strong') return { intent: 'STOCK_OUT', strength: 'strong' };
  if (it.STOCK_IN === 'strong') return { intent: 'STOCK_IN', strength: 'strong' };
  if (it.STOCK_OUT === 'weak') return { intent: 'STOCK_OUT', strength: 'weak' };
  if (it.STOCK_IN === 'weak') return { intent: 'STOCK_IN', strength: 'weak' };
  return null;
}

/** Highest-priority intent for a clause (used for display/docs and clause splitting). */
export function detectIntent(clause) {
  const it = detectIntents(clause);
  if (it.SUMMARY) return { intent: 'SUMMARY', strength: it.SUMMARY };
  if (it.UNDO === 'strong') return { intent: 'UNDO', strength: 'strong' };
  if (detectCorrection(clause.split(' '))) return { intent: 'CORRECTION', strength: 'strong' };
  return stockIntentOf(clause) || moneyIntentOf(clause) || { intent: null, strength: null };
}

function hasAnyIntent(tokens) {
  const clause = tokens.join(' ');
  const it = detectIntents(clause);
  return Object.values(it).some(Boolean);
}

function hasQtyWithUnit(tokens) {
  return extractQuantities(tokens).some((q) => q.unit !== null);
}

const actionable = (tokens) => tokens.length > 0 && (hasAnyIntent(tokens) || hasQtyWithUnit(tokens));

/** "…, udhaar" / "…, jama kar do": a money word alone finishes the previous clause rather than starting one. */
function bareMoneyTail(tokens) {
  if (!tokens.length || extractQuantities(tokens).length) return false;
  if (!tokens.every((t) => VOCAB.has(t))) return false;
  const it = detectIntents(tokens.join(' '));
  return !!(it.UDHAAR || it.JAMA) && !it.SUMMARY && !it.UNDO && !it.STOCK_IN && !it.STOCK_OUT;
}

/**
 * Split on aur / and / , / phir ONLY when the text on both sides carries its own intent keyword or a
 * quantity with a unit. "Ramesh aur Suresh ko ..." therefore stays one clause.
 * @param {string} normalized
 * @returns {string[]}
 */
export function splitClauses(normalized) {
  const tokens = normalized.split(' ').filter(Boolean);
  // "naya item Maggi, 20 packet, 14 rupaye" is one command: never split an add.
  if (tokens.some((t) => NEW_WORDS.has(t)) && tokens.some((t) => NEW_CUSTOMER_WORDS.has(t) || NEW_ITEM_WORDS.has(t))) {
    return [tokens.filter((t) => t !== ',').join(' ')];
  }
  const clauses = [];
  let cur = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (SEPARATORS.has(t)) {
      const right = [];
      let j = i + 1;
      while (j < tokens.length && !SEPARATORS.has(tokens[j])) right.push(tokens[j++]);
      if (right.length && actionable(cur) && actionable(right) && !bareMoneyTail(right)) {
        clauses.push(cur.join(' '));
        cur = [];
      } else if (t !== ',') {
        cur.push(t);
      }
      continue;
    }
    cur.push(t);
  }
  if (cur.length) clauses.push(cur.join(' '));
  return clauses
    .map((c) => c.replace(/^(aur|and|phir|fir)\s+/, '').trim())
    .filter(Boolean);
}

/**
 * "X nahi Y tha" → {from:X, to:Y}
 * @param {string[]} tokens
 */
export function detectCorrection(tokens) {
  const k = tokens.findIndex((t) => NEGATIONS.has(t));
  if (k <= 0) return null;
  const tail = tokens.slice(k + 1);
  if (!tail.some((t) => CORRECTION_TAIL.has(t))) return null;
  const before = extractQuantities(tokens.slice(0, k));
  const after = extractQuantities(tail);
  if (!before.length || !after.length) return null;
  return { from: before[before.length - 1].value, to: after[0].value };
}

function heardText(tokens, exclude) {
  return tokens
    .filter((t, i) => !exclude.has(i) && !VOCAB.has(t) && !/^\d/.test(t))
    .join(' ');
}

/** Build the final pending/action from a held money action. */
function finalizeMoney(held, candidates, heard) {
  if (!held.customerId) {
    return { pending: { reason: 'AMBIGUOUS_CUSTOMER', held, candidates, heard } };
  }
  if (!held.type) return { pending: { reason: 'MISSING_INTENT', held, candidates: [held.customerId], heard } };
  if (held.amount == null || !(held.amount > 0)) {
    return { pending: { reason: 'MISSING_AMOUNT', held: { ...held, amount: undefined }, candidates: [held.customerId], heard } };
  }
  const action = { type: held.type, customerId: held.customerId, amount: Math.round(held.amount) };
  if (held.goods && held.type === 'UDHAAR') action.goods = held.goods;
  return { action };
}

const titleCase = (w) => (/^[a-z]/.test(w) ? w.charAt(0).toUpperCase() + w.slice(1) : w);
const isDeva = (w) => /[\u0900-\u097F]/.test(w);

/**
 * New customer / new item. Returns null if the clause is not an "add" command.
 * Customer: every leftover word is the name. Item: leftover words = name; a unit word sets the unit;
 * a rupee amount sets the price; a quantity with a unit sets the opening stock; "minimum N" sets min.
 */
function parseAdd(tokens, ctx, mentions) {
  if (!tokens.some((t) => NEW_WORDS.has(t))) return null;
  const isCust = tokens.some((t) => NEW_CUSTOMER_WORDS.has(t));
  const isItem = !isCust && tokens.some((t) => NEW_ITEM_WORDS.has(t));
  if (!isCust && !isItem) return null;

  const qtys = extractQuantities(tokens);
  const used = new Set();
  qtys.forEach((q) => {
    for (let i = q.start; i < q.end; i += 1) used.add(i);
  });
  const nameTokens = tokens.filter(
    (t, i) =>
      !used.has(i) &&
      !NEW_WORDS.has(t) &&
      !NEW_CUSTOMER_WORDS.has(t) &&
      !NEW_ITEM_WORDS.has(t) &&
      !ADD_FILLER.has(t) &&
      !UNIT_WORDS[t] &&
      t !== ',' &&
      !/^\d/.test(t),
  );

  if (isCust) {
    if (!nameTokens.length) {
      return { kind: 'ask', ask: { text: 'Naye customer ka naam bolein — jaise "Naya customer Mohan Gupta jodo".', speech: 'Naam bolein.' }, mentions };
    }
    const name = nameTokens.map(titleCase).join(' ');
    const dup = ctx.customers.find((c) => c.name.toLowerCase() === name.toLowerCase() || c.nameHi === name);
    if (dup) {
      mentions.customers.push(dup.id);
      return { kind: 'ask', ask: { text: `${dup.name} pehle se khata mein hai — naya nahi banaya.`, speech: `${dup.name} pehle se hai.` }, mentions };
    }
    const deva = nameTokens.every(isDeva);
    return {
      kind: 'action',
      action: {
        type: 'ADD_CUSTOMER',
        customer: {
          name,
          nameHi: deva ? name : '',
          first: [nameTokens[0]],
          last: nameTokens.length > 1 ? [nameTokens.slice(1).join(' ')] : [],
        },
      },
      mentions,
    };
  }

  // item
  if (!nameTokens.length) {
    return { kind: 'ask', ask: { text: 'Naye saamaan ka naam bolein — jaise "Naya item Maggi packet 14 rupaye".', speech: 'Saamaan ka naam bolein.' }, mentions };
  }
  const local = nameTokens.join(' ');
  const dup = matchItem(nameTokens, ctx.items);
  if (dup && dup.score >= 0.95) {
    const d = ctx.items.find((x) => x.id === dup.id);
    mentions.items.push(d.id);
    return { kind: 'ask', ask: { text: `${d.name} (${d.local}) pehle se stock mein hai — naya nahi banaya.`, speech: `${d.local} pehle se hai.` }, mentions };
  }
  const unitTok = tokens.find((t) => UNIT_WORDS[t] && UNIT_WORDS[t].unit !== 'rs');
  let unit = unitTok ? UNIT_WORDS[unitTok].unit : 'packet';
  const priceQ = qtys.find((q) => q.unit === 'rs');
  const minIdx = tokens.findIndex((t) => t === 'minimum' || t === 'min');
  const minQ = minIdx >= 0 ? qtys.find((q) => q.start > minIdx) : undefined;
  const stockQ = qtys.find((q) => q !== minQ && q.unit && q.unit !== 'rs');
  if (stockQ) unit = stockQ.unit;
  const deva = nameTokens.every(isDeva);
  return {
    kind: 'action',
    action: {
      type: 'ADD_ITEM',
      item: {
        name: nameTokens.map(titleCase).join(' '),
        local,
        nameHi: deva ? local : '',
        unit,
        stock: stockQ ? stockQ.value : 0,
        min: minQ ? minQ.value : 5,
        price: priceQ ? priceQ.value : null,
        aliases: [local],
      },
    },
    mentions,
  };
}

/**
 * Questions answered from the ledger without writing anything.
 * QUERY_BALANCE / QUERY_STOCK / QUERY_PRICE / QUERY_TOP / QUERY_OVERDUE. Returns null if not a question.
 */
function parseQuery(tokens, ctx, mentions) {
  const has = (set) => tokens.some((t) => set.has(t));
  const asked = has(QUESTION_WORDS);
  if (tokens.includes('sabse') && has(MOST_WORDS) && (asked || has(BALANCE_WORDS) || tokens.some((t) => t.startsWith('udha')))) {
    return { kind: 'action', action: { type: 'QUERY_TOP' }, mentions };
  }
  if (has(OLD_WORDS) && (asked || has(BALANCE_WORDS) || tokens.some((t) => t.startsWith('udha')))) {
    return { kind: 'action', action: { type: 'QUERY_OVERDUE' }, mentions };
  }
  if (!asked && !has(BALANCE_WORDS)) return null;
  if (extractQuantities(tokens).length) return null; // a number means it's a command, not a question

  const skip = new Set();
  tokens.forEach((t, i) => {
    if (QUESTION_WORDS.has(t) || BALANCE_WORDS.has(t) || LEFT_WORDS.has(t) || RATE_WORDS.has(t)) skip.add(i);
  });
  const item = matchItem(tokens, ctx.items, skip);
  const custSkip = new Set(skip);
  if (item) item.span.forEach((i) => custSkip.add(i));
  const cust = matchCustomer(tokens, ctx.customers, custSkip);
  if (cust.status !== 'none') {
    mentions.customers.push(...cust.ids);
    return { kind: 'action', action: { type: 'QUERY_BALANCE', customerIds: cust.ids }, mentions };
  }
  if (item) {
    mentions.items.push(item.id);
    const type = has(RATE_WORDS) ? 'QUERY_PRICE' : 'QUERY_STOCK';
    return { kind: 'action', action: { type, itemId: item.id }, mentions };
  }
  return null;
}

/**
 * Split a clause's numbers into goods quantity (for an item) and a rupee amount.
 * "2 kilo chini" → goods 2 kg; "2 kilo chini 90 rupaye" → goods 2 kg, amount 90;
 * "2 chini" → goods 2 (item's own unit).
 */
function goodsAndAmount(qtys) {
  const rsQ = qtys.find((x) => x.unit === 'rs');
  const unitQ = qtys.find((x) => x.unit && x.unit !== 'rs');
  const nullQs = qtys.filter((x) => x.unit === null);
  if (unitQ) return { goodsQ: unitQ, amountQ: rsQ || nullQs[0] };
  if (rsQ) return { goodsQ: nullQs[0], amountQ: rsQ };
  return { goodsQ: nullQs[0], amountQ: nullQs[1] };
}

/**
 * Parse a single clause.
 * @returns {{kind:string, action?:Action, pending?:Pending, unknown?:object, ask?:object, note?:string,
 *   mentions:{customers:string[], items:string[]}}}
 */
function parseClause(clause, ctx) {
  const tokens = clause.split(' ').filter(Boolean);
  const mentions = { customers: [], items: [] };
  const it = detectIntents(clause);

  const add = parseAdd(tokens, ctx, mentions);
  if (add) return add;

  const query = parseQuery(tokens, ctx, mentions);
  if (query) return query;

  if (it.SUMMARY) return { kind: 'action', action: { type: 'SUMMARY' }, mentions };
  if (it.UNDO === 'strong') return { kind: 'action', action: { type: 'UNDO' }, mentions };
  const corr = detectCorrection(tokens);
  if (corr) return { kind: 'action', action: { type: 'CORRECTION', ...corr }, mentions };

  const qtys = extractQuantities(tokens);
  const numExclude = new Set();
  qtys.forEach((q) => {
    for (let i = q.start; i < q.end; i += 1) numExclude.add(i);
  });

  const item = matchItem(tokens, ctx.items, numExclude);
  const custExclude = new Set(numExclude);
  if (item) item.span.forEach((i) => custExclude.add(i));
  const cust = matchCustomer(tokens, ctx.customers, custExclude);
  if (item) mentions.items.push(item.id);
  mentions.customers.push(...cust.ids);

  const money = moneyIntentOf(clause);
  const stock = stockIntentOf(clause);
  const heard = heardText(tokens, new Set([...custExclude, ...cust.span]));

  // ---- price change: "chini ka rate 46 kar do" ----
  if (item && cust.status === 'none' && tokens.some((t) => RATE_WORDS.has(t))) {
    const itemObj = ctx.items.find((x) => x.id === item.id);
    const pq = qtys.find((x) => x.unit === 'rs') || qtys.find((x) => x.unit === null);
    if (pq && pq.value > 0) {
      return { kind: 'action', action: { type: 'SET_PRICE', itemId: item.id, price: pq.value }, mentions };
    }
    if (!stock) {
      return {
        kind: 'ask',
        ask: { text: `${itemObj.name}: naya rate kitna? (jaise "${itemObj.local} ka rate 46 kar do")`, speech: 'Naya rate kitna?' },
        mentions,
      };
    }
  }

  // ---- goods on khata: "Ramesh ko 2 kilo chini udhaar" → amount from the price list ----
  const goodsIntent =
    money && (money.intent === 'UDHAAR' || (money.intent === 'JAMA' && money.strength === 'weak')) ? 'UDHAAR' : null;
  if (item && goodsIntent && cust.status !== 'none' && !(stock && stock.intent === 'STOCK_IN')) {
    const itemObj = ctx.items.find((x) => x.id === item.id);
    const { goodsQ, amountQ } = goodsAndAmount(qtys);
    if (goodsQ && goodsQ.value > 0) {
      let note;
      if (goodsQ.unit && goodsQ.unit !== itemObj.unit) note = `Unit assumed: ${itemObj.unit} for ${itemObj.name}`;
      const goods = { itemId: item.id, qty: goodsQ.value };
      let amount = amountQ ? amountQ.value : undefined;
      if (amount === undefined && itemObj.price > 0) {
        amount = Math.round(goodsQ.value * itemObj.price);
        goods.price = itemObj.price;
      }
      const held = { type: 'UDHAAR', amount, goods };
      if (cust.status === 'unique') held.customerId = cust.ids[0];
      const fin = finalizeMoney(held, cust.ids, heard || clause);
      if (fin.action) return { kind: 'action', action: fin.action, note, mentions };
      return { kind: 'pending', pending: fin.pending, note, mentions };
    }
  }

  // ---- stock domain ----
  if (item && (stock || (!money && cust.status === 'none'))) {
    const itemObj = ctx.items.find((x) => x.id === item.id);
    const q = qtys.find((x) => x.unit !== 'rs');
    if (!stock) {
      if (q) {
        return {
          kind: 'ask',
          ask: { text: `${itemObj.name}: stock kam karna hai ya add? Poora bolein.`, speech: 'Kam karna hai ya add?' },
          mentions,
        };
      }
      return { kind: 'ignored', mentions };
    }
    if (!q) {
      return {
        kind: 'ask',
        ask: { text: `${itemObj.name}: kitna? Matra bolein (jaise "2 kilo").`, speech: 'Kitna? Matra bolein.' },
        mentions,
      };
    }
    let note;
    if (q.unit && q.unit !== itemObj.unit) note = `Unit assumed: ${itemObj.unit} for ${itemObj.name}`;
    return {
      kind: 'action',
      action: { type: stock.intent, itemId: item.id, qty: q.value },
      note,
      mentions,
    };
  }

  // ---- money domain ----
  if (money || cust.status !== 'none') {
    const amountQ = qtys.find((x) => x.unit === 'rs') || qtys.find((x) => x.unit === null);
    const amount = amountQ ? amountQ.value : undefined;

    if (cust.status === 'none') {
      if ((money && money.strength === 'strong') || (money && amount !== undefined)) {
        return {
          kind: 'unknown',
          unknown: {
            what: 'customer',
            heard: heard || clause,
            suggestions: suggest(heard.split(' ').filter(Boolean), ctx.customers),
          },
          mentions,
        };
      }
      return { kind: 'ignored', mentions };
    }

    if (!money && amount === undefined) return { kind: 'ignored', mentions };

    const held = { type: money ? money.intent : undefined, amount };
    if (cust.status === 'unique') held.customerId = cust.ids[0];
    const fin = finalizeMoney(held, cust.ids, heard || clause);
    if (fin.action) return { kind: 'action', action: fin.action, mentions };
    return { kind: 'pending', pending: fin.pending, mentions };
  }

  // ---- stock keyword without a recognizable item ----
  if (stock) {
    const q = qtys.find((x) => x.unit && x.unit !== 'rs');
    if (q || stock.strength === 'strong') {
      return {
        kind: 'unknown',
        unknown: {
          what: 'item',
          heard: heard || clause,
          suggestions: suggest(heard.split(' ').filter(Boolean), ctx.items),
        },
        mentions,
      };
    }
  }
  return { kind: 'ignored', mentions };
}

function emptyResult(normalized) {
  return {
    kind: 'ignored',
    actions: [],
    pending: null,
    unknowns: [],
    asks: [],
    notes: [],
    normalized,
    clauses: [],
    droppedPending: false,
    keepPending: false,
    mentions: { customers: [], items: [] },
  };
}

function finishKind(r) {
  if (r.actions.length) r.kind = 'actions';
  else if (r.pending) r.kind = 'pending';
  else if (r.unknowns.length) r.kind = 'unknown';
  else if (r.asks.length) r.kind = 'ask';
  else r.kind = 'ignored';
  return r;
}

/** Parse without considering any pending state. */
export function parseFresh(normalized, ctx) {
  const r = emptyResult(normalized);
  if (!normalized) return r;
  r.clauses = splitClauses(normalized);
  let summaryAdded = false;
  let undoAdded = false;
  for (const clause of r.clauses) {
    const c = parseClause(clause, ctx);
    r.mentions.customers.push(...c.mentions.customers);
    r.mentions.items.push(...c.mentions.items);
    if (c.note) r.notes.push(c.note);
    if (c.kind === 'action') {
      if (c.action.type === 'SUMMARY') {
        if (summaryAdded) continue;
        summaryAdded = true;
      }
      if (c.action.type === 'UNDO') {
        if (undoAdded) continue;
        undoAdded = true;
      }
      r.actions.push(c.action);
    } else if (c.kind === 'pending') {
      if (!r.pending) r.pending = c.pending;
      else r.notes.push('Ek baar mein ek hi sawaal — doosra hissa dobara bolein.');
    } else if (c.kind === 'unknown') {
      r.unknowns.push(c.unknown);
    } else if (c.kind === 'ask') {
      r.asks.push(c.ask);
    }
  }
  return finishKind(r);
}

/** True if the utterance is a "cancel" while a question is pending. */
export function isCancel(normalized) {
  if (detectIntents(normalized).UNDO) return true;
  return CANCEL_WORDS.some((w) => containsPhrase(normalized, w));
}

/**
 * Try to complete a pending action with a follow-up utterance ("Sharma", "jama", "200").
 * @param {string} normalized
 * @param {Pending} pending
 * @param {{customers:any[], items:any[]}} ctx
 * @returns {ParseResult|null} null if the utterance fills nothing
 */
export function resolvePending(normalized, pending, ctx) {
  const tokens = normalized.split(' ').filter(Boolean);
  const held = { ...pending.held };
  let filled = false;

  const qtys = extractQuantities(tokens);
  const numExclude = new Set();
  qtys.forEach((q) => {
    for (let i = q.start; i < q.end; i += 1) numExclude.add(i);
  });

  if (!held.customerId) {
    const cands = ctx.customers.filter((c) => pending.candidates.includes(c.id));
    const m = matchCustomer(tokens, cands, numExclude);
    if (m.status === 'unique') {
      held.customerId = m.ids[0];
      filled = true;
    }
  }
  if (!held.type) {
    const mi = moneyIntentOf(normalized);
    if (mi) {
      held.type = mi.intent;
      filled = true;
    }
  }
  if (held.amount == null) {
    const q = qtys.find((x) => x.unit === 'rs') || qtys.find((x) => x.unit === null);
    if (q) {
      held.amount = q.value;
      filled = true;
    }
  }
  if (!filled) return null;

  const r = emptyResult(normalized);
  r.clauses = [normalized];
  const fin = finalizeMoney(held, pending.candidates, pending.heard);
  if (fin.action) r.actions.push(fin.action);
  else r.pending = fin.pending;
  return finishKind(r);
}

/**
 * Pick a customer for a pending question (card tap).
 * @param {Pending} pending
 * @param {string} customerId
 */
export function resolvePendingWithCustomer(pending, customerId) {
  if (!pending || !pending.candidates.includes(customerId)) return null;
  const r = emptyResult('');
  const fin = finalizeMoney({ ...pending.held, customerId }, pending.candidates, pending.heard);
  if (fin.action) r.actions.push(fin.action);
  else r.pending = fin.pending;
  return finishKind(r);
}

/**
 * Main entry point.
 * @param {string} text raw transcript or typed command
 * @param {{customers:any[], items:any[], pending:Pending|null}} ctx
 * @returns {ParseResult}
 */
export function parseUtterance(text, ctx) {
  const normalized = normalize(text);
  if (!normalized) return emptyResult('');

  if (ctx.pending) {
    if (isCancel(normalized)) {
      const r = emptyResult(normalized);
      r.kind = 'cancelled';
      r.clauses = [normalized];
      return r;
    }
    const fresh = parseFresh(normalized, ctx);
    const known = new Set([...ctx.pending.candidates, ctx.pending.held.customerId].filter(Boolean));
    const mentionsOther =
      fresh.mentions.items.length > 0 || fresh.mentions.customers.some((id) => !known.has(id));
    if (!fresh.actions.length && !mentionsOther) {
      const resolved = resolvePending(normalized, ctx.pending, ctx);
      if (resolved) return resolved;
    }
    if (fresh.actions.length && fresh.actions.every((a) => a.type.startsWith('QUERY_')) && !fresh.pending) {
      return { ...fresh, keepPending: true };
    }
    if (fresh.kind !== 'ignored') return { ...fresh, droppedPending: true };
    return { ...fresh, keepPending: true };
  }

  return parseFresh(normalized, ctx);
}
