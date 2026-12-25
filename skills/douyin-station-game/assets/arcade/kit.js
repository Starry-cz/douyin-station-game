// 所有度量均在 390 × 430 逻辑画布。颜色与纹理在具体游戏内决定。
function drawingKit(c,images,meta){
  const paint=(fill,stroke,width)=>{
    if(fill){c.fillStyle=fill;c.fill()}
    if(stroke&&width>0){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
  };
  function box(x,y,w,h,r,fill,stroke,width=1){
    if(w<=0||h<=0)return;
    r=Math.max(0,Math.min(w/2,h/2,r));
    c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);
    c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);
    c.closePath();paint(fill,stroke,width);
  }
  function oval(x,y,rx,ry,fill,stroke,width=1){
    if(rx<=0||ry<=0)return;
    c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);paint(fill,stroke,width);
  }
  function dot(x,y,r,fill,stroke,width=1){oval(x,y,r,r,fill,stroke,width)}
  function line(points,color,width=2){
    if(!points.length)return;
    c.beginPath();
    for(let i=0;i<points.length;i++)i?c.lineTo(...points[i]):c.moveTo(...points[i]);
    c.lineCap=c.lineJoin='round';paint(null,color,width);
  }
  function star(x,y,r,color){
    c.beginPath();
    for(let i=0;i<8;i++){
      const angle=i*Math.PI/4,rr=r*(i%2?.31:1);
      c.lineTo(x+Math.cos(angle)*rr,y+Math.sin(angle)*rr);
    }
    c.closePath();paint(color);
  }
  function text(str,x,y,size=16,color=meta.ink,weight=700,align='center',maxWidth=380){
    c.save();c.font=weight+' '+size+'px "Trebuchet MS","PingFang SC","Microsoft YaHei",sans-serif';
    c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';
    c.fillText(String(str),x,y,maxWidth);c.restore();
  }
  function stops(g,colors){
    colors.forEach((v,i)=>g.addColorStop(i/Math.max(1,colors.length-1),v));return g;
  }
  const linear=(x,y,u,v,colors)=>stops(c.createLinearGradient(x,y,u,v),colors);
  const radial=(x,y,r,colors)=>stops(c.createRadialGradient(x,y,0,x,y,r),colors);
  function friend(i,x,floor,side){
    const img=images.friends,w=img.width/2,h=img.height/2;
    const feet=[.92,.917,.945,.937][i];
    c.drawImage(img,(i%2)*w,Math.floor(i/2)*h,w,h,x-side/2,floor-feet*side,side,side);
  }
  return {c,images,box,dot,oval,line,star,text,linear,radial,friend};
}
