// The cast and sets of this series. init copies this file into the series folder: edit that copy.
// Dewey is an example host. Replace him with your own original character.
// Real skaters get their own posable function and a SHEETS entry named like their id in series.json. See references/real-skaters.md.
function board(o={}){const{seed=300,l=300}=o;const d=spline([[-l*.5,-14],[-l*.38,0],[0,4],[l*.38,0],[l*.5,-14],[l*.47,4],[l*.36,17],[0,20],[-l*.36,17],[-l*.47,4]],5);for(const x of[-l*.29,l*.29]){shape(rect(x-13,14,26,16),C.asph,{seed:seed+x|0,amp:1,edge:1,sh:.3});shape(ell(x,38,19,19,18),C.lorange,{seed:seed+9+(x|0),amp:1,edge:2,sh:.4,step:7});shape(ell(x,38,6,6,10),C.cream,{seed:4,amp:.4,edge:0,sh:0,step:4})}shape(d,C.brown,{seed,amp:1.6,edge:3,sh:.6});line([[-l*.3,9],[-l*.1,11]],3,C.dbrown,.6);line([[l*.12,10],[l*.33,7]],3,C.dbrown,.5)}
function dewey(o={}){const{arm=.5,head=0,blink=0,hold=true,look=0,lean=0}=o;const j=jit(21,1.3);ctx.save();ctx.rotate(lean+j[2]*.004);
 // origin: ground between the feet, faces right, about 620 tall
 for(const[x,k,c]of[[-46,1,C.teal],[44,2,C.yellow]]){shape(ribbon([[x,-190],[x+4,-95],[x,-18]],26),C.orange,{seed:30+k,amp:1.4,edge:2,sh:.5});shape(spline([[x-18,-20],[x+16,-28],[x+72,-8],[x+66,6],[x+36,-1],[x+28,9],[x+4,1],[x-20,6]],4),C.orange,{seed:34+k,amp:1.2,edge:2,sh:.6});shape(rrect(x-29,-138,62,60,16),c,{seed:38+k,amp:1.6,edge:3,sh:.7});line([[x-14,-108],[x+18,-108]],4,mix(c,C.dark,.4),.7)}
 shape(spline([[-120,-250],[-215,-205],[-225,-170],[-120,-180]],6),'#A9A08F',{seed:45,sh:.6});
 if(hold)at(-44,-262,-1.12,1.12,()=>board({l:390,seed:310}));
 shape(spline([[-128,-330],[-92,-420],[0,-450],[92,-412],[128,-310],[112,-205],[30,-165],[-70,-172],[-126,-235]],7),C.red,{seed:50,amp:2.6,edge:4});
 shape(ribbon([[6,-440],[16,-330],[10,-178]],9),C.cream,{seed:52,amp:1,edge:1,sh:.2});
 shape([[-122,-300],[120,-296],[121,-270],[-124,-272]],C.lorange,{seed:53,amp:1.4,edge:2,sh:.2});
 ctx.save();ctx.translate(20,-430);ctx.rotate(head+j[0]*.004);
 shape(ribbon(spline([[-14,50],[26,-10],[4,-70],[24,-118]],6,false),u=>lerp(84,60,u)),C.cream,{seed:55,amp:2,edge:3,sh:.7});
 // beak: pouch behind, upper mandible in front
 shape(spline([[52,-122],[150,-98],[290,-62],[262,-28],[170,-10],[84,-46],[48,-92]],6),C.lorange,{seed:57,amp:2,edge:3,sh:.7});
 shape(spline([[40,-168],[160,-134],[300,-86],[330,-58],[300,-56],[150,-96],[44,-112]],6),C.orange,{seed:58,amp:1.8,edge:3,sh:.7});
 for(const[a,b]of[[130,-122],[158,-112],[214,-94],[226,-104]])line([[a,b],[a+17,b+9]],4,C.cream,.75);
 shape(ell(24,-146,58,54,30),C.cream,{seed:56,amp:2,edge:3,sh:.6});
 for(const[a,b,r]of[[-14,-196,-2.2],[6,-206,-1.9],[-32,-180,-2.6]])at(a,b,r,1,()=>shape([[0,-9],[52,-3],[50,5],[0,9]],C.yellow,{seed:60+(a|0)+40,amp:1.4,edge:1.5,sh:.35}));
 shape(ell(40+look*3,-152,17,18,16),'#FFF9EC',{seed:61,amp:.6,edge:0,sh:.25,step:6});shape(ell(45+look*7,-149,8.5,9.5,12),C.dark,{seed:62,amp:.4,edge:0,sh:0,step:4,tex:0});
 shape([[18,-180],[66,-174],[64,blink?-134:-156],[20,blink?-134:-160]],mix(C.cream,C.tan,.35),{seed:63,amp:1,edge:1.5,sh:.35});
 ctx.restore();
 shape(spline([[-62,-444],[10,-470],[84,-436],[70,-408],[6,-424],[-52,-412]],5),mix(C.red,C.dark,.18),{seed:66,amp:1.6,edge:3,sh:.6});
 // wing
 ctx.save();ctx.translate(-28,-388);ctx.rotate(arm);for(let i=0;i<3;i++)at(150,-14+i*17,-.16+i*.17,1,()=>shape([[0,-11],[74,-7],[88,0],[72,8],[0,11]],C.cream,{seed:70+i,amp:1.4,edge:2,sh:.4}));shape(spline([[-26,-30],[70,-42],[168,-30],[172,32],[70,44],[-24,34]],6),mix(C.red,C.dark,.08),{seed:68,amp:2,edge:3.5,sh:.9});shape([[150,-32],[170,-32],[173,34],[152,35]],C.lorange,{seed:69,amp:1,edge:1.5,sh:.2});ctx.restore();
 ctx.restore()}
function hair(x,y,s,seed){for(let i=0;i<9;i++){const a=-2.75+i*.31;at(x+Math.cos(a)*s*.62,y+Math.sin(a)*s*.5,a+Math.PI/2+.35+(i%2?.2:-.1),s/60,()=>shape([[-11,10],[12,10],[9,-26],[2,-44],[-9,-24]],i%3?C.yellow:'#F2D98C',{seed:seed+i,amp:1.6,edge:1.5,sh:.35}))}}
function lionHead(x,y,s,seed,col){at(x,y,0,s,()=>{shape(ell(0,0,62,58,28),col,{seed,amp:2,edge:3,sh:.7});shape(ell(42,18,37,28,20),mix(col,C.cream,.4),{seed:seed+1,amp:1.3,edge:2,sh:.5});shape(ell(70,6,12,9,12),C.dark,{seed:seed+2,amp:.6,edge:1,sh:.2,step:5});for(const k of[-6,4,14])line([[44,22+k*.4],[96,20+k*1.6]],2.4,C.cream,.9);shape(ell(18,-12,8,10,12),C.dark,{seed:seed+3,amp:.4,edge:1.5,sh:0,step:5});hair(-12,-34,54,seed+10)})}
const TEES=[[C.teal,C.cream],[C.orange,C.cream],[C.dteal,C.lorange]],LC=[C.brown,'#7A5648','#9A6B49'];
// crouched, origin at deck centre, faces +x, trailing flipper reaches the wall
function lionRide(i,wob=0){const col=LC[i],[a,b]=TEES[i];ctx.save();ctx.rotate(wob);
 shape(spline([[-170,-14],[-118,-46],[-60,-40],[-74,-8],[-128,-2]],5),mix(col,C.dark,.15),{seed:400+i*40,sh:.5});
 const bod=spline([[-104,-24],[-92,-104],[-22,-176],[62,-214],[112,-184],[92,-116],[54,-44],[40,-6],[-60,-4]],7);shape(bod,col,{seed:402+i*40,amp:2.4,edge:4});
 ctx.save();trace(bod);ctx.clip();for(let k=0;k<5;k++)at(-6+k*22,-74-k*24,-.68,1,()=>shape(rect(-120,-13,240,26),k%2?b:a,{seed:404+i*40+k,amp:1.6,edge:1.5,sh:.2}));ctx.restore();
 shape(ribbon(spline([[10,-132],[-74,-120],[-150,-66],[-196,-16]],5,false),u=>lerp(44,20,u)),col,{seed:410+i*40,amp:2,edge:3,sh:.8});
 shape(ribbon(spline([[70,-150],[128,-128],[176,-150]],5,false),u=>lerp(40,20,u)),mix(col,C.cream,.1),{seed:412+i*40,amp:2,edge:3,sh:.8});
 lionHead(112,-226,.95,420+i*40,col);ctx.restore()}
function lionStand(i){const col=LC[i],[a,b]=TEES[i];shape(spline([[-110,-6],[-60,-30],[60,-30],[116,-4],[60,8],[-56,8]],5),mix(col,C.dark,.15),{seed:430+i*40,sh:.6});const bod=spline([[-74,-26],[-92,-170],[-64,-320],[0,-370],[62,-322],[88,-170],[70,-26]],7);shape(bod,col,{seed:432+i*40,amp:2.4,edge:4});ctx.save();trace(bod);ctx.clip();for(let k=0;k<7;k++)shape(rect(-120,-320+k*30,240,30),k%2?b:a,{seed:434+i*40+k,amp:1.6,edge:1,sh:.15});ctx.restore();at(96,-150,1.45,.95,()=>board({l:300,seed:330+i}));shape(ribbon(spline([[-60,-290],[-112,-220],[-116,-140]],5,false),u=>lerp(42,22,u)),col,{seed:442+i*40,sh:.8});shape(ribbon(spline([[56,-290],[104,-236],[104,-170]],5,false),u=>lerp(42,22,u)),col,{seed:443+i*40,sh:.8});lionHead(4,-412,1.05,450+i*40,col)}
function palm(x,y,h,s,seed){const top=[x+18*s,y-h];shape(ribbon(spline([[x,y],[x-8*s,y-h*.5],top],6,false),u=>lerp(30,18,u)*s),C.brown,{seed,sh:.6});for(let i=0;i<8;i++){const a=-2.95+i*.4+jit(seed+i,.012)[0];at(top[0],top[1],a,s,()=>shape(spline([[0,-8],[70,-34],[168,18],[96,8],[0,10]],5),i%2?C.dteal:C.teal,{seed:seed+i+1,amp:3,edge:2,sh:.5}))}}
// ---- shared set: the bowl, seen from above the shallow end
function poolTop(cx,cy,rx,ry,dusk=0,id=100){const con=k=>mix(mix('#F1E7D2','#A99A82',k),'#46505E',dusk*.5);const kid=(a,b,dy,sd)=>spline(Array.from({length:14},(_,i)=>{const t=i/14*TAU;const n=1-.16*Math.exp(-Math.pow((t-4.35),2)/.18);return[cx+Math.cos(t)*a*n,cy+dy+Math.sin(t)*b*n]}),4);
 shape(kid(rx+34,ry+30,-4),mix('#F7EEDB','#6C6F78',dusk*.55),{seed:id,amp:3,edge:5});shape(kid(rx,ry,0),mix(C.teal,'#22404A',dusk*.6),{seed:id+1,amp:2,edge:3,sh:.5});
 for(let i=0;i<22;i++){const t=Math.PI+i/21*Math.PI,x=cx+Math.cos(t)*(rx-12),y=cy+Math.sin(t)*(ry-10);const n=1-.16*Math.exp(-Math.pow((t-4.35),2)/.18);line([[cx+(x-cx)*n,cy+(y-cy)*n],[cx+(x-cx)*n*.985,cy+(y-cy)*n*.985+26]],3,C.cream,.45*(1-dusk*.5))}
 for(let i=0;i<7;i++){const k=i/6,e=Math.pow(k,.8);shape(kid(lerp(rx-16,rx*.42,e),lerp(ry-14,ry*.34,e),lerp(26,ry*.44,Math.sin(k*Math.PI/2))),con(.95-k*.75),{seed:id+3+i,amp:3,edge:2.5,sh:.35})}}
const floorY=(cy,ry)=>cy+ry*.44;
function yard(dusk=0,shift=0){sky(dusk?'#4A5A86':'#F4D9A6',dusk?'#F2925A':'#F0B878');const sun=mix('#FBEBC0','#EE8A4B',dusk);shape(ell(830,lerp(330,560,dusk),118,118),sun,{seed:2,edge:6,amp:3});palm(150+shift*.4,640,430,1,150);palm(985+shift*.3,650,330,.8,170);
 const hc=mix(C.lteal,'#3B4E5C',dusk*.8);shape([[330,640],[330,470],[560,370],[800,470],[800,640]].map(p=>[p[0]+shift*.5,p[1]]),hc,{seed:12});shape([[290,486],[560,350],[840,486],[826,508],[560,388],[306,508]].map(p=>[p[0]+shift*.5,p[1]]),mix(C.red,'#4A3440',dusk*.7),{seed:13});for(const x of[410,640])shape(rect(x+shift*.5,520,84,76),dusk>.4?'#F4C766':C.dteal,{seed:14+x});
 for(let i=0;i<13;i++)shape(rect(-30+i*90,585+jit(80+i,1)[0]+(i%3)*5,82,190),mix(i%2?C.cream:C.paper,'#5A5560',dusk*.62),{seed:80+i,amp:2,sh:.5});
 shape(rect(-40,700,W+80,1300),mix('#D98F5E','#5B4650',dusk*.72),{seed:30,amp:4,edge:6})}
// three stacked strips: titleCard(['Did a drought','invent','pool skating?'],x,y,scale,turn)
const titleCard=(ls,x,y,s,r,seed=700)=>at(x,y,r,s,()=>{[[ls[0],-132,92,C.cream,C.dteal],[ls[1],-14,92,C.cream,C.dteal],[ls[2],112,118,C.lorange,C.dark]].filter(l=>l[0]).forEach(([t,dy,sz,bg,fg],i)=>{const w=textWidth(t,sz)+70;at((i-1)*14,dy,[-.03,.02,-.018][i],1,()=>{shape(rect(-w/2,-sz*.64,w,sz*1.28),bg,{seed:seed+i,amp:3,edge:6,sh:1.2});text(t,0,4,sz,fg)})})});
// drawn by film.py sheet, for approving the look
const SHEETS={host:()=>at(690,1420,0,1.9,()=>dewey({arm:.62,look:.5})),surfers:()=>[0,1,2].forEach(i=>at(330+i*440,1300,0,1.75,()=>lionStand(i))),pool:()=>{ctx.scale(1536/1080,1536/1080);ctx.translate(0,-250);yard(0);poolTop(540,1010,500,300)}};
