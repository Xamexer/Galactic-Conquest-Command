// One quiet soundtrack per team; keep every local player's effects audible.
export function gameAudio(state,playerIndex){
  const captain=playerIndex===0||playerIndex===state.playerCount/2;
  return {music:captain?1:0,sfx:5,speech:5,battleSpeech:4,total:8};
}
