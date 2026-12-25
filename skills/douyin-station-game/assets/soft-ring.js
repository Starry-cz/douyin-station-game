// 详情场景可选的二维弹性轮廓。局部坐标以中心为原点，静止半径为 1。
// 只计算形变，输入绑定、角色贴图和计分由玩法自行处理。
function makeSoftRing({ stiffness = 320, damping = 15 } = {}) {
  if (!(stiffness > 0 && stiffness <= 1200 && damping > 0 && damping <= 100))
    throw new RangeError('建议刚度 (0,1200]，阻尼 (0,100]');
  const n = 64, da = 2 * Math.PI / n, dt = 1 / 120;
  const ux = Float64Array.from({ length:n }, (_,i) => Math.cos(i*da));
  const uy = Float64Array.from({ length:n }, (_,i) => Math.sin(i*da));
  const radius = new Float64Array(n).fill(1), velocity = new Float64Array(n);
  const target = new Float64Array(n).fill(1), next = new Float64Array(n), loads = new Map();
  let remainder = 0;

  function retarget() {
    target.fill(1);
    for (const {x,y,amount} of loads.values()) {
      const length = Math.hypot(x,y);
      for (let i=0; i<n; i++) {
        // 越靠近中心，越像从两侧对捏；外周只影响靠近手指的弧段。
        const dot = (ux[i]*x + uy[i]*y) / (length || 1);
        const local = Math.exp(9*(dot-1)), pinch = Math.pow(ux[i], 6);
        target[i] -= amount * (pinch + (local-pinch)*Math.min(1,length*2));
      }
    }
    for (let i=0; i<n; i++) target[i] = Math.max(.48,Math.min(1.52,target[i]));
  }
  function press(id,x,y,depth) {
    if (![x,y,depth].every(Number.isFinite)) throw new TypeError('触点和深度须是有限数值');
    if (!loads.has(id) && loads.size>=2) return false;
    // 正值压入，负值外拉。越到极限，同样的手指行程带来的形变越小。
    loads.set(id,{x,y,amount:.45*Math.tanh(1.6*depth)});
    retarget();
    return true;
  }
  function release(id) {
    if (loads.delete(id)) retarget();
  }
  function reset() {
    loads.clear(); radius.fill(1); target.fill(1); velocity.fill(0); remainder=0;
  }
  function tick() {
    let area=0;
    // 先算全圈速度，再更新半径，避免按遍历顺序向一侧漂移。
    for (let i=0; i<n; i++) {
      const lap = radius[(i+n-1)%n]+radius[(i+1)%n]-2*radius[i];
      velocity[i] += dt*(stiffness*(target[i]-radius[i]+.8*lap)-damping*velocity[i]);
      const r=radius[i]+velocity[i]*dt;
      next[i]=Math.max(.38,Math.min(1.65,r));
    }
    // 等角采样时面积与相邻半径乘积之和成正比。统一校正面积，保留局部凹陷。
    for (let i=0;i<n;i++) area+=next[i]*next[(i+1)%n];
    const scale=Math.sqrt(n/area);
    for (let i=0;i<n;i++) {
      const r=next[i]*scale;
      // 用校正后的实际位移更新速度，长按时不累积被约束抵消的速度。
      velocity[i]=(r-radius[i])/dt;
      radius[i]=r;
    }
  }
  function step(seconds) {
    if (!Number.isFinite(seconds) || seconds<=0) return;
    remainder+=Math.min(.05,seconds);
    while (remainder+1e-12>=dt) {tick();remainder-=dt}
  }
  // 轮廓与内部锚点共用同一形变，便于眼、嘴、贴花跟随。输出仍在局部坐标中。
  function map(x,y) {
    const a=(Math.atan2(y,x)/da+n)%n, i=Math.floor(a);
    const r=radius[i]+(radius[(i+1)%n]-radius[i])*(a-i);
    return {x:x*r,y:y*r};
  }
  function vertex(i) {
    return {x:ux[i]*radius[i],y:uy[i]*radius[i]};
  }
  return {press,release,reset,step,map,vertex,count:n};
}
