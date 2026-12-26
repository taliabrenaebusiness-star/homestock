# Draws the app icons (a leaf in a pantry-jar tile). Run once: python3 scripts/icons.py
from PIL import Image, ImageDraw
import math, os
def art(n, pad=0.0):
    S = n * 4; im = Image.new('RGB', (S, S), '#4C7258'); d = ImageDraw.Draw(im)
    for y in range(S):
        t = y / S; d.line([(0, y), (S, y)], fill=(int(104 - 34*t), int(145 - 38*t), int(114 - 34*t)))
    k = 1 - pad; c = S / 2; u = lambda v: c + (v - .5) * S * k
    w = '#FAF7F1'
    # house outline holding a leaf
    d.polygon([(u(.5), u(.17)), (u(.86), u(.47)), (u(.79), u(.55)), (u(.5), u(.31)), (u(.21), u(.55)), (u(.14), u(.47))], fill=w)
    d.rounded_rectangle([u(.25), u(.5), u(.75), u(.83)], S*.05*k, fill=w)
    d.polygon([(u(.25), u(.56)), (u(.5), u(.36)), (u(.75), u(.56))], fill=w)
    pts = []
    for i in range(61):
        t = i/60; pts.append((.38 + .25*t - .115*math.sin(math.pi*t)*.72, .745 - .25*t - .115*math.sin(math.pi*t)*.72))
    for i in range(61):
        t = 1 - i/60; pts.append((.38 + .25*t + .115*math.sin(math.pi*t)*.72, .745 - .25*t + .115*math.sin(math.pi*t)*.72))
    d.polygon([(u(x), u(y)) for x, y in pts], fill='#4C7258')
    d.line([(u(.36), u(.765)), (u(.57), u(.555))], fill=w, width=int(S*.014*k))
    return im.resize((n, n), Image.LANCZOS)
os.makedirs('public/icons', exist_ok=True)
art(192).save('public/icons/icon-192.png'); art(512).save('public/icons/icon-512.png'); art(180).save('public/icons/apple-touch-icon.png'); art(512, .2).save('public/icons/maskable-512.png')
