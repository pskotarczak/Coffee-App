// Building blocks shared by the screens: icons, country badges, rating pills,
// list rows, the status line and the loading / message states.

import { NO_COUNTRY } from './countries.js';
import { formatAltitude, formatOffline, formatUpdated } from './format.js';

/** Makes text from the sheet safe to put into HTML. */
export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// Stroke icons from the design files (24 × 24).
const PATHS = {
  cup: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9z"/><path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M8 3c0 1.5 1.5 1.5 1.5 3M12 3c0 1.5 1.5 1.5 1.5 3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>',
  sort: '<path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4"/>',
  filter: '<path d="M4 7h16M7 12h10M10 17h4"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  chevron: '<path d="M9 5l7 7-7 7"/>',
  check: '<path d="M5 12.5 10 17 19 7"/>',
  dash: '<path d="M6 12h12"/>',
  cross: '<path d="M6 6l12 12M18 6 6 18"/>',
  dots: '<path d="M7 12h.01M12 12h.01M17 12h.01"/>',
  dot: '<circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/>',
  paste: '<rect x="8" y="3" width="8" height="4" rx="1"/><path d="M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>',
};

export function icon(name, size = 24, stroke = 2) {
  return `<svg class="i-${name}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${PATHS[name]}</svg>`;
}

/** Rating words and icons; never colour alone. */
export const RATING = {
  like: { label: 'Smakuje', icon: 'check' },
  meh: { label: 'Średnio', icon: 'dash' },
  dislike: { label: 'Nie smakuje', icon: 'cross' },
  none: { label: 'Brak oceny', icon: 'dots' },
};

/** Used until the sheet has been read (the real names come from its column headers). */
export const DEFAULT_PEOPLE = [
  { key: 'p', name: 'Przemek', letter: 'P' },
  { key: 'd', name: 'Dominika', letter: 'D' },
];

export function countryBadge(country) {
  return `<span class="badge c-${esc(country.continent)}" aria-hidden="true">${esc(country.code)}</span>`;
}

/** P and D pills. One missing rating: grey pill with a dot. Both missing: the words "Brak oceny". */
export function ratingPills(coffee, people = DEFAULT_PEOPLE) {
  const ratings = people.map((p) => coffee.ratings[p.key] || 'none');
  if (ratings.every((r) => r === 'none')) return '<span class="no-rating">Brak oceny</span>';
  const label = people.map((p, i) => `${p.name}: ${RATING[ratings[i]].label.toLowerCase()}`).join(', ');
  const pills = people.map((p, i) => {
    const r = ratings[i];
    const glyph = r === 'none' ? icon('dot', 11, 0) : icon(RATING[r].icon, 11, 3.5);
    return `<span class="pill r-${r}">${esc(p.letter)}${glyph}</span>`;
  });
  return `<span class="pills" role="img" aria-label="${esc(label)}">${pills.join('')}</span>`;
}

/** List subtitle: "region · altitude"; no region -> roaster; nothing -> roast; blends -> "Mieszanka: …". */
export function rowSubtitle(coffee) {
  if (coffee.blend) return `Mieszanka: ${coffee.countries.map((c) => c.name).join(', ')}`;
  const parts = [coffee.region || coffee.roaster, formatAltitude(coffee.altitude)].filter(Boolean);
  if (parts.length) return parts.join(' · ');
  if (coffee.roast) return `${coffee.roast} palenie`;
  return coffee.species || '';
}

/**
 * Text with some parts highlighted (search matches). ranges: [[start, end], …]
 * in order, not overlapping, as from findRanges() in search.js.
 */
export function markHTML(text, ranges = []) {
  let html = '';
  let at = 0;
  for (const [start, end] of ranges) {
    html += `${esc(text.slice(at, start))}<mark>${esc(text.slice(start, end))}</mark>`;
    at = end;
  }
  return html + esc(text.slice(at));
}

/** One coffee in a list. showCountry adds the country name for screen readers (flat lists). */
export function coffeeRow(coffee, people, { showCountry = false } = {}) {
  const country = coffee.countries[0] || NO_COUNTRY;
  const sub = rowSubtitle(coffee);
  const where = showCountry ? `<span class="sr-only">${esc((coffee.countries.length ? coffee.countries : [country]).map((c) => c.name).join(', '))}. </span>` : '';
  return `<li><a class="row" href="#/kawa/${encodeURIComponent(coffee.id)}">${countryBadge(country)}`
    + `<span class="row-text"><span class="row-title">${esc(coffee.name)}</span>${where}${sub ? `<span class="row-sub">${esc(sub)}</span>` : ''}</span>`
    + `${ratingPills(coffee, people)}</a></li>`;
}

/** The small line under a large title: downloading, last update, or offline. */
export function statusHTML(state, now = Date.now()) {
  if (state.loading) return '<span class="spinner" aria-hidden="true"></span>Aktualizuję…';
  if (state.error && state.data) return esc(state.updatedAt ? formatOffline(state.updatedAt, now) : 'Offline');
  if (state.updatedAt) return esc(formatUpdated(state.updatedAt, now));
  return '';
}

/** The status line as a button: a tap opens Ustawienia (data-action, handled in app.js). */
export function statusLineHTML() {
  return '<p class="status-line"><button type="button" class="status" data-action="settings" aria-haspopup="dialog" hidden>'
    + '<span class="status-text" role="status"></span><span class="sr-only">. Ustawienia</span></button></p>';
}

/**
 * Returns render(), which writes the current status into a status line inside root.
 * Unchanged text is left alone, so screen readers don't read it out again.
 */
export function statusLine(root, store) {
  const button = root.querySelector('.status');
  const text = root.querySelector('.status-text');
  let shown = null;
  return () => {
    const html = statusHTML(store.state);
    if (html === shown) return;
    shown = html;
    text.innerHTML = html;
    button.hidden = !html;
  };
}

/** A calm message with at most one action (handled by data-action in app.js). */
export function messageHTML({ title, text = '', action = '', label = '', kind = 'primary' }) {
  return `<div class="message"><p class="message-title">${esc(title)}</p>`
    + `${text ? `<p class="message-text">${esc(text)}</p>` : ''}`
    + `${action ? `<button type="button" class="btn btn-${kind}" data-action="${esc(action)}">${esc(label)}</button>` : ''}</div>`;
}

/** Grey placeholder rows while the first download is running. */
export function skeletonHTML(groups = 2, rows = 4) {
  const row = '<li><div class="row"><span class="badge"></span><span class="row-text"><span class="sk sk-title"></span><span class="sk sk-sub"></span></span></div></li>';
  const group = `<section class="group"><div class="group-head"><span class="sk sk-head"></span></div><div class="card"><ul class="rows">${row.repeat(rows)}</ul></div></section>`;
  return `<div class="skeleton" aria-hidden="true">${group.repeat(groups)}</div><p class="sr-only" role="status">Wczytuję kawy…</p>`;
}

/** The floating tab bar and the round search button. */
export function tabBarHTML() {
  return `<nav class="tabbar glass" aria-label="Karty">`
    + `<a class="tab" href="#/kawy" data-tab="kawy">${icon('cup', 24, 2)}<span>Kawy</span></a>`
    + `<a class="tab" href="#/atlas" data-tab="atlas">${icon('globe', 24, 2)}<span>Atlas</span></a>`
    + `</nav>`
    + `<a class="search-btn glass" href="#/szukaj" data-tab="szukaj" aria-label="Szukaj"><span>${icon('search', 24, 2.2)}</span></a>`;
}

// The round clear button inside the search field (a filled circle, as in the design).
const CLEAR_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
  + '<circle class="clear-bg" cx="12" cy="12" r="10"/><path class="clear-x" d="M8.5 8.5l7 7M15.5 8.5l-7 7"/></svg>';

/**
 * Shown instead of the tab bar while searching: the tab bar shrinks to one
 * round button (back to the tabs) and the search field sits next to it.
 */
export function searchBarHTML() {
  return `<div class="search-bar">`
    + `<button type="button" class="search-home glass" data-action="close-search" aria-label="Zamknij wyszukiwanie i wróć do kart">${icon('cup', 24, 2)}</button>`
    + `<form class="search-field glass" role="search" action="#" novalidate>${icon('search', 20, 2.4)}`
    + `<input type="search" name="q" aria-label="Szukaj kaw" placeholder="Szukaj kaw" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">`
    + `<button type="button" class="search-clear" aria-label="Wyczyść" hidden>${CLEAR_ICON}</button>`
    + `</form></div>`;
}

/** One-line titles: shrink the text up to 20 % to fit, then end with "…". */
export function fitText(el, minScale = 0.8) {
  if (!el) return;
  el.style.fontSize = '';
  const style = getComputedStyle(el);
  // The exact width of the text area (clientWidth is rounded, and 0.3 px too little already shows "…"),
  // less half a pixel of room.
  const box = el.getBoundingClientRect().width - 0.5
    - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth);
  if (box <= 0) return; // hidden
  const range = document.createRange();
  range.selectNodeContents(el);
  const textWidth = () => range.getBoundingClientRect().width; // exact, unlike scrollWidth
  const full = textWidth();
  if (full <= box) return;
  const size = parseFloat(style.fontSize);
  const min = size * minScale;
  let next = Math.max(min, size * (box / full));
  el.style.fontSize = `${next.toFixed(2)}px`;
  // Text doesn't shrink quite in proportion: nudge it down until it fits or reaches the limit.
  for (let i = 0; i < 8 && next > min && textWidth() > box; i++) {
    next = Math.max(min, next - 0.25);
    el.style.fontSize = `${next.toFixed(2)}px`;
  }
}
