// The link to the sheet published as CSV: the first-launch screen, and the
// same form in Ustawienia ("Zmień link do arkusza"). A link is checked,
// test-downloaded, and only then saved on this device; until then the app
// keeps the coffees it already has.

import { DataError, describeError, isValidLink } from './data.js';
import { tidy } from './text.js';
import { icon } from './ui.js';

const HELP_STEPS = [
  'Otwórz arkusz w Arkuszach Google na komputerze.',
  'Wybierz <b>Plik → Udostępnij → Opublikuj w internecie</b>.',
  'Na karcie <i>Link</i> wybierz arkusz <b>Kawy</b> i format <b>Wartości rozdzielone przecinkami (.csv)</b>.',
  'Kliknij <b>Opublikuj</b> i potwierdź.',
  'W sekcji <i>Opublikowana treść i ustawienia</i> zostaw włączone <b>„Automatycznie publikuj ponownie po wprowadzeniu zmian”</b>.',
  'Skopiuj link. Wygląda tak: <code>https://docs.google.com/spreadsheets/d/e/2PACX-…/pub?gid=…&amp;single=true&amp;output=csv</code>',
];

/**
 * The link field with "Wklej", the "Zapisz i pobierz" button and the steps to
 * get the link. id: a prefix for the element ids. onDone() runs once the link
 * works and the coffees are saved.
 */
export function createLinkForm({ store, id, onDone }) {
  const el = document.createElement('div');
  el.className = 'link-form';
  el.innerHTML = `
      <form novalidate>
        <label class="field-label" for="${id}-link">Link do arkusza</label>
        <div class="field">
          <input id="${id}-link" name="link" type="url" inputmode="url" autocomplete="off" autocapitalize="off"
            autocorrect="off" spellcheck="false" enterkeyhint="go" placeholder="https://docs.google.com/…" aria-describedby="${id}-error">
          <button type="button" class="btn btn-secondary" data-ref="paste">${icon('paste', 18, 2)}Wklej</button>
        </div>
        <p class="form-error" id="${id}-error" data-ref="error" role="alert" hidden></p>
        <button type="submit" class="btn btn-primary" data-ref="save">Zapisz i pobierz</button>
      </form>
      <details class="help">
        <summary>${icon('chevron', 16, 2.6)}Jak zdobyć link?</summary>
        <ol>${HELP_STEPS.map((step) => `<li>${step}</li>`).join('')}</ol>
      </details>`;
  const $ = (name) => el.querySelector(`[data-ref="${name}"]`);
  const form = el.querySelector('form');
  const input = el.querySelector('input');
  const paste = $('paste');
  const error = $('error');
  const save = $('save');
  let busy = false;

  const showError = (text) => {
    error.textContent = text;
    error.hidden = !text;
    input.setAttribute('aria-invalid', text ? 'true' : 'false');
  };

  if (!navigator.clipboard?.readText) paste.hidden = true;
  paste.addEventListener('click', async () => {
    try {
      const text = tidy(await navigator.clipboard.readText());
      if (!text) {
        showError('Schowek jest pusty. Skopiuj link i spróbuj ponownie.');
        return;
      }
      input.value = text;
      showError('');
    } catch {
      showError('Nie udało się odczytać schowka. Przytrzymaj palec w polu i wybierz „Wklej”.');
      input.focus();
    }
  });

  input.addEventListener('input', () => showError(''));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    const link = tidy(input.value);
    if (!link) {
      showError('Wklej link do arkusza.');
      input.focus();
      return;
    }
    if (!isValidLink(link)) {
      showError(describeError(new DataError('invalid-link')));
      input.focus();
      return;
    }
    busy = true;
    save.disabled = true;
    save.innerHTML = '<span class="spinner spinner-inline" aria-hidden="true"></span>Pobieram…';
    showError('');
    try {
      await store.connect(link);
      input.blur();
      onDone();
    } catch (err) {
      showError(describeError(err));
    } finally {
      busy = false;
      save.disabled = false;
      save.textContent = 'Zapisz i pobierz';
    }
  });

  return { el, input };
}

/** First launch: onDone() runs after the link works and the coffees are saved. */
export function createSetupScreen({ store, onDone }) {
  const el = document.createElement('main');
  el.className = 'setup';
  el.innerHTML = `
    <div class="setup-inner">
      <h1 class="large-title">Coffee-App</h1>
      <p class="setup-lead">Aby zobaczyć kawy, wklej link do arkusza opublikowanego jako CSV.</p>
    </div>`;
  el.firstElementChild.append(createLinkForm({ store, id: 'setup', onDone }).el);
  return { el };
}
