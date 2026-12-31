// Which coffees to show. One filter state is shared by the quick chips on the
// Kawy list and the Filtry sheet.

import { altitudeSpan } from './data.js';
import { formatInt, NBSP } from './format.js';
import { compareText, countryStats, groupByProcess } from './sorting.js';
import { fold } from './text.js';

/** No filters: every coffee is shown. Ratings use the rating keys ('like', 'meh', 'dislike'); process is a key from processOptions(). */
export function emptyFilters() {
  return { countries: [], process: '', roast: '', altitude: null, ratings: { p: '', d: '' }, roaster: '' };
}

/** An independent copy: the Filtry sheet changes a copy until "Pokaż N kaw". */
export const copyFilters = (f) => ({
  ...f,
  countries: [...f.countries],
  altitude: f.altitude && { ...f.altitude },
  ratings: { ...f.ratings },
});

const filterKey = (f) => JSON.stringify([
  [...f.countries].sort(), f.roast, f.altitude && [f.altitude.lo, f.altitude.hi], f.ratings.p, f.ratings.d, fold(f.roaster), f.process,
]);

/** True when both pick the same coffees in the same way. */
export const sameFilters = (a, b) => filterKey(a) === filterKey(b);

export function isFiltering(f) {
  return f.countries.length > 0 || Boolean(f.process || f.roast || f.altitude || f.roaster || f.ratings.p || f.ratings.d);
}

/**
 * True when the coffee passes every active filter. A blend matches any of its countries.
 * The altitude range keeps coffees whose range overlaps it; once it is set,
 * coffees without an altitude are left out.
 */
export function matchesFilters(coffee, f) {
  if (f.countries.length && !coffee.countries.some((c) => f.countries.includes(c.id))) return false;
  if (f.process && fold(coffee.process) !== f.process) return false;
  if (f.roast && coffee.roastKey !== f.roast) return false;
  if (f.altitude) {
    if (!coffee.altitude) return false;
    if (coffee.altitude.max < f.altitude.lo || coffee.altitude.min > f.altitude.hi) return false;
  }
  for (const key of Object.keys(f.ratings)) {
    if (f.ratings[key] && coffee.ratings[key] !== f.ratings[key]) return false;
  }
  if (f.roaster && fold(coffee.roaster) !== fold(f.roaster)) return false;
  return true;
}

export function applyFilters(coffees, f) {
  return isFiltering(f) ? coffees.filter((c) => matchesFilters(c, f)) : coffees;
}

/** Altitude slider limits: lowest and highest altitude, rounded out to whole hundreds. */
export function altitudeLimits(coffees) {
  const span = altitudeSpan(coffees);
  return span && { lo: Math.floor(span.min / 100) * 100, hi: Math.ceil(span.max / 100) * 100 };
}

/** The altitude slider as a filter: null while it still covers every altitude. */
export function altitudeFilter(lo, hi, limits) {
  if (!limits || (Math.min(lo, hi) <= limits.lo && Math.max(lo, hi) >= limits.hi)) return null;
  return { lo: Math.min(lo, hi), hi: Math.max(lo, hi) };
}

/** Country chips in the Filtry sheet: most coffees first, then A–Z. A blend counts for each of its countries. */
export function countryOptions(coffees) {
  return countryStats(coffees)
    .map((s) => ({ id: s.country.id, name: s.country.name, count: s.coffees.length }))
    .sort((a, b) => b.count - a.count || compareText(a.name, b.name));
}

/** Kinds of processing in the sheet (the same word in any letter case counts once), A–Z: [{ id, name, count }]. */
export function processOptions(coffees) {
  return groupByProcess(coffees).filter((g) => g.key).map((g) => ({ id: g.key, name: g.name, count: g.coffees.length }));
}

/** Roasters in the sheet (the same name in any letter case counts once), A–Z, with their number of coffees. */
export function roasterOptions(coffees) {
  const roasters = new Map();
  for (const coffee of coffees) {
    if (!coffee.roaster) continue;
    const key = fold(coffee.roaster);
    const entry = roasters.get(key) || { name: coffee.roaster, count: 0 };
    entry.count++;
    roasters.set(key, entry);
  }
  return [...roasters.values()].sort((a, b) => compareText(a.name, b.name));
}

export const HIGH_ALTITUDE = 1500;

/** Shortcut chips under the Kawy title. */
export const QUICK_FILTERS = [
  { id: 'all', label: 'Wszystkie' },
  { id: 'both', label: 'Oboje lubią' },
  { id: 'light', label: 'Jasne palenie' },
  { id: 'high', label: `Powyżej ${formatInt(HIGH_ALTITUDE)}${NBSP}m` },
];

export function isQuickOn(id, f, limits) {
  switch (id) {
    case 'all': return !isFiltering(f);
    case 'both': return f.ratings.p === 'like' && f.ratings.d === 'like';
    case 'light': return f.roast === 'jasne';
    case 'high':
      return Boolean(f.altitude) && f.altitude.lo === HIGH_ALTITUDE && f.altitude.hi >= (limits ? limits.hi : HIGH_ALTITUDE);
    default: return false;
  }
}

/** Turns a chip on or off. "Wszystkie" clears every filter. */
export function toggleQuick(id, f, limits) {
  if (id === 'all') return emptyFilters();
  const on = isQuickOn(id, f, limits);
  const next = copyFilters(f);
  if (id === 'both') next.ratings = { ...next.ratings, p: on ? '' : 'like', d: on ? '' : 'like' };
  if (id === 'light') next.roast = on ? '' : 'jasne';
  if (id === 'high') {
    next.altitude = on ? null : { lo: HIGH_ALTITUDE, hi: Math.max(HIGH_ALTITUDE, limits ? limits.hi : HIGH_ALTITUDE) };
  }
  return next;
}

/** Holds the current filters and tells the screens when they change. */
export function createFilterState() {
  let value = emptyFilters();
  const listeners = new Set();
  return {
    get: () => value,
    set(next) {
      value = next;
      listeners.forEach((listener) => listener(value));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
