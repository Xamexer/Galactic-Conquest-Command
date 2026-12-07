import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCampaign,applyAction,resolveBattle,validateCampaign,battleDeployment} from '../src/shared/engine-v7.js';
import {createCampaign as createV6} from '../src/shared/engine-v6.js';
import {getCampaignWorlds,getPlanetDefinition} from '../src/shared/map-catalog.js';
import {prepareMission,commitMission} from '../src/shared/mission-decks.js';
import {nodeOffset} from '../src/shared/galaxy-motion.js';
import {findRouteCrossings} from '../src/shared/galaxy-layout.js';
const create=(era='clone')=>createCampaign({era,settings:{mapSeed:42}});
const act=(s,type,extra={})=>applyAction(s,{type,revision:s.revision,...extra});
function attack({enemy=true,orbit=false}={}){
  let s=create(),target='tatooine',origin=s.routes.find(r=>r.includes(target)).find(id=>id!==target);
  s.fleets[0].location=origin;if(enemy){s.worlds[target].owner=1;s.worlds[target].garrison=70;}if(orbit)s.fleets[1].location=target;
  return act(act(s,'finish-purchase'),'move',{fleet:s.fleets[0].id,target});
}
test('V7 groups all Tatooine locations and starts every unowned world without a defending army',()=>{
  for(const era of ['clone','civil']){const s=create(era);assert.equal(s.version,7);assert.equal(s.worlds.jabba,undefined);assert.equal(Object.keys(s.worlds).length,getCampaignWorlds(era).length);assert.ok(Object.values(s.worlds).filter(w=>w.owner===null).every(w=>w.garrison===0));assert.equal(getPlanetDefinition('tatooine',era).groundMissions.length,4);assert.deepEqual(validateCampaign(s),s);}
});
test('neutral worlds are occupied immediately with actual ship troops and no opponent briefing',()=>{
  const s=attack({enemy:false});assert.equal(s.battle,null);assert.equal(s.worlds.tatooine.owner,0);assert.equal(s.worlds.tatooine.garrison,20);assert.equal(s.fleets[0].troops,130);assert.equal(s.teams[0].nova,1000);assert.doesNotThrow(()=>validateCampaign(s));
});
test('orbit victory over neutral territory occupies it once, without an invented zero-ticket invasion',()=>{
  let s=attack({enemy:false,orbit:true});assert.equal(s.battle.kind,'space');const id=s.battle.id;s=resolveBattle(s,{battleId:id,winner:0,source:'manual'});assert.equal(s.battle,null);assert.equal(s.worlds.tatooine.owner,0);assert.equal(s.fleets[0].troops,130);assert.equal(s.results.length,1);assert.equal(s.results[0].captured,true);assert.doesNotThrow(()=>validateCampaign(s));
});
test('defended worlds retain a separate ground match after winning the orbit',()=>{
  let s=attack({orbit:true});s=resolveBattle(s,{battleId:s.battle.id,winner:0,source:'manual'});assert.equal(s.battle.kind,'ground');assert.equal(s.battle.committed,true);assert.equal(battleDeployment(s,s.battle)[1].tickets,70);assert.doesNotThrow(()=>validateCampaign(s));
});
test('surface decks exhaust every location before reshuffling, persist across reloads, and do not repeat at the boundary',()=>{
  let s=create(),seen=[];for(let i=0;i<12;i++){const mission=prepareMission(s,'tatooine','ground');assert.equal(prepareMission(s,'tatooine','ground'),mission);seen.push(mission);commitMission(s,{target:'tatooine',kind:'ground',mission});s=validateCampaign(s);}for(let i=0;i<12;i+=4)assert.equal(new Set(seen.slice(i,i+4)).size,4);assert.notEqual(seen[3],seen[4]);assert.notEqual(seen[7],seen[8]);
});
test('the result retains the exact fought location and both old and new Nova balances',()=>{
  let s=attack(),b=structuredClone(s.battle);s=resolveBattle(s,{battleId:b.id,winner:0,source:'manual',tickets0:92,tickets1:0});const r=s.results[0];assert.equal(r.mission,b.mission);assert.equal(r.locationName,b.locationName);assert.deepEqual(r.novaBefore,[1000,1000]);assert.deepEqual(r.novaAfter,s.teams.map(t=>t.nova));assert.equal(r.novaAfter[0]-r.novaBefore[0],r.reward);assert.equal(r.novaAfter[1]-r.novaBefore[1],50);assert.doesNotThrow(()=>validateCampaign(s));
});
test('both team rosters can be updated independently and confirmation never changes the opposing plan',()=>{
  let s=attack();for(const t of s.teams)t.units.push('assault','sniper');
  s=act(s,'battle-config',{team:0,roster:['soldier','assault'],ready:true});s=act(s,'battle-config',{team:1,roster:['soldier','sniper'],ready:true});assert.deepEqual(s.battle.ready,{0:true,1:true});assert.deepEqual(s.battle.rosters[0],['soldier','assault']);s=act(s,'battle-config',{team:1,roster:['soldier'],ready:false});assert.equal(s.battle.ready[0],true);assert.deepEqual(s.battle.rosters[0],['soldier','assault']);assert.doesNotThrow(()=>validateCampaign(s));
});
test('legacy Jabba nodes become transit space while the remaining topology, fleets and purchases are preserved',()=>{
  for(const era of ['clone','civil']){const old=createV6({era,settings:{mapSeed:42}}),original=structuredClone(old);old.fleets[0].location='jabba';old.fleets[0].troops=73;const s=validateCampaign(old);assert.equal(old.version,6);assert.equal(s.worlds.jabba,undefined);assert.notEqual(s.fleets[0].location,'tatooine');assert.ok(s.spaces[s.fleets[0].location]);assert.equal(s.fleets[0].troops,73);for(const [id,w]of Object.entries(original.worlds))if(id!=='jabba'){assert.equal(s.worlds[id].x,w.x);assert.equal(s.worlds[id].y,w.y);}assert.deepEqual(validateCampaign(s),s);}
});
test('invalid mission decks, layouts and neutral armies are rejected',()=>{
  for(const change of [s=>s.missionDecks={'ground:tatooine':{cycle:1,last:null,remaining:['fake']}},s=>s.settings.layoutWorlds=['fake'],s=>s.worlds.tatooine.garrison=10]){const s=create();change(s);assert.throws(()=>validateCampaign(s));}
});
test('orbits are deterministic, two-dimensional and independently phased',()=>{
  assert.deepEqual(nodeOffset('hoth',123456),nodeOffset('hoth',123456));assert.notDeepEqual(nodeOffset('hoth',123456),nodeOffset('tatooine',123456));for(const id of ['hoth','tatooine','kamino']){const a=nodeOffset(id,1000),b=nodeOffset(id,6000);assert.notEqual(a.x,b.x);assert.notEqual(a.y,b.y);assert.ok(Math.abs(a.x)<=15&&Math.abs(a.y)<=12.75);}
});
test('independent drift preserves non-crossing routes across sampled layouts and orbital phases',()=>{
  for(let seed=0;seed<10;seed++){const s=createCampaign({settings:{mapSeed:seed}});for(let time=0;time<60000;time+=7500){const nodes=Object.fromEntries([...Object.values(s.worlds),...Object.values(s.spaces),...Object.values(s.stations)].map(n=>{const d=nodeOffset(n.id,time);return[n.id,{...n,x:n.x+d.x/16,y:n.y+d.y/10}];}));assert.deepEqual(findRouteCrossings({worlds:nodes,spaces:{},stationPositions:{},routes:s.routes}),[]);}}
});
