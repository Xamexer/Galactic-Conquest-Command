import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {profileName,executable} from '../scripts/setup.mjs';
test('setup accepts profile filenames without letting them escape SaveGames',()=>{
  assert.equal(profileName('BF2_360_II.profile'),'BF2_360_II');assert.equal(profileName('Player1_gamepad'),'Player1_gamepad');
  assert.throws(()=>profileName('..'),/profile name/);assert.throws(()=>profileName('bad:name'),/profile name/);
});
test('setup resolves an existing executable or its containing folder',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'gc-setup-'));
  try{const file=path.join(dir,'BattlefrontII.exe');await fs.writeFile(file,'fixture');assert.equal(await executable(dir,'BattlefrontII.exe'),file);assert.equal(await executable('"'+file+'"','BattlefrontII.exe'),file);await assert.rejects(executable(file,'NucleusCoop.exe'),/File not found/);}finally{await fs.rm(dir,{recursive:true,force:true});}
});
