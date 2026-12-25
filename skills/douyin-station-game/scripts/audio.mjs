// 短片段本地预演。只读取项目中已确认的成品，正式工程用宿主的包内文件和生命周期。
import {readFileSync,realpathSync} from 'node:fs';
import {dirname,isAbsolute,relative,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

export function readBank(path){
  const root=dirname(realpathSync(path));
  const doc=JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''));
  const cues=Object.create(null),clips=[],seen=new Map();
  let bytes=0;
  if(!doc||typeof doc!=='object'||Array.isArray(doc)||!Object.keys(doc).length)throw Error('声音清单必须是非空事件表');
  function load(file){
    if(typeof file!=='string'||!file||isAbsolute(file)||file.includes(':')||/^[\\/]/.test(file))
      throw Error('只能使用清单目录内的相对路径');
    const target=realpathSync(resolve(root,file)),local=relative(root,target);
    if(isAbsolute(local)||local==='..'||local.startsWith('..'+sep))throw Error('音频超出清单目录');
    if(seen.has(target))return seen.get(target);
    const data=readFileSync(target);
    // 只筛明显误选的文件，解码能力和有无声音由目标浏览器与实听确认。
    const wav=/\.wav$/i.test(target)&&data.length>44&&data.toString('latin1',0,4)==='RIFF'
      &&data.readUInt32LE(4)+8===data.length&&data.toString('latin1',8,12)==='WAVE';
    const mp3=/\.mp3$/i.test(target)&&data.length>10&&(data.toString('latin1',0,3)==='ID3'||(data.readUInt16BE(0)&0xffe6)===0xffe2);
    if(!wav&&!mp3)throw Error('请检查音频文件头和扩展名 '+file);
    bytes+=data.length;
    seen.set(target,clips.length);
    return clips.push(data.toString('base64'))-1;
  }
  for(const [id,item] of Object.entries(doc)){
    if(!/^[a-z][a-z0-9_.-]*$/i.test(id)||!item||typeof item!=='object')throw Error('无效声音事件 '+id);
    const {bus,files,gain=1,cooldownMs=0,speaker,caption}=item;
    if(!['voice','music','sfx'].includes(bus)||!Array.isArray(files)||!files.length||
      (bus!=='sfx'&&files.length!==1))throw Error(id+' 需指定 bus 和文件列表，仅音效可有多个变体');
    if(['start','scrub','burst','pulse'].includes(id)&&bus!=='sfx')throw Error(id+' 是外壳保留的音效事件');
    if(!Number.isFinite(gain)||gain<0||gain>1||!Number.isFinite(cooldownMs)||cooldownMs<0)throw Error(id+' 增益或冷却时间有误');
    const indices=files.map(load);
    if(new Set(indices).size!==indices.length)throw Error(id+' 变体重复');
    const cue=cues[id]={bus,indices,gain,cooldownMs};
    if(bus==='voice'){
      if(![speaker,caption].every(s=>typeof s==='string'&&s.trim()))throw Error(id+' 缺说话人或字幕');
      cue.speaker=speaker;cue.caption=caption;
    }
  }
  return {cues,clips,bytes};
}

// 此函数由 build.mjs 内联。不能捕获 Node 模块变量。调用方控制字幕与判定。
export function makeMixer(bank,AudioEngine){
  const lookup=id=>Object.hasOwn(bank.cues,id)?bank.cues[id]:null;
  const active=new Map(),last=new Map(),recent=new Map(),decoded=new Map();
  const levels={music:0.5,voice:1,sfx:0.8},buses={};
  let ctx,duck,held=false,unlock,pausing;
  const slot=(id,cue)=>cue.bus==='sfx'?'sfx:'+id:cue.bus;
  function follow(node,value,time){
    node.gain.setTargetAtTime(value,ctx.currentTime,time);
  }
  function release(key,entry){
    if(active.get(key)!==entry)return; // 旧句结束不能解除新句的避让
    active.delete(key);
    if(entry.node){entry.node.disconnect();entry.volume.disconnect()}
    if(key==='voice'&&duck)follow(duck,1,.09);
  }
  function cancel(key){
    const entry=active.get(key);
    if(!entry)return;
    release(key,entry);
    entry.node?.stop();
  }
  function stop(id){
    const cue=lookup(id);
    if(cue){
      const key=slot(id,cue);
      if(active.get(key)?.id===id)cancel(key);
    }
  }
  function clear(keepMusic=false){
    for(const key of active.keys())if(!keepMusic||key!=='music')cancel(key);
    recent.clear();
  }
  function enable(){
    if(held||!AudioEngine)return false;
    try{
      if(!ctx){
        ctx=new AudioEngine();
        const master=ctx.createGain();master.gain.value=.35;master.connect(ctx.destination);
        for(const [bus,value] of Object.entries(levels)){
          buses[bus]=ctx.createGain();buses[bus].gain.value=value;buses[bus].connect(master);
        }
        duck=ctx.createGain();duck.connect(buses.music);
      }
      // 真机的 suspend 可能晚于回前台才完成。先在手势内申请恢复，再复核最后一次挂起。
      const pending=pausing;
      const request=ctx.resume().then(()=>true,()=>false);
      unlock=Promise.all([pending,request]).then(async([,ok])=>{
        if(held||!ok)return false;
        if(pending&&ctx.state==='suspended')await ctx.resume();
        return ctx.state==='running';
      }).catch(()=>false);
      return true;
    }catch{return false}
  }
  function hold(value){
    if(held===value)return;
    held=value;
    if(!held)return;
    clear(true);
    // 保留已经起播的音乐位置，弃掉尚未解码的旧请求。
    if(!active.get('music')?.node)cancel('music');
    if(ctx){
      const request=pausing=ctx.suspend().catch(()=>{if(held&&pausing===request)clear()});
      request.then(()=>{if(pausing===request)pausing=null});
    }
  }
  function level(bus,value){
    if(!Object.hasOwn(levels,bus)||!Number.isFinite(value)||value<0||value>1)return false;
    levels[bus]=value;
    if(buses[bus])follow(buses[bus],value,.015);
    const line=active.get('voice');
    if(bus==='voice'&&duck&&line?.node)follow(duck,value>0 && lookup(line.id).gain>0 ? .4 : 1,.025);
    return true;
  }
  function buffer(i){
    if(!decoded.has(i)){
      const raw=Uint8Array.from(atob(bank.clips[i]),ch=>ch.charCodeAt(0));
      // 只复用有效缓冲。解码失败不锁死以后的重试。
      const request=ctx.decodeAudioData(raw.buffer);
      decoded.set(i,request);
      request.catch(()=>{if(decoded.get(i)===request)decoded.delete(i)});
    }
    return decoded.get(i);
  }
  async function play(id){
    const cue=lookup(id);
    if(!cue||!ctx||held)return false;
    const key=slot(id,cue),now=performance.now();
    if(active.get(key)?.id===id||now-(recent.get(id)??-Infinity)<cue.cooldownMs)return false;
    if(cue.bus==='sfx'&&[...active.keys()].filter(k=>k.startsWith('sfx:')).length>=4)return false;
    cancel(key);
    const entry={id};
    active.set(key,entry);
    const pool=cue.indices.filter(i=>cue.indices.length===1||i!==last.get(id));
    const i=pool[Math.floor(Math.random()*pool.length)];
    try{
      const [data,ready]=await Promise.all([buffer(i),unlock]);
      if(held||!ready||ctx.state!=='running'||active.get(key)!==entry||
         (cue.bus==='sfx'&&performance.now()-now>250)){
        release(key,entry);return false;
      }
      const node=entry.node=ctx.createBufferSource(),volume=entry.volume=ctx.createGain();
      node.buffer=data;node.loop=key==='music';volume.gain.value=cue.gain;
      node.connect(volume);volume.connect(key==='music'?duck:buses[cue.bus]);
      node.onended=()=>release(key,entry);
      node.start();last.set(id,i);recent.set(id,performance.now());
      if(key==='voice'&&levels.voice>0&&cue.gain>0)follow(duck,.4,.02);
      return true;
    }catch{
      release(key,entry);console.warn('音频未播放 '+id);return false;
    }
  }
  return {enable,clear,hold,play,stop,level,isMusic:id=>lookup(id)?.bus==='music',caption(id){
    const c=lookup(id);
    return c?.bus==='voice'?{speaker:c.speaker,caption:c.caption}:null;
  }};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    if(!process.argv[2])throw Error('用法  node scripts/audio.mjs 项目/audio.json');
    const {cues,clips,bytes}=readBank(process.argv[2]);
    console.log(JSON.stringify({events:Object.keys(cues).length,files:clips.length,bytes,
      note:'仅核对本地事件表和文件头。授权、解码、混音、字幕显示和真机仍需验证。'}));
  }catch(e){console.error(e.message);process.exitCode=1}
}
