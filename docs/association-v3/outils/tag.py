import numpy as np, cv2
from PIL import Image
im=np.asarray(Image.open('badge-white.png').convert('RGBA')).astype(np.float32)
S=1120
im=cv2.resize(im,(S,S),interpolation=cv2.INTER_CUBIC)
lum=im[...,:3]@[.3,.59,.11]; a=im[...,3]
m=((lum<120)&(a>200)).astype(np.float32)
m=cv2.GaussianBlur(m,(0,0),1.2); m=np.clip((m-.35)*3,0,1)
m=cv2.dilate(m,np.ones((3,3),np.uint8))
rng=np.random.RandomState(7)
# bords bombés : flou + bruit
soft=cv2.GaussianBlur(m,(0,0),3.5)
noise=rng.rand(S,S).astype(np.float32)
spray=np.clip(soft*1.6-.15,0,1)*(.7+.3*cv2.GaussianBlur(noise,(0,0),1))
core=np.maximum(m*.95,spray)
# overspray : points fins autour
halo=cv2.GaussianBlur(m,(0,0),14)
dots=(noise>.93).astype(np.float32)*np.clip(halo*3,0,1)*.6
grain=cv2.GaussianBlur(rng.rand(S,S).astype(np.float32),(0,0),2.2)
core=core*(.62+.5*grain)
alpha=np.clip(core+dots+np.clip(halo*.5,0,.14),0,1)
# coulures
ys,xs=np.where(m>.8)
for _ in range(34):
    i=rng.randint(len(xs)); x,y=xs[i],ys[i]
    # prendre le bas du trait
    while y+1<S and m[y+1,x]>.5: y+=1
    L=rng.randint(30,140); w=rng.choice([3,4,5])
    d=np.zeros((S,S),np.float32); cv2.line(d,(x,y),(x+rng.randint(-2,3),min(S-1,y+L)),1,w,cv2.LINE_AA)
    cv2.circle(d,(x,min(S-1,y+L)),w,1,-1,cv2.LINE_AA)
    alpha=np.maximum(alpha,cv2.GaussianBlur(d,(0,0),.8)*.9)
def out(col,hi,name):
    rgb=np.zeros((S,S,3),np.float32)+np.array(col,np.float32)
    rgb=rgb+(np.array(hi,np.float32)-rgb)*np.clip(m*cv2.GaussianBlur(noise,(0,0),2)*.6,0,1)[...,None]
    o=np.dstack([rgb,alpha*255]).clip(0,255).astype(np.uint8)
    Image.fromarray(o,'RGBA').save(name)
out((224,70,160),(255,150,215),'logo-tag-v2.png')
out((193,177,255),(240,232,255),'logo-tag-lav-v2.png')
Image.open('logo-tag-v2.png').resize((560,560)).save('/tmp/lt.png')
