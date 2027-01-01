# Lipishala — The School of Scripts

*Lipishala* (लिपिशाला · ലിപിശാല) means "a school where writing is taught" in Sanskrit. It is a simple, offline-friendly web app (PWA) for learning to read and write new scripts. You get spaced-repetition review, guided writing practice with stylus support, a sound matrix, everyday words, quizzes, and cross-script transliteration—with no external dependencies.

## Contents

1. [Why I Built This](#1-why-i-built-this)
2. [Languages Included](#2-languages-included)
3. [Quick Start](#3-quick-start)
4. [How Learning Works](#4-how-learning-works)
5. [Review Schedule](#5-review-schedule)
6. [Backup & Restore](#6-backup--restore)
7. [Project Structure](#7-project-structure)
8. [Adding a Language](#8-adding-a-language)
9. [Developer Tools](#9-developer-tools)
10. [Icons & Themes](#10-icons--themes)
11. [Cross-Script Transliteration](#11-cross-script-transliteration)
12. [Fonts](#12-fonts)
13. [License](#13-license)

## 1. Why I Built This

Many people today—especially in India—speak their native language well, yet cannot write it. Maybe they never had the chance to learn the script, or they grew up away from home.

I made Lipishala for anyone who never got to learn their mother tongue's script, and for anyone picking up a new language. It is built for touchscreens and styluses so you can practise writing each letter by hand, not just read it off a screen.

### Help Grow the Project

I would love to add more languages over time. I am still figuring out the best way to grow a project like this, so feel free to fork it and build on it—or reach out to me if you want to help add a new language pack.

## 2. Languages Included

Lipishala comes with three languages. You can add more without changing the core app code:

| Language  | App name | Script     | Default transliteration                                                        | Content                                                           |
| --------- | -------- | ---------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| Malayalam | Aksharam | Malayalam  | Devanagari (Hindi)                                                             | 90 letters, 256 words, 10 rules, 11 stages                        |
| Hindi     | Akshar   | Devanagari | Malayalam                                                                      | 84 letters, 256 words, 10 rules, 10 stages                        |
| English   | ABC      | Roman      | Malayalam · Devanagari; meanings in Malayalam · Hindi                          | 70 letters (small, capital, teams), 256 words, 10 rules, 8 stages |

All three packs share the same 256 everyday meanings, so every word you learn in one language has a match in the others. Learners can change which transliteration scripts appear at any time under **Settings → Transliteration scripts** (pick zero, one, or several scripts). **The Hindi and English packs are new—please have fluent speakers review their words and spellings before wide use.**

## 3. Quick Start

### Run Locally with Python

```bash
cd lipishala
python3 -m http.server 8000
```

Open `http://localhost:8000` in your browser. Offline mode and install prompts work right away on `localhost`. Opening `index.html` directly also works, just without offline support ("Local Mode").

### Install as an App (PWA)

* **Android (Chrome / Edge / Brave):** Open the site → tap the menu → **Install app** / **Add to Home screen**.
* **Android (Firefox and forks):** Open the site → tap the three-dot menu → **Install** / **Add to Home screen**.
* **Desktop (Chromium browsers):** Click the install icon in the address bar.
* **Desktop (Firefox and forks):** On Windows (Firefox 143+, or 150+ from the Microsoft Store), click the **web apps** button in the address bar to open it in its own window and pin it. On macOS and Linux, Firefox runs it in a regular tab and still works offline after loading. Some Firefox-based browsers (LibreWolf, Waterfox, Zen) may omit this button.

## 4. How Learning Works

* **Languages:** Choose the scripts you want on the first screen. Switch anytime from the top bar—each language tracks its own progress.
* **Home:** See today's session, your progress, letters you mix up, and your learning path.
* **Today's session (5–10 min):** Review due cards and up to 2 new letters → write one letter (traced if new, from memory if familiar) → take a quick 5-question look-alike check. Use **Skip step** or **End session** anytime.
* **Learning path:** Stages set by each language pack (11 Malayalam, 10 Hindi, 8 English). Each stage has **Learn**, **Trace**, and **Quiz this stage** buttons, plus links to reading rules.
* **Words & voiced pronunciation:** A word counts as readable once you have reviewed all its letters at least once. When a word or letter is spoken with voicing that differs from its spelling (like Malayalam *അതെ*, written *ate* / spoken *ade*), the app automatically shows both **Orthographic** and **Voiced** forms—plus a short one-line note—only where the difference is visible.
* **Word writing:** Every word card has a **Write** button that opens a wide, centred scribble pad with notebook guide lines (**Lines** toggle) and the same controls and input support as letter tracing. Trace the word or switch to **Write from memory** — switching back to **Trace over guide** shows the faint guide behind your strokes so you can compare. Prev/Next steps through the words currently shown in the Words list, and **← Words** returns to the vocabulary list. Word practice is saved per word, separately from letter tracing, and **Mark Practiced** flags a word as practised.
* **Landscape phones:** On small portrait screens the writing pad suggests rotating to landscape, where it expands for both letters and words so there is more room to write comfortably.
* **Look-alike drills:** Compare similar letters side by side. Pairs you confuse in quizzes show up on Home and get drilled first.
* **Write from memory:** In Trace, switch to *Write from memory* to hide the guide and write from the sound. Switch back to *Trace over guide* anytime to compare your strokes against the guide.
* **Touch & stylus support:** Scaled brush width across phone and tablet screens, iOS callout/auto-zoom guards, comfortable touch targets, low-latency canvas drawing, automatic palm rejection (plus an optional **Stylus only** toggle once a pen is detected), **Pressure**-sensitive line width, eraser-end undo, an on-screen **Erase** tool (drag over ink to erase just that area), and a brush-sized stylus hover preview (with an eraser ring in Erase mode) that hides while pressing and when the pen leaves the screen.
* **Quiz modes:** Letter → Sound, Sound → Letter, Type the Sound, Look-alike Drill, Word → Meaning, and Meaning → Word—plus signs drills and bridge-script drills when a transliteration script is enabled. Wrong choices never share the same sound, meaning, or rendered transliteration (like English *c*/*k* or Hindi *ए* for Malayalam *എ*/*ഏ*). Practise **What I've learned**, the **current stage**, or **Everything**.

## 5. Review Schedule

Each letter sits in one of five boxes. After checking the answer, pick how well you knew it:

| Button              | Meaning             | What happens                               |
| ------------------- | ------------------- | ------------------------------------------ |
| **Didn't know** (1) | Wrong or blank      | Back to Box 1; shown again in 10 minutes   |
| **Hard** (2)        | Right, but slow     | Stays in its box; shown again in 12+ hours |
| **Knew it** (3)     | Right after a pause | Moves up one box                           |
| **Easy** (4)        | Right instantly     | Moves up two boxes (up to Box 5)           |

| Box | Name     | Shown again after           |
| --- | -------- | --------------------------- |
| 1   | New      | 10 minutes                  |
| 2   | Learning | 1 day                       |
| 3   | Familiar | 3 days                      |
| 4   | Strong   | 7 days                      |
| 5   | Mastered | 14 days (30 days on *Easy*) |

Unstarted letters are not in any box. Keys: **Space** shows the answer, **1–4** rate it.

## 6. Backup & Restore

Open **Data & Settings** (gear icon in the top bar) to save a `.json` backup of your review progress, letter and word writing practice, look-alike mix-ups, quiz stats, and preferences for the current language.

When importing, choose **Merge** (keeps your stronger progress for each letter and word) or **Replace**. Backups only restore into the language they came from, and every value is checked on load so a broken file cannot crash the app.

Global display preferences shared across all languages are stored in `localStorage`:
* `lipishala-languages` — chosen languages in the top-bar menu
* `lipishala-theme` — light or dark theme choice (removed when set to *System*)
* `lipishala-icon-theme` — light or dark app icon override (removed when set to *Match theme*)
* `lipishala-translit-scripts` — selected cross-script transliteration pack IDs

## 7. Project Structure

```text
lipishala/
├── index.html                 # Page layout only; no language text
├── manifest-dark.webmanifest  # Install settings (dark icon)
├── manifest-light.webmanifest # Install settings (light icon)
├── sw.js                      # Offline caching (core on install, packs & scripts on demand)
├── README.md
├── icons/                     # App icons (favicon, PWA, maskable)
│   ├── dark/                  #   dark variant (icon.svg, 192, 512, maskable)
│   └── light/                 #   light variant (icon.svg, 192, 512, maskable)
├── tools/                     # Dev scripts for fonts, guides, and transliteration
│   ├── subset_font.py         #   trims a font to one script (WOFF2)
│   ├── make_glyphs.py         #   builds glyphs.js from a font
│   ├── init_tokens.mjs        #   drafts missing `p` phoneme tokens for a pack
│   ├── check_translit.mjs     #   validates tokens, round-trips & quiz collisions
│   ├── translit-studio.mjs    #   local review & editing server (dev only)
│   ├── translit-studio.html   #   Translit Studio UI (dev only)
│   └── translit-review.json   #   saved review confirmations for Translit Studio
├── core/                      # Shared app code (no need to edit for new languages)
│   ├── phonemes.js            #   canonical ASCII phoneme list & default fallbacks
│   ├── translit.js            #   encode-only cross-script engine (abugida, alphabet)
│   ├── loader.js              #   picks the language, loads pack & script.js files, starts app.js
│   ├── scribble-pad.js        #   reusable scribble pad engine (rendering, lines, input)
│   ├── app.js                 #   all app logic
│   └── styles.css             #   all styles
├── fonts/                     # Shared bundled fonts (one file per script/weight)
│   ├── fonts.css              #   declares "Studio Malayalam", "Studio Devanagari", "Studio Latin"
│   ├── hind-kochi-malayalam-400/600.woff2, hind-devanagari-400/600.woff2, hind-latin-400/600.woff2
│   └── OFL.txt                #   font licence
└── languages/
    ├── index.js               # List of all language packs (first = default)
    ├── _template/             # Starter template for new languages
    ├── malayalam/             # Malayalam pack
    ├── hindi/                 # Hindi pack
    └── english/               # English pack
        ├── language.js        #   names, categories, matrix, transliteration rules
        ├── content.js         #   letters, words (`p` / optional `pv`), rules, look-alikes, path
        ├── script.js          #   tiny phoneme -> script table (used for transliteration)
        ├── glyphs.js          #   tracing-guide sizing/position (optional)
        └── fonts.css          #   shared fonts used by this pack (optional)
```

* **Core vs. packs:** `core/` holds shared logic that works for any script. Everything language-specific lives inside `languages/<id>/`.
* **Choosing languages:** First-time users pick scripts on the selection page (saved as `lipishala-languages`). You can change them later via **Add or change languages** (`index.html?choose`). Removing a language only hides it—progress stays saved.
* **Start-up:** `index.html` loads `languages/index.js`, `core/phonemes.js`, `core/translit.js`, and `core/loader.js`. The loader picks the language (`?lang=<id>`, last used, or first chosen), loads its styles/scripts plus only the tiny `script.js` files needed for transliteration, then starts `core/app.js`.
* **Progress keys:** Saved per language as `script-studio:<id>:progress` with backups named `<id>-progress-<date>.json`.
* **Older builds:** Upgrade hooks for older single-language versions live in the pack itself (`legacyProgress` and `legacyCaches`), not in `core/`. Malayalam uses both to keep earlier progress intact.

## 8. Adding a Language

Adding a new language requires **no changes** to `core/` or to any existing language pack's `content.js`:

1. Copy `languages/_template/` to `languages/<id>/` (e.g. `languages/tamil/`) and set `id: '<id>'` in `language.js` and `script.js`.
2. Fill in `script.js` so every other pack can transliterate into your new script (and vice versa). Pick `type: 'abugida'` or `type: 'alphabet'`, set `dir: 'ltr'` or `'rtl'`, and list only language-specific exceptions in `approx` (common fallbacks come from `core/phonemes.js`). If the script uses a brand-new family (such as an abjad, Hangul, or Japanese syllabary), add one reusable encoder function to `ENCODERS` in `core/translit.js`.
3. Fill in `content.js` (letters, at least 4 words, word categories; rules, look-alikes, and path are optional) and `language.js` (names, categories, matrix layout). Add `p` phoneme tokens to every letter and word—you can bootstrap drafts with `node tools/init_tokens.mjs <id> --write`.
4. Optionally add a font and `glyphs.js` (see [Developer Tools](#9-developer-tools)). Without them, the app uses system fonts and centred guides.
5. Register the pack in `languages/index.js`, including `translit: 'script.js'` and `translitFonts` (its own font files) so offline caching works when someone uses it only for transliteration.
6. Add card details (`appName`, `accent`, `sample`, `shownWith`, `summary`) for the selection page and top menu.
7. Run `node tools/check_translit.mjs` to check for missing/unknown tokens, round-trip mismatches, and quiz collisions.
8. Open `index.html?lang=<id>` and check the browser console for any missing letters or spelling mismatches.
9. Bump `SCRIPT_STUDIO_VERSION` in `languages/index.js` so returning users get the update.

Unused features hide automatically (for example, turning off all transliteration scripts hides bridge quizzes and panels; no rules hides the Reading Rules tab).

## 9. Developer Tools

### Transliteration Scripts (Node.js)

No extra packages are needed—just Node.js:

* **Draft missing `p` phoneme tokens** for a new pack (existing `p` values are never overwritten):

  ```bash
  node tools/init_tokens.mjs tamil           # preview drafts
  node tools/init_tokens.mjs tamil --write   # insert missing p fields
  ```

* **Validate all packs** (token names, voiced `pv` validation, own-script round-trip, and quiz collisions):

  ```bash
  node tools/check_translit.mjs
  node tools/check_translit.mjs --verbose    # show every mismatch
  ```

* **Visual review & editing studio** (local-only, zero dependencies, never bundled into the live app):

  ```bash
  node tools/translit-studio.mjs             # default port 4173 on 127.0.0.1
  node tools/translit-studio.mjs --port 4200
  ```

  Lets you inspect and edit `p`, optional voiced `pv` tokens, and `overrides`, confirm reviewed entries (`tools/translit-review.json`), preview `script.js` changes across all packs ("Blast Radius"), and inspect surgical diffs before saving.

### Fonts & Tracing Guides (Python)

Scripts in `tools/` run on your computer to build fonts and tracing guides (`pip install fonttools brotli playwright` and `python3 -m playwright install chromium`):

* **Trim a font** to one script and declare it in `fonts/fonts.css` (keep `fonts/OFL.txt`):

  ```bash
  python3 tools/subset_font.py Hind-Regular.ttf fonts/hind-devanagari-400.woff2 --ranges U+0900-097F U+1CD0-1CFF U+A8E0-A8FF
  ```

* **Generate tracing guides** (`glyphs.js`) from the regular-weight font:

  ```bash
  python3 tools/make_glyphs.py languages/hindi --font Hind-Regular.ttf
  ```

After any change to bundled assets or packs, bump `SCRIPT_STUDIO_VERSION` in `languages/index.js`.

## 10. Icons & Themes

Light and dark icon sets live in `icons/light/` and `icons/dark/` and are referenced in `index.html`, `sw.js` (`CORE_ASSETS`), and the root manifests (`manifest-light.webmanifest` / `manifest-dark.webmanifest`).

* The header logo, language-picker logo, favicon, Apple touch icon, and PWA manifest all follow the active light/dark theme by default.
* Both the language-picker page (`?choose`) and the main app header include a quick light/dark toggle button.
* Under **Settings → App Icon**, learners can pick **Match theme**, **Light**, or **Dark** (shared across all languages).

Icon files in each folder:
* `icon.svg` — favicon (optimized 128×128 embedded PNG, `"sizes": "any"`, `"purpose": "any"`).
* `icon-192.png` — 192×192 PNG, header/picker logo, and Apple touch icon (`"purpose": "any"`).
* `icon-512.png` — 512×512 PNG (`"purpose": "any"`).
* `icon-maskable-512.png` — 512×512 safe-zone icon for Android adaptive shapes (`"purpose": "maskable"`).

To swap icons: replace the files in `icons/light/` and `icons/dark/`, update paths in the manifests, `index.html`, and `sw.js` if you rename anything, and bump `SCRIPT_STUDIO_VERSION` in `languages/index.js`.

## 11. Cross-Script Transliteration

Lipishala lets learners show any letter or word in **zero, one, or multiple** scripts from the installed language packs, plus a separate **Roman** toggle in the Words tab.

### How It Works

Instead of converting between every pair of languages directly (or guessing pronunciations from Roman text at runtime), every letter and word stores a short, explicit **ASCII sound code (`p`)**:

```text
Pack entry (`p` token string, e.g. "k aa p i")
   │
   ▼
core/translit.js (encode-only: abugida or alphabet composer)
   │  reads tiny languages/<target>/script.js (~1–2 KB)
   ▼
Rendered output in each chosen script (joined by " · ")
```

* **Fast & offline:** No AI or runtime parsing is needed—just simple table lookups with memoization.
* **Lightweight:** Choosing another script for transliteration loads only its tiny `script.js` file (never its full `content.js` or `glyphs.js`). The service worker caches it for offline use—and skips downloading Latin fonts if `english/script.js` is only loaded for voiced Roman display.
* **Auto-excludes the current language:** If you select Malayalam and Hindi globally, studying Malayalam shows only Hindi; studying Hindi shows only Malayalam; studying English shows both.
* **Graceful wrapping:** Each script output gets its own `dir` (`ltr`/`rtl`) and `font-family` so mixed scripts stay readable and wrap cleanly on narrow phone screens.
* **Translations stay separate:** `word.meaning` (what a word means) and `ipa` (human pronunciation hint) are never used as the transliteration pivot.

### Sound Code Rules (`p` Tokens)

Tokens in `p` are pure ASCII, separated by spaces. The complete list (with plain-English examples and default fallback chains) lives in `core/phonemes.js`:

1. **Double a vowel for length:** `a aa i ii u uu e ee o oo` (diphthongs: `ai au`)
2. **Uppercase for retroflex:** `T Th D Dh N L S` vs. plain `t th d dh n l s`
3. **Add `h` for aspiration:** `kh gh ch jh Th Dh th dh ph bh`
4. **Add `.` for dotted/special sounds:** `D.` (ड़), `Dh.` (ढ़), `th.` (*think*), `dh.` (*this*), `r.` (ऋ/ഋ), `rr.` (ॠ/ൠ), `l.` (ऌ/ഌ), `kh.` (ख़), `gh.` (ग़)
5. **Add `x` for reduced / half vowel:** `ax` (unstressed schwa *a* in *about*), `ix` (weakened *i*), `ux` (Malayalam *samvruthokaram* half-*u*: `്` / `ŭ` / `ु̆`), `ex` (reduced *e*), `ox` (reduced *o*)
6. **Special signs & boundaries:** `M` (anusvara), `~` (chandrabindu), `H` (visarga), `_` (explicit virama), `^` (explicit bare consonant/chillu), `|` (word space)

Common loanword/English vowels: `ae` (*cat*), `aw` (*doctor*/*law*/ऑ), and the reduced vowels above (`ax`/`ix`/`ux`/`ex`/`ox`).

### Voiced Pronunciation (`pv`, Optional)

Keep `p` strictly **orthographic** (matching written spelling so own-script round-trips stay exact). When a word or letter is commonly spoken with voicing that differs from its spelling—for example Malayalam `അതെ` (*ate* / *ade*)—add a sparse `pv` field using the exact same `core/phonemes.js` tokens:

```js
{ text: 'അതെ', p: 'a t e', pv: 'a d e', sound: 'ate', meaning: 'yes', ... }
```

* Omit `pv` when there is no difference (never add empty `pv: ''`).
* The app generates voiced forms on the fly through `core/translit.js` for every visible script (and Roman when shown), displaying crisp **Orthographic** / **Voiced** labels and a brief one-line note **only** when a difference is actually visible.
* `tools/check_translit.mjs` validates `pv` tokens against `core/phonemes.js`, skips own-script round-trip checks on `pv`, and prints voiced counts per pack.

### Exceptions (`overrides`)

If a word's conventional spelling in another script differs from its pure sound, add a sparse `overrides` entry on that word in `content.js`:

```js
{ text: 'ticket', p: 'T i k e T', overrides: { hindi: 'टिकट' }, ... }
```

### Notes

* **Roman (`sound`)** uses consistent accents across packs: ā ī ū (long vowels), ṭ ḍ ṇ (retroflex), ś ṣ (sh), c (ch as in *chair*), ṁ (nasal). Plain typing works too (`aa`, `ee`, `sh`, `ch`…).
* **Hindi words** match spoken pronunciation without silent "a" sounds (कमल = `kamal`). **Malayalam** preserves exact phonetic spelling—all 346 letters and words round-trip cleanly with `node tools/check_translit.mjs`.
* All letter and word transliterations are generated dynamically from `p` (and optional `pv`) + `script.js`; `bridge` strings are kept only on reading-rule headings (`r.bridge`) and pack metadata (`LANG.bridge`).

## 12. Fonts

All three packs use the **Hind** family by the Indian Type Foundry (Hind Kochi for Malayalam, Hind for Devanagari and Latin), subsetted per script (about 8–36 KB per weight) under the SIL Open Font License 1.1 (`fonts/OFL.txt`). Because `fonts/fonts.css` declares `unicode-range` per script, browsers download a font file only when text in that script appears on screen.

## 13. License

Lipishala's code and learning content are licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0)** — see `LICENSE`.

The bundled fonts in `fonts/` (Hind and Hind Kochi, © 2014–2015 Indian Type Foundry) and the font-derived SVG paths (`"d"` entries) in `languages/hindi/glyphs.js` and `languages/malayalam/glyphs.js` remain under the **SIL Open Font License 1.1** (`fonts/OFL.txt`).
