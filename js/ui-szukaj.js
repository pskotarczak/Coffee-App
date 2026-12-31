// The Szukaj screen (design/iphone-13/02-szukaj.html): large title, the
// "7 kaw pasuje do …" line, scope chips and the results. Before anything is
// typed it shows recent searches and popular tasting notes. The search field
// itself lives in the floating bar at the bottom (built by app.js), so it
// stays put above the keyboard.

import { NO_COUNTRY } from './countries.js';
import { describeError, deviceStorage } from './data.js';
import { coffeesMatch, formatAltitude } from './format.js';
import {
  addRecent, DEFAULT_SCOPE, parseRecent, popularNotes, queryWords, SCOPES, searchCoffees,
} from './search.js';
import { tidy } from './text.js';
import {
  countryBadge, DEFAULT_PEOPLE, esc, icon, markHTML, messageHTML, ratingPills, skeletonHTML,
} from './ui.js';

const RECENT_KEY = 'coffee-app:recent-searches';
const PAUSE_MS = 150; // search once typing pauses this long

/** "Kostaryka · [Gorzka czekolada]": the country, then what matched (highlighted). */
function resultSubtitle(match) {
  const { coffee } = match;
  const where = coffee.countries
    .map((country, i) => (match.countries[i] ? `<mark>${esc(country.name)}</mark>` : esc(country.name)))
    .join(', ');
  const what = match.hits.length
    ? match.hits.map((text) => `<mark>${esc(text)}</mark>`).join(', ')
    : esc([coffee.region || coffee.roaster, formatAltitude(coffee.altitude)].filter(Boolean).join(' · '));
  return [where, what].filter(Boolean).join(' · ');
}

function resultRow(match, people) {
  const { coffee } = match;
  const sub = resultSubtitle(match);
  return `<li><a class="row" href="#/kawa/${encodeURIComponent(coffee.id)}">${countryBadge(coffee.countries[0] || NO_COUNTRY)}`
    + `<span class="row-text"><span class="row-title">${markHTML(coffee.name, match.nameRanges)}</span>`
    + `${sub ? `<span class="row-sub">${sub}</span>` : ''}</span>${ratingPills(coffee, people)}</a></li>`;
}

/** field: { form, input, clear } from the search bar. */
export function createSearchScreen({ store, field }) {
  const { form, input, clear } = field;
  let query = '';
  let scope = DEFAULT_SCOPE;
  let recent = parseRecent(deviceStorage.get(RECENT_KEY));
  let renderedData;
  let timer = 0;

  const el = document.createElement('section');
  el.setAttribute('aria-label', 'Szukaj');
  el.innerHTML = `
    <div class="scroller" data-ref="scroller">
      <header class="large-head">
        <h1 class="large-title">Szukaj</h1>
        <p class="subhead search-summary" data-ref="summary" role="status"></p>
        <div class="chips" data-ref="scopes" role="radiogroup" aria-label="Szukaj w"></div>
      </header>
      <div class="results" data-ref="results"></div>
    </div>`;
  const $ = (name) => el.querySelector(`[data-ref="${name}"]`);
  const scroller = $('scroller');
  const summary = $('summary');
  const scopes = $('scopes');
  const results = $('results');

  scopes.innerHTML = SCOPES.map((s) => `<button type="button" class="chip" role="radio" data-scope="${s.id}">${esc(s.label)}</button>`).join('');
  const scopeChips = [...scopes.children];
  function showScope() {
    for (const chip of scopeChips) {
      const on = chip.dataset.scope === scope;
      chip.setAttribute('aria-checked', String(on));
      chip.tabIndex = on ? 0 : -1;
    }
  }

  function startHTML(coffees) {
    let html = '';
    if (recent.length) {
      html += `<section class="group" aria-labelledby="szukaj-ostatnie"><div class="group-head">`
        + `<h2 class="group-title" id="szukaj-ostatnie">Ostatnie wyszukiwania</h2>`
        + `<button type="button" class="link-btn" data-clear-recent aria-label="Wyczyść ostatnie wyszukiwania">Wyczyść</button></div>`
        + `<div class="card"><ul class="rows rows-plain">${recent.map((text) => `<li><button type="button" class="recent" data-recent="${esc(text)}">`
        + `${icon('clock', 20, 2)}<span>${esc(text)}</span></button></li>`).join('')}</ul></div></section>`;
    }
    const notes = popularNotes(coffees);
    if (notes.length) {
      html += `<section class="group" aria-labelledby="szukaj-nuty"><div class="group-head">`
        + `<h2 class="group-title" id="szukaj-nuty">Popularne nuty</h2></div>`
        + `<div class="note-chips">${notes.map((n) => `<button type="button" class="tag" data-note="${esc(n.label)}">${esc(n.label)}</button>`).join('')}</div></section>`;
    }
    return html;
  }

  function noResultsHTML(text) {
    const hint = scope === DEFAULT_SCOPE
      ? 'Sprawdź pisownię albo wpisz krótszy fragment słowa.'
      : 'Spróbuj szukać wszędzie albo wpisz inne słowo.';
    return `<div class="message"><p class="message-title" aria-hidden="true">Nic nie pasuje do „${esc(text)}”</p>`
      + `<p class="message-text">${hint}</p>`
      + `${scope === DEFAULT_SCOPE ? '' : '<button type="button" class="btn btn-secondary" data-search-all>Szukaj wszędzie</button>'}</div>`;
  }

  function render() {
    const { data, error, loading } = store.state;
    renderedData = data;
    showScope();
    if (!data) {
      summary.textContent = '';
      results.innerHTML = error && !loading
        ? messageHTML({ title: 'Nie udało się pobrać kaw', text: describeError(error), action: 'retry', label: 'Spróbuj ponownie' })
        : skeletonHTML(1, 4);
      return;
    }
    const text = tidy(query);
    if (!queryWords(text).length) {
      summary.textContent = data.coffees.length ? 'Wpisz nazwę, nutę, kraj, palarnię lub obróbkę' : 'W arkuszu nie ma jeszcze kaw';
      results.innerHTML = startHTML(data.coffees);
      return;
    }
    const found = searchCoffees(data.coffees, text, scope);
    if (!found.length) {
      summary.innerHTML = `<span class="sr-only">Nic nie pasuje do „${esc(text)}”</span>`;
      results.innerHTML = noResultsHTML(text);
      return;
    }
    const people = data.people || DEFAULT_PEOPLE;
    summary.textContent = `${coffeesMatch(found.length)} do „${text}”`;
    results.innerHTML = `<div class="card"><ul class="rows">${found.map((m) => resultRow(m, people)).join('')}</ul></div>`;
  }

  /** Runs the search for text now (no pause). */
  function search(text) {
    clearTimeout(timer);
    if (text === query) return;
    query = text;
    render();
    scroller.scrollTop = 0;
  }

  function remember(text) {
    const next = addRecent(recent, text);
    if (next === recent) return;
    recent = next;
    deviceStorage.set(RECENT_KEY, JSON.stringify(recent));
  }

  /** Puts text into the field and searches for it at once. */
  function fill(text) {
    input.value = text;
    clear.hidden = !text;
    search(text);
  }

  function setScope(id, { focus = false } = {}) {
    if (id !== scope) {
      scope = id;
      render();
      scroller.scrollTop = 0;
    }
    if (focus) scopeChips.find((chip) => chip.dataset.scope === id)?.focus({ preventScroll: true });
  }

  /* The field */
  input.addEventListener('input', () => {
    clear.hidden = !input.value;
    clearTimeout(timer);
    timer = setTimeout(() => search(input.value), PAUSE_MS);
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    search(input.value);
    remember(input.value);
    input.blur(); // the keyboard's "Szukaj" key hides the keyboard
  });
  // Keep the keyboard up while tapping the clear button or the scope chips.
  const keepFocus = (event) => event.preventDefault();
  clear.addEventListener('pointerdown', keepFocus);
  clear.addEventListener('click', () => {
    fill('');
    input.focus({ preventScroll: true });
  });

  /* Scope chips: tap, or arrow keys like other radio groups. */
  scopes.addEventListener('pointerdown', keepFocus);
  scopes.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-scope]');
    if (chip) setScope(chip.dataset.scope);
  });
  scopes.addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const at = SCOPES.findIndex((s) => s.id === scope);
    setScope(SCOPES[(at + step + SCOPES.length) % SCOPES.length].id, { focus: true });
  });

  /* Results, recent searches and popular notes */
  results.addEventListener('click', (event) => {
    const target = event.target;
    if (target.closest('a.row')) {
      remember(query);
      input.blur();
      return;
    }
    const recentButton = target.closest('[data-recent]');
    if (recentButton) {
      fill(recentButton.dataset.recent);
      remember(recentButton.dataset.recent);
      return;
    }
    const note = target.closest('[data-note]');
    if (note) {
      scope = 'notes';
      fill(note.dataset.note);
      remember(note.dataset.note);
      return;
    }
    if (target.closest('[data-clear-recent]')) {
      recent = [];
      deviceStorage.remove(RECENT_KEY);
      render();
      return;
    }
    if (target.closest('[data-search-all]')) setScope(DEFAULT_SCOPE);
  });

  // Scrolling the results hides the keyboard, as in iOS.
  let touchY = null;
  scroller.addEventListener('touchstart', (event) => { touchY = event.touches[0].clientY; }, { passive: true });
  scroller.addEventListener('touchmove', (event) => {
    if (touchY === null || document.activeElement !== input) return;
    if (Math.abs(event.touches[0].clientY - touchY) > 10) input.blur();
  }, { passive: true });

  render();
  return {
    el,
    scroller,
    update(state) {
      if (state.data !== renderedData || !state.data) render();
    },
  };
}
