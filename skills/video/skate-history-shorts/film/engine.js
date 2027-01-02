// Drawing engine. Scenes call these functions; the chosen style decides how they look.
const W=1080,H=1920,TAU=Math.PI*2;
const C={cream:'#F3E6CC',paper:'#E9D8B6',orange:'#DD7A3C',lorange:'#EFA861',teal:'#4B8986',lteal:'#83B5AF',dteal:'#2D5A5E',asph:'#4B4A4E',dark:'#2B2A30',red:'#BF4F3D',brown:'#8B5B3E',dbrown:'#5F4130',green:'#7F9A58',tan:'#B98F52',concrete:'#D9CDB6',yellow:'#E8C25A',pink:'#D9A08C'};
let ctx;
function rng(s){s=(s*2654435761)>>>0;return()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const lerp=(a,b,t)=>a+(b-a)*t,cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),ss=(a,b,x)=>{x=cl((x-a)/(b-a));return x*x*(3-2*x)};
const pop=(a,x,d=.32)=>{x=cl((x-a)/d);if(x<=0)return 0;const s=1.9;x-=1;return x*x*((s+1)*x+s)+1};
const hex=c=>[1,3,5].map(i=>parseInt(c.substr(i,2),16));
function mix(a,b,t){a=hex(a);b=hex(b);return'#'+a.map((v,i)=>Math.round(lerp(v,b[i],cl(t))).toString(16).padStart(2,'0')).join('')}
let BOIL=0; // changes a few times a second, like re-placed paper
const jit=(id,a=1)=>{const r=rng(id*97+BOIL*7+3);return[(r()-.5)*2*a,(r()-.5)*2*a,(r()-.5)*2*a]};
// geometry
function resample(p,step){const o=[];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],d=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.round(d/step));for(let k=0;k<n;k++)o.push([lerp(a[0],b[0],k/n),lerp(a[1],b[1],k/n)])}return o}
function torn(p,seed,amp,out=0,step=11){p=resample(p,step);const r=rng(seed),n=p.length;let ar=0;for(let i=0;i<n;i++){const a=p[i],b=p[(i+1)%n];ar+=a[0]*b[1]-b[0]*a[1]}const sg=ar>0?1:-1;let w=0;return p.map((q,i)=>{const a=p[(i-1+n)%n],b=p[(i+1)%n];let nx=(b[1]-a[1])*sg,ny=-(b[0]-a[0])*sg,l=Math.hypot(nx,ny)||1;w=w*.72+(r()-.5)*.9;const d=out*(.35+r()*.9)+(w+(r()-.5)*.6)*amp;return[q[0]+nx/l*d,q[1]+ny/l*d]})}
function trace(p){ctx.beginPath();p.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));ctx.closePath()}
function spline(p,n=8,closed=true){const o=[],m=p.length,g=i=>closed?p[(i+m)%m]:p[cl(i,0,m-1)];for(let i=0;i<(closed?m:m-1);i++)for(let k=0;k<n;k++){const t=k/n,a=g(i-1),b=g(i),c=g(i+1),d=g(i+2);o.push([0,1].map(j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t*t*t)))}if(!closed)o.push(p[m-1]);return o}
const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
const ell=(x,y,a,b,n=40,rot=0)=>Array.from({length:n},(_,i)=>{const t=i/n*TAU,u=Math.cos(t)*a,v=Math.sin(t)*b;return[x+u*Math.cos(rot)-v*Math.sin(rot),y+u*Math.sin(rot)+v*Math.cos(rot)]});
function rrect(x,y,w,h,r){const o=[];[[x+w-r,y+r,-1],[x+w-r,y+h-r,0],[x+r,y+h-r,1],[x+r,y+r,2]].forEach(([a,b,q])=>{for(let k=0;k<=5;k++){const t=(q+k/5)*Math.PI/2;o.push([a+Math.cos(t)*r,b+Math.sin(t)*r])}});return o}
function ribbon(p,w){const l=[],r=[];p.forEach((q,i)=>{const a=p[Math.max(0,i-1)],b=p[Math.min(p.length-1,i+1)],d=Math.hypot(b[0]-a[0],b[1]-a[1])||1,nx=-(b[1]-a[1])/d,ny=(b[0]-a[0])/d,h=(typeof w==='function'?w(i/(p.length-1)):w)/2;l.push([q[0]+nx*h,q[1]+ny*h]);r.unshift([q[0]-nx*h,q[1]-ny*h])});return l.concat(r)}
// ---- styles. See references/styles.md for the contract.
const STYLES={};let STYLE;
function addStyle(name,s){STYLES[name]=s}
function useStyle(name){STYLE=STYLES[name];if(!STYLE)throw Error('unknown style '+name);for(const k in SPR)delete SPR[k];STYLE.setup?.()}
const FONTS={display:'Shrikhand',label:'"Archivo Black"'};
// one piece. seed keeps its edge the same from frame to frame
function shape(p,col,o={}){STYLE.shape(p,col,{seed:1,amp:2.2,edge:3.5,sh:1,step:11,tex:.8,...o})}
function line(p,w,col,a=1){if(p.length<2)return;STYLE.line?STYLE.line(p,w,col,a):stroke(p,w,col,a)}
function stroke(p,w,col,a=1){ctx.save();ctx.globalAlpha*=a;ctx.strokeStyle=col;ctx.lineWidth=w;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();p.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));ctx.stroke();ctx.restore()}
function text(s,x,y,size,col,font='display',al='center'){ctx.save();ctx.font=`${size}px ${FONTS[font]}`;ctx.textAlign=al;ctx.textBaseline='middle';STYLE.text?STYLE.text(s,x,y,size,col):(ctx.fillStyle=col,ctx.fillText(s,x,y));ctx.restore()}
function textWidth(s,size,font='display'){ctx.save();ctx.font=`${size}px ${FONTS[font]}`;const w=ctx.measureText(s).width;ctx.restore();return w}
// flat faces that touch, such as a 3D surface: no edge, no shadow
function face(p,col){if(STYLE.face)return STYLE.face(p,col);ctx.fillStyle=ctx.strokeStyle=col;ctx.lineWidth=1.6;trace(p);ctx.fill();ctx.stroke()}
function shade(p,a=.3){ctx.save();ctx.globalAlpha=a;ctx.fillStyle='#2A1A10';trace(p);ctx.fill();ctx.restore()}
function sky(a,b=a){if(STYLE.sky)return STYLE.sky(a,b);const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,a);g.addColorStop(1,b);ctx.fillStyle=g;ctx.fillRect(0,0,W,H)}
function finish(v=.26){STYLE.finish?.(v)}
function at(x,y,r,s,f){ctx.save();ctx.translate(x,y);ctx.rotate(r||0);if(Array.isArray(s))ctx.scale(s[0],s[1]);else ctx.scale(s??1,s??1);f();ctx.restore()}
function card(x,y,w,h,rot,sc,col,seed,f){if(sc<=0)return;at(x,y,rot,sc,()=>{shape(rect(-w/2,-h/2,w,h),col,{seed,amp:2.5,edge:5,sh:1.1});f&&f()})}
// draw something heavy once and reuse it
const SPR={};function sprite(k,w,h,f){if(!SPR[k]){const c=new OffscreenCanvas(w,h),old=ctx;ctx=c.getContext('2d');f();ctx=old;SPR[k]=c}return SPR[k]}
// licensed still from the episode's media folder. film.py loads the files before drawing
const MEDIA={};function photo(name,x,y,w,rot=0){const m=MEDIA[name];if(!m)throw Error('no media/'+name);const h=w*m.height/m.width;at(x,y,rot,1,()=>{shape(rect(-w/2-22,-h/2-22,w+44,h+44),C.cream,{seed:name.length+7,edge:5});ctx.drawImage(m,-w/2,-h/2,w,h)})}
// ---- timing. All times come from timing.json, so pictures follow the voice
let TM,SH;
const word=(n,re,k=0)=>{let c=0;for(const w of SH[n-1].words)if(re.test(w.s)&&c++===k)return w.t0;throw Error(`shot ${n}: no word matches ${re}`)};
const SCENES=[],CUES=[];let MUSIC=null;
const scene=(n,f)=>{SCENES[n]=f},cue=(t,fx,o={})=>{CUES.push({t,fx,...o})},music=m=>{MUSIC=m};
function caption(t){const i=TM.captions.findIndex(c=>t>=c.t0-.04&&t<c.t1-.04);if(i<0)return;const c=TM.captions[i];const a=cl((t-c.t0+.04)/.13),k=lerp(.86,1,1-(1-a)*(1-a)),mw=textWidth(c.s,68,'label'),fs=Math.min(68,68*850/mw),w=mw*fs/68+74;at(W/2-10,1452,((i%3)-1)*.012,k,()=>{if(STYLE.caption)return STYLE.caption(c.s,w,fs);shape(rect(-w/2,-59,w,118),'#FBF1DB',{seed:900+i,amp:3,edge:5,sh:1.3});text(c.s,0,5,fs,C.dark,'label')})}
// a shot with no scene yet shows its brief, so there is always something to watch
function placeholder(n){const s=EPISODE.shots[n-1];sky(C.concrete,C.tan);card(540,300,520,130,-.02,1,C.dteal,31,()=>text('Shot '+n,0,4,80,C.cream));const ws=(s.action||'').split(' '),ls=[''];for(const w of ws)(ls.at(-1)+' '+w).length>30?ls.push(w):ls[ls.length-1]=(ls.at(-1)+' '+w).trim();card(540,820,940,120+ls.length*66,.01,1,C.cream,32,()=>ls.forEach((l,i)=>text(l,0,(i-(ls.length-1)/2)*66,46,C.dark,'label')))}
// media made elsewhere and approved for a shot replaces its drawing. film.py loads the picture for this moment
let TAKE=null;function showTake(k){const m=TAKE.img,z=Math.max(W/m.width,H/m.height)*(TAKE.still?1+.06*k:1),w=m.width*z,h=m.height*z;ctx.drawImage(m,(W-w)/2,(H-h)/2,w,h)}
const shotAt=T=>{const t=Math.min(T,TM.total-.001);return SH.find(s=>t<s.end)||SH.at(-1)};
function draw(T,cap=true){const t=Math.min(T,TM.total-.001),g=shotAt(T),own=SCENES[g.n]||(EPISODE.shots[g.n-1].scene?(u,q)=>template(g.n,u,q):()=>placeholder(g.n));BOIL=Math.floor(t*(STYLE.boil??6))%4;ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,W,H);if(TAKE)showTake((t-g.start)/(g.end-g.start));else{ctx.save();own(t-g.start,g);ctx.restore();finish(EPISODE.shots[g.n-1].vignette)}if(cap)caption(t)}
