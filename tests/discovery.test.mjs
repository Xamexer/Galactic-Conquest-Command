import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {getControllers,getControllerSnapshot} from '../src/server/discovery.mjs';
test('native controller reads retain the last valid devices during an incomplete snapshot',{skip:process.platform!=='win32'},async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'gc-controller-read-'));
  try{
    await fs.mkdir(path.join(root,'.local'));
    const file=path.join(root,'.local/controllers-live.json'),system={nucleusDir:'unused-native-snapshot-test'};
    await fs.writeFile(file,JSON.stringify({at:new Date().toISOString(),foreground:'msedge',devices:[
      {guid:'native-pad',name:'Controller (XBOX 360 For Windows)'},
      {guid:'virtual-pad',name:'Controller (XBOX 360 For Windows)'},
      {guid:'raw-duplicate',name:'DualSense Wireless Controller'}
    ]}));
    const valid=await getControllers(system,root);
    assert.deepEqual(valid.map(d=>d.guid),['native-pad','virtual-pad']);
    await fs.writeFile(file,'{"at":');
    assert.deepEqual(await getControllers(system,root),valid);
  }finally{await fs.rm(root,{recursive:true,force:true});}
});
test('controller diagnostics distinguish live devices, duplicate PS5, and poll failures',{skip:process.platform!=='win32'},async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'gc-controller-status-'));
  try{
    await fs.mkdir(path.join(root,'.local'));
    await fs.writeFile(path.join(root,'.local/controllers-live.json'),JSON.stringify({version:2,at:new Date().toISOString(),pid:123,parentPid:456,sessionId:1,foreground:'msedge',devices:[
      {guid:'xbox',name:'Controller (XBOX 360 For Windows)',error:null,buttons:[false]},
      {guid:'ds4',name:'Controller (XBOX 360 For Windows)',error:'Input temporarily lost',buttons:[false]},
      {guid:'ps5',name:'DualSense Wireless Controller',buttons:[false]}
    ]}));
    const snapshot=await getControllerSnapshot({nucleusDir:'native-status-fixture'},root);
    assert.equal(snapshot.monitor.status,'live');assert.equal(snapshot.monitor.pid,123);assert.equal(snapshot.monitor.parentPid,456);
    assert.equal(snapshot.devices.length,2);assert.equal(snapshot.monitor.rawDeviceCount,3);assert.deepEqual(snapshot.monitor.unsupportedDevices,['DualSense Wireless Controller']);
    assert.deepEqual(snapshot.monitor.deviceErrors,[{guid:'ds4',error:'Input temporarily lost'}]);
  }finally{await fs.rm(root,{recursive:true,force:true});}
});
test('a stale monitor exposes its startup failure and shares one fallback process',{skip:process.platform!=='win32'},async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'gc-controller-fallback-'));
  try{
    await fs.mkdir(path.join(root,'.local'));await fs.mkdir(path.join(root,'integration'));
    await fs.writeFile(path.join(root,'.local/controllers-live.json'),JSON.stringify({at:'2000-01-01T00:00:00Z',pid:42,devices:[]}));
    await fs.writeFile(path.join(root,'.local/controllers-start.json'),JSON.stringify({state:'error',error:'Monitor failed to start'}));
    const script=path.join(root,'integration/controllers.ps1');
    await fs.writeFile(script,`param([string]$NucleusRoot)\n[IO.File]::AppendAllText($PSCommandPath+'.count','x')\nWrite-Output '[{"guid":"pad","name":"Xbox Controller","buttons":[false],"axes":[0,0]}]'`);
    const reads=await Promise.all([0,1,2].map(()=>getControllerSnapshot({nucleusDir:'unused-fallback-fixture'},root)));
    assert.equal(await fs.readFile(script+'.count','utf8'),'x');
    for(const snapshot of reads){assert.equal(snapshot.monitor.status,'fallback');assert.equal(snapshot.monitor.pid,42);assert.equal(snapshot.monitor.error,'Monitor failed to start');assert.equal(snapshot.devices[0].guid,'pad');}
    await getControllerSnapshot({nucleusDir:'unused-fallback-fixture'},root);assert.equal(await fs.readFile(script+'.count','utf8'),'x');
  }finally{await fs.rm(root,{recursive:true,force:true});}
});
