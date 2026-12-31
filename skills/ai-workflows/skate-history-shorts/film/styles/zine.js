// Photocopied skate zine: black marker, dot screens and one spot colour.
{const INK='#17161A',PAPER='#F4F1E8';let SPOT='#FF5B1F',NOISE;const DOTS={},SKY={};const lum=c=>{const[r,g,b]=hex(c);return(.3*r+.59*g+.11*b)/255};
const warm=c=>{const[r,g,b]=hex(c);return r-b>92&&r>150&&r-g>26},tone=c=>{const l=lum(c);if(warm(c))return[SPOT,l>.68?.42:l>.6?.72:1];return[INK,l>.8?0:l>.64?.09:l>.5?.2:l>.34?.36:1]};
// a 45 degree dot screen; k is how much ink
const screen=(ink,k)=>{const key=ink+k.toFixed(2);return DOTS[key]??=(()=>{const n=11,o=new OffscreenCanvas(n*2,n*2),x=o.getContext('2d');x.fillStyle=PAPER;x.fillRect(0,0,n*2,n*2);x.fillStyle=ink;if(k>=1)x.fillRect(0,0,n*2,n*2);else if(k>0){const r=n*Math.sqrt(k*2/Math.PI)*.98;for(const[a,b]of[[0,0],[2,0],[0,2],[2,2],[1,1]]){x.beginPath();x.arc(a*n,b*n,r,0,TAU);x.fill()}}return ctx.createPattern(o,'repeat')})()};
// dots keep one size on the page, whatever is scaled or turned
const fixed=p=>{p.setTransform(ctx.getTransform().inverse());return p};
addStyle('zine',{boil:7,poses:10,setup(){if(NOISE)return;for(const k in DOTS)delete DOTS[k];const n=600,o=new OffscreenCanvas(n,n),x=o.getContext('2d'),r=rng(21);for(let i=0;i<3600;i++){x.fillStyle=r()<.55?`rgba(20,18,22,${r()*.6})`:`rgba(250,248,240,${r()*.75})`;const s=.8+r()*r()*3.4;x.fillRect(r()*n,r()*n,s,s)}for(let i=0;i<5;i++){x.fillStyle='rgba(20,18,22,.05)';x.fillRect(r()*n,0,2+r()*9,n)}NOISE=o},
shape(p,col,{seed}){let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const q of p){a=Math.min(a,q[0]);b=Math.min(b,q[1]);c=Math.max(c,q[0]);d=Math.max(d,q[1])}const m=Math.min(c-a,d-b),[ink,k]=tone(col),q=torn(p,seed+BOIL*3,Math.min(1.7,m*.02),0,cl(m/7,5,22)),w=cl(m*.045,1.6,7);
 ctx.save();trace(q);ctx.fillStyle=PAPER;ctx.fill();if(k){ctx.save();if(ink===SPOT&&m>40)ctx.translate(5,4);ctx.fillStyle=fixed(screen(ink,k));trace(q);ctx.fill();ctx.restore()}ctx.strokeStyle=k===1&&ink===INK?PAPER:INK;ctx.lineJoin='round';ctx.lineWidth=k===1&&ink===INK?Math.min(2.5,w*.5):w;trace(q);ctx.stroke();ctx.restore()},
line(p,w,col,a){stroke(p,Math.max(2,w),warm(col)?SPOT:lum(col)>.6?PAPER:INK,a>.45?1:.55)},
face(p,col){const l=Math.round(lum(col)*7)/7,k=cl(.62-l*.72,0,.5);ctx.fillStyle=fixed(screen(INK,Math.round(k*12)/12));trace(p);ctx.fill()},
text(s,x,y,size,col){ctx.fillStyle=warm(col)&&lum(col)<.5?SPOT:lum(col)>.62?'#FFFFFF':INK;ctx.fillText(s,x,y)},
sky(a,b){const q=c=>{const[i,k]=tone(c);return[i,Math.min(.42,k*.75)]},[i1,k1]=q(a),[i2,k2]=q(b),key=[i1,k1,i2,k2].join();ctx.drawImage(SKY[key]??=(()=>{const o=new OffscreenCanvas(W,H),x=o.getContext('2d'),n=16;x.fillStyle=PAPER;x.fillRect(0,0,W,H);for(let j=0;j<=H/n;j++)for(let i=(j&1);i<=W/n;i+=2){const u=j*n/H,k=lerp(k1,k2,u);x.fillStyle=u<.5?i1:i2;const r=n*Math.sqrt(k*2/Math.PI);if(r>1){x.beginPath();x.arc(i*n,j*n,r,0,TAU);x.fill()}}return o})(),0,0)},
caption(s,w,fs){ctx.fillStyle=INK;ctx.fillRect(-w/2+9,-50,w,118);ctx.fillStyle='#fff';ctx.fillRect(-w/2,-59,w,118);ctx.strokeStyle=INK;ctx.lineWidth=6;ctx.strokeRect(-w/2,-59,w,118);text(s,0,5,fs,INK,'label')},
finish(){const j=jit(5,60);ctx.save();ctx.translate(j[0],j[1]);ctx.fillStyle=ctx.createPattern(NOISE,'repeat');ctx.fillRect(-70,-70,W+140,H+140);ctx.restore()}})}
