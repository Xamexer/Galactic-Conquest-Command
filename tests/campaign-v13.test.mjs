import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/shared/engine-v13.js';
import * as V12 from '../src/shared/engine-v12.js';
import {defenceSurvivors} from '../src/shared/combat-rules.js';
import {normalizeAtmosphere,loadAtmosphere} from '../src/shared/atmosphere-settings.js';
const act=(s,type,extra={})=>E.applyAction(s,{type,revision:s.revision,...extra});
function defended(){
 const s=E.createCampaign({settings:{mapSeed:42}}),target='geonosis';
 const origin=s.routes.find(r=>r.includes(target)).find(id=>id!==target);
 s.fleets[0].location=origin;s.fleets[1].troops=101;s.worlds[target].garrison=90;s.phase='move';s.step=3;
 return act(s,'move',{fleet:s.fleets[0].id,target});
}
const result=(s,winner,left)=>({battleId:s.battle.id,winner,tickets0:winner===0?left:0,tickets1:winner===1?left:0,source:'game'});
test('a ship over its own planet joins a single ground defence with half its reserve',()=>{
 const s=defended();assert.equal(s.battle.kind,'ground');assert.equal(s.battle.combinedDefence,true);
 const d=E.battleDeployment(s,s.battle)[1];assert.equal(d.tickets,140);assert.equal(d.garrisonTickets,90);assert.equal(d.shipSupport,50);
 assert.doesNotThrow(()=>E.validateCampaign(s));
 const won=E.resolveBattle(s,result(s,0,80));assert.equal(won.battle,null);assert.equal(won.results.length,1);
 assert.equal(won.worlds.geonosis.owner,0);assert.equal(won.worlds.geonosis.garrison,20);assert.equal(won.fleets.length,1);assert.equal(won.fleets[0].troops,60);
 assert.doesNotThrow(()=>E.validateCampaign(won));
});
test('combined defence works in both eras and player counts for every ship tier',()=>{
 for(const era of ['clone','civil'])for(const playerCount of [2,4])for(const tier of [1,2,3]){
  let s=E.createCampaign({era,playerCount,settings:{mapSeed:42}});const target=s.teams[1].home;
  s.fleets[0].location=s.routes.find(r=>r.includes(target)).find(id=>id!==target);s.fleets[1].tier=tier;s.fleets[1].troops=E.fleetCapacity(s,tier);s.phase='move';s.step=3;
  s=act(s,'move',{fleet:s.fleets[0].id,target});assert.equal(s.battle.kind,'ground');assert.equal(E.battleDeployment(s,s.battle)[1].tickets,s.worlds[target].garrison+Math.floor(E.fleetCapacity(s,tier)/2));
  assert.doesNotThrow(()=>E.validateCampaign(E.resolveBattle(s,result(s,1,30))));
 }
});
test('successful combined defence shares losses without consuming the uncommitted half or creating troops',()=>{
 const s=defended(),won=E.resolveBattle(s,result(s,1,70));
 assert.equal(won.worlds.geonosis.garrison,45);assert.equal(won.fleets[1].troops,76);assert.equal(won.fleets[0].troops,0);
 assert.equal(won.worlds.geonosis.owner,1);assert.equal(won.battle,null);assert.doesNotThrow(()=>E.validateCampaign(won));
 for(let ship=0;ship<241;ship++)for(const left of [0,1,70,140,1000]){
  const d=defenceSurvivors(90,ship,left),total=90+Math.floor(ship/2);
  assert.equal(d.garrison+d.shipTroops,ship-Math.floor(ship/2)+Math.min(left,total));
  assert.ok(d.shipTroops<=ship&&d.garrison<=90);
 }
});
test('ships in free space still fight in orbit; unguarded planets retain their garrison battle',()=>{
 let s=E.createCampaign({settings:{mapSeed:42}}),target=Object.keys(s.spaces)[0],origin=s.routes.find(r=>r.includes(target)).find(id=>id!==target);
 s.fleets[0].location=origin;s.fleets[1].location=target;s.phase='move';s.step=3;
 s=act(s,'move',{fleet:s.fleets[0].id,target});assert.equal(s.battle.kind,'space');assert.equal(s.battle.combinedDefence,undefined);
 const old=defended();old.battle=null;old.phase='move';old.step=3;old.fleets.pop();
 s=act(old,'move',{fleet:old.fleets[0].id,target:'geonosis'});assert.equal(s.battle.kind,'ground');assert.equal(s.battle.combinedDefence,undefined);assert.equal(E.battleDeployment(s,s.battle)[1].tickets,90);
});
test('migration keeps an existing battle and all assets, while shortening future orbit battles',()=>{
 const old=V12.createCampaign({settings:{mapSeed:42}});old.phase='move';old.step=3;old.fleets[0].location=old.routes.find(r=>r.includes('geonosis')).find(id=>id!=='geonosis');
 const battle=V12.applyAction(old,{type:'move',revision:old.revision,fleet:old.fleets[0].id,target:'geonosis'}),next=E.validateCampaign(battle);
 assert.equal(next.version,13);assert.equal(next.settings.spacePoints,60);assert.equal(next.settings.spaceSeconds,360);
 for(const key of ['battle','worlds','fleets','teams','routes','results'])assert.deepEqual(next[key],battle[key]);
 assert.deepEqual(E.battleDeployment(next,next.battle),V12.battleDeployment(battle,battle.battle));
 assert.equal(E.createCampaign().settings.spacePoints,60);
});
test('atmosphere preferences reject corrupt storage and clamp GPU parameters',()=>{
 const defaults=normalizeAtmosphere();assert.deepEqual(loadAtmosphere({getItem:()=>'{broken'}),defaults);
 assert.deepEqual(normalizeAtmosphere({warp:-9,density:Infinity,detail:999,speed:NaN}),{warp:0,density:40,detail:200,speed:80});
});
