import numpy as np, cv2, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter
OUT='/home/claude/mock/tags/'
# 1) la pièce ICE BOILER, relevée sur la photo
im=cv2.imread('/home/claude/mock/bs/h100.jpg'); im=im[28:360,8:1292]
g=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY).astype(np.float32)
bg=cv2.GaussianBlur(g,(0,0),18)
d=np.clip((bg-g-14)/30,0,1)
d=cv2.morphologyEx((d>.35).astype(np.uint8),cv2.MORPH_OPEN,np.ones((2,2),np.uint8))
n,lab,st,_=cv2.connectedComponentsWithStats(d,8)
keep=np.zeros_like(d)
for i in range(1,n):
    x,y,w,h,ar=st[i]
    if ar>90 and not (h<10 and w>25) and y<int(d.shape[0]*.86): keep[lab==i]=1
keep[:24]=0
a=cv2.GaussianBlur(keep.astype(np.float32),(0,0),.8)
def save(alpha,col,name):
    h,w=alpha.shape; rgba=np.zeros((h,w,4),np.uint8); rgba[...,:3]=col; rgba[...,3]=(np.clip(alpha,0,1)*255).astype(np.uint8)
    Image.fromarray(rgba,'RGBA').save(OUT+name)
save(a,(193,177,255),'iceboiler.png')
# 2) tags à la bombe / au marqueur
F={'sed':'/home/claude/mock/sedgwick-ave-display.ttf','pm':'/home/claude/mock/permanent-marker.ttf','wet':'/home/claude/mock/rubik-wet-paint.ttf'}
rng=random.Random(4)
def tag(text,font,size,col,name,mode='fill',rot=0,drips=6,stroke=3):
    f=ImageFont.truetype(F[font],size)
    W=int(f.getlength(text))+size; H=int(size*1.9)
    m=Image.new('L',(W,H),0); d=ImageDraw.Draw(m)
    if mode=='fill': d.text((size//2,size//3),text,font=f,fill=255)
    else:
        d.text((size//2,size//3),text,font=f,fill=0,stroke_width=stroke,stroke_fill=255)
        inner=Image.new('L',(W,H),0); ImageDraw.Draw(inner).text((size//2,size//3),text,font=f,fill=255)
        m=Image.fromarray(np.clip(np.asarray(m).astype(int)-np.asarray(inner).astype(int),0,255).astype(np.uint8))
    A=np.asarray(m).astype(np.float32)/255
    if drips:
        ys,xs=np.where(A>.6)
        for _ in range(drips):
            i=rng.randrange(len(xs)); x,y=xs[i],ys[i]
            while y+1<H and A[y+1,x]>.5: y+=1
            L=rng.randint(int(size*.2),int(size*.6)); dd=np.zeros_like(A)
            cv2.line(dd,(int(x),int(y)),(int(x),min(H-1,int(y+L))),1,max(2,size//40),cv2.LINE_AA); A=np.maximum(A,dd)
    soft=cv2.GaussianBlur(A,(0,0),max(1,size/60))
    A=np.maximum(A*.92,soft*.6)
    noise=cv2.GaussianBlur(np.random.RandomState(len(text)).rand(*A.shape).astype(np.float32),(0,0),1.5)
    A=A*(.75+.35*noise)
    img=Image.fromarray(np.dstack([np.full(A.shape,c,np.uint8) for c in col]+[(np.clip(A,0,1)*255).astype(np.uint8)]),'RGBA')
    if rot: img=img.rotate(rot,expand=True,resample=Image.BICUBIC)
    img.save(OUT+name)
tag('TND','sed',220,(193,177,255),'t-tnd-big.png','outline',-6,8,4)
tag('tnd6tem','pm',90,(224,70,160),'t-tnd6tem.png','fill',4,5)
tag('tekno never dies','sed',90,(193,177,255),'t-tnd-long.png','outline',-3,6,3)
tag('67','wet',150,(224,70,160),'t-67.png','fill',8,3)
tag('free tekno','pm',70,(193,177,255),'t-free.png','fill',-5,4)
tag('TND','pm',80,(255,255,255),'t-tnd-white.png','fill',-10,3)
tag('sound system','sed',70,(224,70,160),'t-soundsys.png','outline',3,4,2)
tag('no sleep','pm',60,(193,177,255),'t-nosleep.png','fill',6,2)
tag('25·TND','pm',60,(193,177,255),'t-25tnd.png','fill',-8,2)
for f in ['iceboiler.png','t-tnd-big.png','t-tnd6tem.png','t-tnd-long.png','t-67.png','t-free.png','t-tnd-white.png','t-soundsys.png','t-nosleep.png','t-25tnd.png']:
    print(f, Image.open(OUT+f).size)
