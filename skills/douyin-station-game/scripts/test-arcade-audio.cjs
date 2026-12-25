// 只运行批量模板的浏览器外壳。替身记录开始、停止、解码顺序，不加载玩法或音频文件。
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const runtime=readFileSync(join(__dirname,'../assets/arcade/runtime.js'),'utf8');
function gate(){
 let release,fail;
 const wait=new Promise((resolve,reject)=>{release=resolve;fail=reject});
 return {wait,release,fail};
}
async function shell({fallback=false,feed=false,wav={tap:'AA==',shard:'AQ=='}}={}){
 const nodes={},events={},sessions=[],live=new Set(),starts=[];
 const hooks={resume:()=>{},decode:()=>({}),play:()=>{}};
 const on=(name,cb)=>{events[name]=cb};
 const getElementById=id=>nodes[id]??={
   style:{},classList:{add(){},remove(){},toggle(){}},setAttribute(k,v){this[k]=v},
   getContext:()=>({setTransform(){},clearRect(){}}),addEventListener:on
 };
 class Source{
   connect(){}
   disconnect(){this.disconnected=true}
   start(){live.add(this);starts.push(this)}
   stop(){live.delete(this)}
   end(){this.stop();this.onended?.()}
   play(){this.start();return Promise.resolve(hooks.play())}
   pause(){this.stop()}
 }
 const engine={
   state:'suspended',destination:{},createBufferSource:()=>new Source(),
   async resume(){await hooks.resume();this.state='running'},
   decodeAudioData:()=>hooks.decode()
 };
 const window={addEventListener:on,AudioContext:fallback?undefined:class{constructor(){return engine}}};
 const document={hidden:false,getElementById,addEventListener:on};
 const makeSession=(_create,_meta,opts)=>{
   sessions.push(opts);
   return {hud:()=>({actions:0,bar:null}),draw(){},tick(){},state:()=>({})};
 };
 runInNewContext(runtime,{
   window,document,location:{search:feed?'?feed=1':''},URLSearchParams,performance,atob,
   localStorage:{getItem:()=>null},Audio:Source,matchMedia:()=>({matches:false}),meta:{id:'test',seed:0},
   drawingKit(){},create(){},makeSession,pictures:{},wav,requestAnimationFrame(){},clearTimeout(){},setTimeout(){}
 });
 await window.gameAssetsReady;
 return {nodes,events,document,hooks,engine,live,starts,sessions,click:()=>nodes.sound.onclick(),
   sound:name=>sessions.at(-1).sound(name),state:()=>JSON.parse(window.render_game_to_text())};
}

for(const fallback of [false,true]){
 const kind=fallback?'HTMLAudio':'Web Audio';
 test(kind+' 每种音效只播一路，结束回收，关声拒绝继续播放',async()=>{
   const s=await shell({fallback});
   s.sound('tap');assert.equal(s.starts.length,0);
   await s.click();
   s.sound('shard');s.sound('shard');s.sound('missing');
   assert.equal(s.starts.length,2);
   const shard=s.starts[1];shard.end();s.sound('shard');
   assert.equal(s.starts.length,3);
   if(!fallback)assert.ok(shard.disconnected);
   await s.click();s.sound('tap');
   assert.equal(s.live.size,0);
   assert.equal(s.nodes.sound['aria-pressed'],'false');
   await s.click();assert.equal(s.live.size,1);
 });
 test(kind+' 后台、推荐页和重玩清空旧声，不抹掉已经生效的开声选择',async()=>{
   const s=await shell({fallback,feed:true});
   await s.click();assert.equal(s.starts.length,0);
   s.nodes.enter.onclick();await s.click();
   const first=s.sessions.at(-1);
   s.nodes.back.onclick();assert.equal(s.live.size,0);
   first.sound('tap');assert.equal(s.live.size,0);
   s.nodes.enter.onclick();first.sound('shard');
   assert.equal(s.live.size,1);
   s.document.hidden=true;s.events.visibilitychange();s.events.focus();
   first.sound('tap');assert.equal(s.live.size,0);
   s.document.hidden=false;s.events.visibilitychange();
   assert.equal(s.live.size,0);assert.equal(s.state().muted,false);
   first.sound('shard');assert.equal(s.live.size,1);
   s.nodes.reset.onclick();first.sound('tap');assert.equal(s.live.size,0);
   s.sound('tap');assert.equal(s.live.size,1);
   s.events.pagehide();s.events.pageshow();assert.equal(s.live.size,0);
 });
}
test('解码尚未完成时离开详情，再进入后旧回执和错误不能覆盖新开关',async()=>{
 const s=await shell({feed:true}),decoded=gate(),started=gate();
 s.nodes.enter.onclick();
 s.hooks.decode=()=>{started.release();return decoded.wait};
 const first=s.click();await started.wait;
 s.nodes.back.onclick();s.nodes.enter.onclick();
 s.hooks.decode=()=>({});await s.click();
 assert.equal(s.starts.length,1);
 decoded.fail(Error('旧请求失败'));await first;
 assert.equal(s.state().audioUnavailable,false);assert.equal(s.state().muted,false);
 assert.equal(s.live.size,1);
});
test('等待恢复期间再次点击取消，延迟解码期间重玩也不能开声',async()=>{
 const s=await shell(),resumed=gate(),decoded=gate(),started=gate();
 s.hooks.resume=()=>resumed.wait;
 const first=s.click();await s.click();resumed.release();await first;
 assert.equal(s.starts.length,0);assert.ok(s.state().muted);
 s.hooks.decode=()=>{started.release();return decoded.wait};
 const second=s.click();await started.wait;
 s.nodes.reset.onclick();decoded.release({});await second;
 assert.equal(s.starts.length,0);assert.ok(s.state().muted);
});
test('HTMLAudio 的旧 play 回执不能在恢复前台后开声或计入播放',async()=>{
 const s=await shell({fallback:true}),played=gate();
 s.hooks.play=()=>played.wait;
 const first=s.click();s.events.blur();s.events.focus();
 played.release();await first;
 assert.equal(s.live.size,0);assert.equal(s.state().sounds,0);assert.ok(s.state().muted);
});
test('系统暂停 Web Audio 后，回前台只恢复上下文，不补播事件',async()=>{
 const s=await shell();
 await s.click();s.events.blur();s.engine.state='suspended';
 s.events.focus();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(s.live.size,0);
 s.sound('shard');assert.equal(s.live.size,1);
});
test('无音频时隐藏按钮，解码失败可保持静音并重新尝试',async()=>{
 const empty=await shell({wav:{}});await empty.click();
 assert.equal(empty.nodes.sound.style.display,'none');assert.equal(empty.starts.length,0);
 const s=await shell();s.hooks.decode=()=>{throw Error('解码失败')};
 await s.click();assert.ok(s.state().audioUnavailable&&s.state().muted);
 s.hooks.decode=()=>({});await s.click();
 assert.equal(s.state().audioUnavailable,false);assert.equal(s.state().sounds,1);
});
