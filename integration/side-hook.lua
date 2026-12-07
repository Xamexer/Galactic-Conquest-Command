-- Runs in the in-game UI VM, where native player-side callbacks are available.
local signalled=false
local nativeTeam=GC_UI.team
local controlProof=nil
local function activeProfileStamp()
  if not ScriptCB_GetProfileName or not ScriptCB_ununicode then return nil end
  local ok,name=pcall(function()return ScriptCB_ununicode(ScriptCB_GetProfileName(1))end)
  if not ok or type(name)~="string" or string.len(name)==0 or string.len(name)>120 then return nil end
  local out={}
  for i=1,string.len(name) do table.insert(out,string.format("%02x",string.byte(name,i))) end
  return "GC_ACTIVE_PROFILE|"..table.concat(out).."|END"
end
local function resolveTeam()
  if GC_RELOAD_UI then
    local plan=GC_RELOAD_UI()
    if plan and plan.nonce~=GC_UI.nonce then GC_UI=plan;nativeTeam=plan.team;signalled=false;controlProof=nil end
  end
  if ScriptCB_LoadMetagameState then
    local ok,state=pcall(ScriptCB_LoadMetagameState)
    if ok and type(state)=="table" and (state.gc_nonce==GC_UI.nonce or GC_UI.runtime and state.gc_runtime==GC_UI.runtime) then controlProof=state.gc_control_proof;if state.gc_nonce==GC_UI.nonce and (state.gc_nativeTeam==1 or state.gc_nativeTeam==2) then nativeTeam=state.gc_nativeTeam end end
  end
  -- Native map transitions may clear the serialized state. This UI-VM cache
  -- exists only after LoadProfile.OnSuccess in this same running process.
  if not controlProof and GC_PROFILE_EVIDENCE and ((GC_UI.runtime and GC_PROFILE_EVIDENCE.runtime==GC_UI.runtime) or (not GC_UI.runtime and GC_PROFILE_EVIDENCE.nonce==GC_UI.nonce)) then controlProof=GC_PROFILE_EVIDENCE.proof end
  return nativeTeam
end
-- Only the assigned team is offered, including the controller navigation path.
ScriptCB_GetSideSelectButtonSetting=function()
  local team=resolveTeam()
  if GC_UI.kind=="standby" then return 0,0,0,0 end
  if team==1 then return 2,0,0,0 else return 0,2,0,0 end
end
local makeScreen=NewIFShellScreen
NewIFShellScreen=function(template)
local enter=template.Enter
template.Enter=function(this,forward)
  enter(this,forward)
  resolveTeam()
  if GC_UI.kind=="standby" then return end
  -- The original menu selects its only enabled button. The player confirms with A.
  if not signalled then
    signalled=true
    ScriptCB_SaveMetagameState({gc_receipt=GC_UI.nonce .. "|" .. GC_UI.id .. "|team|0|0|0|" .. tostring(GC_UI.player),gc_nonce=GC_UI.nonce,gc_runtime=GC_UI.runtime,gc_nativeTeam=nativeTeam,gc_control_proof=controlProof,gc_active_profile=activeProfileStamp()})
    local previous=ifs_saveop_SaveMetagameDone
    ifs_saveop_SaveMetagameDone=function(success) ifs_saveop_SaveMetagameDone=previous end
    pcall(ScriptCB_StartSaveMetagame,nil,ScriptCB_tounicode("GC_" .. string.sub(GC_UI.nonce,1,8) .. "_" .. tostring(GC_UI.player) .. "_team"))
  end
end
return makeScreen(template)
end
ScriptCB_DoFile("gc_original_sideselect")
NewIFShellScreen=makeScreen
