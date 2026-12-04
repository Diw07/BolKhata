import { describe, it, expect, beforeEach } from 'vitest';
import { buildSeedState } from '../data/seed.js';
import { planCommand, planUndo, applyPlan, computeSummary, makeIdFactory } from '../state/commands.js';
import { upiLink, reminderMessage } from './format.js';
import { SHOP_UPI_ID } from '../config.js';

const NOW = new Date(2026, 10, 30, 18, 0, 0).getTime();
let state;
let newId;
function run(text) {
  const plan = planCommand(state, text, { now: NOW, newId, source: 'typed' });
  state = applyPlan(state, plan);
  return plan.feedback;
}
const cust = (id) => state.customers.find((c) => c.id === id);
const item = (id) => state.items.find((i) => i.id === id);
beforeEach(() => {
  state = buildSeedState(NOW);
  newId = makeIdFactory();
});

describe('tier1 · UPI in reminders', () => {
  it('builds an NPCI upi://pay link with amount and INR', () => {
    const l = upiLink(1250, 'Khata Ramesh Sharma');
    expect(l.startsWith('upi://pay?')).toBe(true);
    expect(l).toContain(`pa=${encodeURIComponent(SHOP_UPI_ID)}`);
    expect(l).toContain('am=1250.00');
    expect(l).toContain('cu=INR');
    expect(l).toContain('tn=Khata%20Ramesh%20Sharma');
  });
  it('reminder names the UPI ID in both languages', () => {
    const m = reminderMessage(cust('c1'));
    const [hi, en] = m.split('\n\n');
    expect(hi).toContain(SHOP_UPI_ID);
    expect(en).toContain(`pay by UPI to ${SHOP_UPI_ID}`);
    expect(en).toContain('₹1,250');
  });
  it('demo UPI ID is obviously fake', () => {
    expect(SHOP_UPI_ID).toMatch(/@demo$/);
  });
});

describe('tier1 · price list', () => {
  it('seed items carry a rate', () => {
    expect(item('i1').price).toBe(44);
    expect(state.items.every((i) => i.price > 0)).toBe(true);
  });
  it('"Ramesh Sharma ko 2 kilo chini, udhaar" → ₹88 udhaar and sugar −2 in one group', () => {
    const fb = run('Ramesh Sharma ko 2 kilo chini, udhaar');
    expect(cust('c1').balance).toBe(1250 + 88);
    expect(item('i1').stock).toBe(2);
    expect(state.activity[0].entries.map((e) => e.tag)).toEqual(['UDHAAR', 'STOCK_OUT']);
    expect(fb.speech).toBe('Ramesh Sharma: 2 kilo chini, 88 rupaye udhaar likh diya.');
    expect(fb.pills.some((p) => p.text.includes('× ₹44/kg = ₹88'))).toBe(true);
    expect(cust('c1').note).toContain('2 kg chini');
  });
  it('ambiguous Ramesh keeps the goods through the question', () => {
    run('Ramesh ko 2 kilo chini udhaar');
    expect(state.pending.reason).toBe('AMBIGUOUS_CUSTOMER');
    run('Verma');
    expect(cust('c2').balance).toBe(480 + 88);
    expect(item('i1').stock).toBe(2);
  });
  it('"di" with goods means udhaar, not jama', () => {
    run('Suresh ko 1 kilo dal di');
    expect(cust('c3').balance).toBe(850 + 140);
    expect(item('i3').stock).toBe(2);
  });
  it('a spoken rupee amount wins over the price list', () => {
    run('Priya 2 kilo atta 90 rupaye udhaar');
    expect(cust('c4').balance).toBe(320 + 90);
    expect(item('i2').stock).toBe(16);
  });
  it('undo restores balance and stock exactly', () => {
    run('Ramesh Sharma ko 2 kilo chini udhaar');
    run('undo karo');
    expect(cust('c1').balance).toBe(1250);
    expect(item('i1').stock).toBe(4);
  });
  it('voice rate change, then udhaar uses the new rate, then undo restores the old rate', () => {
    const fb = run('chini ka rate 46 kar do');
    expect(item('i1').price).toBe(46);
    expect(fb.speech).toBe('Chini ka rate 46 rupaye kilo.');
    run('Imran ko 1 kilo chini udhaar');
    expect(cust('c5').balance).toBe(1646);
    run('undo karo');
    run('undo karo');
    expect(item('i1').price).toBe(44);
  });
  it('Devanagari rate change', () => {
    run('चीनी का भाव 50 कर दो');
    expect(item('i1').price).toBe(50);
  });
});

describe('tier1 · voice questions', () => {
  const snap = () => JSON.stringify({ c: state.customers, i: state.items, a: state.activity });
  it('"Ramesh ka kitna baaki hai?" answers both Rameshes and writes nothing', () => {
    const before = snap();
    const fb = run('Ramesh ka kitna baaki hai?');
    expect(fb.speech).toBe('Do Ramesh hain. Ramesh Sharma ka 1250 rupaye baaki hai. Ramesh Verma ka 480 rupaye baaki hai.');
    expect(fb.touched.customers).toEqual(['c1', 'c2']);
    expect(snap()).toBe(before);
  });
  it('"Chini kitni bachi?" answers stock with a low-stock hint', () => {
    const fb = run('Chini kitni bachi?');
    expect(fb.speech).toBe('Chini 4 kilo bachi hai. Minimum 5 hai, mangwana padega.');
    expect(fb.touched.items).toEqual(['i1']);
  });
  it('rate question, top debtor, cleared customer, Devanagari', () => {
    expect(run('atta ka rate kya hai').speech).toBe('Atta ka rate 40 rupaye kilo hai.');
    expect(run('sabse zyada udhaar kiska hai').speech).toBe('Sabse zyada udhaar Imran Khan ka, 1600 rupaye.');
    expect(run('Sunita ka kitna baaki hai').speech).toBe('Sunita Devi ka koi udhaar baaki nahi.');
    expect(run('सुरेश का कितना बाकी है').speech).toBe('Suresh Patel ka 850 rupaye baaki hai.');
  });
  it('a question while a disambiguation is pending keeps the question open', () => {
    run('Ramesh ne 200 jama kiye');
    expect(state.pending.reason).toBe('AMBIGUOUS_CUSTOMER');
    run('chini kitni bachi');
    expect(state.pending && state.pending.reason).toBe('AMBIGUOUS_CUSTOMER');
    run('Sharma');
    expect(cust('c1').balance).toBe(1050);
  });
  it('"hisaab batao" without a name still opens the day summary', () => {
    expect(run('aaj ka hisaab batao').openSummary).toBe(true);
  });
});

describe('tier1 · add customer / item by voice', () => {
  it('"Naya customer Mohan Gupta jodo" opens a ₹0 khata that later commands can use', () => {
    const fb = run('Naya customer Mohan Gupta jodo');
    const m = state.customers.find((c) => c.name === 'Mohan Gupta');
    expect(m).toMatchObject({ balance: 0, phone: '' });
    expect(fb.speech).toBe('Mohan Gupta ka naya khata khul gaya.');
    run('Mohan ko 2 kilo chini udhaar');
    expect(state.customers.find((c) => c.id === m.id).balance).toBe(88);
    expect(run('Mohan ka kitna baaki hai').speech).toBe('Mohan Gupta ka 88 rupaye baaki hai.');
  });
  it('duplicate names are refused', () => {
    const n = state.customers.length;
    const fb = run('naya grahak Ramesh Sharma jodo');
    expect(state.customers.length).toBe(n);
    expect(fb.pills[0].text).toContain('pehle se');
  });
  it('Devanagari new customer', () => {
    run('नया ग्राहक मोहन गुप्ता जोड़ो');
    expect(state.customers.some((c) => c.name === 'मोहन गुप्ता' && c.nameHi === 'मोहन गुप्ता')).toBe(true);
  });
  it('"naya item Maggi, 20 packet, 14 rupaye" adds stock with a rate, then sells it', () => {
    run('naya item Maggi, 20 packet, 14 rupaye');
    const mg = state.items.find((i) => i.local === 'maggi');
    expect(mg).toMatchObject({ unit: 'packet', stock: 20, price: 14, min: 5 });
    run('3 packet maggi bik gayi');
    expect(state.items.find((i) => i.id === mg.id).stock).toBe(17);
  });
  it('undo removes a new customer, but not while other entries refer to it', () => {
    run('Naya customer Mohan Gupta jodo');
    const addGroup = state.activity[0];
    run('Mohan ko 100 rupaye udhaar');
    const blocked = planUndo(state, addGroup.id, { now: NOW, newId });
    expect(blocked.actions).toHaveLength(0);
    run('undo karo'); // cancels the ₹100
    run('undo karo'); // removes Mohan
    expect(state.customers.some((c) => c.name === 'Mohan Gupta')).toBe(false);
    expect(computeSummary(state, NOW).pendingTotal).toBe(4500);
  });
});

describe('tier1 · overdue udhaar (15+ days)', () => {
  const DAY = 86400000;
  it('seed flags Imran (28 days) and Ramesh Sharma (19 days), oldest first', () => {
    const s = computeSummary(state, NOW);
    expect(s.overdue.map((o) => [o.customer.id, o.days])).toEqual([['c5', 28], ['c1', 19]]);
    expect(cust('c6').since).toBeNull();
  });
  it('"purane baaki batao" lists them', () => {
    const fb = run('purane baaki batao');
    expect(fb.speech).toBe('2 logon ka udhaar 15 din se purana hai: Imran Khan 28 din se, Ramesh Sharma 19 din se.');
    expect(fb.touched.customers).toEqual(['c5', 'c1']);
  });
  it('clearing the khata clears the flag; undo brings the old date back exactly', () => {
    const since = cust('c5').since;
    run('Imran ne 1600 jama kiye');
    expect(cust('c5').since).toBeNull();
    expect(computeSummary(state, NOW).overdue.map((o) => o.customer.id)).toEqual(['c1']);
    run('undo karo');
    expect(cust('c5').since).toBe(since);
  });
  it('new udhaar on a cleared khata starts a fresh clock; more udhaar does not reset it', () => {
    run('Sunita ko 100 rupaye udhaar');
    expect(cust('c6').since).toBe(NOW);
    const old = cust('c1').since;
    run('Ramesh Sharma ko 50 rupaye udhaar');
    expect(cust('c1').since).toBe(old);
    expect(computeSummary(state, NOW + 15 * DAY).overdue.map((o) => o.customer.id)).toContain('c6');
  });
  it('correcting a full jama down re-opens the old date', () => {
    const since = cust('c5').since;
    run('Imran ne 1600 jama kiye');
    run('1600 nahi 1000 tha');
    expect(cust('c5').balance).toBe(600);
    expect(cust('c5').since).toBe(since);
  });
});

describe('tier1 · sample chips all do something', () => {
  it('each new chip runs and gives a spoken reply', async () => {
    const { SAMPLES } = await import('../components/SampleChips.jsx');
    for (const s of SAMPLES.slice(11)) {
      const fb = run(s.phrase);
      expect(fb.kind, s.phrase).toBe('actions');
      expect(fb.speech.length, s.phrase).toBeGreaterThan(5);
    }
  });
});

describe('README tier-1 walkthrough (fresh reset, in order)', () => {
  it('matches the documented outcomes', () => {
    let fb = run('Suresh ko 2 kilo chini udhaar likh do');
    expect([cust('c3').balance, item('i1').stock]).toEqual([938, 2]);
    expect(fb.speech).toBe('Suresh Patel: 2 kilo chini, 88 rupaye udhaar likh diya.');
    fb = run('Imran ka kitna baaki hai?');
    expect(fb.speech).toBe('Imran Khan ka 1600 rupaye baaki hai.');
    expect(fb.pills[0].text).toBe('Imran Khan: ₹1,600 baaki · 28 din se');
    expect(run('Chini kitni bachi?').speech).toBe('Chini 2 kilo bachi hai. Minimum 5 hai, mangwana padega.');
    run('Chini ka rate 46 kar do');
    expect(item('i1').price).toBe(46);
    run('Naya customer Mohan Gupta jodo');
    run('Mohan ko 1 kilo atta udhaar');
    expect(state.customers.find((c) => c.name === 'Mohan Gupta').balance).toBe(40);
    expect(item('i2').stock).toBe(17);
    expect(run('Purane baaki batao').speech).toBe(
      '2 logon ka udhaar 15 din se purana hai: Imran Khan 28 din se, Ramesh Sharma 19 din se.',
    );
    expect(computeSummary(state, NOW).pendingTotal).toBe(4500 + 88 + 40);
  });
});
