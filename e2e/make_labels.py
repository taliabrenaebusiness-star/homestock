from PIL import Image, ImageDraw, ImageFont, ImageFilter
import glob, os, random, json
random.seed(4); os.makedirs('e2e/out/labels',exist_ok=True)
fs=glob.glob('/usr/share/fonts/**/*.ttf',recursive=True); pick=lambda k:next((f for f in fs if k in f),fs[0])
mono,sans,bold=pick('Mono'),pick('Sans-Regular'),pick('Sans-Bold')
T=[('USE BY 03/09/2027','2027-03-09'),('BEST BY JAN 31 2027','2027-01-31'),('EXP 2027-06-12','2027-06-12'),('BB 14 APR 2027','2027-04-14')]
out=[]
for i,(t,d) in enumerate(T):
    for name,bg,fg,font,size,rot,blur,noise,wrap in [('plain',235,30,sans,52,0,.6,0,0),('sparse',200,50,mono,46,1.5,1,0,1),('dark',35,225,bold,50,-2,.8,0,0),('lowcontrast',170,105,mono,50,2,1,6,1),('small',225,40,sans,26,1,.6,4,0)]:
        im=Image.new('L',(1280,720),bg); dr=ImageDraw.Draw(im); f=ImageFont.truetype(font,size); a,_,b=t.partition(' ')
        lines=([t] if not wrap else [t.rsplit(' ',3)[0] if t.count(' ')>2 else a, t[len(t.rsplit(' ',3)[0]) if t.count(' ')>2 else len(a):].strip()])
        for j,l in enumerate(lines): dr.text((380,310+j*size*1.35),l,fill=fg,font=f)
        im=im.rotate(rot,fillcolor=bg,resample=Image.BICUBIC).filter(ImageFilter.GaussianBlur(blur))
        if noise: im=Image.blend(im,Image.effect_noise((1280,720),60),noise/60)
        fn=f'{name}-{i}.jpg'; im.save(f'e2e/out/labels/{fn}',quality=88); out.append([fn,d])
json.dump(out,open('e2e/out/labels/list.json','w'))
