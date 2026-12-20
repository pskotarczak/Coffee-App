// Text helpers shared by the CSV reader, the country table and search.

// Every kind of space a sheet or a phone keyboard can produce, including
// no-break spaces (U+00A0, U+202F) and invisible joiners.
const ANY_SPACE = /[\s​⁠﻿]+/g;

/** Trims and turns every run of spaces into one normal space. null -> "". */
export function tidy(value) {
  return value == null ? '' : String(value).replace(ANY_SPACE, ' ').trim();
}

/** Removes all spaces: "1 600" -> "1600". */
export function stripSpaces(value) {
  return value == null ? '' : String(value).replace(ANY_SPACE, '');
}

/**
 * Comparison key that ignores case, extra spaces and diacritics:
 * "  Żurawina " -> "zurawina", "Łódź" -> "lodz".
 */
export function fold(value) {
  return tidy(value)
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

/** First letter in upper case: "narnia" -> "Narnia". */
export function capitalize(value) {
  const text = tidy(value);
  return text && text[0].toUpperCase() + text.slice(1);
}
