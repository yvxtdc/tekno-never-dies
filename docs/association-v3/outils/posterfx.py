# Génère les calques réutilisables des affiches du crew (rendu en CSS, pour n'importe quel nouveau membre)
import numpy as np, cv2, random, sys
from PIL import Image, ImageDraw
W,H=480,620
def fx(seed,out_fx,out_mask):
    rng=random.Random(seed); R=np.random.RandomState(seed)
    h=np.zeros((H,W),np.float32)
    for _ in range(rng.randint(5,9)):
        x0,y0=rng.uniform(-50,W+50),rng.uniform(-50,H+50); a=rng.uniform(0,np.pi); L=rng.uniform(150,500)
        m=np.zeros((H,W),np.float32); cv2.line(m,(int(x0),int(y0)),(int(x0+np.cos(a)*L),int(y0+np.sin(a)*L)),1,rng.choice([2,3,4]),cv2.LINE_AA)
        h+=cv2.GaussianBlur(m,(0,0),rng.uniform(4,8))*rng.uniform(4,8)
    for _ in range(rng.randint(6,12)):
        m=np.zeros((H,W),np.float32); cv2.ellipse(m,(rng.randint(0,W),rng.randint(0,H)),(rng.randint(8,40),rng.randint(6,26)),rng.uniform(0,180),0,360,1,-1)
        h+=cv2.GaussianBlur(m,(0,0),rng.uniform(5,10))*rng.uniform(.8,1.6)
    h+=cv2.resize(R.rand(H//40+2,W//40+2).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC)*1.2
    gx=cv2.Sobel(h,cv2.CV_32F,1,0,ksize=5)/30; gy=cv2.Sobel(h,cv2.CV_32F,0,1,ksize=5)/30
    sh=np.clip(-(gx*.7+gy*.7),-1,1)
    yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
    band=np.exp(-((xx*.8+yy*.6-rng.uniform(250,500))/rng.uniform(60,110))**2)
    light=np.clip(np.clip(sh-.15,0,1)*.6+band*.13,0,1)
    dark=np.clip(-sh,0,1)*.38
    edge=np.minimum(np.minimum(xx,W-1-xx),np.minimum(yy,H-1-yy)); dark=np.maximum(dark,(1-np.clip(edge/26,0,1))*.22)
    grain=R.normal(0,.03,(H,W)).astype(np.float32)
    a=np.clip(light+dark+np.abs(grain),0,1)
    col=np.where((light>dark)[...,None],np.array([255,255,255],np.float32),np.array([10,4,30],np.float32))
    Image.fromarray(np.dstack([col,a*255]).astype(np.uint8),'RGBA').save(out_fx)
    alpha=Image.new('L',(W,H),255); d=ImageDraw.Draw(alpha)
    for c in rng.sample([0,1,2,3],rng.choice([1,2])):
        s=rng.randint(30,70); cx,cy=[(0,0),(W,0),(W,H),(0,H)][c]; sx=1 if cx==0 else -1; sy=1 if cy==0 else -1
        pts=[(cx,cy),(cx+sx*s,cy)]+[(cx+sx*s*(1-t)+rng.uniform(-5,5),cy+sy*s*t+rng.uniform(-5,5)) for t in np.linspace(0,1,9)[1:-1]]+[(cx,cy+sy*s)]
        d.polygon(pts,fill=0)
    alpha.save(out_mask)
if __name__=='__main__':
    for i in (1,2,3): fx(i*11, sys.argv[1]+'/affiche-fx-%d.png'%i, sys.argv[1]+'/affiche-masque-%d.png'%i)
