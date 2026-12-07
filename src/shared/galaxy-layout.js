// Fixed sectors inspired by the original 2005 board and the first project.
// Art can move inside its orbit; strategic nodes never drift or re-roll.
export const WORLD_POSITIONS=[[40,21],[55,61],[85,64],[71,43],[75,14],[12,51],[54,15],[28,47],[70,78],[88,30],[87,83],[32,76]];
const space=(id,x,y,terrain)=>({id,name:`Freier Raum ${id.slice(-1).toUpperCase()}`,x,y,kind:'space',income:0,owner:null,terrain,description:'Ein freier Hyperraumknoten. Kein Einkommen und kein Planeteneigentum. Treffen hier gegnerische Flotten aufeinander, beginnt eine Raumschlacht.'});
export const SPACE_NODES=Object.fromEntries([
  space('space-a',19,33,'Westlicher Hyperraum'),space('space-b',20,65,'Äußere Passage'),
  space('space-c',29,24,'Kernraum-Zufahrt'),space('space-d',38,57,'Asteroidenpassage'),
  space('space-e',44,83,'Südlicher Hyperraum'),space('space-f',57,35,'Innerer Korridor'),
  space('space-g',57,77,'Südliche Passage'),space('space-h',67,25,'Nördlicher Hyperraum'),
  space('space-i',77,57,'Östlicher Korridor'),space('space-j',88,46,'Äußerer Hyperraum')
].map(n=>[n.id,n]));
export const EXTRA_WORLDS=['saleucami','sullust'];
const EXTRA_POSITIONS=[[89,12],[14,84]];
export function galaxyLayout(worldIds,expanded=false){
  const worlds=Object.fromEntries(worldIds.map((id,i)=>[id,{x:WORLD_POSITIONS[i][0],y:WORLD_POSITIONS[i][1]}]));
  const stationPositions={'relay-aurek':{x:43,y:40},'relay-vergence':{x:46,y:64},'relay-besh':{x:64,y:56}};
  const w=i=>worldIds[i],routes=[],add=(a,b)=>routes.push([typeof a==='number'?w(a):a,typeof b==='number'?w(b):b]);
  for(const [a,b] of [[5,'space-a'],[5,'space-b'],['space-a','space-c'],['space-a',7],['space-b',7],['space-b',11],['space-c',0],[0,'space-f'],[6,'relay-aurek'],[7,'space-d'],[11,'space-d'],[11,'space-e'],['space-d','relay-vergence'],['space-e','relay-vergence'],['relay-vergence',1],['space-e','space-g'],[6,'space-f'],[1,'space-f'],[3,'space-f'],[6,'space-h'],[4,'space-h'],[3,'space-h'],[4,9],[9,'space-j'],[2,'space-j'],[3,'space-i'],[2,'space-i'],[8,'space-i'],[1,'space-g'],[8,'space-g'],['space-i',10],[0,'relay-aurek'],[7,'relay-aurek'],['relay-aurek','space-f'],[1,'relay-besh'],['relay-besh','space-i']])add(a,b);
  if(expanded){
    EXTRA_WORLDS.forEach((id,i)=>worlds[id]={x:EXTRA_POSITIONS[i][0],y:EXTRA_POSITIONS[i][1]});
    for(const [a,b] of [['saleucami',4],['saleucami',9],['sullust','space-b'],['sullust','space-e']])add(a,b);
  }
  return {worlds,spaces:structuredClone(SPACE_NODES),stationPositions,routes};
}

// Version 5 uses an annular graph on a fixed stage. Keep the version 3/4 board
// above unchanged: old saves are verified against that exact geometry.
export const GALAXY_STAGE=Object.freeze({width:1600,height:1000});
export const GALAXY_CORE=Object.freeze({x:800,y:500,rx:170,ry:120});
const TAU=Math.PI*2;
const stagePoint=n=>({x:n.x*16,y:n.y*10});
function allLayoutNodes(layout){return {...layout.worlds,...layout.spaces,...layout.stationPositions};}
function cross(a,b,c){return (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);}
function onSegment(a,b,c,epsilon=1e-8){return Math.abs(cross(a,b,c))<=epsilon&&c.x>=Math.min(a.x,b.x)-epsilon&&c.x<=Math.max(a.x,b.x)+epsilon&&c.y>=Math.min(a.y,b.y)-epsilon&&c.y<=Math.max(a.y,b.y)+epsilon;}
export function segmentsIntersect(a,b,c,d){
  const abC=cross(a,b,c),abD=cross(a,b,d),cdA=cross(c,d,a),cdB=cross(c,d,b);
  return (abC*abD<0&&cdA*cdB<0)||onSegment(a,b,c)||onSegment(a,b,d)||onSegment(c,d,a)||onSegment(c,d,b);
}
export function pointSegmentDistance(point,a,b){
  const dx=b.x-a.x,dy=b.y-a.y,length=dx*dx+dy*dy,t=length?Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/length)):0;
  return Math.hypot(point.x-a.x-t*dx,point.y-a.y-t*dy);
}
export function findRouteCrossings(layout){
  const nodes=allLayoutNodes(layout),found=[];
  for(let i=0;i<layout.routes.length;i++)for(let j=i+1;j<layout.routes.length;j++){
    const first=layout.routes[i],second=layout.routes[j];if(first.some(id=>second.includes(id)))continue;
    if(segmentsIntersect(nodes[first[0]],nodes[first[1]],nodes[second[0]],nodes[second[1]]))found.push({first,second});
  }return found;
}
export function findRoutesThroughNodes(layout,{worldRadius=44,spaceRadius=16,stationRadius=26}={}){
  const nodes=allLayoutNodes(layout),found=[];
  for(const route of layout.routes){const [a,b]=route.map(id=>stagePoint(nodes[id]));for(const [id,node] of Object.entries(nodes)){
    if(route.includes(id))continue;const radius=layout.worlds[id]?worldRadius:layout.spaces[id]?spaceRadius:stationRadius;
    if(pointSegmentDistance(stagePoint(node),a,b)<radius)found.push({route,node:id});
  }}return found;
}
export function findCoreIntrusions(layout,core=GALAXY_CORE){
  const nodes=allLayoutNodes(layout),normalize=n=>{const p=stagePoint(n);return {x:(p.x-core.x)/core.rx,y:(p.y-core.y)/core.ry};};
  const insideNodes=Object.entries(nodes).filter(([,p])=>{const n=normalize(p);return Math.hypot(n.x,n.y)<1;}).map(([id])=>id);
  const insideRoutes=layout.routes.filter(([a,b])=>pointSegmentDistance({x:0,y:0},normalize(nodes[a]),normalize(nodes[b]))<1);
  return {nodes:insideNodes,routes:insideRoutes};
}
export function dynamicSpaceInfo(id){
  const match=/^space-([a-z])$/.exec(id);if(!match)return null;
  const index=match[1].charCodeAt(0)-97,themes=['Sternenfeld','Nebelpassage','Asteroidenfeld'];
  return {id,name:`Freier Raum ${match[1].toUpperCase()}`,kind:'space',owner:null,income:0,terrain:themes[index%themes.length],theme:['starfield','nebula','asteroids'][index%3],description:'Freier Raum. Kein Einkommen, keine Eroberung. Ein Flottenkontakt löst eine Raumschlacht aus.'};
}
export function buildAnnularGalaxyLayout(worldIds,{rotationDeg=0,extraSpokes=true}={}){
  if(!Array.isArray(worldIds)||worldIds.length<8||worldIds.length>26||new Set(worldIds).size!==worldIds.length||worldIds.some(id=>typeof id!=='string'||!/^[-a-z0-9]+$/.test(id)||id.startsWith('space-')||id.startsWith('relay-')))throw new Error('Die Sektorkarte benötigt 8 bis 26 eindeutige Welten.');
  if(!Number.isFinite(rotationDeg))throw new Error('Ungültige Kartenrotation.');
  const count=worldIds.length,innerCount=Math.max(14,count+count%2),rotation=(rotationDeg%360+360)%360,angle0=-Math.PI/2+rotation*Math.PI/180;
  const at=(i,total,rx,ry)=>{const angle=angle0+i/total*TAU;return {x:Math.round((800+Math.cos(angle)*rx)/16*1e6)/1e6,y:Math.round((500+Math.sin(angle)*ry)/10*1e6)/1e6};};
  const worlds=Object.fromEntries(worldIds.map((id,i)=>[id,at(i,count,700,400)])),spaces={},stationPositions={},routes=[];
  const stationIds=['relay-aurek','relay-vergence','relay-besh'],stationSlots=[0,Math.round(innerCount/3),Math.round(innerCount*2/3)],innerIds=[];
  let spaceIndex=0;
  for(let i=0;i<innerCount;i++){
    const station=stationSlots.indexOf(i),position=at(i,innerCount,440,250);
    if(station>=0){const id=stationIds[station];stationPositions[id]=position;innerIds.push(id);}
    else{const id='space-'+String.fromCharCode(97+spaceIndex++);spaces[id]={...dynamicSpaceInfo(id),...position};innerIds.push(id);}
  }
  const edges=new Set(),add=(a,b)=>{const key=[a,b].sort().join(':');if(a!==b&&!edges.has(key)){edges.add(key);routes.push([a,b]);}};
  for(let i=0;i<count;i++)add(worldIds[i],worldIds[(i+1)%count]);
  for(let i=0;i<innerCount;i++)add(innerIds[i],innerIds[(i+1)%innerCount]);
  const targets=worldIds.map((_,i)=>Math.round(i*innerCount/count)%innerCount);
  for(let i=0;i<count;i++)add(worldIds[i],innerIds[targets[i]]);
  const layout={worlds,spaces,stationPositions,routes,stage:{...GALAXY_STAGE},core:{...GALAXY_CORE}};
  if(extraSpokes)for(let i=0;i<count;i++){
    const route=[worldIds[i],innerIds[targets[(i+1)%count]]];const trial={...layout,routes:[...routes,route]};
    // A shorter count can span two inner sectors. Keep its second exit only
    // when the exact straight segment is clear, including sprite clearance.
    if(!findRouteCrossings(trial).length&&!findRoutesThroughNodes(trial).length&&!findCoreIntrusions(trial).routes.length)add(...route);
  }
  if(findRouteCrossings(layout).length||findRoutesThroughNodes(layout).length||findCoreIntrusions(layout).routes.length)throw new Error('Die Sektorkarte verletzt ihre geometrischen Mindestabstände.');
  return layout;
}

export const MAX_ROUTE_RADIUS=390;
export function seededRandom(seed){
  let n=seed>>>0;return ()=>{n=(n+0x6d2b79f5)|0;let v=Math.imul(n^(n>>>15),1|n);v^=v+Math.imul(v^(v>>>7),61|v);return ((v^(v>>>14))>>>0)/4294967296;};
}
// Random points, then a bounded planar proximity graph. No ring/grid template is
// involved; the saved seed reconstructs the exact same board on every load.
export function buildGalaxyLayout(worldIds,{seed=1,maxRadius=MAX_ROUTE_RADIUS,homes=[],rotationDeg=0,loop=false}={}){
  if(!Array.isArray(worldIds)||worldIds.length<4||worldIds.length>26||new Set(worldIds).size!==worldIds.length||worldIds.some(id=>typeof id!=='string'||!/^[-a-z0-9]+$/.test(id)||id.startsWith('space-')||id.startsWith('relay-')))throw Error('4 bis 26 eindeutige Schauplätze benötigt.');
  if(!Number.isInteger(seed)||seed<0||seed>4294967295||!Number.isFinite(rotationDeg)||!Number.isFinite(maxRadius)||maxRadius<300||maxRadius>450)throw Error('Ungültiger Kartenseed oder Verbindungsradius.');
  const random=seededRandom((seed+Math.round(rotationDeg*1009))>>>0);
  const spaceCount=Math.max(11,worldIds.length-3),stationIds=['relay-aurek','relay-vergence','relay-besh'];
  for(let attempt=0;attempt<(loop?2000:200);attempt++){
    const placed=[];
    const place=(id,kind)=>{
      for(let trial=0;trial<3000;trial++){
        const x=100+random()*1400,y=110+random()*780,p={x,y};
        if(((x-800)/725)**2+((y-500)/425)**2>1||((x-800)/225)**2+((y-500)/165)**2<1)continue;
        if(placed.some(n=>Math.hypot(x-n.x,y-n.y)<(kind==='world'&&n.kind==='world'?142:kind==='world'||n.kind==='world'?102:78)))continue;
        placed.push({id,kind,...p});return true;
      }return false;
    };
    if(!worldIds.every(id=>place(id,'world')))continue;
    // Put the two capitals at a distant pair chosen from this random cloud.
    if(homes.length===2&&homes.every(id=>worldIds.includes(id))){
      let pair=[0,1],distance=0;for(let i=0;i<placed.length;i++)for(let j=i+1;j<placed.length;j++){const d=Math.hypot(placed[i].x-placed[j].x,placed[i].y-placed[j].y);if(d>distance){distance=d;pair=[i,j];}}
      const positions=placed.map(n=>({x:n.x,y:n.y})),used=new Set(pair),rest=positions.filter((_,i)=>!used.has(i));let k=0;
      for(const n of placed)Object.assign(n,n.id===homes[0]?positions[pair[0]]:n.id===homes[1]?positions[pair[1]]:rest[k++]);
    }
    if(!stationIds.every(id=>place(id,'station')))continue;
    if(!Array.from({length:spaceCount},(_,i)=>'space-'+String.fromCharCode(97+i)).every(id=>place(id,'space')))continue;
    const routes=[],degree=Object.fromEntries(placed.map(n=>[n.id,0])),candidates=[];
    const core=p=>({x:(p.x-800)/GALAXY_CORE.rx,y:(p.y-500)/GALAXY_CORE.ry});
    for(let i=0;i<placed.length;i++)for(let j=i+1;j<placed.length;j++){
      const a=placed[i],b=placed[j],distance=Math.hypot(a.x-b.x,a.y-b.y);
      if(distance>maxRadius||pointSegmentDistance({x:0,y:0},core(a),core(b))<1.03)continue;
      if(placed.some(n=>n!==a&&n!==b&&pointSegmentDistance(n,a,b)<(n.kind==='world'?49:n.kind==='station'?29:19)))continue;
      candidates.push({a,b,distance});
    }
    candidates.sort((a,b)=>a.distance-b.distance);
    const parents=new Map(placed.map(n=>[n.id,n.id])),find=id=>{while(parents.get(id)!==id)id=parents.get(id);return id;};
    const clear=(a,b)=>routes.every(([c,d])=>[c,d].includes(a.id)||[c,d].includes(b.id)||!segmentsIntersect(a,b,placed.find(n=>n.id===c),placed.find(n=>n.id===d)));
    const add=({a,b})=>{routes.push([a.id,b.id]);degree[a.id]++;degree[b.id]++;};
    let backbone;
    if(loop){
      backbone=[...placed].sort((a,b)=>Math.atan2(a.y-500,(a.x-800)*.625)-Math.atan2(b.y-500,(b.x-800)*.625));
      const ring=backbone.map((a,i)=>candidates.find(edge=>[edge.a.id,edge.b.id].includes(a.id)&&[edge.a.id,edge.b.id].includes(backbone[(i+1)%backbone.length].id)));
      if(ring.some(edge=>!edge))continue;
      let valid=true;for(const edge of ring){if(!clear(edge.a,edge.b)){valid=false;break;}add(edge);}if(!valid)continue;
    }else{
      for(const edge of candidates){const a=find(edge.a.id),b=find(edge.b.id);if(a!==b&&clear(edge.a,edge.b)){add(edge);parents.set(a,b);}}
      if(new Set(placed.map(n=>find(n.id))).size!==1)continue;
    }
    for(const edge of candidates){
      if(degree[edge.a.id]>=3&&degree[edge.b.id]>=3||degree[edge.a.id]>=4||degree[edge.b.id]>=4||routes.some(r=>r.includes(edge.a.id)&&r.includes(edge.b.id)))continue;
      if(clear(edge.a,edge.b))add(edge);
    }
    if(homes.length===2&&(homes.some(id=>degree[id]<2)||Math.abs(degree[homes[0]]-degree[homes[1]])>1))continue;
    const worlds={},spaces={},stationPositions={};
    for(const n of placed){const p={x:Math.round(n.x/16*1e6)/1e6,y:Math.round(n.y/10*1e6)/1e6};if(n.kind==='world')worlds[n.id]=p;else if(n.kind==='station')stationPositions[n.id]=p;else spaces[n.id]={...dynamicSpaceInfo(n.id),...p};}
    return {worlds,spaces,stationPositions,routes,stage:{...GALAXY_STAGE},core:{...GALAXY_CORE},seed,maxRadius,...loop?{backbone:backbone.map(n=>n.id)}:{}};
  }
  throw Error('Keine verbundene Sternenkarte innerhalb des Verbindungsradius gefunden.');
}

// New campaigns require a complete loop; frozen scatter saves keep the old algorithm.
export function buildLoopGalaxyLayout(ids,options={}){return buildGalaxyLayout(ids,{...options,loop:true});}
