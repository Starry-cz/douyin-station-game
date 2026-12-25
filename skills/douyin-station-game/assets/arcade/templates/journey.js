function create(a){
 const {c}=a,nodes=a.recipe.nodes,graph=new Map(nodes.map(n=>[n.id,n]));
 let curr=nodes[0],route=[],held=-1;
 const sky=Array.from({length:70},()=>[390*a.rand(),290*a.rand(),.8+a.rand()*1.9]);
 function apply(i){
   const [label,,to]=curr.choices[i];
   route.push(label);curr=graph.get(to);a.sound('tap');
   a.fx(195,176,'#ffde93',12);
   if(curr.ending){
     a.add(100,0,0,'');a.finish(curr.ending,curr.wish);
   }
   update();
 }
 function update(){
   a.hud(route.length?(a.recipe.nextHint||'选一条路，看看故事怎样继续'):a.recipe.prompt,null,'已选 '+route.length+' 次');
 }
 const hit=(x,y)=>y>=303&&y<=402&&Math.abs(x-195)>6?Number(x>195):-1;
 function draw(){
   const t=a.reduced?0:a.t;
   a.dot(298,85,63,a.radial(298,85,63,['#f8e0ba80','#ffd18d00']));
   a.dot(298,85,31,'#fff1bf');a.dot(310,78,28,'#223854');
   for(let i=0;i<3;i++){
     c.beginPath();c.moveTo(0,231);
     for(let j=0;j<12;j++)c.lineTo(j*39,148+i*32+Math.cos(j*1.52+i*3)*28);
     c.lineTo(390,272);c.lineTo(0,272);c.fillStyle=['#566f8c','#425c78','#224357'][i];c.fill();
   }
   a.oval(195,261,217,41,a.linear(0,219,0,304,['#fffbea','#a2c7dd','#20415c']));
   for(const [x,y,r] of sky)a.dot(x,8+(y+18*t*r)%260,r,'#ffffffba');
   for(let i=0;i<3;i++){
     const x=14+i*137;
     a.box(x,162,90,62,8,'#703238','#dcb061',1.6);
     a.box(x+4,169,82,8,3,'#fff1be');
     for(let j=0;j<3;j++)a.box(x+9+j*26,182,19,22,3,'#ffcd6d','#713733',2);
     a.dot(x+17,223,8,'#13243e');a.dot(x+70,223,8,'#13243e');
   }
   a.line([[6,232],[383,232]],'#c39374',3);
   for(const x of [40,352]){
     a.box(x-3,103,6,150,2,'#271e2a');a.dot(x,95,42,a.radial(x,95,42,['#ffde8dda','#ffb95500']));
     a.box(x-10,79,20,29,5,'#fff3bb','#85422f',3);a.box(x-15,75,30,6,3,'#50303b');
   }
   a.oval(195,251,92,12,'#112f4e69');a.friend(curr.friend,195,255,181);
   a.box(85,12,220,39,19,'#142741df','#efc482',1.2);
   a.text(curr.where,195,32,18,'#ffdfaa',700,'center',205);
   if(curr.ending){
     a.box(34,274,322,126,19,'#fff2d8','#f1c982',2);
     a.text(route.length>3?'最近三次选择':'这一路，你选了',195,306,18,'#914937');
     const last=route.slice(-3);
     a.text(last.join(' · '),195,345,18,'#34243c',700,'center',288);
     for(let i=-1;i<=1;i++)a.star(195+i*22,379,i?5:8,'#cb7b36');
     return;
   }
   a.box(19,254,352,44,17,'#153249ed');
   a.text(curr.line,195,276,17,'#fff6e5',700,'center',334);
   for(let i=0;i<2;i++){
     const x=109+172*i,y=312+(held===i?4:0);
     a.box(x-78,y+5,156,83,15,'#af633c');
     a.box(x-78,y,156,83,15,'#ffedc9','#ffe2ad',2);
     c.save();c.setLineDash([4,3]);a.line([[x-66,y+45],[x+66,y+45]],'#af714283',1.5);c.restore();
     a.text(curr.choices[i][0],x,y+24,19,'#452838',800,'center',142);
     a.text(curr.choices[i][1],x,y+64,15,'#82442d',700,'center',139);
   }
 }
 update();
 return {draw,down(x,y){held=hit(x,y)},cancel(){held=-1},up(x,y){
   if(held!==-1&&held===hit(x,y))apply(held);
   held=-1;
 },preview(x){const i=Number(x>=195);apply(i);return [109+172*i,348]},
 stats:()=>({route:route.slice(),where:curr.where,choices:curr.choices?.map(v=>v[0])||[],ending:curr.ending||''})};
}
