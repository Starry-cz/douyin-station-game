import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import {screen} from './topics.mjs';

const fixture=new URL('../assets/topic-example.json',import.meta.url);
const demo=()=>JSON.parse(readFileSync(fixture,'utf8'));
const only=(changes={})=>{
 const doc=demo();
 doc.候选=[{...doc.候选[0],...changes}];
 return doc;
};
const row=doc=>screen(doc).候选[0];
const 借鉴={来源:'绘图',做法:'落点留下图案'};

test('样例随目标日换题，窗口两端均包含',()=>{
 const d=demo();
 for(const [date,expected] of [['2026-12-26','一滴开花'],['2026-12-27','一滴开花'],['2026-12-28','让光绕过屋顶'],['2027-01-01','让光绕过屋顶'],['2027-01-02','给雨云让路']]){
  d.目标日=date;
  assert.deepEqual(screen(d).先试,[expected]);
 }
});
test('无效日期、未来证据、窗口倒置和早于核查日的排期报错',()=>{
 for(const 目标日 of ['2027-02-29','2026-12-23','12/26'])assert.throws(()=>screen({...demo(),目标日}));
 const d=demo();d.来源[0].采样日='2026-12-25';
 assert.throws(()=>screen(d),/采样日晚于/);
 assert.throws(()=>screen(only({开始:'2026-12-28'})),/倒置/);
});
test('常青无需强配热点，节点要有日期来源',()=>{
 assert.equal(row(only({依赖:'常青',依据:[],截止:null})).状态,'待核');
 assert.equal(row(only({依赖:'常青',依据:['绘图'],截止:null,借鉴})).状态,'先试');
 assert.equal(row(only({依赖:'节点'})).状态,'待核');
});
test('海外、同类和日历不充当国内话题',()=>{
 const d=only();d.来源[0].类型='海外话题';
 assert.equal(row(d).状态,'待核');
 assert.equal(row(only({依据:['迎新','绘图']})).状态,'待核');
});
test('过旧国内话题待复查，转载不刷新原事件',()=>{
 const d=only({依据:['咖啡','镜像']});
 d.来源[0].同源='原帖';
 d.来源.push({...d.来源[0],id:'镜像',出处:'https://example.org/repost'});
 d.来源[0].采样日='2026-12-10';
 assert.equal(row(d).状态,'待核');
 assert.deepEqual(row(d).去重来源,['咖啡']);
});
test('同一链接的分享参数和片段不重复计入',()=>{
 const d=only({依据:['咖啡','二传','咖啡']});
 d.来源.push({...d.来源[0],id:'二传',出处:d.来源[0].出处+'?utm_source=feed#here'});
 assert.deepEqual(row(d).去重来源,['咖啡']);
});
test('只引用新转载也须追溯同源旧记录，不能复活过期原帖',()=>{
 const d=only({依据:['咖啡']});
 d.来源[0].同源='旧事件';
 d.来源.push({...d.来源[0],id:'原稿',采样日:'2026-12-10',出处:'https://example.org/older'});
 assert.equal(row(d).状态,'待核');
 assert.deepEqual(row(d).去重来源,['原稿']);
});
test('同一榜页真正跨日采样，保留新快照与原始依据',()=>{
 const d=only({依据:['旧榜','咖啡']});
 d.来源.push({...d.来源[0],id:'旧榜',采样日:'2026-12-10'});
 assert.equal(row(d).状态,'先试');
 assert.deepEqual(row(d).去重来源,['旧榜','咖啡']);
});
test('同源类型不一致时，明示的同类供给不能借用热度，倒序也一样',()=>{
  const d=only({依据:['绘图']});
  d.来源[0].同源=d.来源[2].同源='同一事件';
  const a=row(d);
  d.来源.reverse();
  assert.deepEqual(row(d),a);
  assert.equal(a.状态,'待核');
  assert.deepEqual(a.去重来源,['绘图']);
});
test('同一天同一榜页的不同观察保留各自出处',()=>{
  const d=only({依据:['日历','咖啡']});
  assert.deepEqual(row(d).去重来源,['日历','咖啡']);
});
test('先合并再比较，互有取舍时保留两个版本，排列不改变候选和比较理由',()=>{
  const d=only(),a={...d.候选[0],题目:'A',再试价值:'练熟动作',原型小时:4};
  const b={...a,题目:'B',静音反馈:'需要提示',再试价值:'新选择',原型小时:1};
  const c={...b,题目:'C',机制:'落点｜两边平衡',再试价值:'练熟动作',原型小时:2};
  const x={...a,题目:'X'},y={...a,题目:'Y',原型小时:6};
  const result=screen({...d,候选:[a,b,c,x,y]});
  assert.deepEqual(result.先试,['A','B']);
  assert.equal(result.候选.find(r=>r.题目==='C').状态,'备选');
  assert.deepEqual(result.候选.filter(r=>r.状态==='合并').map(r=>r.题目),['X','Y']);
  for(const 候选 of [[x,c,b,y,a],[a,y,c,b,x],[b,c,a,y,x]])
    assert.deepEqual(screen({...d,候选}),result);
});
test('同一玩法全半角和空白不同也合并',()=>{
 const d=only();
 d.候选.push({...d.候选[0],题目:'变体',机制:d.候选[0].机制.replace('｜',' | ')});
 assert.deepEqual(screen(d).候选.map(r=>r.状态),['先试','合并']);
});
test('占位词不能作为已核查的来源或完整的差异',()=>{
 const d=only();d.来源[0].出处='待核';
 assert.throws(()=>screen(d));
 assert.equal(row(only({差异:'未知'})).状态,'待核');
});
test('冲突不能被话题抵消，允许本轮没有推荐',()=>{
 for(const 风险 of ['关键素材无权使用','内容不宜']){
  const d=only({风险,推荐页:'复杂手势'});
  assert.equal(row(d).状态,'暂缓');
  assert.equal(row(d).理由.length,2);
  assert.deepEqual(screen(d).先试,[]);
 }
 assert.equal(row(only({最早可玩:'2026-12-30'})).状态,'暂缓');
});
test('推荐页长按、单纯换皮、无可见反馈进入改玩法',()=>{
 for(const change of [{推荐页:'复杂手势'},{风险:'仅换皮'},{静音反馈:'没有变化'},{再试价值:'重复同一结果'}])
  assert.equal(row(only(change)).状态,'改玩法');
});
test('成本或依据未知不能当成零成本或无风险',()=>{
 for(const change of [{原型小时:null},{风险:'待核'},{改选条件:' '},{最早可玩:null}])assert.equal(row(only(change)).状态,'待核');
 for(const change of [{原型小时:0},{原型小时:'1'},{推荐页:'false'},{依据:['不存在']}])assert.throws(()=>screen(only(change)));
});
test('同一决策合并，判定不同的保留，等价项可并列',()=>{
 const d=only();
 d.候选.push({...d.候选[0],题目:'同机制换题材'},{...d.候选[0],题目:'另一题',机制:'落点预测｜面积覆盖'});
 const result=screen(d);
 assert.deepEqual(result.先试,['一滴开花','另一题']);
 assert.equal(result.候选.at(-1).状态,'合并');
});
test('只改成本不影响并列，静音反馈和复玩仍可区分原型',()=>{
 const d=only();
 d.候选.push({...d.候选[0],题目:'另一题',机制:'时机'});
 for(const hours of [1,2,3,7]){
  d.候选[1].原型小时=hours;
  assert.equal(screen(d).先试.length,2);
  assert.equal(screen(d).创意入围,null);
 }
 d.候选[1].再试价值='练熟动作';
 assert.equal(screen(d).候选[1].状态,'备选');
});
test('两问独立，未判断不得混入新表。创意入围不覆盖权利、手势或排期',()=>{
 const 创意={想点:'想把散开的花瓣拢回杯心',想发:'撞杯缺了一瓣像咬过的饼，发给爱蘸咖啡的室友'};
 for(const [key,why] of [['想点','改首帧'],['想发','改结果']]){
  const d=only({借鉴,创意:{...创意,[key]:false}});
  assert.equal(row(d).状态,'改创意');
  assert.deepEqual(row(d).理由,[why]);
  assert.deepEqual(screen(d).创意入围,[]);
 }
 for(const value of [null,true,'待测','通过',''])assert.equal(row(only({借鉴,创意:{...创意,想发:value}})).状态,'待核');
 const d=only({借鉴,创意});
 d.候选.push({...d.候选[0],题目:'未评',创意:undefined});
 assert.deepEqual(screen(d).先试,['一滴开花']);
 assert.equal(screen(d).候选[1].状态,'待核');
 for(const change of [{风险:'关键素材无权使用'},{推荐页:'复杂手势'},{最早可玩:'2027-01-01'},{原型小时:null}]){
  const result=screen(only({借鉴,创意,...change}));
  assert.deepEqual(result.创意入围,['一滴开花']);
  assert.deepEqual(result.先试,[]);
 }
});
test('明确的文字否定不能当成想点或想发的理由',()=>{
 const 创意={想点:'看到杯口在移动，想尝试落点',想发:'把破掉的花瓣发给点咖啡的室友'};
 for(const [key,value,action] of [['想点',' 否。 ','改首帧'],['想发','不想发','改结果'],['想点','FALSE','改首帧'],['想发','no','改结果']]){
  const result=screen(only({借鉴,创意:{...创意,[key]:value}}));
  assert.equal(result.候选[0].创意结论,action);
  assert.deepEqual(result.创意入围,[]);
  assert.deepEqual(result.先试,[]);
 }
 assert.equal(row(only({借鉴,创意:{...创意,想发:'不想发普通分数，花瓣歪成小猫才想发给室友'}})).创意结论,'入围');
});
test('旧表保留先试排序，文字和结构化结果明确指出整批缺项',()=>{
 const d=only({借鉴,体验:'技巧',创意:{想点:'杯子在滑动，想拦住它',想发:'泼成猫脸，发给爱猫的朋友'}});
 const old=screen(d);
 assert.deepEqual(old.先试,['一滴开花']);
 assert.equal(old.筛选口径,'历史复算');
 assert.deepEqual(old.整表缺项,['游戏平台','作品名']);
 Object.assign(d.来源[2],{平台:'测试平台',作品:'测试作品'});
 assert.equal(screen(d).筛选口径,'逐项核对');
 assert.deepEqual(screen(d).整表缺项,[]);
 delete d.候选[0].创意;
 assert.deepEqual(screen(d).整表缺项,['创意']);
 const report=spawnSync(process.execPath,[fileURLToPath(new URL('./topics.mjs',import.meta.url)),fileURLToPath(fixture)],{encoding:'utf8',windowsHide:true});
 assert.equal(report.status,0);
 assert.match(report.stdout,/仅供历史复算，整表缺少体验、创意、借鉴、游戏平台、作品名/);
});
test('有话题也须说明借鉴，证据须属于本题，适配说明不能重复参考描述',()=>{
 const d=only({借鉴});
 const a=d.候选[0];
 for(const change of [{借鉴:null},{借鉴:{...借鉴,来源:'咖啡'}},{依据:['咖啡']},
   {借鉴:{...借鉴,做法:'待核'}},{差异:借鉴.做法}]){
  assert.equal(row({...d,候选:[{...a,...change}]}).状态,'待核');
 }
 d.候选.push({...a,题目:'无参考的题',机制:'选择｜代价',借鉴:undefined});
 assert.deepEqual(screen(d).先试,[a.题目]);
});
test('沿用成熟判定可以先试，跨平台对照不加分，同一机制的变体仍然合并',()=>{
 const d=only({依赖:'常青',截止:null,体验:'轻松',依据:['收纳'],题目:'返程',
  机制:'摆放物品｜装齐并合盖',借鉴:{来源:'收纳',做法:'保留摆放物品、装齐并合盖的判定'},
  首击:'点空位放入最后一件行李',再试:'尝试重排给年货腾空间',差异:'自制返程关卡，推荐页点空位，详情拖动重排'});
 const ref={id:'收纳',类型:'同类供给',平台:'Poki',作品:'Pack a Bag',出处:'https://poki.com/en/g/pack-a-bag',采样日:d.核查日,观察:'将物件装进行李箱并合盖'};
 d.来源=[ref];
 assert.deepEqual(screen(d).先试,['返程']);
 const other={...ref,id:'另一款',平台:'国内平台',作品:'对照样例',出处:'样例/对照',观察:'每步预览剩余空间'};
 d.来源.push(other);
 assert.deepEqual(screen(d).候选,screen({...d,来源:[ref]}).候选);
 assert.equal(screen(d).游戏平台.length,2);
 d.候选.push({...d.候选[0],题目:'返程换色'});
 assert.deepEqual(screen(d).候选.map(c=>c.状态),['先试','合并']);
});
test('新表逐题检查主参考，其他题有作品名不能替无名参考放行',()=>{
 const d=only({借鉴,依据:['绘图'],依赖:'常青',截止:null});
 const ref={...d.来源[2],平台:'测试平台',作品:'样例游戏'};
 const a=d.候选[0];
 d.候选.push({...a,题目:'另一款',机制:'角度｜偏移量',依据:['另一条'],借鉴:{...借鉴,来源:'另一条'}});
 for(const invalid of [{平台:''},{作品:'待核'},{类型:'国内话题'},{类型:'自有表现'}]){
  d.来源=[ref,{...ref,id:'另一条',出处:'样例/另一条',...invalid}];
  const result=screen(d);
  assert.deepEqual(result.先试,[a.题目]);
  assert.equal(result.候选.find(c=>c.题目==='另一款').状态,'待核');
 }
});
test('同源转载、话题、无名游戏不增加游戏平台，旧表仍能复算',()=>{
 const d=only({借鉴});
 assert.deepEqual(screen(d).游戏平台,[]);
 const source={...d.来源[2],同源:'演示',平台:'甲站',作品:'同一游戏'};
 d.来源=[{...d.来源[0],平台:'话题站',作品:'话题'},source,
  {...source,id:'转载',平台:'乙站',出处:'样例/转述',采样日:d.核查日},
  {...source,id:'不完整',同源:undefined,平台:'丙站',作品:null}];
 // 原始记录比转载早，不能把转载当成第二个平台的独立观察。
 source.采样日='2026-12-23';
 assert.deepEqual(screen(d).游戏平台,['甲站']);
 assert.deepEqual(screen(d).先试,['一滴开花']);
});
test('叙事与手感独立比较，缺少后效的叙事不能以静音反馈入选',()=>{
 const d=only({借鉴,体验:'技巧'});
 const a=d.候选[0];
 d.来源.push({id:'师徒',类型:'同类供给',出处:'模拟样例/师徒',采样日:d.核查日,观察:'前期花时间教徒弟，后期可托管店铺'});
 const story={...a,题目:'留住老工位',机制:'留下工位｜传承机会',体验:'叙事',静音反馈:'需要提示',
  依赖:'常青',依据:['师徒'],借鉴:{来源:'师徒',做法:'早年的带教在后期带来帮手'},差异:'由学徒决定付租留工位还是出售设备',
  首击:'点续租，钱变少，师傅的工具留下',再试:'出售设备后再看搬迁时能做什么',再试价值:'新选择',
  首测:'从续租走到搬迁，检查师傅能否继续带徒弟',改选条件:'若两条线都只能出售工具就要改'};
 d.候选.push(story);
 assert.deepEqual(screen(d).先试,[a.题目]);
 story.后效='保留师傅的工位后，搬迁时可以带徒弟';
 assert.equal(screen(d).先试.length,2);
});
test('不同体验分开筛选，策略长线和技巧练习可以与轻量题同时保留',()=>{
 const d=only({借鉴,体验:'轻松'});
 const a=d.候选[0];
 d.候选.push({...a,题目:'手感',体验:'技巧',机制:'时机｜误差',再试价值:'练熟动作'},
  {...a,题目:'经营',体验:'策略',机制:'库存｜次日损耗',静音反馈:'需要提示'});
 assert.equal(screen(d).先试.length,3);
 d.候选.push({...a,题目:'另一种练习',体验:'技巧',机制:'角度｜落点'});
 assert.equal(screen(d).先试.length,4);
 d.候选[3].机制=a.机制;
 assert.throws(()=>screen(d),/同一机制/);
 delete d.候选[3].体验;
 assert.throws(()=>screen(d),/体验请选/);
});
test('命令行按日期复算不改示例，错误返回 2',()=>{
 const run=target=>spawnSync(process.execPath,[fileURLToPath(new URL('./topics.mjs',import.meta.url)),fileURLToPath(fixture),'--target',target,'--json'],{encoding:'utf8',windowsHide:true});
 const result=run('2026-12-31');
 assert.equal(result.status,0);
 assert.deepEqual(JSON.parse(result.stdout).先试,['让光绕过屋顶']);
 assert.equal(run('2026-02-30').status,2);
 assert.equal(demo().目标日,'2026-12-26');
});
