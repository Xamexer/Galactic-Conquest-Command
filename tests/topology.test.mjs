import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {buildAnnularGalaxyLayout as buildGalaxyLayout,GALAXY_STAGE,GALAXY_CORE,findRouteCrossings,findRoutesThroughNodes,findCoreIntrusions,segmentsIntersect,dynamicSpaceInfo,galaxyLayout,EXTRA_WORLDS} from '../src/shared/galaxy-layout.js';
import {getPlayableWorlds,getMapDefinition,getUnavailableMapReasons} from '../src/shared/map-catalog.js';
const ids=n=>Array.from({length:n},(_,i)=>'world-'+i);
const nodes=layout=>({...layout.worlds,...layout.spaces,...layout.stationPositions});
test('annular layouts remain planar, clear of every other sprite and outside the core at each supported size',()=>{
  for(const count of [8,12,14,16,18,19,26])for(const rotationDeg of [0,17,45,90,137,180,270,359]){
    const layout=buildGalaxyLayout(ids(count),{rotationDeg});
    assert.deepEqual(layout.stage,GALAXY_STAGE);assert.deepEqual(layout.core,GALAXY_CORE);
    assert.equal(Object.keys(layout.worlds).length,count);assert.ok(Object.keys(layout.spaces).length>=8);assert.equal(Object.keys(layout.stationPositions).length,3);
    assert.deepEqual(findRouteCrossings(layout),[],`Crossing at ${count}/${rotationDeg}`);
    assert.deepEqual(findRoutesThroughNodes(layout),[],`Occluded node at ${count}/${rotationDeg}`);
    assert.deepEqual(findCoreIntrusions(layout),{nodes:[],routes:[]},`Core intrusion at ${count}/${rotationDeg}`);
    assert.equal(new Set(layout.routes.map(r=>[...r].sort().join(':'))).size,layout.routes.length);
    for(const n of Object.values(nodes(layout)))assert.ok(n.x>=5&&n.x<=95&&n.y>=9&&n.y<=91);
    for(const n of Object.values(layout.spaces))assert.equal(n.owner,null),assert.equal(n.income,0),assert.equal(n.kind,'space');
  }
});
test('every world and every transit node is connected and the normal world sizes have four exits each',()=>{
  for(const count of [12,14,16,18,19]){
    const layout=buildGalaxyLayout(ids(count)),seen=new Set([ids(count)[0]]),queue=[...seen];
    while(queue.length){const id=queue.shift();for(const edge of layout.routes)if(edge.includes(id)){const next=edge.find(n=>n!==id);if(!seen.has(next)){seen.add(next);queue.push(next);}}}
    assert.equal(seen.size,Object.keys(nodes(layout)).length);
    for(const id of Object.keys(layout.worlds))assert.equal(layout.routes.filter(r=>r.includes(id)).length,4);
    assert.deepEqual(buildGalaxyLayout(ids(count)),layout,'Layout must not re-roll on each call');
  }
});
test('geometry diagnostics detect crossings, collinear overlaps, third nodes and centre traversal',()=>{
  assert.equal(segmentsIntersect({x:0,y:0},{x:1,y:1},{x:0,y:1},{x:1,y:0}),true);
  assert.equal(segmentsIntersect({x:0,y:0},{x:3,y:0},{x:1,y:0},{x:4,y:0}),true);
  const layout={worlds:{a:{x:10,y:10},b:{x:90,y:90},c:{x:90,y:10},d:{x:10,y:90},middle:{x:50,y:50}},spaces:{},stationPositions:{},routes:[['a','b'],['c','d']]};
  assert.equal(findRouteCrossings(layout).length,1);assert.ok(findRoutesThroughNodes(layout).some(r=>r.node==='middle'));
  assert.ok(findCoreIntrusions(layout).nodes.includes('middle'));assert.equal(findCoreIntrusions(layout).routes.length,2);
});
test('dynamic transit metadata covers the full reserved alphabet and rejects foreign IDs',()=>{
  assert.equal(dynamicSpaceInfo('space-z').name,'Freier Raum Z');assert.equal(dynamicSpaceInfo('space-k').income,0);
  assert.equal(dynamicSpaceInfo('world-a'),null);assert.equal(dynamicSpaceInfo('space-aa'),null);
  assert.throws(()=>buildGalaxyLayout(ids(7)));assert.throws(()=>buildGalaxyLayout([...ids(12),ids(12)[0]]));assert.throws(()=>buildGalaxyLayout(ids(12),{rotationDeg:NaN}));
});
test('legacy geometry and additional world identifiers stay available for save migration',()=>{
  const worlds=['coruscant','naboo','kamino','kashyyyk','yavin4','polis','mygeeto','mustafar','geonosis','felucia','tatooine','utapau'];
  const old=galaxyLayout(worlds);
  assert.deepEqual(old.worlds.coruscant,{x:40,y:21});assert.equal(old.spaces['space-a'].x,19);assert.equal(old.stationPositions['relay-vergence'].y,64);
  assert.deepEqual(EXTRA_WORLDS,['saleucami','sullust']);assert.equal(Object.keys(old.spaces).length,10);
});
test('era-valid world inventories include installed locations without inventing snow or forest missions',()=>{
  const clone=getPlayableWorlds('clone'),civil=getPlayableWorlds('civil');assert.ok(clone.length>=18);assert.ok(civil.length>=19);assert.equal(new Set(clone.map(w=>w.id)).size,clone.length);assert.equal(new Set(civil.map(w=>w.id)).size,civil.length);
  for(const list of [clone,civil])for(const id of ['dagobah','jabba','deathstar','tantive','saleucami','sullust'])assert.ok(list.some(w=>w.id===id));
  assert.ok(civil.some(w=>w.id==='hoth'));assert.ok(civil.some(w=>w.id==='endor'));assert.ok(!clone.some(w=>['hoth','endor'].includes(w.id)));
  assert.equal(getMapDefinition('hoth','civil').groundMission,'hot1g_con');assert.equal(getMapDefinition('hoth','clone').groundMission,null);
  assert.equal(getMapDefinition('bespin','civil').available,false);assert.ok(getUnavailableMapReasons('clone').some(m=>m.id==='hoth'&&m.mission==='re2c_siege'));
  assert.equal(getMapDefinition('jabba','clone').groundMission,'tat3c_con');assert.equal(getMapDefinition('jabba','clone').parentWorld,'tatooine');
});
test('every default ground option and orbit exists with matching teams in the actual installed audit',async()=>{
  const audit=JSON.parse(await fs.readFile(new URL('../assets/mod-audit.json',import.meta.url)));
  for(const era of ['clone','civil'])for(const def of getPlayableWorlds(era)){
    const checked=getMapDefinition(def.id,era,{audit});assert.equal(checked.available,true,def.id);
    assert.equal(checked.groundMissions.length,def.groundMissions.length,`${era}/${def.id}`);assert.equal(checked.spaceMissions.length,def.spaceMissions.length,`${era}/${def.id}/orbit`);
  }
  assert.equal(getMapDefinition('kamino','clone').spaceMissions[0],'K4Mc_ass');assert.equal(getMapDefinition('hoth','civil').spaceMissions[0],'spa8g_ass');
});
test('audit filtering rejects missing, wrong-era or incompatible faction scripts and can release a repaired map',()=>{
  const mission=(id,factions,missingFiles=[])=>({mission:id,kind:id.endsWith('_ass')?'ass':'con',teams:factions.map(faction=>({faction})),errors:[],missingFiles});
  const audit={missions:[mission('BS1g_con',['all','imp'],['missing/load.lvl']),mission('spa1g_ass',['all','imp']),mission('tat2c_con',['all','imp']),mission('spa3c_ass',['rep','cis'])]};
  assert.equal(getMapDefinition('bespin','civil',{audit}).available,false);assert.equal(getMapDefinition('tatooine','clone',{audit}).available,false);
  audit.missions[0].missingFiles=[];assert.equal(getMapDefinition('bespin','civil',{audit}).available,true);
});
