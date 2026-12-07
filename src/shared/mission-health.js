export function missionHealth(audit,mission){
  const entry=audit?.missions?.find(m=>m.mission.toLowerCase()===mission.toLowerCase());
  if(!entry)return {available:true,audited:false,missing:[],entry:null};
  const missing=entry.missingFiles||[],errors=entry.errors||[];
  return {available:missing.length===0&&errors.length===0,audited:true,missing,errors,entry};
}
