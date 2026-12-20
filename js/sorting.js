// Orders for the Kawy list, grouping by country, and per-country numbers.

import { NO_COUNTRY } from './countries.js';
import { altitudeSpan } from './data.js';

const collator = new Intl.Collator('pl');
/** Polish alphabetical order (same as localeCompare(…, 'pl')). */
export const compareText = (a, b) => collator.compare(a, b);
const byName = (a, b) => compareText(a.name, b.name) || a.order - b.order;

export const SORTS = [
  { id: 'kraj', label: 'Kraj A–Z' },
  { id: 'nazwa', label: 'Nazwa A–Z' },
  { id: 'nowe', label: 'Ostatnio dodane' },
  { id: 'wysokosc', label: 'Najwyżej uprawiane' },
];
export const DEFAULT_SORT = 'kraj';

/** A flat, sorted copy. "nowe" = highest Lp. first; "wysokosc" = highest top altitude first, unknown last. */
export function sortCoffees(coffees, sortId) {
  const list = [...coffees];
  if (sortId === 'nowe') return list.sort((a, b) => b.order - a.order || byName(a, b));
  if (sortId === 'wysokosc') {
    const top = (c) => (c.altitude ? c.altitude.max : -1);
    return list.sort((a, b) => top(b) - top(a) || byName(a, b));
  }
  return list.sort(byName);
}

/**
 * Sections for "Kraj A–Z": a blend sits under its first country.
 * -> [{ country, coffees (A–Z), altitude: {min, max} | null }]
 */
export function groupByCountry(coffees) {
  const groups = new Map();
  for (const coffee of coffees) {
    const country = coffee.countries[0] || NO_COUNTRY;
    if (!groups.has(country.id)) groups.set(country.id, { country, coffees: [] });
    groups.get(country.id).coffees.push(coffee);
  }
  return [...groups.values()]
    .sort((a, b) => (a.country === NO_COUNTRY) - (b.country === NO_COUNTRY) || compareText(a.country.name, b.country.name))
    .map((g) => ({ ...g, coffees: g.coffees.sort(byName), altitude: altitudeSpan(g.coffees) }));
}

/** Number of different countries; blends count for every country they list. */
export function countCountriesIn(coffees) {
  const ids = new Set();
  for (const coffee of coffees) for (const country of coffee.countries) ids.add(country.id);
  return ids.size;
}

/**
 * Every country with all its coffees (blends count for each of their countries), A–Z.
 * onlyBlends: the country appears only in blends ("w mieszance").
 */
export function countryStats(coffees) {
  const map = new Map();
  for (const coffee of coffees) {
    for (const country of coffee.countries) {
      if (!map.has(country.id)) map.set(country.id, { country, coffees: [] });
      map.get(country.id).coffees.push(coffee);
    }
  }
  return [...map.values()]
    .map((s) => ({
      ...s,
      coffees: s.coffees.sort(byName),
      altitude: altitudeSpan(s.coffees),
      onlyBlends: s.coffees.every((c) => c.blend),
    }))
    .sort((a, b) => compareText(a.country.name, b.country.name));
}
