import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {discover,atomicJson,readJson,getControllers,getControllerSnapshot} from './src/server/discovery.mjs';
import {BattleBridge} from './src/server/bridge.mjs';
import {createCampaign,applyAction,resolveBattle,validateCampaign,resetBattlePlan} from './src/shared/engine.js';
const root=path.dirname(fileURLToPath(import.meta.url)),local=path.join(root,'.local');
await fs.mkdir(local,{recursive:true});
let config=await readJson(path.join(local,'settings.json'),{controllers:[],layout:'vertical'});
let state=await readJson(path.join(local,'campaign.json'));
if(state){try{const previousVersion=state.version;state=validateCampaign(state);if(state.version!==previousVersion){await fs.copyFile(path.join(local,'campaign.json'),path.join(local,'campaign-v'+previousVersion+'-'+Date.now()+'.json'));await atomicJson(path.join(local,'campaign.json'),state);}}catch(e){await fs.copyFile(path.join(local,'campaign.json'),path.join(local,'campaign-invalid-'+Date.now()+'.json'));state=null;console.error('Spielstand gesichert: '+e.message);}}
let system=await discover(config);
const save=async s=>{await atomicJson(path.join(local,'campaign.json'),s);state=s;};
const bridge=new BattleBridge(root,async result=>{await mutate(async()=>{await save(resolveBattle(state,result));});});
await bridge.restore(state);
const token=crypto.randomBytes(32).toString('hex');
let queue=Promise.resolve();function mutate(fn){const next=queue.then(fn);queue=next.catch(()=>{});return next;}
const contentTypes={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.glb':'model/gltf-binary','.svg':'image/svg+xml','.mp3':'audio/mpeg','.wav':'audio/wav'};
function send(res,status,body){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(body));}
async function body(req){let text='';for await(const c of req){text+=c;if(Buffer.byteLength(text)>2e6)throw new Error('Datei ist zu groß.');}return text?JSON.parse(text):{};}
const server=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');
  const url=new URL(req.url,'http://127.0.0.1');const pathname=url.pathname;
  try{
    if(req.headers.host!==`127.0.0.1:${port}`&&req.headers.host!==`localhost:${port}`){send(res,403,{error:'Ungültiger lokaler Host.'});return;}
    if(pathname.startsWith('/api/')){
      if(req.method==='POST'){
        const origin=req.headers.origin;if(origin&&origin!==`http://${req.headers.host}`){send(res,403,{error:'Externe Zugriffe sind gesperrt.'});return;}
        if(req.headers['x-gc-token']!==token){send(res,403,{error:'Die Sitzung ist abgelaufen. Bitte die Seite neu laden.'});return;}
        if(!req.headers['content-type']?.startsWith('application/json'))throw new Error('JSON erforderlich.');
      }
      if(pathname==='/api/bootstrap'&&req.method==='GET'){send(res,200,{token,state,config,system,bridge:await bridge.status(system),instance:{root,pid:process.pid}});return;}
      if(pathname==='/api/state'&&req.method==='GET'){send(res,200,{state,bridge:await bridge.status(system)});return;}
      if(pathname==='/api/controllers'&&req.method==='GET'){send(res,200,await getControllerSnapshot(system,root));return;}
      if(req.method!=='POST'){send(res,404,{error:'Nicht gefunden.'});return;}
      const data=await body(req);
      if(pathname==='/api/shutdown'){await mutate(()=>bridge.stop());send(res,200,{stopped:true});setTimeout(shutdown,200);return;}
      await mutate(async()=>{
        if(pathname==='/api/campaign'){
          const next=createCampaign(data);
          // Starting a new campaign explicitly abandons the current battle.
          // Close only our managed session; never invent a battle result.
          if(bridge.warm.runtime||bridge.session&&['starting','running','stopping'].includes(bridge.session.status))await bridge.closeRuntime();
          if(state)await atomicJson(path.join(local,'saves',state.id+'.json'),state);
          await save(next);bridge.session=null;
        }else if(pathname==='/api/action')await save(applyAction(state,data));
        else if(pathname==='/api/result'){
          if(data.source!=='manual')throw new Error('Hier sind nur ausdrücklich manuelle Ergebnisse erlaubt.');
          if(!data.confirmed)throw new Error('Das Ergebnis muss bestätigt werden.');
          await save(resolveBattle(state,data));await bridge.stop();
        }else if(pathname==='/api/settings'){
          if(bridge.session&&['starting','running'].includes(bridge.session.status))throw new Error('Einstellungen erst nach der Schlacht ändern.');
          const next={...config};for(const k of ['gamePath','nucleusPath','profile'])if(typeof data[k]==='string')next[k]=data[k].slice(0,500);
          if(data.controllers){if(!Array.isArray(data.controllers)||data.controllers.length>4||data.controllers.some(x=>x!==null&&typeof x!=='string'))throw new Error('Ungültige Controller.');next.controllers=data.controllers;}
          if(data.gamepads){if(!Array.isArray(data.gamepads)||data.gamepads.length>4||data.gamepads.some(p=>p!==null&&(!Number.isInteger(p.index)||p.index<0||p.index>15||typeof p.id!=='string')))throw new Error('Ungültige Gamepad-Zuordnung.');next.gamepads=data.gamepads;}
          if(['vertical','horizontal','quad'].includes(data.layout))next.layout=data.layout;
          if(['en','de'].includes(data.language))next.language=data.language;
          if(['xbox','playstation'].includes(data.buttonLayout))next.buttonLayout=data.buttonLayout;
          if(typeof data.keepInstances==='boolean'){
            next.keepInstances=data.keepInstances;
            if(!next.keepInstances&&bridge.warm.runtime)await bridge.closeRuntime();
          }
          config=next;await atomicJson(path.join(local,'settings.json'),config);system=await discover(config);
        }else if(pathname==='/api/rescan')system=await discover(config);
        else if(pathname==='/api/bridge/install')await bridge.install(system);
        else if(pathname==='/api/battle/launch'){
          if(!state||data.revision!==state.revision)throw new Error('Spielstand wurde geändert. Bitte erneut starten.');
          await bridge.launch(system,state,config);const s=structuredClone(state);s.battle.started=true;s.battle.status='starting';s.revision++;await save(s);
        }else if(pathname==='/api/battle/stop')await bridge.stop();
        else if(pathname==='/api/battle/reset'){
          if(!state?.battle?.started)throw new Error('Es gibt keinen abgebrochenen Start.');
          if(bridge.session&&['starting','running','stopping'].includes(bridge.session.status))throw new Error('Zuerst die eigene Nucleus-Session vollständig schließen.');
          await save(resetBattlePlan(state));
        }
        else if(pathname==='/api/import'){
          if(bridge.session&&['starting','running','stopping'].includes(bridge.session.status))throw new Error('Zuerst die Schlacht beenden.');
          if(bridge.warm.runtime)await bridge.closeRuntime();
          const imported=validateCampaign(data.state);if(imported.battle?.started){imported.battle.started=false;imported.battle.status='briefing';imported.battle.ready={0:false,1:false};}if(state)await atomicJson(path.join(local,'saves',state.id+'.json'),state);await save(imported);
        }else throw new Error('Unbekannter Endpunkt.');
      });send(res,200,{state,config,system,bridge:await bridge.status(system)});return;
    }
    if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return;}
    const decoded=decodeURIComponent(pathname);const relative=decoded==='/'?'index.html':decoded.replace(/^\//,'');
    // Serve only public application files; never expose settings, research, saves, or executables.
    if(!/^(?:index\.html|(?:styles|galaxy|galaxy-v5|galaxy-v7)\.css|app\.js|assets\/[\w\-./ ]+|vendor\/[\w\-./]+|src\/shared\/[\w\-.]+\.js)$/.test(relative)||relative.split('/').some(p=>p==='..'||p.startsWith('.'))){res.writeHead(404);res.end();return;}
    const file=path.resolve(root,relative);if(!file.startsWith(root+path.sep)){res.writeHead(404);res.end();return;}
    const content=await fs.readFile(file);res.writeHead(200,{'Content-Type':contentTypes[path.extname(file)]||'application/octet-stream','Cache-Control':relative.startsWith('assets/')||relative.startsWith('vendor/')?'public, max-age=86400':'no-cache','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; frame-ancestors 'none'"});res.end(req.method==='HEAD'?undefined:content);
  }catch(e){if(!res.headersSent)send(res,e.code==='ENOENT'?404:400,{error:e.message});else res.end();}
});
const requested=Number(process.env.GC_PORT||process.argv.find(x=>x.startsWith('--port='))?.split('=')[1]||3737);
let port=requested;
server.listen(port,'127.0.0.1',async()=>{console.log(`Galactic Conquest Command: http://127.0.0.1:${port}`);await atomicJson(path.join(local,'server.json'),{pid:process.pid,port,startedAt:new Date().toISOString()});if(process.argv.includes('--open')){spawn('powershell.exe',['-NoProfile','-Command',`Start-Process 'http://127.0.0.1:${port}'`],{windowsHide:true,stdio:'ignore'}).unref();}});
server.on('error',e=>{if(e.code==='EADDRINUSE'){console.error(`Port ${port} wird bereits verwendet. Öffne http://127.0.0.1:${port} oder setze GC_PORT.`);}else console.error(e);process.exitCode=1;});
const timer=setInterval(()=>bridge.poll(),1000);timer.unref();
async function shutdown(){clearInterval(timer);await bridge.stop();server.close(()=>process.exit(0));}
process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
