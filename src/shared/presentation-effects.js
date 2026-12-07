export function flightSample(start,end,progress){
  const t=Math.max(0,Math.min(1,progress)),ease=t*t*(3-2*t),dx=end.x-start.x,dy=end.y-start.y,distance=Math.hypot(dx,dy)||1,arc=Math.sin(t*Math.PI)*Math.min(18,distance*.07);
  return {x:start.x+dx*ease-dy/distance*arc,y:start.y+dy*ease+dx/distance*arc,heading:Math.atan2(dy,dx)*180/Math.PI+45};
}
export class MapEffects{
  constructor(ctx,viewport){this.ctx=ctx;this.viewport=viewport;this.particles=[];this.shots=[];this.frame=0;}
  start(){if(!this.frame&&this.ctx)this.frame=requestAnimationFrame(t=>this.draw(t));}
  burst(x,y,count=35){
    const at=performance.now();for(let i=0;i<count;i++){const angle=Math.random()*Math.PI*2,speed=25+Math.random()*120;this.particles.push({x,y,dx:Math.cos(angle)*speed,dy:Math.sin(angle)*speed,r:1+Math.random()*2.5,at,life:450+Math.random()*500});}
    this.particles=this.particles.slice(-160);this.start();
  }
  skirmish(anchor){
    const at=performance.now();for(let i=0;i<5;i++)this.shots.push({anchor,at:at+i*170,duration:210,angle:i*Math.PI*.77,radius:48+i%2*16,color:i%2?'#ff705e':'#8ad9ff',hit:false});this.start();
  }
  draw(time){
    this.frame=0;const c=this.ctx,{width,height}=this.viewport();c.clearRect(0,0,width,height);c.globalCompositeOperation='lighter';
    this.shots=this.shots.filter(s=>time<s.at+s.duration+120);
    for(const s of this.shots){const t=(time-s.at)/s.duration;if(t<0)continue;const p=s.anchor();if(!p)continue;
      if(t<1){const r=s.radius*(1-t),dx=Math.cos(s.angle),dy=Math.sin(s.angle);c.strokeStyle=s.color;c.lineWidth=2;c.shadowBlur=7;c.shadowColor=s.color;c.beginPath();c.moveTo(p.x+dx*(r+13),p.y+dy*(r+13));c.lineTo(p.x+dx*r,p.y+dy*r);c.stroke();}
      else if(!s.hit){s.hit=true;this.burst(p.x+Math.cos(s.angle)*9,p.y+Math.sin(s.angle)*9,14);}
    }
    c.shadowBlur=0;this.particles=this.particles.filter(p=>time-p.at<p.life);
    for(const p of this.particles){const t=(time-p.at)/1000,a=1-(time-p.at)/p.life;c.fillStyle=`rgba(255,${Math.round(115+a*120)},70,${a})`;c.beginPath();c.arc(p.x+p.dx*t,p.y+p.dy*t,p.r*a,0,Math.PI*2);c.fill();}
    c.globalCompositeOperation='source-over';if(this.particles.length||this.shots.length)this.start();
  }
}
