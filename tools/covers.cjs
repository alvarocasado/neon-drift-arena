// Makes the three covers: serve the repo on port 8124, then node tools/covers.cjs <folder> [map]. Needs Playwright.
// cars: number, metres forward, metres to the side, turn. If the game gets a new name, change the titles here.
const {chromium}=require('playwright');
const out=process.argv[2];
const C=[[0,8.6,0.2,-.3],[1,2.5,-4.2,-.05],[2,1.5,4.2,.05],[3,-5,.3,0]], T=[[0,9,0.1,-.3],[1,2,-2.9,-.05],[2,0,3.1,.05],[3,-9,-.2,0]];
const V={land:[1920,1080,{cars:C,fov:39,cam:[16.6,2,1.6],look:[4,0,1.7],top:5,size:10,title:'NEON DRIFT <i>ARENA</i>'}],
port:[800,1200,{cars:T,fov:56,cam:[17,1.8,2.7],look:[4,0,2.5],top:4,size:22,title:'NEON<br>DRIFT<br><i>ARENA</i>'}],
sq:[800,800,{cars:T,fov:42,cam:[17,1.8,2.1],look:[4,0,2.3],top:5,size:15.5,title:'NEON DRIFT<br><i>ARENA</i>'}]};
(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const places=[process.argv[3]||'sprint'];
await Promise.all(places.flatMap(pl=>Object.entries(V).map(async([n,[w,h,l]])=>{const p=await b.newPage({viewport:{width:w,height:h}});p.on('pageerror',e=>console.log(n,e.message));
await p.goto(`http://localhost:8124/tools/cover.html?place=${pl}&l=${encodeURIComponent(JSON.stringify(l))}`);await p.waitForFunction(()=>window.ready,null,{timeout:50000});await p.screenshot({path:`${out}/cover-${w}x${h}.png`})})));await b.close()})()
