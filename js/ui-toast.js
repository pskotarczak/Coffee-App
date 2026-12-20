// "Nie udało się pobrać nowych danych" · "Spróbuj ponownie": a short message
// above the tab bar when the newest data can't be downloaded and the saved
// coffees stay on screen. Also decides when that message is worth showing.

export const TOAST_MS = 7000;

/**
 * refresh({ manual }) downloads the sheet again (manual: the user asked, so
 * even within 30 seconds of the last download). onFail(state) is called when
 * the newest data couldn't be downloaded but saved coffees are shown: after a
 * refresh the user asked for, or the first failure after a working download.
 * Repeated automatic tries while offline stay quiet: the status line already
 * says "Offline".
 */
export function createRefresher({ store, onFail }) {
  return function refresh({ manual = false } = {}) {
    const hadError = Boolean(store.state.error);
    return store.refresh({ force: manual }).then((state) => {
      if (state.error && state.data && (manual || !hadError)) onFail(state);
      return state;
    });
  };
}

/** A toast inside host: show({ text, action, onAction }) and hide(). It hides itself after a few seconds. */
export function createToast(host) {
  const el = document.createElement('div');
  el.className = 'toast glass';
  el.innerHTML = '<p class="toast-text"></p><button type="button" class="toast-action"></button>';
  // Screen readers hear the message from here (the toast itself is hidden in between).
  const live = document.createElement('p');
  live.className = 'sr-only';
  live.setAttribute('role', 'status');
  host.append(el, live);
  const text = el.querySelector('.toast-text');
  const button = el.querySelector('.toast-action');
  let timer = 0;
  let onAction = null;

  function hide() {
    clearTimeout(timer);
    el.classList.remove('show');
    live.textContent = '';
    onAction = null;
  }

  function show(message) {
    clearTimeout(timer);
    text.textContent = message.text;
    button.textContent = message.action;
    onAction = message.onAction;
    el.classList.add('show');
    live.textContent = message.text;
    timer = setTimeout(hide, TOAST_MS);
  }

  button.addEventListener('click', () => {
    const run = onAction;
    hide();
    run?.();
  });

  return {
    el,
    show,
    hide,
    get shown() {
      return el.classList.contains('show');
    },
  };
}
