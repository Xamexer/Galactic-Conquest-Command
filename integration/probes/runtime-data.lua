-- A new resource name for every command avoids BF2's loaded-resource cache.
local gcDataSequence=0
local gcDataPlan=nil
function GC_RUNTIME_LOAD()
  local advanced=false
  while gcDataSequence<4096 do
    local nextName=GC_RUNTIME_PREFIX..tostring(gcDataSequence+1)
    local exists=ScriptCB_IsFileExist(nextName..".lvl")
    if not exists or exists==0 then break end
    gcDataSequence=gcDataSequence+1;advanced=true
  end
  if advanced then
    local name=GC_RUNTIME_PREFIX..tostring(gcDataSequence)
    ReadDataFile(name..".lvl");ScriptCB_DoFile(name)
    gcDataPlan=GC_RUNTIME_DATA
  end
  return gcDataPlan
end
