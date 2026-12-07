// Extract the real TJW class models with the already installed local research tool.
// Original LVLs are read only; swbf-unmunge only receives workspace copies.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile),root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const gameDir=process.argv[2]||'D:/Spiele/SteamLibrary/steamapps/common/Star Wars Battlefront II Classic/GameData';
const tool=path.join(root,'.research/unmunge/swbf-unmunge.exe'),work=path.join(root,'.local/mod-audit');
await fs.mkdir(work,{recursive:true});
function chunk(tag,data){const header=Buffer.alloc(8);header.write(tag,0,4,'ascii');header.writeUInt32LE(data.length,4);return Buffer.concat([header,data,Buffer.alloc((4-data.length%4)%4)]);}
async function resourcesNamed(file,names,tags){
  const handle=await fs.open(file),result=[];
  async function read(position,length){const b=Buffer.alloc(length);await handle.read(b,0,length,position);return b;}
  async function walk(start,end){for(let at=start;at+8<=end;){const h=await read(at,8),tag=h.toString('ascii',0,4),size=h.readUInt32LE(4),next=at+8+size;if(next>end)throw new Error('Invalid LVL range');
    if(tag==='lvl_')await walk(at+16,next);else if(tags.includes(tag)){
      const head=await read(at+8,Math.min(size,512));let name='';
      for(let p=0;p+8<=head.length;){const n=head.readUInt32LE(p+4);if(p+8+n>head.length)break;if(head.toString('ascii',p,p+4)==='NAME'){name=head.subarray(p+8,p+8+n).toString().replace(/\0.*$/s,'').toLowerCase();break;}p+=8+n+(4-n%4)%4;}
      if(names.includes(name)||tag==='skel')result.push(await read(at,8+size+(4-size%4)%4));
    }at=next+(4-size%4)%4;}}
  try{const header=await read(0,8);await walk(8,8+header.readUInt32LE(4));return result;}finally{await handle.close();}
}
const world='addon/TJW/data/_lvl_pc/TJW/TJW.lvl',worldPath=path.join(gameDir,world),codyOnly=path.join(work,'TJW-cody.lvl');
const codyGeometry=await resourcesNamed(worldPath,['cody'],['modl','gmod','skel','coll']);
if(!codyGeometry.length)throw new Error('The actual cody mission model is missing.');
await fs.writeFile(codyOnly,chunk('ucfb',Buffer.concat(codyGeometry)));
await exec(tool,['-file',codyOnly,'-modelfmt','glTF','-modeldiscard','lod_collision'],{windowsHide:true,timeout:30000});
const codyModelDir=path.join(work,'TJW-cody/models'),codyGlb=await fs.readFile(path.join(codyModelDir,'cody.glb'));
const codyJson=JSON.parse(codyGlb.subarray(20,20+codyGlb.readUInt32LE(12)).toString('utf8'));
const needed=[...new Set((codyJson.images||[]).filter(i=>i.uri).map(i=>path.basename(i.uri,path.extname(i.uri)).toLowerCase()))];
const codyTextures=await resourcesNamed(worldPath,needed,['tex_']);
await fs.writeFile(codyOnly,chunk('ucfb',Buffer.concat([...codyGeometry,...codyTextures])));
await exec(tool,['-file',codyOnly,'-imgfmt','png','-modelfmt','glTF','-modeldiscard','lod_collision'],{windowsHide:true,timeout:30000});
for(const entry of [
  {side:'cis',geometry:'cis_inf_droidcommando',target:'cis_inf_commando',source:'addon/TJW/data/_lvl_pc/SIDE/cis.lvl'},
  {side:'rep',geometry:'cody',target:'rep_inf_ep3_commander',source:world,preparedModelDir:codyModelDir}
]){
  const copy=path.join(work,`TJW-${entry.side}.lvl`),source=path.join(gameDir,entry.source);let result={stdout:''};
  if(!entry.preparedModelDir){await fs.copyFile(source,copy);result=await exec(tool,['-file',copy,'-imgfmt','png','-modelfmt','glTF','-modeldiscard','lod_collision'],{windowsHide:true,timeout:30000,maxBuffer:1024*1024});}
  const modelDir=entry.preparedModelDir||path.join(work,`TJW-${entry.side}`,'models'),input=path.join(modelDir,entry.geometry+'.glb'),bytes=await fs.readFile(input);
  if(bytes.toString('ascii',0,4)!=='glTF'||bytes.readUInt32LE(4)!==2)throw new Error('Invalid extracted GLB.');
  const jsonLength=bytes.readUInt32LE(12),model=JSON.parse(bytes.subarray(20,20+jsonLength).toString('utf8'));
  const destination=path.join(root,'assets/units',entry.side);await fs.mkdir(destination,{recursive:true});
  for(const image of model.images||[]){
    if(!image.uri||image.uri.startsWith('data:'))continue;
    const name=path.basename(image.uri);if(name!==image.uri.replace(/^\.\//,''))throw new Error('Unexpected texture path.');
    const unique='mod-tjw-'+name;await fs.copyFile(path.join(modelDir,name),path.join(destination,unique));image.uri='./'+unique;
  }
  model.asset.extras={source:entry.source,geometry:entry.geometry,extractedWith:'PrismaticFlower/swbf-unmunge',note:entry.side==='rep'?'Actual TJWc_con ScriptPostLoad GeometryName override.':'Native class GeometryName.'};
  const json=Buffer.from(JSON.stringify(model)),padding=Buffer.alloc((4-json.length%4)%4,0x20),body=Buffer.concat([json,padding]);
  const header=Buffer.from(bytes.subarray(0,20)),rest=bytes.subarray(20+jsonLength);header.writeUInt32LE(20+body.length+rest.length,8);header.writeUInt32LE(body.length,12);
  const output=path.join(destination,entry.target+'.glb');await fs.writeFile(output,Buffer.concat([header,body,rest]));
  console.log(JSON.stringify({output:path.relative(root,output).replaceAll('\\','/'),geometry:entry.geometry,meshes:model.meshes?.length,textures:model.images?.length,toolWarnings:result.stdout.split('\n').filter(line=>/Error:|Failed to save/.test(line))}));
}

// Mission-specific role models: four actual 212th overrides, TJW's B1 and
// MagnaGuard, and the SBD explicitly loaded from the main side archive.
const roleGroups=[
  {key:'TJW-roles-rep',source:world,folder:'rep',names:['rep_inf_212rifleman','rep_inf_212engineer','rep_inf_212heavy','rep_inf_212jettrooper']},
  {key:'TJW-roles-cis',source:'data/_lvl_pc/SIDE/cis.lvl',folder:'cis',names:['cis_inf_magnaguard']},
  {key:'TJW-roles-b1',source:'addon/TJW/data/_lvl_pc/SIDE/cis.lvl',folder:'cis',names:['cis_inf_bdroid']},
  {key:'TJW-roles-sbd',source:'data/_lvl_pc/SIDE/cis.lvl',folder:'cis',names:['cis_inf_sbdroid']}
];
const exports={};
for(const group of roleGroups){
  const source=path.join(gameDir,group.source),copy=path.join(work,group.key+'.lvl'),modelDir=path.join(work,group.key,'models');
  const geometry=await resourcesNamed(source,group.names,['modl','gmod','skel','coll']);
  await fs.writeFile(copy,chunk('ucfb',Buffer.concat(geometry)));
  await exec(tool,['-file',copy,'-modelfmt','glTF','-modeldiscard','lod_collision'],{windowsHide:true,timeout:30000});
  const textures=new Set();
  for(const name of group.names){const bytes=await fs.readFile(path.join(modelDir,name+'.glb')),model=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());for(const image of model.images||[])if(image.uri)textures.add(path.basename(image.uri,path.extname(image.uri)).toLowerCase());}
  const images=await resourcesNamed(source,[...textures],['tex_']);
  await fs.writeFile(copy,chunk('ucfb',Buffer.concat([...geometry,...images])));
  await exec(tool,['-file',copy,'-imgfmt','png','-modelfmt','glTF','-modeldiscard','lod_collision'],{windowsHide:true,timeout:30000});
  for(const name of group.names){
    const bytes=await fs.readFile(path.join(modelDir,name+'.glb')),length=bytes.readUInt32LE(12),model=JSON.parse(bytes.subarray(20,20+length).toString()),target='tjw_'+name;
    for(const image of model.images||[]){if(!image.uri)continue;const texture=path.basename(image.uri),unique='mod-tjw-role-'+texture;await fs.copyFile(path.join(modelDir,texture),path.join(root,'assets/units',group.folder,unique));image.uri='./'+unique;}
    model.asset.extras={source:group.source,geometry:name,mission:'TJWc_con',extractedWith:'PrismaticFlower/swbf-unmunge'};
    const json=Buffer.from(JSON.stringify(model)),body=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,0x20)]),rest=bytes.subarray(20+length),head=Buffer.from(bytes.subarray(0,20));head.writeUInt32LE(20+body.length+rest.length,8);head.writeUInt32LE(body.length,12);
    await fs.writeFile(path.join(root,'assets/units',group.folder,target+'.glb'),Buffer.concat([head,body,rest]));exports[name]={folder:group.folder,model:target};console.log(JSON.stringify({roleGeometry:name,folder:group.folder,model:target,meshes:model.meshes.length}));
  }
}
const unit=(name,nativeClass,geometry)=>({name,nativeClass,...exports[geometry]});
const previews={TJWc_con:{rep:{
  soldier:unit('212. Angriffsbataillon · Klonkrieger','rep_inf_ep3_rifleman','rep_inf_212rifleman'),
  assault:unit('212. Angriffsbataillon · Panzerabwehr','rep_inf_ep3_rocketeer','rep_inf_212rifleman'),
  sniper:unit('212. Angriffsbataillon · Scharfschütze','rep_inf_ep3_sniper','rep_inf_212rifleman'),
  engineer:unit('212. Angriffsbataillon · Ingenieur','rep_inf_ep3_engineer','rep_inf_212engineer'),
  officer:unit('212. Angriffsbataillon · Offizier','rep_inf_ep3_officer','rep_inf_212heavy'),
  special:unit('212. Angriffsbataillon · Jet-Truppler','rep_inf_ep3_jettrooper','rep_inf_212jettrooper')
},cis:{
  soldier:unit('Superkampfdroide','cis_inf_rifleman','cis_inf_sbdroid'),
  assault:unit('Angriffsdroide','cis_inf_rocketeer','cis_inf_bdroid'),
  sniper:unit('Assassin-Droide','cis_inf_sniper','cis_inf_bdroid'),
  engineer:unit('Ingenieurdroide','cis_inf_engineer','cis_inf_bdroid'),
  officer:unit('Droiden-Marine','cis_inf_marine','cis_inf_bdroid'),
  special:unit('MagnaWächter','cis_inf_magnaguard_ptc','cis_inf_magnaguard')
}}};
await fs.writeFile(path.join(root,'assets/mission-unit-previews.json'),JSON.stringify(previews,null,2)+'\n');
