export const VERSION = 12;
import {getMapDefinition,getPlanetDefinition} from './map-catalog.js';
import {MOD_UNITS} from './mod-content.js';
export {MOD_UNITS};
export const CURRENCY = 'Nova';
export const FACTIONS = {
  republic: { name: 'Galaktische Republik', short: 'Republik', code: 'rep', color: '#4aaaff', ship: 0, seal: 'rep', units: ['Klonkrieger','ARC-Truppler','Scharfschütze','Klon-Ingenieur','Klon-Kommandant','Jet-Truppler','Klon-Pilot','Klon-Marine'], models: ['rep_inf_ep3trooper','rep_inf_ep3heavytrooper','rep_inf_ep3sniper','rep_inf_ep3armoredpilot','rep_inf_clonecommander','rep_inf_ep3jettrooper','rep_inf_ep3spacepilot','rep_inf_ep3trooper'] },
  cis: { name: 'Konföderation unabhängiger Systeme', short: 'Separatisten', code: 'cis', color: '#ff4c64', ship: 1, seal: 'cis', units: ['Superkampfdroide','Angriffsdroide','Assassin-Droide','Ingenieurdroide','MagnaWächter','Droideka','Pilotdroide','Droiden-Marine'], models: ['cis_inf_sbdroid','cis_inf_bdroid','cis_inf_bdroid','cis_inf_bdroid','cis_inf_magnaguard','cis_walk_droideka','cis_inf_bdroid','cis_inf_bdroid'] },
  rebellion: { name: 'Rebellenallianz', short: 'Rebellion', code: 'all', color: '#4aaaff', ship: 2, seal: 'all', units: ['Rebellensoldat','Rebellen-Vorhut','Rebellen-Schütze','Schmuggler','Bothanischer Spion','Wookiee-Krieger','Rebellen-Pilot','Rebellen-Marine'], models: ['all_inf_soldier','all_inf_vanguard','all_inf_marksperson','all_inf_engineer','all_inf_bothanspy','all_inf_wookie','all_inf_pilot','all_inf_soldier'] },
  empire: { name: 'Galaktisches Imperium', short: 'Imperium', code: 'imp', color: '#ff4c64', ship: 3, seal: 'imp', units: ['Sturmtruppler','Schocktruppler','Scouttruppler','Imperialer Ingenieur','Imperialer Offizier','Dunkler Truppler','Imperialer Pilot','Imperialer Marine'], models: ['imp_inf_stormtrooper','imp_inf_shocktrooper','imp_inf_scout','imp_inf_atatcommander','imp_inf_gunner','imp_inf_darktrooper','imp_inf_pilot','imp_inf_stormtrooper'] }
};
// Historical costs remain frozen for older saves. V8 uses engine.unitCost().
export const ROLES = [
  { id:'soldier', cost:0, name:'Infanterie', detail:'Blastergewehr, Granaten und ein verlässlicher Einstieg.' },
  { id:'assault', cost:1000, name:'Panzerabwehr', detail:'Raketenwerfer und Minen gegen Fahrzeuge und Geschütze.' },
  { id:'sniper', cost:1000, name:'Präzision', detail:'Scharfschützengewehr für lange Sichtlinien.' },
  { id:'engineer', cost:1000, name:'Unterstützung', detail:'Schrotflinte, Reparaturen sowie Munitions- und Heilversorgung.' },
  { id:'officer', cost:1800, name:'Spezialist', detail:'Fraktionsspezifische Bewaffnung und Team-Unterstützung.' },
  { id:'special', cost:1800, name:'Elite', detail:'Eine einzigartige Klasse mit besonderer Mobilität oder Feuerkraft.' },
  { id:'pilot', cost:0, name:'Raumpilot', detail:'Immer verfügbar. Fahrzeuge und Raumschiffsysteme reparieren.' },
  { id:'marine', cost:800, name:'Boarding', detail:'Schwere Infanterie für den Kampf in feindlichen Hangars.' }
];
// Original game bonuses are invoked through BF2's native ActivateBonus API.
export const BONUSES = [
  {id:'garrison', name:'Garnison', cost:200, icon:'shield', kind:'ground', enabled:true, detail:'Einmal +30 Verstärkungen, sobald eure Reserven auf 30 fallen.'},
  {id:'energy', name:'Energieschub', cost:200, icon:'bolt', kind:'ground', enabled:false, detail:'Originalbonus: schnellere Ausdauer-Regeneration. Noch nicht für diese Mod-Konfiguration verifiziert.'},
  {id:'supplies', name:'Nachschub', cost:200, icon:'supply', kind:'ground', enabled:false, detail:'Originalbonus: doppelte Munitionsreserven. Noch nicht verifiziert.'},
  {id:'bacta', name:'Bacta-Tanks', cost:400, icon:'plus', kind:'ground', enabled:false, detail:'Originalbonus: passive Heilung. Noch nicht verifiziert.'},
  {id:'armor', name:'Verstärkte Panzerung', cost:400, icon:'shield', kind:'ground', enabled:false, detail:'Originalbonus: reduzierter Schaden. Noch nicht verifiziert.'},
  {id:'weapons', name:'Elitewaffen', cost:600, icon:'target', kind:'ground', enabled:false, detail:'Originalbonus: stärkere Waffen. Noch nicht verifiziert.'},
  {id:'sabotage', name:'Sabotage', cost:600, icon:'bolt', kind:'space', enabled:false, detail:'Originalbonus: gegnerische Fahrzeuge werden beschädigt. Noch nicht verifiziert.'},
  {id:'leader', name:'Anführer', cost:800, icon:'star', kind:'ground', enabled:false, detail:'Originalbonus: ein Held für diese Schlacht. Die Kartenabhängigkeit benötigt noch einen Spieltest.'},
  {id:'autoturrets', name:'Autogeschütze', cost:400, icon:'target', kind:'ground', enabled:false, detail:'Originalbonus: automatische Verteidigung. Noch nicht verifiziert.'}
];
const nativeBonuses={energy:'team_bonus_energy_boost',supplies:'team_bonus_supplies',bacta:'team_bonus_bacta_tanks',armor:'team_bonus_combat_shielding',weapons:'team_bonus_advanced_blasters',sabotage:'team_bonus_sabotage',leader:'team_bonus_leader',autoturrets:'team_bonus_autoturrets'};
for(const b of BONUSES){b.enabled=true;b.native=nativeBonuses[b.id]||null;b.detail=b.detail.replace(/ Noch nicht.*$/,'');if(!['garrison','leader','autoturrets'].includes(b.id))b.kind='both';}
export const bonusApplies=(bonus,kind)=>bonus.kind==='both'||bonus.kind===kind;
const world = (id,name,terrain,art,mission,income=30,description='') => ({id,name,terrain,art,mission,income,description});
export const WORLDS = {
  coruscant:world('coruscant','Coruscant','Jedi-Tempel',0,'cor1',40,'Das politische Herz der Galaxis. Enge Hallen und offene Treppen verbinden die Kommandoposten.'),
  kamino:world('kamino','Kamino','Klonanlage',1,'kam1',60,'Sturmgepeitschte Plattformen über einem endlosen Ozean. Heimat der Republik.'),
  naboo:world('naboo','Naboo','Theed',2,'nab2',40,'Breite Alleen und schmale Gassen. Fahrzeuge kontrollieren die Plätze.'),
  kashyyyk:world('kashyyyk','Kashyyyk','Brückenkopf',3,'kas2',30,'Ein umkämpfter Strand vor den gewaltigen Wroshyr-Bäumen.'),
  geonosis:world('geonosis','Geonosis','Staubebenen',4,'geo1',60,'Droidenfabriken und rote Wüsten. Heimat der Separatisten.'),
  utapau:world('utapau','Utapau','Pau City',5,'uta1',40,'Häuserschluchten und Brücken am Rand eines gewaltigen Kraters.'),
  mustafar:world('mustafar','Mustafar','Raffinerie',6,'mus1',40,'Brücken über Lavaströmen und gefährliche Wege durch die Raffinerie.'),
  mygeeto:world('mygeeto','Mygeeto','Krieg in den Straßen',7,'myg1',30,'Vereiste Brücken und zerstörte Gebäude in einer umkämpften Bankenwelt.'),
  hoth:world('hoth','Hoth','Echo-Basis',8,'hot1',60,'Eisige Ebenen und die Tunnel der Echo-Basis. Heimat der Rebellion.'),
  yavin4:world('yavin4','Yavin IV','Tempelruinen',9,'yav1',40,'Uralte Tempel im Dschungel. Jede Ruine bietet Deckung und neue Wege.'),
  endor:world('endor','Endor','Bunker',10,'end1',40,'Dichter Wald, imperiale Anlagen und die Stellungen der Ewoks.'),
  tatooine:world('tatooine','Tatooine','Mos Eisley',11,'tat2',30,'Sandige Hinterhöfe, Dächer und verwinkelte Gassen.'),
  felucia:world('felucia','Felucia','Sumpfland',12,'fel1',30,'Fremdartiger Dschungel und dichter Bewuchs verbergen den Gegner.'),
  polis:world('polis','Polis Massa','Medizinische Einrichtung',13,'pol1',30,'Enge Korridore einer abgelegenen Asteroidenstation.'),
  bespin:world('bespin','Bespin','Plattformen',14,'BS1',30,'Schwebende Plattformen über einem Gasriesen.',),
  sullust:world('sullust','Sullust','Vulkanische Industrie',6,'SUL',30,'Vulkanische Ebenen und Industrieanlagen.'),
  saleucami:world('saleucami','Saleucami','Hügelland',5,'HF3',30,'Das installierte Zusatzschlachtfeld führt durch trockene Hügel und umkämpfte Außenposten.'),
  umbara:world('umbara','Umbara','Hauptstadt und Nachtdschungel',12,'HF5',30,'Dunkler Nachtdschungel und die Zugänge zur umbaranischen Hauptstadt.'),
  dagobah:world('dagobah','Dagobah','Sumpf',10,'dag1',30,'Dichte Sümpfe und dunkle Wälder im äußeren Rand. Ein Originalschlachtfeld aus Battlefront II.')
};
export const ERAS = {
  clone:{name:'Klonkriege', subtitle:'Republik gegen Separatisten', code:'c', factions:['republic','cis'], homes:['kamino','geonosis'], worlds:['coruscant','naboo','kamino','kashyyyk','yavin4','polis','mygeeto','mustafar','geonosis','felucia','tatooine','utapau'], space:['spa3c_ass','spa6c_ass','spa7c_ass']},
  civil:{name:'Galaktischer Bürgerkrieg', subtitle:'Rebellion gegen Imperium', code:'g', factions:['rebellion','empire'], homes:['hoth','coruscant'], worlds:['hoth','yavin4','naboo','kashyyyk','polis','tatooine','coruscant','mustafar','mygeeto','endor','felucia','utapau'], space:['spa1g_ass','spa8g_ass','spa9g_ass']}
};
// Version 3 geometry retained only for verification and migration of old saves.
export const POSITIONS = [[12,25],[26,13],[16,51],[32,39],[23,77],[39,66],[88,25],[74,13],[84,51],[68,39],[77,77],[61,66]];
export const EDGES = [[0,1],[0,2],[1,3],[2,3],[2,4],[3,5],[4,5],[6,7],[6,8],[7,9],[8,9],[8,10],[9,11],[10,11],[3,9],[5,11]];
export const STATIONS={
  'relay-aurek':{id:'relay-aurek',name:'Aurek-Relais',terrain:'Nördliche Handelsroute',x:50,y:17,art:13,income:20,kind:'station',description:'Ein umkämpfter Navigationsknoten. Kontrolle bringt 20 Nova pro Runde.'},
  'relay-vergence':{id:'relay-vergence',name:'Vergenz-Station',terrain:'Zentrale Hyperraumroute',x:50,y:40,art:13,income:20,kind:'station',description:'Drei Fronten treffen im Kernraum aufeinander. Flottenkontakte werden im Orbit entschieden.'},
  'relay-besh':{id:'relay-besh',name:'Besh-Werft',terrain:'Südliche Handelsroute',x:50,y:67,art:13,income:20,kind:'station',description:'Ein strategischer Brückenkopf am Rand der äußeren Systeme.'}
};
export function unit(faction, role) {const mod=MOD_UNITS.find(u=>u.id===role&&u.faction===faction);if(mod)return {...mod};const i=ROLES.findIndex(r=>r.id===role); if(i<0||!FACTIONS[faction]) return null; return {...ROLES[i], name:FACTIONS[faction].units[i], model:FACTIONS[faction].models[i], folder:FACTIONS[faction].code};}
export function unitAvailable(faction,id,kind,mission){const u=unit(faction,id);return !!u&&(kind==='space'?['pilot','marine'].includes(id):!['pilot','marine'].includes(id))&&(!u.missions||u.missions.includes(mission));}
export function missionFor(era, worldId, kind='ground') {const map=getMapDefinition(worldId,era);return kind==='space'?(map?.spaceMissions?.[0]||ERAS[era].space[0]):map?.groundMission;}
export const MAP_VARIANTS={
  geonosis:[{id:'RE1',name:'Realistic Geonosis',detail:'Harrisonfog · überarbeitetes Schlachtfeld'}],
  tatooine:[{id:'HF2',name:'Sandsturm',detail:'Tatooine · geringe Sichtweite'},{id:'TJW',name:'Dune Outpost',detail:'Jendo7 / Harrisonfog · Wüstenaußenposten'}]
};
// Native SetHeroClass registrations from the verified HF5 mission bytecode.
// These use the Anführer bonus, not an extra ordinary infantry purchase.
export const MISSION_HEROES=Object.freeze({
  HF5c_con:{
    republic:{name:'Obi-Wan Kenobi',nativeClass:'rep_hero_obiwan',source:'data/_lvl_pc/SIDE/rep.lvl',kind:'hero'},
    cis:{name:'Umbaranischer Anführer',nativeClass:'umb_inf_hero',geometry:'umb_inf_trooper2',source:'addon/HF5/data/_lvl_pc/SIDE/snw.lvl',kind:'hero',detail:'Kartenheld mit Jetpack, umbaranischem Gewehr, Kommandopistole, Granaten und Sprengladungen.'}
  },
  HF5g_con:{
    rebellion:{name:'Han Solo',nativeClass:'all_hero_hansolo_tat',source:'data/_lvl_pc/SIDE/all.lvl',kind:'hero'},
    empire:{name:'Boba Fett',nativeClass:'imp_hero_bobafett',source:'data/_lvl_pc/SIDE/imp.lvl',kind:'hero'}
  }
});
export function heroFor(mission,faction){const key=Object.keys(MISSION_HEROES).find(id=>id.toLowerCase()===mission?.toLowerCase());const hero=MISSION_HEROES[key]?.[faction];return hero?{...hero}:null;}
export function missionOptions(era,worldId,kind='ground'){
  const map=kind==='ground'?getPlanetDefinition(worldId,era):getMapDefinition(worldId,era);
  if(kind==='space')return [...new Set([...(map?.spaceMissions||[]),...ERAS[era].space])].map((mission,i)=>({mission,name:i===0&&map?.orbitMatched?'Orbit · '+map.name:['Kernraum','Äußerer Orbit','Grenzsektor'][i]||'Raumsektor '+(i+1)}));
  return map?.groundMissions||[];
}
