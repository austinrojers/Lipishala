# Lipishala — The School of Scripts

*Lipishala* (लिपिशाला · ലിപിശാല) means "a school where writing is taught" in Sanskrit. It is a simple, offline-friendly web app (PWA) for learning to read and write new scripts. You get spaced-repetition review, stroke tracing with heat-map feedback, a sound matrix, everyday words, and quizzes—with no external dependencies.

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
10. [Icons](#10-icons)
11. [Transliteration Notes](#11-transliteration-notes)
12. [Fonts](#12-fonts)
13. [License](#13-license)

## 1. Why I Built This

Many people today—especially in India—speak their native language well, yet cannot write it. Maybe they never had the chance to learn the script, or they grew up away from home.

I made Lipishala for anyone who never got to learn their mother tongue's script, and for anyone picking up a new language. It is built for touchscreens so you can practise writing each letter by hand, not just read it off a screen.

### Help Grow the Project

I would love to add more languages over time. I am still figuring out the best way to grow a project like this, so feel free to fork it and build on it—or reach out to me if you want to help add a new language pack.

## 2. Languages Included

Lipishala comes with three languages. You can add more without changing the core app code:

| Language  | App name | Script     | Also shown in                                                                  | Content                                                           |
| --------- | -------- | ---------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| Malayalam | Aksharam | Malayalam  | Roman (`sound`) · Devanagari                                                   | 90 letters, 256 words, 10 rules, 11 stages                        |
| Hindi     | Akshar   | Devanagari | Roman (`sound`) · Malayalam                                                    | 84 letters, 256 words, 10 rules, 10 stages                        |
| English   | ABC      | Roman      | Simple respelling (`sound`) · Malayalam · Hindi; meanings in Malayalam · Hindi | 70 letters (small, capital, teams), 256 words, 10 rules, 8 stages |

All three packs share the same 256 everyday meanings, so every word you learn in one language has a match in the others. **The Hindi and English packs are new—please have fluent speakers review their words and spellings before wide use** (see [Transliteration Notes](#11-transliteration-notes)).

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
* **Words you can read:** A word counts as readable once you have reviewed all its letters at least once.
* **Look-alike drills:** Compare similar letters side by side. Pairs you confuse in quizzes show up on Home and get drilled first.
* **Write from memory:** In Trace, turn on *Write from memory*. Write the letter from its sound with no guide, then tap **Check my letter** to see the guide and your heat-map.
* **Quiz modes:** Letter → Sound, Sound → Letter, Type the Sound, Look-alike Drill, Word → Meaning, and Meaning → Word—plus signs drills and bridge-script drills when a pack includes them. Wrong choices never share the same sound or meaning (like English *c*/*k* or *A*/*a*). Practise **What I've learned**, the **current stage**, or **Everything**.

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

Open **Data & Settings** (gear icon in the top bar) to save a `.json` backup of your review progress, tracing scores, look-alike mix-ups, quiz stats, and preferences for the current language.

When importing, choose **Merge** (keeps your stronger progress for each letter) or **Replace**. Backups only restore into the language they came from, and every value is checked on load so a broken file cannot crash the app.

## 7. Project Structure

```text
lipishala/
├── index.html               # Page layout only; no language text
├── manifest.webmanifest     # Default install settings
├── sw.js                    # Offline caching (core on install, language packs on demand)
├── README.md
├── icons/                   # App icons (favicon, PWA, maskable)
│   ├── icon.svg             #   favicon
│   ├── icon-192.png         #   192 px app & Apple touch icon
│   ├── icon-512.png         #   512 px app icon
│   └── icon-maskable-512.png #  512 px maskable icon (Android)
├── tools/                   # Dev scripts for fonts and tracing guides
│   ├── subset_font.py       #   trims a font to one script (WOFF2)
│   └── make_glyphs.py       #   builds glyphs.js from a font
├── core/                    # Shared app code (no need to edit for new languages)
│   ├── loader.js            #   picks the language, loads its pack, starts app.js
│   ├── app.js               #   all app logic
│   └── styles.css           #   all styles
├── fonts/                   # Shared bundled fonts (one file per script/weight)
│   ├── fonts.css            #   declares "Studio Malayalam", "Studio Devanagari", "Studio Latin"
│   ├── hind-kochi-malayalam-400/600.woff2, hind-devanagari-400/600.woff2, hind-latin-400/600.woff2
│   └── OFL.txt              #   font licence
└── languages/
    ├── index.js             # List of all language packs (first = default)
    ├── _template/           # Starter template for new languages
    ├── malayalam/           # Malayalam pack
    ├── hindi/               # Hindi pack
    └── english/             # English pack
        ├── language.js      #   names, categories, bridge scripts, matrix, transliteration rules
        ├── content.js       #   letters, words, rules, look-alikes, learning path
        ├── glyphs.js        #   tracing-guide sizing/position (optional)
        ├── fonts.css        #   shared fonts used by this pack (optional)
        └── manifest.webmanifest  # app name for installed PWA (optional)
```

* **Core vs. packs:** `core/` holds shared logic that works for any script. Everything language-specific lives inside `languages/<id>/`.
* **Choosing languages:** First-time users pick scripts on the selection page (saved as `lipishala-languages`). You can change them later via **Add or change languages** (`index.html?choose`). Removing a language only hides it—progress stays saved.
* **Start-up:** `index.html` loads `languages/index.js` and `core/loader.js`. The loader picks the language (`?lang=<id>`, last used, or first chosen), loads its manifest, styles, and scripts, then starts `core/app.js`.
* **Progress keys:** Saved per language as `script-studio:<id>:progress` with backups named `<id>-progress-<date>.json`.
* **Older builds:** Upgrade hooks for older single-language versions live in the pack itself (`legacyProgress` and `legacyCaches`), not in `core/`. Malayalam uses both to keep earlier progress intact.

## 8. Adding a Language

1. Copy `languages/_template/` to `languages/<id>/` (e.g. `languages/tamil/`) and set `id: '<id>'` in `language.js`.
2. Fill in `content.js` (letters, at least 4 words, word categories; rules, look-alikes, and path are optional) and `language.js` (names, categories, matrix layout). See `languages/malayalam/` for a full example.
3. Optionally add a font, `glyphs.js`, and a `manifest.webmanifest` (see [Developer Tools](#9-developer-tools)). Without them, the app uses system fonts, centred guides, and the default manifest.
4. Register the pack and list all its files in `languages/index.js` so offline mode works.
5. Add card details (`appName`, `accent`, `sample`, `shownWith`, `summary`) for the selection page and top menu.
6. Open `index.html?lang=<id>` and check the browser console for any missing letters or spelling mismatches.
7. Bump `SCRIPT_STUDIO_VERSION` in `languages/index.js` so returning users get the update.

Unused features hide automatically (for example, no bridge script hides bridge quizzes; no rules hides the Reading Rules tab).

## 9. Developer Tools

Scripts in `tools/` run on your computer to build fonts and tracing guides (`pip install fonttools brotli playwright` and `python3 -m playwright install chromium`):

* **Trim a font** to one script and declare it in `fonts/fonts.css` (keep `fonts/OFL.txt`):

  ```bash
  python3 tools/subset_font.py Hind-Regular.ttf fonts/hind-devanagari-400.woff2 --ranges U+0900-097F U+1CD0-1CFF U+A8E0-A8FF
  ```

* **Generate tracing guides** (`glyphs.js`) from the regular-weight font:

  ```bash
  python3 tools/make_glyphs.py languages/hindi --font Hind-Regular.ttf
  ```

After either step, bump `SCRIPT_STUDIO_VERSION` in `languages/index.js`.

For a pack's `manifest.webmanifest`, use relative paths from the pack folder (`"start_url": "../../?lang=<id>"` and `"scope": "../../"`) and list it in `languages/index.js`.

## 10. Icons

Icons live in `icons/` and are referenced in `index.html`, `sw.js` (`CORE_ASSETS`), the root `manifest.webmanifest`, and each pack's manifest (`../../icons/…`):

* `icon.svg` — favicon (`"sizes": "any"`, `"purpose": "any"`).
* `icon-192.png` — 192×192 PNG and Apple touch icon (`"purpose": "any"`).
* `icon-512.png` — 512×512 PNG (`"purpose": "any"`).
* `icon-maskable-512.png` — 512×512 safe-zone icon for Android adaptive shapes (`"purpose": "maskable"`).

To swap icons: replace the files in `icons/`, update paths in the manifests, `index.html`, and `sw.js` if you rename anything, and bump `SCRIPT_STUDIO_VERSION` in `languages/index.js`.

## 11. Transliteration Notes

* **Roman (`sound`)** uses consistent accents across packs: ā ī ū (long vowels), ṭ ḍ ṇ (retroflex), ś ṣ (sh), c (ch as in *chair*), ṁ (nasal). Plain typing works too (aa, ee, sh, ch…).
* **Hindi words** match spoken pronunciation without silent "a" sounds (कमल = kamal, कमरा = kamrā). Malayalam spellings follow suit using ് and chillus (കമൽ, കമ്രാ).
* **English words** use a simple respelling (ā ē ī ō ū, ŏ as in *doctor*, æ as in *cat*, dh for *th* in *this*). Malayalam and Hindi spellings follow common Indian usage (വാട്ടർ · वॉटर, ടിക്കറ്റ് · टिकट).
* When two meanings share one Hindi word (वह, कल, परसों), the pack uses a clear everyday alternative for the second and notes it in the meaning.

## 12. Fonts

All three packs use the **Hind** family by the Indian Type Foundry (Hind Kochi for Malayalam, Hind for Devanagari and Latin), subsetted per script (about 8–36 KB per weight) under the SIL Open Font License 1.1 (`fonts/OFL.txt`).

## 13. License

Lipishala's code and learning content are licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0)** — see `LICENSE`.

The bundled fonts in `fonts/` (Hind and Hind Kochi, © 2014–2015 Indian Type Foundry) and the font-derived SVG paths (`"d"` entries) in `languages/hindi/glyphs.js` and `languages/malayalam/glyphs.js` remain under the **SIL Open Font License 1.1** (`fonts/OFL.txt`).