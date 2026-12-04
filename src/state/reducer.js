/**
 * reducer.js — pure ledger reducer.
 *
 * Every mutation arrives as a "group" whose entries carry the exact delta that was applied
 * (already clamped by commands.js). Undo groups carry the inverse deltas, plus `patches` that
 * restore corrected entries, plus `marksUndone` listing the group ids they cancel.
 *
 * Group:  { id, ts, phrase, source, kind:'ledger'|'undo'|'correction', seeded, undone,
 *           entries: Entry[], patches?: Patch[], marksUndone?: string[], targetGroupId? }
 * Entry:  { id, tag, kind:'customer'|'item', targetId, delta, label, amount?|qty?, unit?,
 *           note?, prevNote?, since?, prevSince?, price?, prevPrice? }
 *         since: when the customer's current udhaar started (set when balance goes 0 → >0, null when it
 *         returns to 0); undo restores prevSince.   (price: rate set by SET_PRICE / its undo)
 * Patch:  { groupId, entryId, set: object }
 */
import { buildSeedState } from '../data/seed.js';

const round3 = (n) => Math.round(n * 1000) / 1000;

/** NEW entries add a customer/item (`created`); their undo removes it (`removes`). */
function applyMembership(state, entries) {
  let { customers, items } = state;
  for (const e of entries) {
    if (e.created) {
      if (e.kind === 'customer' && !customers.some((c) => c.id === e.targetId)) customers = [...customers, { ...e.created }];
      if (e.kind === 'item' && !items.some((i) => i.id === e.targetId)) items = [...items, { ...e.created }];
    }
    if (e.removes) {
      if (e.kind === 'customer') customers = customers.filter((c) => c.id !== e.targetId);
      if (e.kind === 'item') items = items.filter((i) => i.id !== e.targetId);
    }
  }
  return customers === state.customers && items === state.items ? state : { ...state, customers, items };
}

function applyEntries(state0, entries) {
  if (!entries || !entries.length) return state0;
  const state = applyMembership(state0, entries);
  const customers = state.customers.map((c) => {
    const mine = entries.filter((e) => e.kind === 'customer' && e.targetId === c.id);
    if (!mine.length) return c;
    let balance = c.balance;
    let note = c.note;
    let since = c.since ?? null;
    for (const e of mine) {
      balance += e.delta;
      if (typeof e.note === 'string') note = e.note;
      if (e.since !== undefined) since = e.since; // udhaar-open date (null = settled)
    }
    return { ...c, balance: Math.round(balance), note, since };
  });
  const items = state.items.map((it) => {
    const mine = entries.filter((e) => e.kind === 'item' && e.targetId === it.id);
    if (!mine.length) return it;
    let stock = it.stock;
    let price = it.price;
    for (const e of mine) {
      stock = round3(stock + e.delta);
      if (e.price !== undefined) price = e.price; // null = no rate
    }
    return { ...it, stock: Math.max(0, stock), price };
  });
  return { ...state, customers, items };
}

function applyPatches(activity, patches) {
  if (!patches || !patches.length) return activity;
  return activity.map((g) => {
    const mine = patches.filter((p) => p.groupId === g.id);
    if (!mine.length) return g;
    return {
      ...g,
      entries: g.entries.map((e) => {
        const p = mine.find((x) => x.entryId === e.id);
        return p ? { ...e, ...p.set } : e;
      }),
    };
  });
}

function markUndone(activity, ids, byId) {
  if (!ids || !ids.length) return activity;
  const set = new Set(ids);
  return activity.map((g) => (set.has(g.id) ? { ...g, undone: true, undoneBy: byId } : g));
}

/**
 * @param {object} state
 * @param {{type:string, [k:string]:any}} action
 */
export function reducer(state, action) {
  switch (action.type) {
    case 'APPLY_GROUP': {
      const g = action.group;
      let next = applyEntries(state, g.entries);
      let activity = applyPatches(next.activity, g.patches);
      activity = markUndone(activity, g.marksUndone, g.id);
      next = { ...next, activity: [g, ...activity] };
      return next;
    }
    case 'SET_PENDING':
      return { ...state, pending: action.pending || null };
    case 'RESET':
      return action.state || buildSeedState(action.now || Date.now());
    case 'HYDRATE':
      return action.state;
    default:
      return state;
  }
}
