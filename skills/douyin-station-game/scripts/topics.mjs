#!/usr/bin/env node
// 由助手查证并填写候选。这里仅复算日期、同源、冲突和相对取舍，不联网或估算爆款率。
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const kinds=['国内话题','海外话题','节点','同类供给','实际试玩','自有表现'];
const filled=x=>typeof x==='string'&&x.trim().length>0&&!/^(待核|未知|待补|未核实|TBD|unknown|[?？-]+)$/i.test(x.trim());
function requireValue(ok,message){if(!ok)throw Error(message)}
function day(x,key){
 const ms=Date.parse(x+'T00:00:00Z');
 requireValue(filled(x)&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(ms)&&new Date(ms).toISOString().startsWith(x),key+' 需要真实的 YYYY-MM-DD 日期');
 return ms/86400000;
}
function unique(values){return [...new Set(values)]}
// 平台和作品名由查阅者填写。转载、话题和自有统计不算外部游戏对照。
const gameSource=s=>s&&!s.conflict&&['同类供给','实际试玩'].includes(s.类型)&&filled(s.平台)&&filled(s.作品);
function sourceKey(s){
 if(!/^https?:\/\//i.test(s.出处))return s.出处.trim();
 const url=new URL(s.出处);
 url.hash='';
 for(const k of [...url.searchParams.keys()])if(/^(utm_.*|fbclid|gclid|share_token)$/i.test(k))url.searchParams.delete(k);
 url.searchParams.sort();
 return url.href;
}
const compare=(a,b)=>a<b?-1:a>b?1:0;
function sourcesOf(list,asOf){
 requireValue(Array.isArray(list),'来源须为数组');
  const sources=new Map(),groups=new Map();
 for(const s of list){
  requireValue(filled(s?.id)&&!sources.has(s.id),'来源 id 为空或重复');
  requireValue(kinds.includes(s.类型)&&filled(s.观察)&&filled(s.出处),s.id+' 缺少有效的类型、观察或出处');
  requireValue(day(s.采样日,s.id+' 采样日')<=asOf,s.id+' 采样日晚于核查日');
  if(s.同源!==undefined)requireValue(filled(s.同源),s.id+' 同源标识不能为空');
  // 动态榜页保留跨日快照。同一原帖的不同转载以全表最早记录为准。
    const entry={...s,key:JSON.stringify([s.采样日,sourceKey(s),s.类型,s.观察.trim()])};
  sources.set(s.id,entry);
    if(s.同源){
      const group=s.同源.trim();
      if(!groups.has(group))groups.set(group,[]);
      groups.get(group).push(entry);
    }
 }
  // 只追溯同源的最早日期，不借用别的类型给本条背书。同类型等日按明示 id 归一。
  for(const [group,items] of groups){
    items.sort((a,b)=>compare(a.采样日,b.采样日)||compare(a.id,b.id));
    const first=items[0],conflict=items.some(s=>s.类型!==first.类型);
    for(const s of items)sources.set(s.id,conflict
      ? {...s,采样日:first.采样日,conflict:group}
      : first);
  }
 return sources;
}

// 想点、想发由策划判断。只核对是否有具体理由，不能用脚本模拟受众。
function creativeCheck(c){
 const revise=[],pending=[];
 for(const [key,action] of [['想点','改首帧'],['想发','改结果']]){
  const value=c.创意?.[key];
  // 手填表可能把否定写成文字。只识别单独的否定答复，不猜长句的含义。
  if(value===false||typeof value==='string'&&/^(否|不|不想|不想点|不想发|不想分享|不点|不发|不会|没兴趣|false|no)[。.!！]?$/i.test(value.trim()))revise.push(action);
  else if(!filled(value)||/^(是|想点|想发|通过|好玩|有趣|待测|true)$/i.test(value.trim()))pending.push(key+'理由待补');
 }
 return {revise,pending,verdict:revise.length?revise.join('、'):pending.length?'待核':'入围'};
}

function inspect(c,sources,target,checkCreative,checkReference,checkGames){
 const stop=[],revise=[],pending=[],notes=[];
 const choices=(k,values)=>{
  const v=c[k];
  if(v==null||v==='待核'){pending.push(k+'待核');return null}
  requireValue(values.includes(v),c.题目+' 的'+k+'应为 '+values.join(' / ')+' / 待核');
  return v;
 };
 for(const k of ['机制','首击','差异','再试','首测','改选条件']){
  if(!filled(c[k]))pending.push(k+'待补');
 }
 const type=choices('依赖',['话题','节点','常青']);
 const risk=choices('风险',['未见阻断','关键素材无权使用','内容不宜','仅换皮']);
 if(risk==='仅换皮')revise.push('保留核心玩法，补充独立内容或实际可感知的小站适配');
 else if(risk&&risk!=='未见阻断')stop.push(risk);
 if(choices('推荐页',['单击','复杂手势'])==='复杂手势')revise.push('首屏改成单击，持续操作移到详情');
 const clarity=choices('静音反馈',['立即可辨','需要提示','没有变化']);
 if(clarity==='没有变化')revise.push('首次操作需要改变画面');
 const replay=choices('再试价值',['新选择','练熟动作','重复同一结果']);
 if(replay==='重复同一结果')revise.push('增加可调整的策略、技巧或作品差异');
 if(c.原型小时==null)pending.push('原型成本待估');
 else requireValue(Number.isFinite(c.原型小时)&&c.原型小时>0,c.题目+' 的原型小时必须为正数');
 if(c.最早可玩==null||c.最早可玩==='')pending.push('最早可玩日待估');
 else if(day(c.最早可玩,'最早可玩')>target)stop.push('赶不上目标日');
 if(c.开始!=null&&day(c.开始,'开始')>target)stop.push('目标日早于选题窗口');
 if(c.截止!=null&&day(c.截止,'截止')<target)stop.push('目标日已过有效期');
 if(c.开始&&c.截止)requireValue(c.开始<=c.截止,c.题目+' 的选题窗口倒置');
 if(type&&type!=='常青'&&!c.截止)pending.push('缺少有效截止日');

 requireValue(Array.isArray(c.依据),c.题目+' 的依据应为来源 id 数组');
 const refs=c.依据.map(id=>{
  requireValue(sources.has(id),c.题目+' 引用了不存在的来源 '+id);
  return sources.get(id);
 });
 // 复制、转载不提供新的一票。保留各次观察，方便回查原始日期和方向。
 const seen=new Set(),ids=[];
 for(const s of refs){
  if(!seen.has(s.key))ids.push(s.id);
  seen.add(s.key);
 }
 if(ids.length<refs.length||refs.some((s,i)=>s.id!==c.依据[i]))notes.push('同源或相同链接已合并，保留原观察记录');
  for(const g of unique(refs.filter(s=>s.conflict).map(s=>s.conflict)))
    pending.push('同源「'+g+'」类型冲突，先核实原稿和转载');
  if(type==='节点'&&!refs.some(s=>s.类型==='节点'))pending.push('缺少可核实的日历或活动依据');
 if(type==='话题'){
  // 同一原帖后来被转发，不能据此更新原帖日期。新榜单快照应另记观察。
  const local=refs.filter(s=>s.类型==='国内话题');
  if(!local.length)pending.push('需国内话题依据，或改作常青假设');
  else if(local.every(s=>target-day(s.采样日,'采样日')>3))pending.push('距目标日超过三天，开玩前复查话题');
 }
 // 热度和节点不证明玩法。借鉴要能追溯到这一题用过的原始观察。
 if(checkReference){
  const ref=c.借鉴?.来源;
  const source=c.依据.includes(ref)&&sources.get(ref);
  if(!source||source.conflict||!['同类供给','实际试玩','自有表现'].includes(source.类型))
   pending.push('借鉴来源需指向本题依据里的玩法观察');
  else if(checkGames&&!gameSource(source))pending.push('主参考需有具体游戏平台和作品名，用作品介绍或实玩记录');
  if(!filled(c.借鉴?.做法))pending.push('补充借鉴的具体做法');
  else if(filled(c.差异)&&c.借鉴.做法.trim()===c.差异.trim())pending.push('说明保留玩法后如何适配小站或重新编排内容');
 }else{
  notes.push('历史表复算，未核对玩法借鉴');
  if(!refs.length)pending.push('缺少玩法依据');
 }
 if(c.体验==='叙事'&&!filled(c.后效))pending.push('说明早期选择怎样改变后续机会');
 if(refs.some(s=>s.类型==='海外话题'))notes.push('海外热度仅供提取动作和表现');
 const idea=checkCreative?creativeCheck(c):null;
 const reasons=[...stop,...revise,...(idea?.revise||[]),...pending,...(idea?.pending||[])];
 const status=stop.length?'暂缓':revise.length?'改玩法':idea?.revise.length?'改创意':reasons.length?'待核':'候选';
 return {...c,创意结论:idea?.verdict??'未评',状态:status,理由:reasons,备注:notes,去重来源:ids};
}

// 新稿按体验分组。技巧练习、自由创作与多路线策略的复玩动机不同。
// 旧表没有体验标签，仍按原来的两项复算。
const axes=c=>[Number(c.静音反馈==='立即可辨'),Number(
 c.体验==='技巧'||c.体验==='轻松'||c.再试价值==='新选择')];
function better(a,b){
 const x=axes(a),y=axes(b);
 return x.every((n,i)=>n>=y[i])&&x.some((n,i)=>n>y[i]);
}
function tradeoff(a,b){
 const x=axes(a),y=axes(b);
 return ['静音首击更清楚','再试能换选择'].filter((_,i)=>x[i]>y[i]).join('、');
}
export function screen(input){
 const asOf=day(input.核查日,'核查日'),target=day(input.目标日,'目标日');
 requireValue(target>=asOf,'目标日不能早于本轮核查日');
 const sources=sourcesOf(input.来源,asOf);
 requireValue(Array.isArray(input.候选)&&input.候选.length,'至少给一个候选');
 // 老表仍可复算。只要有一题给了创意判断，同批其余题目就不能靠缺省值入围。
 const checkCreative=input.候选.some(c=>c?.创意!==undefined);
 const grouped=input.候选.some(c=>c?.体验!==undefined);
 const checkGames=input.来源.some(s=>s.平台!==undefined||s.作品!==undefined);
 const hasReference=input.候选.some(c=>c?.借鉴!==undefined);
 const checkReference=checkGames||checkCreative||grouped||hasReference;
 // 旧表允许复算。整列缺失时，文字和 JSON 都明确指出哪些核对没有做。
 const missing=[];
 if(!grouped)missing.push('体验');
 if(!checkCreative)missing.push('创意');
 if(!hasReference)missing.push('借鉴');
 const games=input.来源.filter(s=>['同类供给','实际试玩'].includes(s.类型));
 if(!games.some(s=>filled(s.平台)))missing.push('游戏平台');
 if(!games.some(s=>filled(s.作品)))missing.push('作品名');
 // 整轮看过的对照作品可以跨题共用。平台数只提醒补查，不参与候选排序。
 const platforms=unique([...sources.values()].filter(gameSource).map(s=>s.平台.trim())).sort(compare);
 const names=new Set();
 const groups=new Map();
 const keyOf=r=>r.机制.normalize('NFKC').replace(/\s+/g,'').toLowerCase();
 const rows=input.候选.map(c=>{
  requireValue(filled(c?.题目)&&!names.has(c.题目.trim()),'候选题目为空或重复');
  names.add(c.题目.trim());
  if(grouped){
   requireValue(['轻松','技巧','策略','叙事'].includes(c.体验),c.题目+' 的体验请选轻松、技巧、策略或叙事');
   if(filled(c.机制)){
    const key=keyOf(c);
    requireValue(!groups.has(key)||groups.get(key)===c.体验,c.题目+' 同一机制请统一体验分类，或写明不同的决策和判定');
    groups.set(key,c.体验);
   }
  }
  return inspect(c,sources,target,checkCreative,checkReference,checkGames);
 });
  // 同机制只在排原型时合并，保留全部创意结论。
  const byTitle=(a,b)=>compare(a.题目,b.题目);
  const ok=rows.filter(r=>r.状态==='候选').sort(byTitle);
  const best=ok.filter(r=>!ok.some(a=>keyOf(a)===keyOf(r)&&better(a,r)));
  const seenVariants=new Set();
  const eligible=best.filter(r=>{
    const k=JSON.stringify([keyOf(r),...axes(r)]);
    if(seenVariants.has(k))return false;
    seenVariants.add(k);
    return true;
  });
  for(const r of ok.filter(x=>!eligible.includes(x))){
    const other=eligible.find(a=>keyOf(a)===keyOf(r)&&axes(r).every((n,i)=>n<=axes(a)[i]));
    r.状态='合并';
    r.理由.push('同一决策与判定，合入「'+other.题目+'」作变体对照');
  }
  const front=eligible.filter(r=>!eligible.some(a=>a.体验===r.体验&&better(a,r)));
  for(const r of eligible){
    if(eligible.some(a=>a!==r&&keyOf(a)===keyOf(r)))r.备注.push('同机制存在取舍，试验可分组，独立玩法只计一次');
  const winner=front.find(a=>a.体验===r.体验&&better(a,r));
  r.状态=winner?'备选':'先试';
  if(winner)r.理由.push('「'+winner.题目+'」'+tradeoff(winner,r)+'，其余比较项不差');
  else r.理由.push(r.静音反馈+'、'+r.再试价值+'，估计 '+r.原型小时+' 小时可验证');
 }
 const order=['先试','备选','合并','改创意','改玩法','待核','暂缓'];
  rows.sort((a,b)=>order.indexOf(a.状态)-order.indexOf(b.状态)||byTitle(a,b));
 const ideas=checkCreative?rows.filter(r=>r.创意结论==='入围').map(r=>r.题目).sort(compare):null;
 return {...input,筛选口径:missing.length?'历史复算':'逐项核对',整表缺项:missing,
  游戏平台:platforms,创意入围:ideas,先试:rows.filter(r=>r.状态==='先试').map(r=>r.题目),候选:rows};
}

function report(out){
 const lines=['核查日 '+out.核查日+'，目标开玩日 '+out.目标日+'。工时只作提示，不预测流量。先试须经用户确认。'];
 if(out.整表缺项.length)lines.push('仅供历史复算，整表缺少'+out.整表缺项.join('、')+'。先试结果不能作为本轮完整筛选结论。');
 lines.push('记录的游戏平台　'+(out.游戏平台.join('、')||'未记录')+(out.游戏平台.length<2?'。未见跨平台对照，请补查或注明资料限制。':'。'));
 lines.push(out.创意入围===null?'本表未评创意，仅比较原型。':'创意入围（策划判断） '+(out.创意入围.join('、')||'暂无')+'。下列为开发取舍。');
 if(!out.先试.length)lines.push('本轮没有可直接先试的候选。');
 if(out.先试.length>1)lines.push('多项并列。按用户目标取舍，排列顺序不代表胜算。');
 for(const r of out.候选){
  lines.push('【'+[r.体验,r.状态].filter(Boolean).join(' · ')+'】'+r.题目+'　'+[...r.理由,...r.备注].join('。'));
  if(r.创意结论==='入围')lines.push('  想点　'+r.创意.想点,'  想发　'+r.创意.想发);
  if(filled(r.借鉴?.做法))lines.push('  参考 ['+(r.借鉴.来源??'待核')+'] '+r.借鉴.做法+'　改编与适配 '+(r.差异??'待核'));
  if(filled(r.后效))lines.push('  后效 '+r.后效);
  if(r.去重来源.length)lines.push('  依据 '+r.去重来源.join('、'));
  if(['先试','备选'].includes(r.状态))lines.push('  '+r.首击+'　'+r.再试,'  首测 '+r.首测+'　改选条件 '+r.改选条件);
 }
 for(const s of out.来源)lines.push('['+s.id+'] '+s.采样日+' '+s.类型+'　'+(gameSource(s)?s.平台+'《'+s.作品+'》　':'')+s.观察+'　'+s.出处);
 return lines.join('\n');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const [file,...args]=process.argv.slice(2);
  const target=args[0]==='--target'?args.splice(0,2):null;
  requireValue(file&&(!target||target.length===2)&&(!args.length||(args.length===1&&args[0]==='--json')),'用法 node scripts/topics.mjs 候选.json [--target YYYY-MM-DD] [--json]');
  const doc=JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''));
  if(target)doc.目标日=target[1];
  const out=screen(doc);
  console.log(args.length?JSON.stringify(out,null,2):report(out));
 }catch(error){console.error(error.message);process.exitCode=2}
}
