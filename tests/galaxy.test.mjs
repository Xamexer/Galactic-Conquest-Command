// Version-5 regression coverage retained for strict legacy migration.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createCampaign,resolveBattle,validateCampaign,income,getNode,readyFleets} from '../src/shared/engine-v5.js';
import {createCampaign as createV4,applyAction as actionV4,resolveBattle as resolveV4} from '../src/shared/engine-v4.js';
import {ERAS,POSITIONS,EDGES,STATIONS} from '../src/shared/catalog.js';
import {shortestRoute,atlasImage} from '../src/shared/galaxy-view.js';
import {getPlayableWorlds} from '../src/shared/map-catalog.js';
import {missionHealth} from '../src/shared/mission-health.js';
import {act,core,neighborIds} from './campaign-fixtures.mjs';
const legacyAct=(s,type,data={})=>actionV4(s,{type,revision:s.revision,...data});
function oldBattle(space=false){
  let s=createV4();
  const target=Object.values(s.worlds).find(w=>w.owner===1&&w.id!==s.teams[1].home&&neighborIds(s,w.id).some(id=>s.spaces[id]));
  s.fleets[0].location=neighborIds(s,target.id).find(id=>s.spaces[id]);
  if(space)s.fleets[1].location=target.id;
  return legacyAct(legacyAct(s,'finish-purchase'),'move',{fleet:s.fleets[0].id,target:target.id});
}
test('all presets are connected, balanced and reproducible with a clear central void',()=>{
  for(const era of ['clone','civil'])for(const mapMode of ['core','extended','all']){
    const s=createCampaign({era,settings:{mapMode}}),nodes=[...Object.keys(s.worlds),...Object.keys(s.spaces),...Object.keys(s.stations)];
    assert.ok(Object.keys(s.spaces).length>=8);assert.equal(Object.keys(s.worlds).length,mapMode==='core'?12:mapMode==='extended'?14:getPlayableWorlds(era).length);
    for(const id of nodes){assert.ok(shortestRoute(s,s.teams[0].home,id).length);assert.ok(getNode(s,id));}
    assert.equal(new Set(s.routes.map(r=>[...r].sort().join(':'))).size,s.routes.length);
    assert.equal(income(s,0),income(s,1));assert.doesNotThrow(()=>validateCampaign(s));
    for(const t of [0,1])assert.equal(Object.values(s.worlds).filter(w=>w.owner===t).length,Math.floor(Object.keys(s.worlds).length/2));
    assert.equal(Object.values(s.worlds).filter(w=>w.owner===null).length,Object.keys(s.worlds).length%2);
    const again=createCampaign({era,settings:{mapMode}});assert.deepEqual(s.routes,again.routes);assert.deepEqual(s.worlds,again.worlds);
  }
});
test('the full preset includes every verified place and the snow world only in its supported era',()=>{
  const clone=createCampaign(),civil=createCampaign({era:'civil'});
  for(const id of ['dagobah','jabba','deathstar','tantive','saleucami','sullust'])assert.ok(clone.worlds[id]),assert.ok(civil.worlds[id]);
  assert.ok(civil.worlds.hoth);assert.ok(civil.worlds.endor);assert.equal(clone.worlds.hoth,undefined);assert.equal(clone.worlds.endor,undefined);assert.equal(clone.worlds.bespin,undefined);
});
test('custom selections require unique playable places and both homes, and retain their coordinates on import',()=>{
  const pool=getPlayableWorlds('civil').map(w=>w.id),homes=ERAS.civil.homes;
  const mapWorlds=[...homes,...pool.filter(id=>!homes.includes(id)).slice(0,7)];
  const s=createCampaign({era:'civil',settings:{mapMode:'custom',mapWorlds}});assert.equal(Object.keys(s.worlds).length,9);assert.doesNotThrow(()=>validateCampaign(s));
  for(const ids of [mapWorlds.slice(0,7),[...mapWorlds,mapWorlds[0]],mapWorlds.map(id=>id===homes[0]?'bespin':id),mapWorlds.filter(id=>id!==homes[0])])assert.throws(()=>createCampaign({era:'civil',settings:{mapWorlds:ids}}));
  assert.throws(()=>createCampaign({settings:{mapMode:'custom'}}));
});
test('moving through unoccupied free space gives neither ownership nor territory income',()=>{
  let s=act(core(),'finish-purchase');const before=income(s,0),target=neighborIds(s,s.fleets[0].location).find(id=>s.spaces[id]);
  s=act(s,'move',{fleet:s.fleets[0].id,target});assert.equal(s.phase,'summary');assert.equal(s.battle,null);assert.equal(s.spaces[target].owner,null);assert.equal(income(s,0),before);assert.doesNotThrow(()=>validateCampaign(s));
});
test('the capitals occupy opposite ends, begin owned and have matching exits',()=>{
  for(const era of ['clone','civil'])for(const mapMode of ['core','extended','all']){
    const s=createCampaign({era,settings:{mapMode}}),[a,b]=s.teams.map(t=>s.worlds[t.home]);
    assert.equal(a.owner,0);assert.equal(b.owner,1);assert.ok(Math.hypot((a.x-b.x)*16,(a.y-b.y)*10)>750);
    assert.ok((a.x-50)*(b.x-50)/43.75**2+(a.y-50)*(b.y-50)/40**2<-.98);
    assert.equal(neighborIds(s,a.id).length,neighborIds(s,b.id).length);
  }
});
test('a free-space collision destroys the losing ship without inventing a ground invasion',()=>{
  let s=core(),target=neighborIds(s,s.fleets[0].location).find(id=>s.spaces[id]);s.fleets[1].location=target;
  s=act(act(s,'finish-purchase'),'move',{fleet:s.fleets[0].id,target});assert.equal(s.battle.kind,'space');
  s=resolveBattle(s,{battleId:s.battle.id,winner:0,source:'manual'});assert.equal(s.battle,null);assert.equal(s.fleets.length,1);assert.equal(s.fleets[0].location,target);assert.equal(s.spaces[target].owner,null);assert.equal(Object.values(s.worlds).filter(w=>w.owner===0).length,6);assert.doesNotThrow(()=>validateCampaign(s));
});
test('strict v3 migration preserves money, purchases, fleet identity and locations without modifying input',()=>{
  let s=createV4(),e=ERAS.clone;s=legacyAct(s,'buy-unit',{role:'sniper'});s.version=3;delete s.spaces;delete s.settings.expanded;
  e.worlds.forEach((id,i)=>Object.assign(s.worlds[id],{x:POSITIONS[i][0],y:POSITIONS[i][1]}));
  for(const n of Object.values(s.stations))Object.assign(n,{x:STATIONS[n.id].x,y:STATIONS[n.id].y});
  s.routes=EDGES.filter(([a,b])=>!(a===3&&b===9)&&!(a===5&&b===11)).map(([a,b])=>[e.worlds[a],e.worlds[b]]);
  ['relay-aurek','relay-vergence','relay-besh'].forEach((id,i)=>{for(const n of [[1,7],[3,9],[5,11]][i])s.routes.push([e.worlds[n],id]);});
  const before=structuredClone(s),upgraded=validateCampaign(s);assert.equal(upgraded.version,5);assert.deepEqual(upgraded.teams,s.teams);assert.deepEqual(upgraded.results,s.results);assert.deepEqual(s,before);
  for(const f of upgraded.fleets){const old=s.fleets.find(o=>o.id===f.id);assert.equal(f.location,old.location);assert.equal(f.tier,2);assert.equal(f.troops,150);}
  assert.match(upgraded.log[0].text,/frühere Verluste wurden nicht geschätzt/);s.routes.push(['kamino','geonosis']);assert.throws(()=>validateCampaign(s));
});
test('v4 expanded saves migrate all owned places and only the completed team loses its old orders',()=>{
  let s=createV4({settings:{expanded:true}});s=legacyAct(legacyAct(s,'finish-purchase'),'pass');
  const migrated=validateCampaign(s);assert.equal(Object.keys(migrated.worlds).length,14);assert.equal(migrated.phase,'summary');assert.equal(readyFleets(migrated).length,0);
  for(const id of Object.keys(s.worlds))assert.equal(migrated.worlds[id].owner,s.worlds[id].owner);
  const next=act(migrated,'end-turn');assert.equal(next.active,1);assert.equal(readyFleets(next).length,1);assert.doesNotThrow(()=>validateCampaign(next));
});
test('v4 pending attacks adapt to the new topology while committed invasions retain their outcome',()=>{
  const pending=oldBattle(),migrated=validateCampaign(pending);assert.equal(migrated.fleets[0].location,pending.fleets[0].location);assert.deepEqual(migrated.teams,pending.teams);
  if(migrated.battle)assert.ok(migrated.routes.some(r=>r.includes(migrated.battle.origin)&&r.includes(migrated.battle.target)));else assert.equal(migrated.phase,'move');
  let committed=oldBattle(true);committed=resolveV4(committed,{battleId:committed.battle.id,winner:0,source:'manual',tickets0:9,tickets1:0});
  const continued=validateCampaign(committed);assert.equal(continued.battle.kind,'ground');assert.equal(continued.battle.committed,true);assert.equal(continued.battle.origin,continued.battle.target);assert.equal(continued.fleets[0].troops,150);assert.deepEqual(continued.results,committed.results);
});
test('migration rejects altered legacy geometry, invalid factions and invalid locations before rebuilding',()=>{
  for(const edit of [s=>s.routes.push(['kamino','geonosis']),s=>s.worlds.kamino.x++,s=>s.teams[0].faction='empire',s=>s.fleets[0].location='nowhere',s=>s.teams[0].home='coruscant']){const s=createV4();edit(s);assert.throws(()=>validateCampaign(s));}
});
test('mod specialists require a separate purchase, the correct faction and a supported mission',()=>{
  let s=core();s.teams[0].nova=5000;s=act(s,'buy-unit',{role:'cody'});assert.equal(s.teams[0].nova,2800);assert.throws(()=>act(s,'buy-unit',{role:'bx-commando'}));
  const target='tatooine';s.worlds[target].owner=1;s.fleets[0].location=neighborIds(s,target).find(id=>s.spaces[id]);s=act(act(s,'finish-purchase'),'move',{fleet:s.fleets[0].id,target});assert.throws(()=>act(s,'battle-config',{team:0,roster:['soldier','cody']}));
  s=act(s,'battle-map',{mission:'TJWc_con'});s=act(s,'battle-config',{team:0,roster:['soldier','cody']});assert.doesNotThrow(()=>validateCampaign(s));
  s=act(s,'battle-map',{mission:'tat2c_con'});assert.deepEqual(s.battle.rosters[0],['soldier']);assert.ok(s.teams[0].units.includes('cody'));
});
test('free nodes cannot be imported with territory, income or changed coordinates',()=>{
  for(const edit of [n=>n.owner=0,n=>n.income=20,n=>n.x=5]){const s=createCampaign();edit(s.spaces['space-a']);assert.throws(()=>validateCampaign(s));}
});
test('atlas viewports preserve source aspect ratio and crop surface images',()=>{
  const image=atlasImage('surface',11,'surface');assert.match(image,/viewBox="1254 470.5 418 235.25"/);assert.match(image,/preserveAspectRatio="xMidYMid slice"/);
  assert.match(atlasImage('planet',11),/assets\/artwork\/planets\/planet-11\.png/);assert.match(atlasImage('fleet',3),/assets\/artwork\/fleets\/fleet-03\.png/);assert.match(atlasImage('ship',3),/xMidYMid meet/);
});
test('installed mission audit separates safe definitions, missing files and supported custom classes',async()=>{
  const audit=JSON.parse(await fs.readFile(new URL('../assets/mod-audit.json',import.meta.url)));assert.ok(audit.summary.missionScripts>=141);
  for(const mission of ['TJWc_con','HF3g_con','SULc_con'])assert.equal(missionHealth(audit,mission).available,true);
  assert.equal(missionHealth(audit,'RE1c_con').available,false);assert.equal(missionHealth(audit,'BS1g_con').available,false);
  for(const id of ['bx-commando','cody'])assert.ok(audit.unlockCandidates.some(u=>u.id===id));
});
