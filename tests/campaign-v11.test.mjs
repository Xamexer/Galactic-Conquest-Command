import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/shared/engine-v11.js';
import * as V10 from '../src/shared/engine-v10.js';
import {buildLoopGalaxyLayout,findRouteCrossings,findRoutesThroughNodes,findCoreIntrusions} from '../src/shared/galaxy-layout.js';
import {nodeOffset,moveGalaxy,renderedNodePosition} from '../src/shared/galaxy-motion.js';
import {getCampaignWorlds} from '../src/shared/map-catalog.js';
import {estimateCampaignDuration,recommendedWorldCount,formatCampaignTime,CAMPAIGN_TEMPOS} from '../src/shared/campaign-size.js';

function connected(ids,routes,removed=null){
  const start=ids.find(id=>id!==removed),seen=new Set([start]),queue=[start];
  while(queue.length){const at=queue.shift();for(const route of routes)if(!route.includes(removed)&&route.includes(at)){const id=route.find(id=>id!==at);if(!seen.has(id)){seen.add(id);queue.push(id);}}}
  return seen.size===ids.length-(removed?1:0);
}
test('new random maps have one complete loop through every node, with no bridge or single-node chokepoint',()=>{
  for(const count of [4,6,8,12,18,19])for(let seed=0;seed<30;seed++){
    const ids=getCampaignWorlds('civil').slice(0,count).map(w=>w.id),l=buildLoopGalaxyLayout(ids,{seed,homes:ids.slice(0,2)}),nodes=Object.keys({...l.worlds,...l.spaces,...l.stationPositions}),ring=l.routes.slice(0,nodes.length);
    assert.equal(l.backbone.length,nodes.length);assert.equal(new Set(l.backbone).size,nodes.length);assert.ok(connected(nodes,ring));
    for(const id of nodes){assert.equal(ring.filter(r=>r.includes(id)).length,2);assert.ok(connected(nodes,l.routes,id),`cut node ${id}/${count}/${seed}`);}
    assert.deepEqual(findRouteCrossings(l),[]);assert.deepEqual(findRoutesThroughNodes(l),[]);assert.deepEqual(findCoreIntrusions(l),{nodes:[],routes:[]});
  }
});
test('loop maps remain planar during independent motion, and their saved seed is deterministic',()=>{
  for(let seed=0;seed<12;seed++){
    const s=E.createCampaign({settings:{mapMode:'random',mapCount:8,mapSeed:seed}});assert.equal(s.settings.mapLayout,'loop');assert.deepEqual(E.validateCampaign(s).routes,s.routes);
    for(let time=0;time<60000;time+=7500){const nodes=Object.fromEntries([...Object.values(s.worlds),...Object.values(s.spaces),...Object.values(s.stations)].map(n=>{const d=nodeOffset(n.id,time);return [n.id,{x:n.x+d.x/16,y:n.y+d.y/10}];}));assert.deepEqual(findRouteCrossings({worlds:nodes,spaces:{},stationPositions:{},routes:s.routes}),[]);}
  }
});
test('the reported untouched eight-world opening is repaired without resetting its selected locations or armies',()=>{
  const old=V10.createCampaign({settings:{mapSeed:1225354205,mapMode:'custom',mapWorlds:['kamino','geonosis','mygeeto','yavin4','mustafar','tatooine','deathstar','saleucami']}});
  const before=structuredClone(old),s=E.validateCampaign(old),ids=Object.keys({...s.worlds,...s.spaces,...s.stations});
  assert.equal(s.version,11);assert.equal(s.id,old.id);assert.equal(s.settings.mapLayout,'loop');assert.deepEqual(s.settings.mapWorlds,old.settings.mapWorlds);
  assert.deepEqual(s.fleets,old.fleets);assert.deepEqual(s.teams,old.teams);assert.deepEqual(s.players,old.players);assert.deepEqual(old,before);
  for(const id of ids)assert.ok(connected(ids,s.routes,id));assert.deepEqual(E.validateCampaign(s),s);
});
test('a played scatter campaign retains its exact existing geometry and any open battle',()=>{
  let old=V10.createCampaign({settings:{mapSeed:42}});old=V10.applyAction(old,{type:'finish-purchase',revision:old.revision});
  const s=E.validateCampaign(old);assert.equal(s.settings.mapLayout,'scatter');for(const key of ['routes','worlds','spaces','stations','fleets','teams','battle','results'])assert.deepEqual(s[key],old[key],key);
});
test('short battles change real reserves and orbital score, retaining campaign objective and class costs',()=>{
  const s=E.createCampaign({settings:{...CAMPAIGN_TEMPOS.fast,mapMode:'random',mapCount:12,mapSeed:42}}),normal=E.createCampaign({settings:{mapSeed:42}});
  assert.equal(s.settings.tickets,100);assert.equal(s.settings.spacePoints,50);assert.equal(s.fleets[0].troops,100);assert.equal(s.worlds.kamino.garrison,150);assert.equal(E.fleetCapacity(s,3),160);
  assert.equal(E.unitCost(s,'engineer'),E.unitCost(normal,'engineer'));assert.equal(s.settings.victoryMode,'conquest');assert.doesNotThrow(()=>E.validateCampaign(s));
});
test('current duration estimates reflect loop topology and actual preset, with uncertainty and editable match assumption',()=>{
  for(const preset of ['standard','fast'])for(const minutes of [4,5,6,12]){
    let previous=0;for(let count=4;count<=19;count++){const d=estimateCampaignDuration(count,minutes,preset);assert.ok(d.lowMinutes<d.minutes&&d.minutes<d.highMinutes);assert.ok(d.minutes>=previous);assert.equal(d.samples,750);previous=d.minutes;}
  }
  const normal=estimateCampaignDuration(12,6),fast=estimateCampaignDuration(12,5,'fast');assert.ok(fast.minutes<normal.minutes);assert.ok(fast.minutes>=210&&fast.minutes<=250);
  assert.equal(recommendedWorldCount('clone'),6);assert.equal(formatCampaignTime(198),'3 Std. 15 Min.');assert.equal(formatCampaignTime(180),'3 Std.');
  assert.throws(()=>estimateCampaignDuration(3));assert.throws(()=>estimateCampaignDuration(6,0));assert.throws(()=>estimateCampaignDuration(6,6,'unknown'));
});
test('display-frame movement uses transforms, keeps paths and ships aligned and survives selection without phase resets',()=>{
  const previous=globalThis.document,attrs={},node={dataset:{world:'kamino',x:'20',y:'30'},style:{},querySelector:()=>true},ship={dataset:{location:'kamino'},style:{}},line={dataset:{from:'kamino',to:'kamino'},setAttribute(k,v){attrs[k]=v;}},head={};
  const board={querySelectorAll:s=>s==='[data-world]'?[node]:s==='.route'?[line]:s==='.map-fleet'?[ship]:[],querySelector:()=>({firstElementChild:head})};
  globalThis.document={querySelector:()=>board};
  try{
    moveGalaxy(1000);const a={...renderedNodePosition('kamino')},transform=node.style.translate;assert.equal(node.style.left,undefined);assert.equal(Number(attrs.x1),a.x);assert.equal(ship.style.translate,transform);
    moveGalaxy(1016);const b={...renderedNodePosition('kamino')};assert.notEqual(node.style.translate,transform);assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<.02);assert.equal(Number(attrs.x1),b.x);
    moveGalaxy(1016);assert.deepEqual(renderedNodePosition('kamino'),b);moveGalaxy(1016,false);assert.equal(node.style.translate,'0.000px 0.000px');assert.equal(Number(attrs.x1),20);
  }finally{globalThis.document=previous;}
});
