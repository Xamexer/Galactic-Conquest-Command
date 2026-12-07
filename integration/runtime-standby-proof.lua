-- This runs after the waiting world's ScriptInit, in the mission VM. Preserve
-- the genuine profile proof but keep this acknowledgement apart from results.
local gcPreviousPost=ScriptPostLoad
ScriptPostLoad=function()
 if gcPreviousPost then gcPreviousPost() end
 -- A client returning from a completed match can apply its network bot
 -- preference after SetupTeams. Reset both quotas after that native setup.
 SetUnitCount(1,0);SetUnitCount(2,0)
 local p=GC_RUNTIME_LOAD()
 local state=ScriptCB_LoadMetagameState() or {}
 local owned=GC_STANDBY_MISSION and GC_STANDBY_MISSION.runtime==p.runtime and GC_STANDBY_MISSION.sequence==p.sequence
 state.gc_runtime_state=p.runtime.."|"..tostring(p.sequence).."|"..tostring(p.player).."|parked|"..tostring(GetUnitCount(1)).."|"..tostring(GetUnitCount(2))..(owned and "|verified" or "|wrong_mission")
 state.gc_runtime=p.runtime
 ScriptCB_SaveMetagameState(state)
 local callback=ifs_saveop_SaveMetagameDone
 ifs_saveop_SaveMetagameDone=function(success)ifs_saveop_SaveMetagameDone=callback end
 pcall(ScriptCB_StartSaveMetagame,nil,ScriptCB_tounicode("GCW_"..string.sub(p.runtime,1,12).."_"..tostring(p.sequence).."_"..tostring(p.player)))
end
