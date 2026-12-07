// Absolute time keeps the same orbital phase across menu and selection changes.
function hash(id){let n=2166136261;for(const c of id)n=Math.imul(n^c.charCodeAt(0),16777619);return(n>>>0)/4294967295;}
export function nodeOffset(id,time){
  const h=hash(id),p=h*Math.PI*2,t=time/1000*1.4;
  return {x:12*Math.sin(t*(.14+h*.055)+p)+3*Math.sin(t*.31+p*3),
    y:9.75*Math.cos(t*(.12+h*.07)+p*1.7)+3*Math.sin(t*.27+p*2)};
}
let boundBoard=null,nodes=[],lines=[],fleets=[],fleetHead=null;
const positions=new Map();
export function renderedNodePosition(id){return positions.get(id);}
export function fogPlanets(){return nodes.filter(n=>n.planet).map(n=>({x:n.p.x,y:n.p.y,radius:39}));}
export function moveGalaxy(time,motion=true){
  const board=document.querySelector('.galaxy-board');if(!board)return;
  if(board!==boundBoard){
    boundBoard=board;positions.clear();
    nodes=[...board.querySelectorAll('[data-world]')].map(el=>{const p={x:Number(el.dataset.x),y:Number(el.dataset.y),dx:0,dy:0};positions.set(el.dataset.world,p);return {el,id:el.dataset.world,x:p.x,y:p.y,p,planet:!!el.querySelector('.planet-sphere')};});
    lines=[...board.querySelectorAll('.route')].map(el=>({el,a:positions.get(el.dataset.from),b:positions.get(el.dataset.to)}));fleetHead=null;fleets=[];
  }
  const head=board.querySelector('.fleet-layer')?.firstElementChild;
  if(head!==fleetHead){fleetHead=head;fleets=[...board.querySelectorAll('.map-fleet')];}
  for(const n of nodes){
    const o=motion?nodeOffset(n.id,time):{x:0,y:0};n.p.dx=o.x;n.p.dy=o.y;n.p.x=n.x+o.x/16;n.p.y=n.y+o.y/10;
    // The layout never changes during animation: individual transforms compose
    // with the centering transform and avoid relaying out all labels each frame.
    n.el.style.translate=`${o.x.toFixed(3)}px ${o.y.toFixed(3)}px`;
  }
  for(const {el,a,b}of lines){
    if(!a||!b)continue;el.setAttribute('x1',a.x);el.setAttribute('y1',a.y);el.setAttribute('x2',b.x);el.setAttribute('y2',b.y);
  }
  for(const el of fleets){const p=positions.get(el.dataset.location),node=nodes.find(n=>n.id===el.dataset.location);if(p&&node){el.style.left=node.x+'%';el.style.top=node.y+'%';el.style.translate=`${p.dx.toFixed(3)}px ${p.dy.toFixed(3)}px`;}}
}
