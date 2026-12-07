// Ship reserves stay persistent. Only half joins its own planet's defence.
export function defenceSurvivors(garrison,shipTroops,remaining){
  const support=Math.floor(shipTroops/2),total=garrison+support;
  const survivors=Math.max(0,Math.min(total,remaining));
  const ground=total?Math.min(garrison,Math.round(survivors*garrison/total)):0;
  return {garrison:ground,shipTroops:shipTroops-support+survivors-ground};
}
export function spaceCombatRules(settings){
  return {points:Math.max(50,Math.min(500,settings.spacePoints??60)),seconds:settings.spaceSeconds??360};
}
