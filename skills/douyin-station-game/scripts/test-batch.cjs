const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const {join,dirname}=require('node:path');
const {root,read}=require('./sim.cjs');
const {plan,starter,validate,bundle,selection,build,openBatch}=require('./batch.cjs');
const {shortlist,compareHistory,produce}=require('./produce.cjs');
const {storyPaths,recipeKey}=require('./editions.cjs');
const {load,filterRows,render}=require('./cases.cjs');
const temp=fs.realpathSync(os.tmpdir());
function space(t){
 const dir=fs.mkdtempSync(join(temp,'station-test-'));
 t.after(()=>{
   const real=fs.realpathSync(dir);
   if(real===dir&&dirname(real)===temp)fs.rmSync(real,{recursive:true,force:true});
 });
 return dir;
}
const topics=join(root,'../topic-example.json');
// 仅用于验证字段和配对规则。没有默认题库、可发布作品或用户素材。
const record=()=>({id:'spec',title:'校验',group:'分类',tag:'标签',hint:'提示',hook:'目标',decision:'组合',retry:'重排',reference:'测试',
 bg:['#ffffff','#ffffff','#ffffff'],ink:'#102432',accent:'#633200',probe:[100,200],art:[],
 recipe:{template:'pairs',pairs:Array.from({length:4},(_,i)=>['a'+i,'b'+i])}});

test('案例有出处，样例能追到明确观察，离线输出不留模板记号',t=>{
 const d=load();
 assert.ok(d.urls<=d.rows.length&&d.pages<=d.urls);
 assert.ok(filterRows(d.rows,{level:'实玩',platform:'抖音'}).length>=3);
 assert.ok(filterRows(d.rows,{find:'开蚌',platform:'小红书'}).length);
 const dir=space(t),file=join(dir,'资料.html');
 render({html:file});assert.ok(!read(file).includes('/*@DATA@*/'));
 assert.throws(()=>render({html:file}),/EEXIST/);
});

test('追加多轮研究，不把原文日期或旧库采样日改成今天',t=>{
 const dir=space(t),filename=join(dir,'新样本.json');
 const d=load(),row={...d.rows[0],date:'2026-12-21',title:'对照实验复测',url:d.rows[0].url};
 const store=(data,asOf='2026-12-26')=>fs.writeFileSync(filename,JSON.stringify({asOf,rows:[data]}));
 store(row);
 const next=load([filename,filename]);
 assert.equal(next.urls,d.urls);
 assert.equal(next.asOf,'2026-12-26');
 assert.deepEqual(filterRows(next.rows,{since:'2026-12-25'}).map(r=>[r.title,r.date,r.observedOn]),[[row.title,row.date,'2026-12-26']]);
 assert.equal(filterRows(next.rows,{since:'2026-12-27'}).length,0);
 const page=join(dir,'合并.html');render({html:page,add:[filename]});assert.ok(read(page).includes(row.title));
 store(row,'2026-12-19');assert.throws(()=>load([filename]),/原文时间/);
 store(row,'2026-02-29');assert.throws(()=>load([filename]),/asOf/);
 store(d.rows[0]);assert.throws(()=>load([filename]),/同名记录/);
 store({...row,url:'file:///sample'});assert.throws(()=>load([filename]),/公开出处/);
});

test('相同动画不算点击反馈，跨时钟和跨局号的比较无效',()=>{
 const {count}=require('./first-touch.cjs');
 const a={pixels:Buffer.alloc(195*215*4,55),state:{round:1,t:.096}},b=structuredClone(a);
 assert.equal(count(a,b),0);
 b.pixels[0]+=19;assert.equal(count(a,b),0);b.pixels[0]++;b.pixels[1]+=90;
 assert.equal(count(a,b),1);b.state.t+=.12;assert.throws(()=>count(a,b),/时钟/);
 b.state.t=a.state.t;b.state.round++;assert.throws(()=>count(a,b),/局号/);
});

test('起步目录为空，不能覆盖旧项目或回退到示例',t=>{
 const out=join(space(t),'blank');
 assert.deepEqual(starter({out}),[]);
 assert.deepEqual(JSON.parse(read(join(out,'plan.json'))),[]);
 for(const folder of ['games','plays','images','audio'])assert.deepEqual(fs.readdirSync(join(out,folder)),[]);
 assert.throws(()=>plan(),/--plan/);
 assert.throws(()=>starter({out}),/已存在/);
 assert.throws(()=>plan(join(out,'plan.json')),/清单为空/);
 assert.throws(()=>selection([record()],'spec',1),/只能选一个/);
});

test('来源计划默认只读四种模板。去掉 recipe、路径越界、低对比和冒用构建字段均失败',t=>{
 const file=join(space(t),'plan.json');
 for(const [delta,pattern] of [
   [{recipe:null},/recipe/],[{recipe:undefined},/allow-code/],[{id:'../bad'},/id/],
   [{art:['..']},/图片名/],[{probe:[355,200]},/首击/],[{ink:'#fff2db'},/对比/],
   [{traces:43},/构建字段/],[{recipe:{template:'../code'}},/未知的数据模板/],
   [{recipe:{...record().recipe,descrip:'多余'}},/不识别字段/]
 ]){
   fs.writeFileSync(file,JSON.stringify([{...record(),...delta}]));
   assert.throws(()=>plan(file),pattern);
 }
 assert.throws(()=>validate([record(),{...record(),id:'z',title:'第二套'}]),/重复 decision/);
 assert.throws(()=>validate([record(),{...record(),id:'z',title:'校 验'}]),/重复 title/);
});

test('同一题序不重复计数，不接受路径越界或缺失的分支',()=>{
 const {recipe:r}=record(),key=recipeKey(r);
 r.pairs.reverse().forEach(pair=>pair.reverse());
 assert.equal(recipeKey(r),key);
 assert.throws(()=>storyPaths([{id:'start',where:'A',friend:0,line:'B',choices:[['a','提示','x'],['b','提示','y']]}]));
});

test('只读取用户项目的图片和声音，缺图、缺回执应明确报告',t=>{
 const dir=space(t),item=record();
 const silent=bundle(item,dir,10);
 assert.ok(silent.includes('wav={}'));
 item.art=['friends'];assert.throws(()=>bundle(item,dir,10),/缺少图片/);
 item.art=[];fs.mkdirSync(join(dir,'audio'));
 fs.writeFileSync(join(dir,'audio/shard.wav'),'fixture');
 assert.throws(()=>bundle(item,dir,10),/tap.wav/);
});

test('筛选结果只核对本次指定的作品，仍拒绝未入选或无审批的请求',async()=>{
 const one=[{id:'chosen',title:'一滴开花'}];
 assert.deepEqual((await shortlist({topics,ids:'chosen'},one)).ids,['chosen']);
 await assert.rejects(()=>shortlist({topics,ids:'chosen'},[{...one[0],title:'未入选'}]),/入选名单中不存在/);
 await assert.rejects(()=>shortlist({topics,ids:'unknown'},one),/不存在/);
 await assert.rejects(()=>shortlist({topics},[]),/没有同名玩法/);
 await assert.rejects(()=>shortlist({target:'2026-12-25'},one),/需要 --topics/);
 await assert.rejects(()=>produce({ids:'chosen'}),/缺少阶段记录/);
 await assert.rejects(()=>produce({count:'1'}),/明确已确认/);
});

test('只接收项目计划，输出可复核，改名重排也能识别重复机制',async t=>{
 const dir=space(t),file=join(dir,'plan.json'),out=join(dir,'dist');
 const row=record();row.probe=[78,136];
 fs.writeFileSync(file,JSON.stringify([row]));
 const opts={out,plan:file,trials:1};
 await build(opts);
 const built=openBatch(out),[item]=built.games;
 assert.equal(built.games.length,1);
 assert.equal(item.traces,4);
 assert.equal(read(join(out,'games',item.id+'.html')),bundle(row,dir,built.seed));
 await assert.rejects(()=>build(opts),/输出目录有文件/);
 row.id='next';row.title='新编号';row.recipe.pairs.reverse();
 assert.throws(()=>compareHistory([row],dir,[out]),/题库或内容/);
 row.recipe.pairs[0][0]='c1';
 assert.deepEqual(compareHistory([row],dir,[out]).variants,['next']);
});
