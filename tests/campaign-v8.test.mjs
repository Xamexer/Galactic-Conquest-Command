import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/shared/engine-v8.js';
import {createCampaign as createV7} from '../src/shared/engine-v7.js';
import {simulate} from '../scripts/simulate-campaign.mjs';
const create=options=>E.createCampaign({...options,settings:{mapSeed:42,...options?.settings}});
const act=(s,type,extra={})=>E.applyAction(s,{type,revision:s.revision,...extra});
const pass=s=>act(act(act(s,'finish-purchase'),'pass'),'end-turn');
function groundAttack(team=0,goal='capitals'){
  let s=create({settings:{victoryMode:goal}});if(team){s.active=1;s.roundMoved=[0];s.turnNumber=1;s.fleets[0].movedRound=1;}
  const target=s.teams[1-team].home,attacker=s.fleets.find(f=>f.owner===team),defender=s.fleets.find(f=>f.owner!==team);
  const route=s.routes.find(r=>r.includes(target)),origin=route.find(id=>id!==target);
  attacker.location=origin;defender.location=Object.keys(s.spaces).find(id=>id!==origin&&id!==target);s.worlds.naboo.owner=1-team;s.worlds.naboo.garrison=30;
  s=act(act(s,'finish-purchase'),'move',{fleet:attacker.id,target});return s;
}
const win=(s,team,tickets=100)=>E.resolveBattle(s,{battleId:s.battle.id,winner:team,source:'manual',tickets0:team===0?tickets:0,tickets1:team===1?tickets:0});
test('new economy has three fleets, a 225-ticket home and equal 200-Nova net income at either player count',()=>{
  for(const playerCount of [2,4]){const s=create({playerCount});assert.equal(s.version,8);assert.equal(E.maxFleets(s),3);assert.equal(s.settings.victoryMode,'capitals');assert.equal(E.netIncome(s,0),200);assert.equal(E.netIncome(s,1),200);assert.equal(s.worlds[s.teams[0].home].garrison,225);assert.doesNotThrow(()=>E.validateCampaign(s));}
});
test('funding pays once per full round and the upkeep floor prevents an economy lock',()=>{
  let s=create();s=pass(s);assert.equal(s.teams[0].nova,1000);s=pass(s);assert.equal(s.teams[0].nova,1200);assert.equal(s.teams[1].nova,1200);
  s.fleets=Array.from({length:3},(_,i)=>({...s.fleets[0],id:'test-'+i,tier:3,location:Object.keys(s.spaces)[i]}));for(const w of Object.values(s.worlds))w.owner=null;assert.equal(E.netIncome(s,0),80);
});
test('class prices open two meaningful purchases at the start while preserving ownership and affordability checks',()=>{
  let s=create();assert.equal(E.unitCost(s,'engineer'),500);assert.equal(E.unitCost(s,'special'),1000);assert.equal(E.unitCost(s,'marine'),400);
  s=act(act(s,'buy-unit',{role:'engineer'}),'buy-unit',{role:'assault'});assert.equal(s.teams[0].nova,0);assert.ok(s.teams[0].units.includes('engineer'));assert.throws(()=>act(s,'buy-unit',{role:'sniper'}));assert.throws(()=>act(s,'buy-unit',{role:'engineer'}));assert.doesNotThrow(()=>E.validateCampaign(s));
});
test('a supply order fills the actual missing reserve in one purchase, or only the affordable portion',()=>{
  let s=create();s.fleets[0].troops=7;s=act(s,'replenish-fleet',{fleet:s.fleets[0].id});assert.equal(s.fleets[0].troops,150);assert.equal(s.teams[0].nova,714);
  s.fleets[0].troops=0;s.teams[0].nova=25;s=act(s,'replenish-fleet',{fleet:s.fleets[0].id});assert.equal(s.fleets[0].troops,12);assert.equal(s.teams[0].nova,1);assert.throws(()=>act(s,'replenish-fleet',{fleet:s.fleets[0].id}));
});
test('a failed ground invasion loses the army and retreats the surviving hull, while spending its order',()=>{
  let s=groundAttack(),origin=s.battle.origin,id=s.battle.attackerFleet;s=win(s,1,58);const f=s.fleets.find(f=>f.id===id);assert.ok(f);assert.equal(f.location,origin);assert.equal(f.troops,0);assert.equal(f.movedRound,s.round);assert.equal(s.results[0].retreat.fleetId,id);assert.doesNotThrow(()=>E.validateCampaign(s));
  const target=s.teams[1].home;s=act(s,'end-turn');s=pass(s);s=act(s,'finish-purchase');assert.ok(!E.reachable(s,id).includes(target));assert.throws(()=>act(s,'move',{fleet:id,target}));
});
test('losing in space still destroys the hull; winning orbit then losing the ground uses the true return route',()=>{
  let s=groundAttack(),origin=s.battle.origin,target=s.battle.target;s.battle=null;s.phase='move';s.step=3;s.fleets[1].location=target;s=act(s,'move',{fleet:s.fleets[0].id,target});const lost=win(s,1);assert.ok(!lost.fleets.some(f=>f.id===s.battle.attackerFleet));
  s=win(s,0);assert.equal(s.battle.kind,'ground');assert.equal(s.battle.retreatOrigin,origin);s=win(s,1,20);assert.equal(s.fleets[0].location,origin);assert.equal(s.fleets[0].troops,0);assert.doesNotThrow(()=>E.validateCampaign(s));
});
test('capturing both capitals gives either seat exactly one opposing full turn to counterattack',()=>{
  for(const team of [0,1]){let s=win(groundAttack(team),team);assert.equal(s.winner,null);assert.equal(s.victoryHold.team,team);s=act(s,'end-turn');assert.equal(s.active,1-team);assert.equal(s.winner,null);assert.doesNotThrow(()=>E.validateCampaign(s));s=pass(s);assert.equal(s.winner,team);assert.equal(s.phase,'complete');assert.doesNotThrow(()=>E.validateCampaign(s));}
});
test('retaking a capital during the counterturn clears the hold and keeps the campaign alive',()=>{
  let s=win(groundAttack(),0);s=act(s,'end-turn');const target=s.teams[1].home,f=s.fleets.find(f=>f.owner===1),origin=s.routes.find(r=>r.includes(target)).find(id=>id!==target);f.location=origin;s=act(act(s,'finish-purchase'),'move',{fleet:f.id,target});s=win(s,1);assert.equal(s.battle.kind,'ground');s=win(s,1,70);assert.equal(s.worlds[target].owner,1);assert.equal(s.victoryHold,null);assert.equal(s.winner,null);assert.doesNotThrow(()=>E.validateCampaign(s));
});
test('all-worlds mode remains a distinct longer campaign objective',()=>{
  let s=win(groundAttack(0,'conquest'),0);assert.equal(s.victoryHold,null);s=act(s,'end-turn');s=pass(s);assert.equal(s.winner,null);assert.doesNotThrow(()=>E.validateCampaign(s));
});
test('V7 migration retains money, reserves, topology and the original long campaign objective',()=>{
  const old=createV7({settings:{mapSeed:42}});old.teams[0].nova=123;old.fleets[0].troops=61;const s=E.validateCampaign(old);assert.equal(s.version,8);assert.equal(s.settings.victoryMode,'conquest');assert.equal(s.worlds[s.teams[0].home].garrison,300);assert.equal(s.teams[0].nova,123);assert.equal(s.fleets[0].troops,61);assert.deepEqual(s.routes,old.routes);assert.doesNotThrow(()=>E.validateCampaign(s));
});
test('import rejects forged turn counters, invalid objectives and remote retreat routes',()=>{
  for(const change of [s=>s.turnNumber=20,s=>s.settings.victoryMode='free-win',s=>s.settings.legacyFleetLimit=99,s=>s.victoryHold={team:0,startedTurn:0}]){const s=create();change(s);assert.throws(()=>E.validateCampaign(s));}
  const s=groundAttack();s.battle.retreatOrigin='space-z';assert.throws(()=>E.validateCampaign(s));
});
test('a deterministic complete offline playthrough uses valid real actions without BF2 or a live campaign',()=>{
  const a=simulate(E,{index:0,strategies:['balanced','balanced'],maxRounds:80}),b=simulate(E,{index:0,strategies:['balanced','balanced'],maxRounds:80});assert.deepEqual(a.metrics,b.metrics);assert.equal(a.complete,true);assert.deepEqual(a.metrics.errors,[]);assert.ok(a.metrics.battleRounds.length>0);assert.ok(a.metrics.purchases.flat().some(p=>p.type==='upgrade-fleet'));
});
