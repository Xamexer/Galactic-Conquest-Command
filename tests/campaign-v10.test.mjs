import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/shared/engine-v10.js';
import * as V9 from '../src/shared/engine-v9.js';
import {ERAS} from '../src/shared/catalog.js';
import {getCampaignWorlds} from '../src/shared/map-catalog.js';
import {randomWorldSelection,estimateCampaignDuration,recommendedWorldCount,formatCampaignTime} from '../src/shared/campaign-size.js';
import {findRouteCrossings,findRoutesThroughNodes,findCoreIntrusions} from '../src/shared/galaxy-layout.js';
const create=(count,seed=42,era='clone')=>E.createCampaign({era,settings:{mapMode:'random',mapCount:count,mapSeed:seed}});

test('a size-selected campaign contains exactly that many era-valid locations including both starting bases',()=>{
  for(const era of ['clone','civil'])for(const count of [4,6,8,12,getCampaignWorlds(era).length]){
    const s=create(count,42,era),ids=Object.keys(s.worlds);
    assert.equal(s.version,10);assert.equal(ids.length,count);assert.equal(Object.keys(s.stations).length,3);
    assert.equal(E.conquestProgress(s,0).total,count+3);
    assert.ok(ERAS[era].homes.every(id=>ids.includes(id)));
    assert.deepEqual(Object.values(s.worlds).filter(w=>w.owner!==null).map(w=>w.id).sort(),[...ERAS[era].homes].sort());
    assert.ok(ids.every(id=>getCampaignWorlds(era).some(w=>w.id===id)));assert.ok(!ids.includes('jabba'));
    assert.equal(E.validateCampaign(s).id,s.id);
  }
});

test('random selection is saved, repeatable by seed, varied between seeds and includes installations in its pool',()=>{
  const a=create(6,71),b=create(6,72),restored=E.validateCampaign(JSON.parse(JSON.stringify(a)));
  assert.deepEqual(restored.settings.mapWorlds,a.settings.mapWorlds);assert.deepEqual(restored.routes,a.routes);assert.deepEqual(restored.worlds,a.worlds);
  assert.deepEqual(create(6,71).settings.mapWorlds,a.settings.mapWorlds);assert.notDeepEqual(a.settings.mapWorlds,b.settings.mapWorlds);
  const seen=new Set(Array.from({length:50},(_,seed)=>randomWorldSelection('clone',6,seed)).flat());assert.ok(seen.has('deathstar'));assert.ok(seen.has('tantive'));assert.ok(seen.has('umbara'));
});

test('every supported small size has connected, bounded, non-crossing routes clear of the core and sprites',()=>{
  for(const count of [4,5,6,7])for(let seed=0;seed<12;seed++){
    const s=create(count,seed),layout={worlds:s.worlds,spaces:s.spaces,stationPositions:s.stations,routes:s.routes},nodes={...s.worlds,...s.spaces,...s.stations},seen=new Set([s.teams[0].home]),queue=[...seen];
    while(queue.length){const at=queue.shift();for(const route of s.routes)if(route.includes(at)){const id=route.find(id=>id!==at);if(!seen.has(id)){seen.add(id);queue.push(id);}}}
    assert.equal(seen.size,Object.keys(nodes).length);assert.deepEqual(findRouteCrossings(layout),[]);assert.deepEqual(findRoutesThroughNodes(layout),[]);assert.deepEqual(findCoreIntrusions(layout),{nodes:[],routes:[]});
    for(const route of s.routes){const [a,b]=route.map(id=>nodes[id]);assert.ok(Math.hypot((a.x-b.x)*16,(a.y-b.y)*10)<=390.001);}
  }
});

test('invalid counts, inconsistent saved draws and missing bases are rejected',()=>{
  for(const count of [undefined,0,2,3,4.5,19,100,'6'])assert.throws(()=>create(count));
  const s=create(6);s.settings.mapCount=8;assert.throws(()=>E.validateCampaign(s));
  const other=create(6);other.settings.mapWorlds.reverse();assert.throws(()=>E.validateCampaign(other));
  assert.throws(()=>E.createCampaign({settings:{mapMode:'custom',mapWorlds:['naboo','tatooine','deathstar','umbara']}}));
  assert.throws(()=>E.createCampaign({settings:{mapMode:'all',mapCount:6}}));
});

test('full, core and manually selected campaigns remain available alongside the slider',()=>{
  const all=E.createCampaign({settings:{mapSeed:42}}),core=E.createCampaign({settings:{mapMode:'core',mapSeed:42}}),custom=E.createCampaign({settings:{mapMode:'custom',mapWorlds:randomWorldSelection('clone',4,42),mapSeed:42}});
  assert.equal(Object.keys(all.worlds).length,18);assert.equal(Object.keys(core.worlds).length,12);assert.equal(Object.keys(custom.worlds).length,4);
  assert.doesNotThrow(()=>E.validateCampaign(custom));
});

test('existing V9 saves keep their selection, geometry, progress and controller seats',()=>{
  const old=V9.createCampaign({era:'civil',players:[{name:'Musa',controller:'pad-a'},{name:'P2',controller:'pad-b'}],settings:{mapSeed:73,mapMode:'core'}});
  old.teams[0].nova=123;old.fleets[0].troops=67;const snapshot=structuredClone(old),s=E.validateCampaign(old);
  assert.equal(s.id,old.id);assert.equal(s.version,10);assert.equal(old.version,9);
  for(const key of ['worlds','spaces','stations','routes','fleets','players','teams','results','missionDecks','settings'])assert.deepEqual(s[key],snapshot[key],key);
  assert.deepEqual(E.validateCampaign(s),s);
});

