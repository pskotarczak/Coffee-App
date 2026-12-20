// Pull to refresh on the Kawy and Atlas lists: at the top of the list, pull
// down. A circle draws itself above the title; once it is complete, letting go
// downloads the sheet again while the circle spins.

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const EASE = 'cubic-bezier(0.25, 0.9, 0.3, 1)';

export const PULL = {
  trigger: 64,    // px the list must move down (the finger moves about twice as far)
  hold: 52,       // where the list waits while the download runs
  minSpinMs: 600, // the circle spins at least this long, so a fast download doesn't flicker
};

const RADIUS = 9.5;
const ROUND = 2 * Math.PI * RADIUS;

/** How far the list follows the finger: less and less the further it goes, like iOS's rubber band. */
export function rubberBand(distance, size) {
  if (distance <= 0) return 0;
  return (1 - 1 / ((distance * 0.55) / size + 1)) * size;
}

/**
 * Adds pull to refresh to a screen (el) and its scrolling list (scroller).
 * onRefresh() returns a promise that settles when the download is over.
 */
export function addPullToRefresh({ el, scroller, onRefresh }) {
  const spinner = document.createElement('div');
  spinner.className = 'ptr';
  spinner.setAttribute('aria-hidden', 'true');
  spinner.innerHTML = '<svg class="ptr-ring" width="24" height="24" viewBox="0 0 24 24" focusable="false">'
    + `<circle cx="12" cy="12" r="${RADIUS}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" transform="rotate(-90 12 12)"/></svg>`;
  el.append(spinner);
  const arc = spinner.querySelector('circle');

  let offset = 0;     // how far the list is pulled down now
  let gesture = null;
  let busy = false;   // refreshing
  let moving = [];    // running snap-back animations

  /** Moves the list to y; the circle shows `progress` (0–1) and is drawn that far unless keepArc. */
  function place(y, progress, { keepArc = false } = {}) {
    offset = y;
    scroller.style.transform = y ? `translateY(${y.toFixed(1)}px)` : '';
    spinner.style.transform = `translateY(${(y / 2).toFixed(1)}px)`;
    spinner.style.opacity = String(Math.min(1, progress * 1.5));
    if (keepArc) return;
    const length = (busy ? 0.75 : 0.8 * progress) * ROUND;
    arc.setAttribute('stroke-dasharray', `${length.toFixed(2)} ${ROUND.toFixed(2)}`);
  }
  function stopMoving() {
    moving.forEach((a) => a.cancel());
    moving = [];
  }
  /** Glides the list to y; the circle keeps its shape and fades to `progress`. */
  function glide(y, progress) {
    stopMoving();
    const from = offset;
    const fromOpacity = Number(spinner.style.opacity || 0);
    place(y, progress, { keepArc: !busy });
    if (reduceMotion.matches || !scroller.animate || from === y) return;
    const timing = { duration: 300, easing: EASE };
    moving = [
      scroller.animate([{ transform: `translateY(${from}px)` }, { transform: `translateY(${y}px)` }], timing),
      spinner.animate([
        { transform: `translateY(${from / 2}px)`, opacity: fromOpacity },
        { transform: `translateY(${y / 2}px)`, opacity: spinner.style.opacity },
      ], timing),
    ];
  }

  async function run() {
    busy = true;
    spinner.classList.add('spinning');
    glide(PULL.hold, 1);
    const minimum = new Promise((resolve) => setTimeout(resolve, PULL.minSpinMs));
    try {
      await Promise.all([onRefresh(), minimum]);
    } catch {
      /* the status line and the message say what happened */
    }
    busy = false;
    spinner.classList.remove('spinning');
    glide(0, 0);
  }

  scroller.addEventListener('touchstart', (event) => {
    gesture = null;
    if (busy || event.touches.length !== 1 || scroller.scrollTop > 0 || document.querySelector('.overlay')) return;
    const t = event.touches[0];
    gesture = { x: t.clientX, y: t.clientY, active: false };
  }, { passive: true });

  scroller.addEventListener('touchmove', (event) => {
    if (!gesture) return;
    const t = event.touches[0];
    const dx = t.clientX - gesture.x;
    const dy = t.clientY - gesture.y;
    if (!gesture.active) {
      // Scrolling the list (up), or the list already moving by itself: not a pull.
      if (dy < 0 || scroller.scrollTop > 0 || !event.cancelable) {
        gesture = null;
        return;
      }
      // Sideways (the chips): leave it alone.
      if (Math.abs(dx) >= dy) {
        if (Math.abs(dx) > 8) gesture = null;
        return;
      }
      event.preventDefault(); // downward at the top: the list follows the finger instead of bouncing
      if (dy < 6) return;
      gesture.active = true;
      stopMoving();
    }
    event.preventDefault();
    const pull = rubberBand(dy, scroller.clientHeight || 600);
    place(pull, Math.min(1, pull / PULL.trigger));
  }, { passive: false });

  const end = (event) => {
    const was = gesture;
    gesture = null;
    if (!was || !was.active) return;
    if (event.type === 'touchend' && offset >= PULL.trigger) run();
    else glide(0, 0);
  };
  scroller.addEventListener('touchend', end);
  scroller.addEventListener('touchcancel', end);
}
