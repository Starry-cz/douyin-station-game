#!/usr/bin/env node
// 只读回放项目评审记录，不给用户作决定，不改文件，不自动开始下一步。
const fs=require('node:fs');
const {parseArgs}=require('node:util');
const assert=require('node:assert/strict');
const names=['','选题与范围','初步方案确认','核心玩法方案','内容、关卡与数值','美术与技术方案',
 '最终版方案确认','首批素材','可玩原型','内容与资产扩展','完整试玩版','测试与调优','游戏成品验收'];
const lastStage=names.length-1;
const validId=id=>typeof id==='string'&&/^[a-z][a-z0-9-]{0,36}$/.test(id);
const stepOk=n=>Number.isInteger(n)&&n>=1&&n<=lastStage;
const concrete=s=>typeof s==='string'&&s.trim()&&!/^(待定|待确认|待补|未知|TBD|[?？-]+)$/i.test(s.trim());

function replay(text){
 const map=new Map();
 for(const [i,line] of text.replace(/^\uFEFF/,'').split(/\r?\n/).entries()){
  if(!line.trim())continue;
  try{
   const {id,阶段:n,版:v,动作:action,说明:note,方案:ref}=JSON.parse(line);
   assert.ok(validId(id)&&stepOk(n)&&Number.isSafeInteger(v)&&v>=1,'检查作品 id、阶段和版本');
   assert.ok(concrete(note),'需要实际版本说明或用户意见');
   const item=map.get(id)??{id,step:1,waiting:false,paused:false,versions:Array(lastStage+1).fill(0),plans:{},seen:new Set()};
   const planStep=n===2||n===6;
   const approval=action==='通过'||action==='通过并暂停';
   // 旧记录可省略非必填定位，但显式引用的稿件必须与当时有效的版本相同。
   function checkPlan(){
    if(n===1||planStep&&action==='提交')return;
    if(ref===undefined&&!(planStep&&approval)&&!(n>6&&action==='提交'))return;
    const expected=item.plans[n<6?2:6];
    const why=planStep?'记录必须指向本次提交的方案 ':n<6?'必须依据已确认的初步方案 ':'制作必须依据已确认的最终版方案 ';
    assert.ok(concrete(ref)&&ref.trim()===expected,why+expected);
   }
   if(action==='重开'){
    // 退回已通过的阶段。保留历史版本号，以免旧回复误批同号新稿。
    assert.ok(n<item.step&&v===item.versions[n],'只能重开该步最近通过的版本');
    checkPlan();
    for(const k of [2,6])if(n<=k)delete item.plans[k];
    item.step=n;item.waiting=false;item.paused=false;
   }else if(action==='暂停'||action==='恢复'){
    // 只改变上一次确认后的继续权限，不推进步骤，也不替下一稿作决定。
    assert.ok(n===item.step-1&&n<lastStage&&v===item.versions[n]&&!item.waiting,'暂停或恢复需指向最近通过的阶段和版本，下一步不能已有待审稿');
    assert.ok(item.paused===(action==='恢复'),item.paused?'已经暂停':'尚未暂停');
    checkPlan();
    item.paused=action==='暂停';
   }else{
    assert.ok(!item.paused,'已暂停，需要用户明确恢复或重开修订');
    assert.ok(n===item.step,'尚未到该步或已过期，当前为'+(names[item.step]??'已定稿'));
    if(action==='提交'){
     assert.ok(!item.waiting,'当前版本仍待确认，先记录退改');
     assert.ok(v===item.versions[n]+1,'提交版本必须逐次递增');
     checkPlan();
     // 旧流程第 2、6 步含义不同，不能凭旧编号代替新方案的确认。
     if(planStep){
      assert.ok(concrete(ref),'需要本版方案定位。旧十步记录请保留原件并核对两次方案确认');
      assert.ok(!item.seen.has(ref.trim()),'不同方案或修订版需要新的方案定位');
      item.plans[n]=ref.trim();item.seen.add(ref.trim());
     }
     item.versions[n]=v;item.waiting=true;
    }else{
     assert.ok(action==='退改'||approval,'未知动作');
     assert.ok(item.waiting&&v===item.versions[n],'没有该步该版的待确认稿');
     checkPlan();
     item.waiting=false;
     if(approval){
      item.paused=action==='通过并暂停'&&n<lastStage;
      item.step++;
     }
    }
   }
   item.last=note.trim();
   map.set(id,item);
  }catch(e){throw Error('阶段记录第 '+(i+1)+' 行有误。'+e.message)}
 }
 assert.ok(map.size,'没有阶段记录');
 return map;
}
function status(item){
 const {id,step,waiting,paused,versions,plans}=item;
 const stage=step>lastStage?'已定稿':step+' '+names[step]+' v'+(versions[step]+(waiting?0:1))+
  (paused?' 已暂停，待用户恢复（第 '+(step-1)+' 步 v'+versions[step-1]+' 已通过）':waiting?' 待确认':' 可开始');
 const basis=step>6?' · 依据最终版方案 '+plans[6]:step>2?' · 依据初步方案 '+plans[2]:'';
 return id+' · '+stage+basis+(waiting&&plans[step]?' · 待审稿 '+plans[step]:'');
}
function check(file,ids,expected){
 assert.ok(file,'缺少阶段记录。请先取得用户对前一步当前版本的确认');
 const map=replay(fs.readFileSync(file,'utf8'));
 if(expected!==undefined)assert.ok(stepOk(expected)&&ids,'检查制作权限时需明确阶段 1～'+lastStage+' 和作品 --ids');
 const keys=ids===undefined?[...map.keys()]:ids.split(',').map(k=>k.trim());
 assert.ok(keys.every(validId)&&new Set(keys).size===keys.length,'作品 id 为空、无效或重复');
 return keys.map(key=>{
  const item=map.get(key);
  assert.ok(item,'没有作品记录 '+key);
  if(expected!==undefined)assert.ok(item.step===expected&&!item.waiting&&!item.paused,'暂停。'+status(item)+'，不能开始第 '+expected+' 步');
  return status(item);
 });
}
module.exports={replay,check,status};
if(require.main===module){
 try{
  const {values:v,positionals:p}=parseArgs({allowPositionals:true,options:{ids:{type:'string'},expect:{type:'string'}}});
  assert.ok(p.length===1,'用法 node scripts/stages.cjs 阶段记录.jsonl [--ids game-a,game-b] [--expect 7]');
  console.log(check(p[0],v.ids,v.expect===undefined?undefined:Number(v.expect)).join('\n'));
 }catch(e){console.error(e.message);process.exitCode=2}
}
