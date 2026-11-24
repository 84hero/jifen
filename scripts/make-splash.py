from PIL import Image, ImageDraw, ImageFont, ImageFilter
import os, math

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC = os.path.join(ROOT, 'public')
OUT = os.path.join(PUBLIC, 'splash')
os.makedirs(OUT, exist_ok=True)

SIZES = [
    (640, 1136), (750, 1334), (828, 1792), (1125, 2436), (1170, 2532), (1179, 2556),
    (1206, 2622), (1242, 2208), (1242, 2688), (1284, 2778), (1290, 2796), (1320, 2868),
    (1536, 2048), (1620, 2160), (1640, 2360), (1668, 2224), (1668, 2388),
    (1488, 2266), (2048, 2732),
]
for w, h in list(SIZES):
    SIZES.append((h, w))

BG = (255, 248, 238)
INK = (43, 33, 24)
SUB = (154, 122, 93)
FONT_BOLD = r'C:\Windows\Fonts\msyhbd.ttc'
FONT_REG = r'C:\Windows\Fonts\msyh.ttc'

icon = Image.open(os.path.join(PUBLIC, 'icon-512.png')).convert('RGBA')


def add_glow(base, w, h):
    layer = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    r = max(w, h)
    d.ellipse((-r * 0.25, -r * 0.22, r * 0.62, r * 0.45), fill=(255, 176, 106, 46))
    d.ellipse((-r * 0.35, h - r * 0.38, r * 0.34, h + r * 0.10), fill=(255, 150, 178, 30))
    layer = layer.filter(ImageFilter.GaussianBlur(max(18, int(min(w, h) * 0.06))))
    return Image.alpha_composite(base.convert('RGBA'), layer)


def rounded_icon(size):
    im = icon.resize((size, size), Image.LANCZOS)
    mask = Image.new('L', (size, size), 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle((0, 0, size, size), radius=int(size * 0.23), fill=255)
    im.putalpha(mask)
    return im


for w, h in SIZES:
    canvas = add_glow(Image.new('RGB', (w, h), BG), w, h)
    draw = ImageDraw.Draw(canvas)
    scale = min(w, h)
    icon_size = int(scale * (0.20 if h >= w else 0.24))
    ic = rounded_icon(icon_size)
    cx, cy = w // 2, int(h * 0.42)
    canvas.alpha_composite(ic, (cx - icon_size // 2, cy - icon_size // 2))

    title_size = max(18, int(scale * 0.052))
    sub_size = max(12, int(scale * 0.022))
    try:
        title_font = ImageFont.truetype(FONT_BOLD, title_size)
        sub_font = ImageFont.truetype(FONT_REG, sub_size)
    except Exception:
        title_font = ImageFont.load_default()
        sub_font = ImageFont.load_default()

    title = '优+心愿罐'
    subtitle = '把每一个优+存进心愿罐'
    tw = draw.textlength(title, font=title_font)
    sw = draw.textlength(subtitle, font=sub_font)
    ty = cy + icon_size // 2 + int(scale * 0.05)
    draw.text(((w - tw) / 2, ty), title, font=title_font, fill=INK)
    draw.text(((w - sw) / 2, ty + title_size * 1.55), subtitle, font=sub_font, fill=SUB)

    out = canvas.convert('RGB').quantize(colors=256, method=Image.MEDIANCUT)
    out.save(os.path.join(OUT, f'{w}x{h}.png'), optimize=True)
    print('wrote', w, h)
