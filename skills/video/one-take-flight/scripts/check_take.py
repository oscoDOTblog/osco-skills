#!/usr/bin/env python3
"""check_take.py <film.mp4 | folder of pictures> [--first N] [--fps 30]

Is it one unbroken take? Needs ffmpeg on the path (for films), numpy and Pillow (for folders).
  JUMP    a band of the picture (top, middle, bottom) changes colour from one picture to the next by more than its
          neighbours do: a cut, a pop or a light that is switched on. Limit 2.0; 2 to 4 is often
          only a thing rushing past close by, a cut is 10 and more
  DRIFT   all three bands change together by this much within one second: the light or the place is
          being exchanged, not the view                                                                  limit 10
  CURTAIN nearly nothing is left to see in the whole picture: a fade, white-out or wall of fog           detail under 1.2
  HELD    the same picture twice or more: the flight stands still                                        3 or longer
Distances are in Lab. Numbers say where to look; the eye decides. A lightning stroke is a JUMP on purpose."""
import sys,os,subprocess
import numpy as np
W,H=640,360
def lab(a):
    a=a/255.;a=np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
    x=a@np.array([[.4124,.2126,.0193],[.3576,.7152,.1192],[.1805,.0722,.9505]])/np.array([.9505,1.,1.089])
    f=np.where(x>.008856,np.cbrt(x),7.787*x+16/116);return np.stack([116*f[...,1]-16,500*(f[...,0]-f[...,1]),200*(f[...,1]-f[...,2])],-1)
def frames(p):
    if os.path.isdir(p):
        from PIL import Image
        for f in sorted(os.listdir(p)):
            if f.lower().endswith(('.png','.jpg','.jpeg','.webp')):yield np.asarray(Image.open(os.path.join(p,f)).convert('RGB').resize((W,H),Image.BOX))
        return
    q=subprocess.Popen(['ffmpeg','-v','error','-i',p,'-vf',f'scale={W}:{H}:flags=area','-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE)
    while len(b:=q.stdout.read(W*H*3))==W*H*3:yield np.frombuffer(b,np.uint8).reshape(H,W,3)
def runs(mask,val,gap=3):
    o=[]
    for i in np.where(mask)[0]:
        if o and i-o[-1][1]<=gap:o[-1][1]=i;o[-1][2]=max(o[-1][2],val[i])
        else:o.append([i,i,val[i]])
    return o
def main():
    A=sys.argv[1:]
    def opt(k,d):
        if k in A:
            i=A.index(k);v=A[i+1];del A[i:i+2];return float(v)
        return d
    first,fps=int(opt('--first',0)),int(opt('--fps',30))
    if not A or not os.path.exists(A[0]):sys.exit(__doc__)
    C,D,S,last=[],[],[],None
    for a in frames(A[0]):
        C.append([lab(a[k*H//3:(k+1)*H//3:3,::3].astype(np.float32)).mean((0,1)) for k in range(3)])
        g=a.astype(np.float32)@np.array([.3,.55,.15],np.float32);D.append((np.abs(np.diff(g,axis=1))[:-1]+np.abs(np.diff(g,axis=0))[:,:-1]).mean());S.append(9. if last is None else np.abs(g-last).mean());last=g
    n=len(C)
    if n<8:sys.exit(f'only {n} pictures: at least 8 are needed')
    C,D,S=np.array(C),np.array(D),np.array(S);s=C[1:]-C[:-1];J=np.zeros(n)
    for i in range(1,n):
        lo,hi=max(0,i-5),min(n-1,i+4);near=np.median(np.delete(s[lo:hi],i-1-lo,0),0);J[i]=np.linalg.norm(s[i-1]-near,axis=-1).max()
    R=np.zeros(n)
    for i in range(n-fps):R[i]=np.linalg.norm(C[i+fps]-C[i],axis=-1).min()
    t=lambda a,b:f'{first+a}' if a==b else f'{first+a}-{first+b}'
    print(f'{n} pictures, {n/fps:.1f} s');found=0
    for name,r,add in(('JUMP',runs(J>2,J),0),('DRIFT',runs(R>10,R,6),fps),('CURTAIN',runs(D<1.2,1.2-D),0),('HELD',[q for q in runs(S<.02,.02-S,1) if q[1]-q[0]>=1],0)):
        found+=len(r);print(f'{name:8}'+(', '.join(t(a,b+add)+(f' ({v:.1f})' if name in('JUMP','DRIFT') else '') for a,b,v in r[:20])+(f' and {len(r)-20} more' if len(r)>20 else '') if r else 'none'))
    print('mean detail per second: '+' '.join(f'{D[i:i+fps].mean():.1f}' for i in range(0,n,fps)));return found
if __name__=='__main__':sys.exit(1 if main() else 0)
