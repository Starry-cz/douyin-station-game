// 仅使用模拟评审意见。拒绝用例在启动游戏构建或浏览器之前退出。
const test=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,writeFileSync,existsSync,readFileSync,unlinkSync,rmdirSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {spawnSync}=require('node:child_process');
const {replay,check,status}=require('./stages.cjs');
function event(阶段,动作,版=1,id='sim',方案){
 if(方案===undefined){
  if(阶段===2||阶段===6)方案=(阶段===2?'初步':'最终')+'-v'+版;
  else if(阶段>6&&动作==='提交')方案='最终-v1';
 }
 return JSON.stringify({id,阶段,动作,版,方案,说明:'单元测试模拟事件 '+动作})+'\n';
}
function done(n,id='sim'){
 let s='';
 for(let i=1;i<=n;i++)s+=event(i,'提交',1,id)+event(i,'通过',1,id);
 return s;
}
const current=s=>replay(s).get('sim');
test('每次确认只能前进一步，最终版还需单独确认',()=>{
 for(let i=1;i<=12;i++){
  const s=done(i-1)+event(i,'提交');
  assert.equal(current(s).step,i);
  assert.ok(current(s).waiting);
  assert.equal(current(s+event(i,'通过')).step,i+1);
  assert.throws(()=>current(s+event(i+1,'提交')));
 }
 assert.match(status(current(done(12))),/已定稿/);
 assert.throws(()=>current(done(12)+event(12,'通过')),/已定稿/);
});
test('两次方案单独核对，旧十步记录、错稿和旧版同意都不能放行',()=>{
 for(const n of [2,6]){
  const before=done(n-1);
  const old=JSON.parse(event(n,'提交'));
  delete old.方案;
  assert.throws(()=>current(before+JSON.stringify(old)),/旧十步/);
  const s=before+event(n,'提交');
  assert.throws(()=>current(s+event(n,'通过',1,'sim','别的稿')),/本次提交/);
  const revised=s+event(n,'退改')+event(n,'提交',2);
  assert.throws(()=>current(revised+event(n,'通过',1)),/待确认稿/);
  assert.equal(current(revised+event(n,'通过',2)).step,n+1);
 }
 assert.throws(()=>current(done(5)+event(6,'提交',1,'sim','初步-v1')),/新的方案定位/);
});
test('确认最终方案才做素材，确认首批素材才做原型',t=>{
 const dir=mkdtempSync(join(tmpdir(),'dy-plan-')),file=join(dir,'events.jsonl');
 t.after(()=>{unlinkSync(file);rmdirSync(dir)});
 writeFileSync(file,done(5)+event(6,'提交'));
 assert.throws(()=>check(file,'sim',7),/最终版方案确认.*待确认/);
 writeFileSync(file,done(6));
 assert.match(check(file,'sim',7)[0],/首批素材.*依据最终版方案 最终-v1/);
 assert.throws(()=>check(file,'sim',8),/不能开始/);
 writeFileSync(file,done(6)+event(7,'提交'));
 assert.throws(()=>check(file,'sim',8),/首批素材.*待确认/);
 writeFileSync(file,done(7));
 assert.match(check(file,'sim',8)[0],/可玩原型/);
});
test('原型后改设计，旧稿与旧素材批准失效，补审后按新方案继续',()=>{
 const reopened=done(8)+event(6,'重开');
 assert.doesNotMatch(status(current(reopened)),/依据最终版方案/);
 assert.throws(()=>current(reopened+event(7,'提交',2)),/尚未到/);
 const s=reopened+event(6,'提交',2)+event(6,'通过',2);
 assert.throws(()=>current(s+event(8,'提交',2)),/尚未到/);
 assert.throws(()=>current(s+event(7,'提交',2)),/最终-v2/);
 const approved=s+event(7,'提交',2,'sim','最终-v2')+event(7,'通过',2);
 assert.throws(()=>current(approved+event(8,'提交',2)),/最终-v2/);
 assert.throws(()=>current(approved+event(8,'提交',2,'sim','最终-v2')+event(8,'通过',2,'sim','最终-v1')),/最终-v2/);
 assert.match(status(current(approved+event(8,'提交',2,'sim','最终-v2'))),/可玩原型 v2 待确认.*最终-v2/);
 for(let n=7;n<=12;n++)assert.throws(()=>current(done(n-1)+event(n,'提交',1,'sim',null)),/制作必须依据/);
});
test('返修、同一步分批和过期同意',()=>{
 const s=done(2)+event(3,'提交')+event(3,'退改');
 assert.throws(()=>current(s+event(3,'通过')));
 assert.throws(()=>current(s+event(3,'提交')));
 const t=s+event(3,'提交',2);
 assert.throws(()=>current(t+event(3,'通过')));
 assert.equal(current(t+event(3,'通过',2)).step,4);
});
test('只确认不继续，逐步检查暂停、恢复与终稿边界',()=>{
 for(let n=1;n<12;n++){
  const log=done(n-1)+event(n,'提交')+event(n,'通过并暂停');
  assert.match(status(current(log)),/已暂停/);
  assert.doesNotMatch(status(current(log)),/可开始/);
  assert.throws(()=>current(log+event(n+1,'提交')),/已暂停/);
  assert.throws(()=>current(log+event(n+1,'恢复')),/最近通过/);
  assert.throws(()=>current(log+event(n,'恢复',2)),/最近通过/);
  assert.throws(()=>current(log+event(n,'暂停')),/已经暂停/);
  const resumed=log+event(n,'恢复');
  assert.equal(current(resumed).step,n+1);
  assert.match(status(current(resumed)),/可开始/);
  assert.throws(()=>current(resumed+event(n,'恢复')),/尚未暂停/);
  assert.ok(current(resumed+event(n+1,'提交')).waiting);
 }
 const end=done(11)+event(12,'提交')+event(12,'通过并暂停');
 assert.match(status(current(end)),/已定稿/);
 assert.throws(()=>current(end+event(12,'恢复')),/最近通过/);
});
test('旧通过记录可追加暂停，重开修订不能靠旧恢复放行',()=>{
 const hold=done(7)+event(7,'暂停');
 assert.throws(()=>current(hold+event(8,'提交')),/已暂停/);
 assert.throws(()=>current(done(7)+event(8,'提交')+event(7,'暂停')),/待审稿/);
 const back=hold+event(6,'重开');
 assert.match(status(current(back)),/最终版方案确认 v2 可开始/);
 assert.throws(()=>current(back+event(7,'恢复')),/最近通过/);
 const revised=back+event(6,'提交',2)+event(6,'通过并暂停',2);
 assert.throws(()=>current(revised+event(6,'恢复',1)),/最近通过/);
 const resumed=revised+event(6,'恢复',2);
 assert.throws(()=>current(resumed+event(7,'提交',2)),/最终-v2/);
 assert.ok(current(resumed+event(7,'提交',2,'sim','最终-v2')).waiting);
});
test('错稿的退改、重开、恢复、通过并暂停和中间阶段引用都不生效',()=>{
 for(const n of [2,6]){
  const pending=done(n-1)+event(n,'提交');
  for(const action of ['退改','通过并暂停'])
   assert.throws(()=>current(pending+event(n,action,1,'sim','错稿')),/本次提交/);
  assert.throws(()=>current(pending+event(n,'通过并暂停',1,'sim',null)),/本次提交/);
  const hold=pending+event(n,'通过并暂停');
  for(const action of ['重开','恢复'])
   assert.throws(()=>current(hold+event(n,action,1,'sim','错稿')),/本次提交/);
 }
 for(const n of [3,4,5]){
  assert.throws(()=>current(done(n-1)+event(n,'提交',1,'sim','旧初稿')),/初步方案/);
  assert.throws(()=>current(done(n-1)+event(n,'提交')+event(n,'通过',1,'sim','旧初稿')),/初步方案/);
  assert.ok(current(done(n-1)+event(n,'提交',1,'sim','初步-v1')).waiting);
 }
 assert.throws(()=>current(done(9)+event(8,'重开',1,'sim','旧定稿')),/最终版方案/);
});
test('批量检查中一款已暂停，不能随另一款开始回归',t=>{
 const dir=mkdtempSync(join(tmpdir(),'dy-hold-')),file=join(dir,'events.jsonl');
 t.after(()=>{unlinkSync(file);rmdirSync(dir)});
 const log=done(10)+done(9,'second')+event(10,'提交',1,'second')+event(10,'通过并暂停',1,'second');
 writeFileSync(file,log);
 assert.equal(check(file,'sim',11).length,1);
 assert.throws(()=>check(file,'sim,second',11),/second.*已暂停/);
 const run=spawnSync(process.execPath,[join(__dirname,'stages.cjs'),file,'--ids','sim,second','--expect','11'],{encoding:'utf8',windowsHide:true});
 assert.equal(run.status,2);
 assert.match(run.stderr,/second.*已暂停/);
 writeFileSync(file,log+event(10,'恢复',1,'second'));
 assert.equal(check(file,'sim,second',11).length,2);
});
test('已确认版本撤回后，下游失效且历史版号不能复用',()=>{
 const s=done(8)+event(9,'提交')+event(3,'重开');
 assert.equal(current(s).step,3);
 assert.throws(()=>current(s+event(9,'通过')));
 const t=s+event(3,'提交',2)+event(3,'通过',2);
 assert.throws(()=>current(t+event(4,'提交',1)));
 assert.equal(current(t+event(4,'提交',2)).step,4);
});
test('不完整记录、空说明、随意跳步均拒绝',()=>{
 for(const x of ['', 'broken',event(1,'通过'),event(1,'跳过'),event(2,'提交'),
  event(1,'提交',0),event(1,'提交')+JSON.stringify({id:'sim',阶段:1,版:1,动作:'通过',说明:''})]){
  assert.throws(()=>replay(x));
 }
});
test('逐款核对，未获批的作品不能搭车，批量命令不能靠数量或选择标签放行',t=>{
 const dir=mkdtempSync(join(tmpdir(),'dy-phase-')),file=join(dir,'events.jsonl');
 const log=done(10)+done(9,'second')+event(10,'提交',1,'second');
 writeFileSync(file,log);
 t.after(()=>{unlinkSync(file);rmdirSync(dir)});
 assert.equal(check(file,'sim',11).length,1);
 assert.throws(()=>check(file,'second',10),/待确认/);
 assert.throws(()=>check(file,'sim,second',11),/待确认/);
 assert.throws(()=>check(file,'absent',11),/没有作品/);
 assert.throws(()=>check(file,'sim,sim',11),/重复/);
 const run=(...args)=>spawnSync(process.execPath,[join(__dirname,'produce.cjs'),...args],{encoding:'utf8',windowsHide:true});
 for(const args of [['--ids','sim'],['--review',file,'--count','3'],['--review',file,'--ids','sim,second']]){
  const r=run(...args);
  assert.notEqual(r.status,0);
  assert.match(r.stderr,/缺少阶段记录|不能开始第 11 步|明确已确认/);
 }
 assert.equal(readFileSync(file,'utf8'),log);
 assert.ok(existsSync(file));
});
