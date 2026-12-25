function create(a){
 const {c}=a,f=a.recipe,patterns=f.patterns.slice(),pages=[];
 for(let round=0;round<f.take;round++){
   const [name,...rows]=patterns.splice(Math.floor(a.rand()*patterns.length),1)[0];
   const bits=rows.join(''),spots=Array.from(bits,(ch,i)=>ch==='1'?i:-1).filter(i=>i>=0);
   const index=spots[Math.floor(a.rand()*spots.length)];
   const bad=bits.slice(0,index)+'0'+bits.slice(index+1);
   const cols=round===0?2:3,lines=round<2?2:3,n=cols*lines,defect=Math.floor(a.rand()*n);
   const cells=Array.from({length:n},(_,i)=>({
     x:195+(i%cols-(cols-1)/2)*(cols===2?139:100),y:228+(Math.floor(i/cols)-(lines-1)/2)*(lines===2?136:100),
     face:i===defect?bad:bits
   }));
   pages.push({name,cells,index,defect,size:cols===2?115:86,bits});
 }
 let page=0,errors=0,correct=0,held=-1,flash=-1,wrong=false,stampTime=0,locked=false;
 const current=()=>pages[page];
 function update(){
   a.hud(locked?(wrong?'金框里少了一格，记住它':'找到了，金框里少了一格'):a.recipe.prompt,
     correct/f.take,'第 '+(page+1)+' / '+f.take+' 版  ·  失误 '+errors+'/2');
 }
 function locate(x,y){
   const {cells,size}=current();return cells.findIndex(p=>Math.max(Math.abs(x-p.x),Math.abs(y-p.y))<size/2+4);
 }
 function hit(i){
   if(i<0||locked)return;
   locked=true;stampTime=a.t;flash=i;wrong=i!==current().defect;
   if(wrong){errors++;a.sound('tap')}
   else{
     const {x,y}=current().cells[i];correct++;a.add(90+20*page,0,0,'');a.sound('swish');a.fx(x,y,'#f5ba40',9);
   }
   update();
 }
 function step(){
   if(!locked||a.demo||a.t-stampTime<(wrong?1.15:.74))return;
   if(errors>=2){a.finish('再蘸一点朱砂','完成 '+correct+' 版。先看外圈，再找里面少掉的墨格。');return}
   if(correct===f.take){a.finish(errors?'质检通过':'火眼金睛','挑出 '+correct+' 枚漏印，失误 '+errors+' 次。');return}
   if(!wrong)page++;
   flash=-1;wrong=false;locked=false;update();
 }
 function seal(x,y,size,bits,pressed=false){
   c.save();c.translate(x,y+(pressed?3:0));const k=size/100;c.scale(k,k);
   a.box(-48,-45,96,99,11,'#9d59465e');
   a.box(-48,-48,96,96,11,'#fff3d7','#b6825b',1.2);
   a.box(-42,-42,84,84,7,null,'#aa3227',4.8);
   for(let i=0;i<25;i++){
     if(bits[i]!=='1')continue;
     const u=(i%5-2)*14.1,v=(Math.floor(i/5)-2)*14.1;
     a.box(u-7,v-7,14.1,14.1,2.9,'#b72e20');
     a.dot(u+(i%6)-2.5,v+i%5-2,.87,'#ffdcb48c');
   }
   c.restore();
 }
 function draw(){
   const g=current();
   for(let i=0;i<27;i++){
     a.line([[22+i*13,34],[22+i*13,403]],'#95573015',1);
     a.line([[14,62+i*13],[376,62+i*13]],'#95573014',1);
   }
   c.save();c.translate(30,72);c.rotate(.12);
   for(let j=0;j<4;j++){
     const x=j*16+4;a.line([[x,0],[x+4,-47]],'#ad622b77',1.8);a.oval(x+4,-31,3,11,'#ad622b55');
   }c.restore();
   a.box(108,8,174,51,15,'#fbefd9','#c88e58',1.1);
   a.text('第 '+(page+1)+' 版  ·  '+g.name,195,34,18,'#813227',800,'center',162);
   g.cells.forEach(({x,y,face},i)=>{
     seal(x,y,g.size,face,i===held);
     if(locked&&i===g.defect){
       a.box(x-g.size/2-2,y-g.size/2-2,g.size+4,g.size+4,12,null,'#ae670a',3);
       const u=x+(g.index%5-2)*g.size*.141,v=y+(Math.floor(g.index/5)-2)*g.size*.141;
       // 只框四角，让缺掉的墨格仍然可见。
       const d=g.size*.081;
       for(const dx of [-1,1])for(const dy of [-1,1]){
         const x1=u+dx*d,y1=v+dy*d;
         const corner=[[x1-dx*d*.74,y1],[x1,y1],[x1,y1-dy*d*.74]];
         a.line(corner,'#73290d',4.8);a.line(corner,'#ffd33a',2.7);
       }
     }
     if(locked&&i===flash&&wrong){
       a.line([[x-19,y-19],[x+19,y+19]],'#63232a',7);a.line([[x-19,y+19],[x+19,y-19]],'#63232a',7);
     }
   });
   for(let i=0;i<f.take;i++){
     const x=195+(i-(f.take-1)/2)*30;
     a.box(x-8,391,16,16,4,i<correct?'#b52d21':'#fff3d9','#c67a4d',1.5);
     if(i<correct)a.star(x,399,4,'#ffdc95');
   }
 }
 update();
 return {step,draw,down(x,y){if(!locked)held=locate(x,y)},cancel(){held=-1},
   up(x,y){if(held===locate(x,y))hit(held);held=-1},
   preview(){hit(current().defect)},
   stats:()=>({page,correct,errors,locked,pattern:current().name,cells:current().cells})};
}
