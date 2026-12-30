/* TEMPLATE — script descriptor for cross-script transliteration (pure data)
 *
 * Maps canonical ASCII phoneme tokens from core/phonemes.js into this script so every other
 * language pack can automatically transliterate into it (and vice versa).
 * Copy to languages/<id>/script.js, set `id`, `type`, `dir`, `font`, `rules`, and mappings.
 * Only list exceptions in `approx`; standard fallbacks are inherited from core/phonemes.js.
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
    id: 'example',
    name: 'Greek',
    type: 'alphabet', // 'abugida' | 'alphabet' (register new families in core/translit.js)
    dir: 'ltr', // 'ltr' | 'rtl'
    font: 'system-ui, sans-serif',
    rules: {
      // For abugida scripts:
      // virama: '',
      // autoChilluEnd: false,
      // suppressFinalVirama: false,
    },
    tokens: {
      a: 'α', e: 'ε', i: 'ι', o: 'ο',
      k: 'κ', m: 'μ', n: 'ν', t: 'τ', s: 'σ',
    },
    approx: {},
  };
});
