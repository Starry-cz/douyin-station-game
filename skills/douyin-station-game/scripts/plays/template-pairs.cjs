module.exports=async (p,r)=>{
 const s=()=>p.state().stats,mark=new Map(),mate=new Map();
 for(const [x,y] of r.pairs){mate.set(x,y);mate.set(y,x)}
 const order=Array.from({length:8},(_,i)=>p.route==='win'?i:7-i);
 async function flip(i){
   const {x,y}=s().cards[i];await p.tap(x,y);
   const t=s().cards[i].text;
   p.check(Boolean(t),'只记录实际翻开的牌');mark.set(i,t);
 }
 await p.down(78,136);await p.cancel();p.check(s().cards.every(c=>!c.text),'取消不泄露牌面');
 await flip(order[0]);await flip(order[0]);
 p.check(s().turns===0&&!s().count,'同一张牌翻两次不能自配');
 for(let i=0;i<18&&!p.state().over;i++){
   const left=order.filter(j=>!s().cards[j].done);
   let first=left.find(j=>s().cards[j].text);
   if(first==null){
     first=left.find(j=>mark.has(j)&&left.some(k=>mark.get(k)===mate.get(mark.get(j))))??left.find(j=>!mark.has(j));
     await flip(first);
   }
   const second=left.find(j=>mark.get(j)===mate.get(mark.get(first)))??left.find(j=>!mark.has(j));
   await flip(second);
   if(s().locked){
     const v=s().turns;await p.tap(78,136);
     p.check(s().turns===v,'短暂展示错对时不接受第三张');await p.wait(920);
   }
 }
 p.check(s().count===4&&p.state().over&&s().cards.every(c=>c.done),'只靠已翻过的牌记忆完成全部配对');
};
