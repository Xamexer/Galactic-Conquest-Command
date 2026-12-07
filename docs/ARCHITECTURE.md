# Architecture

Command is a local web application and a Windows game-session bridge.

| Path | Responsibility |
| --- | --- |
| `src/shared/console.js` | One-screen UI, dialogs, turn phases and controller navigation |
| `src/shared/localization.js` | English/German presentation without changing saved IDs or historical event data |
| `src/shared/engine.js` | Public entry point to the current campaign engine |
| `src/shared/engine-v*.js` | Versioned rules and compatibility for older saves |
| `src/shared/map-catalog.js` | Ground/orbital mission inventory and explicit deep-space fallback |
| `src/shared/mission-decks.js` | Saved shuffled ground-location cycles |
| `src/shared/gamepad.js` | Captain ownership, reconnection and input neutralization |
| `src/shared/atmosphere*.js` | WebGL galaxy distortion and fog preferences |
| `src/shared/unit-viewer.js` | Three.js model previews, loaded from local extraction |
| `server.mjs` | Loopback HTTP API, serialized mutations and JSON persistence |
| `src/server/bridge.mjs` | Private Nucleus profiles, generated handlers, Lua payloads and native receipts |
| `src/server/warm-runtime.mjs` | Persistent-process waiting map and requested map rotation |
| `integration/ControllerHost.cs` | Stable device GUIDs and live XInput slots |
| `integration/GC.Launcher.cs` | Nucleus lifecycle, controller binding and window/focus management |
| `integration/*.lua` | Actual team/class/reserve configuration and result reporting |
| `integration/probes/` | Scoped native helper and integration probes |

No database, frontend framework, npm runtime dependency or external service is required. Three.js is vendored with its license. Node.js serves assets, accepts authenticated local mutations and stores settings/saves under `.local`.

The renderer localizes visible text and accessibility attributes. Canonical engine data remains stable so changing language does not rewrite a campaign or break native receipt matching. Numeric formatting follows the selected language. BF2's own language remains controlled by its installation.

## Asset locations

- `assets/artwork/atlases/`: the galaxy, nebula, location artwork and original source atlases. Atlases contain multiple images in a single file.
- `assets/artwork/planets/` and `assets/artwork/fleets/`: individual map icons. The game loads these directly, so they can be edited independently without affecting neighbouring sprites.
- `assets/units/`: faction emblems and locally extracted unit models and textures. The extracted models are generated during setup and are not distributed in the repository.
- `assets/audio/`: local background music and extracted sound effects; these files are not distributed in the repository.
- `docs/images/`: the project logo and README screenshots; these are documentation images rather than game graphics.

## Battle lifecycle

1. Validate the selected mission, controller identities and saved Nucleus profile.
2. Build per-instance Lua 5.0 resources and private control-profile copies.
3. Launch the private Nucleus runtime, retaining its tested XInput isolation.
4. Wait for actual loaded/profile receipts from every instance.
5. Accept the host result with the correct session identity, once.
6. Apply persistent losses, ownership and reward changes to the campaign.
7. Either close the managed session, or park its processes hidden/muted on an inert waiting map until a later explicitly confirmed battle.

Persistent rotation checks the original executable hash and native function prologues. The helper accepts only exact project-owned instance paths. Changing campaign, player count, layout or controller mapping invalidates reuse. A cold start remains the fallback when the native helper cannot be built or the EXE is unsupported.

Original LVLs and profiles are read-only inputs. Generated hooks, private camera adjustments, receipts and caches stay in `.local`. Nucleus and game binaries are not distributed. Runtime Nucleus adaptation retains upstream attribution.

## Development and compatibility

`npm test` exercises rules, save migration, input ownership, mission selection, native Lua behavior and session proofs. Tests requiring proprietary local media or installed Nucleus assemblies explicitly skip when those inputs are absent. `npm run check` validates distributable code/assets; `--local-assets` adds the full local preview/media inventory.

Historical engine modules are intentionally retained for save compatibility. Older working notes, extracted binaries, saves and machine configuration are excluded from the repository.
