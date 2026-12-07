const VERSION=4;
import {ERAS,WORLDS,POSITIONS,EDGES,ROLES,BONUSES,FACTIONS,STATIONS,missionFor,missionOptions,bonusApplies,unit,unitAvailable} from './catalog.js';
import {galaxyLayout,SPACE_NODES,EXTRA_WORLDS} from './galaxy-layout.js';
const clone = value => structuredClone(value);
const fail = message => {throw new Error(message);};
function event(s,text,type='info'){s.log.unshift({id:s.sequence++,round:s.round,text,type,at:new Date().toISOString()});s.log=s.log.slice(0,120);}
export function createCampaign(options={}) {
  const era=options.era||'clone'; if(!ERAS[era]) fail('Unbekannte Epoche.');
  const count=Number(options.playerCount||2); if(![2,4].includes(count)) fail('Wählt zwei oder vier Spieler.');
  const e=ERAS[era];
  const players=Array.from({length:count},(_,i)=>({id:i,name:String(options.players?.[i]?.name||`Spieler ${i+1}`).trim().slice(0,24),team:i<count/2?0:1,controller:options.players?.[i]?.controller??null}));
  const s={version:VERSION,revision:0,id:crypto.randomUUID(),sequence:1,era,playerCount:count,players,round:1,active:0,phase:'purchase',step:0,winner:null,settings:{tickets:150,spacePoints:180,bots:16,expanded:false,...options.settings},teams:e.factions.map((f,i)=>({id:i,faction:f,name:FACTIONS[f].short,nova:1000,units:['soldier','pilot'],bonuses:[],fleetsBuilt:1,home:e.homes[i]})),worlds:{},stations:Object.fromEntries(Object.values(STATIONS).map(n=>[n.id,{...n,owner:null}])),fleets:[],battle:null,summary:null,results:[],log:[],roundMoved:[],idleTurns:0};
  if(typeof s.settings.expanded!=='boolean')fail('Ungültige Sektor-Auswahl.');
  if(!Number.isInteger(s.settings.tickets)||s.settings.tickets<50||s.settings.tickets>500)fail('Verstärkungen: 50 bis 500.');
  if(!Number.isInteger(s.settings.bots)||s.settings.bots<count/2||s.settings.bots>32)fail(`Einheiten pro Team: ${count/2} bis 32 (inklusive Spieler).`);
  if(!Number.isInteger(s.settings.spacePoints)||s.settings.spacePoints<50||s.settings.spacePoints>500)fail('Raumpunkte: 50 bis 500.');
  const layout=galaxyLayout(e.worlds,s.settings.expanded);
  e.worlds.forEach((id,i)=>{s.worlds[id]={id,owner:i<6?0:1,...layout.worlds[id],income:e.homes.includes(id)?60:i===1||i===7?40:30};});
  if(s.settings.expanded)EXTRA_WORLDS.forEach((id,i)=>s.worlds[id]={id,owner:i%2,...layout.worlds[id],income:30});
  for(const n of Object.values(s.stations))Object.assign(n,layout.stationPositions[n.id]);
  s.spaces=layout.spaces;s.routes=layout.routes;
  for(let t=0;t<2;t++)s.fleets.push({id:`fleet-${t}-1`,owner:t,location:s.teams[t].home,name:t===0?'Aurek I':'Besh I'});
  event(s,`Die Kampagne beginnt. Beide Teams verfügen über ${s.settings.expanded?'sieben':'sechs'} Welten und eine Flotte. Zehn freie Raumknoten verbinden die Systeme.`,'start'); return s;
}
export function getNode(s,id){return s.worlds[id]||s.stations?.[id]||s.spaces?.[id];}
export function nodeInfo(id){return WORLDS[id]||STATIONS[id]||SPACE_NODES[id];}
export function income(s,team){return [...Object.values(s.worlds),...Object.values(s.stations||{})].filter(w=>w.owner===team).reduce((n,w)=>n+w.income,0);}
export function fleetCost(s,team){const live=s.fleets.filter(f=>f.owner===team).length;return live===0?0:live===1?1000:live===2?2000:3000;}
export function reachable(s,fleetId){const f=s.fleets.find(f=>f.id===fleetId);if(!f||f.owner!==s.active||s.phase!=='move')return [];return s.routes.filter(r=>r.includes(f.location)).map(r=>r.find(id=>id!==f.location)).filter(id=>!s.fleets.some(o=>o.location===id&&o.owner===f.owner));}
function finishTurn(s){
  s.roundMoved.push(s.active);s.active=1-s.active;s.phase='purchase';s.step=0;s.summary=null;
  if(s.roundMoved.length===2){s.round++;s.roundMoved=[];for(const t of s.teams){const n=income(s,t.id);t.nova+=n;event(s,`${t.name}: +${n} Nova Versorgung.`, 'income');}}
  // A team without a fleet can always rebuild for free, so no bankruptcy softlock.
}
function summarize(s,text){s.phase='summary';s.step=5;s.summary={text,team:s.active,at:new Date().toISOString()};}
function checkVictory(s){for(const t of [0,1])if(!Object.values(s.worlds).some(w=>w.owner===1-t)){s.winner=t;s.phase='complete';s.step=5;event(s,`${s.teams[t].name} kontrolliert die Galaxis.`,'victory');}}
function newBattle(s,kind,f,target,defenderFleet=null){const w=getNode(s,target),mission=missionFor(s.era,target,kind);const defender=kind==='space'?defenderFleet.owner:w.owner;return {id:crypto.randomUUID(),kind,target,origin:f.location,attacker:f.owner,defender,attackerFleet:f.id,defenderFleet:defenderFleet?.id??null,mission,status:'briefing',bonuses:{0:null,1:null},rosters:Object.fromEntries(s.teams.map(t=>[t.id,t.units.filter(id=>unitAvailable(t.faction,id,kind,mission)).slice(0,kind==='space'?2:4)])),ready:{0:false,1:false},started:false};}
export function resolveBattle(input,result){
  const s=clone(input),b=s.battle;if(!b)fail('Es gibt keine offene Schlacht.');
  if(result.battleId!==b.id)fail('Das Ergebnis gehört zu einer anderen Schlacht.');
  if(s.results.some(r=>r.battleId===b.id))fail('Dieses Ergebnis wurde bereits übernommen.');
  if(![b.attacker,b.defender].includes(result.winner))fail('Ungültiges Gewinner-Team.');
  if(!['game','manual'].includes(result.source))fail('Ergebnisquelle fehlt.');
  const winner=result.winner,loser=1-winner;
  for(const key of ['tickets0','tickets1','kills0','kills1'])if(result[key]!=null&&(!Number.isInteger(result[key])||result[key]<0||result[key]>100000))fail('Ungültige Matchstatistik.');
  for(const t of [0,1]){const bonus=b.bonuses[t];if(bonus){const index=s.teams[t].bonuses.indexOf(bonus);if(index>=0)s.teams[t].bonuses.splice(index,1);}}
  const fleet=s.fleets.find(f=>f.id===b.attackerFleet);
  const loserFleet=loser===b.attacker?b.attackerFleet:b.defenderFleet;
  s.fleets=s.fleets.filter(f=>f.id!==loserFleet);
  const reward=b.kind==='space'?300:s.teams.some(t=>t.home===b.target)?700:500;
  s.teams[winner].nova+=reward;s.teams[loser].nova+=b.kind==='space'?100:100;
  s.results.push({...result,kind:b.kind,target:b.target,attacker:b.attacker,at:new Date().toISOString(),reward});
  event(s,`${s.teams[winner].name} gewinnt ${b.kind==='space'?'die Raumschlacht bei':'auf'} ${nodeInfo(b.target).name}. +${reward} Nova.`, 'battle');
  if(winner===b.attacker&&fleet)fleet.location=b.target;
  if(b.kind==='ground'&&winner===b.attacker){s.worlds[b.target].owner=winner;event(s,`${WORLDS[b.target].name} gehört jetzt ${s.teams[winner].name}.`,'capture');}
  if(s.stations?.[b.target]&&winner===b.attacker)s.stations[b.target].owner=winner;
  if(b.kind==='space'&&winner===b.attacker&&s.worlds[b.target]&&s.worlds[b.target].owner!==winner&&fleet){s.battle=newBattle(s,'ground',fleet,b.target);s.battle.origin=b.origin;s.battle.committed=true;s.phase='battle';s.step=4;event(s,'Der Orbit ist gesichert. Die Bodeninvasion beginnt.','battle');}
  else{s.battle=null;checkVictory(s);if(s.winner===null)summarize(s,`${s.teams[winner].name} gewinnt bei ${nodeInfo(b.target).name}.`);}
  s.revision++;return s;
}
export function applyAction(input,action){
  if(!input)fail('Bitte zuerst eine Kampagne anlegen.');if(!action||typeof action.type!=='string')fail('Aktion fehlt.');
  if(action.revision!==input.revision)fail('Der Spielstand wurde inzwischen geändert. Bitte erneut versuchen.');
  const s=clone(input),t=s.teams[s.active];if(s.winner!==null)fail('Diese Kampagne ist beendet.');
  switch(action.type){
    case 'buy-unit':{if(s.phase!=='purchase')fail('Einheiten nur vor dem Flottenzug kaufen.');const r=unit(t.faction,action.role);if(!r||t.units.includes(r.id))fail('Diese Einheit ist nicht verfügbar oder bereits freigeschaltet.');if(t.nova<r.cost)fail('Nicht genügend Nova.');t.nova-=r.cost;t.units.push(r.id);event(s,`${t.name} schaltet ${r.name} frei.`,'purchase');break;}
    case 'buy-bonus':{if(s.phase!=='purchase')fail('Boni nur in der Kaufphase erwerben.');const bonus=BONUSES.find(b=>b.id===action.bonus&&b.enabled);if(!bonus)fail('Dieser Bonus ist noch nicht technisch freigegeben.');if(t.bonuses.length>=3)fail('Alle drei Bonusplätze sind belegt.');if(t.nova<bonus.cost)fail('Nicht genügend Nova.');t.nova-=bonus.cost;t.bonuses.push(bonus.id);event(s,`${t.name} kauft ${bonus.name}.`,'purchase');break;}
    case 'build-fleet':{if(s.phase!=='purchase')fail('Flotten nur in der Kaufphase bauen.');const w=s.worlds[action.world];if(!w||w.owner!==s.active||s.fleets.some(f=>f.location===w.id))fail('Wählt eine freie eigene Welt.');if(s.fleets.filter(f=>f.owner===s.active).length>=3)fail('Maximal drei Flotten pro Team.');const cost=fleetCost(s,s.active);if(t.nova<cost)fail('Nicht genügend Nova.');t.nova-=cost;t.fleetsBuilt++;s.fleets.push({id:`fleet-${s.active}-${t.fleetsBuilt}`,owner:s.active,location:w.id,name:`${s.active===0?'Aurek':'Besh'} ${t.fleetsBuilt}`});event(s,`${t.name} baut eine Flotte bei ${WORLDS[w.id].name}.`,'purchase');break;}
    case 'advance-step':if(s.phase!=='purchase')fail('Dieser Abschnitt ist abgeschlossen.');if(s.step<2)s.step++;else{s.step=3;s.phase='move';}break;
    case 'previous-step':if(!['purchase','move'].includes(s.phase))fail('Eine gestartete Aktion kann nicht zurückgenommen werden.');s.step=Math.max(0,s.step-1);s.phase='purchase';break;
    case 'end-turn':if(s.phase!=='summary')fail('Zuerst den Zug abschließen.');finishTurn(s);break;
    case 'finish-purchase':if(s.phase!=='purchase')fail('Falsche Phase.');s.phase='move';s.step=3;break;
    case 'move':{if(s.phase!=='move')fail('Zuerst die Kaufphase abschließen.');const f=s.fleets.find(f=>f.id===action.fleet);if(!f||f.owner!==s.active||!reachable(s,f.id).includes(action.target))fail('Dieses Ziel ist nicht erreichbar.');const target=getNode(s,action.target),enemy=s.fleets.find(o=>o.location===action.target&&o.owner!==s.active);if(enemy||s.worlds[action.target]&&target.owner!==s.active){s.battle=newBattle(s,enemy?'space':'ground',f,action.target,enemy);s.phase='battle';s.step=4;event(s,`${t.name} greift ${nodeInfo(action.target).name} an.`,'battle');}else{f.location=action.target;if(s.stations[action.target])s.stations[action.target].owner=s.active;s.idleTurns=0;const text=`${f.name} springt nach ${nodeInfo(f.location).name}.`;event(s,text,'move');summarize(s,text);}break;}
    case 'pass':if(s.phase!=='move')fail('Zuerst die Kaufphase abschließen.');event(s,`${t.name} hält die Position.`);s.idleTurns++;summarize(s,`${t.name} sichert seine Stellungen.`);break;
    case 'battle-map':{const b=s.battle;if(!b||b.started||b.ready[0]||b.ready[1])fail('Das Einsatzgebiet ist bereits bestätigt.');if(!missionOptions(s.era,b.target,b.kind).some(x=>x.mission===action.mission))fail('Dieses Einsatzgebiet passt nicht zur Schlacht.');b.mission=action.mission;for(const t of s.teams)b.rosters[t.id]=b.rosters[t.id].filter(id=>unitAvailable(t.faction,id,b.kind,b.mission));break;}
    case 'battle-config':{const b=s.battle;if(!b||b.started)fail('Schlachtkonfiguration ist gesperrt.');if(![0,1].includes(action.team))fail('Ungültiges Team.');const bonus=action.bonus||null;if(bonus&&(!s.teams[action.team].bonuses.includes(bonus)||!BONUSES.some(x=>x.id===bonus&&x.enabled&&bonusApplies(x,b.kind))))fail('Bonus passt nicht zu dieser Schlacht.');if(action.roster){const roster=action.roster,mandatory=b.kind==='space'?'pilot':'soldier';if(!Array.isArray(roster)||roster.length>(b.kind==='space'?2:4)||!roster.includes(mandatory)||new Set(roster).size!==roster.length||roster.some(id=>!s.teams[action.team].units.includes(id)||!unitAvailable(s.teams[action.team].faction,id,b.kind,b.mission)))fail('Ungültige Einsatzklassen.');b.rosters[action.team]=roster;}b.bonuses[action.team]=bonus;b.ready[action.team]=Boolean(action.ready);break;}
    case 'cancel-battle':{if(!s.battle||s.battle.started||s.battle.committed)fail('Eine gestartete Invasion kann nicht zurückgenommen werden.');s.battle=null;s.phase='move';s.step=3;break;}
    default:fail('Unbekannte Aktion.');
  }
  s.revision++;return s;
}
export function upgradeCampaign(input){
  if(input?.version!==3)return input;
  const e=ERAS[input.era];if(!e||!input.worlds||!input.stations)fail('Alter Spielstand ist unvollständig.');
  const routes=EDGES.filter(([a,b])=>!(a===3&&b===9)&&!(a===5&&b===11)).map(([a,b])=>[e.worlds[a],e.worlds[b]]);
  ['relay-aurek','relay-vergence','relay-besh'].forEach((id,i)=>{for(const n of [[1,7],[3,9],[5,11]][i])routes.push([e.worlds[n],id]);});
  if(JSON.stringify(input.routes)!==JSON.stringify(routes)||Object.keys(input.worlds).sort().join()!==[...e.worlds].sort().join())fail('Alte Galaxiekarte ist verändert.');
  for(let i=0;i<12;i++){const w=input.worlds[e.worlds[i]];if(w.x!==POSITIONS[i][0]||w.y!==POSITIONS[i][1])fail('Alte Planetenposition ist verändert.');}
  for(const [id,n] of Object.entries(STATIONS))if(input.stations[id]?.x!==n.x||input.stations[id]?.y!==n.y)fail('Alte Relaisposition ist verändert.');
  const s=clone(input),layout=galaxyLayout(e.worlds);s.version=VERSION;s.settings.expanded=false;
  for(const w of Object.values(s.worlds))Object.assign(w,layout.worlds[w.id]);
  for(const n of Object.values(s.stations))Object.assign(n,layout.stationPositions[n.id]);
  s.spaces=layout.spaces;s.routes=layout.routes;return s;
}
export function validateCampaign(input){
  const s=upgradeCampaign(input);
  if(typeof s?.id!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s.id))fail('Ungültige Kampagnen-ID.');
  if(!s||s.version!==VERSION||!ERAS[s.era]||![2,4].includes(s.playerCount)||!Number.isInteger(s.revision)||s.revision<0||!['purchase','move','battle','complete','summary'].includes(s.phase)||![0,1].includes(s.active)||!Number.isInteger(s.round)||s.round<1||!Number.isInteger(s.step)||s.step<0||s.step>5)fail('Ungültiger Kampagnen-Spielstand.');
  if(!s.settings||typeof s.settings!=='object')fail('Einsatzregeln fehlen.');
  const baseline=createCampaign({era:s.era,playerCount:s.playerCount,settings:s.settings});
  if(!Array.isArray(s.teams)||s.teams.length!==2||!s.worlds||!Array.isArray(s.fleets)||s.fleets.length>6||!Array.isArray(s.players)||s.players.length!==s.playerCount)fail('Unvollständiger Spielstand.');
  if(JSON.stringify(s.routes)!==JSON.stringify(baseline.routes)||Object.keys(s.worlds).sort().join()!==Object.keys(baseline.worlds).sort().join())fail('Die Galaxiekarte passt nicht zum Regelwerk.');
  if(s.teams.some((t,i)=>t.id!==i)||s.players.some((p,i)=>p.id!==i||p.team!==(i<s.playerCount/2?0:1)||typeof p.name!=='string'||p.name.length>24))fail('Ungültige Spielerzuordnung.');
  for(const t of s.teams){if(![0,1].includes(t.id)||t.faction!==baseline.teams[t.id].faction||!Number.isInteger(t.nova)||t.nova<0||t.nova>1e8||!Array.isArray(t.units)||t.units.some(id=>!unit(t.faction,id))||!t.units.includes('soldier')||!t.units.includes('pilot')||new Set(t.units).size!==t.units.length||!Array.isArray(t.bonuses)||t.bonuses.length>3||t.bonuses.some(id=>!BONUSES.some(b=>b.id===id&&b.enabled)))fail('Ungültige Teamdaten.');}
  const ids=new Set();for(const f of s.fleets){if(ids.has(f.id)||![0,1].includes(f.owner)||!getNode(s,f.location))fail('Ungültige Flotte.');ids.add(f.id);}
  if(!s.stations||Object.keys(s.stations).sort().join()!==Object.keys(STATIONS).sort().join())fail('Ungültige Stationen.');
  for(const n of Object.values(s.stations)){const b=baseline.stations[n.id];if(!b||![0,1,null].includes(n.owner)||n.x!==b.x||n.y!==b.y||n.income!==20)fail('Ungültige Station.');}
  if(!s.spaces||Object.keys(s.spaces).sort().join()!==Object.keys(SPACE_NODES).sort().join())fail('Freie Raumknoten fehlen.');
  for(const [id,n] of Object.entries(s.spaces)){const b=SPACE_NODES[id];if(n.id!==id||n.kind!=='space'||n.owner!==null||n.income!==0||n.x!==b.x||n.y!==b.y)fail('Ungültiger freier Raumknoten.');}
  for(const w of Object.values(s.worlds)){const b=baseline.worlds[w.id];if(!b||![0,1].includes(w.owner)||w.income!==b.income||w.x!==b.x||w.y!==b.y)fail('Ungültige Welt.');}
  if(s.phase==='battle'&&!s.battle||s.phase!=='battle'&&s.battle)fail('Ungültige Schlachtphase.');
  if(s.battle){const b=s.battle;if(!['ground','space'].includes(b.kind)||!getNode(s,b.target)||b.kind==='ground'&&!s.worlds[b.target]||![0,1].includes(b.attacker)||b.defender!==1-b.attacker||!missionOptions(s.era,b.target,b.kind).some(x=>x.mission===b.mission)||typeof b.id!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(b.id)||!s.fleets.some(f=>f.id===b.attackerFleet&&f.owner===b.attacker)||!b.bonuses||!b.ready||!b.rosters)fail('Ungültige Schlachtdaten.');
    for(const t of [0,1]){const r=b.rosters[t],mandatory=b.kind==='space'?'pilot':'soldier';if(typeof b.ready[t]!=='boolean'||!Array.isArray(r)||r.length>(b.kind==='space'?2:4)||!r.includes(mandatory)||new Set(r).size!==r.length||r.some(id=>!s.teams[t].units.includes(id)||!unitAvailable(s.teams[t].faction,id,b.kind,b.mission))||b.bonuses[t]&&!s.teams[t].bonuses.includes(b.bonuses[t]))fail('Ungültiger Schlachtplan.');}}
  if(!Array.isArray(s.results)||!Array.isArray(s.log)||!Array.isArray(s.roundMoved)||s.roundMoved.length>1)fail('Ungültiger Kampagnenverlauf.');
  if(s.phase==='complete'?![0,1].includes(s.winner)||Object.values(s.worlds).some(w=>w.owner!==s.winner):s.winner!==null)fail('Ungültiger Kampagnensieg.');
  for(const r of s.results)if(!r||typeof r.battleId!=='string'||![0,1].includes(r.winner)||!getNode(s,r.target)||!['space','ground'].includes(r.kind))fail('Ungültige Ergebnis-Chronik.');
  return clone(s);
}
