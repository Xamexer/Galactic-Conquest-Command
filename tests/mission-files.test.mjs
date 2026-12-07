import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {missingMissionFiles} from '../src/server/bridge.mjs';
test('a development audit cannot hide missing files on another installation',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'gc-mission-files-'));
  try{
    const entry={source:'addon/356/mission.lvl#SPA0c_ass',loads:[{file:'data/side.lvl'},{file:'data/side.lvl'}]};
    assert.deepEqual(await missingMissionFiles(root,entry),['addon/356/mission.lvl','data/side.lvl']);
    for(const relative of ['addon/356/mission.lvl','data/side.lvl']){const file=path.join(root,relative);await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,'fixture');}
    assert.deepEqual(await missingMissionFiles(root,entry),[]);
    await assert.rejects(missingMissionFiles(root,{source:'../outside.lvl#script'}),/escapes GameData/);
  }finally{await fs.rm(root,{recursive:true,force:true});}
});
