// Map transforms follow every display frame. Stars run at 24 fps, GPU fog at 30.
// Hidden pages and the running BF2 view suspend the animation loop.
import {moveGalaxy,fogPlanets} from './galaxy-motion.js';
import {galaxySurface} from './galaxy-surface.js';
import {loadAtmosphere,normalizeAtmosphere} from './atmosphere-settings.js';
let atmospherePreferences=loadAtmosphere(localStorage);
export function setAtmospherePreferences(value){atmospherePreferences=normalizeAtmosphere(value);localStorage.setItem('gc-atmosphere',JSON.stringify(atmospherePreferences));resume();}
const STAGE={width:1600,height:1000};
let surfaceCanvas,surface,fogCanvas,fogSurface,lastSurface=0;
let meterAt=0,meterFrames=0,meterLast=0,meterGaps=[];
let canvas,ctx,disk,diskCtx,observer,classObserver,media,started=false,frame=0,lastFrame=0,lastTime=0,width=0,height=0,nextMeteor=0,meteor=null;
const foregroundStars=Array.from({length:190},()=>({x:70+Math.random()*1460,y:70+Math.random()*860,r:.75+Math.random()*1.5,phase:Math.random()*Math.PI*2,alpha:.35+Math.random()*.5}));
const stars=Array.from({length:120},()=>({x:Math.random(),y:Math.random(),radius:.35+Math.random()*.85,alpha:.15+Math.random()*.48,phase:Math.random()*Math.PI*2,speed:.0006+Math.random()*.0015}));
const moving=()=>!document.body.classList.contains('no-motion')&&!media?.matches;
export function fitGalaxy(){const host=document.querySelector('#galaxy');if(!host)return 0;const scale=Math.max(0,Math.min(host.clientWidth/STAGE.width,host.clientHeight/STAGE.height));host.style.setProperty('--map-scale',String(scale));const next=host.querySelector('.disk-stars');if(next!==disk){disk=next;diskCtx=disk?.getContext('2d');drawDisk(performance.now(),moving());}const gpu=host.querySelector('.galaxy-surface');if(gpu!==surfaceCanvas){surface?.dispose();surfaceCanvas=gpu;surface=galaxySurface(gpu,{preferences:()=>atmospherePreferences});lastSurface=0;}const fog=host.querySelector('.galaxy-fog-surface');if(fog!==fogCanvas){fogSurface?.dispose();fogCanvas=fog;fogSurface=galaxySurface(fog,{fogOnly:true,preferences:()=>atmospherePreferences,planets:fogPlanets});lastSurface=0;}moveGalaxy(performance.now(),moving());return scale;}
function drawDisk(time,motion){
  if(!diskCtx)return;const c=diskCtx;c.clearRect(0,0,1600,1000);
  for(const star of foregroundStars){const pulse=motion?.18+.82*(.5+.5*Math.sin(time*.0016+star.phase)):1;c.beginPath();c.fillStyle=`rgba(214,232,255,${star.alpha*pulse})`;c.arc(star.x,star.y,star.r*(.8+pulse*.45),0,Math.PI*2);c.fill();if(star.r>1.9){c.fillStyle=`rgba(175,210,255,${star.alpha*pulse*.14})`;c.beginPath();c.arc(star.x,star.y,star.r*3,0,Math.PI*2);c.fill();}}
  const cycle=time%18000;if(motion&&cycle<1150){const t=cycle/1150,x=230+t*650,y=155+t*200,g=c.createLinearGradient(x-145,y-45,x,y);g.addColorStop(0,'rgba(160,200,255,0)');g.addColorStop(1,`rgba(225,240,255,${Math.sin(t*Math.PI)*.9})`);c.strokeStyle=g;c.lineWidth=2.2;c.beginPath();c.moveTo(x-145,y-45);c.lineTo(x,y);c.stroke();}
}
function noiseTexture(){
  const tile=document.createElement('canvas');tile.width=256;tile.height=128;const c=tile.getContext('2d');if(!c)return '';const image=c.createImageData(tile.width,tile.height);
  const hash=(x,y)=>{let n=Math.imul(x+37,374761393)^Math.imul(y+29,668265263);n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967295;};
  const smooth=t=>t*t*(3-2*t),sample=(x,y)=>{const ix=Math.floor(x),iy=Math.floor(y),u=smooth(x-ix),v=smooth(y-iy),a=hash(ix,iy)*(1-u)+hash(ix+1,iy)*u,b=hash(ix,iy+1)*(1-u)+hash(ix+1,iy+1)*u;return a*(1-v)+b*v;};
  for(let y=0;y<tile.height;y++)for(let x=0;x<tile.width;x++){let n=0,weight=0;for(let octave=0;octave<3;octave++){const factor=2**octave,w=1/factor;n+=sample(x/64*factor,y/64*factor)*w;weight+=w;}const i=(y*tile.width+x)*4;image.data[i]=117;image.data[i+1]=120;image.data[i+2]=125;image.data[i+3]=Math.max(0,(n/weight-.22)*190);}
  c.putImageData(image,0,0);return tile.toDataURL('image/png');
}
function draw(time,force=false){
  frame=0;if(!ctx||document.hidden)return;
  if(!force){
    if(meterLast)meterGaps.push(time-meterLast);meterLast=time;meterFrames++;
    if(!meterAt)meterAt=time;
    if(time-meterAt>=1500){const board=document.querySelector('.galaxy-board');if(board){meterGaps.sort((a,b)=>a-b);board.dataset.motionFps=String(Math.round(meterFrames*1000/(time-meterAt)));board.dataset.motionFrameP95=String(Math.round(meterGaps[Math.floor(meterGaps.length*.95)]||0));}meterAt=time;meterFrames=0;meterGaps=[];}
  }
  const motion=moving();moveGalaxy(time,motion);
  if(force||time-lastSurface>=1000/30){surface?.render(motion?time:0);fogSurface?.render(motion?time:0);lastSurface=time;}
  if(!force&&time-lastFrame<1000/24){if(motion)frame=requestAnimationFrame(draw);return;}lastFrame=time;
  drawDisk(time,motion);
  const seconds=lastTime?Math.min(.08,(time-lastTime)/1000):0;lastTime=time;ctx.clearRect(0,0,width,height);
  for(const star of stars){if(motion){star.x=(star.x+seconds*star.speed)%1;star.y=(star.y+seconds*star.speed*.19)%1;}const twinkle=motion ? .8+.2*Math.sin(time*.0007+star.phase) : 1;ctx.fillStyle=`rgba(189,215,240,${star.alpha*twinkle})`;ctx.beginPath();ctx.arc(star.x*width,star.y*height,star.radius,0,Math.PI*2);ctx.fill();}
  if(motion){
    if(!nextMeteor)nextMeteor=time+12000+Math.random()*14000;
    if(!meteor&&time>nextMeteor){meteor={at:time,x:width*(.1+Math.random()*.72),y:height*(.08+Math.random()*.48),vx:250+Math.random()*170,vy:95+Math.random()*90,life:700+Math.random()*450};nextMeteor=time+16000+Math.random()*18000;}
    if(meteor){const progress=(time-meteor.at)/meteor.life,t=(time-meteor.at)/1000;if(progress>=1)meteor=null;else{const x=meteor.x+meteor.vx*t,y=meteor.y+meteor.vy*t,fade=Math.sin(progress*Math.PI)*.7,dx=meteor.vx*.2,dy=meteor.vy*.2,gradient=ctx.createLinearGradient(x-dx,y-dy,x,y);gradient.addColorStop(0,'rgba(130,180,235,0)');gradient.addColorStop(1,`rgba(221,237,255,${fade})`);ctx.strokeStyle=gradient;ctx.lineWidth=1.15;ctx.beginPath();ctx.moveTo(x-dx,y-dy);ctx.lineTo(x,y);ctx.stroke();}}
    frame=requestAnimationFrame(draw);
  }
}
function resume(){cancelAnimationFrame(frame);frame=0;lastTime=0;meterAt=0;meterLast=0;meterFrames=0;meterGaps=[];if(!document.hidden&&!document.body.classList.contains('battle-running'))draw(performance.now(),true);}
export function resizeAtmosphere(){
  fitGalaxy();if(!canvas||!ctx)return;
  width=window.innerWidth;height=window.innerHeight;const dpr=Math.min(window.devicePixelRatio||1,1.5);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);resume();
}
export function startAtmosphere(){
  if(started){fitGalaxy();return stopAtmosphere;}
  canvas=document.querySelector('#stars');ctx=canvas?.getContext('2d');const host=document.querySelector('#galaxy');if(!ctx||!host)return ()=>{};started=true;media=matchMedia('(prefers-reduced-motion: reduce)');
  const noise=noiseTexture();if(noise)host.style.setProperty('--fog-texture',`url("${noise}")`);
  observer=new ResizeObserver(fitGalaxy);observer.observe(host);let flags='';classObserver=new MutationObserver(()=>{const next=[moving(),document.body.classList.contains('battle-running')].join();if(next!==flags){flags=next;resume();}});classObserver.observe(document.body,{attributes:true,attributeFilter:['class']});
  window.addEventListener('resize',resizeAtmosphere);document.addEventListener('visibilitychange',resume);media.addEventListener('change',resume);resizeAtmosphere();return stopAtmosphere;
}
export function stopAtmosphere(){cancelAnimationFrame(frame);frame=0;observer?.disconnect();classObserver?.disconnect();window.removeEventListener('resize',resizeAtmosphere);document.removeEventListener('visibilitychange',resume);media?.removeEventListener('change',resume);started=false;meteor=null;nextMeteor=0;}
