// Version-5 regression coverage retained for strict legacy migration.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCampaign,resolveBattle,income,netIncome,fleetCost,reachable,validateCampaign,maxFleets,readyFleets} from '../src/shared/engine-v5.js';
import {act,core,frontier,matchResult,friendlyTarget,neighborIds} from './campaign-fixtures.mjs';

test('core eras start with equal economies and one fully crewed frigate',()=>{
  for(const era of ['clone','civil']){const s=core({era});assert.equal(income(s,0),income(s,1));assert.equal(netIncome(s,0),income(s,0)-40);assert.equal(Object.values(s.worlds).filter(w=>w.owner===0).length,6);assert.equal(s.teams[0].nova,1000);assert.equal(s.fleets[0].tier,2);assert.equal(s.fleets[0].troops,150);assert.doesNotThrow(()=>validateCampaign(s));}
});
test('2vs2 shares economy, army and fixed teams',()=>{
  const s=createCampaign({playerCount:4});assert.deepEqual(s.players.map(p=>p.team),[0,0,1,1]);assert.equal(s.teams.length,2);assert.equal(s.fleets.length,2);assert.throws(()=>createCampaign({playerCount:3}));assert.throws(()=>createCampaign({playerCount:4,settings:{bots:1}}));
});
test('classes are bought permanently once for the entire team',()=>{
  let s=core();s=act(s,'buy-unit',{role:'sniper'});assert.equal(s.teams[0].nova,0);assert.ok(s.teams[0].units.includes('sniper'));assert.throws(()=>act(s,'buy-unit',{role:'sniper'}));assert.throws(()=>act(s,'buy-unit',{role:'engineer'}));
});
test('stale revisions cannot mutate input',()=>{
  const s=core(),before=structuredClone(s);assert.throws(()=>act({...s,revision:1},'pass',{revision:0}));assert.deepEqual(s,before);
});
test('a ship can reach only adjacent nodes and cannot repeat its move',()=>{
  let s=core();const id=s.fleets[0].id;assert.deepEqual(reachable(s,id),[]);s=act(s,'finish-purchase');assert.deepEqual(reachable(s,id).sort(),neighborIds(s,s.fleets[0].location).sort());assert.throws(()=>act(s,'move',{fleet:id,target:s.teams[1].home}));const target=friendlyTarget(s);s=act(s,'move',{fleet:id,target});assert.equal(s.fleets[0].location,target);assert.deepEqual(reachable(s,id),[]);assert.throws(()=>act(s,'move',{fleet:id,target}));
});
test('the last movement opens summary and handoff waits for explicit confirmation',()=>{
  let s=act(core(),'finish-purchase');const target=friendlyTarget(s);s=act(s,'move',{fleet:s.fleets[0].id,target});assert.equal(s.phase,'summary');assert.equal(s.active,0);assert.throws(()=>act(s,'previous-step'));s=act(s,'end-turn');assert.equal(s.active,1);assert.equal(s.phase,'purchase');
});
test('net income is paid once after both team turns, regardless of player count',()=>{
  let s=core({playerCount:4});const payout=netIncome(s,0);s=act(s,'finish-purchase');s=act(s,'pass');s=act(s,'end-turn');assert.equal(s.teams[0].nova,1000);assert.equal(s.round,1);s=act(s,'finish-purchase');s=act(s,'pass');s=act(s,'end-turn');assert.equal(s.round,2);assert.equal(s.teams[0].nova,1000+payout);assert.equal(s.teams[1].nova,1000+payout);
});
test('emergency replacement grants only a corvette and only without another own ship',()=>{
  let s=core();s.fleets=s.fleets.filter(f=>f.owner!==0);s.teams[0].nova=0;assert.equal(fleetCost(s,0,1),0);assert.equal(fleetCost(s,0,2),1200);assert.throws(()=>act(s,'build-fleet',{world:s.teams[0].home,tier:2}));s=act(s,'build-fleet',{world:s.teams[0].home,tier:1});assert.equal(s.fleets.find(f=>f.owner===0).troops,100);assert.equal(s.teams[0].nova,0);assert.equal(fleetCost(s,0,1),700);
});
test('friendly ships cannot stack or build on occupied worlds',()=>{
  let s=core();const occupied=s.fleets[0].location;assert.throws(()=>act(s,'build-fleet',{world:occupied,tier:1}));const build=Object.values(s.worlds).find(w=>w.owner===0&&w.id!==occupied);s=act(s,'build-fleet',{world:build.id,tier:1});assert.equal(s.teams[0].nova,300);assert.throws(()=>act(s,'build-fleet',{world:build.id,tier:1}));
});
test('orbit victory is followed by a separate committed ground battle',()=>{
  let s=frontier(true),target=s.battle.target;const first=s.battle.id;s=resolveBattle(s,matchResult(s,0));assert.equal(s.worlds[target].owner,1);assert.equal(s.battle.kind,'ground');assert.notEqual(s.battle.id,first);assert.throws(()=>act(s,'cancel-battle'));assert.equal(s.fleets.filter(f=>f.owner===1).length,0);s=resolveBattle(s,matchResult(s,0));assert.equal(s.worlds[target].owner,0);assert.equal(s.active,0);assert.equal(s.phase,'summary');assert.equal(s.battle,null);
});
test('losing in space removes attacker only and preserves territory',()=>{
  let s=frontier(true),target=s.battle.target;s=resolveBattle(s,matchResult(s,1));assert.equal(s.worlds[target].owner,1);assert.equal(s.fleets.filter(f=>f.owner===0).length,0);assert.equal(s.fleets.filter(f=>f.owner===1).length,1);assert.equal(s.battle,null);
});
test('ground victory captures territory, pays reduced balanced rewards and persists surviving troops',()=>{
  let s=frontier(),target=s.battle.target;s=resolveBattle(s,matchResult(s,0,{tickets0:13}));assert.equal(s.worlds[target].owner,0);assert.equal(s.teams[0].nova,1250);assert.equal(s.teams[1].nova,1075);assert.equal(s.fleets[0].location,target);assert.equal(s.fleets[0].troops,13);assert.equal(s.results[0].lossReward,75);assert.doesNotThrow(()=>validateCampaign(s));
});
test('a failed invasion destroys the attacker but not an invented defending ship',()=>{
  let s=frontier();const fleets=s.fleets.filter(f=>f.owner===1).map(f=>f.id);s=resolveBattle(s,matchResult(s,1));assert.equal(s.fleets.filter(f=>f.owner===0).length,0);assert.deepEqual(s.fleets.map(f=>f.id),fleets);
});
test('stale, duplicate, wrong-source or missing army results cannot advance the game',()=>{
  let s=frontier();assert.throws(()=>resolveBattle(s,{...matchResult(s,0),battleId:crypto.randomUUID()}));assert.throws(()=>resolveBattle(s,{...matchResult(s,0),winner:8}));assert.throws(()=>resolveBattle(s,{...matchResult(s,0),source:'other'}));assert.throws(()=>resolveBattle(s,{...matchResult(s,0),tickets0:-1}));assert.throws(()=>resolveBattle(s,{battleId:s.battle.id,winner:0,source:'manual'}));const result=matchResult(s,0);s=resolveBattle(s,result);assert.throws(()=>resolveBattle(s,result));
});
test('bonuses have three slots, are selected by each team, and are consumed once',()=>{
  let s=core();for(let i=0;i<3;i++)s=act(s,'buy-bonus',{bonus:'garrison'});assert.throws(()=>act(s,'buy-bonus',{bonus:'garrison'}));const scenario=frontier();s.fleets=scenario.fleets;s.phase=scenario.phase;s.step=scenario.step;s.battle=scenario.battle;s=act(s,'battle-config',{team:0,bonus:'garrison',ready:true});s=resolveBattle(s,matchResult(s,0));assert.equal(s.teams[0].bonuses.length,2);
});
test('ground-only bonuses cannot be applied in space',()=>{
  const s=frontier(true);s.teams[0].bonuses=['garrison'];assert.throws(()=>act(s,'battle-config',{team:0,bonus:'garrison'}));
});
test('campaign victory requires every world, including neutral ones',()=>{
  let s=frontier(),target=s.battle.target;for(const world of Object.values(s.worlds))if(world.id!==target)world.owner=0;s=resolveBattle(s,matchResult(s,0));assert.equal(s.winner,0);assert.equal(s.phase,'complete');assert.throws(()=>act(s,'finish-purchase'));
});
test('import rejects injected routes, money, duplicated fleets, bad statistics and missions',()=>{
  const original=core();for(const mutate of [s=>s.routes.push([s.teams[0].home,s.teams[1].home]),s=>s.teams[0].nova=-1,s=>s.fleets.push(s.fleets[0]),s=>s.worlds[s.teams[0].home].income=999,s=>s.phase='battle',s=>s.fleets[0].troops=9999]){const s=structuredClone(original);mutate(s);assert.throws(()=>validateCampaign(s));}const battle=frontier();battle.battle.mission='evil /shutdown';assert.throws(()=>validateCampaign(battle));const traversal=frontier();traversal.battle.id='../../outside';assert.throws(()=>validateCampaign(traversal));
});
test('an empty relay can be secured without an invented ground mission',()=>{
  let s=core();const target=Object.keys(s.stations)[0],origin=neighborIds(s,target).find(id=>s.spaces[id]);s.fleets[0].location=origin;s=act(s,'finish-purchase');const before=income(s,0);s=act(s,'move',{fleet:s.fleets[0].id,target});assert.equal(s.phase,'summary');assert.equal(s.stations[target].owner,0);assert.equal(s.battle,null);assert.equal(income(s,0),before+20);assert.doesNotThrow(()=>validateCampaign(s));
});
test('winning a relay space encounter secures no extra world',()=>{
  let s=core(),target=Object.keys(s.stations)[0],origin=neighborIds(s,target).find(id=>s.spaces[id]);s.fleets[0].location=origin;s.fleets[1].location=target;s.stations[target].owner=1;s=act(s,'finish-purchase');s=act(s,'move',{fleet:s.fleets[0].id,target});const before=Object.values(s.worlds).filter(w=>w.owner===0).length;s=resolveBattle(s,matchResult(s,0));assert.equal(s.phase,'summary');assert.equal(s.stations[target].owner,0);assert.equal(Object.values(s.worlds).filter(w=>w.owner===0).length,before);
});
test('rosters reject locked classes, duplicates, five slots and missing base infantry',()=>{
  let s=frontier();assert.throws(()=>act(s,'battle-config',{team:0,roster:['soldier','officer']}));s.teams[0].units=['soldier','pilot','assault','sniper','engineer','officer','special'];for(const roster of [['sniper'],['soldier','soldier'],['soldier','assault','sniper','engineer','officer']])assert.throws(()=>act(s,'battle-config',{team:0,roster}));s=act(s,'battle-config',{team:0,roster:['soldier','sniper','engineer','special'],ready:true});assert.doesNotThrow(()=>validateCampaign(s));s.battle.rosters[1]=['special'];assert.throws(()=>validateCampaign(s));
});
test('purchase navigation can go back only before a real fleet order',()=>{
  let s=core();for(let i=0;i<3;i++)s=act(s,'advance-step');assert.equal(s.phase,'move');s=act(s,'previous-step');assert.equal(s.step,2);s=act(s,'advance-step');s=act(s,'pass');assert.throws(()=>act(s,'previous-step'));
});
test('mission variants are whitelisted and lock after the first confirmation',()=>{
  let s=core();const target='tatooine';s.worlds[target].owner=1;s.fleets[1].location=s.teams[1].home;s.fleets[0].location=neighborIds(s,target).find(id=>s.spaces[id]);s=act(s,'finish-purchase');s=act(s,'move',{fleet:s.fleets[0].id,target});s=act(s,'battle-map',{mission:'TJWc_con'});assert.equal(s.battle.mission,'TJWc_con');assert.doesNotThrow(()=>validateCampaign(s));assert.throws(()=>act(s,'battle-map',{mission:'RE1c_con'}));s=act(s,'battle-config',{team:0,ready:true});assert.throws(()=>act(s,'battle-map',{mission:'tat2c_con'}));
});
