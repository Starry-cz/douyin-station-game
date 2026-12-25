#!/usr/bin/env node
// 用同种子、同一虚拟时间的无输入局作对照，隔离首击与自发动画。只采样本地游戏画布，不采集玩家数据。
const fs=require('node:fs');
const {join,resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {parseArgs}=require('node:util');
const assert=require('node:assert/strict');
const {browserFor}=require('./doctor.cjs');
const {openBatch,selection}=require('./batch.cjs');
const {get,loadPage}=require('./play-batch.cjs');

async function snap(page){
 const image=await page.evaluate(()=>{
   const src=document.querySelector('#field'),c=src.getContext('2d');
   const a=c.getImageData(0,0,src.width,src.height).data;
   let s='';
   for(let y=0;y<215;y++)for(let x=0;x<195;x++){
     const i=(Math.floor((y+.5)*src.height/215)*src.width+Math.floor((x+.5)*src.width/195))*4;
     const alpha=a[i+3]/255;
     s+=String.fromCharCode(a[i]*alpha,a[i+1]*alpha,a[i+2]*alpha,a[i+3]);
   }
   return btoa(s);
 });
 const state=await get(page);
 return {pixels:Buffer.from(image,'base64'),state};
}
function count(a,b){
 const A=a.pixels,B=b.pixels;
 assert.equal(A.length,195*215*4);assert.equal(A.length,B.length);
 assert.ok(Math.abs(a.state.t-b.state.t)<.00001,'取样时钟不同步');
 assert.equal(a.state.round,b.state.round,'对照局号不一致');
 let n=0;
 for(let i=0;i<A.length;i+=4)
   if(Math.abs(A[i]-B[i])>=20||Math.abs(A[i+1]-B[i+1])>=20||Math.abs(A[i+2]-B[i+2])>=20||Math.abs(A[i+3]-B[i+3])>=20)n++;
 return n;
}
async function run(browser,dir,m,feed){
 const url=pathToFileURL(join(dir,'games',m.id+'.html')).href+(feed?'?feed=1':'');
 const page=await browser.newPage({offline:true,hasTouch:true,viewport:{width:390,height:844}});
 const issues=[];page.on('pageerror',e=>issues.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url()))issues.push('外部请求')});
 try{
   const start=Date.UTC(2026,1,1);await page.clock.install({time:new Date(start)});await page.clock.pauseAt(new Date(start+1500));
   const [x,y]=feed?[195,215]:m.probe;
   // 对照先跑，避免一次实际操作消耗存档局号。两次都在开局 96ms 时开始观察。
   async function sample(touch){
     await loadPage(page,url);
     const before=await snap(page);
     if(touch){
       const box=await page.locator('#field').boundingBox();
       await page.touchscreen.tap(box.x+x*box.width/390,box.y+y*box.height/430);
     }
     const immediate=await snap(page);await page.clock.fastForward(160);
     const after=await snap(page);return {before,immediate,after};
   }
   const idle=await sample(false),active=await sample(true);
   const control=count(idle.before,active.before),now=count(idle.immediate,active.immediate),later=count(idle.after,active.after);
   assert.equal(active.after.state.actions,1,'首击未收到一次输入 '+m.id);
   assert.deepEqual(issues,[]);
   return {id:m.id,title:m.title,scene:feed?'预演':'详情',point:[x,y],control,now,later,
     hint:active.after.state.hint,review:control>0?'初始画面不一致':!now&&!later?'无可见差异':Math.max(now,later)<24?'差异较小':'有差异'};
 }finally{await page.close()}
}
async function main(v){
 assert.ok(v.dir&&v.out,'请用 --dir 指定本地试玩目录，用 --out 指定新报告名');
 const dir=resolve(v.dir),file=resolve(v.out),pack=openBatch(dir),engine=v.engine||'chromium';
 assert.ok(!fs.existsSync(file),'首击报告已存在，请另存');
 const b=await browserFor(engine).launch(),rows=[],list=selection(pack.games,v.ids);
 try{
   for(const m of list)for(const feed of [false,true]){
     const r=await run(b,dir,m,feed);rows.push(r);
     console.log(r.id,r.scene,r.control,r.now,r.later,r.review);
   }
   const review=rows.filter(r=>r.review!=='有差异').map(r=>r.id+' '+r.scene);
   const report={engine,version:b.version(),seed:pack.seed,grid:[195,215],startMs:96,delayMs:160,channelDelta:20,
     note:'仅测指定位置一次轻触与静置的画布差异，不含外部文字。差异小须看提示、触点和正确手势。独立于留存与真人可懂度。',review,rows};
   fs.writeFileSync(file,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
   console.log('已测',rows.length,'个入口，需复看',review.length,review.join('、'));
 }finally{await b.close()}
}
module.exports={count};
if(require.main===module)(async()=>{
 const {values:v}=parseArgs({options:{dir:{type:'string'},out:{type:'string'},engine:{type:'string'},ids:{type:'string'},help:{type:'boolean'}}});
 if(v.help)return console.log('node scripts/first-touch.cjs --dir 本地试玩 --out 新报告.json [--ids id,id] [--engine chromium 或 webkit]');
 await main(v);
})().catch(e=>{console.error(e.stack||e);process.exitCode=1});
