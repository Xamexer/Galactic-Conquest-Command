import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/shared/engine-v14.js';
import * as V13 from '../src/shared/engine-v13.js';
import {spaceBattleOptions,matchingOrbitMissions} from '../src/shared/map-catalog.js';
import {missionPool,prepareMission,commitMission} from '../src/shared/mission-decks.js';
import {gameAudio} from '../src/server/game-audio.mjs';
import fs from 'node:fs';
const act=(s,type,extra={})=>E.applyAction(s,{type,revision:s.revision,...extra});
function invasion(){const s=E.createCampaign({settings:{mapSeed:42}}),target='geonosis';s.fleets[0].location=s.routes.find(r=>r.includes(target)).find(id=>id!==target);s.phase='move';s.step=3;return s;}
test('attacker chooses direct combined defence or the actual planet orbit, without inventing a free capture',()=>{
 const s=invasion(),fleet=s.fleets[0].id;assert.deepEqual(E.attackChoices(s,fleet,'geonosis').map(c=>c.kind),['ground','space']);
 const ground=act(s,'move',{fleet,target:'geonosis',battleKind:'ground'});assert.equal(ground.battle.combinedDefence,true);
 const orbit=act(s,'move',{fleet,target:'geonosis',battleKind:'space'});assert.equal(orbit.battle.kind,'space');assert.equal(orbit.battle.mission,'SPA10c_ass');assert.equal(orbit.battle.orbitFirst,true);assert.equal(orbit.battle.combinedDefence,undefined);
 const won=E.resolveBattle(orbit,{battleId:orbit.battle.id,winner:0,source:'game',tickets0:0,tickets1:0});assert.equal(won.battle.kind,'ground');assert.equal(won.worlds.geonosis.owner,1);assert.equal(won.fleets.length,1);assert.doesNotThrow(()=>E.validateCampaign(won));
});
test('repeated orbital battles never leave their planet; empty nodes use the planet-free addon missions',()=>{
 const audit=JSON.parse(fs.readFileSync('assets/mod-audit.json'));
 for(const era of ['clone','civil'])for(const target of ['tatooine','geonosis','mygeeto','kamino','space-a','relay-besh']){
  const s=E.createCampaign({era,settings:{mapSeed:42}}),pool=missionPool(s,target,'space'),own=matchingOrbitMissions(era,target);
  assert.deepEqual(pool,spaceBattleOptions(era,target).map(m=>m.mission));
  for(let i=0;i<9;i++){const mission=prepareMission(s,target,'space');assert.ok(own.length?own.includes(mission):mission===`SPA0${era==='clone'?'c':'g'}_ass`);commitMission(s,{target,kind:'space',mission});const m=audit.missions.find(m=>m.mission===mission);assert.ok(m&&!m.errors.length&&!m.missingFiles.length);}
 }
 assert.deepEqual(spaceBattleOptions('civil','tatooine').map(m=>m.mission),['spa9g_ass']);
 const s=invasion();s.worlds.geonosis.owner=0;assert.throws(()=>act(s,'move',{fleet:s.fleets[0].id,target:E.reachable(s,s.fleets[0].id).find(id=>id!=='geonosis'),battleKind:'ground'}));
});
test('old interrupted space battle is preserved on migration and receives the right map when explicitly reset',()=>{
 let old=V13.createCampaign({settings:{mapSeed:42}}),target=Object.keys(old.spaces)[0];old.fleets[1].location=target;old.fleets[0].location=old.routes.find(r=>r.includes(target)).find(id=>id!==target);old.phase='move';old.step=3;
 old=V13.applyAction(old,{type:'move',revision:old.revision,fleet:old.fleets[0].id,target});old.battle.started=true;
 const next=E.validateCampaign(old);assert.equal(next.version,14);assert.equal(next.battle.mission,old.battle.mission);assert.equal(next.battle.legacySpaceMission,true);
 for(const key of ['fleets','teams','worlds','results'])assert.deepEqual(next[key],old[key]);
 const reset=E.resetBattlePlan(next);assert.equal(reset.battle.mission,'SPA0c_ass');assert.equal(reset.battle.started,false);assert.deepEqual(reset.battle.ready,{0:false,1:false});assert.doesNotThrow(()=>E.validateCampaign(reset));
});
test('only each team captain has a quiet soundtrack while every player retains effects',()=>{
 assert.deepEqual([0,1].map(i=>gameAudio({playerCount:2},i).music),[1,1]);
 assert.deepEqual([0,1,2,3].map(i=>gameAudio({playerCount:4},i).music),[1,0,1,0]);
 for(let i=0;i<4;i++){const a=gameAudio({playerCount:4},i);assert.equal(a.sfx,5);assert.equal(a.total,8);}
});
