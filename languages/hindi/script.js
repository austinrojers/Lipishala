/* Hindi (Devanagari) script descriptor (pure data, ordered like a traditional varnamala chart)
 *
 * Used by core/translit.js to encode canonical ASCII phoneme tokens (`p`) into Devanagari.
 * Loaded lazily for transliteration without fetching Hindi's full content.js or glyphs.js.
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
    id: 'hindi',
    name: 'Devanagari',
    type: 'abugida',
    dir: 'ltr',
    font: '"Studio Devanagari", "Noto Sans Devanagari", "Kohinoor Devanagari", "Nirmala UI", sans-serif',
    rules: {
      virama: '्',
      autoChilluEnd: false,
      suppressFinalVirama: true,
    },
    vowels: {
      a: 'अ', aa: 'आ', i: 'इ', ii: 'ई', u: 'उ', uu: 'ऊ', ux: '\u0909\u0306',
      'r.': 'ऋ', ee: 'ए', ai: 'ऐ', oo: 'ओ', au: 'औ', aw: 'ऑ',
    },
    matras: {
      a: '', aa: 'ा', i: 'ि', ii: 'ी', u: 'ु', uu: 'ू', ux: '\u0941\u0306',
      'r.': 'ृ', ee: 'े', ai: 'ै', oo: 'ो', au: 'ौ', aw: 'ॉ',
    },
    consonants: {
      k: 'क', kh: 'ख', g: 'ग', gh: 'घ', ng: 'ङ',
      c: 'च', ch: 'छ', j: 'ज', jh: 'झ', ny: 'ञ',
      T: 'ट', Th: 'ठ', D: 'ड', Dh: 'ढ', N: 'ण',
      t: 'त', th: 'थ', d: 'द', dh: 'ध', n: 'न',
      p: 'प', ph: 'फ', b: 'ब', bh: 'भ', m: 'म',
      y: 'य', r: 'र', l: 'ल', v: 'व',
      sh: 'श', S: 'ष', s: 'स', h: 'ह',
      L: 'ळ',
      // Nukta / loan consonants
      'D.': 'ड़', 'Dh.': 'ढ़', q: 'क़', 'kh.': 'ख़', 'gh.': 'ग़', z: 'ज़', f: 'फ़',
    },
    signs: {
      M: 'ं', '~': 'ँ', H: 'ः',
    },
    // Only Devanagari-specific approximations; everything else inherits from core/phonemes.js
    approx: {
      ae: 'ऐ',
      zh: 'ऴ',
      rr: 'ऱ',
      'th.': 'थ',
      'dh.': 'द',
      matras: { ae: 'ै' },
    },
  };
});
