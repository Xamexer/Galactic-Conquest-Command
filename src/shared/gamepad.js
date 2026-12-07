// Standard Xbox-style gamepad mapping. Input is routed only from the active team captain.
export function commandInputEnabled({focused,hidden,battleStarted,sessionStatus,foreground}){
  return focused&&!hidden&&!(battleStarted&&['starting','running','stopping'].includes(sessionStatus))&&(!foreground||/^(msedge|chrome|firefox|brave)$/i.test(foreground));
}
export class GamepadMenu {
  constructor({owner,claimed,onPress,onDirection,onStick,onClaim,onRecovery,getPads,enabled}){Object.assign(this,{owner,claimed,onPress,onDirection,onStick,onClaim,onRecovery,getPads,enabled});this.previous=new Map();this.wasNeutral=new Map();this.neutralRequired=new Set();this.nextDirection=0;this.lastPadKeys=null;this.frame=requestAnimationFrame(t=>this.poll(t));}
  poll(time){
    const dt=Math.max(0,Math.min(.05,(time-(this.lastTime??time))/1000));this.lastTime=time;
    const pads=this.getPads?this.getPads():[...(navigator.getGamepads?.()||[])].filter(Boolean);
    const enabled=this.enabled?.()??true,owner=this.owner(),ownerKey=JSON.stringify(owner),changedOwner=this.lastOwner!==undefined&&this.lastOwner!==ownerKey;
    this.repeats||=new Map();if(!enabled||changedOwner)this.repeats.clear();
    const returning=enabled&&this.wasEnabled===false;
    if(!enabled||returning||changedOwner){this.nextDirection=0;this.lastDirection=null;}
    const frames=pads.map(pad=>{
      const key=pad.id?.startsWith('native:')?pad.id:`browser:${pad.index}:${pad.id||''}`,prev=this.previous.get(key)||[],now=pad.buttons.map(b=>b.pressed);
      const neutral=!now.some(Boolean)&&!pad.axes.some(axis=>Math.abs(axis)>.48);
      const reconnected=this.lastPadKeys!==null&&!this.lastPadKeys.has(key);
      if(!enabled||returning||reconnected||changedOwner&&this.wasNeutral.get(key)===false)this.neutralRequired.add(key);
      if(neutral)this.neutralRequired.delete(key);
      this.wasNeutral.set(key,neutral);
      return {pad,key,prev,now,neutral,canInput:enabled&&!this.neutralRequired.has(key)};
    });
    const owners=Array.isArray(owner)?owner:[owner],matches=pad=>owners.some(id=>typeof id==='string'?pad.id===id:pad.index===id);
    const hasOwner=owner!==null&&owner!==undefined,ownerPresent=!hasOwner||owners.every(id=>pads.some(pad=>typeof id==='string'?pad.id===id:pad.index===id));
    // Recovery is the only command accepted from another controller while the
    // assigned captain is absent. Consume the complete transition frame so a
    // held confirm on a second pad cannot immediately assign or close the dialog.
    const recovery=hasOwner&&!ownerPresent&&this.onRecovery&&frames.find(f=>f.canInput&&f.now[9]&&!f.prev[9]);
    if(recovery){
      this.nextDirection=0;this.lastDirection=null;
      for(const f of frames)if(!f.neutral)this.neutralRequired.add(f.key);
      this.onRecovery(recovery.pad);
    }else for(const {pad,key,prev,now,canInput} of frames){
      const newButton=now.findIndex((v,i)=>v&&!prev[i]);
      if(canInput&&newButton===0&&this.onClaim?.(pad))continue;
      const allowed=canInput&&(owner===null?pad.index===(pads[0]?.index):matches(pad));
      if(allowed){for(const [key,index] of Object.entries({accept:0,back:1,detail:2,fleet:3,previous:4,next:5,sectionPrevious:6,sectionNext:7,pause:9})){if(now[index]&&!prev[index]&&(!(index===6||index===7)||!(now[6]&&now[7])))this.onPress(key,pad);}
        const rawX=pad.axes[0]||0,rawY=pad.axes[1]||0,magnitude=Math.hypot(rawX,rawY),strength=Math.min(1,Math.max(0,(magnitude-.22)/.78)),x=magnitude?rawX/magnitude*strength:0,y=magnitude?rawY/magnitude*strength:0;
        const dpad=now[12]?'up':now[13]?'down':now[14]?'left':now[15]?'right':null,consumed=!dpad&&this.onStick?.({x,y},dt,pad);
        let dir=dpad||(!consumed&&strength>.32?Math.abs(x)>Math.abs(y)?x>0?'right':'left':y>0?'down':'up':null);
        const repeat=this.repeats.get(key)||{next:0,last:null};if(dir&&time>=repeat.next){this.onDirection(dir,pad);repeat.next=time+(repeat.last===dir?155:300);repeat.last=dir;}if(!dir){repeat.last=null;repeat.next=0;}this.repeats.set(key,repeat);
      }
    }
    const currentKeys=new Set(frames.map(f=>f.key));
    for(const key of this.previous.keys())if(!currentKeys.has(key)){this.previous.delete(key);this.wasNeutral.delete(key);this.neutralRequired.delete(key);this.repeats.delete(key);}
    for(const f of frames)this.previous.set(f.key,f.now);
    this.lastPadKeys=currentKeys;
    this.wasEnabled=enabled;this.lastOwner=ownerKey;
    this.frame=requestAnimationFrame(t=>this.poll(t));
  }
  suspend(){this.wasEnabled=false;this.nextDirection=0;this.lastDirection=null;this.repeats?.clear();}
  destroy(){cancelAnimationFrame(this.frame);}
}
export function focusDirection(container,direction,{current:specified,focus=true}={}){
  const els=[...container.querySelectorAll('[data-pad]:not(:disabled)')].filter(el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');if(!els.length)return null;
  const active=specified===undefined?document.activeElement:specified,current=els.includes(active)?active:null;if(!current){if(focus)els[0].focus();return els[0];}
  const r=current.getBoundingClientRect(),cx=r.x+r.width/2,cy=r.y+r.height/2;
  const vector=typeof direction==='object'?direction:{x:direction==='right'?1:direction==='left'?-1:0,y:direction==='down'?1:direction==='up'?-1:0};
  const vertical=typeof direction==='string'&&['up','down'].includes(direction);
  const candidates=els.filter(el=>el!==current).map(el=>{const b=el.getBoundingClientRect(),x=b.x+b.width/2-cx,y=b.y+b.height/2-cy,primary=x*vector.x+y*vector.y,cross=Math.abs(x*vector.y-y*vector.x),distance=Math.hypot(x,y),overlap=Math.min(r.x+r.width,b.x+b.width)-Math.max(r.x,b.x),sameColumn=vertical&&overlap>6;return {el,primary,cross,sameColumn,alignment:distance?primary/distance:0,score:primary+(sameColumn?0:cross*4)};}).filter(v=>v.primary>6&&(v.sameColumn||v.alignment>=.75)).sort((a,b)=>a.score-b.score||a.cross-b.cross);
  if(candidates[0]){const el=candidates[0].el;if(focus)el.focus({preventScroll:true});el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'smooth'});return el;}return null;
}
