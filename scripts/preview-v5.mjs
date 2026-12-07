// Disposable browser QA. Campaign mutations stay in memory; BF2 cannot launch.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createCampaign,applyAction,resolveBattle} from '../src/shared/engine.js';
import {getControllerSnapshot} from '../src/server/discovery.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const bootstrap=await fetch('http://127.0.0.1:3737/api/bootstrap').then(r=>r.json());
let state=createCampaign({era:'civil',settings:{mapMode:'all'}}),config=structuredClone(bootstrap.config);
state.teams.forEach(t=>t.nova=5000);
function battleFixture(){
  state.teams.forEach(t=>t.units.push('assault','sniper','engineer'));
  const target='tatooine';state.worlds[target].owner=1;state.worlds[target].garrison=70;
  state.fleets[0].location=state.routes.find(r=>r.includes(target)).find(id=>id!==target);
  state=applyAction(state,{type:'finish-purchase',revision:state.revision});
  state=applyAction(state,{type:'move',fleet:state.fleets[0].id,target,revision:state.revision});
}
if(process.argv.includes('--battle'))battleFixture();
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.glb':'model/gltf-binary','.mp3':'audio/mpeg','.wav':'audio/wav'};
const send=(res,code,body)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body));};
const snapshot=()=>({...bootstrap,token:'preview-only',state,config,bridge:{...bootstrap.bridge,session:null}});
const previewServer=http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://127.0.0.1:3738');
    if(req.headers.host!=='127.0.0.1:3738')return send(res,403,{error:'Local preview only'});
    if(url.pathname==='/api/controllers')return send(res,200,process.argv.includes('--controllers')?await getControllerSnapshot(bootstrap.system,root):{devices:[],monitor:{status:'preview'}});
    if(req.method==='POST'){
      if(req.headers['x-gc-token']!=='preview-only')return send(res,403,{error:'Token required'});
      let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>2000000)throw Error('Too large');}const body=JSON.parse(raw||'{}');
      if(url.pathname==='/api/preview/shutdown'){send(res,200,{stopped:true});previewServer.close(()=>process.exit(0));return;}
      if(url.pathname==='/api/action')state=applyAction(state,body);
      else if(url.pathname==='/api/campaign')state=createCampaign(body);
      else if(url.pathname==='/api/settings')config={...config,...body};
      else if(url.pathname==='/api/preview/result'&&state.battle)state=resolveBattle(state,{battleId:state.battle.id,winner:0,source:'manual',tickets0:84,tickets1:0});
      else if(url.pathname==='/api/preview/scene'){
        state=createCampaign({era:'civil',settings:{mapSeed:42}});state.teams.forEach(t=>t.nova=5000);
        if(body.scene==='battle')battleFixture();
        if(body.scene==='move')state=applyAction(state,{type:'finish-purchase',revision:state.revision});
        if(['recovery','station-recovery'].includes(body.scene)){
          state.fleets=state.fleets.filter(f=>f.owner!==0);state.teams[0].nova=0;state.step=2;
          if(body.scene==='station-recovery'){for(const w of Object.values(state.worlds))w.owner=1;state.stations['relay-aurek'].owner=0;}
        }
      }
      else throw Error('BF2 and disk writes are disabled in the preview.');
      return send(res,200,snapshot());
    }
    if(url.pathname==='/api/bootstrap'||url.pathname==='/api/state')return send(res,200,snapshot());
    if(url.pathname==='/balance-report'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(await fs.readFile(path.join(root,'docs/balance-report-v8.html')));return;}
    const relative=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname).slice(1);
    if(!/^(?:index\.html|(?:styles|galaxy|galaxy-v5|galaxy-v7)\.css|app\.js|assets\/[\w\-./ ]+|vendor\/[\w\-./]+|src\/shared\/[\w\-.]+\.js)$/.test(relative)||relative.split('/').some(p=>p==='..'||p.startsWith('.')))return send(res,404,{error:'Not found'});
    const content=await fs.readFile(path.join(root,relative));res.writeHead(200,{'Content-Type':mime[path.extname(relative)]||'application/octet-stream','Cache-Control':'no-store'});res.end(content);
  }catch(error){send(res,400,{error:error.message});}
}).listen(3738,'127.0.0.1',()=>console.log('Isolated browser QA: http://127.0.0.1:3738'));
