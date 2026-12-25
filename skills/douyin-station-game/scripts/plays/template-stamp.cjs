module.exports=async (p,r)=>{
 const s=()=>p.state().stats,ok=p.route==='win';
 await p.tap(195,34);p.check(s().correct===0&&!s().locked,'碰标题不作答');
 for(let j=0;j<(ok?r.take:2);j++){
   const cells=s().cells,minority=cells.filter(c=>cells.filter(x=>x.face===c.face).length===1);
   p.check(minority.length===1,'每版只有一枚印面不同');
   const odd=minority[0],normal=cells.find(c=>c!==odd),target=ok?odd:normal;
   p.check(odd.face.split('1').length===normal.face.split('1').length-1,'只少一格朱砂');
   await p.tap(target.x,target.y);await p.tap(odd.x,odd.y);
   p.check(s().locked&&(ok?s().correct===j+1:s().errors===j+1),'答后圈出差异，连点不会重复计分');
   await p.wait(1290);
 }
 p.check(p.state().over&&(s().correct===r.take)===ok,'全部正确或两次失误结算');
};
