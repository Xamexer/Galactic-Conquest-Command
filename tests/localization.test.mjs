import {test} from 'node:test';
import assert from 'node:assert/strict';
import {translate,getLanguage,setLanguage,formatNumber} from '../src/shared/localization.js';
test('English is the default; saved text and identifiers remain untouched',()=>{
  assert.equal(getLanguage(),'en');assert.equal(translate('Runde 4 · Klonkriege · 1 vs 1'),'Round 4 · Clone Wars · 1 vs 1');
  assert.equal(translate('Klonkrieger'),'Clone Trooper');assert.equal(translate('GRUNDEINHEIT'),'GRUNDEINHEIT');
  assert.equal(translate('mus1c_con SPA0c_ass Player1_gamepad'),'mus1c_con SPA0c_ass Player1_gamepad');
  assert.equal(translate('Neues Spiel','de'),'Neues Spiel');
});
test('language switching changes labels and number formatting reversibly',()=>{
  setLanguage('de');assert.equal(translate('Weiterspielen'),'Weiterspielen');assert.equal(formatNumber(1500),'1.500');
  setLanguage('en');assert.equal(translate('Weiterspielen'),'Continue');assert.equal(formatNumber(1500),'1,500');
  assert.equal(translate('NEUER FELDZUG'),'NEW CAMPAIGN');assert.equal(translate('Kämpfe zusammenfassen'),'Combine battles');
});
