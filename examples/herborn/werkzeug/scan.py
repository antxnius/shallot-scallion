"""Scanned surfaces -> pictures for the pack: NAME.jpg (colour), NAME_n.jpg (relief), NAME_r.jpg (R = shade in joints, G = roughness). Also turned for strips."""
import os
import sys,numpy as np
from PIL import Image
S=(os.environ["HERBORN_ARBEIT"]+""); OUT=S+"/hb/prog/models/surfaces/"
import functools
@functools.lru_cache(None)
def load(n,k,folder=None):
    for f in ([folder] if folder else ["photos2","photos"]):
        try: return np.asarray(Image.open(f"{S}/{f}/{n}_{k}.jpg").convert("RGB").resize((2048,2048),Image.LANCZOS),np.float32)/255
        except FileNotFoundError: pass
def save(name,c,n,r,ao,side=True,size=2048):
    z=np.zeros_like(r); orm=np.stack([ao,r,z],-1)
    def put(nm,a,q): Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)).resize((size,size*a.shape[0]//a.shape[1]),Image.LANCZOS).save(OUT+nm+".jpg",quality=q,subsampling=0)
    put(name,c,90); put(name+"_n",n,92); put(name+"_r",orm,88)
    if side:
        R=lambda a:np.rot90(a).copy(); m=R(n); m=np.stack([1-m[...,1],m[...,0],m[...,2]],-1)
        put(name+"Side",R(c),90); put(name+"Side_n",m,92); put(name+"Side_r",R(orm),88)
    print(name,[round(float(x)*255) for x in c.mean((0,1))],"rough",round(float(r.mean()),2))
if __name__=="__main__":
    sheet=np.asarray(Image.open(S+"/hb/prog/models/sheet.png").convert("RGB"),np.float32)/255
    rel=np.asarray(Image.open(S+"/pack/relief.png").convert("RGB"),np.float32)/255
    sys.path.insert(0,S+"/pack/blender/toolkit"); import layout as L
    rough=np.full(sheet.shape[:2],.85,np.float32); lum=sheet@np.array([.3,.59,.11],np.float32)
    for n,v in dict(wood=.82,fresh=.8,dark=.8,paint=.52,glass=.06,iron=.45,stone=.9,plaster=.93,concrete=.9,clay=.85).items():
        y,h=L.STRIPS[n]; a=lum[y:y+h]; rough[y-4:y+h+4]=v
        if n!="glass": rough[y:y+h]=np.clip(v-(a-a.mean())*.5,.2,1)
    y,h=L.STRIPS["glass"]; rng=np.random.default_rng(4)
    w=sum(np.asarray(Image.fromarray(rng.normal(0,1,(ny,nx)).astype(np.float32)).resize((2048,h),Image.BICUBIC))*k for nx,ny,k in ((40,2,.5),(110,3,.35)))
    gx=(np.roll(w,-1,1)-np.roll(w,1,1))*1.6; gy=np.gradient(w,axis=0)*1.2; rel[y:y+h]=np.stack([.5+np.clip(gx,-.05,.05),.5+np.clip(gy,-.05,.05),np.full_like(gx,1)],-1)
    orm=np.stack([np.ones_like(rough),rough,np.zeros_like(rough)],-1)
    Image.fromarray((rel*255+.5).astype(np.uint8)).save(OUT+"sheet_n.jpg",quality=95,subsampling=0); Image.fromarray((orm*255+.5).astype(np.uint8)).save(OUT+"sheet_r.jpg",quality=92,subsampling=0)
