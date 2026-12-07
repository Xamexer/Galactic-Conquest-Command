// Extra AddUnitClass registrations verified in installed TJWc_con and its Side files.
// These are separate campaign purchases, never a free alias for an ordinary role.
export const MOD_UNITS=[
  {id:'cody',name:'Commander Cody',faction:'republic',folder:'rep',model:'rep_inf_ep3_commander',nativeClass:'rep_inf_ep3_commander',missions:['TJWc_con'],cost:2200,kind:'ground',role:'Mod-Spezialist',detail:'Zusätzlicher Kommandant mit Jetpack auf Dune Outpost. Karabiner, Kommandopistole, Angriffsdroide und Verteidigungsbonus. Maximal ein Cody gleichzeitig pro Team.'},
  {id:'bx-commando',name:'BX-Droidenkommando',faction:'cis',folder:'cis',model:'cis_inf_commando',nativeClass:'cis_inf_commando',missions:['TJWc_con'],cost:2200,kind:'ground',role:'Mod-Elite',detail:'Zusätzliche Droiden-Kommandoklasse auf Dune Outpost. Eine separate Freischaltung für diese Karte; maximal vier gleichzeitig pro Team.'}
];
export const MOD_CLASS_UNLOCKS=Object.fromEntries(MOD_UNITS.map(u=>[u.nativeClass,u.id]));
