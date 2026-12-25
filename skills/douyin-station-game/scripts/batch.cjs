#!/usr/bin/env node
// 从已审阅的本地代码打包独立 H5，额外的计划文件只允许共址素材和固定目录布局。
const fs=require('node:fs');
const {resolve,join,dirname,extname}=require('node:path');
const assert=require('node:assert/strict');
const {Script}=require('node:vm');
const {parseArgs}=require('node:util');
const {read,root,validId,sources,simulate}=require('./sim.cjs');
const {checkRecipe,recipeKey,mechanic}=require('./editions.cjs');
const COLORS=/^#[a-f0-9]{6}$/i;
const mark='moment-arcade-1';
const esc=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const json=value=>JSON.stringify(value).replaceAll('<','\\u003c');
const normalized=str=>str.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu,'');
const channel=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
function luma(hex){
 const [r,g,b]=channel(hex).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return r*.2126+g*.7152+b*.0722;
}
function contrast(a,b){
 const x=luma(a),y=luma(b);
 return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}
function validate(items){
 assert.ok(Array.isArray(items)&&items.length,'清单为空');
 for(const meta of items){
   assert.ok(validId(meta.id),'无效 id '+meta.id);
   for(const name of ['title','group','tag','hint','hook','decision','retry','reference']){
     assert.ok(typeof meta[name]==='string'&&normalized(meta[name]).length>0,meta.id+' 未填写 '+name);
   }
   for(const [key,limit] of Object.entries({title:8,group:10,tag:6,hint:18,feedHint:18,afterHint:18,resumeText:6,hook:36})){
     if(meta[key]!==undefined)assert.ok(typeof meta[key]==='string'&&[...meta[key]].length<=limit&&!/[\r\n]/.test(meta[key]),meta.id+' '+key+' 请写成不超过 '+limit+' 字的一行');
   }
   assert.ok(Array.isArray(meta.bg)&&meta.bg.length===3&&[meta.ink,meta.accent,...meta.bg].every(x=>COLORS.test(x)),'请使用十六进制六位颜色 '+meta.id);
   assert.ok(Array.isArray(meta.art)&&meta.art.every(validId),'无效的图片名 '+meta.id);
   assert.ok(Array.isArray(meta.probe)&&meta.probe.length===2&&meta.probe.every(Number.isFinite)
     &&meta.probe[0]>=44&&meta.probe[0]<=346&&meta.probe[1]>=0&&meta.probe[1]<=430,'首击超出画布 '+meta.id);
   assert.ok(Math.min(contrast(meta.ink,meta.bg[0]),contrast(meta.ink,meta.bg[2]))>=3,meta.id+' 标题或提示对比不足');
   try{checkRecipe(meta)}catch(e){throw Error(meta.id+' '+e.message)}
 }
 for(const key of ['id','title','decision']){
   const seen=new Set();
   for(const m of items){
     const k=key==='decision'&&m.recipe?recipeKey(m.recipe):normalized(m[key]);
     assert.ok(!seen.has(k),'批次重复 '+key+' '+m.id);seen.add(k);
   }
 }
}
function plan(path,allowCode=false){
 assert.ok(path,'请用 --plan 指定自己的 plan.json，或用 --starter --out 新目录建立空项目');
 const file=resolve(path);
 const items=JSON.parse(read(file));
 validate(items);
 for(const m of items){
   assert.ok(!['traces','bytes','seed'].some(key=>key in m),m.id+' 请使用创作清单，去掉构建字段 traces/bytes/seed');
   assert.ok(m.recipe||allowCode,m.id+' 只有已审阅的自编模块才可使用 --allow-code。纯内容计划请指定 recipe。');
 }
 return {items,folder:dirname(file)};
}
function selection(items,ids,count){
 if(ids&&count)throw Error('--ids 与 --count 只能选一个');
 if(ids)return ids.split(',').map(id=>{
    const found=items.find(m=>m.id===id.trim());if(!found)throw Error('不存在 '+id);return found;
 });
 const n=count===undefined?items.length:Number(count);
 assert.ok(Number.isInteger(n)&&n>0&&n<=items.length,'请填写 1 至 '+items.length+'，增加种子不算新玩法');
 const pools=Array.from(new Set(items.map(m=>m.group))).map(group=>items.filter(m=>m.group===group));
 const out=[];
 while(out.length<n)for(const pool of pools)if(pool.length&&out.length<n)out.push(pool.shift());
 return out;
}
function gallery(dir,rows,covers=[]){
 const html=read(join(root,'gallery.html')),names=[...new Set(rows.map(row=>row.group))];
 const short=new Map([['解压与手作','手作'],['机关与巧思','解谜'],['眼力与身手','挑战'],['小店与故事','故事']]);
 const tabs=['全部',...names].map((name,i)=>'<button data-tab="'+i+'" aria-pressed="'+(i===0)+'" aria-label="'+esc(name)+'">'+
    (short.has(name)?'<span class="full">'+esc(name)+'</span><span class="brief">'+short.get(name)+'</span>':esc(name))+'</button>').join('');
 const cards=rows.map((m,i)=>{
   const src='thumbs/'+m.id+'.webp',art=covers.includes(m.id)&&fs.existsSync(join(dir,src));
   const link='games/'+m.id+'.html';
   return '<article data-tab="'+(names.indexOf(m.group)+1)+'" data-tags="'+esc(m.tag+' '+m.title+' '+m.hook+' '+m.group+' '+m.id)+'">'+
     '<a class="tile" href="'+link+'?shelf=1">'+
     '<div class="shot" style="color:'+m.ink+';background:linear-gradient(140deg,'+m.bg.join(',')+')">'+
     (art?'<img src="'+src+'" alt="'+esc(m.title)+'开局" loading="'+(i<8?'eager':'lazy')+'">':'<strong>'+esc(m.title.slice(0,1))+'</strong>')+
     '<span class="no">'+String(i+1).padStart(2,'0')+'</span></div>'+
     '<div class="copy"><h2>'+esc(m.title)+'</h2><p>'+esc(m.hook)+'</p></div></a>'+
     '<footer><span>'+esc(m.tag)+'</span><a href="'+link+'?feed=1&amp;shelf=1" aria-label="'+esc(m.title)+'单击预演">单击预演 ↗</a></footer></article>';
 }).join('\n');
 const n=new Set(rows.map(mechanic)).size;
 const count=n===rows.length?rows.length+' 款':n+' 种玩法 · '+rows.length+' 个版本';
 fs.writeFileSync(join(dir,'index.html'),html.replace(/@(tabs|cards|count|groups)@/g,(_,key)=>({tabs,cards,count,groups:names.length})[key]));
}
function bundle(m,folder,seed){
 const {code,track}=sources(m,folder);
 assert.ok(fs.existsSync(track),m.id+' 缺少测试轨迹');
 const pictures={},wav={};
 for(const key of m.art){
   const file=['png','webp','jpg'].map(ext=>join(folder,'images',key+'.'+ext)).find(path=>fs.existsSync(path));
   assert.ok(file,m.id+' 缺少图片 '+key);
   const type=extname(file).slice(1).replace('jpg','jpeg');
   pictures[key]='data:image/'+type+';base64,'+fs.readFileSync(file,'base64');
 }
 for(const key of ['tap','shard','swish','water']){
   const file=join(folder,'audio',key+'.wav');
   if(fs.existsSync(file))wav[key]=fs.readFileSync(file,'base64');
 }
 assert.ok(!Object.keys(wav).length||wav.tap,m.id+' 使用音效时请提供 audio/tap.wav 作为开声回执');
 const modules=[
   'const meta='+json({...m,seed})+',pictures='+json(pictures)+',wav='+json(wav)+';',
   read(join(root,'session.js')),read(join(root,'kit.js')),code,read(join(root,'runtime.js'))
 ].join('\n');
 assert.ok(!/<\/script\b/i.test(modules),m.id+' 包含可能截断内嵌脚本的闭合标签');
 assert.ok(!/\bMath\.random\s*\(/.test(code),m.id+' 玩法必须使用可复现随机数');
 new Script('"use strict";(()=>{\n'+modules+'\n})();',{filename:m.id+'.js'});
 const tokens={title:esc(m.title),ink:m.ink,accent:m.accent,rgb:channel(m.ink).join(','),
   button:contrast(m.accent,'#ffffff')>=contrast(m.accent,'#141424')?'#ffffff':'#141424',
   top:m.bg[0],middle:m.bg[1],bottom:m.bg[2],tag:esc(m.tag),hint:esc(m.hint),
   sheet:luma(m.ink)>.4?'#ffffff14':'#ffffff54'};
 return read(join(root,'shell.html')).replace(/@([a-z]+)@/g,(all,key)=>tokens[key]??all)
    .replace('/* @modules@ */',()=>modules);
}
function openBatch(dir){
 const pack=JSON.parse(read(join(dir,'batch.json')));
 assert.ok(pack.format===mark,'无法识别批次格式，请指定本工具的输出目录');
 validate(pack.games);return pack;
}
// 起步目录只给结构，不携带游戏、素材或可执行的项目代码。
function starter(options){
 assert.ok(options.out&&!options.plan&&!options.refresh&&!options.ids&&!options.count&&!options.list,
   '请单独用 --starter --out 新目录');
 const directory=resolve(options.out);
 assert.ok(!fs.existsSync(directory),'起步目录已存在，改用新路径');
 fs.mkdirSync(directory,{recursive:true});
 for(const sub of ['games','plays','images','audio'])fs.mkdirSync(join(directory,sub));
 const file=join(directory,'plan.json');
 fs.writeFileSync(file,'[]\n',{flag:'wx'});
 console.log(file,'空项目。按 references/authoring.md 填写自己的内容和素材。');
 return [];
}
async function build(options){
 const directory=resolve(options.out||'本地构建');
 const {items,folder}=plan(options.plan,options['allow-code']);
 validate(items);
 const selected=selection(items,options.ids,options.count);
 validate(selected);
 const seed=Number(options.seed??1219),tries=Number(options.trials??5);
 assert.ok(Number.isInteger(seed)&&seed>=0&&seed<=4294967295,'seed 应为无符号32位整数');
 assert.ok(Number.isInteger(tries)&&tries>0&&tries<=1000,'trials 为 1 至 1000');
 if(fs.existsSync(directory)&&fs.readdirSync(directory).length){
   assert.ok(options.refresh,'输出目录有文件。改用空目录，或在同一批次上显式指定 --refresh');
   const old=openBatch(directory);
   assert.deepEqual(old.games.map(m=>m.id).sort(),selected.map(m=>m.id).sort(),'复写只能使用同一组 id，请改用其他空目录');
 }
 const ready=[],codes=new Set(),fail=[];
 for(const m of selected){
   try{
     const code=m.recipe?recipeKey(m.recipe):sources(m,folder).code.trim().replace(/\s/g,'');
     assert.ok(!codes.has(code),'与前一个玩法代码相同');codes.add(code);
     const html=bundle(m,folder,seed);
     const trials=await simulate(m,tries,seed,folder);
     ready.push({m:{...m,seed,bytes:Buffer.byteLength(html),traces:trials.length*2},html});
     console.log('PASS',m.id,m.title,trials.length*2,'条逻辑轨迹');
   }catch(e){fail.push(m.id);console.error('FAIL',m.id,e.stack||e)}
 }
 if(fail.length)throw Error('未写出新批次，请先修复 '+fail.join('、'));
 fs.mkdirSync(join(directory,'games'),{recursive:true});
 const games=ready.map(r=>r.m);
 for(const row of ready)fs.writeFileSync(join(directory,'games',row.m.id+'.html'),row.html);
 const pack={format:mark,seed,trials:tries,mechanisms:new Set(games.map(mechanic)).size,covers:[],games};
 fs.writeFileSync(join(directory,'batch.json'),JSON.stringify(pack,null,2)+'\n');
 gallery(directory,games);
 console.log(games.length,'个本地 H5，'+pack.mechanisms+' 种玩法，尚需浏览器验收。',join(directory,'index.html'));
 return pack;
}
module.exports={build,bundle,gallery,validate,openBatch,plan,selection,contrast,starter,normalized};
if(require.main===module)(async()=>{
 const {values:v}=parseArgs({options:{plan:{type:'string'},out:{type:'string'},ids:{type:'string'},count:{type:'string'},
   seed:{type:'string'},trials:{type:'string'},'allow-code':{type:'boolean'},refresh:{type:'boolean'},starter:{type:'boolean'},list:{type:'boolean'},help:{type:'boolean'}}});
 if(v.help)return console.log('node scripts/batch.cjs --starter --out 新目录 或 node scripts/batch.cjs --plan 计划.json [--out 目录] [--ids id,id | --count 数量] [--allow-code] [--seed 1219] [--trials 5] [--refresh] [--list]');
 if(v.starter)return starter(v);
 if(v.list)return plan(v.plan,v['allow-code']).items.forEach(x=>console.log(x.id,x.group,x.title,x.tag));
 await build(v);
})().catch(e=>{console.error(e.message);process.exitCode=1});
