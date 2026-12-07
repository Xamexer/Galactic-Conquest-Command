import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const files=['app.js','server.mjs','src/shared/catalog.js','src/shared/galaxy-layout.js','src/shared/galaxy-view.js','src/shared/mod-content.js','src/shared/mission-health.js','src/shared/engine.js','src/shared/console.js','src/shared/gamepad.js','src/shared/icons.js','src/shared/unit-viewer.js','src/server/discovery.mjs','src/server/bridge.mjs','scripts/build-lvl.mjs'];
files.push('src/shared/engine-v4.js','src/shared/engine-v5.js','src/shared/engine-v6.js','src/shared/fleets.js','src/shared/map-catalog.js','src/shared/audio.js','src/shared/atmosphere.js','scripts/update-modpack.mjs','scripts/test-native-controllers.mjs');
files.push('src/shared/engine-v7.js','src/shared/mission-decks.js','src/shared/galaxy-motion.js','src/shared/galaxy-surface.js');
files.push('src/shared/engine-v16.js','src/shared/engine-v15.js','src/shared/engine-v14.js','src/shared/atmosphere-settings.js','src/shared/combat-rules.js','src/shared/engine-v13.js','src/shared/engine-v12.js','src/shared/menu-navigation.js','src/shared/presentation-effects.js','src/shared/engine-v11.js','src/shared/engine-v10.js','src/shared/campaign-size.js','src/shared/campaign-duration-data.js','scripts/calibrate-duration.mjs','src/shared/engine-v9.js','src/shared/engine-v8.js','src/shared/balance.js','scripts/simulate-campaign.mjs','scripts/analyze-balance.mjs');
files.push('scripts/native-probe-utils.mjs','scripts/probe-warm-runtime.mjs');
files.push('src/server/camera-fix.mjs','src/server/game-audio.mjs','src/server/warm-runtime.mjs','scripts/test-warm-nucleus.mjs');
files.push('scripts/test-warm-production.mjs');
files.push('scripts/test-warm-network.mjs','src/shared/localization.js','scripts/setup.mjs','scripts/prepare-previews.mjs');
for(const file of files)execFileSync(process.execPath,['--check',file],{stdio:'inherit'});
for(const asset of ['galaxy-v4.png','orbital-planets.png','surface-atlas.png','fleets-v5.png','sectors-v5.png','nebula.png'])await fs.access(path.join('assets/artwork/atlases',asset));
await fs.access('galaxy-v5.css');
await fs.access('galaxy-v7.css');await fs.access('assets/artwork/atlases/tatooine-locations-v7.png');
for(const file of ['assets/artwork/planets/death-star.png','assets/artwork/planets/umbara.png','assets/artwork/atlases/deathstar-interior-v5.png','assets/artwork/atlases/umbara-surface-v5.png'])await fs.access(file);
for(const kind of ['planet','fleet'])for(let i=0;i<16;i++)await fs.access(`assets/artwork/${kind==='planet'?'planets':'fleets'}/${kind}-${String(i).padStart(2,'0')}.png`);
const {FACTIONS,MOD_UNITS}=await import('../src/shared/catalog.js');
if(process.argv.includes('--local-assets')){
for(const f of Object.values(FACTIONS))for(const model of f.models)await fs.access(`assets/units/${f.code}/${model}.glb`);
for(const u of MOD_UNITS)await fs.access(`assets/units/${u.folder}/${u.model}.glb`);
const previews=JSON.parse(await fs.readFile('assets/mission-unit-previews.json'));for(const factions of Object.values(previews))for(const roles of Object.values(factions))for(const u of Object.values(roles))await fs.access(`assets/units/${u.folder}/${u.model}.glb`);
}
console.log('Syntax and distributable graphics checked.'+(process.argv.includes('--local-assets')?' Local unit models checked.':''));
