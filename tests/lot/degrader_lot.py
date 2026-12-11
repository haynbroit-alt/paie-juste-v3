import glob, random, zipfile, os
from PIL import Image, ImageFilter, ImageEnhance, ImageDraw
rnd = random.Random(7)
z = zipfile.ZipFile("fichiers/photos-decembre-2025.zip", "w", zipfile.ZIP_DEFLATED)
for f in sorted(glob.glob("out/photo-*.png")):
    im = Image.open(f).convert("RGB"); w, h = im.size; px, py = int(w * .06), int(h * .05)
    bg = Image.new("RGB", (w + 2 * px, h + 2 * py), (118, 98, 80)); bg.paste(im, (px, py))
    bg = bg.rotate(rnd.uniform(-2, 2), resample=Image.BICUBIC, fillcolor=(118, 98, 80))
    grad = Image.new("L", bg.size); d = ImageDraw.Draw(grad)
    for x in range(bg.size[0]): d.line([(x, 0), (x, bg.size[1])], fill=int(255 - 60 * x / bg.size[0]))
    bg = Image.composite(bg, ImageEnhance.Brightness(bg).enhance(.75), grad).filter(ImageFilter.GaussianBlur(rnd.uniform(.5, .9)))
    bg = Image.blend(bg, Image.effect_noise(bg.size, 18).convert("RGB"), .05)
    out = f.replace(".png", ".jpg"); bg.save(out, quality=70); z.write(out, os.path.basename(out))
z.close(); print("zip", os.path.getsize("fichiers/photos-decembre-2025.zip"))
