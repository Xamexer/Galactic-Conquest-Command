// Version-5 regression coverage retained for strict legacy migration.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCampaign,resolveBattle,validateCampaign,readyFleets,reachable,income,netIncome,fleetCost,fleetCapacity,fleetActiveUnits,fleetUpkeep,maxFleets,battleDeployment} from '../src/shared/engine-v5.js';
import {act,core,frontier,matchResult,friendlyTarget,neighborIds} from './campaign-fixtures.mjs';
import {getPlayableWorlds} from '../src/shared/map-catalog.js';
function twoFleets(options={}){
  let s=core(options);s.teams[0].nova=10000;
  const world=Object.values(s.worlds).find(w=>w.owner===0&&!s.fleets.some(f=>f.location===w.id));
  return act(s,'build-fleet',{world:world.id,tier:1});
}
function attackWith(s,space=false){
  const target=Object.values(s.worlds).find(w=>w.owner===1&&w.id!==s.teams[1].home&&neighborIds(s,w.id).some(id=>s.spaces[id]));
  s.fleets[0].location=neighborIds(s,target.id).find(id=>s.spaces[id]);
  if(space)s.fleets.find(f=>f.owner===1).location=target.id;
  return act(act(s,'finish-purchase'),'move',{fleet:s.fleets[0].id,target:target.id});
}
test('three hulls have distinct purchase prices, reserves, active deployments and upkeep',()=>{
  const s=core();assert.deepEqual([1,2,3].map(t=>fleetCost(s,0,t)),[700,1200,2000]);assert.deepEqual([1,2,3].map(t=>fleetCapacity(s,t)),[100,150,240]);
  assert.deepEqual([1,2,3].map(t=>fleetActiveUnits(s,{tier:t,troops:250})),[12,16,24]);assert.equal(fleetUpkeep(s,0),40);
  s.settings.tickets=50;s.settings.bots=32;assert.deepEqual([1,2,3].map(t=>fleetCapacity(s,t)),[33,50,80]);assert.equal(fleetActiveUnits(s,{tier:3,troops:80}),32);assert.equal(fleetActiveUnits(s,{tier:3,troops:3}),3);
});
test('each ship gets one order per team turn and the next round refreshes every ship',()=>{
  let s=act(twoFleets(),'finish-purchase');const ids=readyFleets(s).map(f=>f.id);
  s=act(s,'move',{fleet:ids[0],target:friendlyTarget(s,s.fleets.find(f=>f.id===ids[0]))});assert.equal(s.phase,'move');assert.deepEqual(readyFleets(s).map(f=>f.id),[ids[1]]);assert.deepEqual(reachable(s,ids[0]),[]);assert.throws(()=>act(s,'move',{fleet:ids[0],target:s.teams[0].home}));assert.throws(()=>act(s,'previous-step'));assert.doesNotThrow(()=>validateCampaign(s));
  s=act(s,'move',{fleet:ids[1],target:friendlyTarget(s,s.fleets.find(f=>f.id===ids[1]))});assert.equal(s.phase,'summary');assert.equal(readyFleets(s).length,0);
  s=act(s,'end-turn');s=act(s,'finish-purchase');s=act(s,'pass');s=act(s,'end-turn');assert.equal(s.round,2);assert.equal(s.active,0);assert.deepEqual(readyFleets(s).map(f=>f.id),ids);assert.doesNotThrow(()=>validateCampaign(s));
});
test('ending orders explicitly spends all unused ships without moving their locations',()=>{
  let s=act(twoFleets(),'finish-purchase');const locations=s.fleets.map(f=>f.location);s=act(s,'pass');assert.equal(s.phase,'summary');assert.equal(readyFleets(s).length,0);assert.deepEqual(s.fleets.map(f=>f.location),locations);assert.doesNotThrow(()=>validateCampaign(s));
});
test('ground battles return to remaining orders after a win or loss and never reopen purchasing',()=>{
  for(const winner of [0,1]){
    let s=attackWith(twoFleets());const attacker=s.battle.attackerFleet,other=s.fleets.find(f=>f.owner===0&&f.id!==attacker).id;s=resolveBattle(s,matchResult(s,winner));
    assert.equal(s.phase,'move');assert.deepEqual(readyFleets(s).map(f=>f.id),[other]);assert.equal(s.fleets.some(f=>f.id===attacker),winner===0);assert.throws(()=>act(s,'previous-step'));assert.doesNotThrow(()=>validateCampaign(s));
  }
});
test('surviving ground tickets become the next battle reserve while the garrison starts full',()=>{
  let s=frontier();assert.equal(battleDeployment(s,s.battle)[1].fleetId,null);assert.equal(battleDeployment(s,s.battle)[1].tickets,150);
  s=resolveBattle(s,matchResult(s,0,{tickets0:13}));const id=s.fleets.find(f=>f.owner===0).id;
  s=act(s,'end-turn');s=act(s,'finish-purchase');s=act(s,'pass');s=act(s,'end-turn');s=act(s,'finish-purchase');
  const fleet=s.fleets.find(f=>f.id===id),target=neighborIds(s,fleet.location).find(id=>s.worlds[id]&&s.worlds[id].owner===1&&!s.fleets.some(f=>f.location===id));assert.ok(target);
  s=act(s,'move',{fleet:id,target});assert.equal(s.battle.kind,'ground');assert.equal(battleDeployment(s,s.battle)[0].tickets,13);assert.equal(battleDeployment(s,s.battle)[0].active,13);assert.equal(battleDeployment(s,s.battle)[1].tickets,150);assert.doesNotThrow(()=>validateCampaign(s));
});
test('space scores never deplete either winning army and the next invasion uses its original reserve',()=>{
  for(const winner of [0,1]){
    let s=frontier(true);s.fleets[0].troops=42;s.fleets[1].troops=73;const id=s.fleets.find(f=>f.owner===winner).id;
    s=resolveBattle(s,matchResult(s,winner,{tickets0:1,tickets1:2}));assert.equal(s.fleets.find(f=>f.id===id).troops,winner===0?42:73);assert.equal(s.results[0].reward,200);
    if(winner===0){assert.equal(s.battle.kind,'ground');assert.equal(battleDeployment(s,s.battle)[0].tickets,42);}assert.doesNotThrow(()=>validateCampaign(s));
  }
});
test('a defending ground garrison uses configured tickets and team size without creating a ship',()=>{
  const s=frontier(false,{settings:{tickets:230,bots:22}}),d=battleDeployment(s,s.battle);assert.equal(d[1].tickets,230);assert.equal(d[1].capacity,230);assert.equal(d[1].active,22);assert.equal(d[1].fleetId,null);
  const low=createCampaign({playerCount:4});assert.equal(fleetActiveUnits(low,{tier:1,troops:1}),2);
});
test('resupply buys at most fifty missing tickets and charges exactly two Nova per ticket',()=>{
  let s=core();s.fleets[0].troops=20;s=act(s,'replenish-fleet',{fleet:s.fleets[0].id});assert.equal(s.fleets[0].troops,70);assert.equal(s.teams[0].nova,900);
  s.fleets[0].troops=143;s=act(s,'replenish-fleet',{fleet:s.fleets[0].id});assert.equal(s.fleets[0].troops,150);assert.equal(s.teams[0].nova,886);assert.throws(()=>act(s,'replenish-fleet',{fleet:s.fleets[0].id}));
  s.fleets[0].troops=0;s.teams[0].nova=7;s=act(s,'replenish-fleet',{fleet:s.fleets[0].id});assert.equal(s.fleets[0].troops,3);assert.equal(s.teams[0].nova,1);assert.throws(()=>act(s,'replenish-fleet',{fleet:s.fleets[0].id}));assert.doesNotThrow(()=>validateCampaign(s));
});
test('resupply and upgrades need an owned supply location and the purchasing phase',()=>{
  for(const action of ['replenish-fleet','upgrade-fleet']){
    let s=core();s.fleets[0].troops=20;const id=s.fleets[0].id;s.fleets[0].location=Object.keys(s.spaces)[0];assert.throws(()=>act(s,action,{fleet:id}));s.fleets[0].location=s.teams[1].home;assert.throws(()=>act(s,action,{fleet:id}));
    const station=Object.values(s.stations)[0];s.fleets[0].location=station.id;assert.throws(()=>act(s,action,{fleet:id}));station.owner=0;s=act(s,action,{fleet:id});assert.doesNotThrow(()=>validateCampaign(s));s=act(s,'finish-purchase');assert.throws(()=>act(s,action,{fleet:id}));
  }
});
test('upgrading buys only the next hull and adds capacity difference without healing prior losses',()=>{
  let s=core();s.teams[0].nova=3000;s.fleets[0].tier=1;s.fleets[0].troops=13;const id=s.fleets[0].id;
  s=act(s,'upgrade-fleet',{fleet:id});assert.equal(s.fleets[0].tier,2);assert.equal(s.fleets[0].troops,63);assert.equal(s.teams[0].nova,2500);
  s=act(s,'upgrade-fleet',{fleet:id});assert.equal(s.fleets[0].tier,3);assert.equal(s.fleets[0].troops,153);assert.equal(s.teams[0].nova,1700);assert.throws(()=>act(s,'upgrade-fleet',{fleet:id}));assert.doesNotThrow(()=>validateCampaign(s));
});
test('large galaxies permit five fleets, smaller galaxies four, and upkeep cannot make income negative',()=>{
  for(const mapMode of ['core','all']){
    let s=createCampaign({settings:{mapMode}});s.teams[0].nova=100000;const limit=maxFleets(s);assert.equal(limit,mapMode==='core'?4:5);
    while(s.fleets.filter(f=>f.owner===0).length<limit){const world=Object.values(s.worlds).find(w=>w.owner===0&&!s.fleets.some(f=>f.location===w.id));s=act(s,'build-fleet',{world:world.id,tier:3});}
    const world=Object.values(s.worlds).find(w=>w.owner===0&&!s.fleets.some(f=>f.location===w.id));assert.throws(()=>act(s,'build-fleet',{world:world.id,tier:1}));assert.equal(fleetUpkeep(s,0),40+(limit-1)*70);assert.equal(netIncome(s,0),Math.max(0,income(s,0)-fleetUpkeep(s,0)));assert.doesNotThrow(()=>validateCampaign(s));
  }
});
test('an odd-world neutral location is defended by the other team and awarded to the actual ground winner',()=>{
  for(const winner of [0,1]){
    const homes=['hoth','coruscant'],mapWorlds=[...homes,...getPlayableWorlds('civil').filter(w=>!homes.includes(w.id)).slice(0,7).map(w=>w.id)];
    let s=createCampaign({era:'civil',settings:{mapMode:'custom',mapWorlds}}),target=Object.values(s.worlds).find(w=>w.owner===null);assert.ok(target);s.fleets[0].location=neighborIds(s,target.id).find(id=>s.spaces[id]);
    s=act(act(s,'finish-purchase'),'move',{fleet:s.fleets[0].id,target:target.id});assert.equal(s.battle.defender,1);assert.equal(battleDeployment(s,s.battle)[1].fleetId,null);
    s=resolveBattle(s,matchResult(s,winner));assert.equal(s.worlds[target.id].owner,winner);assert.doesNotThrow(()=>validateCampaign(s));
  }
});
test('canceling a briefing keeps the ship order available but a committed invasion stays locked',()=>{
  let s=frontier();const id=s.battle.attackerFleet;s=act(s,'cancel-battle');assert.ok(readyFleets(s).some(f=>f.id===id));assert.equal(s.turnHasMoved,false);assert.doesNotThrow(()=>act(s,'previous-step'));
  s=frontier(true);s=resolveBattle(s,matchResult(s,0));assert.throws(()=>act(s,'cancel-battle'));assert.doesNotThrow(()=>validateCampaign(s));
});
test('empty armies can relocate for supply but cannot launch an unstaffed ground invasion',()=>{
  let s=frontier();const target=s.battle.target,id=s.battle.attackerFleet;s=act(s,'cancel-battle');s.fleets[0].troops=0;assert.throws(()=>act(s,'move',{fleet:id,target}));
  const safe=friendlyTarget(s);assert.ok(safe);s=act(s,'move',{fleet:id,target:safe});assert.equal(s.fleets[0].troops,0);assert.doesNotThrow(()=>validateCampaign(s));
});
test('ground reserve overflow is clamped to hull capacity and negative results are rejected',()=>{
  let s=frontier();assert.throws(()=>resolveBattle(s,matchResult(s,0,{tickets0:-1})));s=resolveBattle(s,matchResult(s,0,{tickets0:200}));assert.equal(s.fleets[0].troops,150);assert.doesNotThrow(()=>validateCampaign(s));
});
test('import rejects invented tiers, foreign classes, army overflow, duplicate locations and route bypasses',()=>{
  for(const edit of [s=>s.fleets[0].tier=4,s=>s.fleets[0].troops=151,s=>s.fleets[0].movedRound=2,s=>s.teams[0].units.push('bx-commando'),s=>s.fleets[1].location=s.fleets[0].location]){const s=core();edit(s);assert.throws(()=>validateCampaign(s));}
  for(const edit of [s=>s.battle.origin=s.teams[0].home,s=>s.fleets[0].location=s.teams[0].home,s=>s.battle.committed=true,s=>s.battle.defenderFleet=s.fleets[0].id]){const s=frontier();edit(s);assert.throws(()=>validateCampaign(s));}
});
