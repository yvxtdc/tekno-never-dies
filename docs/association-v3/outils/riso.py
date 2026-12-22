import numpy as np, sys
from PIL import Image, ImageFilter, ImageOps
def screen(cov, period, angle):
    h,w=cov.shape
    y,x=np.mgrid[0:h,0:w].astype(np.float32)
    a=np.deg2rad(angle); u=(x*np.cos(a)+y*np.sin(a))*2*np.pi/period; v=(-x*np.sin(a)+y*np.cos(a))*2*np.pi/period
    t=0.5+0.25*(np.cos(u)+np.cos(v))  # 0..1
    return (cov> t).astype(np.float32)
def riso(src,dst,width,paper=(236,230,246),ink1=(66,38,182),ink2=(236,72,160),period=5.0,off=(3,2),contrast=1.25):
    im=Image.open(src).convert('L')
    s=width/im.width; im=im.resize((width,round(im.height*s)),Image.LANCZOS)
    im=ImageOps.autocontrast(im,cutoff=1)
    L=np.asarray(im,np.float32)/255.
    L=np.clip((L-.5)*contrast+.5,0,1)
    d=1-L  # darkness
    c1=np.clip((d-0.15)/0.75,0,1)**1.1            # violet: shadows/midtones
    c2=np.clip(1-np.abs(d-0.45)/0.45,0,1)*0.85     # pink: midtones
    m1=screen(c1,period,15); m2=screen(c2,period*1.1,75)
    m2=np.roll(m2,off,axis=(0,1))
    out=np.ones(L.shape+(3,),np.float32)*np.array(paper,np.float32)/255.
    for m,ink,op in ((m2,ink2,.9),(m1,ink1,.92)):
        col=np.array(ink,np.float32)/255.
        out=out*(1-m[...,None]*op)+out*col*(m[...,None]*op)  # multiply
    # grain
    rng=np.random.default_rng(1); out*= (1-rng.random(L.shape)[...,None]*0.06)
    Image.fromarray((np.clip(out,0,1)*255).astype(np.uint8)).save(dst,quality=86)
riso('img/g.jpg','img/groupe-riso.jpg',1400,period=5.2)
riso('img/soiree1.jpg','img/soiree1-riso.jpg',1000,period=4.6)
riso('img/soiree2.jpg','img/soiree2-riso.jpg',800,period=4.4)
