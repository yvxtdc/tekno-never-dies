import numpy as np, cv2, sys, random
from PIL import Image, ImageDraw, ImageFont
W,H=480,620
AF='/usr/share/fonts/truetype/google-fonts/ofl/archivoblack/ArchivoBlack-Regular.ttf'
MF='/usr/share/fonts/truetype/google-fonts/ofl/montserrat/Montserrat[wght].ttf'
def mfont(sz,w=800):
    f=ImageFont.truetype(MF,sz)
    try: f.set_variation_by_axes([w])
    except Exception: pass
    return f
def cover(im,w,h,fy=.35):
    iw,ih=im.size; s=max(w/iw,h/ih); im=im.resize((round(iw*s),round(ih*s)),Image.LANCZOS)
    x=(im.width-w)//2; y=int((im.height-h)*fy); return im.crop((x,y,x+w,y+h))
def grade(im,strength=.2):
    a=np.asarray(im).astype(np.float32)/255
    l=a@[.3,.59,.11]; lo_,hi_=np.percentile(l,1.5),np.percentile(l,99)
    a=np.clip((a-lo_)/max(hi_-lo_,.2),0,1)**(0.85 if l.mean()<.3 else 1)
    g=a@[.3,.59,.11]
    a=a*.82+g[...,None]*.18            # léger désaturé
    a=(a-.5)*1.08+.5                    # contraste
    a=a*.9+np.array([20,12,48])/255*.1*(1-g[...,None])*3  # ombres froides
    lo=np.array([22,12,58])/255; hi=np.array([246,236,255])/255
    duo=lo+(hi-lo)*g[...,None]
    a=a*(1-strength)+duo*strength
    a=np.clip(a,0,1)*.94
    return Image.fromarray((a*255).astype(np.uint8))
def layout(im,kind,rng):
    d=ImageDraw.Draw(im,'RGBA')
    if kind==0:
        d.rectangle([0,H-118,W,H],fill=(14,8,40,150))
        d.text((24,H-104),'TND6TEM',font=ImageFont.truetype(AF,58),fill=(250,246,255,235))
        d.text((27,H-34),'TEKNO NEVER DIES  ·  SOUND SYSTEM',font=mfont(15),fill=(222,92,196,255))
    elif kind==1:
        d.rectangle([0,0,W,46],fill=(224,70,160,235))
        d.text((18,11),'TEKNO NEVER DIES',font=mfont(20),fill=(22,11,61,255))
        d.text((W-150,14),'LAUTERBOURG',font=mfont(14,700),fill=(22,11,61,255))
        f=ImageFont.truetype(AF,84)
        d.text((22,H-112),'TND',font=f,fill=(255,255,255,225))
        d.text((214,H-62),'6TEM',font=ImageFont.truetype(AF,40),fill=(255,255,255,225))
    else:
        d.rectangle([0,H-92,W,H],fill=(236,230,245,255))
        d.text((22,H-78),'TND6TEM',font=ImageFont.truetype(AF,42),fill=(42,22,128,255))
        d.text((24,H-28),'COLLECTIF TEKNO  ·  NORD ALSACE',font=mfont(13),fill=(216,49,143,255))
        d.rectangle([W-70,H-78,W-22,H-30],outline=(42,22,128,255),width=3)
        d.text((W-61,H-68),'67',font=ImageFont.truetype(AF,24),fill=(42,22,128,255))
    return im
def age(im,rng,seed):
    a=np.asarray(im).astype(np.float32)/255
    h=np.zeros((H,W),np.float32)
    # plis
    for _ in range(rng.randint(5,9)):
        x0,y0=rng.uniform(-50,W+50),rng.uniform(-50,H+50); ang=rng.uniform(0,np.pi)
        L=rng.uniform(150,500); x1,y1=x0+np.cos(ang)*L,y0+np.sin(ang)*L
        m=np.zeros((H,W),np.float32); cv2.line(m,(int(x0),int(y0)),(int(x1),int(y1)),1,rng.choice([2,3,4]),cv2.LINE_AA)
        h+=cv2.GaussianBlur(m,(0,0),rng.uniform(4,8))*rng.uniform(4,8)
    # bulles de colle
    for _ in range(rng.randint(6,12)):
        m=np.zeros((H,W),np.float32)
        cv2.ellipse(m,(rng.randint(0,W),rng.randint(0,H)),(rng.randint(8,40),rng.randint(6,26)),rng.uniform(0,180),0,360,1,-1)
        h+=cv2.GaussianBlur(m,(0,0),rng.uniform(5,10))*rng.uniform(.8,1.6)
    n=cv2.resize(np.random.RandomState(seed).rand(H//40+2,W//40+2).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC)
    h+=n*1.2
    gx=cv2.Sobel(h,cv2.CV_32F,1,0,ksize=5)/30; gy=cv2.Sobel(h,cv2.CV_32F,0,1,ksize=5)/30
    shade=np.clip(-(gx*.7+gy*.7),-1,1)
    a=a*(1+shade[...,None]*.35)
    spec=np.clip(shade-.35,0,1)*.5
    # reflet glacé en diagonale
    yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
    band=np.exp(-((xx*.8+yy*.6-rng.uniform(250,500))/rng.uniform(60,110))**2)
    gloss=np.clip(spec*.6+band*.13+band*spec,0,1)
    a=a+(1-a)*gloss[...,None]*.55
    # bords imbibés de colle, coins sombres
    edge=np.minimum(np.minimum(xx,W-1-xx),np.minimum(yy,H-1-yy))
    a*=(0.78+0.22*np.clip(edge/26,0,1))[...,None]
    # traînées de colle (pinceau vertical)
    for _ in range(rng.randint(3,6)):
        m=np.zeros((H,W),np.float32); x=rng.randint(0,W)
        cv2.line(m,(x,rng.randint(-50,H//2)),(x+rng.randint(-30,30),rng.randint(H//2,H+50)),1,rng.randint(10,30),cv2.LINE_AA)
        m=cv2.GaussianBlur(m,(0,0),6)*rng.uniform(.05,.12)
        a=a+(1-a)*m[...,None]
    # grain
    a+=np.random.RandomState(seed+1).normal(0,.025,(H,W,1))
    a=np.clip(a,0,1)
    # coins déchirés
    alpha=Image.new('L',(W,H),255); d=ImageDraw.Draw(alpha)
    corners=rng.sample([0,1,2,3],rng.choice([1,1,2]))
    for c in corners:
        s=rng.randint(30,70); pts=[]
        cx,cy=[(0,0),(W,0),(W,H),(0,H)][c]; sx=1 if cx==0 else -1; sy=1 if cy==0 else -1
        pts=[(cx,cy),(cx+sx*s,cy)]
        for t in np.linspace(0,1,9)[1:-1]:
            pts.append((cx+sx*s*(1-t)+rng.uniform(-5,5),cy+sy*s*t+rng.uniform(-5,5)))
        pts.append((cx,cy+sy*s)); d.polygon(pts,fill=0)
    # petits accrocs sur les bords
    for _ in range(6):
        side=rng.randint(0,3); p=rng.randint(20,W-20 if side%2==0 else H-20)
        r=rng.randint(3,9)
        x,y={0:(p,0),1:(W,p),2:(p,H),3:(0,p)}[side] if side in (0,2) else {1:(W,p),3:(0,p)}[side]
        d.ellipse([x-r,y-r,x+r,y+r],fill=0)
    out=Image.fromarray((a*255).astype(np.uint8)).convert('RGBA'); out.putalpha(alpha)
    return out
if __name__=='__main__':
    src,dst,kind,seed=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4])
    rng=random.Random(seed)
    im=cover(Image.open(src).convert('RGB'),W,H,.3)
    im=grade(im); im=layout(im,kind,rng); im=age(im,rng,seed)
    im.save(dst,'WEBP',quality=84)
