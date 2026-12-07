-- Isolated native experiment. Never loaded by the production battle bridge.
GCW=GCW or {sequence=1,time=0}
function GCW.emit(marker)
  local value="GC_WARM_PROBE|"..GCW_TOKEN.."|"..marker
  ScriptCB_SaveMetagameState({gc_warm_probe=value})
  local callback=ifs_saveop_SaveMetagameDone
  ifs_saveop_SaveMetagameDone=function(success) ifs_saveop_SaveMetagameDone=callback end
  pcall(ScriptCB_StartSaveMetagame,nil,ScriptCB_tounicode("GCW_"..GCW_TOKEN.."_"..marker))
end
function GCW.poll(dt)
  GCW.time=GCW.time+(dt or 0)
  if GCW.time<(GCW.nextPoll or 0) then return end
  GCW.nextPoll=GCW.time+0.25
  local name=GCW_CHANNEL..tostring(GCW.sequence)
  local exists=ScriptCB_IsFileExist and ScriptCB_IsFileExist(name..".lvl")
  if exists and exists~=0 then
    ReadDataFile(name..".lvl")
    ScriptCB_DoFile(name)
    GCW.sequence=GCW.sequence+1
  end
end
