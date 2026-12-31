// Self-tests for Coffee-App. Open test.html in any browser; no internet needed.
// The sample rows below are made up; they only copy the shape of the real sheet.

import { parseCSV } from './csv.js';
import { fold } from './text.js';
import { lookupCountry, splitCountries } from './countries.js';
import {
  coffeesMatch, countCoffees, countCountries, formatAltitude, formatDate, formatInt,
  formatOffline, formatPrice, formatUpdated, formatWhen, fromCountries, showCoffees,
} from './format.js';
import {
  COLUMNS, DataError, KEYS, altitudeSpan, createStore, describeError, downloadCSV, isValidLink,
  normalizeRoast, parseAltitude, parseCoffees, parseDate, parseRating,
} from './data.js';
import {
  addRecent, findRanges, matchesAll, MAX_RECENT, parseRecent, popularNotes, queryWords, SCOPES, searchCoffees,
} from './search.js';
import { countCountriesIn, countryStats, groupByCountry, groupByProcess, sortCoffees } from './sorting.js';
import {
  altitudeFilter, altitudeLimits, applyFilters, copyFilters, countryOptions, createFilterState, emptyFilters, isFiltering,
  isQuickOn, matchesFilters, processOptions, roasterOptions, sameFilters, toggleQuick,
} from './filters.js';
import { bandSVG, placeBand, ridgeX } from './hero.js';
import { coffeeRow, esc, fitText, markHTML, ratingPills, rowSubtitle, statusLine, statusLineHTML } from './ui.js';
import { altitudeChart, atlasSections, blendWith, chartAxis, countryCardLine, countrySummary, whereText } from './atlas.js';
import { createAtlasScreen } from './ui-atlas.js';
import { openFilterSheet } from './ui-filtry.js';
import { createCoffeeScreen } from './ui-kawa.js';
import { createKawyScreen } from './ui-kawy.js';
import { createCountryScreen } from './ui-kraj.js';
import { createSearchScreen } from './ui-szukaj.js';
import { addPullToRefresh, PULL, rubberBand } from './ui-pull.js';
import { failureNote, openSettingsSheet } from './ui-settings.js';
import { createLinkForm } from './ui-setup.js';
import { openPageSheet } from './ui-sheet.js';
import { createRefresher, createToast } from './ui-toast.js';
import { VERSION } from './version.js';
import { parseHash } from './router.js';

/* A tiny test runner -------------------------------------------------------- */

const groups = [];
function group(name, define) {
  const tests = [];
  groups.push({ name, tests });
  define((title, fn) => tests.push({ title, fn }));
}
function same(actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`expected ${e}, got ${a}`);
}
function check(condition, message) {
  if (!condition) throw new Error(message);
}
async function fails(run, kind) {
  try {
    await run();
  } catch (err) {
    if (err.kind !== kind) throw new Error(`expected error "${kind}", got "${err.kind || err.message}"`);
    return err;
  }
  throw new Error(`expected error "${kind}", but it succeeded`);
}
/** Shows no-break spaces as normal spaces and drops word joiners, so expectations stay readable. */
const plain = (text) => text.replace(/ /g, ' ').replace(/⁠/g, '');

/* Sample data ----------------------------------------------------------------- */

const LINK = 'https://docs.google.com/spreadsheets/d/e/TEST/pub?gid=0&single=true&output=csv';
const HEADER =
  'Lp.,Data,Palarnia / Producent,Nazwa kawy,Kraj,Region,Wysokość (m n.p.m.),Rodzaj,Palenie,Metoda parzenia,Miejsce zakupu,Cena (zł),Przemek,Dominika,Notatki';
const SAMPLE = [
  HEADER,
  '1,,,Testowa Jedynka,Kolumbia,Huila,1 700,Arabica,jasne,,,,👍 Smakuje,Nie smakuje,"Cytryna, Miód"',
  '2,05.03.2026,Palarnia Próbna,Mieszanka Domowa,"Brazylia, Etiopia",,,Arabica,ŚREDNIE,V60,Kawiarnia X,48,Średnio,,"Orzech, Kakao"',
  '3,,,,Peru,,,,,,,,,,',
  ',,,,,,,,,,,,,,',
  ',2026-01-31,,Bez Numeru,Narnia,"Dolina, Północ",1200–1400,Arabica,Ciemne,,,"52,50 zł",,Smakuje,',
].join('\r\n') + '\r\n';

/* Tests ------------------------------------------------------------------------ */

group('CSV reader', (test) => {
  test('plain rows', () => same(parseCSV('a,b,c\nd,e,f'), [['a', 'b', 'c'], ['d', 'e', 'f']]));
  test('comma inside quotes', () => same(parseCSV('x,"Satipo, Junin",y'), [['x', 'Satipo, Junin', 'y']]));
  test('double quotes inside quotes', () => same(parseCSV('"Kenia ""AB""",z'), [['Kenia "AB"', 'z']]));
  test('line break inside quotes', () =>
    same(parseCSV('"Linia 1\nLinia 2",b\r\nc,d'), [['Linia 1\nLinia 2', 'b'], ['c', 'd']]));
  test('Windows line break inside quotes is kept', () => same(parseCSV('"a\r\nb",c'), [['a\r\nb', 'c']]));
  test('empty fields', () => same(parseCSV(',,x,'), [['', '', 'x', '']]));
  test('empty quoted field', () => same(parseCSV('a,"",b'), [['a', '', 'b']]));
  test('newline at the end adds no extra row', () => same(parseCSV('a,b\r\nc,d\r\n'), [['a', 'b'], ['c', 'd']]));
  test('no newline at the end', () => same(parseCSV('a,b\r\nc,d'), [['a', 'b'], ['c', 'd']]));
  test('old Mac line endings (CR only)', () => same(parseCSV('a\rb'), [['a'], ['b']]));
  test('byte-order mark is ignored', () => same(parseCSV('﻿Lp.,Nazwa kawy'), [['Lp.', 'Nazwa kawy']]));
  test('empty input', () => same(parseCSV(''), []));
  test('a row shaped like Google’s output', () => {
    const row = parseCSV(`${HEADER}\r\n5,,,Peru,Peru,"Satipo, Junin",1 550,Arabica,Jasne,,,,Średnio,Smakuje,"Orzech, Kakao"`)[1];
    same([row.length, row[5], row[6], row[14]], [15, 'Satipo, Junin', '1 550', 'Orzech, Kakao']);
  });
});

group('Altitude', (test) => {
  const parsed = (text) => parseAltitude(text);
  test('"1 600" with a normal space', () => same(parsed('1 600'), { min: 1600, max: 1600 }));
  test('"1 600" with a no-break space (as Google sends it)', () => same(parsed('1 600'), { min: 1600, max: 1600 }));
  test('"1 600" with a narrow no-break space', () => same(parsed('1 600'), { min: 1600, max: 1600 }));
  test('"1300-1500" (hyphen)', () => same(parsed('1300-1500'), { min: 1300, max: 1500 }));
  test('"1300–1500" (en dash)', () => same(parsed('1300–1500'), { min: 1300, max: 1500 }));
  test('"1 300 – 1 500 m"', () => same(parsed('1 300 – 1 500 m'), { min: 1300, max: 1500 }));
  test('"980"', () => same(parsed('980'), { min: 980, max: 980 }));
  test('empty', () => same(parsed(''), null));
  test('reversed range', () => same(parsed('1500-1300'), { min: 1300, max: 1500 }));
  test('text that is not an altitude', () => same(parsed('około 1500'), null));
  test('shown as "1 250–1 450 m"', () => same(plain(formatAltitude({ min: 1250, max: 1450 })), '1 250–1 450 m'));
  test('shown as "980 m" and "1 600 m n.p.m."', () =>
    same([formatAltitude({ min: 980, max: 980 }), formatAltitude({ min: 1600, max: 1600 }, { npm: true })].map(plain), ['980 m', '1 600 m n.p.m.']));
  test('never breaks across lines', () => {
    const text = formatAltitude({ min: 1250, max: 1450 }, { npm: true });
    check(!text.includes(' ') && text.includes('⁠–⁠'), 'found a breakable space or dash');
  });
  test('range over several coffees', () =>
    same(altitudeSpan([{ altitude: { min: 1100, max: 1100 } }, { altitude: { min: 1250, max: 1450 } }, { altitude: null }]), { min: 1100, max: 1450 }));
  test('no altitudes at all', () => same(altitudeSpan([{ altitude: null }]), null));
});

group('Ratings', (test) => {
  test('"Smakuje"', () => same(parseRating('Smakuje'), 'like'));
  test('"Nie smakuje" is not mistaken for "Smakuje"', () => same(parseRating('Nie smakuje'), 'dislike'));
  test('"Średnio"', () => same(parseRating('Średnio'), 'meh'));
  test('empty', () => same(parseRating(''), 'none'));
  test('any case and extra spaces', () => same(parseRating('  NIE   smakuje '), 'dislike'));
  test('"Niesmakuje" written together', () => same(parseRating('Niesmakuje'), 'dislike'));
  test('with emoji', () => same(['👍 Smakuje', '🤷 Średnio', '👎 Nie smakuje'].map(parseRating), ['like', 'meh', 'dislike']));
});

group('Polish wording', (test) => {
  test('kawa / kawy / kaw', () =>
    same([0, 1, 2, 4, 5, 12, 13, 14, 19, 21, 22, 25, 112].map((n) => plain(countCoffees(n))),
      ['0 kaw', '1 kawa', '2 kawy', '4 kawy', '5 kaw', '12 kaw', '13 kaw', '14 kaw', '19 kaw', '21 kaw', '22 kawy', '25 kaw', '112 kaw']));
  test('filter button: Pokaż 1 kawę / 3 kawy / 5 kaw', () =>
    same([0, 1, 3, 5, 12, 22].map((n) => plain(showCoffees(n))),
      ['Brak kaw', 'Pokaż 1 kawę', 'Pokaż 3 kawy', 'Pokaż 5 kaw', 'Pokaż 12 kaw', 'Pokaż 22 kawy']));
  test('kraj / kraje / krajów', () =>
    same([1, 2, 4, 5, 12, 13, 22].map((n) => plain(countCountries(n))),
      ['1 kraj', '2 kraje', '4 kraje', '5 krajów', '12 krajów', '13 krajów', '22 kraje']));
  test('after "z": z 1 kraju, z N krajów', () =>
    same([1, 2, 12].map((n) => plain(fromCountries(n))), ['z 1 kraju', 'z 2 krajów', 'z 12 krajów']));
  test('pasuje / pasują', () =>
    same([1, 3, 7, 12, 22].map((n) => plain(coffeesMatch(n))),
      ['1 kawa pasuje', '3 kawy pasują', '7 kaw pasuje', '12 kaw pasuje', '22 kawy pasują']));
  test('no-break space for thousands, from 1 000 up', () =>
    same([980, 1000, 1250, 12500].map(formatInt), ['980', '1 000', '1 250', '12 500']));
});

group('Dates, prices and roast', (test) => {
  test('dd/mm/yyyy', () => same(formatDate(parseDate('21/02/2026')), '21.02.2026'));
  test('dd.mm.yyyy', () => same(formatDate(parseDate('21.02.2026')), '21.02.2026'));
  test('yyyy-mm-dd', () => same(formatDate(parseDate('2026-02-21')), '21.02.2026'));
  test('empty or impossible dates', () => same([parseDate(''), parseDate('31/02/2026'), parseDate('luty')], [null, null, null]));
  test('a price with "zł" is kept as it is', () => same(formatPrice('65,00 zł'), '65,00 zł'));
  test('a bare number becomes "65,00 zł"', () =>
    same(['65', '65.5', '65,5', ''].map((p) => plain(formatPrice(p))), ['65,00 zł', '65,50 zł', '65,50 zł', '']));
  test('roast spelling is unified', () =>
    same(['jasne', 'ŚREDNIE', ' Ciemne ', ''].map((r) => normalizeRoast(r).label), ['Jasne', 'Średnie', 'Ciemne', '']));
});

group('Search ignores case and Polish letters', (test) => {
  const finds = (query, text) => matchesAll(queryWords(query), text);
  test('"zurawina" finds "Żurawina"', () => same(finds('zurawina', 'Malina, Żurawina, Dzika Róża'), true));
  test('"lodz" finds "łódź"', () => same(finds('lodz', 'łódź'), true));
  test('"ŻURAWINA" finds "żurawina"', () => same(finds('ŻURAWINA', 'żurawina'), true));
  test('part of a word: "czeko"', () => same(finds('czeko', 'Mleczna czekolada'), true));
  test('several words: all must match', () =>
    same([finds('mleczna truskawka', 'Mleczna czekolada, Truskawka'), finds('mleczna malina', 'Mleczna czekolada, Truskawka')], [true, false]));
  test('words may match different fields', () => same(finds('brazylia kakao', ['Brazylia', 'Orzech, Kakao']), true));
  test('an empty search matches nothing', () => same(finds('   ', 'Kakao'), false));
  test('all Polish letters fold', () => same(fold('Zażółć gęślą jaźń ŁÓDŹ'), 'zazolc gesla jazn lodz'));
});

group('Countries and continents', (test) => {
  const pick = (c) => [c.name, c.code, c.continent];
  test('Polish name', () => same(pick(lookupCountry('Brazylia')), ['Brazylia', 'BR', 'am']));
  test('ignores case, spaces and diacritics', () =>
    same(['  ETIOPIA ', 'wybrzeze kosci sloniowej', 'Papua Nowa Gwinea'].map((n) => lookupCountry(n).code), ['ET', 'CI', 'PG']));
  test('English names work too', () =>
    same(['Brazil', 'Costa Rica', 'Ethiopia'].map((n) => lookupCountry(n).name), ['Brazylia', 'Kostaryka', 'Etiopia']));
  test('Sumatra counts as Indonesia', () => same(pick(lookupCountry('Sumatra')), ['Indonezja', 'ID', 'as']));
  test('a blend gives several countries', () => same(splitCountries('Brazylia, Etiopia').map((c) => c.code), ['BR', 'ET']));
  test('the same country twice counts once', () => same(splitCountries('Brazylia, Brazil').map((c) => c.code), ['BR']));
  test('unknown country: first two letters, continent "Inne"', () =>
    same([...pick(lookupCountry('narnia')), lookupCountry('narnia').known], ['Narnia', 'NA', 'other', false]));
  test('forms for "Mieszanka z …"', () =>
    same(['Etiopia', 'Brazylia', 'Kenia', 'Indie'].map((n) => lookupCountry(n).instr), ['Etiopią', 'Brazylią', 'Kenią', 'Indiami']));
});

group('Sheet rows to coffees', (test) => {
  const sample = () => parseCoffees(SAMPLE);
  const pick = (c) => [c.name, c.code, c.continent];
  test('rows without a name, and empty rows, are skipped', () => {
    const data = sample();
    same([data.coffees.length, data.skipped], [3, { noName: 1, empty: 1 }]);
  });
  test('"Lp." is the id; the row number is used when it is empty', () => same(sample().coffees.map((c) => c.id), ['1', '2', 'w6']));
  test('a full row', () => {
    const first = sample().coffees[0];
    same(
      [first.name, first.countries.map((c) => c.code), first.region, first.altitude, first.roast, first.ratings, first.notes],
      ['Testowa Jedynka', ['CO'], 'Huila', { min: 1700, max: 1700 }, 'Jasne', { p: 'like', d: 'dislike' }, ['Cytryna', 'Miód']],
    );
  });
  test('purchase details', () => {
    const blend = sample().coffees[1];
    same([blend.date, blend.roaster, blend.place, plain(blend.price), blend.brew], ['05.03.2026', 'Palarnia Próbna', 'Kawiarnia X', '48,00 zł', 'V60']);
  });
  test('a blend lists every country', () => {
    const blend = sample().coffees[1];
    same([blend.blend, blend.countries.map((c) => c.code)], [true, ['BR', 'ET']]);
  });
  test('one rating missing', () => same(sample().coffees[1].ratings, { p: 'meh', d: 'none' }));
  test('a region with a comma stays whole', () => same(sample().coffees[2].region, 'Dolina, Północ'));
  test('unknown country is shown, coded and warned about', () => {
    const data = sample();
    same(pick(data.coffees[2].countries[0]), ['Narnia', 'NA', 'other']);
    check(data.warnings.length === 1 && data.warnings[0].includes('Narnia'), `expected one warning about Narnia, got ${JSON.stringify(data.warnings)}`);
  });
  test('empty cells are empty text, never "undefined"', () => {
    const data = sample();
    for (const c of data.coffees) {
      for (const key of ['name', 'roaster', 'region', 'species', 'variety', 'process', 'roast', 'brew', 'place', 'price', 'date']) {
        check(typeof c[key] === 'string', `${c.name}: ${key} is ${typeof c[key]}`);
      }
    }
    check(!JSON.stringify(data).includes('undefined'), 'found "undefined"');
  });
  test('people come from the rating column headers', () =>
    same(sample().people, [{ key: 'p', name: 'Przemek', letter: 'P' }, { key: 'd', name: 'Dominika', letter: 'D' }]));
  test('columns are found by name, in any order; extra or missing ones are fine', () => {
    const c = parseCoffees('Notatki, Nazwa kawy ,Kraj,Moja kolumna,Przemek\n"A, B",Kawa X,Kenia,coś,Smakuje\n').coffees[0];
    same([c.name, c.countries[0].code, c.notes, c.ratings, c.region], ['Kawa X', 'KE', ['A', 'B'], { p: 'like', d: 'none' }, '']);
  });
  test('a missing "Nazwa kawy" column gives a clear error', () => fails(() => parseCoffees('Lp.,Kraj\n1,Peru'), 'no-name-column'));
  test('an empty sheet gives a clear error', () => fails(() => parseCoffees(''), 'empty'));
});

group('Sheet link and messages', (test) => {
  test('a published CSV link is accepted', () => same(isValidLink(LINK), true));
  test('other links are refused', () =>
    same(
      ['http://docs.google.com/spreadsheets/d/e/X/pub?output=csv', 'https://example.com/pub?output=csv',
        'https://docs.google.com/spreadsheets/d/e/X/pubhtml', 'kawa', ''].map(isValidLink),
      [false, false, false, false, false],
    ));
  test('messages are in Polish', () => same(describeError(new DataError('no-name-column')), 'W arkuszu brakuje kolumny „Nazwa kawy”.'));
  test('a broken connection says what to do', () => same(
    [describeError(new TypeError('Load failed')), describeError(new DataError('offline'))],
    ['Sprawdź połączenie z internetem i spróbuj ponownie.', 'Brak połączenia z internetem.'],
  ));
});

group('Download', (test) => {
  const respond = (body, status = 200) => async () => ({ ok: status < 400, status, text: async () => body });
  test('asks for a fresh copy every time (no caching)', async () => {
    let seen;
    const text = await downloadCSV(LINK, {
      fetchImpl: async (url, options) => {
        seen = { url, options };
        return { ok: true, status: 200, text: async () => SAMPLE };
      },
    });
    same([text === SAMPLE, /&_=\d+$/.test(seen.url), seen.options.cache], [true, true, 'no-store']);
  });
  test('"not found" gives an "http" error', async () => {
    const err = await fails(() => downloadCSV(LINK, { fetchImpl: respond('', 404) }), 'http');
    same(err.detail, 404);
  });
  test('a web page instead of the CSV is recognised', () =>
    fails(() => downloadCSV(LINK, { fetchImpl: respond('<!DOCTYPE html><html><body>Błąd</body></html>') }), 'not-csv'));
  test('gives up after the time limit', () => {
    const never = (url, { signal }) =>
      new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      });
    return fails(() => downloadCSV(LINK, { fetchImpl: never, timeout: 30 }), 'timeout');
  });
  test('no connection is reported', async () => {
    try {
      await downloadCSV(LINK, { fetchImpl: async () => { throw new TypeError('Load failed'); } });
      throw new Error('expected an error');
    } catch (err) {
      check(err.kind === 'network' || err.kind === 'offline', `got "${err.kind || err.message}"`);
    }
  });
});

group('Offline copy on the device', (test) => {
  const memory = (initial = {}) => {
    const data = { ...initial };
    return {
      data,
      get: (key) => (key in data ? data[key] : null),
      set: (key, value) => { data[key] = String(value); return true; },
      remove: (key) => { delete data[key]; },
    };
  };
  const counter = (result) => {
    const fn = async () => {
      fn.calls++;
      if (result instanceof Error) throw result;
      return result;
    };
    fn.calls = 0;
    return fn;
  };
  const quiet = () => {};
  const savedAt = new Date(2026, 11, 14, 20, 0).getTime();
  const saved = () => memory({ [KEYS.link]: LINK, [KEYS.csv]: SAMPLE, [KEYS.time]: String(savedAt) });

  test('shows the saved copy at once, before any download', () => {
    const download = counter(SAMPLE);
    const store = createStore({ storage: saved(), download, now: () => savedAt + 60000, warn: quiet });
    same([store.state.data.coffees.length, store.state.updatedAt, download.calls], [3, savedAt, 0]);
  });
  test('no new download within 30 seconds of the last one', async () => {
    const download = counter(SAMPLE);
    const store = createStore({ storage: saved(), download, now: () => savedAt + 29000, warn: quiet });
    await store.refresh();
    same(download.calls, 0);
    await store.refresh({ force: true });
    same(download.calls, 1);
  });
  test('downloads after 30 seconds and saves the new copy', async () => {
    const storage = saved();
    const fresh = SAMPLE.replace('Testowa Jedynka', 'Nowa Nazwa');
    const store = createStore({ storage, download: counter(fresh), now: () => savedAt + 31000, warn: quiet });
    await store.refresh();
    same([store.state.data.coffees[0].name, storage.data[KEYS.csv] === fresh, storage.data[KEYS.time]], ['Nowa Nazwa', true, String(savedAt + 31000)]);
  });
  test('offline: keeps showing the saved copy', async () => {
    const store = createStore({ storage: saved(), download: counter(new DataError('offline')), now: () => savedAt + 31000, warn: quiet });
    await store.refresh();
    same([store.state.data.coffees.length, store.state.error.kind, store.state.loading], [3, 'offline', false]);
  });
  test('a broken sheet never replaces the saved copy', async () => {
    const storage = saved();
    const store = createStore({ storage, download: counter('Lp.,Kraj\r\n1,Peru'), now: () => savedAt + 31000, warn: quiet });
    await store.refresh();
    same([store.state.error.kind, storage.data[KEYS.csv] === SAMPLE, store.state.data.coffees.length], ['no-name-column', true, 3]);
  });
  test('only one download at a time', async () => {
    const download = counter(SAMPLE);
    const store = createStore({ storage: saved(), download, now: () => savedAt + 31000, warn: quiet });
    await Promise.all([store.refresh({ force: true }), store.refresh({ force: true })]);
    same(download.calls, 1);
  });
  test('a wrong link is refused before downloading', async () => {
    const download = counter(SAMPLE);
    const store = createStore({ storage: memory(), download, warn: quiet });
    await fails(() => store.connect('https://example.com/kawy.csv'), 'invalid-link');
    same(download.calls, 0);
  });
  test('a working link is saved together with its data', async () => {
    const storage = memory();
    const store = createStore({ storage, download: counter(SAMPLE), now: () => savedAt, warn: quiet });
    await store.connect(`  ${LINK} `);
    same([storage.data[KEYS.link], store.state.data.coffees.length], [LINK, 3]);
  });
  test('without a saved link nothing is downloaded', async () => {
    const download = counter(SAMPLE);
    const store = createStore({ storage: memory(), download, warn: quiet });
    await store.refresh({ force: true });
    same([download.calls, store.state.data], [0, null]);
  });
  test('an unchanged sheet keeps the same coffees, so screens are not redrawn', async () => {
    const storage = saved();
    const store = createStore({ storage, download: counter(SAMPLE), now: () => savedAt + 31000, warn: quiet });
    const before = store.state.data;
    await store.refresh();
    same([store.state.data === before, store.state.updatedAt, storage.data[KEYS.time]], [true, savedAt + 31000, String(savedAt + 31000)]);
  });
});

// Made-up coffees for the list: Polish letters, a blend, one without a country.
const LIST_SAMPLE = [
  'Lp.,Nazwa kawy,Kraj,Region,Wysokość (m n.p.m.),Palenie,Palarnia / Producent,Przemek,Dominika',
  '1,Mleko,Etiopia,Sidamo,1900-2100,Jasne,,Smakuje,Smakuje',
  '2,Łasica,Brazylia,,1100,Ciemne,Palarnia Próbna,Smakuje,Średnio',
  '3,Lody,"Brazylia, Kenia",,,Średnie,,Smakuje,Smakuje',
  '4,Zebra,,,1500,Jasne,,Nie smakuje,Smakuje',
  '5,Arbuz,Indie,,1300-1500,jasne,,,Smakuje',
  '6,Ćma,Indie,,,,,,',
].join('\n');
const listCoffees = () => parseCoffees(LIST_SAMPLE).coffees;
const names = (coffees) => coffees.map((c) => c.name);

group('Sorting the list', (test) => {
  test('"Kraj A–Z": countries A–Z, a blend under its first country, "Bez kraju" last', () =>
    same(groupByCountry(listCoffees()).map((g) => [g.country.name, names(g.coffees)]),
      [['Brazylia', ['Lody', 'Łasica']], ['Etiopia', ['Mleko']], ['Indie', ['Arbuz', 'Ćma']], ['Bez kraju', ['Zebra']]]));
  test('section header numbers: coffees and altitude range', () =>
    same(groupByCountry(listCoffees()).map((g) => [g.coffees.length, g.altitude]),
      [[2, { min: 1100, max: 1100 }], [1, { min: 1900, max: 2100 }], [2, { min: 1300, max: 1500 }], [1, { min: 1500, max: 1500 }]]));
  test('"Nazwa A–Z" uses Polish order (L, Ł, M; C, Ć)', () =>
    same(names(sortCoffees(listCoffees(), 'nazwa')), ['Arbuz', 'Ćma', 'Lody', 'Łasica', 'Mleko', 'Zebra']));
  test('"Ostatnio dodane": highest Lp. first', () =>
    same(names(sortCoffees(listCoffees(), 'nowe')), ['Ćma', 'Arbuz', 'Zebra', 'Lody', 'Łasica', 'Mleko']));
  test('"Najwyżej uprawiane": by top altitude, unknown last', () =>
    same(names(sortCoffees(listCoffees(), 'wysokosc')), ['Mleko', 'Arbuz', 'Zebra', 'Łasica', 'Ćma', 'Lody']));
  test('"Obróbka A–Z": one section per kind in any letter case, unknown last', () => {
    const { coffees } = parseCoffees('Lp.,Nazwa kawy,Obróbka\n1,Mleko,washed\n2,Zebra,\n3,Lody,Natural\n4,Arbuz,Washed');
    same(groupByProcess(coffees).map((g) => [g.name, names(g.coffees)]),
      [['Natural', ['Lody']], ['Washed', ['Arbuz', 'Mleko']], ['Nieznana obróbka', ['Zebra']]]);
  });
  test('sorting does not change the original list', () => {
    const list = listCoffees();
    sortCoffees(list, 'nazwa');
    same(names(list), ['Mleko', 'Łasica', 'Lody', 'Zebra', 'Arbuz', 'Ćma']);
  });
  test('country count includes countries that are only in blends', () => same(countCountriesIn(listCoffees()), 4));
  test('Atlas numbers: a blend counts for every country; "w mieszance" when only in blends', () =>
    same(countryStats(listCoffees()).map((s) => [s.country.name, s.coffees.length, s.onlyBlends]),
      [['Brazylia', 2, false], ['Etiopia', 1, false], ['Indie', 2, false], ['Kenia', 1, true]]));
});

group('Quick filters', (test) => {
  const limits = () => altitudeLimits(listCoffees());
  const after = (...chips) => chips.reduce((f, id) => toggleQuick(id, f, limits()), emptyFilters());
  const shown = (f) => names(applyFilters(listCoffees(), f));
  test('no filters: every coffee is shown', () => same([isFiltering(emptyFilters()), shown(emptyFilters()).length], [false, 6]));
  test('"Oboje lubią": both people like it', () => same(shown(after('both')), ['Mleko', 'Lody']));
  test('"Jasne palenie": light roast, whatever the spelling', () => same(shown(after('light')), ['Mleko', 'Zebra', 'Arbuz']));
  test('"Powyżej 1 500 m": top altitude 1 500 m or more', () => same(shown(after('high')), ['Mleko', 'Zebra', 'Arbuz']));
  test('chips combine', () => same(shown(after('both', 'light', 'high')), ['Mleko']));
  test('tapping a chip again turns it off', () => same(isFiltering(after('both', 'both')), false));
  test('"Wszystkie" clears every filter', () => same(isFiltering(after('both', 'light', 'all')), false));
  test('chip states', () => {
    const f = after('high');
    same(['all', 'both', 'light', 'high'].map((id) => isQuickOn(id, f, limits())), [false, false, false, true]);
  });
  test('altitude limits are rounded out to hundreds', () =>
    same(altitudeLimits([{ altitude: { min: 1332, max: 1332 } }, { altitude: { min: 1650, max: 1810 } }]), { lo: 1300, hi: 1900 }));
  test('an altitude range keeps overlapping coffees and drops unknown ones', () =>
    same(shown({ ...emptyFilters(), altitude: { lo: 1000, hi: 1400 } }), ['Łasica', 'Arbuz']));
  test('a blend matches any of its countries', () => same(shown({ ...emptyFilters(), countries: ['kenia'] }), ['Lody']));
  test('one person\'s rating', () => same(shown({ ...emptyFilters(), ratings: { p: 'like', d: '' } }), ['Mleko', 'Łasica', 'Lody']));
  const PROCESS_SAMPLE = 'Lp.,Nazwa kawy,Obróbka\n1,Mleko,washed\n2,Zebra,\n3,Lody,Natural\n4,Arbuz,Washed';
  test('kinds of processing: any letter case counts once, empty cells are left out', () =>
    same(processOptions(parseCoffees(PROCESS_SAMPLE).coffees).map((o) => [o.id, o.name, o.count]), [['natural', 'Natural', 1], ['washed', 'Washed', 2]]));
  test('filter by processing', () => {
    const f = { ...emptyFilters(), process: 'washed' };
    same([names(applyFilters(parseCoffees(PROCESS_SAMPLE).coffees, f)), isFiltering(f), sameFilters(f, emptyFilters())], [['Mleko', 'Arbuz'], true, false]);
  });
  test('the "Obróbka" chip: after "Wszystkie", names the picked kind, hidden when the sheet has none', () => {
    const chipsFor = (csv, process) => {
      const filters = createFilterState();
      filters.set({ ...emptyFilters(), process });
      const screen = createKawyScreen({ store: fakeStore({ data: parseCoffees(csv) }), filters, refresh: () => {} });
      screen.destroy();
      return [...screen.el.querySelectorAll('.chip')].slice(0, 2).map((c) => [c.textContent, c.getAttribute('aria-pressed')]);
    };
    same([chipsFor(PROCESS_SAMPLE, ''), chipsFor(PROCESS_SAMPLE, 'washed'), chipsFor('Nazwa kawy\nMleko', '')], [
      [['Wszystkie', 'true'], ['Obróbka', 'false']],
      [['Wszystkie', 'false'], ['Obróbka: Washed', 'true']],
      [['Wszystkie', 'true'], ['Oboje lubią', 'false']]]);
  });
  test('filters by roaster ignore case', () =>
    same(listCoffees().filter((c) => matchesFilters(c, { ...emptyFilters(), roaster: 'palarnia próbna' })).length, 1));
});

group('Mountain picture', (test) => {
  const room = { minY: 60, maxY: 230 };
  test('1 250–1 450 m sits where the mockup has it', () => same(placeBand({ min: 1250, max: 1450 }, room), { top: 125, bottom: 145, ref: 70 }));
  test('a high coffee moves down below the back button, with the 2 000 m line', () =>
    same(placeBand({ min: 1650, max: 1810 }, { minY: 120, maxY: 230 }), { top: 120, bottom: 136, ref: 101 }));
  test('a low coffee moves up above the content sheet', () =>
    same(placeBand({ min: 600, max: 600 }, { minY: 60, maxY: 200 }).top, 200));
  test('a very tall range is squeezed to fit', () => {
    const p = placeBand({ min: 900, max: 2300 }, { minY: 110, maxY: 170 });
    same([p.top, p.bottom].map((y) => Math.round(y * 1000) / 1000), [110, 170]);
  });
  test('the dot sits on the front ridge', () => same([ridgeX(222), ridgeX(186), ridgeX(169), ridgeX(75), ridgeX(40)], [0, 60, 90, 200, 200]));
  test('one altitude: a dashed line; a range: a band', () => {
    const line = bandSVG({ top: 90, bottom: 90 });
    const band = bandSVG({ top: 125, bottom: 145 });
    same([line.includes('band-single'), line.includes('<rect'), band.includes('<rect')], [true, false, true]);
  });
});

group('List rows', (test) => {
  const byName = (name) => listCoffees().find((c) => c.name === name);
  test('subtitle: region · altitude', () => same(plain(rowSubtitle(byName('Mleko'))), 'Sidamo · 1 900–2 100 m'));
  test('no region: the roaster', () => same(plain(rowSubtitle(byName('Łasica'))), 'Palarnia Próbna · 1 100 m'));
  test('a blend: "Mieszanka: …"', () => same(rowSubtitle(byName('Lody')), 'Mieszanka: Brazylia, Kenia'));
  test('nothing else known: the roast', () => same(rowSubtitle({ ...byName('Zebra'), altitude: null }), 'Jasne palenie'));
  test('pills are read out as words', () =>
    check(ratingPills(byName('Łasica')).includes('aria-label="Przemek: smakuje, Dominika: średnio"'), 'missing spoken label'));
  test('one rating missing: a grey pill', () => check(ratingPills(byName('Arbuz')).includes('r-none'), 'no grey pill'));
  test('both missing: "Brak oceny"', () => check(ratingPills(byName('Ćma')).includes('>Brak oceny<'), 'no "Brak oceny"'));
  test('text from the sheet cannot break the page', () => same(esc('<b>"Kawa" & co</b>'), '&lt;b&gt;&quot;Kawa&quot; &amp; co&lt;/b&gt;'));
});

group('Screen addresses', (test) => {
  const short = (hash) => { const r = parseHash(hash); return [r.name, r.id || '', r.root, r.hash]; };
  test('tabs', () => same(['#/kawy', '#/atlas', '#/szukaj'].map(short),
    [['kawy', '', true, '#/kawy'], ['atlas', '', true, '#/atlas'], ['szukaj', '', true, '#/szukaj']]));
  test('a coffee and a country', () => same([short('#/kawa/15'), short('#/kraj/wybrzeze-kosci-sloniowej')],
    [['kawa', '15', false, '#/kawa/15'], ['kraj', 'wybrzeze-kosci-sloniowej', false, '#/kraj/wybrzeze-kosci-sloniowej']]));
  test('empty or unknown addresses open Kawy', () => same(['', '#', '#/', '#/nic', '#/kawa/'].map((h) => short(h)[3]),
    ['#/kawy', '#/kawy', '#/kawy', '#/kawy', '#/kawy']));
});

// Made-up coffees for search: Polish letters, a blend, two spellings of one roaster and of one note.
const SEARCH_SAMPLE = [
  'Lp.,Nazwa kawy,Kraj,Region,Palarnia / Producent,Palenie,Metoda parzenia,Miejsce zakupu,Notatki',
  '1,Łódź Poranna,Kolumbia,Huila,Palarnia Próbna,Jasne,V60,Kawiarnia X,"Żurawina, Mleczna czekolada"',
  '2,Zebra,Etiopia,Sidamo,,Średnie,,,"mleczna Czekolada, Jaśmin"',
  '3,Czekoladowy Sen,"Brazylia, Etiopia",,palarnia próbna,Ciemne,Aeropress,,"Orzech Włoski, Kakao"',
  '4,Arbuz,Kenia,,,,,,"Gorzka czekolada, Orzech włoski"',
  '5,Banan,Peru,,,,,,Orzech włoski',
].join('\n');
const searchSample = () => parseCoffees(SEARCH_SAMPLE).coffees;
const found = (query, scope) => searchCoffees(searchSample(), query, scope).map((m) => m.coffee.name);

group('Search results', (test) => {
  const first = (query, scope) => searchCoffees(searchSample(), query, scope)[0];
  test('six places to look', () => same(SCOPES.map((s) => s.label), ['Wszędzie', 'Nuty', 'Nazwa', 'Kraj i region', 'Palarnia', 'Obróbka']));
  test('Obróbka: its own place to look, and part of everywhere', () => {
    const { coffees } = parseCoffees('Lp.,Nazwa kawy,Kraj,Obróbka\n1,Mleko,Kenia,Washed\n2,Washed Zebra,Peru,Natural');
    const look = (scope) => searchCoffees(coffees, 'WASH', scope).map((m) => [m.coffee.name, m.hits]);
    same([look('process'), look('all')], [[['Mleko', ['Washed']]], [['Mleko', ['Washed']], ['Washed Zebra', []]]]);
  });
  test('everywhere, A–Z (Polish order)', () => same(found('czekolada'), ['Arbuz', 'Łódź Poranna', 'Zebra']));
  test('"zurawina" finds the note "Żurawina"', () => same([found('zurawina'), first('zurawina').hits], [['Łódź Poranna'], ['Żurawina']]));
  test('"lodz" finds "Łódź" in the name', () => same([found('lodz', 'name'), first('lodz', 'name').nameRanges], [['Łódź Poranna'], [[0, 4]]]));
  test('parts of words match', () => same([found('czekolad', 'name'), first('czekolad', 'name').nameRanges], [['Czekoladowy Sen'], [[0, 8]]]));
  test('Nuty looks only at tasting notes', () => same([found('czekolad', 'notes'), found('sen', 'notes')], [['Arbuz', 'Łódź Poranna', 'Zebra'], []]));
  test('several words must all match', () => same(found('etiopia orzech'), ['Czekoladowy Sen']));
  test('…and each is highlighted where it matched', () => {
    const m = first('etiopia orzech');
    same([m.countries, m.hits], [[false, true], ['Orzech Włoski']]);
  });
  test('Kraj i region: country or region', () => same([found('sidamo', 'origin'), found('brazylia', 'origin'), found('huila', 'notes')],
    [['Zebra'], ['Czekoladowy Sen'], []]));
  test('Palarnia ignores letter case', () => same([found('PRÓBNA', 'roaster'), first('probna', 'roaster').hits], [['Czekoladowy Sen', 'Łódź Poranna'], ['palarnia próbna']]));
  test('everywhere also covers roast, brewing and shop', () => same([first('aeropress').hits, first('kawiarnia').hits, first('ciemne').hits],
    [['Aeropress'], ['Kawiarnia X'], ['Ciemne palenie']]));
  test('a matching note is highlighted whole, as in the design', () => same(first('gorzka').hits, ['Gorzka czekolada']));
  test('empty or blank: no results', () => same([found(''), found('   ')], [[], []]));
  test('an unknown scope searches everywhere', () => same(found('aeropress', 'nope'), ['Czekoladowy Sen']));
});

group('Search highlighting', (test) => {
  test('ignores case and accents, keeps the original text', () => same(findRanges('Żurawina i łódź', ['lodz', 'zura']), [[0, 4], [11, 15]]));
  test('overlapping matches are joined', () => same(findRanges('Żurawina', ['zura', 'rawi']), [[0, 6]]));
  test('every occurrence is found', () => same(findRanges('kawa z kawą', ['kaw']), [[0, 3], [7, 10]]));
  test('extra spaces do not shift the marks', () => same(findRanges('El  Zapote', ['zapote']), [[4, 10]]));
  test('marked text is still made safe', () => same([markHTML('El Zapote', [[3, 9]]), markHTML('<b>', [[0, 1]])],
    ['El <mark>Zapote</mark>', '<mark>&lt;</mark>b&gt;']));
});

group('Before typing', (test) => {
  test('popular notes: in two or more coffees, most frequent first', () =>
    same(popularNotes(searchSample()).map((n) => [n.label, n.count]), [['Orzech włoski', 3], ['Mleczna czekolada', 2]]));
  test('…spelled the way the sheet spells them most often', () => same(popularNotes(searchSample())[0].label, 'Orzech włoski'));
  test('…and at most as many as asked', () => same(popularNotes(searchSample(), 1).length, 1));
  test('recent searches: newest first, no repeats in any letter case', () =>
    same(addRecent(['kenia', 'Etiopia'], ' KENIA '), ['KENIA', 'Etiopia']));
  test(`recent searches: at most ${MAX_RECENT}`, () => same(addRecent(['a', 'b', 'c', 'd', 'e'], 'f'), ['f', 'a', 'b', 'c', 'd']));
  test('blank searches are not remembered', () => {
    const list = ['kenia'];
    same(addRecent(list, '   ') === list, true);
  });
  test('a broken saved list is ignored', () => same([parseRecent('nie json'), parseRecent('["a",1,"",null,"b"]'), parseRecent(null)], [[], ['a', 'b'], []]));
});

group('Coffee page', (test) => {
  // The rows under "Pochodzenie", as [label, value].
  const originRows = (csv) => {
    const store = fakeStore({ data: parseCoffees(csv) });
    const { el } = createCoffeeScreen({ store }, '1');
    return [...el.querySelectorAll('.detail-value')].map((v) => [v.previousElementSibling.textContent, v.textContent]);
  };
  test('variety and processing are shown as written', () =>
    same(originRows('Lp.,Nazwa kawy,Kraj,Region,Obróbka,Odmiana\n1,Kawa X,Kenia,Nyeri,Washed,"SL 28, Batian"'),
      [['Region', 'Nyeri'], ['Odmiana', 'SL 28, Batian'], ['Obróbka', 'Washed']]));
  test('only the one that is filled in is shown', () =>
    same(originRows('Lp.,Nazwa kawy,Kraj,Obróbka,Odmiana\n1,Kawa X,Kenia,Natural,'), [['Obróbka', 'Natural']]));
  test('empty cells or missing columns leave no row', () =>
    same([originRows('Lp.,Nazwa kawy,Kraj,Obróbka,Odmiana\n1,Kawa X,Kenia,,'), originRows('Lp.,Nazwa kawy,Kraj\n1,Kawa X,Kenia')], [[], []]));
});

group('Search screen', (test) => {
  const RECENT = 'coffee-app:recent-searches';
  // Runs a search on a screen built with the sample coffees; the saved recent list is put back afterwards.
  function screenAfter(query, scope) {
    const saved = localStorage.getItem(RECENT);
    try {
      const form = document.createElement('form');
      const input = document.createElement('input');
      const clear = document.createElement('button');
      form.append(input, clear);
      const store = { state: { data: { coffees: searchSample(), people: null }, loading: false, error: null } };
      const screen = createSearchScreen({ store, field: { form, input, clear } });
      if (scope) screen.el.querySelector(`[data-scope="${scope}"]`).click();
      input.value = query;
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      return screen.el;
    } finally {
      if (saved === null) localStorage.removeItem(RECENT);
      else localStorage.setItem(RECENT, saved);
    }
  }
  const text = (el, selector) => plain(el.querySelector(selector).textContent);
  test('the count line', () => same(text(screenAfter('czekolada'), '.subhead'), '3 kawy pasują do „czekolada”'));
  test('rows: "Kraj · " and the matching note, highlighted', () => {
    const subs = [...screenAfter('czekolada').querySelectorAll('.row-sub')].map((s) => s.innerHTML);
    same(subs, ['Kenia · <mark>Gorzka czekolada</mark>', 'Kolumbia · <mark>Mleczna czekolada</mark>', 'Etiopia · <mark>mleczna Czekolada</mark>']);
  });
  test('a name match is highlighted in the title', () =>
    same(screenAfter('poranna', 'name').querySelector('.row-title').innerHTML, 'Łódź <mark>Poranna</mark>'));
  test('nothing found: a message and a way to search everywhere', () => {
    const el = screenAfter('aeropress', 'notes');
    same([text(el, '.message-title'), Boolean(el.querySelector('[data-search-all]'))], ['Nic nie pasuje do „aeropress”', true]);
  });
});

group('Filtry sheet', (test) => {
  test('countries: most coffees first, then A–Z', () =>
    same(countryOptions(listCoffees()).map((c) => [c.name, c.count]), [['Brazylia', 2], ['Indie', 2], ['Etiopia', 1], ['Kenia', 1]]));
  test('roasters: one entry per name in any letter case', () =>
    same(roasterOptions(searchSample()).map((r) => [r.name, r.count]), [['Palarnia Próbna', 2]]));
  test('roaster filter ignores letter case', () =>
    same(applyFilters(searchSample(), { ...emptyFilters(), roaster: 'PALARNIA próbna' }).map((c) => c.name), ['Łódź Poranna', 'Czekoladowy Sen']));
  test('altitude: the full range means no filter', () => same(altitudeFilter(900, 1900, { lo: 900, hi: 1900 }), null));
  test('altitude: a narrower range filters', () => same(altitudeFilter(1500, 1900, { lo: 900, hi: 1900 }), { lo: 1500, hi: 1900 }));
  test('altitude: crossed thumbs still give a range', () => same(altitudeFilter(1600, 1200, { lo: 900, hi: 1900 }), { lo: 1200, hi: 1600 }));
  test('the sheet edits a copy until "Pokaż"', () => {
    const f = { ...emptyFilters(), countries: ['kenia'] };
    const draft = copyFilters(f);
    draft.countries.push('peru');
    draft.ratings.p = 'like';
    same([f.countries, f.ratings.p], [['kenia'], '']);
  });
  test('same filters in another order count as unchanged', () => {
    const a = { ...emptyFilters(), countries: ['kenia', 'peru'], roaster: 'Palarnia Próbna' };
    const b = { ...emptyFilters(), countries: ['peru', 'kenia'], roaster: 'palarnia próbna' };
    same([sameFilters(a, b), sameFilters(a, { ...b, roast: 'jasne' })], [true, false]);
  });
});

// Made-up coffees for the Atlas: one country with more coffees, blends, and a country without altitudes.
const ATLAS_SAMPLE = [
  'Lp.,Nazwa kawy,Kraj,Region,Wysokość (m n.p.m.),Palenie,Przemek,Dominika,Notatki',
  '1,Alfa,Kenia,Nyeri,1600-1800,Jasne,Smakuje,Smakuje,"Porzeczka, Hibiskus"',
  '2,Beta,Kenia,,1800,,,,',
  '3,Gamma,Burundi,,1650-1810,,,,',
  '4,Delta,Kamerun,,,,,,',
  '5,Epsilon,"Brazylia, Etiopia",,,Średnie,,,',
  '6,Zeta,Rwanda,,1700,,,,',
  '7,Eta,Brazylia,Cerrado,1150,Jasne,,,',
  '8,Theta,"Etiopia, Brazylia, Kenia",,,,,,',
].join('\n');
const atlasCoffees = () => parseCoffees(ATLAS_SAMPLE).coffees;
const statOf = (id) => countryStats(atlasCoffees()).find((s) => s.country.id === id);
const coffeeNamed = (name) => atlasCoffees().find((c) => c.name === name);

group('Atlas', (test) => {
  const sections = () => atlasSections(atlasCoffees());
  test('continents in order, only those with coffees', () => same(sections().map((s) => s.continent.name), ['Ameryka Łacińska', 'Afryka']));
  test('a blend counts for every continent, once per continent', () => same(sections().map((s) => s.count), [3, 7]));
  test('tiles: most coffees first, then highest grown, then no altitude', () =>
    same(sections()[1].countries.map((s) => s.country.code), ['KE', 'ET', 'BI', 'RW', 'CM']));
  test('a tile\'s last line', () => same(['kenia', 'etiopia', 'kamerun'].map((id) => plain(whereText(statOf(id)))),
    ['1 600–1 800 m', 'w mieszance', 'brak wysokości']));
  test('a coffee without a country is left out', () => same(atlasSections(listCoffees()).flatMap((s) => s.countries.map((c) => c.country.name)),
    ['Brazylia', 'Etiopia', 'Kenia', 'Indie']));
});

group('Country page', (test) => {
  test('summary under the name', () => same(['kenia', 'etiopia', 'kamerun'].map((id) => plain(countrySummary(statOf(id)))),
    ['3 kawy · 1 600–1 800 m n.p.m.', '2 kawy · w mieszance', '1 kawa']));
  test('a blend names its other countries ("z" + instrumental case)', () => same([
    plain(blendWith(coffeeNamed('Epsilon'), lookupCountry('Brazylia'))),
    plain(blendWith(coffeeNamed('Theta'), lookupCountry('Kenia'))),
    plain(blendWith(coffeeNamed('Theta'), lookupCountry('Brazylia'))),
  ], ['Mieszanka z Etiopią', 'Mieszanka z Etiopią i Brazylią', 'Mieszanka z Etiopią i Kenią']));
  test('an unknown country is named as written', () => {
    const coffee = parseCoffees('Nazwa kawy,Kraj\nX,"Brazylia, Narnia"').coffees[0];
    same(plain(blendWith(coffee, lookupCountry('Brazylia'))), 'Mieszanka z Narnia');
  });
  test('card line: region · altitude · roast', () => same([
    plain(countryCardLine(coffeeNamed('Alfa'), lookupCountry('Kenia'))),
    plain(countryCardLine(coffeeNamed('Epsilon'), lookupCountry('Etiopia'))),
    countryCardLine(coffeeNamed('Beta'), lookupCountry('Kenia')).length > 0,
    countryCardLine(coffeeNamed('Delta'), lookupCountry('Kamerun')),
  ], ['Nyeri · 1 600–1 800 m · Jasne palenie', 'Mieszanka z Brazylią · Średnie palenie', true, '']));
});

group('Altitude chart', (test) => {
  test('round axis labels, as in the design', () => same(chartAxis(1100, 1450), [1000, 1250, 1500]));
  test('…tight around the coffees', () => same([chartAxis(980, 1500), chartAxis(1600, 1800), chartAxis(1332, 1350)],
    [[900, 1200, 1500], [1600, 1700, 1800], [1300, 1350, 1400]]));
  test('…with a single altitude in the middle', () => same(chartAxis(1550, 1550), [1500, 1550, 1600]));
  test('…and always covering every coffee', () => {
    for (const [lo, hi] of [[0, 0], [5, 2400], [1999, 2001], [600, 3100], [9000, 9000]]) {
      const [a, , b] = chartAxis(lo, hi);
      check(a <= lo && b >= hi && a >= 0, `${lo}–${hi} gave ${a}–${b}`);
    }
  });
  test('lanes: highest first; a dot for one altitude, a bar for a range', () => {
    const chart = altitudeChart(statOf('kenia').coffees);
    same(chart.lanes.map((l) => [l.coffee.name, l.from, l.to]), [['Beta', 100, 100], ['Alfa', 0, 100]]);
  });
  test('the design\'s Brazil: bars at 50–90 %, dots at 30 % and 20 %', () => {
    const coffees = parseCoffees('Nazwa kawy,Kraj,Wysokość (m n.p.m.)\nA,Brazylia,1250-1450\nB,Brazylia,1150\nC,Brazylia,1100\nD,"Brazylia, Etiopia",').coffees;
    const chart = altitudeChart(coffees);
    same([chart.axis, chart.lanes.map((l) => [l.from, l.to]), chart.missing.map((c) => c.name)],
      [[1000, 1250, 1500], [[50, 90], [30, 30], [20, 20]], ['D']]);
  });
  test('no altitudes: no chart', () => same(altitudeChart(statOf('etiopia').coffees), null));
});

group('Atlas and country screens', (test) => {
  const store = { state: { data: { coffees: atlasCoffees(), people: null }, loading: false, error: null } };
  test('one section per continent with its tiles', () => {
    const screen = createAtlasScreen({ store });
    const sections = [...screen.el.querySelectorAll('.atlas-sec')].map((s) =>
      [s.querySelector('.atlas-title').textContent, plain(s.querySelector('.atlas-count').textContent), s.querySelectorAll('.tile').length]);
    screen.destroy();
    same(sections, [['Ameryka Łacińska', '3 kawy', 1], ['Afryka', '7 kaw', 5]]);
  });
  test('tiles open the country and say what they show', () => {
    const screen = createAtlasScreen({ store });
    const tile = screen.el.querySelector('.tile[href="#/kraj/etiopia"]');
    screen.destroy();
    same([plain(tile.getAttribute('aria-label')), tile.querySelector('.tile-code').textContent], ['Etiopia, 2 kawy, w mieszance', 'ET']);
  });
  test('one continent at a time; an empty one says so', () => {
    const screen = createAtlasScreen({ store });
    screen.el.querySelector('[data-seg="af"]').click();
    const africa = [...screen.el.querySelectorAll('.atlas-title')].map((h) => h.textContent);
    screen.el.querySelector('[data-seg="as"]').click();
    const asia = screen.el.querySelector('.message-title').textContent;
    const checked = screen.el.querySelector('[aria-checked="true"]').textContent;
    screen.destroy();
    same([africa, asia, checked], [['Afryka'], 'Brak kaw z Azji i Oceanii', 'Azja']);
  });
  test('country page: heading, chart and cards', () => {
    const el = createCountryScreen({ store }, 'kenia', { fromAtlas: true }).el;
    same([
      el.querySelector('.back').getAttribute('aria-label'),
      el.querySelector('.overline').textContent,
      el.querySelector('.country-title').textContent,
      [...el.querySelectorAll('.lane-dot, .lane-bar')].map((m) => [m.className, m.style.left, m.style.width]),
      [...el.querySelectorAll('.lane-axis span')].map((s) => plain(s.textContent)),
      el.querySelector('.lanes-note').textContent,
      [...el.querySelectorAll('.ccard')].map((c) => c.getAttribute('href')),
    ], [
      'Wróć do atlasu', 'Afryka · KE', 'Kenia',
      [['lane-dot', '100%', ''], ['lane-bar', '0%', '100%']],
      ['1 600 m', '1 700 m', '1 800 m'],
      'Theta – brak danych o wysokości',
      ['#/kawa/1', '#/kawa/2', '#/kawa/8'],
    ]);
  });
  test('country page without altitudes has no chart; unknown country says so', () => {
    const blendOnly = createCountryScreen({ store }, 'etiopia').el;
    const unknown = createCountryScreen({ store }, 'narnia').el;
    same([blendOnly.querySelector('.back').getAttribute('aria-label'), Boolean(blendOnly.querySelector('.lanes-card')),
      unknown.querySelector('.message-title').textContent], ['Wróć', false, 'Brak kaw z tego kraju']);
  });
});

group('Names that shrink to fit', (test) => {
  // Real boxes on the page (off screen): fitText measures the text as drawn. The size comes from
  // a style sheet, as in the app (fitText clears a size set directly on the element).
  const probe = document.createElement('style');
  probe.textContent = '.fit-probe { position: absolute; left: -9999px; top: 0; font: 20px sans-serif; white-space: nowrap; }';
  document.head.append(probe);
  function onPage(text, css, measure) {
    const el = document.createElement('span');
    el.className = 'fit-probe';
    el.style.cssText = css;
    el.textContent = text;
    document.body.append(el);
    try {
      return measure(el);
    } finally {
      el.remove();
    }
  }
  const naturalWidth = (text) => onPage(text, '', (el) => el.getBoundingClientRect().width);
  const fitted = (text, width) => onPage(text, `display:block;width:${width}px;overflow:hidden;text-overflow:ellipsis`, (el) => {
    fitText(el);
    const range = document.createRange();
    range.selectNodeContents(el);
    return { size: parseFloat(getComputedStyle(el).fontSize), fits: range.getBoundingClientRect().width <= el.getBoundingClientRect().width };
  });
  test('a short name keeps its size', () => same(fitted('Peru', 200), { size: 20, fits: true }));
  test('a slightly long name shrinks just enough to fit', () => {
    const result = fitted('Gwatemala', naturalWidth('Gwatemala') * 0.9);
    check(result.fits && result.size < 20 && result.size >= 17.5, `got ${JSON.stringify(result)}`);
  });
  test('it shrinks at most 20 %, then the name ends with "…"', () => same(fitted('Wybrzeże Kości Słoniowej', 60), { size: 16, fits: false }));
  test('a hidden box is left alone', () => same(fitted('Gwatemala', 0).size, 20));
});

group('Status line', (test) => {
  const now = new Date(2026, 11, 14, 20, 51, 30).getTime();
  test('just now', () => same(formatUpdated(now - 20000, now), 'Zaktualizowano przed chwilą'));
  test('earlier today', () => same(formatUpdated(new Date(2026, 11, 14, 8, 5).getTime(), now), 'Zaktualizowano dziś, 08:05'));
  test('another day', () => same(formatUpdated(new Date(2026, 11, 13, 20, 51).getTime(), now), 'Zaktualizowano 13.12, 20:51'));
  test('offline', () => same(formatOffline(new Date(2026, 11, 13, 20, 51).getTime(), now), 'Offline · dane z 13.12, 20:51'));
  test('the time alone (Ustawienia)', () => same(
    [formatWhen(new Date(2026, 11, 14, 8, 5).getTime(), now), formatWhen(new Date(2025, 11, 31, 23, 59).getTime(), now)],
    ['dziś, 08:05', '31.12.2025, 23:59'],
  ));
  test('a tap on it opens Ustawienia; it is only rewritten when it changes', () => {
    const root = document.createElement('div');
    root.innerHTML = statusLineHTML();
    const store = { state: { loading: false, error: null, data: {}, updatedAt: 0 } };
    const render = statusLine(root, store);
    const button = root.querySelector('.status');
    const text = root.querySelector('.status-text');
    render();
    const emptyHidden = button.hidden;
    store.state = { ...store.state, updatedAt: Date.now() - 5000 };
    render();
    const node = text.firstChild;
    render();
    same([emptyHidden, button.hidden, button.dataset.action, text.textContent, text.firstChild === node],
      [true, false, 'settings', 'Zaktualizowano przed chwilą', true]);
  });
});

/* Milestone 6: refreshing, Ustawienia, the offline copy -------------------------------------- */

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

/** A stand-in for the store: refresh() fails with store.next (an error) or succeeds when it is null. */
function fakeStore({ data = { coffees: [] }, error = null, updatedAt = 0 } = {}) {
  const listeners = new Set();
  return {
    state: { link: LINK, data, error, updatedAt, loading: false },
    next: null,
    calls: [],
    connected: [],
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    set(patch) {
      this.state = { ...this.state, ...patch };
      listeners.forEach((fn) => fn(this.state));
    },
    refresh(options) {
      this.calls.push(options);
      this.set({ error: this.next, loading: false });
      return Promise.resolve(this.state);
    },
    async connect(link) {
      this.connected.push(link);
      if (this.next) throw this.next;
    },
  };
}

/** An off-screen app frame for sheets; everything is removed afterwards. */
async function withApp(run) {
  const host = document.createElement('div');
  host.className = 'app';
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:390px;height:844px;overflow:hidden';
  host.innerHTML = '<div class="stage"></div>';
  document.body.append(host);
  try {
    return await run(host);
  } finally {
    finishMotion();
    host.remove();
  }
}
/** Jumps every movement to its end (a hidden test tab does not play them); spinners keep turning. */
function finishMotion() {
  for (const a of document.getAnimations()) {
    if (a.effect?.getComputedTiming().endTime !== Infinity) a.finish();
  }
}
const pressEscape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

group('Refreshing and the offline message', (test) => {
  const offline = new DataError('offline');
  async function failures(store, runs) {
    let told = 0;
    const refresh = createRefresher({ store, onFail: () => told++ });
    for (const manual of runs) await refresh({ manual });
    return told;
  }
  test('the first failure after a working download: the message', async () => {
    const store = fakeStore();
    store.next = offline;
    same(await failures(store, [false]), 1);
  });
  test('more automatic tries while offline: quiet (the status line says "Offline")', async () => {
    const store = fakeStore({ error: offline });
    store.next = offline;
    same(await failures(store, [false, false]), 0);
  });
  test('a refresh the user asked for always gets an answer', async () => {
    const store = fakeStore({ error: offline });
    store.next = offline;
    same(await failures(store, [true, true]), 2);
  });
  test('no saved coffees: no message (the screen explains it)', async () => {
    const store = fakeStore({ data: null });
    store.next = offline;
    same(await failures(store, [true]), 0);
  });
  test('asked for: no 30-second wait; automatic: the wait applies', async () => {
    const store = fakeStore();
    const refresh = createRefresher({ store, onFail: () => {} });
    await refresh({ manual: true });
    await refresh();
    same(store.calls, [{ force: true }, { force: false }]);
  });
  test('the message, its button, and what screen readers hear', () => {
    const host = document.createElement('div');
    const toast = createToast(host);
    let tapped = 0;
    toast.show({ text: 'Nie udało się pobrać nowych danych', action: 'Spróbuj ponownie', onAction: () => tapped++ });
    const shown = [toast.shown, host.querySelector('.toast-text').textContent, host.querySelector('.toast-action').textContent, host.querySelector('[role="status"]').textContent];
    host.querySelector('.toast-action').click();
    host.querySelector('.toast-action').click(); // a second tap on the hidden message does nothing
    same([...shown, tapped, toast.shown, host.querySelector('[role="status"]').textContent],
      [true, 'Nie udało się pobrać nowych danych', 'Spróbuj ponownie', 'Nie udało się pobrać nowych danych', 1, false, '']);
  });
  test('Ustawienia says why the last download failed', () => same(
    [failureNote(new DataError('network')), failureNote(offline), failureNote(new DataError('http', 404)).slice(0, 60)],
    ['Nie udało się pobrać nowych danych. Sprawdź połączenie z internetem i spróbuj ponownie.',
      'Nie udało się pobrać nowych danych. Brak połączenia z internetem.',
      'Nie udało się pobrać nowych danych. Pod tym linkiem nie ma o'],
  ));
});

group('Sheets and Ustawienia', (test) => {
  test('a sheet: the app behind is out of reach until it closes', () => withApp(async (host) => {
    const sheet = openPageSheet({ labelledBy: 't', html: '<div class="fpages"><div class="fpage" data-page="a"><h1 id="t">A</h1></div></div>', onClose: (v) => `closed:${v}` });
    const open = [host.querySelector('.stage').inert, host.classList.contains('sheet-open'), Boolean(host.querySelector('.fsheet[role="dialog"]'))];
    sheet.close('ok');
    same([...open, await sheet.done, host.querySelector('.stage').inert], [true, true, true, 'closed:ok', false]);
  }));
  test('a second page: ‹ and Escape go back, then Escape closes', () => withApp(async () => {
    const pages = '<div class="fpages"><div class="fpage" data-page="a"><h1 id="t">A</h1></div>'
      + '<div class="fpage" data-page="b" hidden><button data-back>‹</button></div></div>';
    const sheet = openPageSheet({ labelledBy: 't', html: pages });
    sheet.showPage('b');
    const onB = sheet.page;
    sheet.sheet.querySelector('[data-back]').click();
    const afterBack = sheet.page;
    sheet.showPage('b');
    pressEscape();
    const afterEscape = sheet.page;
    pressEscape();
    same([onB, afterBack, afterEscape, await sheet.done], ['b', 'a', 'a', undefined]);
  }));
  test('Ustawienia: last update, refresh, the link page and the version', () => withApp(async (host) => {
    const today = new Date();
    today.setHours(20, 51, 0, 0);
    const store = fakeStore({ updatedAt: today.getTime() });
    let refreshed = 0;
    const done = openSettingsSheet({ store, refresh: () => refreshed++, opener: null });
    const $ = (ref) => host.querySelector(`[data-ref="${ref}"]`);
    const first = [$('time').textContent, $('refresh').textContent, host.querySelector('.about').textContent, host.querySelector('.fsec-foot').textContent];
    $('refresh').click();
    store.set({ loading: true });
    $('refresh').click(); // already downloading: nothing more
    const busy = [$('refresh').textContent, $('refresh').getAttribute('aria-disabled'), refreshed];
    store.set({ loading: false, error: new DataError('offline') });
    const failed = [host.querySelector('.fsec-foot').classList.contains('error'), $('refresh').textContent];
    $('open-link').click();
    const linkPage = [host.querySelector('[data-page="link"]').hidden, Boolean(host.querySelector('#ustawienia-link'))];
    pressEscape();
    pressEscape();
    same([first, busy, failed, linkPage, await done], [
      ['dziś, 20:51', 'Odśwież teraz', `Coffee-App · wersja ${VERSION}`, 'Aplikacja pobiera kawy z arkusza przy każdym otwarciu.'],
      ['Aktualizuję…', 'true', 1],
      [true, 'Odśwież teraz'],
      [false, true],
      undefined,
    ]);
  }));
});

group('Link to the sheet', (test) => {
  async function submit(value, store = fakeStore()) {
    let done = 0;
    const form = createLinkForm({ store, id: 'test', onDone: () => done++ });
    form.input.value = value;
    form.el.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
    await tick();
    const error = form.el.querySelector('.form-error');
    return { error: error.hidden ? '' : error.textContent, done, connected: store.connected };
  }
  test('nothing pasted', async () => same((await submit('  ')).error, 'Wklej link do arkusza.'));
  test('not a published CSV link: refused before downloading', async () => {
    const result = await submit('https://docs.google.com/spreadsheets/d/abc/edit');
    same([result.error.slice(0, 40), result.connected], ['To nie jest link do arkusza opublikowane', []]);
  });
  test('a working link is saved, then the form is done', async () => {
    const result = await submit(`  ${LINK}  `);
    same([result.error, result.done, result.connected], ['', 1, [LINK]]);
  });
  test('a link that fails to download: the reason, and the old coffees stay', async () => {
    const store = fakeStore();
    store.next = new DataError('http', 404);
    const result = await submit(LINK, store);
    same([result.error.slice(0, 41), result.done], ['Pod tym linkiem nie ma opublikowanego ark', 0]);
  });
});

group('Pull to refresh', (test) => {
  test('the list follows the finger less and less, like iOS', () => {
    const at = (d) => rubberBand(d, 844);
    same([at(0), at(-5), at(100) < PULL.trigger, at(130) >= PULL.trigger, at(30) > 15, at(5000) < 844], [0, 0, true, true, true, true]);
  });
  const touchWorks = typeof Touch === 'function' && typeof TouchEvent === 'function' && (() => {
    try {
      return Boolean(new Touch({ identifier: 1, target: document.body, clientX: 0, clientY: 0 }));
    } catch {
      return false;
    }
  })();
  if (!touchWorks) return; // a desktop browser without touch: the gestures are tested on the phone
  function screenWithPull() {
    const el = document.createElement('section');
    el.style.cssText = 'position:fixed;left:-10000px;top:0;width:390px;height:600px;overflow:hidden';
    el.innerHTML = '<div style="position:absolute;inset:0;overflow-y:auto"><div style="height:2000px"></div></div>';
    document.body.append(el);
    const scroller = el.firstElementChild;
    const result = { el, scroller, calls: 0 };
    addPullToRefresh({ el, scroller, onRefresh: async () => { result.calls++; } });
    const send = (type, [x, y]) => {
      const t = new Touch({ identifier: 3, target: scroller.firstElementChild, clientX: x, clientY: y });
      const live = type === 'touchend' ? [] : [t];
      scroller.firstElementChild.dispatchEvent(new TouchEvent(type, { touches: live, targetTouches: live, changedTouches: [t], bubbles: true, cancelable: true }));
    };
    result.drag = (points) => {
      send('touchstart', points[0]);
      points.slice(1).forEach((p) => send('touchmove', p));
      send('touchend', points[points.length - 1]);
    };
    return result;
  }
  const down = (from, to, x = 200) => Array.from({ length: 9 }, (_, i) => [x, from + ((to - from) * i) / 8]);
  test('pulled far enough: downloads again while the list waits lower', () => {
    const s = screenWithPull();
    s.drag(down(100, 320));
    const result = [s.calls, s.scroller.style.transform, s.el.querySelector('.ptr').classList.contains('spinning')];
    s.el.remove();
    same(result, [1, `translateY(${PULL.hold}px)`, true]);
  });
  test('a short pull only springs back', () => {
    const s = screenWithPull();
    s.drag(down(100, 180));
    const result = [s.calls, s.scroller.style.transform];
    s.el.remove();
    same(result, [0, '']);
  });
  test('sideways (the chips) is not a pull', () => {
    const s = screenWithPull();
    s.drag(Array.from({ length: 9 }, (_, i) => [300 - i * 20, 100 + i]));
    const result = [s.calls, s.scroller.style.transform];
    s.el.remove();
    same(result, [0, '']);
  });
  test('a list scrolled down just scrolls', () => {
    const s = screenWithPull();
    s.scroller.scrollTop = 200;
    s.drag(down(100, 320));
    const result = [s.calls, s.scroller.style.transform];
    s.el.remove();
    same(result, [0, '']);
  });
});

/** One of the app's files, as the server sends it. */
async function fileText(path) {
  const response = await fetch(path, { cache: 'no-store' });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.text();
}
/** Every module the app loads, found by following the imports from js/app.js. */
async function appModules() {
  const modules = new Set();
  const queue = ['js/app.js'];
  while (queue.length) {
    const path = queue.shift();
    if (modules.has(path)) continue;
    modules.add(path);
    for (const m of (await fileText(path)).matchAll(/(?:import|export)\s[^;]*?from\s*'\.\/([^']+)'/g)) queue.push(`js/${m[1]}`);
  }
  return [...modules];
}

group('Offline copy of the app', (test) => {
  const text = fileText;
  const shellList = async () => {
    const list = (await text('sw.js')).match(/const SHELL = \[([\s\S]*?)\];/)[1];
    return [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  };
  test('Ustawienia shows the service worker\'s version', async () =>
    same(Number((await text('sw.js')).match(/const VERSION = (\d+);/)[1]), VERSION));
  test('every file the app loads is kept for offline use, and nothing else', async () => {
    const modules = await appModules();
    const page = [...(await text('index.html')).matchAll(/(?:href|src)="([^":]+)"/g)].map((m) => m[1]);
    const icons = JSON.parse(await text('manifest.webmanifest')).icons.map((icon) => icon.src);
    const needed = [...new Set(['./', 'index.html', ...page, ...icons, ...modules])].sort();
    same((await shellList()).sort(), needed);
  });
  test('…and every one of them is there', async () => {
    for (const path of await shellList()) await text(path);
  });
});

group('Home Screen', (test) => {
  const fetchText = async (path) => (await fetch(path, { cache: 'no-store' })).text();
  const page = async () => new DOMParser().parseFromString(await fetchText('index.html'), 'text/html');
  /** The picture's real size, e.g. "180x180". */
  const sizeOf = async (src) => {
    const img = new Image();
    img.src = `${src}?_=${Date.now()}`;
    await img.decode();
    return `${img.naturalWidth}x${img.naturalHeight}`;
  };
  test('the app is called Coffee-App and opens full screen', async () => {
    const m = JSON.parse(await fetchText('manifest.webmanifest'));
    same([m.name, m.short_name, m.display, m.start_url, m.scope, m.background_color, m.theme_color],
      ['Coffee-App', 'Coffee-App', 'standalone', './', './', '#F5EFE6', '#F5EFE6']);
  });
  test('iPhone settings in the page', async () => {
    const doc = await page();
    const meta = (name) => [...doc.querySelectorAll(`meta[name="${name}"]`)].map((el) => el.content);
    same([meta('apple-mobile-web-app-title'), meta('apple-mobile-web-app-capable'), meta('theme-color')],
      [['Coffee-App'], ['yes'], ['#F5EFE6', '#17120E']]);
  });
  test('every icon has the size it promises', async () => {
    const doc = await page();
    const touch = doc.querySelector('link[rel="apple-touch-icon"]').getAttribute('href');
    const { icons } = JSON.parse(await fetchText('manifest.webmanifest'));
    const found = [await sizeOf(touch), ...(await Promise.all(icons.map((icon) => sizeOf(icon.src))))];
    same(found, ['180x180', ...icons.map((icon) => icon.sizes)]);
  });
  test('the icon is a full square with no see-through corners (iOS would turn them black)', async () => {
    const img = new Image();
    img.src = `icons/apple-touch-icon.png?_=${Date.now()}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const { width: w, height: h } = canvas;
    const alpha = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1], [w >> 1, h >> 1]]
      .map(([x, y]) => ctx.getImageData(x, y, 1, 1).data[3]);
    same(alpha, [255, 255, 255, 255, 255]);
  });
});

/* Safety ------------------------------------------------------------------------------ */

// A booby-trapped cell. If any of it were read as HTML or code instead of shown as text, the page would
// gain an <x-pwn> element, an attribute such as onerror= or autofocus, or window.__pwned would be set.
const TRAP = (where) => `${where}<x-pwn></x-pwn><img src=x onerror="window.__pwned='${where}'">`
  + `"><svg onload="window.__pwned='${where}'"></svg>' onfocus='window.__pwned=1' autofocus x='`;
const csvCell = (value) => `"${String(value).replace(/"/g, '""')}"`;
const trapRow = (cells) => Object.keys(COLUMNS).map((key) => csvCell(cells[key] ?? '')).join(',');
const TRAP_SHEET = [
  Object.values(COLUMNS).map(csvCell).join(','),
  trapRow(Object.fromEntries(Object.keys(COLUMNS).map((key) => [key, TRAP(key)]))), // every cell a trap
  trapRow({ lp: '2', name: TRAP('name2'), country: 'Kenia', altitude: '1600-1800', roaster: TRAP('roaster'),
    roast: 'constructor', notes: `${TRAP('notes')}, ${TRAP('note2')}` }),
  trapRow({ lp: '3', name: TRAP('name3'), country: `Kenia, ${TRAP('country3')}`, altitude: '1700', roast: '__proto__',
    notes: TRAP('note2') }),
].join('\n');

/** Fails when anything from the sheet was read as HTML or code rather than shown as text. */
function onlyText(root, where) {
  const found = root.querySelector('x-pwn, img, script, iframe, object, embed');
  check(!found, `${where}: a cell became a <${found?.localName}> element`);
  for (const el of root.querySelectorAll('*')) {
    for (const { name, value } of el.attributes) {
      check(!name.startsWith('on') && !['autofocus', 'x'].includes(name), `${where}: a cell added ${name}= to <${el.localName}>`);
      check(name !== 'href' || value.startsWith('#/'), `${where}: a link to ${value}`);
    }
  }
  check(window.__pwned === undefined, `${where}: code from the sheet ran (${window.__pwned})`);
}

group('Safety', (test) => {
  const trapped = () => parseCoffees(TRAP_SHEET);
  const trapStore = () => fakeStore({ data: trapped() });

  test('booby-trapped cells are read as plain text', () => {
    const { coffees } = trapped();
    same([coffees.map((c) => c.id), coffees[0].name, coffees[0].roaster], [['w2', '2', '3'], TRAP('name'), TRAP('roaster')]);
  });
  test('a roast called "constructor" or "__proto__" stays a word', () =>
    same(trapped().coffees.slice(1).map((c) => c.roast), ['Constructor', '__proto__']));
  test('the Kawy list shows them as text', () => {
    const { coffees, people } = trapped();
    const screen = createKawyScreen({ store: trapStore(), filters: createFilterState(), refresh: () => {} });
    const flat = document.createElement('ul');
    flat.innerHTML = coffees.map((c) => coffeeRow(c, people, { showCountry: true })).join('');
    onlyText(screen.el, 'Kawy');
    onlyText(flat, 'Kawy sorted');
    const savedSort = localStorage.getItem('coffee-app:sort');
    localStorage.setItem('coffee-app:sort', 'obrobka');
    try {
      const grouped = createKawyScreen({ store: trapStore(), filters: createFilterState(), refresh: () => {} });
      onlyText(grouped.el, 'Kawy by Obróbka');
      // slice: the section title starts with a capital letter
      check(grouped.el.textContent.includes(TRAP('process').slice(1)), 'the trapped Obróbka is not shown as written');
      grouped.destroy();
    } finally {
      if (savedSort === null) localStorage.removeItem('coffee-app:sort');
      else localStorage.setItem('coffee-app:sort', savedSort);
    }
    const shown = screen.el.textContent.includes(TRAP('name'));
    screen.destroy();
    check(shown, 'the trapped name is not shown as written');
  });
  test('coffee pages show them as text', () => {
    const store = trapStore();
    for (const coffee of store.state.data.coffees) {
      const el = createCoffeeScreen({ store }, coffee.id).el;
      onlyText(el, `Coffee ${coffee.id}`);
      check(el.querySelector('.detail-title').textContent === coffee.name, `Coffee ${coffee.id}: the name is not shown as written`);
    }
  });
  test('the Atlas and the country pages show them as text', () => {
    const store = trapStore();
    const atlas = createAtlasScreen({ store });
    onlyText(atlas.el, 'Atlas');
    atlas.destroy();
    const stats = countryStats(store.state.data.coffees);
    for (const { country } of stats) onlyText(createCountryScreen({ store }, country.id).el, `Country ${country.code}`);
    same(stats.length, 3);
  });
  test('Szukaj, recent searches and popular notes show them as text', () => {
    const RECENT = 'coffee-app:recent-searches';
    const saved = localStorage.getItem(RECENT);
    try {
      localStorage.setItem(RECENT, JSON.stringify([TRAP('recent'), TRAP('recent2')]));
      const form = document.createElement('form');
      const input = document.createElement('input');
      const clear = document.createElement('button');
      form.append(input, clear);
      const screen = createSearchScreen({ store: trapStore(), field: { form, input, clear } });
      const start = [screen.el.querySelectorAll('[data-recent]').length, screen.el.querySelectorAll('[data-note]').length];
      onlyText(screen.el, 'Szukaj before typing');
      const counts = [];
      for (const query of ['x-pwn', 'onerror window', TRAP('query')]) {
        input.value = query;
        form.dispatchEvent(new Event('submit', { cancelable: true }));
        onlyText(screen.el, `Szukaj "${query.slice(0, 14)}"`);
        counts.push(screen.el.querySelectorAll('.row').length);
      }
      same([start, counts], [[2, 2], [3, 3, 0]]);
    } finally {
      if (saved === null) localStorage.removeItem(RECENT);
      else localStorage.setItem(RECENT, saved);
    }
  });
  test('Filtry and its Palarnia page show them as text', () => withApp(async (host) => {
    const done = openFilterSheet({ store: trapStore(), filters: createFilterState(), opener: null });
    onlyText(host, 'Filtry');
    host.querySelector('[data-open-roasters]').click();
    onlyText(host, 'Palarnia');
    const roasters = [...host.querySelectorAll('[data-roaster]')].map((b) => b.dataset.roaster);
    pressEscape();
    pressEscape();
    await done;
    same(roasters, ['', TRAP('roaster')]);
  }));
  test('a made-up screen address only shows a calm message', () => {
    const store = trapStore();
    const coffee = parseHash(`#/kawa/${encodeURIComponent(TRAP('address'))}`);
    const country = parseHash(`#/kraj/${encodeURIComponent(TRAP('address'))}`);
    const coffeeEl = createCoffeeScreen({ store }, coffee.id).el;
    const countryEl = createCountryScreen({ store }, country.id).el;
    onlyText(coffeeEl, 'Coffee address');
    onlyText(countryEl, 'Country address');
    same([coffee.id === TRAP('address'), /[<>" ]/.test(coffee.hash), coffeeEl.querySelector('.message-title').textContent,
      countryEl.querySelector('.message-title').textContent, parseHash('#/kawa/%E0%A4%A').id],
    [true, false, 'Tej kawy nie ma już w dzienniku', 'Brak kaw z tego kraju', '%E0%A4%A']);
  });
  test('a saved link that is not a Google Sheets CSV link is never used', () => {
    const storage = (link) => ({ get: (key) => (key === KEYS.link ? link : null), set: () => true, remove() {} });
    const kept = (link) => createStore({ storage: storage(link), download: () => Promise.reject(new Error('no')) }).state.link;
    same(['https://example.com/pub?output=csv', 'javascript:alert(1)//docs.google.com/?output=csv', LINK].map(kept), ['', '', LINK]);
  });
  test('the page runs only its own files and talks only to Google Sheets', async () => {
    const doc = new DOMParser().parseFromString(await fileText('index.html'), 'text/html');
    const [charset, policy] = doc.head.children; // the rules come before anything is loaded
    const rules = Object.fromEntries(policy.getAttribute('content').split(';')
      .map((rule) => rule.trim().split(/\s+/)).map(([name, ...values]) => [name, values]));
    same([charset.getAttribute('charset'), policy.getAttribute('http-equiv'), rules, doc.querySelector('meta[name="referrer"]')?.content], [
      'utf-8', 'Content-Security-Policy', {
        'default-src': ["'self'"], 'script-src': ["'self'"], 'style-src': ["'self'"], 'img-src': ["'self'"],
        'connect-src': ["'self'", 'https://docs.google.com', 'https://*.googleusercontent.com'],
        'object-src': ["'none'"], 'base-uri': ["'none'"], 'form-action': ["'none'"],
      }, 'no-referrer']);
  });
  test('no inline code or styles (the page would refuse them) and no other websites', async () => {
    const doc = new DOMParser().parseFromString(await fileText('index.html'), 'text/html');
    const inline = doc.querySelectorAll('script:not([src]), style, [style]').length
      + [...doc.querySelectorAll('*')].filter((el) => [...el.attributes].some((a) => a.name.startsWith('on'))).length;
    const risky = [];
    for (const path of await appModules()) {
      const source = await fileText(path);
      const found = source.matchAll(/style="|\son[a-z]+=["']|\beval\(|new Function|javascript:|document\.write|https?:\/\/(?!docs\.google\.com\/)/g);
      for (const m of found) risky.push(`${path}: ${m[0]}`);
    }
    same([inline, risky], [0, []]);
  });
  test('nothing from the traps ran later either', async () => {
    await tick(100);
    check(window.__pwned === undefined, `code from the sheet ran (${window.__pwned})`);
  });
});

/* Run and show the results ----------------------------------------------------------- */

const ICON_OK =
  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5 10 17 19 7"/></svg>';
const ICON_FAIL =
  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

async function run() {
  const results = [];
  for (const g of groups) {
    for (const t of g.tests) {
      let error = null;
      try {
        await t.fn();
      } catch (err) {
        error = err && err.message ? err.message : String(err);
      }
      results.push({ group: g.name, title: t.title, error });
    }
  }
  const failed = results.filter((r) => r.error);

  const summary = document.getElementById('summary');
  summary.className = `summary ${failed.length ? 'fail' : 'pass'}`;
  summary.innerHTML = `${failed.length ? ICON_FAIL : ICON_OK}<span>${
    failed.length ? `${failed.length} of ${results.length} failed` : `All ${results.length} tests passed`
  }</span>`;
  document.title = `${failed.length ? '✕' : '✓'} Coffee-App self-tests`;

  document.getElementById('results').innerHTML = groups
    .map((g) => {
      const rows = results.filter((r) => r.group === g.name);
      const passed = rows.filter((r) => !r.error).length;
      const items = rows
        .map((r) => `<li class="${r.error ? 'bad' : 'ok'}"><span class="mark">${r.error ? ICON_FAIL : ICON_OK}</span><span>${escape(r.title)}${
          r.error ? `<span class="error">${escape(r.error)}</span>` : ''
        }</span></li>`)
        .join('');
      return `<section><h2>${escape(g.name)}<span class="count">${passed}/${rows.length}</span></h2><ul>${items}</ul></section>`;
    })
    .join('');

  window.testResults = {
    total: results.length,
    passed: results.length - failed.length,
    failed: failed.map(({ group: g, title, error }) => ({ group: g, title, error })),
  };
}

run();
