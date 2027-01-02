// Torn construction paper with soft shadows, re-placed a few times a second.
{let TEX;
const mkTex=()=>{const n=512,c=new OffscreenCanvas(n,n),x=c.getContext('2d'),d=x.createImageData(n,n),r=rng(5);const f=new Float32Array(n*n);
 for(const[s,a]of[[1,20],[3,12],[17,9],[60,10]]){const m=Math.ceil(n/s),g=Array.from({length:m*m},()=>r()-.5);for(let j=0;j<n;j++)for(let i=0;i<n;i++){const u=i/s,v=j/s,a0=u|0,b0=v|0,fu=u-a0,fv=v-b0,G=(p,q)=>g[(q%m)*m+p%m];f[j*n+i]+=a*lerp(lerp(G(a0,b0),G(a0+1,b0),fu),lerp(G(a0,b0+1),G(a0+1,b0+1),fu),fv)}}
 for(let i=0;i<n*n;i++){const v=243+f[i]*1.1;d.data[i*4]=v+3;d.data[i*4+1]=v;d.data[i*4+2]=v-5;d.data[i*4+3]=255}
 x.putImageData(d,0,0);x.lineWidth=.8;for(let i=0;i<170;i++){x.strokeStyle=r()<.5?'rgba(90,60,30,.16)':'rgba(255,255,255,.3)';x.beginPath();const a=r()*n,b=r()*n,t=r()*TAU,l=6+r()*20;x.moveTo(a,b);x.quadraticCurveTo(a+Math.cos(t)*l,b+Math.sin(t)*l,a+Math.cos(t+.7)*l*1.6,b+Math.sin(t+.7)*l*1.6);x.stroke()}
 TEX=c}
addStyle('paper-cutout',{boil:6,poses:15,setup(){if(!TEX)mkTex()},
shape(p,col,{seed,amp,edge,sh,step,tex}){const e=torn(p,seed+500,amp,edge,step),q=torn(p,seed,amp,0,step);
 ctx.save();if(sh){ctx.shadowColor='rgba(38,22,12,.38)';ctx.shadowBlur=15*sh;ctx.shadowOffsetX=5*sh;ctx.shadowOffsetY=9*sh}
 ctx.fillStyle=mix(col,'#FFF6E4',.62);trace(e);ctx.fill();ctx.restore();
 ctx.save();trace(q);ctx.fillStyle=col;ctx.fill();if(tex){ctx.clip();ctx.globalCompositeOperation='multiply';ctx.globalAlpha*=tex;const s=seed*53%512;ctx.translate(-s,-(seed*31%512));ctx.fillStyle=ctx.createPattern(TEX,'repeat');let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const v of q){a=Math.min(a,v[0]);b=Math.min(b,v[1]);c=Math.max(c,v[0]);d=Math.max(d,v[1])}ctx.fillRect(a+s-4,b+(seed*31%512)-4,c-a+8,d-b+8)}ctx.restore()},
finish(vig=.26){ctx.save();ctx.globalCompositeOperation='multiply';ctx.globalAlpha=.22;ctx.fillStyle=ctx.createPattern(TEX,'repeat');const j=jit(9,40);ctx.translate(j[0],j[1]);ctx.fillRect(-50,-50,W+100,H+100);ctx.restore();const g=ctx.createRadialGradient(W/2,H*.45,500,W/2,H*.5,1250);g.addColorStop(0,'rgba(40,20,10,0)');g.addColorStop(1,`rgba(40,20,10,${vig})`);ctx.fillStyle=g;ctx.fillRect(0,0,W,H)}})}
