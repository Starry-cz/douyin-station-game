function create(a){
 const {c}=a;
 function shuffle(items){
   const b=items.slice();
   for(let i=b.length-1;i>0;i--){
     const j=Math.floor(a.rand()*(i+1));[b[i],b[j]]=[b[j],b[i]];
   }
   return b;
 }
 const pairs=shuffle(a.recipe.pairs).slice(0,4),deck=shuffle(pairs.flatMap((r,i)=>r.map((text,k)=>({i,k,text}))));
 const pos=i=>[78+i%4*78,136+140*(i>>2)];
 let open=[],hits=[],turns=0,lit=-1,wait=0,last='',flipAt=Array(8).fill(-2);
 const seen=i=>hits.includes(deck[i].i)||open.includes(i);
 function hint(){
   a.hud(wait?'看一眼位置，一会儿再翻':open.length?'再翻一张，找到它的另一半':last||a.recipe.prompt,
     hits.length/4,'配好 '+hits.length+' / 4  ·  '+turns+' 次');
 }
 function tile(x,y){
   return deck.findIndex((_,i)=>{const [u,v]=pos(i);return Math.abs(x-u)<=36&&Math.abs(y-v)<=60});
 }
 function tap(i){
   if(i<0||wait||seen(i))return;
   flipAt[i]=a.t;open.push(i);a.sound('tap');
   if(open.length===2){
     turns++;const first=deck[open[0]],second=deck[i];
     if(first.i===second.i){
       hits.push(first.i);open=[];last=pairs[first.i].join('')+' · 配成一对';
       a.add(90,0,0,'');a.sound('swish');a.fx(...pos(i),'#f7d266',12);
       if(hits.length===4){
         a.add(Math.max(0,140-14*(turns-4)),0,0,'');
         a.finish(turns===4?'一遍就记住了':'合成四对',turns+' 次配齐，少翻错一对还能再加分。');
       }
     }else wait=.86;
   }
   hint();
 }
 function step(dt){
   if(wait>0&&(wait=Math.max(0,wait-dt))===0){open=[];last='';hint()}
 }
 function leaf(x,y,r,angle,tone){
   c.save();c.translate(x,y);c.rotate(angle);
   c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(r*.87,-r*.56,r,0);c.quadraticCurveTo(r*.7,r*.47,0,0);c.fillStyle=tone;c.fill();
   a.line([[0,0],[r*.83,0]],'#f1edc7a1',1);c.restore();
 }
 function draw(){
   a.dot(303,89,72,a.radial(303,89,78,['#ffe197','#ffd07522']));
   for(let i=0;i<3;i++){
     c.beginPath();c.moveTo(0,205);
     for(let k=0;k<=42;k++)c.lineTo(k*10,153+i*32+Math.sin(k*.24+i)*31+Math.sin(k*.61+i)*7);
     c.lineTo(390,383);c.lineTo(0,383);c.fillStyle=['#7ea49660','#517c7090','#406e5b99'][i];c.fill();
   }
   for(let k=0;k<6;k++)leaf(10+k*14,10+k*5,43-k*2,k%2?.81:-.41,'#478a6f88');
   a.box(21,50,348,312,25,'#355f4f','#f7daa0',3);
   a.box(30,60,330,292,18,null,'#d5b678',1.2);
   for(let i=0;i<8;i++){
     const [x,y]=pos(i),card=deck[i],face=seen(i),done=hits.includes(card.i),dt=a.t-flipAt[i];
     const w=68*(a.reduced?1:dt<.13?.75+.25*dt/.13:1),h=117;
     c.save();c.translate(x,y+(i===lit?5:0));
     a.box(-w/2,-h/2+4,w,h,10,'#173b34');
     a.box(-w/2,-h/2,w,h,10,face?(done?'#fff6d8':'#ffebba'):a.linear(-29,-55,40,58,['#606f42','#286b57','#134539']),'#eed99f',1.8);
     a.box(-w/2+5,-h/2+5,w-10,h-10,7,null,face?'#c79245':'#ecc98e92',1);
     if(face){
       a.text(card.k?'下':'上',0,-36,12,'#8b5c2e');
       const val=Array.from(card.text),size=val.length>2?18:25;
       for(let j=0;j<val.length;j++)a.text(val[j],0,(j-(val.length-1)/2)*size+3,size,'#2c4634');
       if(done)a.star(0,42,6,'#c88c39');
     }else{
       a.dot(0,0,21,null,'#f5daa2',1);
       for(let j=0;j<6;j++)leaf(0,0,18,j*Math.PI/3,'#fbe2ae');
       a.dot(0,0,4,'#be7b34');
       a.star(0,-35,4,'#ffe7a9');a.star(0,35,4,'#ffe7a9');
     }
     c.restore();
   }
   if(hits.length){
     const names=hits.map(j=>pairs[j].join('')).join(' · ');
     a.text(names,195,396,18,a.ink,800,'center',340);
   }else a.text('上 篇  ＋  下 篇',195,395,17);
 }
 hint();
 return {step,draw,down(x,y){lit=tile(x,y)},cancel(){lit=-1},up(x,y){if(lit===tile(x,y))tap(lit);lit=-1},
   preview(){tap(0);tap(deck.findIndex((item,i)=>i>0&&item.i===deck[0].i))},
   stats:()=>({cards:deck.map((card,i)=>({text:seen(i)?card.text:'',done:hits.includes(card.i),x:pos(i)[0],y:pos(i)[1]})),
      count:hits.length,turns,locked:wait>0})};
}
