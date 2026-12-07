import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
// Munged ODF layout/camera diagnosis: https://github.com/lehtlau/SWBF2-reticle-scripts
// This implementation changes only numeric TiltValue bytes inside infantry
// camera sections. Container sizes, offsets, camera positions and FOV stay intact.
const hash=name=>{let h=2166136261;for(const c of name.toLowerCase())h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
const CAMERA=hash('CameraSection'),TILT=hash('TiltValue');
export function cameraTilts(bytes){
 const rows=[];let next=0;
 while((next=bytes.indexOf('entc',next))>=0){
  const at=next++;if(at+8>bytes.length)continue;const size=bytes.readUInt32LE(at+4),end=at+8+size;
  if(size<8||size>1e6||end>bytes.length)continue;
  let offset=at+8,type='';
  while(offset+8<=end){const tag=bytes.toString('ascii',offset,offset+4),n=bytes.readUInt32LE(offset+4);if(!['BASE','TYPE'].includes(tag)||n<1||n>65536||offset+8+n>end)break;if(tag==='TYPE')type=bytes.toString('ascii',offset+8,offset+8+n).split('\0')[0];offset+=8+((n+3)&~3);if(type)break;}
  if(!/_inf_/i.test(type))continue;
  let section='';
  while(offset+12<=end){
   if(bytes.toString('ascii',offset,offset+4)!=='PROP'){offset++;continue;}
   const n=bytes.readUInt32LE(offset+4);if(n<5||n>65536||offset+8+n>end)break;
   const key=bytes.readUInt32LE(offset+8),valueAt=offset+12,value=bytes.toString('ascii',valueAt,offset+8+n).split('\0')[0];
   if(key===CAMERA)section=value;
   else if(key===TILT&&section&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value))rows.push({type,section,value:Number(value),offset:valueAt,length:value.length});
   offset+=8+((n+3)&~3);
  }
  next=end;
 }return rows;
}
export function fixCameraTilts(bytes){const edits=cameraTilts(bytes).filter(r=>r.value!==0),output=edits.length?Buffer.from(bytes):bytes;for(const edit of edits)output.fill(48,edit.offset,edit.offset+edit.length);return {bytes:output,edits};}
export async function fixIngameCameras(file){const fixed=fixCameraTilts(await fs.readFile(file));if(fixed.edits.length)await fs.writeFile(file,fixed.bytes);return fixed.edits.length;}
export function privateAssetDirectories(files){
 const dirs=new Set(['data/_lvl_pc']);for(const f of files){let dir=path.posix.dirname(f.relative.replaceAll('\\','/'));while(dir!=='.'){dirs.add(dir);dir=path.posix.dirname(dir);}}
 return [...dirs].sort((a,b)=>a.split('/').length-b.split('/').length);
}
export async function prepareCameraAssets(root,gameDir,audit){
 const cache=path.join(root,'.local','camera-cache');await fs.mkdir(cache,{recursive:true});const sources=new Set();
 const index=JSON.parse(await fs.readFile(path.join(cache,'index.json'),'utf8').catch(()=>'{}'));
 for(const mission of audit?.missions||[])if(!mission.errors?.length&&!mission.missingFiles?.length)for(const load of mission.loads||[])if(load.exists&&/(?:^|[\\/])SIDE[\\/].+[.]lvl$/i.test(load.file))sources.add(load.file.replaceAll('\\','/'));
 const files=[];
 for(const relative of sources){
  if(!/^(?:data|addon)\/[\w .\-/]+[.]lvl$/i.test(relative)||relative.split('/').includes('..'))throw Error('Ungültiger Kamera-Quellpfad.');
  const source=path.resolve(gameDir,relative);if(!source.startsWith(path.resolve(gameDir)+path.sep))throw Error('Kameraquelle außerhalb der Installation.');
  const stat=await fs.stat(source),stamp=stat.size+':'+stat.mtimeMs,previous=index[source];
  if(previous?.stamp===stamp&&(!previous.file||await fs.stat(previous.file.source).catch(()=>null))){if(previous.file)files.push(previous.file);continue;}
  const bytes=await fs.readFile(source),sourceSha=crypto.createHash('sha256').update(bytes).digest('hex'),fixed=fixCameraTilts(bytes);if(!fixed.edits.length){index[source]={stamp};continue;}
  const cached=path.join(cache,sourceSha+'-tilt0-v1.lvl');
  if(!await fs.stat(cached).catch(()=>null)){await fs.writeFile(cached+'.pending',fixed.bytes);await fs.rename(cached+'.pending',cached);}
  const file={source:cached,relative,sourceSha,edits:fixed.edits.length};files.push(file);index[source]={stamp,file};
 }
 const yaml=await fs.readFile(path.join(gameDir,'shader patch.yml'),'utf8').catch(()=>null);
 if(yaml){const source=path.join(cache,'shader-patch-splitscreen.yml');await fs.writeFile(source,yaml.replace(/^(\s*Display Scaling:)\s*.+$/m,'$1 no').replace(/^(\s*DSR-VSR Display Scaling:)\s*.+$/m,'$1 no'));files.push({source,relative:'shader patch.yml',edits:0});}
 await fs.writeFile(path.join(cache,'manifest.json'),JSON.stringify(files,null,2));await fs.writeFile(path.join(cache,'index.json'),JSON.stringify(index));return files;
}
// Nucleus keeps old instance directories. Convert only their verified links to
// private directories; deleting a junction itself never deletes its target.
export async function privatizeAssetDirectories(instance,gameDir,dirs){
 if(!await fs.lstat(instance).catch(()=>null))return;
 const root=path.resolve(instance);if((await fs.lstat(root)).isSymbolicLink())throw Error('Instanzwurzel muss privat sein.');
 for(const relative of dirs){
  const destination=path.resolve(root,relative);if(!destination.startsWith(root+path.sep))throw Error('Assetverzeichnis außerhalb der Instanz.');
  const stat=await fs.lstat(destination).catch(()=>null);if(!stat?.isSymbolicLink())continue;
  const original=path.resolve(gameDir,relative),actual=await fs.realpath(destination),expected=await fs.realpath(original);
  if(actual.toLowerCase()!==expected.toLowerCase())throw Error('Unbekanntes Asset-Linkziel.');
  const entries=await fs.readdir(original,{withFileTypes:true});await fs.unlink(destination);await fs.mkdir(destination);
  for(const entry of entries){const from=path.join(original,entry.name),to=path.join(destination,entry.name);if(entry.isDirectory())await fs.symlink(from,to,'junction');else await fs.link(from,to).catch(()=>fs.copyFile(from,to));}
 }
}
