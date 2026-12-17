#!/usr/bin/env python3
"""Generate the watch face's bitmap fonts, sideways digits and Metrics.mc.

Fonts: Barlow Condensed (SIL Open Font License), rendered to BMFont text
format (.fnt + .png), which the Connect IQ resource compiler reads.
Run from garmin-surf-face/, after tools/make_icons.cjs:  python3 tools/make_assets.py
Icons are made separately by tools/make_icons.cjs (needs a browser).
"""
import math, os, sys
from PIL import Image, ImageFont

TTF_DIR = sys.argv[1] if len(sys.argv) > 1 else 'tools/fonts'
FACE = 'face'
RES = {416: 'resources-instinct3amoled50mm', 390: 'resources-instinct3amoled45mm'}
WEIGHT = {300: 'Light', 500: 'Medium', 600: 'SemiBold', 700: 'Bold'}
ASCII = ''.join(chr(c) for c in range(32, 127)) + '·—–'
# id, size on the 390 grid, weight, characters
FONTS = [
    ('Time',    146, 700, '0123456789:'),
    ('AodTime', 124, 300, '0123456789:'),
    ('Big',      38, 700, '0123456789:,-— HIGLOW'),
    ('Num',      34, 700, '0123456789.,-–— NSEW·≈'),
    ('Med',      24, 600, ASCII),
    ('Small',    21, 600, ASCII),
    ('AodTide',  30, 500, '0123456789:-— HIGLOW'),
]
SIDE_SIZE, SIDE_WEIGHT, SIDE_CHARS = 34, 700, '0123456789,-'


def ttf(weight, px):
    return ImageFont.truetype(os.path.join(TTF_DIR, f'BarlowCondensed-{WEIGHT[weight]}.ttf'), px)


def make_font(name, px, weight, chars, outdir):
    f = ttf(weight, px)
    asc, desc = f.getmetrics()
    glyphs = []
    from PIL import ImageDraw
    for ch in chars:
        adv = round(f.getlength(ch))
        pad = px                                         # render big, then crop to the ink
        canvas = Image.new('L', (adv + 2 * pad, asc + desc + 2 * pad), 0)
        ImageDraw.Draw(canvas).text((pad, pad + asc), ch, font=f, fill=255, anchor='ls')
        box = canvas.getbbox()
        if box is None:                                  # space
            glyphs.append((ch, Image.new('L', (1, 1), 0), 0, 0, adv))
            continue
        im = canvas.crop(box)
        glyphs.append((ch, im, box[0] - pad, box[1] - pad - asc, adv))
    # pack into rows
    W = 256
    while True:
        x = y = rowh = 0; pos = []
        for ch, im, *_ in glyphs:
            if x + im.width + 1 > W:
                x, y, rowh = 0, y + rowh + 1, 0
            pos.append((x, y)); x += im.width + 1; rowh = max(rowh, im.height)
        H = y + rowh
        if H <= W:
            break
        W *= 2
    H = 1 << max(1, math.ceil(math.log2(max(H, 1))))
    sheet = Image.new('RGBA', (W, H), (255, 255, 255, 0))
    lines = [
        f'info face="Barlow Condensed {WEIGHT[weight]}" size={px} bold=0 italic=0 charset="" unicode=1 stretchH=100 smooth=1 aa=1 padding=0,0,0,0 spacing=1,1 outline=0',
        f'common lineHeight={asc + desc} base={asc} scaleW={W} scaleH={H} pages=1 packed=0 alphaChnl=0 redChnl=4 greenChnl=4 blueChnl=4',
        f'page id=0 file="{name.lower()}.png"',
        f'chars count={len(glyphs)}',
    ]
    for (ch, im, l, t, adv), (x, y) in zip(glyphs, pos):
        white = Image.new('RGBA', im.size, (255, 255, 255, 255)); white.putalpha(im)
        sheet.paste(white, (x, y))
        lines.append(f'char id={ord(ch)} x={x} y={y} width={im.width} height={im.height} xoffset={l} yoffset={asc + t} xadvance={adv} page=0 chnl=15')
    sheet.save(os.path.join(outdir, f'{name.lower()}.png'))
    with open(os.path.join(outdir, f'{name.lower()}.fnt'), 'w') as fh:
        fh.write('\n'.join(lines) + '\n')
    return asc


def make_side(px, outdir):
    """Digits for the sideways steps: one bitmap per character, turned 90 degrees
    anticlockwise, so the number reads bottom to top. Each cell spans the full
    ascent and descent, plus 2 px either side of the advance."""
    f = ttf(SIDE_WEIGHT, px)
    asc, desc = f.getmetrics()
    from PIL import ImageDraw
    advs = []
    for i, ch in enumerate(SIDE_CHARS):
        adv = round(f.getlength(ch))
        im = Image.new('L', (adv + 4, asc + desc), 0)
        ImageDraw.Draw(im).text((2, asc), ch, font=f, fill=255, anchor='ls')
        rgba = Image.new('RGBA', im.size, (255, 255, 255, 255)); rgba.putalpha(im)
        rgba.rotate(90, expand=True).save(os.path.join(outdir, f'side_{i}.png'))
        advs.append(adv)
    return asc, desc, advs


def main():
    metrics = {}
    for px_w, res in RES.items():
        s = px_w / 390
        fdir = os.path.join(FACE, res, 'fonts'); os.makedirs(fdir, exist_ok=True)
        ddir = os.path.join(FACE, res, 'drawables'); os.makedirs(ddir, exist_ok=True)
        bases = []
        xml = ['<fonts>']
        for name, size, wt, chars in FONTS:
            bases.append(make_font(name, round(size * s), wt, chars, fdir))
            xml.append(f'    <font id="Font{name}" filename="{name.lower()}.fnt" antialias="true"/>')
        xml.append('</fonts>')
        with open(os.path.join(fdir, 'face_fonts.xml'), 'w') as fh:
            fh.write('\n'.join(xml) + '\n')
        asc, desc, advs = make_side(round(SIDE_SIZE * s), ddir)
        metrics[px_w] = (bases, asc, advs)
    # bitmap resource list for each screen; icons come from tools/make_icons.cjs
    for px_w, res in RES.items():
        ddir = os.path.join(FACE, res, 'drawables')
        flat = os.path.join(ddir, 'icon_stepsflat.png')
        if os.path.exists(flat):                         # turn the steps icon sideways
            Image.open(flat).convert('RGBA').rotate(90, expand=True).save(os.path.join(ddir, 'icon_steps.png'))
            os.remove(flat)
        icons = sorted(f for f in os.listdir(ddir) if f.startswith('icon_'))
        xml = ['<drawables>']
        for f in icons:
            rid = 'Icon' + ''.join(w.capitalize() for w in f[5:-4].split('_'))
            xml.append(f'    <bitmap id="{rid}" filename="{f}" dithering="none"/>')
        for i in range(len(SIDE_CHARS)):
            xml.append(f'    <bitmap id="Side{i}" filename="side_{i}.png" dithering="none"/>')
        xml.append('</drawables>')
        with open(os.path.join(ddir, 'face_bitmaps.xml'), 'w') as fh:
            fh.write('\n'.join(xml) + '\n')
    # Metrics.mc: font baselines and sideways advances for each screen size
    out = ['// Generated by tools/make_assets.py. Do not edit by hand.',
           'import Toybox.Lang;', '', 'module Metrics {', '',
           '    // Distance from the top of each font\'s line to its baseline, in pixels.',
           '    // Order: ' + ', '.join(n for n, *_ in FONTS) + '.',
           '    function fontBase(width as Number) as Array<Number> {']
    for i, px_w in enumerate(sorted(metrics, reverse=True)):
        kw = 'if' if i == 0 else '} else'
        cond = f' (width >= {px_w})' if i == 0 else ''
        out.append(f'        {kw}{cond} {{' if i == 0 else '        } else {')
        out.append(f'            return {metrics[px_w][0]};')
    out += ['        }', '    }', '',
            '    // Sideways digits ("0"-"9", "," then "-"): the cell\'s left edge sits this far',
            '    // left of the baseline, and each character advances by these amounts.',
            '    function sideAscent(width as Number) as Number {']
    w0, w1 = sorted(metrics, reverse=True)
    out += [f'        return width >= {w0} ? {metrics[w0][1]} : {metrics[w1][1]};', '    }', '',
            '    function sideAdvance(width as Number) as Array<Number> {',
            f'        if (width >= {w0}) {{', f'            return {metrics[w0][2]};', '        }',
            f'        return {metrics[w1][2]};', '    }', '}', '']
    with open(os.path.join(FACE, 'source', 'Metrics.mc'), 'w') as fh:
        fh.write('\n'.join(out))
    print('done', {k: (v[0], v[1]) for k, v in metrics.items()})


if __name__ == '__main__':
    main()
