/* Malayalam pack — language definition
 *
 * Everything the core app needs to know about Malayalam that isn't plain content:
 * names and wording, letter categories, the bridge script (Devanagari), the Matrix layout,
 * the consonant × vowel-sign table, and transliteration rules for typed answers and search.
 * Learning content is in content.js; tracing-guide geometry in glyphs.js; fonts in fonts.css.
 */
ScriptStudio.define('language', {
  id: 'malayalam', // must match the folder name and the entry in languages/index.js
  name: 'Malayalam', // used in sentences such as "Pick the matching Malayalam letter"
  nativeName: 'മലയാളം',
  htmlLang: 'ml', // lang attribute for text in this script
  appName: 'Aksharam',
  appTitle: 'Aksharam — Malayalam Script Studio',
  brandMark: 'മ',

  // Font used for letters and the tracing guide (declared in fonts.css)
  font: {
    family: 'Studio Malayalam',
    sample: 'ക', // a character the font contains; used to detect when it has loaded
  },

  // Default transliteration scripts shown before the learner customises Settings → Transliteration scripts
  defaultTranslit: ['hindi'],

  // Familiar script shown alongside each letter (kept for legacy wording/rules).
  bridge: {
    name: 'Devanagari',
    description: 'Hindi script', // as in "Same letter in Hindi script"
    htmlLang: 'hi',
    // Vowel signs that cannot stand alone are shown on a dotted circle (◌े)
    combiningMarks: /^[\u0900-\u0903\u093A-\u094F\u0955-\u0957\u0962\u0963]/,
  },

  // Sound every consonant carries (removed when a vowel sign is added in the syllable table)
  inherentVowel: 'a',

  /* Letter categories, in the order they appear as Trace filters.
   *   combining:  a sign written on another letter (shown on a dotted circle ◌)
   *   signsQuiz:  included in the "signs" quiz mode
   *   memoryNoun: used in "Write the vowel sign … from memory"
   *   tileLabel:  short label under the sound in write-from-memory tiles
   */
  categories: [
    { id: 'vowel', label: 'Vowels' },
    { id: 'consonant', label: 'Consonants' },
    { id: 'chillu', label: 'Chillu', signsQuiz: true, memoryNoun: 'the chillu', tileLabel: 'chillu' },
    { id: 'matra', label: 'Vowel signs', combining: true, signsQuiz: true, memoryNoun: 'the vowel sign', tileLabel: 'sign' },
    { id: 'conjunct', label: 'Conjuncts', memoryNoun: 'the conjunct' },
  ],

  // Matrix tab: sections in display order; each picks letters by category or by group (see content.js)
  matrixSections: [
    { title: 'Vowels (Swaram)', category: 'vowel' },
    { title: 'Velar Consonants (കവർഗ്ഗം)', group: 'c_vel' },
    { title: 'Palatal Consonants (ചവർഗ്ഗം)', group: 'c_pal' },
    { title: 'Retroflex Consonants (ടവർഗ്ഗം)', group: 'c_ret' },
    { title: 'Dental Consonants (തവർഗ്ഗം)', group: 'c_den' },
    { title: 'Labial Consonants (പവർഗ്ഗം)', group: 'c_lab' },
    { title: 'Approximants (യ ര ല വ)', group: 'c_app' },
    { title: 'Sibilants & H (ശ ഷ സ ഹ)', group: 'c_sib' },
    { title: 'Malayalam Specials (ള ഴ റ)', group: 'c_spc' },
    { title: 'Atomic Chillu Letters', category: 'chillu' },
    { title: 'Vowel Signs & Modifiers', category: 'matra' },
    { title: 'High-Frequency Conjuncts', category: 'conjunct' },
  ],

  // Matrix tab: consonant × vowel-sign table. Remove this block if the script has no such table.
  syllableTable: {
    title: 'Consonant × Vowel Composer (Gunintam)',
    baseCategory: 'consonant', // tapping a letter of this category makes it the base
    baseNoun: 'consonant', // as in "Tap any consonant below…"
    defaultBase: 'ക',
    // sign: added to the base · sound: replaces the inherent vowel · bridge: the bridge-script sign
    // removesVowel: the sign silences the vowel instead of adding one
    signs: [
      { sign: '', p: 'a', sound: 'a', bridge: '' },
      { sign: 'ാ', p: 'aa', sound: 'ā', bridge: 'ा' },
      { sign: 'ി', p: 'i', sound: 'i', bridge: 'ि' },
      { sign: 'ീ', p: 'ii', sound: 'ī', bridge: 'ी' },
      { sign: 'ു', p: 'u', sound: 'u', bridge: 'ु' },
      { sign: 'ൂ', p: 'uu', sound: 'ū', bridge: 'ू' },
      { sign: 'ൃ', p: 'r.', sound: 'ṛ', bridge: 'ृ' },
      { sign: 'െ', p: 'e', sound: 'e', bridge: 'े', note: '(short)' },
      { sign: 'േ', p: 'ee', sound: 'ē', bridge: 'े', note: '(long)' },
      { sign: 'ൈ', p: 'ai', sound: 'ai', bridge: 'ै' },
      { sign: 'ൊ', p: 'o', sound: 'o', bridge: 'ो', note: '(short)' },
      { sign: 'ോ', p: 'oo', sound: 'ō', bridge: 'ो', note: '(long)' },
      { sign: 'ൗ', p: 'au', sound: 'au', bridge: 'ौ' },
      { sign: 'ം', p: 'a M', sound: 'aṁ', bridge: 'ं' },
      { sign: '്', p: '_', sound: '', bridge: '्', removesVowel: true },
    ],
  },

  // Review card: how a vowel sign looks on a consonant ("With ക (ka): കാ = kā")
  signExample(letter) {
    const sound = letter.sound.split('/')[0].trim();
    if (letter.ch === '്') return { base: 'ക', baseSound: 'ka', text: 'ക്', sound: 'k (vowel removed)' };
    const vowel = sound === 'ṁ' || sound === 'ḥ' ? 'a' + sound : sound;
    return { base: 'ക', baseSound: 'ka', text: 'ക' + letter.ch, sound: 'k' + vowel };
  },

  transliteration: {
    // Plain-keyboard spellings accepted for each accented character in "Type the Sound".
    // The first spelling is also used to normalise what the learner types.
    alternates: {
      'ā': ['aa'], 'ī': ['ii', 'ee'], 'ū': ['uu', 'oo'], 'ē': ['ee', 'ae'], 'ō': ['oo'],
      'ṅ': ['n', 'ng'], 'ñ': ['n', 'ny', 'nj'], 'ś': ['s', 'sh'], 'ṣ': ['s', 'sh'],
      'ṭ': ['t'], 'ḍ': ['d'], 'ṇ': ['n'], 'ḷ': ['l'], 'ḻ': ['l', 'zh'], 'ṟ': ['r'], 'ṯ': ['t'],
      'ṛ': ['r', 'ru', 'ri'], 'ṁ': ['m'], 'ḥ': ['h'], 'ŭ': ['u'], 'c': ['c', 'ch'],
    },
    // Extra answers accepted for particular letters (how they are often spelled informally)
    extraAnswers: {
      'ങ്ങ': ['nga', 'ngga'],
      'ങ്ക': ['nga', 'ngga'],
      'ഞ്ച': ['nja', 'njja'],
      'ഞ്ഞ': ['nya', 'nnya'],
      'ന്ത': ['nda'],
      'മ്പ': ['mba'],
      'ഫ': ['fa'],
    },
    // Common informal spellings the Words search also understands (applied after ā → aa etc.)
    searchRewrites: [
      [/ḻ/g, 'zh'],
      [/[śṣ]/g, 'sh'],
      [/c(?!h)/g, 'ch'],
    ],
  },

  // Wording that differs from the core defaults (see TEXT in core/app.js for every key)
  text: {
    matrixDesc: 'Articulation grid, Devanagari equivalents, and interactive vowel-sign composer',
    signsQuizTitle: 'Chillu & Vowel Signs',
    signsQuizDesc: 'Pure consonants and vowel signs',
    searchExample: 'kaappi',
    typeHint: 'Long vowels: double them (aa, ii, uu, ee, oo). Dots and accents are optional.',
    doneWord: 'ശരി', // shown when nothing is due in Review ("okay")
  },

  // Earlier builds saved progress under these names; it is imported automatically once
  legacyProgress: {
    storageKey: 'malayalam-studio-progress',
    appId: 'malayalam-script-studio',
    renamedPrefs: { showDevanagari: 'showBridge' }, // old preference name → current name
  },
});
