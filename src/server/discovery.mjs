import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile);
export const exists=async p=>!!p&&await fs.access(p).then(()=>true,()=>false);
export const readJson=async (p,fallback=null)=>JSON.parse(await fs.readFile(p,'utf8').catch(()=>JSON.stringify(fallback)));
export async function atomicJson(p,value){await fs.mkdir(path.dirname(p),{recursive:true});const tmp=p+'.'+process.pid+'.tmp';await fs.writeFile(tmp,JSON.stringify(value,null,2));await fs.rename(tmp,p);}
export async function discover(config={}){
  const roots=new Set([process.env['ProgramFiles(x86)']&&path.join(process.env['ProgramFiles(x86)'],'Steam'),'C:\\Program Files (x86)\\Steam','D:\\Spiele\\SteamLibrary'].filter(Boolean));
  for(const root of [...roots]){const vdf=await fs.readFile(path.join(root,'steamapps','libraryfolders.vdf'),'utf8').catch(()=>'');for(const m of vdf.matchAll(/"path"\s+"([^"]+)"/g))roots.add(m[1].replaceAll('\\\\','\\'));}
  const candidates=[config.gamePath,...[...roots].map(r=>path.join(r,'steamapps','common','Star Wars Battlefront II Classic','GameData','BattlefrontII.exe'))].filter(Boolean);
  const gamePath=(await Promise.all(candidates.map(async p=>await exists(p)?p:null))).find(Boolean)||null;
  const nucleusCandidates=[config.nucleusPath,'D:\\Programme\\NucleusApp\\NucleusCoop.exe',path.join(process.env.SystemDrive||'C:','NucleusCo-op','NucleusCoop.exe')].filter(Boolean);
  const nucleusPath=(await Promise.all(nucleusCandidates.map(async p=>await exists(p)?p:null))).find(Boolean)||null;
  const gameDir=gamePath&&path.dirname(gamePath),nucleusDir=nucleusPath&&path.dirname(nucleusPath);
  const manifest=gameDir&&await fs.readFile(path.resolve(gameDir,'..','..','..','appmanifest_6060.acf'),'utf8').catch(()=>'');
  const addons=gameDir?await fs.readdir(path.join(gameDir,'addon'),{withFileTypes:true}).catch(()=>[]):[];
  const packs=[];
  for(const entry of addons.filter(d=>d.isDirectory())){const p=path.join(gameDir,'addon',entry.name);const buf=await fs.readFile(path.join(p,'addme.script')).catch(()=>Buffer.alloc(0));const text=buf.toString('latin1');const missions=[...new Set(text.match(/[A-Za-z0-9]+[cg]_(?:con|ass)\b/g)||[])];packs.push({id:entry.name,missions});}
  const remaster=await exists(gameDir&&path.join(gameDir,'addon','Remaster','remaster_hook.lvl'));
  const shaderLog=gameDir&&await fs.readFile(path.join(gameDir,'shader patch.log'),'utf8').catch(()=>'');
  const nucleusReadme=nucleusDir&&await fs.readFile(path.join(nucleusDir,'readme.txt'),'utf8').catch(()=>'');
  const profiles=[];
  if(nucleusDir){const folder=path.join(nucleusDir,'game profiles','Battlefront 2 Classic');for(const file of await fs.readdir(folder).catch(()=>[])){if(!/^Profile\[\d+\]\.json$/.test(file))continue;try{const p=await readJson(path.join(folder,file));profiles.push({file,title:p.Title||file,playerCount:p['Player(s)'],players:(p.Data||[]).map(d=>({id:d.PlayerID,name:d.Nickname,guid:d.GamepadGuid,isXInput:d.IsXInput,bounds:d.MonitorBounds,owner:d.Owner,screen:d.ScreenIndex})),rawPath:path.join(folder,file)});}catch{}}}
  return {platform:process.platform,gamePath,gameDir,nucleusPath,nucleusDir,game:gamePath?{name:'Battlefront II Classic · 2005',distribution:manifest?'Steam':'Manuell',build:manifest?.match(/"buildid"\s+"(\d+)"/)?.[1]||null,language:manifest?.match(/"language"\s+"([^"]+)"/)?.[1]||null}:null,nucleusVersion:nucleusReadme?.match(/version\s+([\d.]+)/i)?.[1]||null,remaster,shaderVersion:shaderLog?.match(/version is ([\d.]+)/)?.[1]||null,harrison:await exists(gameDir&&path.join(gameDir,'harrison_preset_SP.spfx')),packs,profiles};
}
const controllerCache=new Map();
const controllerFallbacks=new Map();
export async function getControllerSnapshot(system,projectRoot){
  if(!system.nucleusDir||process.platform!=='win32')return {devices:[],monitor:{status:'missing',at:null,error:'Nucleus-Controller-Bibliotheken sind nicht verfügbar.'}};
  const supported=rows=>rows.filter(d=>d.guid&&d.guid!=='00000000-0000-0000-0000-000000000000'&&/xbox|x-box|xinput|360/i.test(d.name));
  const live=await readJson(path.join(projectRoot,'.local','controllers-live.json')).catch(()=>null);
  const age=Date.now()-Date.parse(live?.at);
  if(live&&age>=-5000&&age<2500&&Array.isArray(live.devices)){
    const devices=supported(live.devices).map(d=>({...d,foreground:live.foreground}));
    const snapshot={devices,monitor:{status:live.error?'error':'live',at:live.at,pid:live.pid??null,parentPid:live.parentPid??null,sessionId:live.sessionId??null,error:live.error||null,rawDeviceCount:live.devices.length,compatibleDeviceCount:devices.length,unsupportedDevices:live.devices.filter(d=>!devices.some(s=>s.guid===d.guid)).map(d=>d.name),deviceErrors:devices.filter(d=>d.error).map(d=>({guid:d.guid,error:d.error}))}};
    controllerCache.set(projectRoot,{at:Date.now(),snapshot});return snapshot;
  }
  const cached=controllerCache.get(projectRoot);if(cached&&Date.now()-cached.at<2000)return {...cached.snapshot,monitor:{...cached.snapshot.monitor,cached:true}};
  // A browser can ask every 80ms. At most one fallback child runs, and its result
  // is reused briefly instead of creating a wave of PowerShell processes.
  const previous=controllerFallbacks.get(projectRoot);if(previous&&(!previous.settled||Date.now()-previous.at<2000))return previous.promise;
  const promise=(async()=>{
    const startup=await readJson(path.join(projectRoot,'.local','controllers-start.json')).catch(()=>null);
    const monitor={status:live?'stale':'missing',at:live?.at||null,pid:live?.pid??null,parentPid:live?.parentPid??null,sessionId:live?.sessionId??null,error:startup?.state==='error'?startup.error:'Controller-Monitor sendet keine aktuellen Eingaben. start.bat erneut öffnen.'};
    const script=path.join(projectRoot,'integration','controllers.ps1');
    try{
      const {stdout}=await exec('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',script,'-NucleusRoot',system.nucleusDir],{windowsHide:true,timeout:12000,maxBuffer:512000});
      const parsed=JSON.parse(stdout.trim()||'[]'),devices=supported(Array.isArray(parsed)?parsed:[parsed]);
      return {devices,monitor:{...monitor,status:devices.length?'fallback':monitor.status}};
    }catch(e){return {devices:[],monitor:{...monitor,status:'error',error:monitor.error+' '+e.message}};}
  })();
  const entry={at:Date.now(),settled:false,promise};controllerFallbacks.set(projectRoot,entry);promise.finally(()=>{entry.at=Date.now();entry.settled=true;});return promise;
}
export async function getControllers(system,projectRoot){return (await getControllerSnapshot(system,projectRoot)).devices;}
