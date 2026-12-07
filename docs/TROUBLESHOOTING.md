# Troubleshooting

## Setup cannot find a Nucleus profile

Open the original Nucleus application, install its BF2 handler, assign two or four controllers to the split layout, run it once and save the profile. Command reads the BF2 profiles under Nucleus's `game profiles/Battlefront 2 Classic` directory. Do not select the 2017 game or Classic Collection handler.

## Menus work, but walking/aiming does not

BF2's menu pointer and actual gameplay bindings are different. Test your selected BF2 controller profile in the game itself. Configure infantry, vehicles and starfighters, save it, and select that exact profile in `setup.bat`. The public Xbox profile and its instructions are linked in the installation guide.

For PlayStation devices, check that the Xbox-compatible virtual output is connected. Avoid assigning both the physical pad and its virtual output. Follow the profile author's guidance about conflicting Steam Input mappings.

## A controller is missing

Charge/reconnect it and check DS4Windows if applicable. Use Start → Controller to reassign seats. Live GUID-to-slot matching is used because Windows XInput slot numbers can change after reconnection. Release buttons after confirming a seat.

## Nucleus or BF2 fails before opening windows

Check setup paths, the saved original Nucleus profile and the BF2 controller-profile filename. Stop only the managed session through Command or `stop.bat`, then retry. Do not keep another BF2/Nucleus session open at the same time.

Local diagnostics include `.local/server-errors.log`, `.local/current-session.json`, per-attempt `launcher.status` / `launcher.profile` files, and Nucleus logs under `.local/nucleus`. Share only relevant, redacted excerpts: paths, device IDs and saves should stay private.

## A map is unavailable

The development catalog describes a particular installed mod set. Install the matching content from its author, or choose available locations in a custom campaign. The extra Bespin variant and some Hoth Clone Wars modes are deliberately excluded when their dependencies are missing. A map advertised by a pack is not proof that every side file exists.

## Why are stations absent from the location slider?

The slider counts worlds and installations such as the Death Star and Tantive IV. The three relay stations are additional strategic nodes. Relays and empty-space encounters use the planet-free space map; they do not have a dedicated ground interior.

## Game instances restart instead of staying open

Enable the between-battles setting. Persistent reuse requires the verified Steam executable and the optional C++ helper. A changed campaign, layout, controller mapping or missing process causes a cold start. Install Microsoft C++ Build Tools if the helper cannot compile. Other builds use ordinary fresh launches.

## Missing unit previews or music

Run setup with `--unmunge` to extract base faction models from your own installation. Additional mod preview extraction is optional. No game-derived models or WAVs are shipped. Add your own `assets/audio/bg.mp3` for ambience; an absent track does not prevent play.

## Can I leave a saved battle without playing it?

Yes. The opening screen offers Continue or New game. During battle preparation, Start/Menu opens the command menu. The old campaign is archived when a new one is actually created. Canceling the new-game wizard keeps the current campaign.
