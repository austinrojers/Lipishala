/* Lipishala — encode-only cross-script transliteration engine
 *
 * Converts explicit ASCII phoneme token strings (`p` in content.js) into any compiled target
 * language script descriptor (`languages/<id>/script.js`). No runtime Roman parsing, no AI.
 *
 * Extensibility: add a new script family (e.g., abjad, hangul, syllabary) to ENCODERS.
 * Usable in both the browser (globalThis.LIPISHALA_TRANSLIT) and Node (module.exports).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LIPISHALA_TRANSLIT = api;
})(typeof globalThis !== 'undefined' ? globalThis : self, function () {
  'use strict';

  const _memo = new Map();

  // Resolves a single token through explicit map -> script.approx -> phoneme fallback chain (BFS)
  function resolveToken(tok, directMap, approxMap, phonemes) {
    if (Object.prototype.hasOwnProperty.call(directMap, tok)) {
      return { text: directMap[tok], exact: true };
    }
    if (approxMap && Object.prototype.hasOwnProperty.call(approxMap, tok)) {
      return { text: approxMap[tok], exact: false };
    }
    const visited = new Set([tok]);
    const queue = [];
    const entry = phonemes[tok];
    if (entry && entry.fallback) queue.push(...entry.fallback);
    while (queue.length) {
      const cand = queue.shift();
      if (visited.has(cand)) continue;
      visited.add(cand);
      if (Object.prototype.hasOwnProperty.call(directMap, cand)) {
        return { text: directMap[cand], exact: false };
      }
      if (approxMap && Object.prototype.hasOwnProperty.call(approxMap, cand)) {
        return { text: approxMap[cand], exact: false };
      }
      const next = phonemes[cand];
      if (next && next.fallback) queue.push(...next.fallback);
    }
    return { text: null, exact: false };
  }

  function buildTable(sections, approxMap, phonemes, kindFilter) {
    const direct = Object.create(null);
    for (const map of sections) {
      if (!map) continue;
      for (const [k, v] of Object.entries(map)) direct[k] = v;
    }
    const out = Object.create(null);
    for (const [tok, meta] of Object.entries(phonemes)) {
      if (kindFilter && !kindFilter(meta.kind)) continue;
      if (meta.kind === 'control' || meta.kind === 'boundary') continue;
      const res = resolveToken(tok, direct, approxMap, phonemes);
      if (res.text !== null) out[tok] = res;
    }
    return out;
  }

  // Compiles a raw script.js descriptor against core/phonemes.js once at load time
  function compileScript(script, phonemes) {
    if (!script || !script.id) throw new Error('Script descriptor must have an id');
    if (!ENCODERS[script.type]) throw new Error(`Unknown script encoder type: "${script.type}"`);
    const approx = script.approx || {};
    const rules = script.rules || {};
    const compiled = {
      id: script.id,
      type: script.type,
      dir: script.dir || 'ltr',
      font: script.font || '',
      rules,
      vowels: null,
      matras: null,
      consonants: null,
      chillus: null,
      signs: null,
      tokens: null,
      phonemes,
    };
    if (script.type === 'abugida') {
      compiled.vowels = buildTable([script.vowels], approx.vowels || approx, phonemes, (k) => k === 'vowel');
      compiled.matras = buildTable([script.matras], approx.matras || approx, phonemes, (k) => k === 'vowel');
      compiled.consonants = buildTable([script.consonants], approx.consonants || approx, phonemes, (k) => k === 'consonant');
      compiled.signs = buildTable([script.signs], approx.signs || approx, phonemes, (k) => k === 'sign');
      compiled.chillus = Object.create(null);
      if (script.chillus) {
        for (const [k, v] of Object.entries(script.chillus)) {
          compiled.chillus[k] = { text: v, exact: true };
        }
      }
      // Special fallback: vocalic r. as consonant cluster when no vowel glyph exists
      for (const [tok, res] of Object.entries(compiled.vowels)) {
        if (tok === 'r.' && !Object.prototype.hasOwnProperty.call(script.vowels || {}, tok) && !(approx && Object.prototype.hasOwnProperty.call(approx, tok))) {
          compiled.vowels[tok] = res;
        }
      }
    } else {
      compiled.tokens = buildTable(
        [script.tokens, script.vowels, script.consonants, script.signs],
        approx,
        phonemes,
        (k) => k === 'vowel' || k === 'consonant' || k === 'sign'
      );
    }
    return compiled;
  }

  // --- Encoders ----------------------------------------------------------------------------------
  function encodeAbugida(tokens, script, opts) {
    const ph = script.phonemes;
    const virama = script.rules.virama || '';
    const autoChillu = script.rules.autoChilluEnd;
    const autoChilluSet = Array.isArray(autoChillu) ? new Set(autoChillu) : null;
    const autoChilluAll = autoChillu === true;
    const autoAnusvaraEnd = !!script.rules.autoAnusvaraEnd;
    const suppressFinalVirama = !!script.rules.suppressFinalVirama;
    const forceMatra = opts && opts.form === 'matra';
    const combiningPrefix = (opts && opts.combiningPrefix) || '';

    let out = '';
    let exact = true;
    let prevKind = 'boundary'; // start of word behaves like after a boundary

    const isWordBreak = (t) => t === undefined || t === '|';

    // Track non-control token count (excluding '_' and '^') per '|'-separated word segment
    let segNonControl = 0;

    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok === '|') {
        out += ' ';
        prevKind = 'boundary';
        segNonControl = 0;
        continue;
      }
      if (tok === '_') {
        if (virama) out += virama;
        prevKind = 'control';
        continue;
      }
      if (tok === '^') {
        // Only meaningful right after a consonant (already consumed there); ignore stray ^
        continue;
      }
      segNonControl++;
      const meta = ph[tok];
      if (!meta) {
        out += tok;
        exact = false;
        prevKind = 'unknown';
        continue;
      }

      if (meta.kind === 'vowel') {
        const useMatra = forceMatra || prevKind === 'consonant';
        const table = useMatra ? script.matras : script.vowels;
        const hit = table[tok];
        if (!hit) {
          out += tok;
          exact = false;
        } else {
          if (forceMatra && tokens.length === 1 && combiningPrefix && hit.text) {
            out += combiningPrefix + hit.text;
          } else {
            out += hit.text;
          }
          if (!hit.exact) exact = false;
        }
        prevKind = 'vowel';
        continue;
      }

      if (meta.kind === 'sign') {
        const hit = script.signs[tok];
        if (!hit) {
          out += tok;
          exact = false;
        } else {
          if (forceMatra && tokens.length === 1 && combiningPrefix && hit.text) {
            out += combiningPrefix + hit.text;
          } else {
            out += hit.text;
          }
          if (!hit.exact) exact = false;
        }
        prevKind = 'sign';
        continue;
      }

      if (meta.kind === 'consonant') {
        const hit = script.consonants[tok];
        const next = tokens[i + 1];
        const nextMeta = next ? ph[next] : null;
        const isLastInWord = isWordBreak(next);

        if (next === '^') {
          const chillu = script.chillus[tok];
          if (chillu) {
            out += chillu.text;
          } else if (hit) {
            // Explicit bare-consonant marker '^' always emits virama when script has no chillu
            out += hit.text + virama;
            if (!hit.exact) exact = false;
          } else {
            out += tok;
            exact = false;
          }
          i++; // skip '^'
          prevKind = 'chillu';
          continue;
        }

        if (!hit) {
          out += tok;
          exact = false;
          prevKind = 'consonant';
          continue;
        }
        if (!hit.exact) exact = false;

        // Auto-anusvara word-final 'm' (e.g. Malayalam '-ം' for 'm' or 'm _' in multi-token words)
        const isFinalBareM = autoAnusvaraEnd && tok === 'm' && segNonControl > 1 && script.signs.M
          && (isLastInWord || (next === '_' && isWordBreak(tokens[i + 2])));
        if (isFinalBareM) {
          out += script.signs.M.text;
          if (!script.signs.M.exact) exact = false;
          if (next === '_') i++; // consume trailing '_' so no virama is appended after 'ം'
          prevKind = 'sign';
          continue;
        }

        // Next is explicit virama '_'
        if (next === '_') {
          out += hit.text + virama;
          i++; // skip '_'
          prevKind = 'control';
          continue;
        }
        // Next is vowel -> matra consumed in next iteration
        if (nextMeta && nextMeta.kind === 'vowel') {
          out += hit.text;
          prevKind = 'consonant';
          continue;
        }
        // Next is a structural sign (M, ~, H) -> carries inherent 'a'
        if (nextMeta && nextMeta.kind === 'sign') {
          out += hit.text;
          prevKind = 'consonant';
          continue;
        }
        // End of word
        if (isLastInWord) {
          const useChillu = script.chillus[tok] && (autoChilluAll || (autoChilluSet && autoChilluSet.has(tok)));
          if (useChillu) {
            out += script.chillus[tok].text;
          } else if (!suppressFinalVirama && virama) {
            out += hit.text + virama;
          } else {
            out += hit.text;
          }
          prevKind = 'consonant';
          continue;
        }
        // Next is another consonant -> emit virama
        if (nextMeta && nextMeta.kind === 'consonant') {
          out += hit.text + virama;
          prevKind = 'consonant';
          continue;
        }
        out += hit.text;
        prevKind = 'consonant';
      }
    }

    return { text: out, exact };
  }

  function encodeAlphabet(tokens, script) {
    const ph = script.phonemes;
    let out = '';
    let exact = true;
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok === '|') { out += ' '; continue; }
      if (tok === '_' || tok === '^') continue;
      const meta = ph[tok];
      if (!meta) {
        out += tok;
        exact = false;
        continue;
      }
      const hit = script.tokens[tok];
      if (!hit) {
        out += tok;
        exact = false;
      } else {
        out += hit.text;
        if (!hit.exact) exact = false;
      }
    }
    return { text: out, exact };
  }

  const ENCODERS = {
    abugida: encodeAbugida,
    alphabet: encodeAlphabet,
  };

  const HOMORGANIC_NASAL = Object.create(null);
  for (const t of ['k', 'kh', 'g', 'gh', 'ng']) HOMORGANIC_NASAL[t] = 'ng';
  for (const t of ['c', 'ch', 'j', 'jh', 'ny']) HOMORGANIC_NASAL[t] = 'ny';
  for (const t of ['T', 'Th', 'D', 'Dh', 'N']) HOMORGANIC_NASAL[t] = 'N';
  for (const t of ['t', 'th', 'th.', 'd', 'dh', 'n']) HOMORGANIC_NASAL[t] = 'n';
  const NO_CHILLU_AFTER = new Set(['|', '^', '_', 'M', '~', 'y']);

  function preprocessTokens(tokens, compiledScript, sourceLang) {
    const ph = compiledScript.phonemes;
    if (compiledScript.id === 'hindi') {
      const out = [];
      for (let i = 0; i < tokens.length; i++) {
        if (tokens[i] === 'rr' && tokens[i + 1] === 'rr') {
          if (out[out.length - 1] === 's') out.push('T');
          else out.push('T', 'T');
          i++;
        } else {
          out.push(tokens[i]);
        }
      }
      return out;
    }
    if (sourceLang === 'hindi' && compiledScript.id === 'malayalam') {
      const expanded = [];
      for (let i = 0; i < tokens.length; i++) {
        const tok = tokens[i];
        const next = tokens[i + 1];
        if ((tok === 'M' || tok === '~') && next && HOMORGANIC_NASAL[next]) {
          expanded.push(HOMORGANIC_NASAL[next]);
        } else {
          expanded.push(tok);
        }
      }
      const out = [];
      for (let i = 0; i < expanded.length; i++) {
        const tok = expanded[i];
        out.push(tok);
        if (tok === 'r' || tok === 'l') {
          const next = expanded[i + 1];
          const nextMeta = next ? ph[next] : null;
          const isVowel = !!(nextMeta && nextMeta.kind === 'vowel');
          if (next && !isVowel && !NO_CHILLU_AFTER.has(next) && next !== tok) {
            out.push('^');
          }
        }
      }
      return out;
    }
    return tokens;
  }

  function transliterate(p, compiledScript, opts) {
    if (!p || !compiledScript) return { text: '', exact: true };
    const form = (opts && opts.form) || '';
    const prefix = (opts && opts.combiningPrefix) || '';
    const sourceLang = (opts && opts.sourceLang) || '';
    const key = `${compiledScript.id}|${sourceLang}|${form}|${prefix}|${p}`;
    const cached = _memo.get(key);
    if (cached) return cached;
    const rawTokens = String(p).trim().split(/\s+/).filter(Boolean);
    const tokens = preprocessTokens(rawTokens, compiledScript, sourceLang);
    const enc = ENCODERS[compiledScript.type];
    const res = enc(tokens, compiledScript, opts || null);
    if (_memo.size > 4096) _memo.clear();
    _memo.set(key, res);
    return res;
  }

  function clearCache() {
    _memo.clear();
  }

  return { ENCODERS, compileScript, transliterate, clearCache };
});
