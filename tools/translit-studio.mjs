#!/usr/bin/env node
/* Lipishala — developer-only local review & editing studio for cross-script transliteration
 *
 * Zero npm dependencies (Node built-ins only). Bound strictly to 127.0.0.1.
 * Not referenced by index.html, sw.js, core/, or languages/.
 *
 * Usage:
 *   node tools/translit-studio.mjs
 *   node tools/translit-studio.mjs --port 4200
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const TOOLS_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(TOOLS_DIR, '..');
const REVIEW_FILE = path.join(TOOLS_DIR, 'translit-review.json');

const PHONEMES = require(path.join(ROOT, 'core/phonemes.js'));
const { compileScript, transliterate } = require(path.join(ROOT, 'core/translit.js'));

const STRICT_ROUNDTRIP = new Set(['malayalam']);

// Parse CLI args
const args = process.argv.slice(2);
let PORT = 4173;
const portFlag = args.indexOf('--port');
if (portFlag >= 0 && args[portFlag + 1]) {
  const n = Number(args[portFlag + 1]);
  if (Number.isInteger(n) && n > 0 && n < 65536) PORT = n;
  else { console.error('Invalid --port value'); process.exit(1); }
}

// --- Load registry & packs from disk -------------------------------------------------------------
function loadRegistry() {
  const indexCtx = { self: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'languages/index.js'), 'utf8'), indexCtx);
  return indexCtx.self.SCRIPT_STUDIO_LANGUAGES || [];
}

function loadPackFromSource(langId, langSrc, contentSrc) {
  const pack = {};
  const ctx = {
    ScriptStudio: { define(part, data) { pack[part] = data; } },
  };
  if (langSrc) vm.runInNewContext(langSrc, ctx, { filename: `${langId}/language.js` });
  if (contentSrc) vm.runInNewContext(contentSrc, ctx, { filename: `${langId}/content.js` });
  return pack;
}

function loadScriptFromSource(scriptId, scriptSrc) {
  let out = null;
  const mod = { exports: {} };
  const ctx = {
    module: mod,
    exports: mod.exports,
    globalThis: {},
    ScriptStudio: { defineScript(data) { out = data; } },
  };
  ctx.globalThis = ctx;
  vm.runInNewContext(scriptSrc, ctx, { filename: `${scriptId}/script.js` });
  return out || (mod.exports && mod.exports.id ? mod.exports : null);
}

function loadAllData() {
  const langs = loadRegistry();
  const packs = {};
  const rawScripts = {};
  const compiled = {};
  for (const entry of langs) {
    const dir = path.join(ROOT, 'languages', entry.id);
    const lp = path.join(dir, 'language.js');
    const cp = path.join(dir, 'content.js');
    const sp = path.join(dir, 'script.js');
    const langSrc = fs.existsSync(lp) ? fs.readFileSync(lp, 'utf8') : '';
    const contentSrc = fs.existsSync(cp) ? fs.readFileSync(cp, 'utf8') : '';
    packs[entry.id] = loadPackFromSource(entry.id, langSrc, contentSrc);
    if (fs.existsSync(sp)) {
      const sc = loadScriptFromSource(entry.id, fs.readFileSync(sp, 'utf8'));
      if (sc) {
        rawScripts[entry.id] = sc;
        compiled[entry.id] = compileScript(sc, PHONEMES);
      }
    }
  }
  return { langs, packs, rawScripts, compiled };
}

function loadReviewLog() {
  if (!fs.existsSync(REVIEW_FILE)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(REVIEW_FILE, 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (_) {
    return {};
  }
}

function saveReviewLog(log) {
  fs.writeFileSync(REVIEW_FILE, JSON.stringify(log, null, 2) + '\n', 'utf8');
}

function hashItem(p, outputs, overrides, pv, voicedOutputs) {
  const cleanPv = String(pv || '').trim().replace(/\s+/g, ' ');
  const base = {
    p: String(p || ''),
    outputs: Object.keys(outputs || {}).sort().reduce((a, k) => { a[k] = outputs[k]; return a; }, {}),
    overrides: Object.keys(overrides || {}).sort().reduce((a, k) => { if (overrides[k]) a[k] = overrides[k]; return a; }, {}),
  };
  if (cleanPv) {
    base.pv = cleanPv;
    base.voicedOutputs = Object.keys(voicedOutputs || {}).sort().reduce((a, k) => { a[k] = voicedOutputs[k]; return a; }, {});
  }
  return crypto.createHash('sha256').update(JSON.stringify(base)).digest('hex').slice(0, 16);
}

// --- Comment- & string-aware JS scanner for surgical edits --------------------------------------
function skipString(src, start) {
  const q = src[start];
  let i = start + 1;
  while (i < src.length) {
    if (src[i] === '\\') { i += 2; continue; }
    if (src[i] === q) return i + 1;
    i++;
  }
  return i;
}

function skipComment(src, start) {
  if (src[start + 1] === '/') {
    const nl = src.indexOf('\n', start + 2);
    return nl < 0 ? src.length : nl + 1;
  }
  if (src[start + 1] === '*') {
    const end = src.indexOf('*/', start + 2);
    return end < 0 ? src.length : end + 2;
  }
  return start + 1;
}

function findMatchingDelim(src, openIdx, openCh, closeCh) {
  let depth = 0;
  let i = openIdx;
  while (i < src.length) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') { i = skipString(src, i); continue; }
    if (c === '/' && (src[i + 1] === '/' || src[i + 1] === '*')) { i = skipComment(src, i); continue; }
    if (c === openCh) depth++;
    else if (c === closeCh) {
      depth--;
      if (depth === 0) return i;
    }
    i++;
  }
  return -1;
}

function findPropertyBounds(src, rangeStart, rangeEnd, propName) {
  let depth = 0;
  let i = rangeStart;
  while (i < rangeEnd) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') { i = skipString(src, i); continue; }
    if (c === '/' && (src[i + 1] === '/' || src[i + 1] === '*')) { i = skipComment(src, i); continue; }
    if (c === '{' || c === '[') { depth++; i++; continue; }
    if (c === '}' || c === ']') { depth--; i++; continue; }
    if (depth === 0 && /[A-Za-z_$]/.test(c)) {
      const prev = i > rangeStart ? src[i - 1] : '';
      let j = i;
      while (j < rangeEnd && /[A-Za-z0-9_$]/.test(src[j])) j++;
      const ident = src.slice(i, j);
      if (ident === propName && !/[A-Za-z0-9_$.]/.test(prev)) {
        let k = j;
        while (k < rangeEnd && /\s/.test(src[k])) k++;
        if (src[k] === ':') {
          let vStart = k + 1;
          while (vStart < rangeEnd && /\s/.test(src[vStart])) vStart++;
          let vEnd = vStart;
          const vc = src[vStart];
          if (vc === '{') vEnd = findMatchingDelim(src, vStart, '{', '}') + 1;
          else if (vc === '[') vEnd = findMatchingDelim(src, vStart, '[', ']') + 1;
          else if (vc === '"' || vc === "'" || vc === '`') vEnd = skipString(src, vStart);
          else {
            let d = 0;
            while (vEnd < rangeEnd) {
              const ch = src[vEnd];
              if (ch === '"' || ch === "'" || ch === '`') { vEnd = skipString(src, vEnd); continue; }
              if (ch === '/' && (src[vEnd + 1] === '/' || src[vEnd + 1] === '*')) { vEnd = skipComment(src, vEnd); continue; }
              if (ch === '{' || ch === '[' || ch === '(') d++;
              else if (ch === '}' || ch === ']' || ch === ')') {
                if (d === 0) break;
                d--;
              } else if (ch === ',' && d === 0) break;
              vEnd++;
            }
          }
          return { keyStart: i, colonIdx: k, valueStart: vStart, valueEnd: vEnd };
        }
      }
      i = j;
      continue;
    }
    i++;
  }
  return null;
}

function unquoteJsString(literal) {
  const q = literal[0];
  if (q !== '"' && q !== "'") return null;
  try {
    return vm.runInNewContext(literal);
  } catch (_) {
    return null;
  }
}

function quoteJsString(str, q = '"') {
  const escaped = String(str)
    .replace(/\\/g, '\\\\')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(new RegExp(q, 'g'), '\\' + q);
  return `${q}${escaped}${q}`;
}

function findTopLevelObjectsInArray(src, arrOpenIdx, arrCloseIdx) {
  const objects = [];
  let i = arrOpenIdx + 1;
  while (i < arrCloseIdx) {
    const c = src[i];
    if (c === '"' || c === "'" || c === '`') { i = skipString(src, i); continue; }
    if (c === '/' && (src[i + 1] === '/' || src[i + 1] === '*')) { i = skipComment(src, i); continue; }
    if (c === '{') {
      const end = findMatchingDelim(src, i, '{', '}');
      if (end < 0 || end > arrCloseIdx) throw new Error('Unbalanced object brace in array');
      objects.push({ start: i, end: end + 1 });
      i = end + 1;
      continue;
    }
    i++;
  }
  return objects;
}

function getSectionArrayBounds(src, sectionName) {
  // Find ScriptStudio.define('content', { ... })
  const defIdx = src.indexOf('ScriptStudio.define');
  if (defIdx < 0) throw new Error('Could not find ScriptStudio.define in content.js');
  const braceIdx = src.indexOf('{', defIdx);
  const braceEnd = findMatchingDelim(src, braceIdx, '{', '}');
  if (braceIdx < 0 || braceEnd < 0) throw new Error('Could not find root object in content.js');
  const prop = findPropertyBounds(src, braceIdx + 1, braceEnd, sectionName);
  if (!prop || src[prop.valueStart] !== '[') throw new Error(`Could not find ${sectionName} array in content.js`);
  return { open: prop.valueStart, close: prop.valueEnd - 1 };
}

function formatOverrides(overrides, q = '"') {
  const entries = Object.entries(overrides || {}).filter(([, v]) => String(v || '').trim() !== '');
  if (!entries.length) return '';
  const inner = entries.map(([k, v]) => {
    const key = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? k : quoteJsString(k, q);
    return `${key}: ${quoteJsString(String(v).trim(), q)}`;
  }).join(', ');
  return `{ ${inner} }`;
}

function removePropertySlice(objSrc, prop) {
  // Remove trailing comma + whitespace, or leading comma + whitespace
  let start = prop.keyStart;
  let end = prop.valueEnd;
  let after = end;
  while (after < objSrc.length && (objSrc[after] === ' ' || objSrc[after] === '\t')) after++;
  if (objSrc[after] === ',') {
    end = after + 1;
    // Consume single space after comma on the same line
    if (objSrc[end] === ' ') end++;
    return objSrc.slice(0, start) + objSrc.slice(end);
  }
  let before = start;
  while (before > 0 && /\s/.test(objSrc[before - 1])) before--;
  if (before > 0 && objSrc[before - 1] === ',') {
    start = before - 1;
    return objSrc.slice(0, start) + objSrc.slice(end);
  }
  return objSrc.slice(0, start) + objSrc.slice(end);
}

function patchObjectSlice(objSrc, keyProp, edit) {
  let out = objSrc;
  const keyPropBounds = findPropertyBounds(out, 1, out.length - 1, keyProp);
  const keyQuote = keyPropBounds && (out[keyPropBounds.valueStart] === "'" ? "'" : '"');

  if (edit && Object.prototype.hasOwnProperty.call(edit, 'p')) {
    const nextP = String(edit.p || '').trim().replace(/\s+/g, ' ');
    const pBounds = findPropertyBounds(out, 1, out.length - 1, 'p');
    if (pBounds) {
      const pq = out[pBounds.valueStart] === "'" ? "'" : '"';
      out = out.slice(0, pBounds.valueStart) + quoteJsString(nextP, pq) + out.slice(pBounds.valueEnd);
    } else if (keyPropBounds) {
      const ins = ` p: ${quoteJsString(nextP, keyQuote)},`;
      const afterComma = out.indexOf(',', keyPropBounds.valueEnd);
      const pos = afterComma >= 0 ? afterComma + 1 : keyPropBounds.valueEnd;
      out = out.slice(0, pos) + ins + out.slice(pos);
    }
  }

  if (edit && Object.prototype.hasOwnProperty.call(edit, 'pv')) {
    const nextPv = String(edit.pv || '').trim().replace(/\s+/g, ' ');
    const pvBounds = findPropertyBounds(out, 1, out.length - 1, 'pv');
    if (!nextPv) {
      if (pvBounds) out = removePropertySlice(out, pvBounds);
    } else if (pvBounds) {
      const pvq = out[pvBounds.valueStart] === "'" ? "'" : '"';
      out = out.slice(0, pvBounds.valueStart) + quoteJsString(nextPv, pvq) + out.slice(pvBounds.valueEnd);
    } else {
      const anchor = findPropertyBounds(out, 1, out.length - 1, 'p')
        || findPropertyBounds(out, 1, out.length - 1, keyProp);
      if (anchor) {
        const aq = out[anchor.valueStart] === "'" ? "'" : keyQuote;
        const comma = out.indexOf(',', anchor.valueEnd);
        const pos = comma >= 0 ? comma + 1 : anchor.valueEnd;
        out = out.slice(0, pos) + ` pv: ${quoteJsString(nextPv, aq)},` + out.slice(pos);
      }
    }
  }

  if (edit && Object.prototype.hasOwnProperty.call(edit, 'overrides')) {
    const cleaned = {};
    for (const [k, v] of Object.entries(edit.overrides || {})) {
      if (String(v || '').trim() !== '') cleaned[k] = String(v).trim();
    }
    const ovBounds = findPropertyBounds(out, 1, out.length - 1, 'overrides');
    if (Object.keys(cleaned).length === 0) {
      if (ovBounds) out = removePropertySlice(out, ovBounds);
    } else {
      const formatted = formatOverrides(cleaned, keyQuote);
      if (ovBounds) {
        out = out.slice(0, ovBounds.valueStart) + formatted + out.slice(ovBounds.valueEnd);
      } else {
        const anchor = findPropertyBounds(out, 1, out.length - 1, 'p')
          || findPropertyBounds(out, 1, out.length - 1, 'sound')
          || findPropertyBounds(out, 1, out.length - 1, keyProp);
        if (anchor) {
          const comma = out.indexOf(',', anchor.valueEnd);
          const pos = comma >= 0 ? comma + 1 : anchor.valueEnd;
          out = out.slice(0, pos) + ` overrides: ${formatted},` + out.slice(pos);
        }
      }
    }
  }

  return out;
}

function patchContentFile(langId, origSrc, editsForLang) {
  let src = origSrc;
  const changes = [];
  const sections = [
    { kind: 'letter', section: 'letters', keyProp: 'ch' },
    { kind: 'word', section: 'words', keyProp: 'text' },
  ];

  for (const { kind, section, keyProp } of sections) {
    const arrBounds = getSectionArrayBounds(src, section);
    const objs = findTopLevelObjectsInArray(src, arrBounds.open, arrBounds.close);
    const byKey = new Map();
    for (const o of objs) {
      const slice = src.slice(o.start, o.end);
      const kp = findPropertyBounds(slice, 1, slice.length - 1, keyProp);
      if (!kp) continue;
      const val = unquoteJsString(slice.slice(kp.valueStart, kp.valueEnd));
      if (val === null) continue;
      if (!byKey.has(val)) byKey.set(val, []);
      byKey.get(val).push({ start: o.start, end: o.end, slice });
    }

    const targets = [];
    for (const edit of editsForLang) {
      if (edit.kind !== kind) continue;
      const matches = byKey.get(edit.text) || [];
      if (matches.length !== 1) {
        throw new Error(`${langId} ${kind} "${edit.text}" matched ${matches.length} entries (expected exactly 1) — aborting safely.`);
      }
      targets.push({ val: edit.text, m: matches[0], edit });
    }

    // Apply from end of file backwards so earlier byte offsets stay valid
    targets.sort((a, b) => b.m.start - a.m.start);
    for (const { val, m, edit } of targets) {
      const nextSlice = patchObjectSlice(m.slice, keyProp, edit);
      if (nextSlice !== m.slice) {
        src = src.slice(0, m.start) + nextSlice + src.slice(m.end);
        changes.push({
          file: `languages/${langId}/content.js`,
          label: `${kind} "${val}"`,
          before: m.slice,
          after: nextSlice,
        });
      }
    }
  }
  changes.reverse();

  // Verify patched file still evaluates cleanly
  if (src !== origSrc) {
    const lp = path.join(ROOT, 'languages', langId, 'language.js');
    const langSrc = fs.existsSync(lp) ? fs.readFileSync(lp, 'utf8') : '';
    loadPackFromSource(langId, langSrc, src);
  }
  return { src, changes };
}

function formatJsObjectBlock(obj, indent = '    ', q = "'") {
  const entries = Object.entries(obj || {});
  if (!entries.length) return '{}';
  const formatVal = (v, childIndent) => {
    if (Array.isArray(v)) return `[${v.map((x) => quoteJsString(x, q)).join(', ')}]`;
    if (v && typeof v === 'object') {
      const sub = Object.entries(v);
      if (sub.length && sub.length <= 4 && sub.every(([, sv]) => typeof sv === 'string')) {
        const inner = sub.map(([sk, sv]) => {
          const skey = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(sk) ? sk : quoteJsString(sk, q);
          return `${skey}: ${quoteJsString(sv, q)}`;
        }).join(', ');
        return `{ ${inner} }`;
      }
      return formatJsObjectBlock(v, childIndent, q);
    }
    if (typeof v === 'string') return quoteJsString(v, q);
    return String(v);
  };
  const lines = entries.map(([k, v]) => {
    const key = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? k : quoteJsString(k, q);
    return `${indent}  ${key}: ${formatVal(v, indent + '  ')},`;
  });
  return `{\n${lines.join('\n')}\n${indent}}`;
}

function stableEqual(a, b) {
  const norm = (v) => {
    if (Array.isArray(v)) return v.map(norm);
    if (v && typeof v === 'object') {
      const out = {};
      for (const k of Object.keys(v).sort()) out[k] = norm(v[k]);
      return out;
    }
    return v;
  };
  return JSON.stringify(norm(a)) === JSON.stringify(norm(b));
}

function patchScriptFile(langId, origSrc, scriptEdit) {
  let src = origSrc;
  const changes = [];
  const existing = loadScriptFromSource(langId, origSrc) || {};
  const retMatch = /\breturn\s*\{/.exec(src);
  if (!retMatch) throw new Error(`Could not find return { ... } in languages/${langId}/script.js`);
  const openIdx = src.indexOf('{', retMatch.index);
  const closeIdx = findMatchingDelim(src, openIdx, '{', '}');
  if (openIdx < 0 || closeIdx < 0) throw new Error(`Unbalanced return object in languages/${langId}/script.js`);

  if (scriptEdit.rules && typeof scriptEdit.rules === 'object' && !stableEqual(existing.rules || {}, scriptEdit.rules)) {
    const rb = findPropertyBounds(src, openIdx + 1, closeIdx, 'rules');
    if (!rb) throw new Error(`Could not find rules block in languages/${langId}/script.js`);
    const before = src.slice(rb.valueStart, rb.valueEnd);
    const after = formatJsObjectBlock(scriptEdit.rules, '    ', "'");
    if (before !== after) {
      src = src.slice(0, rb.valueStart) + after + src.slice(rb.valueEnd);
      changes.push({
        file: `languages/${langId}/script.js`,
        label: 'rules',
        before: `rules: ${before}`,
        after: `rules: ${after}`,
      });
    }
  }

  // Re-locate closeIdx if rules shifted offsets
  const retMatch2 = /\breturn\s*\{/.exec(src);
  const openIdx2 = src.indexOf('{', retMatch2.index);
  const closeIdx2 = findMatchingDelim(src, openIdx2, '{', '}');

  if (scriptEdit.approx && typeof scriptEdit.approx === 'object' && !stableEqual(existing.approx || {}, scriptEdit.approx)) {
    const ab = findPropertyBounds(src, openIdx2 + 1, closeIdx2, 'approx');
    const after = formatJsObjectBlock(scriptEdit.approx, '    ', "'");
    if (ab) {
      const before = src.slice(ab.valueStart, ab.valueEnd);
      if (before !== after) {
        src = src.slice(0, ab.valueStart) + after + src.slice(ab.valueEnd);
        changes.push({
          file: `languages/${langId}/script.js`,
          label: 'approx',
          before: `approx: ${before}`,
          after: `approx: ${after}`,
        });
      }
    } else {
      const ins = `    approx: ${after},\n  `;
      src = src.slice(0, closeIdx2) + ins + src.slice(closeIdx2);
      changes.push({
        file: `languages/${langId}/script.js`,
        label: 'approx (added)',
        before: '(missing)',
        after: `approx: ${after}`,
      });
    }
  }

  // Verify patched script compiles cleanly
  if (src !== origSrc) {
    const parsed = loadScriptFromSource(langId, src);
    if (!parsed) throw new Error(`Patched script.js for ${langId} failed to parse.`);
    compileScript(parsed, PHONEMES);
  }
  return { src, changes };
}

function buildPlan(body) {
  const contentEdits = Array.isArray(body && body.contentEdits) ? body.contentEdits : [];
  const scriptEdits = body && body.scriptEdits && typeof body.scriptEdits === 'object' ? body.scriptEdits : {};
  const langs = loadRegistry();
  const validIds = new Set(langs.map((l) => l.id));

  const editsByLang = new Map();
  for (const e of contentEdits) {
    if (!validIds.has(e.lang)) throw new Error(`Unknown language pack: ${e.lang}`);
    if (!editsByLang.has(e.lang)) editsByLang.set(e.lang, []);
    editsByLang.get(e.lang).push(e);
  }

  const fileWrites = [];
  const allChanges = [];

  for (const langId of editsByLang.keys()) {
    const fp = path.join(ROOT, 'languages', langId, 'content.js');
    const orig = fs.readFileSync(fp, 'utf8');
    const { src, changes } = patchContentFile(langId, orig, editsByLang.get(langId) || []);
    if (changes.length) {
      fileWrites.push({ path: fp, src });
      allChanges.push(...changes);
    }
  }

  for (const [langId, scEdit] of Object.entries(scriptEdits)) {
    if (!validIds.has(langId)) throw new Error(`Unknown language pack: ${langId}`);
    const fp = path.join(ROOT, 'languages', langId, 'script.js');
    const orig = fs.readFileSync(fp, 'utf8');
    const { src, changes } = patchScriptFile(langId, orig, scEdit);
    if (changes.length) {
      fileWrites.push({ path: fp, src });
      allChanges.push(...changes);
    }
  }

  return { fileWrites, allChanges };
}

function buildStateResponse() {
  const { langs, packs, rawScripts, compiled } = loadAllData();
  const reviewLog = loadReviewLog();
  const scriptIds = Object.keys(compiled);

  const packPayload = {};
  for (const entry of langs) {
    const id = entry.id;
    const { language, content } = packs[id];
    const combiningCats = new Set((language.categories || []).filter((c) => c.combining).map((c) => c.id));
    const letters = (content.letters || []).map((l) => ({
      text: l.ch,
      kind: 'letter',
      category: l.category || '',
      subgroup: l.subgroup || '',
      combining: combiningCats.has(l.category),
      sound: l.sound || '',
      ipa: l.ipa || '',
      p: l.p || '',
      pv: l.pv || '',
      overrides: l.overrides || {},
    }));
    const words = (content.words || []).map((w) => ({
      text: w.text,
      kind: 'word',
      category: w.category || '',
      meaning: w.meaning || '',
      sound: w.sound || '',
      p: w.p || '',
      pv: w.pv || '',
      overrides: w.overrides || {},
    }));
    packPayload[id] = {
      id,
      name: entry.name,
      nativeName: entry.nativeName || entry.name,
      htmlLang: language.htmlLang || '',
      strictRoundTrip: STRICT_ROUNDTRIP.has(id),
      letters,
      words,
    };
  }

  return {
    langs: langs.map((l) => ({
      id: l.id,
      name: l.name,
      nativeName: l.nativeName || l.name,
      hasScript: !!rawScripts[l.id],
    })),
    scriptIds,
    phonemes: PHONEMES,
    rawScripts,
    packs: packPayload,
    review: reviewLog,
  };
}

// --- HTTP helpers --------------------------------------------------------------------------------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 5 * 1024 * 1024) { reject(new Error('Body too large')); req.destroy(); }
    });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); }
      catch (err) { reject(err); }
    });
    req.on('error', reject);
  });
}

function serveSafeFile(res, absPath) {
  const resolved = path.resolve(absPath);
  if (!resolved.startsWith(ROOT + path.sep)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    res.writeHead(404); res.end('Not found'); return;
  }
  const ext = path.extname(resolved).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(resolved).pipe(res);
}

function isAllowedStatic(pathname) {
  if (pathname === '/core/phonemes.js' || pathname === '/core/translit.js') return true;
  if (/^\/fonts\/[A-Za-z0-9._-]+$/.test(pathname)) return true;
  if (/^\/languages\/[A-Za-z0-9_-]+\/script\.js$/.test(pathname)) return true;
  return false;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    const pathname = decodeURIComponent(url.pathname);

    if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html' || pathname === '/translit-studio.html')) {
      return serveSafeFile(res, path.join(TOOLS_DIR, 'translit-studio.html'));
    }
    if (req.method === 'GET' && isAllowedStatic(pathname)) {
      return serveSafeFile(res, path.join(ROOT, pathname.slice(1)));
    }
    if (req.method === 'GET' && pathname === '/api/state') {
      return sendJson(res, 200, buildStateResponse());
    }
    if (req.method === 'POST' && pathname === '/api/diff') {
      const body = await readJsonBody(req);
      const { allChanges } = buildPlan(body);
      return sendJson(res, 200, { changes: allChanges });
    }
    if (req.method === 'POST' && pathname === '/api/save') {
      const body = await readJsonBody(req);
      const { fileWrites, allChanges } = buildPlan(body);
      for (const fw of fileWrites) {
        fs.writeFileSync(fw.path, fw.src, 'utf8');
      }
      if (body.review && typeof body.review === 'object' && !Array.isArray(body.review)) {
        saveReviewLog(body.review);
      }
      return sendJson(res, 200, {
        savedFiles: fileWrites.map((f) => path.relative(ROOT, f.path)),
        changeCount: allChanges.length,
        state: buildStateResponse(),
      });
    }
    if (req.method === 'POST' && pathname === '/api/review') {
      const body = await readJsonBody(req);
      const current = loadReviewLog();
      if (body.updates && typeof body.updates === 'object') {
        for (const [k, v] of Object.entries(body.updates)) {
          if (v === null) delete current[k];
          else if (v && typeof v === 'object' && typeof v.hash === 'string') {
            current[k] = { hash: v.hash, at: v.at || new Date().toISOString() };
          }
        }
        saveReviewLog(current);
      }
      return sendJson(res, 200, { ok: true, count: Object.keys(current).length });
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  } catch (err) {
    sendJson(res, 400, { error: err.message || String(err) });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`\n  Lipishala Translit Studio (local-only dev tool)`);
  console.log(`  Open: http://127.0.0.1:${PORT}/`);
  console.log(`  Press Ctrl+C to stop.\n`);
});

// Export hash helper for reference
export { hashItem, patchContentFile, patchScriptFile };
