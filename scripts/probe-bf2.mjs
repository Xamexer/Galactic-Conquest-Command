// A single isolated BF2 process tests the real Lua hook. It never writes a campaign result.
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {discover,exists,atomicJson} from '../src/server/discovery.mjs';
import {compileLvl} from './build-lvl.mjs';
import {toLua} from '../src/server/bridge.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),system=await discover();
if(!system.gameDir)throw new Error('Battlefront II wurde nicht gefunden.');
const probe=path.join(root,'.local','probe-'+Date.now()),game=path.join(probe,'GameData');await fs.mkdir(game,{recursive:true});
async function linkDir(from,to){await fs.mkdir(path.dirname(to),{recursive:true});if(!await exists(to))await fs.symlink(from,to,'junction');}
for(const e of await fs.readdir(system.gameDir,{withFileTypes:true})){
  const from=path.join(system.gameDir,e.name),to=path.join(game,e.name);
  if(e.isDirectory()){
    if(e.name.toLowerCase()==='savegames')await fs.cp(from,to,{recursive:true});
    else if(e.name.toLowerCase()==='data'){
      await fs.mkdir(to,{recursive:true});
      for(const d of await fs.readdir(from,{withFileTypes:true})){
        const f=path.join(from,d.name),t=path.join(to,d.name);
        if(d.name.toLowerCase()==='_lvl_pc'){
          await fs.mkdir(t,{recursive:true});for(const a of await fs.readdir(f,{withFileTypes:true})){const src=path.join(f,a.name),dest=path.join(t,a.name);if(a.isDirectory())await linkDir(src,dest);else await fs.copyFile(src,dest);}
        }else if(d.isDirectory())await linkDir(f,t);else await fs.copyFile(f,t);
      }
    }else await linkDir(from,to);
  }else if(/\.(exe|dll|ini|yml|spfx)$/i.test(e.name))await fs.copyFile(from,to);
}
const all={soldier:true,assault:true,sniper:true,engineer:true,officer:true,special:true,pilot:true,marine:true};
// Reuse the very same offline Steam API adapter used by the user's installed Nucleus handler.
const goldberg=path.join(system.nucleusDir,'utils','GoldbergEmu','steam_api.dll');
await fs.copyFile(goldberg,path.join(game,'steam_api.dll'));
await fs.writeFile(path.join(game,'steam_appid.txt'),'6060');
await fs.mkdir(path.join(game,'steam_settings'),{recursive:true});
await fs.writeFile(path.join(game,'steam_settings','offline.txt'),'');
await fs.writeFile(path.join(game,'steam_settings','local_save.txt'),'GC_Probe');
const plan={id:'isolated-hook-probe',nonce:'not-a-campaign-result',output:path.join(probe,'events.log'),player:0,team:1,kind:'ground',tickets:75,allowed:{1:all,2:all},garrison:{1:false,2:false}};
const source='GC_PLAN = '+toLua(plan)+'\n'+await fs.readFile(path.join(root,'integration','battle-hook.lua'),'utf8')+`\nlocal probePostLoad = ScriptPostLoad\nScriptPostLoad = function()\n  probePostLoad()\n  local timer=CreateTimer("gc_probe_finish")\n  SetTimerValue(timer,12)\n  GC_PROBE_TIMER=OnTimerElapse(function() MissionVictory(1) end,timer)\n  StartTimer(timer)\nend\n`;
await compileLvl(source,path.join(game,'data','_lvl_pc','user_script_11.lvl'));
const args=['/win','/nointro','/resolution','800','600','/autonet','host','/lan','/gamename','GC_Isolated_Probe','/playerlimit','2','/playercount','0','/bots','1','/pregametime','0','/nowait','/sideselect','geo1c_con','100','100'];
const child=spawn(path.join(game,'BattlefrontII.exe'),args,{cwd:game,windowsHide:false,stdio:'ignore'});
child.on('error',e=>console.error(e.message));
await atomicJson(path.join(root,'.local','probe.json'),{pid:child.pid,probe,game,startedAt:new Date().toISOString()});
console.log(JSON.stringify({pid:child.pid,probe,game}));
if(process.argv.includes('--wait')){
  const timer=setTimeout(()=>{child.kill();},90000);
  await new Promise(resolve=>child.once('exit',(code,signal)=>{console.log(JSON.stringify({exitCode:code,signal}));resolve();}));
  clearTimeout(timer);
  console.log(await fs.readFile(plan.output,'utf8').catch(()=>'No telemetry file.'));
}else child.unref();
