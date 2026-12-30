#!/usr/bin/env node
/* Lipishala — cross-script transliteration validator
 *
 * Imports core/phonemes.js and core/translit.js directly (zero duplicated token lists) and checks:
 *   1. Every token in every letter/word `p` string exists in core/phonemes.js.
 *   2. Own-script round-trip equality for strictly phonetic packs (e.g., malayalam).
 *   3. Quiz collision report (distinct letters/words merging to the same rendered text per script).
 *
 * Usage:
 *   node tools/check_translit.mjs
 *   node tools/check_translit.mjs --verbose
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERBOSE = process.argv.includes('--verbose');

const PHONEMES = require(path.join(ROOT, 'core/phonemes.js'));
const { compileScript, transliterate } = require(path.join(ROOT, 'core/translit.js'));

// Read registered packs from languages/index.js
const indexCtx = { self: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'languages/index.js'), 'utf8'), indexCtx);
const LANGS = indexCtx.self.SCRIPT_STUDIO_LANGUAGES || [];

const packs = {};
const compiled = {};
for (const entry of LANGS) {
  const dir = path.join(ROOT, 'languages', entry.id);
  const pack = {};
  const ctx = {
    ScriptStudio: { define(part, data) { pack[part] = data; } },
  };
  for (const file of ['language.js', 'content.js']) {
    const fp = path.join(dir, file);
    if (fs.existsSync(fp)) vm.runInNewContext(fs.readFileSync(fp, 'utf8'), ctx, { filename: fp });
  }
  packs[entry.id] = pack;
  const sp = path.join(dir, 'script.js');
  if (fs.existsSync(sp)) compiled[entry.id] = compileScript(require(sp), PHONEMES);
}

const STRICT_ROUNDTRIP = new Set(['malayalam']); // skip schwa-deleting Hindi & irregular English
let errors = 0;

for (const entry of LANGS) {
  const id = entry.id;
  const { language, content } = packs[id];
  const own = compiled[id];
  const combiningCats = new Set((language.categories || []).filter((c) => c.combining).map((c) => c.id));

  console.log(`\n=== ${id.toUpperCase()} (${content.letters.length} letters, ${content.words.length} words) ===`);

  // 1. Validate tokens & missing `p` (plus optional sparse `pv`)
  let missingP = 0;
  const badTokens = [];
  const badPvTokens = [];
  const emptyPv = [];
  const pvEntries = [];
  const checkP = (label, p) => {
    if (!p || !String(p).trim()) { missingP++; return; }
    for (const tok of String(p).trim().split(/\s+/)) {
      if (!PHONEMES[tok]) badTokens.push(`${label}: "${tok}"`);
    }
  };
  const checkPv = (label, obj) => {
    if (!Object.prototype.hasOwnProperty.call(obj, 'pv')) return;
    const raw = obj.pv;
    if (!raw || !String(raw).trim()) { emptyPv.push(label); return; }
    const cleaned = String(raw).trim();
    pvEntries.push(`${label} (pv="${cleaned}")`);
    for (const tok of cleaned.split(/\s+/)) {
      if (!PHONEMES[tok]) badPvTokens.push(`${label}: "${tok}"`);
    }
  };
  for (const l of content.letters) { checkP(`letter ${l.ch}`, l.p); checkPv(`letter ${l.ch}`, l); }
  for (const w of content.words) { checkP(`word ${w.text}`, w.p); checkPv(`word ${w.text}`, w); }
  if (missingP) { console.log(`  [FAIL] Missing \`p\` fields: ${missingP}`); errors += missingP; }
  if (badTokens.length) {
    console.log(`  [FAIL] Unknown \`p\` tokens (${badTokens.length}): ${badTokens.slice(0, 15).join(', ')}`);
    errors += badTokens.length;
  } else if (!missingP) {
    console.log('  [OK]   All `p` tokens valid.');
  }
  if (emptyPv.length) {
    console.log(`  [WARN] Empty \`pv\` fields (omit instead): ${emptyPv.slice(0, 10).join(', ')}`);
  }
  if (badPvTokens.length) {
    console.log(`  [FAIL] Unknown \`pv\` tokens (${badPvTokens.length}): ${badPvTokens.slice(0, 15).join(', ')}`);
    errors += badPvTokens.length;
  } else if (pvEntries.length) {
    console.log(`  [OK]   Voiced \`pv\` entries: ${pvEntries.length} (all valid; own-script round-trip skipped).`);
    if (VERBOSE) pvEntries.forEach((e) => console.log(`           ${e}`));
  } else {
    console.log('  [INFO] Voiced `pv` entries: 0');
  }

  // 2. Own-script round-trip check
  if (STRICT_ROUNDTRIP.has(id) && own) {
    const rtMismatches = [];
    for (const l of content.letters) {
      if (!l.p) continue;
      const opts = combiningCats.has(l.category) ? { form: 'matra' } : null;
      const got = transliterate(l.p, own, opts).text;
      if (got !== l.ch) rtMismatches.push(`letter ${l.ch} (p="${l.p}") -> "${got}"`);
    }
    for (const w of content.words) {
      if (!w.p) continue;
      const overridden = w.overrides && w.overrides[id];
      const got = overridden || transliterate(w.p, own).text;
      if (got !== w.text) rtMismatches.push(`word ${w.text} (p="${w.p}") -> "${got}"`);
    }
    console.log(`  [${rtMismatches.length ? 'WARN' : 'OK'}  ] Own-script round-trip mismatches: ${rtMismatches.length}`);
    if (rtMismatches.length) {
      const lim = VERBOSE ? rtMismatches.length : 12;
      rtMismatches.slice(0, lim).forEach((m) => console.log(`           ${m}`));
      if (!VERBOSE && rtMismatches.length > lim) console.log(`           ... (${rtMismatches.length - lim} more; use --verbose)`);
    }
  }

  // 3. Quiz collision report (distinct standalone letters mapping to the same rendered text)
  const targetIds = Object.keys(compiled).filter((tid) => tid !== id);
  for (const tid of targetIds) {
    const byRendered = new Map();
    for (const l of content.letters) {
      if (!l.p || combiningCats.has(l.category)) continue;
      const out = transliterate(l.p, compiled[tid], { sourceLang: id }).text;
      if (!byRendered.has(out)) byRendered.set(out, []);
      byRendered.get(out).push(l.ch);
    }
    const collisions = [...byRendered.entries()].filter(([, arr]) => arr.length > 1);
    if (collisions.length) {
      console.log(`  [INFO] ${id} → ${tid} standalone letter collisions: ${collisions.length} (${collisions.slice(0, 6).map(([t, a]) => `${t}=[${a.join(',')}]`).join(', ')}${collisions.length > 6 ? ', …' : ''})`);
    }
  }
}

console.log(`\nDone. Total hard errors: ${errors}`);
if (errors) process.exit(1);
