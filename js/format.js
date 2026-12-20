// How numbers, counts, altitudes, dates and prices are written in the app.

import { stripSpaces, tidy } from './text.js';

export const NBSP = ' ';            // no-break space
const WJ = '⁠';                     // word joiner: no line break allowed here
const RANGE = WJ + '–' + WJ;             // en dash that never starts or ends a line

/** Polish plural: one (1), few (2–4, 22–24…, but not 12–14), many (everything else). */
export function plural(n, one, few, many) {
  if (n === 1) return one;
  const last = n % 10;
  const lastTwo = n % 100;
  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? few : many;
}

/** 980 -> "980", 1250 -> "1 250": a no-break space separates thousands from 1 000 up. */
export function formatInt(n) {
  const digits = String(Math.round(n));
  return digits.length < 4 ? digits : digits.replace(/\B(?=(\d{3})+$)/g, NBSP);
}

const count = (n, word) => formatInt(n) + NBSP + word;

/** "1 kawa", "4 kawy", "19 kaw" */
export const countCoffees = (n) => count(n, plural(n, 'kawa', 'kawy', 'kaw'));

/** Filter button: "Pokaż 1 kawę", "Pokaż 3 kawy", "Pokaż 5 kaw"; nothing left: "Brak kaw". */
export const showCoffees = (n) =>
  n === 0 ? 'Brak kaw' : 'Pokaż ' + count(n, plural(n, 'kawę', 'kawy', 'kaw'));

/** "1 kraj", "3 kraje", "12 krajów" */
export const countCountries = (n) => count(n, plural(n, 'kraj', 'kraje', 'krajów'));

/** After "z": "z 1 kraju", "z 12 krajów" */
export const fromCountries = (n) => 'z' + NBSP + count(n, n === 1 ? 'kraju' : 'krajów');

/** "1 kawa pasuje", "3 kawy pasują", "7 kaw pasuje" */
export const coffeesMatch = (n) => countCoffees(n) + ' ' + plural(n, 'pasuje', 'pasują', 'pasuje');

/** {min, max} -> "1 250–1 450 m" or "1 600 m"; npm adds " n.p.m.". Never breaks across lines. */
export function formatAltitude(altitude, { npm = false } = {}) {
  if (!altitude) return '';
  const { min, max } = altitude;
  const value = min === max ? formatInt(min) : formatInt(min) + RANGE + formatInt(max);
  return value + NBSP + 'm' + (npm ? NBSP + 'n.p.m.' : '');
}

const two = (n) => String(n).padStart(2, '0');

/** {y, m, d} -> "21.02.2026" */
export function formatDate(date) {
  return date ? `${two(date.d)}.${two(date.m)}.${date.y}` : '';
}

/** A price that already says "zł" is shown as it is; a bare number becomes "65,00 zł". */
export function formatPrice(raw) {
  const text = tidy(raw);
  if (!text || /zł/i.test(text)) return text;
  const value = Number(stripSpaces(text).replace(',', '.'));
  if (!Number.isFinite(value)) return text;
  const [whole, cents] = value.toFixed(2).split('.');
  return formatInt(Number(whole)) + ',' + cents + NBSP + 'zł';
}

/** "dziś, 08:05", "14.12, 20:51", or in another year "14.12.2025, 20:51" (Polish 24-hour clock). */
export function formatWhen(time, now = Date.now()) {
  const t = new Date(time);
  const today = new Date(now);
  const clock = `${two(t.getHours())}:${two(t.getMinutes())}`;
  if (t.toDateString() === today.toDateString()) return `dziś, ${clock}`;
  const day = `${two(t.getDate())}.${two(t.getMonth() + 1)}`;
  return `${t.getFullYear() === today.getFullYear() ? day : `${day}.${t.getFullYear()}`}, ${clock}`;
}

/** Status line after a successful download. */
export function formatUpdated(time, now = Date.now()) {
  const age = now - time;
  return age >= 0 && age < 60 * 1000 ? 'Zaktualizowano przed chwilą' : 'Zaktualizowano ' + formatWhen(time, now);
}

/** Status line when the newest download failed and the saved copy is shown. */
export function formatOffline(time, now = Date.now()) {
  return 'Offline · dane z ' + formatWhen(time, now);
}
