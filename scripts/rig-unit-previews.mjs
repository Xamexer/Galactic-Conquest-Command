// Restore the game's original .msh vertex weights omitted by swbf-unmunge's
// glTF writer. Only sibling browser-preview assets are written.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {Matrix4,Vector3,Quaternion} from '../vendor/three/three.module.js';
const exec=promisify(execFile),root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const tool=process.argv[2]||path.join(root,'.research/unmunge/swbf-unmunge.exe');
for(const id of ['TJW-cody','TJW-roles-rep','TJW-roles-cis','TJW-roles-b1','TJW-roles-sbd','TJW-cis']){
  const dir=path.join(root,'.local/mod-audit',id,'msh');
  if(!await fs.stat(path.join(root,'.local/mod-audit',id+'.lvl')).catch(()=>null))continue;
  try{await fs.access(dir);}catch{await exec(tool,['-file',path.join(root,'.local/mod-audit',id+'.lvl'),'-modelfmt','msh','-modeldiscard','lod_collision'],{windowsHide:true,timeout:30000,maxBuffer:8*1024*1024});}
}
function readChunks(bytes,start,end){const result=[];for(let p=start;p+8<=end;){const size=bytes.readUInt32LE(p+4);if(p+8+size>end)throw Error('Invalid MSH chunk');result.push({tag:bytes.toString('ascii',p,p+4),start:p+8,end:p+8+size,data:bytes.subarray(p+8,p+8+size)});p+=8+size;}return result;}
function mshModels(bytes){const root=readChunks(bytes,0,bytes.length)[0],msh=readChunks(bytes,root.start,root.end).find(c=>c.tag==='MSH2');return readChunks(bytes,msh.start,msh.end).filter(c=>c.tag==='MODL').map(c=>{
  const parts=readChunks(bytes,c.start,c.end),find=tag=>parts.find(p=>p.tag===tag),geometry=find('GEOM'),data=geometry?readChunks(bytes,geometry.start,geometry.end):[],env=data.find(c=>c.tag==='ENVL')?.data;
  return {name:find('NAME').data.toString().replace(/\0.*$/s,''),index:find('MNDX').data.readUInt32LE(),envelope:env?Array.from({length:env.readUInt32LE()},(_,i)=>env.readUInt32LE(4+i*4)):[],segments:data.filter(c=>c.tag==='SEGM').map(s=>Object.fromEntries(readChunks(bytes,s.start,s.end).map(c=>[c.tag,c.data])))};
});}
async function findMsh(folder,name,model){
  const geometry=model.asset?.extras?.geometry||name;
  const sources=geometry===name?[path.join(root,`.local/preview-extraction/${folder}shell/msh/${name}.msh`),path.join(root,`.research/extract/${folder}shell/msh/${name}.msh`)]:[];
  for(const id of ['TJW-cody','TJW-roles-rep','TJW-roles-cis','TJW-roles-b1','TJW-roles-sbd','TJW-cis','TJW-rep'])sources.push(path.join(root,`.local/mod-audit/${id}/msh/${geometry}.msh`));
  for(const p of sources)try{const bytes=await fs.readFile(p);if(mshModels(bytes).some(m=>m.envelope.length))return {path:p,bytes};}catch{}
  return null;
}
function worlds(model){const result=[],visit=(i,parent=new Matrix4())=>{const n=model.nodes[i],local=n.matrix?new Matrix4().fromArray(n.matrix):new Matrix4().compose(new Vector3().fromArray(n.translation||[0,0,0]),new Quaternion().fromArray(n.rotation||[0,0,0,1]),new Vector3().fromArray(n.scale||[1,1,1]));result[i]=parent.clone().multiply(local);for(const c of n.children||[])visit(c,result[i]);};for(const scene of model.scenes)for(const i of scene.nodes)visit(i);return result;}
const report={method:'Original MSH ENVL/WGHT restored to glTF skins; browser applies a designed neutral rifle-hold preview pose, not an extracted animation clip.',models:{},weapons:{}};
for(const folder of ['rep','cis','all','imp'])for(const file of await fs.readdir(path.join(root,'assets/units',folder))){
  if(!file.endsWith('.glb')||file.endsWith('-rigged.glb'))continue;
  const input=path.join(root,'assets/units',folder,file),bytes=await fs.readFile(input),jsonLength=bytes.readUInt32LE(12),model=JSON.parse(bytes.subarray(20,20+jsonLength).toString()),name=file.slice(0,-4),msh=await findMsh(folder,name,model);if(!msh)continue;
  const source=mshModels(msh.bytes),nodeByName=new Map(model.nodes.map((n,i)=>[n.name,i])),byIndex=new Map(source.map(m=>[m.index,m.name])),joints=[...new Set(source.flatMap(m=>m.envelope).map(i=>nodeByName.get(byIndex.get(i))).filter(i=>i!==undefined))];
  if(!joints.length){console.log('No joints '+folder+'/'+name+' '+msh.path);continue;}
  const global=worlds(model),inverse=Buffer.alloc(joints.length*64);joints.forEach((id,i)=>global[id].clone().invert().toArray().forEach((v,k)=>inverse.writeFloatLE(v,i*64+k*4)));
  let bin=Buffer.from(bytes.subarray(28+jsonLength)),patched=0,weightCount=0;
  const append=(data,type,componentType,count)=>{const padding=Buffer.alloc((4-bin.length%4)%4);bin=Buffer.concat([bin,padding]);const offset=bin.length,view=model.bufferViews.push({buffer:0,byteOffset:offset,byteLength:data.length})-1;bin=Buffer.concat([bin,data]);return model.accessors.push({bufferView:view,byteOffset:0,componentType,count,type})-1;};
  const skin=model.skins?.length||0;model.skins||=[];model.skins.push({joints,inverseBindMatrices:append(inverse,'MAT4',5126,joints.length)});
  const used=new Set();
  for(const [i,node]of model.nodes.entries())if(node.mesh!==undefined){
    const mesh=model.meshes[node.mesh],first=model.accessors[mesh.primitives[0].attributes.POSITION];
    const mi=source.findIndex((m,k)=>!used.has(k)&&m.name===node.name&&m.segments.length===mesh.primitives.length&&m.segments.every((seg,n)=>seg.POSL?.readUInt32LE()===model.accessors[mesh.primitives[n].attributes.POSITION].count));
    if(mi<0)throw Error('No exact original vertex mapping: '+folder+'/'+file+' '+node.name+' '+first.count);used.add(mi);const original=source[mi];
    if(original.segments.every(s=>!s.WGHT))continue; // Rigid pieces retain their bone-parent hierarchy.
    for(const [p,primitive]of mesh.primitives.entries()){
      const segment=original.segments[p],weight=segment.WGHT,count=segment.POSL.readUInt32LE();if(!weight)throw Error('No original vertex weights: '+folder+'/'+file+' '+node.name);
      const jointData=Buffer.alloc(count*8),weights=Buffer.alloc(count*16),positions=model.accessors[primitive.attributes.POSITION],view=model.bufferViews[positions.bufferView],posOffset=(view.byteOffset||0)+(positions.byteOffset||0);
      for(let v=0;v<count;v++){
        // A mismatch must never silently attach a different vertex's weights.
        for(let c=0;c<3;c++)if(Math.abs(segment.POSL.readFloatLE(4+v*12+c*4)-bin.readFloatLE(posOffset+v*(view.byteStride||12)+c*4))>.0001)throw Error('Vertex order mismatch: '+name);
        let total=0;for(let slot=0;slot<4;slot++){const at=4+v*32+slot*8,w=weight.readFloatLE(at+4),sourceJoint=weight.readUInt32LE(at),nativeIndex=original.envelope[sourceJoint],nodeIndex=nodeByName.get(byIndex.get(nativeIndex)),mapped=joints.indexOf(nodeIndex);if(w>0&&mapped<0)throw Error('Missing weighted bone '+name);jointData.writeUInt16LE(Math.max(0,mapped),v*8+slot*2);weights.writeFloatLE(w,v*16+slot*4);total+=w;}
        if(Math.abs(total-1)>.01)throw Error('Invalid source weights');
      }
      primitive.attributes.JOINTS_0=append(jointData,'VEC4',5123,count);primitive.attributes.WEIGHTS_0=append(weights,'VEC4',5126,count);weightCount+=count;
    }
    node.skin=skin;patched++;
  }
  if(!patched)continue;
  model.buffers[0].byteLength=bin.length;model.asset.extras={...model.asset.extras,rigSource:path.relative(root,msh.path).replaceAll('\\','/'),rigMethod:'Original ENVL/WGHT; exact POSITION comparison; neutral preview pose supplied by browser'};
  const json=Buffer.from(JSON.stringify(model)),jdata=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]),bdata=Buffer.concat([bin,Buffer.alloc((4-bin.length%4)%4)]),header=Buffer.alloc(20),bh=Buffer.alloc(8);header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+jdata.length+bdata.length,8);header.writeUInt32LE(jdata.length,12);header.write('JSON',16);bh.writeUInt32LE(bdata.length);bh.write('BIN\0',4);
  const output=name+'-rigged.glb';await fs.writeFile(path.join(root,'assets/units',folder,output),Buffer.concat([header,jdata,bh,bdata]));report.models[folder+'/'+name]={model:folder+'/'+name+'-rigged',bones:joints.length,vertices:weightCount,meshes:patched};
}
// Real weapons, kept in their original units and pivots for hp_weapons.
const weaponSources=[];for(const folder of ['rep','cis','all','imp']){let dir=path.join(root,`.local/preview-extraction/${folder}shell/models`);if(!await fs.stat(dir).catch(()=>null))dir=path.join(root,`.research/extract/${folder}shell/models`);for(const f of await fs.readdir(dir).catch(()=>[]))if(f.endsWith('.glb')&&f.includes('_weap_'))weaponSources.push({folder,dir,file:f});}
for(const [folder,file]of [['rep','rep_weap_inf_dc15carbine.glb'],['cis','bx__weap_inf_rifle.glb']]){const dir=path.join(root,`.local/mod-audit/TJW-${folder}/models`);if(await fs.stat(path.join(dir,file)).catch(()=>null))weaponSources.push({folder,dir,file});}
await fs.mkdir(path.join(root,'assets/units/weapons'),{recursive:true});
for(const entry of weaponSources){const bytes=await fs.readFile(path.join(entry.dir,entry.file)),length=bytes.readUInt32LE(12),model=JSON.parse(bytes.subarray(20,20+length));for(const image of model.images||[]){if(!image.uri)continue;const base=path.basename(image.uri),unique=entry.folder+'-'+base;await fs.copyFile(path.join(entry.dir,base),path.join(root,'assets/units/weapons',unique));image.uri='./'+unique;}const json=Buffer.from(JSON.stringify(model)),data=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]),head=Buffer.from(bytes.subarray(0,20)),rest=bytes.subarray(20+length);head.writeUInt32LE(20+data.length+rest.length,8);head.writeUInt32LE(data.length,12);await fs.writeFile(path.join(root,'assets/units/weapons',entry.file),Buffer.concat([head,data,rest]));report.weapons[entry.file.slice(0,-4)]='weapons/'+entry.file.slice(0,-4);}
await fs.writeFile(path.join(root,'assets/units/rig-manifest.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({riggedModels:Object.keys(report.models).length,weapons:Object.keys(report.weapons).length}));


