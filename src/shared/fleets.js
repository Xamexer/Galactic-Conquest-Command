export const FLEET_TYPES=[
  {tier:1,name:'Korvette',cost:700,capacityFactor:2/3,activeFactor:.75,upkeep:20},
  {tier:2,name:'Fregatte',cost:1200,capacityFactor:1,activeFactor:1,upkeep:40},
  {tier:3,name:'Kreuzer',cost:2000,capacityFactor:1.6,activeFactor:1.5,upkeep:70}
];
export const fleetType=tier=>FLEET_TYPES.find(t=>t.tier===tier);
export const fleetCapacity=(state,tier=2)=>Math.max(state.playerCount/2,Math.round(state.settings.tickets*fleetType(tier).capacityFactor));
export const maxFleets=state=>Object.keys(state.worlds).length>=16?5:4;
export const fleetUpkeep=(state,team)=>state.fleets.filter(f=>f.owner===team).reduce((n,f)=>n+fleetType(f.tier||2).upkeep,0);
export const fleetActiveUnits=(state,fleet)=>Math.max(state.playerCount/2,Math.min(32,fleet?.troops??state.settings.tickets,Math.round(state.settings.bots*fleetType(fleet?.tier||2).activeFactor)));
export function battleDeployment(state,battle){
  if(battle.combinedDefence){
    const ship=state.fleets.find(f=>f.id===battle.defenderFleet),world=state.worlds[battle.target];
    const normal=battleDeployment(state,{...battle,combinedDefence:false,defenderFleet:null});
    const support=Math.floor((ship?.troops??0)/2),tickets=world.garrison+support,boost=state.version>=16&&battle.kind==='space'?Math.max(1,tickets/Math.max(1,ship.troops)):1;
    normal[battle.defender]={fleetId:ship.id,tier:ship.tier,garrison:true,combined:true,garrisonTickets:world.garrison,shipSupport:support,tickets,active:Math.max(state.playerCount/2,Math.min(32,tickets,Math.round(fleetActiveUnits(state,ship)*boost))),capacity:world.garrison+fleetCapacity(state,ship.tier)/2};
    return normal;
  }
  return Object.fromEntries(state.teams.map(t=>{const id=t.id===battle.attacker?battle.attackerFleet:battle.defenderFleet,fleet=state.fleets.find(f=>f.id===id),world=state.worlds[battle.target],garrison=(battle.kind==='ground'||state.version>=15&&battle.planetAssault)&&t.id===battle.defender&&state.version>=6&&!fleet?world?.garrison:undefined,tickets=garrison??fleet?.troops??state.settings.tickets;return [t.id,{fleetId:fleet?.id??null,tier:fleet?.tier??0,garrison:garrison!==undefined,tickets,active:Math.max(state.playerCount/2,Math.min(tickets,fleetActiveUnits(state,fleet))),capacity:fleet?fleetCapacity(state,fleet.tier):state.settings.tickets}];}));
}
