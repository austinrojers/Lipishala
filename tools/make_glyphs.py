#!/usr/bin/env python3
"""Generate a language pack's glyphs.js (tracing-guide geometry) from its font.

Usage
  python3 tools/make_glyphs.py languages/<id> --font SOURCE.ttf [--out languages/<id>/glyphs.js]

  --font   The pack's regular-weight font as a TTF/OTF (the original, not the trimmed WOFF2).

What it does
  - Loads the pack's language.js and content.js to get every letter and its category.
  - Letters that stand alone are shaped and measured by a real browser with the font, so
    conjuncts come out exactly as learners see them. They share one font size, so the guide
    keeps letters in proportion; the widest and tallest are shrunk to fit the canvas.
  - Signs (categories marked `combining: true` in language.js) are taken as outlines straight
    from the font, without the dotted circle that marks the base letter. When a sign is split
    around the base letter (as in Malayalam ൊ ോ), the gap the dotted circle sat in is recorded
    as slotX, so the app can show where the base letter goes.
  Review the output by tracing a few letters in the app: open index.html?lang=<id> → Trace.

Needs: pip install fonttools playwright && python3 -m playwright install chromium
(Set CHROME_PATH to use an already installed Chromium instead.)
"""
import argparse
import json
import os
import pathlib
import statistics
import sys

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

MAX_W = MAX_H = 0.74  # largest share of the canvas a guide letter may cover
TOP, BOTTOM = 0.10, 0.90  # keep letters inside these margins (ratios of the canvas)


def load_pack_and_measure(pack_dir, font_path):
    """Returns (language, letters, {letter: [left, right, ascent, descent]} at 1000 px)."""
    from playwright.sync_api import sync_playwright

    pack_dir = pathlib.Path(pack_dir).resolve()
    page_html = pack_dir / '.make_glyphs_tmp.html'
    page_html.write_text(f'''<!doctype html><meta charset="utf-8">
<style>@font-face {{ font-family: "GuideFont"; src: url("{pathlib.Path(font_path).resolve().as_uri()}"); }}</style>
<script>window.ScriptStudio = {{ pack: {{}}, define(k, v) {{ this.pack[k] = v; }} }};</script>
<script src="language.js"></script><script src="content.js"></script>''', encoding='utf-8')
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=os.environ.get('CHROME_PATH') or None)
            page = browser.new_page()
            page.goto(page_html.as_uri())
            data = page.evaluate('''async () => {
              const { language, content } = window.ScriptStudio.pack;
              await document.fonts.load('400 40px "GuideFont"', content.letters[0].ch);
              const ctx = document.createElement('canvas').getContext('2d');
              ctx.font = '400 1000px "GuideFont"';
              const metrics = {};
              for (const l of content.letters) {
                const m = ctx.measureText(l.ch);
                metrics[l.ch] = [-m.actualBoundingBoxLeft, m.actualBoundingBoxRight,
                                 m.actualBoundingBoxAscent, m.actualBoundingBoxDescent];
              }
              return { language: { id: language.id, categories: language.categories },
                       letters: content.letters.map((l) => ({ ch: l.ch, category: l.category })), metrics };
            }''')
            browser.close()
    finally:
        page_html.unlink(missing_ok=True)
    return data['language'], data['letters'], data['metrics']


def contours(glyph_set, name):
    pen = RecordingPen()
    glyph_set[name].draw(pen)
    out, cur = [], []
    for op, args in pen.value:
        cur.append((op, args))
        if op in ('closePath', 'endPath'):
            out.append(cur)
            cur = []
    return out


def bounds(contour_list):
    xs, ys = [], []
    for c in contour_list:
        for _op, args in c:
            for pt in args:
                if pt is not None:
                    xs.append(pt[0])
                    ys.append(pt[1])
    return min(xs), min(ys), max(xs), max(ys)


def split_dotted_circle(glyph_set, cmap, sign_contours):
    """Removes the dotted circle from a sign that is drawn around it. Returns (contours, gap_centre_x|None)."""
    if 0x25CC not in cmap:
        return sign_contours, None
    dots = contours(glyph_set, cmap[0x25CC])
    if len(dots) < 4:
        return sign_contours, None
    dot_size = max(max(b[2] - b[0], b[3] - b[1]) for b in (bounds([d]) for d in dots))
    small = [c for c in sign_contours if max(bounds([c])[2] - bounds([c])[0], bounds([c])[3] - bounds([c])[1]) <= dot_size * 1.3]
    if len(small) < len(dots) * 0.75:
        return sign_contours, None
    x0, _, x1, _ = bounds(small)
    small_ids = {id(c) for c in small}
    rest = [c for c in sign_contours if id(c) not in small_ids]
    left = [bounds([c])[2] for c in rest if bounds([c])[2] <= x0 + 1]
    right = [bounds([c])[0] for c in rest if bounds([c])[0] >= x1 - 1]
    if not left or not right:  # sign sits on one side only: keep it as drawn
        return sign_contours, None
    return rest, (max(left) + min(right)) / 2


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('pack', help='language pack folder, e.g. languages/malayalam')
    ap.add_argument('--font', required=True, help='regular-weight TTF/OTF of the pack font')
    ap.add_argument('--out', help='output file (default: <pack>/glyphs.js)')
    args = ap.parse_args()

    language, letters, metrics = load_pack_and_measure(args.pack, args.font)
    combining = {c['id'] for c in language.get('categories', []) if c.get('combining')}
    font = TTFont(args.font)
    upm = font['head'].unitsPerEm
    glyph_set, cmap = font.getGlyphSet(), font.getBestCmap()

    standalone = [l['ch'] for l in letters if l['category'] not in combining]
    widths = [(metrics[c][1] - metrics[c][0]) / 1000 for c in standalone]
    heights = [(metrics[c][2] + metrics[c][3]) / 1000 for c in standalone]
    # Body height of a typical letter (its top above the baseline), from single-character letters
    tops = []
    for c in standalone:
        if len(c) == 1 and ord(c) in cmap:
            bp = BoundsPen(glyph_set)
            glyph_set[cmap[ord(c)]].draw(bp)
            if bp.bounds:
                tops.append(bp.bounds[3] / upm)
    body = statistics.median(tops) if tops else statistics.median(m[2] for m in metrics.values()) / 1000
    em = round(min(0.60, 0.50 / statistics.median(widths), 0.46 / statistics.median(heights)), 3)
    baseline = 0.5 + body * em / 2

    out = {}
    for c in standalone:
        left, right, ascent, descent = (v / 1000 for v in metrics[c])
        size = em
        shrink = min(1, MAX_W / ((right - left) * em), MAX_H / ((ascent + descent) * em))
        if shrink < 1:
            size = round(em * shrink, 4)
        ox = 0.5 - ((left + right) / 2) * size
        oy = baseline
        if baseline - ascent * size < TOP:
            oy += TOP - (baseline - ascent * size)
        if baseline + descent * size > BOTTOM:
            oy -= (baseline + descent * size) - BOTTOM
        out[c] = {'em': size, 'ox': round(ox, 4), 'oy': round(oy, 4)}

    skipped = []
    for l in letters:
        c = l['ch']
        if l['category'] not in combining:
            continue
        if len(c) != 1 or ord(c) not in cmap:
            skipped.append(c)  # drawn with the font at run time instead
            continue
        sign, slot = split_dotted_circle(glyph_set, cmap, contours(glyph_set, cmap[ord(c)]))
        if not sign:
            skipped.append(c)
            continue
        x0, y0, x1, y1 = bounds(sign)
        dx, dy = x1 - x0, y1 - y0
        if dx <= 0 or dy <= 0:
            skipped.append(c)
            continue
        scale = min(em, MAX_W * upm / dx, MAX_H * upm / dy) * 100 / upm
        tx = 50 - ((x0 + x1) / 2) * scale
        ty = baseline * 100
        pen = SVGPathPen(glyph_set, ntos=lambda v: ('%.1f' % v).rstrip('0').rstrip('.'))
        tpen = TransformPen(pen, (scale, 0, 0, -scale, tx, ty))
        for contour in sign:
            for op, a in contour:
                getattr(tpen, op)(*a)
        entry = {'d': pen.getCommands()}
        if slot is not None:
            entry['slotX'] = round((tx + slot * scale) / 100, 4)
        out[c] = entry

    order = {l['ch']: i for i, l in enumerate(letters)}
    lines = [f'  {json.dumps(c, ensure_ascii=False)}: {json.dumps(out[c], ensure_ascii=False, separators=(", ", ": "))},'
             for c in sorted(out, key=order.get)]
    font_name = font['name'].getBestFullName() or os.path.basename(args.font)
    has_outlines = any('d' in entry for entry in out.values())
    license_note = (' * Any font-derived "d" outline paths remain under the source font\'s license\n'
                    ' * (see fonts/OFL.txt for the bundled SIL OFL 1.1 fonts), not AGPL-3.0.\n') if has_outlines else ''
    js = f'''/* {language['id']} pack — tracing-guide geometry (optional for a language pack)
 * Generated by tools/make_glyphs.py from {font_name}; regenerate after changing the font or letters.
 * Coordinates are ratios of the square canvas; "d" outlines use 0–100.
 *   em, ox, oy: font size and alphabetic-baseline origin for letters drawn with the pack font
 *   d:          outline of a sign, drawn without the dotted circle
 *   slotX:      centre of the gap where the base letter goes in signs written around it
 * Letters missing here are drawn centred with the language font instead.
{license_note} */
ScriptStudio.define('glyphs', {{
''' + '\n'.join(lines) + '\n});\n'
    target = args.out or os.path.join(args.pack, 'glyphs.js')
    pathlib.Path(target).write_text(js, encoding='utf-8')
    print(f'{target}: {len(out)} letters (common size {em} of the canvas)'
          + (f'; drawn with the font instead: {" ".join(skipped)}' if skipped else ''))


if __name__ == '__main__':
    sys.exit(main())
