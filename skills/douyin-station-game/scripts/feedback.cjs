// 只在 check.cjs 的浏览器里取证，不编入游戏或向外发送数据。
function distribution(values){
 const sorted=values.slice().sort((a,b)=>a-b);
 const percentile=p=>sorted.length?+sorted[Math.ceil(p*sorted.length)-1].toFixed(2):null;
 return {samples:values.length,medianMs:percentile(.5),p95Ms:percentile(.95),maxMs:percentile(1)};
}

// 只在实时时钟、推荐页且没有其他自动化手势/截图时采样。rAF 在绘制前调用。
async function measureFeed({page,xy,state,check}){
 await page.evaluate(()=>{
  const probe={frames:[],release:null,observed:null};
  window.__stationSample=probe;
  const end=performance.now()+4000;
  document.getElementById('field').addEventListener('pointerup',()=>{probe.release=performance.now()},{capture:true,once:true});
  function sample(){
   const now=performance.now();
   if(now>end||window.__stationSample!==probe)return;
   probe.frames.push(now);
   if(probe.release!==null&&probe.observed===null&&JSON.parse(window.render_game_to_text()).demo)probe.observed=now;
   requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
 });
 await page.waitForTimeout(950);
 await page.touchscreen.tap(...xy(.46,.52));
 await page.waitForTimeout(950);
 const {frames,release,observed}=await page.evaluate(()=>{
  const probe=window.__stationSample;delete window.__stationSample;return probe;
 });
 const s=await state();
 check(release!==null&&observed!==null&&s.mode==='feed'&&s.demo&&!s.score,'实时推荐页首触已进入演示且没有计分');
 const before=[],after=[];
 let crossingMs=null;
 for(let i=1;i<frames.length;i++){
  const end=frames[i],start=frames[i-1];
  if(start>=release-900&&end<=release)before.push(end-start);
  if(start>=release&&end<=release+900)after.push(end-start);
  if(start<release&&end>release)crossingMs=+(end-start).toFixed(2);
 }
 check(before.length>0&&after.length>0,'已采到推荐页轻触前后的动画帧回调');
 return {windowMs:900,idle:distribution(before),preview:distribution(after),crossingMs,
  pointerUpToObservedDemoRafMs:+(observed-release).toFixed(2)};
}
module.exports={measureFeed};
