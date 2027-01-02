# Seamless pictures for closed surfaces, all made here from numbers (no photo). python surfaces.py OUTDIR
import sys,os,numpy as np
from PIL import Image
out=sys.argv[1]; only=sys.argv[2:]; os.makedirs(out,exist_ok=True); N=1024
def rng(s): return np.random.default_rng(s)
def noise(cells,seed,n=N):                      # smooth, seamless, -1..1; cells = (down, across)
    cy,cx=(cells,cells) if isinstance(cells,int) else cells
    g=rng(seed).uniform(-1,1,(cy,cx)); y=np.arange(n)*cy/n; x=np.arange(n)*cx/n
    y0=y.astype(int); x0=x.astype(int); f=lambda t:t*t*(3-2*t); fy=f(y-y0)[:,None]; fx=f(x-x0)[None,:]
    a=g[y0%cy][:,x0%cx]; b=g[y0%cy][:,(x0+1)%cx]; c=g[(y0+1)%cy][:,x0%cx]; d=g[(y0+1)%cy][:,(x0+1)%cx]
    return (a*(1-fx)+b*fx)*(1-fy)+(c*(1-fx)+d*fx)*fy
def fbm(c,seed,o=5,n=N):
    v=0;k=1;s=0
    for i in range(o):
        cc=(c[0]*2**i,c[1]*2**i) if isinstance(c,tuple) else c*2**i
        if max(cc if isinstance(cc,tuple) else (cc,))>n: break
        v=v+noise(cc,seed+i,n)*k; s+=k; k*=.55
    return v/s
def blur(a,r):
    f=np.fft.fftfreq(a.shape[0])*2*np.pi; g=np.fft.fftfreq(a.shape[1])*2*np.pi
    return np.real(np.fft.ifft2(np.fft.fft2(a)*np.exp(-(f[:,None]**2+g[None,:]**2)*r*r/2)))
def save(name,rgb):
    if only and name not in only: return
    Image.fromarray(np.clip(rgb,0,255).astype(np.uint8)).save(f"{out}/{name}.jpg",quality=90); print(name,[int(x) for x in rgb.mean((0,1))])
def lit(h,k):                                   # light from above left on a height field
    gx=np.roll(h,-1,1)-np.roll(h,1,1); gy=np.roll(h,-1,0)-np.roll(h,1,0)
    return np.clip(1+k*(-gx*.5-gy*.0+gy*-.0)+k*(-(gy))*-.0,.3,1.7)

def slates(name,rows,wide,seed,base,round_,metres):
    """Courses of slate: every course lies on the one below, one lower corner cut round."""
    if only and name not in only: return
    r=rng(seed); rowh=N/rows; pad=int(rowh*3); M=N+2*pad; px=N/metres
    tile=lambda a:np.take(a,np.arange(-pad,N+pad)%N,axis=0)
    grain,fine,streak=tile(fbm((8,64),seed+1)),tile(fbm(64,seed+2,4)),tile(fbm((4,128),seed+3,3)); im=np.zeros((M,N,3)); n=int(round(metres/wide))
    data=[]
    for k in range(rows):
        cuts=np.cumsum(r.uniform(.75,1.3,n)); cuts=cuts/cuts[-1]*N; cuts=np.concatenate([[0],cuts[:-1]])+r.uniform(0,N)
        data.append((cuts,[(r.uniform(-.010,.010)*px,r.normal(1,.075)*(1.13 if r.random()<.07 else 1)*(.86 if r.random()<.08 else 1),r.normal(0,1)*np.array([2.2,1.6,1.2])+r.normal(0,.7,3)) for _ in range(n)]))
    for k in range(rows+2,-4,-1):                # from the lowest course up; the upper ones cover it
        y1=(k+1)*rowh+pad; cuts,own=data[k%rows]
        for i in range(n):
            drop,tone,hue=own[i]; x0=cuts[i]; x1=cuts[(i+1)%n]+(N if i==n-1 else 0); w=x1-x0
            xs=np.arange(int(np.ceil(x0)),int(np.ceil(x1))); u=(xs-x0)/w
            R=round_*w; d=(u-1)*w+R; curve=np.where(d>0,R-np.sqrt(np.maximum(R*R-d*d,0)),0); d2=.28*w-u*w; curve=curve+np.where(d2>0,d2**2/(.28*w)*.28,0)
            low=y1-curve+drop; ys=np.arange(max(0,int(y1-rowh*2.1)),min(M,int(y1+drop)+int(.03*px)+2))
            if len(ys)<2: continue
            dist=low[None,:]-ys[:,None]; on=dist>0; IX=np.ix_(ys,xs%N)
            side=np.minimum(u*w,(1-u)*w)[None,:]; sub=im[IX]
            sub=sub*(1-.52*np.exp(-np.maximum(-dist,0)/(.010*px))*(~on))[...,None]
            g=tone*(1+.10*grain[IX]+.12*fine[IX]+.07*streak[IX])*(1+.18*np.exp(-np.maximum(dist,0)/(.0035*px)))*(1-.36*np.exp(-side/(.0022*px)))*(1-.10*np.clip(dist/rowh,0,1))
            im[IX]=np.where(on[...,None],(np.array(base)+hue)[None,None,:]*g[...,None],sub)
    im=im[pad:pad+N]; moss=np.clip(fbm(6,seed+9)-.25,0,1)[...,None]
    save(name,im*(1-.22*moss)+np.array([104,108,96])*.22*moss)

def bricks(name,nx,ny,base,var,mortar,seed,joint=.10,bond=.5,soft=1.0):
    r=rng(seed); Y,X=np.mgrid[0:N,0:N].astype(float); warp=fbm(24,seed+5,3)*2; y=(Y+warp)/N*ny; row=np.floor(y).astype(int)%ny
    x=(X+warp)/N*nx+(row%2)*bond; col=np.floor(x).astype(int)%nx; fy=y%1; fx=x%1
    asp=(N/nx)/(N/ny); dx=np.minimum(fx,1-fx)*asp; dy=np.minimum(fy,1-fy); d=np.minimum(dx,dy); m=np.clip((d-joint*.5)/(joint*.5*soft),0,1)
    tone=r.normal(1,var,(ny,nx))[row,col]; hue=r.normal(0,1,(ny,nx,1))[row,col]*np.array([4,2.5,1])*(1 if name.startswith('brick') else .55)+r.normal(0,1,(ny,nx,3))[row,col]*1.1; dark=(r.random((ny,nx))<.07)[row,col]
    g=fbm(48,seed+1,4); t=tone*(1+.13*g)*np.where(dark,.72,1)*(1+.10*np.clip(.16-fy,0,.16)/.16-.10*np.clip(fy-.8,0,.2)/.2)
    c=(np.array(base)+hue)*t[...,None]; mo=np.array(mortar)*(1+.10*fbm(64,seed+2,3))[...,None]*(1-.18*np.exp(-fy/.06))[...,None]
    save(name,c*m[...,None]+mo*(1-m[...,None]))

def setts(name,seed,base,arcs=2,size=.1,metres=2.4,joint=.17):
    """Small granite cubes in segmental arcs, as on the market."""
    r=rng(seed); Y,X=np.mgrid[0:N,0:N].astype(float); w=metres/arcs; wob=fbm(20,seed+3,3); wob2=fbm(20,seed+4,3)
    x=X/N*metres+wob*.012; y=Y/N*metres+wob2*.012; strip=np.floor(x/w).astype(int)%arcs; u=x%w-w/2; R=w*.72
    s=R*np.arcsin(np.clip(u/R,-1,1)); v=(y+(R-np.sqrt(np.maximum(R*R-u*u,0))))
    rows=int(round(metres/size)); a=v/size; row=np.floor(a).astype(int)%rows; half=R*np.arcsin(w/2/R); n=int(round(2*half/size)); b=(s+half)/(2*half)*n+(row%2)*.5
    col=np.floor(b).astype(int)%(n+1); fa,fb=a%1,b%1; d=np.minimum(np.minimum(fa,1-fa),np.minimum(fb,1-fb))
    corner=np.hypot(np.maximum(.30-np.minimum(fa,1-fa),0),np.maximum(.30-np.minimum(fb,1-fb),0)); d=np.minimum(d,.30-corner+.0)
    m=np.clip((d-joint*.4)/(joint*.5),0,1); T=r.normal(1,.12,(arcs,rows,n+1))[strip,row,col]; H=r.normal(0,1,(arcs,rows,n+1,1))[strip,row,col]*np.array([2.5,1,-1.5])+r.normal(0,.8,(arcs,rows,n+1,3))[strip,row,col]
    dome=1+.16*np.clip(d/.35,0,1)-.10*(fa-.5)
    c=(np.array(base)+H)*(T*dome*(1+.16*fbm(64,seed+1,4)))[...,None]; j=np.array([86,82,74])*(1+.2*fbm(64,seed+2,3))[...,None]
    save(name,c*m[...,None]+j*(1-m[...,None])*.85)

def rubble(name,seed,cells,base,var,mortar,joint,flat=1.9,metres=3):
    """Quarry stones of very different size in lime mortar, lying flat."""
    r=rng(seed); ny=int(cells*flat); nx=cells; g=[]
    for i in range(ny):
        for j in range(nx): g.append(((i+.5+r.uniform(-.36,.36))/ny*N,(j+.5*(i%2)+r.uniform(-.34,.34))/nx*N))
    P=np.array(g); Y,X=np.mgrid[0:N,0:N].astype(float); w1,w2=fbm(10,seed+7,4)*13,fbm(10,seed+8,4)*13; X=X+w1; Y=Y+w2
    best=np.full((N,N),1e9); two=np.full((N,N),1e9); who=np.zeros((N,N),int)
    for k,(py,px) in enumerate(P):
        dx=np.abs(X-px)%N; dx=np.minimum(dx,N-dx); dy=np.abs(Y-py)%N; dy=np.minimum(dy,N-dy)*flat*.93; d=np.maximum(np.hypot(dx,dy)*.55+np.maximum(dx,dy)*.45,0)
        c=d<best; two=np.where(c,best,np.minimum(two,d)); who=np.where(c,k,who); best=np.where(c,d,best)
    e=(two-best)/2/(N/metres); m=np.clip((e-joint*.35)/(joint*.9),0,1); T=r.normal(1,var,len(P))[who]; kinds=np.array(base); K=kinds[r.integers(0,len(kinds),len(P))][who]
    rough=fbm(32,seed+1,5); layer=fbm((96,12),seed+2,3); h=np.clip(e/.05,0,1); hh=blur(h+rough*.35,1.2); light=np.clip(1+(np.roll(hh,3,0)-np.roll(hh,-3,0))*-.55,.55,1.45)
    c=K*(T*(1+.20*rough+.10*layer)*light)[...,None]; mo=np.array(mortar)*(1+.12*fbm(48,seed+3,4))[...,None]*(.80+.2*np.clip(e/joint,0,1))[...,None]
    save(name,c*m[...,None]+mo*(1-m[...,None]))

slates("slate",15,.19,3,(91,101,116),.62,2.4)
slates("slateWall",16,.15,11,(84,95,112),.50,2.0)
bricks("brick",8,20,(158,82,62),.11,(176,166,150),5,.14)
bricks("brickYellow",8,20,(190,160,112),.09,(170,162,148),6,.14)
bricks("pavers",12,24,(150,140,130),.08,(96,92,84),7,.10)
bricks("slabs",6,6,(168,164,156),.05,(112,108,100),8,.035)
bricks("ashlar",3,6,(176,158,134),.07,(150,140,124),9,.05)
setts("setts",21,(142,138,133))
setts("settsDark",22,(112,110,108),3,.1,2.4)
rubble("rubble",31,6,[(132,124,110),(120,116,108),(144,133,115),(112,109,104),(137,121,102)],.13,(172,162,142),.016)
# clay tiles: pans with a roll, in courses
r=rng(41); Y,X=np.mgrid[0:N,0:N].astype(float); nx,ny=12,8; fx=X/N*nx%1; row=(Y/N*ny).astype(int); col=(X/N*nx).astype(int); fy=Y/N*ny%1
roll=.62+.50*np.sin((fx+.07)*2*np.pi)*.55+.25*np.cos(fx*4*np.pi)*.4; roll=np.where(fx>.965,.34,roll)
T=r.normal(1,.085,(ny,nx))[row,col]; H=r.normal(0,1,(ny,nx,1))[row,col]*np.array([5,3.5,2.5]); t=T*(.62+.62*roll)*(1-.55*np.exp(-fy/.035))*(1+.25*np.exp(-(1-fy)/.03))*(1+.14*fbm(48,42,4)+.10*fbm(6,43,3))
save("tiles",(np.array([144,84,64])+H)*t[...,None])
# plaster: nearly white, the kit gives the colour
p=1+.030*fbm(5,51,4)+.035*fbm(96,55,3)-.05*np.clip(fbm((3,24),57,3)-.15,0,1); save("plaster",np.array([238,236,231])*p[...,None])
p=1+.10*fbm(128,61,3)+.06*fbm(6,62,4); sp=(rng(63).random((N,N))>.985); save("asphalt",np.array([92,93,95])*(p+blur(sp.astype(float),.7)*.9)[...,None])
# gravel: small rounded stones in fine sand. cells: stones across; every one has its own tone and a lit upper edge
def pebbles(cells,seed,fill,strong):
    r=rng(seed); g=r.uniform(.12,.88,(cells,cells,2)); tone=r.normal(1,strong,(cells,cells)); warm=r.normal(0,1,(cells,cells)); big=r.uniform(.45,1,(cells,cells))*(r.random((cells,cells))<fill)
    Y,X=np.mgrid[0:N,0:N]*cells/N; best=np.full((N,N),9.); T=np.ones((N,N)); W=np.zeros((N,N)); D=np.zeros((N,N))
    for j in (-1,0,1):
        for i in (-1,0,1):
            cy=Y.astype(int)+j; cx=X.astype(int)+i; q=(cy%cells,cx%cells); dy=Y-cy-g[q][...,0]; dx=X-cx-g[q][...,1]; d=np.hypot(dx,dy*1.15)/np.maximum(big[q]*.62,1e-3); m=d<best
            best=np.where(m,d,best); T=np.where(m,tone[q],T); W=np.where(m,warm[q],W); D=np.where(m,(-dx-dy)*1.1,D)
    inside=np.clip((1-best)*4,0,1); return inside,T*(1+.34*D*np.clip(1.2-best*.3,0,1)),W,np.clip(1-abs(best-1.06)*5,0,1)
sand=(1+.13*fbm(64,71,4)+.12*fbm(7,72,4)+.10*fbm(256,73,2))[...,None]*np.array([150,139,120])
for cells,seed,fill,strong in ((150,74,.75,.10),(96,75,.42,.13),(58,76,.16,.14)):
    i,t,w,edge=pebbles(cells,seed,fill,strong); sand=sand*(1-.34*edge[...,None]*(1-i[...,None])); sand=sand*(1-i[...,None])+i[...,None]*(np.array([163,153,137])+w[...,None]*np.array([5,0,-6]))*t[...,None]
save("gravel",sand)
a=fbm(128,81,3); b=fbm(10,82,5); blades=fbm((40,200),83,3)+fbm((200,40),84,3); g=np.array([92,108,52])[None,None]*(1+.20*a+.16*b+.22*blades)[...,None]; dry=np.clip(fbm(14,85,4)-.1,0,1)[...,None]; save("lawn",g*(1-dry*.5)+np.array([134,126,72])*dry*.5)
w=fbm((36,9),91,4); w2=fbm((60,16),92,3); s=np.clip(w*w2*2.2,0,1); save("river",np.array([70,84,70])[None,None]*(1+.22*w)[...,None]+np.array([120,138,150])*(s**1.5)[...,None]*.55)
# earth: crumbs of two sizes, darker in the gaps
p=1+.16*fbm(48,95,4)+.10*fbm(7,96,4)+.12*fbm(170,97,2); i,t,w,edge=pebbles(150,98,.5,.06); p=p*(1-.18*edge*(1-i))*(1-i+i*t); save("earth",np.array([108,88,65])*p[...,None])
# Upright bands run their picture across instead of up: the same pictures turned for them.
for n in ("slateWall","slate","tiles","brick","brickYellow","rubble","ashlar"):
    if (not only or n in only): Image.open(f"{out}/{n}.jpg").rotate(90).save(f"{out}/{n}Side.jpg",quality=90)
