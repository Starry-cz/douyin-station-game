import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { Script } from 'node:vm';
import { readBank, makeMixer } from './audio.mjs';

const [source, dest, ...options] = process.argv.slice(2);
function usage(){
  console.error('用法  node scripts/build.mjs <玩法.js> <输出/index.html> [--sprite 名称=图片路径]... [--pixelfx 同名素材=图集.json]... [--sfx 事件=音效.wav]... [--audio 项目/audio.json] [--replace]\n音效事件可选 start、scrub、burst、pulse');
  process.exit(2);
}
// 逐块读取，兼容 fmt 与 data 之间的附加信息，不依赖固定 44 字节头。
function isWav(bytes){
  const tag=i=>bytes.toString('latin1',i,i+4);
  if(tag(0)!=='RIFF'||tag(8)!=='WAVE'||bytes.readUInt32LE(4)+8!==bytes.length)return false;
  let frame=0;
  for(let p=12;p+8<=bytes.length;){
    const size=bytes.readUInt32LE(p+4),start=p+8;
    if(start+size>bytes.length)return false;
    if(tag(p)==='fmt '){
      if(size<16||!bytes.readUInt16LE(start+2)||!bytes.readUInt32LE(start+4))return false;
      frame=bytes.readUInt16LE(start+12);
    }
    if(tag(p)==='data')return frame>0&&size>0&&size%frame===0;
    p=start+size+(size%2);
  }
  return false;
}
if (!source || !dest || !/\.html$/i.test(dest)) usage();
const sprites = Object.create(null);
const images = Object.create(null);
const sheets = Object.create(null);
const sounds = Object.create(null);
let replace = false;
let bank;
for(let i=0;i<options.length;i++){
  if (options[i]==='--replace'){replace=true;continue}
  const flag=options[i];
  if(flag==='--audio'){
    if(bank||!options[i+1])usage();
    bank=readBank(options[++i]);continue;
  }
  if (flag!=='--sprite'&&flag!=='--sfx'&&flag!=='--pixelfx') usage();
  const pair=/^([a-zA-Z][a-zA-Z_0-9]*)=(.+)$/.exec(options[++i]||'');
  if (!pair) usage();
  const [,key,path]=pair;
  if(flag==='--pixelfx'){
    if(key in sheets)throw Error('特效重名 '+key);
    sheets[key]=path;
    continue;
  }
  if(flag==='--sfx'){
    if(!['start','scrub','burst','pulse'].includes(key))usage();
    if(key in sounds)throw Error('音效事件重复 '+key);
    const bytes=readFileSync(path);
    if(!isWav(bytes))throw Error('请使用完整的 WAV 音效 '+path);
    sounds[key]=bytes.toString('base64');
    continue;
  }
  if (key in sprites) throw Error('素材重名 '+key);
  const bytes=readFileSync(path);
  const png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const webp=bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP';
  if (!png&&!webp) throw Error('请使用真实的 PNG 或 WebP 图片 '+path);
  images[key]={path,header:Buffer.from(bytes.subarray(0,24))};
  sprites[key]='data:image/'+(png?'png':'webp')+';base64,'+bytes.toString('base64');
}
const template = readFileSync(new URL('../assets/stage.html', import.meta.url), 'utf8');
const game = readFileSync(source, 'utf8');
if (/<\/script\b/i.test(game)) throw Error('玩法文件里不能直接写 script 闭合标签');
if (!/\bfunction\s+makeGame\s*\(/.test(game)) throw Error('缺少 makeGame(api)');
for(const [,name] of game.matchAll(/^\/\/ @sprite (\w+)\s*$/gm)){
  if (!(name in sprites)) throw Error('缺少素材，请指定 --sprite '+name+'=素材路径');
}
for(const [,name] of game.matchAll(/^\/\/ @pixelfx (\w+)\s*$/gm)){
  if (!(name in sheets)) throw Error('缺少图集，请指定 --pixelfx '+name+'=图集.json');
}
let fxSource='';
if(Object.keys(sheets).length){
  const {readPixelFx,attachPixelFx}=await import('./pixelfx.mjs');
  const effects=Object.create(null);
  for(const [key,path] of Object.entries(sheets)){
    if(!(key in images))throw Error('特效缺少同名 --sprite '+key+'=图集.png');
    effects[key]=readPixelFx(JSON.parse(readFileSync(path,'utf8')),images[key]);
  }
  fxSource='('+attachPixelFx.toString()+')(api,'+JSON.stringify(effects)+');\n';
}
// 仅对显式声明的玩法内嵌弹性轮廓，其他项目的产物不变。
const ring = /^\/\/ @soft-ring[ \t]*\r?$/m.test(game)
  ? readFileSync(new URL('../assets/soft-ring.js', import.meta.url),'utf8')+'\n' : '';
bank??={cues:Object.create(null),clips:[]};
for(const [key,data] of Object.entries(sounds)){
  if(bank.cues[key])throw Error('音效事件重复 '+key);
  bank.cues[key]={bus:'sfx',indices:[bank.clips.push(data)-1],gain:1,cooldownMs:0};
}
// 无音源的项目不内嵌播放器。字幕作为数据进入内联 script，不能闭合标签。
const mixer=bank.clips.length?'('+makeMixer.toString()+')('+JSON.stringify(bank).replaceAll('<','\\u003c')+',AudioEngine)':'null';
const parts={SPRITE_MAP:JSON.stringify(sprites),MIXER:mixer,INSERT_GAME:ring+fxSource+game};
const html=template.replace(/\/\* (SPRITE_MAP|MIXER|INSERT_GAME) \*\//g,(_,k)=>parts[k]);
new Script(html.split('<script>')[1].split('</script>')[0], { filename: source });
if (resolve(source) === resolve(dest)) throw Error('请将产物与源码分开');
mkdirSync(dirname(resolve(dest)), { recursive: true });
writeFileSync(dest, html, { flag: replace ? 'w' : 'wx' });
console.log('已生成本地 H5', dest, Buffer.byteLength(html), 'bytes');
