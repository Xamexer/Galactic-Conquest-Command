import {test} from 'node:test';
import assert from 'node:assert/strict';
import {focusDirection} from '../src/shared/gamepad.js';
test('spatial focus reports actual changes and leaves a dead end silent and stationary',()=>{
  const previousDocument=globalThis.document,previousStyle=globalThis.getComputedStyle;
  globalThis.document={activeElement:null};globalThis.getComputedStyle=()=>({visibility:'visible'});
  let focusCount=0;
  const tile=(x,y)=>({getClientRects:()=>[1],getBoundingClientRect:()=>({x,y,width:80,height:60}),focus(){document.activeElement=this;focusCount++;},scrollIntoView(){}});
  try{
    const a=tile(0,0),b=tile(100,0),c=tile(0,100),panel={querySelectorAll:()=>[a,b,c]};a.focus();
    assert.equal(focusDirection(panel,'right'),b);assert.equal(focusCount,2);
    for(let i=0;i<10;i++)assert.equal(focusDirection(panel,'right'),null);assert.equal(focusCount,2);assert.equal(document.activeElement,b);
    assert.equal(focusDirection(panel,'up'),null);
    assert.equal(focusDirection(panel,'down',{current:a,focus:false}),c);assert.equal(document.activeElement,b);assert.equal(focusCount,2);
  }finally{globalThis.document=previousDocument;globalThis.getComputedStyle=previousStyle;}
});
test('down from a wide ship card reaches its offset upgrade action before the next ship tier row',()=>{
  const previousDocument=globalThis.document,previousStyle=globalThis.getComputedStyle;
  globalThis.document={activeElement:null};globalThis.getComputedStyle=()=>({visibility:'visible'});
  const tile=(x,y,width,height)=>({getClientRects:()=>[1],getBoundingClientRect:()=>({x,y,width,height}),focus(){document.activeElement=this;},scrollIntoView(){}});
  try{const ship=tile(0,0,300,100),upgrade=tile(160,120,140,40),a=tile(0,220,90,100),b=tile(100,220,90,100),c=tile(200,220,90,100),panel={querySelectorAll:()=>[ship,upgrade,a,b,c]};ship.focus();assert.equal(focusDirection(panel,'down'),upgrade);assert.equal(focusDirection(panel,'down'),c);assert.equal(focusDirection(panel,'up'),upgrade);assert.equal(focusDirection(panel,'up'),ship);}
  finally{globalThis.document=previousDocument;globalThis.getComputedStyle=previousStyle;}
});
