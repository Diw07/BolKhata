/**
 * commands.js — turns a ParseResult into reducer actions + user feedback (speech, pills).
 * Pure: takes the current state and a context {now, newId, source}; never touches the DOM.
 * Clamping (stock ≥ 0, jama ≤ pending) happens here, so every entry stores the exact delta applied
 * and undo is an exact inverse.
 */
import { parseUtterance, resolvePendingWithCustomer } from '../utils/voiceParser.js';
import { reducer } from './reducer.js';
import { REORDER_BUFFER_RATIO, STOCK_STEP, OVERDUE_DAYS } from '../config.js';
import { inr, fmtNum, fmtQty, unitWord, dayLabel, isSameDay, rateLabel, daysSince } from '../utils/format.js';

export const NOISE_TEXT = 'Ignored background chatter — no ledger action detected';
const LEDGER_TYPES = new Set(['UDHAAR', 'JAMA', 'STOCK_OUT', 'STOCK_IN', 'SET_PRICE', 'ADD_CUSTOMER', 'ADD_ITEM']);
const round3 = (n) => Math.round(n * 1000) / 1000;
const eq = (a, b) => Math.abs(Number(a) - Number(b)) < 1e-6;
const NUM_WORDS = { 2: 'Do', 3: 'Teen', 4: 'Chaar', 5: 'Paanch' };

/** Monotonic id factory: makeIdFactory()('g') → "g-lx3k2-0". */
export function makeIdFactory() {
  let n = 0;
  return (prefix = 'id') => `${prefix}-${Date.now().toString(36)}-${(n++).toString(36)}`;
}

const cap = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);
const firstName = (c) => c.name.split(' ')[0];
const lastName = (c) => c.name.split(' ').slice(1).join(' ');

/* ------------------------------------------------------------------ summary */

/**
 * @param {object} state
 * @param {number} now
 */
export function computeSummary(state, now = Date.now()) {
  const pendingTotal = state.customers.reduce((s, c) => s + c.balance, 0);
  let collectedToday = 0;
  let udhaarToday = 0;
  for (const g of state.activity) {
    if (g.undone || g.kind === 'undo') continue;
    if (!isSameDay(g.ts, now)) continue;
    for (const e of g.entries) {
      if (e.tag === 'JAMA') collectedToday += e.amount;
      if (e.tag === 'UDHAAR') udhaarToday += e.amount;
    }
  }
  const reorder = state.items
    .filter((i) => i.stock < i.min)
    .map((i) => ({
      ...i,
      need: Math.ceil(round3(i.min - i.stock)) + Math.ceil(i.min * REORDER_BUFFER_RATIO),
    }));
  const debtors = state.customers.filter((c) => c.balance > 0).sort((a, b) => b.balance - a.balance);
  const overdue = overdueCustomers(state, now);
  return { pendingTotal, collectedToday, udhaarToday, reorder, debtors, overdue };
}

function summarySpeech(s) {
  const names = s.reorder.map((r) => r.local);
  const list =
    names.length > 3 ? `${names.slice(0, 3).join(', ')} aur ${names.length - 3} cheezein` : names.join(', ');
  return (
    `Aaj ka total udhaar ${s.pendingTotal} rupaye. ` +
    (names.length ? `Kal mangwana: ${list}.` : 'Kal kuch nahi mangwana.')
  );
}

/* ------------------------------------------------------------------ overdue */

/** Customers whose current udhaar has been open for OVERDUE_DAYS or more, oldest first. */
export function overdueCustomers(state, now = Date.now()) {
  return state.customers
    .filter((c) => c.balance > 0 && typeof c.since === 'number')
    .map((c) => ({ customer: c, days: daysSince(c.since, now) }))
    .filter((o) => o.days >= OVERDUE_DAYS)
    .sort((x, y) => y.days - x.days);
}

/* ------------------------------------------------------------------ questions */

/**
 * Answer a QUERY_* action from the current state. Never writes to the ledger.
 * @returns {{speech:string, pills:object[], touched:{customers:string[], items:string[]}}}
 */
export function answerQuery(state, a, now = Date.now()) {
  const touched = { customers: [], items: [] };
  const pills = [];
  const owes = (c) =>
    c.balance > 0 ? `${c.name} ka ${c.balance} rupaye baaki hai` : `${c.name} ka koi udhaar baaki nahi`;

  if (a.type === 'QUERY_BALANCE') {
    const cs = a.customerIds.map((id) => state.customers.find((c) => c.id === id)).filter(Boolean);
    cs.forEach((c) => {
      touched.customers.push(c.id);
      const age = c.balance > 0 && c.since ? daysSince(c.since, now) : 0;
      pills.push({
        tone: 'ok',
        text: `${c.name}: ${c.balance > 0 ? `${inr(c.balance)} baaki` : 'hisaab saaf'}${age >= OVERDUE_DAYS ? ` · ${age} din se` : ''}`,
      });
    });
    const head = cs.length > 1 ? `${NUM_WORDS[cs.length] || cs.length} ${firstName(cs[0])} hain. ` : '';
    return { speech: `${head}${cs.map(owes).join('. ')}.`, pills, touched };
  }

  if (a.type === 'QUERY_STOCK' || a.type === 'QUERY_PRICE') {
    const it0 = state.items.find((x) => x.id === a.itemId);
    const it = it0 && { ...it0, local: cap(it0.local) };
    if (!it) return { speech: 'Saamaan nahi mila.', pills: [{ tone: 'error', text: 'Item nahi mila' }], touched };
    touched.items.push(it.id);
    if (a.type === 'QUERY_PRICE') {
      const speech = it.price > 0
        ? `${it.local} ka rate ${fmtNum(it.price)} rupaye ${unitWord(it.unit)} hai.`
        : `${it.local} ka rate set nahi hai.`;
      pills.push({ tone: 'ok', text: `${it.name}: ${rateLabel(it.price, it.unit) || 'rate nahi'}` });
      return { speech, pills, touched };
    }
    const low = it.stock < it.min;
    const speech =
      `${it.local} ${fmtNum(it.stock)} ${unitWord(it.unit)} bachi hai.` +
      (it.stock <= 0 ? ' Stock khatam — mangwana padega.' : low ? ` Minimum ${fmtNum(it.min)} hai, mangwana padega.` : '');
    pills.push({
      tone: low ? 'warn' : 'ok',
      text: `${it.name}: ${fmtQty(it.stock, it.unit)} stock${low ? ` · LOW (min ${fmtQty(it.min, it.unit)})` : ''}`,
    });
    return { speech, pills, touched };
  }

  if (a.type === 'QUERY_TOP') {
    const top = state.customers.filter((c) => c.balance > 0).sort((x, y) => y.balance - x.balance).slice(0, 3);
    if (!top.length) return { speech: 'Kisi ka udhaar baaki nahi.', pills: [{ tone: 'ok', text: 'Sabka hisaab saaf' }], touched };
    top.forEach((c) => touched.customers.push(c.id));
    pills.push({ tone: 'ok', text: `Sabse zyada: ${top.map((c) => `${c.name} ${inr(c.balance)}`).join(' · ')}` });
    return { speech: `Sabse zyada udhaar ${top[0].name} ka, ${top[0].balance} rupaye.`, pills, touched };
  }

  if (a.type === 'QUERY_OVERDUE') {
    const old = overdueCustomers(state, now);
    if (!old.length) {
      return { speech: `${OVERDUE_DAYS} din se purana koi udhaar nahi.`, pills: [{ tone: 'ok', text: `Koi ${OVERDUE_DAYS}+ din purana baaki nahi` }], touched };
    }
    old.forEach((o) => touched.customers.push(o.customer.id));
    pills.push({
      tone: 'warn',
      text: `Purane baaki (${OVERDUE_DAYS}+ din): ${old.map((o) => `${o.customer.name} ${inr(o.customer.balance)} · ${o.days} din`).join(' · ')}`,
    });
    const names = old.slice(0, 3).map((o) => `${o.customer.name} ${o.days} din se`).join(', ');
    return {
      speech: `${old.length} logon ka udhaar ${OVERDUE_DAYS} din se purana hai: ${names}${old.length > 3 ? ' aur baaki' : ''}.`,
      pills,
      touched,
    };
  }
  return { speech: '', pills, touched };
}

/* ------------------------------------------------------------------ pending */

function pendingTexts(p, state) {
  const cands = p.candidates.map((id) => state.customers.find((c) => c.id === id)).filter(Boolean);
  if (p.reason === 'AMBIGUOUS_CUSTOMER') {
    const sameFirst = cands.every((c) => firstName(c) === firstName(cands[0]));
    const n = NUM_WORDS[cands.length] || String(cands.length);
    const options = (sameFirst ? cands.map(lastName) : cands.map((c) => c.name)).join(' ya ');
    const who = sameFirst ? `${n} ${firstName(cands[0])} hain` : `${n} naam milte hain`;
    const speech = `${who} — ${options}? Naam bolein ya tap karein.`;
    return { speech, pill: speech };
  }
  const c = state.customers.find((x) => x.id === p.held.customerId);
  const name = c ? c.name : 'Customer';
  if (p.reason === 'MISSING_INTENT') {
    return { speech: 'Udhaar ya jama?', pill: `${name} ${inr(p.held.amount)} — udhaar ya jama?` };
  }
  return {
    speech: 'Kitne rupaye?',
    pill: `${name} ${p.held.type === 'JAMA' ? 'jama' : 'udhaar'} — kitne rupaye?`,
  };
}

/* ------------------------------------------------------------------ ledger group */

/**
 * Build one undoable group from UDHAAR/JAMA/STOCK actions (a multi-intent utterance = one group).
 */
export function buildLedgerGroup(state, actions, phrase, ctx) {
  const bal = new Map(state.customers.map((c) => [c.id, c.balance]));
  const opened = new Map(state.customers.map((c) => [c.id, c.since ?? null]));
  const stk = new Map(state.items.map((i) => [i.id, i.stock]));
  const entries = [];
  const pills = [];
  const custParts = [];
  const stockParts = [];
  const extra = [];
  const touched = { customers: [], items: [] };
  const dl = dayLabel(ctx.now);
  const prc = new Map();

  /** Remove stock (clamped at 0). `speak` adds "chini 2 kilo kam" to the spoken summary. */
  function stockOut(it, q, speak) {
    const cur = stk.get(it.id);
    const next = Math.max(0, round3(cur - q));
    if (q > cur) {
      pills.push({ tone: 'warn', text: `${it.name}: stock sirf ${fmtQty(cur, it.unit)} tha — 0 par clamp kiya` });
      extra.push('Stock khatam ho gaya.');
    } else if (next < it.min && cur >= it.min) {
      pills.push({ tone: 'warn', text: `${it.name} ab LOW STOCK — min ${fmtQty(it.min, it.unit)}` });
    }
    if (speak) stockParts.push(`${it.local} ${fmtNum(q)} ${unitWord(it.unit)} kam`);
    stk.set(it.id, next);
    entries.push({
      id: ctx.newId('e'),
      tag: 'STOCK_OUT',
      kind: 'item',
      targetId: it.id,
      label: `${it.name} (${it.local})`,
      qty: q,
      unit: it.unit,
      delta: round3(next - cur),
    });
    touched.items.push(it.id);
  }

  for (const a of actions) {
    if (a.type === 'UDHAAR' || a.type === 'JAMA') {
      const c = state.customers.find((x) => x.id === a.customerId);
      if (!c) continue;
      const amt = Math.round(a.amount);
      if (!(amt > 0)) {
        pills.push({ tone: 'warn', text: `${c.name}: rakam 0 — kuch nahi likha` });
        continue;
      }
      if (a.type === 'UDHAAR') {
        const goodsItem = a.goods && state.items.find((x) => x.id === a.goods.itemId);
        const goodsQty = goodsItem ? round3(a.goods.qty) : 0;
        const wasClear = bal.get(c.id) <= 0;
        bal.set(c.id, bal.get(c.id) + amt);
        const entry = {
          id: ctx.newId('e'),
          tag: 'UDHAAR',
          kind: 'customer',
          targetId: c.id,
          label: c.name,
          amount: amt,
          delta: amt,
          note: goodsItem
            ? `${fmtQty(goodsQty, goodsItem.unit)} ${goodsItem.local}, ${inr(amt)} udhaar, ${dl}`
            : `${inr(amt)} udhaar, ${dl}`,
          prevNote: c.note,
        };
        if (wasClear) {
          entry.since = ctx.now;
          entry.prevSince = opened.get(c.id);
          opened.set(c.id, ctx.now);
        }
        if (goodsItem) {
          entry.goods = { itemId: goodsItem.id, qty: goodsQty, unit: goodsItem.unit, price: a.goods.price };
        }
        entries.push(entry);
        if (goodsItem && goodsQty > 0) {
          custParts.push(
            `${c.name}: ${fmtNum(goodsQty)} ${unitWord(goodsItem.unit)} ${goodsItem.local}, ${amt} rupaye udhaar likh diya`,
          );
          if (a.goods.price) {
            pills.push({
              tone: 'ok',
              text: `${fmtQty(goodsQty, goodsItem.unit)} ${goodsItem.local} × ${rateLabel(a.goods.price, goodsItem.unit)} = ${inr(amt)} udhaar`,
            });
          }
          stockOut(goodsItem, goodsQty, false);
        } else {
          custParts.push(`${c.name}: ${amt} rupaye udhaar likh diya`);
        }
      } else {
        const b = bal.get(c.id);
        const applied = Math.min(amt, b);
        const excess = amt - applied;
        if (applied <= 0) {
          pills.push({ tone: 'warn', text: `${c.name}: koi udhaar baaki nahi — ${inr(amt)} jama nahi kiya` });
          custParts.push(`${c.name} ka koi udhaar baaki nahi`);
          continue;
        }
        bal.set(c.id, b - applied);
        const jamaEntry = {
          id: ctx.newId('e'),
          tag: 'JAMA',
          kind: 'customer',
          targetId: c.id,
          label: c.name,
          amount: applied,
          requested: amt,
          delta: -applied,
          note: `${inr(applied)} jama, ${dl}`,
          prevNote: c.note,
        };
        if (b - applied <= 0) {
          jamaEntry.since = null;
          jamaEntry.prevSince = opened.get(c.id);
          opened.set(c.id, null);
        }
        entries.push(jamaEntry);
        custParts.push(`${c.name}: ${applied} rupaye jama ho gaye`);
        if (excess > 0) {
          pills.push({
            tone: 'warn',
            text: `${inr(excess)} zyada bola — sirf ${inr(applied)} jama kiya (baaki tha). Khata ab saaf.`,
          });
          extra.push(`${excess} rupaye zyada the.`);
        }
      }
      touched.customers.push(c.id);
    } else if (a.type === 'STOCK_OUT' || a.type === 'STOCK_IN') {
      const it = state.items.find((x) => x.id === a.itemId);
      if (!it) continue;
      const q = round3(a.qty);
      if (!(q > 0)) continue;
      if (a.type === 'STOCK_OUT') {
        stockOut(it, q, true);
      } else {
        const cur = stk.get(it.id);
        const next = round3(cur + q);
        stockParts.push(`${it.local} ${fmtNum(q)} ${unitWord(it.unit)} add`);
        stk.set(it.id, next);
        entries.push({
          id: ctx.newId('e'),
          tag: 'STOCK_IN',
          kind: 'item',
          targetId: it.id,
          label: `${it.name} (${it.local})`,
          qty: q,
          unit: it.unit,
          delta: round3(next - cur),
        });
        touched.items.push(it.id);
      }
    } else if (a.type === 'ADD_CUSTOMER') {
      const id = ctx.newId('c');
      const c = { id, phone: '', balance: 0, since: null, note: `Naya khata, ${dl}`, ...a.customer };
      entries.push({ id: ctx.newId('e'), tag: 'NEW', kind: 'customer', targetId: id, label: c.name, delta: 0, created: c });
      custParts.push(`${c.name} ka naya khata khul gaya`);
      pills.push({ tone: 'ok', text: `Naya customer: ${c.name} — phone number nahi hai (WhatsApp mein contact chun sakte hain)` });
      touched.customers.push(id);
    } else if (a.type === 'ADD_ITEM') {
      const id = ctx.newId('i');
      const it = { id, ...a.item };
      entries.push({ id: ctx.newId('e'), tag: 'NEW', kind: 'item', targetId: id, label: `${it.name} (${it.local})`, unit: it.unit, delta: 0, created: it });
      stockParts.push(
        `${it.local} stock mein jud gaya${it.stock ? `, ${fmtNum(it.stock)} ${unitWord(it.unit)}` : ''}${it.price ? `, rate ${fmtNum(it.price)} rupaye` : ''}`,
      );
      pills.push({
        tone: 'ok',
        text: `Naya item: ${it.name} · ${fmtQty(it.stock, it.unit)} · min ${fmtQty(it.min, it.unit)} · ${rateLabel(it.price, it.unit) || 'rate nahi'}`,
      });
      touched.items.push(id);
    } else if (a.type === 'SET_PRICE') {
      const it = state.items.find((x) => x.id === a.itemId);
      if (!it) continue;
      const price = Math.round(a.price * 100) / 100;
      const prev = prc.has(it.id) ? prc.get(it.id) : it.price ?? null;
      if (!(price > 0)) continue;
      if (prev === price) {
        pills.push({ tone: 'muted', text: `${it.name}: rate pehle se ${rateLabel(price, it.unit)}` });
        stockParts.push(`${it.local} ka rate pehle se ${fmtNum(price)} rupaye`);
        continue;
      }
      prc.set(it.id, price);
      entries.push({
        id: ctx.newId('e'),
        tag: 'RATE',
        kind: 'item',
        targetId: it.id,
        label: `${it.name} (${it.local})`,
        delta: 0,
        unit: it.unit,
        price,
        prevPrice: prev,
      });
      stockParts.push(`${it.local} ka rate ${fmtNum(price)} rupaye ${unitWord(it.unit)}`);
      pills.push({
        tone: 'ok',
        text: `Rate: ${it.name} ${prev ? `${rateLabel(prev, it.unit)} → ` : ''}${rateLabel(price, it.unit)}`,
      });
      touched.items.push(it.id);
    }
  }

  let speech = '';
  if (custParts.length) {
    speech = custParts.join('. ') + (stockParts.length ? `, ${stockParts.join(', ')}` : '') + '.';
  } else if (stockParts.length) {
    const s = stockParts.join(', ');
    speech = `${s.charAt(0).toUpperCase()}${s.slice(1)}.`;
  }
  if (extra.length) speech = `${speech} ${extra.join(' ')}`.trim();

  if (!entries.length) return { group: null, speech, pills, touched };
  const group = {
    id: ctx.newId('g'),
    ts: ctx.now,
    phrase,
    source: ctx.source || 'typed',
    kind: 'ledger',
    seeded: false,
    undone: false,
    entries,
  };
  if (pills.length === 0) {
    pills.push({ tone: 'ok', text: entries.length > 1 ? `${entries.length} entries likhi — ek group` : 'Entry likh di' });
  }
  return { group, speech, pills, touched };
}

/* ------------------------------------------------------------------ undo */

/**
 * Exact inverse of a group. Undoing a ledger group also retires any corrections made to it.
 * @param {object} state
 * @param {string} groupId
 */
export function buildUndoGroup(state, groupId, phrase, ctx, { isLast = false } = {}) {
  const g = state.activity.find((x) => x.id === groupId);
  const touched = { customers: [], items: [] };
  if (!g) return { group: null, speech: 'Entry nahi mili.', pills: [{ tone: 'warn', text: 'Entry nahi mili' }], touched };
  if (g.seeded) {
    return {
      group: null,
      speech: 'Purani demo entry cancel nahi ho sakti.',
      pills: [{ tone: 'muted', text: 'Seeded demo entries are view-only and cannot be undone' }],
      touched,
    };
  }
  if (g.undone || g.kind === 'undo') {
    return { group: null, speech: 'Yeh entry pehle hi cancel hai.', pills: [{ tone: 'muted', text: 'Already undone' }], touched };
  }

  // A new customer/item can only be removed while nothing else refers to it.
  for (const e of g.entries.filter((x) => x.tag === 'NEW')) {
    const used = state.activity.some(
      (x) => x.id !== g.id && !x.undone && x.kind !== 'undo' && x.entries.some((y) => y.targetId === e.targetId),
    );
    if (used) {
      return {
        group: null,
        speech: `${e.label} ki doosri entries hain — pehle unhe cancel karein.`,
        pills: [{ tone: 'warn', text: `${e.label}: baad ki entries pehle cancel karein, phir hataayein` }],
        touched,
      };
    }
  }

  const stk = new Map(state.items.map((i) => [i.id, i.stock]));
  const entries = [];
  const patches = [];
  const marks = [g.id];

  for (const e of g.entries) {
    let d;
    if (e.tag === 'NEW') {
      entries.push({ id: ctx.newId('e'), tag: 'UNDO', undoOf: 'NEW', kind: e.kind, targetId: e.targetId, label: e.label, delta: 0, removes: true });
      continue;
    }
    if (e.kind === 'item') {
      const cur = stk.get(e.targetId);
      const next = Math.max(0, round3(cur - e.delta));
      d = round3(next - cur);
      stk.set(e.targetId, next);
      touched.items.push(e.targetId);
    } else {
      d = -e.delta;
      touched.customers.push(e.targetId);
    }
    const inv = {
      id: ctx.newId('e'),
      tag: 'UNDO',
      kind: e.kind,
      targetId: e.targetId,
      label: e.label,
      delta: d,
      unit: e.unit,
      undoOf: e.tag,
    };
    if (e.kind === 'customer') {
      inv.amount = Math.abs(d);
      if (g.kind !== 'correction' && typeof e.prevNote === 'string') inv.note = e.prevNote;
      if (e.since !== undefined) {
        inv.since = e.prevSince ?? null;
        inv.prevSince = e.since;
      }
    } else {
      inv.qty = Math.abs(d);
      if (e.tag === 'RATE') {
        inv.price = e.prevPrice ?? null;
        inv.prevPrice = e.price;
      }
    }
    entries.push(inv);
    if (g.kind === 'correction') {
      patches.push({
        groupId: e.targetGroupId,
        entryId: e.targetEntryId,
        set: { [e.field]: e.prevAmount, delta: e.prevDelta, correctedFrom: e.prevCorrectedFrom },
      });
    }
  }
  if (g.kind !== 'correction') {
    state.activity
      .filter((x) => x.kind === 'correction' && !x.undone && x.targetGroupId === g.id)
      .forEach((x) => marks.push(x.id));
  }

  const group = {
    id: ctx.newId('g'),
    ts: ctx.now,
    phrase,
    source: ctx.source || 'typed',
    kind: 'undo',
    seeded: false,
    undone: false,
    targetGroupId: g.id,
    entries,
    patches,
    marksUndone: marks,
  };
  return {
    group,
    speech: isLast ? 'Pichli entry cancel kar di gayi.' : 'Entry cancel kar di gayi.',
    pills: [{ tone: 'ok', text: `Undo: “${g.phrase}”` }],
    touched,
  };
}

/** Most recent group that can be undone (not seeded, not already undone, not an undo). */
export function lastUndoableGroup(state) {
  return state.activity.find((g) => !g.seeded && !g.undone && g.kind !== 'undo') || null;
}

/* ------------------------------------------------------------------ correction */

/** "X nahi Y tha": fix the last entry if its amount (or qty) equals X. */
export function buildCorrection(state, from, to, phrase, ctx) {
  const touched = { customers: [], items: [] };
  let last = lastUndoableGroup(state);
  if (last && last.kind === 'correction') {
    last = state.activity.find((g) => g.id === last.targetGroupId && !g.undone) || null;
  }
  const miss = (speech, text) => ({ group: null, speech, pills: [{ tone: 'warn', text }], touched });
  if (!last) return miss('Sudhaarne ke liye koi entry nahi hai.', 'Sudhaarne ke liye koi entry nahi');

  const e =
    last.entries.find((x) => x.kind === 'customer' && eq(x.amount, from)) ||
    last.entries.find((x) => x.kind === 'item' && eq(x.qty, from));
  if (!e) {
    return miss(`Pichli entry ${fmtNum(from)} ki nahi thi.`, `Pichli entry ${fmtNum(from)} ki nahi thi — kuch nahi badla`);
  }

  const pills = [];
  let field;
  let newAmount;
  let d;
  let newDelta;
  if (e.kind === 'customer') {
    field = 'amount';
    const c = state.customers.find((x) => x.id === e.targetId);
    if (e.tag === 'UDHAAR') {
      newAmount = Math.round(to);
      d = newAmount - e.amount;
      newDelta = newAmount;
    } else {
      const maxApplicable = c.balance + e.amount;
      newAmount = Math.min(Math.round(to), maxApplicable);
      if (Math.round(to) > newAmount) {
        pills.push({ tone: 'warn', text: `Sirf ${inr(newAmount)} tak jama ho sakta tha — utna hi rakha` });
      }
      d = -(newAmount - e.amount);
      newDelta = -newAmount;
    }
    touched.customers.push(e.targetId);
  } else {
    field = 'qty';
    const it = state.items.find((x) => x.id === e.targetId);
    const before = round3(it.stock - e.delta);
    const newStock = e.tag === 'STOCK_OUT' ? Math.max(0, round3(before - to)) : round3(before + to);
    newAmount = round3(to);
    d = round3(newStock - it.stock);
    newDelta = round3(newStock - before);
    touched.items.push(e.targetId);
  }

  let sinceFix;
  if (e.kind === 'customer') {
    const c = state.customers.find((x) => x.id === e.targetId);
    const after = c.balance + d;
    if (c.balance <= 0 && after > 0) sinceFix = { since: e.prevSince ?? last.ts, prevSince: c.since ?? null };
    else if (c.balance > 0 && after <= 0) sinceFix = { since: null, prevSince: c.since ?? null };
  }

  const entry = {
    ...sinceFix,
    id: ctx.newId('e'),
    tag: 'SUDHAAR',
    kind: e.kind,
    targetId: e.targetId,
    label: e.label,
    unit: e.unit,
    delta: d,
    field,
    from: e[field],
    to: newAmount,
    targetGroupId: last.id,
    targetEntryId: e.id,
    prevAmount: e[field],
    prevDelta: e.delta,
    prevCorrectedFrom: e.correctedFrom,
  };
  const group = {
    id: ctx.newId('g'),
    ts: ctx.now,
    phrase,
    source: ctx.source || 'typed',
    kind: 'correction',
    seeded: false,
    undone: false,
    targetGroupId: last.id,
    entries: [entry],
    patches: [
      {
        groupId: last.id,
        entryId: e.id,
        set: { [field]: newAmount, delta: newDelta, correctedFrom: e.correctedFrom ?? e[field] },
      },
    ],
  };
  const label = e.kind === 'customer' ? e.label : e.label.replace(/^.*\((.*)\)$/, '$1');
  const speech =
    e.kind === 'customer'
      ? `Theek kiya: ${label}, ${fmtNum(from)} nahi ${newAmount} rupaye.`
      : `Theek kiya: ${label} ${fmtNum(newAmount)} ${unitWord(e.unit)}.`;
  pills.unshift({ tone: 'ok', text: `Sudhaar: ${fmtNum(from)} → ${fmtNum(newAmount)} (${e.label})` });
  return { group, speech, pills, touched };
}

/* ------------------------------------------------------------------ main planner */

/**
 * @typedef {{ heard:string, speech:string, pills:{tone:'ok'|'warn'|'muted'|'error'|'amber', text:string}[],
 *   openSummary:boolean, touched:{customers:string[], items:string[]}, kind:string }} Feedback
 */

/**
 * @param {object} state
 * @param {object} result ParseResult
 * @param {string} text the phrase as heard/typed
 * @param {{now:number, newId:Function, source?:string}} ctx
 * @returns {{ actions:object[], feedback:Feedback }}
 */
export function planFromResult(state, result, text, ctx) {
  const actions = [];
  const speech = [];
  const pills = [];
  const touched = { customers: new Set(), items: new Set() };
  let sim = state;
  let openSummary = false;
  const push = (a) => {
    actions.push(a);
    sim = reducer(sim, a);
  };
  const touch = (t) => {
    t.customers.forEach((id) => touched.customers.add(id));
    t.items.forEach((id) => touched.items.add(id));
  };

  const resolvedFollowUp = state.pending && !result.droppedPending && result.kind !== 'cancelled' && !result.keepPending;
  const phrase = resolvedFollowUp ? `${state.pending.utterance} → ${text}` : text;

  if (result.kind === 'cancelled') {
    push({ type: 'SET_PENDING', pending: null });
    return {
      actions,
      feedback: {
        heard: text,
        speech: 'Theek hai, sawaal cancel. Koi entry nahi badli.',
        pills: [{ tone: 'muted', text: 'Pending question cancelled — no ledger entry changed' }],
        openSummary: false,
        touched: { customers: [], items: [] },
        kind: 'cancelled',
      },
    };
  }

  const ledger = result.actions.filter((a) => LEDGER_TYPES.has(a.type));
  const control = result.actions.filter((a) => !LEDGER_TYPES.has(a.type));

  if (ledger.length) {
    const g = buildLedgerGroup(sim, ledger, phrase, ctx);
    if (g.group) push({ type: 'APPLY_GROUP', group: g.group });
    if (g.speech) speech.push(g.speech);
    pills.push(...g.pills);
    touch(g.touched);
  }

  for (const a of control) {
    if (a.type === 'UNDO') {
      const target = lastUndoableGroup(sim);
      if (!target) {
        speech.push('Cancel karne ke liye koi nayi entry nahi hai.');
        pills.push({ tone: 'muted', text: 'Nothing to undo (seeded entries are view-only)' });
        continue;
      }
      const u = buildUndoGroup(sim, target.id, phrase, ctx, { isLast: true });
      if (u.group) push({ type: 'APPLY_GROUP', group: u.group });
      speech.push(u.speech);
      pills.push(...u.pills);
      touch(u.touched);
    } else if (a.type === 'CORRECTION') {
      const c = buildCorrection(sim, a.from, a.to, phrase, ctx);
      if (c.group) push({ type: 'APPLY_GROUP', group: c.group });
      speech.push(c.speech);
      pills.push(...c.pills);
      touch(c.touched);
    } else if (a.type.startsWith('QUERY_')) {
      const q = answerQuery(sim, a, ctx.now);
      speech.push(q.speech);
      pills.push(...q.pills);
      touch(q.touched);
    } else if (a.type === 'SUMMARY') {
      openSummary = true;
      speech.push(summarySpeech(computeSummary(sim, ctx.now)));
      pills.push({ tone: 'ok', text: 'End-of-day hisaab khola' });
    }
  }

  if (result.pending) {
    const utterance = state.pending && !result.droppedPending ? state.pending.utterance : text;
    const p = { ...result.pending, utterance };
    push({ type: 'SET_PENDING', pending: p });
    const t = pendingTexts(p, sim);
    speech.push(t.speech);
    pills.push({ tone: 'amber', text: t.pill });
  } else if (state.pending && !result.keepPending) {
    push({ type: 'SET_PENDING', pending: null });
    if (result.droppedPending) pills.push({ tone: 'muted', text: 'Pichla sawaal chhod diya — naya command chalaya' });
  }

  if (result.unknowns.length) {
    for (const u of result.unknowns) {
      const sug = u.suggestions.length ? ` — shayad: ${u.suggestions.join(', ')}` : '';
      pills.push({ tone: 'error', text: `Naam nahi mila: ${u.heard}${sug}` });
    }
    speech.push(result.unknowns[0].what === 'item' ? 'Saamaan nahi mila.' : 'Naam nahi mila.');
  }
  for (const a of result.asks) {
    pills.push({ tone: 'warn', text: a.text });
    speech.push(a.speech);
  }
  for (const n of result.notes) pills.push({ tone: 'muted', text: n });

  if (result.kind === 'ignored') {
    pills.push({ tone: 'muted', text: NOISE_TEXT });
    if (result.keepPending && state.pending) pills.push({ tone: 'amber', text: pendingTexts(state.pending, state).pill });
  }

  return {
    actions,
    feedback: {
      heard: text,
      speech: speech.filter(Boolean).join(' '),
      pills,
      openSummary,
      touched: { customers: [...touched.customers], items: [...touched.items] },
      kind: result.kind,
    },
  };
}

/** Parse + plan a spoken/typed/chip command. */
export function planCommand(state, text, ctx) {
  const result = parseUtterance(text, {
    customers: state.customers,
    items: state.items,
    pending: state.pending,
  });
  return planFromResult(state, result, text, ctx);
}

/** Card tap while a disambiguation is pending. */
export function planPick(state, customerId, ctx) {
  const c = state.customers.find((x) => x.id === customerId);
  const result = resolvePendingWithCustomer(state.pending, customerId);
  if (!result || !c) {
    return {
      actions: [],
      feedback: {
        heard: '',
        speech: '',
        pills: [{ tone: 'muted', text: 'Koi sawaal pending nahi' }],
        openSummary: false,
        touched: { customers: [], items: [] },
        kind: 'ignored',
      },
    };
  }
  return planFromResult(state, result, `[tap] ${c.name}`, ctx);
}

/** Per-entry Undo button. */
export function planUndo(state, groupId, ctx) {
  const target = state.activity.find((g) => g.id === groupId);
  const u = buildUndoGroup(state, groupId, `Undo: ${target ? target.phrase : ''}`, ctx, {
    isLast: lastUndoableGroup(state)?.id === groupId,
  });
  return {
    actions: u.group ? [{ type: 'APPLY_GROUP', group: u.group }] : [],
    feedback: {
      heard: '',
      speech: u.speech,
      pills: u.pills,
      openSummary: false,
      touched: u.touched,
      kind: u.group ? 'actions' : 'ignored',
    },
  };
}

/** +/- quick-adjust buttons on the stock column. */
export function planManualStock(state, itemId, sign, ctx) {
  const it = state.items.find((x) => x.id === itemId);
  const none = (text) => ({
    actions: [],
    feedback: { heard: '', speech: '', pills: [{ tone: 'muted', text }], openSummary: false, touched: { customers: [], items: [] }, kind: 'ignored' },
  });
  if (!it) return none('Item nahi mila');
  if (sign < 0 && it.stock <= 0) return none(`${it.name}: stock pehle se 0`);
  const step = sign < 0 ? Math.min(STOCK_STEP, it.stock) : STOCK_STEP;
  const phrase = `${sign > 0 ? '+' : '−'}${fmtQty(step, it.unit)} ${it.local} (button)`;
  const g = buildLedgerGroup(
    state,
    [{ type: sign > 0 ? 'STOCK_IN' : 'STOCK_OUT', itemId, qty: step }],
    phrase,
    { ...ctx, source: 'manual' },
  );
  return {
    actions: g.group ? [{ type: 'APPLY_GROUP', group: g.group }] : [],
    feedback: { heard: '', speech: '', pills: g.pills, openSummary: false, touched: g.touched, kind: 'actions' },
  };
}

/** Apply a plan's actions to a state (used by tests and the store). */
export const applyPlan = (state, plan) => plan.actions.reduce(reducer, state);
