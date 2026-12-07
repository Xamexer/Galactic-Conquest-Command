// Offline only: export modeled counts, never measured BF2 durations.
import fs from 'node:fs/promises';
const counts=[4,6,8,12,18],profiles={standard:{},fast:{}};
for(const tempo of ['standard','fast'])for(const count of counts){
  const report=JSON.parse(await fs.readFile(`.local/balance/v11-${tempo==='fast'?'fast':'size'}-${count}.json`));
  if(report.engine!=='src/shared/engine-v11.js'||report.parameters.worldCount!==count||report.summary.games!==150||report.summary.errors.length||report.games.some(g=>g.worldCount!==count)||(report.parameters.tickets??150)!==(tempo==='fast'?100:150)||(report.parameters.spacePoints??180)!==(tempo==='fast'?120:180))throw Error(`Invalid calibration: ${tempo}/${count}`);
  profiles[tempo][count]=report.games.map(g=>[g.metrics.battleRounds.length,g.turns,g.complete?1:0]);
}
const source=`// Generated from 1,500 V11 engine simulations (750 per actual reserve/score preset).\n// Samples: [modeled battles, team turns, finished before round 80].\n// Unfinished campaigns remain censored. Native BF2 durations are assumptions.\nexport const DURATION_SAMPLES=${JSON.stringify(profiles.standard)};\nexport const FAST_DURATION_SAMPLES=${JSON.stringify(profiles.fast)};\n`;
await fs.writeFile('src/shared/campaign-duration-data.js',source);
console.log('Exported 1,500 V11 modeled campaign samples.');
