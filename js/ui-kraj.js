// A country page: continent and code, the country's name, how many coffees and
// at what altitude, a chart with each coffee's altitude, and a card per coffee.

import { altitudeChart, countryCardLine, countrySummary } from './atlas.js';
import { continentOf } from './countries.js';
import { describeError } from './data.js';
import { formatAltitude } from './format.js';
import { countryStats } from './sorting.js';
import { DEFAULT_PEOPLE, esc, icon, messageHTML, ratingPills, skeletonHTML } from './ui.js';

/** "Wysokość uprawy": a dot for a single altitude, a bar for a range, round numbers below. */
function chartHTML(coffees) {
  const chart = altitudeChart(coffees);
  if (!chart) return '';
  const lanes = chart.lanes.map(({ coffee, from, to }) => {
    // Positions go in data attributes and are applied in render(): the page allows no inline styles (index.html).
    const mark = from === to
      ? `<span class="lane-dot" data-left="${from}"></span>`
      : `<span class="lane-bar" data-left="${from}" data-width="${Math.round((to - from) * 10) / 10}"></span>`;
    return `<li class="lane"><span class="lane-name">${esc(coffee.name)}<span class="sr-only">: ${esc(formatAltitude(coffee.altitude))}</span></span>`
      + `<span class="lane-track" aria-hidden="true">${mark}</span></li>`;
  }).join('');
  const axis = chart.axis.map((value) => `<span>${esc(formatAltitude({ min: value, max: value }))}</span>`).join('');
  const missing = chart.missing.length
    ? `<p class="lanes-note">${esc(chart.missing.map((c) => c.name).join(', '))} – brak danych o wysokości</p>`
    : '';
  return `<section class="lanes-card"><h2 class="lanes-title">Wysokość uprawy</h2>`
    + `<ul class="lanes">${lanes}</ul><div class="lane-axis" aria-hidden="true">${axis}</div>${missing}</section>`;
}

function cardHTML(coffee, country, people) {
  const line = countryCardLine(coffee, country);
  return `<li><a class="ccard" href="#/kawa/${encodeURIComponent(coffee.id)}">`
    + `<span class="ccard-top"><span class="ccard-name">${esc(coffee.name)}</span>${ratingPills(coffee, people)}</span>`
    + (line ? `<span class="ccard-sub">${esc(line)}</span>` : '')
    + (coffee.notes.length ? `<span class="ccard-notes">${esc(coffee.notes.join(' · '))}</span>` : '')
    + '</a></li>';
}

export function createCountryScreen({ store }, id, { fromAtlas = false } = {}) {
  const el = document.createElement('section');
  el.setAttribute('aria-label', 'Kraj');
  el.innerHTML = '<div class="scroller" data-ref="scroller"><div data-ref="body"></div></div>'
    + `<button type="button" class="back glass-sm" data-action="back" aria-label="${fromAtlas ? 'Wróć do atlasu' : 'Wróć'}">${icon('back', 20, 2.4)}</button>`;
  const body = el.querySelector('[data-ref="body"]');
  let renderedData;

  function render() {
    const { data, error, loading } = store.state;
    renderedData = data;
    if (!data) {
      body.innerHTML = '<div class="country-head"></div>' + (error && !loading
        ? messageHTML({ title: 'Nie udało się pobrać kaw', text: describeError(error), action: 'retry', label: 'Spróbuj ponownie' })
        : skeletonHTML(1, 3));
      return;
    }
    const stat = countryStats(data.coffees).find((s) => s.country.id === id);
    if (!stat) {
      el.setAttribute('aria-label', 'Kraj');
      body.innerHTML = '<div class="country-head"></div>'
        + messageHTML({ title: 'Brak kaw z tego kraju', text: 'Mogły zostać usunięte z arkusza.', action: 'back', label: 'Wróć' });
      return;
    }
    const { country } = stat;
    const people = data.people || DEFAULT_PEOPLE;
    el.setAttribute('aria-label', country.name);
    body.innerHTML = `<header class="country-head"><p class="overline">${esc(continentOf(country.continent).name)} · ${esc(country.code)}</p>`
      + `<h1 class="country-title">${esc(country.name)}</h1><p class="subhead">${esc(countrySummary(stat))}</p></header>`
      + chartHTML(stat.coffees)
      + `<h2 class="country-sec">Kawy</h2><ul class="ccards">${stat.coffees.map((c) => cardHTML(c, country, people)).join('')}</ul>`;
    for (const mark of body.querySelectorAll('[data-left]')) {
      mark.style.left = `${mark.dataset.left}%`;
      if (mark.dataset.width) mark.style.width = `${mark.dataset.width}%`;
    }
  }

  render();
  return {
    el,
    scroller: el.querySelector('[data-ref="scroller"]'),
    update(state) {
      if (state.data !== renderedData || !state.data) render();
    },
  };
}
