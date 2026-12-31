/* Lipishala — list of language packs
 *
 * One entry per folder in languages/. The first entry is the default language.
 * This file is read by both the page (core/loader.js) and the service worker (sw.js),
 * which caches every file listed here for offline use — so list every file the pack needs.
 * Paths are relative to the pack's folder; shared fonts live in the top-level fonts/ folder
 * (../../fonts/…). A file listed by several packs is cached once.
 *
 *   id         folder name under languages/
 *   name       shown in the language picker (Settings)
 *   nativeName the language's own name, shown next to it
 *   appName    (optional) the pack's own app name, shown on its card and in the language menu
 *   accent     (optional) colour used for the language's badge, card and menu entry
 *   sample     (optional) a few letters shown large on the language-selection card
 *   shownWith  (optional) scripts each letter is also shown in, e.g. 'Roman · Devanagari'
 *   summary    (optional) one line about the pack's content, e.g. '90 letters · 256 words'
 *   scripts    loaded in this order; language.js and content.js are required, glyphs.js is optional
 *   translit   (optional) lightweight script.js descriptor used for cross-script transliteration
 *   translitFonts (optional) font files needed only for this pack's own script (cached on demand)
 *   styles     stylesheets: the shared ../../fonts/fonts.css, then the pack's own fonts.css
 *   assets     other files to cache for offline use (the font files the pack shows, the licence)
 *   legacyCaches (optional) cache-name prefixes left by older builds of this language; deleted on update
 */
const SHARED_FONT_STYLES = ['../../fonts/fonts.css', 'fonts.css'];
const FONT = (name) => [`../../fonts/${name}-400.woff2`, `../../fonts/${name}-600.woff2`];
const FONT_LICENCE = '../../fonts/OFL.txt';

// Single source of truth for the app & service-worker cache version
self.SCRIPT_STUDIO_VERSION = '2.5';

self.SCRIPT_STUDIO_LANGUAGES = [
  {
    id: 'malayalam',
    name: 'Malayalam',
    nativeName: 'മലയാളം',
    appName: 'Aksharam',
    accent: '#0e7c6b',
    sample: 'അ ക മ',
    shownWith: 'Roman · Devanagari',
    summary: '90 letters · 256 words · 10 reading rules',
    scripts: ['language.js', 'content.js', 'glyphs.js'],
    translit: 'script.js',
    translitFonts: FONT('hind-kochi-malayalam'),
    styles: SHARED_FONT_STYLES,
    legacyCaches: ['malayalam-studio-'], // the earlier Malayalam-only build
    assets: [...FONT('hind-kochi-malayalam'), ...FONT('hind-devanagari'), FONT_LICENCE],
  },
  {
    id: 'hindi',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    appName: 'Akshar',
    accent: '#c2410c',
    sample: 'अ क म',
    shownWith: 'Roman · Malayalam',
    summary: '84 letters · 256 words · 10 reading rules',
    scripts: ['language.js', 'content.js', 'glyphs.js'],
    translit: 'script.js',
    translitFonts: FONT('hind-devanagari'),
    styles: SHARED_FONT_STYLES,
    assets: [...FONT('hind-devanagari'), ...FONT('hind-kochi-malayalam'), FONT_LICENCE],
  },
  {
    id: 'english',
    name: 'English',
    nativeName: 'English',
    appName: 'ABC',
    accent: '#4f46e5',
    sample: 'A b C',
    shownWith: 'Malayalam · Hindi',
    summary: '70 letters & letter teams · 256 words · 10 reading rules',
    scripts: ['language.js', 'content.js', 'glyphs.js'],
    translit: 'script.js',
    translitFonts: FONT('hind-latin'),
    styles: SHARED_FONT_STYLES,
    assets: [...FONT('hind-latin'), ...FONT('hind-kochi-malayalam'), ...FONT('hind-devanagari'), FONT_LICENCE],
  },
];
