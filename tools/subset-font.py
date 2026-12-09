"""生成游戏用字体子集（思源柔黑 GenKiGothic）。

用法：
    py -3 tools/subset-font.py <源字体.otf>
源字体下载：https://github.com/ButTaiwan/genyog-font/releases （GenKiGothic2TC-otf.zip 内的 GenKiGothic2TC-R.otf，SIL OFL 1.1）
输出：assets/fonts/GenKiGothic-Subset.ttf（只保留游戏源码实际用到的字符，可自行复跑）
"""
import glob
import os
import sys

from fontTools import subset
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont, newTable

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TARGET = os.path.join(ROOT, 'assets', 'fonts', 'GenKiGothic-Subset.ttf')
SOURCES = [os.path.join(ROOT, 'game.js'), os.path.join(ROOT, 'tools', 'browser-entry.js'), os.path.join(ROOT, 'tools', 'preview.html')]
SOURCES += sorted(glob.glob(os.path.join(ROOT, 'src', '*.js')))


def used_text():
    chars = set()
    for path in SOURCES:
        with open(path, encoding='utf-8') as handle:
            chars.update(handle.read())
    return ''.join(sorted(c for c in chars if 32 <= ord(c) < 127 or ord(c) >= 128))


def otf_to_ttf(font, max_err=1.0):
    order = font.getGlyphOrder()
    glyphs = font.getGlyphSet()
    glyf = newTable('glyf')
    glyf.glyphOrder = order
    glyf.glyphs = {}
    for name in order:
        pen = TTGlyphPen(glyphs)
        glyphs[name].draw(Cu2QuPen(pen, max_err, reverse_direction=True))
        glyf.glyphs[name] = pen.glyph()
    font['loca'] = newTable('loca')
    font['glyf'] = glyf
    del font['CFF ']
    glyf.compile(font)
    maxp = newTable('maxp')
    maxp.tableVersion = 0x00010000
    for field in ('maxZones', 'maxTwilightPoints', 'maxStorage', 'maxFunctionDefs',
                  'maxInstructionDefs', 'maxStackElements', 'maxSizeOfInstructions'):
        setattr(maxp, field, 1 if field == 'maxZones' else 0)
    maxp.maxComponentElements = max((len(getattr(g, 'components', [])) for g in glyf.glyphs.values()), default=0)
    font['maxp'] = maxp
    maxp.compile(font)
    post = font['post']
    post.formatType = 3.0
    post.extraNames = []
    post.mapping = {}
    post.glyphOrder = order
    post.compile(font)
    font.sfntVersion = '\x00\x01\x00\x00'


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    text = used_text()
    font = TTFont(sys.argv[1])
    options = subset.Options()
    options.layout_features = ['*']
    options.name_IDs = ['*']
    options.name_languages = ['*']
    options.notdef_outline = True
    options.recalc_bounds = True
    options.recalc_timestamp = False
    options.hinting = False
    options.drop_tables += ['DSIG']
    subsetter = subset.Subsetter(options)
    subsetter.populate(text=text)
    subsetter.subset(font)
    otf_to_ttf(font)
    font.save(TARGET)
    print('chars', len(text), 'glyphs', len(font.getGlyphOrder()), 'bytes', os.path.getsize(TARGET), TARGET)


if __name__ == '__main__':
    main()
