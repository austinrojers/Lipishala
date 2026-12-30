#!/usr/bin/env node
/* Lipishala — one-time draft generator for canonical ASCII `p` phoneme tokens
 *
 * Usage:
 *   node tools/init_tokens.mjs <lang-id>           # dry-run: prints draft p tokens for missing entries
 *   node tools/init_tokens.mjs <lang-id> --write   # inserts missing p fields into languages/<id>/content.js
 *
 * Existing `p` fields are left untouched so manual reviews are never overwritten.
 * For phonetic abugidas with a script.js, tokens are derived from the native text;
 * otherwise they are drafted from the Roman `sound` string.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PHONEMES = require(path.join(ROOT, 'core/phonemes.js'));

const ROMAN_TO_TOK = {
  ā: 'aa', ī: 'ii', ū: 'uu', ē: 'ee', ō: 'oo', æ: 'ae', ŏ: 'aw',
  ṅ: 'ng', ñ: 'ny', ś: 'sh', ṣ: 'S', ṭ: 'T', ḍ: 'D', ṇ: 'N', ḷ: 'L', ḻ: 'zh', ṟ: 'rr',
  ṛ: 'r.', ṁ: 'M', ḥ: 'H', ṯ: 'rr',
};
const DIGRAPHS = ['kh', 'gh', 'ch', 'jh', 'Th', 'Dh', 'th', 'dh', 'ph', 'bh', 'ng', 'ny', 'sh', 'zh', 'rr', 'aa', 'ii', 'uu', 'ee', 'oo', 'ai', 'au'];

function draftFromSound(sound) {
  const clean = String(sound || '').split('/')[0].trim().toLowerCase();
  const out = [];
  for (let i = 0; i < clean.length; ) {
    const ch = clean[i];
    if (/\s/.test(ch)) { out.push('|'); i++; continue; }
    if (ROMAN_TO_TOK[ch]) { out.push(ROMAN_TO_TOK[ch]); i++; continue; }
    const two = clean.slice(i, i + 2);
    if (DIGRAPHS.includes(two)) { out.push(two); i += 2; continue; }
    if (PHONEMES[ch]) out.push(ch);
    i++;
  }
  return out.join(' ');
}

function buildReverseAbugida(script) {
  if (!script || script.type !== 'abugida') return null;
  const rev = {
    v: {}, m: {}, c: {}, ch: {}, s: {},
    virama: script.rules && script.rules.virama,
    autoAnusvaraEnd: !!(script.rules && script.rules.autoAnusvaraEnd),
  };
  for (const [k, v] of Object.entries(script.vowels || {})) if (v && !rev.v[v]) rev.v[v] = k;
  for (const [k, v] of Object.entries(script.matras || {})) if (v && !rev.m[v]) rev.m[v] = k;
  for (const [k, v] of Object.entries(script.consonants || {})) if (v && !rev.c[v]) rev.c[v] = k;
  for (const [k, v] of Object.entries(script.chillus || {})) if (v && !rev.ch[v]) rev.ch[v] = k;
  for (const [k, v] of Object.entries(script.signs || {})) if (v && !rev.s[v]) rev.s[v] = k;
  return rev;
}

function draftFromAbugida(text, rev, isWord = false) {
  const chars = Array.from(String(text || '').replace(/\u200c|\u200d/g, ''));
  const out = [];
  let pendingVowel = false;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];
    // Handle 2-codepoint nukta consonants (e.g. ड + ़)
    const pair = next === '\u093c' ? ch + next : null;
    const tokC = (pair && rev.c[pair]) || rev.c[ch];
    if (pair && rev.c[pair]) i++;
    if (/\s/.test(ch)) {
      if (pendingVowel) { out.push('a'); pendingVowel = false; }
      out.push('|');
      continue;
    }
    if (rev.ch[ch]) {
      if (pendingVowel) { out.push('a'); pendingVowel = false; }
      out.push(rev.ch[ch], '^');
      continue;
    }
    if (tokC) {
      if (pendingVowel) out.push('a');
      out.push(tokC);
      pendingVowel = true;
      continue;
    }
    if (ch === rev.virama) {
      if (!pendingVowel) out.push('_');
      pendingVowel = false;
      continue;
    }
    if (rev.m[ch]) {
      out.push(rev.m[ch]);
      pendingVowel = false;
      continue;
    }
    if (rev.v[ch]) {
      if (pendingVowel) { out.push('a'); pendingVowel = false; }
      out.push(rev.v[ch]);
      continue;
    }
    if (rev.s[ch]) {
      if (pendingVowel) { out.push('a'); pendingVowel = false; }
      out.push(rev.s[ch]);
      continue;
    }
  }
  if (pendingVowel) out.push('a');
  if (isWord && rev.autoAnusvaraEnd) {
    // Convert word-final 'M' to 'm _' in multi-token word segments (e.g. Malayalam '-ം')
    const segments = [];
    let cur = [];
    for (const tok of out) {
      if (tok === '|') { segments.push(cur); cur = []; }
      else cur.push(tok);
    }
    segments.push(cur);
    return segments.map((seg) => {
      const nonCtrl = seg.filter((t) => t !== '_' && t !== '^').length;
      if (nonCtrl > 1 && seg[seg.length - 1] === 'M') {
        seg.splice(seg.length - 1, 1, 'm', '_');
      }
      return seg.join(' ');
    }).join(' | ');
  }
  return out.join(' ');
}

function loadContent(file) {
  let content = null;
  const ctx = {
    ScriptStudio: { define(part, data) { if (part === 'content') content = data; } },
  };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
  return content;
}

const langId = process.argv[2];
const write = process.argv.includes('--write');
if (!langId) {
  console.error('Usage: node tools/init_tokens.mjs <lang-id> [--write]');
  process.exit(1);
}

const contentPath = path.join(ROOT, 'languages', langId, 'content.js');
const scriptPath = path.join(ROOT, 'languages', langId, 'script.js');
const content = loadContent(contentPath);
const script = fs.existsSync(scriptPath) ? require(scriptPath) : null;
const rev = buildReverseAbugida(script);

const missing = [];
for (const l of content.letters || []) {
  if (!l.p) missing.push({ kind: 'letter', key: l.ch, p: (rev && draftFromAbugida(l.ch, rev)) || draftFromSound(l.sound) });
}
for (const w of content.words || []) {
  if (!w.p) missing.push({ kind: 'word', key: w.text, p: (rev && draftFromAbugida(w.text, rev, true)) || draftFromSound(w.sound) });
}

if (!missing.length) {
  console.log(`${langId}: all letters and words already have \`p\` tokens.`);
  process.exit(0);
}

if (!write) {
  console.log(`${langId}: ${missing.length} entries missing \`p\` (dry run — pass --write to insert):`);
  for (const m of missing.slice(0, 30)) console.log(`  [${m.kind}] ${m.key} -> "${m.p}"`);
  if (missing.length > 30) console.log(`  ... and ${missing.length - 30} more`);
  process.exit(0);
}

let src = fs.readFileSync(contentPath, 'utf8');
let inserted = 0;
for (const m of missing) {
  const prop = m.kind === 'letter' ? 'ch' : 'text';
  const esc = m.key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(\\{\\s*${prop}:\\s*"${esc}"\\s*,)(?!\\s*p:)`);
  if (re.test(src)) {
    src = src.replace(re, `$1 p: "${m.p}",`);
    inserted++;
  }
}
fs.writeFileSync(contentPath, src, 'utf8');
console.log(`${langId}: inserted ${inserted} draft \`p\` tokens. Review them and run node tools/check_translit.mjs.`);
