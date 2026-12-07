import {missionOptions} from './catalog.js';
import {spaceBattleOptions} from './map-catalog.js';
function random(seed){let n=seed>>>0;return()=>{n=(n+0x6d2b79f5)|0;let v=Math.imul(n^(n>>>15),1|n);v^=v+Math.imul(v^(v>>>7),61|v);return((v^(v>>>14))>>>0)/4294967296;};}
function hash(text){let n=2166136261;for(const c of text)n=Math.imul(n^c.charCodeAt(0),16777619);return n>>>0;}
export const deckKey=(target,kind)=>kind+':'+target;
export function missionPool(state,target,kind){return (state.version>=14&&kind==='space'?spaceBattleOptions(state.era,target):missionOptions(state.era,target,kind)).map(m=>m.mission);}
export function prepareMission(state,target,kind){
  const key=deckKey(target,kind),pool=missionPool(state,target,kind);
  if(!pool.length)throw Error('Kein spielbares Schlachtfeld für diesen Ort.');
  state.missionDecks||={};
  const deck=state.missionDecks[key]||{cycle:0,remaining:[],last:null};
  if(!deck.remaining.length){
    const rng=random(hash(`${state.settings.mapSeed}:${key}:${deck.cycle}`)),list=[...pool];
    for(let i=list.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[list[i],list[j]]=[list[j],list[i]];}
    if(list.length>1&&list[0]===deck.last)[list[0],list[1]]=[list[1],list[0]];
    deck.remaining=list;deck.cycle++;
  }
  state.missionDecks[key]=deck;
  return deck.remaining[0];
}
export function commitMission(state,battle){
  if(!battle.mission)return;
  if(state.version>=14&&battle.legacySpaceMission&&!missionPool(state,battle.target,battle.kind).includes(battle.mission))return;
  const key=deckKey(battle.target,battle.kind);
  if(!state.missionDecks?.[key])prepareMission(state,battle.target,battle.kind);
  const deck=state.missionDecks[key];
  deck.remaining=deck.remaining.filter(id=>id!==battle.mission);deck.last=battle.mission;
}
export function validateMissionDecks(state){
  if(!state.missionDecks||typeof state.missionDecks!=='object'||Array.isArray(state.missionDecks))throw Error('Schlachtfeld-Reihenfolge fehlt.');
  const nodes={...state.worlds,...state.spaces,...state.stations};
  for(const [key,deck] of Object.entries(state.missionDecks)){
    const [kind,target,...rest]=key.split(':');if(rest.length||!['ground','space'].includes(kind)||!nodes[target]||kind==='ground'&&!state.worlds[target])throw Error('Ungültiger Schlachtfeld-Stapel.');
    const pool=missionPool(state,target,kind);
    if(!deck||!Number.isInteger(deck.cycle)||deck.cycle<0||deck.cycle>1000000||!Array.isArray(deck.remaining)||new Set(deck.remaining).size!==deck.remaining.length||deck.remaining.some(id=>!pool.includes(id))||deck.last!==null&&!pool.includes(deck.last))throw Error('Ungültige Schlachtfeld-Reihenfolge.');
  }
}
