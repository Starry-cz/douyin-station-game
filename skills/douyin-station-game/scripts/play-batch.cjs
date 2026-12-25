#!/usr/bin/env node
// 使用浏览器的真实指针、触摸及按钮重放；只读业务快照。虚拟时钟加速，不当作帧率或玩家数据。
const fs=require('node:fs');
const {resolve,join}=require('node:path');
const {pathToFileURL}=require('node:url');
const {parseArgs}=require('node:util');
const assert=require('node:assert/strict');
const {browserFor}=require('./doctor.cjs');
const {driver,sources,validateFinish}=require('./sim.cjs');
const {openBatch,plan,gallery,selection,bundle}=require('./batch.cjs');
const get=page=>page.evaluate(()=>JSON.parse(window.render_game_to_text()));
async function click(page,id,touch=false){
 const box=await page.locator('#'+id).boundingBox();
 assert.ok(box&&box.width>0&&box.height>0,'不可见按钮 '+id);
 await (touch?page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2):page.mouse.click(box.x+box.width/2,box.y+box.height/2));
}
async function checkLayout(page,ids){
 const {bad,scroll}=await page.evaluate(ids=>{
   const bad=[];
   for(const id of ids){
     if(id==='sound'&&JSON.parse(window.render_game_to_text()).hasAudio===false)continue;
     const el=document.getElementById(id),b=el.getBoundingClientRect();
     if(!b.width||!b.height||b.top<-.5||b.left<-.5||b.right>innerWidth+.5||b.bottom>innerHeight+.5||
         (el.tagName==='BUTTON'&&(b.width<43.9||b.height<43.9||b.right>innerWidth-43.5))||
         el.scrollWidth>el.clientWidth+2)bad.push([id,...[b.x,b.y,b.right,b.bottom].map(Math.round),el.scrollWidth-el.clientWidth]);
   }
   return {bad,scroll:document.documentElement.scrollWidth>innerWidth+1};
 },ids);
 assert.ok(!bad.length&&!scroll,'越界或溢出 '+JSON.stringify(bad));
}
async function loadPage(page,link){
 await page.goto(link,{waitUntil:'load',timeout:10000});
 assert.ok(await page.evaluate(()=>window.gameAssetsReady),'首帧初始化失败');
 const initial=await get(page);
 await page.clock.fastForward(96);
 return initial;
}
async function checkpoint(page,target,phase,id){
 if(!target)return;
 await page.screenshot({path:join(target,id+'-'+phase+'.jpg'),type:'jpeg',quality:86,timeout:7000});
}
async function card(page){
 const download=page.waitForEvent('download',{timeout:6000});
 await click(page,'save');const file=await download;
 try{
   const chunks=[];
   for await(const chunk of await file.createReadStream())chunks.push(chunk);
   const data=Buffer.concat(chunks);
   assert.ok(data.length>6000&&data.toString('ascii',1,4)==='PNG'&&data.readUInt32BE(16)===1170&&data.readUInt32BE(20)===2080,'结果卡生成异常');
   return data;
 }finally{await file.delete()}
}
async function replay(page,meta,folder,route){
 const play=require(sources(meta,folder).track);
 const b=await page.locator('#field').boundingBox();
 let st=await get(page),last='起点';
 const p=driver(route,async(k,x,y)=>{
   last=k+' '+[x,y].filter(v=>v!=null).join(',');
   if(k==='wait'){
     if(x>0)await page.clock.fastForward(Math.max(1,Math.round(x)));
   }else if(k==='option')await click(page,'option');
   else if(k==='cancel'){
     await page.dispatchEvent('#surface','pointercancel',{pointerType:'mouse',pointerId:1,isPrimary:true});
     await page.mouse.up();
   }else{
     await page.mouse.move(b.x+x*b.width/390,b.y+y*b.height/430);
     if(k==='down')await page.mouse.down();
     if(k==='up')await page.mouse.up();
   }
   st=await get(page);
 },()=>st);
 try{
   await play(p,meta.recipe);
   assert.ok(!p.pressed,'轨迹结束前必须松手或取消');
   validateFinish(route,st,p.checks);
 }catch(e){
   e.message+='，'+route+' 第 '+p.count+' 步 '+last+'，'+JSON.stringify({hint:st.hint,score:st.score,mode:st.mode,stats:st.stats}).slice(0,540);
   throw e;
 }
 return {route,actions:p.count,checks:p.checks.length,ending:st.result?.title||'',score:st.score,over:st.over};
}
async function run(browser,engine,meta,folder,options){
 const {dir,evidence,thumbs}=options;
 const url=pathToFileURL(join(dir,'games',meta.id+'.html')).href;
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,offline:true,acceptDownloads:true});
 const page=await context.newPage(),errors=[],warnings=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,250));if(m.type()==='warning')warnings.push(m.text().slice(0,250))});
 page.on('request',r=>{if(/^https?:/i.test(r.url()))external.push(r.url().slice(0,180))});
 const out={id:meta.id,title:meta.title,pass:false,errors,warnings,external};
 let phase='打开';
 try{
   assert.equal(fs.readFileSync(join(dir,'games',meta.id+'.html'),'utf8')===bundle(meta,folder,meta.seed),true,'产物和当前源码不同，请重建不可沿用旧证据');
   const base=Date.UTC(2026,1,1);
   await page.clock.install({time:new Date(base)});
   await page.clock.pauseAt(new Date(base+2000));
   const first=await loadPage(page,url+'?shelf=1');
   await checkLayout(page,['values','reset','sound','back','brand','field','hint']);
   const start=await get(page);
   assert.ok(start.id===meta.id&&!start.active&&!start.score&&!start.over&&!start.paused,'初始状态非法');
   const pixels=await page.evaluate(()=>{
     const el=document.querySelector('#field'),d=el.getContext('2d').getImageData(0,0,el.width,el.height).data;
     let n=0;const colors=new Set();
     for(let i=0;i<d.length;i+=260)if(d[i+3]>64){
       n++;colors.add((d[i]>>4)*256+(d[i+1]>>4)*16+(d[i+2]>>4));
     }
     return {n,colors:colors.size};
   });
   assert.ok(pixels.n>140&&pixels.colors>=5,'初始画面为空或绘制内容过少');
   out.canvas=pixels;
   await checkpoint(page,evidence,'ready',meta.id);
   if(thumbs){
     // 直接取透明首帧，避免卡片两翼与截图背景接缝。不含 HUD 和测试标记。
     const thumb=await page.evaluate(()=>{
       const c=document.createElement('canvas');c.width=468;c.height=516;
       c.getContext('2d').drawImage(document.querySelector('#field'),0,0,c.width,c.height);
       return c.toDataURL('image/webp',.89);
     });
     assert.ok(thumb.startsWith('data:image/webp;base64,'),'当前引擎不能导出封面');
     fs.writeFileSync(join(dir,'thumbs',meta.id+'.webp'),Buffer.from(thumb.split(',')[1],'base64'));
   }
   phase='静音与音效';
   assert.ok(start.muted&&!start.sounds);
   if(start.hasAudio===false){
     assert.ok(await page.locator('#sound').isHidden(),'无音效时应隐藏开关');
     out.audio='未提供音效，静音检查通过';
   }else{
     await click(page,'sound',true);
     await page.waitForFunction(()=>{
       const s=JSON.parse(window.render_game_to_text());return s.sounds>0||s.audioUnavailable;
     },null,{polling:30,timeout:4000});
     const audio=await get(page);
     if(audio.audioUnavailable){
       const missing=await page.evaluate(()=>!window.AudioContext&&!window.webkitAudioContext);
       assert.ok(missing&&audio.muted&&!audio.sounds,'音效解码或运行失败');
       out.audio='未通过，浏览器无 Web Audio 且不支持内嵌 WAV。已检查静音回退。';
       warnings.push(out.audio);
     }else{
       assert.ok(!audio.muted&&audio.sounds===1,'需要手势解锁声音与播放回执');
       out.audio='通过';
     }
   }
   phase='完成路线';
   out.win=await replay(page,meta,folder,'win');
   out.sounds=(await get(page)).sounds;
   await checkLayout(page,['result','same','again','save','ending','detail']);
   await page.clock.fastForward(1000);
   await checkpoint(page,evidence,'finish',meta.id);
   phase='成品卡';
   const data=await card(page);
   out.cardBytes=data.length;
   if(evidence&&options.cards)fs.writeFileSync(join(evidence,meta.id+'-card.png'),data);
   phase='同题再试';
   await click(page,'same',true);
   const retry=await get(page);
   assert.ok(!retry.active&&!retry.score&&retry.round===first.round&&retry.best===out.win.score,'同局重试丢分或没有重置');
   assert.deepEqual(retry.stats,first.stats,'同局重试的初始题面不同');
   await page.clock.fastForward(96);
   const echo=await replay(page,meta,folder,'win');
   assert.deepEqual(echo,out.win,'同局同一操作得出不同结算');
   out.same=true;
   phase='重开与成绩';
   await click(page,'again',true);
   const fresh=await get(page);
   assert.ok(fresh.round===2&&!fresh.active&&!fresh.score&&fresh.best===out.win.score,'重玩状态残留或最佳分变化');
   await page.clock.fastForward(900);
   const after=await get(page);
   assert.ok(!after.over&&!after.score&&!after.active,'重开后旧结算再次出现');
   await loadPage(page,url+'?shelf=1');
   const restored=await get(page);
   assert.equal(restored.best,out.win.score,'刷新后最佳分未恢复');
   assert.equal(restored.round,2,'刷新后重复第一盘，或仅浏览就消耗了下一局');
   assert.ok(restored.muted,'刷新后应保持静音');
   out.best=restored.best;
   phase='窄屏与另一条路线';
   await page.setViewportSize({width:320,height:568});
   await page.emulateMedia({reducedMotion:'reduce'});
   await page.clock.fastForward(120);
   // WebKit 切换后，新查询有时早于页面持有的 MediaQueryList 一个绘制周期。等页面也读到变化。
   await page.waitForFunction(()=>matchMedia('(prefers-reduced-motion: reduce)').matches&&
     JSON.parse(window.render_game_to_text()).reduced,null,{polling:30,timeout:2500});
   await checkLayout(page,['values','brand','field','hint','reset','back','sound']);
   if((await get(page)).option)await checkLayout(page,['option']);
   await checkpoint(page,evidence,'small',meta.id);
   out.other=await replay(page,meta,folder,'other');
   const bestAfterOther=Math.max(out.win.score,out.other.over?out.other.score:0);
   assert.equal((await get(page)).best,bestAfterOther,'第二局完成后最佳分不匹配');
   if(out.other.over)await checkLayout(page,['same','again','save','ending','detail']);
   assert.equal((await get(page)).sounds,0,'静音时播放了音效');
   phase='预演不点画面，直接进入';
   await loadPage(page,url+'?feed=1&shelf=1');
   await checkLayout(page,['field','hook','enter','leave']);
   const display=await page.evaluate(()=>{
     const zone=document.getElementById('field').getBoundingClientRect();
     return zone.bottom<=document.getElementById('hook').getBoundingClientRect().top+1;
   });
   assert.ok(display,'窄屏预演提示盖住画面');
   await click(page,'enter',true);
   const cold=await get(page);
   assert.ok(!cold.demo&&!cold.active&&cold.actions===0&&!cold.score,'直接进入被拦截或误计首击');
   out.direct=true;
   phase='推荐页单击预演';
   await page.setViewportSize({width:375,height:812});
   await page.emulateMedia({reducedMotion:'no-preference'});
   await loadPage(page,url+'?feed=1');
   const f=await page.locator('#surface').boundingBox(),x=f.x+f.width/2,y=f.y+f.height/2;
   assert.ok(f.y>=812*.14&&f.y+f.height<812*.76&&f.x>=375*.15&&f.x+f.width<375*.85,'预演越过模拟保留区域');
   await page.mouse.move(x,y);await page.mouse.down();await page.clock.fastForward(660);await page.mouse.up();
   await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+26,y+20);await page.mouse.up();
   assert.ok(!(await get(page)).actions,'长按或滑动误触预演');
   const stamp=()=>page.evaluate(()=>document.querySelector('canvas').toDataURL());
   const before=await stamp();
   await page.touchscreen.tap(x,y);
   const v=await get(page);
   assert.ok(v.demo&&v.actions===1&&v.score===0&&!v.over,'首击没有触发独立预演');
   assert.ok(before!==await stamp(),'首击后画布未变化');
   await page.touchscreen.tap(x,y);
   assert.equal((await get(page)).actions,1,'预演重复计入');
   await page.clock.fastForward(180);
   await checkLayout(page,['field','hook','enter']);
   await checkpoint(page,evidence,'feed',meta.id);
   phase='详情续玩与切后台';
   await click(page,'enter',true);
   const ready=await get(page);
   assert.ok(!ready.demo&&ready.best===bestAfterOther,'预演写入历史分');
   if(meta.carry){
     assert.ok(ready.active&&ready.actions===1&&!ready.over,'首个选择未正确交给详情');
     assert.ok(v.stats[meta.carry]?.length>0,'预演没有留下用户选择');
     assert.deepEqual(ready.stats[meta.carry],v.stats[meta.carry],'详情没有继承相同的选择');
     await click(page,'reset',true);
     out.carry=true;
   }else assert.ok(!ready.active&&!ready.score,'自动演示写入了详情进度');
   const box=await page.locator('#field').boundingBox();
   await page.touchscreen.tap(box.x+box.width-8,box.y+box.height/2);
   assert.ok(!(await get(page)).active,'保留边缘误触');
   await page.touchscreen.tap(box.x+box.width*meta.probe[0]/390,box.y+box.height*meta.probe[1]/430);
   await page.clock.fastForward(128);
   const saved=await get(page);
   assert.ok(saved.active&&saved.actions===1&&!saved.held,'详情单指触摸失败');
   if(saved.option)await checkLayout(page,['option']);
   await click(page,'back',true);await page.clock.fastForward(3100);
   await page.touchscreen.tap(x,y);await click(page,'enter',true);
   const back=await get(page);
   for(const key of ['round','score','time','stats','actions','over'])assert.deepEqual(back[key],saved[key],'场景往返断档 '+key);
   await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
   const prior=await get(page);
   await page.clock.fastForward(60000);
   assert.ok((await get(page)).paused);
   await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
   const now=await get(page);
   assert.ok(!now.paused&&prior.time===now.time&&prior.t===now.t,'后台扣时或未恢复');
   out.feed=true;out.resume=true;
   phase='存储不可用';
   await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('storage denied','SecurityError')}}));
   await loadPage(page,url);
   const blocked=await get(page);
   assert.ok(!blocked.stored&&!blocked.over&&blocked.best===0,'本地存储异常时启动失败');
   out.noStorage=true;
   assert.ok(!errors.length&&!external.length,'控制台报错或外部请求 '+errors.join(' ').slice(0,160));
   out.pass=true;
 }catch(e){
   out.failedAt=phase;out.error=e.message.slice(0,1400);
   if(evidence)await checkpoint(page,evidence,'failed',meta.id).catch(()=>{});
 }finally{await context.close()}
 return out;
}
async function checkGallery(browser,dir,pack,target){
 const page=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,offline:true});
 const issues=[];
 page.on('pageerror',e=>issues.push(e.message));
 page.on('request',r=>{if(/^https?:/i.test(r.url()))issues.push('外部请求')});
 try{
   const start=pathToFileURL(join(dir,'index.html')).href;
   await page.goto(start);page.setDefaultTimeout(6500);
   const rows=await page.evaluate(async()=>{
     await Promise.all([...document.images].map(im=>{im.loading='eager';return im.decode()}));
     return [...document.querySelectorAll('article')].map(el=>[el.querySelector('h2').textContent,...[...el.querySelectorAll('a')].map(a=>a.getAttribute('href'))]);
   });
   assert.deepEqual(rows,pack.games.map(m=>[m.title,'games/'+m.id+'.html?shelf=1','games/'+m.id+'.html?feed=1&shelf=1']),'大厅标题或链接错误');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'大厅横向溢出');
   assert.ok(await page.locator('.tabs').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'窄屏必须能看到全部分区');
   await checkpoint(page,target,'small','shelf');
   const groups=[...new Set(pack.games.map(m=>m.group))];
   for(let t=0;t<groups.length;t++){
     const tab=page.locator('button[data-tab="'+(t+1)+'"]');
     assert.equal(await tab.getAttribute('aria-label')||await tab.textContent(),groups[t],'分区标题错误');
     await tab.click();
     assert.equal(await page.locator('article:visible').count(),pack.games.filter(m=>m.group===groups[t]).length,'分区数量不符');
   }
   await page.locator('button[data-tab="0"]').click();
   await page.locator('#find').fill('找不到这一项-xxxxx');
   assert.ok(await page.isDisabled('#shuffle')&&await page.isVisible('#empty'),'空搜索仍可跳转');
   const chosen=pack.games[0];
   await page.locator('#find').fill(chosen.title);
   const choices=await page.locator('article:visible .tile').evaluateAll(links=>links.map(a=>a.href));
   assert.ok(choices.length&&choices.some(x=>x.includes('/'+chosen.id+'.html?')),'搜不到第一款');
   await page.locator('#shuffle').click();
   await page.waitForURL(/shelf=1/);
   assert.ok(choices.includes(page.url()),'随机跳转忽略了搜索条件');
   await page.evaluate(()=>window.gameAssetsReady);
   await click(page,'back',true);await page.waitForURL(start);
   await page.locator('article footer a').first().click();await page.waitForURL(/feed=1/);
   await page.evaluate(()=>window.gameAssetsReady);
   await click(page,'leave',true);await page.waitForURL(start);
   await page.setViewportSize({width:1380,height:888});
   await page.evaluate(async()=>Promise.all([...document.images].map(im=>{im.loading='eager';return im.decode()})));
   await checkpoint(page,target,'wide','shelf');
   assert.ok(!issues.length,issues.join(' '));
   return {games:rows.length,links:rows.length*2,groups:groups.length,covers:await page.locator('img').count(),pass:true};
 }finally{await page.close()}
}
async function verify(v){
 const dir=resolve(v.dir||'本地构建'),pack=openBatch(dir),{folder,items}=plan(v.plan,v['allow-code']);
 const list=selection(pack.games,v.ids).map(({bytes,traces,...row})=>row);
 const engines=(v.engine||'chromium').split(','),jobs=Number(v.jobs||2);
 assert.ok(engines.every(x=>['chromium','webkit'].includes(x))&&new Set(engines).size===engines.length,'检查浏览器名或重复项');
 assert.ok(Number.isInteger(jobs)&&jobs>=1&&jobs<=6,'--jobs 取 1 至 6');
 const evidence=v.evidence?resolve(v.evidence):null;
 for(const m of list){
   const item=items.find(x=>x.id===m.id);
   assert.ok(item,'计划缺少 '+m.id);
   assert.deepEqual({...item,seed:pack.seed},m,'当前清单不同，需重打包 '+m.id);
 }
 const reports=[];
 for(const engine of engines){
   const target=evidence?join(evidence,engine):null,thumbs=engine==='chromium'&&!v['no-thumbs'];
   if(thumbs)fs.mkdirSync(join(dir,'thumbs'),{recursive:true});
   if(target)fs.mkdirSync(target,{recursive:true});
   const choice=browserFor(engine),browser=await choice.launch();
   const report={engine,version:browser.version(),seed:pack.seed,mode:'虚拟时钟，离线浏览器',rows:[]};
   try{
     let next=0;
     await Promise.all(Array.from({length:Math.min(jobs,list.length)},async()=>{
       while(next<list.length){
         const n=next++,m=list[n];
         const r=await run(browser,engine,m,folder,{dir,evidence:target,thumbs,cards:v.cards});
         report.rows[n]=r;
         console.log(r.pass?r.warnings.length?'WARN':'PASS':'FAIL',engine,m.id,r.pass?r.win.ending+' / '+r.win.score:[r.failedAt,r.error,r.errors].join(' ').slice(0,920));
       }
     }));
     if(thumbs){
       const covered=new Set(pack.covers||[]);
       for(const r of report.rows){if(r.pass)covered.add(r.id);else covered.delete(r.id)}
       pack.covers=pack.games.map(m=>m.id).filter(id=>covered.has(id));
       fs.writeFileSync(join(dir,'batch.json'),JSON.stringify(pack,null,2)+'\n');
       gallery(dir,pack.games,pack.covers);
     }
     try{report.shelf=await checkGallery(browser,dir,pack,target)}
     catch(e){report.shelf={pass:false,error:e.message.slice(0,600)};console.error('FAIL',engine,'大厅',report.shelf.error)}
   }finally{await browser.close()}
   report.passed=report.rows.filter(x=>x.pass).length;
   if(target)fs.writeFileSync(join(target,'report.json'),JSON.stringify(report,null,2)+'\n');
   reports.push(report);
   console.log(engine,'玩法',report.passed+'/'+report.rows.length,'音效',report.rows.filter(x=>x.audio==='通过').length+'/'+report.rows.length,'大厅',report.shelf.pass?'通过':'失败');
 }
 return reports;
}
module.exports={verify,card,click,loadPage,get};
if(require.main===module)(async()=>{
 const {values:v}=parseArgs({options:{plan:{type:'string'},dir:{type:'string'},ids:{type:'string'},engine:{type:'string'},
   evidence:{type:'string'},cards:{type:'boolean'},jobs:{type:'string'},'no-thumbs':{type:'boolean'},'allow-code':{type:'boolean'},help:{type:'boolean'}}});
 if(v.help)return console.log('node scripts/play-batch.cjs --dir 目录 --plan 计划.json [--allow-code] [--ids id,id] [--engine chromium,webkit] [--jobs 2] [--evidence 证据目录] [--cards] [--no-thumbs]');
 const reports=await verify(v);
 if(!reports.length||reports.some(r=>!r.shelf.pass||r.rows.length!==r.passed))process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1});
