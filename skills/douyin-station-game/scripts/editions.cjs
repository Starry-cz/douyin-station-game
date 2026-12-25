// 数据玩法的内容校验。只读 JSON，从技能内选择固定的引擎，不执行策划表中的字符串。
const assert=require('node:assert/strict');
const templates=['journey','pairs','dye','stamp'];
const distinct=(a,label)=>assert.equal(new Set(a).size,a.length,label+' 有重复');
const size=(v,min,max,label)=>assert.ok(Array.isArray(v)&&v.length>=min&&v.length<=max,label+' 数量应为 '+min+' 至 '+max);
function line(s,max,label){
 assert.ok(typeof s==='string'&&s.trim()===s&&s.length>0&&[...s].length<=max&&!/[\r\n]/.test(s),label+' 限 1 至 '+max+' 字');
}
function storyPaths(nodes){
 size(nodes,3,35,'剧情节点');
 const book=new Map(nodes.map(row=>[row.id,row])),seen=new Set(),paths=[];
 assert.equal(book.size,nodes.length,'节点代号重复');
 for(const n of nodes){
   assert.ok(typeof n.id==='string'&&/^[a-z][a-z0-9-]{0,30}$/.test(n.id),'节点代号应为小写英文或数字');
   line(n.where,12,'场景');assert.ok(Number.isInteger(n.friend)&&n.friend>=0&&n.friend<=3,'角色序号应为 0 至 3');
   if(n.ending){
     line(n.ending,11,'结局名');line(n.wish,26,'信笺');assert.ok(!n.choices,'结局不能还有未走的分支');
   }else{
     line(n.line,19,'剧情行');size(n.choices,2,2,'分支');
     for(const option of n.choices){size(option,3,3,'选项字段');line(option[0],7,'选项');line(option[1],9,'提示')}
     distinct(n.choices.map(x=>x[0]),'同屏选项');distinct(n.choices.map(x=>x[2]),'两个选项的目标节点');
   }
 }
 function visit(id,stack,trail){
   const node=book.get(id);
   assert.ok(node,'找不到下个剧情节点 '+id);assert.ok(!stack.includes(id),'剧情出现循环 '+id);
   seen.add(id);
   if(node.ending){
     assert.ok(trail.length>=2,'每条路线至少有两次实际选择');
     paths.push({trail,id,ending:node.ending});return [id];
   }
   assert.ok(trail.length<7,'短篇剧情每条路线最多 7 次选择');
   const next=node.choices.map((v,i)=>visit(v[2],stack.concat(id),trail.concat(i)));
   const sorted=x=>[...new Set(x)].sort().join(',');
   assert.notEqual(sorted(next[0]),sorted(next[1]),'两个选项能到达的结局完全相同 '+id);
   return next.flat();
 }
 visit(nodes[0].id,[],[]);
 assert.equal(seen.size,nodes.length,'有走不到的剧情节点');
 distinct(nodes.filter(n=>n.ending).map(n=>n.ending),'结局名称');
 return paths;
}
function checkRecipe(meta){
 const r=meta.recipe;
 if(r===undefined)return;
 assert.ok(r&&typeof r==='object'&&!Array.isArray(r),'recipe 须为数据对象');
 assert.ok(templates.includes(r.template),'未知的数据模板 '+r.template);
 const extras={journey:['nodes','nextHint'],pairs:['pairs'],stamp:['patterns','take'],dye:['orders','take','dyes','winTitle']};
 for(const key of Object.keys(r))assert.ok(['template','prompt',...extras[r.template]].includes(key),'模板不识别字段 '+key);
 for(const key of ['prompt','nextHint','winTitle'])if(key in r)line(r[key],key==='winTitle'?11:18,key);
 if(r.template==='journey'){
   assert.ok(meta.art.includes('friends'),'故事需要 friends 角色图');
   assert.equal(meta.carry,'route','故事首选须由详情承接');
   storyPaths(r.nodes);
 }else if(r.template==='pairs'){
   size(r.pairs,4,100,'配对题库');
   for(const pair of r.pairs){size(pair,2,2,'每对卡片');for(const t of pair)line(t,4,'牌面')}
   distinct(r.pairs.flat().map(t=>t.normalize('NFKC').toLowerCase()),'牌面');
 }else if(r.template==='stamp'){
   size(r.patterns,3,60,'图案件数');
   for(const row of r.patterns){
     size(row,6,6,'名称与五行图案');line(row[0],7,'图案名');
     const bits=row.slice(1).join('');
     assert.ok(row.slice(1).every(v=>typeof v==='string'&&/^[01]{5}$/.test(v)),'图案每行须为 5 位 0 或 1');
     const ink=bits.split('1').length-1;
     assert.ok(ink>=6&&ink<=23,'印章应有 6 至 23 个墨点');
   }
   distinct(r.patterns.map(t=>t[0]),'图案名称');
   distinct(r.patterns.map(t=>t.slice(1).join('')),'印面');
   assert.ok(Number.isInteger(r.take)&&r.take>=3&&r.take<=Math.min(6,r.patterns.length),'每局印章 3 至 6 个且不可超过图库');
 }else if(r.template==='dye'){
   size(r.dyes,3,3,'染料');size(r.orders,2,60,'染色订单');
   for(const row of r.dyes){
     size(row,2,2,'染料信息');line(row[0],2,'染料名');
     assert.ok(/^#[0-9a-f]{6}$/i.test(row[1]),'染色值必须是六位十六进制颜色');
   }
   distinct(r.dyes.map(v=>v[0]),'染料名');distinct(r.dyes.map(v=>v[1].toLowerCase()),'颜色');
   for(const row of r.orders){
     size(row,4,4,'订单信息');line(row[0],6,'配方名');
     const parts=row.slice(1),n=parts.reduce((a,b)=>a+b,0);
     assert.ok(parts.every(v=>Number.isInteger(v)&&v>=0)&&parts.filter(Boolean).length>=2&&n>=3&&n<=9,'每单用 2 至 3 色，共 3 至 9 滴');
   }
   distinct(r.orders.map(v=>v[0]),'配方名');distinct(r.orders.map(v=>v.slice(1).join(',')),'配方');
   assert.ok(Number.isInteger(r.take)&&r.take>=1&&r.take<=Math.min(6,r.orders.length),'取单数须在 1 至 6 且不超过订单数');
 }
}
function recipeKey(r){
 const list=r.template==='dye'?r.orders.map(v=>v.slice(1)):
     r.template==='stamp'?r.patterns.map(v=>v.slice(1)):
     r.template==='pairs'?r.pairs:r.nodes.map(n=>n.ending?[n.ending,n.wish]:[n.line,...n.choices.map(v=>v[0])]);
 return r.template+' '+list.map(row=>JSON.stringify(r.template==='pairs'?row.slice().sort():row).normalize('NFKC').toLowerCase()).sort().join('|');
}
const mechanic=m=>m.recipe?'template/'+m.recipe.template:'game/'+m.id;
module.exports={templates,storyPaths,checkRecipe,recipeKey,mechanic};
