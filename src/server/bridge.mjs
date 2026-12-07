import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {inflateSync} from 'node:zlib';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {exists,atomicJson,readJson,getControllers} from './discovery.mjs';
import {compileLvl,wrapShell} from '../../scripts/build-lvl.mjs';
import {MOD_CLASS_UNLOCKS} from '../shared/mod-content.js';
import {missionHealth} from '../shared/mission-health.js';
import {battleDeployment} from '../shared/fleets.js';
import {FACTIONS,BONUSES} from '../shared/catalog.js';
import {WarmRuntime,runtimeSignature} from './warm-runtime.mjs';
import {spaceCombatRules} from '../shared/combat-rules.js';
import {gameAudio} from './game-audio.mjs';
import {prepareCameraAssets,privateAssetDirectories,privatizeAssetDirectories,fixIngameCameras} from './camera-fix.mjs';
const exec=promisify(execFile);
export const GUID='Galactic Conquest Command';
export const HANDLER='Galactic Conquest Command.js';
export async function missingMissionFiles(gameDir,entry){
  if(!entry)return [];
  const root=path.resolve(gameDir),files=[entry.source?.split('#')[0],...(entry.loads||[]).map(load=>load.file)].filter(Boolean);
  const missing=[];
  for(const relative of new Set(files)){
    const file=path.resolve(root,relative);
    if(!file.startsWith(root+path.sep))throw Error('Mission file escapes GameData.');
    if(!await exists(file))missing.push(relative);
  }
  return missing;
}
export function parseLauncherProgress(text,expected){
  const assigned=Number(text.match(/^TotalAssignedPlayers=(\d+)/m)?.[1]||0);
  const windows=text.match(/^ConfiguredWindows=(\d+)/m);
  return {assignedControllers:Math.max(0,Math.min(expected,assigned)),configuredWindows:windows?Math.min(expected,Number(windows[1])):null,stage:/^Loaded=True/m.test(text)&&assigned<expected?'controllers':'launching'};
}
export function toLua(v){if(v===null||v===undefined)return 'nil';if(typeof v==='boolean'||typeof v==='number')return String(v);if(typeof v==='string')return JSON.stringify(v.replaceAll('\\','/'));if(Array.isArray(v))return '{'+v.map(toLua).join(',')+'}';return '{'+Object.entries(v).map(([k,v])=>`[${/^\d+$/.test(k)?k:toLua(k)}]=${toLua(v)}`).join(',')+'}';}
export function battleArguments(state,battle,player){
  // Keep the mission/score tuple last. This installed executable exits with code
  // 0 on /sideselect or /assscorelimit. Team choice and scores use the Lua API.
  const options=`/win /nointro /autonet ${player===0?'host':'client'} /lan /gamename GC_${battle.id.replaceAll('-','').slice(0,12)} /playerlimit ${state.playerCount} /playercount 0 /bots ${state.settings.bots} /difficulty 2 /pregametime 0`;
  return options+(player===0?` ${battle.mission} 100 100`:'');
}
export function parseTelemetry(text,plan){
  const events=[];
  for(const line of text.split(/\r?\n/)){
    const [nonce,id,kind,w,a,b,player]=line.split('|');
    if(nonce!==plan.nonce||id!==plan.id||!['hook','loaded','team','spawn','result'].includes(kind))continue;
    const row={kind,winner:Number(w),tickets0:Number(a),tickets1:Number(b),player:Number(player)};
    if(!Number.isInteger(row.player)||row.player<0||row.player>=plan.playerCount||!Number.isFinite(row.winner))continue;
    if(![row.tickets0,row.tickets1].every(n=>Number.isFinite(n)&&n>=0&&n<=100000))continue;
    if(kind==='result'&&![1,2].includes(row.winner))continue;
    events.push(row);
  }
  return events;
}
export function parseNativeReceipt(bytes,plan){
  try{
    const decoded=inflateSync(bytes.subarray(4),{maxOutputLength:65536}).toString('utf8');
    const escape=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const match=decoded.match(new RegExp(escape(plan.nonce)+'\\|'+escape(plan.id)+'\\|(?:hook|loaded|team|spawn|result)\\|\\d+\\|\\d+\\|(?:\\d+|na)\\|\\d+'));
    if(!match)return [];const rows=parseTelemetry(match[0],plan),proof=decoded.match(/GC_CONTROL_OK_[A-Za-z0-9_-]+/),active=decoded.match(/GC_ACTIVE_PROFILE\|([a-f0-9]{2,240})\|END/);for(const row of rows){if(proof)row.controlProfile=proof[0].slice(14);if(active&&active[1].length%2===0)row.activeProfile=Buffer.from(active[1],'hex').toString('utf8');}const audio=decoded.match(/GC_AUDIO\|([0-9.]+)\|([0-9.]+)\|([0-9.]+)\|([0-9.]+)\|([0-9.]+)\|END/);if(audio){const values=audio.slice(1).map(Number);if(values.every(v=>Number.isFinite(v)&&v>=0&&v<=10))for(const row of rows)row.audio=Object.fromEntries(['music','sfx','speech','battleSpeech','total'].map((key,i)=>[key,values[i]]));}return rows;
  }catch{return [];}
}
export function trackControlProfiles(plan,events,runtime){
  plan.controlSources||={};plan.profileNames||={};
  for(const event of events){
    if(event.activeProfile)plan.profileNames[event.player]=event.activeProfile;
    if(event.controlProfile)plan.controlSources[event.player]=event.controlProfile;
  }
  if(!runtime||runtime.id!==plan.runtime)return;
  runtime.controlProfiles||={};
  if(!plan.warm){
    for(let player=0;player<plan.playerCount;player++)if(!runtime.controlProfiles[player]&&plan.controlSources[player]&&plan.profileNames[player])runtime.controlProfiles[player]={source:plan.controlSources[player],name:plan.profileNames[player]};
  }else for(const event of events){
    const previous=runtime.controlProfiles[event.player];
    if(previous&&event.activeProfile===previous.name){event.controlProfile=previous.source;event.controlProofKind='active-profile';}
  }
}
export function makeProfile(template,state,config,devices){
  if(!template?.Data?.length)throw new Error('Es fehlt ein gespeichertes BF2-Profil in Nucleus. Ein Profil einmal in Nucleus speichern.');
  const p=structuredClone(template),count=state.playerCount;
  const screen=template.Data[0].Owner.Display;const cols=count===4||config.layout!=='horizontal'?2:1,rows=count===4||config.layout==='horizontal'?2:1;
  const monitor={X:screen.X,Y:screen.Y,Width:screen.Width,Height:screen.Height};
  p.Title=`GC Command · ${count===4?'2 vs 2':'1 vs 1'}`;p.Notes='Von Galactic Conquest Command verwaltet. Originalprofile bleiben erhalten.';p['Player(s)']=count;p['Controller(s)']=count;p['K&M']=0;p.AutoPlay={Enabled:true};p['Use XInput Index']=false;
  p.Data=state.players.map((player,i)=>{
    const guid=config.controllers?.[i];const device=devices.find(d=>d.guid.toLowerCase()===guid?.toLowerCase());if(!device)throw new Error(`Controller für Spieler ${i+1} fehlt oder ist nicht verbunden.`);
    const match=template.Data.find(d=>d.GamepadGuid?.toLowerCase()===guid.toLowerCase());const d=structuredClone(match||template.Data[i%template.Data.length]);
    const rect={X:screen.X+(i%cols)*Math.floor(screen.Width/cols),Y:screen.Y+Math.floor(i/cols)*Math.floor(screen.Height/rows),Width:Math.floor(screen.Width/cols),Height:Math.floor(screen.Height/rows)};
    const edit={X:(i%cols)*480/cols,Y:Math.floor(i/cols)*270/rows,Width:480/cols,Height:270/rows};
    Object.assign(d,{PlayerID:i,Nickname:`GC_P${i+1}`,GamepadGuid:guid,SteamID:(76561199023125438n+BigInt(i)).toString(),IsDInput:false,IsXInput:true,IsSDL2:false,IsKeyboardPlayer:false,IsRawMouse:false,MonitorBounds:rect,EditBounds:edit,ScreenIndex:0,ScreenPriority:0});
    d.Owner={Type:0,UiBounds:{X:0,Y:0,Width:480,Height:270},DisplayIndex:template.Data[0].Owner.DisplayIndex,Display:monitor};d.HIDDeviceID=match?.HIDDeviceID||['',''];return d;
  });
  p.AllScreens=[{X:0,Y:0,Width:480,Height:270}];p.Options={Res:'Yes'};p.WindowsSetupTiming={Time:'1000'};p.PauseBetweenInstanceLaunch={Time:'2'};p.CustomLayout={Ver:cols-1,Hor:rows-1,Max:count};return p;
}
export class BattleBridge {
  constructor(root,onResult,{warm=true}={}){this.root=root;this.local=path.join(root,'.local');this.onResult=onResult;this.session=null;this.child=null;this.busy=false;this.warmEnabled=warm;this.warm=new WarmRuntime(root);}
  runtime(system){return {...system,nucleusDir:path.join(this.local,'nucleus'),nucleusPath:path.join(this.local,'nucleus','NucleusCoop.exe')};}
  async status(system){const runtime=this.runtime(system);const installed=await exists(path.join(runtime.nucleusDir,'GC.Launcher.exe'))&&await exists(path.join(runtime.nucleusDir,'handlers',HANDLER));return {installed:!!installed,experimental:true,nativeReceiptVerified:true,runtime:this.warm.runtime?{status:this.warm.runtime.status,playerCount:this.warm.runtime.playerCount,error:this.warm.runtime.error||null}:null,session:this.session?{id:this.session.id,status:this.session.status,warm:!!this.session.warm,loaded:this.session.loaded||[],controlsLoaded:this.session.controlsLoaded||[],assignedControllers:this.session.assignedControllers||0,configuredWindows:this.session.configuredWindows??null,stage:this.session.stage||'launching',error:this.session.error||null,startedAt:this.session.startedAt}:null};}
  async ensureLauncher(system){
    const runtime=this.runtime(system),source=path.join(this.root,'integration','GC.Launcher.cs'),target=path.join(runtime.nucleusDir,'GC.Launcher.exe');
    if(await exists(target)&&(await fs.stat(target)).mtimeMs>=(await fs.stat(source)).mtimeMs)return;
    const compiler=path.join(process.env.WINDIR||'C:\\Windows','Microsoft.NET','Framework64','v4.0.30319','csc.exe'),output=path.join(this.local,'GC.Launcher.exe');
    await exec(compiler,['/nologo','/target:winexe','/platform:x86','/reference:System.Windows.Forms.dll','/reference:System.Web.Extensions.dll',`/out:${output}`,source],{windowsHide:true,timeout:30000});await fs.copyFile(output,target);
  }
  async restore(state){
    const current=await readJson(path.join(this.local,'current-session.json'));
    if(!current||!path.resolve(current.dir).startsWith(path.resolve(this.local,'sessions')+path.sep))return;
    const plan=await readJson(path.join(current.dir,'plan.json'));if(plan?.id!==current.id)return;
    const launcherDir=current.launcherDir||current.dir;
    if(!path.resolve(launcherDir).startsWith(path.resolve(this.local,'sessions')+path.sep))return;
    const mark=(await fs.readFile(path.join(launcherDir,'launcher.status'),'utf8').catch(()=>'')).trim();
    let alive=false;
    if(Number.isInteger(current.pid)&&current.pid>0){
      const processInfo=await exec('powershell.exe',['-NoProfile','-Command',`$p=Get-Process -Id ${current.pid} -ErrorAction SilentlyContinue;if($p){$p.Path}`],{windowsHide:true,timeout:5000}).catch(()=>null);
      alive=processInfo?.stdout.trim().toLowerCase()===path.join(this.local,'nucleus','GC.Launcher.exe').toLowerCase();
    }
    // A server restart does not guess the in-memory runtime phase. Ask only
    // our existing launcher to clean up, then let the user retry the battle.
    if(plan.runtime&&alive){await fs.writeFile(path.join(launcherDir,'stop.request'),'stop');alive=false;}
    if(!state?.battle?.started||current.id!==state.battle.id)return;
    const status=mark==='stopped'?'stopped':!alive||mark==='interrupted'?'interrupted':'starting';
    this.session={...plan,status,error:status==='interrupted'?'Die vorige Spielsitzung ist beendet. Es wurde kein Ergebnis angenommen.':null};
  }
  async install(system){
    if(this.session&&['starting','running','stopping'].includes(this.session.status))throw new Error('Zuerst die aktuelle Schlacht beenden.');
    if(this.warm.pending)await this.warm.pending.catch(()=>{});
    if(this.warm.runtime)await this.closeRuntime();
    if(!system.gamePath||!system.nucleusDir)throw new Error('Battlefront II und Nucleus müssen in den Einstellungen gefunden werden.');
    const originalNucleus=system.nucleusDir,runtime=this.runtime(system);await fs.mkdir(runtime.nucleusDir,{recursive:true});
    for(const entry of await fs.readdir(originalNucleus,{withFileTypes:true})){
      const source=path.join(originalNucleus,entry.name),target=path.join(runtime.nucleusDir,entry.name);
      if(entry.isFile()&&entry.name.toLowerCase()!=='updater.exe'&&/\.(exe|dll|config|ini|txt)$/i.test(entry.name)){if(!await exists(target))await fs.copyFile(source,target);}
      if(entry.isDirectory()&&['utils','gui','x86','x64','handlers','webview'].includes(entry.name)&&!await exists(target))await fs.cp(source,target,{recursive:true,filter:from=>!path.relative(source,from).split(path.sep).includes('cache')});
    }
    await fs.mkdir(path.join(runtime.nucleusDir,'content'),{recursive:true});
    const settingsFile=path.join(runtime.nucleusDir,'Settings.ini');
    const settings=await fs.readFile(settingsFile,'utf8');
    await fs.writeFile(settingsFile,settings.replace(/^IgnoreInputLockReminder=.*$/m,'IgnoreInputLockReminder=True'));
    // Keep this private runtime on the tested version; the original Nucleus updater is untouched.
    const updater=path.join(runtime.nucleusDir,'Updater.exe');if(await exists(updater)){const optional=path.join(runtime.nucleusDir,'optional');await fs.mkdir(optional,{recursive:true});await fs.rename(updater,path.join(optional,'Updater.exe')).catch(()=>{});}
    system={...system,...runtime};
    const alias=path.join(this.local,'game');await fs.mkdir(alias,{recursive:true});
    for(const entry of await fs.readdir(system.gameDir,{withFileTypes:true})){
      const dest=path.join(alias,entry.name),src=path.join(system.gameDir,entry.name);
      if(entry.isDirectory()){
        if(entry.name.toLowerCase()==='savegames'){if(!await exists(dest))await fs.cp(src,dest,{recursive:true});}
        else if(!await exists(dest))await fs.symlink(src,dest,'junction');
      }else if(/\.(exe|dll|ini|yml|spfx)$/i.test(entry.name)&&!await exists(dest))await fs.copyFile(src,dest);
    }
    const compiler=path.join(process.env.WINDIR||'C:\\Windows','Microsoft.NET','Framework64','v4.0.30319','csc.exe');
    if(!await exists(compiler))throw new Error('Der .NET-Framework-C#-Compiler fehlt. Nucleus benötigt .NET Framework 4.7.2 oder neuer.');
    const output=path.join(this.local,'GC.Launcher.exe');
    await exec(compiler,['/nologo','/target:winexe','/platform:x86','/reference:System.Windows.Forms.dll','/reference:System.Web.Extensions.dll',`/out:${output}`,path.join(this.root,'integration','GC.Launcher.cs')],{windowsHide:true,timeout:30000});
    await fs.copyFile(output,path.join(system.nucleusDir,'GC.Launcher.exe'));
    await fs.copyFile(path.join(originalNucleus,'NucleusCoop.exe.config'),path.join(system.nucleusDir,'GC.Launcher.exe.config'));
    // Nucleus uses exe paths as keys; our isolated alias keeps the original game registration intact.
    const profilePath=path.join(system.nucleusDir,'content','userprofile.json');const profile=await readJson(profilePath,{Games:[]});
    const backup=path.join(this.local,'backups','nucleus-userprofile-before-gc.json');if(!await exists(backup))await atomicJson(backup,profile);
    profile.Games=[{GameGuid:GUID,ExePath:path.join(alias,'BattlefrontII.exe')}];
    await atomicJson(profilePath,profile);
    await this.writeHandler(system,null);
    await atomicJson(path.join(this.local,'integration.json'),{version:1,installedAt:new Date().toISOString(),nucleusDir:system.nucleusDir,alias});
  }
  async writeHandler(system,plan){
    let base=await fs.readFile(path.join(system.nucleusDir,'handlers','Star Wars Battlefront 2 (Classic, 2005).js'),'utf8');
    base=base.replace(/^Hub\..*\r?\n/gm,'').replace(/Game.GUID\s*=\s*"[^"]+";/,`Game.GUID = ${JSON.stringify(GUID)};`).replace(/Game.GameName\s*=\s*"[^"]+";/,'Game.GameName = "Galactic Conquest Command";');
    // Keep the installed Xbox path. DInput menu pointer emulation alone does
    // not prove that BF2 can receive walking/aiming/shooting from that player.
    base+='\nGame.Hook.DInputEnabled = false;\nGame.Hook.XInputEnabled = true;\n';
    const missions=plan?.missions||[],extraLvls=plan?.extraLvls||[];
    const payloads=plan?.payloads||[],shells=plan?.shells||[],ingames=plan?.ingames||[],args=plan?.arguments||[],controls=plan?.controlProfiles||[];
    const gcDataRoots=Array.from({length:plan?.playerCount||4},(_,i)=>path.join(system.nucleusDir,'content',GUID,'Instance'+i,'data','_lvl_pc'));
    const cameraDirs=privateAssetDirectories(plan?.cameraFiles||[]).map(dir=>dir.replaceAll('/','\\'));
    // Nucleus' Jint namespace resolver exposes mscorlib, but cannot construct
    // System.Diagnostics types directly. Create Process through Assembly so
    // its existing StartInfo and synchronous exit check work in the real CLR.
    base='// Based on Talos91\'s installed BF2 handler. Nucleus Co-op is GPL-3.0.\n// Campaign adapter: Galactic Conquest Command. See docs/INTEGRATION.md.\n'+base+`\nGame.DirSymlinkExclusions = ${JSON.stringify(cameraDirs)};\nGame.DirSymlinkCopyInstead = ["SaveGames"];\nGame.DirSymlinkCopyInsteadIncludeSubFolders = true;\nGame.FileSymlinkExclusions = ["steam_api.dll","steam_appid.txt","vidmode.ini","user_script_11.lvl","shell.lvl","ingame.lvl",${missions.length?'"mission.lvl"':''}];\nGame.PauseBetweenStarts = 2;\nGame.KeepSymLinkOnExit = true;\nGame.NotTopMost = true;\nGame.SetTopMostAtEnd = false;\nvar gcDataRoots = ${JSON.stringify(gcDataRoots)};\nvar gcPayloads = ${JSON.stringify(payloads)};\nvar gcShells = ${JSON.stringify(shells)};\nvar gcIngames = ${JSON.stringify(ingames)};\nvar gcArguments = ${JSON.stringify(args)};\nvar gcControls = ${JSON.stringify(controls)};\nvar gcMissions = ${JSON.stringify(missions)};\nvar gcExtraLvls = ${JSON.stringify(extraLvls)};\nvar gcOriginalPlay = Game.Play;\nGame.Play = function() {\n  gcOriginalPlay();\n  if (gcPayloads.length > Context.PlayerID) {\n    var gcData = System.IO.Path.GetFullPath(System.IO.Path.Combine(Context.RootFolder, "data", "_lvl_pc"));\n    if (String(gcData).toLowerCase() !== String(System.IO.Path.GetFullPath(gcDataRoots[Context.PlayerID])).toLowerCase()) throw new Error("GC: Unerwarteter Instanzpfad. Originaldateien bleiben unveraendert.");\n    var gcCheckDirs = [Context.RootFolder, System.IO.Path.GetDirectoryName(gcData), gcData];\n    for (var k=0;k<gcCheckDirs.length;k++) if (String(System.IO.File.GetAttributes(gcCheckDirs[k])).indexOf("ReparsePoint")>=0) throw new Error("GC: Schreibziel ist eine Verzeichnisverknuepfung.");\n    if (gcControls.length > Context.PlayerID) { var gcSave = System.IO.Path.GetFullPath(System.IO.Path.Combine(Context.RootFolder, "SaveGames")); if (System.IO.Directory.Exists(gcSave) && String(System.IO.File.GetAttributes(gcSave)).indexOf("ReparsePoint")>=0) throw new Error("GC: SaveGames muss eine private Kopie sein."); System.IO.Directory.CreateDirectory(gcSave); System.IO.File.Copy(gcControls[Context.PlayerID].source, System.IO.Path.Combine(gcSave,gcControls[Context.PlayerID].name + ".profile"), true); }\n    var gcFiles = ["user_script_11.lvl","shell.lvl","ingame.lvl"];\n    for (var k=0;k<gcFiles.length;k++) { var gcFile=System.IO.Path.Combine(gcData,gcFiles[k]); if (System.IO.File.Exists(gcFile)) System.IO.File.Delete(gcFile); }\n    var destination = Context.RootFolder + "\\\\data\\\\_lvl_pc\\\\user_script_11.lvl";\n    System.IO.Directory.CreateDirectory(System.IO.Path.GetDirectoryName(destination));\n    System.IO.File.Copy(gcPayloads[Context.PlayerID], destination, true);\n    System.IO.File.Copy(gcShells[Context.PlayerID], Context.RootFolder + "\\\\data\\\\_lvl_pc\\\\shell.lvl", true);\n    System.IO.File.Copy(gcIngames[Context.PlayerID], Context.RootFolder + "\\\\data\\\\_lvl_pc\\\\ingame.lvl", true);\n    if(gcMissions.length > Context.PlayerID) { var missionFile=System.IO.Path.Combine(gcData,"mission.lvl"); if(System.IO.File.Exists(missionFile))System.IO.File.Delete(missionFile);System.IO.File.Copy(gcMissions[Context.PlayerID],missionFile,true); }\n    if(gcExtraLvls.length > Context.PlayerID) for(var n=0;n<gcExtraLvls[Context.PlayerID].length;n++){var extra=gcExtraLvls[Context.PlayerID][n];if(!/^gcw_[A-Za-z0-9_]+[.]lvl$/.test(extra.name))throw new Error("GC: Ungueltiger Laufzeit-Dateiname.");var extraFile=System.IO.Path.Combine(gcData,extra.name);if(System.IO.File.Exists(extraFile))System.IO.File.Delete(extraFile);System.IO.File.Copy(extra.source,extraFile,true);}\n    if(${!!plan?.cameraFiles?.length}){var assetProcess=System.Reflection.Assembly.Load("System, Version=4.0.0.0, Culture=neutral, PublicKeyToken=b77a5c561934e089").CreateInstance("System.Diagnostics.Process");var assetInfo=assetProcess.StartInfo;\n    assetInfo.FileName=${JSON.stringify(path.join(system.nucleusDir,'GC.Launcher.exe'))};\n    assetInfo.Arguments='--prepare-assets "'+${JSON.stringify(plan?.dir||'')}+'" "'+Context.RootFolder+'"';\n    assetInfo.UseShellExecute=false;assetInfo.CreateNoWindow=true;\n    try {if(!assetProcess.Start())throw new Error("GC: Kamera-Vorbereitung konnte nicht gestartet werden.");if(!assetProcess.WaitForExit(60000))throw new Error("GC: Kamera-Vorbereitung hat zu lange gedauert.");if(assetProcess.ExitCode!==0)throw new Error("GC: Private Kamera-Assets konnten nicht vorbereitet werden.");}finally{assetProcess.Dispose();}}\n    Context.StartArguments = "/resolution " + Context.Width + " " + Context.Height + " " + gcArguments[Context.PlayerID];\n  }\n};\n`;
    await fs.writeFile(path.join(system.nucleusDir,'handlers',HANDLER),base,'utf8');
  }
  async launch(system,state,config){
    if(this.busy||this.session&&['starting','running','stopping'].includes(this.session.status))throw new Error('Eine Schlacht läuft bereits.');
    this.busy=true;
    try{
      const b=state.battle;if(!b||!b.ready[0]||!b.ready[1])throw new Error('Beide Teams müssen ihren Schlachtplan bestätigen.');
      const audit=await readJson(path.join(this.root,'assets','mod-audit.json'));
      const health=missionHealth(audit,b.mission);
      if(!system.gameDir)throw Error('Battlefront II was not found. Run setup.bat.');
      const localMissing=await missingMissionFiles(system.gameDir,health.entry);
      if(localMissing.length)throw Error('Required mission files are missing from your installation: '+localMissing.join(', ')+'. Install matching mod content or choose an installed location.');
      if(!health.available)throw new Error(`Die Missionsprüfung meldet fehlende Dateien oder Skriptfehler für ${b.mission}: ${health.missing.join(', ')||health.errors.join(', ')}. Wählt eine andere Karte. Details im lokalen Archiv.`);
      if(b.started)throw new Error('Diese Schlacht wurde schon gestartet.');
      if(!(await this.status(system)).installed)throw new Error('Bitte zuerst unter System die Nucleus-Brücke einrichten.');
      await this.ensureLauncher(system);
      // Nucleus' installed handler cleans up by executable name. Never mix this
      // managed lifecycle with a separately started BF2/Nucleus session.
      const devices=await getControllers(system,this.root);
      if(new Set(config.controllers||[]).size!==state.playerCount)throw new Error('Jedem Spieler muss ein eigener Controller zugeordnet sein.');
      if(this.warm.pending){await this.warm.pending.catch(()=>{});this.warm.pending=null;}
      const signature=runtimeSignature(state,config,devices),reuse=await this.warm.valid(signature);
      if(this.warm.runtime&&!reuse){await this.closeRuntime();}
      const running=await exec('powershell.exe',['-NoProfile','-Command',"@(Get-Process -Name BattlefrontII -ErrorAction SilentlyContinue).Count"],{windowsHide:true,timeout:5000});
      if(Number(running.stdout.trim())>(reuse?state.playerCount:0))throw new Error('Eine andere BF2-Sitzung läuft bereits. Diese zuerst über ihr Nucleus schließen.');
      if(/^(?:RE1|TJW|HF2|HF3|SUL|BS1)/.test(b.mission)&&!system.packs.some(p=>p.missions.includes(b.mission)))throw new Error('Die gewählte Mod-Mission ist hier nicht installiert.');
      const templateEntry=system.profiles.find(p=>p.file===config.profile)||system.profiles.find(p=>p.playerCount===state.playerCount)||system.profiles[0];
      if(!templateEntry)throw new Error('Kein gespeichertes Nucleus-BF2-Profil gefunden.');
      const profile=makeProfile(await readJson(templateEntry.rawPath),state,config,devices);
      system=this.runtime(system);
      const dir=path.join(this.local,'sessions',b.id,crypto.randomBytes(6).toString('hex'));await fs.mkdir(dir,{recursive:true});
      const plan={id:b.id,nonce:crypto.randomBytes(24).toString('hex'),playerCount:state.playerCount,kind:b.kind,mission:b.mission,spacePoints:spaceCombatRules(state.settings).points,startedAt:new Date().toISOString(),status:'starting',loaded:[],controlsLoaded:[],controlProfiles:[],hookPlans:[],payloads:[],shells:[],ingames:[],arguments:[],dir,output:path.join(dir,'events.log')};
      const allowed={};for(const t of state.teams)allowed[t.id+1]=Object.fromEntries((b.rosters?.[t.id]||t.units).map(r=>[r,true]));
      const deployment=battleDeployment(state,b);
      plan.cameraFiles=reuse?this.warm.runtime.cameraFiles||[]:await prepareCameraAssets(this.root,system.gameDir,audit);
      if(!reuse)for(let i=0;i<plan.playerCount;i++)await privatizeAssetDirectories(this.warm.instance(i),system.gameDir,privateAssetDirectories(plan.cameraFiles));
      if(Object.values(deployment).some(d=>d.tickets<state.playerCount/2))throw new Error('Das beteiligte Schiff braucht zuerst Nachschub.');
      const template=await fs.readFile(path.join(this.root,'integration','battle-hook.lua'),'utf8');
      const shellTemplate=await fs.readFile(path.join(this.root,'integration','autonet-hook.lua'),'utf8');
      const sideTemplate=await fs.readFile(path.join(this.root,'integration','side-hook.lua'),'utf8');
      const controlProfile='Player';
      for(let i=0;i<state.playerCount;i++){
        const player=state.players[i];
        const profileFile=config.controlProfile||'Player1_gamepad';
        if(!/^[A-Za-z0-9 _-]{1,80}$/.test(profileFile))throw new Error('Invalid controller profile name. Run setup.bat.');
        const controlSource=path.join(system.gameDir,'SaveGames',profileFile+'.profile');
        if(!await exists(controlSource))throw new Error('Das eingerichtete BF2-Gamepadprofil fehlt: '+profileFile);
        const controlCopy=path.join(dir,'player-'+i,'controls.profile');await fs.mkdir(path.dirname(controlCopy),{recursive:true});await fs.copyFile(controlSource,controlCopy);
        plan.controlProfiles.push({source:controlCopy,name:controlProfile,original:profileFile,sha256:crypto.createHash('sha256').update(await fs.readFile(controlCopy)).digest('hex')});
        const hookPlan={id:b.id,nonce:plan.nonce,output:plan.output,player:i,team:player.team+1,nickname:`GC_P${i+1}`,faction:FACTIONS[state.teams[player.team].faction].code,kind:b.kind,audio:gameAudio(state,i),spacePoints:spaceCombatRules(state.settings).points,spaceSeconds:spaceCombatRules(state.settings).seconds,tickets:state.settings.tickets,teamTickets:{1:deployment[0].tickets,2:deployment[1].tickets},unitCounts:{1:deployment[0].active,2:deployment[1].active},unitCount:Math.max(state.playerCount/2,state.settings.bots),factions:Object.fromEntries(state.teams.map(t=>[t.id+1,FACTIONS[t.faction].code])),allowed,classUnlocks:MOD_CLASS_UNLOCKS,nativeBonus:{1:BONUSES.find(x=>x.id===b.bonuses[0])?.native,2:BONUSES.find(x=>x.id===b.bonuses[1])?.native},garrison:{1:b.bonuses[0]==='garrison',2:b.bonuses[1]==='garrison'}};
        plan.hookPlans.push(hookPlan);
        if(reuse)continue;
        const payload=path.join(dir,`player-${i}`,'user_script_11.lvl');await compileLvl('GC_PLAN = '+toLua(hookPlan)+'\n'+template,payload);plan.payloads.push(payload);
        const shell=path.join(dir,`player-${i}`,'shell.lvl');await wrapShell(path.join(system.gameDir,'data','_lvl_pc','shell.lvl'),shell,'GC_SHELL='+toLua({team:player.team+1,faction:hookPlan.faction,nickname:player.name,profile:controlProfile,profileFile,nonce:plan.nonce,audio:gameAudio(state,i),spacePoints:spaceCombatRules(state.settings).points,world:b.kind==='space'?'spa':b.mission.slice(0,3).toLowerCase(),units:Object.fromEntries(state.teams.map(t=>[FACTIONS[t.faction].code,allowed[t.id+1]]))})+'\n'+shellTemplate);plan.shells.push(shell);
        const ingame=path.join(dir,`player-${i}`,'ingame.lvl');await wrapShell(path.join(system.gameDir,'data','_lvl_pc','ingame.lvl'),ingame,'GC_UI='+toLua(hookPlan)+'\n'+sideTemplate,'ifs_sideselect','gc_original_sideselect');
        plan.ingames.push(ingame);
        plan.arguments.push(battleArguments(state,b,i));
      }
      if(reuse){
        plan.runtime=this.warm.runtime.id;plan.launcherDir=this.warm.runtime.dir;plan.warm=true;this.session=plan;
        await atomicJson(path.join(dir,'plan.json'),plan);await atomicJson(path.join(this.local,'current-session.json'),{id:plan.id,dir,launcherDir:plan.launcherDir,pid:this.child?.pid});
        this.warm.pending=this.warm.resume(plan).catch(e=>{plan.status='error';plan.error=e.message;this.warm.runtime.status='error';});
        return plan;
      }
      if(this.warmEnabled&&config.keepInstances!==false&&devices.filter(d=>config.controllers.includes(d.guid)).every(d=>d.xinputIndex>=0)&&await this.warm.available(system))await this.warm.prepare(system,plan,signature);
      for(const file of plan.ingames)await fixIngameCameras(file);
      await atomicJson(path.join(dir,'plan.json'),plan);
      const profileDir=path.join(system.nucleusDir,'game profiles',GUID);await fs.mkdir(profileDir,{recursive:true});await atomicJson(path.join(profileDir,'Profile[1].json'),profile);
      await this.writeHandler(system,plan);
      this.session=plan;
      this.child=spawn(path.join(system.nucleusDir,'GC.Launcher.exe'),[GUID,dir,path.join(this.local,'controllers-live.json')],{cwd:system.nucleusDir,windowsHide:false,stdio:'ignore'});
      await atomicJson(path.join(this.local,'current-session.json'),{id:plan.id,dir,pid:this.child.pid});
      this.child.on('error',e=>{plan.status='error';plan.error=e.message;});
      this.child.on('exit',()=>{const current=this.session;if(current&&['starting','running'].includes(current.status)){current.status='interrupted';current.error='Nucleus wurde beendet. Es wurde kein Ergebnis angenommen.';}if(this.warm.runtime)this.warm.runtime.status='closed';});
      return plan;
    }finally{this.busy=false;}
  }
  async poll(){
    const p=this.session;if(!p||!['starting','running','stopping'].includes(p.status)||this.polling)return;this.polling=true;
    try{
      const launcherDir=p.launcherDir||p.dir;
      const status=await fs.readFile(path.join(launcherDir,'launcher.status'),'utf8').catch(()=>'');
      Object.assign(p,parseLauncherProgress(await fs.readFile(path.join(launcherDir,'launcher.profile'),'utf8').catch(()=>''),p.playerCount));
      if(status.startsWith('error:')){p.error=status.slice(6).trim();}
      if(status==='stopped')p.status='stopped';
      if(status==='interrupted'){p.status='interrupted';p.error='Die Spielsitzung wurde geschlossen. Es wurde kein Ergebnis angenommen.';}
      const text=await fs.readFile(p.output,'utf8').catch(()=>'');const events=parseTelemetry(text,p);
      const content=path.join(this.local,'nucleus','content',GUID);
      for(let i=0;i<p.playerCount;i++){
        const saves=path.join(content,'Instance'+i,'SaveGames');
        for(const file of await fs.readdir(saves).catch(()=>[]))if(file.startsWith('GC_'+p.nonce.slice(0,8)+'_')&&file.endsWith('.gc')){
          const bytes=await fs.readFile(path.join(saves,file)),receipts=parseNativeReceipt(bytes,p);events.push(...receipts);
          if(receipts.length){const archived=path.join(p.dir,'receipts',i+'-'+file);if(!await exists(archived)){await fs.mkdir(path.dirname(archived),{recursive:true});await fs.writeFile(archived,bytes);}}
        }
      }
      trackControlProfiles(p,events,this.warm.runtime);
      p.controlsLoaded=[...new Set([...(p.controlsLoaded||[]),...events.filter(e=>e.controlProfile).map(e=>e.player)])];
      p.loaded=[...new Set([...(p.loaded||[]),...events.filter(e=>e.kind==='loaded').map(e=>e.player)])];
      const result=events.find(e=>e.kind==='result'&&e.player===0);
      if(result&&!p.reported){
        p.reported=true;await this.onResult({battleId:p.id,winner:result.winner-1,tickets0:Math.round(result.tickets0),tickets1:Math.round(result.tickets1),source:'game'});p.status='complete';
        if(p.runtime&&this.warm.runtime?.pids)this.warm.park(p).catch(e=>{p.error=e.message;});
        else{await this.stop();p.status='complete';}
        return;
      }
      if(p.loaded.length===p.playerCount&&(p.configuredWindows===null||p.configuredWindows>=p.playerCount)&&p.status==='starting'){
        if(p.runtime){
          if(p.controlsLoaded.length!==p.playerCount){p.stage='profiles';if(Date.now()-Date.parse(p.startedAt)>240000)p.error='Die aktiven Profile wurden nicht von allen Instanzen bestätigt. Spielsession schließen und erneut starten.';return;}
          if(p.warm){if(this.warm.runtime.status!=='waiting-loaded')return;await this.warm.show();}
          else await this.warm.recordProcesses();
        }
        p.status='running';
        p.error=null;
      }
      if(p.stage==='controllers')p.error=null;
      else if(Date.now()-Date.parse(p.startedAt)>240000&&p.status==='starting')p.error='Noch keine Bestätigung aller Instanzen. Nucleus und die BF2-Fenster prüfen. Das Ergebnis wird nicht geschätzt.';
    }catch(e){p.error=e.message;}finally{this.polling=false;}
  }
  async stop(){const p=this.session;if(!p)return;await fs.writeFile(path.join(p.launcherDir||this.warm.runtime?.dir||p.dir,'stop.request'),'stop');if(this.warm.runtime)this.warm.runtime.status='closed';if(this.child&&this.child.exitCode===null&&!p.loaded?.length&&!await exists(path.join(this.local,'nucleus','content',GUID,'Instance0'))){this.child.kill();p.status='stopped';return;}if(p.status!=='complete')p.status=this.child&&this.child.exitCode!==null?'stopped':'stopping';}
  async closeRuntime(){
    await this.stop();const until=Date.now()+20000;
    while(this.child?.exitCode===null&&Date.now()<until)await new Promise(resolve=>setTimeout(resolve,250));
    if(this.child?.exitCode===null)throw Error('Die eigene BF2-Sitzung wird noch geschlossen. Bitte kurz warten.');
    if(this.warm.pending)await this.warm.pending.catch(()=>{});
    this.warm.runtime=null;this.warm.pending=null;
  }
}
