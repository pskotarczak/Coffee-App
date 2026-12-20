// The Ustawienia sheet, opened by tapping the status line under "Kawy" or
// "Atlas": the time of the last update, "Odśwież teraz", a new link to the
// sheet (the cached coffees stay until the new link works), and the version.

import { describeError } from './data.js';
import { formatWhen } from './format.js';
import { icon } from './ui.js';
import { createLinkForm } from './ui-setup.js';
import { openPageSheet } from './ui-sheet.js';
import { VERSION } from './version.js';

const AUTO_NOTE = 'Aplikacja pobiera kawy z arkusza przy każdym otwarciu.';

/** Why the last download failed. */
export function failureNote(error) {
  return `Nie udało się pobrać nowych danych. ${describeError(error)}`;
}

/** refresh(): downloads the sheet now. Resolves when the sheet has closed ('link' after a new link). */
export function openSettingsSheet({ store, refresh, opener }) {
  const ctl = openPageSheet({
    labelledBy: 'ustawienia-title',
    opener,
    onClose(value) {
      unsubscribe();
      return value;
    },
    onPage(name, forward) {
      const focus = forward ? ctl.overlay.querySelector('#ustawienia-link-title') : openLink;
      focus?.focus({ preventScroll: true });
    },
    html: `
        <div class="fpages">
          <div class="fpage" data-page="main">
            <div class="fhead">
              <button type="button" class="fbtn fbtn-plain" data-close aria-label="Zamknij">${icon('cross', 18, 2.4)}</button>
              <h1 class="ftitle" id="ustawienia-title">Ustawienia</h1>
              <span class="fbtn" aria-hidden="true"></span>
            </div>
            <div class="fbody">
              <section class="fsec" aria-labelledby="ustawienia-dane">
                <div class="fsec-head"><h2 class="fsec-title" id="ustawienia-dane">Dane z arkusza</h2></div>
                <div class="slist">
                  <div class="srow"><span class="srow-label">Ostatnia aktualizacja</span><span class="srow-value" data-ref="time"></span></div>
                  <button type="button" class="srow srow-action" data-ref="refresh"></button>
                  <button type="button" class="srow" data-ref="open-link"><span class="srow-label">Zmień link do arkusza</span>${icon('chevron', 14, 2.6)}</button>
                </div>
                <p class="fsec-foot" data-ref="note" role="status"></p>
              </section>
              <p class="about">Coffee-App · wersja ${VERSION}</p>
            </div>
          </div>
          <div class="fpage" data-page="link" hidden>
            <div class="fhead">
              <button type="button" class="fbtn fbtn-plain" data-back aria-label="Wróć do ustawień">${icon('back', 18, 2.4)}</button>
              <h2 class="ftitle" id="ustawienia-link-title" tabindex="-1">Zmień link</h2>
              <span class="fbtn" aria-hidden="true"></span>
            </div>
            <div class="fbody" data-ref="link">
              <p class="setup-lead">Wklej nowy link do arkusza opublikowanego jako CSV. Dotychczasowe kawy zostają w aplikacji, dopóki nowy link nie zadziała.</p>
            </div>
          </div>
        </div>`,
  });
  const $ = (name) => ctl.overlay.querySelector(`[data-ref="${name}"]`);
  const time = $('time');
  const refreshButton = $('refresh');
  const openLink = $('open-link');
  const note = $('note');
  let shown = '';

  function render(state = store.state) {
    time.textContent = state.updatedAt ? formatWhen(state.updatedAt) : '–';
    // aria-disabled rather than disabled, so the button keeps focus while the download runs.
    refreshButton.setAttribute('aria-disabled', String(state.loading));
    refreshButton.innerHTML = state.loading
      ? '<span class="spinner" aria-hidden="true"></span>Aktualizuję…'
      : 'Odśwież teraz';
    const failed = Boolean(state.error) && !state.loading;
    const text = failed ? failureNote(state.error) : AUTO_NOTE;
    if (text !== shown) note.textContent = text; // unchanged: nothing new to read out
    shown = text;
    note.classList.toggle('error', failed);
  }

  refreshButton.addEventListener('click', () => {
    if (!store.state.loading) refresh();
  });
  openLink.addEventListener('click', () => ctl.showPage('link'));
  $('link').append(createLinkForm({ store, id: 'ustawienia', onDone: () => ctl.close('link') }).el);

  const unsubscribe = store.subscribe(render);
  render();
  return ctl.done;
}
