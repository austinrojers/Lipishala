/* TEMPLATE — language definition for a new language pack
 *
 * To start a new language: copy this folder to languages/<id>/ (e.g. languages/tamil/), set `id` below
 * to the same <id>, replace the example values (a few Greek letters), and add an entry for the folder in
 * languages/index.js (with its card details: appName, accent, sample, shownWith, summary).
 * See README → "Adding a Language" for the full checklist.
 * Optional extras: a font in fonts/ (tools/subset_font.py) and glyphs.js (tools/make_glyphs.py).
 * Complete examples: languages/malayalam, languages/hindi (one bridge script) and languages/english
 * (two bridge scripts shown together).
 *
 * Only id, name, categories and matrixSections are required. Everything marked (optional) can be
 * deleted; the matching feature is simply hidden.
 */
ScriptStudio.define('language', {
  id: 'example', // must match the folder name and the entry in languages/index.js
  name: 'Greek', // used in sentences such as "Pick the matching Greek letter"
  nativeName: 'Ελληνικά',
  htmlLang: 'el', // language code for text in this script
  appName: 'Grammata', // (optional) the language's own app name, shown in the language menu
  appTitle: 'Grammata — Greek Script Studio', // (optional) full name
  brandMark: 'Γ', // (optional) letter shown on the language button in the top bar

  // (optional) Default transliteration script pack IDs shown before the user customises Settings
  // defaultTranslit: ['hindi'],

  // (optional) Bundled font declared in fonts/fonts.css. Without it the device's own fonts are used.
  // font: { family: 'Studio Greek', sample: 'α' },

  // (optional) A familiar script shown alongside each letter (Malayalam uses Devanagari, Hindi uses
  // Malayalam). To show two, give both names and write each bridge as "one · other" (see English).
  // bridge: { name: 'Latin', description: 'English letters', htmlLang: 'en' },

  // Sound every consonant carries, if the script has one (e.g. 'a' in Indian scripts). (optional)
  // inherentVowel: 'a',

  /* Letter categories, in the order they appear as Trace filters. Every letter in content.js must use one.
   *   combining:  true for signs written on another letter (shown on a dotted circle ◌)
   *   signsQuiz:  true to include the category in the "signs" quiz mode (hidden if none)
   *   memoryNoun: used in "Write the vowel sign … from memory"
   *   tileLabel:  short label under the sound in write-from-memory tiles
   */
  categories: [
    { id: 'vowel', label: 'Vowels' },
    { id: 'consonant', label: 'Consonants' },
  ],

  // Matrix tab sections, picked by category or by a letter's `group` in content.js
  matrixSections: [
    { title: 'Vowels', category: 'vowel' },
    { title: 'Consonants', category: 'consonant' },
  ],

  // (optional) Matrix consonant × vowel-sign table — see languages/hindi/language.js for a full example.
  // syllableTable: { title, baseCategory, baseNoun, defaultBase, signs: [{ sign, sound, bridge, note, removesVowel }] },

  // (optional) Review card example of a sign on a consonant: return { base, baseSound, text, sound } or null.
  // signExample(letter) { return null; },

  // (optional) Lenient matching for "Type the Sound" and the Words search
  transliteration: {
    alternates: {}, // e.g. { 'ā': ['aa'] } — plain-keyboard spellings of accented characters
    extraAnswers: {}, // e.g. { 'θ': ['th'] } — extra answers accepted for a letter
    searchRewrites: [], // e.g. [[/ḻ/g, 'zh']] — informal spellings the search understands
  },

  // (optional) Override any interface wording; every key and its default is listed in TEXT in core/app.js
  text: {
    searchExample: 'kai',
  },
});
