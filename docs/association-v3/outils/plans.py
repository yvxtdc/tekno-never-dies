import math
C=math.cos(math.radians(30)); S=math.sin(math.radians(30))
def iso(x,y,z,k,ox,oy): return (ox+(x-y)*C*k, oy+(x+y)*S*k - z*k)
def f(p): return '%.1f %.1f'%p
def truss(a,b,k,ox,oy,w=.18,n=None):
    A=iso(*a,k,ox,oy); B=iso(*b,k,ox,oy)
    dx,dy=B[0]-A[0],B[1]-A[1]; L=math.hypot(dx,dy) or 1
    nx,ny=-dy/L*w*k/2,dx/L*w*k/2
    p1=(A[0]+nx,A[1]+ny); p2=(B[0]+nx,B[1]+ny); q1=(A[0]-nx,A[1]-ny); q2=(B[0]-nx,B[1]-ny)
    d='M%sL%sM%sL%s'%(f(p1),f(p2),f(q1),f(q2))
    n=n or max(2,int(L/(w*k*1.1)))
    z=[]
    for i in range(n+1):
        t=i/n; P=(p1[0]+dx*t,p1[1]+dy*t) if i%2==0 else (q1[0]+dx*t,q1[1]+dy*t); z.append(f(P))
    return d+'M'+'L'.join(z)
def line(pts,k,ox,oy): return 'M'+'L'.join(f(iso(*p,k,ox,oy)) for p in pts)
def ellipse_iso(cx,cy,z,r,k,ox,oy,n=48):
    return 'M'+'L'.join(f(iso(cx+r*math.cos(t),cy+r*math.sin(t),z,k,ox,oy)) for t in [2*math.pi*i/n for i in range(n+1)])
def box(x0,y0,z0,dx,dy,dz,k,ox,oy):
    P=lambda x,y,z: (x0+x*dx,y0+y*dy,z0+z*dz)
    e=[((0,0,0),(1,0,0)),((1,0,0),(1,1,0)),((0,1,0),(1,1,0)),((0,0,0),(0,1,0)),((0,0,1),(1,0,1)),((1,0,1),(1,1,1)),((0,1,1),(1,1,1)),((0,0,1),(0,1,1)),((0,0,0),(0,0,1)),((1,0,0),(1,0,1)),((1,1,0),(1,1,1)),((0,1,0),(0,1,1))]
    return ''.join(line([P(*a),P(*b)],k,ox,oy) for a,b in e)
def dim(a,b,k,ox,oy,txt,off=(0,0)):
    A=iso(*a,k,ox,oy); B=iso(*b,k,ox,oy)
    mx,my=(A[0]+B[0])/2+off[0],(A[1]+B[1])/2+off[1]
    d='M%sL%s'%(f(A),f(B))
    for P,Q in ((A,B),(B,A)):
        dx,dy=Q[0]-P[0],Q[1]-P[1]; L=math.hypot(dx,dy); ux,uy=dx/L,dy/L
        d+='M%sL%sL%s'%(f((P[0]+ux*9-uy*4,P[1]+uy*9+ux*4)),f(P),f((P[0]+ux*9+uy*4,P[1]+uy*9-ux*4)))
    return d,(mx,my,txt)
def svg(paths,texts,W,H,title,sub):
    o=['<path d="%s"/>'%p for p in paths]
    o.append('<path d="M2 2H%dV%dH2Z" stroke-dasharray="3 5" opacity=".7"/>'%(W-2,H-2))
    o.append('<path d="M%d %dH%dM%d %dV%d"/>'%(W-232,H-50,W-2,W-232,H-50,H-2))
    t=['<text x="%.0f" y="%.0f">%s</text>'%(x,y,s) for x,y,s in texts]
    t.append('<text x="%d" y="%d" font-size="13" font-family="Archivo Black,sans-serif">%s</text>'%(W-220,H-30,title))
    t.append('<text x="%d" y="%d">%s</text>'%(W-220,H-12,sub))
    return o,t
def plan_anneau(W=470,H=430):
    k=42; ox,oy=W/2,150
    P=[]; T=[]
    w,h=5.4,3.6
    for x,y in [(0,0),(w,0),(w,w),(0,w)]: P.append(truss((x,y,0),(x,y,h),k,ox,oy))
    for a,b in [((0,0),(w,0)),((w,0),(w,w)),((w,w),(0,w)),((0,w),(0,0))]: P.append(truss((*a,h),(*b,h),k,ox,oy))
    c=w/2; r=1.5; z=2.6
    P.append(ellipse_iso(c,c,z,r,k,ox,oy)); P.append(ellipse_iso(c,c,z-.18,r,k,ox,oy))
    for t in range(4):
        a=math.pi/4+t*math.pi/2; P.append(line([(c+r*math.cos(a),c+r*math.sin(a),z),(c+r*math.cos(a)*1.6,c+r*math.sin(a)*1.6,h)],k,ox,oy))
    P.append(ellipse_iso(c,c,0,.8,k,ox,oy)); P.append(ellipse_iso(c,c,1.1,.8,k,ox,oy))
    for t in (0,math.pi): P.append(line([(c+.8*math.cos(t+.8),c+.8*math.sin(t+.8),0),(c+.8*math.cos(t+.8),c+.8*math.sin(t+.8),1.1)],k,ox,oy))
    d,tx=dim((0,w+.9,0),(w,w+.9,0),k,ox,oy,'5,40 m',(6,14)); P.append(d); T.append(tx)
    d,tx=dim((w+.7,0,0),(w+.7,0,h),k,ox,oy,'3,60 m',(8,0)); P.append(d); T.append(tx)
    T.append((iso(c,c,z,k,ox,oy)[0]+70,iso(c,c,z,k,ox,oy)[1]-20,'anneau Ø 3 m'))
    return svg(P,T,W,H,'STRUCTURE ANNEAU','TND6TEM · iso · éch. 1:50')
def plan_portique(W=540,H=480):
    k=28; ox,oy=150,170
    P=[];T=[]
    L=11; h=4.2
    for x in (0,L): P.append(truss((x,0,0),(x,0,h),k,ox,oy)); P.append(line([(x-.5,-.5,0),(x+.5,-.5,0),(x+.5,.5,0),(x-.5,.5,0),(x-.5,-.5,0)],k,ox,oy))
    P.append(truss((0,0,h),(L,0,h),k,ox,oy))
    for i in range(1,6):
        x=L*i/6; A=iso(x,0,h-.25,k,ox,oy); P.append('M%sL%sL%sZ'%(f(A),f((A[0]-6,A[1]+14)),f((A[0]+6,A[1]+14))))
    for x0 in (-2.4,L+.8):
        P.append(box(x0,1.2,0,1.6,1.2,1.1,k,ox,oy)); P.append(box(x0,1.2,1.1,1.6,1.2,1.1,k,ox,oy)); P.append(box(x0+.3,1.4,2.2,1.0,.9,1.3,k,ox,oy))
    d,tx=dim((0,-1.4,h),(L,-1.4,h),k,ox,oy,'11,00 m',(0,-10)); P.append(d); T.append(tx)
    T.append((iso(-2.4,1.2,3.5,k,ox,oy)[0]-10,iso(-2.4,1.2,3.5,k,ox,oy)[1]-10,'stack L'))
    return svg(P,T,W,H,'PORTIQUE + STACKS','TND6TEM · iso · éch. 1:100')
def plan_salle(W=420,H=280):
    P=['M20 20H400V230H20Z','M20 20H400V230H20Z']
    T=[]
    P.append('M150 20V40H270V20')  # scène
    T.append((180,34,'SCÈNE'))
    P.append('M40 30h40v34h-40zM340 30h40v34h-40z'); T.append((44,80,'stack L')); T.append((338,80,'stack R'))
    P.append('M190 110m-28 0a28 28 0 1 0 56 0a28 28 0 1 0 -56 0M190 110m-12 0a12 12 0 1 0 24 0a12 12 0 1 0 -24 0'); T.append((150,160,'booth / anneau'))
    P.append('M300 180h80v40h-80z'); T.append((320,203,'BAR'))
    P.append('M20 200h0M30 230v-14h34v14'); T.append((30,250,'entrée'))
    P.append('M400 120h-12v-30h12'); T.append((340,108,'sortie'))
    P.append('M80 140l18 0M80 132v16M98 132v16'); T.append((60,128,'FOH'))
    return svg(P,T,W,H,'PLAN DE SALLE','ICE BOILER · Munchhausen')
def emit(fn,ox,oy,scale=1,rot=0,op=.5):
    o,t=fn()
    return '<g transform="translate(%d %d) rotate(%s) scale(%s)" opacity="%s" stroke="#c1b1ff" stroke-width="1">%s<g fill="#c1b1ff" stroke="none" font-family="Montserrat,sans-serif" font-size="11" font-weight="600" letter-spacing="1">%s</g></g>'%(ox,oy,rot,scale,op,''.join(o),''.join(t))
if __name__=='__main__':
    import sys
    open('/home/claude/v4/plans-desk.svg','w').write('<!-- plans 3D des structures, au mur -->\n'+emit(plan_anneau,900,3190,1,-1.5,.5)+'\n'+emit(plan_portique,640,4742,.52,-1,.5)+'\n'+emit(plan_salle,100,4470,1,1.5,.45)+'\n')
    open('/home/claude/v4/plans-mob.svg','w').write(emit(plan_anneau,20,3440,.72,-1.5,.45)+'\n'+emit(plan_salle,10,5280,.8,1.5,.4)+'\n')
    # aperçu
    o=emit(plan_anneau,10,10)+emit(plan_portique,500,10)+emit(plan_salle,500,300)
    open('/tmp/plans.svg','w').write('<svg xmlns="http://www.w3.org/2000/svg" width="1240" height="600" fill="none" style="background:#0b0622"><rect width="1240" height="600" fill="#0b0622"/>'+o+'</svg>')
