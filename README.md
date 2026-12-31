# Coffee-App

A small iPhone app for a coffee journal kept in a Google Sheet. It shows the coffees as a list (**Kawy**), by country (**Atlas**), with search and filters. The app only shows coffees: you add and change them in the sheet. All text inside the app is in Polish.

**Address:** https://pskotarczak.github.io/Coffee-App/

## How it works

- **The data lives in a Google Sheet**, published to the web as a CSV file (a plain table of text that apps can read).
- **The app downloads the sheet fresh** every time it is opened or comes back to the screen. It also downloads it when the phone gets its connection back, and when you pull down on **Kawy** or **Atlas**. It saves a copy on the phone, so without internet it shows the last saved copy.
- **Google publishes changes with a delay.** After you change the sheet, it can take a few minutes before the app can see the change.
- **The sheet link is not in this project.** This project's files are public on GitHub, so anyone could read a link written here. Instead, the link is pasted once into the app on each phone, and it stays only on that phone.
- **The app works offline.** It keeps its own files on the phone too (that is the job of `sw.js`, the "service worker"), so it opens without internet.
- **Nothing is sent anywhere.** The app has no accounts, no ads and no tracking, and it never changes the sheet. It talks to only two places: this site (for its own files) and Google (for the sheet).

## Filling in the sheet

The app finds the columns by the names in the sheet's first row, so their order doesn't matter, and you can add other columns. If you rename a column, the app stops showing what's in it. Only `Nazwa kawy` must be there.

| Column | What to write |
|---|---|
| `Nazwa kawy` | The coffee's name. Rows without a name are skipped. |
| `Kraj` | A country in Polish or English (`Etiopia` or `Ethiopia`). For a blend, several countries separated by commas: `Brazylia, Etiopia`. A country the app doesn't know is still shown, under **Inne** in Atlas. |
| `Wysokość (m n.p.m.)` | `1 600`, `1600 m`, or a range: `1300–1500`. |
| `Palenie` | `Jasne`, `Średnie` or `Ciemne`. |
| `Przemek`, `Dominika` | `Smakuje`, `Średnio` or `Nie smakuje` (emoji are fine). Leave empty if not rated yet. |
| `Notatki` | Tasting notes separated by commas: `czekolada, wiśnia`. |
| `Obróbka` | The processing, such as `Washed` or `Natural`. Write each kind the same way every time: the **Obróbka** button under the **Kawy** title lists the kinds, **Sortuj → Obróbka A–Z** makes one group per word (capital letters don't matter), and coffees with an empty cell go under **Nieznana obróbka**. |
| `Data` | `21/02/2026`, `21.02.2026` or `2026-02-21`. |
| `Cena (zł)` | A number such as `65` (shown as "65,00 zł"), or any text, shown as written. |
| `Lp.` | A number. Higher numbers count as added later (for the sort order "Ostatnio dodane"). |
| `Palarnia / Producent`, `Region`, `Rodzaj`, `Odmiana`, `Metoda parzenia`, `Miejsce zakupu` | Any text, shown as written. |

## Change the sheet link

You need this when you publish a different sheet, or when the link stopped working.

1. **Get the link** in Google Sheets on a computer: **File → Share → Publish to web**. On the **Link** tab, choose the **Kawy** sheet and **Comma-separated values (.csv)**, click **Publish** and confirm. Under **Published content and settings**, keep **Automatically republish when changes are made** ticked. Copy the link. It looks like `https://docs.google.com/spreadsheets/d/e/2PACX-…/pub?gid=…&single=true&output=csv`. (The app's own setup screen lists the same steps in Polish.)
2. **Get it onto the phone.** If the Mac and the iPhone use the same Apple Account, copying on the Mac is enough: you can paste on the iPhone for about two minutes. Otherwise, send the link to yourself in **Messages** or **Notes** and copy it there.
3. **In the app,** tap the small line **Zaktualizowano …** under the big **Kawy** title. **Ustawienia** opens. Tap **Zmień link do arkusza**, then **Wklej** (tap **Allow Paste** if iOS asks), then **Zapisz i pobierz**.

The coffees already on the phone stay until the new link works. Each phone keeps its own link, so do this on every phone.

## Install on a new iPhone

1. Get the sheet link onto the phone (step 2 above).
2. Open **Safari** (not Chrome) and go to **pskotarczak.github.io/Coffee-App**.
3. Tap **Share** (the square with an arrow pointing up; behind the **⋯** button if you don't see it), then **Add to Home Screen**. Keep **Open as Web App** switched on, check that the name says **Coffee-App**, and tap **Add**.
4. Open **Coffee-App from the Home Screen**, not from Safari. On the setup screen, tap **Wklej**, then **Zapisz i pobierz**. You should see **Kawy** with the number of coffees and countries.

## Troubleshooting

### The app shows old data

Look at the small line under the big **Kawy** title:

- **Zaktualizowano przed chwilą** (or a time): the app has the newest version that Google has published. Google needs a few minutes after a change in the sheet. Wait a moment, then pull down on the list.
- **Offline · dane z …**: see the next section.

In the sheet, also check that **File → Share → Publish to web** still has **Automatically republish when changes are made** ticked.

### "Offline · dane z …" under Kawy

The app couldn't download the sheet just now, so it shows the copy saved on the phone at the time given. Usually the phone has no internet, and the app tries again by itself when the connection comes back. Tap the line to open **Ustawienia**: the note at the bottom says why the download failed, and **Odśwież teraz** tries again.

### The link stopped working

**Ustawienia** then says, for example, **Pod tym linkiem nie ma opublikowanego arkusza** (there is no published sheet at this link). Publish the sheet again (step 1 of "Change the sheet link"). If the link has changed, paste the new one on each phone. The saved coffees stay on the phone in the meantime.

Other messages you may see:

- **W arkuszu brakuje kolumny „Nazwa kawy”**: the sheet's first row must keep the column name `Nazwa kawy`.
- **Ten link nie prowadzi do pliku CSV**: when publishing, choose the **.csv** format, not **Web page**.
- **Arkusz nie odpowiedział w ciągu 10 sekund**: Google or the connection is slow. Try again later.

### The app looks wrong after an update

Close it completely and open it again. To close it, open the app switcher (swipe up from the bottom edge and pause; on an iPhone with a Home button, press the button twice) and flick the Coffee-App card up. A new version sometimes needs a second launch. The number at the bottom of **Ustawienia** shows which version the phone has.

### Start over on a phone

1. Touch and hold the **Coffee-App** icon until a menu appears, tap **Delete Bookmark** (some iOS versions say **Remove App**), and confirm. This also deletes the saved link and coffees on that phone. The sheet itself is not touched.
2. Install it again (see "Install on a new iPhone") and paste the link again.

## Changing the app itself

New coffees never need any of this: they come live from the sheet.

### What's in this folder

| File | What it is |
|---|---|
| `index.html` | The page that starts the app, with its safety rules (see "Safety rules" below) |
| `css/app.css` | The look: colours, text sizes, light and dark mode |
| `js/app.js` | Starts the app and connects the screens |
| `js/data.js`, `js/csv.js` | Download the sheet and read it |
| `js/ui-*.js` | The screens: `ui-kawy` (list), `ui-kawa` (one coffee), `ui-atlas`, `ui-kraj` (one country), `ui-szukaj` (search), `ui-filtry`, `ui-settings` (Ustawienia), `ui-setup` (first launch) |
| `js/countries.js` | Country names, continents and two-letter codes |
| other `js/` files | Search, filters, sorting, Polish wording and dates, moving between screens |
| `sw.js` | The offline copy of the app (service worker) |
| `manifest.webmanifest`, `icons/` | The Home Screen name and icon |
| `test.html`, `js/tests.js` | The self-tests (they use made-up coffees and need no internet) |
| `.nojekyll` | Tells GitHub Pages to publish the files exactly as they are |

The original brief (`PROMPT.md`) and the design mockups (`design/`) are one folder up, on the Mac only. They are deliberately not on GitHub.

### Try changes on the Mac first

The preview helper is also one folder up, in `.claude/dev-server.py`, on the Mac only. In Terminal, go to that outer `Coffee-App` folder (the one with `PROMPT.md`) and run:

```bash
python3 .claude/dev-server.py
```

Then open http://localhost:8000/Coffee-App/ in Safari, and stop the helper with **Control-C** when you're done. In the Claude app, the preview called **coffee-app** does the same.

- **The offline copy only runs on the published site**, so the preview always shows your latest files.
- **Phone-sized view:** in Safari, tick **Settings → Advanced → Show features for web developers**. Then choose **Develop → Enter Responsive Design Mode** and pick **iPhone 13** (390 × 844) or **iPhone SE** (375 × 667). For dark mode, switch the Mac to **Dark** in **System Settings → Appearance**.
- **On an iPhone on the same Wi-Fi:** start the helper with `python3 .claude/dev-server.py 8000 --lan`. On the phone, open `http://` + the Mac's local hostname + `:8000/Coffee-App/` (the hostname is under **System Settings → General → Sharing → Local hostname**, for example `My-Mac.local`). Without `--lan`, only this Mac can open the preview. With it, any device on the Wi-Fi can, so stop it when you're done. On this address there is no **Wklej** button (iOS lets only secure `https://` pages read the clipboard), so touch and hold the link field and choose **Paste** instead.
- **Self-tests:** open http://localhost:8000/Coffee-App/test.html. The page title shows ✓ when all tests pass. Every test must pass before you publish.

### Publish a new version

1. Raise the version number by one in **both** `sw.js` and `js/version.js` (the line `const VERSION = …`). Phones only download new files when this number changes. The self-tests check that the two numbers match.
2. If you added a file that the app loads, add it to the `SHELL` list in `sw.js`. A self-test checks that the list is complete.
3. Run the self-tests (see above).
4. Save and upload. In Terminal, in this folder:

   ```bash
   git add -A
   git commit -m "What changed"
   git push
   ```

5. GitHub publishes the new version in about a minute (you can watch this in the project's **Actions** tab). Each phone switches to it the next time the app is opened, sometimes only at the second launch. Check the number at the bottom of **Ustawienia**.

### How uploading works

- This Mac uploads with a **deploy key**: a key that can change only this project, not the rest of the GitHub account. The key is in `~/.ssh/coffee-app-deploy`. GitHub's own identity is pinned in `~/.ssh/coffee-app-known-hosts`, so uploads can't be sent to an impostor. This folder's git settings use both (`git config core.sshCommand` shows how), so `git push` asks for no password.
- Saved versions carry GitHub's private "noreply" address instead of a real email (`git config user.email`).
- **New Mac, or the key is lost:** on GitHub, open the project, then **Settings → Deploy keys**, and delete **Coffee-App Mac**. Then make a new key on the new Mac and add it there with **Allow write access** ticked.

### Safety rules

- **Content Security Policy.** The first lines of `index.html` tell the browser to run only this site's own files and to download data only from `docs.google.com` (Google hands the CSV over from `googleusercontent.com`). Everything else is blocked: other websites, inline code and inline styles. If you ever add something from another address (a font, a picture, another data source), add that address to this line, and to the matching self-test in `js/tests.js` (group **Safety**). Otherwise the browser blocks it.
- **Sheet text is always shown as plain text.** Every value from the sheet goes through `esc()` in `js/ui.js` before it is shown, so a cell can't run code. The **Safety** self-tests feed booby-trapped cells to every screen to check this.
- **No inline styles or code.** Styles go in `css/app.css`. Positions calculated in code are set with `element.style`, never with `style="…"` in HTML.
- **Only Google links are used.** The saved link is checked again every time the app starts, and only links that start with `https://docs.google.com/` and contain `output=csv` are used.
- **Never write the sheet link into any file here.** This project is public.

### The icon

`icons/icon.svg` is the drawing: a cream coffee bean on terracotta. The PNG files are made from it with macOS's own Quick Look tool. In Terminal, in this folder:

```bash
out=$(mktemp -d)
for spec in 512:icon-512.png 192:icon-192.png 180:apple-touch-icon.png; do
  qlmanage -t -s "${spec%%:*}" -o "$out" icons/icon.svg && mv "$out/icon.svg.png" "icons/${spec#*:}"
done
```

Then publish a new version. A phone keeps the old icon until the app is removed from the Home Screen and added again.
