// Three-phase two-player test. Uses no campaign/result API and restores the
// previous current-session pointer after stopping its own Nucleus session.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {inflateSync} from 'node:zlib';
import {BattleBridge,GUID,toLua} from '../src/server/bridge.mjs';
import {discover,readJson,atomicJson,getControllers} from '../src/server/discovery.mjs';
import {createCampaign,applyAction} from '../src/shared/engine.js';
import {compileLvl,wrapShell,replaceMissionScript} from './build-lvl.mjs';
const root=process.cwd(),local=path.join(root,'.local'),exec=promisify(execFile),config=await readJson(path.join(local,'settings.json')),system=await discover(config);
const devices=await getControllers(system,root);
if(config.controllers.length!==2||config.controllers.some(id=>!devices.some(d=>d.guid===id&&!d.error&&d.xinputIndex>=0)))throw Error('Two connected, identified Xbox inputs are required.');
const runtime=crypto.randomBytes(12).toString('hex'),key=runtime.slice(0,12),oldPointer=await readJson(path.join(local,'current-session.json'));
const runtimeData=await fs.readFile(path.join(root,'integration/probes/runtime-data.lua'),'utf8');
const battleHook=await fs.readFile(path.join(root,'integration/battle-hook.lua'),'utf8'),sideHook=await fs.readFile(path.join(root,'integration/side-hook.lua'),'utf8'),shellHook=await fs.readFile(path.join(root,'integration/autonet-hook.lua'),'utf8');
const report={at:new Date().toISOString(),label:'Isolated two-player Nucleus warm-session test',runtime,steps:[],snapshots:[],success:false};
const prefixes=[0,1].map(i=>`gcw_${key}_p${i}_`),instance=i=>path.join(local,'nucleus','content',GUID,'Instance'+i),dataRoot=i=>path.join(instance(i),'data','_lvl_pc');
function loadSource(i){return 'GC_RUNTIME_PREFIX='+toLua(prefixes[i])+'\n'+runtimeData+'\n';}
async function dataFile(plan,i,sequence,sourceOnly=false){
  const name=prefixes[i]+sequence,source=path.join(plan.dir,'player-'+i,name+'.lvl');
  await compileLvl('GC_RUNTIME_DATA='+toLua({...plan.hookPlans[i],runtime,sequence})+'\n',source,name);
  if(!sourceOnly){
    const target=dataRoot(i);for(const dir of [instance(i),path.dirname(target),target])if((await fs.lstat(dir)).isSymbolicLink())throw Error('Linked runtime write directory.');
    const pending=path.join(target,name+'.pending');await fs.copyFile(source,pending);await fs.rename(pending,path.join(target,name+'.lvl'));
  }
  return {source,name:name+'.lvl'};
}
const snapshot=`
local previousPost=ScriptPostLoad
ScriptPostLoad=function()
 if previousPost then previousPost() end
 local p=GC_RUNTIME_LOAD();local world=GetWorldFilename() or "none"
 local state=ScriptCB_LoadMetagameState() or {}
 local proof=state.gc_runtime==p.runtime and state.gc_control_proof or "missing"
 state.gc_warm_probe="GCW2|"..p.runtime.."|"..tostring(p.sequence).."|"..tostring(p.player).."|"..world.."|"..tostring(GetReinforcementCount(1)).."|"..tostring(GetReinforcementCount(2)).."|"..tostring(GetTeamClassCount(1)).."|"..tostring(GetTeamClassCount(2)).."|"..tostring(GetUnitCount(1)).."|"..tostring(GetUnitCount(2)).."|"..tostring(proof).."|"..table.concat(GCW_CLASSES[1],",").."|"..table.concat(GCW_CLASSES[2],",").."|END"
 state.gc_runtime=p.runtime;ScriptCB_SaveMetagameState(state)
 local callback=ifs_saveop_SaveMetagameDone
 ifs_saveop_SaveMetagameDone=function(success) ifs_saveop_SaveMetagameDone=callback end
 pcall(ScriptCB_StartSaveMetagame,nil,ScriptCB_tounicode("GCW2_"..string.sub(p.runtime,1,12).."_"..tostring(p.sequence).."_"..tostring(p.player)))
end`;
class ProbeBridge extends BattleBridge{
  async writeHandler(s,plan){
    if(!plan)return super.writeHandler(s,plan);
    plan.missions=[];plan.extraLvls=[];
    for(let i=0;i<2;i++){
      const p=plan.hookPlans[i];p.runtime=runtime;p.sequence=1;p.unitCounts={1:1,2:1};p.world='tat';
      plan.extraLvls[i]=[await dataFile(plan,i,1,true)];
      const trace='GCW_CLASSES={{},{}}\nlocal nativeAdd=AddUnitClass\nAddUnitClass=function(team,class,a,b) if GCW_CLASSES[team] then table.insert(GCW_CLASSES[team],class) end;return nativeAdd(team,class,a,b) end\n';
      await compileLvl(loadSource(i)+'GC_PLAN=GC_RUNTIME_LOAD()\nif GC_RESET_HOOK and GC_HOOK_NONCE~=GC_PLAN.nonce then GC_RESET_HOOK() end\n'+trace+'if GC_PLAN.kind~="standby" then\n'+battleHook+'\nend\n'+snapshot,plan.payloads[i]);
      await wrapShell(path.join(system.gameDir,'data/_lvl_pc/shell.lvl'),plan.shells[i],'GC_SHELL='+toLua({team:p.team,faction:p.faction,nickname:`GC_P${i+1}`,profile:'Player',profileFile:'Player1_gamepad',nonce:p.nonce,runtime,spacePoints:180,world:'tat',units:Object.fromEntries(Object.entries(p.factions).map(([team,code])=>[code,p.allowed[team]]))})+'\n'+shellHook);
      await wrapShell(path.join(system.gameDir,'data/_lvl_pc/ingame.lvl'),plan.ingames[i],loadSource(i)+'GC_UI=GC_RUNTIME_LOAD()\nGC_RELOAD_UI=GC_RUNTIME_LOAD\n'+sideHook,'ifs_sideselect','gc_original_sideselect');
      const mission=path.join(plan.dir,'player-'+i,'mission.lvl');
      await replaceMissionScript(path.join(system.gameDir,'data/_lvl_pc/mission.lvl'),mission,`
ScriptCB_DoFile("setup_teams")
function ScriptInit()
 ReadDataFile("ingame.lvl");SetMemoryPoolSize("Aimer",4);SetMemoryPoolSize("EntitySoldier",4)
 ReadDataFile("SIDE\\\\rep.lvl","rep_inf_ep3_rifleman");ReadDataFile("SIDE\\\\cis.lvl","cis_inf_rifleman")
 SetupTeams({rep={team=1,units=0,reinforcements=-1,soldier={"rep_inf_ep3_rifleman",0,1}},cis={team=2,units=0,reinforcements=-1,soldier={"cis_inf_rifleman",0,1}}})
 ReadDataFile("TAT\\\\tat2.lvl","tat2_con")
end
function ScriptPostLoad() end`, 'geo1c_hunt');
      plan.missions.push(mission);
    }
    await super.writeHandler(s,plan);await atomicJson(path.join(plan.dir,'plan.json'),plan);
  }
}
let state=createCampaign({era:'clone',settings:{mapMode:'core',mapSeed:2234,bots:16,tickets:150}});state.teams.forEach(t=>t.nova=10000);
const act=(type,data={})=>state=applyAction(state,{type,revision:state.revision,...data});
for(const role of ['assault','sniper','engineer'])act('buy-unit',{role});state.active=1;act('buy-unit',{role:'assault'});state.active=0;
const target='tatooine';state.worlds[target].owner=1;state.worlds[target].garrison=150;state.fleets[0].location=state.routes.find(r=>r.includes(target)).find(n=>n!==target);
act('finish-purchase');act('move',{fleet:state.fleets[0].id,target});act('battle-config',{team:0,roster:['soldier','assault','sniper','engineer'],ready:true});act('battle-config',{team:1,roster:['soldier','assault'],ready:true});
const bridge=new ProbeBridge(root,async()=>{},{warm:false}),begin=Date.now();let plan,pids=[];
async function control(i,command){await exec(path.join(local,'build-check/GC.MapProbe.Loader.exe'),[root,String(pids[i]),path.join(local,'build-check/GC.MapProbe.dll'),command],{windowsHide:true,timeout:20000});}
async function discoverPids(){
  const {stdout}=await exec('powershell.exe',['-NoProfile','-Command',"@(Get-Process -Name BattlefrontII -ErrorAction SilentlyContinue | Select-Object Id,Path) | ConvertTo-Json -Compress"],{windowsHide:true,timeout:7000});
  const rows=JSON.parse(stdout||'[]'),all=Array.isArray(rows)?rows:[rows];return [0,1].map(i=>all.find(p=>p.Path?.toLowerCase()===path.join(instance(i),'battlefrontii.exe').toLowerCase())?.Id);
}
async function snapshots(){
  const result=[];
  for(let i=0;i<2;i++)for(const file of await fs.readdir(path.join(instance(i),'SaveGames')).catch(()=>[]))if(file.startsWith('GCW2_'+key+'_')&&file.endsWith('.gc')){
    try{const bytes=await fs.readFile(path.join(instance(i),'SaveGames',file)),s=inflateSync(bytes.subarray(4)).toString(),m=s.match(new RegExp('GCW2\\|'+runtime+'\\|(\\d+)\\|(\\d+)\\|([A-Za-z0-9_]+)\\|(-?\\d+)\\|(-?\\d+)\\|(\\d+)\\|(\\d+)\\|(\\d+)\\|(\\d+)\\|([A-Za-z0-9_]+)'));
      const registered=s.match(/GCW2\|[^|]+\|\d+\|\d+\|[^|]+\|[^|]+\|[^|]+\|[^|]+\|[^|]+\|[^|]+\|[^|]+\|[^|]+\|([A-Za-z0-9_,]*)\|([A-Za-z0-9_,]*)\|END/);
      if(m)result.push({sequence:Number(m[1]),player:Number(m[2]),world:m[3],tickets:[Number(m[4]),Number(m[5])],classes:[Number(m[6]),Number(m[7])],units:[Number(m[8]),Number(m[9])],controlProof:m[10],registered:registered?[registered[1].split(','),registered[2].split(',')]:[]});
    }catch{}
  }
  return result;
}
async function waitPhase(sequence,timeout=90000){
  const until=Date.now()+timeout;
  while(Date.now()<until){
    if(sequence===1)await bridge.poll();
    const rows=(await snapshots()).filter(r=>r.sequence===sequence);
    if(new Set(rows.map(r=>r.player)).size===2){report.snapshots.push(...rows);report.steps.push({phase:sequence,elapsedMs:Date.now()-begin});console.log(JSON.stringify({phase:sequence,snapshots:rows}));return rows;}
    await new Promise(resolve=>setTimeout(resolve,500));
  }
  throw Error('Native phase not confirmed by both players: '+sequence);
}
try{
  await bridge.launch(system,state,config);plan=bridge.session;
  const first=await waitPhase(1);if(first.some(r=>r.controlProof==='missing'))throw Error('Initial native controller profile proof missing.');
  pids=await discoverPids();if(pids.some(p=>!p))throw Error('Both private BF2 process paths not found.');report.pids=pids;
  for(let i=0;i<2;i++){plan.hookPlans[i]={...plan.hookPlans[i],id:crypto.randomUUID(),nonce:crypto.randomBytes(24).toString('hex'),kind:'standby',sequence:2};await dataFile(plan,i,2);}
  await control(0,'map:geo1c_hunt');await control(1,'ready');
  const idle=await waitPhase(2);if(idle.some(r=>r.units.some(n=>n!==0)))throw Error('The standby world must have no active units.');
  await Promise.all([control(0,'park'),control(1,'park')]);
  const idleSeconds=process.argv.includes('--short')?8:90;report.steps.push({phase:'parked',idleSeconds,elapsedMs:Date.now()-begin});console.log(JSON.stringify({phase:'parked',idleSeconds}));
  await new Promise(resolve=>setTimeout(resolve,idleSeconds*1000));
  const retained=await discoverPids();if(retained.some((p,i)=>p!==pids[i]))throw Error('A parked process exited or changed.');
  for(let i=0;i<2;i++){
    plan.hookPlans[i]={...plan.hookPlans[i],id:crypto.randomUUID(),nonce:crypto.randomBytes(24).toString('hex'),kind:'ground',world:'geo',sequence:3,teamTickets:{1:73,2:111},unitCounts:{1:8,2:12},allowed:{1:{soldier:true,officer:true},2:{soldier:true,sniper:true}}};await dataFile(plan,i,3);
  }
  await Promise.all([control(0,'unpark'),control(1,'unpark')]);await control(0,'map:geo1c_con');await control(1,'ready');
  const next=await waitPhase(3);
  if(next.some(r=>r.world!=='geo1'||r.tickets[0]!==73||r.tickets[1]!==111||r.registered.length!==2||r.registered.some(a=>a.length!==2)||!r.registered[0].some(c=>/officer/.test(c))||!r.registered[1].some(c=>/sniper|assassin/.test(c))||r.controlProof==='missing'))throw Error('Warm map, reserves, new roster or controller profile was not retained correctly.');
  report.success=true;
}catch(error){report.error=error.message;console.log(JSON.stringify({error:report.error}));}
finally{
  await bridge.stop().catch(()=>{});
  for(let i=0;i<30&&bridge.child?.exitCode===null;i++)await new Promise(resolve=>setTimeout(resolve,200));
  const current=await readJson(path.join(local,'current-session.json'));if(oldPointer&&current?.id===plan?.id)await atomicJson(path.join(local,'current-session.json'),oldPointer);
  report.elapsedMs=Date.now()-begin;await atomicJson(path.join(local,'qa-warm-nucleus.json'),report);console.log(JSON.stringify({success:report.success,elapsedMs:report.elapsedMs}));
}
if(!report.success)process.exitCode=1;
