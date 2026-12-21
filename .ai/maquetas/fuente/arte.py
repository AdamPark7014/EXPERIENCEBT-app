from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np
F=lambda t:ImageFont.truetype('C:/Windows/Fonts/ariblk.ttf',t)
def g(n,c1,c2,tx,w=1280,h=720,sub=None,ray=True):
    y,x=np.mgrid[0:h,0:w]; t=((x/w+y/h)/2)[...,None]; a=np.array(c1)*(1-t)+np.array(c2)*t
    if ray: an=np.arctan2(y-h*.6,x-w/2); a=a*(1+.16*np.sign(np.sin(an*18)))[...,None]
    i=Image.fromarray(np.clip(a,0,255).astype('uint8')); d=ImageDraw.Draw(i); s=170
    L=tx.split('\n')
    while max(d.textlength(l,font=F(s)) for l in L)>w*.88: s-=4
    H=len(L)*s*1.05; y0=(h-H)/2-(30 if sub else 0)
    for k,l in enumerate(L):
        tw=d.textlength(l,font=F(s)); d.text(((w-tw)/2+5,y0+k*s*1.05+7),l,font=F(s),fill=(0,0,0)); d.text(((w-tw)/2,y0+k*s*1.05),l,font=F(s),fill='white')
    if sub: tw=d.textlength(sub,font=F(54)); d.text(((w-tw)/2,y0+H+34),sub,font=F(54),fill=(255,226,120))
    i.save('arte/'+n)
g('rock.png',(40,8,70),(225,20,90),'NOCHE\nDE ROCK')
g('festival.png',(255,120,60),(150,40,190),'FESTIVAL\n2027')
g('payasos.png',(255,170,30),(240,50,90),'CHISPITAS',sub='SHOW DE PAYASOS')
g('marcador.png',(8,18,46),(20,60,150),'78 : 74',sub='4.º CUARTO  02:41',ray=False)
g('concierto.png',(20,20,90),(190,30,200),'EN VIVO')
g('box.png',(20,20,26),(190,20,30),'ROUND 7',ray=False)
g('estadio.png',(6,40,30),(20,130,80),'2 - 1',ray=False,sub='MIN. 67')
g('gala.png',(40,24,60),(150,60,110),'GALA 2027',ray=False)
