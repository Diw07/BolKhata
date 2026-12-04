import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { reducer } from './reducer.js';
import { loadState, saveState } from './storage.js';
import { buildSeedState } from '../data/seed.js';
import { planCommand, planPick, planUndo, planManualStock, makeIdFactory } from './commands.js';

const StoreCtx = createContext(null);

/**
 * Reducer-based store. Commands are planned against the latest state (stateRef) so that rapid
 * consecutive utterances never read stale data, then dispatched as plain reducer actions.
 * State is saved to localStorage after every change.
 */
export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, undefined, () => loadState());
  const stateRef = useRef(state);
  const idRef = useRef(makeIdFactory());
  const [feedback, setFeedback] = useState(null);
  const seq = useRef(0);

  useEffect(() => {
    saveState(state);
  }, [state]);

  const commit = useCallback((plan) => {
    let s = stateRef.current;
    for (const a of plan.actions) {
      s = reducer(s, a);
      dispatch(a);
    }
    stateRef.current = s;
    seq.current += 1;
    const fb = { ...plan.feedback, seq: seq.current, at: Date.now() };
    setFeedback(fb);
    return fb;
  }, []);

  const ctx = (source) => ({ now: Date.now(), newId: idRef.current, source });

  const run = useCallback(
    (text, source = 'typed') => commit(planCommand(stateRef.current, text, ctx(source))),
    [commit],
  );
  const pick = useCallback((customerId) => commit(planPick(stateRef.current, customerId, ctx('tap'))), [commit]);
  const undo = useCallback((groupId) => commit(planUndo(stateRef.current, groupId, ctx('tap'))), [commit]);
  const adjust = useCallback(
    (itemId, sign) => commit(planManualStock(stateRef.current, itemId, sign, ctx('manual'))),
    [commit],
  );
  const reset = useCallback(() => {
    const fresh = buildSeedState(Date.now());
    stateRef.current = fresh;
    dispatch({ type: 'RESET', state: fresh });
    seq.current += 1;
    const fb = {
      heard: '',
      speech: 'Demo data reset ho gaya.',
      pills: [{ tone: 'ok', text: 'Demo data restored — ₹4,500 pending, ₹500 collected today' }],
      openSummary: false,
      touched: { customers: [], items: [] },
      kind: 'reset',
      seq: seq.current,
      at: Date.now(),
    };
    setFeedback(fb);
    return fb;
  }, []);

  const value = useMemo(
    () => ({ state, feedback, run, pick, undo, adjust, reset }),
    [state, feedback, run, pick, undo, adjust, reset],
  );
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const v = useContext(StoreCtx);
  if (!v) throw new Error('useStore must be used inside <StoreProvider>');
  return v;
}
