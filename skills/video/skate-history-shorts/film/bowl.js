// A round pool in 3D with riders whose speed comes only from height, so carving looks right.
// Units are metres. Camera first: setCam([x,y,z],[lookX,lookY,lookZ],focalPixels)
const G=9.81,R0=5.2,T0=2.3,FL=R0-T0,AR=T0*Math.PI/2*.985; // rim radius, wall height, flat floor radius, wall arc length
const surf=l=>{if(l<=FL)return{r:l,z:0,dr:1,dz:0};const a=(l-FL)/T0;return{r:FL+T0*Math.sin(a),z:T0*(1-Math.cos(a)),dr:Math.cos(a),dz:Math.sin(a)}};
const P3=(l,th)=>{const s=surf(l);return[s.r*Math.cos(th),s.r*Math.sin(th),s.z]},N3=(l,th)=>{const s=surf(l);return[-s.dz*Math.cos(th),-s.dz*Math.sin(th),s.dr]};
const vsub=(a,b)=>a.map((v,i)=>v-b[i]),vadd=(a,b,k=1)=>a.map((v,i)=>v+b[i]*k),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l)};
let CAM;function setCam(p,look,f){const z=unit(vsub(look,p)),x=unit(cross(z,[0,0,1]));CAM={p,x,y:cross(x,z),z,f}}
const pj=q=>{const d=vsub(q,CAM.p),z=dot(d,CAM.z);return[540+CAM.f*dot(d,CAM.x)/z,800-CAM.f*dot(d,CAM.y)/z,z]};
const onSurf=q=>{const r=Math.hypot(q[0],q[1]),th=Math.atan2(q[1],q[0]);if(r<=FL&&q[2]<T0*.5)return[r,th];return[FL+T0*Math.atan2(r-FL,T0-q[2]),th]};
// frictionless rolling. Start at distance l from the centre and angle th, moving outward at vl and around at vt (m/s)
function ridePath(l,th,vl,vt,secs=7){const o=[],h=1/600,f=(l,vl,w)=>{const s=surf(Math.abs(l)),r=Math.max(.05,s.r);return[r*s.dr*w*w-G*s.dz,-2*s.dr/r*vl*w]};let w=vt/surf(l).r;for(let i=0;i<secs*600;i++){if(i%10===0)o.push([l,th,vl,w]);const[a,b]=f(l,vl,w),vm=vl+a*h/2,wm=w+b*h/2,lm=l+vl*h/2,[c,d]=f(lm,vm,wm);l+=vm*h;th+=wm*h;vl+=c*h;w+=d*h}return o}
const energy=s=>{const q=surf(Math.abs(s[0]));return .5*(s[2]**2+(q.r*s[3])**2)+G*q.z};
// board and wheels at time tt, each wheel resting on the surface. Z scales the board up for small screens
function rideAt(path,tt,Z=1.5){const s=path[Math.min(path.length-1,Math.max(0,Math.round(tt*60)))],[l,th,vl,w]=s,p=P3(l,th),n=N3(l,th),q=surf(l),el=[q.dr*Math.cos(th),q.dr*Math.sin(th),q.dz],et=[-Math.sin(th),Math.cos(th),0],f=unit(vadd(el.map(v=>v*vl),et,w*q.r)),sd=cross(n,f),wr=.075*Z;
 const ax=[-1,1].map(k=>{const[c,d]=onSurf(vadd(p,f,k*.4*Z));return{s:P3(c,d),n:N3(c,d)}}),gap=[],wheels=[];ax.forEach(a=>[-1,1].forEach(k=>{const[c,d]=onSurf(vadd(a.s,sd,k*.15*Z)),ctr=vadd(P3(c,d),N3(c,d),wr),[e,h]=onSurf(ctr);wheels.push(ctr);gap.push(Math.hypot(...vsub(ctr,P3(e,h)))-wr)}));
 const top=ax.map(a=>vadd(a.s,a.n,.19*Z)),deck=[[-1,-.6],[-.8,-1],[.8,-1],[1,-.6],[1,.6],[.8,1],[-.8,1],[-1,.6]].map(([u,v])=>{const m=vadd(vadd(top[0].map((x,j)=>(x+top[1][j])/2),vsub(top[1],top[0]),u*.92),sd,v*.2*Z);return Math.abs(u)>.8?vadd(m,n,.09*Z):m});
 return{p,n,f,sd,wheels,deck,Z,gap:Math.max(...gap.map(Math.abs))}}
function drawBowl(){const q=[],NT=56,ls=[0,.9,1.8,FL];for(let i=1;i<=9;i++)ls.push(FL+AR*i/9);
 for(let a=0;a<NT;a++)for(let b=0;b<ls.length-1;b++){const t0=a/NT*TAU,t1=(a+1)/NT*TAU,s=[P3(ls[b],t0),P3(ls[b+1],t0),P3(ls[b+1],t1),P3(ls[b],t1)].map(pj);if(s.some(v=>v[2]<.35))continue;const n=N3((ls[b]+ls[b+1])/2,(t0+t1)/2),li=cl(dot(n,unit([.35,-.5,.8]))*.62+.42);q.push({z:s.reduce((x,v)=>x+v[2],0)/4,s,c:b===ls.length-2?mix('#1F4A4E',a%2?C.lteal:C.teal,.35+li*.65):mix('#8D7C64','#F6ECD8',li*.92+(b%2)*.05)})}
 q.sort((a,b)=>b.z-a.z).forEach(o=>face(o.s,o.c));
 for(let b=3;b<ls.length;b++){let p=[];for(let a=0;a<=NT;a++){const v=pj(P3(ls[b],a/NT*TAU));if(v[2]>.4)p.push(v);else{line(p,2.5,'#7A6A55',.28);p=[]}}line(p,2.5,'#7A6A55',.28)}
 const cp=[];for(let a=0;a<=60;a++){const th=lerp(-.42,Math.PI+.28,a/60),v=pj([(R0+.02)*Math.cos(th),(R0+.02)*Math.sin(th),T0+.02]);if(v[2]>.5)cp.push(v)}if(cp.length>2)shape(ribbon(cp,20),'#FCF4E3',{seed:481,edge:3,amp:1.6})}
// the line a rider leaves behind
function drawTrail(path,tt,col,seed){const p=[];for(let u=Math.max(0,tt-1);u<=tt+.001;u+=1/30){const s=path[Math.round(u*60)],v=pj(vadd(P3(s[0],s[1]),N3(s[0],s[1]),.015));if(v[2]>.45)p.push(v)}if(p.length>3)shape(ribbon(p,u=>3+u*30),col,{seed,amp:2,edge:3,sh:.25})}
// fig() draws the figure at the origin, feet on the deck, about 215 units to 1.5 m
function drawRider(o,seed,fig){const c=pj(o.p);if(c[2]<1.7)return;const sc=CAM.f/c[2];shade(ell(0,0,1,1,18).map(([u,v])=>pj(vadd(vadd(vadd(o.p,o.f,u*.62*o.Z),o.sd,v*.24*o.Z),o.n,.01))));
 o.wheels.map(pj).sort((a,b)=>b[2]-a[2]).forEach((w,j)=>shape(ell(w[0],w[1],.08*o.Z*sc,.08*o.Z*sc,14),C.lorange,{seed:seed+j,amp:.7,edge:1.5,sh:.2,step:5}));shape(o.deck.map(pj),C.brown,{seed:seed+5,amp:1.2,edge:2.5,sh:.4,step:9});
 let rt=unit(cross(o.n,unit(vsub(CAM.p,o.p))));if(dot(rt,o.f)<0)rt=rt.map(v=>-v);const u=o.Z/215*2,base=vadd(o.p,o.n,.2*o.Z),O=pj(base),X=pj(vadd(base,rt,.5)),Y=pj(vadd(base,o.n,.5));ctx.save();ctx.transform((X[0]-O[0])*u,(X[1]-O[1])*u,-(Y[0]-O[0])*u,-(Y[1]-O[1])*u,O[0],O[1]);fig();ctx.restore()}
