# Trim each render to its object (+ shadow), pad to 16:10 with even margins, save WebP with alpha.
import sys, os
from PIL import Image
out = sys.argv[1]
for f in sorted(os.listdir('out')):
    if not f.endswith('.png'): continue
    im = Image.open('out/' + f).convert('RGBA')
    a = im.getchannel('A').point(lambda v: 255 if v > 10 else 0)
    x0, y0, x1, y1 = a.getbbox()
    obj = im.crop((x0, y0, x1, y1))
    W, H = 800, 500
    s = min(W * 0.84 / obj.width, H * 0.84 / obj.height)
    obj = obj.resize((round(obj.width * s), round(obj.height * s)), Image.LANCZOS)
    can = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    can.paste(obj, ((W - obj.width) // 2, (H - obj.height) // 2), obj)
    can.save(f'{out}/{f[:-4]}.webp', 'WEBP', quality=82, method=6)
    if out != 'prev': pass
print('done')
