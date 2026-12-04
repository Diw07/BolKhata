/**
 * matcher.js — fuzzy entity resolution for customers and items. Pure, deterministic.
 *
 * Similarity = 1 − levenshtein / maxLen. Tokens shorter than 4 characters must match exactly
 * (so "dal" ≠ "kal", "tel" ≠ "tea"). THRESHOLD is tuned so that:
 *   imran/imraan 0.83 ✓   suresh/sureshh 0.86 ✓   verma/varma 0.80 ✓
 *   ramesh/suresh 0.50 ✗  chai/char 0.75 ✗        sharma/verma 0.50 ✗
 */

export const THRESHOLD = 0.78;

/** Words that never name a customer or item. */
export const STOPWORDS = new Set([
  'ke', 'ki', 'ka', 'ko', 'ne', 'se', 'pe', 'par', 'mein', 'me', 'naam', 'hai', 'hain', 'tha', 'thi',
  'the', 'aur', 'and', 'ji', 'bhai', 'bhaiya', 'please', 'plz', 'ho', 'kar', 'karo', 'do', 'de',
  'diye', 'diya', 'gaya', 'gayi', 'gai', 'gaye', 'wala', 'wali', 'ek', 'abhi', 'aaj', 'kal', 'batao',
  'bolo', 'sir', 'madam', 'ab', 'to', 'toh', 'bhi', 'is', 'us', 'ye', 'yeh', 'woh', 'wo', 'kya',
]);

/** @param {string} s */
export const canon = (s) => String(s || '').normalize('NFC').toLowerCase().trim();

/** Classic Levenshtein distance (iterative, two rows). */
export function levenshtein(a, b) {
  if (a === b) return 0;
  const A = Array.from(a);
  const B = Array.from(b);
  if (!A.length) return B.length;
  if (!B.length) return A.length;
  let prev = new Array(B.length + 1);
  let cur = new Array(B.length + 1);
  for (let j = 0; j <= B.length; j += 1) prev[j] = j;
  for (let i = 1; i <= A.length; i += 1) {
    cur[0] = i;
    for (let j = 1; j <= B.length; j += 1) {
      const cost = A[i - 1] === B[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[B.length];
}

/** 1 − lev/maxLen, in [0, 1]. */
export function similarity(a, b) {
  const x = canon(a);
  const y = canon(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  const maxLen = Math.max(Array.from(x).length, Array.from(y).length);
  return 1 - levenshtein(x, y) / maxLen;
}

/** Score a token against variants; short strings must match exactly. */
export function tokenScore(token, variants) {
  let best = 0;
  const t = canon(token);
  for (const v of variants) {
    const c = canon(v);
    if (t === c) return 1;
    if (Array.from(t).length < 4 || Array.from(c).length < 4) continue;
    const s = similarity(t, c);
    if (s > best) best = s;
  }
  return best >= THRESHOLD ? best : 0;
}

/**
 * @typedef {{ status:'unique'|'ambiguous'|'none', ids:string[], span:number[], score:number }} CustomerMatch
 */

/**
 * Resolve a customer from tokens. Full name (first + last adjacent) beats a single name.
 * @param {string[]} tokens
 * @param {Array<{id:string, first:string[], last:string[]}>} customers
 * @param {Set<number>} [exclude] token indices to skip (numbers, item words)
 * @returns {CustomerMatch}
 */
export function matchCustomer(tokens, customers, exclude = new Set()) {
  const usable = (i) => !exclude.has(i) && !STOPWORDS.has(tokens[i]);
  const scored = [];
  for (const c of customers) {
    let firstIdx = -1;
    let firstQ = 0;
    let lastIdx = -1;
    let lastQ = 0;
    let full = false;
    let fullQ = 0;
    for (let i = 0; i < tokens.length; i += 1) {
      if (!usable(i)) continue;
      const fq = tokenScore(tokens[i], c.first);
      const lq = tokenScore(tokens[i], c.last);
      if (fq > firstQ) {
        firstQ = fq;
        firstIdx = i;
      }
      if (lq > lastQ) {
        lastQ = lq;
        lastIdx = i;
      }
      if (fq && i + 1 < tokens.length && usable(i + 1)) {
        const lq2 = tokenScore(tokens[i + 1], c.last);
        if (lq2 && (fq + lq2) / 2 > fullQ) {
          full = true;
          fullQ = (fq + lq2) / 2;
        }
      }
    }
    let rank = 0;
    let quality = 0;
    let span = [];
    if (full) {
      rank = 3;
      quality = fullQ;
      span = [firstIdx, firstIdx + 1];
    } else if (firstQ && lastQ) {
      rank = 2;
      quality = (firstQ + lastQ) / 2;
      span = [firstIdx, lastIdx];
    } else if (firstQ || lastQ) {
      rank = 1;
      quality = Math.max(firstQ, lastQ);
      span = [firstQ >= lastQ ? firstIdx : lastIdx];
    }
    if (rank) scored.push({ id: c.id, rank, quality, span });
  }
  if (!scored.length) return { status: 'none', ids: [], span: [], score: 0 };
  const bestRank = Math.max(...scored.map((s) => s.rank));
  let top = scored.filter((s) => s.rank === bestRank);
  const bestQ = Math.max(...top.map((s) => s.quality));
  top = top.filter((s) => s.quality >= bestQ - 0.001);
  const span = Array.from(new Set(top.flatMap((s) => s.span))).sort((a, b) => a - b);
  if (top.length === 1) return { status: 'unique', ids: [top[0].id], span, score: bestQ };
  return { status: 'ambiguous', ids: top.map((s) => s.id), span, score: bestQ };
}

/**
 * Resolve an item by any alias (aliases can be multi-word: "chai patti", "toor dal").
 * Longer alias wins on a tie, so "chai patti" beats "chai".
 * @param {string[]} tokens
 * @param {Array<{id:string, aliases:string[]}>} items
 * @param {Set<number>} [exclude]
 * @returns {{ id:string, score:number, span:number[] } | null}
 */
export function matchItem(tokens, items, exclude = new Set()) {
  let best = null;
  for (const item of items) {
    for (const alias of item.aliases) {
      const parts = canon(alias).split(/\s+/).filter(Boolean);
      const n = parts.length;
      for (let i = 0; i + n <= tokens.length; i += 1) {
        let blocked = false;
        for (let k = i; k < i + n; k += 1) if (exclude.has(k) || STOPWORDS.has(tokens[k])) blocked = true;
        if (blocked) continue;
        const window = tokens.slice(i, i + n).join(' ');
        const s = tokenScore(window, [parts.join(' ')]);
        if (!s) continue;
        const cand = { id: item.id, score: s, span: Array.from({ length: n }, (_, k) => i + k), len: n };
        if (
          !best ||
          s > best.score + 0.001 ||
          (Math.abs(s - best.score) <= 0.001 && n > best.len)
        ) {
          best = cand;
        }
      }
    }
  }
  if (!best) return null;
  return { id: best.id, score: best.score, span: best.span };
}

/**
 * Suggest close customer/item names for an unrecognized phrase.
 * @param {string[]} heardTokens
 * @param {Array<{name:string, first?:string[], last?:string[], aliases?:string[]}>} entities
 * @param {number} [limit]
 */
export function suggest(heardTokens, entities, limit = 2) {
  const scored = entities
    .map((e) => {
      const variants = [...(e.first || []), ...(e.last || []), ...(e.aliases || [])];
      let best = 0;
      for (const t of heardTokens) for (const v of variants) best = Math.max(best, similarity(t, v));
      return { name: e.name, score: best };
    })
    .filter((s) => s.score >= 0.45)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.name);
}
