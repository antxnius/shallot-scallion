"""Surfaces laid like in Herborn, every single stone taken from the scans. python stones.py setts|settsDark|slate|slateWall|plain"""
import os
import sys,numpy as np
from PIL import Image
sys.path.insert(0,(os.environ["HERBORN_ARBEIT"]+"/hb")); from scan import S,load,save
f32=np.float32
def blur(a,r):
    fy=np.fft.fftfreq(a.shape[0])*2*np.pi; fx=np.fft.rfftfreq(a.shape[1])*2*np.pi; k=np.exp(-(fy[:,None]**2+fx[None]**2)*r*r/2)
    if a.ndim==3: return np.stack([blur(a[...,i],r) for i in range(a.shape[2])],-1)
    return np.fft.irfft2(np.fft.rfft2(a)*k,s=a.shape).astype(f32)
def noise(n,cells,seed,o=4):
    out=np.zeros((n,n),f32); s=0;k=1.
    for i in range(o):
        c=cells*2**i; g=np.random.default_rng(seed+i).normal(0,1,(c,c)).astype(f32); g=np.pad(g,3,mode="wrap"); m=n*(c+6)//c
        a=np.asarray(Image.fromarray(g).resize((m,m),Image.BICUBIC)); p=n*3//c; out+=a[p:p+n,p:p+n]*k; s+=k*k; k*=.55
    return out/np.sqrt(s)
def label(m):                                        # connected places of a small mask, wrapping round
    h,w=m.shape; L=np.zeros((h,w),int); n=0
    for y,x in zip(*np.nonzero(m)):
        if L[y,x]: continue
        n+=1; L[y,x]=n; st=[(y,x)]
        while st:
            a,b=st.pop()
            for c,d in ((a+1,b),(a-1,b),(a,b+1),(a,b-1)):
                c%=h; d%=w
                if m[c,d] and not L[c,d]: L[c,d]=n; st.append((c,d))
    return L,n
def cobbles(name,t,metres,lo,hi):
    """Cut all whole stones out of a scan: colour, relief, roughness, soft mask, size in metres."""
    C,N,R,A=(load(name,k) for k in ("Diffuse","nor_gl","Rough","AO")); a=blur(A[...,0],5); s=blur(np.abs(C-blur(C,24)).mean(-1),3)
    flat=blur((N[...,2]>.93).astype(f32),5); m=(a>t)&(flat>.62); q=4; small=m[::q,::q]; L,n=label(small); out=[]; ppm=2048/metres
    for i in range(1,n+1):
        ys,xs=np.nonzero(L==i); w,h=(np.ptp(xs)+1)*q,(np.ptp(ys)+1)*q
        if not(lo*ppm<w<hi*ppm and lo*ppm<h<hi*ppm) or len(ys)*q*q<.62*w*h or ys.min()<6 or xs.min()<6 or ys.max()>2048//q-7 or xs.max()>2048//q-7: continue
        p=14; y0,x0=ys.min()*q-p,xs.min()*q-p; sl=np.s_[y0:y0+h+2*p,x0:x0+w+2*p]
        mk=np.zeros((h+2*p,w+2*p),f32); mm=(L==i)[max(0,y0//q):(y0+h+2*p)//q+1,max(0,x0//q):(x0+w+2*p)//q+1]
        mk=np.asarray(Image.fromarray(mm.astype(np.uint8)*255).resize((mm.shape[1]*q,mm.shape[0]*q),Image.BILINEAR),f32)/255; mk=mk[y0-y0//q*q:,x0-x0//q*q:][:h+2*p,:w+2*p]
        g=blur(np.pad(mk,20),5)[20:-20,20:-20]; mk=np.clip((g-.22)*3.2,0,1)
        if mk.shape!=C[sl].shape[:2]: continue
        out.append((C[sl],N[sl],R[sl][...,0],mk,w/ppm,h/ppm))
    print(name,len(out),"stones",np.mean([o[4] for o in out]).round(3),np.mean([o[5] for o in out]).round(3)); return out
def put(img,at,size,angle,rows):
    """Lay a cut stone down: at (x,y) pixels, size (w,h) pixels of the whole crop, turned by angle."""
    W=img[0].shape[1]; c,n,r,m=rows; h,w=m.shape; R=int(np.ceil(np.hypot(*size)/2))+1; x0,y0=int(round(at[0])),int(round(at[1]))
    Y,X=np.mgrid[-R:R+1,-R:R+1].astype(f32); X=X-(at[0]-x0); Y=Y-(at[1]-y0); ca,sa=np.cos(angle),np.sin(angle); u=(X*ca+Y*sa)/size[0]*w+w/2; v=(-X*sa+Y*ca)/size[1]*h+h/2
    ok=(u>=0)&(v>=0)&(u<w-1.01)&(v<h-1.01); u=np.clip(u,0,w-1.01); v=np.clip(v,0,h-1.01); ui=u.astype(int); vi=v.astype(int); fu=(u-ui); fv=(v-vi)
    def smp(a):
        e=(lambda q:q[...,None]) if a.ndim==3 else (lambda q:q)
        return (a[vi,ui]*e(1-fu)+a[vi,ui+1]*e(fu))*e(1-fv)+(a[vi+1,ui]*e(1-fu)+a[vi+1,ui+1]*e(fu))*e(fv)
    mk=smp(m)*ok; IX=np.ix_((np.arange(-R,R+1)+y0)%W,(np.arange(-R,R+1)+x0)%W); N=smp(n)*2-1; nx,ny=N[...,0],-N[...,1]   # down is +y here
    N=np.stack([nx*ca-ny*sa,-(nx*sa+ny*ca),N[...,2]],-1)*.5+.5
    for dst,src in ((img[0],smp(c)),(img[1],N),(img[2],smp(r)),(img[3],1.)):
        k=mk[...,None] if dst.ndim==3 else mk; dst[IX]=dst[IX]*(1-k)+src*k
def tone(c,target,contrast=1,colour=1):
    l=c.mean(-1,keepdims=True); m=c.mean((0,1)); return np.clip(np.array(target,f32)*(1+(l/l.mean()-1)*contrast)+((c-l)-(m-m.mean()))*colour,0,1)
def setts(name,seed,tint,moss,stone=.098,W=3072):
    r=np.random.default_rng(seed); M=6.0; ppm=W/M
    st=cobbles("cobblestone_square",.90,1.0*1.0,.07,.30)
    sand=load("coast_sand_01","Diffuse"); sand=np.tile(np.asarray(Image.fromarray((sand*255).astype(np.uint8)).resize((1024,1024),Image.LANCZOS),f32)/255,(W//1024,W//1024,1)); sn=load("coast_sand_01","nor_gl"); sn=np.tile(np.asarray(Image.fromarray((sn*255).astype(np.uint8)).resize((1024,1024)),f32)/255,(W//1024,W//1024,1))
    C=tone(sand,(.315,.295,.262),1.5,.6); mo=np.clip(noise(W,10,seed+3)*.7+noise(W,90,seed+4,3)*.5-.35+moss,0,1)[...,None]; C=C*(1-mo)+C*np.array([.62,.78,.36])*mo
    img=[C.astype(f32),sn.copy(),np.full((W,W),.96,f32),np.zeros((W,W),f32)]
    P=1.5; Rk=1.36; rows=int(round(M/stone)); s=M/rows; cell=[]
    for a in range(int(M/P)):                        # arcs side by side, each row one bow
        for k in range(rows):
            half=np.arcsin(P/2/Rk); n=int(round(2*half*Rk/(stone*1.02))); cuts=np.cumsum(r.uniform(.84,1.18,n)); cuts=np.concatenate([[0],cuts])/cuts[-1]*2*half-half
            for i in range(n):
                t=(cuts[i]+cuts[i+1])/2; w=(cuts[i+1]-cuts[i])*Rk; x=(a+.5)*P+Rk*np.sin(t); y=k*s-Rk*(np.cos(t)-1)*-1*-1; cell.append((x,y,t,w,s*np.cos(t)))
    r.shuffle(cell); print(len(cell),"stones laid"); light=[c[0].mean() for c in st]
    for x,y,t,w,h in cell:
        c,n,ro,m,sw,sh=st[r.integers(len(st))]
        if r.random()<.5: c,n,ro,m=c[:,::-1],n[:,::-1]*np.array([-1,1,1],f32)+np.array([1,0,0],f32),ro[:,::-1],m[:,::-1]
        k=r.normal(1,.10); hue=1+r.normal(0,.007,3); grey=c.mean(-1,keepdims=True); c2=np.clip((grey*.72+c*.28)/grey.mean()*np.array(tint)*(grey.mean()/.45)**.45*k*hue,0,1)
        sx=(c.shape[1]/(c.shape[1]-28)); sy=(c.shape[0]/(c.shape[0]-28)); put(img,((x+r.normal(0,.002))*ppm,(y+r.normal(0,.0025))*ppm),(w*ppm*.97*sx,h*ppm*.965*sy),t+r.normal(0,.035),(c2.astype(f32),n,ro,m))
    C,N,R,K=img; worn=noise(W,3,seed+7,3); C=C*(1+.085*worn+.05*noise(W,14,seed+8))[...,None]; joint=blur(K,5); ao=np.clip(.42+.60*joint*.9+.12*K,0,1)
    C=C*(1-.35*(1-np.clip(blur(K,2)*1.0+.0,0,1))[...,None]); rough=np.clip(np.where(K>.5,R*.86-.05+.05*worn,.96),.3,1)
    N=np.clip((N-.5)*np.array([1.15,1.15,1],f32),-.5,.5)+.5; save(name,C,N,rough.astype(f32),ao,side=False,size=W)
def slates(name,metres,wide,show,seed,base,rounded,var=.10,size=2048):
    """Courses from the lowest up, each covering the one below; the height of every slate gives the relief."""
    r=np.random.default_rng(seed); W=size; ppm=W/metres; D,A,Rg=load("roof_slates_03","Diffuse"),load("roof_slates_03","AO")[...,0],load("roof_slates_03","Rough")[...,0]
    lines=A[300:1990].mean(1); d=blur(np.tile(lines[:,None],(1,8)),2)[:,0]; ys=[i+300 for i in range(6,len(d)-6) if d[i]==d[max(0,i-26):i+27].min()]; tiles=[]
    for a,b in zip(ys,ys[1:]):
        if not 50<b-a<90: continue
        col=blur(np.tile(A[a+14:b-8].mean(0)[None],(8,1)),1.5)[0]; xs=[i for i in range(20,2028) if col[i]==col[max(0,i-34):i+35].min() and col[i]<np.median(col)-.10]
        for p,q in zip(xs,xs[1:]):
            if 70<q-p<150: tiles.append((D[a+7:b-7,p+6:q-5],Rg[a+7:b-7,p+6:q-5]))
    print(name,len(ys),"rows",len(tiles),"slates in the scan"); mean=np.mean([t[0].mean((0,1)) for t in tiles],0)
    rows=int(round(metres/show)); rh=W/rows; n=int(round(metres/wide)); pad=int(rh*4); WW=W+2*pad; C=np.zeros((WW,W,3),f32); H=np.zeros((WW,W),f32); R=np.full((WW,W),.6,f32); E=np.zeros((WW,W),f32); back=lambda q:np.take(q,np.arange(-pad,W+pad)%W,axis=0)
    jag=back(noise(W,160,seed+5,3)); fineN=back(noise(W,300,seed+6,3))
    data=[np.cumsum(r.uniform(.80,1.25,n)) for _ in range(rows)]; data=[np.concatenate([[0],c[:-1]])/c[-1]*W+(r.uniform(0,W) if rounded else (k%2)*W/n*.5+r.normal(0,4)) for k,c in enumerate(data)]
    own=[[(r.normal(0,.004)*ppm,r.normal(1,var)*(1.18 if r.random()<.06 else 1),r.normal(0,.006,3),r.integers(len(tiles)),r.uniform(.0035,.0075),r.normal(0,.0016),r.normal(0,.010)) for _ in range(n)] for _ in range(rows)]
    for k in range(rows+3,-4,-1):
        low=(k+1)*rh; cuts=data[k%rows]; lift=(rows-k)*0
        for i in range(n):
            dy,tn,hue,pick,th,tx,slant=own[k%rows][i]; x0=cuts[i]; w=(cuts[(i+1)%n]-x0)%W; xs=np.arange(int(np.ceil(x0)),int(np.ceil(x0+w))); 
            if len(xs)<4: continue
            u=(xs-x0)/w; top=max(-pad,int(low-rh*1.9)); ys_=np.arange(top,min(W+pad,int(low+.02*ppm))); IX=np.ix_(ys_+pad,xs%W)
            if rounded: bow=rounded*w*(np.where(u>.45,1-np.sqrt(np.clip(1-np.clip((u-.45)/.55,0,1)**2.4,0,1)),0)+.35*np.clip((.22-u)/.22,0,1)**2)
            else: bow=np.zeros_like(u)
            edge=low+dy-bow+slant*w*(u-.5)+jag[IX]*.0022*ppm; gap=np.minimum(u,1-u)*w-np.abs(jag[IX])*.0011*ppm-.0009*ppm; on=(ys_[:,None]<edge)&(gap>0)
            c,ro=tiles[pick]; h0,w0=ro.shape; zx=w/w0; zy=rh*1.25/h0; z=max(zx,zy); sx=np.clip(((xs-x0)/z).astype(int),0,w0-1); sy=(((edge-ys_[:,None])/z)%(2*h0-2)).astype(int); sy=np.where(sy>=h0,2*h0-2-sy,sy); sy=np.clip(h0-1-sy,0,h0-1)
            px=c[sy,sx[None].repeat(len(ys_),0)]; col=(px/mean.mean())*np.array(base)*tn*(1+hue)*(1+.05*fineN[IX][...,None]); dist=np.maximum(edge-ys_[:,None],0)/ppm
            chip=np.exp(-dist/.0028)+.6*np.exp(-np.maximum(gap,0)/ppm/.0022); col=col*(1+.26*np.clip(chip,0,1)[...,None]); ht=th*np.clip(1-dist/(rh/ppm)*.85,-.6,1)+tx*(u-.5)[None]+.00035*fineN[IX]-.0016*np.clip(chip,0,1)
            under=H[IX]; C[IX]=np.where(on[...,None],col,C[IX]); R[IX]=np.where(on,np.clip(.50+(ro[sy,sx[None].repeat(len(ys_),0)]-Rg.mean())*.9+(tn-1)*.3,.3,.9),R[IX]); H[IX]=np.where(on,ht,under-(.004 if 0 else 0)); E[IX]=np.where(on,1,E[IX]*.0+E[IX])
    mid=np.s_[pad:pad+W]; C,H,R=C[mid],H[mid],R[mid]; mm=1/ppm; gx=(np.roll(H,-1,1)-np.roll(H,1,1))/(2*mm); gy=(np.roll(H,-1,0)-np.roll(H,1,0))/(2*mm); gx=np.clip(gx,-1.6,1.6); gy=np.clip(gy,-1.6,1.6); z=1/np.sqrt(1+gx**2+gy**2); N=np.stack([-gx*z,gy*z,z],-1)*.5+.5
    sh=np.clip((blur(H,.006*ppm)-H)*120,0,.75)+np.clip((blur(H,.0022*ppm)-H)*130,0,.5); ao=np.clip(1-sh,.15,1); C=C*(1-.55*np.clip(sh,0,1))[...,None]
    dirt=noise(W,4,seed+9); lich=np.clip(noise(W,26,seed+12,4)-1.35,0,1)[...,None]; C=C*(1+.06*dirt)[...,None]; C=C*(1-.35*lich)+np.array([.44,.45,.38])*.35*lich
    save(name,C,N.astype(f32),R.astype(f32),ao.astype(f32),size=size)
def plain(name,src,target,contrast,colour,metres=None,folder=None,rough=None,k=1,flat=0,side=True,crop=None):
    c,n,r,a=(load(src,q,folder) for q in ("Diffuse","nor_gl","Rough","AO")) if folder!="photos" else (load(src,"Diffuse",folder),load(src,"nor_gl",folder),load(src,"Rough",folder),np.ones((2048,2048,3),f32))
    if flat: c=np.clip(c-blur(c,flat)+c.mean((0,1)),0,1)
    r=r[...,0]; r=r if rough is None else np.clip(rough+(r-r.mean()),.2,1); n=np.clip((n-.5)*np.array([k,k,1]),-.5,.5)+.5
    save(name,tone(c,target,contrast,colour),n,r.astype(f32),a[...,0],side=side)
if __name__=="__main__":
    for what in sys.argv[1:]:
        if what=="setts": setts("setts",5,(.47,.465,.45),.05)
        if what=="settsDark": setts("settsDark",11,(.36,.36,.355),.30,.112)
        if what=="slateWall": slates("slateWall",3.0,.20,.145,21,(.285,.303,.332),.30)
        if what=="slate": slates("slate",4.0,.25,.17,31,(.262,.273,.292),.20,.12)
        if what=="plain":
            plain("plaster","painted_plaster_wall",(.87,.857,.825),1.1,.25,flat=160,k=1.5,rough=.9); plain("rubble","castle_wall_slates",(.47,.445,.40),1.0,.8)
            plain("brick","brick_wall_02",(.51,.315,.25),.85,.75); plain("tiles","clay_roof_tiles_02",(.52,.30,.215),.9,.45); plain("asphalt","asphalt_02",(.30,.30,.302),1,.5,folder="photos",side=False)
