-- Galactic Conquest Command: injected into Nucleus copies only.
-- Lua 5.0, floats, little endian, 32-bit size_t. No files from existing mods are replaced.
local gc = GC_PLAN
if gc and GC_RESET_HOOK and GC_HOOK_NONCE~=gc.nonce then GC_RESET_HOOK() end
if gc and not GC_HOOK_ACTIVE then
  GC_HOOK_ACTIVE = true
  GC_HOOK_NONCE=gc.nonce
  local names={"SetupTeams","SetTeamName","SetUnitCount","MissionVictory","MissionDefeat","AddUnitClass","ScriptPostLoad","SpaceAssaultGetScoreLimit"}
  local bases,installed={},{}
  for _,name in ipairs(names) do bases[name]=_G[name] end
  -- Some completed-match paths retain globals while rebuilding the native
  -- mission functions. Restore only wrappers that are still ours; never undo
  -- a new mission's ScriptPostLoad or chain old roster/ticket filters.
  GC_RESET_HOOK=function()
    for _,name in ipairs(names) do if _G[name]==installed[name] then _G[name]=bases[name] end end
    if GC_TICKET_HANDLER and ReleaseTicketCountChange then pcall(ReleaseTicketCountChange,GC_TICKET_HANDLER) end
    GC_TICKET_HANDLER=nil;GC_HOOK_ACTIVE=nil;GC_HOOK_NONCE=nil;GC_RESET_HOOK=nil
    -- BF2 destroys a world's timers and native event handles on unload. Lua
    -- globals can survive longer; calling DestroyTimer on that expired native
    -- handle during the next world's bootstrap can crash outside Lua pcall.
    GC_SPACE_ELAPSE=nil;GC_SPACE_SPAWN=nil;GC_SPACE_TIMER=nil
  end
  if gc.kind=="space" and gc.spacePoints and SpaceAssaultGetScoreLimit then
    SpaceAssaultGetScoreLimit=function() return gc.spacePoints end
  end
  if gc.runtime and ScriptCB_SaveMissionSetup then
    local units={}
    for team,code in pairs(gc.factions or {}) do units[code]=gc.allowed[team] end
    ScriptCB_SaveMissionSetup({units=units,world=gc.world or (gc.kind=="space" and "spa" or "ground")})
  end
  local nativeByCampaign={1,2}
  local campaignByNative={1,2}
  local classRoles={}
  local classMinima={}
  local setupTeams=SetupTeams
  if setupTeams then
    SetupTeams=function(teams)
      for faction,definition in pairs(teams) do
        if type(definition)=="table" and type(definition.team)=="number" then
          local roles=classRoles[definition.team] or {}
          classRoles[definition.team]=roles
          for _,role in ipairs({"soldier","assault","sniper","engineer","officer","special","pilot","marine"}) do
            local entry=definition[role]
            local class=type(entry)=="table" and entry[1] or entry
            if type(class)=="string" then roles[string.lower(class)]=role end
          end
          local campaign=definition.team
          for index,code in pairs(gc.factions or {}) do if string.lower(faction)==code then campaign=index end end
          local allowed=gc.allowed and gc.allowed[campaign]
          local count=gc.unitCounts and gc.unitCounts[campaign] or gc.unitCount
          if count and allowed then
            local minima,remaining={},count
            local mandatory=definition.soldier and "soldier" or "pilot"
            for _,role in ipairs({"assault","sniper","engineer","officer","special","marine"}) do
              local entry=definition[role]
              if allowed[role] and type(entry)=="table" then
                local amount=math.min(entry[2] or 0,math.max(0,remaining-1))
                minima[string.lower(entry[1])]=amount;remaining=remaining-amount
              end
            end
            local base=definition[mandatory]
            if type(base)=="table" then minima[string.lower(base[1])]=remaining end
            classMinima[definition.team]=minima
          end
        end
      end
      return setupTeams(teams)
    end
  end
  -- Maps define their own numeric team order (e.g. Hoth: IMP=1, ALL=2).
  -- SetupTeams calls SetTeamName before registering its classes.
  local setTeamName=SetTeamName
  if setTeamName and gc.factions then
    SetTeamName=function(team,faction)
      for campaign,code in pairs(gc.factions) do
        if string.lower(faction)==code then
          nativeByCampaign[campaign]=team
          campaignByNative[team]=campaign
        end
      end
      return setTeamName(team,faction)
    end
  end
  local function emit(kind, winner)
    local a, b = 0, 0
    if gc.kind == "ground" and GetReinforcementCount then a = math.max(0,GetReinforcementCount(nativeByCampaign[1]) or 0); b = math.max(0,GetReinforcementCount(nativeByCampaign[2]) or 0) end
    local campaignWinner=campaignByNative[winner] or 0
    local receipt = gc.nonce .. "|" .. gc.id .. "|" .. kind .. "|" .. tostring(campaignWinner) .. "|" .. tostring(a) .. "|" .. tostring(b) .. "|" .. tostring(gc.player)
    if io and io.open then
      local f = io.open(gc.output, "a")
      if f then f:write(receipt .. "\n"); f:close(); return true end
    end
    -- Retail BF2 omits Lua's file I/O. Use its own metagame serializer instead.
    if kind ~= "hook" and ScriptCB_StartSaveMetagame and ScriptCB_SaveMetagameState then
      local controlProof=nil
      if ScriptCB_LoadMetagameState then local ok,state=pcall(ScriptCB_LoadMetagameState);if ok and type(state)=="table" and (state.gc_nonce==gc.nonce or gc.runtime and state.gc_runtime==gc.runtime) then controlProof=state.gc_control_proof end end
      local audioProof=nil
      if gc.audio and ScriptCB_GetVolumes then
        local m,s,v,b,max,total=ScriptCB_GetVolumes()
        audioProof="GC_AUDIO|"..tostring(m).."|"..tostring(s).."|"..tostring(v).."|"..tostring(b).."|"..tostring(total).."|END"
      end
      ScriptCB_SaveMetagameState({gc_receipt=receipt,gc_nonce=gc.nonce,gc_runtime=gc.runtime,gc_nativeTeam=nativeByCampaign[gc.team],gc_control_proof=controlProof,gc_audio_proof=audioProof})
      local callback=ifs_saveop_SaveMetagameDone
      ifs_saveop_SaveMetagameDone=function(success) ifs_saveop_SaveMetagameDone=callback end
      return pcall(ScriptCB_StartSaveMetagame,nil,ScriptCB_tounicode("GC_" .. string.sub(gc.nonce,1,8) .. "_" .. tostring(gc.player) .. "_" .. kind))
    end
    return false
  end
  emit("hook", 0)
  local originalCount=SetUnitCount
  if originalCount and (gc.unitCount or gc.unitCounts) then
    SetUnitCount=function(team,count)
      local campaign=campaignByNative[team] or team
      local configured=gc.unitCounts and gc.unitCounts[campaign] or gc.unitCount
      return originalCount(team,(team==1 or team==2) and configured or count)
    end
  end
  local gc_done = false
  local function finish(team)
    if not gc_done and (team==1 or team==2) then gc_done=true;if GC_SPACE_TIMER and StopTimer then StopTimer(GC_SPACE_TIMER) end;emit("result",team) end
  end
  local gc_victory = MissionVictory
  if gc_victory then
    MissionVictory = function(team)
      finish(team)
      return gc_victory(team)
    end
  end
  local gc_defeat=MissionDefeat
  if gc_defeat then
    MissionDefeat=function(team)
      if team==1 or team==2 then finish(3-team) end
      return gc_defeat(team)
    end
  end
  -- Set campaign class availability before SetupTeams adds each class.
  local addClass = AddUnitClass
  if addClass then
    AddUnitClass = function(team, class, minimum, maximum)
      if type(team) ~= "number" or type(class) ~= "string" then return addClass(team,class,minimum,maximum) end
      local key = string.lower(class or "")
      local extra = gc.classUnlocks and gc.classUnlocks[key]
      local role = extra or (classRoles[team] and classRoles[team][key])
      if not role and not classRoles[team] then
      if string.find(key,"sniper") or string.find(key,"assassin") or string.find(key,"marksman") or string.find(key,"marksperson") then role="sniper"
      elseif string.find(key,"engineer") or string.find(key,"smuggler") or string.find(key,"armoredpilot") then role="engineer"
      elseif string.find(key,"heavy") or string.find(key,"assault") or string.find(key,"vanguard") or string.find(key,"shock") or string.find(key,"rocketeer") then role="assault"
      elseif string.find(key,"magnaguard") or string.find(key,"commander") or string.find(key,"officer") or string.find(key,"bothan") then role="officer"
      elseif string.find(key,"droideka") or string.find(key,"jettrooper") or string.find(key,"darktrooper") or string.find(key,"wookie") or string.find(key,"commando") then role="special"
      elseif string.find(key,"marine") then role="marine"
      elseif string.find(key,"pilot") then role="pilot"
      elseif string.find(key,"rifleman") or string.find(key,"soldier") or string.find(key,"trooper") or string.find(key,"sbdroid") or string.find(key,"bdroid") then role="soldier" end
      end
      local allowed=gc.allowed[campaignByNative[team] or team]
      if team~=1 and team~=2 then return addClass(team,class,minimum,maximum) end
      if allowed and (not role or not allowed[role]) then return end
      if allowed and allowed[role] and SetClassProperty then pcall(SetClassProperty,class,"PointsToUnlock",0) end
      -- Locked specialists must not leave their bot quota unassigned. The
      -- mandatory class can fill the actual configured population by itself.
      if classMinima[team] and classMinima[team][key] then minimum=classMinima[team][key] end
      if role=="soldier" or role=="pilot" then
        local campaign=campaignByNative[team] or team
        local count=gc.unitCounts and gc.unitCounts[campaign] or gc.unitCount
        if count then minimum=classMinima[team] and classMinima[team][key] or count;maximum=count end
      end
      return addClass(team,class,minimum,maximum)
    end
  end
  local original = ScriptPostLoad
  ScriptPostLoad = function()
    if original then original() end
    if gc.audio and ScriptCB_SetVolumes then local a=gc.audio;ScriptCB_SetVolumes(a.music,a.sfx,a.speech,a.battleSpeech,a.total) end
    if gc.kind == "ground" then
      for campaign=1,2 do SetReinforcementCount(nativeByCampaign[campaign],gc.teamTickets and gc.teamTickets[campaign] or gc.tickets) end
    end
    -- Each process has one local player; Nucleus owns controller-to-process binding.
    if ScriptCB_SetPlayerSide and gc.faction then pcall(ScriptCB_SetPlayerSide,gc.faction,0) end
    if (gc.unitCount or gc.unitCounts) and SetUnitCount then
      for team=1,2 do local campaign=campaignByNative[team] or team;SetUnitCount(team,gc.unitCounts and gc.unitCounts[campaign] or gc.unitCount) end
    end
    if gc.nativeBonus and ActivateBonus then for team,bonus in pairs(gc.nativeBonus) do ActivateBonus(nativeByCampaign[team],bonus) end end
    local spent = {}
    if gc.kind == "ground" and OnTicketCountChange then
      GC_TICKET_HANDLER = OnTicketCountChange(function(team, count)
        local campaign=campaignByNative[team] or team
        if gc.garrison[campaign] and not spent[team] and count <= 30 and count > 0 then spent[team]=true;AddReinforcements(team,30) end
      end)
    end
    -- Only the authoritative host ends an orbit battle. Start the clock on
    -- the first human spawn, so loading and the team menu consume no playtime.
    -- A tied score enters sudden death: the next actual lead wins.
    if gc.kind=="space" and gc.spaceSeconds and CreateTimer and OnCharacterSpawn then
      GC_SPACE_TIMER=CreateTimer("gc_orbit_"..string.sub(gc.nonce,1,8))
      SetTimerValue(GC_SPACE_TIMER,gc.spaceSeconds)
      local started=false
      GC_SPACE_SPAWN=OnCharacterSpawn(function(character)
        if not started and IsCharacterHuman(character) then started=true;SetMissionTimer(GC_SPACE_TIMER);StartTimer(GC_SPACE_TIMER) end
      end)
      GC_SPACE_ELAPSE=OnTimerElapse(function()
        if gc_done or gc.player~=0 then return end
        local a,b=GetTeamPoints(nativeByCampaign[1]),GetTeamPoints(nativeByCampaign[2])
        if a>b then MissionVictory(nativeByCampaign[1])
        elseif b>a then MissionVictory(nativeByCampaign[2])
        else SetTimerValue(GC_SPACE_TIMER,1);StartTimer(GC_SPACE_TIMER) end
      end,GC_SPACE_TIMER)
    end
    emit("loaded",0)
  end
  for _,name in ipairs(names) do installed[name]=_G[name] end
end
