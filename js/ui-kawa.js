// A coffee's page: the mountain picture with the altitude band, then a rounded
// sheet with the ratings, tasting notes, purchase details and origin.
// Empty rows are hidden, and so is a section with nothing in it.

import { describeError } from './data.js';
import { formatAltitude } from './format.js';
import { BACK_RIDGE, bandSVG, FRONT_RIDGE, placeBand, REF_ALTITUDE, VIEW_W } from './hero.js';
import { DEFAULT_PEOPLE, esc, fitText, icon, messageHTML, RATING } from './ui.js';

const PILL_GAP = 36;      // the altitude pill sits this far above the band (mockups)
const BAND_MARGIN = 10;   // space between the back button and the highest band

function ratingsHTML(coffee, people) {
  const values = people.map((p) => coffee.ratings[p.key] || 'none');
  if (values.every((r) => r === 'none')) {
    return `<div class="unrated"><span class="unrated-icon">${icon('dots', 16, 3)}</span>`
      + '<span class="unrated-text">Jeszcze bez oceny</span>'
      + `<span class="unrated-who">${people.map((p) => esc(p.name)).join(' · ')}</span></div>`;
  }
  return `<div class="ratings">${people.map((p, i) => {
    const r = values[i];
    return `<div class="rating-card"><span class="rating-who">${esc(p.name)}</span>`
      + `<span class="rating-what t-${r}">${icon(RATING[r].icon, 16, 3)}${RATING[r].label}</span></div>`;
  }).join('')}</div>`;
}

const detailRow = (label, value) => `<li><div class="detail-row"><span>${esc(label)}</span><span class="detail-value">${esc(value)}</span></div></li>`;
const section = (title, body) => `<h2 class="section-title">${esc(title)}</h2>${body}`;

function sheetHTML(coffee, people) {
  const countries = coffee.countries.map((c) => c.name).join(', ');
  const overline = [countries, coffee.region].filter(Boolean).join(' · ');
  const subtitle = [coffee.roaster, coffee.species, coffee.roast && `${coffee.roast} palenie`].filter(Boolean).join(' · ');
  // The roaster is already in the subtitle, so it has no row here (as in mockup 07).
  const purchase = [
    ['Data zakupu', coffee.date],
    ['Miejsce zakupu', coffee.place],
    ['Cena', coffee.price],
    ['Metoda parzenia', coffee.brew],
  ].filter(([, value]) => value);
  // Single-origin coffees have their country in the overline; blends list them here.
  const origin = [
    ['Kraje', coffee.blend ? countries : ''],
    ['Region', coffee.region],
    ['Wysokość', formatAltitude(coffee.altitude, { npm: true })],
    ['Odmiana', coffee.variety],
    ['Obróbka', coffee.process],
  ].filter(([, value]) => value);
  const links = coffee.countries.map((c) => `<li><a class="detail-row" href="#/kraj/${encodeURIComponent(c.id)}">`
    + `<span>${esc(c.name)} w atlasie</span>${icon('chevron', 14, 2.6)}</a></li>`);

  return (overline ? `<p class="overline">${esc(overline)}</p>` : '')
    + `<h1 class="detail-title" data-ref="title">${esc(coffee.name)}</h1>`
    + (subtitle ? `<p class="detail-sub">${esc(subtitle)}</p>` : '')
    + `<h2 class="sr-only">Ocena</h2>${ratingsHTML(coffee, people)}`
    + (coffee.notes.length
      ? section('Nuty smakowe', `<ul class="tags">${coffee.notes.map((note) => `<li class="tag">${esc(note)}</li>`).join('')}</ul>`)
      : '')
    + (purchase.length
      ? section('Zakup i parzenie', `<ul class="details">${purchase.map(([l, v]) => detailRow(l, v)).join('')}</ul>`)
      : '')
    + (origin.length || links.length
      ? section('Pochodzenie', `<ul class="details">${origin.map(([l, v]) => detailRow(l, v)).join('')}${links.join('')}</ul>`)
      : '');
}

export function createCoffeeScreen({ store }, id, { fromSearch = false } = {}) {
  const el = document.createElement('section');
  el.innerHTML = `
    <div class="scroller" data-ref="scroller">
      <div class="hero" data-ref="hero">
        <svg viewBox="0 0 390 280" width="390" height="280" aria-hidden="true" focusable="false" data-ref="svg">
          <path class="ref-line" data-ref="refline" d="M0 70H390"/>
          <path class="mtn-back" d="${BACK_RIDGE}"/>
          <path class="mtn-front" d="${FRONT_RIDGE}"/>
          <g data-ref="band"></g>
        </svg>
        <span class="hero-ref" data-ref="ref" aria-hidden="true" hidden>${esc(formatAltitude({ min: REF_ALTITUDE, max: REF_ALTITUDE }))}</span>
        <span class="hero-pill" data-ref="pill" aria-hidden="true" hidden></span>
      </div>
      <article class="sheet" data-ref="sheet"></article>
    </div>
    <button type="button" class="back glass-sm" data-action="back" data-ref="back" aria-label="${fromSearch ? 'Wróć do wyników' : 'Wróć'}">${icon('back', 20, 2.4)}</button>`;
  const $ = (name) => el.querySelector(`[data-ref="${name}"]`);
  const scroller = $('scroller');
  const hero = $('hero');
  const svg = $('svg');
  const refLine = $('refline');
  const band = $('band');
  const ref = $('ref');
  const pill = $('pill');
  const sheet = $('sheet');
  const back = $('back');
  let coffee = null;
  let renderedKey;

  /** Returns true when something changed. */
  function render() {
    const { data, error, loading } = store.state;
    const key = data || (error && !loading ? 'error' : 'loading');
    if (key === renderedKey) return false;
    renderedKey = key;
    coffee = data ? data.coffees.find((c) => c.id === id) || null : null;

    if (coffee) {
      el.setAttribute('aria-label', coffee.name);
      sheet.innerHTML = sheetHTML(coffee, data.people || DEFAULT_PEOPLE);
    } else {
      el.setAttribute('aria-label', 'Kawa');
      if (data) {
        sheet.innerHTML = messageHTML({ title: 'Tej kawy nie ma już w dzienniku', text: 'Mogła zostać usunięta z arkusza.', action: 'back', label: 'Wróć' });
      } else if (error && !loading) {
        sheet.innerHTML = messageHTML({ title: 'Nie udało się pobrać kaw', text: describeError(error), action: 'retry', label: 'Spróbuj ponownie' });
      } else {
        sheet.innerHTML = '<p class="sr-only" role="status">Wczytuję…</p>';
      }
    }

    const altitude = coffee && coffee.altitude;
    if (altitude) {
      hero.setAttribute('role', 'img');
      hero.setAttribute('aria-label', altitude.min === altitude.max
        ? `Profil góry z zaznaczoną wysokością uprawy: ${altitude.min} metrów`
        : `Profil góry z zaznaczoną wysokością uprawy od ${altitude.min} do ${altitude.max} metrów`);
      hero.removeAttribute('aria-hidden');
      pill.textContent = formatAltitude(altitude, { npm: true });
    } else {
      hero.removeAttribute('role');
      hero.removeAttribute('aria-label');
      hero.setAttribute('aria-hidden', 'true');
    }
    return true;
  }

  /** Places the band, the pill and the 2 000 m line. Needs the screen to be visible. */
  function layout() {
    fitText(sheet.querySelector('[data-ref="title"]'));
    const altitude = coffee && coffee.altitude;
    if (!altitude) {
      band.innerHTML = '';
      pill.hidden = true;
      ref.hidden = true;
      refLine.style.display = 'none';
      return;
    }
    const heroBox = hero.getBoundingClientRect();
    const overlap = -parseFloat(getComputedStyle(sheet).marginTop) || 0; // the sheet covers this much of the picture
    if (!heroBox.width) return;
    const restTop = scroller.getBoundingClientRect().top; // where the picture starts when not scrolled
    const backBox = back.getBoundingClientRect();
    const svgTop = svg.getBoundingClientRect().top - heroBox.top;
    const scale = heroBox.width / VIEW_W;
    const toView = (y) => (y - svgTop) / scale;
    const toHero = (v) => v * scale + svgTop;

    const place = placeBand(altitude, {
      minY: toView(backBox.bottom - restTop + BAND_MARGIN),
      maxY: toView(heroBox.height - overlap - 14),
    });
    band.innerHTML = bandSVG(place);

    pill.hidden = false;
    const pillTop = toHero(place.top) - PILL_GAP;
    pill.style.top = `${pillTop.toFixed(1)}px`;
    const pillBottom = pillTop + pill.offsetHeight;

    // The 2 000 m line: only where its label fits below the top buttons and clear of the pill.
    const refY = toHero(place.ref);
    const labelTop = refY - 16;
    const clash = labelTop < pillBottom + 4 && labelTop + 14 > pillTop - 4;
    const showRef = labelTop >= backBox.top - restTop - 1 && refY < heroBox.height - overlap - 6 && !clash;
    refLine.setAttribute('d', `M0 ${place.ref.toFixed(1)}H${VIEW_W}`);
    refLine.style.display = showRef ? '' : 'none';
    ref.hidden = !showRef;
    ref.style.top = `${labelTop.toFixed(1)}px`;
  }

  render();
  return {
    el,
    scroller,
    onMount: layout,
    onShow: layout,
    onResize: layout,
    // The mountains may sit under the status bar; the fade appears once the sheet reaches it.
    isScrolled: (edge) => sheet.getBoundingClientRect().top < edge.getBoundingClientRect().bottom,
    update() {
      if (render()) layout();
    },
  };
}
