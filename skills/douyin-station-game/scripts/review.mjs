#!/usr/bin/env node
// 完整验收记录核对器。只读本地文件，检查记录是否完整，不替人判断好不好玩。
import {readFileSync,statSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';

const maxima={'玩法与趣味':25,'美术与界面':20,'操作与流畅度':15,'复玩价值':15,'声音与动画':10,'稳定与兼容':10,'创新':5};
const steps=['功能','体验','重验','独立复核'];
const entry=()=>({observation:'',file:''});
const blank={
 title:'',version:'',build:'',
 rounds:[{source:'agent',start:'',end:'',idleSeconds:0,outcome:'',file:''}],
 checks:Object.fromEntries(steps.map(name=>[name,entry()])),
 scores:Object.fromEntries(Object.keys(maxima).map(name=>[name,{points:null,...entry()}])),
 blockers:null
};
const filled=s=>typeof s==='string'&&s.trim().length>0;
function stamp(s){
 if(!filled(s)||!/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.test(s))return NaN;
 // Date.parse 会把 2 月 30 日滚动到 3 月。先核对本地日历日，再应用时区。
 const day=s.slice(0,10),midnight=Date.parse(day+'T00:00:00Z');
 return Number.isFinite(midnight)&&new Date(midnight).toISOString().startsWith(day)?Date.parse(s):NaN;
}

function review(file){
 const path=resolve(file),doc=JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''));
 const problems=[],omitted=[],scores=[];
 const problem=s=>problems.push(s);
 // 用实际文件标识排除大小写变体、符号链接等指向记录或构建本身的路径。
 const identity=name=>{
  if(!filled(name))return null;
  try{
   const f=statSync(resolve(dirname(path),name),{bigint:true});
   return f.isFile()&&f.size>0n?String(f.dev)+'/'+f.ino:null;
  }catch{return null}
 };
 const record=identity(path),build=identity(doc.build);
 const evidence=name=>![null,record,build].includes(identity(name));
 const proof=item=>filled(item?.observation)&&evidence(item.file);
 if(!filled(doc.title)||!filled(doc.version)||!build||build===record)problem('缺少作品名、候选版本或可读构建');
 for(const step of steps)if(!proof(doc.checks?.[step]))problem(step+'缺少观察或证据文件');
 // 未明确核对阻断项时，空白模板不能给通过结论。
 if(!Array.isArray(doc.blockers))problem('尚未确认阻断问题清单');
 else if(doc.blockers.length)problem('阻断问题待修 '+doc.blockers.join('、'));
 const runs=[];
 for(const [i,r] of (Array.isArray(doc.rounds)?doc.rounds:[]).entries()){
  if(['auto','live','smoke','virtual'].includes(r?.source)){omitted.push(i+1);continue}
  const start=stamp(r?.start),end=stamp(r?.end),idle=Math.round(r?.idleSeconds*1000);
  if(!['agent','human'].includes(r?.source)||!filled(r.outcome)||!evidence(r.file)||
     !Number.isFinite(r.idleSeconds)||r.idleSeconds<0||!(end-start>idle)||end>Date.now()){
   problem('第 '+(i+1)+' 条试玩记录无效或缺证');continue;
  }
  runs.push({start,end,idle,index:i+1});
 }
 let activeMs=0,last=-Infinity,count=0;
 for(const r of runs.sort((a,b)=>a.start-b.start)){
  if(r.start<last){problem('第 '+r.index+' 条与另一局时间重叠，未计入');continue}
  count++;activeMs+=r.end-r.start-r.idle;last=r.end;
 }
 if(count<10||activeMs<600000)problem('有效试玩不足 10 局或 600 秒');
 let total=0,complete=true;
 for(const [name,max] of Object.entries(maxima)){
  const item=doc.scores?.[name],n=item?.points;
  if(!Number.isInteger(n)||n<0||n>max||!proof(item)){
   problem(name+'缺证、未验证或分值越界');complete=false;scores.push(name+' 未验证');continue;
  }
  total+=n;scores.push(name+' '+n+'/'+max+'  '+item.observation+'  ['+item.file+']');
 }
 if(complete&&total<90)problem('总分不足 90');
 console.log(doc.title||'未命名',doc.version||'版本待填');
 console.log('登记有效试玩',count,'局，',activeMs/1000,'秒。排除脚本或模拟记录',omitted.length,'条');
 console.log(scores.join('\n'));
 console.log(complete?'总分 '+total+'/100':'证据不全，不出总分');
 console.log(problems.length?'暂缓候选\n- '+problems.join('\n- '):'记录达到候选条件，仍须核实内容、平台适配与授权');
 console.log('仅核对填报内容与本地文件，不证明实际试玩、音质、真机表现或发布状态。');
 return problems.length?1:0;
}
try{
 const args=process.argv.slice(2);
 if(args.length===2&&args[0]==='--init'){
  const file=resolve(args[1]);mkdirSync(dirname(file),{recursive:true});
  writeFileSync(file,JSON.stringify(blank,null,2)+'\n',{flag:'wx'});console.log('已创建空白验收记录',file);
 }else if(args.length===1&&args[0]!=='--init')process.exitCode=review(args[0]);
 else throw Error('用法  node scripts/review.mjs [--init] 作品目录/review.json');
}catch(error){console.error(error.message);process.exitCode=2}
