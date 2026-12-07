# Campaign rules

Command is inspired by the 2005 single-player Galactic Conquest, with custom rules built for local 1v1 and 2v2 play. It is not a one-to-one implementation of the original rules.

## Objective and turns

Win by owning every world and station. A starting base is valuable, but losing one does not automatically end the campaign. Each team starts with a base and a frigate. Neutral locations have no defending garrison.

The main phases are Prepare, Move fleets, Battle and Handover. Preparation purchases are optional; you can return to them before ending the team turn. Each complete round contains both team turns and then pays income and replenishes eligible local garrisons.

## Economy

The currency is Nova. Starting bases provide more income than ordinary worlds, and each relay provides 20 Nova per round. A command allowance supplements income; fleet upkeep is deducted. Exact costs and affordable purchases appear in the UI.

Buy permanent team-wide class unlocks, single-use bonuses, ships, hull upgrades, ship reinforcements and local garrison reinforcements. A class unlock does not add unlimited active slots: the captains select up to four ground classes or two space classes for each battle. Basic infantry and pilots stay available.

## Fleets and reserves

Corvette / frigate / cruiser base capacities are 100 / 150 / 240 troops. Every eligible ship gets one adjacent jump per team turn. New ships wait until the next complete round. Select a ship first, then its destination; remaining ships can still move after an earlier battle.

Ground reinforcement losses are persistent. A winning invasion leaves actual survivors aboard, minus the occupation troops placed on the captured world. Losing a normal ground invasion exhausts the invading army and forces retreat; losing a fleet battle destroys the defeated ship. Space assault points are not ground casualties.

Resupply and hull upgrades require a supplied location. If all ships are lost, an eligible own site can provide a free replacement corvette, ready next round. The starting base is preferred, with fallback sites if it has been lost or blocked.

## Attack selection

| Destination | Outcome |
| --- | --- |
| Neutral world, no enemy fleet | Capture directly; no unnecessary BF2 match |
| Enemy world with garrison | Invasion or available space attack according to campaign rules |
| Enemy ship defending its own world, combined mode | Attacker chooses ground or space; one result settles ship and world |
| Same situation, separate mode | Space battle first; ground invasion follows if the attacker wins and a garrison remains |
| Enemy fleet in empty space or at a relay | Planet-free space battle |
| Friendly/unoccupied travel node | Relocate; no invented battle |

Combined mode is on by default. Ground defenders receive **garrison + floor(ship troops / 2)**; the combined space deployment also receives defensive support. Winning the combined encounter captures the world and destroys the defeated defending ship. No second mandatory battle follows.

Where a matching orbital map exists, it is used. Without one, the planet-free space mission is used instead of an unrelated planet's orbit. Multiple ground locations on a world are drawn in a shuffled cycle without repetition. Jabba's Palace belongs to Tatooine.

## Real BF2 matches

Both captains choose classes and a bonus simultaneously. After both confirm, start the actual BF2 session. Each instance has its assigned faction and the campaign's allowed classes. Confirm the faction, select a class and deploy in BF2.

The host's result receipt settles the campaign battle once. Its session identity is checked before accepting it. Manual entry is available if automatic reporting fails; use the actual match result and surviving ground tickets.

## Controls and settings

Two or four XInput-compatible controller outputs are required, one for each player, for Nucleus splitscreen and assigned in-game controls. Standard Xbox controllers work; a PlayStation controller needs an Xbox-compatible output such as [DS4Windows](https://github.com/ds4windowsapp/DS4Windows). Keyboard input is available for navigating Command, but it does not replace the required game controllers.

P1/P2 lead 1v1; P1/P3 lead 2v2. Left stick or D-pad navigates. A confirms, B returns, Y cycles eligible ships during target selection. LT/RT change phases; LB/RB change preparation tabs. Start opens the command menu, including during battle preparation. The optional PlayStation prompt layout uses ×/○/△, L2/R2 and L1/R1 respectively.

Campaign size, era and combined-battle rules are chosen before a new game. Duration is an estimate, not a match timer or promise. Display motion, fog, galaxy distortion, audio and English/German interface language are adjustable in settings.
