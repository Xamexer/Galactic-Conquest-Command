const VERSION=16;
import {ERAS,WORLDS,BONUSES,FACTIONS,STATIONS,missionFor,missionOptions,bonusApplies,unit,unitAvailable} from './catalog.js';
import {buildGalaxyLayout,buildLoopGalaxyLayout,buildAnnularGalaxyLayout,dynamicSpaceInfo,EXTRA_WORLDS} from './galaxy-layout.js';
import {getCampaignWorlds,getPlayableWorlds,getMapDefinition,battleLocation,spaceBattleOptions,matchingOrbitMissions} from './map-catalog.js';
import {FLEET_TYPES,fleetType,fleetCapacity,fleetActiveUnits,fleetUpkeep,maxFleets as legacyMaxFleets,battleDeployment} from './fleets.js';
import {validateCampaign as validateV15} from './engine-v15.js';
import {defenceSurvivors} from './combat-rules.js';
import {MIN_WORLD_COUNT,randomWorldSelection} from './campaign-size.js';
import {ECONOMY,CLASS_PRICES,MOD_CLASS_PRICE} from './balance.js';
import {prepareMission,commitMission,validateMissionDecks} from './mission-decks.js';
const maxFleets=s=>s.settings.legacyFleetLimit||3;
export {FLEET_TYPES,fleetType,fleetCapacity,fleetActiveUnits,fleetUpkeep,maxFleets,battleDeployment};

const copy=value=>structuredClone(value);
const fail=message=>{throw new Error(message);};
const uuid=id=>typeof id==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
const integer=(value,min,max)=>Number.isInteger(value)&&value>=min&&value<=max;
function event(s,text,type='info'){
  s.log.unshift({id:s.sequence++,round:s.round,text,type,at:new Date().toISOString()});
  s.log=s.log.slice(0,120);
}
export function garrisonCapacity(s,id,kind){
  const home=kind==='home'||s.teams.some(t=>t.home===id);
  return kind==='neutral'?0:Math.max(s.playerCount/2,Math.round(s.settings.tickets*(home?(s.settings.legacyCapitalReserve?2:1.5):.6)));
}
export function battleReward(s,b,winner,deployment=battleDeployment(s,b)){
  const enemy=deployment[1-winner],own=deployment[winner],enemyShip=s.fleets.find(f=>f.id===enemy.fleetId);
  const strength=b.kind==='space'?(enemy.tier||enemyShip?.tier||1)*60:enemy.tickets*.8;
  const base=b.kind==='space'?130:s.teams.some(t=>t.home===b.target)?200:80;
  const disadvantage=Math.max(0,Math.min(150,(enemy.tickets-own.tickets)*.5));
  return Math.round(Math.max(100,Math.min(700,base+strength+disadvantage))/10)*10;
}
export function getNode(s,id){return s.worlds[id]||s.stations?.[id]||s.spaces?.[id];}
export function nodeInfo(id){return WORLDS[id]||STATIONS[id]||dynamicSpaceInfo(id)||getMapDefinition(id);}
export function income(s,team){return [...Object.values(s.worlds),...Object.values(s.stations)].filter(n=>n.owner===team).reduce((total,n)=>total+n.income,0);}
export function unitCost(s,role,faction=s.teams[s.active].faction){const u=unit(faction,role);return CLASS_PRICES[role]??(u?.missions?MOD_CLASS_PRICE:u?.cost??0);}
export function netIncome(s,team){return Math.max(ECONOMY.minIncome,income(s,team)+ECONOMY.commandGrant-fleetUpkeep(s,team));}
export function readyFleets(s,team=s.active){return s.fleets.filter(f=>f.owner===team&&f.movedRound!==s.round);}
export function recoverySites(s,team=s.active){
  if(s.fleets.some(f=>f.owner===team))return [];
  const free=n=>n.owner===team&&!s.fleets.some(f=>f.location===n.id),home=s.worlds[s.teams[team].home];
  if(home&&free(home))return [home.id];
  const worlds=Object.values(s.worlds).filter(free);
  return (worlds.length?worlds:Object.values(s.stations).filter(free)).map(n=>n.id);
}
export function fleetCost(s,team,tier=2,site=null){
  const type=fleetType(tier);if(!type)fail('Unbekannte Schiffsstufe.');
  const rescue=recoverySites(s,team);
  return tier===1&&rescue.length&&(!site||rescue.includes(site))?0:type.cost;
}
export function conquestProgress(s,team){const nodes=[...Object.values(s.worlds),...Object.values(s.stations)];return {owned:nodes.filter(n=>n.owner===team).length,total:nodes.length};}
function settingsFor(options,era,playerCount){
  const input=options.settings||{};
  const settings={tickets:150,spacePoints:60,spaceSeconds:360,mergeBattles:true,bots:16,mapMode:'all',victoryMode:'conquest',mapLayout:'loop',mapSeed:crypto.getRandomValues(new Uint32Array(1))[0],...input};
  if(!['loop','scatter','legacy-v5'].includes(settings.mapLayout)||!integer(settings.mapSeed,0,4294967295))fail('Ungültige gespeicherte Sternenkarte.');
  if(input.expanded!==undefined&&input.mapMode===undefined&&!input.mapWorlds)settings.mapMode=input.expanded?'extended':'core';
  if(!integer(settings.tickets,50,500))fail('Verstärkungen: 50 bis 500.');
  if(!integer(settings.bots,playerCount/2,32))fail(`Gleichzeitige Einheiten: ${playerCount/2} bis 32.`);
  if(!integer(settings.spacePoints,50,500))fail('Raumpunkte: 50 bis 500.');
  if(typeof settings.mergeBattles!=='boolean')fail('Ungültiger Gefechtsmodus.');
  if(!integer(settings.spaceSeconds,60,900))fail('Raumgefecht: 60 bis 900 Sekunden.');
  if(!['random','all','core','extended','custom'].includes(settings.mapMode))fail('Unbekannte Galaxie-Auswahl.');
  if(settings.legacyFleetLimit!==undefined&&!integer(settings.legacyFleetLimit,3,5))fail('Ungültiges Flottenlimit.');if(settings.legacyCapitalReserve!==undefined&&typeof settings.legacyCapitalReserve!=='boolean')fail('Ungültige Basisreserve.');
  if(settings.victoryMode!=='conquest')fail('Das Kampagnenziel ist die Eroberung der gesamten Galaxis.');
  const pool=getCampaignWorlds(era).map(w=>w.id);
  let selected=settings.mapWorlds;
  if(settings.mapMode==='random'){
    const drawn=randomWorldSelection(era,settings.mapCount,settings.mapSeed);
    if(selected!==undefined&&(!Array.isArray(selected)||selected.join()!==drawn.join()))fail('Die gespeicherte Zufallsauswahl passt nicht zur Anzahl und zum Seed.');
    selected=drawn;
  }else if(settings.mapCount!==undefined)fail('Eine Anzahl gehört zur zufälligen Galaxie.');
  if(selected!==undefined){
    if(!Array.isArray(selected)||selected.length<(settings.layoutWorlds?7:settings.mapLayout==='legacy-v5'?8:MIN_WORLD_COUNT)||selected.length>26||new Set(selected).size!==selected.length||selected.some(id=>!pool.includes(id)))fail('Die Kartenauswahl enthält ungültige oder doppelte Schauplätze.');
    selected=[...selected];
  }else{
    if(settings.mapMode==='custom')fail('Wählt die Schauplätze der eigenen Galaxie.');
    selected=settings.mapMode==='all'?pool:[...ERAS[era].worlds,...settings.mapMode==='extended'?EXTRA_WORLDS:[]];
  }
  if(ERAS[era].homes.some(id=>!selected.includes(id)))fail('Beide Startbasen müssen auf der Karte liegen.');
  settings.mapWorlds=selected;
  if(settings.layoutWorlds){const ids=settings.layoutWorlds,legacyPool=getPlayableWorlds(era).map(w=>w.id),canonical=ids.map(id=>id==='jabba'?'tatooine':id);if(!Array.isArray(ids)||!ids.includes('jabba')||ids.length<8||ids.length>26||new Set(ids).size!==ids.length||ids.some(id=>!legacyPool.includes(id))||[...new Set(canonical)].sort().join()!==[...selected].sort().join())fail('Ungültige erhaltene Kartenpositionen.');}
  delete settings.expanded;
  return settings;
}
function orderWorlds(ids,homes){
  const rest=ids.filter(id=>!homes.includes(id)),ordered=[homes[0],...rest];
  ordered.splice(Math.floor(ids.length/2),0,homes[1]);return ordered;
}
function distances(routes,origin){
  const result=new Map([[origin,0]]),queue=[origin];
  while(queue.length){const at=queue.shift();for(const route of routes)if(route.includes(at)){const next=route.find(id=>id!==at);if(!result.has(next)){result.set(next,result.get(at)+1);queue.push(next);}}}
  return result;
}
function assignWorlds(s,ids){
  const first=distances(s.routes,s.teams[0].home),second=distances(s.routes,s.teams[1].home),half=Math.floor(ids.length/2);
  const ranked=ids.map((id,index)=>({id,index,advantage:first.get(id)-second.get(id)})).sort((a,b)=>a.advantage-b.advantage||a.index-b.index);
  ranked.forEach(({id},i)=>s.worlds[id].owner=i<half?0:i>=ranked.length-half?1:null);
}
export function createCampaign(options={}){
  const era=options.era||'clone';if(!ERAS[era])fail('Unbekannte Epoche.');
  const playerCount=Number(options.playerCount||2);if(![2,4].includes(playerCount))fail('Wählt zwei oder vier Spieler.');
  const settings=settingsFor(options,era,playerCount),e=ERAS[era],worldIds=orderWorlds(settings.mapWorlds,e.homes),geometryIds=orderWorlds(settings.layoutWorlds||settings.mapWorlds,e.homes),layout=settings.mapLayout==='legacy-v5'?buildAnnularGalaxyLayout(geometryIds):(settings.mapLayout==='loop'?buildLoopGalaxyLayout:buildGalaxyLayout)(geometryIds,{seed:settings.mapSeed,homes:e.homes});
  if(settings.layoutWorlds){const old=layout.worlds.jabba;if(layout.worlds.tatooine){const id=retiredSpaceId(layout.spaces);layout.spaces[id]={...dynamicSpaceInfo(id),...old,id,kind:'space',owner:null,income:0};layout.routes=layout.routes.map(r=>r.map(n=>n==='jabba'?id:n));}else{layout.worlds.tatooine=old;layout.routes=layout.routes.map(r=>r.map(n=>n==='jabba'?'tatooine':n));}delete layout.worlds.jabba;}
  const players=Array.from({length:playerCount},(_,i)=>({id:i,name:String(options.players?.[i]?.name||`Spieler ${i+1}`).trim().slice(0,24),team:i<playerCount/2?0:1,controller:options.players?.[i]?.controller??null}));
  const s={version:VERSION,revision:0,id:crypto.randomUUID(),sequence:1,era,playerCount,players,round:1,active:0,phase:'purchase',step:0,winner:null,settings,
    teams:e.factions.map((f,i)=>({id:i,faction:f,name:FACTIONS[f].short,nova:ECONOMY.startingNova,units:['soldier','pilot'],bonuses:[],fleetsBuilt:1,home:e.homes[i]})),
    worlds:{},stations:Object.fromEntries(Object.values(STATIONS).map(n=>[n.id,{...n,...layout.stationPositions[n.id],owner:null}])),spaces:layout.spaces,routes:layout.routes,
    fleets:[],battle:null,summary:null,results:[],log:[],roundMoved:[],idleTurns:0,turnHasMoved:false,missionDecks:{},turnNumber:0,victoryHold:null};
  for(const id of worldIds)s.worlds[id]={id,owner:null,...layout.worlds[id],income:e.homes.includes(id)?120:30,garrison:garrisonCapacity(s,id,e.homes.includes(id)?'home':'neutral')};
  for(const t of s.teams)s.worlds[t.home].owner=t.id;
  for(const team of s.teams)s.fleets.push({id:`fleet-${team.id}-1`,owner:team.id,location:team.home,name:team.id===0?'Aurek I':'Besh I',tier:2,troops:fleetCapacity(s,2),movedRound:0});
  event(s,`${worldIds.length} Schauplätze. Jede Seite beginnt nur mit ihrer Startbasis und einer Fregatte.`,'start');
  return s;
}
export function reachable(s,fleetId){
  const fleet=s.fleets.find(f=>f.id===fleetId);
  if(!fleet||fleet.owner!==s.active||fleet.movedRound===s.round||s.phase!=='move')return [];
  return s.routes.filter(r=>r.includes(fleet.location)).map(r=>r.find(id=>id!==fleet.location)).filter(id=>!s.fleets.some(f=>f.location===id&&f.owner===fleet.owner)).filter(id=>fleet.troops>0||!s.worlds[id]||s.worlds[id].owner===fleet.owner||s.fleets.some(f=>f.location===id&&f.owner!==fleet.owner));
}
export function attackChoices(s,fleetId,target){
  const fleet=s.fleets.find(f=>f.id===fleetId),world=s.worlds[target],enemy=s.fleets.find(f=>f.location===target&&f.owner!==fleet?.owner);
  if(!fleet)return [];
  if(world&&world.owner!==null&&world.owner!==fleet.owner&&(enemy||world.garrison>0))return s.settings.mergeBattles===false?[{kind:'space',label:'Raumangriff'}]:[{kind:'ground',label:'Bodeninvasion'},{kind:'space',label:'Raumgefecht'}];
  if(enemy)return [{kind:'space',label:'Raumgefecht'}];
  return world&&world.owner!==fleet.owner&&world.garrison>0?[{kind:'ground',label:'Bodeninvasion'}]:[];
}
const battleOptions=(s,target,kind)=>kind==='space'?spaceBattleOptions(s.era,target):missionOptions(s.era,target,kind);
export function resetBattlePlan(input){
  const s=copy(input),b=s.battle;if(!b)fail('Es gibt kein abgebrochenes Gefecht.');
  b.started=false;b.status='briefing';b.ready={0:false,1:false};
  if(b.legacySpaceMission){b.mission=prepareMission(s,b.target,b.kind);b.locationName=battleLocation(s.era,b.target,b.mission,b.kind).name;delete b.legacySpaceMission;}
  s.revision++;return s;
}
function summarize(s,text){s.phase='summary';s.step=5;s.summary={text,team:s.active,at:new Date().toISOString()};}
function afterOrders(s,text){
  if(readyFleets(s).length){s.phase='move';s.step=3;s.summary=null;}
  else summarize(s,text);
}
function finishTurn(s){
  s.turnNumber++;s.roundMoved.push(s.active);s.active=1-s.active;s.phase='purchase';s.step=0;s.summary=null;s.turnHasMoved=false;
  if(s.roundMoved.length===2){
    s.round++;s.roundMoved=[];
    for(const w of Object.values(s.worlds))if(w.owner!==null)w.garrison=Math.min(garrisonCapacity(s,w.id),w.garrison+(s.teams.some(t=>t.home===w.id)?10:5));
    for(const t of s.teams){const gross=income(s,t.id),upkeep=fleetUpkeep(s,t.id),amount=netIncome(s,t.id);t.nova+=amount;event(s,`${t.name}: +${amount} Nova (${gross} Welten, ${ECONOMY.commandGrant} Kommando, ${upkeep} Unterhalt).`,'income');}
  }
  checkVictory(s);
}
function checkVictory(s){
  for(const team of [0,1]){const p=conquestProgress(s,team);if(p.owned===p.total){s.winner=team;s.phase='complete';s.step=5;s.summary=null;event(s,`${s.teams[team].name} kontrolliert alle Welten und Stationen.`,'victory');return true;}}
  return false;
}
function newBattle(s,kind,fleet,target,defenderFleet=null){
  const defender=defenderFleet?.owner??getNode(s,target).owner??1-fleet.owner,mission=prepareMission(s,target,kind);
  if(!mission)fail('Für diesen Schauplatz gibt es keine passende Mission.');
  return {id:crypto.randomUUID(),kind,target,origin:fleet.location,attacker:fleet.owner,defender,attackerFleet:fleet.id,defenderFleet:defenderFleet?.id??null,mission,locationName:battleLocation(s.era,target,mission,kind).name,status:'briefing',
    bonuses:{0:null,1:null},rosters:Object.fromEntries(s.teams.map(t=>[t.id,t.units.filter(id=>unitAvailable(t.faction,id,kind,mission)).slice(0,kind==='space'?2:4)])),ready:{0:false,1:false},started:false};
}
function ownedFleet(s,id){const f=s.fleets.find(f=>f.id===id&&f.owner===s.active);if(!f)fail('Wählt eine eigene Flotte.');return f;}
function supplyFleet(s,id){
  if(s.phase!=='purchase')fail('Nachschub und Umbau nur vor dem Flottenzug.');
  const f=ownedFleet(s,id),location=s.worlds[f.location]||s.stations[f.location];
  if(!location||location.owner!==s.active)fail('Nachschub und Umbau benötigen eine eigene Welt oder Station.');
  return f;
}
function rosterValid(s,b,team,roster){
  const mandatory=b.kind==='space'?'pilot':'soldier';
  return Array.isArray(roster)&&roster.length<=(b.kind==='space'?2:4)&&roster.includes(mandatory)&&new Set(roster).size===roster.length&&roster.every(id=>s.teams[team].units.includes(id)&&unitAvailable(s.teams[team].faction,id,b.kind,b.mission));
}
export function applyAction(input,action){
  if(!input)fail('Bitte zuerst eine Kampagne anlegen.');
  if(!action||typeof action.type!=='string')fail('Aktion fehlt.');
  if(action.revision!==input.revision)fail('Der Spielstand wurde inzwischen geändert. Bitte erneut versuchen.');
  const s=copy(input),team=s.teams[s.active];if(s.winner!==null)fail('Diese Kampagne ist beendet.');
  switch(action.type){
    case 'buy-unit':{
      if(s.phase!=='purchase')fail('Einheiten nur vor dem Flottenzug kaufen.');
      const u=unit(team.faction,action.role);if(!u||team.units.includes(u.id))fail('Diese Einheit ist nicht verfügbar oder bereits freigeschaltet.');
      const cost=unitCost(s,u.id);if(team.nova<cost)fail('Nicht genügend Nova.');team.nova-=cost;team.units.push(u.id);event(s,`${team.name} schaltet ${u.name} frei.`,'purchase');break;
    }
    case 'buy-bonus':{
      if(s.phase!=='purchase')fail('Boni nur vor dem Flottenzug kaufen.');
      const bonus=BONUSES.find(b=>b.id===action.bonus&&b.enabled);if(!bonus)fail('Dieser Bonus ist nicht verfügbar.');
      if(team.bonuses.length>=3)fail('Alle drei Bonusplätze sind belegt.');if(team.nova<bonus.cost)fail('Nicht genügend Nova.');
      team.nova-=bonus.cost;team.bonuses.push(bonus.id);event(s,`${team.name} kauft ${bonus.name}.`,'purchase');break;
    }
    case 'build-fleet':{
      if(s.phase!=='purchase')fail('Schiffe nur vor dem Flottenzug bauen.');
      const world=s.worlds[action.world]||s.stations[action.world],tier=action.tier??2,type=fleetType(tier);
      if(!type)fail('Unbekannte Schiffsstufe.');if(!world||world.owner!==s.active||s.fleets.some(f=>f.location===world.id))fail('Wählt eine freie eigene Welt.');
      if(s.fleets.filter(f=>f.owner===s.active).length>=maxFleets(s))fail('Alle Flottenplätze sind belegt.');
      const cost=fleetCost(s,s.active,tier,world.id);if(s.stations[world.id]&&(tier!==1||cost!==0))fail('Stationen können nur eine kostenlose Ersatzkorvette bereitstellen.');if(team.nova<cost)fail('Nicht genügend Nova.');team.nova-=cost;
      let id;do{id=`fleet-${s.active}-${++team.fleetsBuilt}`;}while(s.fleets.some(f=>f.id===id));
      s.fleets.push({id,owner:s.active,location:world.id,name:`${s.active===0?'Aurek':'Besh'} ${team.fleetsBuilt}`,tier,troops:fleetCapacity(s,tier),movedRound:s.round,builtRound:s.round});
      event(s,`${cost===0?'Kostenlose Ersatzkorvette':type.name} bei ${nodeInfo(world.id).name} gebaut. Nächste Runde einsatzbereit.`,'purchase');break;
    }
    case 'replenish-fleet':{
      const f=supplyFleet(s,action.fleet),amount=Math.min(fleetCapacity(s,f.tier)-f.troops,Math.floor(team.nova/ECONOMY.refillPrice));
      if(amount<=0)fail(f.troops>=fleetCapacity(s,f.tier)?'Die Reserve ist bereits voll.':'Nicht genügend Nova.');
      team.nova-=amount*ECONOMY.refillPrice;f.troops+=amount;event(s,`${f.name}: +${amount} Verstärkungen für ${amount*2} Nova.`,'purchase');break;
    }
    case 'replenish-garrison':{
      const w=s.worlds[action.world];if(s.phase!=='purchase'||!w||w.owner!==s.active)fail('Nachschub nur vor dem Zug an eigener Welt.');const amount=Math.min(50,garrisonCapacity(s,w.id)-w.garrison,Math.floor(team.nova/2));if(amount<=0)fail('Garnison voll oder nicht genügend Nova.');w.garrison+=amount;team.nova-=amount*2;event(s,`${nodeInfo(w.id).name}: +${amount} Garnison.`,'purchase');break;
    }
    case 'upgrade-fleet':{
      const f=supplyFleet(s,action.fleet),next=fleetType(f.tier+1);if(!next)fail('Dieses Schiff hat bereits die höchste Stufe.');
      const cost=next.cost-fleetType(f.tier).cost;if(team.nova<cost)fail('Nicht genügend Nova.');
      const before=fleetCapacity(s,f.tier);team.nova-=cost;f.tier++;f.troops=Math.min(fleetCapacity(s,f.tier),f.troops+fleetCapacity(s,f.tier)-before);
      event(s,`${f.name} wird zur ${next.name}.`,'purchase');break;
    }
    case 'visit-section':{
      if(s.battle||!['purchase','move','summary'].includes(s.phase))fail('Zuerst das offene Gefecht abschließen.');
      if(!['purchase','move','summary'].includes(action.section))fail('Unbekannter Rundenabschnitt.');
      s.phase=action.section;
      if(s.phase==='purchase'){if(!integer(action.step??0,0,2))fail('Unbekannter Vorbereitungsbereich.');s.step=action.step??0;s.summary=null;}
      else if(s.phase==='move'){s.step=3;s.summary=null;}
      else{s.step=5;s.summary={text:'Befehle prüfen oder das Kommando übergeben.'};}
      break;
    }
    case 'advance-step':if(s.phase!=='purchase')fail('Dieser Abschnitt ist abgeschlossen.');if(s.step<2)s.step++;else{s.step=3;s.phase='move';}break;
    case 'previous-step':if(!['purchase','move','summary'].includes(s.phase)||s.battle)fail('Zuerst das offene Gefecht abschließen.');s.step=Math.max(0,s.step-1);s.phase='purchase';break;
    case 'finish-purchase':if(s.phase!=='purchase')fail('Falsche Phase.');s.phase='move';s.step=3;break;
    case 'move':{
      if(s.phase!=='move')fail('Zuerst die Kaufphase abschließen.');
      const f=ownedFleet(s,action.fleet);if(!reachable(s,f.id).includes(action.target))fail('Dieses Schiff kann dieses Ziel jetzt nicht erreichen.');
      const target=getNode(s,action.target),enemy=s.fleets.find(o=>o.location===action.target&&o.owner!==s.active);
      const combined=!!enemy&&!!s.worlds[action.target]&&target.owner===enemy.owner;
      const choices=attackChoices(s,f.id,action.target),chosen=action.battleKind??choices[0]?.kind;
      if(action.battleKind!==undefined&&!choices.some(c=>c.kind===action.battleKind))fail('Diese Gefechtsart ist an diesem Ort nicht verfügbar.');
      const undefendedShip=combined&&target.garrison+Math.floor(enemy.troops/2)===0;
      if((!enemy||undefendedShip)&&s.worlds[action.target]&&target.owner!==s.active&&(target.owner===null||target.garrison===0)){
        if(f.troops===0)fail('Für eine Besatzung fehlen Truppen.');
        const occupiers=Math.min(20,Math.max(0,f.troops-s.playerCount/2));
        f.location=target.id;f.movedRound=s.round;f.troops-=occupiers;target.owner=s.active;target.garrison=occupiers;s.turnHasMoved=true;
        if(undefendedShip){s.fleets=s.fleets.filter(ship=>ship.id!==enemy.id);event(s,`${enemy.name} ohne Verteidigung aufgegeben.`,'battle');}
        event(s,`${nodeInfo(target.id).name} ohne Garnison besetzt.`,'capture');
        if(!checkVictory(s))afterOrders(s,'Die unverteidigte Welt wurde besetzt.');break;
      }
      if(enemy||s.worlds[action.target]&&target.owner!==s.active){
        if(!enemy&&f.troops===0)fail('Dieses Schiff benötigt vor einer Bodeninvasion Nachschub.');
        if(combined&&f.troops===0)fail('Dieses Schiff benötigt vor einer Bodeninvasion Nachschub.');
        s.battle=newBattle(s,chosen,f,action.target,enemy);
        if(combined&&s.settings.mergeBattles!==false)s.battle.combinedDefence=true;
        if(s.worlds[action.target]?.owner===s.battle.defender)s.battle.planetAssault=true;
        s.phase='battle';s.step=4;event(s,`${f.name} greift ${nodeInfo(action.target).name} an.`,'battle');
      }else{
        f.location=action.target;f.movedRound=s.round;s.turnHasMoved=true;
        if(s.stations[action.target])s.stations[action.target].owner=s.active;s.idleTurns=0;
        const text=`${f.name} springt nach ${nodeInfo(f.location).name}.`;event(s,text,'move');if(!checkVictory(s))afterOrders(s,text);
      }break;
    }
    case 'pass':if(s.phase!=='move')fail('Zuerst die Kaufphase abschließen.');for(const f of readyFleets(s))f.movedRound=s.round;s.turnHasMoved=true;s.idleTurns++;event(s,`${team.name} beendet die Flottenbefehle.`);summarize(s,`${team.name} sichert seine Stellungen.`);break;
    case 'end-turn':if(s.phase!=='summary')fail('Zuerst den Abschluss öffnen.');for(const f of readyFleets(s))f.movedRound=s.round;finishTurn(s);break;
    case 'battle-map':{
      fail('Der Schauplatz folgt der gespeicherten Zufallsreihenfolge.');
      const b=s.battle;if(!b||b.started||b.ready[0]||b.ready[1])fail('Das Einsatzgebiet ist bereits bestätigt.');
      if(!missionOptions(s.era,b.target,b.kind).some(m=>m.mission===action.mission))fail('Dieses Einsatzgebiet passt nicht zur Schlacht.');
      b.mission=action.mission;for(const t of s.teams)b.rosters[t.id]=b.rosters[t.id].filter(id=>unitAvailable(t.faction,id,b.kind,b.mission));break;
    }
    case 'battle-config':{
      const b=s.battle;if(!b||b.started)fail('Schlachtkonfiguration ist gesperrt.');if(![0,1].includes(action.team))fail('Ungültiges Team.');
      const bonus=action.bonus||null;
      if(bonus&&(!s.teams[action.team].bonuses.includes(bonus)||!BONUSES.some(v=>v.id===bonus&&v.enabled&&bonusApplies(v,b.kind))))fail('Bonus passt nicht zu dieser Schlacht.');
      if(action.roster!==undefined){if(!rosterValid(s,b,action.team,action.roster))fail('Ungültige Einsatzklassen.');b.rosters[action.team]=[...action.roster];}
      b.bonuses[action.team]=bonus;b.ready[action.team]=Boolean(action.ready);break;
    }
    case 'cancel-battle':if(!s.battle||s.battle.started||s.battle.committed)fail('Eine gestartete Invasion kann nicht zurückgenommen werden.');s.battle=null;s.phase='move';s.step=3;break;
    default:fail('Unbekannte Aktion.');
  }
  s.revision++;return s;
}
export function resolveBattle(input,result){
  const s=copy(input),b=s.battle;if(!b||s.phase!=='battle')fail('Es gibt keine offene Schlacht.');
  if(result.battleId!==b.id||s.results.some(r=>r.battleId===b.id))fail('Das Ergebnis gehört nicht zu einer offenen Schlacht.');
  if(![b.attacker,b.defender].includes(result.winner))fail('Ungültiges Gewinner-Team.');
  if(!['game','manual'].includes(result.source))fail('Ergebnisquelle fehlt.');
  for(const key of ['tickets0','tickets1','kills0','kills1'])if(result[key]!=null&&!integer(result[key],0,100000))fail('Ungültige Matchstatistik.');
  const winner=result.winner,loser=1-winner,attacker=s.fleets.find(f=>f.id===b.attackerFleet),winnerId=winner===b.attacker?b.attackerFleet:b.defenderFleet,winnerFleet=s.fleets.find(f=>f.id===winnerId),loserId=loser===b.attacker?b.attackerFleet:b.defenderFleet;
  if(b.kind==='ground'&&result['tickets'+winner]==null)fail('Für die fortgesetzte Reserve fehlen die Restverstärkungen des Siegers.');
  const deployment=battleDeployment(s,b);
  for(const t of [0,1]){const bonus=b.bonuses[t];if(bonus){const index=s.teams[t].bonuses.indexOf(bonus);if(index>=0)s.teams[t].bonuses.splice(index,1);}}
  if(attacker)attacker.movedRound=s.round;s.turnHasMoved=true;
  if(b.kind==='ground'&&b.combinedDefence&&winner===b.defender){const ship=s.fleets.find(f=>f.id===b.defenderFleet),remaining=defenceSurvivors(s.worlds[b.target].garrison,ship.troops,result['tickets'+winner]);ship.troops=remaining.shipTroops;s.worlds[b.target].garrison=remaining.garrison;}
  else if(b.kind==='ground'&&winnerFleet)winnerFleet.troops=Math.min(fleetCapacity(s,winnerFleet.tier),result['tickets'+winner]);
  if(b.kind==='ground'&&loser===b.attacker&&attacker){attacker.troops=0;const fallback=[b.retreatOrigin,b.origin,...s.routes.filter(r=>r.includes(b.target)).map(r=>r.find(id=>id!==b.target))].find(id=>id&&id!==b.target&&getNode(s,id)&&!s.fleets.some(f=>f.id!==attacker.id&&f.location===id));if(fallback)attacker.location=fallback;event(s,`${attacker.name} zieht sich ohne Bodentruppen zurück.`,'retreat');}else s.fleets=s.fleets.filter(f=>f.id!==loserId);
  const reward=battleReward(s,b,winner,deployment),lossReward=50;
  const novaBefore=s.teams.map(t=>t.nova);commitMission(s,b);
  s.teams[winner].nova+=reward;s.teams[loser].nova+=lossReward;
  s.results.push({...result,kind:b.kind,target:b.target,mission:b.mission,locationName:b.locationName||battleLocation(s.era,b.target,b.mission,b.kind).name,attacker:b.attacker,attackerFleet:b.attackerFleet,defenderFleet:b.defenderFleet,reward,lossReward,novaBefore,novaAfter:s.teams.map(t=>t.nova),retreat:b.kind==='ground'&&loser===b.attacker&&attacker?{fleetId:attacker.id,name:attacker.name,to:attacker.location}:null,at:new Date().toISOString(),deployment});
  const text=`${s.teams[winner].name} gewinnt bei ${nodeInfo(b.target).name}.`;
  event(s,`${text} +${reward} Nova.`,'battle');
  if(winner===b.attacker&&attacker)attacker.location=b.target;
  if(b.kind==='ground'&&winner===b.defender&&!winnerFleet)s.worlds[b.target].garrison=Math.min(garrisonCapacity(s,b.target),result['tickets'+winner]);
  if(b.kind==='ground'&&(winner===b.attacker||s.worlds[b.target].owner===null)){const world=s.worlds[b.target],occupiers=winnerFleet?Math.min(20,Math.max(0,winnerFleet.troops-s.playerCount/2)):Math.min(garrisonCapacity(s,b.target),result['tickets'+winner]);world.owner=winner;world.garrison=occupiers;if(winnerFleet)winnerFleet.troops-=occupiers;event(s,`${nodeInfo(b.target).name} gehört jetzt ${s.teams[winner].name}.`,'capture');}
  if(s.stations[b.target]&&winner===b.attacker)s.stations[b.target].owner=winner;
  const separateLanding=b.kind==='space'&&s.settings.mergeBattles===false&&winner===b.attacker&&s.worlds[b.target]?.owner!==winner&&s.worlds[b.target]?.garrison>0&&attacker;
  if(b.kind==='space'&&winner===b.attacker&&s.worlds[b.target]&&s.worlds[b.target].owner!==winner&&attacker&&!separateLanding){
    const w=s.worlds[b.target],occupiers=Math.min(20,Math.max(0,attacker.troops-s.playerCount/2));
    w.owner=winner;w.garrison=occupiers;attacker.troops-=occupiers;s.results.at(-1).captured=true;
    event(s,`${nodeInfo(w.id).name} nach dem Raumgefecht eingenommen.`,'capture');
  }
  if(separateLanding){s.battle=newBattle(s,'ground',attacker,b.target);s.battle.planetAssault=true;s.battle.committed=true;s.battle.retreatOrigin=b.origin;s.phase='battle';s.step=4;event(s,'Raumangriff gewonnen. Die Bodeninvasion folgt.','battle');}
  else{s.battle=null;if(!checkVictory(s))afterOrders(s,text);}
  s.revision++;return s;
}

export function upgradeCampaign(input){
  if(![3,4,5,6,7,8,9,10,11,12,13,14,15].includes(input?.version))return input;
  const old=validateV15(input),s={...old,version:VERSION,settings:{...old.settings,mergeBattles:true},missionDecks:{...old.missionDecks}};
  if(s.battle){s.battle={...s.battle};delete s.battle.orbitFirst;if(s.worlds[s.battle.target]?.owner===s.battle.defender)s.battle.planetAssault=true;}
  if(s.battle&&!s.battle.started&&s.battle.planetAssault&&s.battle.defenderFleet)s.battle.combinedDefence=true;
  s.revision++;event(s,'Kämpfe zusammengefasst: ein Gefecht mit verstärkter Verteidigung. Für neue Feldzüge im Startmenü umschaltbar.','system');return s;
}
function retiredSpaceId(spaces){for(let i=0;i<26;i++){const id='space-'+String.fromCharCode(97+i);if(!spaces[id])return id;}fail('Kein freier Raumknoten.');}
export function validateCampaign(input){
  const s=upgradeCampaign(input);
  if(!s||s.version!==VERSION||!uuid(s.id)||!ERAS[s.era]||![2,4].includes(s.playerCount)||!integer(s.revision,0,1e9)||!integer(s.round,1,1e8)||![0,1].includes(s.active)||!['purchase','move','battle','summary','complete'].includes(s.phase)||!integer(s.step,0,5))fail('Ungültiger Kampagnen-Spielstand.');
  if(!s.settings||typeof s.settings!=='object'||Array.isArray(s.settings))fail('Einsatzregeln fehlen.');
  const base=createCampaign({era:s.era,playerCount:s.playerCount,settings:s.settings});
  if(!Array.isArray(s.teams)||s.teams.length!==2||!Array.isArray(s.players)||s.players.length!==s.playerCount||!s.worlds||!s.stations||!s.spaces||!Array.isArray(s.fleets)||!Array.isArray(s.results)||!Array.isArray(s.log)||!Array.isArray(s.roundMoved))fail('Unvollständiger Spielstand.');
  if(JSON.stringify(s.routes)!==JSON.stringify(base.routes)||Object.keys(s.worlds).sort().join()!==Object.keys(base.worlds).sort().join()||Object.keys(s.stations).sort().join()!==Object.keys(base.stations).sort().join()||Object.keys(s.spaces).sort().join()!==Object.keys(base.spaces).sort().join())fail('Die Galaxiekarte passt nicht zum Regelwerk.');
  if(s.players.some((p,i)=>p.id!==i||p.team!==(i<s.playerCount/2?0:1)||typeof p.name!=='string'||!p.name.trim()||p.name.length>24))fail('Ungültige Spielerzuordnung.');
  for(let i=0;i<2;i++){
    const t=s.teams[i];if(t.id!==i||t.faction!==base.teams[i].faction||t.home!==base.teams[i].home||typeof t.name!=='string'||t.name.length>80||!integer(t.nova,0,1e8)||!integer(t.fleetsBuilt,1,1e8)||!Array.isArray(t.units)||!t.units.includes('soldier')||!t.units.includes('pilot')||t.units.some(id=>!unit(t.faction,id))||new Set(t.units).size!==t.units.length||!Array.isArray(t.bonuses)||t.bonuses.length>3||t.bonuses.some(id=>!BONUSES.some(b=>b.id===id&&b.enabled)))fail('Ungültige Teamdaten.');
  }
  for(const [id,w] of Object.entries(s.worlds)){
    const expected=base.worlds[id];if(w.id!==id||![0,1,null].includes(w.owner)||w.owner===null&&(w.garrison!==0||s.teams.some(t=>t.home===id))||w.x!==expected.x||w.y!==expected.y||w.income!==expected.income||!integer(w.garrison,0,garrisonCapacity(s,id)))fail('Ungültige Welt.');
  }
  for(const [id,n] of Object.entries(s.stations)){const expected=base.stations[id];if(n.id!==id||![0,1,null].includes(n.owner)||n.x!==expected.x||n.y!==expected.y||n.income!==20)fail('Ungültige Station.');}
  for(const [id,n] of Object.entries(s.spaces)){const expected=base.spaces[id];if(n.id!==id||n.kind!=='space'||n.owner!==null||n.income!==0||n.x!==expected.x||n.y!==expected.y)fail('Ungültiger freier Raumknoten.');}
  const fleetIds=new Set(),occupied=new Set();
  for(const f of s.fleets){
    const position=f.location;
    if(typeof f.id!=='string'||!/^[-a-zA-Z0-9_]{1,80}$/.test(f.id)||fleetIds.has(f.id)||![0,1].includes(f.owner)||!getNode(s,f.location)||occupied.has(position)||typeof f.name!=='string'||f.name.length>80||!fleetType(f.tier)||!integer(f.troops,0,fleetCapacity(s,f.tier))||!integer(f.movedRound,0,s.round))fail('Ungültige Flotte oder Reserve.');
    fleetIds.add(f.id);occupied.add(position);
  }
  for(const t of [0,1])if(s.fleets.filter(f=>f.owner===t).length>maxFleets(s))fail('Zu viele Flotten.');
  if(typeof s.turnHasMoved!=='boolean'||!integer(s.idleTurns,0,1e9)||!integer(s.sequence,1,1e9)||s.log.length>120||s.log.some(l=>!integer(l.id,1,s.sequence-1)||!integer(l.round,1,s.round)||typeof l.text!=='string'||l.text.length>3000)||new Set(s.log.map(l=>l.id)).size!==s.log.length)fail('Ungültiger Kampagnenverlauf.');
  if(s.roundMoved.length>1||s.roundMoved.some(t=>![0,1].includes(t)||t===s.active))fail('Ungültiger Rundenabschluss.');
  if(s.phase==='purchase'&&s.step>2||s.phase==='move'&&s.step!==3||s.phase==='battle'&&s.step!==4||['summary','complete'].includes(s.phase)&&s.step!==5)fail('Ungültiger Rundenabschnitt.');
  if(s.phase==='battle'?!s.battle:Boolean(s.battle))fail('Ungültige Schlachtphase.');
  if(s.battle){
    const b=s.battle,attacker=s.fleets.find(f=>f.id===b.attackerFleet),defender=s.fleets.find(f=>f.id===b.defenderFleet);
    if(!uuid(b.id)||!['ground','space'].includes(b.kind)||!getNode(s,b.target)||!getNode(s,b.origin)||b.kind==='ground'&&!s.worlds[b.target]||b.attacker!==s.active||b.defender!==1-b.attacker||!attacker||attacker.owner!==b.attacker||b.kind==='space'&&!defender&&!(b.planetAssault&&s.worlds[b.target]?.owner===b.defender)||b.defenderFleet&&(!defender||defender.owner!==b.defender||defender.location!==b.target)||!(b.legacySpaceMission?missionOptions(s.era,b.target,b.kind):battleOptions(s,b.target,b.kind)).some(m=>m.mission===b.mission)||!b.ready||!b.bonuses||!b.rosters||typeof b.started!=='boolean')fail('Ungültige Schlachtdaten.');
    if(b.planetAssault!==undefined&&(b.planetAssault!==true||s.worlds[b.target]?.owner!==b.defender))fail('Ungültiger Planetenangriff.');
    if(b.combinedDefence!==undefined&&(b.combinedDefence!==true||!['ground','space'].includes(b.kind)||!defender||s.worlds[b.target].owner!==b.defender))fail('Ungültige gemeinsame Planetenverteidigung.');
    if(b.committed){
      const result=s.results.at(-1);
      if(b.kind!=='ground'||attacker.location!==b.target||b.origin!==b.target||attacker.movedRound!==s.round||!s.turnHasMoved||result?.kind!=='space'||result.target!==b.target||result.winner!==b.attacker)fail('Ungültige fortgesetzte Invasion.');
    }else if(attacker.location!==b.origin||attacker.movedRound===s.round||!s.routes.some(r=>r.includes(b.origin)&&r.includes(b.target)))fail('Die Schlacht umgeht die Flottenroute.');
    if(b.retreatOrigin!==undefined&&(!b.committed||b.kind!=='ground'||!s.routes.some(r=>r.includes(b.target)&&r.includes(b.retreatOrigin))))fail('Ungültige Rückzugsroute.');
    for(const t of [0,1])if(typeof b.ready[t]!=='boolean'||!rosterValid(s,b,t,b.rosters[t])||b.bonuses[t]&&(!s.teams[t].bonuses.includes(b.bonuses[t])||!BONUSES.some(v=>v.id===b.bonuses[t]&&bonusApplies(v,b.kind))))fail('Ungültiger Schlachtplan.');
  }
  if(!integer(s.turnNumber,0,1e9)||s.turnNumber!==(s.round-1)*2+s.roundMoved.length)fail('Ungültiger Zugzähler.');
  if(s.victoryHold!==null)fail('Ein Basen-Haltecounter gehört nicht mehr zum Regelwerk.');
  if(s.phase==='complete'){
    const p=conquestProgress(s,s.winner);if(![0,1].includes(s.winner)||p.owned!==p.total)fail('Ungültiger Kampagnensieg.');
  }else if(s.winner!==null)fail('Ungültiger Kampagnensieg.');
  for(const r of s.results){if(!r||!uuid(r.battleId)||![0,1].includes(r.winner)||!getNode(s,r.target)||!['space','ground'].includes(r.kind)||!['game','manual'].includes(r.source))fail('Ungültige Ergebnis-Chronik.');for(const key of ['tickets0','tickets1','kills0','kills1'])if(r[key]!=null&&!integer(r[key],0,100000))fail('Ungültige historische Matchstatistik.');}
  if(new Set(s.results.map(r=>r.battleId)).size!==s.results.length)fail('Doppelte Schlachtergebnisse.');
  validateMissionDecks(s);
  return copy(s);
}
