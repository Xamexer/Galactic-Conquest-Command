import {ERAS} from './catalog.js';
import {getCampaignWorlds} from './map-catalog.js';
import {seededRandom} from './galaxy-layout.js';
import {DURATION_SAMPLES,FAST_DURATION_SAMPLES} from './campaign-duration-data.js';

export const MIN_WORLD_COUNT=4;
export const DEFAULT_BATTLE_MINUTES=6;
export const CAMPAIGN_TEMPOS=Object.freeze({standard:{tickets:150,spacePoints:60,battleMinutes:6},fast:{tickets:100,spacePoints:50,battleMinutes:5}});
export const LOAD_MINUTES=.75;
export const TEAM_TURN_MINUTES=.75;
export function randomWorldSelection(era,count,seed){
  const pool=getCampaignWorlds(era).map(w=>w.id),homes=ERAS[era]?.homes;
  if(!homes||!Number.isInteger(count)||count<MIN_WORLD_COUNT||count>pool.length||!Number.isInteger(seed)||seed<0||seed>4294967295)throw Error('Ungültige Anzahl oder Zufallsauswahl der Schauplätze.');
  const rest=pool.filter(id=>!homes.includes(id)),random=seededRandom((seed^0x4a7c159e)>>>0);
  for(let i=rest.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[rest[i],rest[j]]=[rest[j],rest[i]];}
  return [...homes,...rest.slice(0,count-homes.length)];
}

const quantile=(values,p)=>[...values].sort((a,b)=>a-b)[Math.floor((values.length-1)*p)];
export function estimateCampaignDuration(worldCount,battleMinutes=DEFAULT_BATTLE_MINUTES,tempo='standard',{mergeBattles}={}){
  if(!['standard','fast'].includes(tempo))throw Error('Unbekannte Grundlage der Zeitschätzung.');
  const battleFactor=mergeBattles===true?.75:1;
  const profile=tempo==='fast'?FAST_DURATION_SAMPLES:DURATION_SAMPLES;
  if(!Number.isInteger(worldCount)||worldCount<MIN_WORLD_COUNT||worldCount>26||!Number.isFinite(battleMinutes)||battleMinutes<1||battleMinutes>60)throw Error('Ungültige Grundlage der Zeitschätzung.');
  const anchors=Object.keys(profile).map(Number).sort((a,b)=>a-b);
  // Censored runs are open-ended. Do not turn their round-80 cutoff into a win.
  const rows=anchors.map(count=>{const samples=profile[count],times=samples.map(([battles,turns,done])=>done?battles*battleFactor*(battleMinutes+LOAD_MINUTES)+turns*TEAM_TURN_MINUTES:Infinity);return {count,low:quantile(times,.25),middle:quantile(times,.5),high:quantile(times,.75)};});
  // Smooth sampling variation so increasing the size never promises a shorter game.
  for(let i=1;i<rows.length;i++)for(const key of ['low','middle','high'])rows[i][key]=Math.max(rows[i][key],rows[i-1][key]);
  const upper=rows.findIndex(r=>r.count>=worldCount),i=upper<0?rows.length-1:Math.max(1,upper),a=rows[i-1],b=rows[i],fraction=(worldCount-a.count)/(b.count-a.count),blend=key=>a[key]+(b[key]-a[key])*fraction;
  return {battleFactor,minutes:blend('middle'),lowMinutes:blend('low'),highMinutes:blend('high'),battleMinutes,loadMinutes:LOAD_MINUTES,teamTurnMinutes:TEAM_TURN_MINUTES,samples:anchors.reduce((n,count)=>n+profile[count].length,0)};
}
export function recommendedWorldCount(era,battleMinutes=DEFAULT_BATTLE_MINUTES,targetMinutes=180){
  const max=getCampaignWorlds(era).length;
  return Array.from({length:max-MIN_WORLD_COUNT+1},(_,i)=>i+MIN_WORLD_COUNT).reduce((best,count)=>Math.abs(estimateCampaignDuration(count,battleMinutes).minutes-targetMinutes)<Math.abs(estimateCampaignDuration(best,battleMinutes).minutes-targetMinutes)?count:best,MIN_WORLD_COUNT);
}
export function formatCampaignTime(minutes){
  if(!Number.isFinite(minutes))return 'offen';
  const total=Math.max(15,Math.round(minutes/15)*15),hours=Math.floor(total/60),rest=total%60;
  return [hours?`${hours} Std.`:'',rest?`${rest} Min.`:''].filter(Boolean).join(' ');
}
