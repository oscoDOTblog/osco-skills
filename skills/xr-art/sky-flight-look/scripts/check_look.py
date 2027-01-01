#!/usr/bin/env python3
"""check_look.py <picture or folder> ... [--scene day|above|storm|night|meadow|forest|city]

Measures stills against the look. Needs Pillow and numpy. Numbers point at problems, the eye decides.
  detail   mean difference of neighbouring points at 640x360 (the film: sea and sky 5 to 9, land and city 12 to 25; only the
           inside of a cloud goes below 4)
  empty    share of 20x20 tiles in the lower half with nothing in them (the film: under .35, but inside a cloud)
  black    share of points darker than 6/255: shade must keep a colour
  white    share of points above 250/255 in all channels: only the sun and its rim may clip
  grey     share of dark points without colour (day, above, night, meadow, forest, city)
  accent   share of warm saturated points: the figure must be found at a glance
  palette  distance of the picture's main colours to the scene card, with --scene (Lab, lower is closer)"""
import sys,os
import numpy as np
from PIL import Image
CARD={'day':'#1a72bd #3fa0da #a5cfe4 #fbf9f5 #b4c5dc #0c3a5c #1e4366 #466185',
 'above':'#2b3384 #616fc0 #8f90d0 #fbf6f8 #bca7ba #d8c4ca #39487f #1d2f68',
 'storm':'#303445 #46495d #5f6179 #8d93a6 #121a26 #222836 #3c4758 #637081',
 'night':'#141638 #2b325e #404373 #6a5f9c #9490ae #1d1f2e #594947 #0d1230',
 'meadow':'#2b9df0 #a6d6f4 #fbfaf7 #c0d3f2 #223a11 #41652a #556926 #ada04c #7aa63a #a8c56a #c7ad87 #dd7fa6 #c4452f',
 'forest':'#063892 #1659bb #176bd2 #62b2ec #cadef8 #0c3c89 #1e59a1 #ba5ceb',
 'city':'#2b325e #404373 #9490ae #1d1f2e #594947 #bca086 #3f3843 #0f1426'}
def lab(a):
    a=a/255.;a=np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
    x=a@np.array([[.4124,.2126,.0193],[.3576,.7152,.1192],[.1805,.0722,.9505]])/np.array([.9505,1.,1.089])
    f=np.where(x>.008856,np.cbrt(x),7.787*x+16/116);return np.stack([116*f[...,1]-16,500*(f[...,0]-f[...,1]),200*(f[...,1]-f[...,2])],-1)
def measure(im,scene=None):
    a=np.asarray(im.convert('RGB').resize((640,360),Image.LANCZOS)).astype(np.float32);g=a@np.array([.3,.55,.15],np.float32)
    d=(np.abs(np.diff(g,axis=1))[:-1]+np.abs(np.diff(g,axis=0))[:,:-1])[:340,:620].reshape(17,20,31,20).mean((1,3))
    mx,mn=a.max(-1),a.min(-1);sat=(mx-mn)/np.maximum(mx,1);r={'detail':d.mean(),'empty':(d[8:]<1.6).mean(),'black':(mx<6).mean(),'white':(mn>250).mean(),'grey':((mx<90)&(sat<.12)).mean(),
     'accent':((a[...,0]>80)&(a[...,0]>a[...,2]*1.7)&(sat>.45)).mean()}
    if scene:
        L=lab(a[::4,::4].reshape(-1,3));C=lab(np.array([[int(h[i:i+2],16) for i in(1,3,5)] for h in CARD[scene].split()],float));r['palette']=np.sqrt(((L[:,None]-C[None])**2).sum(-1)).min(1).mean()
    return r
LIM={'detail':(4,None),'empty':(None,.35),'black':(None,.02),'white':(None,.03),'grey':(None,.10),'accent':(.0008,None),'palette':(None,18)}
def main():
    A=sys.argv[1:];scene=None
    if '--scene' in A:
        i=A.index('--scene')
        if i+1>=len(A) or A[i+1] not in CARD:sys.exit('--scene needs one of: '+' '.join(CARD))
        scene=A[i+1];del A[i:i+2]
    if not A:sys.exit(__doc__)
    F=[os.path.join(p,f) for p in A if os.path.isdir(p) for f in sorted(os.listdir(p)) if f.lower().endswith(('.png','.jpg','.jpeg','.webp'))]+[p for p in A if not os.path.isdir(p)]
    bad=0
    for f in F:
        r=measure(Image.open(f),scene);out=[]
        for k,v in r.items():
            lo,hi=LIM[k];off=(lo is not None and v<lo)or(hi is not None and v>hi)
            if k=='grey' and scene=='storm':off=False
            bad+=off;out.append(f'{k} {v:.{1 if k in("detail","palette") else 3}f}'+(' <--' if off else ''))
        print(os.path.basename(f)+': '+'  '.join(out))
    print('\nlook again at the places marked <--' if bad else '\nnothing stands out')
if __name__=='__main__':main()
