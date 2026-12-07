// Native feasibility experiment: acknowledge new commands, launch, return to
// shell and load a different map in ONE unchanged BF2 process. No campaign API.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {discover,atomicJson} from '../src/server/discovery.mjs';
import {compileLvl,wrapShell,replaceMissionScript} from './build-lvl.mjs';
import {prepareNativeProbe,startNativeProbe,nativeProbeReceipts,writableProbeAddon} from './native-probe-utils.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),system=await discover();
const statsMode=process.argv.includes('--stats');
const directMode=process.argv.includes('--direct');
const hostCommandMode=process.argv.includes('--host-command'),exec=promisify(execFile);
const standbyMode=process.argv.includes('--standby');
const forceStats=(statsMode||hostCommandMode)&&!process.argv.includes('--manual-stats')&&!standbyMode;
if(hostCommandMode){
  for(const [source,binary]of [['integration/probes/map-command.cpp','.local/build-check/GC.MapProbe.dll'],['integration/probes/MapCommandLoader.cs','.local/build-check/GC.MapProbe.Loader.exe']]){
    if((await fs.stat(path.join(root,binary)).catch(()=>({mtimeMs:0}))).mtimeMs<(await fs.stat(path.join(root,source))).mtimeMs)throw Error('Build the current map probe before starting BF2: scripts/build-map-probe.cmd');
  }
}
const native=await prepareNativeProbe(root,system,'warm-probe'),token=crypto.randomBytes(4).toString('hex');
const library=await fs.readFile(path.join(root,'integration/probes/warm-channel.lua'),'utf8');
const prelude=channel=>`GCW_TOKEN="${token}";GCW_CHANNEL="gcw_${token}_${channel}_"\n${library}\n`;
if(standbyMode){
  // Reserve a non-campaign mode in the private archive only. No terrain, units,
  // objectives or win condition: the network session waits here between battles.
  await replaceMissionScript(path.join(system.gameDir,'data/_lvl_pc/mission.lvl'),path.join(native.lvl,'mission.lvl'),prelude('idle')+`
ScriptCB_DoFile("setup_teams")
function ScriptInit()
 ReadDataFile("ingame.lvl")
 SetMemoryPoolSize("Aimer",4);SetMemoryPoolSize("EntitySoldier",4)
 ReadDataFile("SIDE\\\\rep.lvl","rep_inf_ep3_rifleman")
 ReadDataFile("SIDE\\\\cis.lvl","cis_inf_rifleman")
 SetupTeams({rep={team=1,units=0,reinforcements=-1,soldier={"rep_inf_ep3_rifleman",0,1}},cis={team=2,units=0,reinforcements=-1,soldier={"cis_inf_rifleman",0,1}}})
 ReadDataFile("TAT\\\\tat2.lvl","tat2_con")
end
function ScriptPostLoad()
 GCW.emit("STANDBY_LOADED")
end`, 'geo1c_hunt');
}
const shellPrelude=prelude('shell')+`
local setupMissions=ScriptCB_SetupAutoNetMissions
ScriptCB_SetupAutoNetMissions=function()
  setupMissions()
  if GCW.mission then ScriptCB_SetMissionNames(GCW.mission,nil) end
end
function GCW.prepare()
  if ScriptCB_SaveMissionSetup then ScriptCB_SaveMissionSetup({gc_warm_plan={sequence=GCW.battle,value=GCW.value}}) end
end
function GCW.launch(mission,battle)
  GCW.mission=mission;GCW.battle=battle;GCW.run=true
end
local makeScreen=NewIFShellScreen
NewIFShellScreen=function(screen)
  local enter,update=screen.Enter,screen.Update
  screen.Enter=function(this,forward)
    enter(this,forward);this.timer=0
    if not GCW.reenter then GCW.run=false end;GCW.reenter=false
  end
  screen.Update=function(this,dt)
    GCW.poll(dt)
    if not GCW.ready then GCW.ready=true;GCW.emit("READY") end
    if not GCW.run then return end
    GCW.prepare();this.timer=math.min(this.timer or 0,0.15)
    update(this,dt)
  end
  return makeScreen(screen)
end
ScriptCB_DoFile("gc_original_autonet")
NewIFShellScreen=makeScreen
`;
await wrapShell(path.join(system.gameDir,'data/_lvl_pc/shell.lvl'),path.join(native.lvl,'shell-autonet.lvl'),shellPrelude);
const mainWrapper=`local makeScreen=NewIFShellScreen
NewIFShellScreen=function(screen)
 local update=screen.Update
 screen.Update=function(this,dt)
  if GCW and GCW.ready then
   GCW.poll(dt)
   if not GCW.returned then GCW.returned=true;GCW.emit("RETURNED") end
   if GCW.run then GCW.reenter=true;ScriptCB_PushScreen("ifs_mp_autonet") end
   return
  end
  if update then update(this,dt) end
 end
 return makeScreen(screen)
end
ScriptCB_DoFile("gc_original_main")
NewIFShellScreen=makeScreen`;
await wrapShell(path.join(native.lvl,'shell-autonet.lvl'),path.join(native.lvl,'shell.lvl'),mainWrapper,'ifs_main','gc_original_main');
const ingameWrapper=prelude('game')+`
local makeScreen=NewIFShellScreen
NewIFShellScreen=function(screen)
 local update=screen.Update
 screen.Update=function(this,dt)
  GCW.poll(dt)
  if GCW.quit and GCW.time>GCW.quit then
   GCW.quit=nil
   ScriptCB_QuitToShell()
   return
  end
  if update then update(this,dt) end
 end
 return makeScreen(screen)
end
ScriptCB_DoFile("gc_original_sideselect")
NewIFShellScreen=makeScreen
${forceStats?`ReadDataFile("gcw_${token}_common.lvl");ScriptCB_DoFile("gcw_${token}_stats")`:''}`;
await wrapShell(path.join(system.gameDir,'data/_lvl_pc/ingame.lvl'),path.join(native.lvl,'ingame-side.lvl'),ingameWrapper,'ifs_sideselect','gc_original_sideselect');
if(forceStats){
  const statsWrapper=prelude('stats')+`
local makeScreen=NewIFShellScreen
NewIFShellScreen=function(screen)
 local enter=screen.Enter
 screen.Enter=function(this,forward)
  if enter then enter(this,forward) end
  GCW.run=false;GCW.fastAt=GCW.time+0.3;GCW.emit("STATS_READY")
 end
 screen.Update=function(this,dt)
  GCW.poll(dt)
  ${hostCommandMode?`local ready=ScriptCB_CanClientLeaveStats();if GCW.time>GCW.fastAt and ready and ready~=0 then ScriptCB_QuitFromStats();return end`:''}
  if GCW.next then
   local n=GCW.next;GCW.next=nil
   ScriptCB_SaveMissionSetup({gc_warm_plan={sequence=n.sequence,value=n.value}})
   ScriptCB_SetMissionNames(n.mission,nil)
   ScriptCB_QuitFromStats()
  end
 end
 screen.Input_Accept=function() end;screen.Input_Back=function() end
 return makeScreen(screen)
end
ScriptCB_DoFile("gc_original_stats")
NewIFShellScreen=makeScreen`;
  await wrapShell(path.join(system.gameDir,'data/_lvl_pc/common.lvl'),path.join(native.lvl,`gcw_${token}_common.lvl`),statsWrapper,'ifs_teamstats','gc_original_stats',`gcw_${token}_stats`);
  await wrapShell(path.join(system.gameDir,'data/_lvl_pc/common.lvl'),path.join(native.lvl,'common.lvl'),statsWrapper,'ifs_teamstats','gc_original_stats');
  if(process.argv.includes('--addon-stats')){
    const addon=await writableProbeAddon(native,system,'HF5');
    await wrapShell(path.join(system.gameDir,'addon/HF5/data/_lvl_pc/common.lvl'),path.join(addon,'common.lvl'),statsWrapper,'ifs_teamstats','gc_original_stats');
  }
}
await fs.copyFile(path.join(native.lvl,'ingame-side.lvl'),path.join(native.lvl,'ingame.lvl'));
const mission=prelude('unused')+`
local post=ScriptPostLoad
ScriptPostLoad=function()
 if post then post() end
 local plan=ScriptCB_LoadMissionSetup and ScriptCB_LoadMissionSetup() or {}
 local p=plan.gc_warm_plan or {}
 local world=GetWorldFilename and GetWorldFilename() or "unknown"
 local marker="LOADED_"..tostring(p.sequence or 0).."_"..tostring(p.value or 0).."_"..string.gsub(world,"[^%w]","")
 ${standbyMode?`if p.sequence==2 and world=="tat2" then marker="STANDBY_LOADED_"..tostring(GetUnitCount(1)).."_"..tostring(GetUnitCount(2)) end`:''}
 GCW.emit(marker)
 ${statsMode?`local timer=CreateTimer("gcw_finish");SetTimerValue(timer,3);GCW_TIMER=OnTimerElapse(function() GCW.emit("FINISH_TIMER");MissionVictory(1) end,timer);StartTimer(timer)`:''}
end`;
await compileLvl(mission,path.join(native.lvl,'user_script_11.lvl'));
async function command(channel,index,body){
  const name=`gcw_${token}_${channel}_${index}`,pending=path.join(native.lvl,name+'.pending');
  await compileLvl(body,pending,name);await fs.rename(pending,path.join(native.lvl,name+'.lvl'));
}
const start=Date.now(),report={label:'Isolated single-process warm-runtime feasibility',mode:hostCommandMode?'host-command':directMode?'direct':statsMode?'stats':'shell',at:new Date().toISOString(),probe:native.probe,steps:[],success:false};
const child=startNativeProbe(native.game,['/win','/nointro','/resolution','800','600','/autonet','host','/lan','/gamename','GC_Warm_Probe','/playerlimit','2','/playercount','0','/bots','1','/pregametime','0','tat2c_con','100','100']);report.pid=child.pid;
let failure;child.on('error',error=>failure=error.message);child.on('exit',code=>{failure??='Process exited: '+code;});
await atomicJson(path.join(root,'.local/warm-probe-current.json'),{pid:child.pid,...native});
console.log(JSON.stringify({label:report.label,pid:child.pid}));
async function wait(marker,timeout=45000){
  const until=Date.now()+timeout;
  while(Date.now()<until){
    if(failure)throw Error(failure);
    const receipt=(await nativeProbeReceipts(native.saves,token)).find(r=>r.text.includes('GC_WARM_PROBE|'+token+'|'+marker));
    if(receipt){
      const nativeMarker=receipt.text.match(new RegExp('GC_WARM_PROBE\\|'+token+'\\|([A-Za-z0-9_]+)'))?.[1];
      report.steps.push({marker,nativeMarker,elapsedMs:Date.now()-start});console.log(JSON.stringify(report.steps.at(-1)));return;
    }
    await new Promise(resolve=>setTimeout(resolve,300));
  }
  throw Error('No native acknowledgement: '+marker);
}
try{
  await wait('READY');
  await command('shell',1,'GCW.value=11;GCW.emit("COMMAND_1")');await wait('COMMAND_1',10000);
  await command('shell',2,'GCW.value=22;GCW.emit("COMMAND_2")');await wait('COMMAND_2',10000);
  await command('shell',3,'GCW.launch("tat2c_con",1)');await wait('LOADED_1_22');
  if(hostCommandMode){
    await command(forceStats?'stats':'game',1,'ScriptCB_SaveMissionSetup({gc_warm_plan={sequence=2,value=33}});GCW.emit("NEXT_PLAN_READY")');await wait('NEXT_PLAN_READY',10000);
    if(standbyMode)await fs.rename(path.join(native.lvl,`gcw_${token}_game_1.lvl`),path.join(native.lvl,`gcw_${token}_game_1.used`));
    await exec(path.join(root,'.local/build-check/GC.MapProbe.Loader.exe'),[root,String(child.pid),path.join(root,'.local/build-check/GC.MapProbe.dll'),standbyMode?'map:geo1c_hunt':'map:geo1c_con'],{windowsHide:true,timeout:20000});
    if(standbyMode){
      await wait('STANDBY_LOADED_0_0');
      await exec(path.join(root,'.local/build-check/GC.MapProbe.Loader.exe'),[root,String(child.pid),path.join(root,'.local/build-check/GC.MapProbe.dll'),'park'],{windowsHide:true,timeout:15000});
      const idleSeconds=process.argv.includes('--long-idle')?90:5;
      report.steps.push({marker:'PARKED_FOR_GALACTIC_CONQUEST',idleSeconds,elapsedMs:Date.now()-start});
      await new Promise(resolve=>setTimeout(resolve,idleSeconds*1000));
      if(failure)throw Error(failure);
      report.steps.push({marker:'ALIVE_BETWEEN_BATTLES',elapsedMs:Date.now()-start});
      await exec(path.join(root,'.local/build-check/GC.MapProbe.Loader.exe'),[root,String(child.pid),path.join(root,'.local/build-check/GC.MapProbe.dll'),'unpark'],{windowsHide:true,timeout:15000});
      await exec(path.join(root,'.local/build-check/GC.MapProbe.Loader.exe'),[root,String(child.pid),path.join(root,'.local/build-check/GC.MapProbe.dll'),'map:geo1c_con'],{windowsHide:true,timeout:20000});
    }
    await wait('LOADED_2_33');
  }else if(directMode){
    await command('game',1,'ScriptCB_SaveMissionSetup({gc_warm_plan={sequence=2,value=33}});ScriptCB_SetMissionNames("geo1c_con",nil);ScriptCB_EnterMission()');await wait('LOADED_2_33');
  }else if(statsMode){
    await wait('STATS_READY',process.argv.includes('--inspect')?60000:20000);
    await command('stats',1,'GCW.next={mission="geo1c_con",sequence=2,value=33}');await wait('LOADED_2_33');
  }else{
    await command('game',1,'GCW.quit=GCW.time+1');await wait('RETURNED',20000);
    await fs.rename(path.join(native.lvl,`gcw_${token}_game_1.lvl`),path.join(native.lvl,`gcw_${token}_game_1.used`));
    await command('shell',4,'GCW.value=33;GCW.launch("geo1c_con",2)');await wait('LOADED_2_33');
  }
  const worlds=report.steps.filter(s=>s.marker.startsWith('LOADED')).map(s=>s.nativeMarker?.split('_').at(-1));
  if(worlds.length!==2||worlds[0]===worlds[1]||worlds.includes('unknown'))throw Error('Different native world files not confirmed.');
  report.success=true;
}catch(error){report.error=error.message;console.log(JSON.stringify({error:report.error}));}
finally{
  // This is our child handle, never a process-name-wide game shutdown.
  if(child.exitCode===null){child.kill();await Promise.race([new Promise(resolve=>child.once('exit',resolve)),new Promise(resolve=>setTimeout(resolve,4000))]);}
  report.elapsedMs=Date.now()-start;await atomicJson(path.join(native.probe,`report-${token}.json`),report);await atomicJson(path.join(root,'.local/qa-warm-runtime.json'),report);if(report.success)await atomicJson(path.join(root,'.local/qa-warm-runtime-success.json'),report);console.log(JSON.stringify({success:report.success,elapsedMs:report.elapsedMs}));
}
if(!report.success)process.exitCode=1;
