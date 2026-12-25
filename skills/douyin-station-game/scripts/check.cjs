#!/usr/bin/env node
// 用法见 references/testing.md。仅接收本地文件。Playwright 来自当前项目或 NODE_PATH。
const assert = require('node:assert/strict');
const {mkdirSync, writeFileSync, realpathSync}=require('node:fs');
const {resolve,join,basename,dirname}=require('node:path');
const {pathToFileURL}=require('node:url');
const {browserFor}=require('./doctor.cjs');
const {setTimeout:delay}=require('node:timers/promises');
const {measureFeed}=require('./feedback.cjs');
const [file,folder,engine='chromium',size='390x844',mode='auto',profile]=process.argv.slice(2);
if(!file||!folder||!['chromium','webkit'].includes(engine)||!/^\d+x\d+$/.test(size)||!['auto','smoke','live'].includes(mode)){
 console.error('node scripts/check.cjs 文件.html 新的证据目录 [chromium|webkit] [390x844] [auto|smoke|live] [玩法测试.cjs]');
 process.exit(2);
}
const [width,height]=size.split('x').map(Number);
const href=pathToFileURL(realpathSync(file)).href;
const out=resolve(folder);
mkdirSync(dirname(out),{recursive:true});
mkdirSync(out);
const report={file:basename(file),size,engine,mode,tests:[],states:{},startupFrames:[],errors:[],requests:[],notes:[]};
// live 也由固定脚本驱动。只供回归，不能把运行时间算作逐局交互试玩。
report.evidence={source:mode,clock:mode==='auto'?'virtual':'real',interactiveRounds:0};
const started=performance.now();
const check=(ok,label)=>{assert.ok(ok,label);report.tests.push(label)};
(async()=>{
 const b=await browserFor(engine).launch();
 report.version=b.version();
 try{
  // 单独的离线页读取最终合成截图，避免给游戏注入代码或读取已清空的 WebGL 缓冲。
  const sampler=await b.newPage({offline:true});
  const context=await b.newContext({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:2,offline:true});
  const page=await context.newPage();
  page.setDefaultTimeout(3500);
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error')report.errors.push(e.text())});
  page.on('request',r=>{if(!/^(file|data|blob):/.test(r.url())||r.url().startsWith('file:')&&r.url().split('?')[0]!==href)report.requests.push(r.url())});
  const timed=mode==='auto';
  if(timed){
   const base=new Date('2026-12-23T02:00:00Z');
   await page.clock.install({time:base});
   await page.clock.pauseAt(new Date(+base+1000));
  }
  const wait=async ms=>timed?page.clock.fastForward(ms):page.waitForTimeout(ms);
  const state=()=>page.evaluate(()=>JSON.parse(window.render_game_to_text()));
  // 禁用动画会直接跳到 CSS 终帧，掩盖延迟显示甚至提前触发事件。
  const shot=name=>page.screenshot({path:join(out,name+'.png'),animations:'allow',timeout:4500});
  async function solidFrame(name){
   const png=await shot(name);
   const color=await sampler.evaluate(async encoded=>{
    const image=new Image();
    image.src='data:image/png;base64,'+encoded;
    await image.decode();
    const canvas=document.createElement('canvas');
    canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(image,0,0);
    const {data}=ctx.getImageData(0,0,canvas.width,canvas.height);
    for(let i=4;i<data.length;i++)if(data[i]!==data[i%4])return null;
    return Array.from(data.slice(0,3));
   },png.toString('base64'));
   report.startupFrames.push({file:name+'.png',solidRGB:color});
   return color!==null;
  }
  async function capture(name){
   if(mode!=='smoke')report.states[name]=await state();
   await shot(name);
  }
  // 内嵌图可能在 load 后才解码完成。等待模板的就绪信号，再留出首帧绘制时间。
  const ready=async ms=>{
   // 有的游戏需要定时器或动画帧才能就绪。等待期间按小步推进虚拟时钟，
   // 同时用独立的 Node 实时时钟限制总等待时间。
   const signal=page.evaluate(async()=>{
    if(!window.gameAssetsReady)return null;
    await window.gameAssetsReady;
    return performance.now();
   }).then(ms=>{
    if(mode==='live'&&ms!==null&&report.readyObservedMs===undefined)report.readyObservedMs=+ms.toFixed(2);
    return true;
   });
   async function waitForSignal(){
    if(!timed)return signal;
    while(!await Promise.race([signal,delay(60,false)]))await page.clock.runFor(100);
   }
   let timer;
   try{
    await Promise.race([waitForSignal(),
     new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('gameAssetsReady 等待超过 4500 ms，请检查首屏资源和就绪信号')),4500)})]);
   }finally{clearTimeout(timer)}
   await wait(ms);
  };
  const open=async(url=href)=>{
   try{
    await page.goto(url,{waitUntil:'load'});await ready(50);
    if(report.errors.length)throw Error(report.errors.join('\n'));
   }catch(e){
    await page.screenshot({path:join(out,'startup-failure.png'),timeout:1500}).catch(()=>report.notes.push('启动失败，未能截屏'));
    throw e;
   }
  };
  const startup=async(name,url=href)=>{
   await open(url);
   let solid=await solidFrame(name);
   if(solid){
    await wait(800);
    solid=await solidFrame(name+'-retry');
    if(!solid)report.notes.push(name+' 最初为纯色，800 ms 后复采出现内容，请复核冷启动');
   }
   assert.ok(!solid,name+' 两次采样均为纯色，疑似白屏或黑屏，请复核截图和加载时序');
   report.tests.push(name+' 首屏出现非纯色画面');
   if(mode!=='smoke')report.states[name]=await state();
  };
  await startup('01-ready');
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.documentElement.scrollHeight<=innerHeight+1),'首屏无页面溢出');
  if(mode!=='smoke'){
   const locator=id=>page.locator('#'+id);
   const click=async id=>locator(id).click({force:true});
   const box=await locator('field').boundingBox();
   const xy=(x,y)=>[box.x+box.width*x,box.y+box.height*y];
   const move=(x,y,steps=1)=>page.mouse.move(...xy(x,y),{steps});
   const down=async(x=.5,y=.49)=>{await move(x,y);await page.mouse.down()};
   const up=()=>page.mouse.up();
   const init=await state();
   // Chromium 使用浏览器合成触摸，WebKit 以鼠标连续轨迹和触摸轻点互补。
   const cdp=engine==='chromium'?await context.newCDPSession(page):null;
   report.continuousInput=cdp?'emulated touch':'mouse';
   let lastXY;
   async function touch(type,at){
    const touchPoints=at?[{x:at[0],y:at[1],id:7}]:[];
    await cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
   }
   const dragStart=async(x=.5,y=.49)=>{
    lastXY=xy(x,y);
    if(cdp)await touch('touchStart',lastXY);else await down(x,y);
   };
   const dragMove=async(x,y,n=1)=>{
    if(!cdp)return move(x,y,n);
    const q=xy(x,y);
    for(let k=1;k<=n;k++)await touch('touchMove',q.map((v,i)=>lastXY[i]+(v-lastXY[i])*k/n));
    lastXY=q;
   };
   const dragEnd=()=>cdp?touch('touchEnd'):up();
   if(!profile)throw Error('auto 和 live 需要传入项目内的玩法测试.cjs，静态检查请使用 smoke');
   check(typeof init.id==='string'&&init.id.length>0,'存在独立的玩法标识');
   check(init.seconds===30&&init.score===0&&init.mode==='ready','首屏等待有效输入');
   if(['no-samples','unsupported'].includes(init.soundStatus)){
    check(!init.enabled&&await locator('sound').isHidden(),'无音频时隐藏开关，游戏继续');
    report.notes.push(init.soundStatus==='no-samples'?'未配音频，按静音版本检查':'浏览器不支持 Web Audio，播放未验证');
   }else{
    await click('sound');check(!(await state()).enabled&&(await state()).mode==='ready','关声音不计时');
    await click('sound');check((await state()).enabled,'音效开关复位');
    report.notes.push('已测开关，不代表实际听过声音');
   }
   if(height>width){
    for(const [start,end] of [[.04,.53],[.96,.47]]){
     await down(start,.5);await move(end,.5,5);
     const edge=await state();await up();
     check(edge.mode==='ready'&&!edge.held&&!edge.score,'从详情页边缘向内滑动不接管本地手势 '+start);
    }
   }
   await page.touchscreen.tap(...xy(.21,.51));await wait(250);
   check((await state()).score===0,'单次轻触不计分');
   await page.evaluate(()=>document.getElementById('field').addEventListener('pointerdown',e=>{window.testPointer=e.pointerId},{once:true}));
   await down();await wait(110);
   await page.evaluate(()=>{const field=document.getElementById('field');field.dispatchEvent(new PointerEvent('pointercancel',{pointerId:window.testPointer}))});
   const canceled=await state();await up();
   check(!canceled.held&&canceled.score===0&&(await state()).score===0,'系统取消后无残留按压和得分');
   report.continuousInput='custom '+basename(profile);
   await require(resolve(profile))({page,assert,state,check,down,up,move,dragStart,dragMove,dragEnd,xy,wait,capture});
   check((await state()).score>0,'自定义玩法能得分');
   await wait(1450);check((await state()).combo===0,'停手后断连');
   await down();await wait(100);
   // 同一轮事件内取样并隐藏，避免实时时钟恰好在两次调用之间跨帧。
   const before=await page.evaluate(()=>{
    const snapshot=JSON.parse(window.render_game_to_text());
    window.dispatchEvent(new Event('pagehide'));
    return snapshot;
   });
   await wait(2200);
   const away=await state();
   check(away.paused&&!away.held&&away.seconds===before.seconds&&away.score===before.score,'模拟 pagehide 取消输入且冻结倒计时和分数');
   await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));await up();
   // 只记录持久业务状态，不把动画相位或取消时归零的力度当作丢档。
   const progress=s=>({score:s.score,best:s.best,peak:s.peak,combo:s.combo,
    pieces:s.stats.pieces,perfect:s.stats.perfect,stars:s.stats.stars,windows:s.stats.windows,cells:s.stats.cells});
   const sameProgress=(a,b)=>JSON.stringify(progress(a))===JSON.stringify(progress(b));
   const resumed=await state();
   check(!resumed.paused&&!resumed.held&&sameProgress(before,resumed),'模拟 pageshow 恢复进度，旧触摸松手不发奖');
   // 只切换场景，不向游戏注入分数。用真实操作产生的进度验证回切和二次进入。
   await down();await wait(60);
   const leaving=await page.evaluate(()=>{
    const s=JSON.parse(window.render_game_to_text());
    window.dispatchEvent(new Event('local-feed-return'));
    return s;
   });
   await up();
   const returned=await state();
   check(leaving.score>0&&returned.mode==='feed'&&!returned.held&&sameProgress(leaving,returned),'带分返回推荐页，取消旧触摸且不丢进度');
   await page.touchscreen.tap(...xy(.45,.48));await wait(1250);
   const shown=await state();
   check(shown.demo&&shown.elapsed===leaving.elapsed&&sameProgress(leaving,shown),'推荐页演示保持已得奖励，挑战时间冻结');
   await click('enter');const reentered=await state();
   check(reentered.mode==='playing'&&!reentered.demo&&!reentered.held&&sameProgress(leaving,reentered),'再次进入详情保留进度且未重复发奖');
   report.feedRoundTrip={leaving,returned,shown,reentered};
   const left=(await state()).seconds;
   await wait(Math.max(0,(left-1)*1000-80));
   check((await state()).mode==='playing','结束前仍可操作');
   await dragStart(.33,.55);await dragMove(.47,.42);
   await wait(1400);await dragEnd();const done=await state();
   check(done.mode==='result'&&done.seconds===0&&done.best===done.score,'30 秒结算并记录最高分');
   // 加速游戏时钟不会加速 CSS 入场动画。等结算卡停稳再量触摸区，避免把缩放中间帧当作最终尺寸。
   const settled=page.evaluate(async()=>{
    const entry=document.getElementById('card')?.getAnimations?.().filter(a=>a.animationName==='appear')||[];
    await Promise.all(entry.map(a=>a.finished));
    return true;
   });
   assert.ok(await Promise.race([settled,delay(1800,false,{ref:false})]),'结算卡入场动画未完成');
   await capture('03-result');
   for(const id of ['again','copy','shot']){
    const r=await locator(id).boundingBox();
    check(r&&r.x>=0&&r.y>=0&&r.height>=44&&r.width>=44&&r.y+r.height<=height+1&&r.x+r.width<=width+1,'结算按钮可见且不小于 44px '+id);
   }
   // 明确模拟拒绝剪贴板，不写系统剪贴板。
   await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(Error('denied'))}}));
   await click('copy');await wait(60);
   check(await locator('manual').isVisible()&&(await locator('manual').inputValue()).includes(done.score+' 分'),'拒绝复制后提供带分数的手动文案');
   await click('shot');check((await locator('notice').textContent()).includes('截屏'),'截图提示');
   await locator('again').tap({force:true});await wait(30);const next=await state();
   check(next.mode==='ready'&&!next.combo&&!next.score&&!next.peak&&next.seconds===30&&next.best===done.score,'重开清局内状态并保留纪录');
   // 在独立上下文放入探针，刷新后读回。游戏本身没写入时，空存储不能当作环境限制。
   const key='station.check.'+Date.now();
   const writable=await page.evaluate(k=>{
    try{localStorage.setItem(k,'probe');return localStorage.getItem(k)==='probe'}catch{return false}
   },key);
   await page.reload();await ready(60);
   const persisted=await page.evaluate(k=>{
    try{const value=localStorage.getItem(k);localStorage.removeItem(k);return value==='probe'}catch{return false}
   },key);
   report.storage={writable,persisted,expected:done.score,actual:(await state()).best};
   if(writable)check(report.storage.actual===done.score,'刷新后本地纪录保留');
   if(!persisted)report.notes.push('此环境未验证探针跨刷新留存，请另测存储拒绝或清理');
   // 在任何手势之前保留推荐首帧，供四入口预演和首触前后对照。
   await startup('04-feed-ready',href+'?feed=1');
   const initialFeed=report.states['04-feed-ready'];
   check(initialFeed.mode==='feed'&&!initialFeed.demo&&!initialFeed.score,'推荐页首帧未触发演示或计分');
   // 仅核对手机竖屏无快照时的保守布局，不代表已读取抖音容器的安全区。
   async function feedBounds(phase,selector){
    if(height<=width)return;
    const bounds=await page.evaluate(selector=>{
     const rect=document.getElementById('field').getBoundingClientRect();
     return ['h1',selector].map(name=>{
      const node=document.querySelector(name),r=node.getBoundingClientRect();
      return {name,left:(r.left-rect.left)/rect.width,top:(r.top-rect.top)/rect.height,
       right:(r.right-rect.left)/rect.width,bottom:(r.bottom-rect.top)/rect.height,
       visible:r.width>0&&r.height>0&&node.scrollWidth<=node.clientWidth+1};
     });
    },selector);
    (report.feedBounds??={})[phase]=bounds;
    check(bounds.every(r=>r.visible&&r.left>=.1999&&r.top>=.1499&&r.right<=.8001&&r.bottom<=.7501)
     &&bounds[0].bottom<=bounds[1].top,'推荐页竖屏本地布局避让 '+phase);
   }
   await feedBounds('ready','#hint');
   if(height>width){
    for(const [x,y] of [[.1,.5],[.9,.5],[.5,.08],[.5,.88]])await page.touchscreen.tap(...xy(x,y));
    check(!(await state()).demo,'推荐页本地保守留边内轻触无业务动作');
   }
   await down(.55,.54);await move(.55,.21,4);await up();
   check(!(await state()).demo,'推荐页模拟不接管滑动');
   await down(.24,.5);await move(.74,.5,4);await up();
   check(!(await state()).demo,'推荐页模拟不接管横向拖动');
   await down();await wait(570);await up();
   check(!(await state()).demo,'推荐页模拟忽略长按');
   await down();
   await locator('field').dispatchEvent('pointerdown',{pointerId:23,pointerType:'touch',isPrimary:false,button:0});
   await up();
   check(!(await state()).demo&&!(await state()).held,'推荐页模拟第二指取消原触摸');
   await page.touchscreen.tap(...xy(.46,.52));
   const tap=await state();
   check(tap.demo&&tap.previewAt!==null&&sameProgress(tap,initialFeed)&&tap.seconds===30,'推荐页首击立即演示且不计分');
   await page.mouse.dblclick(...xy(.46,.52));
   const repeated=await state();
   check(repeated.previewAt===tap.previewAt&&sameProgress(tap,repeated),'推荐页快速连点和双击不触发额外动作或奖励');
   await wait(270);await capture('04-feed');
   await feedBounds('entry','#enter');
   const button=await locator('enter').boundingBox();
   await page.mouse.move(button.x+button.width/2,button.y+button.height/2);
   await page.mouse.down();await wait(570);await up();
   check((await state()).mode==='feed'&&!(await state()).held,'长按详情按钮不切场景');
   await click('enter');const entered=await state();
   check(entered.mode==='ready'&&!entered.demo&&!entered.held&&sameProgress(entered,initialFeed),'首次进详情无演示状态残留');
   if(!timed){
    await open(href+'?feed=1');
    report.frameSample=await measureFeed({page,xy,state,check});
    report.notes.push('就绪观察时间、推荐页 rAF 间隔及松手到观察到演示状态的时间均为浏览器采样，非真机显示延迟');
   }else report.notes.push('当前模板或自定义轨迹未测动效对照，请单独核对');
  }
  check(!report.errors.length&&!report.requests.length,'无控制台错误及额外资源请求');
  if(mode==='smoke')report.notes.push('只检查静态首屏，需要另做玩法测试');
  report.passed=true;
 }finally{await b.close()}
})().catch(e=>{report.passed=false;report.failure=e.message;process.exitCode=1}).finally(()=>{
 report.evidence.scriptElapsedMs=Math.round(performance.now()-started);
 writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 console.log(report.passed?'PASS':'FAIL',engine,size,mode,report.tests.length,report.failure||'',report.errors,report.notes);
});
