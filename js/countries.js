// Coffee countries: ISO code, continent, and the Polish instrumental form
// used in "Mieszanka z Etiopią". Matching ignores case, diacritics and extra
// spaces, and also accepts common English names.

import { capitalize, fold, tidy } from './text.js';

// short: on the Atlas segmented control; of: after "z" ("Brak kaw z Afryki").
export const CONTINENTS = [
  { key: 'am', name: 'Ameryka Łacińska', short: 'Ameryki', of: 'Ameryki Łacińskiej' },
  { key: 'af', name: 'Afryka', short: 'Afryka', of: 'Afryki' },
  { key: 'as', name: 'Azja i Oceania', short: 'Azja', of: 'Azji i Oceanii' },
  { key: 'other', name: 'Inne', short: 'Inne', of: 'innych krajów' },
];

// [Polish name, ISO code, instrumental ("z …"), other accepted names]
const TABLE = {
  am: [
    ['Brazylia', 'BR', 'Brazylią', ['Brazil']],
    ['Kolumbia', 'CO', 'Kolumbią', ['Colombia']],
    ['Peru', 'PE', 'Peru', []],
    ['Boliwia', 'BO', 'Boliwią', ['Bolivia']],
    ['Ekwador', 'EC', 'Ekwadorem', ['Ecuador']],
    ['Wenezuela', 'VE', 'Wenezuelą', ['Venezuela']],
    ['Gwatemala', 'GT', 'Gwatemalą', ['Guatemala']],
    ['Honduras', 'HN', 'Hondurasem', []],
    ['Salwador', 'SV', 'Salwadorem', ['El Salvador', 'Salvador']],
    ['Nikaragua', 'NI', 'Nikaraguą', ['Nicaragua']],
    ['Kostaryka', 'CR', 'Kostaryką', ['Costa Rica']],
    ['Panama', 'PA', 'Panamą', []],
    ['Meksyk', 'MX', 'Meksykiem', ['Mexico']],
    ['Jamajka', 'JM', 'Jamajką', ['Jamaica']],
    ['Haiti', 'HT', 'Haiti', []],
    ['Dominikana', 'DO', 'Dominikaną', ['Republika Dominikańska', 'Dominican Republic']],
    ['Kuba', 'CU', 'Kubą', ['Cuba']],
    ['Portoryko', 'PR', 'Portoryko', ['Puerto Rico', 'Porto Rico']],
  ],
  af: [
    ['Etiopia', 'ET', 'Etiopią', ['Ethiopia']],
    ['Kenia', 'KE', 'Kenią', ['Kenya']],
    ['Rwanda', 'RW', 'Rwandą', []],
    ['Burundi', 'BI', 'Burundi', []],
    ['Tanzania', 'TZ', 'Tanzanią', []],
    ['Uganda', 'UG', 'Ugandą', []],
    ['Kamerun', 'CM', 'Kamerunem', ['Cameroon']],
    ['DR Konga', 'CD', 'DR Konga', ['Kongo', 'Demokratyczna Republika Konga', 'DRK', 'DR Congo', 'DRC', 'Congo']],
    ['Malawi', 'MW', 'Malawi', []],
    ['Zambia', 'ZM', 'Zambią', []],
    ['Zimbabwe', 'ZW', 'Zimbabwe', []],
    ['Madagaskar', 'MG', 'Madagaskarem', ['Madagascar']],
    ['Wybrzeże Kości Słoniowej', 'CI', 'Wybrzeżem Kości Słoniowej', ['Ivory Coast', "Côte d'Ivoire"]],
  ],
  as: [
    ['Indie', 'IN', 'Indiami', ['India']],
    ['Indonezja', 'ID', 'Indonezją', ['Indonesia', 'Sumatra', 'Jawa', 'Java', 'Bali', 'Sulawesi']],
    ['Wietnam', 'VN', 'Wietnamem', ['Vietnam', 'Viet Nam']],
    ['Chiny', 'CN', 'Chinami', ['China']],
    ['Tajlandia', 'TH', 'Tajlandią', ['Thailand']],
    ['Laos', 'LA', 'Laosem', []],
    ['Mjanma', 'MM', 'Mjanmą', ['Myanmar', 'Birma', 'Burma']],
    ['Filipiny', 'PH', 'Filipinami', ['Philippines']],
    ['Papua-Nowa Gwinea', 'PG', 'Papuą-Nową Gwineą', ['Papua New Guinea', 'PNG']],
    ['Jemen', 'YE', 'Jemenem', ['Yemen']],
    ['Nepal', 'NP', 'Nepalem', []],
    ['Timor Wschodni', 'TL', 'Timorem Wschodnim', ['East Timor', 'Timor-Leste']],
    ['Tajwan', 'TW', 'Tajwanem', ['Taiwan']],
    ['Australia', 'AU', 'Australią', []],
  ],
};

/** Lookup key: no case, diacritics, apostrophes or hyphens. */
const keyOf = (name) =>
  fold(name).replace(/['’`]/g, '').replace(/[-‐‑–—]/g, ' ').replace(/\s+/g, ' ').trim();

/** Address-friendly id for #/kraj/<id>: "Wybrzeże Kości Słoniowej" -> "wybrzeze-kosci-sloniowej". */
const slugOf = (name) => keyOf(name).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const INDEX = new Map();
for (const [continent, rows] of Object.entries(TABLE)) {
  for (const [name, code, instr, aliases] of rows) {
    const country = Object.freeze({ id: slugOf(name), name, code, continent, instr, known: true });
    for (const alias of [name, ...aliases]) INDEX.set(keyOf(alias), country);
  }
}

/**
 * Finds a country by any accepted spelling. Unknown names are still shown:
 * code = first two letters, continent "Inne" (other), known = false.
 */
export function lookupCountry(raw) {
  const text = tidy(raw);
  if (!text) return null;
  const hit = INDEX.get(keyOf(text));
  if (hit) return hit;
  const name = capitalize(text);
  const letters = fold(name).replace(/[^a-z]/g, '');
  return Object.freeze({
    id: slugOf(name) || 'kraj',
    name,
    code: (letters.slice(0, 2) || '?').toUpperCase(),
    continent: 'other',
    instr: null,
    known: false,
  });
}

/** "Brazylia, Etiopia" -> two countries (a blend). Repeats are dropped. */
export function splitCountries(raw) {
  const seen = new Set();
  const list = [];
  for (const part of tidy(raw).split(',')) {
    const country = lookupCountry(part);
    if (country && !seen.has(country.id)) {
      seen.add(country.id);
      list.push(country);
    }
  }
  return list;
}

/** Stand-in for a coffee whose "Kraj" cell is empty. */
export const NO_COUNTRY = Object.freeze({
  id: 'bez-kraju', name: 'Bez kraju', code: '?', continent: 'other', instr: null, known: false,
});

/** Continent details by key ('am', 'af', 'as', 'other'). */
export function continentOf(key) {
  return CONTINENTS.find((c) => c.key === key) || CONTINENTS[CONTINENTS.length - 1];
}
