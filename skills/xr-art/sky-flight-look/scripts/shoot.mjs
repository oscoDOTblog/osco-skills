#!/usr/bin/env node
// Draw pictures of a page that offers window.draw(scene, frame) and window.ready (assets/starter.html does).
//   node shoot.mjs <page.html> <out folder> <scene>:<frame>[-<last>[/<step>]] ... [--size 1280x720] [--q 1]
// A run of frames becomes a film with:  ffmpeg -framerate 30 -pattern_type glob -i 'out/day_*.png' -pix_fmt yuv420p film.mp4
import {createRequire} from 'node:module';import {mkdirSync,writeFileSync,existsSync} from 'node:fs';import {resolve,join} from 'node:path';import {pathToFileURL} from 'node:url';import {execSync} from 'node:child_process';
const A=process.argv.slice(2),opt=(k,d)=>{const i=A.indexOf(k);return i<0?d:A.splice(i,2)[1];},[w,h]=opt('--size','1280x720').split('x').map(Number),q=opt('--q','1');
const [page,out,...jobs]=A;if(!page||!out||!jobs.length){console.error('usage: node shoot.mjs <page.html> <out folder> <scene>:<frame>[-<last>[/<step>]] ... [--size WxH] [--q 1]');process.exit(2);}
let pw;for(const base of [join(process.cwd(),'x.js'),import.meta.url,(()=>{try{return join(execSync('npm root -g').toString().trim(),'x.js');}catch{return null;}})()].filter(Boolean)){try{pw=createRequire(base)('playwright');break;}catch{}}
if(!pw){console.error('Playwright is missing: npm i playwright && npx playwright install chromium');process.exit(2);}
mkdirSync(out,{recursive:true});
const b=await pw.chromium.launch({args:['--use-angle='+(process.env.ANGLE||(process.platform==='darwin'?'metal':'swiftshader')),'--enable-unsafe-swiftshader','--ignore-gpu-blocklist']}),p=await b.newPage({viewport:{width:w,height:h}});p.setDefaultTimeout(600000);
const bad=[];p.on('pageerror',e=>bad.push(e.message));p.on('console',m=>m.type()==='error'&&bad.push(m.text()));
await p.goto(pathToFileURL(resolve(page)).href+`?run=0&ui=0&w=${w}&h=${h}&q=${q}`);
try{await p.waitForFunction(()=>window.ready===true||document.getElementById('err')?.textContent,null,{timeout:120000});}catch{bad.push('window.ready never came');}
if(!await p.evaluate(()=>window.ready===true)||bad.length){console.error('The page did not start:\n'+bad.join('\n'));await b.close();process.exit(1);}
for(const j of jobs){const m=/^(\w+):(\d+)(?:-(\d+)(?:\/(\d+))?)?$/.exec(j);if(!m){console.error('cannot read '+j);process.exitCode=1;continue;}
 for(let f=+m[2];f<=+(m[3]??m[2]);f+=+(m[4]??1)){const file=join(out,`${m[1]}_${String(f).padStart(5,'0')}.png`);if(m[3]&&existsSync(file))continue;const t=Date.now(),d=await p.evaluate(([s,f])=>{window.draw(s,f);return document.querySelector('canvas').toDataURL('image/png');},[m[1],f]);writeFileSync(file,Buffer.from(d.split(',')[1],'base64'));console.log(file,((Date.now()-t)/1000).toFixed(1)+' s');}}
await b.close();
