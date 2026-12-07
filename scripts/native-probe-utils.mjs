import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {inflateSync} from 'node:zlib';

// Probe executables, saves and writable LVL files always belong to a new
// directory in this project. Large original asset directories are read only.
export async function prepareNativeProbe(root,system,label){
  if(!/^[a-z0-9-]+$/.test(label)||!system.gameDir||!system.nucleusDir)throw Error('Invalid native probe configuration.');
  const runtimeFile=path.join(root,'.local',label+'-runtime.json');
  const saved=await fs.readFile(runtimeFile,'utf8').then(text=>JSON.parse(text.replace(/^\uFEFF/,''))).catch(()=>null);
  const probe=saved?.probe?path.resolve(saved.probe):path.join(root,'.local',label+'-'+Date.now()),game=path.join(probe,'GameData');
  if(!probe.startsWith(path.resolve(root,'.local')+path.sep))throw Error('Probe runtime leaves the project.');
  for(const dir of [path.resolve(root,'.local'),probe,game,path.join(game,'data'),path.join(game,'data','_lvl_pc'),path.join(game,'SaveGames')]){
    const st=await fs.lstat(dir).catch(()=>null);if(st?.isSymbolicLink())throw Error('Writable probe path is linked: '+dir);
  }
  await fs.mkdir(game,{recursive:true});
  async function copyEntry(from,to){const st=await fs.stat(from);if(st.isDirectory()){if(!await fs.lstat(to).catch(()=>null))await fs.symlink(from,to,'junction');}else await fs.copyFile(from,to);}
  for(const e of await fs.readdir(system.gameDir,{withFileTypes:true})){
    const from=path.join(system.gameDir,e.name),to=path.join(game,e.name);
    if(e.isDirectory()){
      if(e.name.toLowerCase()==='savegames')await fs.cp(from,to,{recursive:true});
      else if(e.name.toLowerCase()==='data'){
        await fs.mkdir(to,{recursive:true});
        for(const d of await fs.readdir(from,{withFileTypes:true})){
          const source=path.join(from,d.name),target=path.join(to,d.name);
          if(d.name.toLowerCase()==='_lvl_pc'){
            await fs.mkdir(target,{recursive:true});
            for(const item of await fs.readdir(source))await copyEntry(path.join(source,item),path.join(target,item));
          }else await copyEntry(source,target);
        }
      }else await copyEntry(from,to);
    }else if(/\.(exe|dll|ini|yml|spfx)$/i.test(e.name))await fs.copyFile(from,to);
  }
  await fs.copyFile(path.join(system.nucleusDir,'utils','GoldbergEmu','steam_api.dll'),path.join(game,'steam_api.dll'));
  await fs.writeFile(path.join(game,'steam_appid.txt'),'6060');
  await fs.mkdir(path.join(game,'steam_settings'),{recursive:true});
  await fs.writeFile(path.join(game,'steam_settings','offline.txt'),'');
  await fs.writeFile(path.join(game,'steam_settings','local_save.txt'),'GC_Probe');
  // A previous optional UI experiment may have a private HF5 override. Reusing
  // the approved executable path must not reuse stale patched Lua resources.
  const addonCommon=path.join(game,'addon','HF5','data','_lvl_pc','common.lvl');
  const privateAddon=await fs.lstat(path.join(game,'addon')).catch(()=>null);
  if(privateAddon?.isDirectory()&&!privateAddon.isSymbolicLink()&&await fs.lstat(addonCommon).catch(()=>null)){
    for(const dir of [path.join(game,'addon','HF5'),path.dirname(path.dirname(addonCommon)),path.dirname(addonCommon)])if((await fs.lstat(dir)).isSymbolicLink())throw Error('Probe addon write target is linked.');
    if((await fs.lstat(addonCommon)).isSymbolicLink())throw Error('Probe addon common is linked.');
    await fs.copyFile(path.join(system.gameDir,'addon/HF5/data/_lvl_pc/common.lvl'),addonCommon);
  }
  await fs.writeFile(runtimeFile,JSON.stringify({probe},null,2));
  return {probe,game,lvl:path.join(game,'data','_lvl_pc'),saves:path.join(game,'SaveGames')};
}
export function startNativeProbe(game,args){return spawn(path.join(game,'BattlefrontII.exe'),args,{cwd:game,windowsHide:true,stdio:'ignore'});}
export async function nativeProbeReceipts(saves,token){
  const result=[];
  for(const file of await fs.readdir(saves).catch(()=>[]))if(file.startsWith('GCW_'+token+'_')&&file.endsWith('.gc')){
    try{const bytes=await fs.readFile(path.join(saves,file));result.push({file,text:inflateSync(bytes.subarray(4),{maxOutputLength:65536}).toString('utf8')});}catch{}
  }
  return result;
}
export async function writableProbeAddon(native,system,id){
  if(!/^[A-Za-z0-9]+$/.test(id))throw Error('Invalid probe addon.');
  const addon=path.join(native.game,'addon'),original=path.join(system.gameDir,'addon');
  if((await fs.lstat(addon)).isSymbolicLink())await fs.rename(addon,addon+'-shared');
  await fs.mkdir(addon,{recursive:true});
  async function link(from,to){if(!await fs.lstat(to).catch(()=>null))await fs.symlink(from,to,'junction');}
  for(const item of await fs.readdir(original,{withFileTypes:true})){
    if(!item.isDirectory())continue;
    if(item.name.toLowerCase()!==id.toLowerCase()){await link(path.join(original,item.name),path.join(addon,item.name));continue;}
    const destination=path.join(addon,item.name);await fs.mkdir(destination,{recursive:true});
    for(const child of await fs.readdir(path.join(original,item.name),{withFileTypes:true})){
      const source=path.join(original,item.name,child.name),target=path.join(destination,child.name);
      if(child.name.toLowerCase()!=='data'){if(child.isDirectory())await link(source,target);else await fs.copyFile(source,target);continue;}
      await fs.mkdir(target,{recursive:true});
      for(const platform of await fs.readdir(source,{withFileTypes:true})){
        const from=path.join(source,platform.name),to=path.join(target,platform.name);
        if(platform.name.toLowerCase()!=='_lvl_pc'){if(platform.isDirectory())await link(from,to);else await fs.copyFile(from,to);continue;}
        await fs.mkdir(to,{recursive:true});
        for(const data of await fs.readdir(from,{withFileTypes:true}))if(data.isDirectory())await link(path.join(from,data.name),path.join(to,data.name));else await fs.copyFile(path.join(from,data.name),path.join(to,data.name));
      }
    }
  }
  return path.join(addon,id,'data','_lvl_pc');
}
