/**
 * storage.js — versioned localStorage persistence. Every access is wrapped in try/catch
 * (private mode, quota, disabled storage all fall back to in-memory seed data).
 */
import { STORAGE_KEY, STORAGE_VERSION } from '../config.js';
import { buildSeedState } from '../data/seed.js';

const LEGACY_KEYS = [];

function isValid(s) {
  return (
    s &&
    typeof s === 'object' &&
    Array.isArray(s.customers) &&
    Array.isArray(s.items) &&
    Array.isArray(s.activity) &&
    s.customers.every((c) => typeof c.id === 'string' && typeof c.balance === 'number' && Array.isArray(c.first)) &&
    s.items.every((i) => typeof i.id === 'string' && typeof i.stock === 'number' && Array.isArray(i.aliases))
  );
}

/**
 * Migration guard: only same-version state is accepted. Older or unknown shapes are discarded and
 * replaced with fresh seed data (there is no older version to migrate from yet).
 */
export function migrate(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.version === STORAGE_VERSION && isValid(raw)) return { ...raw, pending: null };
  return null;
}

/** Load persisted state or build seed data. Pending questions are never restored. */
export function loadState(now = Date.now()) {
  try {
    if (typeof localStorage === 'undefined') return buildSeedState(now);
    const text = localStorage.getItem(STORAGE_KEY);
    if (!text) return buildSeedState(now);
    const parsed = migrate(JSON.parse(text));
    return parsed || buildSeedState(now);
  } catch {
    return buildSeedState(now);
  }
}

export function saveState(state) {
  try {
    if (typeof localStorage === 'undefined') return false;
    const { pending, ...rest } = state;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...rest, version: STORAGE_VERSION, pending: null }));
    LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));
    return true;
  } catch {
    return false;
  }
}

export function clearState() {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/** Small preference helpers (language, mute). */
export function readPref(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
}

export function writePref(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}
