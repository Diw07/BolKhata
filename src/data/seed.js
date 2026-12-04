/**
 * Demo seed data. Phone numbers are FAKE (+91 90000 00001 … 00006). Money is integer rupees.
 * Seed pending total = 1250 + 480 + 850 + 320 + 1600 + 0 = ₹4,500.
 * Seeded activity for "today": Imran jama ₹300 + Priya jama ₹200 = ₹500 collected, plus one stock sale.
 */
import { STORAGE_VERSION } from '../config.js';
import { dayLabel } from '../utils/format.js';

const DAY = 86400000;
/**
 * How long each seeded udhaar has been open (days before "now"), so overdue flags are realistic
 * whatever day the demo runs. Ramesh Sharma (19 days) and Imran Khan (28 days) are past the 15-day mark.
 * `what` rebuilds the row note with the matching date.
 */
const SEED_OPEN = {
  c1: { days: 19, what: 'Atta + dal' },
  c2: { days: 13, what: 'Chai patti + sabun' },
  c3: { days: 10, what: 'Chawal 5 kg + tel' },
  c4: { days: 6 },
  c5: { days: 28 },
  c6: { days: 6, what: 'Hisaab saaf' },
};

export const SEED_CUSTOMERS = [
  {
    id: 'c1',
    name: 'Ramesh Sharma',
    nameHi: 'रमेश शर्मा',
    first: ['ramesh', 'rames', 'रमेश'],
    last: ['sharma', 'sarma', 'शर्मा'],
    phone: '+91 90000 00001',
    balance: 1250,
    note: 'Atta + dal, 12 Nov',
  },
  {
    id: 'c2',
    name: 'Ramesh Verma',
    nameHi: 'रमेश वर्मा',
    first: ['ramesh', 'rames', 'रमेश'],
    last: ['verma', 'varma', 'वर्मा'],
    phone: '+91 90000 00002',
    balance: 480,
    note: 'Chai patti + sabun, 18 Nov',
  },
  {
    id: 'c3',
    name: 'Suresh Patel',
    nameHi: 'सुरेश पटेल',
    first: ['suresh', 'suresch', 'सुरेश'],
    last: ['patel', 'patil', 'पटेल'],
    phone: '+91 90000 00003',
    balance: 850,
    note: 'Chawal 5 kg + tel, 21 Nov',
  },
  {
    id: 'c4',
    name: 'Priya Nair',
    nameHi: 'प्रिया नायर',
    first: ['priya', 'priyaa', 'प्रिया'],
    last: ['nair', 'naayar', 'नायर'],
    phone: '+91 90000 00004',
    balance: 320,
    note: '₹200 jama, today',
  },
  {
    id: 'c5',
    name: 'Imran Khan',
    nameHi: 'इमरान ख़ान',
    first: ['imran', 'imraan', 'इमरान'],
    last: ['khan', 'khaan', 'ख़ान', 'खान'],
    phone: '+91 90000 00005',
    balance: 1600,
    note: '₹300 jama, today',
  },
  {
    id: 'c6',
    name: 'Sunita Devi',
    nameHi: 'सुनीता देवी',
    first: ['sunita', 'sunitha', 'सुनीता'],
    last: ['devi', 'देवी'],
    phone: '+91 90000 00006',
    balance: 0,
    note: 'Hisaab saaf, 25 Nov',
  },
];

export const SEED_ITEMS = [
  {
    id: 'i1',
    name: 'Sugar',
    local: 'chini',
    nameHi: 'चीनी',
    unit: 'kg',
    stock: 4,
    min: 5,
    price: 44, // ₹ per unit (demo price list)
    aliases: ['chini', 'cheeni', 'chinni', 'sugar', 'shakkar', 'चीनी', 'शक्कर'],
  },
  {
    id: 'i2',
    name: 'Wheat Flour',
    local: 'atta',
    nameHi: 'आटा',
    unit: 'kg',
    stock: 18,
    min: 10,
    price: 40, // ₹ per unit (demo price list)
    aliases: ['atta', 'aata', 'aatta', 'flour', 'wheat flour', 'gehu', 'gehun', 'आटा', 'गेहूं', 'गेहूँ'],
  },
  {
    id: 'i3',
    name: 'Toor Dal',
    local: 'dal',
    nameHi: 'तूर दाल',
    unit: 'kg',
    stock: 3,
    min: 5,
    price: 140, // ₹ per unit (demo price list)
    aliases: ['dal', 'daal', 'toor dal', 'toor daal', 'tuar dal', 'arhar dal', 'toor', 'दाल', 'तूर दाल', 'अरहर'],
  },
  {
    id: 'i4',
    name: 'Cooking Oil',
    local: 'tel',
    nameHi: 'तेल',
    unit: 'L',
    stock: 12,
    min: 6,
    price: 150, // ₹ per unit (demo price list)
    aliases: ['tel', 'oil', 'cooking oil', 'refined', 'तेल'],
  },
  {
    id: 'i5',
    name: 'Tea Leaves',
    local: 'chai patti',
    nameHi: 'चाय पत्ती',
    unit: 'packet',
    stock: 6,
    min: 4,
    price: 120, // ₹ per unit (demo price list)
    aliases: ['chai patti', 'chai pati', 'chaipatti', 'chai', 'chay', 'tea', 'tea leaves', 'चाय पत्ती', 'चायपत्ती', 'चाय'],
  },
  {
    id: 'i6',
    name: 'Salt',
    local: 'namak',
    nameHi: 'नमक',
    unit: 'packet',
    stock: 15,
    min: 5,
    price: 25, // ₹ per unit (demo price list)
    aliases: ['namak', 'nimak', 'salt', 'नमक'],
  },
  {
    id: 'i7',
    name: 'Basmati Rice',
    local: 'chawal',
    nameHi: 'चावल',
    unit: 'kg',
    stock: 22,
    min: 10,
    price: 60, // ₹ per unit (demo price list)
    aliases: ['chawal', 'chaawal', 'chaval', 'rice', 'basmati', 'basmati rice', 'चावल', 'बासमती'],
  },
  {
    id: 'i8',
    name: 'Bath Soap',
    local: 'sabun',
    nameHi: 'साबुन',
    unit: 'packet',
    stock: 5,
    min: 8,
    price: 40, // ₹ per unit (demo price list)
    aliases: ['sabun', 'saabun', 'soap', 'bath soap', 'साबुन'],
  },
];

/**
 * Seeded timestamps always fall earlier *today* (and never in the future), so "collected today"
 * is ₹500 on a fresh load or after Reset Demo Data.
 */
function seedTimes(now) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const from = Math.max(start.getTime(), now - 3 * 60 * 60 * 1000);
  const span = Math.max(now - from, 3000);
  return [from + span * 0.25, from + span * 0.5, from + span * 0.75].map(Math.floor);
}

/** @param {number} [now] */
export function buildSeedState(now = Date.now()) {
  const [t1, t2, t3] = seedTimes(now);
  const activity = [
    {
      id: 'seed-g3',
      ts: t3,
      phrase: '2 packet namak bik gaya',
      source: 'seed',
      kind: 'ledger',
      seeded: true,
      undone: false,
      entries: [
        { id: 'seed-e3', tag: 'STOCK_OUT', kind: 'item', targetId: 'i6', label: 'Salt (namak)', qty: 2, unit: 'packet', delta: -2 },
      ],
    },
    {
      id: 'seed-g2',
      ts: t2,
      phrase: 'Priya ne 200 rupaye jama kar diye',
      source: 'seed',
      kind: 'ledger',
      seeded: true,
      undone: false,
      entries: [
        { id: 'seed-e2', tag: 'JAMA', kind: 'customer', targetId: 'c4', label: 'Priya Nair', amount: 200, delta: -200 },
      ],
    },
    {
      id: 'seed-g1',
      ts: t1,
      phrase: 'Imran ne 300 rupaye jama kiye',
      source: 'seed',
      kind: 'ledger',
      seeded: true,
      undone: false,
      entries: [
        { id: 'seed-e1', tag: 'JAMA', kind: 'customer', targetId: 'c5', label: 'Imran Khan', amount: 300, delta: -300 },
      ],
    },
  ];
  return {
    version: STORAGE_VERSION,
    customers: SEED_CUSTOMERS.map((c) => {
      const o = SEED_OPEN[c.id] || { days: 0 };
      const at = now - o.days * DAY;
      return {
        ...c,
        first: [...c.first],
        last: [...c.last],
        since: c.balance > 0 ? at : null,
        note: o.what ? `${o.what}, ${dayLabel(at)}` : c.note,
      };
    }),
    items: SEED_ITEMS.map((i) => ({ ...i, aliases: [...i.aliases] })),
    activity,
    pending: null,
  };
}
