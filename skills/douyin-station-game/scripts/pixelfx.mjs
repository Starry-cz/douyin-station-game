import { basename } from 'node:path';

// 只接受 PixelFX v1 render.mjs --sheet 的等大帧网格。meta.image 仅核名，不用于读文件。
export function readPixelFx(doc,{path,header}){
  const {frames,meta}=doc??{}, info=meta?.pixelfx;
  function fail(reason){throw Error('PixelFX '+path+' · '+reason)}
  if(header.length<24||header.toString('hex',0,16)!=='89504e470d0a1a0a0000000d49484452')
    fail('请使用带 IHDR 的 PNG');
  if(meta?.version!=='1'||!info||!Array.isArray(frames)||!frames.length)
    fail('需要单效果 v1 图集与帧数组');
  if(meta.image!==basename(path))fail('PNG 文件名与 meta.image 不一致');
  const {frameSize,pivot,fps,loop,columns,frames:n}=info;
  const positive=v=>Number.isSafeInteger(v)&&v>0;
  if(!Array.isArray(frameSize)||frameSize.length!==2||!frameSize.every(positive)||
     !positive(columns)||columns>n||n!==frames.length)fail('帧数、列数或帧尺寸无效');
  if(!Array.isArray(pivot)||pivot.length!==2||!pivot.every(Number.isFinite)||
     !Number.isFinite(fps)||fps<=0||typeof loop!=='boolean')fail('锚点、帧率或循环标记无效');
  const [w,h]=frameSize,[ox,oy]=pivot;
  const width=columns*w,height=Math.ceil(n/columns)*h;
  if(meta.size?.w!==width||meta.size?.h!==height||header.readUInt32BE(16)!==width||
     header.readUInt32BE(20)!==height)fail('PNG 尺寸与图集网格不一致');
  for(const [i,item] of frames.entries()){
    const f=item?.frame;
    if(!f||item.rotated!==false||item.trimmed!==false||f.w!==w||f.h!==h||
       f.x!==(i%columns)*w||f.y!==Math.floor(i/columns)*h||item.duration!==Math.round(1000/fps))
      fail('第 '+(i+1)+' 帧的排列、裁剪、旋转或时长不符');
  }
  // 只将数值和布尔值写进页面，忽略源路径、预览信息和上游脚本。
  return {w,h,ox,oy,columns,n,fps,loop};
}

// 按需内嵌到本地外壳。使用玩法传入的可见秒数，不另开时钟，不改变游戏状态。
export function attachPixelFx(api,sheets){
  api.drawFx=(id,x,y,age,scale=1)=>{
    if(!Object.hasOwn(sheets,id))throw Error('特效未声明 '+id);
    if(api.reduced||age<0||scale<=0||![x,y,age,scale].every(Number.isFinite))return false;
    const {w,h,ox,oy,columns,n,fps,loop}=sheets[id];
    const tick=Math.floor(age*fps);
    if(!loop&&tick>=n)return false;
    const i=tick%n, c=api.ctx;
    c.save();
    try{
      c.imageSmoothingEnabled=false;
      c.drawImage(api.sprites[id],(i%columns)*w,Math.floor(i/columns)*h,w,h,
        x-ox*scale,y-oy*scale,w*scale,h*scale);
    }finally{c.restore()}
    return true;
  };
}
