// The Atlas tab: every country as a tile, grouped by continent, with a
// segmented control to show one continent. A tile opens the country page.

import { atlasSections, whereText } from './atlas.js';
import { CONTINENTS, continentOf } from './countries.js';
import { describeError } from './data.js';
import { countCoffees, formatInt, fromCountries } from './format.js';
import { countCountriesIn } from './sorting.js';
import { esc, fitText, messageHTML, statusLine, statusLineHTML } from './ui.js';
import { addPullToRefresh } from './ui-pull.js';

// "Wszystkie", then one per continent; "Inne" (unknown countries) shows only under "Wszystkie".
const SEGMENTS = [
  { key: '', label: 'Wszystkie' },
  ...CONTINENTS.filter((c) => c.key !== 'other').map((c) => ({ key: c.key, label: c.short })),
];

function tileHTML(stat) {
  const { country } = stat;
  const where = whereText(stat);
  const label = `${country.name}, ${countCoffees(stat.coffees.length)}, ${where}`;
  return `<li><a class="tile c-${esc(country.continent)}" href="#/kraj/${encodeURIComponent(country.id)}" aria-label="${esc(label)}">`
    + `<span class="tile-top"><span class="tile-code">${esc(country.code)}</span><span class="tile-n">${formatInt(stat.coffees.length)}</span></span>`
    + `<span class="tile-foot"><span class="tile-name">${esc(country.name)}</span><span class="tile-where">${esc(where)}</span></span>`
    + '</a></li>';
}

function sectionHTML({ continent, count, countries }) {
  const id = `atlas-${continent.key}`;
  return `<section class="atlas-sec" aria-labelledby="${id}"><div class="atlas-head">`
    + `<h2 class="atlas-title" id="${id}">${esc(continent.name)}</h2><span class="atlas-count">${esc(countCoffees(count))}</span></div>`
    + `<ul class="tiles">${countries.map(tileHTML).join('')}</ul></section>`;
}

const SKELETON = '<div class="skeleton" aria-hidden="true"><section class="atlas-sec"><div class="atlas-head"><span class="sk sk-head"></span></div>'
  + `<ul class="tiles">${'<li><span class="tile tile-sk"></span></li>'.repeat(6)}</ul></section></div>`
  + '<p class="sr-only" role="status">Wczytuję kawy…</p>';

/** refresh(): downloads the sheet now (pull to refresh) and resolves when done. */
export function createAtlasScreen({ store, refresh }) {
  let segment = '';
  const el = document.createElement('section');
  el.setAttribute('aria-label', 'Atlas');
  el.innerHTML = `
    <div class="scroller" data-ref="scroller">
      <header class="large-head">
        <h1 class="large-title">Atlas</h1>
        <p class="subhead" data-ref="counts"></p>
        ${statusLineHTML()}
        <div class="seg seg-page atlas-seg" data-ref="segs" role="radiogroup" aria-label="Kontynent">${SEGMENTS.map((s) =>
          `<button type="button" class="seg-opt" role="radio" data-seg="${s.key}">${esc(s.label)}</button>`).join('')}</div>
      </header>
      <div data-ref="list"></div>
    </div>`;
  const $ = (name) => el.querySelector(`[data-ref="${name}"]`);
  const scroller = $('scroller');
  const counts = $('counts');
  const segs = $('segs');
  const list = $('list');
  const options = [...segs.querySelectorAll('[data-seg]')];
  let renderedData;
  const renderStatus = statusLine(el, store);

  function showSegment() {
    for (const option of options) {
      const on = option.dataset.seg === segment;
      option.setAttribute('aria-checked', String(on));
      option.tabIndex = on ? 0 : -1;
    }
  }

  /** Country names shrink up to 20 % to fit their tile, then end with "…". Needs the screen to be visible. */
  function fitNames() {
    if (!list.offsetWidth) return;
    for (const name of list.querySelectorAll('.tile-name')) fitText(name);
  }

  function render() {
    const { data, error, loading } = store.state;
    renderedData = data;
    segs.hidden = !data;
    if (!data) {
      counts.textContent = '';
      list.innerHTML = error && !loading
        ? messageHTML({ title: 'Nie udało się pobrać kaw', text: describeError(error), action: 'retry', label: 'Spróbuj ponownie' })
        : SKELETON;
      return;
    }
    counts.textContent = `${countCoffees(data.coffees.length)} ${fromCountries(countCountriesIn(data.coffees))}`;
    const sections = atlasSections(data.coffees).filter((s) => !segment || s.continent.key === segment);
    if (!data.coffees.length) {
      list.innerHTML = messageHTML({ title: 'W arkuszu nie ma jeszcze kaw', text: 'Dodaj kawę w arkuszu, a pojawi się tutaj.' });
    } else if (!sections.length) {
      list.innerHTML = segment
        ? messageHTML({ title: `Brak kaw z ${continentOf(segment).of}` })
        : messageHTML({ title: 'Żadna kawa nie ma jeszcze kraju', text: 'Wpisz kraj w arkuszu, a kawa pojawi się w atlasie.' });
    } else {
      list.innerHTML = sections.map(sectionHTML).join('');
      fitNames();
    }
  }

  function choose(key) {
    if (key === segment) return;
    segment = key;
    showSegment();
    render();
  }

  segs.addEventListener('click', (event) => {
    const option = event.target.closest('[data-seg]');
    if (option) choose(option.dataset.seg);
  });
  // Arrow keys move along the control, as in iOS.
  segs.addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const at = options.findIndex((o) => o.dataset.seg === segment);
    const next = options[(at + step + options.length) % options.length];
    choose(next.dataset.seg);
    next.focus();
  });

  // Names are fitted again whenever the tiles change size: a turned phone, or another text size.
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(fitNames) : null;
  observer?.observe(list);

  addPullToRefresh({ el, scroller, onRefresh: refresh });
  showSegment();
  renderStatus();
  render();
  return {
    el,
    scroller,
    onMount: fitNames,
    onShow: fitNames,
    onResize: fitNames,
    update(state) {
      renderStatus();
      if (state.data !== renderedData || !state.data) render();
    },
    tick: renderStatus,
    destroy: () => observer?.disconnect(),
  };
}
