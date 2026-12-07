// Two-player hardware check, isolated from the campaign and its result callback.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {BattleBridge} from '../src/server/bridge.mjs';
import {discover,readJson,atomicJson} from '../src/server/discovery.mjs';
import {createCampaign,applyAction,battleDeployment} from '../src/shared/engine.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),config=await readJson(path.join(root,'.local/settings.json')),system=await discover(config);
let state=createCampaign({era:'clone',settings:{mapMode:'core',mapSeed:2234,tickets:150,bots:16}});
// These purchases exist only in this disposable test, never in campaign.json.
state.teams.forEach(t=>{t.nova=10000;});
const act=(type,data={})=>state=applyAction(state,{type,revision:state.revision,...data});
for(const role of ['assault','sniper','engineer'])act('buy-unit',{role});
state.active=1;act('buy-unit',{role:'assault'});state.active=0;
const benchmark=process.argv.includes('--startup-benchmark'),target=process.argv.find(a=>a.startsWith('--target='))?.slice(9)||'tatooine',adjacent=state.routes.find(r=>r.includes(target)).find(id=>id!==target);
state.fleets[0].location=adjacent;state.worlds[target].owner=1;state.worlds[target].garrison=150;
act('finish-purchase');act('move',{fleet:state.fleets[0].id,target});
act('battle-config',{team:0,roster:['soldier','assault','sniper','engineer'],ready:true});
act('battle-config',{team:1,roster:['soldier','assault'],ready:true});
await atomicJson(path.join(root,'.local/qa-controller-v6-campaign.json'),state);
const bridge=new BattleBridge(root,async result=>{
  await atomicJson(path.join(root,'.local/qa-controller-v6-result.json'),{label:'Isolierter Hardwaretest, kein Kampagnenergebnis',result});
});
if(!(await bridge.status(system)).installed)await bridge.install(system);await bridge.launch(system,state,config);
console.log(JSON.stringify({label:'Isolated controller check',session:bridge.session.id,dir:bridge.session.dir,deployment:battleDeployment(state,state.battle),rosters:state.battle.rosters}));
const start=Date.parse(bridge.session.startedAt),loadedAt={};let count=0,finishing=false;const interval=setInterval(async()=>{
  await bridge.poll();
  for(const player of bridge.session.loaded)if(!loadedAt[player])loadedAt[player]=Date.now()-start;
  if(benchmark&&!finishing&&(bridge.session.status==='running'||Date.now()-start>120000)){
    finishing=true;
    const report={at:new Date().toISOString(),mission:state.battle.mission,elapsedMs:Date.now()-start,loadedAt,configuredWindows:bridge.session.configuredWindows,controlsLoaded:bridge.session.controlsLoaded,status:bridge.session.status};
    await atomicJson(path.join(root,'.local/qa-startup-benchmark.json'),report);console.log(JSON.stringify(report));await bridge.stop();
  }
  if(++count%10===0)console.log(JSON.stringify({status:bridge.session.status,loaded:bridge.session.loaded}));
  if(['complete','stopped','interrupted','error'].includes(bridge.session.status)){clearInterval(interval);console.log('Hardware session closed. Campaign unchanged.');}
},1000);
