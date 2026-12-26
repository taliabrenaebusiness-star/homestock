# Builds fake camera feeds: package barcodes shown one after another, and a printed date.
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import subprocess, os, glob
os.makedirs('e2e/out', exist_ok=True)
L='0001101 0011001 0010011 0111101 0100011 0110001 0101111 0111011 0110111 0001011'.split()
G=[''.join('1' if c=='0' else '0' for c in x)[::-1] for x in L]; R=[''.join('1' if c=='0' else '0' for c in x) for x in L]
P='LLLLLL LLGLGG LLGGLG LLGGGL LGLLGG LGGLLG LGGGLL LGLGLG LGLGGL LGGLGL'.split()
def ean(code):
    bits='101'+''.join((L if p=='L' else G)[int(d)] for d,p in zip(code[1:7],P[int(code[0])]))+'01010'+''.join(R[int(d)] for d in code[7:])+'101'
    im=Image.new('L',(1280,720),120); d=ImageDraw.Draw(im); d.rounded_rectangle([300,150,980,570],30,fill=235)
    for i,b in enumerate(bits):
        if b=='1': d.rectangle([450+i*4,230,453+i*4,490],fill=25)
    return im.rotate(4,fillcolor=120,resample=Image.BICUBIC).filter(ImageFilter.GaussianBlur(1))
font=[f for f in glob.glob('/usr/share/fonts/**/*.ttf',recursive=True) if 'Mono' in f and 'Bold' in f and 'Obl' not in f] or glob.glob('/usr/share/fonts/**/*.ttf',recursive=True)
def label(lines):
    im=Image.new('L',(1280,720),200); d=ImageDraw.Draw(im); f=ImageFont.truetype(font[0],46)
    for i,t in enumerate(lines): d.text((430,300+i*62),t,fill=50,font=f)
    return im.rotate(1.5,fillcolor=200).filter(ImageFilter.GaussianBlur(1))
def video(name,parts,fps=10):
    p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','gray','-s','1280x720','-r',str(fps),'-i','-','-pix_fmt','yuvj420p','-q:v','3',f'e2e/out/{name}.mjpeg'],stdin=subprocess.PIPE)
    for im,s in parts:
        b=im.tobytes()
        for _ in range(int(s*fps)): p.stdin.write(b)
    p.stdin.close(); p.wait()
blank=Image.new('L',(1280,720),120)
# 13-digit, then a US 12-digit code (leading zero), then an unlisted one
video('codes',[(ean('3017620422003'),2.5),(blank,2.2),(ean('0036000291452'),2.5),(blank,2.2),(ean('4006381333931'),2.5),(blank,2.2)])
video('date',[(label(['BEST IF USED BY','MAR 05 2027']),4)])
ean('3017620422003').convert('RGB').save('e2e/out/code.jpg'); label(['USE BY','03/09/2027']).convert('RGB').save('e2e/out/date.jpg')
