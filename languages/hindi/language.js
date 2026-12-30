/* Hindi pack — language definition
 *
 * Everything the core app needs to know about Hindi that isn't plain content: names and wording,
 * letter categories, the bridge script (Malayalam), the Matrix layout, the consonant × vowel-sign
 * chart (barakhadi), and transliteration rules for typed answers and search.
 * Learning content is in content.js; tracing-guide geometry in glyphs.js; fonts in fonts.css.
 */
ScriptStudio.define('language', {
  id: 'hindi',
  name: 'Hindi',
  nativeName: 'हिन्दी',
  htmlLang: 'hi',
  appName: 'Akshar',
  appTitle: 'Akshar — Hindi Script Studio',
  brandMark: 'अ',

  font: {
    family: 'Studio Devanagari',
    sample: 'क',
  },

  // Default transliteration scripts shown before the learner customises Settings → Transliteration scripts
  defaultTranslit: ['malayalam'],

  // Every letter and word is also shown in Malayalam script (its sound in Roman letters is `sound`)
  bridge: {
    name: 'Malayalam',
    description: 'Malayalam script',
    htmlLang: 'ml',
    combiningMarks: /^[\u0D00-\u0D03\u0D3B\u0D3C\u0D3E-\u0D4D\u0D57\u0D62\u0D63]/,
  },

  inherentVowel: 'a',

  categories: [
    { id: 'vowel', label: 'Vowels' },
    { id: 'consonant', label: 'Consonants' },
    { id: 'nukta', label: 'Dotted letters', signsQuiz: true, memoryNoun: 'the dotted letter', tileLabel: 'dotted' },
    { id: 'matra', label: 'Vowel signs', combining: true, signsQuiz: true, memoryNoun: 'the vowel sign', tileLabel: 'sign' },
    { id: 'conjunct', label: 'Joined letters', memoryNoun: 'the joined letter' },
  ],

  matrixSections: [
    { title: 'Vowels (स्वर)', category: 'vowel' },
    { title: 'Velar Consonants (क-वर्ग)', group: 'c_vel' },
    { title: 'Palatal Consonants (च-वर्ग)', group: 'c_pal' },
    { title: 'Retroflex Consonants (ट-वर्ग)', group: 'c_ret' },
    { title: 'Dental Consonants (त-वर्ग)', group: 'c_den' },
    { title: 'Labial Consonants (प-वर्ग)', group: 'c_lab' },
    { title: 'Semivowels (य र ल व)', group: 'c_app' },
    { title: 'Sibilants & H (श ष स ह)', group: 'c_sib' },
    { title: 'Dotted Letters (नुक़्ता)', category: 'nukta' },
    { title: 'Vowel Signs (मात्रा)', category: 'matra' },
    { title: 'Joined Letters (संयुक्त अक्षर)', category: 'conjunct' },
  ],

  syllableTable: {
    title: 'Consonant × Vowel Chart (Barakhadi)',
    baseCategory: 'consonant',
    baseNoun: 'consonant',
    defaultBase: 'क',
    signs: [
      { sign: '', p: 'a', sound: 'a', bridge: '' },
      { sign: 'ा', p: 'aa', sound: 'ā', bridge: 'ാ' },
      { sign: 'ि', p: 'i', sound: 'i', bridge: 'ി' },
      { sign: 'ी', p: 'ii', sound: 'ī', bridge: 'ീ' },
      { sign: 'ु', p: 'u', sound: 'u', bridge: 'ു' },
      { sign: 'ू', p: 'uu', sound: 'ū', bridge: 'ൂ' },
      { sign: 'ृ', p: 'r.', sound: 'ri', bridge: 'ൃ' },
      { sign: 'े', p: 'ee', sound: 'e', bridge: 'േ' },
      { sign: 'ै', p: 'ai', sound: 'ai', bridge: 'ൈ' },
      { sign: 'ो', p: 'oo', sound: 'o', bridge: 'ോ' },
      { sign: 'ौ', p: 'au', sound: 'au', bridge: 'ൗ' },
      { sign: 'ं', p: 'a M', sound: 'aṁ', bridge: 'ം' },
      { sign: 'ः', p: 'a H', sound: 'aḥ', bridge: 'ഃ' },
      { sign: '्', p: '_', sound: '', bridge: '്', removesVowel: true },
    ],
  },

  // Review card: a vowel sign shown on क ("With क (ka): का = kā")
  signExample(letter) {
    if (letter.ch === '्') return { base: 'क', baseSound: 'ka', text: 'क्', sound: 'k (vowel removed)' };
    const sound = letter.sound.split('/')[0].trim().replace('̐', '');
    const vowel = sound === 'ṁ' || sound === 'ḥ' ? 'a' + sound : sound;
    return { base: 'क', baseSound: 'ka', text: 'क' + letter.ch, sound: 'k' + vowel };
  },

  transliteration: {
    alternates: {
      'ā': ['aa'], 'ī': ['ii', 'ee'], 'ū': ['uu', 'oo'], 'ŏ': ['o', 'aw'],
      'ṅ': ['n', 'ng'], 'ñ': ['n', 'ny'], 'ś': ['s', 'sh'], 'ṣ': ['s', 'sh'],
      'ṭ': ['t'], 'ḍ': ['d'], 'ṇ': ['n'], 'ṛ': ['r', 'd'], 'ġ': ['g', 'gh'],
      'ṁ': ['m', 'n'], 'ḥ': ['h'], 'ŭ': ['u'], 'c': ['c', 'ch'],
    },
    extraAnswers: {
      'ऋ': ['ru', 'r'],
      'ृ': ['ru', 'r'],
      'ज़': ['ja'],
      'फ़': ['pha'],
      'ख़': ['xa'],
      'क्ष': ['ksha', 'chha'],
      'ज्ञ': ['gya', 'jna', 'gna'],
      'श्र': ['shra'],
      'ँ': ['n', 'm', 'chandrabindu'],
      'ं': ['anusvara'],
      '्': ['halant', 'virama'],
    },
    searchRewrites: [
      [/[śṣ]/g, 'sh'],
      [/c(?!h)/g, 'ch'],
      [/ṛ/g, 'r'],
    ],
  },

  text: {
    matrixDesc: 'Articulation grid, Malayalam equivalents, and the consonant × vowel chart',
    signsQuizTitle: 'Vowel Signs & Dotted Letters',
    signsQuizDesc: 'Matras and nukta letters',
    searchExample: 'pani',
    typeHint: 'Long vowels: double them (aa, ii, uu). Dots and accents are optional.',
    doneWord: 'ठीक',
  },
});
