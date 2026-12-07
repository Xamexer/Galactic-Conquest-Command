// Read-only audit of the installed BF2 mission scripts. Extracted files stay in .local.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile);
const sandbox=String.raw`-- No BF2 process or native game function is run here. Only table arguments are observed.
local era=arg[2] or 'c'
local scriptDirectory=string.gsub(arg[1],'[^/\\]+$','')
local report={teams={},loads={},classes={},heroes={},properties={},errors={}}
local function add(list,value) table.insert(list,value) end
local function noop() return 0 end
local proxy={}
setmetatable(proxy,{__index=function() return function() return proxy end end,__call=function() return proxy end})
local env={pairs=pairs,ipairs=ipairs,type=type,tostring=tostring,tonumber=tonumber,unpack=unpack,pcall=pcall,assert=assert,math=math,string=string,table=table,print=noop}
env._G=env
local loadedModules={}
env.ScriptCB_DoFile=function(name)
  if type(name)=='string' and string.find(name,'^[%w_]+_cmn$') and not loadedModules[name] then
    loadedModules[name]=true
    local common,message=loadfile(scriptDirectory..string.lower(name)..'.luac')
    if common then setfenv(common,env);local ok,error=pcall(common);if not ok then add(report.errors,'common: '..tostring(error)) end else add(report.errors,'common unavailable: '..tostring(message)) end
  end
end
env.ScriptCB_GetPlatform=function() return 'PC' end
env.ScriptCB_GetEra=function() return era end
env.ScriptCB_IsFileExist=function() return true end
env.ReadDataFile=function(...) add(report.loads,arg) end
env.SetupTeams=function(teams) for faction,team in pairs(teams) do team.faction=faction;add(report.teams,team) end end
env.SetTeamName=function(team,name) end
env.AddUnitClass=function(team,class,minimum,maximum) add(report.classes,{team=team,class=class,minimum=minimum,maximum=maximum}) end
env.SetHeroClass=function(team,class) add(report.heroes,{team=team,class=class}) end
env.SetClassProperty=function(class,property,value) add(report.properties,{class=class,property=property,value=value}) end
env.ScriptCB_GetTeamCount=function() return 2 end
env.ScriptCB_GetMissionSetup=function() return {} end
setmetatable(env,{__index=function(t,key)
  if string.find(key,'^Objective') or string.find(key,'^Linked') or key=='AIHeroSupport' or key=='CommandPost' or key=='MultiObjectiveContainer' then return proxy end
  if string.find(key,'^ScriptCB_Is') or string.find(key,'^Is') then return function() return false end end
  return noop
end})
local script,error=loadfile(arg[1])
if not script then add(report.errors,error) else
  setfenv(script,env)
  local ok,message=pcall(script);if not ok then add(report.errors,'load: '..tostring(message)) end
  local init=rawget(env,'ScriptInit');if init then ok,message=pcall(init);if not ok then add(report.errors,'init: '..tostring(message)) end else add(report.errors,'ScriptInit fehlt') end
  local post=rawget(env,'ScriptPostLoad');if post then ok,message=pcall(post);if not ok then add(report.errors,'post: '..tostring(message)) end end
end
local function quote(s) return '"'..string.gsub(s,'[%z\1-\31\\"]',function(c) if c=='\\' then return '\\\\' elseif c=='"' then return '\\"' else return string.format('\\u%04x',string.byte(c)) end end)..'"' end
local function json(v)
  if type(v)=='string' then return quote(v) elseif type(v)=='number' or type(v)=='boolean' then return tostring(v) elseif type(v)~='table' then return 'null' end
  local count=0;local array=true;for k,value in pairs(v) do count=count+1;if type(k)~='number' then array=false end end
  local result={}
  if array then for i=1,count do add(result,json(v[i])) end;return '['..table.concat(result,',')..']' end
  for k,value in pairs(v) do if k~='n' then add(result,quote(tostring(k))..':'..json(value)) end end
  return '{'..table.concat(result,',')..'}'
end
print(json(report))`;
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const gameDir=process.argv[2]||'D:/Spiele/SteamLibrary/steamapps/common/Star Wars Battlefront II Classic/GameData';
const outDir=path.join(root,'.local/mod-audit');
function chunks(bytes){const out=[];for(let p=0;p+8<=bytes.length;){const size=bytes.readUInt32LE(p+4),end=p+8+size;if(end>bytes.length)break;out.push({tag:bytes.toString('ascii',p,p+4),data:bytes.subarray(p+8,end)});p=end+(4-size%4)%4;}return out;}
const cstring=b=>b.toString('utf8').replace(/\0.*$/s,'');
function resources(bytes){return chunks(bytes).flatMap(chunk=>chunk.tag==='lvl_'?resources(chunk.data.subarray(8)):[chunk]);}
function hash(value){let n=2166136261;for(const c of value.toLowerCase())n=Math.imul(n^c.charCodeAt(0),16777619)>>>0;return n;}
async function localization(base){
  const file=await fs.readFile(path.join(base,'data/_LVL_PC/core.lvl')).catch(()=>null);if(!file)return new Map();
  const english=chunks(chunks(file)[0].data).filter(c=>c.tag==='Locl').map(c=>Object.fromEntries(chunks(c.data).map(p=>[p.tag,p.data]))).find(p=>cstring(p.NAME)==='english');
  const result=new Map(),body=english?.BODY;if(!body)return result;
  for(let p=0;p+6<=body.length;){const size=body.readUInt16LE(p+4);if(size<6||p+size>body.length)break;result.set(body.readUInt32LE(p),body.subarray(p+6,p+size).toString('utf16le').replace(/\0.*$/s,''));p+=size;}return result;
}
// Stream over large side archives without loading their gigabytes of textures.
async function sideInventory(relative){
  const handle=await fs.open(path.join(gameDir,relative)),classes=[],models=[];
  async function read(position,length){const data=Buffer.alloc(length);await handle.read(data,0,length,position);return data;}
  async function walk(start,end){for(let p=start;p+8<=end;){const head=await read(p,8),tag=head.toString('ascii',0,4),size=head.readUInt32LE(4),next=p+8+size;if(next>end)throw new Error('Invalid side block.');
    if(tag==='lvl_')await walk(p+16,next);
    else if(tag==='entc'){
      const parts=chunks(await read(p+8,size)),type=parts.find(c=>c.tag==='TYPE'),base=parts.find(c=>c.tag==='BASE');
      if(type){const name=cstring(type.data);if(/_inf_|_hero_|jed_/.test(name))classes.push({nativeClass:name,base:base&&cstring(base.data),geometry:parts.filter(c=>c.tag==='PROP'&&c.data.readUInt32LE(0)===hash('GeometryName')).map(c=>cstring(c.data.subarray(4)))[0]||null});}
    }else if(tag==='modl'){
      const head=await read(p+8,Math.min(size,256)),name=chunks(head).find(c=>c.tag==='NAME');if(name)models.push(cstring(name.data));
    }
    p=next+(4-size%4)%4;
  }}
  try{const header=await read(0,8);if(header.toString('ascii',0,4)!=='ucfb')throw new Error('Not a side archive.');await walk(8,8+header.readUInt32LE(4));return {file:relative,objectDefinitionCount:classes.length,classes:[...new Map(classes.filter(c=>/^(rep|cis|all|imp)_inf_/.test(c.nativeClass)&&c.geometry&&c.base!=='cloth').map(c=>[c.nativeClass,c])).values()],heroes:[...new Map(classes.filter(c=>/_hero_/.test(c.nativeClass)&&c.geometry).map(c=>[c.nativeClass,c])).values()],models:[...new Set(models)]};}finally{await handle.close();}
}
const inventory=[];
const localized=new Map();
const entries=await fs.readdir(path.join(gameDir,'addon'),{withFileTypes:true});
entries.push({name:'base',isDirectory:()=>true});
for(const entry of entries){
  if(!entry.isDirectory())continue;
  const pack=entry.name,base=pack==='base'?gameDir:path.join(gameDir,'addon',pack),missions=[];
  localized.set(pack,await localization(base));
  const addme=await fs.readFile(path.join(base,'addme.script')).catch(()=>Buffer.alloc(0));
  const advertised=[...new Set(addme.toString('latin1').match(/[A-Za-z0-9]+[cg]_(?:con|ass|ctf|1flag|hunt|eli)\b/g)||[])];
  const missionFile=path.join(base,'data/_LVL_PC/mission.lvl');
  const bytes=await fs.readFile(missionFile).catch(()=>null);
  if(bytes){for(const chunk of resources(chunks(bytes)[0].data))if(chunk.tag==='scr_'){
    const parts=Object.fromEntries(chunks(chunk.data).map(x=>[x.tag,x.data]));if(!parts.NAME||!parts.BODY)continue;
    const name=cstring(parts.NAME),file=path.join(outDir,'scripts',pack,name+'.luac');await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,parts.BODY);
    missions.push({name,file:path.relative(root,file).replaceAll('\\','/')});
  }}
  inventory.push({id:pack,advertised,scripts:missions});
}
await fs.mkdir(outDir,{recursive:true});await fs.writeFile(path.join(outDir,'inventory.json'),JSON.stringify(inventory,null,2)+'\n');
const sandboxFile=path.join(outDir,'trace.lua');await fs.writeFile(sandboxFile,sandbox);
const audits=[];
for(const pack of inventory)for(const script of pack.scripts.filter(s=>/[cg]_(con|ass|siege|hunt|eli|ctf|1flag|xl)$/.test(s.name))){
  let report;
  try{const {stdout}=await exec(path.join(root,'tools/lua50/lua50.exe'),[sandboxFile,path.join(root,script.file),script.name.match(/([cg])_/)[1]],{windowsHide:true,timeout:2000,maxBuffer:1024*1024});report=JSON.parse(stdout.trim());}catch(error){report={errors:[error.message]};}
  for(const load of report.loads||[]){
    const file=load[1].split(';')[0].replaceAll('\\',path.sep),addonFile=file.startsWith('dc:');
    load.resolved=path.relative(gameDir,path.resolve(addonFile?path.join(gameDir,'addon',pack.id,'data/_lvl_pc'):path.join(gameDir,'data/_lvl_pc'),addonFile?file.slice(3):file)).replaceAll('\\','/');
    load.exists=!!await fs.access(path.join(gameDir,load.resolved)).then(()=>true,()=>false);
  }
  audits.push({pack:pack.id,mission:script.name,source:`${pack.id==='base'?'':`addon/${pack.id}/`}data/_lvl_pc/mission.lvl#${script.name}`,script:script.file,...report});
}
await fs.writeFile(path.join(outDir,'traces.json'),JSON.stringify(audits,null,2)+'\n');
const canonical=(pack,name)=>inventory.find(p=>p.id===pack)?.advertised.find(id=>id.toLowerCase()===name)||name;
const label=(pack,code)=>localized.get(pack)?.get(hash('mapname.name.'+code))||code;
const unlockCandidates=[
  {id:'cody',nativeClass:'rep_inf_ep3_commander',factionCode:'rep',missions:['TJWc_con'],costSuggestion:2200,label:'Commander Cody',model:'rep_inf_ep3_commander',preview:'assets/units/rep/rep_inf_ep3_commander.glb',previewSource:'addon/TJW/data/_lvl_pc/TJW/TJW.lvl#cody',geometryEvidence:{classDefault:'rep_inf_ep3_Commander_Cody',missionOverride:'cody',property:'GeometryName',previewNote:'Echtes cody-Modell aus dem TJW-Weltpaket, entsprechend dem Missions-Override.'},source:'addon/TJW/data/_lvl_pc/mission.lvl#tjwc_con',sideSource:'addon/TJW/data/_lvl_pc/SIDE/rep.lvl#rep_inf_ep3_commander',weapons:['rep_weap_dc15_carbine','rep_weap_inf_commando_pistol','rep_weap_inf_strikedroid','rep_weap_inf_buff_defense'],minimum:0,maximum:1,detail:'Zusätzlicher Kommandant mit eigener Ausrüstung und Jetpack; höchstens ein Exemplar gleichzeitig.'},
  {id:'bx-commando',nativeClass:'cis_inf_commando',factionCode:'cis',missions:['TJWc_con'],costSuggestion:2200,label:'BX-Droidenkommando',model:'cis_inf_commando',preview:'assets/units/cis/cis_inf_commando.glb',geometryEvidence:{classDefault:'cis_inf_droidcommando',property:'GeometryName'},source:'addon/TJW/data/_lvl_pc/mission.lvl#tjwc_con',sideSource:'addon/TJW/data/_lvl_pc/SIDE/cis.lvl#cis_inf_commando',weapons:['cis_weap_inf_commando_rifle','cis_weap_bx_sword','cis_weap_inf_mortar_launcher'],minimum:1,maximum:4,detail:'Zusätzliche Kommandodroidenklasse mit Gewehr, Vibroschwert und Mörser.'}
];
const roleIds=['soldier','assault','sniper','engineer','officer','special','pilot','marine'];
const missionAudit=audits.map(a=>({pack:a.pack,mission:canonical(a.pack,a.mission),label:label(a.pack,a.mission.replace(/[cg]_.*/,'')),advertised:a.pack==='base'||inventory.find(p=>p.id===a.pack).advertised.some(m=>m.toLowerCase()===a.mission),source:a.source,kind:a.mission.split('_').at(-1),era:a.mission.match(/([cg])_/)[1],teams:(a.teams||[]).map(t=>({faction:t.faction,team:t.team,classes:roleIds.filter(role=>t[role]).map(role=>({role,nativeClass:t[role][0],minimum:t[role][1],maximum:t[role][2]}))})),extraClasses:(a.classes||[]).filter(c=>c.team<=2),ambientClasses:(a.classes||[]).filter(c=>c.team>2),heroes:a.heroes||[],geometryChanges:(a.properties||[]).filter(p=>p.property==='GeometryName'),missingFiles:[...new Set((a.loads||[]).filter(l=>!l.exists).map(l=>l.resolved))],loads:(a.loads||[]).map(l=>({requested:l[1],file:l.resolved,exists:l.exists,resources:Object.keys(l).filter(k=>/^\d+$/.test(k)&&Number(k)>1).map(k=>l[k])})),errors:a.errors||[],hardwareTested:false}));
const packs=inventory.filter(p=>p.id!=='base').map(p=>({id:p.id,label:label(p.id,p.id),description:localized.get(p.id)?.get(hash('mapname.description.'+p.id))||'',advertisedMissions:p.advertised,scriptCount:p.scripts.length,advertisedWithoutSameNameScript:p.advertised.filter(m=>!p.scripts.some(s=>s.name===m.toLowerCase()))}));
const sideArchives=[];
for(const file of ['data/_lvl_pc/SIDE/rep.lvl','data/_lvl_pc/SIDE/cis.lvl','data/_lvl_pc/SIDE/all.lvl','data/_lvl_pc/SIDE/imp.lvl','addon/TJW/data/_lvl_pc/SIDE/rep.lvl','addon/TJW/data/_lvl_pc/SIDE/cis.lvl'])sideArchives.push(await sideInventory(file));
const skinDir='data/_lvl_pc/SIDE/Skinchanger',skinFiles=await fs.readdir(path.join(gameDir,skinDir)).catch(()=>[]),skinSettings=[];
const skinModelArchives=[];for(const file of ['clones-mdl.lvl','CW.lvl'])if(skinFiles.includes(file))skinModelArchives.push(await sideInventory(skinDir+'/'+file));
for(const file of skinFiles.filter(name=>name.endsWith('.txt'))){const text=await fs.readFile(path.join(gameDir,skinDir,file),'utf8');skinSettings.push({id:file.replace(/-Disable\.txt$|\.txt$/,''),file:skinDir+'/'+file,disabledMarker:file.endsWith('-Disable.txt'),statusComment:text.trim().slice(0,160)});}
const skinchanger={directory:skinDir,fileCount:skinFiles.length,presetMarkers:skinSettings.filter(s=>s.disabledMarker),automaticLegions:skinSettings.filter(s=>s.id.startsWith('Auto-Legions-')),otherSettings:skinSettings.filter(s=>!s.disabledMarker&&!s.id.startsWith('Auto-Legions-')),modelArchives:skinModelArchives,note:'Optische Varianten und automatische Legionswahl. Keine separaten Klassenfreischaltungen. Die Dateien wurden nicht verändert.'};
const tjwWorldModels=(await sideInventory('addon/TJW/data/_lvl_pc/TJW/TJW.lvl')).models;
unlockCandidates[0].geometryEvidence.overrideFoundInExaminedArchives=[...sideArchives.flatMap(s=>s.models),...skinModelArchives.flatMap(s=>s.models),...tjwWorldModels].some(name=>name.toLowerCase()==='cody');
const audit={version:1,examined:'2026-11-25',method:'Tatsächliche installierte mission.lvl-Bytecodes in Lua 5.0: ScriptInit/ScriptPostLoad einschließlich *_cmn-Module mit abgefangenen Engine-Funktionen. Keine BF2-Instanz und keine Mod-Engine-Funktion ausgeführt. Side-Dateien und angeforderte Datei-Pfade zusätzlich gelesen.',limits:'Sandbox und Dateiprüfung belegen Skriptdefinitionen, keine fehlerfreie native Spielausführung. Nicht aufgerufene Zweige und Engine-Hilfsbibliotheken werden nicht vollständig simuliert; *_cmn-Module werden nachgeladen, Objective-/Linked-Objekte sind Platzhalter. advertisedWithoutSameNameScript kann auch ein Alias sein. Ein in sideArchives aufgeführtes Modell ist keine zusätzliche spielbare Klasse; ein vorhandener ODF-Typ ist nicht automatisch in einem Missionsteam registriert.',summary:{addonFolders:inventory.filter(p=>p.id!=='base').length,missionScripts:missionAudit.length,sandboxErrors:missionAudit.filter(m=>m.errors.length).length,extraUnlockCandidates:unlockCandidates.length,missingFileMissions:missionAudit.filter(m=>m.missingFiles.length).length,skinPresets:skinchanger.presetMarkers.length},unlockCandidates,packs,sideArchives,skinchanger,missions:missionAudit};
await fs.writeFile(path.join(root,'assets/mod-audit.json'),JSON.stringify(audit,null,2)+'\n');
console.log(JSON.stringify({summary:audit.summary,unlockCandidates,missingFiles:missionAudit.filter(m=>m.missingFiles.length&&m.kind==='con').map(m=>({mission:m.mission,missingFiles:m.missingFiles}))},null,2));
