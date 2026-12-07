import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/shared/engine-v9.js';
import * as V8 from '../src/shared/engine-v8.js';
const create=()=>E.createCampaign({settings:{mapSeed:42}});
const act=(s,type,extra={})=>E.applyAction(s,{type,revision:s.revision,...extra});
const pass=s=>act(act(act(s,'finish-purchase'),'pass'),'end-turn');
test('whole-galaxy conquest is the only objective; holding both starting bases never ends the campaign',()=>{
  let s=create();assert.equal(s.version,9);assert.equal(s.settings.victoryMode,'conquest');assert.throws(()=>E.createCampaign({settings:{victoryMode:'capitals'}}));
  s.worlds[s.teams[1].home].owner=0;s.worlds.naboo.owner=1;s.worlds.naboo.garrison=20;s=pass(pass(s));assert.equal(s.winner,null);assert.equal(s.victoryHold,null);assert.deepEqual(E.conquestProgress(s,0),{owned:2,total:Object.keys(s.worlds).length+3});assert.doesNotThrow(()=>E.validateCampaign(s));
});
test('conquering every world still requires the stations, and claiming the last station ends the game',()=>{
  let s=create();for(const w of Object.values(s.worlds))w.owner=0;const target='relay-besh';s.stations['relay-aurek'].owner=0;s.stations['relay-vergence'].owner=0;
  s=pass(pass(s));assert.equal(s.winner,null);const origin=s.routes.find(r=>r.includes(target)).find(id=>id!==target);s.fleets[0].location=origin;s=act(act(s,'finish-purchase'),'move',{fleet:s.fleets[0].id,target});assert.equal(s.winner,0);assert.equal(s.phase,'complete');assert.equal(E.conquestProgress(s,0).owned,E.conquestProgress(s,0).total);assert.doesNotThrow(()=>E.validateCampaign(s));
});
test('a side without worlds can continue from a station and is not prematurely defeated',()=>{
  let s=create();for(const w of Object.values(s.worlds))w.owner=0;s.stations['relay-besh'].owner=1;s.fleets=[];s=pass(s);assert.equal(s.active,1);assert.equal(s.winner,null);assert.deepEqual(E.recoverySites(s,1),['relay-besh']);s.teams[1].nova=0;s=act(s,'build-fleet',{world:'relay-besh',tier:1});assert.equal(s.teams[1].nova,0);assert.equal(s.fleets[0].location,'relay-besh');assert.doesNotThrow(()=>E.validateCampaign(s));
});
test('a free recovery corvette uses the available starting base and is limited to the first replacement hull',()=>{
  let s=create();s.fleets=s.fleets.filter(f=>f.owner!==0);s.teams[0].nova=0;s.worlds.naboo.owner=0;s.worlds.naboo.garrison=20;const home=s.teams[0].home;
  assert.deepEqual(E.recoverySites(s),[home]);assert.equal(E.fleetCost(s,0,1,home),0);assert.equal(E.fleetCost(s,0,1,'naboo'),700);assert.equal(E.fleetCost(s,0,2,home),1200);assert.throws(()=>act(s,'build-fleet',{world:'naboo',tier:1}));
  s=act(s,'build-fleet',{world:home,tier:1});const f=s.fleets.find(f=>f.owner===0);assert.equal(f.troops,100);assert.equal(f.builtRound,s.round);assert.equal(f.movedRound,s.round);assert.equal(E.fleetCost(s,0,1,'naboo'),700);assert.deepEqual(E.recoverySites(s),[]);assert.doesNotThrow(()=>E.validateCampaign(s));
});
test('a replacement waits until the next complete round just like a paid new ship',()=>{
  let s=create();s.fleets=[];s=act(s,'build-fleet',{world:s.teams[0].home,tier:1});const id=s.fleets[0].id;s=act(s,'finish-purchase');assert.deepEqual(E.reachable(s,id),[]);s=act(act(s,'pass'),'end-turn');s=pass(s);s=act(s,'finish-purchase');assert.ok(E.reachable(s,id).length>0);
});
test('lost or blockaded bases allow recovery at another own world, then at a remaining station',()=>{
  for(const blocked of [false,true]){let s=create();s.fleets=s.fleets.filter(f=>f.owner!==0);const home=s.teams[0].home;if(blocked)s.fleets[0].location=home;else s.worlds[home].owner=1;s.worlds.naboo.owner=0;s.worlds.naboo.garrison=20;s.teams[0].nova=0;assert.deepEqual(E.recoverySites(s),['naboo']);s=act(s,'build-fleet',{world:'naboo',tier:1});assert.equal(s.teams[0].nova,0);assert.doesNotThrow(()=>E.validateCampaign(s));}
});
test('stations cannot construct regular paid hulls or generate a second free ship',()=>{
  let s=create();s.fleets=[];for(const w of Object.values(s.worlds))w.owner=1;s.stations['relay-aurek'].owner=0;s.stations['relay-besh'].owner=0;s.teams[0].nova=10000;
  assert.throws(()=>act(s,'build-fleet',{world:'relay-aurek',tier:2}));s=act(s,'build-fleet',{world:'relay-aurek',tier:1});assert.throws(()=>act(s,'build-fleet',{world:'relay-besh',tier:1}));assert.equal(s.teams[0].nova,10000);
});
test('a V8 capital hold is safely removed while cash, troops, purchases and topology are preserved',()=>{
  const old=V8.createCampaign({settings:{mapSeed:42}});old.worlds[old.teams[1].home].owner=0;old.worlds.naboo.owner=1;old.worlds.naboo.garrison=20;old.victoryHold={team:0,startedTurn:0};old.teams[0].nova=123;old.fleets[0].troops=61;const s=E.validateCampaign(old);
  assert.equal(s.version,9);assert.equal(s.settings.victoryMode,'conquest');assert.equal(s.victoryHold,null);assert.equal(s.teams[0].nova,123);assert.equal(s.fleets[0].troops,61);assert.deepEqual(s.routes,old.routes);assert.equal(old.version,8);
});
test('a completed capital-only campaign reopens without inventing a full-map victory',()=>{
  let old=V8.createCampaign({settings:{mapSeed:42}});old.worlds[old.teams[1].home].owner=0;old.worlds.naboo.owner=1;old.worlds.naboo.garrison=20;old.victoryHold={team:0,startedTurn:0};old=passWith(V8,passWith(V8,old));assert.equal(old.winner,0);const s=E.validateCampaign(old);assert.equal(s.winner,null);assert.ok(['move','summary'].includes(s.phase));assert.equal(s.worlds.naboo.owner,1);assert.doesNotThrow(()=>E.validateCampaign(s));
});
function passWith(engine,s){for(const type of ['finish-purchase','pass','end-turn'])s=engine.applyAction(s,{type,revision:s.revision});return s;}
test('invalid wins and stale capital counters cannot be imported under conquest rules',()=>{
  const s=create();s.phase='complete';s.step=5;s.winner=0;assert.throws(()=>E.validateCampaign(s));const other=create();other.victoryHold={team:0,startedTurn:0};assert.throws(()=>E.validateCampaign(other));
});
