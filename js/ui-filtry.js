// The Filtry sheet (design/iphone-13/03-filtry.html). It slides up over the
// Kawy list, which shrinks into a dimmed card behind it, as in iOS. Changes
// are a draft until "Pokaż N kaw" or ✓; ✕, a swipe down, Escape or a tap on
// the dimmed background close it and leave the filters as they were.

import {
  altitudeFilter, altitudeLimits, applyFilters, copyFilters, countryOptions, emptyFilters,
  isFiltering, processOptions, roasterOptions, sameFilters,
} from './filters.js';
import { countCoffees, formatInt, NBSP, showCoffees } from './format.js';
import { fold } from './text.js';
import { DEFAULT_PEOPLE, esc, icon } from './ui.js';
import { openPageSheet } from './ui-sheet.js';

const THUMB = 44;       // slider thumb touch area; the visible circle is 28
const STEP = 50;        // metres

const ROASTS = [
  { id: '', label: 'Wszystkie' },
  { id: 'jasne', label: 'Jasne' },
  { id: 'srednie', label: 'Średnie' },
  { id: 'ciemne', label: 'Ciemne' },
];
// Widths as in the design (set in app.css, .seg-rate).
const RATINGS = [
  { id: '', label: 'Każda' },
  { id: 'like', label: 'Smakuje' },
  { id: 'meh', label: 'Średnio' },
  { id: 'dislike', label: 'Nie' },
];

const metres = (n) => `${formatInt(n)}${NBSP}m`;
/** "1 500 – 1 900 m", as in the design. */
const rangeText = (lo, hi) => (lo === hi ? metres(lo) : `${formatInt(lo)}${NBSP}–${NBSP}${metres(hi)}`);

function segmented({ id, label, options, kind = '' }) {
  return `<div class="seg ${kind}" role="radiogroup" aria-label="${esc(label)}" data-seg="${id}">`
    + options.map((o) => `<button type="button" class="seg-opt${o.id ? ` v-${o.id}` : ''}" role="radio" data-value="${o.id}">${esc(o.label)}</button>`).join('')
    + '</div>';
}

/** Resolves with true when new filters were applied. */
export function openFilterSheet({ store, filters, opener }) {
  let data = store.state.data;
  let draft = copyFilters(filters.get());

  const ctl = openPageSheet({
    labelledBy: 'filtry-title',
    opener,
    // ✓ and "Pokaż N kaw" close with true; anything else leaves the filters as they were.
    onClose(apply) {
      const changed = Boolean(apply) && !sameFilters(draft, filters.get());
      if (changed) filters.set(copyFilters(draft)); // the list updates behind the closing sheet
      unsubscribe();
      return changed;
    },
    onPage(name, forward) {
      const focus = forward
        ? roastersBody.querySelector('[aria-checked="true"]')
        : mainBody.querySelector('[data-open-roasters]');
      focus?.focus({ preventScroll: !forward });
    },
    html: `
        <div class="fpages">
          <div class="fpage" data-page="main">
            <div class="fhead">
              <button type="button" class="fbtn fbtn-plain" data-close aria-label="Zamknij">${icon('cross', 18, 2.4)}</button>
              <h1 class="ftitle" id="filtry-title">Filtry</h1>
              <button type="button" class="fbtn fbtn-apply" data-apply aria-label="Zastosuj">${icon('check', 18, 2.6)}</button>
            </div>
            <div class="fbody" data-ref="main"></div>
          </div>
          <div class="fpage" data-page="roasters" hidden>
            <div class="fhead">
              <button type="button" class="fbtn fbtn-plain" data-back aria-label="Wróć do filtrów">${icon('back', 18, 2.4)}</button>
              <h2 class="ftitle">Palarnia</h2>
              <span class="fbtn" aria-hidden="true"></span>
            </div>
            <div class="fbody" data-ref="roasters"></div>
          </div>
        </div>
        <div class="ffoot">
          <button type="button" class="btn btn-secondary fclear" data-clear>Wyczyść</button>
          <button type="button" class="btn btn-primary fshow" data-apply data-ref="show"></button>
        </div>`,
  });
  const { overlay } = ctl;
  const $ = (name, root = overlay) => root.querySelector(`[data-ref="${name}"]`);
  const mainBody = $('main');
  const roastersBody = $('roasters');
  const showButton = $('show');
  const clearButton = overlay.querySelector('[data-clear]');
  let refs = {};
  let limits = null;

  /* Main page ---------------------------------------------------------------- */

  function mainHTML() {
    const coffees = data.coffees;
    const countries = countryOptions(coffees);
    const processes = processOptions(coffees);
    const people = data.people || DEFAULT_PEOPLE;
    limits = altitudeLimits(coffees);
    let html = '';
    if (countries.length) {
      html += `<section class="fsec" aria-labelledby="filtry-kraj"><div class="fsec-head">`
        + `<h2 class="fsec-title" id="filtry-kraj">Kraj pochodzenia</h2><span class="fsec-note" data-ref="picked"></span></div>`
        + `<div class="fchips">${countries.map((c) => `<button type="button" class="fchip" data-country="${esc(c.id)}" aria-label="${esc(`${c.name}, ${countCoffees(c.count)}`)}">`
        + `${esc(c.name)} <span class="fchip-n">${c.count}</span></button>`).join('')}</div></section>`;
    }
    if (processes.length) {
      html += `<section class="fsec" aria-labelledby="filtry-obrobka"><div class="fsec-head"><h2 class="fsec-title" id="filtry-obrobka">Obróbka</h2></div>`
        + `<div class="fchips">${processes.map((o) => `<button type="button" class="fchip" data-process="${esc(o.id)}" aria-label="${esc(`${o.name}, ${countCoffees(o.count)}`)}">`
        + `${esc(o.name)} <span class="fchip-n">${o.count}</span></button>`).join('')}</div></section>`;
    }
    html += `<section class="fsec" aria-labelledby="filtry-palenie"><div class="fsec-head"><h2 class="fsec-title" id="filtry-palenie">Palenie</h2></div>`
      + `${segmented({ id: 'roast', label: 'Palenie', options: ROASTS })}</section>`;
    if (limits && limits.lo < limits.hi) {
      html += `<section class="fsec" aria-labelledby="filtry-wysokosc"><div class="fsec-head">`
        + `<h2 class="fsec-title" id="filtry-wysokosc">Wysokość uprawy</h2><span class="fsec-value" data-ref="alt"></span></div>`
        + `<div class="range" data-ref="range"><span class="range-track"></span><span class="range-fill" data-ref="fill"></span>`
        + `<input type="range" data-ref="lo" min="${limits.lo}" max="${limits.hi}" step="${STEP}" aria-label="Wysokość od">`
        + `<input type="range" data-ref="hi" min="${limits.lo}" max="${limits.hi}" step="${STEP}" aria-label="Wysokość do"></div>`
        + `<div class="range-limits" aria-hidden="true"><span>${metres(limits.lo)}</span><span>${metres(limits.hi)}</span></div></section>`;
    }
    html += `<section class="fsec" aria-labelledby="filtry-ocena"><div class="fsec-head"><h2 class="fsec-title" id="filtry-ocena">Ocena</h2></div><div class="fcard">`
      + people.map((p) => `<div class="frate"><span class="frate-name" aria-hidden="true">${esc(p.name)}</span>`
        + `${segmented({ id: `rating-${p.key}`, label: `Ocena: ${p.name}`, options: RATINGS, kind: 'seg-rate' })}</div>`).join('')
      + '</div></section>';
    if (roasterOptions(coffees).length || draft.roaster) {
      html += `<button type="button" class="frow" data-open-roasters><span>Palarnia</span>`
        + `<span class="frow-value"><span data-ref="roaster"></span>${icon('chevron', 14, 2.6)}</span></button>`;
    }
    return html;
  }

  function renderMain() {
    const top = mainBody.scrollTop;
    mainBody.innerHTML = mainHTML();
    refs = Object.fromEntries(['picked', 'alt', 'range', 'fill', 'lo', 'hi', 'roaster'].map((name) => [name, $(name, mainBody)]));
    sync();
    mainBody.scrollTop = top;
  }

  const segValue = (id) => (id === 'roast' ? draft.roast : draft.ratings[id.replace('rating-', '')] || '');

  /** Shows the draft in every control and the live count on the button. */
  function sync() {
    for (const chip of mainBody.querySelectorAll('[data-country]')) {
      chip.setAttribute('aria-pressed', String(draft.countries.includes(chip.dataset.country)));
    }
    for (const chip of mainBody.querySelectorAll('[data-process]')) {
      chip.setAttribute('aria-pressed', String(draft.process === chip.dataset.process));
    }
    if (refs.picked) refs.picked.textContent = draft.countries.length ? `Wybrano ${draft.countries.length}` : 'Wszystkie';
    for (const seg of mainBody.querySelectorAll('[data-seg]')) {
      const value = segValue(seg.dataset.seg);
      for (const option of seg.children) {
        const on = option.dataset.value === value;
        option.setAttribute('aria-checked', String(on));
        option.tabIndex = on ? 0 : -1;
      }
      // A value without its own button (an unusual roast in the sheet): keep the group reachable.
      if (!seg.querySelector('[aria-checked="true"]')) seg.firstElementChild.tabIndex = 0;
    }
    if (refs.range) {
      const clamp = (v) => Math.min(limits.hi, Math.max(limits.lo, v));
      const lo = draft.altitude ? clamp(draft.altitude.lo) : limits.lo;
      const hi = draft.altitude ? clamp(draft.altitude.hi) : limits.hi;
      refs.lo.value = lo;
      refs.hi.value = hi;
      paintRange(lo, hi);
    }
    if (refs.roaster) refs.roaster.textContent = draft.roaster || 'Wszystkie';
    syncCount();
  }

  function syncCount() {
    const n = applyFilters(data.coffees, draft).length;
    showButton.textContent = showCoffees(n);
    showButton.disabled = n === 0;
    clearButton.disabled = !isFiltering(draft);
  }

  function paintRange(lo, hi) {
    const part = (v) => (v - limits.lo) / (limits.hi - limits.lo);
    refs.fill.style.left = `calc(${THUMB / 2}px + (100% - ${THUMB}px) * ${part(lo).toFixed(4)})`;
    refs.fill.style.right = `calc(${THUMB / 2}px + (100% - ${THUMB}px) * ${(1 - part(hi)).toFixed(4)})`;
    refs.alt.textContent = draft.altitude ? rangeText(lo, hi) : 'Dowolna';
    refs.alt.classList.toggle('off', !draft.altitude);
    refs.lo.setAttribute('aria-valuetext', metres(lo));
    refs.hi.setAttribute('aria-valuetext', metres(hi));
    // Both thumbs can sit on one spot; the one that can still move goes on top.
    const loOnTop = part(lo) > 0.5;
    refs.lo.style.zIndex = loOnTop ? 2 : 1;
    refs.hi.style.zIndex = loOnTop ? 1 : 2;
  }

  mainBody.addEventListener('input', (event) => {
    if (!refs.range || !refs.range.contains(event.target)) return;
    let lo = Number(refs.lo.value);
    let hi = Number(refs.hi.value);
    if (lo > hi) {
      if (event.target === refs.lo) lo = hi;
      else hi = lo;
      refs.lo.value = lo;
      refs.hi.value = hi;
    }
    draft.altitude = altitudeFilter(lo, hi, limits);
    paintRange(lo, hi);
    syncCount();
  });

  function setSeg(id, value) {
    if (id === 'roast') draft.roast = value;
    else draft.ratings = { ...draft.ratings, [id.replace('rating-', '')]: value };
    sync();
  }

  /* Roaster page --------------------------------------------------------------- */

  function renderRoasters() {
    const current = fold(draft.roaster);
    const option = (label, value, count, on) => `<button type="button" class="fpick" role="radio" aria-checked="${on}" data-roaster="${esc(value)}"`
      + ` aria-label="${esc(`${label}, ${countCoffees(count)}`)}"><span class="fpick-name">${esc(label)}</span>`
      + `<span class="fpick-n">${count}</span><span class="fpick-mark">${on ? icon('check', 18, 2.6) : ''}</span></button>`;
    const options = roasterOptions(data.coffees);
    roastersBody.innerHTML = `<div class="fpicks" role="radiogroup" aria-label="Palarnia">`
      + option('Wszystkie', '', data.coffees.length, !current)
      + options.map((o) => option(o.name, o.name, o.count, fold(o.name) === current)).join('')
      + '</div>';
  }

  /* Taps and keys ---------------------------------------------------------------- */

  overlay.addEventListener('click', (event) => {
    const target = event.target;
    const chip = target.closest('[data-country]');
    if (chip) {
      const id = chip.dataset.country;
      draft.countries = draft.countries.includes(id) ? draft.countries.filter((c) => c !== id) : [...draft.countries, id];
      sync();
      return;
    }
    const processChip = target.closest('[data-process]');
    if (processChip) { // one kind at a time; tapping it again turns it off
      draft.process = draft.process === processChip.dataset.process ? '' : processChip.dataset.process;
      sync();
      return;
    }
    const option = target.closest('.seg-opt');
    if (option) {
      setSeg(option.parentElement.dataset.seg, option.dataset.value);
      return;
    }
    const pick = target.closest('[data-roaster]');
    if (pick) {
      draft.roaster = pick.dataset.roaster;
      sync();
      renderRoasters();
      ctl.showPage('main');
      return;
    }
    if (target.closest('[data-open-roasters]')) {
      renderRoasters();
      ctl.showPage('roasters');
    } else if (target.closest('[data-clear]')) {
      draft = emptyFilters();
      sync();
      if (ctl.page === 'roasters') renderRoasters();
    } else if (target.closest('[data-apply]')) {
      ctl.close(true);
    }
    // ✕, the dimmed background, ‹ and Escape are handled by the sheet itself.
  });

  // Arrow keys move through a segmented control, like any radio group.
  mainBody.addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    const seg = event.target.closest('[data-seg]');
    if (!step || !seg) return;
    event.preventDefault();
    const options = [...seg.children];
    const at = options.findIndex((o) => o.dataset.value === segValue(seg.dataset.seg));
    const next = options[(at + step + options.length) % options.length];
    setSeg(seg.dataset.seg, next.dataset.value);
    next.focus();
  });

  // New data while the sheet is open: redraw it with the new countries and counts.
  const unsubscribe = store.subscribe((state) => {
    if (!state.data || state.data === data) return;
    data = state.data;
    renderMain();
    if (ctl.page === 'roasters') renderRoasters();
  });

  renderMain();
  return ctl.done;
}
