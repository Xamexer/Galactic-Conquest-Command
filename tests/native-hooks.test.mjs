import {test} from 'node:test';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const exec=promisify(execFile);
async function lua(source){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'gc-native-hook-'));
  try{const file=path.join(dir,'test.lua');await fs.writeFile(file,source);await exec(path.join(root,'tools/lua50/lua50.exe'),[file],{cwd:root,windowsHide:true,timeout:5000});}
  finally{await fs.rm(dir,{recursive:true,force:true});}
}

test('mission reload reapplies quiet captain music and reduced effects instead of inheriting the previous profile mix',{skip:process.platform!=='win32'},async()=>lua(`
GC_PLAN={id="audio",nonce="nativeaudio",player=0,team=1,kind="space",audio={music=1,sfx=5,speech=5,battleSpeech=4,total=8}}
local values=nil
io=nil
ScriptCB_SetVolumes=function(m,s,v,b,t)values={m,s,v,b,t}end
dofile("integration/battle-hook.lua");ScriptPostLoad()
assert(values[1]==1 and values[2]==5 and values[3]==5 and values[4]==4 and values[5]==8)
GC_RESET_HOOK();GC_PLAN={id="second",nonce="newaudio",player=1,team=1,kind="space",audio={music=0,sfx=5,speech=5,battleSpeech=4,total=8}}
dofile("integration/battle-hook.lua");ScriptPostLoad();assert(values[1]==0 and values[2]==5)
`));

test('orbit clock starts at a human spawn, resolves the actual leader and uses tied-score overtime',{skip:process.platform!=='win32'},async()=>lua(`
GC_PLAN={id="orbit",nonce="spaceclock",player=0,team=1,kind="space",spacePoints=60,spaceSeconds=360}
local seconds,running,hud,spawn,elapsed,winner,points,stopped=0,false,false,nil,nil,nil,{9,9},false
SpaceAssaultGetScoreLimit=function() return 180 end
MissionVictory=function(team) winner=team end
CreateTimer=function(name) return name end
SetTimerValue=function(timer,value) seconds=value end
StartTimer=function() running=true end
StopTimer=function() stopped=true end
SetMissionTimer=function() hud=true end
OnCharacterSpawn=function(callback) spawn=callback;return callback end
OnTimerElapse=function(callback,timer) elapsed=callback;return callback end
IsCharacterHuman=function(character) return character==42 end
GetTeamPoints=function(team) return points[team] end
io=nil
dofile("integration/battle-hook.lua")
assert(SpaceAssaultGetScoreLimit()==60)
ScriptPostLoad()
assert(seconds==360 and not running,"Loading must not consume battle time")
spawn(7);assert(not running,"Bots must not start the timer")
spawn(42);assert(running and hud)
elapsed();assert(winner==nil and seconds==1,"A tie must use overtime, not an invented winner")
points[2]=10;elapsed();assert(winner==2 and stopped)
local released=0
ReleaseTimerElapse=function()released=released+1 end
ReleaseCharacterSpawn=function()released=released+1 end
DestroyTimer=function()released=released+1 end
GC_RESET_HOOK();assert(released==0 and GC_SPACE_TIMER==nil,"Expired native timer handles must not be accessed after world unload")
assert(SpaceAssaultGetScoreLimit()==180,"Warm reload must release the previous score wrapper")
`));

test('waiting world initializes ground pools and clears prior space setup before loading geometry',{skip:process.platform!=='win32'},async()=>lua(`
local pools,setup,space,loaded={},nil,true,false
ScriptCB_DoFile=function()end
SpaceAssaultEnable=function(value)space=value end
ScriptCB_SaveMissionSetup=function(value)setup=value end
SetMemoryPoolSize=function(name,count)pools[name]=count end
SetupTeams=function()end
GC_RUNTIME_LOAD=function()return{runtime="own",sequence=2}end
ReadDataFile=function(file)
 if file=="TAT\\\\tat2.lvl" then
  assert(not space and setup.world=="tat" and setup.units.rep.soldier)
  assert(pools.BaseHint==325 and pools.Obstacle==667 and pools.UnitController==50 and pools.Weapon==128)
  loaded=true
 end
end
dofile("integration/runtime-standby.lua");ScriptInit()
assert(loaded and GC_STANDBY_MISSION.runtime=="own")
`));
test('fleet reserves and simultaneous counts are applied per campaign team even with reversed native teams',{skip:process.platform!=='win32'},async()=>lua(`
local tickets,counts={},{}
GC_PLAN={id="fleet",nonce="n",player=0,team=1,kind="ground",teamTickets={73,240},unitCounts={12,24},factions={"all","imp"},allowed={{soldier=true},{soldier=true}},garrison={false,false}}
SetTeamName=function() end
SetReinforcementCount=function(team,count) tickets[team]=count end
SetUnitCount=function(team,count) counts[team]=count end
io=nil
dofile("integration/battle-hook.lua")
SetTeamName(1,"imp");SetTeamName(2,"all")
SetUnitCount(1,16);SetUnitCount(2,16);SetUnitCount(3,8)
ScriptPostLoad()
assert(tickets[2]==73 and tickets[1]==240,"Fleet reserves went to the wrong native faction")
assert(counts[2]==12 and counts[1]==24 and counts[3]==8,"Tier counts or neutral population were lost")
`));

test('controller profile loads after dedicated login and returning to AutoNet preserves state four',{skip:process.platform!=='win32'},async()=>lua(`
GC_SHELL={profile="Player",profileFile="Player1_gamepad",nonce="nonce",faction="rep"}
ifs_saveop={}
local screen,enters,connections,saved,pushed= nil,0,0,nil,false
ScriptCB_SetNetLoginName=function() end
ScriptCB_SetNetGameDefaults=function() end
ScriptCB_tounicode=function(v)return v end
ScriptCB_SaveMetagameState=function(value)saved=value end
ScriptCB_PushScreen=function(name)pushed=name end
ScriptCB_PopScreen=function()screen.Enter(screen,false)end
NewIFShellScreen=function(value)return value end
ScriptCB_DoFile=function()
 screen=NewIFShellScreen({Enter=function(this)enters=enters+1;this.state=1 end,Update=function(this)
  if this.state==3 then this.state=4 elseif this.state==4 then connections=connections+1 end
 end})
end
dofile("integration/autonet-hook.lua")
screen.Enter(screen,true);assert(enters==1)
screen.state=3;screen.Update(screen,.1);assert(screen.state==4 and not pushed)
screen.Update(screen,.1);assert(pushed=="ifs_saveop" and ifs_saveop.profile1=="Player")
assert(connections==0,"Network started before the controller profile was loaded")
ifs_saveop.OnSuccess()
assert(enters==1 and screen.state==4,"Returning from profile load reset the dedicated-login state")
assert(saved.gc_control_proof=="GC_CONTROL_OK_Player1_gamepad")
assert(GC_PROFILE_EVIDENCE.proof==saved.gc_control_proof and GC_PROFILE_EVIDENCE.nonce=="nonce")
screen.Update(screen,.1);assert(connections==1)
`));

test('space unlimited-ticket sentinels do not erase native receipts',{skip:process.platform!=='win32'},async()=>lua(`
GC_PLAN={id="battle",nonce="n",player=0,team=1,kind="space"}
local saved
io=nil
GetReinforcementCount=function()return -1 end
ScriptCB_SaveMetagameState=function(value)saved=value end
ScriptCB_StartSaveMetagame=function()end
ScriptCB_tounicode=function(v)return v end
MissionVictory=function()end
dofile("integration/battle-hook.lua")
MissionVictory(1)
assert(saved.gc_receipt=="n|battle|result|1|0|0|0")
`));

test('mandatory class fills the unlocked roster budget without breaking specialist maxima',{skip:process.platform!=='win32'},async()=>lua(`
GC_PLAN={id="b",nonce="n",player=0,team=1,kind="ground",unitCounts={24,16},factions={"rep","cis"},allowed={{soldier=true,assault=true},{pilot=true}}}
local added={}
SetTeamName=function()end
AddUnitClass=function(team,class,minimum,maximum)added[class]={minimum,maximum}end
SetupTeams=function(teams)for faction,definition in pairs(teams)do SetTeamName(definition.team,faction);for _,role in ipairs({"soldier","assault","sniper","pilot","marine"})do local v=definition[role];if v then AddUnitClass(definition.team,v[1],v[2],v[3])end end end end
io=nil
dofile("integration/battle-hook.lua")
SetupTeams({rep={team=1,soldier={"rep_inf_rifleman",15,15},assault={"rep_inf_rocketeer",1,4},sniper={"rep_inf_sniper",1,4}},cis={team=2,pilot={"cis_inf_pilot",26},marine={"cis_inf_marine",6}}})
assert(added.rep_inf_rifleman[1]==23 and added.rep_inf_rifleman[2]==24)
assert(added.rep_inf_rocketeer[1]==1 and added.rep_inf_rocketeer[2]==4)
assert(not added.rep_inf_sniper and not added.cis_inf_marine)
assert(added.cis_inf_pilot[1]==16 and added.cis_inf_pilot[2]==16)
`));
test('actual Lua hook requires separate mod unlocks even when regular elite roles are owned',{skip:process.platform!=='win32'},async()=>lua(`
local classes,properties={},{}
GC_PLAN={id="battle",nonce="nonce",player=0,team=1,allowed={{soldier=true,officer=true,special=true},{soldier=true,officer=true,special=true}},classUnlocks={rep_inf_ep3_commander="cody",cis_inf_commando="bx-commando"}}
AddUnitClass=function(team,class) table.insert(classes,class) end
SetClassProperty=function(class,name,value) properties[class]=value end
io=nil
dofile("integration/battle-hook.lua")
AddUnitClass(1,"rep_inf_ep3_commander");AddUnitClass(2,"cis_inf_commando")
assert(table.getn(classes)==0,"Regular elite unlocked extra mod classes for free")
GC_PLAN.allowed[1].cody=true;GC_PLAN.allowed[2]["bx-commando"]=true
AddUnitClass(1,"rep_inf_ep3_commander");AddUnitClass(2,"cis_inf_commando")
assert(table.getn(classes)==2 and properties.rep_inf_ep3_commander==0 and properties.cis_inf_commando==0,"Purchased additional class stayed locked")
AddUnitClass(2,"rep_inf_ep3_commander")
assert(table.getn(classes)==2,"Extra class crossed campaign factions")
`));
test('actual Lua hook maps reversed native factions to the correct roster, bonus and result',{skip:process.platform!=='win32'},async()=>lua(`
local classes,bonuses,counts={}, {}, {[1]=11,[2]=22}
local saved,side,victory
GC_PLAN={id="battle",nonce="nonce",player=0,team=1,faction="all",kind="ground",tickets=75,unitCount=8,factions={"all","imp"},allowed={{soldier=true,sniper=true},{soldier=true}},nativeBonus={[1]="bacta"},garrison={false,false}}
SetTeamName=function() end
GetReinforcementCount=function(team) return counts[team] end
SetReinforcementCount=function(team,count) counts[team]=count end
AddUnitClass=function(team,class) table.insert(classes,{team,class}) end
SetUnitCount=function() end
ScriptCB_SetPlayerSide=function(team) side=team end
ActivateBonus=function(team,bonus) table.insert(bonuses,{team,bonus}) end
ScriptCB_SaveMetagameState=function(state) saved=state end
ScriptCB_StartSaveMetagame=function() return true end
ScriptCB_tounicode=function(s) return s end
MissionVictory=function(team) victory=team end
io=nil
dofile("integration/battle-hook.lua")
SetTeamName(1,"imp");SetTeamName(2,"all")
AddUnitClass(1,"imp_inf_sniper");AddUnitClass(2,"all_inf_sniper")
assert(table.getn(classes)==1 and classes[1][1]==2,"Locked native team got a sniper")
ScriptPostLoad()
assert(side=="all" and saved.gc_nativeTeam==2,"Player-side API requires the faction code")
assert(bonuses[1][1]==2 and bonuses[1][2]=="bacta","Bonus affected the opponent")
counts[1]=11;counts[2]=22;MissionVictory(2)
assert(victory==2,"Native winner must not be changed")
assert(saved.gc_receipt=="nonce|battle|result|1|22|11|0","Campaign winner or tickets were reversed")
`));
test('actual team UI hook reads the current mission mapping and retains it in its receipt',{skip:process.platform!=='win32'},async()=>lua(`
GC_UI={team=1,faction="all",nonce="current",id="battle",player=0}
local saved={gc_nonce="current",gc_nativeTeam=2}
local screen,entered
ScriptCB_LoadMetagameState=function() return saved end
ScriptCB_SaveMetagameState=function(state) saved=state end
ScriptCB_StartSaveMetagame=function() end
ScriptCB_tounicode=function(s) return s end
ScriptCB_SetPlayerSide=function() error("The hook must preserve native team selection") end
SetCurButton=function() error("The hook must preserve native button selection") end
NewIFShellScreen=function(template) return template end
ScriptCB_DoFile=function() screen=NewIFShellScreen({Enter=function() entered=true end}) end
dofile("integration/side-hook.lua")
local a,b,c,d=ScriptCB_GetSideSelectButtonSetting()
assert(a==0 and b==2 and c==0 and d==0,"Wrong faction offered")
screen.Enter(screen,true)
assert(entered,"Original native Enter callback was skipped")
assert(saved.gc_nonce=="current" and saved.gc_nativeTeam==2,"Mapping lost in team receipt")
saved={gc_nonce="old-battle",gc_nativeTeam=2}
dofile("integration/side-hook.lua")
local first,second=ScriptCB_GetSideSelectButtonSetting()
assert(first==2 and second==0,"Old mission metadata must not select a team")
`));
test('native defeat callbacks produce the opposing campaign winner once',{skip:process.platform!=='win32'},async()=>lua(`
GC_PLAN={id="battle",nonce="nonce",player=0,team=1,faction="all",kind="ground",tickets=50,factions={"all","imp"},allowed={{soldier=true},{soldier=true}},garrison={false,false}}
local saved,defeated,writes
writes=0
SetTeamName=function() end
GetReinforcementCount=function(team) if team==1 then return 0 else return 17 end end
ScriptCB_SaveMetagameState=function(state) saved=state end
ScriptCB_StartSaveMetagame=function() writes=writes+1 end
ScriptCB_tounicode=function(s) return s end
MissionVictory=function() end
MissionDefeat=function(team) defeated=team end
io=nil
dofile("integration/battle-hook.lua")
SetTeamName(1,"imp");SetTeamName(2,"all")
MissionDefeat(1);MissionVictory(2)
assert(defeated==1 and writes==1,"Native defeat changed or result emitted twice")
assert(saved.gc_receipt=="nonce|battle|result|1|17|0|0","Defeat winner or native team order is wrong")
`));
test('mod classes use their mission role and unknown extra classes do not become free infantry',{skip:process.platform!=='win32'},async()=>lua(`
GC_PLAN={id="battle",nonce="nonce",player=0,team=1,factions={"rep","cis"},allowed={{soldier=true},{soldier=true}}}
local added={}
SetTeamName=function() end
AddUnitClass=function(team,class) table.insert(added,{team,class}) end
SetupTeams=function(teams)
  for faction,definition in pairs(teams) do
    SetTeamName(definition.team,faction)
    for key,value in pairs(definition) do if type(value)=="table" then AddUnitClass(definition.team,value[1]) end end
  end
end
io=nil
dofile("integration/battle-hook.lua")
SetupTeams({rep={team=1,soldier={"x_custom_odel"}},cis={team=2,assault={"x_custom_odel"}}})
GC_PLAN.allowed[1].special=true
AddUnitClass(1,"rep_inf_ep3_jettrooper")
AddUnitClass(1,"x_unknown_extra")
assert(table.getn(added)==1 and added[1][1]==1 and added[1][2]=="x_custom_odel","Locked mod role or unknown extra bypassed the roster")
`));
test('actual shell hook applies the space score through native game preferences',{skip:process.platform!=='win32'},async()=>lua(`
GC_SHELL={nickname="Player 1",spacePoints=100,faction="rep",world="tat",units={rep={soldier=true},cis={soldier=true}}}
local saved,setup,side,screen
ScriptCB_SetNetLoginName=function() end
ScriptCB_SetNetGameDefaults=function(prefs) saved=prefs end
ScriptCB_SaveMissionSetup=function(value) setup=value end
ScriptCB_SetPlayerSide=function(faction) side=faction end
NewIFShellScreen=function(t) return t end
ScriptCB_DoFile=function() screen=NewIFShellScreen({Enter=function() end,Update=function() end}) end
dofile("integration/autonet-hook.lua")
ScriptCB_SetNetGameDefaults({unrelated=true})
assert(saved.iASSScoreLimit==100 and saved.unrelated,"Native space score not applied")
assert(saved.bAutoAssignTeams==false,"Server must allow the assigned team choice")
assert(saved.bHeroesEnabled==false,"Unpurchased heroes must not enter the loadout")
screen.Enter(screen,true)
assert(setup.world=="tat" and setup.units.rep.soldier and setup.units.cis.soldier and side=="rep","Original mission setup or faction preference missing")
`));

test('a warm side menu refreshes team restrictions while retaining only the same-runtime controller proof',{skip:process.platform!=='win32'},async()=>lua(`
GC_UI={team=1,nonce="first",id="a",player=0,runtime="session"}
local plan=GC_UI
GC_RELOAD_UI=function()return plan end
local state={gc_nonce="first",gc_runtime="session",gc_nativeTeam=2,gc_control_proof="GC_CONTROL_OK_Profile"}
ScriptCB_LoadMetagameState=function()return state end
ScriptCB_SaveMetagameState=function(s)state=s end
ScriptCB_StartSaveMetagame=function()end
ScriptCB_tounicode=function(s)return s end
NewIFShellScreen=function(t)return t end
ScriptCB_DoFile=function()screen=NewIFShellScreen({Enter=function()end})end
dofile("integration/side-hook.lua")
local a,b=ScriptCB_GetSideSelectButtonSetting();assert(a==0 and b==2)
plan={team=1,nonce="standby",id="b",player=0,runtime="session",kind="standby"}
local a,b,c,d=ScriptCB_GetSideSelectButtonSetting();assert(a==0 and b==0 and c==0 and d==0)
plan={team=1,nonce="next",id="c",player=0,runtime="session",kind="ground"}
local a,b=ScriptCB_GetSideSelectButtonSetting();assert(a==2 and b==0,"old mission's reversed numeric teams were reused")
screen.Enter(screen,true)
assert(state.gc_nonce=="next" and state.gc_control_proof=="GC_CONTROL_OK_Profile","real controller proof was lost between maps")
plan={team=2,nonce="foreign",id="d",player=0,runtime="different"};screen.Enter(screen,true)
assert(state.gc_control_proof==nil,"a different runtime inherited an unrelated profile proof")
`));

test('standby clears client network quotas after native postload and acknowledges zero units without reporting a result',{skip:process.platform!=='win32'},async()=>lua(`
local counts,state={0,0},{gc_control_proof="GC_CONTROL_OK_Profile"}
ScriptPostLoad=function()counts={28,28}end
SetUnitCount=function(team,n)counts[team]=n end
GetUnitCount=function(team)return counts[team]end
GC_RUNTIME_LOAD=function()return {runtime="own",sequence=2,player=1}end
GC_STANDBY_MISSION={runtime="own",sequence=2}
ScriptCB_LoadMetagameState=function()return state end
ScriptCB_SaveMetagameState=function(s)state=s end
ScriptCB_StartSaveMetagame=function()end
ScriptCB_tounicode=function(s)return s end
MissionVictory=function()error("Standby must not resolve a campaign battle")end
dofile("integration/runtime-standby-proof.lua")
ScriptPostLoad()
assert(state.gc_runtime_state=="own|2|1|parked|0|0|verified")
assert(state.gc_control_proof=="GC_CONTROL_OK_Profile" and state.gc_receipt==nil)
GC_STANDBY_MISSION.sequence=1;ScriptPostLoad()
assert(state.gc_runtime_state=="own|2|1|parked|0|0|wrong_mission")
`));

test('retained mission globals replace old roster and ticket wrappers without undoing the next native postload',{skip:process.platform!=='win32'},async()=>lua(`
local added,tickets,counts,saved,released={},{},{},nil,nil
io=nil
SetTeamName=function()end
SetUnitCount=function(team,n)counts[team]=n end
SetReinforcementCount=function(team,n)tickets[team]=n end
GetReinforcementCount=function(team)return tickets[team] or 0 end
AddUnitClass=function(team,class)table.insert(added,class)end
SetupTeams=function(teams)for faction,d in pairs(teams)do SetTeamName(d.team,faction);for _,role in ipairs({"soldier","assault","officer"})do local c=d[role];if c then AddUnitClass(d.team,c[1],c[2],c[3])end end end end
ScriptCB_SaveMetagameState=function(s)saved=s end
ScriptCB_StartSaveMetagame=function()end
ScriptCB_tounicode=function(s)return s end
OnTicketCountChange=function()return "old-event"end
ReleaseTicketCountChange=function(handle)released=handle end
GC_PLAN={id="old",nonce="old",team=1,player=0,kind="ground",factions={"rep","cis"},allowed={{soldier=true,assault=true},{soldier=true}},teamTickets={150,150},unitCounts={24,24},garrison={false,false}}
dofile("integration/battle-hook.lua");ScriptPostLoad()
local firstWrapper=AddUnitClass
dofile("integration/battle-hook.lua");assert(AddUnitClass==firstWrapper,"the same plan must not wrap twice")
local entered=0
ScriptPostLoad=function()entered=entered+1 end
GC_PLAN={id="new",nonce="new",team=1,player=0,kind="ground",factions={"rep","cis"},allowed={{soldier=true,officer=true},{soldier=true}},teamTickets={73,111},unitCounts={8,12},garrison={false,false}}
dofile("integration/battle-hook.lua")
SetupTeams({rep={team=1,soldier={"rep_inf_rifleman",8,8},assault={"rep_inf_rocketeer",1,4},officer={"rep_inf_officer",1,4}},cis={team=2,soldier={"cis_inf_rifleman",12,12}}})
ScriptPostLoad()
assert(table.getn(added)==3 and added[2]=="rep_inf_officer","old restrictions blocked a newly unlocked class")
assert(tickets[1]==73 and tickets[2]==111 and counts[1]==8 and counts[2]==12)
assert(entered==1 and released=="old-event","new native postload or old event cleanup was lost")
assert(saved.gc_nonce=="new" and string.find(saved.gc_receipt,"|new|loaded|"),"loaded receipt belongs to the previous battle")
`));

test('a cleared native metagame state can use the genuine UI profile callback cache only in its own runtime',{skip:process.platform!=='win32'},async()=>lua(`
GC_UI={team=1,nonce="next",id="b",player=0,runtime="own"}
GC_PROFILE_EVIDENCE={runtime="own",nonce="first",proof="GC_CONTROL_OK_Profile"}
local state={}
GC_RELOAD_UI=function()return GC_UI end
ScriptCB_LoadMetagameState=function()return state end
ScriptCB_SaveMetagameState=function(s)state=s end
ScriptCB_StartSaveMetagame=function()end
ScriptCB_tounicode=function(s)return s end
NewIFShellScreen=function(t)return t end
ScriptCB_DoFile=function()screen=NewIFShellScreen({Enter=function()end})end
dofile("integration/side-hook.lua");screen.Enter(screen,true)
assert(state.gc_control_proof=="GC_CONTROL_OK_Profile" and state.gc_nonce=="next")
GC_UI={team=1,nonce="first",id="c",player=0,runtime="foreign"};state={}
dofile("integration/side-hook.lua");screen.Enter(screen,true)
assert(state.gc_control_proof==nil,"even a matching nonce cannot import another runtime's evidence")
`));

test('native team receipt observes the active profile rather than inventing a new load callback',{skip:process.platform!=='win32'},async()=>lua(`
GC_UI={team=1,nonce="next",id="b",player=0,runtime="own"}
local state={}
ScriptCB_GetProfileName=function(index)assert(index==1);return "Player"end
ScriptCB_ununicode=function(s)return s end
ScriptCB_LoadMetagameState=function()return state end
ScriptCB_SaveMetagameState=function(s)state=s end
ScriptCB_StartSaveMetagame=function()end
ScriptCB_tounicode=function(s)return s end
NewIFShellScreen=function(t)return t end
ScriptCB_DoFile=function()screen=NewIFShellScreen({Enter=function()end})end
dofile("integration/side-hook.lua");screen.Enter(screen,true)
assert(state.gc_active_profile=="GC_ACTIVE_PROFILE|506c61796572|END")
assert(state.gc_control_proof==nil,"observation must not fabricate a LoadProfile success")
`));
