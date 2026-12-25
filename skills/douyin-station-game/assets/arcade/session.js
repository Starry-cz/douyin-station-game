// 同一局内核由独立 H5 和无界面回归共同使用。判定与表现各用一个随机序列。
function makeSession(create,meta,opts){
  const {seed,round,demo=false,best=0,kit={},renderMotion=()=>true}=opts;
  let rng=((seed>>>0)+Math.imul(round,0x9e3779b1))>>>0;
  // 相邻局直接启动线性同余会连续出同一题。先把局号差异分散到高低位，保留种子重放能力。
  rng=Math.imul(rng^(rng>>>16),0x7feb352d);
  rng=(rng^(rng>>>15))>>>0;
  let paintSeed=rng^0x2a5d5e11;
  function next(n){return (Math.imul(n,1664525)+1013904223)>>>0}
  function noise(){paintSeed=next(paintSeed);return paintSeed/4294967296}
  const art=[],labels=[];
  let hint=meta.hint,bar=null,label='',result=null,option=null,actions=0;
  const a={
    ...kit,seed,round,demo,mode:demo?'feed':'play',ink:meta.ink,accent:meta.accent,recipe:meta.recipe,
    score:0,best,over:false,active:false,down:false,time:0,t:0,
    get reduced(){return !renderMotion()},
    rand(){rng=next(rng);return rng/4294967296},
    hud(hintText,progress=null,small=''){
      hint=hintText||meta.hint;
      bar=Number.isFinite(progress)?Math.min(1,Math.max(0,progress)):null;
      label=small==null?'':String(small);
    },
    option(name,fn){option=name?{name,fn}:null},
    add(amount,x,y,word){
      if(a.over||demo||!a.active)return;
      if(!Number.isFinite(amount))throw Error('无效分值 '+amount);
      const was=a.score;
      a.score=Math.max(0,a.score+Math.round(amount));
      const d=a.score-was;
      if(word!==''&&Number.isFinite(x)&&Number.isFinite(y))
        a.say(x,y,((word||'')+' '+(d>0?'+'+d:d||'')).trim());
    },
    sound(name){if(!demo&&a.active&&!a.over)opts.sound?.(name)},
    say(x,y,text){
      if(!text||!Number.isFinite(x+y))return;
      for(let i=labels.length-1;i>=0;i--)
        if(Math.abs(labels[i].x-x)<106&&Math.abs(labels[i].y-y)<40)labels.splice(i,1);
      if(labels.length>=4)labels.shift();
      labels.push({x,y,text:String(text),t:a.t});
    },
    fx(x,y,color,n=12){
      if(a.reduced||!Number.isFinite(x+y))return;
      for(let i=0;i<Math.min(25,n);i++){
        const v=35+noise()*140,r=noise()*Math.PI*2;
        if(art.length===72)art.shift();
        art.push({x,y,vx:v*Math.cos(r),vy:v*Math.sin(r)-66,r:1.7+3.1*noise(),color,t:a.t,life:.28+noise()*.46});
      }
    },
    finish(title,detail){
      if(demo||a.over||!a.active)return;
      if(!title||!detail)throw Error('结算须有名称与具体说明');
      result={title:String(title),detail:String(detail),score:a.score,elapsed:a.time};
      a.over=true;a.down=false;
      a.best=Math.max(best,a.score);
      opts.onFinish?.({...result,best:a.best,round});
    }
  };
  const game=create(a);
  if(!game||!['draw','stats','preview'].every(k=>typeof game[k]==='function'))throw Error(meta.id+' 的玩法接口不完整');
  function tick(dt){
    if(!Number.isFinite(dt)||dt<0)throw Error('时间步长无效');
    // 保持可见时长。短时间掉帧按小步补算，异常长的冻结只补最后几十秒的运动细节。
    if(dt>60){
      a.t+=dt-60;
      if(a.active&&!a.over)a.time+=dt-60;
      dt=60;
    }
    while(dt>1e-10){
      const step=Math.min(dt,1/60);dt-=step;
      a.t+=step;
      if(!a.over){
        if(a.active)a.time+=step;
        game.step?.(step);
      }
    }
  }
  function act(type,x,y){
    if(a.over)return;
    if(type==='preview'){
      if(!demo||actions)return;
      actions++;return game.preview(x,y);
    }
    if(demo)return;
    if(type==='option'){
      if(option?.fn){a.active=true;actions++;option.fn()}
      return;
    }
    if(type==='cancel'){
      if(a.down){a.down=false;game.cancel?.()}
      return;
    }
    if(!Number.isFinite(x+y))throw Error('指针坐标无效');
    if(type==='down'&&!a.down){a.active=true;a.down=true;actions++;game.down?.(x,y)}
    else if(type==='move'&&a.down)game.move?.(x,y);
    else if(type==='up'&&a.down){a.down=false;game.up?.(x,y)}
  }
  function draw(plain=false){
    const c=kit.c;c.save();
    try{game.draw()}finally{c.restore()}
    if(plain)return;
    if(a.reduced)art.length=0;
    c.save();
    for(let i=art.length-1;i>=0;i--){
      const p=art[i],age=a.t-p.t;
      if(age>=p.life){art.splice(i,1);continue}
      c.globalAlpha=1-(age/p.life)**2;
      const x=p.x+p.vx*age,y=p.y+p.vy*age+142*age*age;
      if(i%3)kit.dot(x,y,p.r*(1-age/p.life*.55),p.color);
      else kit.star(x,y,2*p.r,p.color);
    }
    c.restore();
    for(let i=labels.length-1;i>=0;i--){
      const p=labels[i],age=a.t-p.t;
      if(age>=.9){labels.splice(i,1);continue}
      const w=Math.min(250,Math.max(54,p.text.length*16+23));
      const px=Math.max(w/2+10,Math.min(380-w/2,p.x));
      const py=Math.max(19,Math.min(404,p.y-30-(a.reduced?0:31*Math.sqrt(age))));
      c.save();c.globalAlpha=Math.min(1,(.9-age)*5);
      kit.box(px-w/2,py-16,w,32,16,'rgba(19,27,41,.86)');
      kit.text(p.text,px,py,15,'#fff',700,'center',w-12);c.restore();
    }
  }
  function hud(){return {hint,bar,label,option:option?.name||'',score:a.score,best:a.best,over:a.over,result,actions}}
  function state(){return {...hud(),id:meta.id,active:a.active,held:a.down,round,seed,demo,
    mode:demo?'feed':a.over?'result':a.active?'playing':'ready',time:a.time,t:a.t,reduced:a.reduced,stats:game.stats()}}
  return {tick,act,draw,hud,state};
}
