/* English pack — language definition
 *
 * English (Roman script) for learners who read Malayalam or Hindi. Every letter and word is shown with
 * a simple pronunciation (`sound`) and its sound in Malayalam and Hindi script (the bridge,
 * "Malayalam · Hindi"); word meanings are given in Malayalam and Hindi too.
 */
ScriptStudio.define('language', {
  id: 'english',
  name: 'English',
  nativeName: 'English',
  htmlLang: 'en',
  appName: 'ABC',
  appTitle: 'ABC — English Script Studio',
  brandMark: 'A',

  font: {
    family: 'Studio Latin',
    sample: 'a',
  },

  // Default transliteration scripts shown before the learner customises Settings → Transliteration scripts
  defaultTranslit: ['malayalam', 'hindi'],

  // Two scripts are shown together as "Malayalam · Hindi"
  bridge: {
    name: 'Malayalam · Hindi',
    description: 'Malayalam and Hindi',
  },

  categories: [
    { id: 'vowel', label: 'Vowels' },
    { id: 'consonant', label: 'Consonants' },
    { id: 'capital', label: 'Capitals', memoryNoun: 'the capital letter', tileLabel: 'capital' },
    { id: 'team', label: 'Letter teams', signsQuiz: true, memoryNoun: 'the letter team', tileLabel: 'team' },
  ],

  matrixSections: [
    { title: 'Vowels (small letters)', category: 'vowel' },
    { title: 'Consonants (small letters)', category: 'consonant' },
    { title: 'Capital Letters', category: 'capital' },
    { title: 'Letter Teams (two letters, one sound)', category: 'team' },
  ],

  transliteration: {
    alternates: {
      'ā': ['aa', 'a'], 'ī': ['ee', 'i'], 'ū': ['oo', 'u'], 'ē': ['ay', 'e'], 'ō': ['oh', 'o'],
      'ŏ': ['o', 'aw'], 'æ': ['a'],
    },
    extraAnswers: {
      c: ['c', 'k', 's'], g: ['j'], x: ['x'], q: ['q', 'kw'], y: ['i', 'ai'], w: ['v'], v: ['w'],
      C: ['c', 'k', 's'], G: ['j'], X: ['x'], Q: ['q', 'kw'], Y: ['i', 'ai'], W: ['v'], V: ['w'],
      th: ['dh', 'd'], ph: ['ph'], wh: ['wh', 'v'], ck: ['ck'], ow: ['o', 'oh'], ou: ['u', 'oo'],
      ea: ['e'], oo: ['u'], er: ['ur', 'ir'],
    },
    searchRewrites: [
      [/æ/g, 'a'],
      [/ŏ/g, 'o'],
    ],
  },

  text: {
    bridgeLabel: 'Sound in {bridgeDescription}',
    matrixDesc: 'Every letter with its sound in Malayalam and Hindi script',
    signsQuizTitle: 'Letter Teams',
    signsQuizDesc: 'sh, ch, ee, oo and other pairs',
    searchExample: 'water',
    typeHint: 'Type the sound: ee, oo, ay, sh… Accents are optional.',
    typePlaceholder: 'Type the sound, e.g. b',
    meaningToWordDesc: 'See the Malayalam · Hindi meaning, pick the English word',
    doneWord: 'OK!',
  },
});
