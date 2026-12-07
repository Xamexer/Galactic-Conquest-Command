import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline/promises';
import {stdin,stdout} from 'node:process';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {discover,readJson,atomicJson,exists} from '../src/server/discovery.mjs';
import {BattleBridge} from '../src/server/bridge.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),exec=promisify(execFile);
export function profileName(file){const name=path.basename(file).replace(/\.profile$/i,'');if(!/^[A-Za-z0-9 _-]{1,80}$/.test(name))throw Error('Use a profile name with letters, numbers, spaces, underscores or hyphens.');return name;}
export async function executable(input,name){let p=path.resolve(input.trim().replace(/^"|"$/g,''));if((await fs.stat(p).catch(()=>null))?.isDirectory())p=path.join(p,name);if(path.basename(p).toLowerCase()!==name.toLowerCase()||!await exists(p))throw Error('File not found: '+p);return p;}
async function main(){
  if(process.platform!=='win32')throw Error('The game bridge requires Windows 10 or 11.');
  if(Number(process.versions.node.split('.')[0])<22)throw Error('Install Node.js 22 or newer.');
  const args=process.argv.slice(2),flag=name=>args.includes(name),option=name=>{const i=args.indexOf(name);return i>=0?args[i+1]:null;};
  const previous=await readJson(path.join(root,'.local/settings.json'),{}),found=await discover(previous);
  const prompt=createInterface({input:stdin,output:stdout});
  const ask=async(label,value)=>{const answer=await prompt.question(label+(value?' ['+value+']':'')+': ');return answer.trim()||value;};
  console.log('\nGALACTIC CONQUEST · COMMAND — Setup\n');
  console.log('Before setup: install the BF2 Nucleus handler, run it once, assign your pads and save a 2/4-player Nucleus profile.');
  console.log('Import or configure a working Xbox gamepad profile in BF2 and test walking, aiming and shooting.');
  try{
    const gamePath=await executable(option('--game')||await ask('BattlefrontII.exe or GameData folder',found.gamePath),'BattlefrontII.exe');
    const nucleusPath=await executable(option('--nucleus')||await ask('NucleusCoop.exe or its folder',found.nucleusPath),'NucleusCoop.exe');
    const config={...previous,gamePath,nucleusPath,language:option('--language')||previous.language||'en',keepInstances:previous.keepInstances!==false,controllers:previous.controllers||[],gamepads:previous.gamepads||[],layout:previous.layout||'vertical'};
    if(!['en','de'].includes(config.language))throw Error('--language must be en or de.');
    const system=await discover(config);
    if(!await exists(path.join(system.nucleusDir,'handlers/Star Wars Battlefront 2 (Classic, 2005).js')))throw Error('Install the Star Wars Battlefront 2 (Classic, 2005) handler inside Nucleus first.');
    if(!system.profiles.length)throw Error('No saved BF2 Nucleus profile found. Start Nucleus, assign 2/4 controllers and save the profile.');
    const profiles=await fs.readdir(path.join(system.gameDir,'SaveGames')).catch(()=>[]);
    const suggested=[previous.controlProfile,'Player1_gamepad','BF2_360_II','BF2_360'].find(n=>n&&profiles.includes(n+'.profile'));
    console.log('BF2 profiles: '+profiles.filter(n=>n.endsWith('.profile')).join(', '));
    const controlProfile=profileName(option('--profile')||await ask('BF2 controller profile (filename, without .profile)',suggested));
    if(!await exists(path.join(system.gameDir,'SaveGames',controlProfile+'.profile')))throw Error('This BF2 controller profile does not exist. See docs/INSTALLATION.md.');
    config.controlProfile=controlProfile;config.profile=previous.profile||system.profiles[0].file;
    if(flag('--check')){console.log('Paths, handler, Nucleus profile and BF2 controller profile are valid. Nothing changed.');return;}
    let active;try{active=await fetch('http://127.0.0.1:3737/api/bootstrap',{signal:AbortSignal.timeout(1000)}).then(r=>r.json());}catch{}
    if(active?.instance?.root===root)throw Error('Command is still running. Run stop.bat before setup.');
    // Setup never replaces a campaign, downloads a mod, or edits original GameData.
    const settings=path.join(root,'.local/settings.json');
    if(await exists(settings))await fs.copyFile(settings,path.join(root,'.local','settings-before-setup-'+Date.now()+'.json'));
    await atomicJson(settings,config);
    for(const tool of ['luac50.exe','lua50.exe'])if(!await exists(path.join(root,'tools/lua50',tool)))throw Error('Missing Lua tool: '+tool+'. Build tools/lua50/build.cmd and build-runner.cmd first.');
    if(!flag('--skip-assets')){
      console.log('Extracting menu sounds from your own game...');
      await exec(process.execPath,[path.join(root,'scripts/extract-menu-audio.mjs'),system.gameDir],{cwd:root,windowsHide:true,timeout:60000});
      const unmunge=option('--unmunge')||previous.unmungePath;
      if(unmunge){config.unmungePath=await executable(unmunge,'swbf-unmunge.exe');await atomicJson(settings,config);console.log('Building local 3D unit previews...');await exec(process.execPath,[path.join(root,'scripts/prepare-previews.mjs'),system.gameDir,config.unmungePath],{cwd:root,windowsHide:true,timeout:600000,maxBuffer:8*1024*1024});}
      else console.log('3D previews optional: rerun setup.bat --unmunge "path\\swbf-unmunge.exe" to extract them locally.');
    }
    if(!flag('--no-bridge')){console.log('Preparing the private Nucleus bridge...');await new BattleBridge(root,()=>{}).install(system);}
    console.log('\nSetup complete. Run start.bat. Controller seats are assigned in the game.');
  }finally{prompt.close();}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error('\nSetup: '+e.message);process.exitCode=1;});
