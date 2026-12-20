// Starts the app: the setup screen on first launch, otherwise the tabs.
// Keeps the data fresh: downloads on launch, whenever the app comes back to
// the front (at most once every 30 seconds) and when the connection returns.
// On the published site, sw.js keeps the app's files for offline use.

import { createStore, deviceStorage } from './data.js';
import { createFilterState, emptyFilters } from './filters.js';
import { createRouter } from './router.js';
import { searchBarHTML, tabBarHTML } from './ui.js';
import { createAtlasScreen } from './ui-atlas.js';
import { createCoffeeScreen } from './ui-kawa.js';
import { createKawyScreen } from './ui-kawy.js';
import { createCountryScreen } from './ui-kraj.js';
import { openSettingsSheet } from './ui-settings.js';
import { createSearchScreen } from './ui-szukaj.js';
import { createSetupScreen } from './ui-setup.js';
import { createRefresher, createToast } from './ui-toast.js';

const STATUS_EVERY_MS = 30 * 1000; // "Zaktualizowano …" is rewritten this often
// Set this to "1" in the browser to try the offline copy on the Mac's preview server.
const SW_ON_PREVIEW = 'coffee-app:sw-on-preview';

const root = document.getElementById('app');
const store = createStore();
const filters = createFilterState();

/**
 * While typing, the app is fitted into the part of the screen above the
 * keyboard, so the search field sits right on top of it (iOS keeps the page
 * full height and slides the visible part instead).
 */
function followKeyboard() {
  const view = window.visualViewport;
  if (!view) return;
  let frame = 0;
  const update = () => {
    frame = 0;
    const typing = document.activeElement?.matches?.('input:not([type="range"]), textarea');
    const hidden = document.documentElement.clientHeight - view.height; // covered by the keyboard
    const open = Boolean(typing) && view.scale < 1.05 && hidden > 120;
    root.classList.toggle('keyboard', open);
    root.style.top = open ? `${Math.round(view.offsetTop)}px` : '';
    root.style.height = open ? `${Math.round(view.height)}px` : '';
    root.style.bottom = open ? 'auto' : '';
  };
  const later = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };
  view.addEventListener('resize', later);
  view.addEventListener('scroll', later);
  document.addEventListener('focusin', later);
  document.addEventListener('focusout', () => setTimeout(later, 60));
}

/**
 * The service worker (sw.js) keeps the app's own files on the phone, so the app
 * opens without internet. A new version is looked for on every launch and every
 * return to the app; once it has been downloaded, the app reloads itself once.
 * Not on the Mac's preview server, where every reload must show the newest files.
 */
function keepForOffline() {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  const preview = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  if (preview && deviceStorage.get(SW_ON_PREVIEW) !== '1') return;
  const updating = Boolean(sw.controller); // an older version runs this page: a new one means a reload
  let reloading = false;
  sw.addEventListener('controllerchange', () => {
    if (!updating || reloading) return;
    reloading = true;
    location.reload();
  });
  sw.register('sw.js', { updateViaCache: 'none' }).then((registration) => {
    const check = () => registration.update().catch(() => {}); // offline: next time
    if (updating) check();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check();
    });
  }).catch((err) => console.warn('[Coffee-App] No offline copy:', err));
}

function startTabs() {
  root.innerHTML = `<div class="stage"><div class="screens"></div>${tabBarHTML()}${searchBarHTML()}</div>`;
  const toast = createToast(root.querySelector('.stage'));
  const refresh = createRefresher({
    store,
    onFail() {
      if (document.querySelector('.overlay')) return; // Ustawienia says it itself; other sheets: the status line does
      toast.show({ text: 'Nie udało się pobrać nowych danych', action: 'Spróbuj ponownie', onAction: () => refresh({ manual: true }) });
    },
  });
  const tabLinks = [...root.querySelectorAll('[data-tab]')];
  const field = {
    form: root.querySelector('.search-field'),
    input: root.querySelector('.search-field input'),
    clear: root.querySelector('.search-clear'),
  };
  let mainTab = 'kawy'; // where the round cup button returns to

  // below: the screen this one is opened from (for the back button's spoken label).
  function createScreen(route, { below }) {
    switch (route.name) {
      case 'kawa': return createCoffeeScreen({ store }, route.id, { fromSearch: below?.name === 'szukaj' });
      case 'kraj': return createCountryScreen({ store }, route.id, { fromAtlas: below?.name === 'atlas' });
      case 'atlas': return createAtlasScreen({ store, refresh: () => refresh({ manual: true }) });
      case 'szukaj': return createSearchScreen({ store, field });
      default: return createKawyScreen({ store, filters, refresh: () => refresh({ manual: true }) });
    }
  }

  const router = createRouter({
    container: root.querySelector('.screens'),
    create: createScreen,
    onTabChange(tab) {
      for (const link of tabLinks) {
        if (link.dataset.tab === tab) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      }
      // On the Szukaj tab the tab bar becomes one round button and the search field appears.
      root.classList.toggle('searching', tab === 'szukaj');
      if (tab !== 'szukaj') {
        mainTab = tab;
        field.input.blur();
      }
    },
  });

  // Typing always happens on the results: from a coffee page opened from them, go back first.
  const backToResults = () => {
    if (router.tab === 'szukaj') router.popToRoot();
  };
  field.input.addEventListener('focus', backToResults);
  field.input.addEventListener('pointerdown', backToResults);

  root.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#/"]');
    if (link) {
      event.preventDefault();
      if (link.dataset.tab) router.selectTab(link.dataset.tab);
      else router.go(link.getAttribute('href'));
      if (link.dataset.tab === 'szukaj') {
        backToResults();
        // Straight into typing; on iPhone the keyboard only comes up when this happens inside the tap.
        field.input.focus({ preventScroll: true });
      }
      return;
    }
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'back') router.back();
    if (action === 'retry') refresh({ manual: true });
    if (action === 'settings' && !document.querySelector('.overlay')) {
      openSettingsSheet({ store, refresh: () => refresh({ manual: true }), opener: button });
    }
    if (action === 'clear-filters') filters.set(emptyFilters());
    if (action === 'close-search') router.selectTab(mainTab);
  });

  field.form.addEventListener('submit', (event) => event.preventDefault());

  store.subscribe((state) => {
    router.forEachScreen((screen) => screen.update?.(state));
    if (!state.error && toast.shown) toast.hide(); // the data came through after all
  });
  const tick = () => router.forEachScreen((screen) => screen.tick?.());
  setInterval(tick, STATUS_EVERY_MS);
  window.addEventListener('resize', () => router.forEachScreen((screen) => screen.onResize?.()));

  // Fresh data whenever the app is opened, comes back to the front, or gets its connection back.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    tick();
    refresh();
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) refresh();
  });
  window.addEventListener('online', () => refresh());

  router.start(location.hash);
  refresh();
}

followKeyboard();
keepForOffline();
if (store.state.link) {
  startTabs();
} else {
  const setup = createSetupScreen({ store, onDone: startTabs });
  root.replaceChildren(setup.el);
}
