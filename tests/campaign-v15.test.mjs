import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/shared/engine-v15.js';
import * as V14 from '../src/shared/engine-v14.js';
const act=(s,type,extra={})=>E.applyAction(s,{type,revision:s.revision,...extra});
function invasion({era='clone',playerCount=2,target='geonosis',ship=true}={}){
 const s=E.createCampaign({era,playerCount,settings:{mapSeed:42}});s.worlds[target].owner=1;s.worlds[target].garrison=90;
 s.fleets[0].location=s.routes.find(r=>r.includes(target)).find(id=>id!==target);
 s.fleets[1].location=target;s.fleets[1].troops=100;if(!ship)s.fleets.pop();s.phase='move';s.step=3;return s;
}
const begin=(s,kind)=>act(s,'move',{fleet:s.fleets[0].id,target:s.fleets[1]?.location||'tatooine',battleKind:kind});
const win=(s,team)=>E.resolveBattle(s,{battleId:s.battle.id,winner:team,source:'game',tickets0:s.battle.kind==='ground'&&team===0?80:0,tickets1:s.battle.kind==='ground'&&team===1?70:0});
test('either ground or space decides the whole defended planet in exactly one battle',()=>{
 for(const kind of ['ground','space']){
  const s=invasion(),fight=begin(s,kind),done=win(fight,0);
  assert.equal(fight.battle.kind,kind);assert.equal(fight.battle.planetAssault,true);assert.equal(done.battle,null);assert.equal(done.results.length,1);
  assert.equal(done.worlds.geonosis.owner,0);assert.equal(done.worlds.geonosis.garrison,20);
  assert.equal(done.fleets.length,1);assert.equal(done.fleets[0].location,'geonosis');assert.equal(done.fleets[0].movedRound,done.round);
  assert.equal(done.fleets[0].troops,kind==='ground'?60:130);assert.doesNotThrow(()=>E.validateCampaign(done));
  assert.equal(done.missionDecks['ground:geonosis']?.last??null,kind==='ground'?fight.battle.mission:null);
 }
});
test('every defended planet offers space, with a fixed empty-space fallback in both player counts',()=>{
 for(const playerCount of [2,4])for(const era of ['clone','civil'])for(const target of ['tatooine','coruscant']){
  const s=invasion({era,playerCount,target});assert.deepEqual(E.attackChoices(s,s.fleets[0].id,target).map(c=>c.kind),['ground','space']);
  const fight=begin(s,'space'),expected=target==='tatooine'?(era==='civil'?'spa9g_ass':'SPA0c_ass'):era==='clone'?'SPA2c_ass':'SPA0g_ass';
  assert.equal(fight.battle.mission,expected);assert.doesNotThrow(()=>E.validateCampaign(fight));assert.equal(win(fight,0).battle,null);
 }
});
test('a successful space defence keeps its planet and garrison and destroys the attacker',()=>{
 const s=begin(invasion(),'space'),done=win(s,1);
 assert.equal(done.battle,null);assert.equal(done.worlds.geonosis.owner,1);assert.equal(done.worlds.geonosis.garrison,90);
 assert.equal(done.fleets.length,1);assert.equal(done.fleets[0].owner,1);assert.equal(done.fleets[0].troops,100);assert.doesNotThrow(()=>E.validateCampaign(done));
});
test('a garrison without a stationed ship can also defend the single chosen space battle',()=>{
 const s=invasion({target:'tatooine',ship:false}),fight=begin(s,'space');
 assert.equal(fight.battle.defenderFleet,null);assert.equal(E.battleDeployment(fight,fight.battle)[1].tickets,90);assert.doesNotThrow(()=>E.validateCampaign(fight));
 const defended=win(fight,1);assert.equal(defended.worlds.tatooine.owner,1);assert.equal(defended.worlds.tatooine.garrison,90);assert.equal(defended.fleets.length,0);assert.doesNotThrow(()=>E.validateCampaign(defended));
 const captured=win(fight,0);assert.equal(captured.worlds.tatooine.owner,0);assert.equal(captured.battle,null);assert.doesNotThrow(()=>E.validateCampaign(captured));
});
test('a prepared old orbit attack adopts the single-battle outcome while campaign progress is preserved',()=>{
 let old=invasion();old.version=14;old=V14.applyAction(old,{type:'move',revision:old.revision,fleet:old.fleets[0].id,target:'geonosis',battleKind:'space'});
 const next=E.validateCampaign(old);assert.equal(next.version,15);assert.equal(next.battle.orbitFirst,undefined);assert.equal(next.battle.id,old.battle.id);assert.equal(next.battle.mission,old.battle.mission);
 for(const key of ['teams','worlds','fleets','results','routes','missionDecks'])assert.deepEqual(next[key],old[key]);
 const done=win(next,0);assert.equal(done.battle,null);assert.equal(done.worlds.geonosis.owner,0);
});
