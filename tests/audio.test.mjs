import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import {CommandAudio} from '../src/shared/audio.js';
function context(state='running'){
  const starts=[],ramps=[],targets=[],ctx={state,currentTime:10,destination:{},resume:()=>new Promise(()=>{}),close:async()=>{},
    createGain:()=>({connect(){},disconnect(){},gain:{value:0,setValueAtTime(v,t){ramps.push(['value',v,t]);},linearRampToValueAtTime(v,t){ramps.push(['ramp',v,t]);},setTargetAtTime(v,t,d){targets.push([v,t,d]);}}}),
    createBufferSource:()=>({connect(){},disconnect(){},start(t){starts.push(t);},stop(t){this.end=t;}})};return {ctx,starts,ramps,targets};
}
test('music loop starts its next source before the current source ends, on the audio clock',()=>{
  const f=context(),audio=new CommandAudio({crossfade:1.6});audio.context=f.ctx;audio.music={duration:20};audio.musicGain=f.ctx.createGain();audio.nextStart=10.08;audio.schedule();
  assert.equal(f.starts.length,2);assert.ok(Math.abs((f.starts[1]-f.starts[0])-18.4)<1e-8);
  assert.ok(f.ramps.some(([kind,value,time])=>kind==='ramp'&&value===0&&Math.abs(time-30.08)<1e-8));audio.dispose();
});
test('autoplay denial does not block init or queue a delayed menu sound',async()=>{
  const f=context('suspended'),audio=new CommandAudio();audio.context=f.ctx;audio.master=f.ctx.createGain();audio.ready=Promise.resolve();audio.buffers.set('accept',{});audio.lastEvent.set('accept',-1e6);
  const result=await Promise.race([audio.init(),new Promise(resolve=>setTimeout(()=>resolve('blocked'),150))]);assert.equal(result,false);
  await audio.play('accept');assert.deepEqual(f.starts,[]);audio.setActive(false);assert.equal(f.targets.at(-1)[0],0);audio.dispose();
});
test('native menu WAVs retain their audited PCM payloads and valid headers',async t=>{
  if(!await fs.stat(new URL('../assets/audio/manifest.json',import.meta.url)).catch(()=>null)){t.skip('Run setup to extract menu sounds from the local game');return;}
  const manifest=JSON.parse(await fs.readFile(new URL('../assets/audio/manifest.json',import.meta.url)));
  for(const entry of Object.values(manifest.files)){const bytes=await fs.readFile(new URL('../assets/audio/'+entry.file,import.meta.url));assert.equal(bytes.toString('ascii',0,4),'RIFF');assert.equal(bytes.readUInt32LE(4),bytes.length-8);assert.equal(bytes.readUInt16LE(20),1);assert.equal(bytes.readUInt32LE(24),entry.sampleRate);assert.equal(crypto.createHash('sha256').update(bytes.subarray(44)).digest('hex'),entry.sha256);}
});
