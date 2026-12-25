// 全部夹具在临时目录生成。静音 WAV 只测真实解码，不能代表成品听感。
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync,realpathSync,readFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {readBank,makeMixer} from './audio.mjs';
import doctor from './doctor.cjs';

const path=name=>fileURLToPath(new URL(name,import.meta.url));
function setup(t){
  const root=realpathSync(tmpdir()),dir=mkdtempSync(join(root,'station-audio-'));
  t.after(()=>{if(realpathSync(dir)===dir&&dirname(dir)===root)rmSync(dir,{recursive:true})});
  const json=join(dir,'audio.json'),src=join(dir,'stub.js'),out=join(dir,'out.html');
  const buf=Buffer.alloc(44+44100);
  buf.write('RIFF');buf.writeUInt32LE(buf.length-8,4);buf.write('WAVEfmt ',8);
  buf.writeUInt32LE(16,16);buf.writeUInt16LE(1,20);buf.writeUInt16LE(1,22);
  buf.writeUInt32LE(44100,24);buf.writeUInt32LE(88200,28);buf.writeUInt16LE(2,32);
  buf.writeUInt16LE(16,34);buf.write('data',36);buf.writeUInt32LE(buf.length-44,40);
  writeFileSync(join(dir,'A.wav'),buf);
  const doc={bg:{bus:'music',files:['A.wav']},line:{bus:'voice',speaker:'甲',
    caption:'</script> /* INSERT_GAME */',files:['A.wav']},start:{bus:'sfx',files:['A.wav']}};
  const save=x=>writeFileSync(json,JSON.stringify(x));
  save(doc);
  writeFileSync(src,`function makeGame(a){window.testAudio=a.audio;const noop=()=>{};return {
    id:'audio',name:'test',sub:'',action:'',resize:noop,preview:noop,down:noop,up:noop,
    move:noop,cancel:noop,draw:noop,reset(){a.audio.play('bg')},stats:()=>({})}}`);
  const build=(...args)=>spawnSync(process.execPath,[path('build.mjs'),src,out,...args],{encoding:'utf8'});
  return {json,doc,save,build,dir,out};
}
function engine(){
  const src=[],gains=[];
  const ctx={state:'suspended',destination:{},currentTime:0,
    async resume(){ctx.state='running'},async suspend(){ctx.state='suspended'},
    createBufferSource(){
      const node={start(){src.push(this)},stop(){this.stopped=true},connect(){},disconnect(){}};
      return node;
    },
    createGain(){
      const gain={setTargetAtTime(v){this.value=v}};
      gains.push(gain);return {gain,connect(){},disconnect(){}};
    },
    async decodeAudioData(b){return new Uint8Array(b)[0]}};
  const cues={};
  for(const [id,bus] of Object.entries({bg:'music',talk:'voice',next:'voice',a:'sfx',b:'sfx',c:'sfx',d:'sfx',e:'sfx'}))
    cues[id]={bus,indices:id==='a'?[0,1]:[0],gain:1,cooldownMs:id==='b'?5000:0};
  const m=makeMixer({cues,clips:['AA==','AQ==']},class{constructor(){return ctx}});
  m.enable();
  return {ctx,m,src,gains};
}

test('清单按文件去重，保留字幕，拒绝缺文件、跨目录、重复、无效台词与增益',t=>{
  const {json,doc,save}=setup(t);
  const b=readBank(json);
  assert.equal(b.clips.length,1);
  assert.equal(b.cues.line.caption,doc.line.caption);
  const run=spawnSync(process.execPath,[path('audio.mjs'),json],{encoding:'utf8'});
  assert.deepEqual(JSON.parse(run.stdout).events,3);
  for(const item of [{files:['nonexistent.wav']},{files:['https://example.org/a.wav']},
      {files:['A.wav','A.wav']},{gain:2},{cooldownMs:-1},{bus:'voice'}]){
    save({key:{...doc.start,...item}});assert.throws(()=>readBank(json));
  }
  save({key:{bus:'sfx',files:['../'+dirname(json).split(/[\\/]/).pop()+'/stub.js']}});
  assert.throws(()=>readBank(json),/文件头/);
  save({key:{bus:'sfx',files:['..']}});assert.throws(()=>readBank(json),/超出/);
});
test('构建保留旧参数，拒绝重复；游戏代码不能误插进字幕',t=>{
  const {dir,json,build,out}=setup(t);
  const sfx='start='+join(dir,'A.wav');
  assert.notEqual(build('--sfx',sfx,'--audio',json).status,0);
  assert.equal(build('--sfx',sfx).status,0);
  const r=build('--replace','--audio',json);
  assert.equal(r.status,0,r.stderr);
  assert.ok(readFileSync(out,'utf8').includes('\\u003c/script> /* INSERT_GAME */'));
  assert.equal(build('--replace').status,0);
  assert.ok(!readFileSync(out,'utf8').includes('function makeMixer'));
});
test('同类去重、轮换与冷却。第五路音效不会挤掉音乐和配音',async()=>{
  const {m,src}=engine();
  assert.ok(await m.play('bg'));assert.ok(src[0].loop);assert.ok(await m.play('talk'));
  assert.ok(!await m.play('bg'));assert.ok(await m.play('a'));assert.ok(!await m.play('a'));
  src[2].onended();assert.ok(await m.play('a'));assert.notEqual(src[2].buffer,src[3].buffer);
  for(const id of ['b','c','d'])assert.ok(await m.play(id));
  assert.ok(!await m.play('e'));src[4].onended();assert.ok(!await m.play('b'));
  assert.ok(await m.play('e'));assert.ok(!src[0].stopped&&!src[1].stopped);
  m.clear();assert.ok(await m.play('b'));
});
test('发声避让与用户音量分离。旧台词结束、换线及跳过不串声',async()=>{
  const {m,src,gains}=engine();
  m.level('music',.2);assert.equal(m.level('music',2),false);
  assert.ok(await m.play('talk'));assert.equal(gains[4].value,.4);
  assert.ok(await m.play('next'));assert.ok(src[0].stopped);
  src[0].onended();m.stop('talk');assert.equal(gains[4].value,.4);
  m.level('voice',0);assert.equal(gains[4].value,1);
  m.level('voice',1);m.stop('next');assert.equal(gains[4].value,1);
  assert.equal(gains[1].value,.2);
});
test('换线、关声、重开与隐藏后，旧解码结果不能起播',async()=>{
  for(const act of [m=>m.stop('talk'),m=>m.clear(),m=>m.hold(true),m=>m.play('next')]){
    const {ctx,m,src}=engine();let resolve;
    ctx.decodeAudioData=()=>new Promise(r=>resolve=r);
    const old=m.play('talk');const after=act(m);resolve(1);
    assert.ok(!await old);await after;
    assert.equal(src.length,after?1:0);
  }
});
test('拒播和解码异常可通过后续有效手势重试',async()=>{
  const {ctx,m}=engine();
  const resume=ctx.resume;
  ctx.resume=async()=>{throw Error('blocked')};
  m.enable();assert.ok(!await m.play('talk'));
  ctx.resume=resume;m.enable();
  assert.ok(await m.play('talk'));
  // 拒播并不意味着解码失败。单独验证同一未缓存片段重试，不能抽到已缓存的变体。
  const retry=engine();let count=0;
  retry.ctx.decodeAudioData=async()=>{if(!count++)throw Error('decode');return 1};
  assert.ok(!await retry.m.play('talk'));assert.ok(await retry.m.play('talk'));
  assert.equal(count,2);
});
test('快速切后台再返回，较晚完成的挂起不能让音乐永远暂停',async()=>{
  const {ctx,m,src}=engine();
  await m.play('bg');await m.play('talk');let resolve;
  ctx.suspend=()=>new Promise(r=>resolve=()=>{ctx.state='suspended';r()});
  m.hold(true);assert.ok(!src[0].stopped&&src[1].stopped);
  m.hold(false);m.enable();resolve();
  assert.ok(await m.play('a'));assert.equal(ctx.state,'running');
  assert.equal(src.filter(n=>n.loop).length,1);
});

if(process.env.STATION_AUDIO_BROWSER)test('离线浏览器验证解锁、实际解码、Feed 往返、关声与字幕',async t=>{
  const {out,json,build}=setup(t);const r=build('--audio',json);
  assert.equal(r.status,0,r.stderr);
  const browser=await doctor.browserFor(process.env.STATION_AUDIO_BROWSER).launch();
  t.after(()=>browser.close());
  const page=await browser.newPage({offline:true,viewport:{width:390,height:844}});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>{
    window.starts=[];
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      window.starts.push(this.loop?'loop':'once');return start.apply(this,args);
    };
  });
  page.setDefaultTimeout(6000);
  await page.goto(pathToFileURL(out).href);
  await page.evaluate(()=>window.gameAssetsReady);
  assert.deepEqual(await page.evaluate(()=>starts),[]);
  await page.mouse.click(194,411);
  await page.waitForFunction(()=>starts.includes('loop')&&starts.includes('once'));
  assert.ok(await page.evaluate(()=>testAudio.play('line')));
  await page.evaluate(()=>dispatchEvent(new Event('local-feed-return')));
  assert.ok(!await page.evaluate(()=>testAudio.play('line')));
  await page.evaluate(()=>document.getElementById('enter').click());
  assert.equal(await page.evaluate(()=>starts.filter(s=>s==='loop').length),1);
  await page.locator('#sound').click();
  assert.ok(!await page.evaluate(()=>testAudio.play('line')));
  assert.equal(await page.evaluate(()=>testAudio.caption('line').speaker),'甲');
  assert.deepEqual(errors,[]);
});
