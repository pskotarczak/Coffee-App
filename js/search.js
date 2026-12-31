// Search matching: ignores case and Polish diacritics, matches parts of
// words, and with several words every word has to match somewhere (in the
// chosen scope). Also finds what to highlight, the popular tasting notes and
// keeps the list of recent searches.

import { compareText } from './sorting.js';
import { capitalize, fold, tidy } from './text.js';

/** "Mleczna  CZEKOLADA" -> ["mleczna", "czekolada"] */
export function queryWords(query) {
  return fold(query).split(' ').filter(Boolean);
}

/** True when every word appears in the text (or in any of several texts). */
export function matchesAll(words, text) {
  if (!words.length) return false;
  const haystack = Array.isArray(text) ? text.map(fold).join('\n') : fold(text);
  return words.every((word) => haystack.includes(word));
}

/* Where to look ------------------------------------------------------------- */

/** Scope chips on the Szukaj screen. */
export const SCOPES = [
  { id: 'all', label: 'Wszędzie' },
  { id: 'notes', label: 'Nuty' },
  { id: 'name', label: 'Nazwa' },
  { id: 'origin', label: 'Kraj i region' },
  { id: 'roaster', label: 'Palarnia' },
  { id: 'process', label: 'Obróbka' },
];
export const DEFAULT_SCOPE = 'all';

// The texts of a coffee that search can look at.
const FIELDS = {
  name: (c) => [c.name],
  notes: (c) => c.notes,
  countries: (c) => c.countries.map((country) => country.name),
  region: (c) => (c.region ? [c.region] : []),
  roaster: (c) => (c.roaster ? [c.roaster] : []),
  roast: (c) => (c.roast ? [c.roast] : []),
  process: (c) => (c.process ? [c.process] : []),
  species: (c) => (c.species ? [c.species] : []),
  brew: (c) => (c.brew ? [c.brew] : []),
  place: (c) => (c.place ? [c.place] : []),
};

const SCOPE_FIELDS = {
  all: Object.keys(FIELDS),
  notes: ['notes'],
  name: ['name'],
  origin: ['countries', 'region'],
  roaster: ['roaster'],
  process: ['process'],
};

// Folded copies of each coffee's texts, made once per downloaded sheet.
const folded = new WeakMap();
function foldedFields(coffee) {
  let entry = folded.get(coffee);
  if (!entry) {
    entry = {};
    for (const [field, read] of Object.entries(FIELDS)) entry[field] = read(coffee).map(fold);
    folded.set(coffee, entry);
  }
  return entry;
}

/* Matching and highlighting ---------------------------------------------------- */

/**
 * Coffees that match every word of the query in the scope, A–Z by name. Each result says what to highlight:
 * { coffee, nameRanges: [[start, end]…], countries: [true/false per country], hits: [texts that matched] }
 */
export function searchCoffees(coffees, query, scopeId = DEFAULT_SCOPE) {
  const words = queryWords(query);
  if (!words.length) return [];
  const fields = SCOPE_FIELDS[scopeId] || SCOPE_FIELDS[DEFAULT_SCOPE];
  const results = [];
  for (const coffee of coffees) {
    const texts = foldedFields(coffee);
    const values = fields.flatMap((field) => texts[field]);
    if (words.every((word) => values.some((value) => value.includes(word)))) results.push(describeMatch(coffee, words, fields));
  }
  return results.sort((a, b) => compareText(a.coffee.name, b.coffee.name) || a.coffee.order - b.coffee.order);
}

function describeMatch(coffee, words, fields) {
  const texts = foldedFields(coffee);
  const hit = (value) => words.some((word) => value.includes(word));
  const matching = (field) => (fields.includes(field) ? FIELDS[field](coffee).filter((_, i) => hit(texts[field][i])) : []);
  return {
    coffee,
    nameRanges: fields.includes('name') ? findRanges(coffee.name, words) : [],
    countries: texts.countries.map((value) => fields.includes('countries') && hit(value)),
    // Shown after the country, highlighted: tasting notes first, as in the design.
    hits: [
      ...matching('notes'),
      ...matching('region'),
      ...matching('roaster'),
      ...matching('roast').map((roast) => `${roast} palenie`),
      ...matching('process'),
      ...matching('species'),
      ...matching('brew'),
      ...matching('place'),
    ],
  };
}

// Spaces of any kind become one space (as in fold()); accents disappear.
const foldChar = (ch) => (tidy(ch) ? fold(ch) : ' ');

/**
 * Where the words appear in the original text (ignoring case and accents):
 * "El Zapote", ["zapo"] -> [[3, 7]]. Overlapping matches are joined.
 */
export function findRanges(text, words) {
  // Fold one character at a time and remember where each folded letter came from.
  let foldedText = '';
  const from = [];
  const to = [];
  let index = 0;
  for (const ch of String(text)) {
    for (const letter of foldChar(ch)) {
      foldedText += letter;
      from.push(index);
      to.push(index + ch.length);
    }
    index += ch.length;
  }
  const ranges = [];
  for (const word of words) {
    if (!word) continue;
    for (let at = foldedText.indexOf(word); at >= 0; at = foldedText.indexOf(word, at + word.length)) {
      ranges.push([from[at], to[at + word.length - 1]]);
    }
  }
  ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const joined = [];
  for (const range of ranges) {
    const last = joined[joined.length - 1];
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else joined.push([...range]);
  }
  return joined;
}

/* Before typing ------------------------------------------------------------------ */

/**
 * Tasting notes that appear in at least two coffees (ignoring case and accents),
 * most frequent first, then A–Z: [{ label, count }]. The label is the most
 * common spelling ("Orzech włoski" ×4 beats "Orzech Włoski" ×1).
 */
export function popularNotes(coffees, limit = 8) {
  const notes = new Map();
  for (const coffee of coffees) {
    const seen = new Set();
    for (const note of coffee.notes) {
      const key = fold(note);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const entry = notes.get(key) || { count: 0, spellings: new Map() };
      entry.count++;
      entry.spellings.set(note, (entry.spellings.get(note) || 0) + 1);
      notes.set(key, entry);
    }
  }
  const commonest = (spellings) => [...spellings].reduce((best, next) => (next[1] > best[1] ? next : best))[0];
  return [...notes.values()]
    .filter((note) => note.count > 1)
    .map((note) => ({ label: capitalize(commonest(note.spellings)), count: note.count }))
    .sort((a, b) => b.count - a.count || compareText(a.label, b.label))
    .slice(0, limit);
}

export const MAX_RECENT = 5;

/** Recent searches: the new one first, an earlier copy (in any letter case) removed, at most 5. */
export function addRecent(list, query) {
  const text = tidy(query);
  if (!queryWords(text).length) return list;
  const key = fold(text);
  return [text, ...list.filter((item) => fold(item) !== key)].slice(0, MAX_RECENT);
}

/** Reads the saved list, ignoring anything broken. */
export function parseRecent(saved) {
  try {
    const list = JSON.parse(saved);
    return Array.isArray(list) ? list.filter((item) => typeof item === 'string' && tidy(item)).slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}
