// The Kawy tab: large title, live counts, status line, quick filter chips,
// and the list (grouped by country or processing, or flat for the other sort orders).

import { describeError, deviceStorage } from './data.js';
import { altitudeLimits, applyFilters, isFiltering, isQuickOn, processOptions, QUICK_FILTERS, toggleQuick } from './filters.js';
import { countCoffees, countCountries, formatAltitude } from './format.js';
import { countCountriesIn, DEFAULT_SORT, groupByCountry, groupByProcess, SORTS, sortCoffees } from './sorting.js';
import { coffeeRow, DEFAULT_PEOPLE, esc, icon, messageHTML, skeletonHTML, statusLine, statusLineHTML } from './ui.js';
import { openFilterSheet } from './ui-filtry.js';
import { addPullToRefresh } from './ui-pull.js';
import { openActionSheet } from './ui-sheet.js';

const SORT_KEY = 'coffee-app:sort';

/** One titled section of the list. rows: HTML from coffeeRow(). */
function groupHTML(id, title, meta, rows) {
  return `<section class="group" aria-labelledby="${esc(id)}"><div class="group-head">`
    + `<h2 class="group-title" id="${esc(id)}">${esc(title)}</h2><span class="group-meta">${esc(meta)}</span></div>`
    + `<div class="card"><ul class="rows">${rows.join('')}</ul></div></section>`;
}

/** The "Obróbka" chip: a tap lists the kinds of processing. Hidden while the sheet has none. */
function processChipHTML(coffees, f) {
  const options = processOptions(coffees);
  if (!options.length && !f.process) return '';
  const picked = f.process && (options.find((o) => o.id === f.process)?.name || f.process);
  return `<button type="button" class="chip" data-process-chip aria-haspopup="dialog" aria-pressed="${Boolean(picked)}">`
    + `${esc(picked ? `Obróbka: ${picked}` : 'Obróbka')}${icon('chevron', 11, 3)}</button>`;
}

/** refresh(): downloads the sheet now (pull to refresh) and resolves when done. */
export function createKawyScreen({ store, filters, refresh }) {
  const savedSort = deviceStorage.get(SORT_KEY);
  let sort = SORTS.some((s) => s.id === savedSort) ? savedSort : DEFAULT_SORT;

  const el = document.createElement('section');
  el.setAttribute('aria-label', 'Kawy');
  el.innerHTML = `
    <div class="scroller" data-ref="scroller">
      <header class="large-head">
        <h1 class="large-title">Kawy</h1>
        <p class="subhead" data-ref="counts"></p>
        ${statusLineHTML()}
        <div class="chips" data-ref="chips" role="group" aria-label="Szybkie filtry"></div>
      </header>
      <div class="list" data-ref="list"></div>
    </div>
    <div class="top-actions glass-sm">
      <button type="button" class="icon-btn" data-ref="sort" aria-label="Sortuj" aria-haspopup="dialog">${icon('sort', 20, 2)}</button>
      <button type="button" class="icon-btn" data-ref="filters" aria-label="Filtry" aria-haspopup="dialog">${icon('filter', 20, 2.2)}<span class="dot" data-ref="dot" hidden></span></button>
    </div>`;
  const $ = (name) => el.querySelector(`[data-ref="${name}"]`);
  const scroller = $('scroller');
  const counts = $('counts');
  const chips = $('chips');
  const list = $('list');
  const sortButton = $('sort');
  const filtersButton = $('filters');
  const dot = $('dot');
  let renderedData;
  const renderStatus = statusLine(el, store);

  function render() {
    const { data, error, loading } = store.state;
    renderedData = data;
    if (!data) {
      counts.textContent = '';
      chips.hidden = true;
      list.innerHTML = error && !loading
        ? messageHTML({ title: 'Nie udało się pobrać kaw', text: describeError(error), action: 'retry', label: 'Spróbuj ponownie' })
        : skeletonHTML();
      return;
    }
    const f = filters.get();
    const limits = altitudeLimits(data.coffees);
    const people = data.people || DEFAULT_PEOPLE;
    counts.textContent = `${countCoffees(data.coffees.length)} · ${countCountries(countCountriesIn(data.coffees))}`;
    chips.hidden = false;
    const quick = QUICK_FILTERS.map((q) => `<button type="button" class="chip" data-chip="${q.id}" aria-pressed="${isQuickOn(q.id, f, limits)}">${esc(q.label)}</button>`);
    quick.splice(1, 0, processChipHTML(data.coffees, f)); // right after "Wszystkie", so it shows without scrolling
    chips.innerHTML = quick.join('');
    dot.hidden = !isFiltering(f);
    filtersButton.setAttribute('aria-label', isFiltering(f) ? 'Filtry (włączone)' : 'Filtry');

    const shown = applyFilters(data.coffees, f);
    if (!data.coffees.length) {
      list.innerHTML = messageHTML({ title: 'W arkuszu nie ma jeszcze kaw', text: 'Dodaj kawę w arkuszu, a pojawi się tutaj.' });
    } else if (!shown.length) {
      list.innerHTML = messageHTML({ title: 'Brak kaw dla wybranych filtrów', action: 'clear-filters', label: 'Wyczyść filtry', kind: 'secondary' });
    } else if (sort === DEFAULT_SORT) {
      list.innerHTML = groupByCountry(shown).map((g) => {
        const meta = [countCoffees(g.coffees.length), formatAltitude(g.altitude)].filter(Boolean).join(' · ');
        return groupHTML(`kawy-${g.country.id}`, g.country.name, meta, g.coffees.map((c) => coffeeRow(c, people)));
      }).join('');
    } else if (sort === 'obrobka') {
      list.innerHTML = groupByProcess(shown).map((g, i) => groupHTML(`kawy-obrobka-${i}`, g.name, countCoffees(g.coffees.length),
        g.coffees.map((c) => coffeeRow(c, people, { showCountry: true })))).join('');
    } else {
      const label = SORTS.find((s) => s.id === sort).label;
      list.innerHTML = `<section class="group" aria-label="${esc(label)}"><div class="card"><ul class="rows">`
        + `${sortCoffees(shown, sort).map((c) => coffeeRow(c, people, { showCountry: true })).join('')}</ul></div></section>`;
    }
  }

  async function pickProcess(opener) {
    const kinds = processOptions(store.state.data.coffees).map((o) => ({ id: o.id, label: o.name }));
    const selected = filters.get().process;
    const choice = await openActionSheet({ title: 'Obróbka', options: [{ id: '', label: 'Wszystkie' }, ...kinds], selected, opener });
    if (choice === null || choice === selected) return;
    filters.set({ ...filters.get(), process: choice });
    chips.querySelector('[data-process-chip]')?.focus({ preventScroll: true }); // the chips were redrawn
    scroller.scrollTop = 0;
  }

  chips.addEventListener('click', (event) => {
    const processChip = event.target.closest('[data-process-chip]');
    if (processChip) {
      pickProcess(processChip);
      return;
    }
    const chip = event.target.closest('[data-chip]');
    const data = store.state.data;
    if (!chip || !data) return;
    filters.set(toggleQuick(chip.dataset.chip, filters.get(), altitudeLimits(data.coffees)));
  });

  sortButton.addEventListener('click', async () => {
    const choice = await openActionSheet({ title: 'Sortuj', options: SORTS, selected: sort, opener: sortButton });
    if (!choice || choice === sort) return;
    sort = choice;
    deviceStorage.set(SORT_KEY, sort);
    render();
    scroller.scrollTop = 0;
  });

  filtersButton.addEventListener('click', async () => {
    if (!store.state.data) return;
    const applied = await openFilterSheet({ store, filters, opener: filtersButton });
    if (applied) scroller.scrollTop = 0;
  });

  const unsubscribe = filters.subscribe(render);
  addPullToRefresh({ el, scroller, onRefresh: refresh });
  renderStatus();
  render();

  return {
    el,
    scroller,
    update(state) {
      renderStatus();
      if (state.data !== renderedData || !state.data) render();
    },
    tick: renderStatus,
    destroy: unsubscribe,
  };
}
