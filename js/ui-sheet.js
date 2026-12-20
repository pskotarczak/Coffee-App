// iOS-style sheets: the action sheet ("Sortuj": a list of choices with the
// current one ticked, and a separate "Anuluj" button) and the page sheet
// (Filtry, Ustawienia), which slides up while the app behind shrinks into a card.

import { esc, icon } from './ui.js';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const EASE = 'cubic-bezier(0.25, 0.9, 0.3, 1)';
const OPEN_MS = 420;
const CLOSE_MS = 320;
const PAGE_MS = 350;
const CARD_RADIUS = 28; // the app behind a page sheet becomes a card with these corners…
const SIDE_GAP = 12;    // …and this far from the screen sides (design 03-filtry)

/** Resolves with the chosen option's id, or null when cancelled. */
export function openActionSheet({ title, options, selected, opener }) {
  const host = document.querySelector('.app');
  const others = [...host.children];
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'overlay';
    overlay.innerHTML = `<div class="scrim" data-close></div>`
      + `<div class="action-sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">`
      + `<div class="action-group" role="radiogroup" aria-label="${esc(title)}">`
      + `<p class="action-title" aria-hidden="true">${esc(title)}</p>`
      + options.map((o) => `<button type="button" class="action" role="radio" aria-checked="${o.id === selected}" data-id="${esc(o.id)}"><span>${esc(o.label)}</span>${o.id === selected ? icon('check', 20, 2.6) : ''}</button>`).join('')
      + `</div><button type="button" class="action-group action-cancel" data-close>Anuluj</button></div>`;
    host.append(overlay);
    others.forEach((el) => { el.inert = true; });

    const sheet = overlay.querySelector('.action-sheet');
    const scrim = overlay.querySelector('.scrim');
    const slide = !reduceMotion.matches;
    scrim.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing: 'ease-out' });
    sheet.animate?.(
      slide ? [{ transform: 'translateY(110%)' }, { transform: 'translateY(0)' }] : [{ opacity: 0 }, { opacity: 1 }],
      { duration: slide ? 380 : 150, easing: EASE },
    );
    (overlay.querySelector('[aria-checked="true"]') || overlay.querySelector('.action'))?.focus({ preventScroll: true });

    let closed = false;
    function close(value) {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      others.forEach((el) => { el.inert = false; });
      const out = [
        scrim.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }),
        sheet.animate?.(
          slide ? [{ transform: 'translateY(0)' }, { transform: 'translateY(110%)' }] : [{ opacity: 1 }, { opacity: 0 }],
          { duration: slide ? 240 : 150, easing: 'ease-in', fill: 'forwards' },
        ),
      ].filter(Boolean);
      Promise.all(out.map((a) => a.finished)).catch(() => {}).then(() => overlay.remove());
      opener?.focus({ preventScroll: true });
      resolve(value);
    }
    function onKey(event) {
      if (event.key === 'Escape') close(null);
    }
    document.addEventListener('keydown', onKey);
    overlay.addEventListener('click', (event) => {
      const option = event.target.closest('[data-id]');
      if (option) close(option.dataset.id);
      else if (event.target.closest('[data-close]')) close(null);
    });
  });
}

/**
 * A page sheet, as in iOS (design/iphone-13/03-filtry.html). It slides up while
 * the app behind shrinks into a dimmed card, and closes with a swipe down, a tap
 * on the dimmed background, Escape or any [data-close] button. It can have
 * several pages: [data-back] buttons and Escape return to the first one.
 *
 * html: what comes under the grabber: `.fpages` holding one `.fpage[data-page]`
 *   per page (the first one shown, the others hidden), and optionally a
 *   `.ffoot` that stays at the bottom.
 * onClose(value): runs once, as the sheet starts closing; value is what was
 *   passed to close() (undefined when the sheet is dismissed). What it returns
 *   resolves `done`.
 * onPage(name, forward): runs when another page comes to the front.
 */
export function openPageSheet({ html, labelledBy, opener, onClose = (value) => value, onPage }) {
  const host = document.querySelector('.app');
  const stage = host.querySelector('.stage');
  const others = [...host.children];
  const overlay = document.createElement('div');
  overlay.className = 'overlay overlay-sheet';
  overlay.innerHTML = '<div class="scrim" data-close></div><span class="card-probe" aria-hidden="true"></span>'
    + `<section class="fsheet" role="dialog" aria-modal="true" aria-labelledby="${esc(labelledBy)}" tabindex="-1">`
    + `<div class="grabber" aria-hidden="true"></div>${html}</section>`;
  const scrim = overlay.querySelector('.scrim');
  const sheet = overlay.querySelector('.fsheet');
  const pages = Object.fromEntries([...sheet.querySelectorAll('.fpage[data-page]')].map((el) => [el.dataset.page, el]));
  const order = Object.keys(pages);
  let page = order[0];
  let resolveDone;
  const done = new Promise((resolve) => { resolveDone = resolve; });

  /* Pages ------------------------------------------------------------------- */

  let pageDone = null; // ends the running page change at once
  function showPage(name) {
    if (name === page || !pages[name]) return;
    pageDone?.();
    const from = pages[page];
    const to = pages[name];
    const forward = order.indexOf(name) > order.indexOf(page);
    page = name;
    to.hidden = false;
    let animations = [];
    let over = false;
    const finish = () => {
      if (over) return;
      over = true;
      from.hidden = true;
      from.classList.remove('raised');
      to.classList.remove('raised');
      animations.forEach((a) => a.cancel());
      if (pageDone === finish) pageDone = null;
    };
    if (reduceMotion.matches || !to.animate) {
      finish();
    } else {
      (forward ? to : from).classList.add('raised');
      animations = [
        to.animate([{ transform: `translateX(${forward ? '100%' : '-30%'})` }, { transform: 'translateX(0)' }], { duration: PAGE_MS, easing: EASE }),
        from.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${forward ? '-30%' : '100%'})` }], { duration: PAGE_MS, easing: EASE, fill: 'forwards' }),
      ];
      pageDone = finish;
      animations[0].finished.then(finish, () => {});
    }
    onPage?.(name, forward);
  }

  /* Opening, dragging and closing ---------------------------------------------- */

  host.append(overlay);
  others.forEach((el) => { el.inert = true; });
  host.classList.add('sheet-open');

  const width = host.clientWidth || 1;
  const scale = (width - 2 * SIDE_GAP) / width;
  const cardTop = overlay.querySelector('.card-probe').offsetTop;
  const slide = !reduceMotion.matches && Boolean(sheet.animate);
  /** p: 1 = open, 0 = closed. */
  const stageAt = (p) => ({
    transform: `translateY(${(cardTop * p).toFixed(2)}px) scale(${(1 - (1 - scale) * p).toFixed(5)})`,
    borderRadius: `${(CARD_RADIUS * p).toFixed(2)}px`,
  });
  function pose(p, y) {
    Object.assign(stage.style, stageAt(p));
    sheet.style.transform = `translateY(${y.toFixed(1)}px)`;
    scrim.style.opacity = String(p);
  }

  let animations = [];
  const settle = () => {
    animations.forEach((a) => a.finish());
    animations = [];
  };
  pose(1, 0);
  if (slide) {
    animations = [
      stage.animate([stageAt(0), stageAt(1)], { duration: OPEN_MS, easing: EASE }),
      sheet.animate([{ transform: 'translateY(100%)' }, { transform: 'translateY(0px)' }], { duration: OPEN_MS, easing: EASE }),
      scrim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: OPEN_MS, easing: 'ease-out' }),
    ];
  } else {
    animations = [sheet.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 150 })].filter(Boolean);
  }
  sheet.focus({ preventScroll: true });

  let closed = false;
  function close(value, fromY = 0) {
    if (closed) return;
    closed = true;
    settle();
    const result = onClose(value);
    document.removeEventListener('keydown', onKey);
    others.forEach((el) => { el.inert = false; });

    const height = sheet.offsetHeight || 1;
    const p = 1 - fromY / height;
    const options = (duration) => ({ duration, easing: EASE, fill: 'forwards' });
    const out = slide
      ? [
        stage.animate([stageAt(p), stageAt(0)], options(Math.max(200, CLOSE_MS * p))),
        sheet.animate([{ transform: `translateY(${fromY}px)` }, { transform: 'translateY(100%)' }], options(Math.max(200, CLOSE_MS * p))),
        scrim.animate([{ opacity: p }, { opacity: 0 }], options(Math.max(200, CLOSE_MS * p))),
      ]
      : [sheet.animate?.([{ opacity: 1 }, { opacity: 0 }], options(150))].filter(Boolean);
    Promise.all(out.map((a) => a.finished)).catch(() => {}).then(() => {
      overlay.remove();
      stage.getAnimations?.().forEach((a) => a.cancel());
      stage.style.transform = '';
      stage.style.borderRadius = '';
      host.classList.remove('sheet-open');
    });
    opener?.focus({ preventScroll: true });
    resolveDone(result);
  }

  // Swipe down to close: from the top part, or from the content once it is scrolled to the top.
  let drag = null;
  sheet.addEventListener('touchstart', (event) => {
    drag = null;
    if (closed || event.touches.length !== 1 || event.target.closest('input[type="range"]')) return;
    const t = event.touches[0];
    drag = { x: t.clientX, y: t.clientY, body: event.target.closest('.fbody'), active: false, dy: 0, lastY: t.clientY, lastT: event.timeStamp, speed: 0 };
  }, { passive: true });

  sheet.addEventListener('touchmove', (event) => {
    if (!drag) return;
    const t = event.touches[0];
    const dx = t.clientX - drag.x;
    const dy = t.clientY - drag.y;
    if (!drag.active) {
      const atTop = !drag.body || drag.body.scrollTop <= 0;
      if (!atTop || dy < -4 || Math.abs(dx) > Math.abs(dy) + 4) {
        drag = null; // scrolling the content, or a sideways move
        return;
      }
      if (dy <= 0) return;
      event.preventDefault(); // no rubber band at the top: the sheet moves instead
      if (dy < 6) return;
      drag.active = true;
      settle();
    }
    event.preventDefault();
    drag.dy = Math.max(0, dy);
    drag.speed = (t.clientY - drag.lastY) / Math.max(1, event.timeStamp - drag.lastT);
    drag.lastY = t.clientY;
    drag.lastT = event.timeStamp;
    pose(1 - drag.dy / (sheet.offsetHeight || 1), drag.dy);
  }, { passive: false });

  const endDrag = (event) => {
    const gesture = drag;
    drag = null;
    if (!gesture || !gesture.active) return;
    const height = sheet.offsetHeight || 1;
    const flick = event.type === 'touchend' && event.timeStamp - gesture.lastT < 100 && gesture.speed > 0.5;
    if (gesture.dy > height * 0.25 || flick) {
      close(undefined, gesture.dy);
      return;
    }
    const p = 1 - gesture.dy / height;
    pose(1, 0);
    animations = [
      stage.animate([stageAt(p), stageAt(1)], { duration: 250, easing: EASE }),
      sheet.animate([{ transform: `translateY(${gesture.dy}px)` }, { transform: 'translateY(0px)' }], { duration: 250, easing: EASE }),
      scrim.animate([{ opacity: p }, { opacity: 1 }], { duration: 250, easing: EASE }),
    ];
  };
  sheet.addEventListener('touchend', endDrag);
  sheet.addEventListener('touchcancel', endDrag);

  overlay.addEventListener('click', (event) => {
    if (event.target.closest('[data-close]')) close();
    else if (event.target.closest('[data-back]')) showPage(order[0]);
  });

  function onKey(event) {
    if (event.key !== 'Escape') return;
    if (page !== order[0]) showPage(order[0]);
    else close();
  }
  document.addEventListener('keydown', onKey);

  return {
    overlay,
    sheet,
    done,
    close,
    showPage,
    get page() {
      return page;
    },
  };
}
