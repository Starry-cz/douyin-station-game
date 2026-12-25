#!/usr/bin/env node
// 读取已标明证据层级的观察库。原始记录离线可读，核查热度和平台规范须另查当期来源。
const fs=require('node:fs');
const {join,dirname,resolve,relative,sep}=require('node:path');
const {parseArgs}=require('node:util');
const assert=require('node:assert/strict');
const {read}=require('./sim.cjs');
const {openBatch}=require('./batch.cjs');
const base=resolve(__dirname,'../assets');
const names=['抖音','哔哩哔哩','小红书与对照','海外对照'];
const json=file=>JSON.parse(read(file));
const validDate=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d);
function load(append=[]){
 const lessons=json(join(base,'lessons.json'));
 const initial='2026-12-24';
 const rows=names.flatMap(name=>json(join(base,'cases',name+'.json'))).map(row=>({...row,observedOn:initial}));
 let asOf=initial;
 // 项目里的新笔记不必写回技能源文件。采样日期与原文日期分开，旧样本不随新材料一起变新。
 const extra=new Set([join(base,'cases','取景与复盘.json'),...append.map(v=>resolve(v))]);
 for(const file of extra){
   const batch=json(file);
   assert.ok(validDate(batch.asOf)&&Array.isArray(batch.rows)&&batch.rows.length,'补充记录需要 asOf 和非空 rows '+file);
   if(batch.asOf>asOf)asOf=batch.asOf;
   for(const row of batch.rows)rows.push({...row,observedOn:batch.asOf});
 }
 const titles=new Set(),urls=new Set(),pages=new Set(),links=new Set();
 for(const row of rows){
   for(const field of ['title','platform','url','level','observed','action','hook','family','test','kind'])
     assert.ok(typeof row[field]==='string'&&row[field].trim(),'缺字段 '+field+' '+row.title);
   assert.ok(!titles.has(row.title),'同名记录，先核对版本 '+row.title);titles.add(row.title);
   assert.ok(['正文','实玩','摘要'].includes(row.level),'证据层级未知');
   assert.ok(row.date===''||validDate(row.date)&&row.date<=row.observedOn,'原文时间异常或晚于观察日 '+row.title);
   assert.ok(row.moreUrls===undefined||Array.isArray(row.moreUrls),'补充链接请用数组 '+row.title);
   for(const url of [row.url,...row.moreUrls||[]]){
     const u=new URL(url);
     assert.ok(u.protocol==='https:'&&!u.username&&!u.password,'请核对公开出处 '+row.title);
     links.add(u.href);
   }
   urls.add(row.url);pages.add(row.url.split('#')[0]);
 }
 for(const lesson of lessons){
   for(const source of lesson.sources)assert.ok(titles.has(source),'经验缺出处 '+source);
 }
 return {lessons,rows,urls:urls.size,pages:pages.size,links:links.size,asOf};
}
function filterRows(rows,v){
 const words=(v.find||'').toLowerCase().trim().split(/\s+/);
 if(v.since)assert.ok(validDate(v.since),'--since 需要有效的观察日期');
 return rows.filter(r=>(!v.since||r.observedOn>=v.since)&&(!v.platform||r.platform===v.platform)&&(!v.level||r.level===v.level)
   &&words.every(w=>[r.kind,r.title,r.family,r.observed,r.action,r.hook,r.test].join(' ').toLowerCase().includes(w)));
}
function render(v){
 const data=load(v.add),file=resolve(v.html);
 if(v.games){
   const dir=resolve(v.games),pack=openBatch(dir);
   const path=relative(dirname(file),dir).split(sep).map(encodeURIComponent).join('/');
   assert.ok(path&&!/^[a-z]%3a/i.test(path),'研究页和试玩目录应在同一磁盘的不同目录');
   data.path=path;
   data.games=pack.games.map(m=>{
     const link='games/'+m.id+'.html',cover='thumbs/'+m.id+'.webp';
     assert.ok(fs.existsSync(join(dir,link)),'找不到 '+link);
     return {id:m.id,title:m.title,reference:m.reference,bg:m.bg,link,
        cover:pack.covers?.includes(m.id)&&fs.existsSync(join(dir,cover))?cover:''};
   });
 }
 if(v.proof){
   const dir=resolve(v.proof),get=name=>json(join(dir,name+'.json'));
   const bench=get('summary');
   assert.equal(bench.games,data.games?.length,'请传入与证据相符的 --games');
   assert.deepEqual(bench.decisions.map(m=>m.id),data.games.map(m=>m.id));
   assert.ok(bench.passed,'验证尚未通过');
   data.lab={bench};
   if(fs.existsSync(join(dir,'touch.json'))){
     const records=get('touch');
     data.lab.touch=records.map(d=>{
       const expected=data.games.flatMap(g=>['详情','预演'].map(s=>g.id+'|'+s)).sort();
       assert.equal(d.seed,bench.seed,'首击报告种子不匹配');
       assert.deepEqual(d.rows.map(r=>r.id+'|'+r.scene).sort(),expected,'首击证据不完整');
       return {engine:d.engine,count:d.rows.length,changed:d.rows.filter(r=>!r.control&&(r.now>0||r.later>0)).length,review:d.review};
     });
   }
   if(fs.existsSync(join(dir,'art.json'))){
     const art=get('art');
     assert.equal(art.seed,bench.seed,'存图证据局号不匹配');
     const path=relative(dirname(file),join(dir,'成片')).split(sep).map(encodeURIComponent).join('/');
     assert.ok(path&&!/^[a-z]%3a/i.test(path),'成片和报告须在同一磁盘');
     const samples=art.engines[0].rows;
     for(const r of samples){
       assert.ok(data.games.some(g=>g.id===r.id),'存图证据对应的游戏缺失');
       assert.ok(art.engines.every(e=>e.rows.some(t=>t.id===r.id&&!t.repeated&&t.changed>0)),'存图对照未通过');
       for(const side of ['a','b'])assert.ok(fs.existsSync(join(dir,'成片',r.id+'-'+side+'.png')),'成片文件不完整 '+r.id);
     }
     data.lab.art={path,samples,engine:art.engines[0].engine};
   }
 }
 const page=read(join(base,'study.html')).replace('/*@DATA@*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'));
 fs.mkdirSync(dirname(file),{recursive:true});
 fs.writeFileSync(file,page,{flag:v.refresh?'w':'wx'});
 console.log(file,data.rows.length,'条记录');
}
module.exports={load,filterRows,render};
if(require.main===module){
 const {values:v}=parseArgs({options:{add:{type:'string',multiple:true},since:{type:'string'},find:{type:'string'},level:{type:'string'},platform:{type:'string'},json:{type:'boolean'},
   html:{type:'string'},games:{type:'string'},proof:{type:'string'},refresh:{type:'boolean'},help:{type:'boolean'}}});
 if(v.help)console.log('node scripts/cases.cjs [--add 补充观察.json] [--since 观察日] [--find 多个关键词] [--platform 抖音] [--level 实玩] [--json] 或 --html 新文件 [--games 试玩目录] [--proof 实验资料目录] [--refresh]');
 else if(v.html)render(v);
 else {
   const d=load(v.add),rows=filterRows(d.rows,v);
   if(v.json)console.log(JSON.stringify(rows,null,2));
   else{
     console.log('截至 '+d.asOf+'，'+rows.length+'/'+d.rows.length+' 条记录，完整库 '+d.urls+' 条不同主链接，'+d.pages+' 个去片段页面。');
     for(const r of rows)console.log('【'+r.platform+' · '+r.level+'】'+r.title+'　'+r.action+'\n  '+r.test+'\n  '+r.url);
   }
 }
}
