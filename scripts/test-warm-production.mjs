// Disposable two-player campaign fixture using the unmodified production
// BattleBridge, a natural first result, idle metagame time and a second battle.
import fs from 'node:fs/promises';
import path from 'node:path';
import {BattleBridge,parseNativeReceipt} from '../src/server/bridge.mjs';
import {discover,readJson,atomicJson,getControllers} from '../src/server/discovery.mjs';
import {createCampaign,applyAction} from '../src/shared/engine.js';
import {compileLvl} from './build-lvl.mjs';
const root=process.cwd(),local=path.join(root,'.local'),config=await readJson(path.join(local,'settings.json')),system=await discover(config),devices=await getControllers(system,root);
if(config.controllers.length!==2||config.controllers.some(id=>!devices.some(d=>d.guid===id&&!d.error&&d.xinputIndex>=0)))throw Error('Two identified Xbox inputs are required.');
const oldPointer=await readJson(path.join(local,'current-session.json')),finish=path.join(local,'qa-warm-production-finish.request');await fs.unlink(finish).catch(()=>{});
const forced=process.argv.includes('--end-test');
const report={at:new Date().toISOString(),label:'Production warm bridge; isolated campaign',firstEnd:forced?'explicit MissionVictory timer in private test bootstrap':'natural gameplay',steps:[],success:false};
const begin=Date.now(),delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));let campaignId,result,second=false,plan;
function fixture(target,reserves,roles){
 let state=createCampaign({era:'clone',settings:{mapMode:'core',mapSeed:2234,bots:24,tickets:150}});
 if(campaignId)state.id=campaignId;else campaignId=state.id;
 state.teams.forEach(t=>t.nova=10000);
 // Ground-only fixture: an enemy fleet at Geonosis would first create an
 // orbital battle, for which a soldier/officer roster is correctly invalid.
 state.fleets=state.fleets.filter(f=>f.owner===0);
 const act=(type,data={})=>state=applyAction(state,{type,revision:state.revision,...data});
 for(let team=0;team<2;team++){state.active=team;for(const role of roles[team].filter(r=>r!=='soldier'))act('buy-unit',{role});}state.active=0;
 state.worlds[target].owner=1;state.worlds[target].garrison=reserves[1];state.fleets[0].troops=reserves[0];state.fleets[0].location=state.routes.find(r=>r.includes(target)).find(n=>n!==target);
 act('finish-purchase');act('move',{fleet:state.fleets[0].id,target});
 for(let team=0;team<2;team++)act('battle-config',{team,roster:roles[team],ready:true});
 return state;
}
const firstState=fixture('tatooine',[18,18],[['soldier','assault'],['soldier','assault']]);
const nextState=fixture('geonosis',[73,111],[['soldier','officer'],['soldier','sniper']]);
if(process.argv.includes('--validate-only')){console.log(JSON.stringify({first:firstState.battle.mission,next:nextState.battle.mission,kinds:[firstState.battle.kind,nextState.battle.kind]}));process.exit(0);}
const bridge=new BattleBridge(root,async value=>{result=value;report.steps.push({phase:second?'second-result':forced?'native-test-result':'natural-result',atMs:Date.now()-begin,result:value});console.log(JSON.stringify(report.steps.at(-1)));});
if(forced){
 const prepare=bridge.warm.prepare.bind(bridge.warm);
 bridge.warm.prepare=async(...args)=>{
  await prepare(...args);const plan=args[1];
  for(const payload of plan.payloads){
   const source=await fs.readFile(payload+'.lua','utf8');
   await compileLvl(source+`\nif GC_PLAN.sequence==1 then
local previous=ScriptPostLoad
ScriptPostLoad=function()
 if previous then previous() end
 local timer=CreateTimer("gc_isolated_test_end")
 SetTimerValue(timer,45)
 OnTimerElapse(function() MissionVictory(1);DestroyTimer(timer) end,timer)
 StartTimer(timer)
end
end\n`,payload);
  }
 };
}
async function wait(predicate,timeout,label){const until=Date.now()+timeout;while(Date.now()<until){await bridge.poll();if(bridge.session?.error&&['error','interrupted','stopped'].includes(bridge.session.status))throw Error(bridge.session.error);if(await predicate())return;await delay(500);}throw Error('Timed out: '+label);}
function mark(phase,extra={}){const row={phase,atMs:Date.now()-begin,...extra};report.steps.push(row);console.log(JSON.stringify(row));}
try{
 await bridge.launch(system,firstState,config);plan=bridge.session;
 if(!plan.runtime)throw Error('Production runtime was not enabled.');
 await wait(()=>bridge.session.status==='running',100000,'first loaded');mark('cold-loaded',{controls:bridge.session.controlsLoaded});
 const pids=[...bridge.warm.runtime.pids];report.pids=pids;
 await wait(()=>!!result,forced?60000:900000,'native battle result');
 await bridge.warm.pending;mark('parked',{status:bridge.warm.runtime.status});
 if(bridge.warm.runtime.status!=='parked')throw Error('Waiting world was not confirmed.');
 await delay(30000);if((await bridge.warm.pids()).some((p,i)=>p!==pids[i]))throw Error('A process changed during metagame time.');mark('metagame-delay-finished');
 second=true;result=null;const start=Date.now();await bridge.launch(system,nextState,config);plan=bridge.session;
 if(!plan.warm)throw Error('Second battle cold-started unexpectedly.');
 await wait(()=>bridge.session.status==='running',90000,'second loaded');
 if((await bridge.warm.pids()).some((p,i)=>p!==pids[i]))throw Error('Second battle replaced an original process.');
 const receipts=[];for(const name of await fs.readdir(path.join(plan.dir,'receipts')))receipts.push(...parseNativeReceipt(await fs.readFile(path.join(plan.dir,'receipts',name)),plan));
 if(new Set(receipts.filter(e=>e.kind==='loaded'&&e.tickets0===73&&e.tickets1===111&&e.controlProfile).map(e=>e.player)).size!==2)throw Error('New reserves or controller proofs missing from native receipts.');
 mark('warm-loaded',{loadMs:Date.now()-start,controls:plan.controlsLoaded,mission:plan.mission});
 report.success=true;
 if(process.argv.includes('--hold')){mark('hardware-ready');await wait(async()=>!!(await fs.stat(finish).catch(()=>null)),180000,'hardware observation').catch(e=>{report.hardwareNote=e.message;});}
}catch(error){report.error=error.message;console.log(JSON.stringify({error:report.error}));}
finally{
 await bridge.stop().catch(()=>{});for(let i=0;i<40&&bridge.child?.exitCode===null;i++)await delay(250);
 const current=await readJson(path.join(local,'current-session.json'));if(oldPointer&&current?.id===plan?.id)await atomicJson(path.join(local,'current-session.json'),oldPointer);
 report.elapsedMs=Date.now()-begin;await atomicJson(path.join(local,'qa-warm-production.json'),report);console.log(JSON.stringify({success:report.success,elapsedMs:report.elapsedMs}));
}
if(!report.success)process.exitCode=1;
