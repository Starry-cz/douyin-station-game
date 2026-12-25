#!/usr/bin/env node
// 独立的实时抽测。只记录真实页面时间、事件和帧回调，不改变游戏的时钟、状态或计分。
const {writeFileSync}=require('node:fs');
const {join,resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {parseArgs}=require('node:util');
const assert=require('node:assert/strict');
const {browserFor}=require('./doctor.cjs');
const {openBatch,selection}=require('./batch.cjs');
const p95=values=>+values.slice().sort((a,b)=>a-b)[Math.ceil(.95*values.length)-1].toFixed(2);

async function measure(browser,file,meta,size,ms){
 const [width,height]=size.split('x').map(Number);
 const page=await browser.newPage({offline:true,hasTouch:true,deviceScaleFactor:2,viewport:{width,height}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/i.test(r.url()))errors.push('外部请求')});
 try{
   await page.addInitScript(()=>{
     const samples=window.arcadeFrameSamples={frame:[],firstRelease:null,cost:null};
     function next(){
       const t=performance.now();
       if(samples.firstRelease!==null&&samples.cost===null)samples.cost=t-samples.firstRelease;
       samples.frame.push(t);
       requestAnimationFrame(next);
     }
     addEventListener('pointerup',()=>samples.firstRelease??=performance.now(),{capture:true});
     requestAnimationFrame(next);
   });
   await page.goto(pathToFileURL(file).href,{waitUntil:'load',timeout:15000});
   const readyMs=await page.evaluate(async()=>{
     await window.gameAssetsReady;
     return Math.round(performance.now()*100)/100;
   });
   const view=await page.locator('#field').boundingBox();
   const before=await page.evaluate(()=>JSON.parse(window.render_game_to_text()));
   assert.ok(!before.active&&!before.score&&!before.paused,'开局已计分或暂停');
   await page.touchscreen.tap(view.x+view.width*meta.probe[0]/390,view.y+view.height*meta.probe[1]/430);
   await page.waitForFunction(ms=>{
     const s=window.arcadeFrameSamples;
     return s.cost!==null&&s.frame.at(-1)-s.firstRelease>=ms;
   },ms,{timeout:ms+5500});
   const out=await page.evaluate(()=>{
     const s=window.arcadeFrameSamples,frames=s.frame.filter(t=>t>=s.firstRelease);
     const steps=frames.slice(1).map((v,i)=>v-frames[i]);
     const state=JSON.parse(window.render_game_to_text());
     return {steps,nextFrameMs:+s.cost.toFixed(2),actions:state.actions,active:state.active,
       hint:state.hint,shown:state.time,paused:state.paused};
   });
   assert.ok(out.active&&out.actions===1&&!out.paused&&out.shown>0,'首触或时钟未生效');
   assert.ok(out.steps.length>=3,'帧样本太少');
   assert.ok(!errors.length,errors.join(' '));
   return {id:meta.id,size,readyMs,nextFrameMs:out.nextFrameMs,frames:out.steps.length+1,frameP95Ms:p95(out.steps),
     over50ms:out.steps.filter(x=>x>50).length,hint:out.hint};
 }finally{await page.close()}
}

async function live(v){
 const dir=resolve(v.dir||'本地构建'),pack=openBatch(dir);
 const engine=v.engine||'chromium',size=v.size||'390x844',ms=Number(v.ms||1400);
 assert.ok(/^\d{3,4}x\d{3,4}$/.test(size)&&Number.isInteger(ms)&&ms>=500&&ms<=60000,'--size 390x844，--ms 为 500 至 60000');
 const browser=await browserFor(engine).launch();
 const rows=[],report={engine,version:browser.version(),size,ms,dpr:2,seed:pack.seed,
   note:'桌面浏览器离线、串行、实时抽样。首屏从导航开始到测试端确认资源就绪，响应为 pointerup 到下一次帧回调，不含真实触屏、显示和平台开销。',rows};
 try{
   for(const m of selection(pack.games,v.ids)){
     try{
       const r=await measure(browser,join(dir,'games',m.id+'.html'),m,size,ms);
       rows.push(r);console.log('PASS',r.id,r.readyMs,r.nextFrameMs,r.frameP95Ms);
     }catch(e){rows.push({id:m.id,error:e.message.slice(0,300)});console.error('FAIL',m.id,e.message.slice(0,300))}
   }
 }finally{await browser.close()}
 const ok=rows.filter(x=>!x.error);report.passed=ok.length;
 if(ok.length)report.summary={readyP95Ms:p95(ok.map(x=>x.readyMs)),nextFrameP95Ms:p95(ok.map(x=>x.nextFrameMs)),
   worstFrameP95Ms:Math.max(...ok.map(x=>x.frameP95Ms)),over50ms:ok.reduce((s,x)=>s+x.over50ms,0)};
 if(v.out)writeFileSync(v.out,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 console.log(report.passed+'/'+rows.length,report.summary);
 return report;
}
module.exports={live};
if(require.main===module)(async()=>{
 const {values:v}=parseArgs({options:{dir:{type:'string'},engine:{type:'string'},ids:{type:'string'},size:{type:'string'},ms:{type:'string'},out:{type:'string'},help:{type:'boolean'}}});
 if(v.help)return console.log('node scripts/live-batch.cjs --dir 试玩目录 [--engine chromium] [--ids id,id] [--size 390x844] [--ms 1400] [--out 报告.json]');
 const report=await live(v);
 if(report.passed!==report.rows.length)process.exitCode=1;
})().catch(e=>{console.error(e.message);process.exitCode=1});
