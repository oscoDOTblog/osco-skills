// The worked example: "Did a drought invent pool skating?"
// scene(shot,(t,g)=>...) draws one shot. t is seconds into the shot, g.start is when it begins.
// word(shot,/pattern/) is the moment a word is spoken. Nothing here has a fixed clock time.
const TITLE=['Did a drought','invent','pool skating?'];
// 1 ------------------------------------------------ drain (stand-in)
scene(1,(t,g)=>{const pull=SH[0].sents[1].start,dr=ss(pull+.12,3.95,t);const z=lerp(1.0,1.07,t/4.03);at(W/2,900,0,z,()=>{ctx.translate(-W/2,-900);yard(0,-t*4);const cx=540,cy=1030,rx=560,ry=330;poolTop(cx,cy,rx,ry);
 const fy=floorY(cy,ry)+30,X=430;const lv=1-dr,wy=lerp(fy+8,cy+20,lv),wx=lerp(26,rx-34,Math.pow(lv,.75)),wr=lerp(10,ry-34,Math.pow(lv,.8));
 // drain
 shape(ell(690,fy+34,42,17,20),C.dark,{seed:20,amp:1,edge:4,sh:.3});
 const cxw=lerp(690,cx,Math.pow(lv,.6)),cyw=lerp(fy+34,wy+30,Math.pow(lv,.6));
 if(lv>.02){for(let i=0;i<4;i++){const k=1-i*.2;shape(ell(cxw+Math.sin(t*3+i)*6*dr,cyw,wx*k,wr*k,44),mix(C.teal,'#A9D0C8',i*.2),{seed:200+i+BOIL*3,amp:4,edge:3,sh:.35})}
  const sw=ss(pull,pull+.4,t);for(let a=0;a<3;a++){const p=[];for(let i=0;i<=26;i++){const u=i/26,th=a*TAU/3+u*4.4-t*7*sw,r=lerp(.93,.12,u);p.push([cxw+Math.cos(th)*wx*r,cyw+Math.sin(th)*wr*r])}line(p,9,C.cream,.75*sw+.18)}}
 // host, hidden below the water line
 const yaw=ss(pull,pull+.18,t),bob=Math.sin(t*5)*4*lv;ctx.save();ctx.beginPath();ctx.rect(-200,-400,1500,(lv>.04?Math.min(fy+60,cyw+lerp(70,10,lv)):fy+60)+400);ctx.clip();at(X,fy+20+bob,0,.98,()=>dewey({arm:lerp(.55,-.42,yaw)+Math.sin(t*22)*.03*(t>pull&&t<pull+.8),head:lerp(-.05,.1,yaw),look:lerp(0,.8,yaw),lean:lerp(0,-.09,yaw),blink:t>1.3&&t<1.42}));ctx.restore();
 if(lv>.04&&lv<=1){const yy=cyw+lerp(70,10,lv);if(yy<fy+50)for(const k of[1,1.35])line(ell(X+10,yy-4,110*k,17*k,30).slice(0,16),6,C.cream,.7/k)}
 // chain and plug
 const hand=[X+lerp(170,232,yaw),fy-lerp(250,478,yaw)+bob],plug=[lerp(690,640,yaw),lerp(fy+26,fy-120,yaw)+Math.sin(t*9)*10*yaw];if(yaw>0){for(let i=0;i<=12;i++){const u=i/12;shape(ell(lerp(hand[0],plug[0],u),lerp(hand[1],plug[1],u)+Math.sin(u*Math.PI)*26,10,14,12,i%2),C.asph,{seed:240+i,amp:.8,edge:2,sh:.4,step:6})}shape(spline([[plug[0]-52,plug[1]],[plug[0]+52,plug[1]],[plug[0]+38,plug[1]+58],[plug[0]-38,plug[1]+58]],5),C.dark,{seed:255,edge:4})}});
 const ti=pop(.0,t+.22,.36);titleCard(TITLE,540,300,ti*.98,0)})
// 2 ------------------------------------------------ pools from above (diagram)
function lot(k){return sprite('lot'+k,300,340,()=>{const r=rng(k+40);shape(rect(8,8,284,324),mix(C.green,'#93A862',r()),{seed:k+1,sh:0});const hx=30+r()*20,hy=26;const roof=[C.orange,C.cream,C.asph,C.red,C.lteal][k%5];shape(rect(hx,hy,220,120),roof,{seed:k+9});shape([[hx,hy],[hx+220,hy],[hx+180,hy+58],[hx+40,hy+58]],mix(roof,'#ffffff',.18),{seed:k+10,sh:.2});shape(rect(hx+70,hy+122,46,28),C.paper,{seed:k+13,sh:.3});for(let i=0;i<3;i++)shape(ell(30+r()*240,190+r()*120,15,15,12),C.dteal,{seed:k+20+i,sh:.4,step:7})})}
function kid(k){return sprite('kid'+k,220,170,()=>{const p=spline([[30,80],[52,30],[108,42],[160,24],[196,74],[170,132],[104,124],[52,138]],6);shape(p.map(q=>[(q[0]-110)*1.12+110,(q[1]-82)*1.14+82]),'#F7EEDB',{seed:k+60,edge:3});shape(p,k%2?'#4FA3A8':'#5FB1AE',{seed:k+63,edge:1,sh:0});line([[70,72],[92,64],[116,72]],5,C.cream,.8);line([[112,98],[134,90],[158,98]],5,C.cream,.7)})}
scene(2,(t,g)=>{sky(C.asph);const z=lerp(1.75,.6,ss(0,5.6,t)*.75+.25*cl(t/6.35)),t0=word(2,/One/)-g.start,t1=word(2,/swimming/)-g.start;
 at(W/2,860,-.05+t*.006,z,()=>{const cw=306,rh=346;for(let j=-9;j<=9;j++)for(let i=-7;i<=7;i++){const x=i*cw+(i>0?Math.floor((i+1)/2):Math.ceil((i-1)/2))*46,y=j*rh+Math.floor(j/2)*60;if(Math.abs(x)*z>820||Math.abs(y)*z>1350)continue;const id=((i+20)*37+(j+20)*11);ctx.drawImage(lot(id%8),x-150,y-170);const r=rng(id)(),d=Math.hypot(i,j)/9;const a=i===0&&j===0?.35:.5+d*3.6+r*.9;const p=pop(a,t,.3);if(p>0&&(r<.86||i===0&&j===0))at(x+(id%2?20:-14),y+82,(id%5-2)*.12,p,()=>ctx.drawImage(kid(id%4),-110,-85))}});
 const c0=word(2,/150,000/)-g.start,p=pop(t0-.1,t,.35);card(540,330,900,330,-.018,p,C.cream,710,()=>{const n=Math.round(150000*ss(t0,c0+.55,t)/500)*500;text((n>=150000?'150,000+':n.toLocaleString('en-US')),0,-42,170,C.red);text('new pools, California, 1960s',0,66,47,C.dteal,'label');text('Count: Büntgen et al., PNAS Nexus, 2023',0,122,29,C.asph,'label')})})
// 3 ------------------------------------------------ box, curve, wave (still)
const FP=[[[-80,1190],[200,1190],[420,1190],[620,1190],[760,1190],[818,1188],[820,1050],[820,900],[820,760],[820,640],[820,540],[820,470]],
 [[-80,1190],[100,1190],[250,1190],[430,1165],[600,1085],[730,950],[800,790],[818,640],[820,560],[820,520],[820,490],[820,470]],
 [[-80,1205],[90,1198],[250,1172],[430,1096],[570,970],[650,810],[660,650],[606,520],[510,446],[410,440],[326,492],[282,586]]];
const BP=[[[824,467],[850,466],[880,466],[920,466],[960,466],[1010,466],[1120,466],[1300,466]],[[322,420],[420,330],[570,290],[730,322],[870,420],[985,560],[1110,680],[1320,760]]];
scene(3,(t,g)=>{const a=word(3,/curved/)-g.start,b=word(3,/wave/)-g.start,m1=ss(a-.55,a+.15,t),m2=ss(b-.75,b+.15,t)*(1-ss(5.15,6.0,t));const wet=m2;sky(mix('#F2D9AC','#CFE2D6',wet),mix('#EFB77A','#9CC7BF',wet));shape(ell(250,400,120,120),'#FBEBC0',{seed:3,edge:6});
 const z=1+t*.012;at(540,900,0,z,()=>{ctx.translate(-540,-900);const L=9,mx=(A,B,k)=>A.map((p,i)=>[lerp(p[0],B[i][0],k),lerp(p[1],B[i][1],k)]);const face=mx(mx(FP[0],FP[1],m1),FP[2],m2),back=mx(BP[0],BP[1],m2);
 for(let k=0;k<L;k++){const dx=k*lerp(58,52,m2),dy=k*lerp(62,58,m2),sw=Math.sin(t*4+k*.7)*7*wet;const cut=m2>.03?Math.round(Math.min(4,k*1.3)*m2):0;const f=face.slice(0,12-cut),bk=back.slice(Math.max(0,cut-1));
  const poly=spline(f,5,false).concat(m2>.03?spline([f.at(-1)].concat(bk),5,false).slice(1):bk).map(p=>[p[0]+dx,p[1]+dy+sw]).concat([[1500,2300],[-260,2300]]);poly.unshift([-260,1190+dy]);
  const con=mix('#F4EAD5','#8F826C',k/L),sea=mix(k%2?'#A7D0C7':'#5D9C98',C.dteal,k/L*.8);shape(poly,mix(con,sea,wet),{seed:260+k,amp:3.5,edge:k?4:8,sh:.6,step:14})}
  // tile band and coping when it is a pool
  const o=cl(1-wet*4);if(o>.02){ctx.save();ctx.globalAlpha=o;for(let i=0;i<4;i++)shape(rect(826,486+i*40,46,34),i%2?C.lteal:C.teal,{seed:290+i,sh:.3});shape(rrect(796,436,150,44,18),'#FBF3E1',{seed:296,sh:.8});ctx.restore()}
  if(wet>.25){const e=ss(.25,1,wet),lip=face.slice(8).concat(back.slice(0,3));for(let i=0;i<15;i++){const r=rng(i+BOIL*13),u=i/14*(lip.length-1.01),j=u|0,a=lip[j],b=lip[j+1],f=u-j;shape(ell(lerp(a[0],b[0],f)-8+r()*18,lerp(a[1],b[1],f)-4+r()*18,(15+r()*17)*e,(13+r()*13)*e,14),C.cream,{seed:500+i,amp:3,edge:2,sh:.4,step:8})}}});
 const no=pop(.15,t,.3),out=ss(a-.7,a-.25,t);if(out<1)at(410,760+out*900,-.06+out*.8,no,()=>{ctx.save();shape(rect(-250,-95,500,190),C.cream,{seed:720,edge:6});text('boxy',0,4,132,C.dteal);if(t>.75)shape(ribbon([[-230,46],[0,6],[236,-52]],20),C.red,{seed:722,amp:3,edge:3});ctx.restore()});
})
// 4 ------------------------------------------------ the rain quits (still)
scene(4,(t,g)=>{const q=word(4,/quit/)-g.start,dry=ss(.7,4.2,t);sky(mix('#7FA9A8','#E79A55',dry),mix('#C9DDD0','#F1C182',dry));const sr=lerp(90,205,ss(1.2,4.5,t));shape(ell(760,lerp(760,430,ss(.9,3.6,t)),sr,sr,46),mix('#F6E3B0','#F6C25C',dry),{seed:4,edge:8,amp:4});
 for(let i=0;i<14;i++){const a=i/14*TAU+t*.05,k=ss(1.8,3.8,t);if(k>0)at(760,lerp(760,430,ss(.9,3.6,t)),a,1,()=>shape([[sr+30,-15],[sr+30+95*k,0],[sr+30,15]],C.lorange,{seed:40+i,sh:.5}))}
 if(t<q+.25){const r=rng(3);for(let i=0;i<46;i++){const x=r()*1150-30,sp=900+r()*300,y=((r()*1500+t*sp)%1100)+230;if(t<q-.1||y>500+(t-q)*2200)shape([[x,y],[x+9,y+1],[x-6,y+58],[x-14,y+56]],'#B7D6D2',{seed:60+i,amp:.8,edge:1,sh:.25,tex:.4})}}
 shape(spline([[-60,1010],[200,900],[470,960],[720,860],[1140,960],[1200,1400],[-60,1400]],6),mix('#6F9A8C','#B9774A',dry),{seed:18});
 for(let i=0;i<4;i++){const x=[90,350,640,900][i],c=[C.cream,C.lteal,C.paper,C.lorange][i];shape(rect(x,985,190,170),c,{seed:21+i});shape([[x-22,1000],[x+95,905],[x+212,1000]],[C.red,C.asph,C.orange,C.dteal][i],{seed:25+i});shape(rect(x+70,1070,50,86),C.dbrown,{seed:29+i,sh:.3})}
 shape(rect(-40,1140,W+80,900),mix(C.green,'#C39A58',dry),{seed:33,amp:6,edge:6});
 for(let i=0;i<46;i++){const r=rng(i+9),x=r()*W,y=1175+r()*240,b=ss(1+r()*2,3+r()*2,t);at(x,y,(r()-.5)*.4+b*(r()<.5?-1:1)*.85,1,()=>shape([[-8,0],[0,lerp(-58,-44,b)],[8,0]],mix('#8FAE62','#9A7440',b),{seed:70+i,amp:1.2,edge:1.4,sh:.35,step:8}))}
 [[210,360,1.15,0],[560,300,1.25,1],[900,380,1.1,2],[380,560,.95,3],[760,600,1,4]].forEach(([x,y,s,i])=>{const st=q-.25+i*.33,k=cl((t-st)/.7),e=k*k;if(k<1)at(x+Math.sin(t*1.3+i)*8+e*160,y-e*900,e*(i%2?1.3:-1.1),[s*(1-.35*Math.sin(k*3)),s],()=>shape(spline([[-150,40],[-170,-10],[-104,-60],[-46,-52],[4,-104],[84,-84],[104,-36],[166,-20],[156,40]],6),mix('#E9EEE2','#B9C4C0',i%2*.6),{seed:50+i,amp:4,edge:6,sh:1.3}))});
 const a=word(4,/’76/)-g.start,b=word(4,/’77/)-g.start,c=word(4,/driest/)-g.start;card(300,420,470,236,-.06,pop(a-.05,t,.28),C.cream,730,()=>text('1976',0,6,158,C.red));card(372,680,470,236,.04,pop(b-.05,t,.28),C.lorange,733,()=>text('1977',0,6,158,C.dark));
 card(530,1272,930,124,-.012,pop(c,t,.3),C.dteal,736,()=>text('driest pair of years, 20th century',0,4,46,C.cream,'label'))})
// 5 ------------------------------------------------ yard after yard (stand-in)
scene(5,(t,g)=>{const pan=ss(1.1,5.1,t);sky('#E9A45F','#F0C58B');shape(ell(800,330-pan*70,125,125),'#F8D27A',{seed:5,edge:7});
 const pitch=lerp(215,500,pan),y0=lerp(1400,1590,pan),ys=[y0];for(let r=1;r<8;r++)ys.push(ys[r-1]-pitch*Math.pow(.74,r));
 for(let r=7;r>=0;r--){const sc=Math.pow(.74,r),y=ys[r];at(W/2,y,0,sc,()=>{const w=W/sc+300;shape(rect(-w/2,-40,w,900),mix('#C59C5C','#D9AE74',r/6),{seed:300+r,amp:5,edge:5});for(let k=-Math.ceil(w/180);k<=Math.ceil(w/180);k++)shape(rect(k*88-41,-190+(k&3)*6,80,190),mix(k&1?C.cream:C.paper,'#E7B27A',r*.085),{seed:320+r*30+((k+60)%29),amp:2.4,edge:3,sh:.6});
  const n=r<2?1:r<4?2:3;for(let i=0;i<n;i++){const cx=(i-(n-1)/2)*860+(r%2?70:-60);const p=spline([[-330,60],[-270,-60],[-60,-34],[130,-78],[320,20],[250,150],[20,132],[-220,172]].map(q=>[cx+q[0]*1.08,q[1]*.62+135]),6);const sc2=(k,dy)=>p.map(q=>[(q[0]-cx)*k+cx,(q[1]-165)*k+165+dy]);shape(sc2(1.09,0),'#F7EEDB',{seed:340+r*5+i,edge:4});shape(p,C.teal,{seed:350+r*5+i,sh:0,edge:1});[['#A2947C',.95,7],['#BFB197',.84,15],['#D8CCB4',.68,23],['#E9DFCB',.48,30]].forEach(([c,k,d],z)=>shape(sc2(k,d),c,{seed:360+r*7+z,edge:1.5,sh:.3}));for(let l=0;l<5;l++){const rr=rng(l+r*9+i);at(cx-190+rr()*380+Math.sin(t*2+l)*26,160+rr()*46,rr()*6+t*(rr()-.5)*3,1,()=>shape([[-17,0],[0,-9],[19,0],[0,9]],[C.orange,C.brown,C.red][l%3],{seed:380+l,amp:1.5,edge:1.5,sh:.4,step:7}))}}
  if(r===1||r===3||r===4)palm(r===3?-w/2+400:w/2-(r===4?760:330),-20,330,.95,390+r*12)})}
 // tap in the foreground, closes on "cut back"
 const off=ss(1.35,2.3,t),ox=-off*760,cut=word(5,/cut/)-g.start,turn=ss(cut-.1,cut+.6,t);if(off<1)at(ox,0,0,1,()=>{shape(ribbon([[-60,560],[330,560]],96),C.asph,{seed:270,edge:5,sh:1.6});shape(ribbon(spline([[300,560],[420,565],[452,650],[452,720]],6,false),88),C.asph,{seed:271,edge:5,sh:1.4});shape(rect(398,700,108,40),mix(C.asph,C.cream,.3),{seed:272,edge:4});shape(rect(270,430,44,110),mix(C.asph,C.cream,.2),{seed:273});at(292,420,turn*4.4,1,()=>{for(let i=0;i<4;i++)at(0,0,i*TAU/4,1,()=>shape(spline([[0,-24],[96,-36],[122,0],[96,36],[0,24]],5),C.red,{seed:274+i,edge:4}));shape(ell(0,0,30,30,16),C.cream,{seed:279})});
  if(turn<.95)shape(ribbon([[452,742],[450+Math.sin(t*30)*3,1000],[452,1300]],u=>lerp(52,60,u)*(1-turn)),'#8FC3BE',{seed:281+BOIL,amp:4,edge:4,sh:.6});const d=t-(cut+.62);if(d>0){const y=752+Math.min(1,d/.55)**2*620;if(y<1360)shape(spline([[452,y-46],[476,y+4],[452,y+32],[428,y+4]],6),'#8FC3BE',{seed:285,edge:4})}})})
// 6 ------------------------------------------------ carving (controlled 3D)
const RIDES=[[ridePath(2.55,1.62,3.5,-4.6),0],[ridePath(2.55,-.30,3.4,4.6),1.05],[ridePath(2.55,1.66,3.75,-4.4),2]];
scene(6,(t,g)=>{const drop=word(6,/They/)-g.start-.25,sf=word(6,/Surfers/)-g.start,k=ss(drop-.3,6.2,t);setCam([lerp(2,2.35,k),lerp(-3.75,-3.5,k),lerp(1.2,1.3,k)],[lerp(3.35,3.6,k),1.5,lerp(1.62,1.52,k)],1120);
 sky('#EFA45C','#F3E3C8');const sun=pj([15,30,11]);shape(ell(sun[0],sun[1],115,115),'#F9D57F',{seed:6,edge:7});
 for(const[x,h,sd]of[[1.5,4.4,410],[7.4,4.6,425]]){const a=pj([x,8.6,T0]),b=pj([x,8.6,T0+h]);palm(a[0],a[1],a[1]-b[1],.95,sd)}
 // three heads over the fence, then they drop in
 const ring=(r,th,z)=>pj([r*Math.cos(th),r*Math.sin(th),z]);
 [0,1,2].forEach(i=>{const a=pop([sf-.95,sf-.7,sf-.45][i],t,.35)*(1-ss(drop-.12,drop+.1,t));if(a>0){const q=ring(6.75,[1.38,1.14,.92][i],T0+1.25);at(q[0],q[1]+(1-a)*330,Math.sin(t*4+i)*.03,1.32,()=>{shape(spline([[-70,40],[-54,-10],[54,-10],[72,40],[80,260],[-80,260]],5),TEES[i][0],{seed:460+i});lionHead(0,-54,1.05,450+i*40,LC[i])})}});
 for(let i=0;i<34;i++){const A=2.545-i*.095,B=A-.09,h=T0+1.3+(i&1)*.05,q=[ring(6.6,A,h),ring(6.6,B,h),ring(6.6,B,T0),ring(6.6,A,T0)];if(q[2][2]>1)shape([q[0],q[1],[q[2][0],q[2][1]+30],[q[3][0],q[3][1]+30]].map(v=>[v[0],v[1]]),i&1?C.cream:C.paper,{seed:470+i,sh:.6})}
 drawBowl();const on=RIDES.map(([p,d],i)=>({p,i,tt:(t-drop-d)*.82})).filter(r=>r.tt>0).map(r=>({...r,o:rideAt(r.p,r.tt)}));
 on.forEach(r=>drawTrail(r.p,r.tt,C.lteal,490+r.i));on.sort((a,b)=>pj(b.o.p)[2]-pj(a.o.p)[2]).forEach(r=>drawRider(r.o,495+r.i*7,()=>lionRide(r.i,Math.sin(t*9+r.i)*.02)));
 card(300,236,470,74,-.012,pop(.2,t,.3),C.dark,740,()=>text('Illustrated reconstruction',0,3,31,C.cream,'label'))})
// 7 ------------------------------------------------ check the dates (diagram)
scene(7,(t,g)=>{sky('#A9764B');shape(rect(-20,-20,W+40,H+40),'#B98556',{seed:7,sh:0});for(let i=0;i<150;i++){const r=rng(i+77);const lt=r()<.5;face(ell(r()*W,r()*H,4+r()*7,2+r()*4,8,r()*3),lt?'#AB7A4E':'#C39364')}
 const a=word(7,/Tony/)-g.start,b=word(7,/’76/)-g.start,c=SH[6].sents[2].start-g.start,d=word(7,/’77/)-g.start;const f=ss(c-.5,c+.5,t),z=lerp(1.07,1,t/9)+.03*Math.sin(f*Math.PI);
 at(W/2,700,0,z,()=>{ctx.translate(-W/2-lerp(-26,26,f),-700);shape(rect(110,176,860,104),C.dteal,{seed:745,edge:5});text('Which came first?',540,230,60,C.cream);
 // string timeline
 const st=spline([[-60,392],[290,424],[540,436],[800,424],[1150,388]],8,false);line(st,9,'#5A2E22',.35);line(st.map(p=>[p[0],p[1]-4]),7,C.red);
 const pin=(x,y,cc)=>{shape(ell(x,y,20,20,14),cc,{seed:748+x|0,edge:2,sh:1,step:6});face(ell(x-6,y-6,4,4,10),'#FFFFFF')};
 const p1=pop(a-.1,t,.32),p2=pop(c+.1,t,.32),sw=Math.sin(t*2.1)*.008;
 at(300,424,-.035+sw,p1,()=>{shape(rect(-215,-4,430,560),C.cream,{seed:750,edge:6,amp:3,sh:1.4});shape(rect(-190,24,380,440),C.lorange,{seed:751,sh:.3});ctx.save();ctx.beginPath();ctx.rect(-188,26,376,436);ctx.clip();shape(ell(95,110,62,62),'#F8DB8E',{seed:752});const wl=[];for(let i=0;i<=16;i++){const u=i/16*Math.PI/2;wl.push([-190+Math.sin(u)*290,470-(1-Math.cos(u))*215])}[0,1,2,3].forEach(k=>shape(wl.map(p=>[p[0]+k*34,p[1]+k*30]).concat([[260,255+k*30],[260,520],[-200,520]]),mix('#F5EBD6','#A89A80',k/3),{seed:753+k,sh:.4}));shape(rrect(84,238,150,26,10),C.teal,{seed:758,sh:.4});
  const fl=.04*Math.sin(t*3);at(36,172,-1.02+fl,.62,()=>board({l:290,seed:340}));at(36,172,-1.02+fl,.62,()=>{shape(spline([[-46,-6],[-58,-66],[-10,-118],[36,-150],[60,-126],[34,-84],[46,-44],[62,-6],[34,-4],[8,-50],[-18,-4]],6),C.dark,{seed:760,amp:1.6});shape(ell(66,-164,28,28,16),C.dark,{seed:761});shape(ribbon(spline([[20,-124],[-50,-138],[-96,-112]],5,false),19),C.dark,{seed:762,sh:.4});shape(ribbon(spline([[34,-120],[92,-104],[128,-124]],5,false),19),C.dark,{seed:763,sh:.4})});ctx.restore();
  text('magazine cover',0,508,38,C.asph,'label')});if(p1>0)pin(300,420,C.dteal);
 card(300,1030,430,120,-.05,pop(b-.12,t,.3),C.red,765,()=>text('Oct 1976',0,4,86,C.cream));
 at(788,424,.03-sw,p2,()=>{shape(rect(-190,-4,380,440),'#FBF1DB',{seed:770,edge:6,amp:3,sh:1.4});shape(ell(0,175,128,128,40),C.red,{seed:772,sh:0,edge:0,tex:0});});
 at(788,424,.03-sw,p2,()=>{shape(ell(0,175,108,108,40),'#FBF1DB',{seed:773,sh:0,edge:0});shape(spline([[0,84],[60,184],[46,244],[0,264],[-46,244],[-60,184]],7),C.teal,{seed:774,sh:.4});shape(ribbon([[-82,252],[82,98]],24),C.red,{seed:775,sh:.4,edge:0});text('water order',0,374,44,C.asph,'label')});if(p2>0)pin(788,420,C.yellow);
 card(788,906,300,120,.045,pop(d-.12,t,.3),C.dteal,777,()=>text('1977',0,4,92,C.cream))});
 const e=ss(.05,.7,t),pt=ss(c-.2,c+.5,t);at(lerp(470,585,pt),lerp(2160,1790,e)+Math.sin(t*2.4)*5,0,1.02,()=>{dewey({arm:lerp(-1.05,-.72,pt)+Math.sin(t*3)*.03,head:-.16+.05*Math.sin(t*1.7),look:.7,hold:false,blink:t%2.9>2.78});ctx.save();ctx.translate(-28,-388);ctx.rotate(lerp(-1.05,-.72,pt)+Math.sin(t*3)*.03);ctx.translate(236,0);ctx.rotate(.25);shape(rect(-34,-11,92,22),C.dbrown,{seed:780,sh:.7});shape(ell(122,0,76,76,34),C.asph,{seed:781,edge:3});ctx.globalAlpha=.92;shape(ell(122,0,58,58,30),'#CFE4DD',{seed:782,edge:0,sh:0});line([[92,-26],[112,-42]],9,'#ffffff',.8);ctx.restore()})})
// 8 ------------------------------------------------ the gate (stand-in)
scene(8,(t,g)=>{const op=word(8,/opened/)-g.start,o=ss(op-.05,op+.75,t),dusk=.78;const cx=560,cy=1040;yard(dusk,0);poolTop(cx,cy,500,285,dusk,120);const roll=ss(op+1.15,op+2.2,t),drop=ss(op+.72,op+.95,t);
 const bx=690+roll*70,by=1010+roll*0;const X=420;at(X,1190,0,.92,()=>dewey({arm:lerp(.62,-.1,ss(op+.5,op+.75,t)),head:lerp(-.02,.12,o),look:.6,hold:drop<=0,blink:t%2.6>2.48}));if(drop>0){const y=lerp(960,1176,drop*drop);const u=ss(op+1.05,op+2.3,t);at(lerp(620,790,u),y+Math.sin(u*Math.PI)*60-u*20,lerp(-.5,0,drop)+Math.sin(u*Math.PI*1.4)*-.12,.86,()=>board({l:320}))}
 // fence and gate in front
 const plank=(x,i,w=86)=>shape(rect(x,560+(i%3)*9,w-6,1500),i%2?'#A06A4C':'#8C5A42',{seed:600+i,amp:3,edge:4,sh:.8});const gx=170,gw=740,s=lerp(1,.1,o);
 for(let i=0;i<3;i++)plank(-70+i*84,i);for(let i=0;i<3;i++)plank(gx+gw+16+i*84,i+4);
 const post=x=>shape(rect(x,505,42,1500),C.dbrown,{seed:620+(x|0),edge:4});
 at(gx,0,0,[s,1],()=>{for(let i=0;i<9;i++)plank(i*82,i+10,84);for(const y of[660,1150])shape(rect(0,y,gw,54),C.dbrown,{seed:630+y,edge:4});});post(gx-30);post(gx+gw-6);
 if(s>.98)shape(ell(gx+gw-70,960,26,26,16),C.yellow,{seed:640,edge:3});
 const N=.25,no=SH[7].sents[0].start-g.start;if(o<.55){at(gx,0,0,[s,1],()=>{at(370,900,0,.8,()=>titleCard(TITLE,0,0,1,-.01,705));const st=pop(word(8,/not/)-g.start-.08,t,.24);if(st>0)at(370,1000,-.13,st,()=>{shape(rect(-345,-84,690,168),C.red,{seed:641,edge:7,sh:1.4});text('not on its own',0,4,84,C.cream)})})}
 // three causes on a line
 const ln=spline([[-40,205],[540,262],[1120,205]],10,false);line(ln,8,'#2A1A1A',.35);line(ln.map(p=>[p[0],p[1]-4]),6,C.cream);const it=[['Surfers','the style',C.lorange,C.dark,SH[7].sents[1]],['Pools','the curve',C.lteal,C.dark,SH[7].sents[2]],['Drought','the open gate',C.cream,C.red,SH[7].sents[3]]];it.forEach(([a,b,bg,fg,q],i)=>{const x=[204,540,872][i],p=pop(q.start-g.start-.06,t,.28),y=[232,258,232][i];if(p>0){at(x,y,(i-1)*-.03+Math.sin(t*2+i)*.012,p,()=>{shape(rect(-158,6,316,206),bg,{seed:650+i,edge:6,amp:3,sh:1.2});text(a,0,84,i===2?62:70,fg);text(b,0,158,34,C.asph,'label');shape(rect(-13,-26,26,58),C.brown,{seed:655+i,sh:.6})})}})})

// ------------------------------------------------ sound. See references/animation-guide.md for the effect names
{const at=(n,re,k)=>word(n,re,k),S=n=>SH[n-1].start,E=n=>SH[n-1].end,pull=SH[0].sents[1].start;
 cue(.02,'paper',{gain:.4});cue(.14,'thump',{gain:.22});cue(pull+.05,'thump',{gain:.32});for(let k=0;k<9;k++)cue(pull+.02+k*.028,'tick',{gain:.1,pan:.1,pitch:2300});cue(pull+.15,'drain',{gain:.13,dur:E(1)-pull-.15});
 for(let k=0;k<30;k++)cue(S(2)+.4+Math.pow(k/30,.8)*3.9,'bubble',{gain:.055,pan:Math.sin(k*2.4)*.7,pitch:420+k%7*75});cue(at(2,/150,000/)-.1,'paper',{gain:.4});cue(at(2,/150,000/)+.55,'thump',{gain:.2});
 cue(S(3)+.15,'paper',{gain:.35});cue(S(3)+.65,'paper',{gain:.25});cue(at(3,/wave/)-1.7,'surf',{gain:.17,dur:3.4});
 const q=at(4,/quit/);cue(S(4),'rain',{gain:.075,dur:q-S(4)+.12});for(let k=0;k<5;k++)cue(q-.25+k*.33,'whoosh',{gain:.13,pan:[-.5,0,.5,-.3,.3][k]});cue(q+.8,'wind',{gain:.055,dur:E(4)-q-.8});for(const y of[/’76/,/’77/]){cue(at(4,y)-.05,'paper',{gain:.4});cue(at(4,y)-.02,'thump',{gain:.18})}cue(at(4,/driest/),'paper',{gain:.35});
 const c=at(5,/cut/);cue(S(5),'tap',{gain:.075,dur:c+.55-S(5)});cue(c-.1,'squeak',{gain:.022});cue(c+1.15,'drip',{gain:.17,pan:.1});cue(c+1.2,'wind',{gain:.05,dur:E(5)-c-1.2});for(let k=0;k<12;k++)cue(c+1.6+k*.19,'rustle',{gain:.025,pan:Math.sin(k*3)*.8});
 const sf=at(6,/Surfers/),d=at(6,/They/)-.25;[.95,.7,.45].forEach((a,k)=>cue(sf-a,'bubble',{gain:.12,pan:(k-1)*.3,pitch:420+90*k}));[[0,0,-.7],[1.05,-.5,.4],[2,.1,-.5]].forEach(([l,a,b])=>cue(d+l,'roll',{gain:.15,dur:Math.min(2,E(6)-d-l),pan:a,panTo:b}));
 for(const x of[at(7,/Tony/)-.1,SH[6].sents[2].start+.1]){cue(x,'paper',{gain:.42});cue(x+.09,'tick',{gain:.22,pitch:1100})}for(const x of[at(7,/’76/)-.12,at(7,/’77/)-.12]){cue(x,'paper',{gain:.38});cue(x+.02,'thump',{gain:.2})}
 const no=at(8,/not/)-.08,op=at(8,/opened/);cue(no,'thump',{gain:.45});cue(no,'paper',{gain:.3});[1,2,3].forEach(i=>{const x=SH[7].sents[i].start;cue(x-.04,'paper',{gain:.35});cue(x,'tick',{gain:.14,pitch:1900})});cue(op-.03,'creak',{gain:.05,pan:-.4});cue(op+.95,'clack',{gain:.34,pan:.1});cue(op+1.12,'roll',{gain:.11,dur:1,pan:.35});
 // an original plucked-string bed: chords as [bass note, [three notes]], in MIDI numbers
 music({bpm:104,bars:[[40,[64,67,71]],[40,[64,67,71]],[43,[62,67,71]],[45,[64,69,72]]],melodyFrom:S(2),rest:[[S(4)+1,E(4)]],end:op+.05,lastChord:op+.95,last:[40,52,59,64,67,76]})}
