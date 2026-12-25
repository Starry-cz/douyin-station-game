#!/usr/bin/env node
// 真实打开导出的本地手册，离线检查窄屏、筛选、图像和相邻游戏入口。
const fs=require('node:fs');
const {resolve,join}=require('node:path');
const {pathToFileURL}=require('node:url');
const {parseArgs}=require('node:util');
const assert=require('node:assert/strict');
const {browserFor}=require('./doctor.cjs');
const {load}=require('./cases.cjs');

async function check(v,engine){
 const data=load(v.add),file=resolve(v.html),target=v.evidence?resolve(v.evidence):null;
 if(target)fs.mkdirSync(target,{recursive:true});
 const b=await browserFor(engine).launch();
 try{
   const p=await b.newPage({offline:true,hasTouch:true});p.setDefaultTimeout(7000);
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
   const url=pathToFileURL(file).href;
   for(const width of [1380,390,320,768]){
     await p.setViewportSize({width,height:width>900?970:844});
     await p.goto(url);
     assert.deepEqual(errors,[]);
     assert.equal(await p.locator('article').count(),data.lessons.length+1);
     await p.evaluate(()=>Promise.all([...document.images].map(im=>im.decode())));
     for(const pane of ['lessons','cases','lab']){
       const button=p.locator('[data-pane='+pane+']');
       if(pane==='lab'&&!await button.isVisible())continue;
       await button.click();assert.ok(await p.isVisible('#'+pane));
       if(pane==='cases'){
         const count=()=>p.locator('details').count();
         assert.equal(await count(),data.rows.length);
         await p.selectOption('#platform','小红书');
         assert.equal(await count(),data.rows.filter(r=>r.platform==='小红书').length);
         await p.fill('#q','开蚌');assert.ok(await count()>0);
         await p.locator('details summary').first().click();
         assert.equal(await p.locator('details[open] .info dt').count(),4);
         await p.fill('#q','无效输入测试-9-f3');assert.equal(await count(),0);
         await p.locator('#reset').click();
         await p.selectOption('#level','实玩');assert.equal(await count(),data.rows.filter(r=>r.level==='实玩').length);
         await p.locator('details summary').first().click();
       }
       if(pane==='lab'){
         assert.ok(await p.locator('#lab tbody tr').count()>=1);
         assert.ok(await p.locator('#lab .panel').count()>0);
       }
       await p.evaluate(()=>scrollTo(0,0));
       assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),pane+' 横向溢出 '+width);
       if(target&&(width===1380||width===390)){
         await p.screenshot({path:join(target,engine+'-'+pane+width+'.jpg'),type:'jpeg',quality:91});
         if(pane==='lab'&&await p.isVisible('#film'))await p.locator('#film').screenshot({path:join(target,engine+'-film'+width+'.jpg'),type:'jpeg',quality:92});
       }
     }
     console.log(engine,width,'通过');
   }
   if(await p.isVisible('#games')){
     const local=await p.locator('a[href]').evaluateAll(links=>links.filter(l=>l.protocol==='file:').map(l=>l.href));
     for(const link of new Set(local))assert.ok(fs.existsSync(new URL(link)),'缺本地链接 '+link);
     await p.locator('#games').click();await p.waitForSelector('#shuffle');assert.ok(await p.locator('article').count());
   }
   assert.deepEqual(errors,[]);
 }finally{await b.close()}
}
if(require.main===module)(async()=>{
 const {values:v}=parseArgs({options:{add:{type:'string',multiple:true},html:{type:'string'},engine:{type:'string'},evidence:{type:'string'},help:{type:'boolean'}}});
 if(v.help)return console.log('node scripts/test-study.cjs --html 观察手册.html [--add 新资料.json] [--engine chromium,webkit] [--evidence 目录]');
 assert.ok(v.html,'需要 --html 观察手册.html');
 for(const e of (v.engine||'chromium').split(','))await check(v,e);
})().catch(e=>{console.error(e.stack||e);process.exitCode=1});
