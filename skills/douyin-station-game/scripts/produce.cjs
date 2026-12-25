#!/usr/bin/env node
// 只处理本地 H5。通过同一份构建的逻辑、浏览器和本地静态检查，再把新目录交给试玩者。
const fs=require('node:fs');
const {resolve,dirname,basename,join,relative,isAbsolute}=require('node:path');
const {spawnSync}=require('node:child_process');
const assert=require('node:assert/strict');
const {parseArgs}=require('node:util');
const {build,plan,selection,openBatch,normalized}=require('./batch.cjs');
const {verify}=require('./play-batch.cjs');
const {read,sources}=require('./sim.cjs');
const {recipeKey,mechanic}=require('./editions.cjs');
const {inspect}=require('./doctor.cjs');

function compareHistory(items,folder,dirs=[]){
 const blocked=new Set(),reused=new Set();
 if(!dirs.length)return {checked:0,variants:[]};
 const rules=items.filter(m=>!m.recipe).map(m=>({id:m.id,code:sources(m,folder).code.trim().replace(/\s/g,'')}));
 for(const dir of dirs){
   const pack=openBatch(resolve(dir));
   for(const old of pack.games){
     for(const m of items){
       if(m.id===old.id||normalized(m.title)===normalized(old.title))blocked.add(m.id+' 与「'+old.title+'」编号或标题相同');
       if(m.recipe&&old.recipe&&mechanic(m)===mechanic(old)){
         reused.add(m.id);
         if(recipeKey(m.recipe)===recipeKey(old.recipe))blocked.add(m.id+' 与「'+old.title+'」题库或内容相同');
       }else if(normalized(m.decision)===normalized(old.decision))blocked.add(m.id+' 与「'+old.title+'」决策相同');
     }
     // 旧合集只有单文件 HTML，检查相同模块是否被换名字重复使用。不执行旧文件。
     if(!old.recipe&&rules.length){
       const html=read(join(resolve(dir),'games',old.id+'.html')).replace(/\s/g,'');
       for(const rule of rules)if(html.includes(rule.code))blocked.add(rule.id+' 直接沿用了「'+old.title+'」的代码');
     }
   }
 }
 if(blocked.size)throw Error('跨批次发现重复，请另做新选择，或按已有版本维护。\n'+[...blocked].slice(0,8).join('\n'));
 return {checked:dirs.length,variants:[...reused]};
}

async function shortlist(v,items){
 if(!v.topics){
   assert.ok(!v['include-reserve']&&!v.target,'--target 和 --include-reserve 需要 --topics');
   return {ids:selection(items,v.ids,v.count).map(m=>m.id)};
 }
 const {screen}=await import('./topics.mjs');
 const input=JSON.parse(read(resolve(v.topics)));
 if(v.target)input.目标日=v.target;
 const review=screen(input),tags=new Set(v['include-reserve']?['先试','备选']:['先试']);
 const eligible=review.候选.filter(row=>tags.has(row.状态));
 // 选题表可以大于本次获批范围。只检查明确指定的作品，仍须逐一符合筛选条件。
 if(v.ids){
   const titles=new Set(eligible.map(r=>r.题目));
   const selected=selection(items,v.ids,v.count);
   for(const m of selected)assert.ok(titles.has(m.title),'入选名单中不存在「'+m.title+'」，请核对筛选状态和作品名');
   return {ids:selected.map(m=>m.id),review};
 }
 const byName=new Map(items.map(m=>[m.title,m]));
 const pool=eligible.map(r=>{
   const row=byName.get(r.题目);
   assert.ok(row,'「'+r.题目+'」已入选但没有同名玩法，请先实现，不能拿其他游戏顶替');
   return row;
 });
 assert.ok(pool.length,'没有可生成的入选题目，请先复查选题');
 return {ids:selection(pool,v.ids,v.count).map(m=>m.id),review};
}

function audit(staging,evidence,env,pack){
 if(!env.python)return {status:'未运行',note:'没有找到 Python 3.9+，待补静态预查'};
 const [python,...opts]=env.python.cmd.split(' ');
 const file=join(evidence,'preflight.json');
 const run=spawnSync(python,[...opts,'-B',join(__dirname,'preflight.py'),staging,'--gallery','--report',file],
   {encoding:'utf8',windowsHide:true,env:{...process.env,PYTHONUTF8:'1'}});
 if(run.error)throw run.error;
 if(![0,1].includes(run.status)||!fs.existsSync(file))throw Error(run.stderr||'静态预查未完成');
 const reports=JSON.parse(read(file));
 assert.deepEqual(reports.map(row=>row.target).sort(),pack.games.map(m=>m.id+'.html').sort(),'静态检查文件不完整');
 const block=reports.filter(r=>r.verdict==='BLOCK'),open=reports.filter(r=>r.verdict==='PENDING');
 return {status:block.length?'BLOCK':open.length?'PENDING':'LOCAL_OK',block:block.length,pending:open.length,
    count:reports.length,note:'本地 H5 逐件预查。没有正式作品 ZIP、SDK 环境或投稿资料。'};
}

function inside(parent,path){
 const r=relative(parent,path);
 return r===''||(!isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+require('node:path').sep));
}

async function produce(v){
 // 命令行和直接调用共用同一道检查，不能以筛选排名代替本版的人工审批。
 assert.ok(v.ids&&v.count===undefined,'第 11 步需用 --ids 明确已确认的作品，不接受 --count 自动选题');
 require('./stages.cjs').check(v.review,v.ids,11);
 return runBatch(v);
}

async function runBatch(v){
 assert.ok(v.out,'请用 --out 指定一个新的交付目录');
 const out=resolve(v.out),dest=dirname(out),proof=resolve(v.evidence||out+'-验证');
 assert.ok(!inside(out,proof)&&!inside(proof,out),'试玩与测试资料要分开放置');
 assert.ok(!fs.existsSync(out),'交付目录已存在，请用新的目录名，保留原版');
 assert.ok(!fs.existsSync(proof)||!fs.readdirSync(proof).length,'验证目录已有其他结果，请改用空目录');
 const {items,folder}=plan(v.plan,v['allow-code']);
 const {ids,review}=await shortlist(v,items);
 const history=compareHistory(items.filter(m=>ids.includes(m.id)),folder,v.against);
 if(history.variants.length)console.log('沿用旧机制的新内容，单独计作版本',history.variants.join(','));
 const env=await inspect(false),engine=v.engine||'chromium';
 const engines=engine.split(',');
 assert.ok(engines.every(key=>['chromium','webkit'].includes(key))&&new Set(engines).size===engines.length,'引擎名错误或重复');
 for(const key of engines)assert.ok(env.browsers[key].launch!=='不可用',key+' '+env.browsers[key].message);
 fs.mkdirSync(dest,{recursive:true});fs.mkdirSync(proof,{recursive:true});
 const staging=fs.mkdtempSync(join(dest,'.'+basename(out)+'-测试中-'));
 const json=(name,data)=>fs.writeFileSync(join(proof,name),JSON.stringify(data,null,2)+'\n');
 const start=Date.now();
 if(review)json('topics.json',review);
 try{
   const pack=await build({out:staging,plan:v.plan,'allow-code':v['allow-code'],seed:v.seed,trials:v.trials||20,ids:ids.join(',')});
   const timing=Date.now();
   const preflight=audit(staging,proof,env,pack);
   const results=await verify({dir:staging,engine,plan:v.plan,'allow-code':v['allow-code'],jobs:v.jobs,cards:v.cards,evidence:proof});
   const passed=preflight.status!=='BLOCK'&&results.every(r=>r.passed===ids.length&&r.shelf.pass);
   const report={kind:'本地 H5',passed,history,seed:pack.seed,trials:pack.trials,games:pack.games.length,mechanisms:pack.mechanisms,
     decisions:pack.games.map(m=>({id:m.id,title:m.title,reference:m.reference,decision:m.decision,retry:m.retry})),
     bytes:pack.games.reduce((s,g)=>s+g.bytes,0),logicalRuns:pack.games.reduce((s,g)=>s+g.traces,0),
     browsers:results.map(r=>({engine:r.engine,version:r.version,passed:r.passed,audio:r.rows.filter(g=>g.audio==='通过').length,
       warnings:r.rows.filter(g=>g.warnings.length).length,errors:r.rows.reduce((s,g)=>s+g.errors.length,0),
       externalRequests:r.rows.reduce((s,g)=>s+g.external.length,0),shelf:r.shelf,failed:r.rows.filter(g=>!g.pass).map(g=>g.id)})),
     preflight,official:'未运行官方工具，未登录、授权、上传或投稿',clock:'浏览器使用虚拟时钟。没有测人类留存、真机帧率或平台分发。',
     elapsedMs:{build:timing-start,total:Date.now()-start}};
   json('summary.json',report);
   assert.ok(passed,'部分检查失败。详见 summary.json 和各引擎 report.json');
   // 暂存目录由本次运行创建，必须仍在指定父目录中，且禁止覆盖既有目录。
   assert.ok(dirname(fs.realpathSync(staging))===fs.realpathSync(dest)&&!fs.existsSync(out),'输出位置已变化，保留待查文件');
   fs.renameSync(staging,out);
   console.log('已完成本地试玩',report.mechanisms,'种玩法 /',report.games,'个版本，平台预查',preflight.status);
   console.log(join(out,'index.html'),join(proof,'summary.json'));
   if(report.browsers.some(r=>r.warnings))console.warn('有兼容性提醒，查看浏览器报告中的 warnings。');
   return report;
 }catch(e){
   console.error('未交付新版本。暂存目录',staging);throw e;
 }
}
module.exports={shortlist,compareHistory,produce};
if(require.main===module)(async()=>{
 const values={against:{type:'string',multiple:true}};
 for(const flag of ['out','evidence','topics','target','plan','ids','count','trials','seed','engine','jobs','review'])values[flag]={type:'string'};
 for(const flag of ['help','allow-code','include-reserve','cards'])values[flag]={type:'boolean'};
 const {values:v}=parseArgs({options:values});
 if(v.help)return console.log('第 11 步 · node scripts/produce.cjs --review 阶段记录.jsonl --ids id,id --out 新目录 --plan 内容.json [--allow-code] [--against 旧目录] [--topics 候选.json] [--target YYYY-MM-DD] [--include-reserve] [--trials 20] [--seed 1219] [--engine chromium,webkit] [--jobs 2] [--cards] [--evidence 证据目录]');
 await produce(v);
})().catch(e=>{console.error(e.message);process.exitCode=1});
