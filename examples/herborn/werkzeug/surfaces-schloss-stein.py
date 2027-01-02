# Second step after surfaces-schloss.py: one smooth pale stone in castleStone caught the light and showed every repeat.
# It gets the tone and the roughness of its neighbours; the roughness is levelled out a little over the whole picture.  python surfaces-schloss-stein.py
import os
import numpy as np, os, shutil
from PIL import Image
D=(os.environ["HERBORN_ARBEIT"]+"/hb/prog/models/surfaces/"); O=(os.environ["HERBORN_ARBEIT"]+"/hb/schloss-tmp/")
for f in ("castleStone","castleStone_r"):
    if not os.path.exists(O+f+"-vor-gang.jpg"): shutil.copyfile(D+f+".jpg",O+f+"-vor-gang.jpg")
def blur(x,r):
    n=x.shape[0]; f=np.fft.fftfreq(n)*2*np.pi; return np.real(np.fft.ifft2(np.fft.fft2(x)*np.exp(-(f[:,None]**2+f[None,:]**2)*r*r/2)))
def mask(n,stones):
    m=np.zeros((n,n)); 
    for a,b,c,d in stones: m[int(c*n):int(d*n),int(a*n):int(b*n)]=1
    return np.clip(blur(m,n*.006),0,1)
S=[(.126,.236,.432,.543)]; S2=[(.757,.885,.405,.497)]
a=np.asarray(Image.open(O+"castleStone-vor-gang.jpg").convert("RGB")).astype(float); m=mask(1024,S)[...,None]; w=mask(1024,S2)[...,None]; all_=a.mean((0,1))
def dull(a,m,k): q=(a*m).sum((0,1))/m.sum(); print(q.round(),all_.round()); return a*(1-m)+m*((a-q)*1.25+q*(1-k)+all_*.9*k)
a=dull(a,m,1); a=dull(a,w,.8); Image.fromarray(np.clip(a,0,255).astype(np.uint8)).save(D+"castleStone.jpg",quality=92)
r=np.asarray(Image.open(O+"castleStone_r-vor-gang.jpg").convert("RGB")).astype(float); g=r[...,1]; print("roughness",g.mean(),np.percentile(g,[1,10,50,90]))
g=g-(blur(g,44)-g.mean())*.8; M=mask(2048,S); q=(g*M).sum()/M.sum(); g=g+M*(g.mean()-q); g=np.maximum(g,g.mean()*.62); r[...,1]=g
Image.fromarray(np.clip(r,0,255).astype(np.uint8)).save(D+"castleStone_r.jpg",quality=92)
# the turned copies, as surfaces-schloss.py makes them
b=np.asarray(Image.open(D+"rubble.jpg").resize((256,256))).astype(float); c=np.asarray(Image.open(D+"rubbleSide.jpg").resize((256,256))).astype(float)
op=min((Image.ROTATE_90,Image.ROTATE_270,Image.TRANSPOSE,Image.TRANSVERSE),key=lambda o:np.abs(np.asarray(Image.fromarray(b.astype(np.uint8)).transpose(o)).astype(float)-c).mean())
for s in ("","_r"): Image.open(D+"castleStone"+s+".jpg").transpose(op).save(D+"castleStoneSide"+s+".jpg",quality=92)
