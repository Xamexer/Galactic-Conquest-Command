// Official Harrisonfog November 2026 update: verify, inspect and stage first.
// No installer is executed. Original GameData is only read by the plan command.
import fs from 'node:fs/promises';
import {createReadStream,createWriteStream} from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {pipeline} from 'node:stream/promises';
const exec=promisify(execFile);
const root=fileURLToPath(new URL('../',import.meta.url));
const downloads=path.join(root,'.local','downloads');
export const RELEASE={
  title:'Battlefront 2 Remaster Installer (NOV 2026)',updated:'2026-11-24',
  filename:'BF2_Remaster_Installer_November_Update.zip',bytes:3693715336,
  md5:'32b8e2cd7a8a3afc78ea568996ba8c63',
  source:'https://www.moddb.com/mods/hd-graphics-mod/downloads/battlefront-2-remaster-installer-10',
  download:'https://www.moddb.com/downloads/start/193716'
};
export const RELEASES={
  remaster:RELEASE,
  umbara:{title:'Umbara Capital City by Harrisonfog',updated:'2026-04-28',filename:'HF5_rev3_place_in_addon_folder.1.zip',bytes:69371740,md5:'d80e8a8150a4f4f9d81bf908ee73a7fb',source:'https://www.moddb.com/mods/realistic-maps-by-harrisonfog-rezzed/downloads/custom-map-umbara-capital-city-by-harrisonfog',download:'https://www.moddb.com/downloads/start/308599'},
  heroes:{title:'Heroes Of The Galaxy II v2.3.5',updated:'2026-09-14',filename:'Heroes_Of_The_Galaxy_II.Sep26.2.rar',bytes:966222120,md5:'3fbfe9c4e9beecf7de2d641c31c8141c',source:'https://www.moddb.com/mods/heroes-of-the-galaxy/downloads/heroes-of-the-galaxy-ii',download:'https://www.moddb.com/downloads/start/298685'}
};
const within=(base,p)=>{const relative=path.relative(path.resolve(base),path.resolve(p));return relative===''||!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative);};
const writeJson=async(file,value)=>{await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,JSON.stringify(value,null,2)+'\n');};
async function hashFile(file,algorithm){const hash=crypto.createHash(algorithm);for await(const chunk of createReadStream(file))hash.update(chunk);return hash.digest('hex');}
export function safeArchiveEntries(list){
  const entries=list.split(/\r?\n/).filter(Boolean);
  if(!entries.length)throw Error('Archiv enthält keine lesbare Dateiliste.');
  for(const entry of entries){const normalized=entry.replaceAll('\\','/');if(normalized.startsWith('/')||/^[a-z]:/i.test(normalized)||normalized.split('/').includes('..')||normalized.includes('\0'))throw Error('Unsicherer Archivpfad: '+entry);}
  return entries;
}
export async function verifyArchive(file,release=RELEASE){
  const stat=await fs.stat(file);if(!stat.isFile()||stat.size!==release.bytes)throw Error(`Falsche/unvollständige Datei: erwartet ${release.bytes} Bytes, vorhanden ${stat.size}. Keine Installation.`);
  const md5=await hashFile(file,'md5');if(md5!==release.md5)throw Error('MD5 stimmt nicht mit der offiziellen Veröffentlichung überein. Keine Installation.');
  return {release,file:path.resolve(file),bytes:stat.size,md5,sha256:await hashFile(file,'sha256'),verifiedAt:new Date().toISOString()};
}
async function find7zip(){
  for(const candidate of [process.env.GC_7ZIP,'C:/Program Files/7-Zip/7z.exe','C:/Program Files/NVIDIA Corporation/NVIDIA app/7z.exe'].filter(Boolean)){
    if(await fs.access(candidate).then(()=>true,()=>false))return candidate;
  }
  try{const {stdout}=await exec('where.exe',['7z.exe'],{windowsHide:true,timeout:10000});return stdout.split(/\r?\n/).find(Boolean);}catch{return null;}
}
export function sevenZipEntries(list){
  const records=list.trim().split(/\r?\n\r?\n/).filter(Boolean).map(block=>Object.fromEntries(block.split(/\r?\n/).filter(line=>line.includes(' = ')).map(line=>{const index=line.indexOf(' = ');return [line.slice(0,index),line.slice(index+3)];})));
  for(const record of records){
    if(record['Symbolic Link']||record['Hard Link']||record.Encrypted==='+')throw Error('Archiv enthält Links oder verschlüsselte Einträge. Keine Extraktion.');
    if(!record.Path)throw Error('Unvollständige 7-Zip-Dateiliste.');
  }
  safeArchiveEntries(records.map(record=>record.Path).join('\n'));
  return records;
}
async function listArchive(file){
  const sevenZip=await find7zip();
  if(sevenZip){
    const {stdout}=await exec(sevenZip,['l','-slt','-ba',path.resolve(file)],{windowsHide:true,maxBuffer:16*1024*1024,timeout:30000});
    const records=sevenZipEntries(stdout);return {entries:records.map(record=>record.Path),records,sevenZip};
  }
  const {stdout}=await exec('tar.exe',['-tf',path.resolve(file)],{windowsHide:true,maxBuffer:16*1024*1024,timeout:30000});
  const entries=safeArchiveEntries(stdout);
  const {stdout:details}=await exec('tar.exe',['-tvf',path.resolve(file)],{windowsHide:true,maxBuffer:16*1024*1024,timeout:30000});
  if(details.split(/\r?\n/).filter(Boolean).some(line=>!/^[-d]/.test(line)))throw Error('Archiv enthält Verknüpfungen oder besondere Dateitypen. Keine Extraktion.');
  return {entries,records:[],sevenZip:null};
}
async function extractArchive(file,destination,listing){
  if(!within(downloads,destination))throw Error('Extraktionsziel liegt außerhalb des Projekt-Stagingordners.');
  await fs.mkdir(destination,{recursive:true});
  if(!within(downloads,await fs.realpath(destination)))throw Error('Aufgelöstes Extraktionsziel liegt außerhalb des Projekt-Stagingordners.');
  const executable=listing.sevenZip||'tar.exe';
  const args=listing.sevenZip?['x',path.resolve(file),'-o'+path.resolve(destination),'-aoa','-bsp0','-bso0']:['-xf',path.resolve(file),'-C',destination];
  await exec(executable,args,{windowsHide:true,maxBuffer:1024*1024,timeout:600000});
}
async function appendedArchives(file,stage){
  const source=await fs.realpath(file);if(!within(downloads,source)||!within(downloads,stage))throw Error('Embedded-Archiv liegt außerhalb des Stagingordners.');
  const stat=await fs.stat(source),handle=await fs.open(source,'r'),result=[];
  const magic=Buffer.from([0x37,0x7a,0xbc,0xaf,0x27,0x1c]);
  try{
    let offset=0,index=0;
    while(offset+32<=stat.size&&index<8){
      const header=Buffer.alloc(32);await handle.read(header,0,32,offset);
      let bytes,extension;
      if(header.subarray(0,6).equals(magic)){bytes=Number(32n+header.readBigUInt64LE(12)+header.readBigUInt64LE(20));extension='7z';}
      else if(offset>0&&header.subarray(0,4).equals(Buffer.from([0x50,0x4b,0x03,0x04]))){bytes=stat.size-offset;extension='zip';}
      else break;
      if(!Number.isSafeInteger(bytes)||bytes<32||offset+bytes>stat.size)throw Error('Ungültige Größe eines angehängten Archivs.');
      if(offset>0){
        const destination=path.join(stage,'embedded',path.basename(source)+'.segment'+index+'.'+extension);
        await fs.mkdir(path.dirname(destination),{recursive:true});
        await pipeline(createReadStream(source,{start:offset,end:offset+bytes-1}),createWriteStream(destination));
        result.push({file:destination,source,offset,bytes,extension});
      }
      offset+=bytes;index++;
    }
  }finally{await handle.close();}
  return result;
}
export async function inspectAppendedPayloads(outer){
  const source=await fs.realpath(outer);if(!within(downloads,source))throw Error('Workspace-Stagingordner erforderlich.');
  const stage=path.dirname(source),result=[];
  for(const entry of (await fs.readdir(source)).filter(entry=>/\.bin$/i.test(entry)).sort()){
    for(const embedded of await appendedArchives(path.join(source,entry),stage)){
      const listing=await listArchive(embedded.file);
      const shader=listing.entries.some(name=>/^data[\\/]shaderpatch[\\/]/i.test(name));
      const destination=shader?path.join(stage,'OptionalShaderPatch'):path.join(stage,'InstallerResources',path.basename(embedded.file));
      await extractArchive(embedded.file,destination,listing);
      result.push({...embedded,destination,optionalShaderPatch:shader,entries:listing.entries});
    }
  }
  const report={installerExecuted:false,originalModified:false,archives:result};
  await writeJson(path.join(stage,'appended-payloads.json'),report);return report;
}
export async function inspectPayloads(outer){
  const source=await fs.realpath(outer);
  if(!within(downloads,source))throw Error('Ein bereits im Projektordner entpacktes Archiv ist erforderlich.');
  const entries=await fs.readdir(source);
  const bins=entries.filter(entry=>/\.bin$/i.test(entry)).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
  const candidates=bins.length?bins:entries.filter(entry=>/\.exe$/i.test(entry));
  const payload=path.join(path.dirname(source),'GameData');
  const archives=[];
  for(const candidate of candidates){
    const archive=path.join(source,candidate),listing=await listArchive(archive);
    archives.push({archive,listing});
  }
  if(!archives.length)throw Error('Kein lesbarer Installer-Payload gefunden.');
  // All file paths are validated before extraction. Official parts overlay in order.
  const owners=new Map(),overlays=[];
  for(const {archive,listing} of archives){
    for(const record of listing.records.filter(record=>!record.Attributes?.includes('D'))){
      const key=record.Path.replaceAll('\\','/').toLowerCase();if(owners.has(key))overlays.push({relative:record.Path,previous:owners.get(key),next:path.basename(archive)});owners.set(key,path.basename(archive));
    }
  }
  for(const {archive,listing} of archives)await extractArchive(archive,payload,listing);
  const appended=await inspectAppendedPayloads(source);
  const result={outer:source,payload,installerExecuted:false,archives:archives.map(({archive,listing})=>({file:archive,entries:listing.entries,records:listing.records})),overlays,appended};
  await writeJson(path.join(path.dirname(source),'payload.json'),result);return result;
}
export async function stageArchive(file,release=RELEASE){
  const verification=await verifyArchive(file,release);
  const listing=await listArchive(file),entries=listing.entries;
  const name=Object.entries(RELEASES).find(([,value])=>value===release)?.[0]||'modpack';
  const stage=path.join(downloads,name+'-stage-'+Date.now());
  if(!within(downloads,stage))throw Error('Stagingpfad liegt außerhalb des Projektordners.');
  await fs.mkdir(stage,{recursive:false});await writeJson(path.join(stage,'verification.json'),{...verification,entries});
  const outer=path.join(stage,'outer');await fs.mkdir(outer);
  await extractArchive(file,outer,listing);
  const installers=[];for(const entry of entries.filter(e=>/\.exe$/i.test(e))){const executable=path.resolve(outer,entry);if(within(outer,executable))installers.push(executable);}
  const result={stage,outer,verification,installers,installerExecuted:false};
  if(release===RELEASES.umbara){
    const addon=path.join(outer,'HF5');await fs.access(path.join(addon,'data','_lvl_pc','mission.lvl'));
    result.payload=path.join(stage,'GameData');await fs.mkdir(path.join(result.payload,'addon'),{recursive:true});
    await fs.cp(addon,path.join(result.payload,'addon','HF5'),{recursive:true});
  }
  if(installers.length){
    try{Object.assign(result,await inspectPayloads(outer));}
    catch(error){result.inspectionNote='Der Installer wurde nicht ausgeführt. Sein Payload konnte nicht vollständig extrahiert werden: '+error.message;}
  }
  await writeJson(path.join(stage,'stage.json'),result);return result;
}
const preserved=relative=>/^(?:SaveGames(?:_v1_3)?|_backup)(?:\/|$)/i.test(relative)||/^(?:steam_api\.dll|steam_appid\.txt|BattlefrontII\.exe)$/i.test(relative);
async function filesBelow(base,relative=''){
  const result=[];
  for(const entry of await fs.readdir(path.join(base,relative),{withFileTypes:true})){
    const next=path.join(relative,entry.name),full=path.resolve(base,next);
    if(!within(base,full)||entry.isSymbolicLink())throw Error('Verknüpfung oder Pfad außerhalb des Payloads: '+next);
    if(entry.isDirectory())result.push(...await filesBelow(base,next));else if(entry.isFile())result.push(next);
  }
  return result;
}
export async function planUpdate(payload,gameData,release=RELEASE){
  const source=await fs.realpath(payload),target=await fs.realpath(gameData);
  if(!within(downloads,source))throw Error('Ein zuerst im Projektordner entpacktes Payload ist erforderlich.');
  await fs.access(path.join(target,'BattlefrontII.exe'));
  const files=[],skipped=[];
  for(const relative of await filesBelow(source)){
    const portable=relative.replaceAll(path.sep,'/');if(preserved(portable)){skipped.push(portable);continue;}
    const sourcePath=path.join(source,relative),destination=path.join(target,relative),stat=await fs.stat(sourcePath);
    const old=await fs.stat(destination).catch(error=>{if(error.code==='ENOENT')return null;throw error;});
    if(old&&!old.isFile())throw Error('Ziel ist keine reguläre Datei: '+portable);
    const sha256=await hashFile(sourcePath,'sha256'),previousSha256=old?await hashFile(destination,'sha256'):null;
    files.push({relative:portable,bytes:stat.size,sha256,action:!old?'add':sha256===previousSha256?'unchanged':'replace',previousBytes:old?.size??null,previousSha256});
  }
  if(!files.some(f=>/^data\/_lvl_pc\//i.test(f.relative))&&!(release===RELEASES.umbara&&files.some(f=>/^addon\/HF5\/data\/_lvl_pc\//i.test(f.relative))))throw Error('Payload muss der extrahierte GameData-Inhalt sein (mit data/_lvl_pc beziehungsweise dem bekannten HF5-Add-on), kein beliebiger Installerordner.');
  const scriptFiles=files.filter(f=>/^data\/_lvl_pc\/user_script_\d+\.lvl$/i.test(f.relative)).map(f=>f.relative);
  const backupDirectory=path.join(root,'.local','backups','remaster-nov2026-'+Date.now());
  const backup={directory:backupDirectory,files:files.filter(f=>f.action==='replace').map(f=>({relative:f.relative,bytes:f.previousBytes,sha256:f.previousSha256})),createdFiles:files.filter(f=>f.action==='add').map(f=>f.relative),saveGamesExcluded:true,steamFilesExcluded:true,gameExecutableExcluded:true};
  const plan={release,source,target,createdAt:new Date().toISOString(),files,skipped,scriptFiles,requiresScriptSlotReview:scriptFiles.length>0,originalModified:false,requiresBackupBeforeApply:true,backup};
  const planFile=path.join(downloads,'remaster-nov2026-plan-'+Date.now()+'.json');await writeJson(planFile,plan);return {planFile,replace:files.filter(f=>f.action==='replace').length,add:files.filter(f=>f.action==='add').length,unchanged:files.filter(f=>f.action==='unchanged').length,bytes:files.reduce((sum,f)=>sum+f.bytes,0),backupDirectory,backupBytes:backup.files.reduce((sum,f)=>sum+f.bytes,0),skipped,originalModified:false};
}
async function main(){
  const raw=process.argv.slice(2),releaseName=raw.find(x=>x.startsWith('--release='))?.slice(10)||'remaster',release=RELEASES[releaseName];
  if(!release)throw Error('Unbekanntes Release. Erlaubt: remaster, umbara, heroes.');
  const [command,...args]=raw.filter(x=>!x.startsWith('--release='));
  if(command==='check'&&args[0])console.log(JSON.stringify(await verifyArchive(path.resolve(args[0]),release),null,2));
  else if(command==='stage'&&args[0])console.log(JSON.stringify(await stageArchive(path.resolve(args[0]),release),null,2));
  else if(command==='inspect'&&args[0])console.log(JSON.stringify(await inspectPayloads(path.resolve(args[0])),null,2));
  else if(command==='appended'&&args[0])console.log(JSON.stringify(await inspectAppendedPayloads(path.resolve(args[0])),null,2));
  else if(command==='plan'&&args.length===2)console.log(JSON.stringify(await planUpdate(path.resolve(args[0]),path.resolve(args[1]),release),null,2));
  else {console.log(JSON.stringify(release,null,2));console.log('\nUsage:\n  node scripts/update-modpack.mjs check <download.zip>\n  node scripts/update-modpack.mjs stage <download.zip>\n  node scripts/update-modpack.mjs inspect <staged-outer-folder>\n  node scripts/update-modpack.mjs appended <staged-outer-folder>\n  node scripts/update-modpack.mjs plan <staged-GameData> <installed-GameData>\nOptional: --release=remaster|umbara|heroes\n\nNo command runs an installer or overwrites the existing game.');}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(error=>{console.error(error.message);process.exitCode=1;});
