/** Tiny persistence layer — everything stays in this browser. */

const KEY = 'sieve.v1';

export const LIMITS = {
  freeRows: 50000,
  proRows: 500000,
  freeSavedQueries: 3,
};

export const PRODUCTS = [
  { id: 'free', name: 'Free', price: '$0', cadence: 'forever' },
  { id: 'pro', name: 'Pro', price: '$6', cadence: 'per month', alt: '$49 once, lifetime' },
];

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function write(patch) {
  const next = { ...read(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private mode or quota — the app still works, it just forgets */
  }
  return next;
}

export const settings = {
  get theme() {
    return read().theme || 'dark';
  },
  set theme(value) {
    write({ theme: value });
  },
  get licence() {
    return read().licence || '';
  },
  set licence(value) {
    write({ licence: value || '' });
  },
  /** What a Gumroad licence key unlocked (email, plan) — remembered so Pro survives a reload without asking Gumroad again. */
  get licenceInfo() {
    const info = read().licenceInfo;
    return info && typeof info === 'object' ? info : null;
  },
  set licenceInfo(value) {
    write({ licenceInfo: value || null });
  },
  get savedQueries() {
    const list = read().savedQueries;
    return Array.isArray(list) ? list : [];
  },
  set savedQueries(list) {
    write({ savedQueries: list.slice(0, 200) });
  },
  get history() {
    const list = read().history;
    return Array.isArray(list) ? list : [];
  },
  set history(list) {
    write({ history: list.slice(0, 40) });
  },
  clearHistory() {
    write({ history: [] });
  },
};

export function pushHistory(sql) {
  if (!sql || sql.trim().length < 4) return;
  const list = settings.history.filter((item) => item.sql !== sql);
  list.unshift({ sql, at: Date.now() });
  settings.history = list;
}

export function saveQuery(name, sql) {
  const list = settings.savedQueries.filter((item) => item.name !== name);
  list.unshift({ name, sql, at: Date.now() });
  settings.savedQueries = list;
  return list;
}
