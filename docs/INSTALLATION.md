# Installation

## Before running setup

1. Install Node.js 22+ from [nodejs.org](https://nodejs.org/).
2. Install your own PC copy of **Battlefront II Classic (2005)** and start it once.
3. Install [Nucleus Co-op](https://www.splitscreen.me/docs/installation/) separately from GameData. Follow its own prerequisite instructions, including the Microsoft Visual C++ x86/x64 runtimes. Command does not install drivers or change Windows protections.
4. Open Nucleus once. Download **Star Wars Battlefront 2 (Classic, 2005)**, select `GameData\BattlefrontII.exe`, arrange two or four players on one monitor, assign controllers, start a test and **save a Nucleus game profile**. Keep the original Nucleus runtime separate from Command's `.local/nucleus` copy.
5. Test BF2 controller bindings for infantry, vehicles, starfighters, turrets and Jedi. Being able to move the menu pointer does not prove that gameplay controls are configured.
6. Close Nucleus/BF2. Stop Command with `stop.bat` if it is already running.

## BF2 controller profiles

The public [Xbox 360 profile by xezene](https://www.moddb.com/games/star-wars-battlefront-ii/downloads/bf2-xbox-360-controller-support-profile) contains `BF2_360.profile` and a secondary `BF2_360_II.profile`. Follow the author's [Steam guide](https://steamcommunity.com/sharedfiles/filedetails/?id=2096100913), then choose the working filename in setup. The guide recommends disabling conflicting Steam Input mappings for this profile workflow.

Place the `.profile` file in:

```text
Star Wars Battlefront II Classic/
  GameData/
    BattlefrontII.exe
    SaveGames/
      BF2_360.profile
```

Set its video resolution and sensitivity in the game and save. You may use a profile you configured yourself instead. **Player1–Player4 profiles are not required.** Command copies one working profile into every private instance and loads it after network login; Nucleus isolates each physical controller.

Normal Xbox controllers use XInput directly. For PlayStation controllers, we recommend [DS4Windows](https://github.com/ds4windowsapp/DS4Windows), a community continuation of the original project, configured for an Xbox-compatible virtual output. Verify that only one output per physical controller is used and that Nucleus sees the intended Xbox devices. Physical DualSense detection alone is insufficient.

## Game and mod content

The current native integration targets the Steam version of the original 2005 game and the [Battlefront II Remaster project](https://www.moddb.com/mods/hd-graphics-mod). The tested all-in-one release is the [November 2026 installer](https://www.moddb.com/mods/hd-graphics-mod/downloads/battlefront-2-remaster-installer-10). Its author states that Anakin's Remaster and Patch 1.3 are included; do not install separate older copies over it. Other EXE builds are not guaranteed to support every integration feature.

The catalog was developed against installed Remaster/conversion content including additional orbital maps, Saleucami, Sullust, Umbara and Tatooine locations. Obtain mods from their authors. [Harrisonfog's maps](https://www.moddb.com/mods/realistic-maps-by-harrisonfog-rezzed) include the additional Umbara Capital City download. The mod packs themselves are not bundled or silently downloaded by setup.

The repository's mission audit describes the development installation. It is not proof that another PC has the same maps. Known referenced files are checked again before launch, but that does not verify game scripts or every dependency. Install matching content or restrict your custom campaign selection to installed locations. Hoth and Endor are Galactic Civil War ground maps in the supported catalog.

**Is Harrisonfog's pack mandatory?** It is the configuration used for development and testing, and is strongly recommended for the current release. Setup does not strictly require the whole pack, and compatibility with an unmodded installation has not been established. Fleet encounters in empty space or at relays use `SPA0c_ass` / `SPA0g_ass` from the tested `356` add-on; missing those missions prevents those encounters from launching. Custom ground locations and orbit missions also need their respective add-ons. Install the tested content for the intended full experience rather than assuming a vanilla installation is supported.

| Installed content / add-on folder | Used for |
| --- | --- |
| Base game + Remaster / `AAA-v1.3patch`, `Remaster` | The tested game/interface/side configuration |
| Updated space content / `356` | Additional orbital missions and `SPA0c_ass` / `SPA0g_ass`, the required planet-free space fallback |
| `HF2` | Tatooine Sandstorm ground variant |
| `HF3` | Saleucami Hills |
| `HF5` | [Umbara Capital City](https://www.moddb.com/mods/realistic-maps-by-harrisonfog-rezzed/downloads/custom-map-umbara-capital-city-by-harrisonfog) |
| `SUL` | Sullust |
| `TJW` | Tatooine: Dune Outpost and its extra classes |

The additional locations are also listed in the [Remaster DLC content package](https://www.nexusmods.com/battlefront2/mods/1246). Compare the actual installed folders and mission inventory with the table; Command does not bundle these downloads. The development installation also contained `HF4`, `RE1`, `RE2` and `BS1`, but they are not required for the selected standard campaign locations. Known incomplete Bespin/Realistic variants remain excluded.

## Run setup

Double-click `setup.bat`. You can enter an EXE path or its containing folder. Existing settings are offered as defaults, and a previous settings file is backed up. Setup never resets a campaign.

The interactive prompts ask for **(1)** `BattlefrontII.exe` or `GameData`, **(2)** `NucleusCoop.exe` or its folder, and **(3)** the filename of the working BF2 controller profile. The script detects existing paths when possible, checks the installed BF2 handler and at least one saved Nucleus profile, then stores settings in `.local`, extracts menu sounds from your game and prepares a private Nucleus copy and game alias. It does not download the modpack, install Nucleus, configure controller bindings or create the required Nucleus profile. The four-player layout and controller seats are chosen in Command when starting a campaign.

For scripted setup:

```powershell
.\setup.bat --game "D:\Games\BF2\GameData\BattlefrontII.exe" --nucleus "C:\NucleusCo-op\NucleusCoop.exe" --profile BF2_360 --language en
```

| Option | Meaning |
| --- | --- |
| `--game PATH` | GameData folder or BattlefrontII.exe |
| `--nucleus PATH` | Nucleus folder or NucleusCoop.exe |
| `--profile NAME` | Working BF2 controller-profile filename, with or without `.profile` |
| `--language en` / `de` | Initial Command interface language |
| `--check` | Validate prerequisites without writing settings or installing the bridge |
| `--unmunge PATH` | Optional swbf-unmunge executable for local 3D preview extraction |
| `--skip-assets` | Skip media extraction |
| `--no-bridge` | Save configuration without preparing the private runtime |

Setup builds the C# launcher from source using Windows' .NET Framework compiler, copies the installed Nucleus runtime into `.local/nucleus`, and prepares an isolated game alias. It reads originals; session-specific hooks and profiles belong to private instances.

## Optional 3D previews and music

Download [swbf-unmunge](https://github.com/PrismaticFlower/swbf-unmunge/releases) separately and pass its executable through `--unmunge`. Base faction shell models and their textures are extracted from your own game. Mod-specific preview generation remains a separate developer workflow (`scripts/export-mod-previews.mjs`); missing previews use faction art.

Menu WAVs are extracted locally from `GameData/data/_lvl_pc/sound/common.bnk`. For background music, provide your own `assets/audio/bg.mp3`. Music is optional and loops with a crossfade.

## Optional persistent game instances

Install Microsoft's [C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with **Desktop development with C++**, the x86/x64 compiler and a Windows SDK. The build script finds Community, Professional, Enterprise or standalone Build Tools through `vswhere`; no developer-specific installation path is required.

On the verified Steam executable, the helper allows BF2 processes to wait hidden and muted between battles. Unsupported builds or an unavailable C++ toolchain fall back to fresh battle launches. The helper is deliberately restricted to the known executable and project-owned instances.

## Start playing

Run `start.bat`, choose Continue or New game, then follow the controller-seat and galaxy setup. English and Xbox button prompts are the defaults. Start/Menu → Motion & ambience → Language switches to German; **Button prompts** switches to PlayStation symbols. Both choices persist and affect Command's display, not BF2's language or controller bindings.

Use `stop.bat` when finished and before moving the folder or rerunning setup. The launcher starts its Node service separately in the background, so closing the launcher window or browser does not reliably end it or a parked BF2 session. `stop.bat` requests a managed session shutdown and stops the local service. Keep backups of `.local/campaign.json` or export a save from the command menu.
