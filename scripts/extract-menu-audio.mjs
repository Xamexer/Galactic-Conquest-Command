// Read-only BF2 PC PCM16 extraction. Format reference: phantom567459/SoundFMVextractor.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const game=process.argv[2]||'D:/Spiele/SteamLibrary/steamapps/common/Star Wars Battlefront II Classic/GameData';
const source=path.join(game,'data/_lvl_pc/sound/common.bnk'),bytes=await fs.readFile(source),out=path.join(root,'assets/audio');
await fs.mkdir(out,{recursive:true});
const hash=name=>{let h=2166136261;for(const byte of Buffer.from(name))h=Math.imul(h^(byte|0x20),16777619)>>>0;return h;};
const wanted=new Map(['ui_menuMove','ui_menuBack','ui_cancel','ui_planetzoom','brnbeep1','whooshl3','whooshr3'].map(n=>[hash(n),n]));
const marker=Buffer.from([0x5c,0xd9,0xa0,0x23]),dataMarker=Buffer.from([0xa5,0xe2,0x72,0xd8]);
let header=bytes.indexOf(marker),cursor=bytes.indexOf(dataMarker)+8;
if(header<0||cursor<8)throw new Error('Unsupported bank header.');
const manifest={source:'GameData/data/_lvl_pc/sound/common.bnk',sourceSha256:crypto.createHash('sha256').update(bytes).digest('hex'),formatReference:'https://github.com/phantom567459/SoundFMVextractor',files:{},events:{move:'ui_menuMove',select:'ui_menuMove',accept:'brnbeep1',confirm:'brnbeep1',back:'ui_menuBack',cancel:'ui_menuBack',error:'ui_cancel',phase:'whooshl3',handoff:'whooshr3',win:'brnbeep1',lose:'ui_cancel',capture:'ui_planetzoom',launch:'ui_planetzoom'}};
while((header=bytes.indexOf(marker,header+1))>=0){
  const size=bytes.readUInt32LE(header+4),rate=bytes.readUInt32LE(header-4),name=wanted.get(bytes.readUInt32LE(header-12)),skip=bytes.readUInt32LE(header+24)===0x7d268157;
  if(skip)continue;
  if(cursor+size>bytes.length)throw new Error('Truncated PCM bank.');
  if(name){
    const data=bytes.subarray(cursor,cursor+size),wav=Buffer.alloc(44+size);wav.write('RIFF');wav.writeUInt32LE(36+size,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(size,40);data.copy(wav,44);
    await fs.writeFile(path.join(out,name+'.wav'),wav);manifest.files[name]={file:name+'.wav',sourceOffset:cursor,bytes:size,sampleRate:rate,channels:1,duration:size/(2*rate),sha256:crypto.createHash('sha256').update(data).digest('hex')};
  }
  cursor+=size;
}
if(Object.keys(manifest.files).length!==wanted.size)throw new Error('Expected menu samples were not found.');
await fs.writeFile(path.join(out,'manifest.json'),JSON.stringify(manifest,null,2));
console.log(JSON.stringify({extracted:Object.keys(manifest.files),directory:path.relative(root,out)}));
