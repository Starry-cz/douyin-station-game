function create(a){
 const {c,recipe:r}=a,centers=[96,195,294];
 const pool=r.orders.slice(),orders=Array.from({length:r.take},()=>pool.splice(Math.floor(a.rand()*pool.length),1)[0]);
 const tint=r.dyes.map(([,col])=>[1,3,5].map(k=>parseInt(col.slice(k,k+2),16)));
 let order=0,brush=[],held=-1,locked=false,age=0,perfect=0,results=[],latest=-1;
 const now=()=>orders[order],goal=()=>now().slice(1);
 const sum=v=>v.reduce((total,n)=>total+n,0);
 function amounts(){return r.dyes.map((_,i)=>brush.filter(j=>j===i).length)}
 function mix(parts){
   const n=sum(parts);if(!n)return '#fff8e6';
   const values=[0,1,2].map(j=>Math.round(sum(parts.map((v,i)=>v*tint[i][j]))/n));
   return 'rgb('+values.join(',')+')';
 }
 function sync(){
   const exact=results.at(-1)?.exact;
   a.hud(locked?(exact?'配色成功，染样已经晾好':'已收下这条独一份的丝巾'):r.prompt,brush.length/sum(goal()),
     '第 '+(order+1)+' / '+orders.length+' 条  ·  '+brush.length+'/'+sum(goal())+' 滴');
   if(!locked&&brush.length)a.option('退一滴',()=>{brush.pop();a.sound('tap');sync()});
   else a.option('',null);
 }
 function fill(i){
   if(locked||i<0)return;
   brush.push(i);latest=a.t;a.sound('water');
   const parts=amounts();a.fx(centers[i],292,r.dyes[i][1],5);
   if(brush.length===sum(goal())){
     const diff=sum(parts.map((v,i)=>Math.abs(v-goal()[i])));
     const exact=diff===0;locked=true;age=0;
     results.push({name:now()[0],color:mix(parts),exact});
     if(exact){perfect++;a.sound('swish');a.fx(195,198,'#f2cb59',14)}
     a.add(exact?150:Math.max(10,90-diff*9),0,0,'');
   }
   sync();
 }
 function step(dt){
   if(!locked||a.demo)return;
   age+=dt;
   if(age<1.06)return;
   if(order===orders.length-1){
     a.finish(perfect===orders.length?(r.winTitle||'配色正好'):'一架新丝巾','还原 '+perfect+' / '+orders.length+' 张色卡，最后一条叫「'+now()[0]+'」。');
   }else{
     brush=[];order++;held=-1;locked=false;sync();
   }
 }
 function pick(x,y){return y>=299&&y<=418?centers.findIndex(v=>Math.abs(x-v)<45):-1}
 function cloth(x,y,w,h,color,style){
   c.save();c.translate(x,y);
   c.beginPath();c.moveTo(-w/2,0);c.lineTo(w/2,0);c.lineTo(w/2+2,h-10);
   c.quadraticCurveTo(0,h+7,-w/2-2,h-6);c.closePath();c.fillStyle=color;c.fill();
   c.save();c.clip();
   const shine=a.linear(-w/2,0,w/2,0,['#221b2830','#ffffff34','#15151c22','#ffffff41','#29232d30']);
   c.fillStyle=shine;c.fillRect(-w/2-4,0,w+8,h);
   for(let i=0;i<h;i+=4)a.line([[-w/2,i],[w/2,i]],'#ffffff1f',1);
   for(let i=0;i<w;i+=3)a.line([[i-w/2,0],[i-w/2,h]],'#22222208',1);
   for(const k of [8,13,w-8,w-13])a.line([[k-w/2,0],[k-w/2,h]],'#ffedba9c',1.1);
   const s=Math.min(h*.23,w*.29);
   c.translate(0,h*.46);
   for(let j=0;j<6+style;j++){
     c.rotate(Math.PI*2/(6+style));
     a.oval(s*.74,0,s*.64,s*.24,'#fff9e364','#fffae5cc',1.2);
   }
   a.dot(0,0,s*.24,'#ffe09b');c.restore();
   for(let i=0;i<12;i++){
     const u=-w/2+(i+.5)*w/12;
     a.line([[u,h-5],[u-1,h+3+i%3]],color,3.3);
   }
   c.restore();
 }
 function draw(){
   a.dot(310,134,110,a.radial(310,134,114,['#fff6ce','#fcba7222','#fcba7200']));
   for(let j=0;j<3;j++){
     c.beginPath();c.moveTo(0,304);
     for(let i=0;i<40;i++)c.lineTo(i*10,160+30*j+Math.sin(i*.2+4*j)*32+Math.sin(i*.45+2*j)*8);
     c.lineTo(390,304);c.fillStyle=['#d9836340','#9a69714a','#88696e46'][j];c.fill();
   }
   if(a.over){
     const n=results.length;
     a.line([[27,78],[363,78]],'#694231',6);
     for(let i=0;i<n;i++){
       const x=195+(i-(n-1)/2)*Math.min(108,318/n);
       cloth(x,79,Math.min(91,302/n-4),188+(i%2)*18,results[i].color,i%3);
       if(n<=4)a.text(results[i].name,x,309,16,a.ink,700,'center',76);
       if(results[i].exact)a.star(x,353,11,'#bb7534');
     }
     a.text('今 日 染 样',195,398,17);return;
   }
   a.box(27,4,336,82,19,'#fff8e8','#d1a378',1.5);
   a.box(44,18,57,54,8,mix(goal()),'#fffefa',3);
   a.text('色样 · '+now()[0],119,29,17,'#5a332b',800,'left',214);
   for(let i=0;i<3;i++)a.text(r.dyes[i][0]+' × '+goal()[i],119+i*72,59,15,'#47332d',700,'left',68);
   a.line([[25,110],[365,110]],'#724630',6);
   for(let i=0;i<results.length;i++){
     if(i===order)continue;
     a.box(23+i*14,115,11,39+i*3,3,results[i].color);
   }
   cloth(195,110,147,151,mix(amounts()),order%3);
   for(const x of [143,243])a.box(x-7,101,14,28,4,'#c99252','#8f653e',1.7);
   a.box(0,301,390,122,0,a.linear(0,302,0,425,['#a96337','#deb682','#dba975','#ecd8af00']));
   for(let i=0;i<3;i++){
     const x=centers[i],y=322+(held===i?5:0),col=r.dyes[i][1];
     a.oval(x,y+58,42,13,'#512e254d');
     a.box(x-38,y,76,57,18,a.linear(x-38,y,x+38,y,['#755342','#eac495','#a87655','#684638']),'#75442e',2);
     a.oval(x,y,39,14,'#f8c982','#693426',2);a.oval(x,y,33,10,col);
     a.oval(x-9,y-2,12,2.5,'#ffffff99');
     a.box(x-27,y+18,54,31,10,'#ffefcd');
     a.text(r.dyes[i][0]+' '+amounts()[i],x,y+34,16,'#352426');
   }
   if(!a.reduced&&a.t-latest<.4&&brush.length){
     const i=brush[brush.length-1],z=(a.t-latest)/.4;
     a.dot(centers[i]*(1-z)+195*z,307-77*z-46*Math.sin(z*Math.PI),6,r.dyes[i][1],'#fff',1.5);
   }
 }
 sync();
 return {step,draw,down(x,y){held=pick(x,y)},up(x,y){if(held===pick(x,y))fill(held);held=-1},cancel(){held=-1},
   preview(){fill(goal().findIndex(v=>v>0))},
   stats:()=>({goal:goal(),amounts:amounts(),colors:centers,order,locked,perfect,results:results.slice()})};
}
