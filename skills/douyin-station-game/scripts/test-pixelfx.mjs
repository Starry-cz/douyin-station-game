import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, unlinkSync, readdirSync, rmdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { attachPixelFx, readPixelFx } from './pixelfx.mjs';

// 只读 PNG 头的尺寸字段。构建测试不需要任何角色图或可渲染的成品素材。
const path='fixture.png',w=32,h=32;
const header=Buffer.from('89504e470d0a1a0a0000000d494844520000004000000040','hex');
function sample(){
  return {
    frames:[0,1,2,3].map(i=>({frame:{x:i%2*w,y:Math.floor(i/2)*h,w,h},
      rotated:false,trimmed:false,duration:50})),
    meta:{version:'1',image:'fixture.png',size:{w:2*w,h:2*h},
      pixelfx:{name:'</script>不应嵌入',frameSize:[w,h],frames:4,columns:2,
        fps:20,loop:false,pivot:[12,31]}}
  };
}
function fixture(loop=false){
  const calls=[],sprite={},ctx={
    imageSmoothingEnabled:true,
    save(){this.previous=this.imageSmoothingEnabled},
    restore(){this.imageSmoothingEnabled=this.previous},
    drawImage(...args){assert.equal(this.imageSmoothingEnabled,false);calls.push(args)}
  };
  const api={sprites:{hit:sprite},ctx,reduced:false};
  const doc=sample();doc.meta.pixelfx.loop=loop;
  attachPixelFx(api,{hit:readPixelFx(doc,{path,header})});
  return {api,calls,sprite};
}

test('原点用帧内像素，跨行取帧，缩放保持接触点，播完停止',()=>{
  const {api,calls,sprite}=fixture();
  assert.equal(api.drawFx('hit',50,100,-.01),false);
  assert.equal(api.drawFx('hit',50,100,0),true);
  assert.equal(api.drawFx('hit',50,100,.15,2),true);
  assert.equal(api.drawFx('hit',50,100,.2),false);
  assert.deepEqual(calls,[[sprite,0,0,w,h,38,69,w,h],[sprite,w,h,w,h,26,38,w*2,h*2]]);
  assert.equal(api.ctx.imageSmoothingEnabled,true);
});

test('循环按时间取帧，暂停期间坐标不变，减少动态随时生效',()=>{
  const {api,calls}=fixture(true);
  for(const t of [.05,.25,.25])api.drawFx('hit',0,0,t);
  assert.equal(calls[0][1],w);
  assert.deepEqual(calls[0],calls[1]);
  assert.deepEqual(calls[1],calls[2]);
  api.reduced=true;
  assert.equal(api.drawFx('hit',0,0,.28),false);
  api.reduced=false;
  assert.equal(api.drawFx('hit',0,0,NaN),false);
  assert.equal(calls.length,3);
  assert.throws(()=>api.drawFx('other',0,0,.3),/未声明/);
  api.ctx.drawImage=()=>{throw Error('模拟绘制失败')};
  assert.throws(()=>api.drawFx('hit',0,0,.3),/模拟绘制失败/);
  assert.equal(api.ctx.imageSmoothingEnabled,true);
});

test('拒绝错图、错版本、错尺寸、无效帧率、越界和非等时帧',()=>{
  for(const change of [
    d=>d.meta.image='../fixture.png', d=>d.meta.version='2', d=>d.meta.size.h++,
    d=>d.meta.pixelfx.pivot[0]=null, d=>d.meta.pixelfx.fps=0,
    d=>d.meta.pixelfx.loop='false', d=>d.meta.pixelfx.columns=0,
    d=>d.meta.pixelfx.frameSize[1]--,d=>d.frames.pop(),d=>d.frames[0].frame.x++,
    d=>d.frames[0].rotated=true,d=>d.frames[1].trimmed=true,d=>d.frames[1].duration=90
  ]){
    const doc=sample();change(doc);
    assert.throws(()=>readPixelFx(doc,{path,header}),/PixelFX/);
  }
  assert.throws(()=>readPixelFx(sample(),{path,header:header.subarray(0,13)}),/PNG/);
});

test('命令行要求显式配对，可交换选项顺序，不嵌入上游描述或脚本',t=>{
  const dir=mkdtempSync(join(tmpdir(),'station-fx-'));
  t.after(()=>{
    for(const file of readdirSync(dir))unlinkSync(join(dir,file));
    rmdirSync(dir);
  });
  const src=join(dir,'game.js'), dest=join(dir,'index.html'), json=join(dir,'fx.json');
  const build=fileURLToPath(new URL('./build.mjs',import.meta.url));
  const run=(...args)=>spawnSync(process.execPath,[build,src,dest,...args],{encoding:'utf8'});
  writeFileSync(join(dir,path),header);
  const image=['--sprite','hit='+join(dir,path)], sheet=['--pixelfx','hit='+json];
  writeFileSync(src,'// @pixelfx hit\nfunction makeGame(a){return {}}');
  writeFileSync(json,JSON.stringify(sample()));
  assert.match(run(...image).stderr,/缺少图集/);
  assert.match(run(...sheet).stderr,/缺少同名/);
  assert.match(run(...sheet,...sheet).stderr,/特效重名/);
  const result=run(...sheet,...image);
  assert.equal(result.status,0,result.stderr);
  const out=readFileSync(dest,'utf8');
  assert.ok(out.indexOf('api.drawFx=')>0&&out.indexOf('api.drawFx=')<out.indexOf('const game=makeGame'));
  assert.doesNotMatch(out,/不应嵌入/);
  writeFileSync(src,'function makeGame(a){return {}}');
  assert.equal(run('--replace').status,0);
  assert.doesNotMatch(readFileSync(dest,'utf8'),/api\.drawFx/);
});
