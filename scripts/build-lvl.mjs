import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const exec=promisify(execFile);
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
function chunk(tag,data){const n=Buffer.alloc(8);n.write(tag,0,4,'ascii');n.writeUInt32LE(data.length,4);return Buffer.concat([n,data,Buffer.alloc((4-data.length%4)%4)]);}
function children(data){const out=[];for(let offset=0;offset+8<=data.length;){const size=data.readUInt32LE(offset+4),end=offset+8+size;if(end>data.length)throw new Error('Ungültiger LVL-Block.');out.push({tag:data.toString('ascii',offset,offset+4),data:data.subarray(offset+8,end),raw:data.subarray(offset,end+(4-size%4)%4)});offset=end+(4-size%4)%4;}return out;}
export async function wrapShell(original,output,source,scriptName='ifs_mp_autonet',originalName='gc_original_autonet',resourceName=scriptName){
  const bytes=await fs.readFile(original),level=children(bytes)[0];if(level?.tag!=='ucfb')throw new Error('BF2-Shellformat nicht erkannt.');
  const blocks=children(level.data);let found=-1,parts;
  for(let i=0;i<blocks.length;i++)if(blocks[i].tag==='scr_'){
    const childrenOfScript=children(blocks[i].data),name=childrenOfScript.find(x=>x.tag==='NAME')?.data.toString('utf8').replace(/\0.*$/,'');
    if(name===scriptName){found=i;parts=childrenOfScript;break;}
  }
  if(found<0)throw new Error(`Das BF2-Skript ${scriptName} wurde in ${path.basename(original)} nicht gefunden.`);
  const marker=`ScriptCB_DoFile("${originalName}")`,at=source.indexOf(marker);
  if(at<0)throw new Error(`Der Einstieg in das Originalskript ${scriptName} fehlt.`);
  const originalBody=parts.find(p=>p.tag==='BODY')?.data;if(!originalBody)throw new Error('BF2-Skript ohne Bytecode.');
  const key=createHash('sha256').update(source).update(originalBody).digest('hex').slice(0,12),after=`GC_after_${key}`;
  const base=output+'.'+key,beforeFile=base+'.before.lua',originalFile=base+'.original.luac',afterFile=base+'.after.lua',bytecode=base+'.luac';
  await fs.mkdir(path.dirname(output),{recursive:true});
  // Preserve the native resource name and registration order. The finalizer
  // closes over prelude locals across luac's three linked chunks.
  await fs.writeFile(beforeFile,source.slice(0,at)+`\n${after}=function()\n`+source.slice(at+marker.length)+'\nend\n');
  await fs.writeFile(originalFile,originalBody);
  await fs.writeFile(afterFile,`${after}()\n${after}=nil\n`);
  await exec(path.join(root,'tools','lua50','luac50.exe'),['-o',bytecode,beforeFile,originalFile,afterFile],{windowsHide:true,timeout:15000});
  const body=await fs.readFile(bytecode);if(body[4]!==0x50||body[7]!==4||body[13]!==4)throw new Error('Lua-Bytecode passt nicht zu BF2.');
  const replacement=chunk('scr_',Buffer.concat(parts.map(p=>p.tag==='BODY'?chunk('BODY',body):p.tag==='NAME'?chunk('NAME',Buffer.from(resourceName+'\0')):p.raw)));
  await fs.writeFile(output,chunk('ucfb',Buffer.concat(blocks.map((block,i)=>i===found?replacement:block.raw))));return output;
}
export async function compileLvl(source,output,name='user_script_11'){
  const lua=output+'.lua',bytecode=output+'.luac';await fs.mkdir(path.dirname(output),{recursive:true});await fs.writeFile(lua,source,'utf8');
  await exec(path.join(root,'tools','lua50','luac50.exe'),['-o',bytecode,lua],{windowsHide:true,timeout:15000});
  const body=await fs.readFile(bytecode);if(body[4]!==0x50||body[7]!==4||body[13]!==4)throw new Error('Lua-Compiler passt nicht zu BF2 (5.0, 32 Bit, float).');
  const script=chunk('scr_',Buffer.concat([chunk('NAME',Buffer.from(name+'\0')),chunk('INFO',Buffer.from([1])),chunk('BODY',body)]));
  await fs.writeFile(output,chunk('ucfb',script));return output;
}
export async function replaceMissionScript(original,output,source,name){
  const prepared=output+'.replacement.lvl';await compileLvl(source,prepared,name);
  const replacement=children(children(await fs.readFile(prepared))[0].data).find(c=>c.tag==='scr_').raw;
  let found=0;
  function rebuild(data){return Buffer.concat(children(data).map(c=>{
    if(c.tag==='scr_'&&children(c.data).find(p=>p.tag==='NAME')?.data.toString('utf8').replace(/\0.*$/,'')===name){found++;return replacement;}
    if(c.tag==='lvl_'){
      const body=rebuild(c.data.subarray(8)),size=Buffer.alloc(4);size.writeUInt32LE(body.length);
      return chunk('lvl_',Buffer.concat([c.data.subarray(0,4),size,body]));
    }
    return c.raw;
  }));}
  const level=children(await fs.readFile(original))[0];if(level?.tag!=='ucfb')throw Error('Invalid mission archive.');
  const body=rebuild(level.data);if(found!==1)throw Error('Expected one private mission script: '+name);
  await fs.writeFile(output,chunk('ucfb',body));return output;
}
if(process.argv[1]===fileURLToPath(import.meta.url)&&process.argv[2])await compileLvl(await fs.readFile(process.argv[2],'utf8'),process.argv[3],process.argv[4]);
