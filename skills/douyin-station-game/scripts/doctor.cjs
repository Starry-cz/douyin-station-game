#!/usr/bin/env node
// 检查本地构建与测试工具。只从指定目录、当前项目、技能目录或当前 Node 运行时查找依赖，不安装依赖。
const {createRequire}=require('node:module');
const {dirname,resolve}=require('node:path');
const {existsSync}=require('node:fs');
const {spawnSync}=require('node:child_process');

function browserFor(engine){
 if(!['chromium','webkit'].includes(engine))throw Error('浏览器应为 chromium 或 webkit');
 const configured=process.env['STATION_PLAYWRIGHT_'+engine.toUpperCase()]||process.env.STATION_PLAYWRIGHT_DIR;
 const candidates=configured?[configured]:[
   resolve('.'), __dirname, dirname(process.execPath)
 ];
 const seen=new Set(),found=[];
 for(const dir of candidates){
   const local=createRequire(resolve(dir,'runner.cjs'));
   let mod;
   try{mod=local.resolve('playwright')}catch{continue}
   if(seen.has(mod))continue;
   seen.add(mod);
   const lib=local('playwright'),version=local('playwright/package.json').version;
   const exe=engine==='chromium'&&process.env.CHROMIUM_EXE;
   const binary=exe||lib[engine].executablePath();
   const match=existsSync(binary);
   const choice={version,mod,binary,match,launch:()=>lib[engine].launch(exe?{executablePath:exe}:{})};
   if(match||exe)return choice;
   found.push(choice);
 }
 // Chromium 有时只安装了 headless shell。交由 Playwright 尝试启动并返回真实诊断。
 if(found.length)return found[0];
 throw Error('未定位 Playwright。请从已有项目运行，或把 STATION_PLAYWRIGHT_'+engine.toUpperCase()+' 指向包含 node_modules 的项目目录。');
}
async function inspect(probe){
 const info={node:process.versions.node,nodeOK:+process.versions.node.split('.')[0]>=18,python:null,browsers:{}};
 for(const command of process.platform==='win32'?[['py','-3'],['python']]:[['python3'],['python']]){
   const r=spawnSync(command[0],[...command.slice(1),'-B','-c','import sys;print(sys.version.split()[0]);sys.exit(sys.version_info<(3,9))'],
     {encoding:'utf8',windowsHide:true,timeout:5000});
   if(r.status===0){info.python={cmd:command.join(' '),version:r.stdout.trim()};break}
 }
 for(const engine of ['chromium','webkit']){
   const out=info.browsers[engine]={launch:'未试跑'};
   try{
     const b=browserFor(engine);
     Object.assign(out,{version:b.version,module:b.mod,executableFound:b.match});
     if(probe){
       const browser=await b.launch();
       try{
         const page=await browser.newPage({offline:true});
         await page.setContent('<canvas width="16" height="16"></canvas>');
         if(!await page.evaluate(()=>!!document.querySelector('canvas').getContext('2d')))throw Error('Canvas 不可用');
         out.launch='通过';out.browserVersion=browser.version();
       }finally{await browser.close()}
     }
   }catch(e){out.launch='不可用';out.message=e.message.split('\n')[0]}
 }
 info.note='只检查本地能力。生图、音频、外部 Skill 和平台连接需另查当前环境，未执行授权。';
 return info;
}
module.exports={browserFor,inspect};
if(require.main===module)inspect(process.argv.includes('--probe')).then(info=>{
 console.log(JSON.stringify(info,null,2));
 if(!info.nodeOK||process.argv.includes('--probe')&&!Object.values(info.browsers).some(x=>x.launch==='通过'))process.exitCode=1;
});
