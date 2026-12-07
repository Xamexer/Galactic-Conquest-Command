import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deflateSync} from 'node:zlib';
import {WarmRuntime,runtimeSignature,parseStandbyReceipt} from '../src/server/warm-runtime.mjs';
import {BattleBridge,GUID} from '../src/server/bridge.mjs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const runtime='abc123abc123abc123abc123';
const receipt=s=>Buffer.concat([Buffer.alloc(4),deflateSync(Buffer.from(s))]);
test('waiting-world acknowledgements require this runtime, this sequence, a valid player and zero active units',()=>{
 const data=receipt(runtime+'|3|1|parked|0|0|verified');
 assert.equal(parseStandbyReceipt(data,runtime,3,2),1);
 assert.equal(parseStandbyReceipt(data,'b'.repeat(24),3,2),null);
 assert.equal(parseStandbyReceipt(data,runtime,2,2),null);
 assert.equal(parseStandbyReceipt(data,runtime,3,1),null);
 assert.equal(parseStandbyReceipt(receipt(runtime+'|3|0|parked|0|1|verified'),runtime,3,2),null);
 assert.equal(parseStandbyReceipt(receipt(runtime+'|3|0|parked|0|0|wrong_mission'),runtime,3,2),null);
 assert.equal(parseStandbyReceipt(receipt(runtime+'|3|0|result|0|0'),runtime,3,2),null);
 assert.equal(parseStandbyReceipt(Buffer.from('broken'),runtime,3,2),null);
});
test('a changed controller slot, player order, layout or campaign prevents reusing the existing Nucleus hooks',async()=>{
 const state={id:'campaign',playerCount:2},config={controllers:['a','b'],layout:'vertical',gamePath:'game.exe'},pads=[{guid:'a',xinputIndex:1},{guid:'b',xinputIndex:0}];
 const signature=runtimeSignature(state,config,pads),manager=new WarmRuntime(process.cwd());
 manager.runtime={status:'parked',signature,playerCount:2,pids:[20,21],controlProfiles:{0:{name:'Player',source:'Player1_gamepad'},1:{name:'Player',source:'Player1_gamepad'}}};manager.pids=async()=>[20,21];
 assert.equal(await manager.valid(signature),true);
 for(const changed of [runtimeSignature({...state,id:'new'},config,pads),runtimeSignature(state,{...config,layout:'quad'},pads),runtimeSignature(state,{...config,controllers:['b','a']},pads),runtimeSignature(state,config,[{guid:'a',xinputIndex:0},{guid:'b',xinputIndex:1}]),runtimeSignature(state,config,[{...pads[0],error:'unplugged'},pads[1]])])assert.equal(await manager.valid(changed),false);
 manager.pids=async()=>[20,99];assert.equal(await manager.valid(signature),false);
 manager.pids=async()=>[20,21];assert.equal(await manager.valid(runtimeSignature(state,{...config,keepInstances:false},pads)),false);
 manager.pids=async()=>[20,21];manager.runtime.status='playing';assert.equal(await manager.valid(signature),false);
 manager.runtime.status='parked';delete manager.runtime.controlProfiles[1];assert.equal(await manager.valid(signature),false);
});
test('parking loads only an inert waiting world, returns focus before loading and never queues a real next battle',async()=>{
 const manager=new WarmRuntime(process.cwd()),steps=[];manager.runtime={status:'playing',playerCount:2};
 manager.all=async op=>steps.push(op);manager.focus=async target=>steps.push('focus:'+target);manager.publish=async p=>{steps.push('publish:'+p.kind);assert.equal(p.hookPlans[0].kind,'standby');assert.notEqual(p.hookPlans[0].nonce,'old');};manager.changeMap=async map=>steps.push('map:'+map);manager.waitStandby=async()=>steps.push('confirmed');
 const plan={kind:'ground',mission:'tat2c_con',hookPlans:[{nonce:'old'}]};await manager.park(plan);
 assert.deepEqual(steps,['mute','focus:command','publish:standby','confirmed','park','focus:command']);
 assert.equal(manager.runtime.status,'parked');assert.equal(plan.kind,'ground');assert.equal(plan.hookPlans[0].nonce,'old');
});
test('only an explicitly confirmed new battle wakes the windows before the native client changes worlds',async()=>{
 const manager=new WarmRuntime(process.cwd()),steps=[];manager.runtime={id:runtime,dir:'own-launcher',status:'parked'};
 manager.publish=async p=>steps.push('publish:'+p.id);manager.changeMap=async map=>steps.push('map:'+map);manager.all=async op=>steps.push(op);manager.focus=async op=>steps.push('focus:'+op);manager.command=async(i,op)=>steps.push(op);
 const plan={id:'next',mission:'geo1c_con'};await manager.resume(plan);
 assert.deepEqual(steps,['publish:next','unpark','focus:game','map:geo1c_con']);assert.equal(manager.runtime.status,'waiting-loaded');assert.equal(plan.warm,true);
 await manager.show();assert.deepEqual(steps.slice(-3),['unpark','focus:game','queue:geo1c_hunt']);assert.equal(manager.runtime.status,'playing');
});

test('a failed standby acknowledgement retains healthy processes for a verified next load',async()=>{
 const manager=new WarmRuntime(process.cwd());manager.runtime={status:'playing',playerCount:2,pids:[12,13]};
 const steps=[];manager.all=async op=>steps.push(op);manager.focus=async op=>steps.push('focus:'+op);manager.publish=async()=>{};
 manager.waitStandby=async()=>{throw Error('No standby receipt');};manager.pids=async()=>[12,13];
 await assert.rejects(manager.park({hookPlans:[{},{}]}),/No standby receipt/);
 assert.equal(manager.runtime.status,'retained');assert.deepEqual(manager.runtime.pids,[12,13]);
 assert.deepEqual(steps,['mute','focus:command','park','focus:command']);
});

test('the bridge settles an authentic result once and parks its runtime instead of stopping Nucleus',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'gc-warm-result-'));
 try{
  const dir=path.join(root,'.local','sessions','test');await fs.mkdir(dir,{recursive:true});
  const p={id:'6c7d63ac-844a-4ac0-8156-e8eada67e742',nonce:'6ad03928ea44254f6251878de63879fb6bc6dc31751ecf14',playerCount:2,status:'starting',runtime,dir,output:path.join(dir,'events.log'),loaded:[0,1],controlsLoaded:[]};
  const saves=path.join(root,'.local','nucleus','content',GUID,'Instance0','SaveGames');await fs.mkdir(saves,{recursive:true});
  await fs.copyFile(new URL('./fixtures/native-two-player-result.gc',import.meta.url),path.join(saves,'GC_'+p.nonce.slice(0,8)+'_result.gc'));
  const outcomes=[],parked=[];const bridge=new BattleBridge(root,async result=>outcomes.push(result));bridge.session=p;bridge.warm.runtime={pids:[20,21]};
  bridge.warm.park=async plan=>parked.push(plan.id);bridge.stop=async()=>{throw Error('A warm result must not stop its launcher');};
  await bridge.poll();await bridge.poll();
  assert.equal(outcomes.length,1);assert.deepEqual(parked,[p.id]);assert.equal(p.status,'complete');assert.equal(outcomes[0].tickets0,13);assert.equal(outcomes[0].source,'game');
 }finally{await fs.rm(root,{recursive:true,force:true});}
});

test('stop targets the original launcher directory after multiple battles share one runtime',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'gc-warm-stop-'));
 try{
  const a=path.join(root,'original-launcher'),b=path.join(root,'next-battle');await fs.mkdir(a);await fs.mkdir(b);
  const bridge=new BattleBridge(root,()=>{});bridge.session={dir:b,launcherDir:a,status:'running'};bridge.warm.runtime={dir:a,status:'playing'};
  await bridge.stop();assert.equal(await fs.readFile(path.join(a,'stop.request'),'utf8'),'stop');await assert.rejects(fs.access(path.join(b,'stop.request')));
  assert.equal(bridge.warm.runtime.status,'closed');assert.equal(bridge.session.status,'stopping');
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
