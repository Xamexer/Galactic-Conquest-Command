// Presentation-only localization preserves historical saves, IDs and native receipts.
export const LANGUAGES=Object.freeze({en:'English',de:'Deutsch'});
let language='en',refresh=()=>{};
export function getLanguage(){return language;}
export function setLanguage(value){language=value==='de'?'de':'en';refresh();return language;}
export function formatNumber(value){return new Intl.NumberFormat(language==='de'?'de-DE':'en-US').format(Math.round(value));}
const phrases=`
Tastensymbole|Button prompts
Tastensymbole ändern|Change button prompts
mit A bestätigen|press A to confirm
Bereits bewegt|Already moved
Ab nächster Runde|Ready next round
Oberfläche|Surface
Einheitenarchiv|Unit archive
Zur Armee|Back to army
Dauerhaft freischalten|Unlock permanently
Ein Bonus pro Team und Gefecht.|One bonus per team per battle.
Plätze|Slots
Neubauten starten nächste Runde.|New ships are ready next round.
Ziel wählen|Choose destination
Ziel bestimmen|Choose destination
ein Sprung|one jump
Befehle prüfen.|Review orders.
Der nächste Kommandant übernimmt die Galaxis.|The next commander takes over the galaxy.
übernimmt als Nächstes.|takes command next.
Fehlende Truppen mit einer Bestellung auffüllen · 2 Nova pro Truppe.|Resupply missing troops in one order · 2 Nova per troop.
Für Nachschub und Ausbau an eigener Welt oder Relais anlegen.|Dock at an owned world or relay for resupply and upgrades.
Stationen bauen ausschließlich Ersatzkorvetten.|Stations can only build replacement corvettes.
Ersatzkorvette kostenlos bei|Free replacement corvette at
Startbasis ·|Starting base ·
verstärkte Garnison|reinforced garrison
Die Steuerung ist fest zugewiesen.|Controls are assigned to a fixed player.
Einsatzklassen|Loadout classes
Schiff|Ship
Truppe|Troop
Neubauten|New ships
Erobert|Capture
erobert|captures
sichert|secures
zieht nach|moves to
erhält|receives
verloren|lost
zerstört|destroyed
aufgefüllt|resupplied
gekauft|purchased
ausgebaut|upgraded
gebaut|built
gewinnt|wins
Kommando|Command
Verbunden|Connected
Modell|Model
Karte|Map
Karten|Maps
Einmal +30 Verstärkungen, sobald eure Reserven auf 30 fallen.|Adds 30 reinforcements once when your reserves fall to 30.
schnellere Ausdauer-Regeneration. Noch nicht für diese Mod-Konfiguration verifiziert.|Faster stamina regeneration. Not yet verified for this mod configuration.
Raumpunkte|Space points
bei Gleichstand nächste Führung|next lead wins a tie
bestätigt jeweils euren Einsatz.|confirm each team's loadout.
Fraktion|Faction
Einsatzbonus|Battle bonus
Zusätzlich zu|In addition to
Neue Runde|New round
Versorgung eingetroffen|Income received
Siegprämie|Victory reward
Kommandoetat|Command allowance
Angreifer|Attacker
Verteidiger|Defender
Spielbrücke|Game bridge
ausgewählt|selected
umschalten|toggle
Einstellungen|Settings
Controller prüfen und neu zuordnen|Check and reassign controllers
Weltraum-Ambiente umschalten|Toggle space ambience
Pause und Einstellungen|Pause and settings
Galaxiekarte|Galaxy map
Rundenmenü|Turn menu
Rundenabschnitte|Turn phases
Einmal freischalten. Dauerhaft im Team einsetzen.|Unlock once. Available to your team permanently.
dauerhaft freigeschaltet|permanently unlocked
Boni|Bonuses
Schiffe|Ships
Frei|Unlocked
Basis|Base
Lokal|Local
Einsatzgebiet: Tatooine → Dune Outpost · Klonkriege. Belegt einen der vier Einsatzplätze.|Deployment: Tatooine → Dune Outpost · Clone Wars. Uses one of four class slots.
Modell aus deiner installierten Version. Skins und Ausrüstung können je Karte variieren.|Model from your installed game. Skins and equipment may vary by map.
Wird erst im Gefecht verbraucht.|Consumed only when used in battle.
Zusätzliche Klassen aus Dune Outpost. Der Kauf gilt dauerhaft; einsetzen könnt ihr sie auf Tatooine → Dune Outpost in den Klonkriegen. Sie belegen einen der vier Einsatzplätze.|Additional Dune Outpost classes. Unlocks are permanent; deploy them on Tatooine → Dune Outpost in the Clone Wars. They use one of four class slots.
Die Fraktion ist fest zugewiesen. In BF2 die feste Fraktion bestätigen. Der 2-Spieler-Ablauf wurde bis zur Ergebnisübernahme geprüft; vier Spieler und weitere Mod-Karten stehen noch aus.|Your faction is fixed; confirm it in BF2. Two-player gameplay and result reporting have been tested. Full four-player and additional mod-map tests remain pending.
Erobert alle Welten und Stationen. Freier Raum verbindet die Orte und gehört niemandem.|Capture every world and station. Deep space connects locations and has no owner.
Schiff wählen, dann Nachbarziel. Neubauten warten bis zur nächsten Runde. Neutrale Welten direkt einnehmen; Zusammengefasst: ein Gefecht mit Garnison + halbem Schiff. Getrennt: zuerst Raum, danach Boden. Auswahl beim Feldzugstart; ohne passenden Orbit wird eine planetenfreie Karte verwendet.|Select a ship, then an adjacent destination. New ships wait until next round. Capture neutral worlds directly. Combined mode uses one battle with garrison and half the ship reserves. Separate mode fights space first, then ground. Without a matching orbit, a planet-free map is used.
An eigener Welt oder Station für 2 Nova pro fehlender Truppe auffüllen. Ausbau kostet 500 / 800 Nova und ergänzt nur die zusätzliche Kapazität.|Resupply at an owned world or station for 2 Nova per missing troop. Upgrades cost 500 / 800 Nova and add only the extra capacity.
Startbasen bringen 120 Nova statt 30 und haben stärkere Garnisonen. Ohne Schiff gibt es dort eine kostenlose Ersatzkorvette. Ist die Basis verloren oder blockiert, helfen andere eigene Welten, zuletzt Stationen. Neubauten starten nächste Runde.|Bases provide 120 Nova instead of 30 and have stronger garrisons. Lose all ships and an eligible own site provides a free replacement corvette. Other worlds or stations can help if the base is lost or blocked. New ships start next round.
Bodenrollen 500, Elite 1.000, Marine 400 Nova. Freischaltungen gelten dauerhaft. Einmalige Boni kosten 200–800 Nova.|Ground classes cost 500, elite classes 1,000 and marines 400 Nova. Unlocks are permanent. Single-use bonuses cost 200–800 Nova.
Zusätzlich zu Welten und Relais, danach Schiffsunterhalt. Mindestens 80 Nova. Auszahlung nach beiden Teamzügen. Siege werden nach Gegnerstärke belohnt, Niederlagen bringen 50 Nova.|Worlds and relays add income; fleet upkeep is deducted. Minimum income is 80 Nova, paid after both team turns. Victory rewards depend on enemy strength; defeats grant 50 Nova.
Die Galaxie bietet alle für die gewählte Epoche geprüften Schauplätze. Hoth und Endor sind im Bürgerkrieg verfügbar. Bespin fehlen weiterhin benötigte Ladedateien.|The galaxy offers the verified locations for your era. Hoth and Endor are available in the Galactic Civil War. The installed Bespin variant is missing required files.
Karten und Varianten ansehen|View maps and variants
Isolierte Karten-, Verstärkungs- und Speicherprobe|Isolated map, reinforcement and save checks
Bereit für den Sprung?|Ready to jump?
Eigene Kopie im Projektordner|Private copy in the project folder
Nativer BF2-Ergebnisrückkanal|Native BF2 result reporting
Zwischen Gefechten|Between battles
Bereit halten|Keep running
Neu starten|Restart
Spielbrücke aktualisieren|Update game bridge
Spielbrücke einrichten|Set up game bridge
Erkannte Zusatzinhalte|Detected add-on content
Karten- und Einheitenarchiv öffnen|Open map and unit archive
Installation erneut prüfen|Rescan installation
Remaster erkannt|Remaster detected
Remaster offen|Remaster missing
Eingerichtet|Configured
Geprüft|Verified
Offen|Missing
unbekannt|unknown
Diagnose|Diagnostics
Regeln|Rules
Euer Feldzug|Your campaign
Ein Sprung pro Schiff|One jump per ship
Truppen bleiben am Schiff|Troops stay with the ship
Ein verlorener Bodenkampf vernichtet die Armee; das Schiff zieht sich zurück. Ein verlorener Raumkampf zerstört das Schiff. Gewinnt der Angreifer am Boden oder im Raum, fällt der Planet und sein Verteidigungsschiff wird zerstört.|Losing a ground invasion exhausts the army and forces retreat. Losing a space battle destroys the ship. Winning a combined attack captures the world and destroys its defending ship.
Startbasis und Wiederaufbau|Starting base and recovery
Regelmäßig investieren|Invest regularly
Kommandoetat je Runde|command grant per round
Neue Runde · Versorgung eingetroffen|New round · income received
Kommandoübergabe|Command handover
übernimmt das Kommando|takes command
Einmal|Once
Dauerhaft|Permanently
im Team einsetzen|available to your team
Klassen|Classes
Rollen|Roles
Resttickets|Remaining tickets
Instanzen|Instances
bestätigt|confirmed
Schiffsreserve|Ship reserves
Flotte verloren|Fleet lost
Nachschub und Werft|Resupply and shipyard
Sieg|Victory
Niederlage|Defeat
Dein installiertes Modpack|Your installed modpack
Das steckt in eurer Version.|What's in your installation.
Welten & Orte|Worlds & locations
Kartenpaket|Map pack
Mission im Modpack|Modpack mission
Mod-Spezialist|Mod specialist
Klon-Legionen|Clone legions
Imperiale Skins|Imperial skins
Wichtige Grenze|Current limits
Prüfprotokoll|Audit report
Fehlende Dateien|Missing files
Keine zusätzlichen registriert.|No additional classes registered.
Dateiverweise vorhanden. Hardware-Match noch nicht geprüft.|File references exist. Native gameplay has not been verified yet.
Diese Variante wird nicht automatisch gestartet.|This variant is not launched automatically.
Skript und Dateiverweise geprüft|Script and file references verified
Fehlende Dateien / Skriptfehler|Missing files / script errors
Raumschlacht|Space battle
Eroberung|Conquest
Helden|Heroes
Einsatzplatz|Class slot
Einsatzplätze|Class slots
Archiv|Archive
Bereit für die Galaxis?|Ready for the galaxy?
Noch kein gespeicherter Feldzug|No saved campaign yet
Weiterspielen|Continue
Neues Spiel|New game
Den gespeicherten Feldzug fortsetzen.|Continue your saved campaign.
Teams, Controller und Galaxis neu wählen.|Choose teams, controllers and a new galaxy.
Der bisherige Spielstand bleibt bis zum Start des neuen Feldzugs erhalten.|Your saved campaign is kept until you start the new one.
Der Krieg kann kurz warten.|The war can wait.
Kommandomenü|Command menu
Zur Galaxie|Return to galaxy
Den aktuellen Abschnitt fortsetzen.|Continue the current phase.
System & Spielbrücke|System & game bridge
Installation, Controller und Rückkanal prüfen.|Check installation, controllers and result reporting.
Modpack-Archiv|Modpack archive
Welten, Spezialisten und Skins deiner Installation.|Worlds, specialists and skins from your installation.
Chronik|Campaign log
Eure letzten Kampagnenereignisse.|Recent campaign events.
Spielstand sichern|Export save
Automatisch gespeichert. Zusätzlich als Datei exportieren.|Autosaved. Export an additional copy.
Spielstand laden|Import save
Eine exportierte Kampagne fortsetzen.|Continue an exported campaign.
Bewegung & Ambiente|Motion & ambience
Bewegung aktiv|Motion enabled
Reduzierte Bewegung|Reduced motion
Ton aktiv|Sound on
Ton aus|Sound off
Regelwerk|How to play
Klassen, Flotten und Relais verstehen.|Learn about classes, fleets and relays.
Neuer Feldzug|New campaign
1vs1 oder 2vs2 vorbereiten.|Set up 1v1 or 2v2.
Teams wählen|Choose teams
Jeder hat seinen Platz|Everyone has a seat
Galaxie vorbereiten|Prepare galaxy
Nur Karte vorbereiten|Prepare map only
Controller zuordnen|Assign controllers
Controller neu zuordnen|Reassign controllers
Zuordnung speichern|Save assignment
Zuordnung ändern|Change assignment
Crew vollständig|Crew ready
Jeder Controller hat einen festen Platz.|Each controller has a fixed seat.
führen abwechselnd das Menü.|take turns controlling the menu.
Eure Galaxis|Your galaxy
Zufällige Orte|Random locations
Selbst wählen|Choose locations
Kämpfe zusammenfassen|Combine battles
Boden oder Raum|Ground or space
verstärkte Verteidigung|reinforced defence
zuerst Raum, dann Boden|space first, then ground
Schauplätze|Locations
Anzahl der Schauplätze|Number of locations
Zufällig gewählt|Random selection
beide Startbasen inklusive.|both starting bases included.
Beide Startbasen sind immer dabei.|Both starting bases are always included.
Alle spielbaren Orte eurer Epoche.|All playable locations for your era.
Wählt unten eure Orte aus.|Choose your locations below.
Planeten, Todesstern & Co.|Planets, Death Star & more
dazu 3 feste Raumstationen.|plus 3 fixed space stations.
Grobe Feldzugsdauer|Estimated campaign duration
Modellspanne|Estimated range
Gefechte|Battles
Eigene Werte|Custom
Basisreserve|Base reserves
Einheiten gleichzeitig|Active units
Angenommene Gefechtsdauer ändern|Change estimated battle duration
Schätzung: Ø BF2-Gefecht|Estimate: average BF2 battle
Gefechtstempo ändern|Change battle pace
Rechenannahme|Assumptions
je Gefecht|per battle
je 45 Sek. für Start und Teamzug.|45 sec each for launch and team turn.
Faustschätzung: zusammengefasst ca. 25% weniger Gefechte.|Rule of thumb: combined battles mean roughly 25% fewer matches.
Rückeroberungen können verlängern.|Recaptures may extend the campaign.
Ohne Bodenkarte; bei Feindkontakt Raumgefecht im freien Raum.|No ground map; enemy encounters use the deep-space battle map.
Ziel: Alle Welten und Stationen erobern.|Goal: capture every world and station.
Feldzug beginnen|Begin campaign
Feldzug starten|Start campaign
Feldzug begonnen.|Campaign started.
Galaktische Karte|Galaxy map
Galaxis erobern|Conquer the galaxy
Vorbereiten|Prepare
Fliegen|Move fleets
Gefecht|Battle
Übergabe|Handover
Zug übergeben|End turn
Zug beenden|End turn
Euer Zug ist gemacht.|Your orders are complete.
Spieler übernimmt als Nächstes.|Next player takes command.
Kontrollierte Welten|Controlled worlds
Letzte Signale|Recent transmissions
Versorgung nach Unterhalt|Income after upkeep
pro vollständiger Runde|per full round
Neues Schiff|New ship
Schiff wählen|Select ship
Anderes Schiff|Other ship
Nachbarziel wählen|Choose an adjacent destination
Kein erreichbares Nachbarziel|No reachable adjacent destination
Zuerst ein eigenes Schiff wählen.|Select one of your ships first.
Kein freier Bauplatz|No free shipyard
Kostenlose Ersatzkorvette|Free replacement corvette
Ab nächster Runde bereit.|Ready next round.
Im Bau|Under construction
Sprung verbraucht|Jump used
Klasse dauerhaft freigeschaltet.|Class permanently unlocked.
Schiff gebaut · ab nächster Runde bereit.|Ship built · ready next round.
Basisklasse bleibt dabei|Base class stays selected
Einsatz bestätigen|Confirm loadout
Gefecht starten|Launch battle
Beide Teams bereit|Both teams ready
Einsatzklassen wählen|Choose your classes
mit × bestätigen|press × to confirm
Beide Kapitäne wählen gleichzeitig.|Both captains choose at the same time.
Garnison + halbe Schiffsreserve|Garrison + half the ship reserves
Ein Gefecht entscheidet über Schiff und Planet.|One battle decides the fate of both ship and planet.
Raumkampf im planetenfreien Sektor.|Space battle in a sector without a planet.
Gefecht wird vorbereitet|Preparing battle
Nächste Karte wird geladen|Loading next map
Battlefront II bereit|Battlefront II ready
In BF2 Fraktion bestätigen, Einheit wählen und einsteigen.|In BF2, confirm your faction, choose a class and deploy.
Controller-Profile|Controller profiles
Spielsession schließen|Close game session
Start zurücksetzen|Reset launch
Ergebnis manuell übernehmen|Enter result manually
Echtes Ergebnis bestätigen|Confirm the actual result
Nur verwenden, wenn der automatische Rückkanal ausfällt.|Only use this if automatic result reporting fails.
Werte vom echten Match übernehmen.|Use the values from the actual match.
Links / rechts ändert den Wert.|Left / right changes the value.
Ergebnis bestätigen|Confirm result
Manueller Rückkanal|Manual result reporting
Welt gesichert|World secured
Unverteidigt eingenommen|Captured without resistance
Truppen abgesetzt|troops deployed
Der Feldzug ist entschieden.|The campaign is over.
Feldzug entschieden|Campaign complete
Kampagne entschieden|Campaign complete
Die gesamte Galaxis gehört euch – alle Welten und Stationen.|The entire galaxy is yours — every world and station.
Alle Welten und Stationen tragen eure Flagge.|Every world and station flies your flag.
Bild & Ton|Display & audio
Die richtige Atmosphäre.|Set the atmosphere.
Sterne & Bewegung|Stars & motion
Animierte Galaxis|Animated galaxy
Weltraum-Ambiente|Space ambience
Musik und Menüklänge|Music and menu sounds
Vollbild|Fullscreen
Für den TV-Bildschirm|For your TV screen
Standardbild|Reset visuals
Galaxis · Wölbung|Galaxy · distortion
Nebel · Dichte|Fog · density
Nebel · Feinheit|Fog · detail
Nebel · Tempo|Fog · speed
Sprache|Language
Oberflächensprache|Interface language
Freier Raum|Deep space
Raumstation|Space station
Raumknoten|Space nodes
Bodeninvasion|Ground invasion
Raumgefecht|Space battle
Raumangriff|Orbital assault
Bodengefecht|Ground battle
Entergefecht|Boarding action
Spezialisten|Specialists
Zusätzliche Klassen|Additional classes
Im Einsatz|In loadout
Einsatzbereit|Unlocked
Verfügbar|Available
Gesperrt|Locked
Freigeschaltet|Unlocked
Freischalten|Unlock
Kaufen|Purchase
Ohne Bonus|No bonus
Spielmodell|Game model
Vorschaupose|Preview pose
Ziehen zum Drehen|Drag to rotate
Modell wird geladen|Loading model
Modellvorschau nicht verfügbar|Model preview unavailable
Klonkriege|Clone Wars
Galaktischer Bürgerkrieg|Galactic Civil War
Galaktische Republik|Galactic Republic
Republik|Republic
Konföderation unabhängiger Systeme|Confederacy of Independent Systems
Separatisten|Separatists
Rebellenallianz|Rebel Alliance
Rebellion|Rebellion
Galaktisches Imperium|Galactic Empire
Imperium|Empire
Klonkrieger|Clone Trooper
ARC-Truppler|Heavy Trooper
Scharfschütze|Sniper
Klon-Ingenieur|Clone Engineer
Klon-Kommandant|Clone Commander
Jet-Truppler|Jet Trooper
Klon-Pilot|Clone Pilot
Klon-Marine|Clone Marine
Superkampfdroide|Super Battle Droid
Angriffsdroide|Assault Droid
Assassin-Droide|Assassin Droid
Ingenieurdroide|Engineer Droid
MagnaWächter|MagnaGuard
Pilotdroide|Droid Pilot
Droiden-Marine|Droid Marine
Rebellensoldat|Rebel Soldier
Rebellen-Vorhut|Rebel Vanguard
Rebellen-Schütze|Rebel Marksman
Schmuggler|Smuggler
Bothanischer Spion|Bothan Spy
Wookiee-Krieger|Wookiee Warrior
Rebellen-Pilot|Rebel Pilot
Rebellen-Marine|Rebel Marine
Sturmtruppler|Stormtrooper
Schocktruppler|Shock Trooper
Scouttruppler|Scout Trooper
Imperialer Ingenieur|Imperial Engineer
Imperialer Offizier|Imperial Officer
Dunkler Truppler|Dark Trooper
Imperialer Pilot|Imperial Pilot
Imperialer Marine|Imperial Marine
Infanterie|Infantry
Panzerabwehr|Anti-armour
Präzision|Precision
Unterstützung|Support
Spezialist|Specialist
Raumpilot|Space Pilot
Garnison|Garrison
Energieschub|Energy Boost
Nachschub|Supplies
Held|Hero
Sabotage|Sabotage
Verstärkungen|Reinforcements
Blastergewehr, Granaten und ein verlässlicher Einstieg.|Blaster rifle and grenades: a reliable starting class.
Raketenwerfer und Minen gegen Fahrzeuge und Geschütze.|Rocket launcher and mines against vehicles and turrets.
Scharfschützengewehr für lange Sichtlinien.|A sniper rifle for long sightlines.
Schrotflinte, Reparaturen sowie Munitions- und Heilversorgung.|Shotgun, repairs, ammunition and healing supplies.
Fraktionsspezifische Bewaffnung und Team-Unterstützung.|Faction-specific weapons and team support.
Eine einzigartige Klasse mit besonderer Mobilität oder Feuerkraft.|A unique class with exceptional mobility or firepower.
Immer verfügbar. Fahrzeuge und Raumschiffsysteme reparieren.|Always available. Repairs vehicles and starship systems.
Schwere Infanterie für den Kampf in feindlichen Hangars.|Heavy infantry for fighting inside enemy hangars.
Todesstern|Death Star
Jabbas Palast|Jabba's Palace
Aurek-Relais|Aurek Relay
Vergenz-Station|Vergence Station
Besh-Werft|Besh Shipyard
Jedi-Tempel|Jedi Temple
Klonanlage|Cloning Facility
Brückenkopf|Beachhead
Tempelruinen|Temple Ruins
Medizinische Einrichtung|Medical Facility
Krieg in den Straßen|War-Torn City
Raffinerie|Refinery
Staubebenen|Dust Plains
Sumpfland|Swampland
Sandsturm|Sandstorm
Sumpf|Swamp
Innenbereiche|Interior
Hügelland|Hills
Hauptstadt und Nachtdschungel|Capital City and Night Jungle
Vulkanische Industrie|Volcanic Industry
Echo-Basis|Echo Base
Plattformen|Platforms
Korvette|Corvette
Fregatte|Frigate
Kreuzer|Cruiser
Galaktische Karte|Galaxy Map
Rekrutieren|Recruit
Taktik|Tactics
Flotte|Fleet
Navigation|Navigation
Bilanz|Summary
Armee|Army
Werft|Shipyard
Sprung|Jump
Einsatz|Deployment
Abschluss|Finish
Truppen|Troops
Einheiten|Units
Einheit|Unit
Raum|Space
Boden|Ground
Welten|Worlds
Welt|World
Planeten|Planets
Planet|Planet
Stationen|Stations
Relais|Relays
Kontrolle|Control
Startbasis|Starting base
Kontrolliert|Controlled
Angriff|Attack
Verteidigung|Defence
Neutral|Neutral
Bereit|Ready
Kapitän|Captain
Spieler|Player
Spielern|Players
erkannt|detected
zugeordnet|assigned
verbunden|connected
fehlt|missing
Weiter|Continue
Zurück|Back
Abbrechen|Cancel
Wählen|Select
Bestätigen|Confirm
Einnehmen|Capture
Verlegen|Relocate
Runde|Round
Abschnitt|Phase
Stufe|Tier
Reserve|Reserves
Kurz|Fast
Standard|Standard
Sprache ändern|Change language
An|On
Aus|Off
Alle|All
Orte|Locations
Std.|hr
Sek.|sec
ca.|approx.
pro Runde|per round
gewinnt bei|wins at
gehört jetzt|now belongs to
greift|attacks
an.|.
mindestens|at least
Mindestens|At least
Immer verfügbar|Always available
Kein Bonus|No bonus
Einkommen|Income
Unterhalt|Upkeep
Kosten|Cost
bauen|build
aufgefüllt|resupplied
freigeschaltet|unlocked
gesichert|secured
neutral|neutral
Keine|No
Nur|Only
mit|with
und|and
oder|or
nach|after
für|for
je|each
ein|one
eine|one
beim|at
von|of
zum|to
bis|up to
bleibt|remains
verfügbar|available
gleichzeitig|at once
fehlende|missing
bestätigen|confirm
drücken|press
folgt|follows
übernimmt|takes command
`; 
const dictionary=new Map(phrases.trim().split('\n').map(line=>line.split('|')).map(([de,en])=>[de.toLocaleLowerCase('de'),en]));
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const matcher=new RegExp('(?<![\\p{L}])(?:'+[...dictionary.keys()].sort((a,b)=>b.length-a.length).map(escape).join('|')+')(?![\\p{L}])','giu');
export function translate(text,lang=language){if(lang==='de'||!text)return text;return text.replace(matcher,match=>{const value=dictionary.get(match.toLocaleLowerCase('de'));return match===match.toLocaleUpperCase('de')&&/[A-ZÄÖÜ]/.test(match)?value.toUpperCase():value;});}
export function observeLocalization(root){
  const originals=new WeakMap(),attributes=new WeakMap();let observer;
  const update=()=>{
    observer?.disconnect();root.ownerDocument.documentElement.lang=language;
    const walker=root.ownerDocument.createTreeWalker(root,4);let node;
    while((node=walker.nextNode())){if(node.parentElement?.closest('script,style,[translate="no"]'))continue;const old=originals.get(node),source=old&&node.data===old.output?old.source:node.data,output=translate(source);originals.set(node,{source,output});if(output!==node.data)node.data=output;}
    for(const element of root.querySelectorAll('[aria-label],[title],[placeholder],[alt],[aria-valuetext]')){const record=attributes.get(element)||{};for(const name of ['aria-label','title','placeholder','alt','aria-valuetext']){if(!element.hasAttribute(name))continue;const current=element.getAttribute(name),old=record[name],source=old&&current===old.output?old.source:current,output=translate(source);record[name]={source,output};if(output!==current)element.setAttribute(name,output);}attributes.set(element,record);}
    observer?.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-label','title','placeholder','alt','aria-valuetext']});
  };
  observer=new MutationObserver(update);refresh=update;update();return()=>{observer.disconnect();refresh=()=>{};};
}
