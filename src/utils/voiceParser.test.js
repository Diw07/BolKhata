import { describe, it, expect, beforeEach } from 'vitest';
import { buildSeedState } from '../data/seed.js';
import { planCommand, planPick, planUndo, applyPlan, computeSummary, makeIdFactory, NOISE_TEXT } from '../state/commands.js';
import { parseUtterance, normalize, splitClauses } from './voiceParser.js';
import { parseNumberText, extractQuantities } from './numberWords.js';
import { similarity, matchCustomer, THRESHOLD } from './matcher.js';

const NOW = new Date(2026, 10, 30, 18, 0, 0).getTime();

let state;
let newId;

function run(text, source = 'typed') {
  const plan = planCommand(state, text, { now: NOW, newId, source });
  state = applyPlan(state, plan);
  return plan.feedback;
}

const bal = (id) => state.customers.find((c) => c.id === id).balance;
const stock = (id) => state.items.find((i) => i.id === id).stock;
const ctx = () => ({ customers: state.customers, items: state.items, pending: state.pending });

beforeEach(() => {
  state = buildSeedState(NOW);
  newId = makeIdFactory();
});

describe('seed data', () => {
  it('pending total is ₹4,500 and ₹500 was collected today', () => {
    const s = computeSummary(state, NOW);
    expect(s.pendingTotal).toBe(4500);
    expect(s.collectedToday).toBe(500);
    expect(s.reorder.map((r) => r.id).sort()).toEqual(['i1', 'i3', 'i8']);
  });
  it('seeded entries are visible but not undoable', () => {
    const seeded = state.activity.find((g) => g.seeded);
    const plan = planUndo(state, seeded.id, { now: NOW, newId });
    expect(plan.actions).toHaveLength(0);
    expect(run('undo karo')).toMatchObject({ kind: 'actions' });
    expect(state.activity.filter((g) => g.kind === 'undo')).toHaveLength(0);
  });
});

describe('acceptance 1 — multi-intent udhaar + stock', () => {
  it('Ramesh Sharma 1250 → 1590, Sugar 4 → 2, one group with two tags', () => {
    const fb = run('Ramesh Sharma ke naam pe 340 rupaye udhaar likh do, aur 2 kilo chini kam ho gayi hai');
    expect(bal('c1')).toBe(1590);
    expect(stock('i1')).toBe(2);
    const g = state.activity[0];
    expect(g.entries.map((e) => e.tag)).toEqual(['UDHAAR', 'STOCK_OUT']);
    expect(fb.speech).toBe('Ramesh Sharma: 340 rupaye udhaar likh diya, chini 2 kilo kam.');
  });
});

describe('acceptance 2 — jama', () => {
  it('Suresh Patel 850 → 350', () => {
    const fb = run('Suresh ne 500 rupaye jama kar diye');
    expect(bal('c3')).toBe(350);
    expect(fb.speech).toBe('Suresh Patel: 500 rupaye jama ho gaye.');
  });
});

describe('acceptance 3 — stock sale and stock add', () => {
  it('Chai 6 → 3 and Atta 18 → 28', () => {
    run('3 packet chai patti bik gayi');
    expect(stock('i5')).toBe(3);
    run('10 kilo atta stock mein add karo');
    expect(stock('i2')).toBe(28);
  });
});

describe('acceptance 4 — summary', () => {
  it('opens the end-of-day modal and lists Sugar, Toor Dal, Soap (post-state)', () => {
    run('Ramesh Sharma ke naam pe 340 rupaye udhaar likh do, aur 2 kilo chini kam ho gayi hai');
    const fb = run('Aaj ka total udhaar aur kal kya mangwana hai batao');
    expect(fb.openSummary).toBe(true);
    expect(fb.speech).toContain('Aaj ka total udhaar 4840 rupaye');
    const ids = computeSummary(state, NOW).reorder.map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining(['i1', 'i3', 'i8']));
    const sugar = computeSummary(state, NOW).reorder.find((r) => r.id === 'i1');
    expect(sugar.need).toBe(3 + 3); // ceil(5 − 2) + ceil(5 × 0.5)
  });
  it('mangwana is a query, never a stock add', () => {
    const before = state.items.map((i) => i.stock);
    run('kal kya mangwana hai');
    expect(state.items.map((i) => i.stock)).toEqual(before);
  });
});

describe('acceptance 5 — disambiguation', () => {
  it('"Ramesh" holds the action; "Sharma" completes it', () => {
    const fb = run('Ramesh ke naam pe 200 rupaye udhaar likh do');
    expect(state.pending).toMatchObject({ reason: 'AMBIGUOUS_CUSTOMER', candidates: ['c1', 'c2'] });
    expect(fb.speech).toBe('Do Ramesh hain — Sharma ya Verma? Naam bolein ya tap karein.');
    expect(bal('c1')).toBe(1250);
    run('Sharma');
    expect(state.pending).toBeNull();
    expect(bal('c1')).toBe(1450);
    expect(bal('c2')).toBe(480);
  });
  it('a card tap completes the pending action', () => {
    run('Ramesh ke naam pe 200 rupaye udhaar likh do');
    const plan = planPick(state, 'c2', { now: NOW, newId, source: 'tap' });
    state = applyPlan(state, plan);
    expect(bal('c2')).toBe(680);
  });
  it('multi-intent: stock applies now, only the ambiguous part is held', () => {
    run('Ramesh ke naam pe 200 rupaye udhaar likh do aur 2 kilo chini kam ho gayi');
    expect(stock('i1')).toBe(2);
    expect(state.pending).not.toBeNull();
    run('Verma');
    expect(bal('c2')).toBe(680);
  });
  it('cancel while pending clears the question and does not undo anything', () => {
    run('Suresh ne 500 rupaye jama kar diye');
    run('Ramesh ke naam pe 200 rupaye udhaar likh do');
    const before = state.activity.length;
    const fb = run('cancel karo');
    expect(fb.kind).toBe('cancelled');
    expect(state.pending).toBeNull();
    expect(bal('c3')).toBe(350); // the earlier jama is NOT undone
    expect(state.activity.length).toBe(before);
  });
});

describe('acceptance 6 — undo and correction', () => {
  it('"Pichli entry cancel karo" reverts both parts of a multi-intent group', () => {
    run('Ramesh Sharma ke naam pe 340 rupaye udhaar likh do, aur 2 kilo chini kam ho gayi hai');
    const fb = run('Pichli entry cancel karo');
    expect(bal('c1')).toBe(1250);
    expect(stock('i1')).toBe(4);
    expect(fb.speech).toBe('Pichli entry cancel kar di gayi.');
  });
  it('"Undo karo" works and undo depth is unlimited', () => {
    run('Suresh ne 500 rupaye jama kar diye');
    run('3 packet chai patti bik gayi');
    run('Undo karo');
    expect(stock('i5')).toBe(6);
    run('Undo karo');
    expect(bal('c3')).toBe(850);
  });
  it('"340 nahi 430 tha" fixes the last entry', () => {
    run('Ramesh Sharma ke naam pe 340 rupaye udhaar likh do, aur 2 kilo chini kam ho gayi hai');
    run('340 nahi 430 tha');
    expect(bal('c1')).toBe(1680);
    run('Undo karo'); // undoes the correction only
    expect(bal('c1')).toBe(1590);
  });
  it('correction with a non-matching amount does nothing', () => {
    run('Suresh ne 500 rupaye jama kar diye');
    const fb = run('340 nahi 430 tha');
    expect(fb.speech).toBe('Pichli entry 340 ki nahi thi.');
    expect(bal('c3')).toBe(350);
  });
  it('undoing a corrected group reverts the corrected amount exactly', () => {
    run('Ramesh Sharma ke naam pe 340 rupaye udhaar likh do');
    run('340 nahi 430 tha');
    const original = state.activity.find((g) => g.kind === 'ledger' && !g.seeded);
    state = applyPlan(state, planUndo(state, original.id, { now: NOW, newId }));
    expect(bal('c1')).toBe(1250);
  });
});

describe('acceptance 7 — noise', () => {
  it('"Bhaiya dhaniya dena" is ignored and nothing changes', () => {
    const snapshot = JSON.stringify({ c: state.customers, i: state.items, a: state.activity });
    const fb = run('Bhaiya dhaniya dena');
    expect(fb.kind).toBe('ignored');
    expect(fb.pills.map((p) => p.text)).toContain(NOISE_TEXT);
    expect(JSON.stringify({ c: state.customers, i: state.items, a: state.activity })).toBe(snapshot);
  });
});

describe('numbers', () => {
  it.each([
    ['teen sau chalis', 340],
    ['paanch sau', 500],
    ['do hazaar paanch sau', 2500],
    ['dedh', 1.5],
    ['dhai', 2.5],
    ['saadhe teen', 3.5],
    ['sawa do', 2.25],
    ['paune do', 1.75],
    ['sawa sau', 125],
    ['dedh sau', 150],
    ['ek lakh bees hazaar', 120000],
    ['unnis', 19],
    ['chhiyanve', 96],
    ['तीन सौ चालीस', 340],
  ])('%s = %s', (text, value) => {
    expect(parseNumberText(normalize(text))).toBe(value);
  });
  it('"teen sau chalis rupaye" udhaar', () => {
    run('Ramesh Sharma ko teen sau chalis rupaye udhaar likh do');
    expect(bal('c1')).toBe(1590);
  });
  it('"dedh kilo atta" → 1.5 kg', () => {
    run('dedh kilo atta bik gaya');
    expect(stock('i2')).toBe(16.5);
  });
  it('"500 gram dal" → 0.5 kg', () => {
    const q = extractQuantities(normalize('500 gram dal').split(' '));
    expect(q[0]).toMatchObject({ value: 0.5, unit: 'kg' });
    run('500 gram dal bik gayi');
    expect(stock('i3')).toBe(2.5);
  });
  it('"saadhe teen kilo chawal" → 3.5 kg', () => {
    run('saadhe teen kilo chawal bik gaya');
    expect(stock('i7')).toBe(18.5);
  });
  it('"likh do" is not the number 2', () => {
    const q = extractQuantities(normalize('udhaar likh do').split(' '));
    expect(q).toHaveLength(0);
  });
  it('₹ prefix and digit grouping', () => {
    run('Imran Khan ₹1,000 jama');
    expect(bal('c5')).toBe(600);
  });
});

describe('Devanagari input', () => {
  it('Devanagari udhaar command with Devanagari digits', () => {
    run('रमेश शर्मा के नाम पे ३४० रुपये उधार लिख दो');
    expect(bal('c1')).toBe(1590);
  });
  it('Devanagari jama with number words', () => {
    run('सुरेश ने पांच सौ रुपये जमा कर दिए');
    expect(bal('c3')).toBe(350);
  });
  it('Devanagari stock sale', () => {
    run('दो किलो चीनी बिक गई');
    expect(stock('i1')).toBe(2);
  });
});

describe('matcher', () => {
  it('fuzzy matches Imraan / Sureshh but not Ramesh ↔ Suresh', () => {
    expect(similarity('imran', 'imraan')).toBeGreaterThanOrEqual(THRESHOLD);
    expect(similarity('suresh', 'sureshh')).toBeGreaterThanOrEqual(THRESHOLD);
    expect(similarity('ramesh', 'suresh')).toBeLessThan(THRESHOLD);
    run('Imraan ne 100 rupaye jama kiye');
    expect(bal('c5')).toBe(1500);
    run('Sureshh ko 50 rupaye udhaar likh do');
    expect(bal('c3')).toBe(900);
  });
  it('full name beats first name', () => {
    const m = matchCustomer('ramesh verma'.split(' '), state.customers);
    expect(m).toMatchObject({ status: 'unique', ids: ['c2'] });
  });
});

describe('clause splitting', () => {
  it('"Ramesh aur Suresh" stays one clause', () => {
    expect(splitClauses(normalize('Ramesh aur Suresh ko 100 rupaye udhaar likh do'))).toHaveLength(1);
  });
  it('splits when both sides carry intent', () => {
    expect(splitClauses(normalize('Suresh ne 100 jama kiye phir 2 kilo atta bik gaya'))).toHaveLength(2);
  });
});

describe('partial commands and edge cases', () => {
  it('customer + amount without intent asks "Udhaar ya jama?"', () => {
    const fb = run('Suresh Patel 200 rupaye');
    expect(state.pending).toMatchObject({ reason: 'MISSING_INTENT' });
    expect(fb.speech).toBe('Udhaar ya jama?');
    run('jama');
    expect(bal('c3')).toBe(650);
  });
  it('customer + intent without amount asks "Kitne rupaye?"', () => {
    const fb = run('Priya ka udhaar likh do');
    expect(state.pending).toMatchObject({ reason: 'MISSING_AMOUNT' });
    expect(fb.speech).toBe('Kitne rupaye?');
    run('150');
    expect(bal('c4')).toBe(470);
  });
  it('jama larger than pending applies only the pending balance', () => {
    const fb = run('Priya ne 1000 rupaye jama kar diye');
    expect(bal('c4')).toBe(0);
    expect(fb.speech).toContain('320 rupaye jama ho gaye');
    expect(state.activity[0].entries[0].amount).toBe(320);
  });
  it('stock below zero clamps to 0 and undo restores it', () => {
    const fb = run('10 kilo chini bik gayi');
    expect(stock('i1')).toBe(0);
    expect(fb.speech).toContain('Stock khatam ho gaya');
    run('undo');
    expect(stock('i1')).toBe(4);
  });
  it('unknown customer does not mutate and reports what was heard', () => {
    const fb = run('Mohan ko 100 rupaye udhaar likh do');
    expect(fb.kind).toBe('unknown');
    expect(fb.pills[0].text).toContain('Naam nahi mila: mohan');
    expect(computeSummary(state, NOW).pendingTotal).toBe(4500);
  });
  it('a new full command while pending drops the question and runs', () => {
    run('Ramesh ke naam pe 200 rupaye udhaar likh do');
    run('Suresh ne 500 rupaye jama kar diye');
    expect(state.pending).toBeNull();
    expect(bal('c3')).toBe(350);
  });
  it('noise while pending keeps the question', () => {
    run('Ramesh ke naam pe 200 rupaye udhaar likh do');
    run('Bhaiya dhaniya dena');
    expect(state.pending).not.toBeNull();
  });
  it('parseUtterance is pure (no state mutation)', () => {
    const before = JSON.stringify(state);
    parseUtterance('Ramesh Sharma ke naam pe 340 rupaye udhaar likh do', ctx());
    expect(JSON.stringify(state)).toBe(before);
  });
});

describe('README walkthrough (judges table, in order)', () => {
  it('matches every expected outcome', () => {
    run('Ramesh Sharma ke naam pe 340 rupaye udhaar likh do, aur 2 kilo chini kam ho gayi hai');
    expect([bal('c1'), stock('i1')]).toEqual([1590, 2]);
    run('340 nahi 430 tha');
    expect(bal('c1')).toBe(1680);
    run('Pichli entry cancel karo');
    expect(bal('c1')).toBe(1590);
    run('Undo karo');
    expect([bal('c1'), stock('i1')]).toEqual([1250, 4]);
    run('Suresh ne 500 rupaye jama kar diye');
    expect(bal('c3')).toBe(350);
    run('3 packet chai patti bik gayi');
    expect(stock('i5')).toBe(3);
    run('10 kilo atta stock mein add karo');
    expect(stock('i2')).toBe(28);
    run('Ramesh ke naam pe 200 rupaye udhaar likh do');
    expect(state.pending).not.toBeNull();
    run('Sharma');
    expect(bal('c1')).toBe(1450);
    const fb = run('Aaj ka total udhaar aur kal kya mangwana hai batao');
    expect(fb.openSummary).toBe(true);
    expect(computeSummary(state, NOW).reorder.map((r) => r.id)).toEqual(['i1', 'i3', 'i5', 'i8']);
    const snap = JSON.stringify(state.customers);
    run('Bhaiya dhaniya dena');
    expect(JSON.stringify(state.customers)).toBe(snap);
    run('इमरान ने ३०० रुपये जमा कर दिए');
    expect(bal('c5')).toBe(1300);
    expect(computeSummary(state, NOW).collectedToday).toBe(500 + 500 + 300);
  });
});
