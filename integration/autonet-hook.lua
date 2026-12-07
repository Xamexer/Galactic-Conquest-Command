-- Preserve the installed shell's AutoNet implementation, then adapt the public callbacks.
local function applyGameAudio()
  local a=GC_SHELL.audio
  if a and ScriptCB_SetVolumes then ScriptCB_SetVolumes(a.music,a.sfx,a.speech,a.battleSpeech,a.total) end
end
local forceName=ScriptCB_SetNetLoginName
ScriptCB_SetNetLoginName=function(name) return forceName(ScriptCB_tounicode(GC_SHELL.nickname)) end
local netDefaults=ScriptCB_SetNetGameDefaults
ScriptCB_SetNetGameDefaults=function(prefs)
  if GC_SHELL.spacePoints then prefs.iASSScoreLimit=GC_SHELL.spacePoints end
  prefs.bAutoAssignTeams=false
  prefs.bHeroesEnabled=false
  return netDefaults(prefs)
end
local profileAttempted=false
local profileLoaded=false
local function prepareMission()
  if GC_SHELL.units and ScriptCB_SaveMissionSetup then
    ScriptCB_SaveMissionSetup({units=GC_SHELL.units,world=GC_SHELL.world})
  end
  if ScriptCB_SetPlayerSide then pcall(ScriptCB_SetPlayerSide,GC_SHELL.faction,0) end
  if ScriptCB_MetagameSetSide then pcall(ScriptCB_MetagameSetSide,0,GC_SHELL.faction) end
end
local makeScreen=NewIFShellScreen
NewIFShellScreen=function(template)
local enter=template.Enter
local update=template.Update
template.Enter=function(this,forward)
  -- Returning from LoadProfile must not run AutoNet.Enter again: that resets
  -- state to 1 and the next dedicated-login step discards the loaded controls.
  if this.gc_profilePending then
    this.gc_profilePending=false
    this.state=4
    if profileLoaded then prepareMission() else this.gc_profileFailed=true end
    return
  end
  enter(this,forward)
  prepareMission()
end
template.Update=function(this,dt)
  if this.gc_profilePending or this.gc_profileFailed then return end
  -- The stock unattended path waits a full second between every menu state.
  -- Keep asynchronous login/profile callbacks intact; poll the network lobby
  -- at a modest rate instead of adding those fixed waits to every battle.
  this.timer=math.min(this.timer or 0,0.15)
  -- Dedicated login in state 3 resets the active profile. Load controls after
  -- that step, before state 4 starts the multiplayer session.
  if this.state==4 and not profileAttempted then
    profileAttempted=true
    if GC_SHELL.profile then
      this.gc_profilePending=true
      ifs_saveop.doOp="LoadProfile"
      ifs_saveop.profile1=ScriptCB_tounicode(GC_SHELL.profile)
      ifs_saveop.profile2=nil
      ifs_saveop.OnSuccess=function()
        profileLoaded=true
        applyGameAudio()
        GC_PROFILE_EVIDENCE={runtime=GC_SHELL.runtime,nonce=GC_SHELL.nonce,proof="GC_CONTROL_OK_" .. (GC_SHELL.profileFile or GC_SHELL.profile)}
        if ScriptCB_SaveMetagameState then
          ScriptCB_SaveMetagameState({gc_nonce=GC_SHELL.nonce,gc_runtime=GC_SHELL.runtime,gc_control_proof=GC_PROFILE_EVIDENCE.proof})
        end
        prepareMission();ScriptCB_PopScreen()
      end
      ifs_saveop.OnCancel=function() ScriptCB_PopScreen() end
      ScriptCB_PushScreen("ifs_saveop")
      return
    end
  end
  if this.state==4 then prepareMission() end
  update(this,dt)
  if ifs_login_listbox_contents then ifs_login_listbox_contents[1]={showstr=ScriptCB_tounicode(GC_SHELL.nickname)} end
end
return makeScreen(template)
end
ScriptCB_DoFile("gc_original_autonet")
NewIFShellScreen=makeScreen
