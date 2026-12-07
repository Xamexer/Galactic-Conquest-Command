import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import * as old from '../src/shared/engine-v7.js';
import * as current from '../src/shared/engine-v8.js';
const results=[];
const project=s=>({round:s.round,active:s.active,phase:s.phase,winner:s.winner,teams:s.teams,worlds:s.worlds,fleets:s.fleets,turnNumber:s.turnNumber,victoryHold:s.victoryHold});
for(const [file,E]of [['baseline-v7-final.json',old],['trial-b-full.json',current]]){
  const report=JSON.parse(await fs.readFile('.local/balance/'+file,'utf8'));
  for(const game of report.games.filter(g=>g.final&&g.trace.length)){
    let s=E.createCampaign({era:game.era,playerCount:game.playerCount,settings:game.final.settings}),actions=0;
    for(const recorded of game.trace){
      const {round,nova,type,...extra}=recorded;
      if(type==='simulated-battle'){
        assert.equal(s.battle.kind,recorded.kind);assert.equal(s.battle.target,recorded.target);
        s=E.resolveBattle(s,{battleId:s.battle.id,winner:recorded.winner,source:'manual',tickets0:recorded.winner===0?recorded.survivors:0,tickets1:recorded.winner===1?recorded.survivors:0});
      }else s=E.applyAction(s,{...extra,type,revision:s.revision});
      E.validateCampaign(s);actions++;
    }
    assert.deepEqual(project(s),project(game.final));results.push({file,index:game.index,actions,winner:s.winner,round:s.round});console.log(`Verified ${file} #${game.index+1}: ${actions} legal transitions`);
  }
}
await fs.writeFile('.local/balance/trace-audit.json',JSON.stringify({verified:true,games:results.length,transitions:results.reduce((n,r)=>n+r.actions,0),results},null,2));
