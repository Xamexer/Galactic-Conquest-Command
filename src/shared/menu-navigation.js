const SECTIONS=['purchase','move','summary'];
export function adjacentSection(state,delta){
  if(!state||state.battle||state.winner!==null)return null;
  const at=SECTIONS.indexOf(state.phase),next=Math.max(0,Math.min(SECTIONS.length-1,at+delta));
  return at<0||at===next?null:SECTIONS[next];
}
export function previewTarget(cursor,nodes,radius){
  if(!cursor)return null;
  const nearest=nodes.map(n=>({id:n.id,distance:Math.hypot(n.x*16-cursor.x,n.y*10-cursor.y)})).sort((a,b)=>a.distance-b.distance)[0];
  return nearest&&nearest.distance<=radius?nearest.id:null;
}
