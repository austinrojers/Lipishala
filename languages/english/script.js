/* English (Roman) script descriptor (pure data)
 *
 * Used by core/translit.js to encode canonical ASCII phoneme tokens (`p`) into readable Roman
 * transliteration matching Lipishala's existing conventions (ā ī ū ē ō ṭ ḍ ṇ ḷ ḻ ṟ ś ṣ ṅ ñ ṁ ḥ).
 * Loaded lazily for transliteration without fetching English's full content.js or glyphs.js.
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
    id: 'english',
    name: 'Roman',
    type: 'alphabet',
    dir: 'ltr',
    font: '"Studio Latin", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    rules: {},
    tokens: {
      // Vowels
      a: 'a', aa: 'ā', i: 'i', ii: 'ī', u: 'u', uu: 'ū', ux: '\u016D',
      e: 'e', ee: 'ē', o: 'o', oo: 'ō', ai: 'ai', au: 'au',
      'r.': 'ṛ', ae: 'æ', aw: 'ŏ', ax: 'a',
      // Stops & Nasals
      k: 'k', kh: 'kh', g: 'g', gh: 'gh', ng: 'ṅ',
      c: 'c', ch: 'ch', j: 'j', jh: 'jh', ny: 'ñ',
      T: 'ṭ', Th: 'ṭh', D: 'ḍ', Dh: 'ḍh', N: 'ṇ',
      t: 't', th: 'th', d: 'd', dh: 'dh', n: 'n',
      p: 'p', ph: 'ph', b: 'b', bh: 'bh', m: 'm',
      // Liquids, Fricatives & Loans
      y: 'y', r: 'r', l: 'l', v: 'v', w: 'w',
      L: 'ḷ', zh: 'ḻ', rr: 'ṟ',
      sh: 'ś', S: 'ṣ', s: 's', h: 'h',
      'D.': 'ṛ', 'Dh.': 'ṛh', q: 'q', 'kh.': 'x', 'gh.': 'ġ',
      z: 'z', f: 'f', 'th.': 'th', 'dh.': 'dh',
      // Signs
      M: 'ṁ', '~': 'ṁ', H: 'ḥ',
    },
    approx: {},
  };
});
