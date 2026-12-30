/* Malayalam script descriptor (pure data, ordered like a traditional aksharamala chart)
 *
 * Used by core/translit.js to encode canonical ASCII phoneme tokens (`p`) into Malayalam.
 * Loaded lazily for transliteration without fetching Malayalam's full content.js or glyphs.js.
 */
(function (root, factory) {
  const data = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = data;
  else if (root.ScriptStudio && root.ScriptStudio.defineScript) root.ScriptStudio.defineScript(data);
  else {
    root.LIPISHALA_SCRIPTS = root.LIPISHALA_SCRIPTS || {};
    root.LIPISHALA_SCRIPTS[data.id] = data;
  }
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';

  return {
    id: 'malayalam',
    name: 'Malayalam',
    type: 'abugida',
    dir: 'ltr',
    font: '"Studio Malayalam", "Noto Sans Malayalam", "Malayalam Sangam MN", "Nirmala UI", sans-serif',
    rules: {
      virama: '്',
      // Auto-convert word-final sonorants to chillu (keep archaic 'ൿ' explicit via `k ^`)
      autoChilluEnd: ['N', 'n', 'r', 'l', 'L'],
      // Render word-final 'm' / 'm _' as anusvara 'ം' (when word segment has >1 sound token)
      autoAnusvaraEnd: true,
      suppressFinalVirama: false,
    },
    vowels: {
      a: 'അ', aa: 'ആ', i: 'ഇ', ii: 'ഈ', u: 'ഉ', uu: 'ഊ',
      'r.': 'ഋ', e: 'എ', ee: 'ഏ', ai: 'ഐ', o: 'ഒ', oo: 'ഓ', au: 'ഔ',
    },
    matras: {
      a: '', aa: 'ാ', i: 'ി', ii: 'ീ', u: 'ു', uu: 'ൂ', ux: '്',
      'r.': 'ൃ', e: 'െ', ee: 'േ', ai: 'ൈ', o: 'ൊ', oo: 'ോ', au: 'ൗ',
    },
    consonants: {
      k: 'ക', kh: 'ഖ', g: 'ഗ', gh: 'ഘ', ng: 'ങ',
      c: 'ച', ch: 'ഛ', j: 'ജ', jh: 'ഝ', ny: 'ഞ',
      T: 'ട', Th: 'ഠ', D: 'ഡ', Dh: 'ഢ', N: 'ണ',
      t: 'ത', th: 'ഥ', d: 'ദ', dh: 'ധ', n: 'ന',
      p: 'പ', ph: 'ഫ', b: 'ബ', bh: 'ഭ', m: 'മ',
      y: 'യ', r: 'ര', l: 'ല', v: 'വ',
      sh: 'ശ', S: 'ഷ', s: 'സ', h: 'ഹ',
      L: 'ള', zh: 'ഴ', rr: 'റ',
    },
    chillus: {
      N: 'ൺ', n: 'ൻ', r: 'ർ', l: 'ൽ', L: 'ൾ', k: 'ൿ',
    },
    signs: {
      M: 'ം', H: 'ഃ',
    },
    // Only Malayalam-specific approximations; everything else inherits from core/phonemes.js
    approx: {
      ae: 'ആ',
      aw: 'ഓ',
      f: 'ഫ',
      z: 'സ',
      'gh.': 'ഗ',
      'th.': 'ത',
      'dh.': 'ദ',
      'D.': 'ഡ',
      'Dh.': 'ഢ',
      matras: { ae: 'ാ', aw: 'ോ' },
    },
  };
});
