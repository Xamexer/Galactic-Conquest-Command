// Independent of catalog.js so both the campaign engine and UI can import this
// verified mission inventory without a circular dependency. Exact IDs come from
// the installed mission.lvl audit; hypothetical era variants are never made up.
const ERA_CODES={clone:'c',civil:'g'};
const FACTION_CODES={clone:['cis','rep'],civil:['all','imp']};
export const DEFAULT_SPACE_MISSIONS=Object.freeze({clone:['spa3c_ass','spa6c_ass','spa7c_ass'],civil:['spa1g_ass','spa8g_ass','spa9g_ass']});
const SPACE_ORBITS={
  coruscant:{clone:['SPA2c_ass']},kamino:{clone:['K4Mc_ass']},kashyyyk:{clone:['spa3c_ass']},
  mygeeto:{clone:['spa6c_ass']},felucia:{clone:['spa7c_ass']},geonosis:{clone:['SPA10c_ass']},
  mustafar:{clone:['SPA4c_ass'],civil:['SPA4g_ass']},endor:{civil:['SPA12g_ass']},
  dagobah:{civil:['SPA13g_ass']},polis:{civil:['SPA14g_ass']},naboo:{civil:['SPA15g_ass']},
  yavin4:{civil:['spa1g_ass']},hoth:{civil:['spa8g_ass']},tatooine:{civil:['spa9g_ass']},jabba:{civil:['spa9g_ass']}
};
export const DEEP_SPACE_MISSIONS=Object.freeze({clone:'SPA0c_ass',civil:'SPA0g_ass'});
export function matchingOrbitMissions(era,id){return [...(SPACE_ORBITS[id]?.[era]||[])];}
export function spaceBattleOptions(era,id){
  if(!ERA_CODES[era])throw Error('Unbekannte Epoche.');
  const orbits=matchingOrbitMissions(era,id);
  return orbits.length?orbits.map(mission=>({mission,name:'Orbit · '+MAP_DEFINITIONS[id].name,scope:'orbit'})):[{mission:DEEP_SPACE_MISSIONS[era],name:'Freier Raum',scope:'deep-space'}];
}
function define(id,name,terrain,art,prefix,{eras=['clone','civil'],pack='base',kind='planet',parentWorld=null,description='',variants=[],repair=false}={}){
  const groundMissions={},spaceMissions={};
  for(const [era,code] of Object.entries(ERA_CODES)){
    groundMissions[era]=eras.includes(era)?[{mission:`${prefix}${code}_con`,name:terrain,pack},...variants.map(v=>({mission:`${v.prefix}${code}_con`,name:v.name,pack:v.pack}))]:[];
    spaceMissions[era]=[...new Set([...(SPACE_ORBITS[id]?.[era]||[]),...DEFAULT_SPACE_MISSIONS[era]])];
  }
  return {id,name,terrain,art,mission:prefix,kind,parentWorld,income:30,description:description||`${name}: ${terrain}.`,source:pack,groundMissions,spaceMissions,repair};
}
export const MAP_DEFINITIONS=Object.freeze(Object.fromEntries([
  define('coruscant','Coruscant','Jedi-Tempel',0,'cor1'),
  define('naboo','Naboo','Theed',2,'nab2'),
  define('kamino','Kamino','Klonanlage',1,'kam1'),
  define('kashyyyk','Kashyyyk','Brückenkopf',3,'kas2'),
  define('yavin4','Yavin IV','Tempelruinen',9,'yav1'),
  define('polis','Polis Massa','Medizinische Einrichtung',13,'pol1'),
  define('mygeeto','Mygeeto','Krieg in den Straßen',7,'myg1'),
  define('mustafar','Mustafar','Raffinerie',6,'mus1'),
  define('geonosis','Geonosis','Staubebenen',4,'geo1',{eras:['clone']}),
  define('felucia','Felucia','Sumpfland',12,'fel1'),
  define('tatooine','Tatooine','Mos Eisley',11,'tat2',{variants:[{pack:'HF2',prefix:'HF2',name:'Sandsturm'},{pack:'TJW',prefix:'TJW',name:'Dune Outpost'}]}),
  define('utapau','Utapau','Pau City',5,'uta1'),
  define('dagobah','Dagobah','Sumpf',10,'dag1'),
  define('jabba','Jabbas Palast','Palast',11,'tat3',{kind:'location',parentWorld:'tatooine',description:'Ein eigener Schauplatz auf Tatooine. Die installierte Palast-Karte unterstützt beide Fraktionen der gewählten Epoche.'}),
  define('deathstar','Todesstern','Innenbereiche',13,'dea1',{kind:'installation',description:'Ein Raumstations-Schauplatz mit einer regulären Eroberungsmission. Keine planetare Oberfläche.'}),
  define('tantive','Tantive IV','Entergefecht',13,'tan1',{kind:'ship',description:'Eroberung in den Korridoren der Tantive IV. Dieser Schauplatz ist ein Schiff, kein zusätzlicher Planet.'}),
  define('saleucami','Saleucami','Hügelland',5,'HF3',{pack:'HF3',description:'Die installierte Zusatzwelt Saleucami Hills. Beide Epochen besitzen eigene Eroberungsskripte.'}),
  define('umbara','Umbara','Hauptstadt und Nachtdschungel',12,'HF5',{pack:'HF5',description:'Dunkler Dschungel vor der umbaranischen Hauptstadt. Beide Epochen besitzen eigene Eroberungsmissionen; Raumkämpfe nutzen vorhandene Raumsektoren.'}),
  define('sullust','Sullust','Vulkanische Industrie',6,'SUL',{pack:'SUL'}),
  define('hoth','Hoth','Echo-Basis',8,'hot1',{eras:['civil'],description:'Die Schneeoberfläche ist als reguläre Eroberungskarte für Rebellion und Imperium vorhanden.'}),
  define('endor','Endor','Bunker',10,'end1',{eras:['civil']}),
  define('bespin','Bespin','Plattformen',14,'BS1',{pack:'BS1',repair:true,description:'Die installierte Variante fordert fehlende Ladepakete an. Erst nach erneuter vollständiger Dateiprüfung freigeben.'})
].map(def=>[def.id,def])));

function auditedMission(audit,id,era,kind){
  if(!audit)return null;
  const entry=audit.missions?.find(m=>m.mission.toLowerCase()===id.toLowerCase());
  if(!entry||entry.kind!==kind||entry.errors?.length||entry.missingFiles?.length)return false;
  const factions=[...new Set((entry.teams||[]).map(t=>t.faction.toLowerCase()))].sort();
  return factions.join(',')===FACTION_CODES[era].join(',');
}
export function getMapDefinition(id,era='clone',{audit=null}={}){
  if(!ERA_CODES[era])throw new Error('Unbekannte Epoche.');
  const original=MAP_DEFINITIONS[id];if(!original)return null;
  const definition=structuredClone(original);
  const groundMissions=definition.groundMissions[era].filter(m=>{
    const verified=auditedMission(audit,m.mission,era,'con');
    return verified===true||verified===null&&!definition.repair;
  });
  const spaceMissions=definition.spaceMissions[era].filter(m=>auditedMission(audit,m,era,'ass')!==false);
  return {...definition,era,groundMissions,missions:groundMissions,groundMission:groundMissions[0]?.mission||null,spaceMissions,available:groundMissions.length>0&&spaceMissions.length>0,orbitMatched:(SPACE_ORBITS[id]?.[era]||[]).some(m=>spaceMissions.includes(m)),hardwareTested:false};
}
export function getPlayableWorlds(era='clone',options={}){
  return Object.keys(MAP_DEFINITIONS).map(id=>getMapDefinition(id,era,options)).filter(def=>def.available);
}
// Keep the original inventory for strict old-save validation. New campaigns
// group surface locations under their real parent world.
export function getPlanetDefinition(id,era='clone',options={}){
  const original=getMapDefinition(id,era,options);if(!original)return null;
  const parent=original.parentWorld?getMapDefinition(original.parentWorld,era,options):original;
  const children=Object.values(MAP_DEFINITIONS).filter(def=>def.parentWorld===parent.id);
  const groundMissions=[...parent.groundMissions,...children.flatMap(def=>getMapDefinition(def.id,era,options)?.groundMissions||[])];
  return {...parent,groundMissions,missions:groundMissions};
}
export function getCampaignWorlds(era='clone',options={}){
  return getPlayableWorlds(era,options).filter(def=>!def.parentWorld).map(def=>getPlanetDefinition(def.id,era,options));
}
export function battleLocation(era,target,mission,kind='ground'){
  const def=getPlanetDefinition(target,era),option=def?.groundMissions.find(m=>m.mission.toLowerCase()===mission?.toLowerCase());
  return {worldId:def?.id||target,worldName:def?.name||target,mission:mission||null,name:kind==='space'?(matchingOrbitMissions(era,target).some(m=>m.toLowerCase()===mission?.toLowerCase())?'Orbit':Object.values(DEEP_SPACE_MISSIONS).includes(mission)?'Freier Raum':'Raumsektor'):option?.name||def?.terrain||'',kind};
}
export function getUnavailableMapReasons(era='clone'){
  const result=[{id:'bespin',reason:'Im installierten Bespin-Paket fehlen angeforderte Ladepakete.'},{id:'geonosis-realistic',reason:'Realistic Geonosis fordert fehlende Side-Dateien an.'}];
  if(era==='clone')result.push({id:'hoth',mission:'re2c_siege',reason:'Hoth ist regulär nur im Bürgerkrieg vorhanden. Der zusätzliche Klonkriegs-Siege-Modus benötigt die fehlende Datei addon/RE2/data/_lvl_pc/SIDE/hot1.lvl und ist keine geprüfte Conquest-Mission.'},{id:'endor',reason:'Kein installiertes Klonkriegs-Conquest-Skript.'});
  return result;
}
