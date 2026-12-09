"""Gera o app instalável de uma loja: ícones PNG + manifesto.
Uso: python3 tools/manifest.py <slug> "<Nome da loja>" <INICIAIS> <cor1> <cor2>
"""
import json, sys, os
from PIL import Image, ImageDraw, ImageFont
slug, name, ini, c1, c2 = sys.argv[1:6]
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'm')
os.makedirs(root, exist_ok=True)
hexrgb = lambda h: tuple(int(h.lstrip('#')[i:i+2], 16) for i in (0, 2, 4))
a, b = hexrgb(c1), hexrgb(c2)
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
for size in (192, 512):
    im = Image.new('RGB', (size, size))
    px = im.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * size - 2)
            px[x, y] = tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT, int(size * (0.42 if len(ini) <= 2 else 0.32)))
    w, h = d.textbbox((0, 0), ini, font=f)[2:]
    box = d.textbbox((0, 0), ini, font=f)
    d.text(((size - (box[2] - box[0])) / 2 - box[0], (size - (box[3] - box[1])) / 2 - box[1]), ini, font=f, fill='white')
    im.save(os.path.join(root, f'{slug}-{size}.png'), optimize=True)
man = {"name": name, "short_name": name[:12], "start_url": f"../loja.html?s={slug}&app=1", "scope": "../", "id": f"gaturamo-{slug}",
       "display": "standalone", "background_color": "#fbf8f4", "theme_color": c1, "lang": "pt-BR",
       "icons": [{"src": f"{slug}-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any maskable"},
                 {"src": f"{slug}-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable"}]}
json.dump(man, open(os.path.join(root, f'{slug}.webmanifest'), 'w'), ensure_ascii=False, indent=1)
print('ok', slug)
