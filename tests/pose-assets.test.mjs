import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {Matrix4,Vector3,Quaternion} from '../vendor/three/three.module.js';
test('restored preview skins preserve the original bind pose and valid vertex weights',async t=>{
  if(!await fs.stat(new URL('../assets/units/rig-manifest.json',import.meta.url)).catch(()=>null)){t.skip('Run local preview extraction to verify game-derived geometry');return;}
  const manifest=JSON.parse(await fs.readFile(new URL('../assets/units/rig-manifest.json',import.meta.url)));assert.ok(Object.keys(manifest.models).length>0,'Local preview extraction produced skinned models');
  for(const entry of Object.values(manifest.models)){
    const bytes=await fs.readFile(new URL('../assets/units/'+entry.model+'.glb',import.meta.url)),length=bytes.readUInt32LE(12),model=JSON.parse(bytes.subarray(20,20+length)),bin=bytes.subarray(28+length),world=[];
    const visit=(id,parent=new Matrix4())=>{const n=model.nodes[id],local=n.matrix?new Matrix4().fromArray(n.matrix):new Matrix4().compose(new Vector3().fromArray(n.translation||[0,0,0]),new Quaternion().fromArray(n.rotation||[0,0,0,1]),new Vector3().fromArray(n.scale||[1,1,1]));world[id]=parent.clone().multiply(local);for(const c of n.children||[])visit(c,world[id]);};for(const id of model.scenes[model.scene||0].nodes)visit(id);
    for(const skin of model.skins){const a=model.accessors[skin.inverseBindMatrices],v=model.bufferViews[a.bufferView],at=(v.byteOffset||0)+(a.byteOffset||0);skin.joints.forEach((bone,i)=>{const inverse=new Matrix4().fromArray(Array.from({length:16},(_,k)=>bin.readFloatLE(at+i*64+k*4))),product=world[bone].clone().multiply(inverse);for(const [k,n]of product.elements.entries())assert.ok(Math.abs(n-(k%5===0?1:0))<.0001,'Rest pose changed for '+entry.model);});}
    for(const mesh of model.meshes)for(const p of mesh.primitives){if(p.attributes.JOINTS_0===undefined)continue;const a=model.accessors[p.attributes.WEIGHTS_0],v=model.bufferViews[a.bufferView],ja=model.accessors[p.attributes.JOINTS_0],jv=model.bufferViews[ja.bufferView];for(let i=0;i<a.count;i++){let total=0;for(let k=0;k<4;k++){total+=bin.readFloatLE((v.byteOffset||0)+i*16+k*4);assert.ok(bin.readUInt16LE((jv.byteOffset||0)+i*8+k*2)<model.skins[0].joints.length);}assert.ok(Math.abs(total-1)<.01);}}
  }
});
