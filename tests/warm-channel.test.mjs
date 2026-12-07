import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
test('native warm command polling treats zero as missing and executes each arriving command exactly once',{skip:process.platform!=='win32'},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'gc-warm-channel-'));
  try{
    const script=path.join(dir,'test.lua');
    await fs.writeFile(script,`
GCW_TOKEN="test";GCW_CHANNEL="gcw_test_shell_"
local files,calls={},{}
ScriptCB_IsFileExist=function(name) return files[name] and 1 or 0 end
ReadDataFile=function(name) assert(files[name]);table.insert(calls,"load:"..name) end
ScriptCB_DoFile=function(name) table.insert(calls,"run:"..name);GCW.value=(GCW.value or 0)+1 end
dofile("integration/probes/warm-channel.lua")
for i=1,20 do GCW.poll(0.3) end
assert(table.getn(calls)==0 and GCW.sequence==1,"native numeric zero must never load a missing file")
files["gcw_test_shell_1.lvl"]=true;GCW.poll(0.3)
assert(table.getn(calls)==2 and GCW.sequence==2 and GCW.value==1)
for i=1,20 do GCW.poll(0.3) end
assert(table.getn(calls)==2,"an earlier file cannot replay its command")
files["gcw_test_shell_2.lvl"]=true;GCW.poll(0.3)
assert(table.getn(calls)==4 and GCW.value==2)
GCW_CHANNEL="gcw_next_runtime_shell_";GCW.sequence=1
GCW.poll(0.3);assert(table.getn(calls)==4,"a new runtime ignores leftover commands from the previous run")
print("Warm command protocol passed")
`);
    assert.match(execFileSync(path.resolve('tools/lua50/lua50.exe'),[script],{cwd:process.cwd(),encoding:'utf8',timeout:5000}),/Warm command protocol passed/);
  }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('warm mission data skips cached resources, keeps the latest complete plan and isolates runtime namespaces',{skip:process.platform!=='win32'},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'gc-runtime-data-'));
  try{
    const script=path.join(dir,'test.lua');
    await fs.writeFile(script,`
GC_RUNTIME_PREFIX="gcw_current_"
local files,loads={},{}
ScriptCB_IsFileExist=function(name)return files[name] and 1 or 0 end
ReadDataFile=function(name)assert(files[name]);table.insert(loads,name)end
ScriptCB_DoFile=function(name)GC_RUNTIME_DATA={nonce=name}end
dofile("integration/probes/runtime-data.lua")
assert(GC_RUNTIME_LOAD()==nil and table.getn(loads)==0)
files["gcw_old_1.lvl"]=true
assert(GC_RUNTIME_LOAD()==nil,"an older runtime cannot supply the mission")
files["gcw_current_1.lvl"]=true
assert(GC_RUNTIME_LOAD().nonce=="gcw_current_1")
for i=1,20 do assert(GC_RUNTIME_LOAD().nonce=="gcw_current_1")end
assert(table.getn(loads)==1,"cached mission data must not replay")
files["gcw_current_2.lvl"]=true;files["gcw_current_3.lvl"]=true
assert(GC_RUNTIME_LOAD().nonce=="gcw_current_3" and table.getn(loads)==2,"a new VM must skip obsolete intermediate standby data")
files["gcw_current_5.lvl"]=true
assert(GC_RUNTIME_LOAD().nonce=="gcw_current_3","an unpublished gap cannot expose incomplete data")
print("Runtime data protocol passed")
`);
    assert.match(execFileSync(path.resolve('tools/lua50/lua50.exe'),[script],{cwd:process.cwd(),encoding:'utf8',timeout:5000}),/Runtime data protocol passed/);
  }finally{await fs.rm(dir,{recursive:true,force:true});}
});
