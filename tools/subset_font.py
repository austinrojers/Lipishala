#!/usr/bin/env python3
"""Trim a font to the characters a language pack needs and save it as WOFF2.

Usage
  python3 tools/subset_font.py SOURCE.ttf OUTPUT.woff2 --ranges U+0D00-0D7F [U+25CC ...]

  --ranges   Unicode ranges to keep (U+XXXX or U+XXXX-YYYY). The dotted circle (U+25CC),
             zero-width joiners (U+200C-200D) and spaces are always kept.

Examples (the bundled fonts in fonts/)
  python3 tools/subset_font.py HindKochi-Regular.ttf fonts/hind-kochi-malayalam-400.woff2 --ranges U+0D00-0D7F
  python3 tools/subset_font.py Hind-Regular.ttf      fonts/hind-devanagari-400.woff2      --ranges U+0900-097F U+1CD0-1CFF U+A8E0-A8FF
  python3 tools/subset_font.py Hind-Regular.ttf      fonts/hind-latin-400.woff2           --ranges U+0020-007E U+00A0-00FF

All OpenType layout features are kept, so conjuncts and vowel signs still combine correctly.
Keep the font's licence in fonts/OFL.txt and declare the font in fonts/fonts.css.
Needs: pip install fonttools brotli
"""
import argparse
import os
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

ALWAYS = [0x20, 0xA0, 0x200C, 0x200D, 0x25CC]


def parse_ranges(items):
    codepoints = set(ALWAYS)
    for item in items:
        for part in item.replace(',', ' ').split():
            part = part.upper().replace('U+', '')
            if '-' in part:
                lo, hi = part.split('-')
                codepoints.update(range(int(lo, 16), int(hi, 16) + 1))
            else:
                codepoints.add(int(part, 16))
    return sorted(codepoints)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('source')
    ap.add_argument('output')
    ap.add_argument('--ranges', nargs='+', required=True)
    args = ap.parse_args()

    options = subset.Options()
    options.layout_features = ['*']  # keep every shaping feature
    options.name_IDs = ['*']  # keep copyright and licence records
    options.name_languages = ['*']
    options.notdef_outline = True
    options.hinting = False
    options.flavor = 'woff2'

    font = TTFont(args.source)
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=parse_ranges(args.ranges))
    subsetter.subset(font)
    font.flavor = 'woff2'
    os.makedirs(os.path.dirname(os.path.abspath(args.output)), exist_ok=True)
    font.save(args.output)
    print(f'{args.output}: {os.path.getsize(args.output):,} bytes, {len(font.getGlyphOrder())} glyphs')


if __name__ == '__main__':
    sys.exit(main())
