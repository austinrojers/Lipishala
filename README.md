# Lipishala — The School of Scripts

*Lipishala* (लिपिशाला · ലിപിശാല) is Sanskrit for "a school where writing is taught". It is an offline-first, zero-dependency Progressive Web App (PWA) for learning to read and write new scripts: spaced-repetition review, tracing with heat-map feedback, a phonetic matrix, everyday words and quizzes.

## Why I Built This

Nowadays, many people —especially in India— can speak their native language fluently, yet don't know how to write it. Sometimes it's because they never got the chance to learn their language's script, or because they grew up away from their native place.

I built Lipishala for everyone who never got to learn to write in their mother tongue, as well as anyone picking up a brand-new language. It is designed to feel right at home on a touchscreen device so you can actually practise each script's strokes by hand, not just read them off a screen.

### Help Grow the Project

I'd love for Lipishala to grow and cover many more languages over time. I'm still figuring out the best way to scale a community project like this, so feel free to fork the repository and build on it, or reach out to me directly if you'd like to collaborate or add a new language pack.

## Included Languages

It ships with three languages, and new ones can be added without touching the app code:

| Language | App name | Script | Also shown in (transliteration) | Content | 
| ----- | ----- | ----- | ----- | ----- | 
| Malayalam | Aksharam | Malayalam | Roman (`sound`) · Devanagari | 90 letters, 256 words, 10 rules, 11 stages | 
| Hindi | Akshar | Devanagari | Roman (`sound`) · Malayalam | 84 letters, 256 words, 10 rules, 10 stages | 
| English | ABC | Roman | Simple respelling (`sound`) · Malayalam · Hindi; meanings in Malayalam · Hindi | 70 letters (small, capital, letter teams), 256 words, 10 rules, 8 stages | 

The three packs share the same 256 everyday meanings, so a word learnt in one language has a partner in the others. **The Hindi and English packs are new: have their words and spellings reviewed by fluent speakers before wide use** (see *Transliteration Notes*).

## How It Is Structured

```
lipishala/
├── index.html               # Page structure only; no language-specific text
├── manifest.webmanifest     # Neutral install settings (used when no language manifest applies)
├── sw.js                    # Offline support; caches core files on install and chosen language packs on demand
├── README.md
├── icons/                   # App icons (favicon, PWA install and maskable icons)
│   ├── icon.svg             #   browser favicon (SVG)
│   ├── icon-192.png         #   192 px app & Apple touch icon
│   ├── icon-512.png         #   512 px app icon
│   └── icon-maskable-512.png #  512 px maskable icon (Android adaptive icons)
├── tools/                   # For developers: build fonts and tracing guides (not loaded by the app)
│   ├── subset_font.py       #   trims a font to one script, as WOFF2
│   └── make_glyphs.py       #   generates a pack's glyphs.js from its font
├── core/                    # SHARED by every language — normally no need to edit
│   ├── loader.js            #   picks the language, loads its pack, then app.js
│   ├── app.js               #   all app behaviour (contents list at the top)
│   └── styles.css           #   all styling; colours at the top
├── fonts/                   # SHARED bundled fonts, one file per script and weight
│   ├── fonts.css            #   declares "Studio Malayalam", "Studio Devanagari", "Studio Latin"
│   ├── hind-kochi-malayalam-400/600.woff2, hind-devanagari-400/600.woff2, hind-latin-400/600.woff2
│   └── OFL.txt              #   font licence — keep with the fonts
└── languages/
    ├── index.js             # Registry: one entry per language pack (first = default)
    ├── _template/           # Starting point for a new language (not registered)
    ├── malayalam/           # Everything specific to Malayalam
    ├── hindi/               # Everything specific to Hindi
    └── english/             # Everything specific to English
        ├── language.js      #   names, wording, letter categories, bridge script(s),
        │                    #   Matrix layout, syllable chart, transliteration rules
        ├── content.js       #   letters, words, reading rules, look-alikes, learning path
        ├── glyphs.js        #   tracing-guide size/position per letter (optional)
        ├── fonts.css        #   which shared fonts this pack uses (optional)
        └── manifest.webmanifest  # install settings: this language's app name (optional)

```

**Shared vs. language-specific.** `core/` contains only logic that works for any script, and `fonts/` holds fonts any pack may use. Anything that depends on the language lives in its pack: what the letters are and how they are grouped, the familiar "bridge" script shown alongside them, how vowel signs combine, how typed answers are matched, the fonts, and any wording that differs from the defaults.

**Choosing languages.** On first launch, the loader shows a **language-selection page** with a card for every pack in `languages/index.js`; learners tick the ones they want and press **Start learning**. Only those languages appear in the **language menu** in the top bar, which also links back to the page (**Add or change languages**, or `index.html?choose`). Removing a language only hides it; its progress is kept. Learners who already have progress skip the page, and a shared `?lang=<id>` link adds that language automatically. The chosen list is saved in the browser as `lipishala-languages`.

**Start-up.** `index.html` loads `languages/index.js` and `core/loader.js`. The loader shows the selection page if needed, otherwise chooses the language (`?lang=<id>` in the address, else the last one used, else the first chosen), switches the page to that pack's manifest (so an installed app carries the language's name and opens in it), loads the pack's styles and scripts, then `core/app.js`. Each pack file registers itself with `ScriptStudio.define('language' | 'content' | 'glyphs', { … })`.

**Progress.** Each language keeps its own progress (saved in the browser as `script-studio:<id>:progress` — the key keeps its earlier name so existing progress is not lost) and its own backups (`<id>-progress-<date>.json`).

**Older builds.** Anything that exists only to upgrade from an older single-language build is declared by that language's pack, not the core: `legacyProgress` in `language.js` (old storage key, app id and renamed preferences) and `legacyCaches` in `languages/index.js` (old offline caches to delete). The Malayalam pack uses both to carry learners over from the earlier Malayalam-only app.

## Adding a Language

1. Copy `languages/_template/` to `languages/<id>/` (e.g. `languages/tamil/`) and set `id: '<id>'` in its `language.js`.

2. Fill in `content.js` (letters, at least 4 words, word categories; rules, look-alikes and a learning path are optional) and `language.js` (names, categories, Matrix sections; everything marked *optional* can be deleted). The comments in both files explain every field, and the Malayalam pack is a complete example.

3. Optionally add a font, a tracing guide and a manifest (see **Developer Tools** below). Without a font, the device's fonts are used; without `glyphs.js` the guide, the letter is centred; without a manifest, the neutral root one is used. To show two scripts alongside a language, name both in `bridge` and write each bridge as `"one · other"`, as the English pack does.

4. Add an entry to `languages/index.js` listing every file the pack uses (scripts, styles, assets, manifest), so it also works offline.

5. Give the entry its card details (`appName`, `accent` colour, `sample` letters, `shownWith`, `summary`) so it looks good on the language-selection page and in the top-bar menu.

6. Open `index.html?lang=<id>` and check the browser console: mistakes such as an unknown letter or syllables that don't spell their word are reported there.

7. When deploying an update, change `SCRIPT_STUDIO_VERSION` in `languages/index.js` so returning learners get the new files.

Features a pack doesn't use are hidden automatically: no bridge script → no Devanagari-style columns or quiz; no syllable table → no Matrix composer; no category with `signsQuiz` → no signs quiz; no rules → no Reading Rules tab.

## Developer Tools

Two scripts in `tools/` rebuild a pack's generated files. They run on a developer's computer, not in the app (`pip install fonttools brotli playwright` and `python3 -m playwright install chromium`).

* **Trim a font** to one script (all shaping features kept), then declare it in `fonts/fonts.css` and keep its licence in `fonts/OFL.txt`:
  `python3 tools/subset_font.py Hind-Regular.ttf fonts/hind-devanagari-400.woff2 --ranges U+0900-097F U+1CD0-1CFF U+A8E0-A8FF`

* **Generate the tracing guide** (`glyphs.js`) from the pack's regular-weight font; rerun after changing the font or adding letters:
  `python3 tools/make_glyphs.py languages/hindi --font Hind-Regular.ttf`

The bundled fonts and all three `glyphs.js` files were made this way (Malayalam from Hind Kochi, Hindi and English from Hind). After either, change `SCRIPT_STUDIO_VERSION` in `languages/index.js`.

**Manifest.** A pack's `manifest.webmanifest` gives the installed app that language's name. Its paths are relative to the pack folder, so use `"start_url": "../../?lang=<id>"` and `"scope": "../../"` (see the Hindi pack), and list it as `manifest` in `languages/index.js`.

## Icons

The app icons live in the top-level `icons/` folder and are wired into `index.html`, `sw.js` (`CORE_ASSETS`), the root `manifest.webmanifest`, and each language pack's manifest (`../../icons/…`):

* `icon.svg` — SVG favicon (`"sizes": "any"`, `"purpose": "any"`).

* `icon-192.png` — 192×192 PNG icon and Apple touch icon (`"purpose": "any"`).

* `icon-512.png` — 512×512 PNG icon (`"purpose": "any"`).

* `icon-maskable-512.png` — 512×512 opaque safe-zone icon for Android adaptive shapes (`"purpose": "maskable"`).

To replace or add icons:

1. Update the files in `icons/` (keeping the same filenames if possible).

2. If you add or rename files, update the `icons` array in `manifest.webmanifest` and each pack's manifest (`../../icons/…`), the `<link>` tags in `index.html`, and `CORE_ASSETS` in `sw.js`. Every file listed in `CORE_ASSETS` must exist, or offline support won't install.

3. Bump `SCRIPT_STUDIO_VERSION` in `languages/index.js` so returning learners get the new icons.

## Quick Start

### Run Locally with Python

```
cd lipishala
python3 -m http.server 8000

```

Open `http://localhost:8000` in your browser. (`localhost` counts as a secure context, so the service worker and install prompt work immediately.) Opening `index.html` directly also works, without offline support ("Local Mode").

### Deploy on GitHub Pages

1. Push the contents of `lipishala/` to a GitHub repository (e.g. `github.com/<you>/lipishala`).

2. Go to **Settings → Pages**, select your branch (`main`) and root folder (`/`), and save.

3. Visit `https://<username>.github.io/<repo>/` (add `?lang=<id>` to open a particular language).

### Install as a PWA

* **Android (Chrome / Edge / Brave):** Open the hosted URL → tap the browser menu → **Install app** / **Add to Home screen**.

* **Android (Firefox and Firefox-based browsers):** Open the hosted URL → tap the three-dot menu → **Install** / **Add to Home screen**.

* **Desktop (Chromium-based):** Click the install icon in the address bar.

* **Desktop (Firefox and Firefox-based browsers):** On Windows (Firefox 143 or later; 150 or later if installed from the Microsoft Store), click the **web apps** button in the address bar to open the app in its own window and pin it to the taskbar. Firefox on macOS and Linux has no built-in install option, but the app still runs in a normal tab and works offline once loaded. Firefox-based browsers (e.g., LibreWolf, Waterfox, Zen) may not include the install option.

## How Learning Works

* **Languages:** Pick the scripts you want on the language-selection page; switch between them with the language button in the top bar (each keeps its own progress).

* **Home:** Today's session, your progress, the letters you mix up, and the learning path.

* **Today's session (about 5–10 minutes):** Review due cards and meet up to 2 new letters → write one letter (traced if new, from memory if familiar) → a 5-question look-alike check. A bar under the header shows the current step, with **Skip step** and **End session**.

* **Learning path:** Stages defined in the language pack (11 for Malayalam, 10 for Hindi, 8 for English). Review introduces new letters in path order. Each stage has **Learn**, **Trace** and **Quiz this stage** buttons, plus links to the relevant reading rules.

* **Words you can read:** A word counts as readable once every letter in it has been reviewed at least once. New readable words and completed stages are announced as you learn.

* **Look-alike drills:** Pick between similar letters and see them side by side. Letters you mix up in quizzes are tracked on Home and drilled first; each correct answer eases a pair off the list.

* **Write from memory:** In Trace, switch to *Write from memory*. The guide is hidden; write the letter from its sound, then tap **Check my letter** to reveal the guide and your heat-map.

* **Quiz modes:** Letter → Sound, Sound → Letter, Type the Sound, Look-alike Drill, Word → Meaning and Meaning → Word, plus, if the pack provides them, a signs drill (Malayalam: Chillu & Vowel Signs; Hindi: Vowel Signs & Dotted Letters; English: Letter Teams) and a bridge-script drill (e.g. Devanagari → Malayalam). Wrong options never share the right answer's sound or meaning (English c and k, A and a). Choose to practise **What I've learned**, the **current stage**, or **Everything**.

## Review Schedule

Each letter sits in one of five boxes. After you show the answer, rate how well you remembered:

| Button | Meaning | What happens | 
| ----- | ----- | ----- | 
| **Didn't know** (1) | Wrong or blank | Back to Box 1; shown again in 10 minutes | 
| **Hard** (2) | Right, but slowly | Stays in its box; shown again in 12 hours or more | 
| **Knew it** (3) | Right after a moment | Moves up one box | 
| **Easy** (4) | Right instantly | Moves up two boxes (up to Box 5) | 

| Box | Name | Shown again after | 
| ----- | ----- | ----- | 
| 1 | New | 10 minutes | 
| 2 | Learning | 1 day | 
| 3 | Familiar | 3 days | 
| 4 | Strong | 7 days | 
| 5 | Mastered | 14 days (30 days on *Easy*) | 

Letters you have not started yet are not counted in any box. Keys: **Space** shows the answer, **1–4** rate it.

## Data Backup & Restore

Open **Data & Settings** (gear icon in the header) to download a `.json` backup of the current language's review progress, tracing and write-from-memory scores, look-alike mix-ups, quiz statistics and preferences. Import supports **Merge** (keeps the stronger progress for each letter) and **Replace**. A backup can only be imported into the language it came from. Saved progress uses named fields with letters stored by the letter itself, and every value is checked when loaded, so a damaged file cannot break the app.

## Transliteration Notes

* **Roman (`sound`)** uses the same accented letters in every pack: ā ī ū (long vowels), ṭ ḍ ṇ (tongue curled back), ś ṣ (sh sounds), c (ch as in chair), ṁ (nasal). Learners can type plain letters instead (aa, ee, sh, ch…).

* **Hindi words** are spelled as they are said: the silent final and middle "a" is left out (कमल = kamal, कमरा = kamrā). Their Malayalam spellings follow the same pronunciation, using ് and chillus (കമൽ, കമ്രാ).

* **English words** have a simple respelling (ā ē ī ō ū, ŏ as in *doctor*, æ as in *cat*, dh for the *th* of *this*). Their Malayalam and Hindi spellings follow common Indian usage (വാട്ടർ · वॉटर, ടിക്കറ്റ് · टिकट); usage varies, so treat them as a guide to pronunciation.

* Where two concepts share one Hindi word (वह he/she/that, कल tomorrow/yesterday, परसों), the Hindi pack uses a distinct everyday alternative for the second and says so in the meaning.

## Fonts

All three packs use the **Hind** family by the Indian Type Foundry (Hind Kochi for Malayalam, Hind for Devanagari and Latin), trimmed to one script per file (about 8–36 KB per weight) and licensed under the SIL Open Font License 1.1 — see `fonts/OFL.txt`. Each pack also uses the fonts of its bridge scripts, so Malayalam, Devanagari and English letters look the same on every device, online or offline.

## License

Lipishala's source code and learning content are licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0)** — see `LICENSE`.

The bundled fonts in `fonts/` (Hind and Hind Kochi, Copyright © 2014–2015 Indian Type Foundry) and the font-derived SVG outline paths (`"d"` entries) in `languages/hindi/glyphs.js` and `languages/malayalam/glyphs.js` remain separately licensed under the **SIL Open Font License 1.1** — see `fonts/OFL.txt`. They are not relicensed under AGPL-3.0.