-- An inert waiting world between Galactic Conquest battles. No objectives,
-- tickets, AI or selectable player side; no campaign result can be generated.
ScriptCB_DoFile("setup_teams")
function ScriptInit()
 ReadDataFile("ingame.lvl")
 if SpaceAssaultEnable then SpaceAssaultEnable(false) end
 if ScriptCB_SaveMissionSetup then ScriptCB_SaveMissionSetup({world="tat",units={rep={soldier=true},cis={soldier=true}}}) end
 -- The waiting world must provide its own ground geometry pools. A previous
 -- space map can leave BaseHint/Obstacle/etc. at zero; inheriting those worked
 -- after a ground battle but crashed the host on a space-to-ground transition.
 local pools={Aimer=64,AmmoCounter=64,BaseHint=325,EnergyBar=64,EntityCloth=19,EntityFlyer=6,EntityHover=1,EntitySoldier=64,EntitySoundStream=2,EntitySoundStatic=43,MountedTurret=15,Navigator=50,Obstacle=667,PathFollower=50,PathNode=256,TreeGridStack=325,UnitAgent=50,UnitController=50,Weapon=128}
 for name,count in pairs(pools) do SetMemoryPoolSize(name,count) end
 ReadDataFile("SIDE\\rep.lvl","rep_inf_ep3_rifleman")
 ReadDataFile("SIDE\\cis.lvl","cis_inf_rifleman")
 SetupTeams({rep={team=1,units=0,reinforcements=-1,soldier={"rep_inf_ep3_rifleman",0,1}},cis={team=2,units=0,reinforcements=-1,soldier={"cis_inf_rifleman",0,1}}})
 ReadDataFile("TAT\\tat2.lvl","tat2_con")
 local plan=GC_RUNTIME_LOAD()
 GC_STANDBY_MISSION={runtime=plan.runtime,sequence=plan.sequence}
end
function ScriptPostLoad() end
