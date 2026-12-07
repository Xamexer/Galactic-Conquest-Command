const SHEETS={tatooine:{file:'tatooine-locations-v7.png',width:1672,height:941,columns:2,rows:2},fleet:{file:'fleets-v5.png',width:1254,height:1254,columns:4,rows:4},sector:{file:'sectors-v5.png',width:1672,height:941,columns:3,rows:3},surface:{file:'surface-atlas.png',width:1672,height:941,columns:4,rows:4},planet:{file:'orbital-planets.png',width:1254,height:1254,columns:4,rows:4},ship:{file:'fleets.png',width:1254,height:1254,columns:2,rows:2}};
export function atlasImage(kind,index,className=kind){
  if(kind==='planet'||kind==='fleet'){
    const folder=kind==='planet'?'planets':'fleets';
    const name=kind==='planet'?'planet':'fleet';
    return `<img class="${className}" src="assets/artwork/${folder}/${name}-${String(index).padStart(2,'0')}.png" alt="" aria-hidden="true">`;
  }
  const s=SHEETS[kind],w=s.width/s.columns,h=s.height/s.rows,x=index%s.columns*w,y=Math.floor(index/s.columns)*h;
  return `<svg class="${className}" style="overflow:hidden" viewBox="${x} ${y} ${w} ${h}" preserveAspectRatio="xMidYMid ${['surface','sector','tatooine'].includes(kind)?'slice':'meet'}" aria-hidden="true"><image href="assets/artwork/atlases/${s.file}" width="${s.width}" height="${s.height}"/></svg>`;
}
export function shortestRoute(campaign,from,to){
  const queue=[[from]],seen=new Set([from]);while(queue.length){const p=queue.shift(),last=p.at(-1);if(last===to)return p;for(const edge of campaign.routes)if(edge.includes(last)){const next=edge.find(n=>n!==last);if(!seen.has(next)){seen.add(next);queue.push([...p,next]);}}}return [];
}
