(function () {
'use strict';

/* Lipishala — core app logic (shared by every language)
 *
 * Loaded by core/loader.js after the chosen language pack has registered itself in
 * ScriptStudio.pack: language (language.js), content (content.js) and, optionally, glyphs (glyphs.js).
 * Nothing in this file is specific to one language: names, wording, letter categories, the bridge
 * script, the Matrix layout and transliteration rules all come from the pack.
 * Plain JavaScript, no libraries or build step; wrapped in an IIFE so no globals leak.
 *
 * Conventions
 *   - Letters are referred to by their index in ITEMS (`idx`); words by their index in WORDS.
 *   - `state` holds everything that is saved (see SAVED PROGRESS). Call persistState() after changing it.
 *   - $('id') is document.getElementById; t('key') returns interface wording (see TEXT).
 *   - CSS classes: .target = text in the language being learned; .bridge = text in the bridge script.
 *
 * Sections
 *    1. CONSTANTS AND LANGUAGE PACK
 *    2. INTERFACE WORDING (core defaults, overridable per language)
 *    3. CONTENT (lookup tables built once from the language pack)
 *    4. SAVED PROGRESS
 *    5. THEME (light/dark; colours used for drawing are cached)
 *    6. TABS, BACK BUTTON AND BROWSER HISTORY
 *    7. REVIEW (Leitner spaced-repetition flashcards)
 *    8. TRACE: canvases, drawing and scoring
 *    9. TRACE: guide letter (positions from glyphs.js, drawn with the language font)
 *   10. MATRIX (letter grid and syllable table)
 *   11. WORDS AND READING RULES (cards are built once, then filtered)
 *   12. QUIZ
 *   13. LEARNING PATH, PROGRESS AND WORD UNLOCKS
 *   14. LOOK-ALIKE MIX-UPS (the 40 most frequent pairs are kept)
 *   15. TYPED ANSWERS (lenient transliteration matching)
 *   16. DAILY SESSION (Review → Write → Look-alike check)
 *   17. WRITE FROM MEMORY
 *   18. HOME
 *   19. SETTINGS, LANGUAGE, EXPORT AND IMPORT
 *   20. EVENT HANDLERS (buttons, inputs and keyboard shortcuts)
 *   21. START-UP
 */
// --- CONSTANTS AND LANGUAGE PACK --------------------------------------------------------------------
const DAY_MS = 86400000;
const MINUTES_PER_DAY = 1440;
// Minutes until a card in each Leitner box is shown again (index = box; box 1 is "right away")
const BOX_MIN = [0, 0, 1 * MINUTES_PER_DAY, 3 * MINUTES_PER_DAY, 7 * MINUTES_PER_DAY, 14 * MINUTES_PER_DAY];
// Review buttons: 1 Didn't know · 2 Hard · 3 Knew it · 4 Easy
const GRADE = { DIDNT_KNOW: 1, HARD: 2, KNEW_IT: 3, EASY: 4 };
const GOOD_SCORE = 65; // writing score (%) that earns a letter its "done" dot
const APP_VERSION = self.SCRIPT_STUDIO_VERSION;
const PROJECT_NAME = 'Lipishala';
const PROJECT_TAGLINE = 'The School of Scripts';
const PACK = window.ScriptStudio.pack;
const LANG = PACK.language; // languages/<id>/language.js
const CONTENT = PACK.content; // languages/<id>/content.js
const BRIDGE = LANG.bridge || null; // legacy pack metadata (labels / rule translations)
const ALL_PACKS = window.ScriptStudio.languages || [];
const PACK_BY_ID = new Map(ALL_PACKS.map((l) => [l.id, l]));
const TRANSLIT_ENGINE = window.LIPISHALA_TRANSLIT || null;
const TRANSLIT_SCRIPTS = window.ScriptStudio.scripts || Object.create(null);
const TRANSLIT_KEY = window.ScriptStudio.translitKey || 'lipishala-translit-scripts';
const DEFAULT_TRANSLIT_IDS = Array.isArray(LANG.defaultTranslit)
  ? LANG.defaultTranslit.filter((id) => id !== LANG.id && PACK_BY_ID.has(id))
  : [];
let selectedTranslitIds = (window.ScriptStudio.readSavedTranslitIds && window.ScriptStudio.readSavedTranslitIds())
  || DEFAULT_TRANSLIT_IDS.slice();
const activeBridgeIds = () => selectedTranslitIds.filter((id) => id !== LANG.id && !!TRANSLIT_SCRIPTS[id]);
const hasBridge = () => activeBridgeIds().length > 0;
const bridgeNamesText = () => activeBridgeIds()
  .map((id) => (TRANSLIT_SCRIPTS[id] && TRANSLIT_SCRIPTS[id].name) || (PACK_BY_ID.get(id) && PACK_BY_ID.get(id).name) || id)
  .join(' · ');
const SYLLABLE_TABLE = LANG.syllableTable || null; // Matrix consonant × vowel-sign table (optional)
const TRANSLIT = LANG.transliteration || {};
const CATEGORY = Object.fromEntries((LANG.categories || []).map((c) => [c.id, c]));
const isCombiningCategory = (id) => !!(CATEGORY[id] && CATEGORY[id].combining);
const $ = (id) => document.getElementById(id);
const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);

// --- INTERFACE WORDING (core defaults, overridable per language) --------------------------------
// {language} and {bridge} are replaced with the pack's names; a pack can override any key in its
// language.js `text` block. Elements in index.html with data-text="key" are filled from here.
const TEXT = {
  appTitle: '{language} Script Studio',
  homeSubDefault: 'Your next steps in {language} script',
  bridgeLabel: 'Same letter in {bridgeDescription}',
  bridgeInline: '{bridge}: ',
  bridgeToggle: '{bridge}',
  traceCanvasLabel: 'Tracing canvas — draw the current {language} letter',
  matrixDesc: 'Every letter, grouped by how it sounds',
  syllableTableDesc: 'Tap any {baseNoun} below to inspect all {signCount} syllable shapes. Current base:',
  wordsDesc: '{wordCount} high-frequency everyday {language} words with syllable breakdowns{rulesPart}',
  wordsRulesPart: ' and {ruleCount} orthography rules',
  searchLabel: 'Search {language}, meaning{bridgeComma} or sound',
  searchPlaceholder: 'Search {language}, meaning{bridgeComma} or sound (e.g. {searchExample})',
  searchExample: 'ka',
  signsQuizTitle: 'Signs',
  signsQuizDesc: 'Vowel signs and other marks',
  bridgeQuizTitle: '{bridge} → {language}',
  bridgeQuizDesc: 'Bridge from {bridgeDescription}',
  wordToMeaningDesc: 'Read a word, pick its meaning',
  meaningToWordDesc: 'See the meaning, pick the {language} word',
  typeHint: 'Dots and accents are optional.',
  typePlaceholder: 'Type the sound, e.g. ka',
  doneWord: '✓',
  instrLetterToSound: 'Identify the sound & {bridge} match',
  instrLetterToSoundNoBridge: 'Identify the sound',
  instrSoundToLetter: 'Pick the matching {language} letter',
  instrBridge: 'Match this {bridge} sound to {language}',
  instrMeaningToWord: 'Pick the {language} word for this meaning',
  instrWordToMeaning: 'Read this everyday {language} word',
  resetConfirm: 'Reset all local {language} progress? Consider exporting JSON first.',
};
Object.assign(TEXT, LANG.text || {});
const TEXT_VARS = {
  language: LANG.name,
  bridge: '',
  bridgeDescription: '',
  bridgeComma: '',
};
function syncTextVars() {
  const names = bridgeNamesText();
  const descs = activeBridgeIds()
    .map((id) => (PACK_BY_ID.get(id) && PACK_BY_ID.get(id).name) || id)
    .join(' · ');
  TEXT_VARS.bridge = names;
  TEXT_VARS.bridgeDescription = descs || names;
  TEXT_VARS.bridgeComma = names ? `, ${names}` : '';
}
function t(key, vars) {
  const all = Object.assign({}, TEXT_VARS, { searchExample: TEXT.searchExample }, vars || {});
  return String(TEXT[key] === undefined ? key : TEXT[key]).replace(/\{(\w+)\}/g, (m, k) => (k in all ? all[k] : m));
}

// --- CONTENT (lookup tables built once from the language pack) ----------------------------------

const warnContent = (msg) => console.warn(`languages/${LANG.id}/content.js: ${msg}`);

function translitParts(entry, opts) {
  if (!entry || !TRANSLIT_ENGINE) return [];
  const ids = activeBridgeIds();
  const out = [];
  for (const id of ids) {
    const sc = TRANSLIT_SCRIPTS[id];
    if (!sc) continue;
    const pack = PACK_BY_ID.get(id);
    let text = '';
    let exact = true;
    if (entry.overrides && Object.prototype.hasOwnProperty.call(entry.overrides, id)) {
      text = entry.overrides[id];
    } else if (entry.p) {
      const res = TRANSLIT_ENGINE.transliterate(entry.p, sc, { ...(opts || {}), sourceLang: LANG.id });
      text = res.text;
      exact = res.exact;
    } else {
      continue;
    }
    if (!text) continue;
    out.push({
      id,
      text,
      exact,
      dir: sc.dir || 'ltr',
      font: sc.font || '',
      lang: (pack && pack.htmlLang) || '',
    });
  }
  return out;
}
function translitPlain(entry, opts) {
  return translitParts(entry, opts).map((p) => p.text).join(' · ');
}
const VOICED_NOTE_HTML = '<strong>Orthographic</strong> = matches written spelling · <strong>Voiced</strong> = spoken with vocal-cord buzz (e.g. <em>k/ṭ/t/p</em> → <em>g/ḍ/d/b</em>)';
function translitPartsHtml(parts) {
  return parts
    .map((p) => {
      const style = p.font ? ` style="font-family:${escHtml(p.font)}"` : '';
      const lang = p.lang ? ` lang="${escHtml(p.lang)}"` : '';
      const title = p.exact ? '' : ' title="Closest sound in this script"';
      return `<span class="tl-item" dir="${escHtml(p.dir)}"${lang}${style}${title}>${escHtml(p.text)}</span>`;
    })
    .join('<span class="tl-sep"> · </span>');
}
function translitHtml(entry, opts) {
  return translitPartsHtml(translitParts(entry, opts));
}
function translitVoicedParts(entry, opts) {
  if (!entry || !entry.pv) return [];
  const ids = activeBridgeIds();
  const out = [];
  for (const id of ids) {
    const sc = TRANSLIT_SCRIPTS[id];
    if (!sc) continue;
    const pack = PACK_BY_ID.get(id);
    const res = TRANSLIT_ENGINE.transliterate(entry.pv, sc, { ...(opts || {}), sourceLang: LANG.id });
    if (!res.text) continue;
    out.push({
      id,
      text: res.text,
      exact: res.exact,
      dir: sc.dir || 'ltr',
      font: sc.font || '',
      lang: (pack && pack.htmlLang) || '',
    });
  }
  return out;
}
function computeVoicedInfo(entry, opts) {
  if (!entry || !entry.pv) {
    return { bridgeDiff: false, bridgeVoicedHtml: '', bridgeVoicedPlain: '', romanDiff: false, romanOrtho: '', romanVoiced: '' };
  }
  const orthoParts = translitParts(entry, opts);
  const voicedParts = translitVoicedParts(entry, opts);
  let bridgeDiff = false;
  if (voicedParts.length) {
    if (voicedParts.length !== orthoParts.length) {
      bridgeDiff = true;
    } else {
      const orthoMap = new Map(orthoParts.map((p) => [p.id, p.text]));
      bridgeDiff = voicedParts.some((p) => orthoMap.get(p.id) !== p.text);
    }
  }
  let romanDiff = false;
  let romanOrtho = '';
  let romanVoiced = '';
  const enSc = TRANSLIT_SCRIPTS.english;
  if (LANG.id !== 'english' && enSc && entry.p) {
    const rO = (entry.overrides && Object.prototype.hasOwnProperty.call(entry.overrides, 'english'))
      ? entry.overrides.english
      : TRANSLIT_ENGINE.transliterate(entry.p, enSc, { ...(opts || {}), sourceLang: LANG.id }).text;
    const rV = TRANSLIT_ENGINE.transliterate(entry.pv, enSc, { ...(opts || {}), sourceLang: LANG.id }).text;
    if (rO && rV && rO !== rV) {
      romanDiff = true;
      romanOrtho = rO;
      romanVoiced = rV;
    }
  }
  return {
    bridgeDiff,
    bridgeVoicedHtml: bridgeDiff ? translitPartsHtml(voicedParts) : '',
    bridgeVoicedPlain: bridgeDiff ? voicedParts.map((p) => p.text).join(' · ') : '',
    romanDiff,
    romanOrtho,
    romanVoiced,
  };
}
function voicedPairHtml(orthoHtml, voicedHtml) {
  return `<span class="v-pair">`
    + `<span class="v-row"><span class="v-lbl">Orthographic</span><span class="v-val">${orthoHtml}</span></span>`
    + `<span class="v-row"><span class="v-lbl">Voiced</span><span class="v-val v-voiced">${voicedHtml}</span></span>`
    + `</span>`;
}
function quizVoicedBlock(entry) {
  const v = entry && entry.voiced;
  if (!v) return '';
  const showBr = hasBridge() && v.bridgeDiff;
  const showRm = v.romanDiff && !activeBridgeIds().includes('english');
  if (!showBr && !showRm) return '';
  const orthoParts = [];
  const voicedParts = [];
  if (showRm) {
    orthoParts.push(escHtml(v.romanOrtho));
    voicedParts.push(escHtml(v.romanVoiced));
  }
  if (showBr) {
    orthoParts.push(`<span class="bridge">${entry.bridgeHtml}</span>`);
    voicedParts.push(`<span class="bridge">${v.bridgeVoicedHtml}</span>`);
  }
  return `<div class="v-feedback">${voicedPairHtml(orthoParts.join(' · '), voicedParts.join(' · '))}`
    + `<div class="v-note">${VOICED_NOTE_HTML}</div></div>`;
}
function ruleBridgeVisible() {
  const active = new Set(activeBridgeIds());
  return DEFAULT_TRANSLIT_IDS.some((id) => active.has(id));
}

const ITEMS = CONTENT.letters.map((letter, idx) => ({
  idx,
  ch: letter.ch,
  p: letter.p || '',
  pv: letter.pv || '',
  overrides: letter.overrides || null,
  category: letter.category,
  subgroup: letter.subgroup,
  group: letter.group,
  sound: letter.sound,
  bridge: '', // filled in by refreshBridgeData()
  bridgeHtml: '',
  voiced: null,
  ipa: letter.ipa || '',
  tip: letter.tip || '',
  lookAlikeIdx: [], // filled in below, once every letter has an index
}));
const ITEM_MAP = Object.create(null);
for (const it of ITEMS) ITEM_MAP[it.ch] = it;

for (const it of ITEMS) {
  if (!CATEGORY[it.category]) warnContent(`letter "${it.ch}" has category "${it.category}", which language.js does not list`);
}
// Looks up a letter mentioned somewhere in the pack; reports typos instead of failing silently
function letterIndex(ch, where) {
  const it = ITEM_MAP[ch];
  if (!it) warnContent(`unknown letter "${ch}" in ${where}`);
  return it ? it.idx : -1;
}
CONTENT.letters.forEach((letter, i) => {
  ITEMS[i].lookAlikeIdx = (letter.lookAlikes || [])
    .map((ch) => letterIndex(ch, `lookAlikes of ${letter.ch}`))
    .filter((j) => j >= 0);
});

// Signs written on another letter (category flagged `combining`) are shown on a dotted circle
const COMBINING = new Set(ITEMS.filter((x) => isCombiningCategory(x.category)).map((x) => x.ch));
const isCombining = (it) => COMBINING.has(it.ch);
const displayGlyph = (ch) => (COMBINING.has(ch) ? '◌' + ch : ch);

// Search forms for a transliteration, so plain typing finds accented words:
// "kāppi" is also indexed as "kappi" and "kaappi"; language-specific rewrites (e.g. Malayalam "ḻ" → "zh")
// come from transliteration.searchRewrites in language.js.
const LONG_VOWELS = { 'ā': 'aa', 'ī': 'ii', 'ū': 'uu', 'ē': 'ee', 'ō': 'oo' };
const stripMarks = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function searchForms(sound) {
  const lower = sound.toLowerCase().normalize('NFC');
  let spelled = lower.replace(/[āīūēō]/g, (c) => LONG_VOWELS[c]);
  for (const [pattern, replacement] of TRANSLIT.searchRewrites || []) spelled = spelled.replace(pattern, replacement);
  return [lower, stripMarks(lower), stripMarks(spelled)];
}

const WORD_CATEGORIES = CONTENT.wordCategories || [];
const WORDS = (CONTENT.words || []).map((w) => {
  const syllables = (w.syllables || []).map(([text, sound]) => ({ text, sound }));
  if (syllables.map((s) => s.text).join('') !== w.text) {
    warnContent(`the syllables of "${w.text}" do not spell the word`);
  }
  const categoryIdx = WORD_CATEGORIES.indexOf(w.category);
  if (categoryIdx < 0) warnContent(`unknown word category "${w.category}" for "${w.text}"`);
  return {
    text: w.text,
    p: w.p || '',
    pv: w.pv || '',
    overrides: w.overrides || null,
    sound: w.sound,
    bridge: '', // filled in by refreshBridgeData()
    bridgeHtml: '',
    voiced: null,
    meaning: w.meaning,
    category: w.category,
    categoryIdx,
    syllables,
    note: w.note || '',
    // Everything the Words search matches against, separated by a character nobody types
    searchText: '',
    letterIdx: [], // letters needed to read the word (filled in by the learning-path section)
  };
});
const WORD_INDEX = new Map(WORDS.map((w, i) => [w.text, i]));

function refreshBridgeData() {
  syncTextVars();
  for (const it of ITEMS) {
    const opts = isCombining(it) ? { form: 'matra', combiningPrefix: '\u25CC' } : null;
    it.bridge = translitPlain(it, opts);
    it.bridgeHtml = translitHtml(it, opts);
    it.voiced = computeVoicedInfo(it, opts);
  }
  for (const w of WORDS) {
    w.bridge = translitPlain(w);
    w.bridgeHtml = translitHtml(w);
    w.voiced = computeVoicedInfo(w);
    const extraVoiced = [
      w.voiced.bridgeVoicedPlain ? w.voiced.bridgeVoicedPlain.toLowerCase() : '',
      ...(w.voiced.romanVoiced ? searchForms(w.voiced.romanVoiced) : []),
    ].filter(Boolean);
    w.searchText = [w.text, w.meaning.toLowerCase(), ...searchForms(w.sound), w.bridge.toLowerCase(), ...extraVoiced].join('\0');
  }
}

const RULES = (CONTENT.rules || []).map((r) => ({
  title: r.title,
  bridge: BRIDGE ? (r.bridge || '') : '',
  body: r.body,
  examples: (r.examples || []).map(([text, sound]) => ({ text, sound })),
}));

// Every letter's look-alikes from lookAlikeGroups, without duplicates (used for quiz distractors)
const CLUSTER_NEIGHBORS = ITEMS.map(() => []);
for (const group of CONTENT.lookAlikeGroups || []) {
  const members = group.map((ch) => letterIndex(ch, 'lookAlikeGroups')).filter((i) => i >= 0);
  for (const i of members) {
    for (const j of members) {
      if (i !== j && !CLUSTER_NEIGHBORS[i].includes(j)) CLUSTER_NEIGHBORS[i].push(j);
    }
  }
}

const QUIZ_POOLS = {
  // "signs" quiz: categories flagged signsQuiz in language.js
  signs: ITEMS.filter((x) => CATEGORY[x.category] && CATEGORY[x.category].signsQuiz).map((x) => x.idx),
  // letter quizzes: every letter that can stand alone
  nm: ITEMS.filter((x) => !isCombining(x)).map((x) => x.idx),
  wd: WORDS.map((_, i) => i)
};
const QUIZ_POOL_SETS = { nm: new Set(QUIZ_POOLS.nm) };

// --- Page set-up from the language pack (runs once, before event handlers are attached) ----------
// Fills every element marked data-text / data-text-placeholder / data-text-aria in index.html,
// builds controls whose options depend on the pack, and hides features the pack doesn't use.
function syncBridgeTexts() {
  const vars = {
    wordCount: WORDS.length,
    ruleCount: RULES.length,
    signCount: SYLLABLE_TABLE ? SYLLABLE_TABLE.signs.length : 0,
    baseNoun: (SYLLABLE_TABLE && SYLLABLE_TABLE.baseNoun) || 'letter',
  };
  vars.rulesPart = RULES.length ? t('wordsRulesPart', vars) : '';
  document.querySelectorAll('[data-text]').forEach((el) => { el.textContent = t(el.dataset.text, vars); });
  document.querySelectorAll('[data-text-placeholder]').forEach((el) => {
    el.placeholder = t(el.dataset.textPlaceholder, vars);
  });
  document.querySelectorAll('[data-text-aria]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.textAria, vars));
  });
  const on = hasBridge();
  document.body.classList.toggle('no-bridge', !on);
  $('mode-bridge').hidden = !on;
  if (!on && qMode === 'bridge') setQuizMode('g2s');
}

function buildLanguageUi() {
  refreshBridgeData();
  document.querySelectorAll('[data-version]').forEach((el) => { el.textContent = `v${APP_VERSION}`; });
  // Project name in the header; the language's own app name appears in the language menu
  document.title = `${LANG.appName ? `${LANG.appName} · ` : ''}${LANG.name} — ${PROJECT_NAME}`;
  $('brand-name').textContent = PROJECT_NAME;
  $('brand-long').textContent = ` — ${PROJECT_TAGLINE}`;
  document.querySelectorAll('.target').forEach((el) => el.setAttribute('lang', LANG.htmlLang || ''));

  // Optional features
  $('syllable-card').hidden = !SYLLABLE_TABLE || syllableBaseIdxOrNull() === null;
  if (SYLLABLE_TABLE) $('syllable-table-title').textContent = SYLLABLE_TABLE.title || 'Syllable table';
  $('subtab-vocab').textContent = `Vocabulary (${WORDS.length})`;
  $('subtab-rules').textContent = `Reading Rules (${RULES.length})`;
  $('subtab-rules').hidden = !RULES.length;
  $('mode-signs').hidden = !QUIZ_POOLS.signs.length;
  syncBridgeTexts();

  // Trace filters: All · Current stage · one per category that has letters · Due for review
  const usedCats = (LANG.categories || []).filter((c) => ITEMS.some((x) => x.category === c.id));
  $('trace-filter-pills').innerHTML = `<button class="pill active" data-tcat="all">All (${ITEMS.length})</button>`
    + '<button class="pill" data-tcat="unit" id="tcat-unit">Current stage</button>'
    + usedCats.map((c) => `<button class="pill" data-tcat="${escHtml(c.id)}">${escHtml(c.label || c.id)}</button>`).join('')
    + '<button class="pill" data-tcat="due">Due for review</button>';

  // "Daily new letters" choices
  $('new-limit-select').innerHTML = DAILY_NEW_OPTIONS
    .map((n) => `<option value="${n}">${n === ITEMS.length ? 'All' : `${n} / day`}</option>`).join('');

  buildLanguageMenu();
}
// --- Top-bar language menu -------------------------------------------------------------------------
// Lists the languages chosen on the language-selection page (core/loader.js), plus a link back to it.
// Letter counts come from saved progress, so they are refreshed (after saving) each time it opens.
function buildLanguageMenu() {
  const entry = PACK.entry || {};
  const accentOf = (l) => (l && l.accent) || 'var(--accent)';
  const badgeOf = (l) => (l && l.sample ? l.sample.split(/\s+/)[0] : (l && l.name ? l.name.charAt(0) : '?'));
  $('lang-switch').style.setProperty('--lang-accent', accentOf(entry));
  $('lang-btn-badge').textContent = LANG.brandMark || badgeOf(entry);
  $('lang-btn-name').textContent = LANG.name;
  $('lang-btn-native').textContent = LANG.nativeName && LANG.nativeName !== LANG.name ? LANG.nativeName : (LANG.appName || '');
  $('lang-btn').setAttribute('aria-label', `Language: ${LANG.name}. Change language`);
  const chosen = (window.ScriptStudio.chosen || []).filter(Boolean);
  const learned = window.ScriptStudio.lettersLearned || (() => 0);
  const items = chosen.map((l) => {
    const current = l.id === LANG.id;
    const n = learned(l.id);
    const progress = n ? `${n} letter${n === 1 ? '' : 's'} learned` : 'Not started yet';
    const native = l.nativeName && l.nativeName !== l.name ? `<span class="lang-item-native">${escHtml(l.nativeName)}</span>` : '';
    const badge = current ? (LANG.brandMark || badgeOf(l)) : badgeOf(l);
    return `<button type="button" class="lang-item${current ? ' current' : ''}" role="menuitemradio" aria-checked="${current}"`
      + ` data-lang="${escHtml(l.id)}" style="--lang-accent:${escHtml(accentOf(l))}">`
      + `<span class="lang-badge">${escHtml(badge)}</span>`
      + `<span class="lang-item-text"><span class="lang-item-name">${escHtml(l.name)}${native}</span>`
      + `<span class="lang-item-sub">${l.appName ? `${escHtml(l.appName)} · ` : ''}${progress}</span></span>`
      + '<svg class="lang-item-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
      + '</button>';
  }).join('');
  const others = (window.ScriptStudio.languages || []).length - chosen.length;
  $('lang-menu').innerHTML = '<div class="lang-menu-head">Your languages</div>' + items
    + '<div class="lang-menu-sep" role="separator"></div>'
    + '<button type="button" class="lang-item lang-add" role="menuitem" data-lang-choose="1">'
    + '<span class="lang-badge lang-badge-add" aria-hidden="true">+</span>'
    + '<span class="lang-item-text"><span class="lang-item-name">Add or change languages</span>'
    + `<span class="lang-item-sub">${others > 0 ? `${others} more available` : 'Choose which ones appear here'}</span></span></button>`;
}
function langMenuOpen() { return !$('lang-menu').hidden; }
function openLangMenu(focusFirst) {
  persistState(); // so the current language's letter count is up to date
  buildLanguageMenu();
  $('lang-menu').hidden = false;
  $('lang-btn').setAttribute('aria-expanded', 'true');
  const target = $('lang-menu').querySelector('.lang-item.current') || $('lang-menu').querySelector('.lang-item');
  if (focusFirst && target) target.focus();
}
function closeLangMenu(returnFocus) {
  if (!langMenuOpen()) return;
  $('lang-menu').hidden = true;
  $('lang-btn').setAttribute('aria-expanded', 'false');
  if (returnFocus) $('lang-btn').focus();
}
function switchLanguage(id) {
  if (id === LANG.id) { closeLangMenu(true); return; }
  persistState();
  try { localStorage.setItem(window.ScriptStudio.choiceKey, id); } catch (_) {}
  location.href = `${location.pathname}?lang=${encodeURIComponent(id)}`;
}
function initLanguageMenu() {
  $('lang-btn').addEventListener('click', () => (langMenuOpen() ? closeLangMenu(false) : openLangMenu(false)));
  $('lang-btn').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); openLangMenu(true); }
  });
  $('lang-menu').addEventListener('click', (e) => {
    const item = e.target.closest('.lang-item');
    if (!item) return;
    if (item.dataset.langChoose) {
      persistState();
      location.href = `${location.pathname}?choose`;
    } else switchLanguage(item.dataset.lang);
  });
  $('lang-menu').addEventListener('keydown', (e) => {
    const items = [...$('lang-menu').querySelectorAll('.lang-item')];
    const i = items.indexOf(document.activeElement);
    let next = -1;
    if (e.key === 'ArrowDown') next = (i + 1) % items.length;
    else if (e.key === 'ArrowUp') next = (i - 1 + items.length) % items.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = items.length - 1;
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeLangMenu(true); return; }
    else if (e.key === 'Tab') { closeLangMenu(false); return; }
    else return;
    e.preventDefault();
    e.stopPropagation();
    items[next].focus();
  });
  // Close when tapping elsewhere, or pressing Escape while the button has focus
  document.addEventListener('pointerdown', (e) => {
    if (langMenuOpen() && !$('lang-switch').contains(e.target)) closeLangMenu(false);
  });
  $('lang-btn').addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && langMenuOpen()) { e.preventDefault(); e.stopPropagation(); closeLangMenu(true); }
  });
}

function syllableBaseIdxOrNull() {
  return SYLLABLE_TABLE && ITEM_MAP[SYLLABLE_TABLE.defaultBase] ? ITEM_MAP[SYLLABLE_TABLE.defaultBase].idx : null;
}

// Local-midnight-safe cached day number & minute clock
let _cachedDay = 0, _dayStart = 0, _dayEnd = 0;
function todayDay() {
  const now = Date.now();
  if (now >= _dayStart && now < _dayEnd) return _cachedDay;
  const d = new Date(now);
  const y = d.getFullYear(), m = d.getMonth(), dt = d.getDate();
  _cachedDay = Math.floor(Date.UTC(y, m, dt) / DAY_MS);
  _dayStart = new Date(y, m, dt).getTime();
  _dayEnd = new Date(y, m, dt + 1).getTime();
  return _cachedDay;
}
const nowMinute = () => Math.floor(Date.now() / 60000); // minutes since 1970
function isoToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// --- SAVED PROGRESS ------------------------------------------------------------------------------
// The `state` object below is saved in the browser (localStorage) and in exported backups.
// In memory, cards / writing / mixups are keyed by letter index (position in ITEMS).
// When saved they are keyed by the letter itself, so editing content.js never mixes up progress.
// Each language keeps its own progress.
const STORAGE_KEY = `script-studio:${LANG.id}:progress`;
const APP_ID = 'script-studio';
const LEGACY = LANG.legacyProgress || null; // progress saved by older single-language builds
const SAVE_VERSION = 1;
const THEMES = ['system', 'light', 'dark'];
const ICON_THEMES = ['auto', 'light', 'dark'];
const PAD_POSITIONS = ['left', 'center', 'right'];
const THEME_KEY = 'lipishala-theme'; // shared light/dark theme across languages
const ICON_THEME_KEY = 'lipishala-icon-theme'; // shared light/dark app icon override across languages
const PAD_POS_KEY = 'lipishala-pad-pos'; // shared scratch pad layout on large screens
function saveThemePref(theme) {
  try {
    if (theme === 'system') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, theme);
  } catch (_) {}
}
function saveIconThemePref(iconTheme) {
  try {
    if (iconTheme === 'auto') localStorage.removeItem(ICON_THEME_KEY);
    else localStorage.setItem(ICON_THEME_KEY, iconTheme);
  } catch (_) {}
}
function savePadPosPref(pos) {
  try {
    if (pos === 'left') localStorage.removeItem(PAD_POS_KEY);
    else localStorage.setItem(PAD_POS_KEY, pos);
  } catch (_) {}
}
const TRACE_MODES = ['trace', 'memory'];
// "Daily new letters" choices; the last one ("All") is the number of letters in the pack
const DAILY_NEW_OPTIONS = Array.from(new Set([6, 12, 20, ITEMS.length])).sort((a, b) => a - b);

buildLanguageUi();
initLanguageMenu();

function defaultState() {
  let initialTheme = 'system';
  let initialIconTheme = 'auto';
  let initialPadPos = 'left';
  try {
    const pickerTheme = localStorage.getItem(THEME_KEY);
    if (pickerTheme === 'light' || pickerTheme === 'dark') initialTheme = pickerTheme;
    const savedIcon = localStorage.getItem(ICON_THEME_KEY);
    if (savedIcon === 'light' || savedIcon === 'dark') initialIconTheme = savedIcon;
    const savedPadPos = localStorage.getItem(PAD_POS_KEY);
    if (PAD_POSITIONS.includes(savedPadPos)) initialPadPos = savedPadPos;
  } catch (_) {}
  return {
    theme: initialTheme,
    iconTheme: initialIconTheme,
    dailyNewLimit: 12,
    streakDays: 0,
    lastActiveDay: 0, // day number (see todayDay) of the most recent practice
    today: {
      day: todayDay(),
      reviewed: 0, // flashcards graded today
      newIntroduced: 0, // new letters met today (goes below 0 after "Learn 8 more letters")
    },
    quiz: { answered: 0, correct: 0, bestStreak: 0 },
    prefs: {
      showBridge: true, // show the bridge script next to words
      showTransliteration: true,
      lookAlikeOptions: true, // quizzes pick wrong answers that look like the right one
      guideOpacity: 22, // %
      brushSize: 14, // px (relative to a 340px reference canvas)
      showGrid: true,
      traceMode: 'trace', // 'trace' over the guide, or write from 'memory'
      stylusOnly: false, // when a stylus is used, ignore finger/palm touches
      penPressure: true, // vary ink width using stylus pressure
      padPosition: initialPadPos, // 'left' | 'center' | 'right' (large screens only)
    },
    cards: {}, // letterIdx → see newCard()
    writing: {}, // letterIdx → see newWriting()
    wordWriting: {}, // wordIdx → see newWriting() (word practice scores)
    mixups: {}, // 'a_b' (letter indices, a < b) → times the two letters were confused (1–99)
    sessionDone: { day: 0, review: false, write: false, lookAlike: false }, // today's session steps
  };
}

// One flashcard per letter, created the first time the letter is reviewed or missed
function newCard() {
  return {
    box: 1, // Leitner box 1–5; higher boxes come back less often
    dueMinute: 0, // minute (see nowMinute) when the card is next due
    reviews: 0, // times graded in Review
    lapses: 0, // times forgotten ("Didn't know" or a quiz miss)
    introducedDay: 0, // day the letter was first introduced (0 = not yet)
  };
}

// Writing scores per letter (0–100)
function newWriting() {
  return { attempts: 0, bestTrace: 0, lastTrace: 0, bestMemory: 0 };
}

// Look-alike pairs are stored under one key whichever order the letters come in
const pairKey = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);

const clampInt = (v, lo, hi, fallback) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback;
};
const asBool = (v, fallback) => (typeof v === 'boolean' ? v : fallback);
// Nearest allowed "Daily new letters" value (e.g. 15 → 12)
const snapNewLimit = (v) =>
  DAILY_NEW_OPTIONS.reduce((best, o) => (Math.abs(o - v) < Math.abs(best - v) ? o : best), 12);

// In-memory state → plain object for localStorage / backup files
function toSaved(st) {
  const byLetter = (obj) => Object.fromEntries(Object.entries(obj).map(([i, v]) => [ITEMS[i].ch, v]));
  const byWord = (obj) => Object.fromEntries(Object.entries(obj).map(([i, v]) => [WORDS[i] ? WORDS[i].text : i, v]));
  const mixups = Object.fromEntries(Object.entries(st.mixups).map(([key, n]) => {
    const [a, b] = key.split('_').map(Number);
    return [`${ITEMS[a].ch}|${ITEMS[b].ch}`, n];
  }));
  return {
    app: APP_ID,
    version: SAVE_VERSION,
    language: LANG.id,
    ...st,
    cards: byLetter(st.cards),
    writing: byLetter(st.writing),
    wordWriting: byWord(st.wordWriting || {}),
    mixups,
  };
}

// Saved object → in-memory state, checking and clamping every value.
// Returns null if the object isn't progress saved by this version of the app.
// Also accepts progress from an older single-language build named in the pack's legacyProgress.
function fromSaved(raw) {
  if (!raw || typeof raw !== 'object' || raw.version !== SAVE_VERSION) return null;
  const current = raw.app === APP_ID && raw.language === LANG.id;
  const legacy = LEGACY && raw.app === LEGACY.appId && raw.language === undefined;
  if (!current && !legacy) return null;
  const st = defaultState();
  const letterIdx = (ch) => (ITEM_MAP[ch] ? ITEM_MAP[ch].idx : -1);

  st.theme = THEMES.includes(raw.theme) ? raw.theme : 'system';
  st.iconTheme = ICON_THEMES.includes(raw.iconTheme) ? raw.iconTheme : 'auto';
  st.dailyNewLimit = snapNewLimit(clampInt(raw.dailyNewLimit, 1, ITEMS.length, 12));
  st.streakDays = clampInt(raw.streakDays, 0, 1e6, 0);
  st.lastActiveDay = clampInt(raw.lastActiveDay, 0, 1e6, 0);

  const today = raw.today || {};
  st.today = {
    day: clampInt(today.day, 0, 1e6, todayDay()),
    reviewed: clampInt(today.reviewed, 0, 1e6, 0),
    newIntroduced: clampInt(today.newIntroduced, -ITEMS.length, 1e6, 0),
  };

  const quiz = raw.quiz || {};
  const answered = clampInt(quiz.answered, 0, 1e7, 0);
  st.quiz = {
    answered,
    correct: clampInt(quiz.correct, 0, answered, 0),
    bestStreak: clampInt(quiz.bestStreak, 0, 1e7, 0),
  };

  const prefs = Object.assign({}, raw.prefs || {});
  // Preferences renamed since an older build (declared by the pack's legacyProgress.renamedPrefs)
  for (const [oldName, newName] of Object.entries((LEGACY && LEGACY.renamedPrefs) || {})) {
    if (prefs[newName] === undefined && prefs[oldName] !== undefined) prefs[newName] = prefs[oldName];
  }
  const d = st.prefs;
  st.prefs = {
    showBridge: asBool(prefs.showBridge, d.showBridge),
    showTransliteration: asBool(prefs.showTransliteration, d.showTransliteration),
    lookAlikeOptions: asBool(prefs.lookAlikeOptions, d.lookAlikeOptions),
    guideOpacity: clampInt(prefs.guideOpacity, 0, 60, d.guideOpacity),
    brushSize: clampInt(prefs.brushSize, 6, 28, d.brushSize),
    showGrid: asBool(prefs.showGrid, d.showGrid),
    traceMode: TRACE_MODES.includes(prefs.traceMode) ? prefs.traceMode : d.traceMode,
    stylusOnly: asBool(prefs.stylusOnly, d.stylusOnly),
    penPressure: asBool(prefs.penPressure, d.penPressure),
    padPosition: PAD_POSITIONS.includes(prefs.padPosition) ? prefs.padPosition : d.padPosition,
  };

  for (const [ch, c] of Object.entries(raw.cards || {})) {
    const i = letterIdx(ch);
    if (i < 0 || !c || typeof c !== 'object') continue;
    st.cards[i] = {
      box: clampInt(c.box, 1, 5, 1),
      dueMinute: clampInt(c.dueMinute, 0, 1e9, 0),
      reviews: clampInt(c.reviews, 0, 1e6, 0),
      lapses: clampInt(c.lapses, 0, 1e6, 0),
      introducedDay: clampInt(c.introducedDay, 0, 1e6, 0),
    };
  }
  for (const [ch, w] of Object.entries(raw.writing || {})) {
    const i = letterIdx(ch);
    if (i < 0 || !w || typeof w !== 'object') continue;
    st.writing[i] = {
      attempts: clampInt(w.attempts, 0, 1e6, 0),
      bestTrace: clampInt(w.bestTrace, 0, 100, 0),
      lastTrace: clampInt(w.lastTrace, 0, 100, 0),
      bestMemory: clampInt(w.bestMemory, 0, 100, 0),
    };
  }
  for (const [text, w] of Object.entries(raw.wordWriting || {})) {
    const i = WORD_INDEX.get(text);
    if (i === undefined || !w || typeof w !== 'object') continue;
    st.wordWriting[i] = {
      attempts: clampInt(w.attempts, 0, 1e6, 0),
      bestTrace: clampInt(w.bestTrace, 0, 100, 0),
      lastTrace: clampInt(w.lastTrace, 0, 100, 0),
      bestMemory: clampInt(w.bestMemory, 0, 100, 0),
      practiced: asBool(w.practiced, false),
    };
  }
  for (const [pair, n] of Object.entries(raw.mixups || {})) {
    const [a, b] = String(pair).split('|').map(letterIdx);
    const count = clampInt(n, 0, 99, 0);
    if (a >= 0 && b >= 0 && a !== b && count > 0) st.mixups[pairKey(a, b)] = count;
  }
  const done = raw.sessionDone || {};
  st.sessionDone = {
    day: clampInt(done.day, 0, 1e6, 0),
    review: done.review === true,
    write: done.write === true,
    lookAlike: done.lookAlike === true,
  };
  return st;
}

// Starts a new day's counters after midnight. Returns true if the day changed.
function ensureToday(st = state) {
  const day = todayDay();
  if (st.today.day === day) return false;
  st.today = { day, reviewed: 0, newIntroduced: 0 };
  return true;
}

let state = loadState();
function loadState() {
  try {
    let raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null && LEGACY) raw = localStorage.getItem(LEGACY.storageKey); // one-time import
    const saved = fromSaved(JSON.parse(raw));
    if (saved) {
      ensureToday(saved);
      // Keep explicit theme & icon choices made globally (e.g. on the language picker or another pack)
      try {
        const pickerTheme = localStorage.getItem(THEME_KEY);
        if (pickerTheme === 'light' || pickerTheme === 'dark') saved.theme = pickerTheme;
        const savedIcon = localStorage.getItem(ICON_THEME_KEY);
        if (savedIcon === 'light' || savedIcon === 'dark') saved.iconTheme = savedIcon;
        const savedPadPos = localStorage.getItem(PAD_POS_KEY);
        if (PAD_POSITIONS.includes(savedPadPos)) saved.prefs.padPosition = savedPadPos;
      } catch (_) {}
      // Saved straight back so progress imported from a legacy key is kept under the new one
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(toSaved(saved))); } catch (_) {}
      return saved;
    }
  } catch (err) {
    console.warn('Saved progress could not be loaded; starting fresh.', err);
  }
  return defaultState();
}

let _saveTimer = 0;
function persistState() {
  if (_saveTimer) { clearTimeout(_saveTimer); _saveTimer = 0; }
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(toSaved(state))); } catch (_) {}
}
function scheduleSave() {
  if (_saveTimer) clearTimeout(_saveTimer);
  _saveTimer = setTimeout(persistState, 250);
}
function saveAndBadge() {
  persistState();
  updateBadges();
}

// Streak shown to the learner: drops to 0 once a full day has been missed.
function currentStreak() {
  return state.lastActiveDay && todayDay() - state.lastActiveDay <= 1 ? state.streakDays : 0;
}
function markActivity() {
  ensureToday();
  const day = todayDay();
  if (state.lastActiveDay === day) return;
  state.streakDays = state.lastActiveDay && day - state.lastActiveDay === 1 ? state.streakDays + 1 : 1;
  state.lastActiveDay = day;
}
// A letter is 'seen' once it has been reviewed or missed in a quiz.
const isSeen = (card) => !!card && (card.reviews > 0 || card.lapses > 0);
function getCard(idx) {
  return state.cards[idx] || (state.cards[idx] = newCard());
}
function getWriting(idx) {
  return state.writing[idx] || (state.writing[idx] = newWriting());
}
const bestTrace = (idx) => (state.writing[idx] ? state.writing[idx].bestTrace : 0);
const bestMemory = (idx) => (state.writing[idx] ? state.writing[idx].bestMemory : 0);
function newWordWriting() {
  return { ...newWriting(), practiced: false };
}
function getWordWriting(idx) {
  return state.wordWriting[idx] || (state.wordWriting[idx] = newWordWriting());
}
const bestWordTrace = (idx) => (state.wordWriting[idx] ? state.wordWriting[idx].bestTrace : 0);
const bestWordMemory = (idx) => (state.wordWriting[idx] ? state.wordWriting[idx].bestMemory : 0);

let _toastTimer = 0;
const toastEl = $('toast');
function toast(msg, ms = 2200) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
}

// --- THEME (light/dark; colours used for drawing are cached) -------------------------------------
let cachedGridCol = 'rgba(19,32,30,0.085)';
let cachedGuideCol = '#0e6f64';
let cachedInkCol = '#13201e';
let cachedFontTarget = 'system-ui,sans-serif'; // the language font stack (--font-target in fonts.css)
let currentTheme = 'light';
let currentTab = 'home';

function applyIconTheme() {
  const pref = state.iconTheme;
  const variant = pref === 'auto' ? currentTheme : pref;
  const svgHref = `icons/${variant}/icon.svg`;
  const pngHref = `icons/${variant}/icon-192.png`;
  const svg = $('favicon-svg');
  const png = $('favicon-png');
  const touch = $('apple-touch-icon');
  const preview = $('icon-preview');
  const brandLogo = $('brand-logo');
  const sel = $('icon-theme-select');
  const manifest = $('app-manifest');
  if (svg && svg.getAttribute('href') !== svgHref) svg.setAttribute('href', svgHref);
  if (png && png.getAttribute('href') !== pngHref) png.setAttribute('href', pngHref);
  if (touch && touch.getAttribute('href') !== pngHref) touch.setAttribute('href', pngHref);
  if (preview && preview.getAttribute('src') !== pngHref) preview.setAttribute('src', pngHref);
  if (brandLogo && brandLogo.getAttribute('src') !== pngHref) brandLogo.setAttribute('src', pngHref);
  if (sel) sel.value = pref;
  if (manifest) {
    const targetManifest = `manifest-${variant}.webmanifest`;
    if (manifest.getAttribute('href') !== targetManifest) manifest.setAttribute('href', targetManifest);
  }
}

const MOON_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
const SUN_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>';

function applyTheme() {
  const pref = state.theme;
  const dark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  currentTheme = dark ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', currentTheme);
  const meta = $('meta-theme');
  if (meta) meta.setAttribute('content', dark ? '#0d1114' : '#0e6f64');
  const sel = $('theme-select');
  if (sel) sel.value = pref;
  const qBtn = $('theme-quick-btn');
  if (qBtn) {
    const label = dark ? 'Switch to light theme' : 'Switch to dark theme';
    qBtn.innerHTML = dark ? SUN_ICON_SVG : MOON_ICON_SVG;
    qBtn.title = label;
    qBtn.setAttribute('aria-label', label);
  }
  applyIconTheme();
  const cs = getComputedStyle(document.documentElement);
  cachedGridCol = cs.getPropertyValue('--grid-col').trim();
  cachedGuideCol = cs.getPropertyValue('--guide-col').trim();
  cachedInkCol = cs.getPropertyValue('--ink-col').trim();
  cachedFontTarget = cs.getPropertyValue('--font-target').trim() || cachedFontTarget;
  tplShownKey = '';
  if (currentTab === 'trace') {
    renderTemplateCache(true);
    if (!heatActive) redrawUserStrokes();
  }
}
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if (state.theme === 'system') applyTheme();
});

const VIEWS = document.querySelectorAll('.view');
const NAV_BTNS = document.querySelectorAll('.nav-btn, .bnav-btn');
// --- TABS, BACK BUTTON AND BROWSER HISTORY -------------------------------------------------------
let navStack = [];
let navPos = 0;
let navApplying = false;
let histSynced = false;

const NAV_TAB_NAMES = {
  home: 'Home',
  review: 'Review',
  trace: 'Trace',
  matrix: 'Matrix',
  words: 'Words',
  quiz: 'Quiz',
};

function curWordsSub() {
  return $('subtab-rules').classList.contains('active') ? 'rules' : 'vocab';
}

function curQuizView() {
  if ($('quiz-active').style.display === 'block') return 'active';
  if ($('quiz-summary').style.display === 'block') return 'summary';
  return 'setup';
}

function isModalOpen() {
  return $('settings-modal').classList.contains('open');
}

function snapNow(overrides) {
  return Object.assign({
    isAppNav: 1,
    pos: navPos,
    tab: currentTab,
    sub: curWordsSub(),
    quizView: curQuizView(),
    traceIdx: traceIdx,
    padKind: padKind,
    wordIdx: padKind === 'word' ? wordIdx : 0,
    modal: isModalOpen(),
    scrollY: window.scrollY || 0,
  }, overrides || {});
}

function navHash(s) {
  let h = '#' + s.tab;
  if (s.tab === 'words' && s.sub === 'rules') h += '/rules';
  else if (s.tab === 'quiz' && s.quizView !== 'setup') h += '/' + s.quizView;
  if (s.modal) h += '/settings';
  return h;
}

function navLabel(s) {
  if (s.modal) return 'Settings';
  if (s.tab === 'words') return s.sub === 'rules' ? 'Reading Rules' : 'Vocabulary';
  if (s.tab === 'quiz') {
    if (s.quizView === 'active') return 'Active Quiz';
    if (s.quizView === 'summary') return 'Quiz Summary';
    return 'Quiz Setup';
  }
  return NAV_TAB_NAMES[s.tab] || 'Home';
}

function sameNav(a, b) {
  return a && b && a.tab === b.tab && a.sub === b.sub && a.quizView === b.quizView
    && a.padKind === b.padKind && a.wordIdx === b.wordIdx && !!a.modal === !!b.modal;
}

function isRootSnap(s) {
  return s.tab === 'home' && !s.modal;
}

function parseHash(raw) {
  const parts = String(raw || '').replace(/^#/, '').split('/').filter(Boolean);
  const modal = parts[parts.length - 1] === 'settings';
  if (modal) parts.pop();
  const tab = Object.prototype.hasOwnProperty.call(NAV_TAB_NAMES, parts[0]) ? parts[0] : 'home';
  const sub = tab === 'words' && parts[1] === 'rules' ? 'rules' : 'vocab';
  return {
    isAppNav: 1, pos: 0, tab, sub, quizView: 'setup', traceIdx: traceIdx,
    padKind: 'letter', wordIdx: 0, modal, scrollY: 0,
  };
}

function updateBackBtn() {
  const btn = $('back-btn');
  if (!btn) return;
  const cur = navStack[navPos];
  const hasPrev = navPos > 0;
  const canGoBack = hasPrev || (cur && !isRootSnap(cur));
  btn.hidden = !canGoBack;
  if (canGoBack) {
    const dest = hasPrev ? navLabel(navStack[navPos - 1]) : 'Home';
    const text = `Go back to ${dest}`;
    btn.title = text;
    btn.setAttribute('aria-label', text);
  }
}

function resetToHomeNav() {
  const homeSnap = {
    isAppNav: 1, pos: 0, tab: 'home', sub: 'vocab', quizView: 'setup', traceIdx,
    padKind: 'letter', wordIdx: 0, modal: false, scrollY: 0,
  };
  navStack = [homeSnap];
  navPos = 0;
  try {
    history.replaceState(homeSnap, '', '#home');
    histSynced = true;
  } catch (_) {
    histSynced = false;
  }
  updateBackBtn();
}

function saveCurrentScroll(y) {
  if (!navStack[navPos]) return;
  const sy = typeof y === 'number' ? y : (window.scrollY || 0);
  navStack[navPos] = Object.assign({}, navStack[navPos], { scrollY: sy });
  if (histSynced) {
    try { history.replaceState(navStack[navPos], '', navHash(navStack[navPos])); } catch (_) {}
  }
}

function pushNav(overrides, prevScroll) {
  if (navApplying) return;
  const next = snapNow(overrides);
  if (navStack[navPos] && sameNav(navStack[navPos], next)) {
    replaceNav(overrides);
    return;
  }
  saveCurrentScroll(prevScroll);
  navStack.length = navPos + 1;
  next.pos = navStack.length;
  next.scrollY = 0;
  navStack.push(next);
  navPos = next.pos;
  try {
    history.pushState(next, '', navHash(next));
    histSynced = true;
  } catch (_) {
    histSynced = false;
  }
  updateBackBtn();
}

function replaceNav(overrides) {
  if (navApplying) return;
  const next = snapNow(Object.assign({ pos: navPos }, overrides));
  navStack[navPos] = next;
  try {
    history.replaceState(next, '', navHash(next));
    histSynced = true;
  } catch (_) {
    histSynced = false;
  }
  updateBackBtn();
}

function setWordsSubtabDom(sub) {
  const rules = sub === 'rules';
  $('subtab-rules').classList.toggle('active', rules);
  $('subtab-vocab').classList.toggle('active', !rules);
  $('rules-pane').style.display = rules ? 'block' : 'none';
  $('vocab-pane').style.display = rules ? 'none' : 'block';
}

function setWordsSubtab(sub, opts) {
  const o = opts || {};
  setWordsSubtabDom(sub);
  if (!o.noPush) pushNav({ tab: 'words', sub, modal: false });
  if (!o.keepScroll) window.scrollTo({ top: 0, behavior: 'instant' });
}

function applyNav(s) {
  navApplying = true;
  try {
    if (s.modal) {
      if (!isModalOpen()) openSettings();
    } else if (isModalOpen()) {
      hideSettingsDom();
    }

    if (s.tab === 'words') setWordsSubtabDom(s.sub || 'vocab');

    const sWordIdx = typeof s.wordIdx === 'number' ? s.wordIdx : -1;
    const sWantWord = s.tab === 'trace' && s.padKind === 'word' && sWordIdx >= 0 && sWordIdx < WORDS.length;
    if (sWantWord) {
      if (s.tab === currentTab) {
        if (padKind !== 'word' || wordIdx !== sWordIdx) selectWordPad(sWordIdx, { noNav: true });
      } else {
        padKind = 'word';
        wordIdx = sWordIdx;
        syncPadKindDom();
        resetPadSurface();
        updateTraceMeta();
        syncTraceModeUI();
      }
    } else if (s.tab === 'trace') {
      if (typeof s.traceIdx === 'number' && (s.traceIdx !== traceIdx || padKind !== 'letter')) {
        selectTraceGlyph(s.traceIdx);
      } else if (padKind !== 'letter') {
        padKind = 'letter';
        syncPadKindDom();
        resetPadSurface();
        updateTraceMeta();
        syncTraceModeUI();
      }
    }

    if (s.tab !== currentTab) {
      switchTab(s.tab, { noPush: true, keepScroll: true, keepPad: s.tab === 'trace' });
    }

    if (s.tab === 'quiz') {
      const target = s.quizView === 'active' && qState ? 'active'
        : s.quizView === 'summary' && qState ? 'summary'
        : 'setup';
      if (target === 'setup' && qState && qState.session) qState.session = false;
      $('quiz-setup').style.display = target === 'setup' ? 'grid' : 'none';
      $('quiz-active').style.display = target === 'active' ? 'block' : 'none';
      $('quiz-summary').style.display = target === 'summary' ? 'block' : 'none';
      if (s.quizView !== target) {
        navStack[navPos] = Object.assign({}, navStack[navPos], { quizView: target });
        if (histSynced) {
          try { history.replaceState(navStack[navPos], '', navHash(navStack[navPos])); } catch (_) {}
        }
      }
    }

    updateBackBtn();
    if (!s.modal) {
      const targetY = s.scrollY || 0;
      requestAnimationFrame(() => window.scrollTo({ top: targetY, behavior: 'instant' }));
    }
  } finally {
    navApplying = false;
  }
}

function goBack() {
  if (navPos > 0) {
    if (histSynced) {
      history.back();
    } else {
      navPos -= 1;
      applyNav(navStack[navPos]);
    }
    return;
  }
  // Direct deep-link fallback (e.g., opened straight on #trace or #words/rules)
  const cur = navStack[navPos];
  if (cur && !isRootSnap(cur)) {
    const homeSnap = {
      isAppNav: 1, pos: 0, tab: 'home', sub: 'vocab', quizView: 'setup', traceIdx,
      padKind: 'letter', wordIdx: 0, modal: false, scrollY: 0,
    };
    navStack = [homeSnap];
    navPos = 0;
    applyNav(homeSnap);
    try { history.replaceState(homeSnap, '', '#home'); } catch (_) {}
  }
}

window.addEventListener('popstate', (e) => {
  const s = e.state && e.state.isAppNav ? e.state : parseHash(location.hash);
  if (typeof s.pos === 'number' && s.pos >= 0 && s.pos < navStack.length) {
    navPos = s.pos;
    navStack[navPos] = s;
  } else {
    navStack = [Object.assign({}, s, { pos: 0 })];
    navPos = 0;
  }
  applyNav(navStack[navPos]);
});

function initNavigation() {
  const initial = parseHash(location.hash);
  navStack = [initial];
  navPos = 0;
  try {
    history.replaceState(initial, '', navHash(initial));
    histSynced = true;
  } catch (_) {
    histSynced = false;
  }
  if (initial.tab === 'home') renderHome();
  if (initial.tab !== 'home' || initial.sub === 'rules' || initial.modal) {
    applyNav(initial);
  } else {
    updateBackBtn();
  }
  $('back-btn').addEventListener('click', goBack);
}

function switchTab(tab, opts) {
  const o = opts || {};
  const prevScroll = window.scrollY || 0;
  if (!o.keepPad && padKind !== 'letter') {
    padKind = 'letter';
    syncPadKindDom();
    resetPadSurface();
    updateTraceMeta();
    syncTraceModeUI();
  }
  if (currentTab === 'trace' && tab !== 'trace') {
    stopReplay();
    setTraceTool('draw');
    hideStylusCursor();
  }
  currentTab = tab;
  VIEWS.forEach((v) => v.classList.toggle('active', v.id === 'view-' + tab));
  NAV_BTNS.forEach((b) => {
    const on = b.dataset.tab === tab;
    b.classList.toggle('active', on);
    if (on) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  if (!o.keepScroll) window.scrollTo({ top: 0, behavior: 'instant' });
  if (tab === 'home') renderHome();
  else if (tab === 'review') renderReview();
  else if (tab === 'trace') {
    requestAnimationFrame(() => {
      const resized = resizeTraceCanvas();
      renderTemplateCache(resized);
      if (!heatActive) redrawUserStrokes();
    });
    if (padKind === 'letter') renderTracePicker();
  }
  else if (tab === 'matrix') renderMatrix();
  else if (tab === 'words') renderWordsAndRules();
  else if (tab === 'quiz') updateQuizMeta();
  renderSessionBar();
  if (o.noPush) return;
  // Tab-to-tab taps replace the history entry, so Back returns to Home instead of every tab visited.
  // Sub-screens (Reading Rules, a quiz in progress, Settings) still get their own entries.
  const cur = navStack[navPos];
  const plainTab = (s) => !!s && !s.modal && s.tab !== 'home' && s.sub !== 'rules' && s.quizView === 'setup';
  if (tab === 'home') {
    if (plainTab(cur) && navPos > 0 && isRootSnap(navStack[navPos - 1])) {
      goBack();
    } else {
      resetToHomeNav();
    }
  } else if (plainTab(cur)) replaceNav({ tab, modal: false });
  else pushNav({ tab, modal: false }, prevScroll);
}

// --- REVIEW (Leitner spaced-repetition flashcards) -----------------------------------------------
function humanInterval(min) {
  if (min < 60) { const m = Math.max(1, Math.round(min)); return `in ${m} min`; }
  if (min < 1440) { const hr = Math.round(min / 60); return `in ${hr} hour${hr === 1 ? '' : 's'}`; }
  const d = Math.round(min / 1440);
  return `in ${d} day${d === 1 ? '' : 's'}`;
}
// Next box and delay (minutes) for a card in `box` given a Review grade
function calcNextInterval(box, grade) {
  if (grade === GRADE.DIDNT_KNOW) return { box: 1, min: 10 };
  if (grade === GRADE.HARD) {
    return { box, min: box <= 1 ? 720 : Math.max(1440, Math.round(BOX_MIN[box] * 0.7)) };
  }
  if (grade === GRADE.KNEW_IT) {
    const nb = Math.min(5, box + 1);
    return { box: nb, min: BOX_MIN[nb] };
  }
  // Easy: jump two boxes, with extra time on top (30 days for a card already in box 5)
  const nb = Math.min(5, box + 2);
  const min = box === 5 ? 30 * MINUTES_PER_DAY : BOX_MIN[nb] + (nb === 5 ? 7 : 1) * MINUTES_PER_DAY;
  return { box: nb, min };
}

// New letters are introduced in learning-path order (optionally a chosen stage first)
function getQueues() {
  ensureToday();
  const now = nowMinute();
  const today = todayDay();
  const overdue = []; // due cards, plus letters introduced today but not yet graded
  let unseen = []; // letters never met, in learning-path order
  for (let k = 0; k < PATH_ORDER.length; k++) {
    const i = PATH_ORDER[k];
    const card = state.cards[i];
    if (isSeen(card)) {
      if (card.dueMinute <= now) overdue.push(i);
    } else if (card && card.introducedDay === today) {
      overdue.push(i);
    } else {
      unseen.push(i);
    }
  }
  const dueAt = (i) => (state.cards[i] ? state.cards[i].dueMinute : 0);
  overdue.sort((a, b) => dueAt(a) - dueAt(b));
  if (learnFocus >= 0) {
    const first = unseen.filter((i) => UNIT_OF[i] === learnFocus);
    if (!first.length) learnFocus = -1;
    else unseen = first.concat(unseen.filter((i) => UNIT_OF[i] !== learnFocus));
  }
  return { overdue, unseen };
}
function getDueQueue() {
  const { overdue, unseen } = getQueues();
  const allowed = Math.max(0, state.dailyNewLimit - state.today.newIntroduced);
  const fresh = unseen.slice(0, allowed);
  // When the learner taps "Learn" on a stage, meet that stage's letters before older reviews
  const focusFirst = learnFocus >= 0 && fresh.length && UNIT_OF[fresh[0]] === learnFocus;
  const queue = focusFirst ? fresh.concat(overdue) : overdue.concat(fresh);
  return { queue, unseenCount: unseen.length, overdueCount: overdue.length };
}

const dueTopEl = $('nav-due-top');
const dueMobEl = $('nav-due-mob');
const streakTagEl = $('streak-tag');
const todayTagEl = $('reviewed-today-tag');
function updateBadges(knownCount) {
  const count = knownCount !== undefined ? knownCount : getDueQueue().queue.length;
  const txt = count > 99 ? '99+' : String(count);
  const disp = count > 0 ? '' : 'none';
  dueTopEl.textContent = txt; dueTopEl.style.display = disp;
  dueMobEl.textContent = txt; dueMobEl.style.display = disp;
  streakTagEl.textContent = `Streak: ${currentStreak()}d`;
  todayTagEl.textContent = `Reviewed today: ${state.today.reviewed}`;
}

let boxNums = null, boxBars = null;
function renderLeitnerStrip() {
  if (!boxNums) {
    const names = ['New', 'Learning', 'Familiar', 'Strong', 'Mastered'];
    const labels = ['10 min', '1 day', '3 days', '7 days', '14+ days'];
    const strip = $('leitner-strip');
    strip.innerHTML = labels.map((lb, i) => `
      <div class="box-cell" title="Box ${i + 1}: ${names[i]} — shown again after about ${lb}">
        <div class="b-top"><span>Box ${i + 1}</span><span>${lb}</span></div>
        <div class="b-name">${names[i]}</div>
        <div class="b-num mono" data-bnum="${i}">0</div>
        <div class="box-bar"><i data-bbar="${i}" style="width:0%"></i></div>
      </div>`).join('');
    boxNums = Array.from(strip.querySelectorAll('[data-bnum]'));
    boxBars = Array.from(strip.querySelectorAll('[data-bbar]'));
  }
  const counts = [0, 0, 0, 0, 0];
  let notStarted = 0;
  for (let i = 0; i < ITEMS.length; i++) {
    const card = state.cards[i];
    if (!isSeen(card)) { notStarted++; continue; } // unseen letters are not in any box yet
    counts[card.box - 1]++;
  }
  $('strip-note').textContent = notStarted
    ? `${notStarted} of ${ITEMS.length} letters not started yet — a few are introduced each day`
    : `All ${ITEMS.length} letters started`;
  const inv = 100 / ITEMS.length;
  for (let i = 0; i < 5; i++) {
    boxNums[i].textContent = counts[i];
    boxBars[i].style.width = `${Math.round(counts[i] * inv)}%`;
  }
}

let activeSrsIdx = -1;
let srsRevealed = false;
const srsCardEl = $('srs-card'), srsEmptyEl = $('srs-empty');
const srsRevealWrap = $('srs-reveal-wrap'), srsAnswerEl = $('srs-answer');
const ivEls = [null, $('iv-1'), $('iv-2'), $('iv-3'), $('iv-4')];

function updateReviewTranslit(it) {
  const srsVoiced = it.voiced;
  const showRm = !!(srsVoiced && srsVoiced.romanDiff && !activeBridgeIds().includes('english'));
  $('srs-tr').innerHTML = showRm
    ? voicedPairHtml(escHtml(srsVoiced.romanOrtho), escHtml(srsVoiced.romanVoiced))
    : escHtml(it.sound);
  $('srs-bridge').innerHTML = srsVoiced && srsVoiced.bridgeDiff
    ? voicedPairHtml(it.bridgeHtml, srsVoiced.bridgeVoicedHtml)
    : it.bridgeHtml;
  const srsVNote = $('srs-voiced-note');
  if (srsVNote) {
    const showVNote = !!(srsVoiced && (showRm || (hasBridge() && srsVoiced.bridgeDiff)));
    srsVNote.innerHTML = showVNote ? VOICED_NOTE_HTML : '';
    srsVNote.hidden = !showVNote;
  }
}

function renderReview() {
  const inSession = session && session.step === 0;
  const queue = inSession ? session.queue : getDueQueue().queue;
  renderLeitnerStrip();
  if (inSession) updateBadges(); else updateBadges(queue.length);
  if (inSession && !queue.length) { finishSessionStep(true); return; }
  if (!queue.length) {
    srsCardEl.style.display = 'none';
    srsEmptyEl.style.display = 'block';
    activeSrsIdx = -1;
    return;
  }
  srsCardEl.style.display = 'flex';
  srsEmptyEl.style.display = 'none';
  activeSrsIdx = queue[0];
  srsRevealed = false;

  const it = ITEMS[activeSrsIdx];
  const card = state.cards[activeSrsIdx];
  const box = card ? card.box : 1;
  $('srs-cat').textContent = it.subgroup;
  const fresh = !isSeen(card);
  const BOX_NAMES = ['New', 'Learning', 'Familiar', 'Strong', 'Mastered'];
  $('srs-box').textContent = fresh
    ? `New letter · Stage ${UNIT_OF[activeSrsIdx] + 1}`
    : `Box ${box} · ${BOX_NAMES[box - 1]}`;
  $('srs-box').className = fresh ? 'tag tag-amber' : 'tag';
  const isSign = isCombining(it);
  if (fresh) $('srs-question').textContent = 'New letter — have a look';
  else if (isSign) $('srs-question').textContent = 'What sound does this sign add?';
  else $('srs-question').textContent = 'What sound does this make?';
  const hint = fresh
    ? 'You haven’t met this one yet. Tap Show answer to learn its sound.'
    : 'Say the sound aloud, then tap Show answer to check.';
  $('srs-hint').textContent = hint + (isSign ? ' The dotted circle ◌ marks where the consonant goes.' : '');
  $('srs-glyph').textContent = displayGlyph(it.ch);
  updateReviewTranslit(it);
  $('srs-ipa').textContent = it.ipa;
  $('srs-tip').textContent = it.tip;
  const ex = $('srs-example');
  const example = isSign && typeof LANG.signExample === 'function' ? LANG.signExample(it) : null;
  if (example) {
    ex.innerHTML = `With ${escHtml(example.base)} (${escHtml(example.baseSound)}): `
      + `<span class="target" lang="${escHtml(LANG.htmlLang)}">${escHtml(example.text)}</span> = <strong>${escHtml(example.sound)}</strong>`;
    ex.hidden = false;
  } else ex.hidden = true;
  const lookAlikeHtml = it.lookAlikeIdx
    .map((j) => `<span class="target" lang="${escHtml(LANG.htmlLang)}" title="${escHtml(ITEMS[j].sound)}">${escHtml(displayGlyph(ITEMS[j].ch))}</span>`)
    .join('');
  $('srs-look').innerHTML = it.lookAlikeIdx.length ? `Don’t confuse with: ${lookAlikeHtml}` : '';
  $('grade-q').textContent = fresh ? 'Ready to move on?' : 'How well did you remember it?';
  $('grade-help').textContent = fresh
    ? 'First time? Choose “Knew it” once the sound makes sense, '
      + 'or “Didn’t know” to see it again in 10 minutes.'
    : 'Be honest — this decides when you see it again.';
  srsRevealWrap.style.display = 'block';
  srsAnswerEl.classList.remove('open');

  for (let g = 1; g <= 4; g++) {
    ivEls[g].textContent = (g === 1 ? 'again ' : '') + humanInterval(calcNextInterval(box, g).min);
  }
}

function gradeSrs(grade) {
  if (activeSrsIdx < 0) return;
  ensureToday();
  const today = todayDay();
  const before = progressSnapshot();
  const graded = activeSrsIdx;
  const card = getCard(activeSrsIdx);
  const wasNew = !isSeen(card) && card.introducedDay !== today;
  const next = calcNextInterval(card.box, grade);
  card.box = next.box;
  card.dueMinute = nowMinute() + next.min;
  card.reviews++;
  if (grade === GRADE.DIDNT_KNOW) card.lapses++;
  if (wasNew) {
    card.introducedDay = today;
    state.today.newIntroduced++;
  } else if (!card.introducedDay) {
    card.introducedDay = today;
  }
  state.today.reviewed++;
  markActivity();
  persistState();
  announceProgress(before);
  if (session && session.step === 0 && session.queue[0] === graded) {
    session.queue.shift();
    if (grade === GRADE.DIDNT_KNOW && !session.again.has(graded)) {
      // Show a forgotten letter once more at the end of this session's review step
      session.again.add(graded);
      session.queue.push(graded);
    }
    else session.done++;
    renderSessionBar();
  }
  renderReview();
}

// --- TRACE: canvases, drawing and scoring --------------------------------------------------------
const DIST_GRID = 180;
const GRID_LEN = DIST_GRID * DIST_GRID;
const canvasStage = $('canvas-stage');
const tplCanvas = $('trace-template'), heatCanvas = $('trace-heat'), drawCanvas = $('trace-draw');
const tplCtx = tplCanvas.getContext('2d');
const heatCtx = heatCanvas.getContext('2d');
const drawCtx = (() => {
  try {
    return drawCanvas.getContext('2d', { desynchronized: true }) || drawCanvas.getContext('2d');
  } catch (_) {
    return drawCanvas.getContext('2d');
  }
})();
const stylusCursorEl = $('stylus-cursor');
const stylusBarEl = $('stylus-bar');
let penDetected = false;
let lastPenTime = -1e9;
let activePointerType = null;
let activePointerId = null;
let strokeStartTime = 0;
let hoverRect = null;
let hoverHideTimer = 0;
const HOVER_HIDE_MS = 350;

// Reusable offscreen buffers (allocated once, zero GC churn on glyph switch or analyze)
const evalCanvas = document.createElement('canvas');
evalCanvas.width = DIST_GRID;
evalCanvas.height = DIST_GRID;
const evalCtx = evalCanvas.getContext('2d', { willReadFrequently: true });
const tplCacheCanvas = document.createElement('canvas');
const tplCacheCtx = tplCacheCanvas.getContext('2d');
const tplMask = new Uint8Array(GRID_LEN);
const tplDist = new Float32Array(GRID_LEN);
const userMask = new Uint8Array(GRID_LEN);
const userDist = new Float32Array(GRID_LEN);
const heatImg = evalCtx.createImageData(DIST_GRID, DIST_GRID);

let traceCat = 'all';
let traceIdx = 0;
let padKind = 'letter'; // 'letter' (Tracing Studio) or 'word' (word writing pad)
let wordIdx = 0;
let traceStrokes = [];
let currentStroke = null;
let traceDrawing = false;
let traceTool = 'draw'; // 'draw' or 'erase'
let traceErasing = false;
let eraserLastX = 0, eraserLastY = 0;
const ERASER_DIAMETER_REF = 32; // px on the 340px reference stage
const ERASER_CURSOR_SIZE = 26; // px, matches the white eraser CSS cursor
let heatActive = false;
let replayRaf = 0;
let cachedMaskKey = '';
let tplCount = 0;
let tplCacheKey = '';
let tplShownKey = '';
let stageW = 340;
let stageH = 340;
let stageSize = 340;
let stageDpr = 1;
let stageRect = null;
let drawHead = 0;
let drawLastMidX = 0, drawLastMidY = 0;
let drawRaf = 0;

function getTraceFilteredItems() {
  if (traceCat === 'all') return ITEMS;
  if (traceCat === 'unit') {
    const stage = PATH_UNITS[traceUnit >= 0 ? traceUnit : currentUnit().index];
    return stage.letterIdx.map((i) => ITEMS[i]);
  }
  if (traceCat === 'due') {
    const { queue } = getDueQueue();
    return queue.length ? queue.map((i) => ITEMS[i]) : ITEMS.slice(0, 10);
  }
  return ITEMS.filter((x) => x.category === traceCat);
}

function resizeTraceCanvas() {
  const rect = canvasStage.getBoundingClientRect();
  const w = Math.round(rect.width);
  const h = Math.round(rect.height);
  if (w < 40 || h < 40) return false;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(w * dpr);
  const targetH = Math.round(h * dpr);
  let changed = w !== stageW || h !== stageH || dpr !== stageDpr
    || tplCanvas.width !== targetW || tplCanvas.height !== targetH;
  stageW = w;
  stageH = h;
  stageSize = Math.min(w, h);
  stageDpr = dpr;
  if (changed) {
    [tplCanvas, heatCanvas, drawCanvas].forEach((c) => {
      c.width = targetW;
      c.height = targetH;
    });
    tplCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    heatCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    tplShownKey = '';
    stageRect = null;
    if (heatActive) {
      evalCtx.putImageData(heatImg, 0, 0);
      heatCtx.clearRect(0, 0, w, h);
      heatCtx.drawImage(evalCanvas, 0, 0, w, h);
    }
  }
  return changed;
}

function computeChamferDist(mask, out) {
  const n = DIST_GRID;
  const INF = 1e6;
  const diag = 1.41421356;
  for (let i = 0; i < GRID_LEN; i++) out[i] = mask[i] ? 0 : INF;
  for (let y = 0; y < n; y++) {
    const row = y * n;
    for (let x = 0; x < n; x++) {
      const idx = row + x;
      let v = out[idx];
      if (x > 0 && out[idx - 1] + 1 < v) v = out[idx - 1] + 1;
      if (y > 0) {
        const up = idx - n;
        if (out[up] + 1 < v) v = out[up] + 1;
        if (x > 0 && out[up - 1] + diag < v) v = out[up - 1] + diag;
        if (x < n - 1 && out[up + 1] + diag < v) v = out[up + 1] + diag;
      }
      out[idx] = v;
    }
  }
  for (let y = n - 1; y >= 0; y--) {
    const row = y * n;
    for (let x = n - 1; x >= 0; x--) {
      const idx = row + x;
      let v = out[idx];
      if (x < n - 1 && out[idx + 1] + 1 < v) v = out[idx + 1] + 1;
      if (y < n - 1) {
        const dn = idx + n;
        if (out[dn] + 1 < v) v = out[dn] + 1;
        if (x < n - 1 && out[dn + 1] + diag < v) v = out[dn + 1] + diag;
        if (x > 0 && out[dn - 1] + diag < v) v = out[dn - 1] + diag;
      }
      out[idx] = v;
    }
  }
}

// --- TRACE: guide letter (positions from glyphs.js, drawn with the bundled font) -----------------
const GLYPH_DATA = PACK.glyphs || null; // languages/<id>/glyphs.js (optional)
const glyphPathCache = Object.create(null);

function getGlyphEntry(ch) {
  return GLYPH_DATA ? GLYPH_DATA[ch] || null : null;
}

function getGlyphPath(ch, g) {
  if (!g || !g.d || typeof Path2D !== 'function') return null;
  let p = glyphPathCache[ch];
  if (!p) {
    p = new Path2D(g.d);
    glyphPathCache[ch] = p;
  }
  return p;
}

function drawTemplateGlyph(ctx, ch, dim, color) {
  const g = getGlyphEntry(ch);
  ctx.fillStyle = color;
  if (g && g.d) {
    const p = getGlyphPath(ch, g);
    if (p) {
      ctx.save();
      ctx.scale(dim / 100, dim / 100);
      ctx.fill(p, 'evenodd');
      ctx.restore();
      return g;
    }
  }
  if (g && typeof g.em === 'number' && typeof g.ox === 'number' && typeof g.oy === 'number') {
    ctx.font = `400 ${g.em * dim}px ${cachedFontTarget}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(ch, g.ox * dim, g.oy * dim);
    return g;
  }
  const fontSize = ch.length >= 2 ? dim * 0.50 : dim * 0.60;
  ctx.font = `600 ${fontSize}px ${cachedFontTarget}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(displayGlyph(ch), dim * 0.5, dim * 0.52);
  return null;
}

// Word guides use the language font: fitted to the wide pad, centred horizontally and vertically.
function wordGuideMetrics(ctx, text, w, h) {
  const ref = 100;
  ctx.save();
  ctx.font = `600 ${ref}px ${cachedFontTarget}`;
  const m = ctx.measureText(text);
  const asc = m.actualBoundingBoxAscent || ref * 0.72;
  const desc = m.actualBoundingBoxDescent || ref * 0.24;
  ctx.restore();
  const widthRatio = m.width || ref;
  const heightRatio = Math.max(ref * 0.5, asc + desc);
  const fs = Math.min((w * 0.86) / widthRatio * ref, (h * 0.58) / heightRatio * ref);
  return { fs: Math.max(8, fs), ascRatio: asc / ref, descRatio: desc / ref };
}

function drawWordGuide(ctx, text, w, h, color) {
  if (!text) return;
  const metrics = wordGuideMetrics(ctx, text, w, h);
  const fs = metrics.fs;
  const asc = fs * metrics.ascRatio;
  const desc = fs * metrics.descRatio;
  const y = h * 0.5 + (asc - desc) / 2;
  ctx.save();
  ctx.font = `600 ${fs}px ${cachedFontTarget}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, w * 0.5, y);
  ctx.restore();
}

function drawWordGrid(ctx, w, h, color) {
  const insetX = w * 0.04;
  const insetY = h * 0.12;
  const boxW = w - insetX * 2;
  const boxH = h - insetY * 2;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.setLineDash([5, 6]);
  ctx.beginPath();
  ctx.moveTo(w * 0.5, insetY);
  ctx.lineTo(w * 0.5, h - insetY);
  ctx.moveTo(insetX, h * 0.30);
  ctx.lineTo(w - insetX, h * 0.30);
  ctx.moveTo(insetX, h * 0.70);
  ctx.lineTo(w - insetX, h * 0.70);
  ctx.stroke();
  ctx.setLineDash([]);
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(insetX, insetY, boxW, boxH, Math.min(w, h) * 0.07);
    ctx.stroke();
  } else {
    ctx.strokeRect(insetX, insetY, boxW, boxH);
  }
  ctx.restore();
}

function captureMaskFromEval() {
  const n = DIST_GRID;
  const img = evalCtx.getImageData(0, 0, n, n).data;
  let count = 0;
  for (let i = 0; i < GRID_LEN; i++) {
    const on = img[i * 4 + 3] > 60 ? 1 : 0;
    tplMask[i] = on;
    count += on;
  }
  tplCount = count;
  computeChamferDist(tplMask, tplDist);
}

function buildMaskForGlyph(idx) {
  const n = DIST_GRID;
  const ch = ITEMS[idx].ch;
  evalCtx.setTransform(1, 0, 0, 1, 0, 0);
  evalCtx.clearRect(0, 0, n, n);
  drawTemplateGlyph(evalCtx, ch, n, '#000');
  captureMaskFromEval();
}

function buildMaskForWord(idx) {
  const n = DIST_GRID;
  const word = WORDS[idx];
  evalCtx.setTransform(1, 0, 0, 1, 0, 0);
  evalCtx.clearRect(0, 0, n, n);
  if (word) {
    evalCtx.save();
    evalCtx.scale(n / Math.max(1, stageW), n / Math.max(1, stageH));
    drawWordGuide(evalCtx, word.text, stageW, stageH, '#000');
    evalCtx.restore();
  }
  captureMaskFromEval();
}

function currentMaskKey() {
  if (padKind === 'word') return `w:${wordIdx}:${stageW}x${stageH}`;
  return `l:${traceIdx}`;
}

function buildMaskForCurrentPad() {
  if (padKind === 'word') buildMaskForWord(wordIdx);
  else buildMaskForGlyph(traceIdx);
  cachedMaskKey = currentMaskKey();
}

function renderTemplateCache(force = false) {
  const w = stageW;
  const h = stageH;
  const dpr = stageDpr;
  const grid = state.prefs.showGrid;
  const op = guideOpacity();
  const kindKey = padKind === 'word' ? `w${wordIdx}` : `l${traceIdx}`;
  const key = `${kindKey}|${w}x${h}|${dpr}|${currentTheme}|${grid}|${op}`;

  if (cachedMaskKey !== currentMaskKey()) buildMaskForCurrentPad();
  if (!force && tplShownKey === key) return;

  if (tplCacheKey !== key || tplCacheCanvas.width !== tplCanvas.width || tplCacheCanvas.height !== tplCanvas.height) {
    tplCacheCanvas.width = tplCanvas.width;
    tplCacheCanvas.height = tplCanvas.height;
    tplCacheCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    tplCacheCtx.clearRect(0, 0, w, h);

    if (grid) {
      if (padKind === 'word') {
        drawWordGrid(tplCacheCtx, w, h, cachedGridCol);
      } else {
        const size = stageSize;
        tplCacheCtx.strokeStyle = cachedGridCol;
        tplCacheCtx.lineWidth = 1;
        tplCacheCtx.setLineDash([5, 6]);
        tplCacheCtx.beginPath();
        tplCacheCtx.moveTo(size * 0.5, 0); tplCacheCtx.lineTo(size * 0.5, size);
        tplCacheCtx.moveTo(0, size * 0.5); tplCacheCtx.lineTo(size, size * 0.5);
        tplCacheCtx.moveTo(size * 0.18, size * 0.24); tplCacheCtx.lineTo(size * 0.82, size * 0.24);
        tplCacheCtx.moveTo(size * 0.18, size * 0.76); tplCacheCtx.lineTo(size * 0.82, size * 0.76);
        tplCacheCtx.stroke();
        tplCacheCtx.setLineDash([]);
        tplCacheCtx.strokeRect(size * 0.12, size * 0.12, size * 0.76, size * 0.76);
      }
    }
    if (op > 0) {
      if (padKind === 'word') {
        const word = WORDS[wordIdx];
        tplCacheCtx.save();
        tplCacheCtx.globalAlpha = op / 100;
        if (word) drawWordGuide(tplCacheCtx, word.text, w, h, cachedGuideCol);
        tplCacheCtx.restore();
      } else {
        const size = stageSize;
        const ch = ITEMS[traceIdx].ch;
        tplCacheCtx.save();
        tplCacheCtx.globalAlpha = op / 100;
        const g = drawTemplateGlyph(tplCacheCtx, ch, size, cachedGuideCol);
        if (g && typeof g.slotX === 'number') {
          const sw = size * 0.08;
          const sh = size * 0.24;
          const sx = g.slotX * size - sw * 0.5;
          const sy = size * 0.50 - sh * 0.5;
          tplCacheCtx.globalAlpha = (op / 100) * 0.45;
          tplCacheCtx.strokeStyle = cachedGuideCol;
          tplCacheCtx.lineWidth = Math.max(1, size * 0.004);
          tplCacheCtx.setLineDash([4, 4]);
          if (typeof tplCacheCtx.roundRect === 'function') {
            tplCacheCtx.beginPath();
            tplCacheCtx.roundRect(sx, sy, sw, sh, size * 0.02);
            tplCacheCtx.stroke();
          } else {
            tplCacheCtx.strokeRect(sx, sy, sw, sh);
          }
        }
        tplCacheCtx.restore();
      }
    }
    tplCacheKey = key;
  }
  tplCtx.clearRect(0, 0, w, h);
  tplCtx.drawImage(tplCacheCanvas, 0, 0, w, h);
  tplShownKey = key;
}

function baseBrushWidth(scale = stageSize) {
  return (state.prefs.brushSize / 340) * scale;
}
function pressureWidth(pressure, baseWidth, forEval = false) {
  const p = typeof pressure === 'number' && Number.isFinite(pressure) ? Math.max(0, Math.min(1, pressure)) : 0.5;
  const mult = forEval ? (0.65 + p * 0.60) : (0.55 + p * 0.80);
  return baseWidth * mult;
}
function markPenDetected() {
  lastPenTime = performance.now();
  if (!penDetected) {
    penDetected = true;
    if (stylusBarEl) stylusBarEl.hidden = false;
  }
}
function hideStylusCursor() {
  if (hoverHideTimer) { clearTimeout(hoverHideTimer); hoverHideTimer = 0; }
  hoverRect = null;
  if (stylusCursorEl) stylusCursorEl.classList.remove('visible', 'eraser', 'eraser-press');
}
// Some tablets stop sending pen hover events when the stylus lifts away instead of firing pointerleave.
function scheduleHoverHide() {
  if (hoverHideTimer) clearTimeout(hoverHideTimer);
  hoverHideTimer = setTimeout(() => {
    hoverHideTimer = 0;
    hideStylusCursor();
  }, HOVER_HIDE_MS);
}
function eraserDiameter(scale = stageSize) {
  return Math.max(14, (ERASER_DIAMETER_REF / 340) * scale);
}
function showStylusCursor(x, y) {
  if (!stylusCursorEl) return;
  // Draw and erase hover rings share the same brush-sized diameter.
  const d = Math.max(6, Math.round(baseBrushWidth()));
  stylusCursorEl.style.width = `${d}px`;
  stylusCursorEl.style.height = `${d}px`;
  stylusCursorEl.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
  stylusCursorEl.classList.remove('eraser-press');
  stylusCursorEl.classList.toggle('eraser', traceTool === 'erase');
  stylusCursorEl.classList.add('visible');
  scheduleHoverHide();
}
// Native CSS cursors disappear while a pen/touch is in contact, so draw the white eraser symbol in
// the DOM during an active erase stroke.
function showEraserPressCursor(x, y) {
  if (!stylusCursorEl) return;
  if (hoverHideTimer) { clearTimeout(hoverHideTimer); hoverHideTimer = 0; }
  stylusCursorEl.style.width = `${ERASER_CURSOR_SIZE}px`;
  stylusCursorEl.style.height = `${ERASER_CURSOR_SIZE}px`;
  stylusCursorEl.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
  stylusCursorEl.classList.remove('eraser');
  stylusCursorEl.classList.add('eraser-press', 'visible');
}
function resetActiveStroke() {
  if (activePointerId !== null) {
    try { drawCanvas.releasePointerCapture(activePointerId); } catch (_) {}
  }
  drawCanvas.classList.remove('erasing');
  traceDrawing = false;
  traceErasing = false;
  activePointerType = null;
  activePointerId = null;
  if (drawRaf) { cancelAnimationFrame(drawRaf); drawRaf = 0; }
  currentStroke = null;
  stageRect = null;
}
function undoLastStroke(fromEraser = false) {
  if (!traceStrokes.length && !heatActive) return;
  stopReplay();
  if (heatActive) { clearHeatOverlay(); clearHeatScores(); redrawUserStrokes(); return; }
  traceStrokes.pop();
  clearHeatScores();
  redrawUserStrokes();
  if (fromEraser) toast('Erased last stroke.', 1400);
}
// --- TRACE: area eraser (normalized stage coordinates) --------------------------------------------
// Removes the portions of strokes inside the eraser circle and splits a stroke when the erased
// area cuts through its middle. Segments are clipped too, so sparse fast strokes erase cleanly.
function copyStrokeMeta(from, to) {
  if (from.pen) to.pen = true;
  if (from.hasPressure) to.hasPressure = true;
  return to;
}
// Eraser geometry works in stage pixels so it stays circular on the wide word pad.
function strokePointDistSq(pt, x, y) {
  const dx = pt.x * stageW - x, dy = pt.y * stageH - y;
  return dx * dx + dy * dy;
}
// Returns the [0, 1] parameter range where segment a→b lies inside the eraser circle, if any.
function segmentCircleRange(a, b, x, y, r2) {
  const ax = a.x * stageW, ay = a.y * stageH;
  const bx = b.x * stageW, by = b.y * stageH;
  const dx = bx - ax, dy = by - ay;
  const fx = ax - x, fy = ay - y;
  const aa = dx * dx + dy * dy;
  if (aa === 0) return null;
  const bb = 2 * (fx * dx + fy * dy);
  const cc = fx * fx + fy * fy - r2;
  const disc = bb * bb - 4 * aa * cc;
  if (disc <= 0) return null;
  const root = Math.sqrt(disc);
  const lo = Math.max(0, (-bb - root) / (2 * aa));
  const hi = Math.min(1, (-bb + root) / (2 * aa));
  return lo < hi ? [lo, hi] : null;
}
function strokeTouchesEraser(stroke, x, y, r2) {
  if (!stroke.length) return false;
  if (strokePointDistSq(stroke[0], x, y) < r2) return true;
  for (let i = 1; i < stroke.length; i++) {
    if (strokePointDistSq(stroke[i], x, y) < r2) return true;
    if (segmentCircleRange(stroke[i - 1], stroke[i], x, y, r2)) return true;
  }
  return false;
}
function interpolateStrokePoint(a, b, t) {
  const pt = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  if (a.p !== undefined || b.p !== undefined) {
    const pa = typeof a.p === 'number' ? a.p : 0.5;
    const pb = typeof b.p === 'number' ? b.p : 0.5;
    pt.p = pa + (pb - pa) * t;
  }
  return pt;
}
function clipStrokeOutsideCircle(stroke, x, y, r2) {
  const pieces = [];
  let piece = null;
  const addPoint = (pt) => {
    if (!piece) {
      piece = copyStrokeMeta(stroke, []);
      pieces.push(piece);
    }
    piece.push(pt);
  };
  const endPiece = () => { piece = null; };
  const first = stroke[0];
  if (strokePointDistSq(first, x, y) >= r2) addPoint(first);
  for (let i = 1; i < stroke.length; i++) {
    const a = stroke[i - 1], b = stroke[i];
    const range = segmentCircleRange(a, b, x, y, r2);
    if (!range) {
      if (strokePointDistSq(b, x, y) < r2) {
        endPiece();
      } else {
        if (!piece) addPoint(a); // segment starts on the circle boundary
        addPoint(b);
      }
      continue;
    }
    const lo = range[0], hi = range[1];
    if (lo > 1e-6) addPoint(interpolateStrokePoint(a, b, lo));
    endPiece();
    if (hi < 1 - 1e-6) {
      addPoint(interpolateStrokePoint(a, b, hi));
      addPoint(b);
    }
  }
  return pieces;
}
function eraseStrokesAtPx(x, y, r2) {
  if (!traceStrokes.length) return false;
  let next = null;
  let changed = false;
  for (let i = 0; i < traceStrokes.length; i++) {
    const stroke = traceStrokes[i];
    if (!strokeTouchesEraser(stroke, x, y, r2)) {
      if (next) next.push(stroke);
      continue;
    }
    if (!next) next = traceStrokes.slice(0, i);
    changed = true;
    const pieces = clipStrokeOutsideCircle(stroke, x, y, r2);
    for (let j = 0; j < pieces.length; j++) next.push(pieces[j]);
  }
  if (changed) traceStrokes = next;
  return changed;
}
function eraseStrokesAlong(x0, y0, x1, y1) {
  const r = eraserDiameter() / 2;
  const r2 = r * r;
  const X0 = x0 * stageW, Y0 = y0 * stageH;
  const X1 = x1 * stageW, Y1 = y1 * stageH;
  const dist = Math.hypot(X1 - X0, Y1 - Y0);
  const steps = Math.max(1, Math.ceil(dist / Math.max(r * 0.6, 1)));
  let changed = false;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (eraseStrokesAtPx(X0 + (X1 - X0) * t, Y0 + (Y1 - Y0) * t, r2)) changed = true;
  }
  return changed;
}
function strokeUsesPressure(s) {
  return !!(s && s.pen && state.prefs.penPressure && s.hasPressure);
}

function setDrawStyle(width) {
  drawCtx.strokeStyle = cachedInkCol;
  drawCtx.lineWidth = typeof width === 'number' ? width : baseBrushWidth();
  drawCtx.lineCap = 'round';
  drawCtx.lineJoin = 'round';
}

function drawSmoothStroke(ctx, s, scaleX, scaleY, limit, forEval = false, stopAtMid = false) {
  const len = s.length;
  if (!len) return 0;
  const brushScale = Math.min(scaleX, scaleY);
  const baseW = forEval ? Math.max(4, baseBrushWidth(brushScale)) : baseBrushWidth(brushScale);
  const usePressure = strokeUsesPressure(s);
  const end = limit !== null ? Math.min(len, limit) : len;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (!usePressure) {
    ctx.lineWidth = baseW;
    ctx.beginPath();
    const x0 = s[0].x * scaleX, y0 = s[0].y * scaleY;
    ctx.moveTo(x0, y0);
    if (end === 1) {
      ctx.lineTo(x0 + 0.1, y0 + 0.1);
      ctx.stroke();
      return 1;
    }
    for (let i = 1; i < end; i++) {
      const p = s[i - 1], c = s[i];
      ctx.quadraticCurveTo(p.x * scaleX, p.y * scaleY, (p.x + c.x) * 0.5 * scaleX, (p.y + c.y) * 0.5 * scaleY);
    }
    if (end === len && !stopAtMid) {
      const last = s[len - 1];
      ctx.lineTo(last.x * scaleX, last.y * scaleY);
    }
    ctx.stroke();
    return end;
  }
  // Pressure-sensitive pen stroke: draw smooth rounded midpoint segments with variable width
  let lx = s[0].x * scaleX, ly = s[0].y * scaleY;
  if (end === 1) {
    ctx.lineWidth = Math.max(forEval ? 4 : 1, pressureWidth(s[0].p, baseW, forEval));
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx + 0.1, ly + 0.1);
    ctx.stroke();
    return 1;
  }
  for (let i = 1; i < end; i++) {
    const p = s[i - 1], c = s[i];
    const mx = (p.x + c.x) * 0.5 * scaleX;
    const my = (p.y + c.y) * 0.5 * scaleY;
    const avgP = ((p.p ?? 0.5) + (c.p ?? 0.5)) * 0.5;
    ctx.lineWidth = Math.max(forEval ? 4 : 1, pressureWidth(avgP, baseW, forEval));
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.quadraticCurveTo(p.x * scaleX, p.y * scaleY, mx, my);
    ctx.stroke();
    lx = mx;
    ly = my;
  }
  if (end === len && !stopAtMid) {
    const last = s[len - 1];
    ctx.lineWidth = Math.max(forEval ? 4 : 1, pressureWidth(last.p, baseW, forEval));
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(last.x * scaleX, last.y * scaleY);
    ctx.stroke();
  }
  return end;
}

function redrawUserStrokes(limitPoints = null, stopCurrentAtMid = false) {
  drawCtx.clearRect(0, 0, stageW, stageH);
  setDrawStyle();
  let drawn = 0;
  for (let k = 0; k < traceStrokes.length; k++) {
    const rem = limitPoints !== null ? limitPoints - drawn : null;
    if (rem !== null && rem <= 0) return;
    drawn += drawSmoothStroke(drawCtx, traceStrokes[k], stageW, stageH, rem, false);
  }
  if (currentStroke && (limitPoints === null || drawn < limitPoints)) {
    drawSmoothStroke(
      drawCtx,
      currentStroke,
      stageW,
      stageH,
      limitPoints !== null ? limitPoints - drawn : null,
      false,
      stopCurrentAtMid
    );
  }
}

function flushLiveStroke() {
  drawRaf = 0;
  if (!currentStroke || drawHead >= currentStroke.length) return;
  const s = currentStroke;
  const scaleX = stageW, scaleY = stageH;
  const baseW = baseBrushWidth(stageSize);
  const usePressure = strokeUsesPressure(s);
  // If real pressure arrived after the initial uniform dot, redraw once up to the latest midpoint
  if (usePressure && !s.renderedWithPressure) {
    s.renderedWithPressure = true;
    redrawUserStrokes(null, true);
    const last = s[s.length - 1];
    drawLastMidX = s.length > 1 ? (s[s.length - 2].x + last.x) * 0.5 * scaleX : last.x * scaleX;
    drawLastMidY = s.length > 1 ? (s[s.length - 2].y + last.y) * 0.5 * scaleY : last.y * scaleY;
    drawHead = s.length;
    return;
  }
  if (!usePressure) {
    setDrawStyle(baseW);
    drawCtx.beginPath();
    drawCtx.moveTo(drawLastMidX, drawLastMidY);
    for (let i = drawHead; i < s.length; i++) {
      const p = s[i - 1], c = s[i];
      const mx = (p.x + c.x) * 0.5 * scaleX;
      const my = (p.y + c.y) * 0.5 * scaleY;
      drawCtx.quadraticCurveTo(p.x * scaleX, p.y * scaleY, mx, my);
      drawLastMidX = mx;
      drawLastMidY = my;
    }
    drawCtx.stroke();
  } else {
    drawCtx.strokeStyle = cachedInkCol;
    drawCtx.lineCap = 'round';
    drawCtx.lineJoin = 'round';
    for (let i = drawHead; i < s.length; i++) {
      const p = s[i - 1], c = s[i];
      const mx = (p.x + c.x) * 0.5 * scaleX;
      const my = (p.y + c.y) * 0.5 * scaleY;
      const avgP = ((p.p ?? 0.5) + (c.p ?? 0.5)) * 0.5;
      drawCtx.lineWidth = Math.max(1, pressureWidth(avgP, baseW, false));
      drawCtx.beginPath();
      drawCtx.moveTo(drawLastMidX, drawLastMidY);
      drawCtx.quadraticCurveTo(p.x * scaleX, p.y * scaleY, mx, my);
      drawCtx.stroke();
      drawLastMidX = mx;
      drawLastMidY = my;
    }
  }
  drawHead = s.length;
}

function clearHeatOverlay() {
  if (!heatActive) return;
  heatCtx.clearRect(0, 0, stageW, stageH);
  heatActive = false;
}

function clearHeatScores() {
  $('hs-overall').textContent = '—';
  $('hs-cov').textContent = '—';
  $('hs-prec').textContent = '—';
}

function stopReplay() {
  if (replayRaf) { cancelAnimationFrame(replayRaf); replayRaf = 0; }
}

function analyzeTrace() {
  const isWord = padKind === 'word';
  if (!traceStrokes.length) {
    toast(isWord ? 'Draw the word first, then tap Analyze.' : 'Draw the letter first, then tap Analyze.');
    return;
  }
  stopReplay();
  if (cachedMaskKey !== currentMaskKey()) buildMaskForCurrentPad();

  const n = DIST_GRID;
  evalCtx.setTransform(1, 0, 0, 1, 0, 0);
  evalCtx.clearRect(0, 0, n, n);
  evalCtx.lineWidth = Math.max(4, baseBrushWidth(n));
  evalCtx.lineCap = 'round';
  evalCtx.lineJoin = 'round';
  evalCtx.strokeStyle = '#000';
  for (let k = 0; k < traceStrokes.length; k++) {
    drawSmoothStroke(evalCtx, traceStrokes[k], n, n, null, true);
  }

  const uData = evalCtx.getImageData(0, 0, n, n).data;
  const hd = heatImg.data;
  hd.fill(0);
  const innerR = 4.5, outerR = 11.5;
  let uCount = 0, onPath = 0, nearPath = 0;

  for (let i = 0; i < GRID_LEN; i++) {
    if (uData[i * 4 + 3] > 60) {
      userMask[i] = 1;
      uCount++;
      const dist = tplDist[i];
      const p = i * 4;
      if (dist <= innerR) {
        onPath++;
        hd[p] = 22; hd[p + 1] = 163; hd[p + 2] = 74; hd[p + 3] = 215;
      } else if (dist <= outerR) {
        nearPath++;
        hd[p] = 245; hd[p + 1] = 158; hd[p + 2] = 11; hd[p + 3] = 205;
      } else {
        hd[p] = 239; hd[p + 1] = 68; hd[p + 2] = 68; hd[p + 3] = 205;
      }
    } else {
      userMask[i] = 0;
    }
  }

  computeChamferDist(userMask, userDist);
  let covered = 0;
  for (let i = 0; i < GRID_LEN; i++) {
    if (tplMask[i]) {
      if (userDist[i] <= 7.0) covered++;
      else if (!userMask[i]) {
        const p = i * 4;
        hd[p] = 14; hd[p + 1] = 165; hd[p + 2] = 164; hd[p + 3] = 145;
      }
    }
  }

  evalCtx.putImageData(heatImg, 0, 0);
  heatCtx.clearRect(0, 0, stageW, stageH);
  heatCtx.drawImage(evalCanvas, 0, 0, stageW, stageH);
  drawCtx.clearRect(0, 0, stageW, stageH);
  heatActive = true;

  const cov = tplCount ? Math.round((covered / tplCount) * 100) : 0;
  const prec = uCount ? Math.round(((onPath + nearPath * 0.45) / uCount) * 100) : 0;
  const overall = (cov + prec) > 0 ? Math.round((2 * cov * prec) / (cov + prec)) : 0;

  $('hs-overall').textContent = `${overall}%`;
  $('hs-cov').textContent = `${cov}%`;
  $('hs-prec').textContent = `${prec}%`;

  const writing = isWord ? getWordWriting(wordIdx) : getWriting(traceIdx);
  const memLocked = traceMode === 'memory' && memReveal; // already checked; Clear to try again
  if (!memLocked) {
    writing.attempts++;
    if (traceMode === 'memory') {
      writing.bestMemory = Math.max(writing.bestMemory, overall);
      memReveal = true;
      renderTemplateCache(true);
      syncTraceModeUI();
    } else {
      writing.lastTrace = overall;
      writing.bestTrace = Math.max(writing.bestTrace, overall);
    }
    markActivity();
    persistState();
    updateTraceMeta();
    if (!isWord) updateTraceTile(traceIdx);
  }
  if (traceMode === 'memory') {
    if (memLocked) toast('Guide already revealed — tap Clear for a fresh memory try.', 3000);
    else if (overall >= 70) toast(`From memory: ${overall}% — excellent!`, 3000);
    else toast(`From memory: ${overall}% — compare with the guide and try again.`, 3000);
  } else if (isWord) {
    toast(overall >= 80 ? `Great word! ${overall}%` : `Scored ${overall}% — follow the teal gaps.`);
  } else {
    toast(overall >= 80 ? `Great trace! ${overall}%` : `Scored ${overall}% — follow the teal gaps.`);
  }
  if (!isWord && session && session.step === 1 && !memLocked) {
    session.traceIdx = traceIdx;
    session.ready = true;
    session.score = overall;
    renderSessionBar();
  }
}

function updateTraceMeta() {
  if (padKind === 'word') { updateWordPadMeta(); return; }
  const it = ITEMS[traceIdx];
  const writing = state.writing[traceIdx];
  const box = state.cards[traceIdx] ? state.cards[traceIdx].box : 1;
  const hidden = traceMode === 'memory' && !memReveal;
  $('tr-big').textContent = hidden ? '?' : displayGlyph(it.ch);
  const trVoiced = it.voiced;
  const showTrRm = !!(trVoiced && trVoiced.romanDiff && !activeBridgeIds().includes('english'));
  const ipaSpan = ` <span class="mono" style="color:var(--muted);font-size:14px;font-weight:500">${escHtml(it.ipa)}</span>`;
  $('tr-sound').innerHTML = showTrRm
    ? voicedPairHtml(escHtml(trVoiced.romanOrtho), escHtml(trVoiced.romanVoiced)) + ipaSpan
    : `${escHtml(it.sound)}${ipaSpan}`;
  $('tr-bridge').innerHTML = hasBridge()
    ? (trVoiced && trVoiced.bridgeDiff
      ? `${escHtml(t('bridgeInline'))}${voicedPairHtml(it.bridgeHtml, trVoiced.bridgeVoicedHtml)}`
      : `${escHtml(t('bridgeInline'))}${it.bridgeHtml}`)
    : '';
  const trVNote = $('tr-voiced-note');
  if (trVNote) {
    const showTrVNote = !!(trVoiced && (showTrRm || (hasBridge() && trVoiced.bridgeDiff)));
    trVNote.innerHTML = showTrVNote ? VOICED_NOTE_HTML : '';
    trVNote.hidden = !showTrVNote;
  }
  $('tr-cat-tag').textContent = it.subgroup;
  $('tr-tip').textContent = hidden ? 'The letter is hidden — write it from the sound, then check.' : it.tip;
  if (traceMode === 'memory') {
    $('tr-best-tag').textContent = bestMemory(traceIdx) ? `Memory best: ${bestMemory(traceIdx)}%` : 'Memory best: —';
  } else {
    $('tr-best-tag').textContent = bestTrace(traceIdx) ? `Best: ${bestTrace(traceIdx)}%` : 'Best: —';
  }
  const cnt = writing ? writing.attempts : 0;
  $('tr-meta').textContent = `Box ${box} · ${cnt} trace${cnt === 1 ? '' : 's'}`;

  const wrap = $('tr-look-wrap');
  wrap.innerHTML = !hidden && it.lookAlikeIdx.length
    ? '<span style="font-size:12px;color:var(--muted);font-weight:600">Compare:</span>' +
      it.lookAlikeIdx.map((j) => (
        `<button class="btn btn-sm target" style="font-size:16px" data-jump="${j}" title="${escHtml(ITEMS[j].sound)}">`
        + `${escHtml(displayGlyph(ITEMS[j].ch))}</button>`
      )).join('')
    : '';
}

function updateWordPadMeta() {
  const w = WORDS[wordIdx];
  if (!w) return;
  const hidden = traceMode === 'memory' && !memReveal;
  $('wp-word').textContent = hidden ? '?' : w.text;
  $('wp-tr').innerHTML = wordTranslitHtml(w);
  $('wp-bridge').innerHTML = hasBridge() ? wordBridgeHtml(w) : '';
  $('wp-meaning').textContent = w.meaning;
  $('wp-note').textContent = w.note || '';
  const head = $('word-pad-head');
  head.classList.toggle('hide-tr', !state.prefs.showTransliteration);
  head.classList.toggle('hide-bridge', !state.prefs.showBridge || !hasBridge());
  $('tr-cat-tag').textContent = w.category;
  const best = traceMode === 'memory' ? bestWordMemory(wordIdx) : bestWordTrace(wordIdx);
  $('tr-best-tag').textContent = best
    ? `${traceMode === 'memory' ? 'Memory best' : 'Best'}: ${best}%`
    : `${traceMode === 'memory' ? 'Memory best' : 'Best'}: —`;
  const ww = state.wordWriting[wordIdx];
  $('btn-mark-done').textContent = ww && ww.practiced ? '✓ Practiced' : 'Mark Practiced';
  drawCanvas.setAttribute('aria-label', 'Word writing canvas — draw the current word');
}

let pickerBuiltCat = '';
let pickerTiles = Object.create(null);
let activePickerTile = null;

function renderTracePicker(forceRebuild = false) {
  const picker = $('trace-picker');
  const pickerKey = `${traceCat}|${traceMode}|${traceUnit}`;
  if (!forceRebuild && traceCat !== 'due' && pickerBuiltCat === pickerKey) {
    if (activePickerTile) activePickerTile.classList.remove('active');
    const next = pickerTiles[traceIdx] || null;
    if (next) next.classList.add('active');
    activePickerTile = next;
    return;
  }
  const dueFallback = traceCat === 'due' && !getDueQueue().queue.length;
  const list = getTraceFilteredItems();
  pickerTiles = Object.create(null);
  activePickerTile = null;
  const noteHtml = dueFallback
    ? '<p class="muted" style="grid-column:1/-1;margin:0 0 4px">Nothing due right now — showing the first 10 letters.</p>'
    : '';
  picker.innerHTML = noteHtml + list.map((it) => {
    const active = it.idx === traceIdx ? ' active' : '';
    const firstSound = escHtml(it.sound.split(' ')[0]);
    if (traceMode === 'memory') {
      // Memory mode shows the sound only; the learner has to write the letter
      const doneDot = bestMemory(it.idx) >= GOOD_SCORE ? '<i class="done-dot"></i>' : '';
      const kind = escHtml((CATEGORY[it.category] && CATEGORY[it.category].tileLabel) || '');
      return `<button class="g-tile${active}" data-gi="${it.idx}" title="Write ${escHtml(it.sound)} from memory">`
        + `${doneDot}<span class="tile-tr">${firstSound}</span><small>${kind}</small></button>`;
    }
    const doneDot = bestTrace(it.idx) >= GOOD_SCORE ? '<i class="done-dot"></i>' : '';
    const tileTitle = hasBridge() && it.bridge ? `${escHtml(it.sound)} (${escHtml(it.bridge)})` : escHtml(it.sound);
    return `<button class="g-tile${active}" data-gi="${it.idx}" title="${tileTitle}">`
      + `${doneDot}<span>${escHtml(displayGlyph(it.ch))}</span><small>${firstSound}</small></button>`;
  }).join('');
  picker.querySelectorAll('[data-gi]').forEach((el) => {
    const gi = +el.dataset.gi;
    pickerTiles[gi] = el;
    if (gi === traceIdx) activePickerTile = el;
  });
  pickerBuiltCat = pickerKey;
}

function updateTraceTile(idx) {
  const el = pickerTiles[idx];
  if (!el) return;
  const done = (traceMode === 'memory' ? bestMemory(idx) : bestTrace(idx)) >= GOOD_SCORE;
  const dot = el.querySelector('.done-dot');
  if (done && !dot) el.insertAdjacentHTML('afterbegin', '<i class="done-dot"></i>');
  else if (!done && dot) dot.remove();
}

function syncPadKindDom() {
  const wordMode = padKind === 'word';
  $('view-trace').classList.toggle('pad-word', wordMode);
  $('trace-layout').dataset.padKind = wordMode ? 'word' : 'letter';
  $('word-pad-head').hidden = !wordMode;
  $('word-pad-back').hidden = !wordMode;
  $('trace-title').textContent = wordMode ? 'Word Writing' : 'Tracing Studio';
  $('trace-sub').textContent = wordMode
    ? 'Trace over the faint guide word, then tap Analyze for a heat-map score'
    : 'Trace over the faint guide letter, then tap Analyze for a heat-map score';
  $('btn-mark-done').textContent = 'Mark Practiced';
  drawCanvas.setAttribute('aria-label', wordMode
    ? 'Word writing canvas — draw the current word'
    : t('traceCanvasLabel'));
}

function resetPadSurface() {
  resetActiveStroke();
  if (traceTool !== 'draw') { traceTool = 'draw'; syncTraceToolUI(); }
  traceStrokes = [];
  memReveal = false;
  stopReplay();
  hideStylusCursor();
  clearHeatOverlay();
  clearHeatScores();
  tplCacheKey = '';
  tplShownKey = '';
  cachedMaskKey = '';
}

function selectTraceGlyph(idx) {
  if (idx < 0 || idx >= ITEMS.length) return;
  padKind = 'letter';
  traceIdx = idx;
  syncPadKindDom();
  resetPadSurface();
  updateTraceMeta();
  if (currentTab === 'trace') {
    resizeTraceCanvas();
    renderTemplateCache(false);
    redrawUserStrokes();
  }
  renderTracePicker();
  syncTraceModeUI();
  if (currentTab === 'trace' && !navApplying) {
    replaceNav({ tab: 'trace', traceIdx: idx, padKind: 'letter', wordIdx: 0, modal: false });
  }
  if (session && session.step === 1 && session.traceIdx !== idx) {
    session.traceIdx = idx; // learner picked a different letter for the writing step
    session.ready = false;
    renderSessionBar();
  }
}

function selectWordPad(idx, opts) {
  if (idx < 0 || idx >= WORDS.length) return;
  const o = opts || {};
  padKind = 'word';
  wordIdx = idx;
  syncPadKindDom();
  resetPadSurface();
  updateTraceMeta();
  syncTraceModeUI();
  if (currentTab === 'trace') {
    resizeTraceCanvas();
    renderTemplateCache(true);
    redrawUserStrokes();
  }
  if (currentTab === 'trace' && !o.noNav && !navApplying) {
    replaceNav({ tab: 'trace', padKind: 'word', wordIdx: idx, modal: false });
  }
}

function getWordNavList() {
  if (wordsBuilt) {
    const list = [];
    for (let i = 0; i < wordCards.length; i++) {
      if (!wordCards[i].el.hidden) list.push(i);
    }
    if (list.length) return list;
  }
  return WORDS.map((_, i) => i);
}

function stepWordPad(delta) {
  const list = getWordNavList();
  if (!list.length) return;
  const pos = list.indexOf(wordIdx);
  const next = pos < 0
    ? (delta > 0 ? 0 : list.length - 1)
    : (pos + delta + list.length) % list.length;
  selectWordPad(list[next]);
}

function openWordPad(idx) {
  if (idx < 0 || idx >= WORDS.length) return;
  const fromOtherTab = currentTab !== 'trace';
  selectWordPad(idx, { noNav: true });
  if (fromOtherTab) {
    pushNav({ tab: 'trace', padKind: 'word', wordIdx: idx, modal: false });
    switchTab('trace', { noPush: true, keepPad: true });
  } else {
    replaceNav({ tab: 'trace', padKind: 'word', wordIdx: idx, modal: false });
  }
}

function closeWordPad() {
  if (navPos > 0 && navStack[navPos - 1] && navStack[navPos - 1].tab === 'words') {
    goBack();
    return;
  }
  switchTab('words');
}

function initTracePointer() {
  function getNormPt(e, isPen) {
    const r = stageRect || drawCanvas.getBoundingClientRect();
    const rawP = isPen && typeof e.pressure === 'number' && e.pressure > 0 ? e.pressure : 0.5;
    return {
      x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
      p: rawP,
    };
  }
  function cancelActiveStroke() {
    resetActiveStroke();
    redrawUserStrokes();
  }
  // Guard against iOS long-press callout, selection loupe, and Scribble hijacking the canvas
  drawCanvas.addEventListener('touchstart', (e) => { e.preventDefault(); }, { passive: false });
  drawCanvas.addEventListener('contextmenu', (e) => { e.preventDefault(); });
  drawCanvas.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'pen') hoverRect = drawCanvas.getBoundingClientRect();
  });
  window.addEventListener('scroll', hideStylusCursor, { passive: true });
  window.addEventListener('resize', hideStylusCursor);
  window.addEventListener('blur', hideStylusCursor);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hideStylusCursor();
  });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'pen' && !traceErasing) hideStylusCursor();
  }, { passive: true });
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'pen' && !traceErasing) hideStylusCursor();
  }, { capture: true, passive: true });

  drawCanvas.addEventListener('pointerdown', (e) => {
    const isPen = e.pointerType === 'pen';
    const isTouch = e.pointerType === 'touch';
    const isMouse = e.pointerType === 'mouse';
    if (isPen) {
      markPenDetected();
      // Eraser end on S Pen / Surface Pen / Wacom (button 5 or buttons bit 32)
      if (e.button === 5 || (e.buttons & 32) !== 0) {
        e.preventDefault();
        hideStylusCursor();
        undoLastStroke(true);
        return;
      }
      if (e.button !== 0 && e.button !== -1) return;
      // Palm-lands-before-nib race: if a touch stroke just started, cancel it and let the pen draw
      if (traceDrawing && activePointerType === 'touch' && performance.now() - strokeStartTime < 180) {
        cancelActiveStroke();
      }
    } else if (isMouse) {
      if (e.button !== 0) return;
    } else if (isTouch) {
      // Palm rejection: ignore touch in stylus-only mode or right after a pen event
      if (state.prefs.stylusOnly || (performance.now() - lastPenTime < 700)) {
        e.preventDefault();
        return;
      }
    }
    if ((!e.isPrimary && !isPen) || traceDrawing || traceErasing) return;
    e.preventDefault();
    hideStylusCursor();
    if (traceTool === 'erase') {
      const wasReplay = replayRaf !== 0;
      stopReplay();
      const wasHeat = heatActive;
      if (heatActive) { clearHeatOverlay(); clearHeatScores(); }
      stageRect = drawCanvas.getBoundingClientRect();
      try { drawCanvas.setPointerCapture(e.pointerId); } catch (_) {}
      traceErasing = true;
      drawCanvas.classList.add('erasing');
      activePointerType = e.pointerType;
      activePointerId = e.pointerId;
      showEraserPressCursor(e.clientX - stageRect.left, e.clientY - stageRect.top);
      const ep = getNormPt(e, isPen);
      eraserLastX = ep.x;
      eraserLastY = ep.y;
      const changed = eraseStrokesAlong(ep.x, ep.y, ep.x, ep.y);
      if (changed || wasHeat || wasReplay) redrawUserStrokes();
      return;
    }
    if (heatActive) { clearHeatOverlay(); clearHeatScores(); redrawUserStrokes(); }
    stopReplay();
    stageRect = drawCanvas.getBoundingClientRect();
    try { drawCanvas.setPointerCapture(e.pointerId); } catch (_) {}
    traceDrawing = true;
    activePointerType = e.pointerType;
    activePointerId = e.pointerId;
    strokeStartTime = performance.now();
    const p = getNormPt(e, isPen);
    currentStroke = [p];
    currentStroke.pen = isPen;
    currentStroke.hasPressure = isPen && typeof e.pressure === 'number' && e.pressure > 0 && Math.abs(e.pressure - 0.5) > 0.01;
    currentStroke.renderedWithPressure = strokeUsesPressure(currentStroke);
    const x0 = p.x * stageW, y0 = p.y * stageH;
    drawLastMidX = x0;
    drawLastMidY = y0;
    drawHead = 1;
    const w0 = strokeUsesPressure(currentStroke)
      ? Math.max(1, pressureWidth(p.p, baseBrushWidth(), false))
      : baseBrushWidth();
    setDrawStyle(w0);
    drawCtx.beginPath();
    drawCtx.moveTo(x0, y0);
    drawCtx.lineTo(x0 + 0.1, y0 + 0.1);
    drawCtx.stroke();
  });

  drawCanvas.addEventListener('pointermove', (e) => {
    const isPen = e.pointerType === 'pen';
    if (isPen) markPenDetected();
    if (traceErasing) {
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      e.preventDefault();
      if (stageRect) showEraserPressCursor(e.clientX - stageRect.left, e.clientY - stageRect.top);
      const pt = getNormPt(e, isPen);
      if (eraseStrokesAlong(eraserLastX, eraserLastY, pt.x, pt.y)) redrawUserStrokes();
      eraserLastX = pt.x;
      eraserLastY = pt.y;
      return;
    }
    // Stylus hover preview (Apple Pencil Pro/M2+, S Pen)
    if (isPen && !traceDrawing && e.buttons === 0) {
      if (!hoverRect) hoverRect = drawCanvas.getBoundingClientRect();
      const x = e.clientX - hoverRect.left;
      const y = e.clientY - hoverRect.top;
      if (x < 0 || y < 0 || x > hoverRect.width || y > hoverRect.height) {
        hideStylusCursor();
        return;
      }
      showStylusCursor(x, y);
      return;
    }
    if (!traceDrawing || !currentStroke) return;
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    if (!e.isPrimary && activePointerType !== e.pointerType) return;
    if (e.pointerType === 'touch' && state.prefs.stylusOnly) {
      cancelActiveStroke();
      return;
    }
    e.preventDefault();
    const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null;
    const batch = events && events.length ? events : [e];
    const minDistSq = isPen ? 0.000009 : 0.000016;
    let added = false;
    for (let i = 0; i < batch.length; i++) {
      const ev = batch[i];
      const p = getNormPt(ev, isPen);
      if (isPen && typeof ev.pressure === 'number' && ev.pressure > 0 && Math.abs(ev.pressure - 0.5) > 0.01) {
        currentStroke.hasPressure = true;
      }
      const last = currentStroke[currentStroke.length - 1];
      const dx = p.x - last.x, dy = p.y - last.y;
      if (dx * dx + dy * dy >= minDistSq) {
        currentStroke.push(p);
        added = true;
      }
    }
    if (added && !drawRaf) drawRaf = requestAnimationFrame(flushLiveStroke);
  });

  function endDraw(e) {
    if (e && activePointerId !== null && e.pointerId !== activePointerId) return;
    if (!traceDrawing) return;
    traceDrawing = false;
    activePointerType = null;
    activePointerId = null;
    if (drawRaf) { cancelAnimationFrame(drawRaf); drawRaf = 0; }
    if (currentStroke && currentStroke.length) {
      flushLiveStroke();
      if (currentStroke.length > 1) {
        const last = currentStroke[currentStroke.length - 1];
        const w = strokeUsesPressure(currentStroke)
          ? Math.max(1, pressureWidth(last.p, baseBrushWidth(), false))
          : baseBrushWidth();
        setDrawStyle(w);
        drawCtx.beginPath();
        drawCtx.moveTo(drawLastMidX, drawLastMidY);
        drawCtx.lineTo(last.x * stageW, last.y * stageH);
        drawCtx.stroke();
      }
      traceStrokes.push(currentStroke);
    }
    currentStroke = null;
    stageRect = null;
  }
  function endErase(e) {
    if (!traceErasing) return;
    if (e && activePointerId !== null && e.pointerId !== activePointerId) return;
    resetActiveStroke();
  }
  drawCanvas.addEventListener('pointerup', (e) => {
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    if (traceErasing) endErase(e);
    else endDraw(e);
    hideStylusCursor();
  });
  drawCanvas.addEventListener('pointercancel', (e) => {
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    if (traceErasing) endErase(e);
    else endDraw(e);
    hideStylusCursor();
  });
  drawCanvas.addEventListener('pointerleave', () => {
    if (!traceErasing) hideStylusCursor();
  });
  drawCanvas.addEventListener('pointerout', (e) => {
    if (e.pointerType === 'pen' && !traceErasing) hideStylusCursor();
  });
}

// --- MATRIX (letter grid and vowel-sign table) ---------------------------------------------------
// Base letter of the syllable table (null when the language has no table)
let syllableBaseIdx = SYLLABLE_TABLE && ITEM_MAP[SYLLABLE_TABLE.defaultBase]
  ? ITEM_MAP[SYLLABLE_TABLE.defaultBase].idx
  : -1;
let matrixBuilt = false;
let activeMatrixBtn = null;

function renderSyllableTable() {
  if (!SYLLABLE_TABLE || syllableBaseIdx < 0) return;
  const it = ITEMS[syllableBaseIdx];
  const baseLabel = $('syllable-base-label');
  baseLabel.innerHTML = hasBridge() && it.bridgeHtml
    ? `${escHtml(it.ch)} (<span class="bridge">${it.bridgeHtml}</span>)`
    : escHtml(it.ch);
  const inherent = LANG.inherentVowel || '';
  const baseTr = inherent && it.sound.endsWith(inherent) ? it.sound.slice(0, -inherent.length) : it.sound;
  const baseTokens = it.p ? it.p.trim().split(/\s+/) : [];
  if (baseTokens.length > 1 && baseTokens[baseTokens.length - 1] === 'a') baseTokens.pop();
  const baseStem = baseTokens.join(' ');
  const showBr = hasBridge();
  $('syllable-grid').innerHTML = SYLLABLE_TABLE.signs.map((row) => {
    const noteHtml = row.note ? ` <span style="font-size:9.5px;opacity:0.85">${escHtml(row.note)}</span>` : '';
    const sound = row.removesVowel ? baseTr + ' (∅)' : baseTr + row.sound;
    let bridgeHtml = '';
    if (showBr) {
      const sylP = row.p && baseStem ? `${baseStem} ${row.p}` : '';
      const rendered = sylP ? translitHtml({ p: sylP }) : '';
      bridgeHtml = `<span class="bridge">${rendered}${noteHtml}</span>`;
    }
    return `<div class="syllable-cell"><span class="target">${escHtml(it.ch + row.sign)}</span><span class="tr">${escHtml(sound)}</span>`
      + `${bridgeHtml}</div>`;
  }).join('');
}

function renderMatrix() {
  renderSyllableTable();
  if (matrixBuilt) return;
  // Sections come from matrixSections in language.js (by category or by group)
  const groups = (LANG.matrixSections || []).map((sec) => [
    sec.title,
    ITEMS.filter((x) => (sec.category ? x.category === sec.category : x.group === sec.group)),
  ]);
  const showBr = hasBridge();
  const cellHtml = (x) => `<button class="m-cell${x.idx === syllableBaseIdx ? ' active' : ''}" data-mi="${x.idx}">`
    + `<span class="m-glyph">${escHtml(displayGlyph(x.ch))}</span><span class="m-tr">${escHtml(x.sound)}</span>`
    + (showBr ? `<span class="m-bridge">${x.bridgeHtml}</span>` : '') + '</button>';
  $('matrix-sections').innerHTML = groups.map(([title, list]) => `
    <div class="matrix-group">
      <h3>${escHtml(title)}</h3>
      <div class="matrix-grid">${list.map(cellHtml).join('')}</div>
    </div>`).join('');
  activeMatrixBtn = $('matrix-sections').querySelector('.m-cell.active');
  matrixBuilt = true;
}

// --- WORDS AND READING RULES (cards are built once, then filtered) -------------------------------
let wordCatIdx = -1; // -1 = All
let onlyReadable = false;
let wordsBuilt = false;
let wordCards = [];
const wordsGridEl = $('words-grid');
const wordCountEl = $('word-count');
const wordSearchEl = $('word-search');
const voicedLegendEl = $('voiced-legend');

function updateVoicedLegend() {
  if (!wordsBuilt || !voicedLegendEl) return;
  const showBr = state.prefs.showBridge && hasBridge();
  const showTr = state.prefs.showTransliteration;
  let any = false;
  if (showBr || showTr) {
    for (let i = 0; i < wordCards.length; i++) {
      const c = wordCards[i];
      if (!c.el.hidden && ((showBr && c.bridgeDiff) || (showTr && c.romanDiff))) {
        any = true;
        break;
      }
    }
  }
  if (any && !voicedLegendEl.innerHTML) voicedLegendEl.innerHTML = VOICED_NOTE_HTML;
  voicedLegendEl.hidden = !any;
}

function syncWordToggles() {
  $('toggle-bridge').checked = state.prefs.showBridge;
  $('toggle-tr').checked = state.prefs.showTransliteration;
  wordsGridEl.classList.toggle('hide-bridge', !state.prefs.showBridge);
  wordsGridEl.classList.toggle('hide-tr', !state.prefs.showTransliteration);
  updateVoicedLegend();
  if (currentTab === 'trace' && padKind === 'word') updateWordPadMeta();
}

const RULE_BRIDGE_STYLE = 'color:var(--accent);font-size:12.5px;font-weight:600';
const ruleExampleHtml = (e) =>
  `<div class="rule-ex"><span class="target">${escHtml(e.text)}</span><span>${escHtml(e.sound)}</span></div>`;
const syllableChipHtml = (p) =>
  `<button class="syl-chip" data-syl="${escHtml(p.text)}" title="Tap to trace base glyph">`
  + `<span class="target">${escHtml(p.text)}</span><span>${escHtml(p.sound)}</span></button>`;

function wordTranslitHtml(w) {
  if (w.voiced && w.voiced.romanDiff) {
    const pairHtml = voicedPairHtml(escHtml(w.voiced.romanOrtho), escHtml(w.voiced.romanVoiced));
    if (activeBridgeIds().includes('english')) {
      return `<span class="tr-plain">${escHtml(w.sound)}</span><span class="tr-pair">${pairHtml}</span>`;
    }
    return pairHtml;
  }
  return escHtml(w.sound);
}
function wordBridgeHtml(w) {
  return w.voiced && w.voiced.bridgeDiff
    ? voicedPairHtml(w.bridgeHtml, w.voiced.bridgeVoicedHtml)
    : w.bridgeHtml;
}

function renderWordsAndRules() {
  if (!wordsBuilt) {
    const catHost = $('word-cats');
    catHost.innerHTML = `<button class="pill${wordCatIdx < 0 ? ' active' : ''}" data-wc="-1">All</button>` +
      WORD_CATEGORIES.map((c, i) => `<button class="pill${wordCatIdx === i ? ' active' : ''}" data-wc="${i}">${escHtml(c)}</button>`).join('');

    const showRuleBridge = ruleBridgeVisible();
    $('rules-grid').innerHTML = RULES.map((r) => `
      <div class="card rule-card">
        <h3><span>${escHtml(r.title)}</span>`
        + (showRuleBridge && r.bridge ? `<span class="bridge" style="${RULE_BRIDGE_STYLE}">${escHtml(r.bridge)}</span>` : '') + `</h3>
        <p>${escHtml(r.body)}</p>
        <div class="rule-ex-row">${r.examples.map(ruleExampleHtml).join('')}</div>
      </div>`).join('');

    wordsGridEl.innerHTML = WORDS.map((w, i) => {
      const trHtml = wordTranslitHtml(w);
      const brHtml = wordBridgeHtml(w);
      return `
      <div class="card word-card">
        <div class="word-top">
          <div>
            <div class="word-text">${escHtml(w.text)}</div>
            <div class="word-tr">${trHtml}</div>
            <div class="word-bridge">${brHtml}</div>
          </div>
          <div style="text-align:right">
            <div class="word-en">${escHtml(w.meaning)}</div>
            <span class="tag" style="margin-top:4px">${escHtml(w.category)}</span>
            <div><span class="tag tag-green read-tag" style="margin-top:4px">✓ You can read this</span></div>
            <div>
              <button type="button" class="btn btn-sm word-write-btn" data-write-word="${i}" title="Practise writing ${escHtml(w.text)}" aria-label="Write ${escHtml(w.text)}">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                Write
              </button>
            </div>
          </div>
        </div>
        <div class="chips">${w.syllables.map(syllableChipHtml).join('')}</div>
        <div class="word-note">${escHtml(w.note)}</div>
      </div>`;
    }).join('');

    const els = wordsGridEl.children;
    wordCards = WORDS.map((w, i) => ({
      el: els[i],
      categoryIdx: w.categoryIdx,
      searchText: w.searchText,
      bridgeDiff: !!(w.voiced && w.voiced.bridgeDiff),
      romanDiff: !!(w.voiced && w.voiced.romanDiff),
    }));
    wordsBuilt = true;
  }
  WORDS.forEach((w, i) => wordCards[i].el.classList.toggle('can-read', canRead(w)));
  syncWordToggles();
  filterWordList();
}

function filterWordList() {
  if (!wordsBuilt) return;
  const q = wordSearchEl.value.trim().toLowerCase().normalize('NFC');
  const qPlain = /[a-z\u00c0-\u024f\u1e00-\u1eff]/.test(q) ? stripMarks(q) : q; // Latin queries only
  let shown = 0;
  for (let i = 0; i < wordCards.length; i++) {
    const { el, categoryIdx, searchText } = wordCards[i];
    const inCategory = wordCatIdx < 0 || categoryIdx === wordCatIdx;
    const matches = !q || searchText.includes(q) || searchText.includes(qPlain);
    const ok = inCategory && matches && (!onlyReadable || el.classList.contains('can-read'));
    el.hidden = !ok;
    if (ok) shown++;
  }
  wordCountEl.textContent = `Showing ${shown} of ${WORDS.length} words · you can read ${readableWords().length}`;
  updateVoicedLegend();
}

// --- QUIZ ----------------------------------------------------------------------------------------
let qMode = 'g2s';
let qLen = 10;
let qState = null;
let qScope = 'learned';
let qUnit = -1;
const WORD_MODES = new Set(['word', 'w2m']);

// Restricts the question pool to what the learner has learned (or a stage), widening when too small
function scopedPool(mode, scope = qScope) {
  const isWord = WORD_MODES.has(mode);
  const base = isWord ? QUIZ_POOLS.wd : (mode === 'signs' ? QUIZ_POOLS.signs : QUIZ_POOLS.nm);
  if (scope === 'all') return { pool: base, note: '' };
  if (isWord) {
    const r = base.filter((i) => canRead(WORDS[i]));
    if (r.length >= 4) return { pool: r, note: '' };
    return { pool: base, note: 'You can’t read 4 words yet — using all words.' };
  }
  let r;
  if (scope === 'unit') {
    const set = new Set(PATH_UNITS[qUnit >= 0 ? qUnit : currentUnit().index].letterIdx);
    r = base.filter((i) => set.has(i));
  } else r = base.filter(isLearned);
  if (r.length >= 4) return { pool: r, note: '' };
  const cu = currentUnit().index;
  r = base.filter((i) => isLearned(i) || UNIT_OF[i] === cu);
  if (r.length >= 4) return { pool: r, note: 'Not enough letters yet — including your current stage.' };
  return { pool: base, note: 'Not enough letters yet — using all letters.' };
}

function updateQuizMeta() {
  $('quiz-streak-pill').textContent = `Best Streak: ${state.quiz.bestStreak}`;
  $('quiz-lookalike').checked = state.prefs.lookAlikeOptions;
}
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
  }
  return arr;
}
// What makes an answer "the same": letters by sound (plus rendered bridge text in bridge mode),
// words by meaning or spelling. Options that match the right answer are never offered as wrong ones.
function answerKeys(idx, isWord, mode) {
  if (isWord) return [WORDS[idx].meaning.trim().toLowerCase(), WORDS[idx].text];
  const keys = [ITEMS[idx].sound.trim().toLowerCase()];
  if (mode === 'bridge' && ITEMS[idx].bridge) keys.push(`b:${ITEMS[idx].bridge.trim().toLowerCase()}`);
  return keys;
}
function sameAnswer(a, b, isWord, mode) {
  const ka = answerKeys(a, isWord, mode);
  return answerKeys(b, isWord, mode).some((k) => ka.includes(k));
}

function getDistractors(targetIdx, pool, poolSet, useLookAlike, isWord = false, mode = '') {
  const chosen = [];
  const used = new Set([targetIdx]);
  // Mark every option that would also be a right answer as already used
  for (let i = 0; i < pool.length; i++) {
    if (pool[i] !== targetIdx && sameAnswer(targetIdx, pool[i], isWord, mode)) used.add(pool[i]);
  }
  // Adds a wrong option unless it repeats one already chosen (e.g. l and L sound the same)
  function take(cand) {
    if (used.has(cand) || chosen.some((c) => sameAnswer(c, cand, isWord, mode))) return;
    chosen.push(cand);
    used.add(cand);
  }
  if (useLookAlike) {
    const nbrs = CLUSTER_NEIGHBORS[targetIdx];
    const cands = [];
    for (let i = 0; i < nbrs.length; i++) {
      if (poolSet.has(nbrs[i])) cands.push(nbrs[i]);
    }
    if (cands.length > 1) shuffle(cands);
    for (let i = 0; i < cands.length && chosen.length < 3; i++) take(cands[i]);
  }
  const plen = pool.length;
  for (let tries = 0; chosen.length < 3 && tries < 40; tries++) take(pool[(Math.random() * plen) | 0]);
  for (let i = 0; i < plen && chosen.length < 3; i++) take(pool[i]);
  chosen.push(targetIdx);
  return shuffle(chosen);
}

function startQuiz(opts) {
  const o = opts && typeof opts === 'object' && !(opts instanceof Event) ? opts : {};
  const mode = o.mode || qMode;
  const total = o.len !== undefined ? o.len : qLen;
  const isWord = WORD_MODES.has(mode);
  const scope = o.scope || qScope;
  let pool, deck, note = '';
  if (mode === 'look') {
    const ld = buildLookDeck(scope);
    deck = ld.deck;
    note = ld.note;
    pool = deck.slice();
  } else {
    const sp = scopedPool(mode, scope);
    pool = sp.pool;
    note = sp.note;
    deck = shuffle(pool.slice());
  }
  const poolSet = isWord ? null : new Set(pool);
  qState = {
    mode, isWord, total, idx: 0, score: 0, streak: 0, answered: false,
    pool, poolSet, deck, missed: [], session: !!o.session
  };
  if (note) toast(note, 3200);
  $('quiz-setup').style.display = 'none';
  $('quiz-summary').style.display = 'none';
  $('quiz-active').style.display = 'block';
  if (currentTab === 'quiz') {
    const cur = navStack[navPos];
    if (cur && cur.tab === 'quiz' && cur.quizView === 'summary') {
      replaceNav({ tab: 'quiz', quizView: 'active', modal: false });
    } else {
      pushNav({ tab: 'quiz', quizView: 'active', modal: false });
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  nextQuizQ();
}

function renderQuizQuestion() {
  const curIdx = qState.curIdx;
  const opts = qState.opts;
  const instr = $('qz-instr');
  const prompt = $('qz-prompt');
  const optHost = $('qz-options');

  // Small HTML builders shared by the question types below
  const showBr = hasBridge();
  const caption = (text, extra = '') =>
    `<div style="font-size:12px;color:var(--muted)${extra}">${escHtml(text)}</div>`;
  const devLine = (html) =>
    (showBr && html ? `<div class="bridge" style="color:var(--accent);font-size:18px;margin-top:4px">${html}</div>` : '');
  const optionsHtml = (inner) => opts
    .map((j, i) => `<button class="opt-btn" data-oi="${i}">${inner(j)}</button>`)
    .join('');

  if (qState.mode === 'g2s' || qState.mode === 'signs') {
    const it = ITEMS[curIdx];
    instr.textContent = t(showBr ? 'instrLetterToSound' : 'instrLetterToSoundNoBridge');
    prompt.innerHTML = `<div class="quiz-big-glyph">${escHtml(displayGlyph(it.ch))}</div>${caption(it.subgroup)}`;
    optHost.innerHTML = optionsHtml((j) => (
      `<span class="opt-main">${escHtml(ITEMS[j].sound)}</span>`
      + (showBr ? `<span class="opt-sub bridge">${ITEMS[j].bridgeHtml}</span>` : '')
    ));
  } else if (qState.mode === 's2g') {
    const it = ITEMS[curIdx];
    instr.textContent = t('instrSoundToLetter');
    prompt.innerHTML = `<div class="quiz-big-text">${escHtml(it.sound)}</div>${devLine(it.bridgeHtml)}`;
    optHost.innerHTML = optionsHtml((j) => `<span class="target">${escHtml(ITEMS[j].ch)}</span>`);
  } else if (qState.mode === 'bridge') {
    const it = ITEMS[curIdx];
    instr.textContent = t('instrBridge');
    prompt.innerHTML = `<div class="quiz-big-text bridge">${it.bridgeHtml}</div>`
      + `<div style="font-size:13px;color:var(--muted);margin-top:4px">${escHtml(it.subgroup)}</div>`;
    optHost.innerHTML = optionsHtml((j) => `<span class="target">${escHtml(ITEMS[j].ch)}</span>`);
  } else if (qState.mode === 'look') {
    const it = ITEMS[curIdx];
    instr.textContent = 'Which one is this sound? Look closely — the options are look-alikes';
    prompt.innerHTML = `<div class="quiz-big-text">${escHtml(it.sound)}</div>${devLine(it.bridgeHtml)}`
      + caption(it.subgroup, ';margin-top:2px');
    optHost.innerHTML = optionsHtml((j) => `<span class="target">${escHtml(displayGlyph(ITEMS[j].ch))}</span>`);
  } else if (qState.mode === 'type') {
    const it = ITEMS[curIdx];
    instr.textContent = 'Type how this letter sounds';
    prompt.innerHTML = `<div class="quiz-big-glyph">${escHtml(displayGlyph(it.ch))}</div>${caption(it.subgroup)}`;
    optHost.innerHTML = '';
    if (!qState.answered) {
      const inp = $('qz-type-input');
      inp.value = '';
      inp.disabled = false;
      $('qz-type-check').disabled = false;
      $('qz-type-giveup').disabled = false;
      if (window.matchMedia('(pointer:fine)').matches) inp.focus();
    }
  } else if (qState.mode === 'w2m') {
    const w = WORDS[curIdx];
    instr.textContent = t('instrMeaningToWord');
    prompt.innerHTML = `<div class="quiz-big-text">${escHtml(w.meaning)}</div>${caption(w.category, ';margin-top:4px')}`;
    optHost.innerHTML = optionsHtml((j) => `<span class="target" style="font-size:30px">${escHtml(WORDS[j].text)}</span>`);
  } else {
    const w = WORDS[curIdx];
    instr.textContent = t('instrWordToMeaning');
    prompt.innerHTML = `<div class="quiz-big-glyph" style="font-size:clamp(42px,10vw,64px)">${escHtml(w.text)}</div>`;
    optHost.innerHTML = optionsHtml((j) => (
      `<span class="opt-main">${escHtml(WORDS[j].meaning)}</span>`
      + `<span class="opt-sub">${escHtml(WORDS[j].sound)}`
      + (showBr && WORDS[j].bridgeHtml ? ` · <span class="bridge">${WORDS[j].bridgeHtml}</span>` : '') + '</span>'
    ));
  }
}

function renderQuizFeedback(ok, chosen, typed) {
  const isWord = qState.isWord;
  const cur = qState.curIdx;
  const fb = $('qz-feedback');
  const showBr = hasBridge();
  if (isWord) {
    const w = WORDS[cur];
    fb.innerHTML = `<strong>${ok ? 'Correct!' : 'Not quite.'}</strong> `
      + `<span class="target" style="font-size:17px">${escHtml(w.text)}</span> = <strong>${escHtml(w.meaning)}</strong> `
      + `(${escHtml(w.sound)}${showBr && w.bridgeHtml ? `, <span class="bridge">${w.bridgeHtml}</span>` : ''}). ${escHtml(w.note)}`
      + quizVoicedBlock(w);
  } else if (qState.mode === 'look') {
    const it = ITEMS[cur];
    // Side-by-side comparison of every option, marking the right one (and the wrong pick)
    const cells = qState.opts.map((j) => {
      const mark = (j === cur ? ' is-correct' : '') + (j === chosen && !ok ? ' is-wrong' : '');
      return `<div class="cmp${mark}"><span class="target">${escHtml(displayGlyph(ITEMS[j].ch))}</span>`
        + `<b>${escHtml(ITEMS[j].sound)}</b>${showBr ? `<small class="bridge">${ITEMS[j].bridgeHtml}</small>` : ''}</div>`;
    }).join('');
    fb.innerHTML = `<div class="compare-row">${cells}</div>`
      + `<strong>${ok ? 'Correct!' : 'Added back to Box 1.'}</strong> ${escHtml(it.tip)}`
      + quizVoicedBlock(it);
  } else {
    const it = ITEMS[cur];
    const said = typed !== null && typed !== undefined ? (typed ? ` You typed “${escHtml(typed)}”.` : '') : '';
    fb.innerHTML = `<strong>${ok ? 'Correct!' : 'Added back to Box 1.'}</strong> `
      + `<span class="target" style="font-size:17px">${escHtml(displayGlyph(it.ch))}</span> = <strong>${escHtml(it.sound)}</strong> `
      + (showBr && it.bridgeHtml ? `(<span class="bridge">${it.bridgeHtml}</span>).` : '.') + `${said} ${escHtml(it.tip)}`
      + quizVoicedBlock(it);
  }
  fb.classList.add('show');
}

function nextQuizQ() {
  if (qState.total > 0 && qState.idx >= qState.total) { finishQuiz(); return; }
  if (qState.idx >= qState.deck.length) qState.deck.push(...shuffle(qState.pool.slice()));
  const curIdx = qState.deck[qState.idx];
  qState.curIdx = curIdx;
  qState.answered = false;
  qState.lastOutcome = null;

  let opts;
  if (qState.mode === 'look') opts = lookOptions(curIdx);
  else if (qState.mode === 'type') opts = [];
  else opts = getDistractors(curIdx, qState.pool, qState.poolSet, state.prefs.lookAlikeOptions && !qState.isWord, qState.isWord, qState.mode);
  qState.opts = opts;
  const typeForm = $('qz-type-form');
  typeForm.hidden = qState.mode !== 'type';
  $('qz-options').hidden = qState.mode === 'type';
  if (qState.session) renderSessionBar();

  const ofTotal = qState.total > 0 ? ` / ${qState.total}` : ''; // Endless quizzes have no total
  $('qz-progress-lbl').textContent = `Question ${qState.idx + 1}${ofTotal}`;
  $('qz-score-lbl').textContent = `Score: ${qState.score}`;
  $('qz-streak-lbl').textContent = `Streak: ${qState.streak}`;
  $('qz-bar').parentElement.style.display = qState.total > 0 ? '' : 'none';
  $('qz-bar').style.width = qState.total > 0 ? `${Math.round((qState.idx / qState.total) * 100)}%` : '0%';
  $('qz-feedback').classList.remove('show');
  $('qz-next-btn').style.display = 'none';

  renderQuizQuestion();
}

function answerQuiz(oi) {
  if (!qState || qState.answered || qState.mode === 'type' || oi < 0 || oi >= qState.opts.length) return;
  const chosen = qState.opts[oi];
  const ok = chosen === qState.curIdx;
  const btns = $('qz-options').children;
  for (let i = 0; i < btns.length; i++) {
    btns[i].disabled = true;
    if (qState.opts[i] === qState.curIdx) btns[i].classList.add('correct');
    else if (i === oi) btns[i].classList.add('wrong');
  }
  settleAnswer(ok, chosen, null);
}

function answerTyped(text) {
  if (!qState || qState.answered || qState.mode !== 'type') return;
  const typed = String(text || '').trim();
  const ok = typed !== '' && acceptedAnswers(qState.curIdx).has(normTyped(typed));
  $('qz-type-input').disabled = true;
  $('qz-type-check').disabled = true;
  $('qz-type-giveup').disabled = true;
  settleAnswer(ok, -1, typed);
}

function settleAnswer(ok, chosen, typed) {
  qState.answered = true;
  const isWord = qState.isWord;
  const cur = qState.curIdx;

  state.quiz.answered++;
  if (ok) {
    state.quiz.correct++;
    qState.score++;
    qState.streak++;
    state.quiz.bestStreak = Math.max(state.quiz.bestStreak, qState.streak);
    if (qState.mode === 'look') qState.opts.forEach((j) => { if (j !== cur) easeConfusion(cur, j); });
    markActivity();
    persistState();
  } else {
    qState.streak = 0;
    qState.missed.push(cur);
    markActivity();
    if (!isWord) {
      if (chosen >= 0) addConfusion(cur, chosen);
      const card = getCard(cur); // a missed letter goes straight back to box 1
      card.box = 1;
      card.dueMinute = nowMinute();
      card.lapses++;
      if (!card.introducedDay) card.introducedDay = todayDay();
      saveAndBadge();
    } else {
      persistState();
    }
  }

  qState.lastOutcome = { ok, chosen, typed };
  renderQuizFeedback(ok, chosen, typed);
  $('qz-next-btn').style.display = 'inline-flex';
  if (qState.mode === 'type') $('qz-next-btn').focus();
  $('qz-score-lbl').textContent = `Score: ${qState.score}`;
  $('qz-streak-lbl').textContent = `Streak: ${qState.streak}`;
  qState.idx++;
  if (qState.session) renderSessionBar();
}

function finishQuiz() {
  const answered = qState.idx; // questions actually answered (covers Endless and early Quit)
  $('quiz-active').style.display = 'none';
  if (qState.session) {
    qState.session = false;
    $('quiz-setup').style.display = 'grid';
    lastSessionMsg = answered ? `Last look-alike check: ${qState.score} of ${answered} correct.` : '';
    replaceNav({ tab: 'quiz', quizView: 'setup', modal: false });
    const completed = qState.total > 0 ? answered >= qState.total : answered > 0;
    finishSessionStep(completed);
    return;
  }
  $('quiz-summary').style.display = 'block';
  replaceNav({ tab: 'quiz', quizView: 'summary', modal: false });
  const pct = answered ? Math.round((qState.score / answered) * 100) : 0;
  const nMiss = qState.missed.length;
  $('qs-pct').textContent = `${pct}%`;
  let missedText = ' Clean sweep!';
  if (nMiss && qState.isWord) missedText = ` ${nMiss} word(s) missed.`;
  else if (nMiss) missedText = ` ${nMiss} missed letter(s) sent back to Review.`;
  const showMixupTip = !qState.isWord && qState.mode !== 'look' && confusionPairs().length;
  $('qs-detail').textContent = `You answered ${qState.score} of ${answered} correctly.${missedText}`
    + (showMixupTip ? ' Mixed-up pairs are saved on Home for a look-alike drill.' : '');
  updateQuizMeta();
}

// --- LEARNING PATH, PROGRESS AND WORD UNLOCKS ----------------------------------------------------
// Without a learningPath in content.js, all letters form one stage in content order
const PATH_SOURCE = CONTENT.learningPath && CONTENT.learningPath.length
  ? CONTENT.learningPath
  : [{ title: 'All letters', description: 'Every letter in this language pack.', letters: ITEMS.map((x) => x.ch), rules: [] }];
const PATH_UNITS = PATH_SOURCE.map((stage, index) => ({
  index, // 0-based; shown to learners as "Stage index + 1"
  title: stage.title,
  description: stage.description,
  letterIdx: (stage.letters || []).map((ch) => letterIndex(ch, `learningPath stage ${index + 1}`)).filter((i) => i >= 0),
  ruleIdx: (stage.rules || []).map((n) => n - 1).filter((i) => RULES[i]), // content.js numbers rules from 1
}));
const PATH_ORDER = PATH_UNITS.flatMap((u) => u.letterIdx);
const PATH_POS = new Int16Array(ITEMS.length).fill(-1);
PATH_ORDER.forEach((i, pos) => { PATH_POS[i] = pos; });
const UNIT_OF = new Int8Array(ITEMS.length);
PATH_UNITS.forEach((u) => u.letterIdx.forEach((i) => { UNIT_OF[i] = u.index; }));

// Break each word into the app's letters (longest match first) to know when it becomes readable
const ITEM_KEYS = ITEMS.map((x) => x.ch).sort((a, b) => b.length - a.length);
function firstItemIdx(text) {
  const s = String(text || '').replace(/[\u200c\u200d]/g, '');
  for (let i = 0; i < s.length; i++) {
    for (const k of ITEM_KEYS) {
      if (s.startsWith(k, i)) return ITEM_MAP[k].idx;
    }
  }
  return 0;
}
for (const w of WORDS) {
  const s = w.text.replace(/[\u200c\u200d]/g, '');
  const need = new Set();
  let i = 0;
  while (i < s.length) {
    let hit = '';
    for (const k of ITEM_KEYS) { if (s.startsWith(k, i)) { hit = k; break; } }
    if (!hit) { i++; continue; }
    need.add(ITEM_MAP[hit].idx);
    i += hit.length;
  }
  w.letterIdx = Array.from(need);
}

let learnFocus = -1; // stage whose new letters Review should introduce first

// Learned = graded in Review at least once; mastered = also reached box 4 or 5
const isLearned = (i) => !!state.cards[i] && state.cards[i].reviews > 0;
const isMastered = (i) => isLearned(i) && state.cards[i].box >= 4;
const canRead = (w) => w.letterIdx.every(isLearned);
const readableWords = () => WORDS.filter(canRead);
function currentUnit() {
  for (const u of PATH_UNITS) if (u.letterIdx.some((i) => !isLearned(i))) return u;
  return PATH_UNITS[PATH_UNITS.length - 1];
}
const shortRule = (i) => RULES[i].title.replace(/^\d+\.\s*/, '');

function progressSnapshot() {
  return {
    words: new Set(readableWords().map((w) => w.text)),
    units: new Set(PATH_UNITS.filter((u) => u.letterIdx.every(isLearned)).map((u) => u.index))
  };
}
// Celebrates newly readable words and completed stages after any learning action
function announceProgress(before) {
  const msgs = [];
  const unit = PATH_UNITS.find((u) => !before.units.has(u.index) && u.letterIdx.every(isLearned));
  if (unit) msgs.push(`Stage ${unit.index + 1} complete: ${unit.title}!`);
  const fresh = readableWords().filter((w) => !before.words.has(w.text));
  if (fresh.length === 1) msgs.push(`New word you can read: ${fresh[0].text} (${fresh[0].meaning})`);
  else if (fresh.length > 1) {
    msgs.push(`${fresh.length} new words you can read, like ${fresh[0].text} (${fresh[0].meaning})`);
  }
  if (msgs.length) toast(msgs.join(' · '), 4200);
}

// The word that needs the fewest (and earliest) letters still to learn
function nextUnlock() {
  let best = null;
  for (const w of WORDS) {
    const missing = w.letterIdx.filter((i) => !isLearned(i));
    if (!missing.length) continue;
    let pos = -1;
    for (let k = 0; k < missing.length; k++) {
      if (PATH_POS[missing[k]] > pos) pos = PATH_POS[missing[k]];
    }
    const fewerMissing = best && missing.length < best.missing.length;
    const sameButSooner = best && missing.length === best.missing.length && pos < best.pos;
    if (!best || fewerMissing || sameButSooner) best = { word: w, missing, pos };
  }
  return best;
}

// --- LOOK-ALIKE MIX-UPS (the 40 most frequent pairs are kept) ------------------------------------
let _confusionPairsCache = null;
const invalidateMixupsCache = () => { _confusionPairsCache = null; };
function capMixups() {
  const keys = Object.keys(state.mixups);
  if (keys.length > 40) {
    keys.sort((x, y) => state.mixups[x] - state.mixups[y]);
    for (let i = 0; i < keys.length - 40; i++) delete state.mixups[keys[i]];
    invalidateMixupsCache();
  }
}
function addConfusion(a, b) {
  if (a === b || a < 0 || b < 0) return;
  const k = pairKey(a, b);
  state.mixups[k] = Math.min(99, (state.mixups[k] || 0) + 1);
  invalidateMixupsCache();
  capMixups();
}
function easeConfusion(a, b) {
  const k = pairKey(a, b);
  if (!state.mixups[k]) return;
  if (--state.mixups[k] <= 0) delete state.mixups[k];
  invalidateMixupsCache();
}
function confusionPairs() {
  if (!_confusionPairsCache) {
    _confusionPairsCache = Object.entries(state.mixups)
      .map(([k, n]) => { const [a, b] = k.split('_').map(Number); return [a, b, n]; })
      .filter(([a, b]) => ITEMS[a] && ITEMS[b])
      .sort((x, y) => y[2] - x[2]);
  }
  return _confusionPairsCache;
}
function lookNeighbors(i) {
  const s = new Set(CLUSTER_NEIGHBORS[i]);
  ITEMS[i].lookAlikeIdx.forEach((j) => s.add(j));
  for (const [a, b] of confusionPairs()) { if (a === i) s.add(b); else if (b === i) s.add(a); }
  s.delete(i);
  return Array.from(s);
}
function buildLookDeck(scope = qScope) {
  const out = [], seen = new Set();
  const hasDistinctNeighbor = (i) => lookNeighbors(i).some((j) => !sameAnswer(i, j, false));
  const add = (i) => { if (!seen.has(i) && hasDistinctNeighbor(i)) { seen.add(i); out.push(i); } };
  let note = '';
  if (scope === 'all') {
    for (const [a, b] of confusionPairs()) { add(a); add(b); }
    shuffle(ITEMS.map((_, i) => i)).forEach(add);
    return { deck: out, note };
  }
  if (scope === 'unit') {
    const unitIdx = PATH_UNITS[qUnit >= 0 ? qUnit : currentUnit().index].letterIdx;
    const unitSet = new Set(unitIdx);
    for (const [a, b] of confusionPairs()) {
      if (unitSet.has(a)) add(a);
      if (unitSet.has(b)) add(b);
    }
    shuffle(unitIdx.slice()).forEach(add);
    if (out.length < 4) {
      note = 'Not enough letters in this stage — adding your learned letters.';
      shuffle(PATH_ORDER.filter(isLearned)).forEach(add);
    }
    if (out.length < 5) PATH_ORDER.slice(0, 24).forEach(add);
    return { deck: out, note };
  }
  for (const [a, b] of confusionPairs()) { add(a); add(b); }
  shuffle(PATH_ORDER.filter(isLearned)).forEach(add);
  if (out.length < 5) {
    note = 'Not enough learned letters yet — including your current stage.';
    currentUnit().letterIdx.forEach(add);
  }
  if (out.length < 5) PATH_ORDER.slice(0, 24).forEach(add);
  return { deck: out, note };
}
function lookOptions(i) {
  const conf = confusionPairs().filter(([a, b]) => a === i || b === i).map(([a, b]) => (a === i ? b : a));
  const nb = shuffle(lookNeighbors(i)).sort((x, y) => (isLearned(y) ? 1 : 0) - (isLearned(x) ? 1 : 0));
  const opts = [i];
  for (const j of conf.concat(nb)) {
    if (opts.length < 4 && !opts.includes(j) && !opts.some((k) => sameAnswer(k, j, false))) opts.push(j);
  }
  if (opts.length < 2) {
    for (const j of shuffle(ITEMS.map((_, k) => k))) {
      if (!opts.includes(j) && !opts.some((k) => sameAnswer(k, j, false))) {
        opts.push(j);
        if (opts.length >= 2) break;
      }
    }
  }
  return shuffle(opts);
}

// --- TYPED ANSWERS (lenient transliteration matching) --------------------------------------------
// Plain-keyboard spellings for accented characters, and extra answers per letter (language.js)
const TR_ALTS = TRANSLIT.alternates || {};
const TYPE_EXTRA = TRANSLIT.extraAnswers || {};
const typedAnswerCache = Object.create(null);
function normTyped(s) {
  let out = '';
  for (const ch of String(s).toLowerCase().normalize('NFC')) {
    if (TR_ALTS[ch] && TR_ALTS[ch][0] !== ch) out += TR_ALTS[ch][0];
    else out += ch;
  }
  return out.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
}
function acceptedAnswers(i) {
  if (typedAnswerCache[i]) return typedAnswerCache[i];
  const set = new Set(TYPE_EXTRA[ITEMS[i].ch] || []);
  for (const alt of ITEMS[i].sound.split('/').map((x) => x.trim()).filter((x) => x && x !== '∅')) {
    let forms = [''];
    for (const ch of alt.normalize('NFC')) {
      const opts = TR_ALTS[ch] || [ch];
      const nextForms = [];
      for (const f of forms) for (const o of opts) if (nextForms.length < 96) nextForms.push(f + o);
      forms = nextForms;
    }
    forms.forEach((f) => set.add(normTyped(f)));
  }
  set.delete('');
  typedAnswerCache[i] = set;
  return set;
}

// --- DAILY SESSION (Review → Write → Look-alike check) -------------------------------------------
let session = null;
let lastSessionMsg = '';
const SESSION_TABS = ['review', 'trace', 'quiz'];
const SESSION_STEP_KEYS = ['review', 'write', 'lookAlike']; // same order as the steps
// Today's completed steps (resets each day)
function sessionFlags() {
  if (state.sessionDone.day !== todayDay()) {
    state.sessionDone = { day: todayDay(), review: false, write: false, lookAlike: false };
  }
  return state.sessionDone;
}
function planSession() {
  const { overdue, unseen } = getQueues();
  const allowed = Math.max(0, state.dailyNewLimit - state.today.newIntroduced);
  return { reviews: overdue.slice(0, 12), fresh: unseen.slice(0, Math.min(2, allowed)) };
}
function startSession() {
  learnFocus = -1;
  const p = planSession();
  session = {
    step: 0, // 0 Review · 1 Write · 2 Look-alike check
    queue: p.reviews.concat(p.fresh), // letters still to review in step 0
    fresh: p.fresh, // new letters introduced today
    total: p.reviews.length + p.fresh.length,
    done: 0, // letters reviewed so far
    again: new Set(), // letters already re-queued after "Didn't know"
    ready: false, // step 1: a letter has been analysed, so Continue is offered
    traceIdx: -1, // step 1: the letter being written
    score: 0, // step 1: its score
  };
  enterSessionStep();
}
function enterSessionStep() {
  if (!session) return;
  session.ready = false;
  if (session.step === 0) {
    if (!session.queue.length) { finishSessionStep(true); return; }
    switchTab('review');
  } else if (session.step === 1) {
    const pick = pickSessionLetter();
    session.traceIdx = pick;
    // A letter already traced well is written from memory; otherwise it is traced
    openTrace(pick, bestTrace(pick) >= GOOD_SCORE ? 'memory' : 'trace');
  } else {
    switchTab('quiz', { noPush: true, keepScroll: true });
    startQuiz({ mode: 'look', len: 5, session: true, scope: 'learned' });
  }
  renderSessionBar();
}
function pickSessionLetter() {
  const fresh = session.fresh.filter(isLearned);
  if (fresh.length) return fresh[fresh.length - 1];
  const learned = PATH_ORDER.filter(isLearned);
  if (!learned.length) return PATH_ORDER[0];
  const cu = currentUnit().index;
  const inUnit = learned.filter((i) => UNIT_OF[i] === cu);
  const pool = inUnit.length ? inUnit : learned.slice(-10);
  return pool.slice().sort((a, b) => bestTrace(a) - bestTrace(b))[0]; // weakest tracing first
}
function finishSessionStep(completed) {
  if (!session) return;
  if (completed) {
    sessionFlags()[SESSION_STEP_KEYS[session.step]] = true;
    persistState();
  }
  session.step++;
  if (session.step > 2) { completeSession(); return; }
  enterSessionStep();
}
function completeSession() {
  const f = sessionFlags();
  const doneCount = SESSION_STEP_KEYS.filter((k) => f[k]).length;
  session = null;
  renderSessionBar();
  switchTab('home', { noPush: true });
  // Reset back to root Home so Back stays hidden and stale quiz/sub entries don't linger
  resetToHomeNav();
  toast(
    doneCount === 0
      ? 'Session ended — no steps completed this time.'
      : doneCount === 3
        ? 'Session complete — well done!'
        : `Session complete — ${doneCount} of 3 steps finished.`,
    3200
  );
}
// Stops a running session (and its quiz) without changing tab
function cancelSession() {
  if (qState && qState.session) {
    qState.session = false;
    $('quiz-active').style.display = 'none';
    $('quiz-setup').style.display = 'grid';
  }
  session = null;
  learnFocus = -1;
  renderSessionBar();
}
function endSession() {
  cancelSession();
  switchTab('home');
}
function renderSessionBar() {
  const bar = $('session-bar');
  if (!session) { bar.hidden = true; return; }
  bar.hidden = false;
  const f = sessionFlags();
  $('sb-steps').innerHTML = [0, 1, 2].map((i) => {
    const done = f[SESSION_STEP_KEYS[i]];
    const cls = i < session.step ? (done ? 'done' : '') : (i === session.step ? 'now' : '');
    const line = i ? '<span class="sb-line"></span>' : '';
    return `${line}<span class="sb-dot ${cls}">${i < session.step && done ? '✓' : i + 1}</span>`;
  }).join('');
  const it = session.traceIdx >= 0 ? ITEMS[session.traceIdx] : null;
  let txt = '';
  if (session.step === 0) {
    txt = `Step 1 of 3 · Review — ${Math.min(session.done + 1, session.total)} of ${session.total}`;
  }
  else if (session.step === 1) {
    if (session.ready) txt = `Step 2 of 3 · Nice work — ${session.score}%. Continue when you’re ready.`;
    else if (traceMode === 'memory') {
      txt = `Step 2 of 3 · Write “${escHtml(it.sound)}” from memory, then tap Check`;
    }
    else txt = `Step 2 of 3 · Trace <span class="target">${escHtml(displayGlyph(it.ch))}</span> over the guide, then tap Analyze`;
  } else {
    const n = qState && qState.session ? Math.min(qState.idx + (qState.answered ? 0 : 1), qState.total) : 1;
    txt = `Step 3 of 3 · Look-alike check — question ${n} of 5`;
  }
  $('sb-text').innerHTML = txt;
  const away = currentTab !== SESSION_TABS[session.step];
  const prim = $('sb-primary');
  prim.hidden = !(away || (session.step === 1 && session.ready));
  prim.textContent = away ? 'Resume' : 'Continue →';
}

// --- WRITE FROM MEMORY ---------------------------------------------------------------------------
let traceMode = state.prefs.traceMode; // 'trace' over the guide, or write from 'memory'
let memReveal = false;
let traceUnit = -1;
function guideOpacity() {
  if (traceMode === 'memory') return memReveal ? Math.max(state.prefs.guideOpacity, 30) : 0;
  return state.prefs.guideOpacity;
}
function syncTraceModeUI() {
  const isWord = padKind === 'word';
  document.querySelectorAll('#trace-mode .seg-btn').forEach((b) => {
    const on = b.dataset.tm === traceMode;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  $('btn-analyze').textContent = traceMode === 'memory'
    ? (isWord ? 'Check my word' : 'Check my letter')
    : 'Analyze Heat-Map';
  const mp = $('mem-prompt');
  mp.classList.toggle('on', traceMode === 'memory');
  if (traceMode === 'memory') {
    if (isWord) {
      const w = WORDS[wordIdx];
      const bridgeHint = hasBridge() && state.prefs.showBridge && w.bridgeHtml
        ? ` <span class="bridge">(${w.bridgeHtml})</span>`
        : '';
      mp.innerHTML = memReveal
        ? 'Compare your word with the guide. Tap <strong style="font-size:inherit">Clear</strong> to try again.'
        : `Write the word for <strong>${escHtml(w.meaning)}</strong>`
          + ` (${escHtml(w.sound)})${bridgeHint}`
          + ' from memory, then tap <strong style="font-size:inherit">Check my word</strong>.';
    } else {
      const it = ITEMS[traceIdx];
      const kind = (CATEGORY[it.category] && CATEGORY[it.category].memoryNoun) || '';
      mp.innerHTML = memReveal
        ? 'Compare your letter with the guide. Tap <strong style="font-size:inherit">Clear</strong> to try again.'
        : `Write ${kind} <strong>${escHtml(it.sound)}</strong>`
          + (hasBridge() && it.bridgeHtml ? ` <span class="bridge">(${it.bridgeHtml})</span>` : '')
          + ' from memory, then tap <strong style="font-size:inherit">Check my letter</strong>.';
    }
  }
}
function syncTraceToolUI() {
  const btn = $('btn-eraser');
  if (btn) {
    const on = traceTool === 'erase';
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  drawCanvas.classList.toggle('eraser', traceTool === 'erase');
}
function setTraceTool(tool) {
  const next = tool === 'erase' ? 'erase' : 'draw';
  if (next === traceTool) return;
  traceTool = next;
  stopReplay();
  resetActiveStroke();
  if (!heatActive) redrawUserStrokes();
  hideStylusCursor();
  syncTraceToolUI();
}
function setTraceMode(m) {
  if (m === traceMode) return;
  traceMode = m;
  state.prefs.traceMode = m;
  memReveal = false;
  persistState();
  stopReplay();
  resetActiveStroke();
  clearHeatOverlay();
  clearHeatScores();
  traceStrokes = [];
  renderTemplateCache(true);
  redrawUserStrokes();
  syncTraceModeUI();
  updateTraceMeta();
  if (padKind === 'letter') renderTracePicker(true);
  renderSessionBar();
}
function openTrace(idx, mode) {
  if (mode !== undefined && mode !== traceMode) {
    traceMode = mode;
    state.prefs.traceMode = mode;
    persistState();
    pickerBuiltCat = '';
  }
  memReveal = false;
  const fromOtherTab = currentTab !== 'trace';
  if (padKind !== 'letter') { padKind = 'letter'; syncPadKindDom(); }
  selectTraceGlyph(idx);
  syncTraceModeUI();
  switchTab('trace', { noPush: !fromOtherTab, keepPad: true });
  if (!fromOtherTab) replaceNav({ tab: 'trace', traceIdx: idx, padKind: 'letter', wordIdx: 0 });
}

// --- HOME ----------------------------------------------------------------------------------------
const unitOpen = Object.create(null);
function renderHome() {
  const learnedN = ITEMS.reduce((n, _, i) => n + (isLearned(i) ? 1 : 0), 0);
  const masteredN = ITEMS.reduce((n, _, i) => n + (isMastered(i) ? 1 : 0), 0);
  const readN = readableWords().length;
  const hr = new Date().getHours();
  const greeting = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  $('home-sub').textContent = `${greeting} — here’s your plan for today.`;
  $('home-streak').textContent = `Streak: ${currentStreak()}d`;
  renderSessionCard();
  renderProgressCard(learnedN, masteredN, readN);
  renderMixups();
  renderPath();
}
function renderSessionCard() {
  const f = sessionFlags();
  const p = planSession();
  const nRev = p.reviews.length, nNew = p.fresh.length;
  const allDone = f.review && f.write && f.lookAlike;
  const mins = Math.max(3, Math.round((nRev * 20 + nNew * 60 + 150 + 60) / 60));
  const parts = [];
  if (nRev) parts.push(`${nRev} card${nRev === 1 ? '' : 's'} due`);
  if (nNew) {
    const glyphs = p.fresh.map((i) => escHtml(displayGlyph(ITEMS[i].ch))).join(' ');
    parts.push(`${nNew} new letter${nNew === 1 ? '' : 's'}: <span class="target">${glyphs}</span>`);
  }
  let revSub = parts.join(' + ');
  if (!parts.length) {
    const limitReached = state.today.newIntroduced >= state.dailyNewLimit;
    revSub = limitReached
      ? 'Daily new-letter limit reached — nothing due'
      : 'Nothing due — this step will be skipped';
  }
  const now = session ? session.step : -1;
  const step = (i, title, sub) => {
    const done = f[SESSION_STEP_KEYS[i]];
    return `<li class="step${done ? ' done' : ''}${now === i ? ' now' : ''}">`
      + `<span class="step-ic" aria-hidden="true">${done ? '✓' : i + 1}</span>`
      + `<div><strong>${title}</strong><small>${sub}</small></div></li>`;
  };
  const started = f.review || f.write || f.lookAlike;
  let label = 'Start session';
  if (session) label = 'Resume session';
  else if (allDone) label = 'Practise another round';
  else if (started) label = 'Continue session';
  const doneForToday = allDone && !session;
  $('session-card').innerHTML = `
    <div class="sc-top"><div><div class="eyebrow">Today’s session</div>`
    + `<h2>${doneForToday ? 'Done for today' : `About ${mins} minutes`}</h2></div>`
    + `${allDone ? '<span class="tag tag-green">✓ Complete</span>' : ''}</div>
    <ol class="steps">
      ${step(0, 'Review', revSub)}
      ${step(1, 'Write one letter', 'Trace a new letter, or write a familiar one from memory')}
      ${step(2, 'Look-alike check', '5 quick questions on letters that look similar')}
    </ol>
    <button type="button" class="btn ${doneForToday ? '' : 'btn-primary'} btn-lg" id="session-start">${label}</button>
    ${lastSessionMsg ? `<p class="sc-note">${escHtml(lastSessionMsg)}</p>` : ''}`;
}
function renderProgressCard(learnedN, masteredN, readN) {
  const tile = (label, value, of) => `<div class="stat"><div class="stat-k">${label}</div>`
    + `<div class="stat-v">${value}<span>/${of}</span></div>`
    + `<div class="mini-bar"><i style="width:${Math.round((value / of) * 100)}%"></i></div></div>`;
  const nx = nextUnlock();
  const glyphs = nx ? nx.missing.map((i) => escHtml(displayGlyph(ITEMS[i].ch))).join(' ') : '';
  const tiles = tile('Letters learned', learnedN, ITEMS.length)
    + tile('Mastered', masteredN, ITEMS.length)
    + tile('Words you can read', readN, WORDS.length);
  const nextHtml = nx
    ? `<p class="next-unlock">Learn <span class="target">${glyphs}</span> to read `
      + `<span class="target">${escHtml(nx.word.text)}</span> (${escHtml(nx.word.meaning)}).</p>`
    : '<p class="next-unlock">You can read every word in the app. Keep reviewing to master them all!</p>';
  $('progress-card').innerHTML = `
    <h2 class="card-title">Your progress</h2>
    <div class="stat-tiles">${tiles}</div>
    ${nextHtml}
    <div class="card-actions">`
    + `<button type="button" class="btn btn-sm" id="see-words"${readN ? '' : ' disabled'}>`
    + 'See words you can read</button>'
    + '</div>';
}
function renderMixups() {
  const pairs = confusionPairs().slice(0, 4);
  const g = (i) => escHtml(displayGlyph(ITEMS[i].ch));
  const pairHtml = ([a, b, n]) => `<li><span class="mix-pair">${g(a)}<span class="vs">vs</span>${g(b)}</span>`
    + `<span class="mix-tr">${escHtml(ITEMS[a].sound)} / ${escHtml(ITEMS[b].sound)}</span>`
    + `<span class="tag tag-amber">${n}×</span></li>`;
  const listHtml = pairs.length
    ? `<ul class="mix-list">${pairs.map(pairHtml).join('')}</ul>`
    : '<p class="muted">No mix-ups yet. When you confuse two letters in a quiz, '
      + 'they’ll appear here for extra practice.</p>';
  const buttonText = pairs.length ? 'Drill my mix-ups' : 'Try a look-alike drill';
  $('mixups-card').innerHTML = `
    <h2 class="card-title">Letters you mix up</h2>
    ${listHtml}
    <button type="button" class="btn ${pairs.length ? 'btn-primary' : ''}" id="mixup-drill">${buttonText}</button>`;
}
function renderPath() {
  const cu = currentUnit();
  $('path-list').innerHTML = PATH_UNITS.map((u) => {
    const learned = u.letterIdx.filter(isLearned).length;
    const mastered = u.letterIdx.filter(isMastered).length;
    const done = learned === u.letterIdx.length;
    const isCur = u.index === cu.index && !done;
    const open = unitOpen[u.index] !== undefined ? unitOpen[u.index] : isCur;
    const chips = u.letterIdx.map((i) => {
      const st = isMastered(i) ? 'mastered' : isLearned(i) ? 'learned' : '';
      const lbl = st === 'mastered' ? 'mastered' : st === 'learned' ? 'learned' : 'not learned yet';
      const sound = escHtml(ITEMS[i].sound);
      return `<button type="button" class="lchip ${st}" data-ti="${i}" title="${sound} — ${lbl}"`
        + ` aria-label="${sound}, ${lbl}. Open in Trace">${escHtml(displayGlyph(ITEMS[i].ch))}</button>`;
    }).join('');
    const rules = u.ruleIdx.map((ri) => (
      `<button type="button" class="btn btn-sm btn-ghost" data-rule="${ri}">Rule: ${escHtml(shortRule(ri))}</button>`
    )).join('');
    const btn = (action, text, extra = '') => (
      `<button type="button" class="btn btn-sm${extra}" data-ua="${action}" data-u="${u.index}">${text}</button>`
    );
    const actions = btn('learn', done ? 'Review' : 'Learn', ' btn-primary') + btn('trace', 'Trace')
      + btn('quiz', 'Quiz this stage') + rules;
    const status = `${learned} of ${u.letterIdx.length} learned`
      + (mastered ? ` · ${mastered} mastered` : '')
      + (isCur ? ' · <strong style="color:var(--accent)">You are here</strong>' : '');
    const classes = `unit${isCur ? ' is-current' : ''}${done ? ' is-done' : ''}`;
    return `<details class="${classes}" data-u="${u.index}"${open ? ' open' : ''}>
      <summary><span class="u-num" aria-hidden="true">${done ? '✓' : u.index + 1}</span>
        <span class="u-main"><span class="u-title">${u.index + 1}. ${escHtml(u.title)}</span>
          <span class="u-sub">${status}</span>
          <span class="u-bar"><i style="width:${Math.round((learned / u.letterIdx.length) * 100)}%"></i></span></span>
        <span class="u-chev" aria-hidden="true"></span></summary>
      <div class="u-body"><p class="u-desc">${escHtml(u.description)}</p><div class="u-chips">${chips}</div>
        <div class="u-actions">${actions}</div></div>
    </details>`;
  }).join('');
}
function openRule(i) {
  switchTab('words', { noPush: true, keepScroll: true });
  setWordsSubtab('rules', { keepScroll: true });
  const card = $('rules-grid').children[i];
  if (!card) return;
  card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  card.classList.remove('flash');
  void card.offsetWidth;
  card.classList.add('flash');
}
function setQuizMode(m) {
  qMode = m;
  document.querySelectorAll('.mode-card').forEach((x) => x.classList.toggle('active', x.dataset.mode === m));
}
function setQuizScope(s) {
  qScope = s;
  document.querySelectorAll('#quiz-scope-pills .pill').forEach((x) => {
    x.classList.toggle('active', x.dataset.scope === s);
  });
}
function syncScopeLabels() {
  const n = (qUnit >= 0 ? qUnit : currentUnit().index) + 1;
  $('scope-unit').textContent = `Stage ${n}`;
  const tn = (traceUnit >= 0 ? traceUnit : currentUnit().index) + 1;
  $('tcat-unit').textContent = `Stage ${tn}`;
}

// --- SETTINGS, EXPORT AND IMPORT -----------------------------------------------------------------
let lastFocusedEl = null;
function hideSettingsDom() {
  const modal = $('settings-modal');
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
  if (lastFocusedEl && lastFocusedEl.isConnected && typeof lastFocusedEl.focus === 'function') {
    lastFocusedEl.focus();
  }
  lastFocusedEl = null;
}
function renderTranslitPicker() {
  const host = $('translit-picker');
  if (!host) return;
  const sel = new Set(selectedTranslitIds);
  host.innerHTML = ALL_PACKS
    .filter((l) => !!l.translit)
    .map((l) => {
      const isCur = l.id === LANG.id;
      const on = sel.has(l.id);
      const label = l.nativeName && l.nativeName !== l.name ? `${l.name} (${l.nativeName})` : l.name;
      return `<label class="tl-chip${on ? ' active' : ''}${isCur ? ' is-current' : ''}">`
        + `<input type="checkbox" value="${escHtml(l.id)}"${on ? ' checked' : ''}>`
        + `<span>${escHtml(label)}</span>`
        + (isCur ? ' <small>(current)</small>' : '')
        + '</label>';
    }).join('');
}

function applyTranslitSelection(ids) {
  selectedTranslitIds = ids.filter((id) => PACK_BY_ID.has(id));
  try { localStorage.setItem(TRANSLIT_KEY, JSON.stringify(selectedTranslitIds)); } catch (_) {}
  renderTranslitPicker();
  const toLoad = selectedTranslitIds.filter((id) => id !== LANG.id);
  const loader = window.ScriptStudio.loadTranslit
    ? window.ScriptStudio.loadTranslit(toLoad)
    : Promise.resolve();
  loader.then(() => {
    refreshBridgeData();
    syncBridgeTexts();
    matrixBuilt = false;
    wordsBuilt = false;
    pickerBuiltCat = '';
    if (currentTab === 'matrix') renderMatrix();
    if (currentTab === 'words') renderWordsAndRules();
    if (currentTab === 'review') {
      if (activeSrsIdx >= 0 && srsRevealed) updateReviewTranslit(ITEMS[activeSrsIdx]);
      else renderReview();
    }
    if (currentTab === 'trace') {
      updateTraceMeta();
      syncTraceModeUI();
      if (padKind === 'letter') renderTracePicker(true);
    }
    if (currentTab === 'quiz' && qState) {
      if (qState.mode === 'bridge') resetQuizState();
      else if ($('quiz-active').style.display !== 'none') {
        renderQuizQuestion();
        if (qState.answered && qState.lastOutcome) {
          const { ok, chosen, typed } = qState.lastOutcome;
          if (qState.mode !== 'type') {
            const btns = $('qz-options').children;
            for (let i = 0; i < btns.length; i++) {
              btns[i].disabled = true;
              if (qState.opts[i] === qState.curIdx) btns[i].classList.add('correct');
              else if (qState.opts[i] === chosen && !ok) btns[i].classList.add('wrong');
            }
          }
          renderQuizFeedback(ok, chosen, typed);
        }
      }
    }
  });
}

function openSettings() {
  let mastered = 0;
  for (let i = 0; i < ITEMS.length; i++) {
    if (state.cards[i] && state.cards[i].box >= 4) mastered++;
  }
  // Letters traced or written from memory, scored by the better of the two
  const written = Object.values(state.writing).filter((w) => w.bestTrace > 0 || w.bestMemory > 0);
  const scoreSum = written.reduce((sum, w) => sum + Math.max(w.bestTrace, w.bestMemory), 0);
  const avgHeat = written.length ? `${Math.round(scoreSum / written.length)}%` : '—';
  const quizAcc = state.quiz.answered ? `${Math.round((state.quiz.correct / state.quiz.answered) * 100)}%` : '—';
  $('st-mastered').textContent = `${mastered} / ${ITEMS.length}`;
  $('st-traced').textContent = `${written.length} / ${ITEMS.length}`;
  $('st-avg-heat').textContent = avgHeat;
  $('st-q-acc').textContent = quizAcc;
  $('theme-select').value = state.theme;
  $('icon-theme-select').value = state.iconTheme;
  $('pad-pos-select').value = state.prefs.padPosition;
  renderTranslitPicker();
  state.dailyNewLimit = snapNewLimit(state.dailyNewLimit);
  $('new-limit-select').value = String(state.dailyNewLimit);
  const modal = $('settings-modal');
  const wasOpen = modal.classList.contains('open');
  if (!wasOpen) lastFocusedEl = document.activeElement;
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  if (!wasOpen) $('close-settings').focus();
  if (!wasOpen && !navApplying) pushNav({ modal: true });
}
function closeSettings() {
  if (!navApplying && navStack[navPos] && navStack[navPos].modal) {
    if (navPos > 0) {
      goBack();
      return;
    }
    hideSettingsDom();
    replaceNav({ modal: false });
    return;
  }
  hideSettingsDom();
}

function exportProgress() {
  persistState();
  const payload = { ...toSaved(state), exportedAt: isoToday() };
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${LANG.id}-progress-${isoToday()}.json`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 200);
  toast('Progress JSON exported.');
}

function applyPadPosition(resize = false) {
  const pos = PAD_POSITIONS.includes(state.prefs.padPosition) ? state.prefs.padPosition : 'left';
  state.prefs.padPosition = pos;
  const layout = $('trace-layout');
  if (layout) layout.dataset.padPos = pos;
  document.querySelectorAll('#pad-pos-control .pad-pos-btn').forEach((btn) => {
    const on = btn.dataset.padPos === pos;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  const sel = $('pad-pos-select');
  if (sel) sel.value = pos;
  if (resize && currentTab === 'trace') {
    hideStylusCursor();
    requestAnimationFrame(() => {
      if (resizeTraceCanvas()) {
        stopReplay();
        renderTemplateCache(true);
        if (!heatActive) redrawUserStrokes();
      }
    });
  }
}
function setPadPosition(pos) {
  const next = PAD_POSITIONS.includes(pos) ? pos : 'left';
  if (next === state.prefs.padPosition) return;
  state.prefs.padPosition = next;
  savePadPosPref(next);
  persistState();
  applyPadPosition(true);
}
function syncTraceControls() {
  $('trace-grid-toggle').checked = state.prefs.showGrid;
  $('guide-opacity').value = state.prefs.guideOpacity;
  $('lbl-opacity').textContent = `${state.prefs.guideOpacity}%`;
  $('brush-size').value = state.prefs.brushSize;
  $('lbl-brush').textContent = `${state.prefs.brushSize}px`;
  $('stylus-only-toggle').checked = state.prefs.stylusOnly;
  $('stylus-pressure-toggle').checked = state.prefs.penPressure;
  if (stylusBarEl) stylusBarEl.hidden = !(penDetected || state.prefs.stylusOnly);
  syncTraceToolUI();
  applyPadPosition(true);
}
function resetQuizState() {
  qState = null;
  $('quiz-active').style.display = 'none';
  $('quiz-summary').style.display = 'none';
  $('quiz-setup').style.display = 'grid';
  for (let i = 0; i < navStack.length; i++) {
    if (navStack[i] && navStack[i].tab === 'quiz' && navStack[i].quizView !== 'setup') {
      navStack[i] = Object.assign({}, navStack[i], { quizView: 'setup' });
    }
  }
  if (histSynced && navStack[navPos]) {
    try { history.replaceState(navStack[navPos], '', navHash(navStack[navPos])); } catch (_) {}
  }
}
function clearTraceCanvasState() {
  resetActiveStroke();
  hideStylusCursor();
  traceStrokes = [];
  stopReplay();
  clearHeatOverlay();
  clearHeatScores();
  traceUnit = -1;
  qUnit = -1;
  redrawUserStrokes();
}
function refreshActiveViews() {
  traceMode = state.prefs.traceMode;
  memReveal = false;
  syncTraceControls();
  syncScopeLabels();
  updateBadges();
  applyTheme();
  syncPadKindDom();
  updateTraceMeta();
  syncTraceModeUI();
  if (pickerBuiltCat && padKind === 'letter') renderTracePicker(true);
  if (wordsBuilt) renderWordsAndRules();
  updateQuizMeta();
  if (currentTab === 'review') renderReview();
  if (currentTab === 'home') renderHome();
}

// Merge keeps the stronger progress for every letter, so nothing already learned is lost
function mergeProgress(inc) {
  for (const [i, theirs] of Object.entries(inc.cards)) {
    const mine = state.cards[i];
    const theirsAhead = !mine || theirs.box > mine.box || (theirs.box === mine.box && theirs.reviews > mine.reviews);
    if (theirsAhead) {
      state.cards[i] = {
        ...theirs,
        lapses: Math.max(mine ? mine.lapses : 0, theirs.lapses),
        introducedDay: (mine && mine.introducedDay) || theirs.introducedDay,
      };
    } else {
      mine.lapses = Math.max(mine.lapses, theirs.lapses);
      if (!mine.introducedDay && theirs.introducedDay) mine.introducedDay = theirs.introducedDay;
    }
  }
  for (const [i, theirs] of Object.entries(inc.writing)) {
    const mine = state.writing[i];
    state.writing[i] = !mine ? theirs : {
      attempts: Math.max(mine.attempts, theirs.attempts),
      bestTrace: Math.max(mine.bestTrace, theirs.bestTrace),
      lastTrace: theirs.attempts >= mine.attempts ? theirs.lastTrace : mine.lastTrace,
      bestMemory: Math.max(mine.bestMemory, theirs.bestMemory),
    };
  }
  for (const [i, theirs] of Object.entries(inc.wordWriting || {})) {
    const mine = state.wordWriting[i];
    state.wordWriting[i] = !mine ? theirs : {
      attempts: Math.max(mine.attempts, theirs.attempts),
      bestTrace: Math.max(mine.bestTrace, theirs.bestTrace),
      lastTrace: theirs.attempts >= mine.attempts ? theirs.lastTrace : mine.lastTrace,
      bestMemory: Math.max(mine.bestMemory, theirs.bestMemory),
      practiced: !!(mine.practiced || theirs.practiced),
    };
  }
  for (const [key, n] of Object.entries(inc.mixups)) state.mixups[key] = Math.max(state.mixups[key] || 0, n);
  invalidateMixupsCache();
  capMixups();
  if (inc.quiz.answered > state.quiz.answered) {
    state.quiz.answered = inc.quiz.answered;
    state.quiz.correct = inc.quiz.correct;
  }
  state.quiz.bestStreak = Math.max(state.quiz.bestStreak, inc.quiz.bestStreak);
  if (inc.lastActiveDay > state.lastActiveDay) {
    state.streakDays = inc.streakDays;
    state.lastActiveDay = inc.lastActiveDay;
  } else if (inc.lastActiveDay === state.lastActiveDay) {
    state.streakDays = Math.max(state.streakDays, inc.streakDays);
  }
}

function importProgressFile(file) {
  const mode = $('import-mode').value;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const inc = fromSaved(JSON.parse(String(reader.result)));
      if (!inc) throw new Error('Not a backup from this version of the app');
      if (mode === 'replace') {
        ensureToday(inc);
        cancelSession();
        resetQuizState();
        state = inc;
        saveThemePref(state.theme);
        saveIconThemePref(state.iconTheme);
        savePadPosPref(state.prefs.padPosition);
        invalidateMixupsCache();
        clearTraceCanvasState();
      } else {
        mergeProgress(inc);
      }
      persistState();
      refreshActiveViews();
      openSettings();
      toast(`Progress ${mode === 'replace' ? 'replaced' : 'merged'} cleanly.`);
    } catch (_) {
      toast('Could not read this backup file. Use a .json file exported from this app.', 3600);
    }
  };
  reader.onerror = () => {
    toast('Could not read this backup file. Please try again.', 3600);
  };
  reader.readAsText(file);
}

// --- EVENT HANDLERS (buttons, inputs and keyboard shortcuts) -------------------------------------
document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.go)));

$('theme-quick-btn').addEventListener('click', () => {
  state.theme = currentTheme === 'dark' ? 'light' : 'dark';
  saveThemePref(state.theme);
  persistState();
  applyTheme();
});
$('settings-btn').addEventListener('click', openSettings);
$('close-settings').addEventListener('click', closeSettings);
$('settings-modal').addEventListener('click', (e) => { if (e.target.id === 'settings-modal') closeSettings(); });
$('theme-select').addEventListener('change', (e) => {
  state.theme = THEMES.includes(e.target.value) ? e.target.value : 'system';
  saveThemePref(state.theme);
  persistState();
  applyTheme();
});
$('icon-theme-select').addEventListener('change', (e) => {
  state.iconTheme = ICON_THEMES.includes(e.target.value) ? e.target.value : 'auto';
  saveIconThemePref(state.iconTheme);
  persistState();
  applyIconTheme();
});
$('pad-pos-select').addEventListener('change', (e) => {
  setPadPosition(e.target.value);
});
$('translit-picker').addEventListener('change', (e) => {
  if (!e.target || e.target.type !== 'checkbox') return;
  const ids = Array.from($('translit-picker').querySelectorAll('input[type="checkbox"]:checked')).map((el) => el.value);
  applyTranslitSelection(ids);
});
$('new-limit-select').addEventListener('change', (e) => {
  state.dailyNewLimit = snapNewLimit(+e.target.value);
  persistState();
  renderReview();
});
$('export-btn').addEventListener('click', exportProgress);
$('import-btn').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', (e) => {
  if (e.target.files && e.target.files[0]) importProgressFile(e.target.files[0]);
  e.target.value = '';
});
$('reset-btn').addEventListener('click', () => {
  if (confirm(t('resetConfirm'))) {
    cancelSession();
    resetQuizState();
    state = defaultState();
    invalidateMixupsCache();
    clearTraceCanvasState();
    persistState();
    refreshActiveViews();
    openSettings();
    toast('All progress reset.');
  }
});

// SRS
$('srs-reveal-btn').addEventListener('click', () => {
  srsRevealed = true;
  srsRevealWrap.style.display = 'none';
  srsAnswerEl.classList.add('open');
  $('srs-question').textContent = 'Here’s the answer';
  $('srs-hint').textContent = '';
});
document.querySelectorAll('.grade-btn').forEach((b) => b.addEventListener('click', () => gradeSrs(+b.dataset.grade)));
$('srs-jump-trace').addEventListener('click', () => {
  if (activeSrsIdx >= 0) openTrace(activeSrsIdx, 'trace');
});
$('srs-study-more').addEventListener('click', () => {
  if (!getDueQueue().unseenCount) { toast('Every card has already been introduced.'); return; }
  // Today-only bonus: lower today's count instead of raising the saved daily limit
  state.today.newIntroduced = Math.min(state.today.newIntroduced, state.dailyNewLimit) - 8;
  persistState();
  renderReview();
});

// Trace + delegated look-alike & picker handlers
initTracePointer();
$('word-pad-back').addEventListener('click', closeWordPad);
$('tr-look-wrap').addEventListener('click', (e) => {
  const b = e.target.closest('[data-jump]');
  if (b) selectTraceGlyph(+b.dataset.jump);
});
$('trace-picker').addEventListener('click', (e) => {
  const b = e.target.closest('[data-gi]');
  if (b) selectTraceGlyph(+b.dataset.gi);
});
$('btn-analyze').addEventListener('click', analyzeTrace);
$('btn-undo').addEventListener('click', () => undoLastStroke(false));
$('btn-eraser').addEventListener('click', () => {
  setTraceTool(traceTool === 'erase' ? 'draw' : 'erase');
});
$('btn-clear').addEventListener('click', () => {
  if (!traceStrokes.length && !heatActive && !memReveal && !traceDrawing && !currentStroke) return;
  stopReplay();
  resetActiveStroke();
  hideStylusCursor();
  traceStrokes = [];
  clearHeatOverlay();
  clearHeatScores();
  if (memReveal) {
    memReveal = false;
    renderTemplateCache(true);
    updateTraceMeta();
    syncTraceModeUI();
  }
  redrawUserStrokes();
});
document.querySelectorAll('#trace-mode .seg-btn').forEach((b) => {
  b.addEventListener('click', () => setTraceMode(b.dataset.tm));
});
$('btn-replay').addEventListener('click', () => {
  if (!traceStrokes.length) { toast('Nothing to replay yet.'); return; }
  clearHeatOverlay();
  clearHeatScores();
  stopReplay();
  let totalPts = 0;
  for (let i = 0; i < traceStrokes.length; i++) totalPts += traceStrokes[i].length;
  const dur = Math.min(1100, Math.max(400, totalPts * 12));
  const t0 = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - t0) / dur);
    if (p >= 1) {
      redrawUserStrokes();
      replayRaf = 0;
      return;
    }
    redrawUserStrokes(Math.max(1, Math.ceil(totalPts * p)));
    replayRaf = requestAnimationFrame(step);
  };
  replayRaf = requestAnimationFrame(step);
});
$('btn-mark-done').addEventListener('click', () => {
  const before = progressSnapshot();
  ensureToday();
  if (padKind === 'word') {
    const ww = getWordWriting(wordIdx);
    const w = WORDS[wordIdx];
    ww.practiced = true;
    markActivity();
    saveAndBadge();
    updateTraceMeta();
    toast(`${w.text} marked as practiced.`);
    announceProgress(before);
    return;
  }
  const today = todayDay();
  const card = getCard(traceIdx);
  const wasNew = !isSeen(card);
  if (wasNew) { // counts as a first review: box 2, due tomorrow
    if (card.introducedDay !== today) state.today.newIntroduced++;
    card.introducedDay = today;
    card.reviews = 1;
    card.box = 2;
    card.dueMinute = nowMinute() + MINUTES_PER_DAY;
  }
  markActivity();
  saveAndBadge();
  updateTraceMeta();
  const g = displayGlyph(ITEMS[traceIdx].ch);
  if (wasNew) toast(`${g} added to Review (Box 2) — it will come up tomorrow.`);
  else toast(`${g} is already in Review (Box ${card.box}).`);
  announceProgress(before);
});

const gridToggle = $('trace-grid-toggle');
const opacitySlider = $('guide-opacity'), lblOpacity = $('lbl-opacity');
const brushSlider = $('brush-size'), lblBrush = $('lbl-brush');
gridToggle.addEventListener('change', (e) => {
  state.prefs.showGrid = e.target.checked;
  persistState();
  renderTemplateCache(true);
});
opacitySlider.addEventListener('input', (e) => {
  state.prefs.guideOpacity = clampInt(e.target.value, 0, 60, 22);
  lblOpacity.textContent = `${state.prefs.guideOpacity}%`;
  scheduleSave();
  renderTemplateCache(true);
});
opacitySlider.addEventListener('change', persistState);
brushSlider.addEventListener('input', (e) => {
  state.prefs.brushSize = clampInt(e.target.value, 6, 28, 14);
  lblBrush.textContent = `${state.prefs.brushSize}px`;
  scheduleSave();
  if (heatActive) { clearHeatOverlay(); clearHeatScores(); }
  redrawUserStrokes();
});
brushSlider.addEventListener('change', persistState);
$('stylus-only-toggle').addEventListener('change', (e) => {
  state.prefs.stylusOnly = e.target.checked;
  persistState();
  toast(state.prefs.stylusOnly ? 'Stylus-only mode on — finger & palm touches ignored.' : 'Stylus & touch both enabled.', 2200);
});
$('stylus-pressure-toggle').addEventListener('change', (e) => {
  state.prefs.penPressure = e.target.checked;
  persistState();
  if (heatActive) { clearHeatOverlay(); clearHeatScores(); }
  redrawUserStrokes();
});
document.querySelectorAll('#pad-pos-control .pad-pos-btn').forEach((btn) => {
  btn.addEventListener('click', () => setPadPosition(btn.dataset.padPos));
});
syncTraceControls();

document.querySelectorAll('#trace-filter-pills .pill').forEach((p) => p.addEventListener('click', () => {
  traceCat = p.dataset.tcat;
  document.querySelectorAll('#trace-filter-pills .pill').forEach((x) => x.classList.toggle('active', x === p));
  renderTracePicker(true);
}));
$('trace-prev').addEventListener('click', () => {
  if (padKind === 'word') { stepWordPad(-1); return; }
  const list = getTraceFilteredItems();
  const i = list.findIndex((x) => x.idx === traceIdx);
  selectTraceGlyph(list[(i <= 0 ? list.length : i) - 1].idx);
});
$('trace-next').addEventListener('click', () => {
  if (padKind === 'word') { stepWordPad(1); return; }
  const list = getTraceFilteredItems();
  const i = list.findIndex((x) => x.idx === traceIdx);
  selectTraceGlyph(list[(i + 1) % list.length].idx);
});

let _resizeRaf = 0;
window.addEventListener('resize', () => {
  if (currentTab !== 'trace' || _resizeRaf) return;
  _resizeRaf = requestAnimationFrame(() => {
    _resizeRaf = 0;
    if (resizeTraceCanvas()) {
      renderTemplateCache(true);
      if (!heatActive) redrawUserStrokes();
    }
  });
});

// Matrix (delegated)
$('syllable-trace-base').addEventListener('click', () => openTrace(syllableBaseIdx, 'trace'));
$('matrix-sections').addEventListener('click', (e) => {
  const btn = e.target.closest('.m-cell');
  if (!btn) return;
  const idx = +btn.dataset.mi;
  if (SYLLABLE_TABLE && ITEMS[idx].category === SYLLABLE_TABLE.baseCategory) {
    syllableBaseIdx = idx;
    renderSyllableTable();
    if (activeMatrixBtn) activeMatrixBtn.classList.remove('active');
    btn.classList.add('active');
    activeMatrixBtn = btn;
    $('syllable-card').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } else {
    openTrace(idx, 'trace');
  }
});

// Words & Rules (delegated)
$('subtab-vocab').addEventListener('click', () => setWordsSubtab('vocab'));
$('subtab-rules').addEventListener('click', () => setWordsSubtab('rules'));
$('word-cats').addEventListener('click', (e) => {
  const b = e.target.closest('[data-wc]');
  if (!b) return;
  wordCatIdx = +b.dataset.wc;
  $('word-cats').querySelectorAll('[data-wc]').forEach((p) => p.classList.toggle('active', p === b));
  filterWordList();
});
wordsGridEl.addEventListener('click', (e) => {
  const writeBtn = e.target.closest('[data-write-word]');
  if (writeBtn) {
    openWordPad(+writeBtn.dataset.writeWord);
    return;
  }
  const btn = e.target.closest('[data-syl]');
  if (!btn) return;
  openTrace(firstItemIdx(btn.dataset.syl), 'trace');
});
wordSearchEl.addEventListener('input', filterWordList);
$('toggle-readable').addEventListener('change', (e) => { onlyReadable = e.target.checked; filterWordList(); });
$('toggle-bridge').addEventListener('change', (e) => {
  state.prefs.showBridge = e.target.checked;
  persistState();
  syncWordToggles();
});
$('toggle-tr').addEventListener('change', (e) => {
  state.prefs.showTransliteration = e.target.checked;
  persistState();
  syncWordToggles();
});

// Quiz (delegated)
document.querySelectorAll('.mode-card').forEach((b) => b.addEventListener('click', () => setQuizMode(b.dataset.mode)));
document.querySelectorAll('#quiz-scope-pills .pill').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.scope === 'unit') qUnit = -1;
  setQuizScope(b.dataset.scope);
  syncScopeLabels();
}));
$('qz-type-form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (qState && qState.answered) { nextQuizQ(); return; }
  if (!$('qz-type-input').value.trim()) { toast('Type the sound first — or tap Show answer.'); return; }
  answerTyped($('qz-type-input').value);
});
$('qz-type-giveup').addEventListener('click', () => answerTyped(''));
document.querySelectorAll('#quiz-len-pills .pill').forEach((b) => b.addEventListener('click', () => {
  qLen = +b.dataset.len;
  document.querySelectorAll('#quiz-len-pills .pill').forEach((x) => x.classList.toggle('active', x === b));
}));
$('quiz-lookalike').addEventListener('change', (e) => {
  state.prefs.lookAlikeOptions = e.target.checked;
  persistState();
});
$('quiz-start-btn').addEventListener('click', startQuiz);
$('qz-next-btn').addEventListener('click', nextQuizQ);
$('qz-options').addEventListener('click', (e) => {
  const b = e.target.closest('.opt-btn');
  if (b && !b.disabled) answerQuiz(+b.dataset.oi);
});
$('qz-quit-btn').addEventListener('click', () => {
  if (qState && (qState.idx > 0 || qState.session)) { finishQuiz(); return; } // show score for answered questions
  $('quiz-active').style.display = 'none';
  $('quiz-setup').style.display = 'grid';
  if (navPos > 0 && navStack[navPos - 1].tab === 'quiz' && navStack[navPos - 1].quizView === 'setup') goBack();
  else replaceNav({ tab: 'quiz', quizView: 'setup', modal: false });
});
$('qs-again').addEventListener('click', startQuiz);
$('qs-back').addEventListener('click', () => {
  $('quiz-summary').style.display = 'none';
  $('quiz-setup').style.display = 'grid';
  if (navPos > 0 && navStack[navPos - 1].tab === 'quiz' && navStack[navPos - 1].quizView === 'setup') goBack();
  else replaceNav({ tab: 'quiz', quizView: 'setup', modal: false });
});

// Home (delegated) + session bar
$('view-home').addEventListener('click', (e) => {
  const t = e.target;
  if (t.closest('#session-start')) {
    if (session) enterSessionStep();
    else startSession();
    return;
  }
  if (t.closest('#see-words')) {
    onlyReadable = true;
    $('toggle-readable').checked = true;
    switchTab('words', { noPush: true, keepScroll: true });
    setWordsSubtab('vocab');
    return;
  }
  if (t.closest('#mixup-drill')) {
    setQuizMode('look');
    setQuizScope('learned');
    qUnit = -1;
    syncScopeLabels();
    switchTab('quiz', { noPush: true, keepScroll: true });
    startQuiz({ mode: 'look', len: 10, scope: 'learned' });
    return;
  }
  const chip = t.closest('[data-ti]');
  if (chip) { openTrace(+chip.dataset.ti, 'trace'); return; }
  const rb = t.closest('[data-rule]');
  if (rb) { openRule(+rb.dataset.rule); return; }
  const ua = t.closest('[data-ua]');
  if (!ua) return;
  const u = PATH_UNITS[+ua.dataset.u];
  if (ua.dataset.ua === 'learn') {
    const fresh = u.letterIdx.filter((i) => !isSeen(state.cards[i]));
    learnFocus = fresh.length ? u.index : -1;
    if (fresh.length && state.today.newIntroduced >= state.dailyNewLimit) {
      toast('Daily new-letter limit reached — tap “Learn 8 more letters” on the Review screen to keep going.',
        3600);
    }
    switchTab('review');
  } else if (ua.dataset.ua === 'trace') {
    traceUnit = u.index;
    traceCat = 'unit';
    document.querySelectorAll('#trace-filter-pills .pill').forEach((x) => {
      x.classList.toggle('active', x.dataset.tcat === 'unit');
    });
    syncScopeLabels();
    const first = u.letterIdx.find((i) => bestTrace(i) < GOOD_SCORE);
    openTrace(first !== undefined ? first : u.letterIdx[0], 'trace');
    renderTracePicker(true);
  } else {
    qUnit = u.index;
    setQuizScope('unit');
    syncScopeLabels();
    const standalone = u.letterIdx.filter((i) => QUIZ_POOL_SETS.nm.has(i)).length;
    setQuizMode(standalone >= 4 || !QUIZ_POOLS.signs.length ? 'g2s' : 'signs');
    switchTab('quiz', { noPush: true, keepScroll: true });
    startQuiz();
  }
});
$('path-list').addEventListener('toggle', (e) => {
  const d = e.target;
  if (d && d.dataset && d.dataset.u !== undefined) unitOpen[+d.dataset.u] = d.open;
}, true);
$('sb-primary').addEventListener('click', () => {
  if (!session) return;
  if (currentTab !== SESSION_TABS[session.step]) { switchTab(SESSION_TABS[session.step]); return; }
  if (session.step === 1 && session.ready) finishSessionStep(true);
});
$('sb-skip').addEventListener('click', () => {
  if (!session) return;
  if (session.step === 2 && qState && qState.session) {
    qState.session = false;
    $('quiz-active').style.display = 'none';
    $('quiz-setup').style.display = 'grid';
  }
  finishSessionStep(false);
});
$('sb-end').addEventListener('click', endSession);

// Keyboard shortcuts + midnight rollover + flush debounced writes
document.addEventListener('keydown', (e) => {
  const modalOpen = $('settings-modal').classList.contains('open');
  if (e.key === 'Escape' && modalOpen) { closeSettings(); return; }
  if (modalOpen) return;
  if (e.key === 'Escape' && langMenuOpen()) {
    e.preventDefault();
    closeLangMenu($('lang-switch').contains(document.activeElement));
    return;
  }
  const tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return; // typing, not a shortcut
  const isGradeKey = ['1', '2', '3', '4'].includes(e.key);
  if (currentTab === 'review' && activeSrsIdx >= 0) {
    if (e.code === 'Space') { e.preventDefault(); if (!srsRevealed) $('srs-reveal-btn').click(); }
    else if (srsRevealed && isGradeKey) gradeSrs(+e.key);
  } else if (currentTab === 'quiz' && $('quiz-active').style.display === 'block') {
    if (isGradeKey && qState && !qState.answered && qState.mode !== 'type') answerQuiz(+e.key - 1);
    else if (e.key === 'Enter' && qState && qState.answered) { e.preventDefault(); nextQuizQ(); }
  } else if (currentTab === 'trace') {
    if (!e.altKey && !e.ctrlKey && !e.metaKey) {
      if (e.key === 'ArrowLeft') $('trace-prev').click();
      if (e.key === 'ArrowRight') $('trace-next').click();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); $('btn-undo').click(); }
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (_saveTimer) persistState();
  } else if (ensureToday()) {
    persistState();
    if (currentTab === 'review') renderReview();
    else if (currentTab === 'home') renderHome();
    else updateBadges();
  }
});
const SCROLL_KEY = 'script-studio-scroll';
window.addEventListener('pagehide', () => {
  if (_saveTimer) persistState();
  // The page is built after loading, so the browser can't restore the scroll position on reload; we do
  try { sessionStorage.setItem(SCROLL_KEY, JSON.stringify({ href: location.href, y: window.scrollY || 0 })); } catch (_) {}
});

// Offline support (service worker)
// Offline support needs HTTPS (or localhost); opening index.html as a file runs in "Local Mode"
const canUseServiceWorker = 'serviceWorker' in navigator
  && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname));
if (canUseServiceWorker) {
  const registerSW = () => {
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      $('sw-badge').textContent = 'Caching…';
      $('sw-detail').textContent = 'Service worker registered — preparing offline files…';
      const waitForActive = (sw) => new Promise((resolve) => {
        if (!sw || sw.state === 'activated' || sw.state === 'redundant') { resolve(); return; }
        const onChange = () => {
          if (sw.state === 'activated' || sw.state === 'redundant') {
            sw.removeEventListener('statechange', onChange);
            resolve();
          }
        };
        sw.addEventListener('statechange', onChange);
      });
      const pending = reg.installing || reg.waiting;
      (pending ? waitForActive(pending) : Promise.resolve())
        .then(() => navigator.serviceWorker.ready)
        .then((readyReg) => {
        // Pre-cache every asset (including fonts) for the learner's chosen language(s)
        const ids = (window.ScriptStudio.chosen || []).filter(Boolean).map((l) => l.id);
        const tlIds = selectedTranslitIds.filter((id) => !ids.includes(id));
        if (tlIds.length) readyReg.active.postMessage({ type: 'cache-translit', ids: tlIds });
        if (!readyReg.active || !ids.length) {
          $('sw-badge').textContent = 'Offline Ready';
          $('sw-detail').textContent = `Service worker active (${readyReg.scope})`;
          return;
        }
        const markReady = (failed) => {
          if (failed > 0) {
            $('sw-badge').textContent = 'Partial Cache';
            $('sw-detail').textContent = `${failed} offline file${failed === 1 ? '' : 's'} could not be cached yet (${readyReg.scope})`;
          } else {
            $('sw-badge').textContent = 'Offline Ready';
            $('sw-detail').textContent = `Service worker active — offline files ready (${readyReg.scope})`;
          }
        };
        if (typeof MessageChannel !== 'function') {
          readyReg.active.postMessage({ type: 'cache-languages', ids });
          markReady(0);
          return;
        }
        const channel = new MessageChannel();
        const fallbackTimer = setTimeout(() => {
          $('sw-badge').textContent = 'Offline Ready';
          $('sw-detail').textContent = `Service worker active (${readyReg.scope})`;
        }, 10000);
        channel.port1.onmessage = (event) => {
          clearTimeout(fallbackTimer);
          const msg = event.data || {};
          markReady(msg.failed || 0);
          channel.port1.close();
        };
        readyReg.active.postMessage({ type: 'cache-languages', ids }, [channel.port2]);
      });
    }).catch(() => {
      $('sw-badge').textContent = 'Local Mode';
      $('sw-detail').textContent = 'Run via localhost or HTTPS for offline caching.';
    });
  };
  if (document.readyState === 'complete') registerSW();
  else window.addEventListener('load', registerSW);
} else {
  $('sw-badge').textContent = 'Local Mode';
  $('sw-detail').textContent = `Serve over HTTP localhost or GitHub Pages to enable SW v${APP_VERSION}.`;
}

// Redraw the tracing guide once the language font is ready (first paint may use a fallback)
if (LANG.font && LANG.font.family && document.fonts && document.fonts.load) {
  Promise.all(['400', '600'].map((w) => document.fonts.load(`${w} 40px "${LANG.font.family}"`, LANG.font.sample || '')))
    .then(remeasureGuide)
    .catch(() => {});
  // Any later font load (e.g. on a slow network) also re-measures, so scores never use a fallback font
  if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', remeasureGuide);
}
function remeasureGuide() {
  cachedMaskKey = '';
  tplCacheKey = '';
  tplShownKey = '';
  if (currentTab === 'trace') renderTemplateCache(true);
}

// --- START-UP ------------------------------------------------------------------------------------
// Show the "How Review works" explainer open until the learner has started 10 letters
if (ITEMS.filter((_, i) => isSeen(state.cards[i])).length < 10) $('how-review').open = true;
applyTheme();
syncPadKindDom();
updateTraceMeta();
syncTraceModeUI();
syncScopeLabels();
updateBadges();
initNavigation();
try {
  const saved = JSON.parse(sessionStorage.getItem(SCROLL_KEY) || 'null');
  sessionStorage.removeItem(SCROLL_KEY);
  if (saved && saved.href === location.href && saved.y > 0) {
    requestAnimationFrame(() => window.scrollTo({ top: saved.y, behavior: 'instant' }));
  }
} catch (_) {}
})();
