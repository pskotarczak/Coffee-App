// Coffee data: turning the sheet's CSV into coffees, downloading it with a
// time limit, and keeping the last good copy on the device for offline use.

import { parseCSV } from './csv.js';
import { splitCountries } from './countries.js';
import { formatDate, formatPrice } from './format.js';
import { capitalize, fold, stripSpaces, tidy } from './text.js';

/* Columns ----------------------------------------------------------------- */

/** Sheet columns, matched by header name (never by position). */
export const COLUMNS = {
  lp: 'Lp.',
  date: 'Data',
  roaster: 'Palarnia / Producent',
  name: 'Nazwa kawy',
  country: 'Kraj',
  region: 'Region',
  altitude: 'Wysokość (m n.p.m.)',
  species: 'Rodzaj',
  variety: 'Odmiana',
  process: 'Obróbka',
  roast: 'Palenie',
  brew: 'Metoda parzenia',
  place: 'Miejsce zakupu',
  price: 'Cena (zł)',
  p: 'Przemek',
  d: 'Dominika',
  notes: 'Notatki',
};

/** Rating columns in display order; each header is a person's name. */
export const RATERS = ['p', 'd'];

/* Single cells ------------------------------------------------------------- */

/** "1 600" -> {min: 1600, max: 1600}; "1300-1500" or "1300–1500" -> {min: 1300, max: 1500}; "" -> null. */
export function parseAltitude(raw) {
  const text = stripSpaces(raw)
    .toLowerCase()
    .replace(/m(n\.?p\.?m\.?)?$/, '')              // a trailing "m" or "m n.p.m."
    .replace(/(\d)[.,](?=\d{3}(?!\d))/g, '$1');    // "1.600" -> "1600"
  const match = text.match(/^(\d+)(?:[-‐‑–—](\d+))?$/);
  if (!match) return null;
  const a = Number(match[1]);
  const b = match[2] === undefined ? a : Number(match[2]);
  return { min: Math.min(a, b), max: Math.max(a, b) };
}

/** Rating -> 'like' | 'meh' | 'dislike' | 'none'. Ignores case, extra spaces and emoji. */
export function parseRating(raw) {
  const text = fold(raw).replace(/[^a-z]+/g, ' ').trim();
  if (!text) return 'none';
  if (/nie ?smakuje/.test(text)) return 'dislike';      // must come before "smakuje"
  if (text.includes('srednio')) return 'meh';
  if (text.includes('smakuje')) return 'like';
  return 'none';
}

/** "21/02/2026", "21.02.2026" or "2026-02-21" -> {y, m, d}; anything else -> null. */
export function parseDate(raw) {
  const text = tidy(raw);
  let y;
  let m;
  let d;
  let match = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (match) [, d, m, y] = match.map(Number);
  else if ((match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [, y, m, d] = match.map(Number);
  else return null;
  const check = new Date(Date.UTC(y, m - 1, d));
  const real = check.getUTCFullYear() === y && check.getUTCMonth() === m - 1 && check.getUTCDate() === d;
  return real ? { y, m, d } : null;
}

// A Map, not a plain object: a cell saying "constructor" must stay a word.
const ROASTS = new Map([['jasne', 'Jasne'], ['srednie', 'Średnie'], ['ciemne', 'Ciemne']]);

/** "jasne" -> "Jasne", "ŚREDNIE" -> "Średnie". The key ("jasne", "srednie", "ciemne") is for filters. */
export function normalizeRoast(raw) {
  const text = tidy(raw);
  const key = fold(text).replace(/\s*palenie$/, '');
  if (!key) return { label: '', key: '' };
  return { label: ROASTS.get(key) || capitalize(text.toLowerCase()), key };
}

/** Tasting notes: split on commas and trimmed; the spelling is kept. */
export function splitNotes(raw) {
  return tidy(raw).split(',').map(tidy).filter(Boolean);
}

/* Whole sheet --------------------------------------------------------------- */

/**
 * CSV text -> { coffees, people, skipped, warnings, missing }.
 * Rows without "Nazwa kawy" are skipped. Throws DataError('no-name-column')
 * when that column is missing, DataError('empty') when there is nothing at all.
 */
export function parseCoffees(text) {
  const rows = parseCSV(text);
  const nameKey = fold(COLUMNS.name);
  const headerAt = rows.findIndex((row, i) => i < 10 && row.some((cell) => fold(cell) === nameKey));
  if (headerAt < 0) {
    const anything = rows.some((row) => row.some((cell) => tidy(cell)));
    throw new DataError(anything ? 'no-name-column' : 'empty');
  }

  const header = rows[headerAt];
  const columnOf = {};
  for (const [key, title] of Object.entries(COLUMNS)) {
    const index = header.findIndex((cell) => fold(cell) === fold(title));
    if (index >= 0) columnOf[key] = index;
  }
  const read = (row, key) => (key in columnOf ? tidy(row[columnOf[key]]) : '');

  const people = RATERS.map((key) => {
    const name = (key in columnOf && tidy(header[columnOf[key]])) || COLUMNS[key];
    return { key, name, letter: name[0].toUpperCase() };
  });

  const coffees = [];
  const warnings = [];
  const skipped = { noName: 0, empty: 0 };
  const ids = new Set();

  for (let r = headerAt + 1; r < rows.length; r++) {
    const row = rows[r];
    const line = r + 1; // row number as shown in Google Sheets
    if (row.every((cell) => !tidy(cell))) {
      skipped.empty++;
      continue;
    }
    const name = read(row, 'name');
    if (!name) {
      skipped.noName++;
      continue;
    }
    const where = `Row ${line} ("${name}")`;

    const lp = read(row, 'lp').replace(/\.$/, '');
    const number = /^\d+$/.test(lp) ? Number(lp) : null;
    let id = number === null ? `w${line}` : String(number);
    if (ids.has(id)) id = `${id}-w${line}`;
    ids.add(id);

    const countries = splitCountries(read(row, 'country'));
    if (!countries.length) warnings.push(`${where}: no country.`);
    for (const c of countries) {
      if (!c.known) warnings.push(`${where}: unknown country "${c.name}", shown as ${c.code} under "Inne".`);
    }

    const altitudeText = read(row, 'altitude');
    const altitude = parseAltitude(altitudeText);
    if (altitudeText && !altitude) warnings.push(`${where}: altitude "${altitudeText}" not understood.`);

    const dateText = read(row, 'date');
    const date = parseDate(dateText);
    if (dateText && !date) warnings.push(`${where}: date "${dateText}" not understood, shown as written.`);

    const ratings = {};
    for (const key of RATERS) {
      const raw = read(row, key);
      ratings[key] = parseRating(raw);
      if (raw && ratings[key] === 'none') warnings.push(`${where}: rating "${raw}" not understood.`);
    }

    const roast = normalizeRoast(read(row, 'roast'));
    coffees.push({
      id,
      order: number === null ? line : number, // higher = added later
      line,
      name,
      roaster: read(row, 'roaster'),
      countries,
      blend: countries.length > 1,
      region: read(row, 'region'),
      altitude,
      species: read(row, 'species'),
      variety: read(row, 'variety'),
      process: read(row, 'process'),
      roast: roast.label,
      roastKey: roast.key,
      brew: read(row, 'brew'),
      place: read(row, 'place'),
      price: formatPrice(read(row, 'price')),
      date: date ? formatDate(date) : dateText,
      ratings,
      notes: splitNotes(read(row, 'notes')),
    });
  }

  const missing = Object.keys(COLUMNS).filter((key) => !(key in columnOf)).map((key) => COLUMNS[key]);
  return { coffees, people, skipped, warnings, missing };
}

/** Lowest and highest altitude across coffees, or null when none is known. */
export function altitudeSpan(coffees) {
  let min = Infinity;
  let max = -Infinity;
  for (const coffee of coffees) {
    if (!coffee.altitude) continue;
    min = Math.min(min, coffee.altitude.min);
    max = Math.max(max, coffee.altitude.max);
  }
  return min === Infinity ? null : { min, max };
}

/* Errors -------------------------------------------------------------------- */

export class DataError extends Error {
  constructor(kind, detail) {
    super(detail === undefined ? kind : `${kind} (${detail})`);
    this.name = 'DataError';
    this.kind = kind;
    this.detail = detail;
  }
}

const toDataError = (err) => (err instanceof DataError ? err : new DataError('network', err && err.message));

/** A short, friendly Polish explanation of what went wrong. */
export function describeError(err) {
  const e = toDataError(err);
  switch (e.kind) {
    case 'offline':
      return 'Brak połączenia z internetem.';
    case 'timeout':
      return 'Arkusz nie odpowiedział w ciągu 10 sekund.';
    case 'http':
      return e.detail === 404 || e.detail === 410
        ? 'Pod tym linkiem nie ma opublikowanego arkusza. Sprawdź, czy publikowanie jest nadal włączone.'
        : `Google zwrócił błąd (kod ${e.detail}). Spróbuj ponownie za chwilę.`;
    case 'not-csv':
      return 'Ten link nie prowadzi do pliku CSV. W oknie „Opublikuj w internecie” wybierz format CSV.';
    case 'no-name-column':
      return 'W arkuszu brakuje kolumny „Nazwa kawy”.';
    case 'empty':
      return 'Arkusz jest pusty.';
    case 'invalid-link':
      return 'To nie jest link do arkusza opublikowanego jako CSV. Powinien zaczynać się od https://docs.google.com/ i zawierać output=csv.';
    case 'network': // the connection broke or Google could not be reached
      return 'Sprawdź połączenie z internetem i spróbuj ponownie.';
    default:
      return 'Nie udało się pobrać danych z arkusza.';
  }
}

/* Link and download ----------------------------------------------------------- */

/** The link must be https://docs.google.com/… and contain output=csv. */
export function isValidLink(value) {
  let url;
  try {
    url = new URL(tidy(value));
  } catch {
    return false;
  }
  return url.protocol === 'https:' && url.hostname === 'docs.google.com' && url.searchParams.get('output') === 'csv';
}

export const TIMEOUT_MS = 10 * 1000;

/** Downloads the newest CSV, bypassing every cache, and gives up after 10 seconds. */
export async function downloadCSV(link, { timeout = TIMEOUT_MS, fetchImpl = (url, options) => fetch(url, options) } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const url = `${link}${link.includes('?') ? '&' : '?'}_=${Date.now()}`;
    const response = await fetchImpl(url, { cache: 'no-store', signal: controller.signal });
    if (!response.ok) throw new DataError('http', response.status);
    const text = await response.text();
    if (/^\s*</.test(text)) throw new DataError('not-csv'); // a web page, not the CSV
    return text;
  } catch (err) {
    if (err instanceof DataError) throw err;
    if (err && err.name === 'AbortError') throw new DataError('timeout');
    throw new DataError(navigator.onLine === false ? 'offline' : 'network', err && err.message);
  } finally {
    clearTimeout(timer);
  }
}

/* Saved copy on the device ------------------------------------------------------- */

// The prefix keeps these apart from any other site on the same github.io address.
const PREFIX = 'coffee-app:';
export const KEYS = { link: `${PREFIX}link`, csv: `${PREFIX}csv`, time: `${PREFIX}csv-time` };

/** localStorage that never throws (private mode, full storage, blocked site data). */
export const deviceStorage = {
  get(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(key, String(value));
      return true;
    } catch {
      return false;
    }
  },
  remove(key) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* nothing to do */
    }
  },
};

/** No new download if the last successful one was less than 30 seconds ago. */
export const MIN_GAP_MS = 30 * 1000;

/**
 * The app's data source. Shows the saved copy at once, then refreshes from the
 * sheet. A failed or broken download never replaces the last good copy.
 *
 * state: { link, data, updatedAt, loading, error }
 */
export function createStore({
  storage = deviceStorage,
  download = downloadCSV,
  now = () => Date.now(),
  warn = (message) => console.warn(`[Coffee-App] ${message}`),
} = {}) {
  const listeners = new Set();
  // The saved link is checked again: the app only ever downloads from docs.google.com.
  const savedLink = storage.get(KEYS.link) || '';
  let state = { link: isValidLink(savedLink) ? savedLink : '', data: null, updatedAt: 0, loading: false, error: null };
  let pending = null;
  let reported = '';
  let lastText = ''; // CSV behind state.data: an unchanged sheet keeps the same data object

  const report = (data) => {
    const text = data.warnings.join('\n');
    if (text && text !== reported) data.warnings.forEach((w) => warn(w));
    reported = text;
  };
  const update = (patch) => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener(state));
  };
  const keep = (link, text, time) => {
    storage.set(KEYS.link, link);
    storage.set(KEYS.csv, text);
    storage.set(KEYS.time, String(time));
    lastText = text;
  };

  const saved = storage.get(KEYS.csv);
  if (saved) {
    try {
      state.data = parseCoffees(saved);
      state.updatedAt = Number(storage.get(KEYS.time)) || 0;
      lastText = saved;
      report(state.data);
    } catch (err) {
      state.error = toDataError(err);
    }
  }

  /** Downloads the sheet again (skipped within 30 s of the last success unless forced). */
  function refresh({ force = false } = {}) {
    if (!state.link) return Promise.resolve(state);
    if (pending) return pending;
    const age = now() - state.updatedAt; // negative if the clock was moved back: download then
    if (!force && state.updatedAt && age >= 0 && age < MIN_GAP_MS) return Promise.resolve(state);
    update({ loading: true });
    const run = async () => {
      try {
        const text = await download(state.link);
        const time = now();
        if (state.data && text === lastText) {
          storage.set(KEYS.time, String(time));
          update({ updatedAt: time, loading: false, error: null });
          return state;
        }
        const data = parseCoffees(text);
        keep(state.link, text, time);
        report(data);
        update({ data, updatedAt: time, loading: false, error: null });
      } catch (err) {
        update({ loading: false, error: toDataError(err) });
      }
      return state;
    };
    pending = run().finally(() => {
      pending = null;
    });
    return pending;
  }

  /** Setup: checks a new link and test-downloads it; only a working link is saved. */
  async function connect(link) {
    const clean = tidy(link);
    if (!isValidLink(clean)) throw new DataError('invalid-link');
    const text = await download(clean);
    const data = parseCoffees(text);
    const time = now();
    keep(clean, text, time);
    report(data);
    update({ link: clean, data, updatedAt: time, loading: false, error: null });
    return data;
  }

  return {
    get state() {
      return state;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    refresh,
    connect,
  };
}
