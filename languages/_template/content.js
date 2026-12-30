/* TEMPLATE — learning content for a new language pack (example values: a few Greek letters)
 *
 * Required: letters, words (at least 4) and wordCategories. Optional: rules, lookAlikeGroups,
 * learningPath (without one, all letters form a single stage in the order listed here).
 * Letters refer to each other by the letter itself. Mistakes (an unknown letter or category,
 * syllables that don't spell the word) are reported in the browser console on start-up.
 */
ScriptStudio.define('content', {
  /* ch:         the letter (or sign / conjunct) exactly as written
   * p:          canonical ASCII phoneme tokens (see core/phonemes.js), space-separated
   * category:   a category id from language.js
   * subgroup:   short label shown on cards
   * group:      (optional) Matrix section id, if matrixSections pick by group
   * sound:      Roman transliteration, as the learner would type it (use / for alternatives: 'k / s')
   * ipa:        (optional) pronunciation hint for humans
   * lookAlikes: (optional) letters shown under "Don't confuse with"
   * tip:        (optional) one-line memory aid
   */
  letters: [
    { ch: 'α', p: 'a', category: 'vowel', subgroup: 'Vowel', sound: 'a', ipa: '/a/', lookAlikes: ['ο'], tip: 'Like a round a.' },
    { ch: 'ε', p: 'e', category: 'vowel', subgroup: 'Vowel', sound: 'e', ipa: '/e/', lookAlikes: ['σ'], tip: 'A backwards 3.' },
    { ch: 'ι', p: 'i', category: 'vowel', subgroup: 'Vowel', sound: 'i', ipa: '/i/', lookAlikes: ['τ'], tip: 'An i without its dot.' },
    { ch: 'ο', p: 'o', category: 'vowel', subgroup: 'Vowel', sound: 'o', ipa: '/o/', lookAlikes: ['α', 'σ'], tip: 'Just like o.' },
    { ch: 'κ', p: 'k', category: 'consonant', subgroup: 'Velar', sound: 'k', ipa: '/k/', lookAlikes: [], tip: 'Like k.' },
    { ch: 'μ', p: 'm', category: 'consonant', subgroup: 'Labial', sound: 'm', ipa: '/m/', lookAlikes: ['ν'], tip: 'A u with a tail.' },
    { ch: 'ν', p: 'n', category: 'consonant', subgroup: 'Dental', sound: 'n', ipa: '/n/', lookAlikes: ['μ'], tip: 'Looks like v, sounds like n.' },
    { ch: 'τ', p: 't', category: 'consonant', subgroup: 'Dental', sound: 't', ipa: '/t/', lookAlikes: ['ι'], tip: 'A small t.' },
    { ch: 'σ', p: 's', category: 'consonant', subgroup: 'Sibilant', sound: 's', ipa: '/s/', lookAlikes: ['ο'], tip: 'An o with a tail.' },
  ],

  wordCategories: ['Basics'],

  // syllables: [written part, its sound] — joined together they must spell the word exactly
  // overrides: (optional) target-script spelling exceptions, e.g. { hindi: '...', malayalam: '...' }
  words: [
    { text: 'και', p: 'k ai', sound: 'kai', meaning: 'and', category: 'Basics', syllables: [['και', 'kai']], note: 'αι reads like e.' },
    { text: 'να', p: 'n a', sound: 'na', meaning: 'to', category: 'Basics', syllables: [['να', 'na']], note: '' },
    { text: 'με', p: 'm e', sound: 'me', meaning: 'with', category: 'Basics', syllables: [['με', 'me']], note: '' },
    { text: 'τα', p: 't a', sound: 'ta', meaning: 'the (plural)', category: 'Basics', syllables: [['τα', 'ta']], note: '' },
    { text: 'μα', p: 'm a', sound: 'ma', meaning: 'but', category: 'Basics', syllables: [['μα', 'ma']], note: '' },
  ],

  // (optional) Reading rules; learningPath stages link to them by number (1 = first rule)
  rules: [
    { title: '1. Vowel pairs', body: 'αι is read as e, as in και.', examples: [['και', 'ke']] },
  ],

  // (optional) Groups of letters that are easy to confuse (used for quiz distractors)
  lookAlikeGroups: [
    ['ο', 'σ', 'α'],
    ['μ', 'ν'],
  ],

  // (optional) Stages; Review introduces new letters in this order
  learningPath: [
    { title: 'First letters', description: 'Vowels and a few consonants.', letters: ['α', 'ε', 'ι', 'ο', 'κ', 'μ'], rules: [1] },
    { title: 'More consonants', description: 'The rest of the example letters.', letters: ['ν', 'τ', 'σ'], rules: [] },
  ],
});
