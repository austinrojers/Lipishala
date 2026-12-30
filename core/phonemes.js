/* Lipishala — canonical phoneme inventory (single source of truth)
 *
 * Pure ASCII, space-separated tokens used in every language pack's `p` field.
 * Rules:
 *   1. Double a vowel for length: a aa i ii u uu e ee o oo (diphthongs: ai au)
 *   2. Uppercase for retroflex:   T Th D Dh N L S  vs.  t th d dh n l s
 *   3. Add 'h' for aspiration:    kh gh ch jh Th Dh th dh ph bh
 *   4. Add '.' for special forms: D. Dh. th. dh. r. rr. l. kh. gh.
 *   5. Add 'x' for reduced / half vowel: ax ix ux ex ox
 *
 * Each entry:
 *   kind:     'vowel' | 'consonant' | 'sign' | 'control' | 'boundary'
 *   fallback: (optional) ordered list of closer tokens a script can inherit if it lacks this symbol
 *   ex:       plain-English example / description
 *
 * Usable in both the browser (globalThis.LIPISHALA_PHONEMES) and Node (module.exports).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LIPISHALA_PHONEMES = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';

  const PHONEMES = {
    // --- Vowels ---
    'a':   { kind: 'vowel', ex: 'a in about / inherent vowel (അ, अ)' },
    'aa':  { kind: 'vowel', fallback: ['a'], ex: 'a in father (ആ, आ)' },
    'i':   { kind: 'vowel', ex: 'i in sit (ഇ, इ)' },
    'ii':  { kind: 'vowel', fallback: ['i'], ex: 'ee in see (ഈ, ई)' },
    'u':   { kind: 'vowel', ex: 'u in put (ഉ, उ)' },
    'uu':  { kind: 'vowel', fallback: ['u'], ex: 'oo in food (ഊ, ऊ)' },
    'e':   { kind: 'vowel', fallback: ['ee'], ex: 'short e in bed (എ)' },
    'ee':  { kind: 'vowel', fallback: ['e'], ex: 'long e in café / say (ഏ, ए)' },
    'o':   { kind: 'vowel', fallback: ['oo'], ex: 'short o (ഒ)' },
    'oo':  { kind: 'vowel', fallback: ['o'], ex: 'long o in go (ഓ, ओ)' },
    'ai':  { kind: 'vowel', ex: 'i in time / ai (ഐ, ऐ)' },
    'au':  { kind: 'vowel', ex: 'ow in now / au (ഔ, औ)' },
    'r.':  { kind: 'vowel', fallback: ['r', 'i'], ex: 'vocalic r (ഋ, ऋ)' },
    'rr.': { kind: 'vowel', fallback: ['r.', 'r'], ex: 'long vocalic r (ൠ, ॠ)' },
    'l.':  { kind: 'vowel', fallback: ['l'], ex: 'vocalic l (ഌ, ऌ)' },
    'ae':  { kind: 'vowel', fallback: ['ai', 'aa', 'a'], ex: 'a in cat' },
    'aw':  { kind: 'vowel', fallback: ['oo', 'o'], ex: 'o in doctor / law (ऑ)' },
    'ax':  { kind: 'vowel', fallback: ['a'],       ex: 'reduced / half a (unstressed schwa, as in about)' },
    'ix':  { kind: 'vowel', fallback: ['i'],       ex: 'reduced / half i (weakened/devoiced i)' },
    'ux':  { kind: 'vowel', fallback: ['u'],       ex: 'reduced / half u / samvruthokaram (്, ŭ, ु̆)' },
    'ex':  { kind: 'vowel', fallback: ['e', 'ee'], ex: 'reduced / half e' },
    'ox':  { kind: 'vowel', fallback: ['o', 'oo'], ex: 'reduced / half o' },

    // --- Stops & Nasals ---
    'k':   { kind: 'consonant', ex: 'k in kite (ക, क)' },
    'kh':  { kind: 'consonant', fallback: ['k'], ex: 'aspirated k (ഖ, ख)' },
    'g':   { kind: 'consonant', ex: 'g in go (ഗ, ग)' },
    'gh':  { kind: 'consonant', fallback: ['g'], ex: 'aspirated g (ഘ, घ)' },
    'ng':  { kind: 'consonant', fallback: ['n'], ex: 'ng in sing (ങ, ङ)' },

    'c':   { kind: 'consonant', ex: 'ch in chair (ച, च)' },
    'ch':  { kind: 'consonant', fallback: ['c'], ex: 'aspirated ch (ഛ, छ)' },
    'j':   { kind: 'consonant', ex: 'j in jug (ജ, ज)' },
    'jh':  { kind: 'consonant', fallback: ['j'], ex: 'aspirated j (झ, ഝ)' },
    'ny':  { kind: 'consonant', fallback: ['n'], ex: 'ny in canyon (ഞ, ञ)' },

    'T':   { kind: 'consonant', fallback: ['t'], ex: 'retroflex t (ട, ट)' },
    'Th':  { kind: 'consonant', fallback: ['T', 'th', 't'], ex: 'aspirated retroflex t (ഠ, ठ)' },
    'D':   { kind: 'consonant', fallback: ['d'], ex: 'retroflex d (ഡ, ड)' },
    'Dh':  { kind: 'consonant', fallback: ['D', 'dh', 'd'], ex: 'aspirated retroflex d (ഢ, ढ)' },
    'N':   { kind: 'consonant', fallback: ['n'], ex: 'retroflex n (ണ, ण)' },

    't':   { kind: 'consonant', ex: 'dental t (ത, त)' },
    'th':  { kind: 'consonant', fallback: ['t'], ex: 'aspirated dental t (ഥ, थ)' },
    'd':   { kind: 'consonant', ex: 'dental d (ദ, द)' },
    'dh':  { kind: 'consonant', fallback: ['d'], ex: 'aspirated dental d (ധ, ध)' },
    'n':   { kind: 'consonant', ex: 'dental n (ന, न)' },

    'p':   { kind: 'consonant', ex: 'p in pen (പ, प)' },
    'ph':  { kind: 'consonant', fallback: ['p', 'f'], ex: 'aspirated p (ഫ, फ)' },
    'b':   { kind: 'consonant', ex: 'b in ball (ബ, ब)' },
    'bh':  { kind: 'consonant', fallback: ['b'], ex: 'aspirated b (ഭ, भ)' },
    'm':   { kind: 'consonant', ex: 'm in mother (മ, म)' },

    // --- Liquids, Approximants & Fricatives ---
    'y':   { kind: 'consonant', ex: 'y in yes (യ, य)' },
    'r':   { kind: 'consonant', ex: 'r flap/tap (ര, र)' },
    'l':   { kind: 'consonant', ex: 'l in light (ല, ल)' },
    'v':   { kind: 'consonant', ex: 'v in van (വ, व)' },
    'w':   { kind: 'consonant', fallback: ['v'], ex: 'w in water' },
    'L':   { kind: 'consonant', fallback: ['l'], ex: 'retroflex l (ള, ळ)' },
    'zh':  { kind: 'consonant', fallback: ['L', 'l'], ex: 'Malayalam retroflex approximant (ഴ)' },
    'rr':  { kind: 'consonant', fallback: ['r'], ex: 'hard alveolar trill (റ)' },
    'sh':  { kind: 'consonant', fallback: ['s'], ex: 'palatal sh (ശ, श)' },
    'S':   { kind: 'consonant', fallback: ['sh', 's'], ex: 'retroflex sh (ഷ, ष)' },
    's':   { kind: 'consonant', ex: 's in sun (സ, स)' },
    'h':   { kind: 'consonant', ex: 'h in hand (ഹ, ह)' },

    // --- Flaps & Loan Sounds ---
    'D.':  { kind: 'consonant', fallback: ['D', 'r'], ex: 'retroflex flap (ड़)' },
    'Dh.': { kind: 'consonant', fallback: ['Dh', 'D', 'r'], ex: 'aspirated retroflex flap (ढ़)' },
    'q':   { kind: 'consonant', fallback: ['k'], ex: 'uvular k (क़)' },
    'kh.': { kind: 'consonant', fallback: ['kh', 'k'], ex: 'voiceless velar fricative (ख़)' },
    'gh.': { kind: 'consonant', fallback: ['gh', 'g'], ex: 'voiced velar fricative (ग़)' },
    'z':   { kind: 'consonant', fallback: ['j', 's'], ex: 'z in zero (ज़)' },
    'f':   { kind: 'consonant', fallback: ['ph', 'p'], ex: 'f in fish (फ़)' },
    'th.': { kind: 'consonant', fallback: ['th', 't'], ex: 'th in think /θ/' },
    'dh.': { kind: 'consonant', fallback: ['d', 'dh'], ex: 'th in this /ð/' },

    // --- Structural Signs & Controls ---
    'M':   { kind: 'sign', fallback: ['m'], ex: 'anusvara / nasal mark (ം, ं)' },
    '~':   { kind: 'sign', fallback: ['M', 'n'], ex: 'chandrabindu (ँ)' },
    'H':   { kind: 'sign', fallback: ['h'], ex: 'visarga (ഃ, ः)' },
    '_':   { kind: 'control', ex: 'explicit virama / halant (്, ्)' },
    '^':   { kind: 'control', ex: 'explicit chillu consonant ending (ൻ, ൽ, ർ, ൾ, ൺ, ൿ)' },
    '|':   { kind: 'boundary', ex: 'word boundary / space' },
  };

  return PHONEMES;
});
