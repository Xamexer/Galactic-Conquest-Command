export const ATMOSPHERE_CONTROLS=Object.freeze([
  {id:'warp',label:'Galaxis · Wölbung',min:0,max:200,step:5,default:75},
  {id:'density',label:'Nebel · Dichte',min:0,max:100,step:5,default:40},
  {id:'detail',label:'Nebel · Feinheit',min:30,max:200,step:5,default:100},
  {id:'speed',label:'Nebel · Tempo',min:0,max:200,step:5,default:80}
]);
export function normalizeAtmosphere(input={}){
  return Object.fromEntries(ATMOSPHERE_CONTROLS.map(c=>[c.id,typeof input?.[c.id]==='number'&&Number.isFinite(input[c.id])?Math.max(c.min,Math.min(c.max,input[c.id])):c.default]));
}
export function loadAtmosphere(storage){try{return normalizeAtmosphere(JSON.parse(storage.getItem('gc-atmosphere')||'{}'));}catch{return normalizeAtmosphere();}}
