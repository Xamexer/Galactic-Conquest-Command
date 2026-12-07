// Offline only. Runs the real campaign actions; BF2 results are explicitly modeled.
// Does not contact the local server, controllers, Nucleus or live campaign files.
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {unit,ROLES,BONUSES,bonusApplies,unitAvailable} from '../src/shared/catalog.js';
export function random(seed){let n=seed>>>0;return()=>{n=(n+0x6d2b79f5)|0;let t=Math.imul(n^(n>>>15),1|n);t^=t+Math.imul(t^(t>>>7),61|t);return((t^(t>>>14))>>>0)/4294967296;};}
const median=list=>quantile(list,.5);
function quantile(list,q){const a=[...list].sort((a,b)=>a-b);return a.length?a[Math.floor((a.length-1)*q)]:null;}
function paths(s,from,blocked=new Set()){
  const found=new Map([[from,[from]]]),queue=[from];
  for(let i=0;i<queue.length;i++)for(const r of s.routes)if(r.includes(queue[i])){
    const id=r.find(n=>n!==queue[i]);if(!found.has(id)&&!blocked.has(id)){found.set(id,[...found.get(queue[i]),id]);queue.push(id);}
  }return found;
}
const settingsFor=i=>{const pair=Math.floor(i/2);return {era:pair%2?'civil':'clone',playerCount:pair%4<2?2:4,settings:{mapMode:pair%3===0?'core':'all',mapSeed:pair+701}};};
const strategies=['balanced','expansion','technology','assault','defence'];
const models=['attrition','volatile','skill'];
const modelOptions={attrition:{variance:.28,classEffect:.035,activeEffect:.28},volatile:{variance:.65,classEffect:0,activeEffect:.15},skill:{variance:.4,classEffect:.06,activeEffect:.2}};
export function simulate(E,{index=0,strategies:plans=['balanced','balanced'],model='attrition',maxRounds=90,trace=false,skill=[1,1],goal,campaignSettings={}}={}){
  const options=settingsFor(index);Object.assign(options.settings,campaignSettings);if(goal)options.settings.victoryMode=goal;
  let s=E.createCampaign(options),rng=random(91009+Math.floor(index/2)*7919),battleRng=random(91009+Math.floor(index/2)*7919+0x9e3779b9),turns=0,firstBattle=null,lastBattle=0,maxDry=0,lastPurchase=[0,0],lastExtraPurchase=[0,0];
  const metrics={purchases:[[],[]],captureRounds:[],battleRounds:[],battleKinds:{ground:0,space:0},upgrades:[0,0],classes:[0,0],built:[0,0],refills:[0,0],bonuses:[0,0],idleOrders:0,moves:0,firstContact:null,cash:[],snapshots:[],sweeping:0,errors:[],turnPurchases:[],extraPurchaseGaps:[]},events=[],firstUpgrade=[null,null],firstNewClass=[null,null];
  const uCost=role=>E.unitCost?E.unitCost(s,role):unit(s.teams[s.active].faction,role).cost;
  const own=()=>s.fleets.filter(f=>f.owner===s.active),node=id=>E.getNode(s,id);
  const act=(type,extra={})=>{
    const before=s,nova=before.teams[before.active].nova;s=E.applyAction(s,{type,revision:s.revision,...extra});
    if(trace)events.push({round:s.round,team:before.active,type,...extra,nova:s.teams[before.active].nova});
    if(type.startsWith('buy-')||['build-fleet','upgrade-fleet','replenish-fleet','replenish-garrison'].includes(type)){
      const t=before.active;metrics.purchases[t].push({round:s.round,type,cost:nova-s.teams[t].nova});lastPurchase[t]=s.round;
      if(!type.startsWith('replenish')){if(lastExtraPurchase[t])metrics.extraPurchaseGaps.push(s.round-lastExtraPurchase[t]);lastExtraPurchase[t]=s.round;}
      if(type==='upgrade-fleet'){metrics.upgrades[t]++;firstUpgrade[t]??=s.round;}
      if(type==='buy-unit'){metrics.classes[t]++;firstNewClass[t]??=s.round;}
      if(type==='build-fleet')metrics.built[t]++;
      if(type.startsWith('replenish'))metrics.refills[t]++;
      if(type==='buy-bonus')metrics.bonuses[t]++;
    }
    if(type==='move'){metrics.moves++;if(!s.battle&&s.worlds[extra.target]?.owner!==before.worlds[extra.target]?.owner)metrics.captureRounds.push(s.round);}
    return s;
  };
  function purchase(){
    const team=s.active,t=s.teams[team],policy=plans[team],round=s.round,before=metrics.purchases[team].length;
    // Restore depleted ships at a real supply location; baseline may require several clicks.
    for(const ship of own())if(node(ship.location).owner===team&&(s.worlds[ship.location]||s.stations[ship.location])){
      let attempts=0;while(ship.id&&attempts++<10){const f=s.fleets.find(f=>f.id===ship.id),missing=E.fleetCapacity(s,f.tier)-f.troops,keep=policy==='expansion'?150:80;
        if(missing<10||s.teams[team].nova<keep+missing*2)break;act('replenish-fleet',{fleet:f.id});}
    }
    let optional=0;
    const nearestEnemy=id=>{const p=paths(s,id);return Math.min(...Object.values(s.worlds).filter(w=>w.owner!==team).map(w=>p.get(w.id)?.length??999));};
    const build=()=>{
      if(own().length>=Math.min(E.maxFleets(s),policy==='technology'?2:policy==='defence'?3:4))return false;
      const sites=Object.values(s.worlds).filter(w=>w.owner===team&&!s.fleets.some(f=>f.location===w.id)).sort((a,b)=>nearestEnemy(a.id)-nearestEnemy(b.id));
      const rescue=E.recoverySites?.(s,team)||[];if(rescue.length){sites.splice(0,sites.length,...rescue.map(id=>E.getNode(s,id)));}const tier=rescue.length?1:policy==='assault'&&round>10?2:1;if(!sites.length||s.teams[team].nova<E.fleetCost(s,team,tier))return false;act('build-fleet',{world:sites[0].id,tier});return true;
    };
    const buyClass=()=>{
      const order=policy==='technology'?['engineer','assault','sniper','special','marine']:['engineer','assault','marine','special','sniper'],role=order.find(r=>!s.teams[team].units.includes(r));
      if(!role||s.teams[team].nova<uCost(role)+(policy==='expansion'?700:policy==='balanced'&&s.teams[team].units.length>2?150:0))return false;act('buy-unit',{role});return true;
    };
    const upgrade=()=>{
      if(policy==='expansion'&&(own().length<3||s.teams[team].nova<1200))return false;
      const f=own().filter(f=>f.tier<3&&node(f.location).owner===team&&(s.worlds[f.location]||s.stations[f.location])).sort((a,b)=>b.tier-a.tier||a.troops-b.troops)[0];
      if(!f)return false;const cost=E.fleetCost(s,team,f.tier+1)-E.fleetCost(s,team,f.tier);
      if(s.teams[team].nova<cost+100)return false;act('upgrade-fleet',{fleet:f.id});return true;
    };
    if(!own().length)build();
    const order=policy==='technology'?[buyClass,upgrade,build]:policy==='assault'?[upgrade,build,buyClass]:policy==='expansion'?[build,buyClass,upgrade]:[...(own().length<2&&round>1?[build]:[]),buyClass,build,upgrade];
    for(const fn of order)if(optional<2&&fn())optional++;
    if(policy==='defence'&&s.teams[team].nova>250){
      const w=Object.values(s.worlds).filter(w=>w.owner===team&&w.garrison<E.garrisonCapacity(s,w.id)).sort((a,b)=>nearestEnemy(a.id)-nearestEnemy(b.id))[0];
      if(w&&nearestEnemy(w.id)<4)act('replenish-garrison',{world:w.id});
    }
    const nearBattle=own().some(f=>[...paths(s,f.location)].some(([id,p])=>p.length<=3&&(s.worlds[id]?.owner===1-team||s.fleets.some(o=>o.owner!==team&&o.location===id))));
    if(nearBattle&&s.teams[team].bonuses.length<2&&s.teams[team].nova>500){const bonus=policy==='assault'?'weapons':policy==='defence'?'garrison':'energy',b=BONUSES.find(b=>b.id===bonus);if(s.teams[team].nova>=b.cost+150)act('buy-bonus',{bonus});}
    metrics.turnPurchases.push({round,team,count:metrics.purchases[team].length-before,optional:metrics.purchases[team].slice(before).filter(p=>!p.type.startsWith('replenish')).length});
    act('finish-purchase');
  }
  function combatPower(b,team){
    const d=E.battleDeployment(s,b)[team],o=modelOptions[model],classes=b.rosters[team].filter(id=>!['soldier','pilot'].includes(id)).length;
    // Ground reserves matter; orbit reinforcements never become capital-ship HP.
    let value=b.kind==='ground'?Math.max(1,d.tickets):100;
    value*=Math.pow(Math.max(1,d.active)/16,o.activeEffect)*(1+classes*o.classEffect)*skill[team];
    const bonus=b.bonuses[team];if(bonus==='garrison'&&b.kind==='ground')value+=30;else if(bonus)value*=bonus==='leader'?1.12:1.08;
    return value;
  }
  function battle(){
    let b=s.battle;firstBattle??=s.round;metrics.firstContact??=s.round;lastBattle=s.round;metrics.battleRounds.push(s.round);metrics.battleKinds[b.kind]++;
    for(const t of s.teams){const mandatory=b.kind==='space'?'pilot':'soldier',others=t.units.filter(id=>id!==mandatory&&unitAvailable(t.faction,id,b.kind,b.mission)),roster=[mandatory,...others.slice(-(b.kind==='space'?1:3))],bonus=t.bonuses.find(id=>bonusApplies(BONUSES.find(b=>b.id===id),b.kind))||null;act('battle-config',{team:t.id,roster,bonus,ready:true});}
    b=s.battle;const p=[combatPower(b,0),combatPower(b,1)],variance=modelOptions[model].variance;
    const exchange=Math.exp((battleRng()-.5)*variance*2),out=[p[0]*exchange,p[1]/exchange],winner=out[0]>out[1]?0:1,deploy=E.battleDeployment(s,b),ratio=Math.min(.985,out[1-winner]/out[winner]);
    const survivors=Math.max(s.playerCount/2,Math.round(deploy[winner].tickets*Math.max(.025,1-Math.pow(ratio,.85+ battleRng()*.5))));
    const r={battleId:b.id,winner,source:'manual',tickets0:winner===0?survivors:0,tickets1:winner===1?survivors:0};
    s=E.resolveBattle(s,r);if(trace)events.push({round:s.round,type:'simulated-battle',kind:b.kind,target:b.target,winner,survivors,power:p});
  }
  function bestOrder(){
    const orders=[];
    for(const f of E.readyFleets(s)){
      const legal=E.reachable(s,f.id),blocked=new Set([...own().filter(o=>o.id!==f.id).map(o=>o.location),...f.troops===0?Object.values(s.worlds).filter(w=>w.owner!==s.active&&!s.fleets.some(o=>o.location===w.id&&o.owner!==s.active)).map(w=>w.id):[]]),p=paths(s,f.location,blocked),fraction=f.troops/E.fleetCapacity(s,f.tier);
      const goals=[...Object.values(s.worlds),...Object.values(s.stations)];
      for(const n of goals){
        const route=p.get(n.id);if(!route||route.length<2||!legal.includes(route[1]))continue;
        const enemy=s.fleets.find(o=>o.location===route[1]&&o.owner!==s.active),isWorld=!!s.worlds[n.id],distance=route.length-1;
        let score;
        if(n.owner===s.active){if(fraction>=.65)continue;score=180*(1-fraction)-distance*25;}
        else{
          if(isWorld&&f.troops<s.playerCount/2+3)continue;
          score=(n.owner===null?105:130)+(isWorld?15:0)-distance*(plans[s.active]==='assault'?18:23);
          if(s.teams.some(t=>t.home===n.id)&&n.owner!==null)score+=30;
          if(isWorld&&n.owner!==null){const strength=n.garrison/Math.max(1,f.troops);score-=Math.max(0,strength-.9)*75;if(f.troops<35)score-=150;}
          if(fraction<.2)score-=65;
        }
        if(enemy)score+=12-Math.max(0,E.fleetActiveUnits(s,enemy)/E.fleetActiveUnits(s,f)-1)*70;
        // Stable random tie breaking avoids shared-path ping-pong and seat bias.
        score+=rng()*7;orders.push({fleet:f.id,target:route[1],goal:n.id,score});
      }
    }
    return orders.sort((a,b)=>b.score-a.score)[0];
  }
  try{
    while(s.winner===null&&s.round<=maxRounds){
      if(s.phase==='purchase'){turns++;purchase();}
      else if(s.phase==='battle')battle();
      else if(s.phase==='move'){const order=bestOrder();if(order&&order.score>-25)act('move',{fleet:order.fleet,target:order.target});else{metrics.idleOrders++;act('pass');}}
      else if(s.phase==='summary'){
        maxDry=Math.max(maxDry,s.round-lastBattle);
        metrics.cash.push({round:s.round,team:s.active,nova:s.teams[s.active].nova,income:E.netIncome(s,s.active)});
        if(s.active===1){const row={round:s.round,worlds:s.teams.map(t=>Object.values(s.worlds).filter(w=>w.owner===t.id).length),fleets:s.teams.map(t=>s.fleets.filter(f=>f.owner===t.id).length),cash:s.teams.map(t=>t.nova),classes:s.teams.map(t=>t.units.length-2)};metrics.snapshots.push(row);}
        if(s.teams.some(t=>!Object.values(s.worlds).some(w=>w.owner===t.id)))metrics.sweeping++;
        act('end-turn');
      }else throw Error('Unexpected phase '+s.phase);
    }
    E.validateCampaign(s);
  }catch(error){metrics.errors.push({message:error.message,round:s.round,phase:s.phase});if(process.env.GC_SIM_DEBUG)throw error;}
  return {index,engine:s.version,model,plans,skill,era:s.era,playerCount:s.playerCount,mapMode:s.settings.mapMode,worldCount:Object.keys(s.worlds).length,mapSeed:s.settings.mapSeed,winner:s.winner,complete:s.winner!==null,rounds:s.round,turns,firstBattle,firstUpgrade,firstNewClass,maxDry,metrics,trace:events,final:trace?s:undefined};
}
export function summarize(games){
  const complete=games.filter(g=>g.complete),mean=a=>a.length?Math.round(a.reduce((n,v)=>n+v,0)/a.length*10)/10:null;
  return {games:games.length,completed:complete.length,completionRate:complete.length/games.length,seat0Wins:games.filter(g=>g.winner===0).length,seat1Wins:games.filter(g=>g.winner===1).length,rounds:{median:median(complete.map(g=>g.rounds)),p90:quantile(complete.map(g=>g.rounds),.9)},battles:mean(games.map(g=>g.metrics.battleRounds.length)),firstBattle:median(games.map(g=>g.firstBattle).filter(v=>v!==null)),firstClass:median(games.flatMap(g=>g.firstNewClass).filter(v=>v!==null)),firstUpgrade:median(games.flatMap(g=>g.firstUpgrade).filter(v=>v!==null)),purchasesPerTeamTurn:mean(games.map(g=>g.metrics.turnPurchases.reduce((n,t)=>n+t.count,0)/g.turns)),optionalPurchaseTurnRate:mean(games.map(g=>g.metrics.turnPurchases.filter(t=>t.optional>0).length/g.turns*100)),purchaseGap:median(games.flatMap(g=>g.metrics.extraPurchaseGaps).filter(v=>v>0)),upgrades:mean(games.map(g=>g.metrics.upgrades.reduce((a,b)=>a+b,0))),classes:mean(games.map(g=>g.metrics.classes.reduce((a,b)=>a+b,0))),built:mean(games.map(g=>g.metrics.built.reduce((a,b)=>a+b,0))),dryTurns:mean(games.map(g=>g.metrics.idleOrders)),sweeping:mean(games.map(g=>g.metrics.sweeping)),errors:games.flatMap(g=>g.metrics.errors)};
}
async function main(){
  const args=Object.fromEntries(process.argv.slice(2).map(a=>{const [k,...v]=a.replace(/^--/,'').split('=');return[k,v.join('=')||true];})),engine=args.engine||'src/shared/engine-v11.js',E=await import(pathToFileURL(path.resolve(engine))),count=Number(args.games||120),games=[];
  const campaignSettings={...args.worlds?{mapMode:'random',mapCount:Number(args.worlds)}:{},...args.tickets?{tickets:Number(args.tickets)}:{},...args['space-points']?{spacePoints:Number(args['space-points'])}:{}};
  for(let i=0;i<count;i++){
    const pair=Math.floor(i/2),a=strategies[Math.floor(pair/5)%5],b=strategies[pair%5],plans=i%2?[b,a]:[a,b],model=models[Math.floor(pair/25)%3],skill=args.skill?(i%2?[1,Number(args.skill)]:[Number(args.skill),1]):[1,1];
    games.push(simulate(E,{index:i,strategies:plans,model,maxRounds:Number(args.rounds||90),trace:i<Number(args.traces||4),skill,goal:args.goal,campaignSettings}));
    if((i+1)%20===0)console.log(`Simulated ${i+1}/${count}`);
  }
  const initialOptions=settingsFor(0);Object.assign(initialOptions.settings,campaignSettings);const initial=E.createCampaign(initialOptions),parameters={tickets:initial.settings.tickets,spacePoints:initial.settings.spacePoints,worldCount:args.worlds?Number(args.worlds):null,goal:args.goal||initial.settings.victoryMode||'conquest',initialIncome:E.netIncome(initial,0),fleetLimit:E.maxFleets(initial),capitalGarrison:initial.worlds[initial.teams[0].home].garrison,classPrices:Object.fromEntries(ROLES.map(r=>[r.id,E.unitCost?E.unitCost(initial,r.id):r.cost]))};
  const report={created:new Date().toISOString(),disclaimer:'Offline campaign engine simulation. BF2 outcomes are modeled, never measured matches.',engine,parameters,summary:summarize(games),byModel:Object.fromEntries(models.map(m=>[m,summarize(games.filter(g=>g.model===m))])),byStrategy:Object.fromEntries(strategies.map(p=>[p,{appearances:games.reduce((n,g)=>n+g.plans.filter(x=>x===p).length,0),wins:games.filter(g=>g.winner!==null&&g.plans[g.winner]===p).length}])),games};
  const out=args.out||`.local/balance/simulation-v${initial.version}.json`;await fs.mkdir(path.dirname(out),{recursive:true});await fs.writeFile(out,JSON.stringify(report,null,2));console.log(JSON.stringify({...report.summary,byStrategy:report.byStrategy,out},null,2));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)await main();
