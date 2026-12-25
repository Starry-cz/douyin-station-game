// 在技能目录运行 node scripts/test-soft-ring.mjs。无需浏览器或第三方库。
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { execFileSync } from 'node:child_process';

const src=readFileSync(new URL('../assets/soft-ring.js',import.meta.url),'utf8');
const create=runInNewContext(src+'\nmakeSoftRing');
function advance(ring,n,hz=60) { for(let i=0;i<n;i++) ring.step(1/hz); }
function radii(ring) {
  return Array.from({length:ring.count},(_,i)=>{
    const {x,y}=ring.vertex(i);
    return Math.hypot(x,y);
  });
}
function checkArea(ring) {
  let twice=0;
  for(let i=0;i<ring.count;i++){
    const a=ring.vertex(i), b=ring.vertex((i+1)%ring.count);
    const cross=a.x*b.y-a.y*b.x;
    assert.ok(cross>0,'顶点须围绕中心按序排列');
    twice+=cross;
  }
  assert.ok(Math.abs(twice-ring.count*Math.sin(2*Math.PI/ring.count))<1e-9,'面积漂移');
}
const r=create();
assert.throws(()=>create({damping:0}));
assert.throws(()=>r.press(1,0,NaN,.5));
r.press(1,1,0,.2); advance(r,60);
const shallow=r.vertex(0).x;
r.press(1,1,0,1); advance(r,120);
assert.ok(r.vertex(0).x<shallow-.1 && shallow<1 && r.vertex(16).y>1);
assert.ok(Math.abs(r.map(.5,0).x-.5*r.vertex(0).x)<1e-10);
checkArea(r);
r.release(1);
let max=0;
for(let i=0;i<120;i++){r.step(1/60);max=Math.max(max,r.vertex(0).x);checkArea(r)}
assert.ok(max>1.01 && radii(r).every(v=>Math.abs(v-1)<1e-5),'回弹与收敛');
r.press(1,0,0,1); advance(r,60);
assert.ok(Math.abs(r.vertex(0).x+r.vertex(32).x)<1e-8 && r.vertex(0).x<.85);
r.reset();
r.press(2,-1,0,.8); r.press(3,1,0,.8);
assert.equal(r.press(4,0,-1,1),false);
advance(r,60);
assert.ok(r.vertex(0).x<.85 && -r.vertex(32).x<.85);
r.release(2); advance(r,60);
assert.ok(-r.vertex(32).x>1 && r.vertex(0).x<.85,'先松一指，另一侧仍受力');
r.press(3,1,0,-1); advance(r,60);
assert.ok(r.vertex(0).x>1.2,'向外拉伸');
r.reset(); advance(r,6);
assert.ok(radii(r).every(v=>Math.abs(v-1)<1e-10));

function trajectory(hz){
  const t=create();t.press(1,.1,-.9,.8);advance(t,hz/2,hz);
  t.release(1);advance(t,hz/10,hz);
  return radii(t);
}
for(const hz of [30,120])assert.deepEqual(trajectory(hz),trajectory(60));
for(let i=0;i<1200;i++){
  const id=i%2;
  r.press(id,Math.cos(i*.16),Math.sin(i*.16),Math.sin(i*.11)*5);
  if(i%7===0)r.release(1-id);
  r.step(i%31===0?2:1/60);checkArea(r);
  assert.ok(radii(r).every(v=>v>.25 && v<2));
}
r.release(0);r.release(1);advance(r,180);
assert.ok(radii(r).every(v=>Math.abs(v-1)<1e-5));

// 选用组件时可随单文件迁移，不选用时不改变旧玩法的依赖。
const dir=mkdtempSync(join(tmpdir(),'douyin-ring-'));
try {
  const build=fileURLToPath(new URL('build.mjs',import.meta.url));
  for(const enabled of [true,false]){
    const game=join(dir,'test.js'),html=join(dir,enabled?'yes.html':'no.html');
    writeFileSync(game,(enabled?'// @soft-ring\r\n':'')+'function makeGame(a){return '+(enabled?'makeSoftRing()':'{}')+'}');
    execFileSync(process.execPath,[build,game,html]);
    assert.equal(readFileSync(html,'utf8').includes(src),enabled);
  }
} finally {rmSync(dir,{recursive:true,force:true});}
console.log('通过：局部压拉、面积、锚点、回弹、两指释放、重置、帧率对照、连续扰动、选择性内联。');
