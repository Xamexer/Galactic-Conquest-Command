// Two scheduled AudioBufferSources overlap at each loop boundary. Timers only
// schedule ahead; the audio clock determines the actual transition.
export class CommandAudio {
  constructor({enabled=true,volume=.22,effects=.28,crossfade=1.6}={}){
    Object.assign(this,{enabled,volume,effects,crossfade});this.active=true;this.context=null;this.buffers=new Map();this.sources=new Set();this.lastEvent=new Map();this.ready=null;this.disposed=false;this.musicStart=0;this.nextStart=0;this.timer=null;
  }
  async init(){
    if(this.disposed)return false;
    if(!this.context){const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;if(!Audio)return false;this.context=new Audio();this.master=this.context.createGain();this.master.gain.value=0;this.master.connect(this.context.destination);this.musicGain=this.context.createGain();this.musicGain.gain.value=this.volume;this.musicGain.connect(this.master);this.sfxGain=this.context.createGain();this.sfxGain.gain.value=this.effects;this.sfxGain.connect(this.master);this.ready=this.load();}
    // Autoplay denial must never hold up controller/menu actions. A later trusted
    // gesture can resume the same context without replaying old button sounds.
    if(this.context.state==='suspended')this.context.resume().catch(()=>{});
    await this.ready;this.sync();return this.context.state==='running';
  }
  async load(){
    const ctx=this.context;
    const decode=async url=>{const r=await fetch(url);if(!r.ok)throw new Error('Audio '+r.status);return ctx.decodeAudioData(await r.arrayBuffer());};
    this.manifest=await fetch('/assets/audio/manifest.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null);
    const work=[decode('/assets/audio/bg.mp3').then(b=>this.music=b).catch(()=>{}),...Object.entries(this.manifest?.files||{}).map(([id,entry])=>decode('/assets/audio/'+entry.file).then(b=>this.buffers.set(id,b)).catch(()=>{}))];await Promise.all(work);
    if(this.disposed)return;
    if(this.music){this.nextStart=ctx.currentTime+.08;this.schedule();this.timer=setInterval(()=>this.schedule(),1000);}
  }
  schedule(){
    if(this.disposed||!this.music||!this.context)return;
    const ctx=this.context,cross=Math.min(this.crossfade,this.music.duration/4);
    // Keep the next transition on the audio clock even when the tab is hidden.
    while(this.nextStart<ctx.currentTime+this.music.duration){
      const at=Math.max(this.nextStart,ctx.currentTime+.02),source=ctx.createBufferSource(),envelope=ctx.createGain(),end=at+this.music.duration;
      source.buffer=this.music;source.connect(envelope);envelope.connect(this.musicGain);envelope.gain.setValueAtTime(0,at);envelope.gain.linearRampToValueAtTime(1,at+cross);envelope.gain.setValueAtTime(1,end-cross);envelope.gain.linearRampToValueAtTime(0,end);source.start(at);source.stop(end+.01);this.sources.add(source);source.onended=()=>{this.sources.delete(source);source.disconnect();envelope.disconnect();};this.nextStart=at+this.music.duration-cross;
    }
  }
  sync(){if(!this.context||this.disposed)return;this.master.gain.setTargetAtTime(this.enabled&&this.active?1:0,this.context.currentTime,.22);}
  async toggle(){this.enabled=!this.enabled;await this.init();this.sync();return this.enabled;}
  setActive(active){this.active=!!active;this.sync();}
  setEnabled(enabled){this.enabled=!!enabled;this.sync();}
  async play(event){
    if(!this.enabled||!this.active||this.disposed)return;
    const previous=this.lastEvent.get(event)||0,now=performance.now();if(now-previous<(['move','select'].includes(event)?65:100))return;this.lastEvent.set(event,now);
    await this.init();if(!this.enabled||!this.active||this.disposed||this.context?.state!=='running'||performance.now()-now>700)return;
    const id=this.manifest?.events?.[event]||event,buffer=this.buffers.get(id);if(!buffer)return;
    const source=this.context.createBufferSource();source.buffer=buffer;source.connect(this.sfxGain);source.start();source.onended=()=>source.disconnect();
  }
  async combat(){
    if(!this.enabled||!this.active||this.disposed)return;const requested=performance.now();await this.init();
    if(!this.enabled||!this.active||this.context?.state!=='running'||performance.now()-requested>700)return;
    const ctx=this.context,at=ctx.currentTime+.02;
    for(let i=0;i<3;i++){const tone=ctx.createOscillator(),gain=ctx.createGain(),start=at+i*.17;tone.type='sawtooth';tone.frequency.setValueAtTime(1100-i*90,start);tone.frequency.exponentialRampToValueAtTime(170,start+.085);gain.gain.setValueAtTime(.11,start);gain.gain.exponentialRampToValueAtTime(.001,start+.10);tone.connect(gain);gain.connect(this.sfxGain);tone.start(start);tone.stop(start+.11);tone.onended=()=>{tone.disconnect();gain.disconnect();};}
    const buffer=ctx.createBuffer(1,Math.round(ctx.sampleRate*.25),ctx.sampleRate),samples=buffer.getChannelData(0);for(let i=0;i<samples.length;i++)samples[i]=(Math.random()*2-1)*(1-i/samples.length);
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();source.buffer=buffer;filter.type='lowpass';filter.frequency.value=380;gain.gain.setValueAtTime(.35,at+.42);gain.gain.exponentialRampToValueAtTime(.001,at+.67);source.connect(filter);filter.connect(gain);gain.connect(this.sfxGain);source.start(at+.42);source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};
  }
  dispose(){this.disposed=true;clearInterval(this.timer);for(const source of this.sources){try{source.stop();}catch{}}this.sources.clear();this.context?.close().catch(()=>{});this.buffers.clear();}
}
export const commandAudio=new CommandAudio();
