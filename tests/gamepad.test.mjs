import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GamepadMenu,commandInputEnabled} from '../src/shared/gamepad.js';

test('both assigned captains receive simultaneous presses and independent direction repeats, with crew excluded',()=>{
  globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};
  let buttons=[],axes=[0,0],owners=['native:p1','native:p3'];const presses=[],directions=[];
  const menu=new GamepadMenu({owner:()=>owners,getPads:()=>[0,1,2,3].map(i=>({id:'native:p'+(i+1),index:i,axes,buttons:Array.from({length:16},(_,b)=>({pressed:buttons.includes(b)}))})),onPress:(key,pad)=>presses.push([key,pad.id]),onDirection:(dir,pad)=>directions.push([dir,pad.id])});
  menu.poll(0);buttons=[0];axes=[1,0];menu.poll(20);assert.deepEqual(presses,[['accept','native:p1'],['accept','native:p3']]);assert.deepEqual(directions,[['right','native:p1'],['right','native:p3']]);
  owners=['native:p1','native:p3'];menu.poll(321);assert.equal(directions.length,4);assert.equal(presses.length,2);
  owners='native:p3';menu.poll(700);assert.equal(directions.length,4);axes=[0,0];buttons=[];menu.poll(710);axes=[-1,0];buttons=[0];menu.poll(720);assert.deepEqual(presses.at(-1),['accept','native:p3']);assert.deepEqual(directions.at(-1),['left','native:p3']);menu.destroy();
});

test('map stick receives true diagonal analog vectors while d-pad remains a discrete alternative',()=>{
  globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};let axes=[0,0],dpad=false;const vectors=[],directions=[];
  const menu=new GamepadMenu({owner:()=>0,getPads:()=>[{id:'native:one',index:0,axes,buttons:Array.from({length:16},(_,i)=>({pressed:dpad&&i===15}))}],onPress:()=>{},onStick:(v,dt)=>{vectors.push({...v,dt});return true;},onDirection:d=>directions.push(d)});
  menu.poll(0);axes=[.8,.4];menu.poll(20);assert.ok(vectors.at(-1).x>0&&vectors.at(-1).y>0);assert.ok(Math.abs(vectors.at(-1).x/vectors.at(-1).y-2)<1e-6);assert.equal(vectors.at(-1).dt,.02);assert.deepEqual(directions,[]);dpad=true;menu.poll(40);assert.deepEqual(directions,['right']);menu.destroy();
});
test('captain changes route all menu buttons to P1/P3 for 2vs2 and P1/P2 for 1vs1',()=>{
  let pads=[],owner=0;const received=[];
  globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{getGamepads:()=>pads}});
  const menu=new GamepadMenu({owner:()=>owner,onPress:(key,pad)=>received.push([key,pad.index]),onDirection:()=>{}});
  const frame=(pressed)=>{pads=Array.from({length:4},(_,index)=>({index,axes:[0,0],buttons:Array.from({length:16},(_,i)=>({pressed:i===pressed}))}));menu.poll(100);};
  frame(0);assert.deepEqual(received,[['accept',0]]);frame(-1);owner=2;frame(0);assert.deepEqual(received.at(-1),['accept',2]);
  frame(-1);owner=1;frame(9);assert.deepEqual(received.at(-1),['pause',1]);
  frame(-1);owner=6;const n=received.length;frame(0);assert.equal(received.length,n);menu.destroy();
});
test('native input ownership follows the assigned GUID after device indexes change',()=>{
  globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};
  let pressed=false,owner='native:captain';const actions=[];
  const pad=(id,index)=>({id,index,axes:[0,0],buttons:Array.from({length:16},(_,i)=>({pressed:pressed&&i===0}))});
  const menu=new GamepadMenu({owner:()=>owner,getPads:()=>[pad('native:opponent',0),pad('native:captain',3)],onPress:(key,p)=>actions.push([key,p.id]),onDirection:()=>{}});
  pressed=true;menu.poll(0);assert.deepEqual(actions,[['accept','native:captain']]);pressed=false;menu.poll(10);owner='native:disconnected';pressed=true;menu.poll(20);assert.equal(actions.length,1);menu.destroy();
});
test('background and battle input cannot claim controllers or activate the browser menu',()=>{
  globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};let pressed=true,enabled=false,claims=0,actions=0;
  const menu=new GamepadMenu({owner:()=>null,enabled:()=>enabled,getPads:()=>[{id:'native:one',index:0,axes:[0,0],buttons:Array.from({length:16},(_,i)=>({pressed:pressed&&i===0}))}],onClaim:()=>{claims++;return false;},onPress:()=>actions++,onDirection:()=>{}});
  menu.poll(0);enabled=true;menu.poll(10);assert.equal(claims,0);assert.equal(actions,0);pressed=false;menu.poll(20);pressed=true;menu.poll(30);assert.equal(claims,1);assert.equal(actions,1);menu.destroy();
});
test('menu input requires this focused visible page and stops throughout a managed battle',()=>{
  const active={focused:true,hidden:false,battleStarted:false,sessionStatus:'complete',foreground:'msedge'};
  assert.equal(commandInputEnabled(active),true);
  assert.equal(commandInputEnabled({...active,focused:false}),false);
  assert.equal(commandInputEnabled({...active,hidden:true}),false);
  assert.equal(commandInputEnabled({...active,foreground:'BattlefrontII'}),false);
  for(const sessionStatus of ['starting','running','stopping'])assert.equal(commandInputEnabled({...active,battleStarted:true,sessionStatus}),false);
});
test('returning from a suspended game requires neutral input even if no background frames ran',()=>{
  globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};
  let pressed=false,axis=0;const actions=[],directions=[];
  const menu=new GamepadMenu({owner:()=>0,getPads:()=>[{id:'Xbox',index:0,axes:[axis,0],buttons:Array.from({length:16},(_,i)=>({pressed:pressed&&i===0}))}],onPress:key=>actions.push(key),onDirection:dir=>directions.push(dir)});
  menu.poll(0);menu.suspend();pressed=true;axis=1;menu.poll(1000);
  assert.deepEqual(actions,[]);assert.deepEqual(directions,[]);
  pressed=false;menu.poll(1010);assert.deepEqual(directions,[]);
  axis=0;menu.poll(1020);pressed=true;axis=1;menu.poll(1030);
  assert.deepEqual(actions,['accept']);assert.deepEqual(directions,['right']);menu.destroy();
});
test('a new captain must release an already held stick before moving the menu',()=>{
  globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};
  let owner=0,axis=1;const directions=[];
  const menu=new GamepadMenu({owner:()=>owner,getPads:()=>[0,1].map(index=>({id:'Xbox',index,axes:[index===1?axis:0,0],buttons:Array.from({length:16},()=>({pressed:false}))})),onPress:()=>{},onDirection:dir=>directions.push(dir)});
  menu.poll(0);owner=1;menu.poll(1000);assert.deepEqual(directions,[]);
  axis=0;menu.poll(1010);axis=1;menu.poll(1020);assert.deepEqual(directions,['right']);menu.destroy();
});
const device=(id,index,pressed=[],axes=[0,0])=>({id,index,axes,buttons:Array.from({length:16},(_,i)=>({pressed:pressed.includes(i)}))});
function harness(owner='native:captain'){
  globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};
  const h={owner,pads:[],enabled:true,actions:[],directions:[],claims:[],recoveries:[],time:0};
  h.menu=new GamepadMenu({owner:()=>h.owner,enabled:()=>h.enabled,getPads:()=>h.pads,onPress:(key,pad)=>h.actions.push([key,pad.id]),onDirection:dir=>h.directions.push(dir),onClaim:pad=>{h.claims.push(pad.id);return false;},onRecovery:pad=>{h.recoveries.push(pad.id);h.recover?.(pad);}});
  h.poll=pads=>{if(pads)h.pads=pads;h.menu.poll(h.time+=400);};return h;
}
test('only a fresh Start opens controller recovery when the assigned captain is missing',()=>{
  const h=harness();h.poll([device('native:other',2)]);
  for(const index of [0,1,2,3,4,5,12,13,14,15]){h.poll([device('native:other',2,[index])]);h.poll([device('native:other',2)]);}
  assert.deepEqual(h.recoveries,[]);assert.deepEqual(h.actions,[]);assert.deepEqual(h.directions,[]);
  h.poll([device('native:other',2,[9])]);assert.deepEqual(h.recoveries,['native:other']);assert.deepEqual(h.actions,[]);
  h.poll();assert.equal(h.recoveries.length,1);h.poll([device('native:other',2)]);h.poll([device('native:other',2,[9])]);assert.equal(h.recoveries.length,2);h.menu.destroy();
});
test('a present captain retains menu ownership and other players cannot open recovery',()=>{
  const h=harness();h.poll([device('native:other',0),device('native:captain',3)]);
  h.poll([device('native:other',0,[9]),device('native:captain',3)]);assert.deepEqual(h.recoveries,[]);assert.deepEqual(h.actions,[]);
  h.poll([device('native:other',0),device('native:captain',3,[9])]);assert.deepEqual(h.actions,[['pause','native:captain']]);assert.deepEqual(h.recoveries,[]);h.menu.destroy();
});
test('unassigned menus retain normal first-controller navigation without invoking recovery',()=>{
  const h=harness(null);h.poll([device('native:first',5),device('native:second',7)]);
  h.poll([device('native:first',5,[9]),device('native:second',7,[0])]);assert.deepEqual(h.actions,[['pause','native:first']]);assert.deepEqual(h.recoveries,[]);h.menu.destroy();
});
test('recovery is disabled in the background and must wait for released buttons and sticks after return',()=>{
  const h=harness();h.enabled=false;h.poll([device('native:other',0,[9],[1,0])]);h.enabled=true;h.poll();assert.deepEqual(h.recoveries,[]);
  h.poll([device('native:other',0,[],[1,0])]);h.poll([device('native:other',0,[9],[1,0])]);assert.deepEqual(h.recoveries,[]);
  h.poll([device('native:other',0)]);h.poll([device('native:other',0,[9])]);assert.deepEqual(h.recoveries,['native:other']);assert.deepEqual(h.actions,[]);h.menu.destroy();
});
test('a newly hotplugged recovery controller must release its held Start before use',()=>{
  const h=harness();h.poll([]);h.poll([device('native:other',0,[9])]);assert.deepEqual(h.recoveries,[]);
  h.poll([device('native:other',0)]);h.poll([device('native:other',0,[9])]);assert.deepEqual(h.recoveries,['native:other']);h.menu.destroy();
});
test('GUID ownership and held-button edges survive controller index reordering',()=>{
  const h=harness();h.poll([device('native:captain',0),device('native:other',1)]);
  h.poll([device('native:captain',0,[0]),device('native:other',1)]);assert.deepEqual(h.actions,[['accept','native:captain']]);
  h.poll([device('native:other',0),device('native:captain',4,[0])]);assert.equal(h.actions.length,1);assert.deepEqual(h.recoveries,[]);
  h.poll([device('native:other',0),device('native:captain',4)]);h.poll([device('native:other',0),device('native:captain',4,[0])]);assert.deepEqual(h.actions,[['accept','native:captain'],['accept','native:captain']]);h.menu.destroy();
});
test('a replacement pad reusing a numeric owner index cannot inherit a held confirm or stick',()=>{
  const h=harness(0);h.poll([device('Xbox old',0)]);h.poll([device('Xbox replacement',0,[0],[1,0])]);assert.deepEqual(h.actions,[]);assert.deepEqual(h.directions,[]);
  h.poll([device('Xbox replacement',0,[],[1,0])]);h.poll([device('Xbox replacement',0,[0],[1,0])]);assert.deepEqual(h.actions,[]);
  h.poll([device('Xbox replacement',0)]);h.poll([device('Xbox replacement',0,[0],[1,0])]);assert.deepEqual(h.actions,[['accept','Xbox replacement']]);assert.deepEqual(h.directions,['right']);h.menu.destroy();
});
test('opening recovery consumes simultaneous confirms and held Start cannot close the new menu',()=>{
  const h=harness();h.recover=()=>{h.owner=null;};h.poll([device('native:one',0),device('native:two',1)]);
  h.poll([device('native:one',0,[9]),device('native:two',1,[0])]);assert.deepEqual(h.recoveries,['native:one']);assert.deepEqual(h.actions,[]);assert.deepEqual(h.claims,[]);
  h.poll();assert.deepEqual(h.actions,[]);assert.deepEqual(h.claims,[]);
  h.poll([device('native:one',0),device('native:two',1)]);h.poll([device('native:one',0,[0]),device('native:two',1)]);assert.deepEqual(h.actions,[['accept','native:one']]);assert.deepEqual(h.claims,['native:one']);h.menu.destroy();
});
test('a returning captain must neutralize held input before controlling either menu or recovery',()=>{
  const h=harness();h.poll([device('native:captain',0)]);h.poll([]);h.poll([device('native:captain',6,[0,9],[1,0])]);assert.deepEqual(h.actions,[]);assert.deepEqual(h.directions,[]);assert.deepEqual(h.recoveries,[]);
  h.poll([device('native:captain',6)]);h.poll([device('native:captain',6,[0])]);assert.deepEqual(h.actions,[['accept','native:captain']]);h.menu.destroy();
});
test('shoulders and triggers are separate actions; held triggers and opposing triggers cannot repeatedly switch sections',()=>{
  const h=harness();h.poll([device('native:captain',0)]);
  for(const [index,key]of [[4,'previous'],[5,'next'],[6,'sectionPrevious'],[7,'sectionNext']]){
    h.poll([device('native:captain',0,[index])]);assert.equal(h.actions.at(-1)[0],key);const count=h.actions.length;h.poll();h.poll();assert.equal(h.actions.length,count);h.poll([device('native:captain',0)]);
  }
  const count=h.actions.length;h.poll([device('native:captain',0,[6,7])]);assert.equal(h.actions.length,count);
  h.poll([device('native:captain',0)]);h.enabled=false;h.poll([device('native:captain',0,[7])]);h.enabled=true;h.poll();assert.equal(h.actions.length,count);
  h.poll([device('native:captain',0)]);h.poll([device('native:captain',0,[7])]);assert.equal(h.actions.at(-1)[0],'sectionNext');h.menu.destroy();
});
