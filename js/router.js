// Navigation like an iOS app: three tabs (Kawy, Atlas, and Szukaj behind the
// search button), each with its own stack of screens and scroll positions.
// Pushed screens slide in from the right, a swipe from the left edge goes
// back, and the #/… address follows the visible screen so a reload returns to it.

export const TABS = ['kawy', 'atlas', 'szukaj'];

const DURATION = 380;
const EASE = 'cubic-bezier(0.25, 0.9, 0.3, 1)';
const PARALLAX = 0.3;    // the screen underneath moves 30 % of the way
const EDGE = 24;         // a back swipe must start this close to the left edge
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const decode = (text) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

/** "#/kawa/15" -> { name: 'kawa', id: '15', root: false, hash } ; tab roots have root: true and tab. */
export function parseHash(hash) {
  const [name = '', ...rest] = String(hash || '').replace(/^#\/?/, '').split('/');
  const id = decode(rest.join('/'));
  if (TABS.includes(name)) return { name, tab: name, root: true, hash: `#/${name}` };
  if ((name === 'kawa' || name === 'kraj') && id) {
    return { name, id, root: false, hash: `#/${name}/${encodeURIComponent(id)}` };
  }
  return { name: 'kawy', tab: 'kawy', root: true, hash: '#/kawy' };
}

/**
 * create(route, { tab, below }) must return a screen: { el, scroller?, onMount?, onShow?, destroy? }.
 * below is the route of the screen it is opened from (null for a tab's first screen).
 * onTabChange(tab) is called when another tab comes to the front.
 */
export function createRouter({ container, create, onTabChange }) {
  const views = {};
  for (const tab of TABS) {
    const view = document.createElement('div');
    view.className = 'tab-view';
    view.hidden = true;
    container.append(view);
    views[tab] = { view, stack: [] };
  }
  let current = '';
  let running = [];

  const stack = () => views[current].stack;
  const top = () => stack()[stack().length - 1];

  function syncHash() {
    const screen = top();
    if (screen && location.hash !== screen.route.hash) history.replaceState(history.state, '', screen.route.hash);
  }

  const saveScroll = (screen) => {
    if (screen.scroller) screen.savedTop = screen.scroller.scrollTop;
  };
  const restoreScroll = (screen) => {
    if (screen.scroller && screen.savedTop != null) screen.scroller.scrollTop = screen.savedTop;
    screen.checkEdge?.();
  };

  /* A soft fade under the status bar, shown once content scrolls beneath it.
     A screen may decide when that is with isScrolled(edge). */
  function addEdge(screen) {
    if (!screen.scroller) return;
    const edge = document.createElement('div');
    edge.className = 'edge';
    edge.setAttribute('aria-hidden', 'true');
    screen.el.append(edge);
    screen.checkEdge = () => {
      const scrolled = screen.isScrolled ? screen.isScrolled(edge) : screen.scroller.scrollTop > 2;
      screen.el.classList.toggle('scrolled', scrolled);
    };
    screen.scroller.addEventListener('scroll', screen.checkEdge, { passive: true });
  }
  const discard = (screen) => {
    screen.destroy?.();
    screen.el.remove();
  };

  /* Animations. A transition's clean-up runs exactly once: when it ends, or
     at once if the user starts another navigation before it ends. */
  const play = (el, frames, duration) => (el.animate ? el.animate(frames, { duration, easing: EASE }) : null);

  function transition(animations, done) {
    const t = { animations: animations.filter(Boolean), done, over: false };
    running.push(t);
    Promise.all(t.animations.map((a) => a.finished)).catch(() => {}).then(() => complete(t));
  }
  function complete(t) {
    if (t.over) return;
    t.over = true;
    running = running.filter((r) => r !== t);
    t.done();
  }
  function settle() {
    for (const t of [...running]) {
      t.animations.forEach((a) => {
        try {
          a.finish();
        } catch {
          /* already finished */
        }
      });
      complete(t);
    }
  }

  function animatePush(incoming, below) {
    if (reduceMotion.matches) {
      transition([play(incoming, [{ opacity: 0 }, { opacity: 1 }], 200)], () => { below.hidden = true; });
      return;
    }
    incoming.classList.add('raised');
    below.style.transform = `translateX(${-PARALLAX * 100}%)`;
    transition([
      play(incoming, [{ transform: 'translateX(100%)' }, { transform: 'translateX(0)' }], DURATION),
      play(below, [{ transform: 'translateX(0)' }, { transform: `translateX(${-PARALLAX * 100}%)` }], DURATION),
    ], () => {
      incoming.classList.remove('raised');
      below.hidden = true;
      below.style.transform = '';
    });
  }

  /** from: how far (px) the leaving screen has already been dragged. */
  function animatePop(leaving, below, from, done) {
    if (reduceMotion.matches && !from) {
      leaving.style.opacity = '0';
      transition([play(leaving, [{ opacity: 1 }, { opacity: 0 }], 200)], done);
      return;
    }
    const width = container.clientWidth || 1;
    const duration = Math.round(DURATION * Math.max(0.3, 1 - from / width));
    leaving.classList.add('raised');
    leaving.style.transform = 'translateX(100%)';
    below.style.transform = '';
    transition([
      play(leaving, [{ transform: `translateX(${from}px)` }, { transform: 'translateX(100%)' }], duration),
      play(below, [{ transform: `translateX(${-PARALLAX * (width - from)}px)` }, { transform: 'translateX(0)' }], duration),
    ], done);
  }

  /* Stack operations */

  function push(route, { animate = true } = {}) {
    settle();
    const below = top();
    if (below) saveScroll(below);
    const screen = create(route, { tab: current, below: below ? below.route : null });
    screen.route = route;
    screen.el.classList.add('screen');
    addEdge(screen);
    views[current].view.append(screen.el);
    stack().push(screen);
    screen.onMount?.();
    syncHash();
    if (!below) return;
    if (animate) animatePush(screen.el, below.el);
    else below.el.hidden = true;
  }

  function back(from = 0) {
    settle();
    if (stack().length < 2) return;
    const leaving = stack().pop();
    const below = top();
    below.el.hidden = false;
    restoreScroll(below);
    below.onShow?.();
    syncHash();
    animatePop(leaving.el, below.el, from, () => discard(leaving));
  }

  function popToRoot() {
    settle();
    if (stack().length < 2) return;
    const leaving = stack().pop();
    while (stack().length > 1) discard(stack().pop());
    const root = top();
    root.el.hidden = false;
    restoreScroll(root);
    root.onShow?.();
    syncHash();
    animatePop(leaving.el, root.el, 0, () => discard(leaving));
  }

  function showTab(tab) {
    settle();
    if (tab === current) return;
    if (current) {
      saveScroll(top());
      views[current].view.hidden = true;
    }
    current = tab;
    views[tab].view.hidden = false;
    if (!stack().length) {
      push(parseHash(`#/${tab}`), { animate: false });
    } else {
      restoreScroll(top());
      top().onShow?.();
    }
    onTabChange?.(tab);
    syncHash();
  }

  /** Tapping the current tab again goes back to its first screen, or scrolls it to the top. */
  function selectTab(tab) {
    if (tab !== current) return showTab(tab);
    if (stack().length > 1) return popToRoot();
    return top().scroller?.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  }

  function go(hash) {
    const route = parseHash(hash);
    if (route.root) selectTab(route.tab);
    else if (route.hash !== top()?.route.hash) push(route);
  }

  /* Swipe from the left edge to go back. */
  function enableSwipe() {
    let g = null;
    container.addEventListener('touchstart', (event) => {
      g = null;
      if (event.touches.length !== 1 || stack().length < 2 || document.querySelector('.overlay')) return;
      const t = event.touches[0];
      if (t.clientX > EDGE) return;
      g = { x: t.clientX, y: t.clientY, dx: 0, lastX: t.clientX, lastT: event.timeStamp, speed: 0, active: false };
    }, { passive: true });

    container.addEventListener('touchmove', (event) => {
      if (!g) return;
      const t = event.touches[0];
      const dx = t.clientX - g.x;
      const dy = t.clientY - g.y;
      if (!g.active) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
          g = null;
          return;
        }
        if (dx < 10) return;
        settle();
        g.top = top();
        g.below = stack()[stack().length - 2];
        g.below.el.hidden = false;
        restoreScroll(g.below);
        g.top.el.classList.add('raised');
        g.active = true;
      }
      event.preventDefault();
      const width = container.clientWidth;
      g.dx = Math.min(Math.max(dx, 0), width);
      g.speed = (t.clientX - g.lastX) / Math.max(1, event.timeStamp - g.lastT);
      g.lastX = t.clientX;
      g.lastT = event.timeStamp;
      g.top.el.style.transform = `translateX(${g.dx}px)`;
      g.below.el.style.transform = `translateX(${-PARALLAX * (width - g.dx)}px)`;
    }, { passive: false });

    const end = (event) => {
      const gesture = g;
      g = null;
      if (!gesture || !gesture.active) return;
      const width = container.clientWidth;
      // A flick counts only if the finger was still moving when it lifted.
      const flick = event.type === 'touchend' && event.timeStamp - gesture.lastT < 100 && gesture.speed > 0.35;
      if (gesture.dx > width * 0.35 || flick) {
        back(gesture.dx);
        return;
      }
      const { top: upper, below } = gesture;
      const duration = Math.max(150, Math.round(DURATION * (gesture.dx / width)));
      upper.el.style.transform = '';
      below.el.style.transform = `translateX(${-PARALLAX * 100}%)`;
      transition([
        play(upper.el, [{ transform: `translateX(${gesture.dx}px)` }, { transform: 'translateX(0)' }], duration),
        play(below.el, [{ transform: `translateX(${-PARALLAX * (width - gesture.dx)}px)` }, { transform: `translateX(${-PARALLAX * 100}%)` }], duration),
      ], () => {
        upper.el.classList.remove('raised');
        below.el.hidden = true;
        below.el.style.transform = '';
      });
    };
    container.addEventListener('touchend', end);
    container.addEventListener('touchcancel', end);
  }

  function start(hash) {
    const route = parseHash(hash);
    if (route.root) {
      showTab(route.tab);
    } else {
      showTab(route.name === 'kraj' ? 'atlas' : 'kawy');
      push(route, { animate: false });
    }
    window.addEventListener('hashchange', () => {
      if (location.hash !== top()?.route.hash) go(location.hash);
    });
    enableSwipe();
  }

  return {
    start,
    go,
    back: () => back(),
    popToRoot: () => popToRoot(),
    selectTab,
    get tab() {
      return current;
    },
    /** Calls fn for every live screen in every tab. */
    forEachScreen(fn) {
      for (const tab of TABS) views[tab].stack.forEach(fn);
    },
  };
}
