import {test} from 'node:test';import assert from 'node:assert/strict';
import * as E from '../src/shared/engine.js';
import {estimateCampaignDuration} from '../src/shared/campaign-size.js';
const action=(s,type,extra={})=>E.applyAction(s,{type,revision:s.revision,...extra});
function attack(mergeBattles,kind='ground'){
 let s=E.createCampaign({settings:{mapSeed:42,mergeBattles}});s.worlds.geonosis.garrison=90;s.fleets[1].troops=100;s.fleets[0].location=s.routes.find(r=>r.includes('geonosis')).find(id=>id!=='geonosis');s.phase='move';s.step=3;
 return action(s,'move',{fleet:s.fleets[0].id,target:'geonosis',battleKind:kind});
}
const win=(s,tickets=80)=>E.resolveBattle(s,{battleId:s.battle.id,winner:0,source:'game',tickets0:tickets,tickets1:0});
test('combined battles are the default and add half the ship to ground and space defence',()=>{
 assert.equal(E.createCampaign().settings.mergeBattles,true);
 for(const kind of ['ground','space']){const s=attack(true,kind),d=E.battleDeployment(s,s.battle);assert.equal(d[1].tickets,140);if(kind==='space')assert.ok(d[1].active>16);const done=win(s);assert.equal(done.battle,null);assert.equal(done.worlds.geonosis.owner,0);assert.doesNotThrow(()=>E.validateCampaign(done));}
});
test('separated attacks start in space, then fight only the garrison before capture',()=>{
 const s=attack(false,'space');assert.equal(s.battle.combinedDefence,undefined);
 const next=win(s);assert.equal(next.battle.kind,'ground');assert.equal(next.worlds.geonosis.owner,1);assert.equal(next.fleets.length,1);assert.equal(E.battleDeployment(next,next.battle)[1].tickets,90);assert.doesNotThrow(()=>E.validateCampaign(next));
 const done=win(next);assert.equal(done.battle,null);assert.equal(done.worlds.geonosis.owner,0);assert.equal(done.results.length,2);assert.doesNotThrow(()=>E.validateCampaign(done));
 assert.throws(()=>attack(false,'ground'),/Gefechtsart/);
});
test('combined space defence preserves its troops when the native result has zero ground tickets',()=>{
 const s=attack(true,'space'),done=E.resolveBattle(s,{battleId:s.battle.id,winner:1,source:'game',tickets0:0,tickets1:0});
 assert.equal(done.worlds.geonosis.garrison,90);assert.equal(done.fleets[0].troops,100);assert.doesNotThrow(()=>E.validateCampaign(done));
});
test('duration uses a labeled heuristic battle reduction, without changing turn time or running new simulations',()=>{
 const separate=estimateCampaignDuration(12,6,'standard',{mergeBattles:false}),combined=estimateCampaignDuration(12,6,'standard',{mergeBattles:true});
 assert.equal(combined.battleFactor,.75);assert.equal(separate.battleFactor,1);assert.ok(combined.minutes<separate.minutes);assert.ok(combined.minutes>separate.minutes*.75);
 assert.equal(combined.teamTurnMinutes,separate.teamTurnMinutes);assert.throws(()=>E.createCampaign({settings:{mergeBattles:'yes'}}));
});
