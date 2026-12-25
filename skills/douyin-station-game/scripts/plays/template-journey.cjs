const {storyPaths}=require('../editions.cjs');
module.exports=async (p,r)=>{
 const paths=storyPaths(r.nodes);
 const path=p.route==='win'?paths[0]:paths.at(-1);
 await p.down(112,343);await p.up(281,350);
 p.check(!p.state().stats.route.length,'拖过两个选项不算选择');
 await p.down(110,346);await p.cancel();
 p.check(!p.state().score&&!p.state().stats.route.length,'中断不计入行程');
 let node=r.nodes[0];
 for(let i=0;i<path.trail.length;i++){
   const opt=path.trail[i],choice=node.choices[opt];
   p.check(p.state().stats.choices[opt]===choice[0],'剧情与选项名称相符');
   await p.tap(opt?281:109,351);node=r.nodes.find(n=>n.id===choice[2]);
   p.check(p.state().stats.route.at(-1)===choice[0]&&p.state().stats.where===node.where,'行李和后续场景对应');
 }
 p.check(p.state().over&&p.state().result.title===path.ending&&p.state().result.detail===node.wish,'到达对应结局与回信');
};
