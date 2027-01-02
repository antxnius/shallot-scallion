# The warm stone of a castle, made from the rubble picture already here: no single stone stands out, so it does not show its repeat.  python surfaces-schloss.py
import os
import numpy as np, shutil
from PIL import Image
D=(os.environ["HERBORN_ARBEIT"]+"/hb/prog/models/surfaces/")
a=np.asarray(Image.open(D+"rubble.jpg").convert("RGB").resize((1024,1024),Image.LANCZOS)).astype(float)
def blur(x,r):
    f=np.fft.fftfreq(1024)*2*np.pi; return np.real(np.fft.ifft2(np.fft.fft2(x)*np.exp(-(f[:,None]**2+f[None,:]**2)*r*r/2)))
L=a@[.3,.59,.11]; flat=L-(blur(L,26)-L.mean())*.9; flat=(flat-flat.mean())/flat.std()
hue=a-L[...,None]; hue=np.stack([hue[...,i]-blur(hue[...,i],30)*.85 for i in range(3)],-1)
rng=np.random.default_rng(5)
def noise(c,s):
    g=np.random.default_rng(s).uniform(-1,1,(c,c)); z=np.kron(g,np.ones((1024//c,1024//c))); return blur(z,1024/c*.45)
tone=np.array([186,164,132])*(1+.155*np.clip(flat,-2.3,1.9))[...,None]*(1+.10*noise(8,1)+.08*noise(16,2))[...,None]
out=tone+hue*.45+noise(16,3)[...,None]*np.array([7,0,-7])
Image.fromarray(np.clip(out,0,255).astype(np.uint8)).save(D+"castleStone.jpg",quality=90); print(out.mean((0,1)))
# The relief stays that of the rubble; both pictures also turned for upright strips, as the others are.
for s in ("_n","_r"):
    for t in ("","Side"): shutil.copyfile(D+"rubble"+t+s+".jpg",D+"castleStone"+t+s+".jpg")
b=Image.open(D+"rubble.jpg").resize((256,256)); c=Image.open(D+"rubbleSide.jpg").resize((256,256)); q=np.asarray(c).astype(float)
best=min(((np.abs(np.asarray(f(b)).astype(float)-q).mean(),n) for n,f in {"r90":lambda i:i.transpose(Image.ROTATE_90),"r270":lambda i:i.transpose(Image.ROTATE_270),"tr":lambda i:i.transpose(Image.TRANSPOSE),"tv":lambda i:i.transpose(Image.TRANSVERSE)}.items())); print("turned:",best)
op={"r90":Image.ROTATE_90,"r270":Image.ROTATE_270,"tr":Image.TRANSPOSE,"tv":Image.TRANSVERSE}[best[1]]
Image.open(D+"castleStone.jpg").transpose(op).save(D+"castleStoneSide.jpg",quality=90)
