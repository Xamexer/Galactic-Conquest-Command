import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/shared/engine-v12.js';
import * as V11 from '../src/shared/engine-v11.js';
import {adjacentSection,previewTarget} from '../src/shared/menu-navigation.js';
import {flightSample,MapEffects} from '../src/shared/presentation-effects.js';
const create=()=>E.createCampaign({settings:{mapSeed:42,mapMode:'random',mapCount:8}});
const act=(s,type,extra={})=>E.applyAction(s,{type,revision:s.revision,...extra});
const visit=(s,section,step=0)=>act(s,'visit-section',{section,step});

test('main sections and preparation subsections are separate and summary can return to preparation',()=>{
  let s=create();assert.equal(s.version,12);assert.equal(adjacentSection(s,1),'move');assert.equal(adjacentSection(s,-1),null);
  s=visit(s,'summary');assert.equal(adjacentSection(s,-1),'move');assert.equal(adjacentSection(s,1),null);assert.equal(E.readyFleets(s).length,1);
  s=visit(s,'purchase',2);assert.equal(s.step,2);s=visit(s,'move');assert.equal(E.readyFleets(s).length,1);assert.doesNotThrow(()=>E.validateCampaign(s));
});
test('returning after a move permits a forgotten purchase but never restores a spent jump',()=>{
  let s=visit(create(),'move'),id=s.fleets[0].id,target=E.reachable(s,id)[0];s=act(s,'move',{fleet:id,target});assert.equal(s.phase,'summary');
  const location=s.fleets[0].location;s=visit(s,'purchase');s=act(s,'buy-unit',{role:'engineer'});assert.ok(s.teams[0].units.includes('engineer'));
  s=visit(s,'move');assert.equal(s.fleets[0].location,location);assert.deepEqual(E.reachable(s,id),[]);assert.equal(s.fleets[0].movedRound,s.round);
  assert.doesNotThrow(()=>E.validateCampaign(s));
});
test('a ship purchased after revisiting preparation must still wait for the next full round',()=>{
  let s=create();s.teams[0].nova=5000;const site=Object.values(s.worlds).find(w=>w.owner===null);site.owner=0;site.garrison=20;
  s=visit(visit(s,'summary'),'purchase',2);s=act(s,'build-fleet',{world:site.id,tier:1});const built=s.fleets.at(-1);assert.equal(built.movedRound,s.round);
  s=visit(s,'move');assert.deepEqual(E.reachable(s,built.id),[]);assert.ok(E.reachable(s,s.fleets[0].id).length);assert.doesNotThrow(()=>E.validateCampaign(s));
});
test('section browsing does not pay income; only handing over both team turns advances the round',()=>{
  let s=create();for(let i=0;i<4;i++)s=visit(visit(visit(s,'summary'),'purchase',i%3),'move');assert.deepEqual(s.teams.map(t=>t.nova),[1000,1000]);
  s=act(visit(s,'summary'),'end-turn');assert.equal(s.active,1);assert.equal(s.round,1);assert.deepEqual(s.teams.map(t=>t.nova),[1000,1000]);
  s=act(visit(s,'summary'),'end-turn');assert.equal(s.round,2);assert.deepEqual(s.teams.map(t=>t.nova),[1200,1200]);assert.doesNotThrow(()=>E.validateCampaign(s));
});
test('open battles prevent section browsing, preserving the mandatory two-team plan',()=>{
  let s=create();const target=Object.values(s.worlds).find(w=>w.owner===null);target.owner=1;target.garrison=70;
  s.fleets[0].location=s.routes.find(r=>r.includes(target.id)).find(id=>id!==target.id);s=act(visit(s,'move'),'move',{fleet:s.fleets[0].id,target:target.id});
  assert.equal(s.phase,'battle');assert.equal(adjacentSection(s,-1),null);assert.throws(()=>visit(s,'purchase'));assert.doesNotThrow(()=>E.validateCampaign(s));
});
test('V11 battle-ready saves migrate without changing controllers, combat plan or campaign progress',()=>{
  const old=V11.createCampaign({settings:{mapSeed:42}});old.teams[0].nova=123;
  const s=E.validateCampaign(old);assert.equal(s.version,12);assert.equal(old.version,11);
  for(const key of ['id','settings','teams','players','worlds','stations','spaces','fleets','routes','battle','results','missionDecks'])assert.deepEqual(s[key],old[key],key);
});
test('the preview target exists only inside the cursor radius and updates with moving node positions',()=>{
  const nodes=[{id:'a',x:20,y:30},{id:'b',x:50,y:40}];assert.equal(previewTarget({x:320,y:300},nodes,40),'a');
  assert.equal(previewTarget({x:361,y:300},nodes,40),null);assert.equal(previewTarget({x:800,y:400},nodes,40),'b');
  nodes[1].x=60;assert.equal(previewTarget({x:800,y:400},nodes,40),null);
});
test('ship flight starts and ends at the actual docks, easing without teleporting or overshooting',()=>{
  const a={x:10,y:30},b={x:210,y:30},start=flightSample(a,b,0),end=flightSample(a,b,1);assert.equal(start.x,a.x);assert.equal(start.y,a.y);assert.equal(end.x,b.x);assert.ok(Math.abs(end.y-b.y)<1e-8);
  let last=a.x;for(let i=0;i<=100;i++){const p=flightSample(a,b,i/100);assert.ok(p.x>=last&&p.x<=b.x);last=p.x;assert.ok(p.y>=29.99&&p.y<=49);}
});
test('cosmetic battle particles are bounded and expire without touching campaign state',()=>{
  const previous=globalThis.requestAnimationFrame;globalThis.requestAnimationFrame=()=>1;
  const c={clearRect(){},beginPath(){},arc(){},fill(){},moveTo(){},lineTo(){},stroke(){}};
  try{const fx=new MapEffects(c,()=>({width:1280,height:720}));for(let i=0;i<8;i++)fx.burst(100,100,60);assert.ok(fx.particles.length<=160);fx.skirmish(()=>({x:100,y:100}));fx.draw(performance.now()+2500);assert.equal(fx.particles.length,0);assert.equal(fx.shots.length,0);}finally{globalThis.requestAnimationFrame=previous;}
});
