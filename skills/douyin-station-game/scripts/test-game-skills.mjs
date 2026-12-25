import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {catalog,plan,loadGuide} from './game-skills.mjs';

const cli=(...args)=>spawnSync(process.execPath,
  [fileURLToPath(new URL('./game-skills.mjs',import.meta.url)),...args],{encoding:'utf8'});
const guide='---\nname: game-feel\n---\n# 手感\n';
const hit=plan({stage:11,task:'打击感'});
const reply=body=>new Response(body,{status:200});

test('全部入口有唯一来源，含主项目的路由、专题和根目录技能',()=>{
  const urls=new Set();
  for(const [key,item] of catalog){
    const {url,ref,file}=plan({stage:4,skill:key});
    assert.match(ref,/^[0-9a-f]{40}$/);
    assert.equal(url,'https://github.com/'+item.repo+'/blob/'+ref+'/'+file);
    assert.ok(!urls.has(url),url);
    urls.add(url);
  }
  assert.equal(new Set([...catalog.values()].map(x=>x.repo)).size,20);
  assert.equal(urls.size,192);
  assert.equal([...catalog.keys()].filter(k=>k.startsWith('dev:')).length,83);
  assert.equal(plan({stage:1,skill:'dev:router'}).file,'router/SKILL.md');
  assert.equal(plan({stage:7,skill:'spr:sprite-gen'}).file,'SKILL.md');
});

test('当前阶段和目标决定选哪一项，提到引擎不掩盖盲测或故障',()=>{
  const samples=[
    [1,'选题','studio:brainstorm'],[1,'写 Phaser 代码','dev:router'],
    [2,'初步方案','dev:game-docs'],[3,'多结局分支剧情','novel:game-design'],
    [3,'人生模拟','anything:ga-simulation'],[4,'升级消耗和回本','anything:ga-economy-balance'],
    [4,'平衡性与关卡数值','studio:balance-check'],[5,'资产清单','god:asset-gen'],
    [6,'最终版方案','dev:game-docs'],[7,'角色母图','forge:generate2dsprite'],
    [7,'像素特效','px:pixelfx'],[7,'角色动作图集','web:sprite-pipeline'],
    [8,'Phaser 物理','dev:phaser-arcade-physics'],[8,'着色器','dev:shader-programming'],
    [9,'Three.js 着色器','three:threejs-shaders'],[10,'掉帧 Three.js','three:threejs-performance'],
    [10,'Phaser白屏','craft:gamedev-craft-loading'],[11,'Phaser 关卡盲测','craft:gamedev-craft-playtesting'],
    [11,'Game-Anything 专用盲测包','anything:ga-blind-playtest'],[11,'测试 HUD','web:game-playtest'],
    [11,'Phaser 自动化试玩','dev:web-game-playtest'],[11,'打击感','dev:game-feel'],
    [12,'核对测试报告','studio:test-evidence-review']
  ];
  for(const [stage,task,want] of samples)assert.equal(plan({stage,task}).key,want,stage+' '+task);
});

test('配音先看本地表演指引，区分写对白、画角色、做音效和成品验收',async()=>{
  for(const [stage,task] of [
    [5,'给旁白定音色和读法'],[7,'给 NPC 做角色配音，台词要带点憋笑'],
    [7,'TTS 旁白试音'],[7,'用 Qwen3-TTS 做两版'],[7,'IndexTTS2 情绪对比'],
    [7,'CosyVoice 重音'],[9,'Fish Speech 多人对话'],[9,'voice-over for the boss'],
    [7,'给 NPC 录台词'],[8,'说话声串场'],[8,'配音的字幕同步'],[11,'重开游戏后配音还在说'],[12,'听一遍角色配音']
  ]){
    const r=plan({stage,task});
    assert.equal(r.key,'dev:audio-design',task);
    assert.equal(r.localGuide,'references/voice.md',task);
  }
  for(const [stage,task,key] of [
    [1,'为配音游戏选题','studio:brainstorm'],[4,'分支对白树','dev:dialogue-systems'],
    [6,'有旁白的最终版方案','dev:game-docs'],[7,'只画 NPC 立绘','forge:generate2dsprite'],
    [11,'配音导致白屏','craft:gamedev-craft-loading'],
    [11,'配音测试报告','studio:test-evidence-review']
  ]){
    const r=plan({stage,task});
    assert.equal(r.key,key,task);
    assert.equal(r.localGuide,undefined,task);
  }
  const result=cli('--stage','7','--task','给 NPC 配音','--plan');
  assert.equal(result.status,0);
  const {localGuide}=JSON.parse(result.stdout);
  assert.ok((await readFile(new URL('../'+localGuide,import.meta.url),'utf8')).length>0);
});

test('音乐、拟音、故障和混合任务指向实际可用的本地方法，不混淆其他阶段',async()=>{
  for(const [stage,task] of [[5,'游戏音乐设计'],[6,'BGM 无缝循环'],[7,'给 NPC 做脚步声'],
    [7,'给点击搭配音效'],[7,'给主角配音乐'],[8,'SFX'],[8,'音频混音'],[9,'adaptive music'],
    [8,'Phaser 碰撞音效'],[8,'游戏没声'],[8,'爆汁声'],[10,'连击时环境声叠播'],[11,'爆汁音效不跟手'],[11,'人声被 BGM 盖住'],[12,'检查音效']]){
    const r=plan({stage,task});
    assert.equal(r.key,'dev:audio-design',task);
    assert.equal(r.localGuide,'references/audio.md',task);
    assert.equal(r.voiceGuide,task.includes('人声')?'references/voice.md':undefined,task);
  }
  assert.equal(plan({stage:11,task:'旁白被音乐盖住'}).voiceGuide,'references/voice.md');
  assert.equal(plan({stage:6,task:'只对音乐游戏做方案评审'}).key,'studio:design-review');
  assert.equal(plan({stage:6,task:'为音乐游戏写策划案'}).key,'dev:game-docs');
  assert.equal(plan({stage:5,task:'BGM 和台词混音'}).voiceGuide,'references/voice.md');
  assert.equal(plan({stage:1,task:'音乐游戏选题'}).key,'studio:brainstorm');
  assert.equal(plan({stage:7,task:'捏一个带耳机的 NPC 立绘'}).key,'forge:generate2dsprite');
  assert.equal(plan({stage:11,task:'开声音就白屏'}).key,'craft:gamedev-craft-loading');
  assert.equal(plan({stage:11,task:'音效验收报告'}).key,'studio:test-evidence-review');
  const r=JSON.parse(cli('--stage','5','--task','BGM 过渡','--plan').stdout);
  assert.ok((await readFile(new URL('../'+r.localGuide,import.meta.url),'utf8')).length>0);
});

test('来源限定名优先，引用文件仍在指定技能内',()=>{
  for(const [a,b] of [['ag:game-design','novel:game-design'],['game3a:game-feel','dev:game-feel']]){
    const first=plan({stage:4,task:'升级消耗',skill:a});
    assert.equal(first.key,a);
    assert.notEqual(first.repo,plan({stage:4,skill:b}).repo);
  }
  const x=plan({stage:8,skill:'dev:router',doc:'references/routing-table.md'});
  assert.equal(x.file,'router/references/routing-table.md');
});

test('交付物、调试问题和已有引擎优先于游戏题材或背景中的“试玩”',()=>{
  for(const [stage,task,key] of [
    [4,'塔防关卡设计','dev:level-design'],
    [4,'人生模拟器多结局','novel:game-design'],
    [5,'塔防游戏技术方案','web:web-game-foundations'],
    [6,'人生模拟器最终方案','dev:game-docs'],
    [7,'生成人生模拟器角色母图','forge:generate2dsprite'],
    [7,'首批关卡背景图','dev:create-game-assets'],
    [7,'NPC 角色立绘','forge:generate2dsprite'],
    [7,'按已确认画风和素材清单做 NPC 立绘','forge:generate2dsprite'],
    [7,'塔防关卡数值','dev:router'],
    [8,'Phaser 塔防怪物碰撞穿墙','dev:phaser-arcade-physics'],
    [9,'卡牌游戏的存档','dev:save-systems'],
    [11,'试玩发现打击感太弱，优化命中反馈','dev:game-feel'],
    [11,'试玩时发现存档丢失','dev:save-systems'],
    [11,'试玩中出现界面白屏','craft:gamedev-craft-loading'],
    [11,'试玩时升级回本太慢','anything:ga-economy-balance'],
    [11,'优化 Three.js 的粒子特效','threegame:threejs-aaa-vfx-builder'],
    [11,'按钮经常误触','dev:input-systems']
  ])assert.equal(plan({stage,task}).key,key,task);
});

test('拒绝越界路径、非 Markdown 文件、未知源与无效步骤',()=>{
  for(const doc of ['../a.md','/a.md','x\\a.md','file:///a.md','https://site/x.md','a.ps1','a.md?x=1','%2e%2e/b.md'])
    assert.throws(()=>plan({stage:8,skill:'dev:router',doc}),/Markdown/);
  for(const stage of [undefined,0,13,'3.5'])assert.throws(()=>plan({stage,task:'试玩'}),/步骤/);
  assert.throws(()=>plan({stage:7,skill:'other:game-design'}),/未收录/);
  assert.throws(()=>plan({stage:4}),/任务/);
});

test('只请求固定文件，不传需求，成功后不再读取其他技能',async()=>{
  const seen=[];
  const r=plan({stage:11,task:'打击感 项目内消息'});
  const {body}=await loadGuide(r,undefined,async(url,opts)=>{
    seen.push(url);
    assert.equal(opts.redirect,'error');
    assert.deepEqual(opts.headers,{Accept:'text/plain'});
    assert.equal(opts.body,undefined);
    return reply(guide);
  });
  assert.deepEqual(seen,['https://raw.githubusercontent.com/'+hit.repo+'/'+hit.ref+'/'+hit.file]);
  assert.equal(body,guide);
});

test('原文站点失败后只读取同一提交的同一文件，拒绝错名和错误页',async()=>{
  const seen=[];
  const {body}=await loadGuide(hit,undefined,async(url)=>{
    seen.push(url);
    if(seen.length===1)return new Response('',{status:503});
    return reply(JSON.stringify({encoding:'base64',path:hit.file,content:Buffer.from(guide).toString('base64')}));
  });
  assert.equal(seen.length,2);
  assert.equal(seen[1],'https://api.github.com/repos/'+hit.repo+'/contents/'+hit.file+'?ref='+hit.ref);
  assert.equal(body,guide);
  for(const invalid of ['<html>error</html>','---\nname: unrelated\n---','',JSON.stringify({path:'wrong'}),
    '示例\nname: game-feel','---\nname: game-feel bad\n---','---\nname: unrelated\n---\nname: game-feel'])
    await assert.rejects(loadGuide(hit,undefined,async()=>reply(invalid)),/未能加载/);
  const win='\uFEFF---\r\nname: "game-feel"\r\n---\r\n正文';
  assert.equal((await loadGuide(hit,undefined,async()=>reply(win))).body,win.slice(1));
});

test('离线参数冲突立即报错，绝不退回线上',async()=>{
  let calls=0;
  for(const root of ['','  ',null])
    await assert.rejects(loadGuide(hit,root,async()=>{calls++}),/本地仓库路径不能为空/);
  assert.equal(calls,0);
  for(const opts of [['--plan'],['--local','existing'],['--list']]){
    const result=cli(...opts,'--updates','unknown-source');
    assert.equal(result.status,1);
    assert.match(result.stderr,/必须分别单独使用/);
  }
});

test('断网报告未能加载，指定本地仓库时即使缺文件也不联网',async t=>{
  let calls=0;
  const offline=async()=>{calls++;throw Error('offline')};
  await assert.rejects(loadGuide(hit,undefined,offline),/未能加载.*offline/);
  assert.equal(calls,2);
  const root=await mkdtemp(join(tmpdir(),'game-skill-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  await assert.rejects(loadGuide(hit,root,offline),/ENOENT/);
  await mkdir(join(root,catalog.get(hit.key).dir),{recursive:true});
  await writeFile(join(root,hit.file),guide);
  assert.equal((await loadGuide(hit,root,offline)).body,guide);
  assert.equal(calls,2);
  const local=cli('--stage','11','--task','命中反馈','--local',root);
  assert.equal(local.status,0,local.stderr);
  assert.match(local.stdout,/本地独立仓库.*\n[\s\S]*# 手感/);
});

test('离线命令可列出和选择，工具箱中的每个限定名都能解析',async()=>{
  const list=cli('--list');
  assert.equal(list.status,0,list.stderr);
  assert.equal(list.stdout.trim().split('\n').length,catalog.size);
  const result=cli('--plan','--stage','11','--task','打击感');
  assert.equal(result.status,0,result.stderr);
  assert.deepEqual(JSON.parse(result.stdout),hit);
  const docs=await readFile(new URL('../references/toolbox.md',import.meta.url),'utf8');
  const keys=[...docs.matchAll(/\x60([a-z0-9]+:[a-z0-9-]+)\x60/g)].map(m=>m[1]);
  assert.ok(keys.length>=20);
  for(const k of keys)assert.ok(catalog.has(k),k);
});
