module.exports=async(p,r)=>{
 const s=()=>p.state().stats,ok=p.route==='win',tap=i=>p.tap(s().colors[i],341);
 await p.down(91,334);await p.cancel();await tap(1);await p.option();
 p.check(!s().amounts.some(Boolean)&&!p.state().score,'取消、撤去一滴不会占用额度');
 for(let j=0;j<r.take;j++){
   const recipe=s().goal;
   for(let k=0;k<3;k++)for(let n=0;n<recipe[k];n++)await tap(ok?k:0);
   const row=s().results[j];
   p.check(s().locked&&row.exact===ok,'配方按三种染料的实际滴数核对');
   const score=p.state().score;await tap(2);
   p.check(p.state().score===score&&s().results.length===j+1,'晾干时连点不重复结算');
   await p.wait(1150);
 }
 p.check(p.state().over&&s().perfect===(ok?r.take:0),'所有订单完成，保留每条丝巾的真实成色');
};
