<p align="center"><img src="docs/images/logo.png" alt="Galactic Conquest Command" width="360"></p>

<h1 align="center">Galactic Conquest · Command</h1>

<p align="center"><strong>Plan the campaign on the couch. Fight the battles in Battlefront II.</strong><br>
A controller-first, local multiplayer Galactic Conquest companion for<br>
<em>Star Wars: Battlefront II (Classic, 2005)</em>.</p>

<p align="center">
<img src="https://img.shields.io/badge/Node.js-22%2B-5FA04E" alt="Node.js 22+">
<img src="https://img.shields.io/badge/platform-Windows_10%2F11-0078D4" alt="Windows">
<img src="https://img.shields.io/badge/local_multiplayer-1v1_%2F_2v2-D4B56E" alt="1v1 / 2v2">
<img src="https://img.shields.io/badge/UI-English_%2F_Deutsch-55AAFF" alt="English / German">
<a href="LICENSE"><img src="https://img.shields.io/badge/code-MIT-2EC4B6" alt="MIT license"></a>
</p>

## About the Project

The original Galactic Conquest made every Battlefront II match part of a larger war. Command brings that idea to a shared screen: two opposing teams move fleets, unlock classes, manage reserves and conquer a persistent galaxy together.

Command is **inspired by the original single-player Galactic Conquest, not a one-to-one recreation**. Its economy, fleet movement, persistent reserves, neutral expansion and battle choices are custom rules designed for local competitive multiplayer.

The campaign runs in a fullscreen browser window. When fleets clash, a private Nucleus Co-op session runs two or four copies of the actual 2005 game. Your faction, selected classes and campaign reserves follow you into battle. The result returns to the galaxy, where the campaign continues.

This is a local Windows companion, rather than a replacement game engine or an online matchmaking service. It requires your own game, mod installation and Nucleus setup.

## Preview

<p align="center"><a href="docs/images/galaxy-preview.mp4"><img src="docs/images/galaxy-preview.webp" alt="Animated galaxy map with the Felucia preview" width="1000"></a></p>

<p align="center"><a href="docs/images/galaxy-preview.mp4">Watch the 1440p preview video</a></p>

| Unlock your troops | Prepare a battle |
| --- | --- |
| ![Troop selection and galaxy map](docs/images/preparation.jpg) | ![Both captains choose their battle loadouts](docs/images/battle.jpg) |

## Features

- Local **1v1 or 2v2**, fixed controller seats and alternating team captains
- English by default; German available in **Display & audio → Language**
- Continue/new-game selection before loading a saved battle
- Clone Wars and Galactic Civil War campaigns
- Random, connected galaxy layouts with crossing-free routes and a closed loop
- Configurable location count, custom selection and a rough duration estimate
- Independent planet drift, moving routes, stars, fog and adjustable distortion
- Three ship tiers, persistent troop reserves, resupply, upgrades and upkeep
- Permanent class unlocks, per-battle loadouts and consumable bonuses
- Two captains choose their loadouts simultaneously
- Ground/orbital attack choices; combined or separate planetary battles
- Real BF2 splitscreen through a private Nucleus runtime
- Verified result receipts, autosaves, save export/import and archived campaigns
- Optional reuse of hidden, muted game instances between battles
- Xbox button prompts by default, with optional PlayStation symbols
- Locally extracted 3D class previews and menu sounds

## How to Play

Capture **every world and station** to win. Taking the enemy starting base alone does not end the campaign. Each team starts with one base and one frigate; other locations are neutral. A complete round contains one turn for each team.

| Phase | Your decisions |
| --- | --- |
| **Prepare** | Unlock classes, buy bonuses, build ships, upgrade hulls or resupply troops. |
| **Move fleets** | Select a ship, then an adjacent destination. Every eligible ship gets its own jump. |
| **Battle** | Both captains confirm a loadout, then fight the match in BF2. |
| **Handover** | Review the outcome and pass control to the opposing captain. |

Purchases are optional. Revisit preparation before ending your turn. New ships cannot move until the next complete round.

| Ship | Base reserves |
| --- | ---: |
| Corvette | 100 |
| Frigate | 150 |
| Cruiser | 240 |

Surviving ground reinforcements carry forward. Capturing a world leaves an occupation force behind. Controlled locations generate **Nova**; ships consume upkeep. Classes are unlocked once per team; bonuses are consumed when used.

Combined planetary battles are enabled by default. When an enemy ship defends its own world, the attacker chooses ground or space and one battle settles both. Ground defence uses the garrison plus half the defending ship's reserves. Disable combined battles to fight space first, then ground if necessary.

Aurek Relay, Vergence Station and Besh Shipyard are additional strategic nodes, each worth **20 Nova per round**. Fleet encounters use the planet-free space battle map. Tantive IV is an actual boarding map with corridor combat. [Detailed rules](docs/GAMEPLAY.md).

## Requirements

- **Windows 10 or 11**, **Node.js 22+**, and a modern Chromium browser
- Your own **Battlefront II Classic (2005)**; not the 2017 game or 2024 Classic Collection
- [Nucleus Co-op](https://www.splitscreen.me/docs/installation/) with the **Star Wars Battlefront 2 (Classic, 2005)** handler
- A saved, working two- or four-player Nucleus BF2 profile
- **Controllers are required:** two or four **XInput-compatible** controller outputs, one per player, for Nucleus splitscreen and Command's assigned player controls
- A configured BF2 Xbox controller profile, tested for movement, aiming and shooting
- **Tested and strongly recommended:** [Harrisonfog's Battlefront II Remaster modpack](https://www.moddb.com/mods/hd-graphics-mod/downloads/battlefront-2-remaster-installer-10) and the [Remaster DLC content](https://www.nexusmods.com/battlefront2/mods/1246), plus [Umbara](https://www.moddb.com/mods/realistic-maps-by-harrisonfog-rezzed/downloads/custom-map-umbara-capital-city-by-harrisonfog); see [installation](docs/INSTALLATION.md#game-and-mod-content)

Standard Xbox controllers are supported through XInput. For PlayStation controllers, we recommend [DS4Windows](https://github.com/ds4windowsapp/DS4Windows) configured to output a virtual Xbox controller. The linked project is a community continuation of the original DS4Windows. PlayStation button symbols in Command only change the visual prompts; they do not enable native DualSense input in BF2.

The campaign catalog and integration were developed and tested against the modded installation above. **An unmodded installation is not verified**: the campaign's planet-free space fallback and several locations require additional mission files. Setup does not enforce the complete modpack, so passing setup alone does not establish that a clean installation can play the campaign. See the [content table and limitations](docs/INSTALLATION.md#game-and-mod-content).

Microsoft C++ Build Tools with **Desktop development with C++** enable compilation of the optional persistent-session helper. Without it, fresh battle launches remain available. Included Lua 5.0 tools are accompanied by their source and license.

## Installation

1. Clone or download the repository:

   ```powershell
   git clone https://github.com/Xamexer/Galactic-Conquest-Command.git
   cd Galactic-Conquest-Command
   ```

2. **Prepare Nucleus first.** Install its BF2 handler, select `GameData\BattlefrontII.exe`, assign controllers, run a test and save a Nucleus profile. Close the test session.
3. Configure and test a BF2 controller profile. The public [Xbox 360 profile by xezene](https://www.moddb.com/games/star-wars-battlefront-ii/downloads/bf2-xbox-360-controller-support-profile) is a starting point. Its [installation guide](https://steamcommunity.com/sharedfiles/filedetails/?id=2096100913) explains the bindings and conflicting Steam Input settings.
4. Run **`setup.bat`** and enter the game path, Nucleus path and BF2 controller-profile filename. Setup prepares the private bridge and extracts menu sounds locally.
5. Run **`start.bat`**, choose **New game**, assign controller seats and choose a galaxy.

`setup.bat` asks for three things: the BF2 executable or `GameData` folder, the Nucleus executable or folder, and the name of a working BF2 controller profile. It suggests detected paths and lists profiles. It checks the handler and saved Nucleus profile, stores local settings, extracts menu sounds and prepares a private Nucleus bridge. It does not install the mods or create a Nucleus profile for you. Optional 3D preview extraction requires the tool below.

You do **not** need BF2 profiles named Player1–Player4. The bridge copies one configured BF2 profile into each private instance. You **do** need a saved Nucleus splitscreen profile.

For 3D previews, download [swbf-unmunge](https://github.com/PrismaticFlower/swbf-unmunge/releases) and rerun:

```powershell
.\setup.bat --unmunge "C:\Tools\swbf-unmunge\swbf-unmunge.exe"
```

Settings, saves, extracted media and runtime files stay local. Add your own ambient music as `assets/audio/bg.mp3` if desired; that track is not distributed.

The [full installation guide](docs/INSTALLATION.md) includes prerequisites, profile examples, mod links and setup options.

## Controls

| Input | Action |
| --- | --- |
| Left stick / D-pad | Navigate menus; move the galaxy cursor |
| A / PlayStation × | Select or confirm |
| B / PlayStation ○ | Back |
| Y / PlayStation △ | Another ship during destination selection |
| LT / RT (L2 / R2) | Switch major turn phases |
| LB / RB (L1 / R1) | Switch preparation tabs |
| Start / Menu | Command menu, including during battle preparation |

In 1v1, P1/P2 take turns controlling Command. In 2v2, P1/P3 are the captains. Both captains can select battle loadouts simultaneously. Keyboard: arrows, Enter, Escape, Q/E for phases, Z/C for preparation tabs and F1 for the menu.

Xbox prompts are the default. Change them under **Start / Menu → Motion & ambience → Button prompts** to use the PlayStation symbols instead; controller bindings remain unchanged.

## Automatic game sessions

After both captains confirm a battle, Command automatically starts Nucleus and the two or four BF2 instances, loads the selected map and assigns each player's faction and available classes. Players still confirm their faction, select a class and deploy in BF2. The real match result returns to Command automatically when its result receipt is available.

On the supported Steam build, with **keep instances running** enabled and the optional helper available, the instances move to an inert waiting map, become hidden and muted, and remain open while you play the campaign. After both captains confirm the next battle, Command loads the new map and brings the game windows back. If reuse is unavailable, the next match uses a fresh launch. Four-player operation and controller behavior after reuse still need full hardware verification.

## Technology

| Layer | Implementation |
| --- | --- |
| Command screen | HTML, CSS and native JavaScript modules |
| Galaxy effects | Canvas, WebGL shaders and procedural noise |
| Unit viewer | Three.js, glTF and locally extracted geometry |
| Local service | Node.js HTTP server, JSON saves, no database |
| Rules engine | Versioned JavaScript model and save migration |
| Game integration | Lua 5.0 hooks and a private Nucleus handler |
| Windows helpers | C#/.NET Framework: controllers, windows and session lifecycle |
| Persistent sessions | Scoped x86 C++ helper for the supported BF2 executable |

```mermaid
flowchart LR
    Pads[Controllers] --> UI[Command screen]
    UI <--> Service[Local Node.js service]
    Service <--> Saves[Campaign JSON]
    Service --> Nucleus[Private Nucleus session]
    Nucleus --> Games[2 or 4 BF2 instances]
    Games --> Receipts[Native result receipts]
    Receipts --> Service
```

The service listens on loopback. Original game files are read as inputs; session hooks, copied control profiles and camera adjustments live in private project-managed files. [Architecture details](docs/ARCHITECTURE.md).

## Development

```powershell
npm test
npm run check
npm start
```

No npm packages are needed for the application. Vendored Three.js and Lua retain their upstream licenses. `npm run check -- --local-assets` additionally verifies locally extracted media. Tests requiring unavailable local media or Nucleus assemblies are skipped in a clean checkout.

Run `stop.bat` when finished, or before moving the folder, rerunning setup or changing game/mod installations. `start.bat` starts the local server as a separate background process and normally exits after opening the browser. Closing its PowerShell window or the browser therefore does **not** reliably stop the server or hidden BF2 instances. `stop.bat` asks the local service to stop its managed Nucleus session and shut down; the controller monitor exits with its parent service. Your campaign is saved separately.

## Current Scope

Two-player movement, aiming, shooting and class restrictions have been tested locally. Automated native tests exercised warm map rotation; they do not replace a full four-controller acceptance test. Warm reuse is restricted to the verified Steam executable; other builds use fresh launches. Duration estimates are rough, and installed mods determine mission availability.

See [troubleshooting](docs/TROUBLESHOOTING.md) before reporting an issue. Do not upload `.local/` wholesale: it contains machine paths, controller identifiers and saves.

## Credits and License

Application code uses the [MIT license](LICENSE). Third-party components retain their own licenses; see [third-party notices](docs/THIRD-PARTY.md).

Thanks to the Nucleus Co-op team, Talos91 for the BF2 handler, Harrisonfog and the Remaster contributors, xezene for the controller profiles, and PrismaticFlower for the game asset tools.

This is an unofficial fan project. Star Wars, Battlefront II and original game/mod content belong to their respective owners. Game executables, mod packs, downloaded controller profiles and extracted game assets are not included.
