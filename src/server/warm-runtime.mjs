import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {inflateSync} from 'node:zlib';
import {compileLvl,wrapShell,replaceMissionScript} from '../../scripts/build-lvl.mjs';
import {toLua,GUID} from './bridge.mjs';
const exec=promisify(execFile),SHA='3bfdb0931885de776126957aa4883b691fc391b58126ff639e36592309d75e90';
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export function runtimeSignature(state,config,devices){
 return JSON.stringify({campaign:state.id,players:state.playerCount,layout:config.layout,profile:config.profile,game:config.gamePath,keepInstances:config.keepInstances!==false,controllers:config.controllers.map(id=>({guid:id,slot:devices.find(d=>d.guid===id&&!d.error)?.xinputIndex??-1}))});
}
export function parseStandbyReceipt(bytes,runtime,sequence,players){
 try{
  if(!/^[a-f0-9]{24}$/.test(runtime))return null;
  const data=inflateSync(bytes.subarray(4),{maxOutputLength:65536}).toString();
  const match=data.match(new RegExp(runtime+'\\|'+sequence+'\\|(\\d+)\\|parked\\|(\\d+)\\|(\\d+)\\|verified'));
  if(match&&Number(match[1])<players&&Number(match[2])===0&&Number(match[3])===0)return Number(match[1]);
 }catch{}return null;
}
// A Nucleus lifetime can contain several distinct, nonce-scoped battles. The
// waiting world consumes no troops and cannot report a metagame victory.
export class WarmRuntime{
 constructor(root){this.root=root;this.local=path.join(root,'.local');this.runtime=null;this.pending=null;}
 async record(){const r=this.runtime;if(r?.dir)await fs.writeFile(path.join(r.dir,'runtime.status.json'),JSON.stringify({id:r.id,sequence:r.sequence,status:r.status,pids:r.pids,error:r.error||null,at:new Date().toISOString()},null,2)).catch(()=>{});}
 instance(i){return path.join(this.local,'nucleus','content',GUID,'Instance'+i);}
 async available(system){
  const hash=crypto.createHash('sha256').update(await fs.readFile(system.gamePath)).digest('hex');
  if(hash!==SHA)return false;
  const build=path.join(this.local,'build-check');await fs.mkdir(build,{recursive:true});
  const dll=path.join(build,'GC.MapProbe.dll'),loader=path.join(build,'GC.MapProbe.Loader.exe');
  let stale=false;for(const [source,target] of [['map-command.cpp',dll],['MapCommandLoader.cs',loader]]){
   const a=await fs.stat(path.join(this.root,'integration/probes',source)),b=await fs.stat(target).catch(()=>null);if(!b||a.mtimeMs>b.mtimeMs)stale=true;
  }
  if(stale)try{await exec('cmd.exe',['/d','/c',path.join(this.root,'scripts/build-map-probe.cmd')],{cwd:this.root,windowsHide:true,timeout:60000});}catch{return false;}
  return true;
 }
 async pids(){
  const {stdout}=await exec('powershell.exe',['-NoProfile','-Command',"@(Get-Process -Name BattlefrontII -ErrorAction SilentlyContinue | Select-Object Id,Path) | ConvertTo-Json -Compress"],{windowsHide:true,timeout:7000});
  const parsed=JSON.parse(stdout||'[]'),rows=Array.isArray(parsed)?parsed:[parsed];
  return Array.from({length:this.runtime.playerCount},(_,i)=>rows.find(p=>p.Path?.toLowerCase()===path.join(this.instance(i),'battlefrontii.exe').toLowerCase())?.Id||null);
 }
 async command(i,operation){
  const r=this.runtime;if(!r?.pids?.[i]||r.status==='closed')throw Error('Die laufende BF2-Instanz fehlt oder wird geschlossen.');
  await exec(path.join(this.local,'build-check/GC.MapProbe.Loader.exe'),[this.root,String(r.pids[i]),path.join(this.local,'build-check/GC.MapProbe.dll'),operation],{windowsHide:true,timeout:20000});
 }
 async all(operation){await Promise.all(Array.from({length:this.runtime.playerCount},(_,i)=>this.command(i,operation)));}
 async focus(target){await fs.writeFile(path.join(this.runtime.dir,'focus.request'),target);}
 async valid(signature){
  const r=this.runtime;if(!r||r.signature!==signature||!['parked','retained'].includes(r.status))return false;
  if(Array.from({length:r.playerCount},(_,i)=>r.controlProfiles?.[i]).some(p=>!p?.name||!p?.source))return false;
  const pids=await this.pids();return pids.every((pid,i)=>pid&&pid===r.pids[i]);
 }
 async data(plan,i,sequence,copy=false){
  const r=this.runtime,name=`gcw_${r.id.slice(0,12)}_p${i}_${sequence}`,source=path.join(plan.dir,'player-'+i,name+'.lvl');
  const p={...plan.hookPlans[i],runtime:r.id,sequence,world:plan.kind==='space'?'spa':plan.mission.slice(0,3).toLowerCase()};
  await compileLvl('GC_RUNTIME_DATA='+toLua(p)+'\n',source,name);
  if(copy){
   const target=path.join(this.instance(i),'data','_lvl_pc');
   for(const dir of [this.instance(i),path.dirname(target),target])if((await fs.lstat(dir)).isSymbolicLink())throw Error('Laufzeitdaten brauchen einen privaten Instanzordner.');
   const destination=path.join(target,name+'.lvl'),pending=destination+'.pending';
   if(await fs.lstat(destination).catch(()=>null))throw Error('Laufzeitdaten dürfen nicht überschrieben werden.');
   await fs.copyFile(source,pending);await fs.rename(pending,destination);
  }
  return {source,name:name+'.lvl'};
 }
 async prepare(system,plan,signature){
  const id=crypto.randomBytes(12).toString('hex');
  this.runtime={id,dir:plan.dir,sequence:1,playerCount:plan.playerCount,signature,status:'starting',cameraFiles:plan.cameraFiles||[]};
  plan.runtime=id;plan.launcherDir=plan.dir;plan.missions=[];plan.extraLvls=[];
  const read=name=>fs.readFile(path.join(this.root,'integration',name),'utf8');
  const [load,battle,side,shell,standby,proof]=await Promise.all(['probes/runtime-data.lua','battle-hook.lua','side-hook.lua','autonet-hook.lua','runtime-standby.lua','runtime-standby-proof.lua'].map(read));
  for(let i=0;i<plan.playerCount;i++){
   const p=plan.hookPlans[i];plan.extraLvls[i]=[await this.data(plan,i,1)];
   const prelude='GC_RUNTIME_PREFIX='+toLua(`gcw_${id.slice(0,12)}_p${i}_`)+'\n'+load;
   await compileLvl(prelude+'\nGC_PLAN=GC_RUNTIME_LOAD()\nif GC_RESET_HOOK and GC_HOOK_NONCE~=GC_PLAN.nonce then GC_RESET_HOOK() end\nif GC_PLAN.kind=="standby" then\n'+proof+'\nelse\n'+battle+'\nend\n',plan.payloads[i]);
   await wrapShell(path.join(system.gameDir,'data/_lvl_pc/shell.lvl'),plan.shells[i],'GC_SHELL='+toLua({team:p.team,faction:p.faction,nickname:p.nickname,profile:'Player',profileFile:'Player1_gamepad',nonce:p.nonce,runtime:id,audio:p.audio,spacePoints:plan.spacePoints,world:plan.kind==='space'?'spa':plan.mission.slice(0,3).toLowerCase(),units:Object.fromEntries(Object.entries(p.factions).map(([team,code])=>[code,p.allowed[team]]))})+'\n'+shell);
   await wrapShell(path.join(system.gameDir,'data/_lvl_pc/ingame.lvl'),plan.ingames[i],prelude+'\nGC_UI=GC_RUNTIME_LOAD()\nGC_RELOAD_UI=GC_RUNTIME_LOAD\n'+side,'ifs_sideselect','gc_original_sideselect');
   const mission=path.join(plan.dir,'player-'+i,'mission.lvl');await replaceMissionScript(path.join(system.gameDir,'data/_lvl_pc/mission.lvl'),mission,standby,'geo1c_hunt');plan.missions.push(mission);
  }
 }
 async recordProcesses(){const pids=await this.pids();if(pids.some(p=>!p))throw Error('Nicht alle BF2-Instanzen sind noch geöffnet.');this.runtime.pids=pids;await this.all('unmute');await this.command(0,'queue:geo1c_hunt');this.runtime.status='playing';await this.record();}
 async publish(plan){
  const sequence=this.runtime.sequence+1;if(sequence>4096)throw Error('Laufzeitsitzung braucht einen Neustart.');
  for(let i=0;i<plan.playerCount;i++)await this.data(plan,i,sequence,true);
  this.runtime.sequence=sequence;
 }
 async changeMap(mission){
  if(!/^[A-Za-z0-9_]{3,64}$/.test(mission))throw Error('Ungültiger Missionsname.');
  await this.command(0,'map:'+mission);
  await Promise.all(Array.from({length:this.runtime.playerCount-1},(_,i)=>this.command(i+1,'ready')));
 }
 async standbyPlayers(){
  const r=this.runtime,ready=new Set();
  for(let i=0;i<r.playerCount;i++){
   const saves=path.join(this.instance(i),'SaveGames');
   for(const name of await fs.readdir(saves))if(name.startsWith(`GCW_${r.id.slice(0,12)}_${r.sequence}_`)&&name.endsWith('.gc')){
    const player=parseStandbyReceipt(await fs.readFile(path.join(saves,name)).catch(()=>null),r.id,r.sequence,r.playerCount);if(player!==null)ready.add(player);
   }
  }return ready;
 }
 async waitStandby(timeout=60000){
  const r=this.runtime,started=Date.now(),until=started+timeout;let confirmed=false;
  while(Date.now()<until){
   if(r.status==='closed')throw Error('Die Spielsitzung wird geschlossen.');
   const ready=await this.standbyPlayers();
   if(ready.size===r.playerCount)return;
   // Human players remain on the statistics screen. After the native victory
   // animation, confirm only those clients not already in the waiting world.
   if(!confirmed&&Date.now()-started>=12000){confirmed=true;await Promise.all(Array.from({length:r.playerCount},(_,i)=>ready.has(i)?null:this.command(i,'ready')));}
   await delay(500);
  }
  throw Error('Der BF2-Wartezustand wurde nicht von allen Instanzen bestätigt.');
 }
 park(plan){
  const r=this.runtime;r.status='parking';
  const standby={...plan,kind:'standby',mission:'geo1c_hunt',hookPlans:plan.hookPlans.map(p=>({...p,id:crypto.randomUUID(),nonce:crypto.randomBytes(24).toString('hex'),kind:'standby'}))};
  return this.pending=(async()=>{
   await this.record();
   await this.all('mute');await this.focus('command');
   await this.publish(standby);await this.waitStandby();
   await this.all('park');await this.focus('command');r.status='parked';r.error=null;await this.record();
  })().catch(async e=>{
   if(r.status==='closed')throw e;
   // A missing waiting-world receipt is not grounds for destroying healthy
   // processes. The next confirmed battle reloads its world and must deliver
   // fresh mission/profile receipts before it becomes playable.
   const pids=await this.pids().catch(()=>[]);
   if(pids.length===r.playerCount&&pids.every((pid,i)=>pid&&pid===r.pids[i])){
    await this.all('park');await this.focus('command');r.status='retained';
   }else r.status='error';
   r.error=e.message;await this.record();throw e;
  });
 }
 async resume(plan){
  const r=this.runtime;r.status='loading';plan.runtime=r.id;plan.launcherDir=r.dir;plan.warm=true;
  // The original BF2 client must process its UI/network loop while changing
  // worlds. Wake the windows before the map command, as in the proven probe.
  await this.publish(plan);await this.all('unpark');await this.focus('game');
  await this.changeMap(plan.mission);r.status='waiting-loaded';await this.record();
 }
 async show(){await this.all('unpark');await this.focus('game');await this.command(0,'queue:geo1c_hunt');this.runtime.status='playing';this.runtime.error=null;await this.record();}
}
