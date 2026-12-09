"""Simule une photo de téléphone : fond de table, légère rotation, flou, bruit, éclairage inégal, JPEG. Met à jour les zones (marges)."""
import json, random
from PIL import Image, ImageFilter, ImageEnhance, ImageDraw
v = json.load(open("verite.json")); rnd = random.Random(42)
for o in v:
    im = Image.open(f'{o["id"]}-net.png').convert("RGB")
    w, h = im.size; px, py = int(w * .06), int(h * .05)
    bg = Image.new("RGB", (w + 2 * px, h + 2 * py), (118, 98, 80)); bg.paste(im, (px, py))
    ang = rnd.uniform(-2.5, 2.5)
    bg = bg.rotate(ang, resample=Image.BICUBIC, fillcolor=(118, 98, 80))
    grad = Image.new("L", bg.size); d = ImageDraw.Draw(grad)
    for x in range(bg.size[0]): d.line([(x, 0), (x, bg.size[1])], fill=int(255 - 70 * x / bg.size[0]))
    bg = Image.composite(bg, ImageEnhance.Brightness(bg).enhance(.7), grad)
    bg = bg.filter(ImageFilter.GaussianBlur(rnd.uniform(.6, 1.2)))
    noise = Image.effect_noise(bg.size, 18).convert("RGB"); bg = Image.blend(bg, noise, .06)
    bg = bg.resize((int(bg.size[0] * .8), int(bg.size[1] * .8)))
    bg.save(f'{o["id"]}-photo.jpg', quality=62)
    W2, H2 = w + 2 * px, h + 2 * py
    o["zones_photo"] = {k: [round((a[0] / 1000 * w + px) / W2 * 1000), round((a[1] / 1000 * h + py) / H2 * 1000), round((a[2] / 1000 * w + px) / W2 * 1000), round((a[3] / 1000 * h + py) / H2 * 1000)] for k, a in o["zones"].items()}
    o["rotation"] = round(ang, 2)
json.dump(v, open("verite.json", "w"), ensure_ascii=False, indent=1); print("photos", len(v))
