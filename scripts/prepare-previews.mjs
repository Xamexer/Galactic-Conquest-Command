// Extract previews from the owner's installed game. No game assets are shipped.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {FACTIONS} from '../src/shared/catalog.js';
const exec=promisify(execFile),root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const game=process.argv[2],tool=process.argv[3];if(!game||!tool)throw Error('Usage: node scripts/prepare-previews.mjs <GameData> <swbf-unmunge.exe>');
const work=path.join(root,'.local/preview-extraction');await fs.mkdir(work,{recursive:true});
for(const faction of Object.values(FACTIONS)){
  const side=faction.code,name=side+'shell',copy=path.join(work,name+'.lvl');
  await fs.copyFile(path.join(game,'data/_lvl_pc/SIDE',name+'.lvl'),copy);
  await exec(tool,['-file',copy,'-imgfmt','png','-modelfmt','glTF','-modeldiscard','lod_collision'],{windowsHide:true,timeout:180000,maxBuffer:8*1024*1024});
  await exec(tool,['-file',copy,'-modelfmt','msh','-modeldiscard','lod_collision'],{windowsHide:true,timeout:180000,maxBuffer:8*1024*1024});
  const source=path.join(work,name),target=path.join(root,'assets/units',side);await fs.mkdir(target,{recursive:true});
  for(const model of new Set(faction.models)){
    const file=path.join(source,'models',model+'.glb');
    const bytes=await fs.readFile(file),json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
    for(const image of json.images||[]){if(!image.uri||image.uri.startsWith('data:'))continue;const base=path.basename(image.uri);if(base!==image.uri.replace(/^\.\//,''))throw Error('Unexpected image path');const modelTexture=path.join(source,'models',base),texture=await fs.stat(modelTexture).catch(()=>null)?modelTexture:path.join(source,'textures',base);await fs.copyFile(texture,path.join(target,base));image.uri='./'+base;}
    const data=Buffer.from(JSON.stringify(json)),body=Buffer.concat([data,Buffer.alloc((4-data.length%4)%4,32)]),header=Buffer.from(bytes.subarray(0,20)),rest=bytes.subarray(20+bytes.readUInt32LE(12));header.writeUInt32LE(20+body.length+rest.length,8);header.writeUInt32LE(body.length,12);await fs.writeFile(path.join(target,model+'.glb'),Buffer.concat([header,body,rest]));
  }
  console.log('Prepared '+side+' unit previews');
}
await exec(process.execPath,[path.join(root,'scripts/rig-unit-previews.mjs'),tool],{cwd:root,windowsHide:true,timeout:180000,maxBuffer:8*1024*1024});
