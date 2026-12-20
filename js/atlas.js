// The numbers behind the Atlas tab and the country pages: countries grouped by
// continent, the words on each tile, and the altitude chart.
// A blend counts for every country and continent it lists.

import { CONTINENTS } from './countries.js';
import { countCoffees, formatAltitude, NBSP } from './format.js';
import { compareText, countryStats } from './sorting.js';

/** The last line of a tile: "1 100–1 450 m", "w mieszance" (only in blends) or "brak wysokości". */
export function whereText(stat) {
  if (stat.onlyBlends) return 'w mieszance';
  return formatAltitude(stat.altitude) || 'brak wysokości';
}

// Tiles: most coffees first; then countries with a known altitude (highest
// first), then those without one, then those only in blends; then A–Z.
const tier = (stat) => (stat.onlyBlends ? 2 : stat.altitude ? 0 : 1);
const top = (stat) => (stat.altitude ? stat.altitude.max : -1);
function compareTiles(a, b) {
  return b.coffees.length - a.coffees.length
    || tier(a) - tier(b)
    || top(b) - top(a)
    || compareText(a.country.name, b.country.name);
}

/**
 * The Atlas, continent by continent (Ameryka Łacińska, Afryka, Azja i Oceania,
 * Inne), leaving out continents without coffees.
 * -> [{ continent, count (different coffees), countries: [country stats] }]
 */
export function atlasSections(coffees) {
  const stats = countryStats(coffees);
  return CONTINENTS.map((continent) => {
    const countries = stats.filter((s) => s.country.continent === continent.key).sort(compareTiles);
    return { continent, count: new Set(countries.flatMap((s) => s.coffees)).size, countries };
  }).filter((section) => section.countries.length);
}

/** Under a country's name: "4 kawy · 1 100–1 450 m n.p.m."; only in blends: "1 kawa · w mieszance". */
export function countrySummary(stat) {
  const where = stat.onlyBlends ? 'w mieszance' : formatAltitude(stat.altitude, { npm: true });
  return [countCoffees(stat.coffees.length), where].filter(Boolean).join(' · ');
}

/** A blend seen from one of its countries: "Mieszanka z Etiopią", "Mieszanka z Brazylią i Kenią". */
export function blendWith(coffee, country) {
  const others = coffee.countries.filter((c) => c.id !== country.id).map((c) => c.instr || c.name);
  if (!others.length) return 'Mieszanka';
  const list = others.length === 1 ? others[0] : `${others.slice(0, -1).join(', ')} i ${others[others.length - 1]}`;
  return `Mieszanka z${NBSP}${list}`;
}

/** A coffee card on a country page: "region · altitude · roast", only the known parts; blends start with the mix. */
export function countryCardLine(coffee, country) {
  return [
    coffee.blend ? blendWith(coffee, country) : '',
    coffee.region,
    formatAltitude(coffee.altitude),
    coffee.roast && `${coffee.roast} palenie`,
  ].filter(Boolean).join(' · ');
}

// Half the axis is one of these, so the three labels are round numbers.
const STEPS = [50, 100, 150, 200, 250, 300, 400, 500, 750, 1000, 1500, 2000, 2500, 5000];

/**
 * Round labels for the altitude chart: [low, middle, high] covering lo..hi as
 * tightly as possible, with the data near the middle.
 * 1 100–1 450 m -> [1000, 1250, 1500] (as in the design); 1 550 m -> [1500, 1550, 1600].
 */
export function chartAxis(lo, hi) {
  const centre = (lo + hi) / 2;
  const distance = (start, step) => Math.abs(start + step - centre);
  for (const step of STEPS) {
    const base = Math.floor(lo / step) * step;
    const fits = [base, base - step].filter((start) => start >= 0 && start + 2 * step >= hi);
    if (fits.length) {
      const start = fits.reduce((best, next) => (distance(next, step) < distance(best, step) ? next : best));
      return [start, start + step, start + 2 * step];
    }
  }
  const step = Math.ceil(hi / 2000) * 1000; // higher than any coffee farm
  return [0, step, 2 * step];
}

/**
 * The "Wysokość uprawy" chart: one lane per coffee with a known altitude,
 * highest first, placed in % of the axis (from = to is a single value: a dot).
 * -> { axis, lanes: [{ coffee, from, to }], missing: [coffees without altitude] }, or null if none has one.
 */
export function altitudeChart(coffees) {
  const known = coffees
    .filter((c) => c.altitude)
    .sort((a, b) => b.altitude.max - a.altitude.max || b.altitude.min - a.altitude.min || compareText(a.name, b.name));
  if (!known.length) return null;
  const axis = chartAxis(Math.min(...known.map((c) => c.altitude.min)), Math.max(...known.map((c) => c.altitude.max)));
  const span = axis[2] - axis[0];
  const at = (value) => Math.round(((value - axis[0]) / span) * 1000) / 10;
  return {
    axis,
    lanes: known.map((coffee) => ({ coffee, from: at(coffee.altitude.min), to: at(coffee.altitude.max) })),
    missing: coffees.filter((c) => !c.altitude),
  };
}
