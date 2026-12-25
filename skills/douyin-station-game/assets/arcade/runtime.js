// 仅用于本地 H5。推荐页为交互预演，不声明接入平台 SDK。
const by=id=>document.getElementById(id),app=by('app'),field=by('field'),surface=by('surface');
const args=new URLSearchParams(location.search),fromShelf=args.get('shelf')==='1',fromFeed=args.get('feed')==='1';
const c=field.getContext('2d'),motion=matchMedia('(prefers-reduced-motion: reduce)');
const images={},saveKey='moment.v1.'+meta.id,clips={};
const roundKey=saveKey+'.last.'+meta.seed;
let game=null,detail=null,pointer=null,round=0,feed=fromFeed,last=null,carry=null;
let hidden=document.hidden,muted=true,best=0,stored=true,ctx=null,toastId,loaded=false,lastPlayed=0;
let pending=false,decoded=false,sounds=0,stop=false,prevBar,audioUnavailable=false;
let queued=false,settledAt=null;
const AudioEngine=window.AudioContext||window.webkitAudioContext;
try{
 const value=Number(localStorage.getItem(saveKey));
 if(Number.isSafeInteger(value)&&value>=0)best=value;
 const previous=Number(localStorage.getItem(roundKey));
 if(Number.isSafeInteger(previous)&&previous>0&&previous<1e8)round=lastPlayed=previous;
}catch{stored=false}
function rememberPlay(){
 // 只有确实动过手的详情局才换题。预演、浏览封面与刷新等待页都不消耗局号。
 if(round===lastPlayed||feed)return;
 lastPlayed=round;
 try{localStorage.setItem(roundKey,String(round))}catch{stored=false}
}
function set(id,text){
 const e=by(id);
 if(e.textContent!==String(text))e.textContent=String(text);
}
function toast(message,ms=1450){
 clearTimeout(toastId);set('status',message);
 if(ms)toastId=setTimeout(()=>set('status',''),ms);
}
// 每种短音效最多一路，合并同帧碎片。换场景时让旧的解码、开声和播放回执一起失效。
const voices=new Map();
let audioEpoch=0;
function stopVoices(){
 audioEpoch++;pending=false;
 for(const player of voices.values()){
   player.onended=null;
   if(AudioEngine){player.stop();player.disconnect()}
   else player.pause();
 }
 voices.clear();
}
function muteEffects(failed=false){
 stopVoices();muted=true;by('sound').setAttribute('aria-pressed','false');
 if(failed){audioUnavailable=true;toast('此浏览器暂时无法播放音效，已保持静音')}
}
function resumeEffects(){
 // 前台恢复可能被浏览器拒绝，在下一次玩家手势时重试，不补播已过期的事件。
 if(!muted&&!hidden&&!feed&&ctx&&ctx.state!=='running')ctx.resume().catch(()=>{});
}
async function startEffect(name){
 const epoch=audioEpoch;
 try{
   const player=AudioEngine?ctx.createBufferSource():clips[name];
   player.onended=()=>{
     if(voices.get(name)!==player)return;
     voices.delete(name);
     if(AudioEngine)player.disconnect();
   };
   if(AudioEngine){
     player.buffer=clips[name];player.connect(ctx.destination);player.start();
     voices.set(name,player);
   }else{
     voices.set(name,player);player.currentTime=0;await player.play();
   }
   if(epoch===audioEpoch)sounds++;
 }catch{if(epoch===audioEpoch)muteEffects(true)}
}
function listen(name){
 if(muted||feed||hidden||stop||!Object.hasOwn(clips,name)||voices.has(name))return;
 if(AudioEngine&&ctx.state!=='running')return;
 startEffect(name);
}
const hasAudio=Boolean(wav.tap);
if(!hasAudio)by('sound').style.display='none';
by('sound').onclick=async()=>{
 if(!hasAudio||feed||hidden||stop||!loaded)return;
 if(!muted||pending){muteEffects();return}
 const epoch=audioEpoch;
 pending=true;
 try{
   audioUnavailable=false;
   if(!AudioEngine){
     for(const key of Object.keys(wav))clips[key] ||= new Audio('data:audio/wav;base64,'+wav[key]);
   }else{
     if(!ctx||ctx.state==='closed')ctx=new AudioEngine();
     await ctx.resume();
     if(epoch!==audioEpoch)return;
     if(!decoded){
       const entries=await Promise.all(Object.keys(wav).map(async key=>{
         const bytes=Uint8Array.from(atob(wav[key]),b=>b.charCodeAt(0));
         return [key,await ctx.decodeAudioData(bytes.buffer)];
       }));
       if(epoch!==audioEpoch)return;
       Object.assign(clips,Object.fromEntries(entries));decoded=true;
     }
     if(ctx.state!=='running')throw Error('audio');
   }
   await startEffect('tap');
   if(epoch!==audioEpoch)return;
   muted=false;by('sound').setAttribute('aria-pressed','true');
 }catch{if(epoch===audioEpoch)muteEffects(true)}
 finally{if(epoch===audioEpoch)pending=false}
};
function onFinish(r){
 best=r.best;
 try{localStorage.setItem(saveKey,String(best));stored=true}
 catch{stored=false;toast('本次可玩，关闭后成绩可能丢失',1900)}
}
function session(demo){
 const current=makeSession(create,meta,{seed:meta.seed,round:demo&&!detail?round+1:round,
    best,demo,kit:drawingKit(c,images,meta),renderMotion:()=>!motion.matches,
    sound:name=>{if(current===game)listen(name)},onFinish});
 return current;
}
function update(){
 const hud=game.hud();
 if(feed){
   const saved=detail?.hud().actions>0;
   by('enter').hidden=false;
   set('hook',saved?'刚才的进度还在':hud.actions?(meta.afterHint||meta.hint):meta.feedHint||'轻点画面，抢先试一下');
   set('enter',saved?'回到这局':carry?meta.resumeText||'接着选':'开始玩');
   return;
 }
 set('score',hud.score);set('best',best);
 by('play').hidden=hud.over;by('result').hidden=!hud.over;
 if(hud.over){
   set('ending',hud.result.title);set('detail',hud.result.detail);
   return;
 }
 set('hint',hud.hint);
 by('meter').hidden=hud.bar===null&&!hud.label;
 by('rail').hidden=hud.bar===null;
 if(hud.bar!==prevBar&&hud.bar!==null)by('fill').style.transform='scaleX('+hud.bar+')';
 prevBar=hud.bar;
 set('label',hud.label);
 by('option').hidden=!hud.option;set('option',hud.option);
 by('rack').hidden=!hud.option&&!hud.label&&hud.bar===null;
}
function draw(plain=false){
 c.setTransform(field.width/390,0,0,field.height/430,0,0);
 c.clearRect(0,0,390,430);game.draw(plain);
 if(!plain)update();
}
function tick(){
 const now=performance.now();
 if(last!==null&&game&&!hidden&&!stop)game.tick(Math.max(0,now-last)/1000);
 last=now;
}
function cancel(){
 if(pointer&&!feed)game.act('cancel');
 pointer=null;
}
function showDemo(){
 tick();cancel();stopVoices();feed=true;carry=null;
 game=session(true);last=performance.now();
 app.classList.add('feed');by('prologue').hidden=false;
 draw();schedule();
}
function play(restart,same=false){
 tick();cancel();stopVoices();feed=false;resumeEffects();
 if(restart||!detail){if(!same)round++;detail=session(false)}
 game=detail;last=performance.now();
 if(carry&&!restart&&!game.hud().actions){
   // 只交接玩家本人做出的选择。演示的得分、自动解题和装饰状态均不传递。
   game.act('down',...carry);game.act('up',...carry);rememberPlay();
 }
 carry=null;
 app.classList.remove('feed');by('prologue').hidden=true;
 by('back').hidden=!(fromFeed||fromShelf);
 by('back').setAttribute('aria-label',fromFeed?'返回单击预演':'返回游乐场');
 draw();schedule();
}
function schedule(){
 settledAt=null;
 if(!hidden&&!queued&&!stop){queued=true;requestAnimationFrame(frame)}
}
function frame(){
 queued=false;
 try{
   if(!hidden&&!stop){
     tick();draw();
     // 结算特效收尾以后停绘，直到玩家重开或恢复可见。游戏中的判定时钟不降频。
     if(game.hud().over){
       settledAt??=last;
       if(last-settledAt>=1200)return;
     }
     queued=true;requestAnimationFrame(frame);
   }
 }catch(e){stop=true;stopVoices();toast('画面出了点问题，请重新打开',0);throw e}
}
function point(e){
 const r=field.getBoundingClientRect();
 return [Math.min(390,Math.max(0,(e.clientX-r.left)*390/r.width)),
         Math.min(430,Math.max(0,(e.clientY-r.top)*430/r.height))];
}
function down(e){
 if(!loaded||hidden||e.button!==0)return;
 resumeEffects();
 if(pointer||e.isPrimary===false){cancel();return}
 tick();
 if(feed?game.hud().actions:game.hud().over)return;
 const [x,y]=point(e);
 if(!feed&&(x<44||x>346))return;
 pointer={id:e.pointerId,x:e.clientX,y:e.clientY,start:performance.now(),moved:false};
 if(!feed){
   surface.setPointerCapture?.(e.pointerId);
   game.act('down',x,y);rememberPlay();draw();
 }
}
function shift(e,up){
 if(!pointer||pointer.id!==e.pointerId||hidden)return;
 tick();
 const [x,y]=point(e);
 if(feed){
   if(Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y)>10)pointer.moved=true;
   if(up&&!pointer.moved&&performance.now()-pointer.start<=400){
     const choice=game.act('preview',x,y);
     if(meta.carry&&!detail?.hud().actions&&Array.isArray(choice)&&choice.length===2&&choice.every(Number.isFinite))carry=choice;
   }
 }else game.act(up?'up':'move',x,y);
 if(up)pointer=null;
 draw();
}
surface.addEventListener('pointerdown',down);
surface.addEventListener('pointermove',e=>shift(e,false));
surface.addEventListener('pointerup',e=>shift(e,true));
surface.addEventListener('pointercancel',cancel);
surface.addEventListener('lostpointercapture',cancel);
surface.addEventListener('pointerleave',()=>{if(feed)cancel()});
surface.addEventListener('contextmenu',e=>{if(!feed)e.preventDefault()});
function suspend(){
 if(!hidden)tick();
 hidden=true;last=null;cancel();stopVoices();
}
function resume(){
 if(document.hidden)return;
 if(hidden)last=null;
 hidden=false;resumeEffects();if(loaded)schedule();
}
document.addEventListener('visibilitychange',()=>document.hidden?suspend():resume());
window.addEventListener('blur',suspend);
window.addEventListener('focus',resume);
window.addEventListener('pagehide',suspend);
window.addEventListener('pageshow',resume);
window.addEventListener('resize',cancel);
by('again').onclick=by('reset').onclick=()=>{if(loaded&&!feed)play(true)};
by('same').onclick=()=>{if(loaded&&!feed&&game.hud().over)play(true,true)};
by('back').onclick=()=>{if(fromFeed)showDemo();else if(fromShelf){stopVoices();location.href='../index.html'}};
by('leave').hidden=!fromShelf;
by('leave').onclick=()=>{if(fromShelf&&feed)location.href='../index.html'};
by('enter').onclick=()=>{if(loaded&&feed)play(false)};
by('option').onclick=()=>{if(!hidden&&!feed&&!pointer){resumeEffects();tick();game.act('option');rememberPlay();draw()}};
// 成品卡只使用当前结果和已打包的本地画面。下载由用户手动触发。
by('save').onclick=()=>{
 if(feed||!game?.hud().over)return;
 const h=game.hud(),card=document.createElement('canvas');card.width=1170;card.height=2080;
 const b=card.getContext('2d');b.scale(3,3);
 const k=drawingKit(b,images,meta);
 b.fillStyle=k.linear(0,0,160,700,meta.bg);b.fillRect(0,0,390,700);
 k.text(meta.title,195,68,30,meta.ink,900);
 k.star(62,66,6,meta.ink);k.star(328,66,6,meta.ink);
 draw(true);b.drawImage(field,0,97,390,430);draw();
 k.text(h.result.title,195,563,25,meta.ink,900,'center',350);
 k.text(h.result.detail,195,605,16,meta.ink,600,'center',345);
 k.text('本局 '+h.score+'   /   最佳 '+best,195,650,15,meta.ink,700);
 const link=document.createElement('a');link.download=meta.title+'-'+round+'.png';
 link.href=card.toDataURL('image/png');document.body.appendChild(link);link.click();link.remove();
};
window.render_game_to_text=()=>JSON.stringify(game?{...game.state(),paused:hidden,stored,muted,sounds,hasAudio,audioUnavailable,
  orientation:'390×430，左上为原点，向右向下为正'}:{id:meta.id,mode:'loading'});
window.gameAssetsReady=(async()=>{
 try{
   app.classList.toggle('serif',meta.font==='serif');
   await Promise.all(Object.entries(pictures).map(async([name,url])=>{
     const im=new Image();im.src=url;
     await im.decode();
     if(!im.naturalWidth)throw Error('图片无法读取 '+name);
     images[name]=im;
   }));
   if(fromFeed)showDemo();else play(true);
   loaded=true;set('status','');return true;
 }catch(e){toast('素材未能载入，请检查本地文件',0);throw e}
})();
