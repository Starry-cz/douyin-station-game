#!/usr/bin/env node
// 仅运行受信任的本地游戏代码和测试。玩法轨迹同样用于浏览器，不提供改分或跳关接口。
const {readFileSync}=require('node:fs');
const {resolve,join}=require('node:path');
const {Script}=require('node:vm');
const assert=require('node:assert/strict');
const {checkRecipe}=require('./editions.cjs');
const root=resolve(__dirname,'../assets/arcade');
const read=f=>readFileSync(f,'utf8').replace(/^\uFEFF/,'');
const validId=id=>typeof id==='string'&&/^[a-z][a-z0-9-]{0,36}$/.test(id);
function sources(meta,folder){
 const id=typeof meta==='string'?meta:meta.id;
 if(!validId(id))throw Error('无效的玩法名 '+id);
 if(meta.recipe){
   checkRecipe(meta);
   const stem=meta.recipe.template;
   return {code:read(join(root,'templates',stem+'.js')),track:join(__dirname,'plays','template-'+stem+'.cjs')};
 }
 assert.ok(folder,'缺少自编模块所在的项目目录');
 return {code:read(join(folder,'games',id+'.js')),track:join(folder,'plays',id+'.cjs')};
}
function prepare(meta,folder){
 const {code,track}=sources(meta,folder);
 const setup=new Script('(function(){ "use strict";\n'+read(join(root,'session.js'))+'\n'+code+'\n;return [makeSession,create]})()',{filename:meta.id+'.js'});
 const [init,create]=setup.runInThisContext({timeout:2000});
 const runner=require(track);
 return {init:options=>init(create,meta,options),play:p=>runner(p,meta.recipe)};
}
function driver(route,send,state){
 const checks=[];let count=0,pressed=false;
 async function action(name,x,y){
   if(++count>3500)throw Error('操作次数超过 3500，请检查循环');
   if(kickoff(name))assert.ok(!pressed,'重复按下或未松手就触发按钮');
   if(name==='down')pressed=true;
   if(['move','up','cancel'].includes(name))assert.ok(pressed,'未按下就移动、松开或取消');
   if(name==='up'||name==='cancel')pressed=false;
   if(['up','move','down'].includes(name)){
     assert.ok([x,y].every(Number.isFinite)&&x>=0&&x<=390&&y>=0&&y<=430,'坐标越界 '+[name,x,y]);
     if(name==='down')assert.ok(x>=44&&x<=346,'详情起点进入保留区域 '+x);
   }
   if(name==='wait')assert.ok(x>=0&&x<=60000&&Number.isFinite(x),'等待时间异常');
   await send(name,x,y);
 }
 function kickoff(name){return name==='down'||name==='option'}
 return {route,state,checks,get count(){return count},get pressed(){return pressed},
   check(ok,s){assert.ok(ok,s);checks.push(s)},
   down:(x,y)=>action('down',x,y),up:(x,y)=>action('up',x,y),move:(x,y)=>action('move',x,y),
   tap:async(x,y)=>{await action('down',x,y);await action('up',x,y)},
   cancel:()=>action('cancel'),option:()=>action('option'),wait:ms=>action('wait',ms)};
}
function validateFinish(route,state,checks){
 assert.ok(checks.length>=1,'缺少业务断言');
 if(route==='win'){
   assert.ok(state.over&&state.result?.title&&state.result.detail,'通关路线没有完成结算');
   assert.ok(checks.length>=2,'请补足通关断言');
 }
}
async function runCase(bundle,seed,round,route,reduced=false){
 let awards=0;
 const game=bundle.init({seed,round,renderMotion:()=>!reduced,onFinish(){awards++}});
 function snapshot(){
   return JSON.parse(JSON.stringify(game.state(),(k,v)=>{
     if(typeof v==='number'&&!Number.isFinite(v))throw Error('不可观察的数值 '+k);
     return v;
   }));
 }
 game.tick(.1);
 const before=snapshot();
 assert.ok(!before.active&&!before.score&&!before.over,'开局不应自动得分或结算');
 const p=driver(route,(k,x,y)=>{
   if(k==='wait')game.tick(x/1000);
   else game.act(k,x,y);
 },snapshot);
 try{
   await bundle.play(p);
   assert.ok(!p.pressed,'轨迹结束前必须松手或取消');
   const end=snapshot();
   validateFinish(route,end,p.checks);
   if(end.over){
     game.tick(1);game.act('down',195,215);game.act('up',195,215);
     assert.deepEqual(snapshot().result,end.result,'结算后仍在发奖');
     assert.equal(awards,1);
   }
   return {route,seed,round,actions:p.count,checks:p.checks.length,
     score:end.score,over:end.over,ending:end.result?.title||'',details:end.result?.detail||'',time:+end.time.toFixed(3)};
 }catch(e){e.message+=' ['+route+', seed='+seed+', round='+round+', 动作='+p.count+']';throw e}
}
async function simulate(meta,n=5,start=17,folder){
 const bundle=prepare(meta,folder),cases=[];
 for(let i=0;i<n;i++){
   const seed=(start+Math.imul(104729,i))>>>0, round=i%5+1;
   for(const route of ['win','other']){
     const r=await runCase(bundle,seed,round,route);
     const quiet=await runCase(bundle,seed,round,route,true);
     assert.deepEqual(r,quiet,'减少动态改变了玩法判定');
     cases.push(r);
   }
 }
 const idle=bundle.init({seed:start,round:1});
 idle.tick(11);
 assert.ok(!idle.state().over&&!idle.state().score&&!idle.state().active,'等待时自动开局');
 const demo=bundle.init({seed:start,round:1,demo:true});
 demo.act('preview',...(meta.probe||[195,210]));demo.tick(6);
 assert.ok(!demo.state().over&&!demo.state().score,'预演污染游戏进度');
 return cases;
}
module.exports={validId,read,root,sources,prepare,driver,simulate,validateFinish};
if(require.main===module)(async()=>{
 const str={type:'string'},flag={type:'boolean'};
 const {values:v}=require('node:util').parseArgs({options:{plan:str,ids:str,trials:str,seed:str,'allow-code':flag,help:flag}});
 if(v.help)return console.log('node scripts/sim.cjs --plan 计划.json [--ids id,id] [--trials 5] [--seed 17] [--allow-code]');
 const n=Number(v.trials??5),seed=Number(v.seed??17);
 assert.ok(Number.isInteger(n)&&n>0&&n<=1000,'轮数应为1至1000');
 assert.ok(Number.isInteger(seed)&&seed>=0&&seed<=4294967295,'seed 应为无符号32位整数');
 const {plan,selection}=require('./batch.cjs');
 const {items,folder}=plan(v.plan,v['allow-code']);
 for(const meta of selection(items,v.ids)){
   const id=meta.id;
   try{
     const cases=await simulate(meta,n,seed,folder);
     console.log('PASS',id,cases.length*2,'条轨迹',cases.slice(0,2).map(c=>[c.route,c.ending,c.score,c.actions]));
   }catch(e){console.error('FAIL',id,e.stack||e);process.exitCode=1}
 }
})().catch(e=>{console.error(e.message);process.exitCode=1});
