// Network/lifecycle test without physical controllers or Nucleus input hooks.
// Uses the already approved private executable paths, restores every replaced
// private file, and kills only its own two child processes. No campaign writes.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {BattleBridge,GUID,battleArguments,parseNativeReceipt} from '../src/server/bridge.mjs';
import {discover,readJson,atomicJson} from '../src/server/discovery.mjs';
import {gameAudio} from '../src/server/game-audio.mjs';
import {prepareCameraAssets,privatizeAssetDirectories,privateAssetDirectories,fixIngameCameras} from '../src/server/camera-fix.mjs';
import {MOD_CLASS_UNLOCKS} from '../src/shared/mod-content.js';
import {compileLvl} from './build-lvl.mjs';
const root=process.cwd(),local=path.join(root,'.local'),config=await readJson(path.join(local,'settings.json')),system=await discover(config),exec=promisify(execFile);
const live=await exec('powershell.exe',['-NoProfile','-Command',"@(Get-Process -Name BattlefrontII -ErrorAction SilentlyContinue).Count"],{windowsHide:true,timeout:5000});
if(Number(live.stdout.trim()))throw Error('Close the existing BF2 session first.');
const start=Date.now(),delay=ms=>new Promise(resolve=>setTimeout(resolve,ms)),children=[],backups=[];
const report={at:new Date().toISOString(),label:'Explicit QA timer/score setup, no real campaign result. Two real BF2 processes with Nucleus window-start hooks; no physical controller or Nucleus input validation',steps:[],success:false};
const bridge=new BattleBridge(root,async result=>{report.result=result;mark('native-test-result',{result});});
const manager=bridge.warm,focusFile=path.join(local,'qa-warm-network-focus.ready');await fs.unlink(focusFile).catch(()=>{});
manager.focus=async target=>{
 if(!process.argv.includes('--focus-assist'))await exec(path.join(local,'nucleus','GC.Launcher.exe'),[target==='command'&&process.argv.includes('--command-focus')?'--focus-command':'--focus-game'],{cwd:path.join(local,'nucleus'),windowsHide:true,timeout:7000});
 if(target==='command'&&process.argv.includes('--command-focus'))mark('command-foreground-verified');
}; // Optional scoped foreground verification against the actual GC window.
const changeMap=manager.changeMap.bind(manager);
manager.changeMap=async mission=>{
 if(!process.argv.includes('--focus-assist')){
  await exec(path.join(local,'nucleus','GC.Launcher.exe'),['--focus-game'],{cwd:path.join(local,'nucleus'),windowsHide:true,timeout:7000});
  return changeMap(mission);
 }
 await fs.unlink(focusFile).catch(()=>{});mark('waiting-for-client-focus',{mission});
 const until=Date.now()+180000;while(Date.now()<until){if(await fs.stat(focusFile).catch(()=>null))return changeMap(mission);await delay(250);}
 throw Error('Network-only focus assistance was not supplied.');
};
function mark(phase,more={}){const row={phase,atMs:Date.now()-start,...more};report.steps.push(row);console.log(JSON.stringify(row));}
function makePlan(mission,sequence){
 const orbit=sequence===1&&(process.argv.includes('--space-clock')||process.argv.includes('--deep-space')),kind=orbit?'space':'ground';
 const id=crypto.randomUUID(),nonce=crypto.randomBytes(24).toString('hex'),dir=path.join(local,'sessions',id,'network-test');
 return {id,nonce,dir,output:path.join(dir,'events.log'),status:'starting',playerCount:2,kind,mission,spacePoints:60,loaded:[],controlsLoaded:[],startedAt:new Date().toISOString(),payloads:[0,1].map(i=>path.join(dir,'player-'+i,'user_script_11.lvl')),shells:[0,1].map(i=>path.join(dir,'player-'+i,'shell.lvl')),ingames:[0,1].map(i=>path.join(dir,'player-'+i,'ingame.lvl')),hookPlans:[0,1].map(i=>({id,nonce,output:path.join(dir,'events.log'),player:i,team:i+1,nickname:'GC_P'+(i+1),faction:i?'cis':'rep',kind,audio:gameAudio({playerCount:2},i),spacePoints:60,spaceSeconds:orbit?8:360,tickets:150,teamTickets:sequence===1?{1:150,2:150}:{1:73,2:111},unitCounts:{1:6,2:6},factions:{1:'rep',2:'cis'},allowed:orbit?{1:{pilot:true,marine:true},2:{pilot:true,marine:true}}:sequence===1?{1:{soldier:true,assault:true},2:{soldier:true,assault:true}}:{1:{soldier:true,officer:true},2:{soldier:true,sniper:true}},classUnlocks:MOD_CLASS_UNLOCKS,nativeBonus:{},garrison:{1:false,2:false}}))};
}
async function replacePrivate(source,target){
 const base=path.join(local,'nucleus','content',GUID)+path.sep;
 if(!path.resolve(target).startsWith(base))throw Error('Replacement leaves managed instances.');
 const before=await fs.readFile(target).catch(()=>null);backups.push({target,before});
 await fs.unlink(target).catch(e=>{if(e.code!=='ENOENT')throw e;});if(source)await fs.copyFile(source,target);
}
async function wait(predicate,timeout,label){
 const until=Date.now()+timeout;
 while(Date.now()<until){await bridge.poll();for(const p of children){try{process.kill(p.pid,0);}catch{throw Error('A private BF2 process exited.');}}if(await predicate())return;await delay(500);}
 throw Error('Timed out: '+label+'; '+(bridge.session?.error||bridge.session?.status));
}
let plan;
try{
 await bridge.ensureLauncher(system);
 if(!await manager.available(system))throw Error('Unverified executable.');
 plan=makePlan(process.argv.includes('--deep-space')?'SPA0c_ass':process.argv.includes('--space-clock')?'spa3c_ass':'tat2c_con',1);await manager.prepare(system,plan,'unattended-network-test');
 if(process.argv.includes('--camera-assets')){plan.cameraFiles=await prepareCameraAssets(root,system.gameDir,await readJson(path.join(root,'assets/mod-audit.json')));for(const file of plan.ingames)await fixIngameCameras(file);await atomicJson(path.join(plan.dir,'plan.json'),plan);}
 for(let i=0;i<2;i++){
  const instance=manager.instance(i),data=path.join(instance,'data','_lvl_pc'),saves=path.join(instance,'SaveGames');
  if(plan.cameraFiles){await privatizeAssetDirectories(instance,system.gameDir,privateAssetDirectories(plan.cameraFiles));for(const [n,f] of plan.cameraFiles.entries()){const target=path.join(instance,f.relative),backupPath=path.join(plan.dir,`camera-backup-${i}-${n}`);await fs.link(await fs.realpath(target),backupPath);backups.push({target,backupPath});}await exec(path.join(local,'nucleus/GC.Launcher.exe'),['--prepare-assets',plan.dir,instance],{windowsHide:true,timeout:15000});}
  for(const dir of [instance,path.dirname(data),data,saves])if((await fs.lstat(dir)).isSymbolicLink())throw Error('Private instance directory is linked.');
  // Without Nucleus' injected input hooks its DevReorder configuration can
  // expose no input devices. Use stock input for this network-only test.
  for(const name of ['dinput8.dll','devreorder.ini','xinput1_1.dll','xinput1_2.dll','xinput1_3.dll','xinput9_1_0.dll'])await replacePrivate(null,path.join(instance,name));
  const steam=path.join(instance,'steam_settings');
  if((await fs.lstat(steam).catch(()=>null))?.isSymbolicLink())throw Error('Steam test settings must be private.');
  await fs.mkdir(steam,{recursive:true});
  for(const [name,value] of [['offline.txt',''],['local_save.txt','GC_Network_Test_'+i]]){const file=path.join(steam,name);await replacePrivate(null,file);await fs.writeFile(file,value);}
  const source=await fs.readFile(plan.payloads[i]+'.lua','utf8');
  await compileLvl(source+`\nif GC_PLAN.sequence==1 then
local previous=ScriptPostLoad
ScriptPostLoad=function()
 if previous then previous() end
 local timer=CreateTimer("gc_network_test_end")
 SetTimerValue(timer,45)
 OnTimerElapse(function()
 if GC_PLAN.kind=="space" then
  if GC_PLAN.player==0 then
   SetTeamPoints(1,9);SetTeamPoints(2,8)
   assert(GC_SPACE_TIMER,"Production space clock missing")
   SetMissionTimer(GC_SPACE_TIMER);StartTimer(GC_SPACE_TIMER)
  end
 else MissionVictory(1) end
 DestroyTimer(timer)
end,timer)
 StartTimer(timer)
end
end\n`,plan.payloads[i]);
  for(const [from,name] of [[plan.payloads[i],'user_script_11.lvl'],[plan.shells[i],'shell.lvl'],[plan.ingames[i],'ingame.lvl'],[plan.missions[i],'mission.lvl']])await replacePrivate(from,path.join(data,name));
  for(const extra of plan.extraLvls[i])await replacePrivate(extra.source,path.join(data,extra.name));
  await replacePrivate(path.join(system.gameDir,'SaveGames','Player1_gamepad.profile'),path.join(saves,'Player.profile'));
 }
 bridge.session=plan;await atomicJson(path.join(plan.dir,'plan.json'),plan);
 for(let i=0;i<2;i++){
  const instance=manager.instance(i),args=('/resolution 800 600 '+battleArguments({playerCount:2,settings:{bots:6}},plan,i)).split(' ');
  const nucleus=path.join(local,'nucleus');
  const {stdout}=await exec(path.join(nucleus,'StartGame.exe'),['hook|::|True','setwindow|::|False','mutextorename|::|','nucleusfolderpath|::|'+nucleus,'playernick|::|GC_P'+(i+1),'rawhid|::|','docpath|::|'+instance,`game|::|${path.join(instance,'BattlefrontII.exe')}|${instance};${args.join(' ')}`],{cwd:nucleus,windowsHide:true,timeout:60000});
  const pid=Number(stdout.match(/Game started, process ID:\s*(\d+)/i)?.[1]);
  if(!pid||(await manager.pids())[i]!==pid)throw Error('Nucleus did not return the exact owned instance PID: '+stdout.slice(-300));
  const child={pid};children.push(child);
  // Retail AutoNet's client can exit when no host session exists yet. Nucleus
  // normally supplies this gap while configuring the first game window.
  if(i===0){
   await wait(()=>plan.loaded.includes(0),60000,'host ready before client');mark('host-ready');
   // The installed BF2 handler uses this exact Nucleus utility/name before
   // starting a second instance. Its scope here is our own child PID only.
   const {stdout}=await exec(path.join(local,'nucleus','StartGame.exe'),['proc|::|'+child.pid,'partialmutex|::|False','mutextype|::|Mutant','mutex|::|PlayBF'],{cwd:path.join(local,'nucleus'),windowsHide:true,timeout:15000});
   if(!/Mutex killed PlayBF/i.test(stdout))throw Error('Own BF2 instance mutex was not released: '+stdout.slice(-300));
   mark('own-instance-mutex-released');
  }
 }
 await wait(()=>plan.status==='running',90000,'first loaded');mark('cold-loaded',{controls:plan.controlsLoaded,pids:manager.runtime.pids});report.pids=[...manager.runtime.pids];report.spaceClock=process.argv.includes('--space-clock');
 await wait(()=>!!report.result,65000,'explicit test result');await manager.pending.catch(error=>{if(manager.runtime.status!=='retained')throw error;report.standbyError=error.message;});mark('parked',{status:manager.runtime.status});
 await delay(30000);if((await manager.pids()).some((p,i)=>p!==report.pids[i]))throw Error('A process changed during metagame time.');mark('metagame-delay-finished');
 plan=makePlan('geo1c_con',3);await fs.mkdir(plan.dir,{recursive:true});bridge.session=plan;await atomicJson(path.join(plan.dir,'plan.json'),plan);
 const loading=Date.now();manager.pending=manager.resume(plan);await manager.pending;
 await wait(()=>plan.status==='running',60000,'second loaded');
 if((await manager.pids()).some((p,i)=>p!==report.pids[i]))throw Error('A process was replaced.');
 const rows=[];for(const name of await fs.readdir(path.join(plan.dir,'receipts')))rows.push(...parseNativeReceipt(await fs.readFile(path.join(plan.dir,'receipts',name)),plan));
 if(new Set(rows.filter(e=>e.kind==='loaded'&&e.tickets0===73&&e.tickets1===111).map(e=>e.player)).size!==2)throw Error('New reserves not confirmed by both worlds.');
 const audioRows=rows.filter(e=>e.kind==='loaded');if(audioRows.some(e=>e.audio?.music!==1||e.audio?.sfx!==5||e.audio?.total!==8))throw Error('Native audio policy not confirmed: '+JSON.stringify(audioRows));report.audio=audioRows.map(e=>e.audio);
 mark('warm-loaded',{loadMs:Date.now()-loading,controls:plan.controlsLoaded});report.success=true;
}catch(error){report.error=error.message;mark('failed',{error:report.error});}
finally{
 report.lastSession=plan?{mission:plan.mission,status:plan.status,loaded:plan.loaded,controls:plan.controlsLoaded,profileNames:plan.profileNames,error:plan.error||null}:null;
 if(manager.runtime)manager.runtime.status='closed';
 const owned=manager.runtime?await manager.pids().catch(()=>[]):[];
 for(const pid of owned.filter(Boolean)){try{process.kill(pid);}catch{}}
 for(let i=0;i<40;i++){let alive=false;for(const child of children){try{process.kill(child.pid,0);alive=true;}catch{}}if(!alive)break;await delay(250);}
 if(manager.pending)await manager.pending.catch(()=>{});
 for(const {target,before,backupPath} of backups.reverse()){
  await fs.unlink(target).catch(e=>{if(e.code!=='ENOENT')throw e;});if(backupPath){await fs.link(backupPath,target);await fs.unlink(backupPath);}else if(before)await fs.writeFile(target,before);
 }
 report.elapsedMs=Date.now()-start;await atomicJson(path.join(local,'qa-warm-network-'+start+'.json'),report);await atomicJson(path.join(local,'qa-warm-network.json'),report);console.log(JSON.stringify({success:report.success,elapsedMs:report.elapsedMs}));
}
if(!report.success)process.exitCode=1;
