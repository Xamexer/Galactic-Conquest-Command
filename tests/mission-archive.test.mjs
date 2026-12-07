import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {compileLvl,replaceMissionScript} from '../scripts/build-lvl.mjs';
function chunk(tag,data){const head=Buffer.alloc(8);head.write(tag);head.writeUInt32LE(data.length,4);return Buffer.concat([head,data,Buffer.alloc((4-data.length%4)%4)]);}
function read(bytes){const out=[];for(let at=0;at<bytes.length;){const size=bytes.readUInt32LE(at+4);assert.ok(at+8+size<=bytes.length);out.push({tag:bytes.toString('ascii',at,at+4),data:bytes.subarray(at+8,at+8+size)});at+=8+size+(4-size%4)%4;}return out;}
test('private standby replacement preserves unrelated mission resources and rebuilds nested archive sizes',{skip:process.platform!=='win32'},async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'gc-mission-archive-'));
  try{
    const script=path.join(dir,'script.lvl');await compileLvl('function ScriptInit()end',script,'private_wait');
    const body=read(await fs.readFile(script))[0].data,header=Buffer.alloc(8);header.writeUInt32LE(1234);header.writeUInt32LE(body.length,4);
    const untouched=chunk('DATA',Buffer.from([1,2,3,4,5])),input=chunk('ucfb',Buffer.concat([untouched,chunk('lvl_',Buffer.concat([header,body]))]));
    const original=path.join(dir,'original.lvl'),output=path.join(dir,'private.lvl');await fs.writeFile(original,input);
    await replaceMissionScript(original,output,'function ScriptInit() return "longer new waiting world" end','private_wait');
    assert.deepEqual(await fs.readFile(original),input,'the shared source archive must remain unchanged');
    const blocks=read(read(await fs.readFile(output))[0].data);assert.deepEqual(blocks[0].data,Buffer.from([1,2,3,4,5]));
    const nested=blocks[1].data;assert.equal(nested.readUInt32LE(0),1234);assert.equal(nested.readUInt32LE(4),nested.length-8);
    const scriptParts=read(read(nested.subarray(8))[0].data);assert.equal(scriptParts.find(p=>p.tag==='NAME').data.toString(),'private_wait\0');
    assert.notDeepEqual(scriptParts.find(p=>p.tag==='BODY').data,read(read(body)[0].data).find(p=>p.tag==='BODY').data);
    await assert.rejects(replaceMissionScript(original,path.join(dir,'missing.lvl'),'return 0','absent'),/Expected one private mission script/);
  }finally{await fs.rm(dir,{recursive:true,force:true});}
});
