// Version-5 regression coverage retained for strict legacy migration.
import {createCampaign,applyAction,battleDeployment,getNode,reachable} from '../src/shared/engine-v5.js';
export const act=(s,type,data={})=>applyAction(s,{type,revision:s.revision,...data});
export const core=(options={})=>createCampaign({...options,settings:{mapMode:'core',...options.settings}});
export function neighborIds(s,id){return s.routes.filter(r=>r.includes(id)).map(r=>r.find(n=>n!==id));}
export function friendlyTarget(s,fleet=s.fleets.find(f=>f.owner===s.active)){
  return reachable(s,fleet.id).find(id=>!s.fleets.some(f=>f.location===id&&f.owner!==s.active)&&(s.spaces[id]||s.stations[id]||getNode(s,id).owner===s.active));
}
export function frontier(space=false,{settings={},neutral=false}={}){
  let s=core({settings});
  const target=Object.values(s.worlds).find(w=>(neutral?w.owner===null:w.owner===1)&&w.id!==s.teams[1].home&&neighborIds(s,w.id).some(id=>s.spaces[id]));
  if(!target)throw new Error('Fixture needs a non-capital border world.');
  s.fleets[0].location=neighborIds(s,target.id).find(id=>s.spaces[id]);
  if(space)s.fleets[1].location=target.id;
  s=act(s,'finish-purchase');return act(s,'move',{fleet:s.fleets[0].id,target:target.id});
}
export function matchResult(s,winner,extra={}){
  const deployment=battleDeployment(s,s.battle),tickets={};
  for(const t of [0,1])tickets['tickets'+t]=t===winner?Math.max(0,deployment[t].tickets-20):0;
  return {battleId:s.battle.id,winner,source:'manual',...tickets,...extra};
}
