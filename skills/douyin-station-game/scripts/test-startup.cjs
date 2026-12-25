// 用离线单页验证 check.cjs 的启动检查，无需账号和游戏工程。
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {mkdtempSync,writeFileSync,readFileSync,existsSync,rmSync,realpathSync}=require('node:fs');
const {join,dirname}=require('node:path');
const {tmpdir}=require('node:os');
const engine=process.argv[2]||'chromium';
assert.ok(['chromium','webkit'].includes(engine));
const base=realpathSync(tmpdir());
const dir=mkdtempSync(join(base,'station-startup-'));
function run(name,html,expected,mode='smoke'){
 const input=join(dir,name+'.html'),out=join(dir,name);
 writeFileSync(input,/^<!doctype html>/i.test(html)?html:'<!doctype html><meta name="viewport" content="width=device-width"><body>'+html);
 const proc=spawnSync(process.execPath,[join(__dirname,'check.cjs'),input,out,engine,'320x568',mode,join(dir,'action.cjs')],
  {encoding:'utf8',timeout:20000,windowsHide:true});
 if(proc.error)throw proc.error;
 assert.equal(proc.status,expected?0:1,name+' '+proc.stdout+proc.stderr);
 const report=JSON.parse(readFileSync(join(out,'report.json'),'utf8'));
 assert.equal(report.passed,expected);
 for(const frame of report.startupFrames)assert.ok(existsSync(join(out,frame.file)));
 return report;
}
try{
 for(const [name,value] of [['white',255],['black',0]]){
  const r=run(name,'<style>body{background:'+name+'}</style>',false);
  assert.match(r.failure,/两次采样均为纯色/);
  assert.deepEqual(r.startupFrames.map(f=>f.solidRGB),Array(2).fill([value,value,value]));
 }
 const drawn=run('visible','<canvas></canvas><script>document.querySelector("canvas").getContext("2d").fillRect(0,0,30,30)</script>',true);
 assert.deepEqual(drawn.startupFrames.map(f=>f.solidRGB),[null]);
 const delayed=run('delay','<script>setTimeout(()=>document.body.textContent="Ready",550)</script>',true);
 assert.deepEqual(delayed.startupFrames.map(f=>f.solidRGB),[[255,255,255],null]);
 assert.ok(delayed.notes.some(n=>n.includes('复采')));
 const invisible=run('hidden','<style>@keyframes late{from{opacity:0}to{opacity:1}}div{animation:late 60s steps(1,end) forwards}</style><div>要等一分钟</div>',false);
 assert.deepEqual(invisible.startupFrames.map(f=>f.solidRGB),[[255,255,255],[255,255,255]]);
 const pending=run('pending','<script>window.gameAssetsReady=new Promise(()=>{})</script>',false,'auto');
 assert.match(pending.failure,/gameAssetsReady 等待超过/);
 const broken=run('broken','<script>throw Error("startup-error")</script>',false);
 assert.match(broken.failure,/startup-error/);
 for(const name of ['pending','broken'])assert.ok(existsSync(join(dir,name,'startup-failure.png')));
 const game=join(dir,'storage.html');
 // 纯测试桩只在临时目录内运行。拖动产生已知分数，便于区分存档探针与真实纪录。
 const stub=join(dir,'stub.js');
 writeFileSync(stub,"function makeGame(a){const noop=()=>{};return {id:'storage',name:'存档检查',tone:'warm',sub:'检查',action:'输入',reset:noop,resize:noop,down:noop,up:noop,cancel:noop,preview:noop,draw:()=>a.meter('输入','进度','计数',0),move:()=>a.gain(1,200,300),stats:()=>({}),result:()=>({rank:'完成',detail:'已完成',challenge:'验证'})}}");
 writeFileSync(join(dir,'action.cjs'),"module.exports=async p=>{await p.dragStart(.4,.5);await p.dragMove(.55,.5,3);await p.dragEnd()}");
 const made=spawnSync(process.execPath,[join(__dirname,'build.mjs'),stub,game],
   {encoding:'utf8',timeout:15000,windowsHide:true});
 assert.equal(made.status,0,made.stderr);
 const html=readFileSync(game,'utf8'),changed=html.replace('localStorage.setItem(key+k,String(v))','void 0');
 assert.notEqual(changed,html,'存储写入点变化，请同步调整测试');
 // 保留内存中的最高分，只拿掉游戏写入。独立探针仍然可以写，必须报丢档。
 const persisted=run('persisted',html,true,'auto');
 assert.ok(persisted.storage.writable&&persisted.storage.persisted&&persisted.storage.actual>0);
 const lost=run('lost',changed,false,'auto');
 assert.match(lost.failure,/刷新后本地纪录保留/);
 assert.ok(lost.storage.persisted&&lost.storage.expected>0&&!lost.storage.actual);
 console.log('PASS',engine,'7 项首屏和 2 项存档回归');
}catch(e){
 console.error('失败证据保留于',dir);
 throw e;
}
if(dirname(realpathSync(dir))===base)rmSync(dir,{recursive:true,force:true});
