import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cameraTilts,fixCameraTilts,privateAssetDirectories,privatizeAssetDirectories} from '../src/server/camera-fix.mjs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
function chunk(tag,data){const n=Buffer.alloc(8);n.write(tag);n.writeUInt32LE(data.length,4);return Buffer.concat([n,data,Buffer.alloc((4-data.length%4)%4)]);}
function prop(name,value){let hash=2166136261;for(const c of name.toLowerCase())hash=Math.imul(hash^c.charCodeAt(0),16777619);const b=Buffer.alloc(4);b.writeUInt32LE(hash>>>0);return chunk('PROP',Buffer.concat([b,Buffer.from(value+'\0')]));}
function entity(type,tilt){return chunk('entc',Buffer.concat([chunk('BASE',Buffer.from('soldier\0')),chunk('TYPE',Buffer.from(type+'\0')),prop('CameraSection','STAND'),prop('TiltValue',tilt),prop('FOV','70.0')]));}
test('camera correction edits only infantry tilt digits, retaining byte sizes, FOV and vehicle cameras',()=>{
 const original=Buffer.concat([entity('rep_inf_rifleman','10.0'),entity('cis_inf_engineer','7.5'),entity('rep_fly_arc170','12.0')]),before=Buffer.from(original),rows=cameraTilts(original),fixed=fixCameraTilts(original);
 assert.equal(rows.length,2);assert.equal(fixed.edits.length,2);assert.equal(fixed.bytes.length,original.length);assert.deepEqual(original,before);
 for(let i=0;i<original.length;i++)if(fixed.bytes[i]!==original[i])assert.ok(rows.some(r=>i>=r.offset&&i<r.offset+r.length));
 assert.deepEqual(cameraTilts(fixed.bytes).map(r=>r.value),[0,0]);assert.equal(fixCameraTilts(fixed.bytes).edits.length,0);
 assert.equal(cameraTilts(Buffer.from('entc\xff\xff\xff\xff')).length,0);
});
test('private asset directories include parents and convert only an exact original directory junction',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'gc-camera-'));
 try{
  const source=path.join(dir,'original'),instance=path.join(dir,'Instance0');await fs.mkdir(path.join(source,'data','_lvl_pc','SIDE'),{recursive:true});await fs.writeFile(path.join(source,'data','_lvl_pc','SIDE','rep.lvl'),'original');await fs.mkdir(instance);
  await fs.symlink(path.join(source,'data'),path.join(instance,'data'),'junction');
  const dirs=privateAssetDirectories([{relative:'data/_lvl_pc/SIDE/rep.lvl'},{relative:'shader patch.yml'}]);
  await privatizeAssetDirectories(instance,source,dirs);
  for(const relative of dirs)assert.equal((await fs.lstat(path.join(instance,relative))).isSymbolicLink(),false);
  const target=path.join(instance,'data','_lvl_pc','SIDE','rep.lvl');await fs.unlink(target);await fs.writeFile(target,'private');assert.equal(await fs.readFile(path.join(source,'data','_lvl_pc','SIDE','rep.lvl'),'utf8'),'original');
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
