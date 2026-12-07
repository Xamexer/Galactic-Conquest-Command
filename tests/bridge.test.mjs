import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseTelemetry,parseNativeReceipt,toLua,makeProfile,battleArguments,parseLauncherProgress,trackControlProfiles} from '../src/server/bridge.mjs';
import {createCampaign} from '../src/shared/engine.js';
test('only telemetry with this session nonce and battle id can be accepted',()=>{const p={id:'match1',nonce:'secret',playerCount:2};const rows=parseTelemetry('secret|match1|loaded|0|150|150|0\nwrong|match1|result|1|45|0|0\nsecret|old|result|1|45|0|0\nsecret|match1|result|1|45|0|0\nsecret|match1|result|8|45|0|0\nsecret|match1|result|2|-1|30|0',p);assert.equal(rows.length,2);assert.equal(rows[1].winner,1);});
test('unknown players, infinite statistics and unrelated lines are ignored',()=>{const p={id:'a',nonce:'b',playerCount:4};assert.deepEqual(parseTelemetry('b|a|result|1|Infinity|0|0\nb|a|result|1|50|0|99\nnormal log line',p),[]);});
test('Lua serializer uses numeric team keys and quotes string values',()=>{assert.equal(toLua({1:{soldier:true},path:'D:\\game\\result.log'}),'{[1]={["soldier"]=true},["path"]="D:/game/result.log"}');assert.equal(toLua('a"b'),'"a\\"b"');});
test('launch profile requires a real saved template and connected devices',()=>{assert.throws(()=>makeProfile({}, {playerCount:2},{},[]));});
test('real native loaded receipt proves the controller profile survived the dedicated login',async()=>{const plan=JSON.parse(await readFile(new URL('./fixtures/native-controller-profile-loaded.json',import.meta.url)));const bytes=await readFile(new URL('./fixtures/native-controller-profile-loaded.gc',import.meta.url));const rows=parseNativeReceipt(bytes,plan);assert.equal(rows.length,1);assert.equal(rows[0].kind,'loaded');assert.equal(rows[0].controlProfile,'Player1_gamepad');assert.equal(rows[0].tickets0,150);assert.equal(rows[0].tickets1,150);});
test('BF2 AutoNet host keeps the mission and scores at the end of its command line',()=>{
  const state=createCampaign({playerCount:2});
  const battle={id:'6c7d63ac-844a-4ac0-8156-e8eada67e742',mission:'tat2c_con'};
  const host=('/resolution 1280 1440 '+battleArguments(state,battle,0)).split(' ');
  assert.deepEqual(host.slice(-3),['tat2c_con','100','100']);
  assert.ok(host.indexOf('/resolution')<host.indexOf('tat2c_con'));
  assert.equal(host[host.indexOf('/autonet')+1],'host');
  assert.ok(!host.includes('/sideselect'),'Unknown flags become mission names in retail AutoNet');
  assert.ok(!host.includes('/assscorelimit'),'Space score is configured through native Lua preferences');
  const client=battleArguments(state,battle,1);
  assert.ok(client.includes('/autonet client /lan'));
  assert.ok(!client.includes('tat2c_con'));
});
test('real native BF2 save is decoded only for the matching battle and nonce',async()=>{
  const bytes=await readFile(new URL('./fixtures/native-result.gc',import.meta.url));
  const plan={nonce:'probe-native-save',id:'isolated-hook-probe',playerCount:2};
  assert.deepEqual(parseNativeReceipt(bytes,plan),[{kind:'result',winner:1,tickets0:75,tickets1:75,player:0}]);
  assert.deepEqual(parseNativeReceipt(bytes,{...plan,nonce:'new-match'}),[]);
  assert.deepEqual(parseNativeReceipt(bytes.subarray(0,25),plan),[]);
});
test('four-player profiles use exact distinct Steam IDs, controller GUIDs and quadrant bounds',()=>{
  const devices=Array.from({length:4},(_,i)=>({guid:'pad-'+i,name:'Xbox Controller'}));
  const template={Data:[{Owner:{Display:{X:0,Y:0,Width:1920,Height:1080},DisplayIndex:0}}]};
  const p=makeProfile(template,createCampaign({playerCount:4}),{controllers:devices.map(d=>d.guid),layout:'quad'},devices);
  assert.deepEqual(p.Data.map(d=>d.SteamID),['76561199023125438','76561199023125439','76561199023125440','76561199023125441']);
  assert.deepEqual(p.Data.map(d=>d.GamepadGuid),devices.map(d=>d.guid));
  assert.deepEqual(p.Data[3].MonitorBounds,{X:960,Y:540,Width:960,Height:540});
  assert.ok(p.Data.every(d=>!d.IsDInput&&d.IsXInput));
  assert.deepEqual(p.AllScreens,[{X:0,Y:0,Width:480,Height:270}]);
  assert.throws(()=>makeProfile(template,createCampaign({playerCount:4}),{controllers:devices.map(d=>d.guid)},devices.slice(0,3)));
});
test('native UI readiness is a separate event and never a match result',async()=>{
  const bytes=await readFile(new URL('./fixtures/native-team.gc',import.meta.url));
  const events=parseNativeReceipt(bytes,{nonce:'probe-native-save',id:'isolated-hook-probe',playerCount:2});
  assert.deepEqual(events,[{kind:'team',winner:0,tickets0:0,tickets1:0,player:0}]);
  assert.equal(events.some(e=>e.kind==='result'),false);
});

test('natural two-player BF2 match reports the real 13 to 0 result',async()=>{
  const bytes=await readFile(new URL('./fixtures/native-two-player-result.gc',import.meta.url));
  assert.deepEqual(parseNativeReceipt(bytes,{"id":"6c7d63ac-844a-4ac0-8156-e8eada67e742","nonce":"6ad03928ea44254f6251878de63879fb6bc6dc31751ecf14","playerCount":2}),[{kind:'result',winner:1,tickets0:13,tickets1:0,player:0}]);
});
test('an unassigned loaded Nucleus profile reports controller identification instead of pretending BF2 is loading',()=>{
  assert.deepEqual(parseLauncherProgress('Loaded=True\nTotalAssignedPlayers=0\nTotalProfilePlayers=2',2),{assignedControllers:0,configuredWindows:null,stage:'controllers'});
  assert.deepEqual(parseLauncherProgress('Loaded=True\nTotalAssignedPlayers=2',2),{assignedControllers:2,configuredWindows:null,stage:'launching'});
  assert.deepEqual(parseLauncherProgress('',2),{assignedControllers:0,configuredWindows:null,stage:'launching'});
});

test('a warm profile observation must match the original genuinely loaded profile in this same runtime',()=>{
 const runtime={id:'runtime'},first={runtime:'runtime',playerCount:2};
 trackControlProfiles(first,[{player:0,controlProfile:'Player1_gamepad'}],runtime);
 assert.deepEqual(runtime.controlProfiles,{});
 trackControlProfiles(first,[{player:0,activeProfile:'Player'}],runtime);
 assert.deepEqual(runtime.controlProfiles[0],{source:'Player1_gamepad',name:'Player'});
 const next={runtime:'runtime',playerCount:2,warm:true},event={player:0,activeProfile:'Player'};
 trackControlProfiles(next,[event],runtime);assert.equal(event.controlProfile,'Player1_gamepad');assert.equal(event.controlProofKind,'active-profile');
 const wrong={player:0,activeProfile:'AUTONET'};trackControlProfiles(next,[wrong],runtime);assert.equal(wrong.controlProfile,undefined);
 const foreign={player:0,activeProfile:'Player'};trackControlProfiles({...next,runtime:'other'},[foreign],runtime);assert.equal(foreign.controlProfile,undefined);
 trackControlProfiles(first,[{player:0,activeProfile:'AUTONET'}],runtime);assert.equal(runtime.controlProfiles[0].name,'Player','later observations cannot rewrite the expected original identity');
});

test('a real warm BF2 receipt observes the active profile without fabricating another profile-load success',async()=>{
 const plan=JSON.parse(await readFile(new URL('./fixtures/native-active-profile.json',import.meta.url))),bytes=await readFile(new URL('./fixtures/native-active-profile.gc',import.meta.url));
 assert.deepEqual(parseNativeReceipt(bytes,plan),[{kind:'team',winner:0,tickets0:0,tickets1:0,player:0,activeProfile:'Player'}]);
 assert.deepEqual(parseNativeReceipt(bytes,{...plan,nonce:'unrelated-runtime'}),[]);
});
