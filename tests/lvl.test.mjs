import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {compileLvl,wrapShell} from '../scripts/build-lvl.mjs';
const root=fileURLToPath(new URL('../',import.meta.url)),exec=promisify(execFile);
function chunks(b){const out=[];for(let at=0;at+8<=b.length;){const n=b.readUInt32LE(at+4);out.push({tag:b.toString('ascii',at,at+4),data:b.subarray(at+8,at+8+n)});at+=8+n+(4-n%4)%4;}return out;}
test('linked native menus retain their resource name, original code and captured wrapper locals',{skip:process.platform!=='win32'},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'gc-lvl-link-'));
  try{
    const input=path.join(dir,'original.lvl'),output=path.join(dir,'wrapped.lvl');
    await compileLvl('table.insert(trace,"original"); screen=NewIFShellScreen({Enter=function() table.insert(trace,"enter") end})',input,'native_menu');
    await wrapShell(input,output,`table.insert(trace,"before")
local factory=NewIFShellScreen
local captured="captured"
NewIFShellScreen=function(t) t.label=captured;return factory(t) end
ScriptCB_DoFile("original_alias")
NewIFShellScreen=factory
table.insert(trace,captured)`, 'native_menu','original_alias');
    const scripts=chunks(chunks(await fs.readFile(output))[0].data);
    assert.equal(scripts.length,1);
    const parts=chunks(scripts[0].data);
    assert.equal(parts.find(p=>p.tag==='NAME').data.toString(),'native_menu\0');
    const body=path.join(dir,'linked.luac');await fs.writeFile(body,parts.find(p=>p.tag==='BODY').data);
    const runner=path.join(dir,'test.lua');
    await fs.writeFile(runner,`trace={};local factory=function(t) return t end;NewIFShellScreen=factory
ScriptCB_DoFile=function() error("Native resource must not be delegated through an alias") end
assert(loadfile(${JSON.stringify(body.replaceAll('\\','/'))}))()
assert(NewIFShellScreen==factory and screen.label=="captured")
screen.Enter()
assert(table.concat(trace,",")=="before,original,captured,enter")
`);
    await exec(path.join(root,'tools/lua50/lua50.exe'),[runner],{windowsHide:true,timeout:5000});
  }finally{await fs.rm(dir,{recursive:true,force:true});}
});
