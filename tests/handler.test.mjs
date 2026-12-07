import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {BattleBridge,GUID,HANDLER} from '../src/server/bridge.mjs';
const exec=promisify(execFile);
test('native handler rejects original and linked directories before replacing private LVL entries',{skip:process.platform!=='win32'},async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'gc-handler-guard-'));
  try{
    const nucleusDir=path.join(root,'nucleus');await fs.mkdir(path.join(nucleusDir,'handlers'),{recursive:true});
    await fs.writeFile(path.join(nucleusDir,'handlers','Star Wars Battlefront 2 (Classic, 2005).js'),'Game.GUID = "original";Game.GameName = "original";Game.Hook.XInputEnabled = true;Game.Hook.DInputEnabled = true;Game.Play=function(){};');
    await new BattleBridge(root,()=>{}).writeHandler({nucleusDir},{playerCount:2,payloads:['hook'],shells:['shell'],ingames:['ingame'],arguments:['args']});
    const source=await fs.readFile(path.join(nucleusDir,'handlers',HANDLER),'utf8'),expected=path.join(nucleusDir,'content',GUID,'Instance0');
    const operations=[];let linked=false;
    const sandbox={Game:{Hook:{}},Context:{RootFolder:'D:\\OriginalBF2',PlayerID:0,Width:1280,Height:720},System:{IO:{Path:{GetFullPath:p=>path.win32.resolve(p),Combine:(...p)=>path.win32.join(...p),GetDirectoryName:path.win32.dirname},File:{GetAttributes:p=>linked&&p.endsWith('_lvl_pc')?'Directory, ReparsePoint':'Directory',Exists:()=>true,Delete:p=>operations.push(['delete',p]),Copy:(from,to)=>operations.push(['copy',to])},Directory:{CreateDirectory:()=>{}}}}};
    vm.runInNewContext(source,sandbox);
    assert.equal(sandbox.Game.Hook.XInputEnabled,true);
    assert.equal(sandbox.Game.Hook.DInputEnabled,false,'the game keeps the verified Xbox path rather than menu-only DInput emulation');
    assert.throws(()=>sandbox.Game.Play(),/Unerwarteter Instanzpfad/);assert.deepEqual(operations,[]);
    sandbox.Context.RootFolder=expected;linked=true;
    assert.throws(()=>sandbox.Game.Play(),/Verzeichnisverknuepfung/);assert.deepEqual(operations,[]);
    linked=false;sandbox.Game.Play();
    assert.deepEqual(operations.filter(x=>x[0]==='delete').map(x=>path.win32.basename(x[1])),['user_script_11.lvl','shell.lvl','ingame.lvl']);
    assert.deepEqual(operations.slice(0,3).map(x=>x[0]),['delete','delete','delete']);
    assert.equal(operations.filter(x=>x[0]==='copy').length,3);
    assert.ok(operations.every(x=>x[1].toLowerCase().startsWith(expected.toLowerCase())));
    assert.ok(sandbox.Game.FileSymlinkExclusions.includes('ingame.lvl'));
    assert.equal(sandbox.Game.NotTopMost,true);
    // The handler waits for the scoped helper and stops on a failed operation.
    await new BattleBridge(root,()=>{}).writeHandler({nucleusDir},{dir:path.join(root,'session'),playerCount:2,payloads:['hook'],shells:['shell'],ingames:['ingame'],arguments:['args'],cameraFiles:[{relative:'addon/HF5/data/_lvl_pc/SIDE/geo.lvl'}]});
    let assetInfo,exitCode=0,finished=true,disposed=false;
    sandbox.System.Reflection={Assembly:{Load:()=>({CreateInstance:()=>({StartInfo:assetInfo={},Start:()=>true,get ExitCode(){return exitCode;},WaitForExit(ms){assert.equal(ms,60000);return finished;},Dispose(){disposed=true;}})})}};
    vm.runInNewContext(await fs.readFile(path.join(nucleusDir,'handlers',HANDLER),'utf8'),sandbox);sandbox.Game.Play();
    assert.ok(assetInfo.Arguments.startsWith('--prepare-assets '));assert.ok(assetInfo.Arguments.includes(expected));assert.equal(assetInfo.CreateNoWindow,true);assert.equal(assetInfo.UseShellExecute,false);
    assert.equal(disposed,true);
    assert.ok(sandbox.Game.DirSymlinkExclusions.includes('addon\\HF5\\data\\_lvl_pc\\SIDE'));
    exitCode=2;assert.throws(()=>sandbox.Game.Play(),/Kamera-Assets/);
    finished=false;assert.throws(()=>sandbox.Game.Play(),/zu lange/);
  }finally{await fs.rm(root,{recursive:true,force:true});}
});

test('generated handler prepares assets through the installed Nucleus Jint runtime',{skip:process.platform!=='win32'},async t=>{
  const jint=path.resolve('.local/nucleus/Jint.dll');
  const compiler=path.join(process.env.WINDIR||'C:\\Windows','Microsoft.NET','Framework64','v4.0.30319','csc.exe');
  if(!await fs.stat(jint).catch(()=>null)||!await fs.stat(compiler).catch(()=>null)){t.skip('Installed Nucleus Jint and .NET compiler required');return;}
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'gc-handler-jint-'));
  try{
    const nucleusDir=path.join(root,'nucleus'),dir=path.join(root,'session'),instance=path.join(nucleusDir,'content',GUID,'Instance0');
    await fs.mkdir(path.join(nucleusDir,'handlers'),{recursive:true});await fs.mkdir(path.join(instance,'data','_lvl_pc'),{recursive:true});await fs.mkdir(dir);
    await fs.writeFile(path.join(nucleusDir,'handlers','Star Wars Battlefront 2 (Classic, 2005).js'),'Game.GUID="original";Game.GameName="original";Game.Play=function(){};');
    const payload=path.join(dir,'payload.lvl');await fs.writeFile(payload,'fixture');
    await new BattleBridge(root,()=>{}).writeHandler({nucleusDir},{dir,playerCount:2,payloads:[payload],shells:[payload],ingames:[payload],arguments:['/win /nointro'],cameraFiles:[{relative:'data/_lvl_pc/SIDE/rep.lvl'}]});
    const probe=path.join(root,'HandlerRuntime.exe');
    await exec(compiler,['/nologo','/target:exe','/platform:x86',`/reference:${jint}`,`/out:${probe}`,path.resolve('integration/probes/handler-runtime.cs')],{windowsHide:true,timeout:30000});
    await fs.copyFile(jint,path.join(root,'Jint.dll'));await fs.copyFile(jint,path.join(nucleusDir,'Jint.dll'));await fs.copyFile(probe,path.join(nucleusDir,'GC.Launcher.exe'));
    const handler=path.join(nucleusDir,'handlers',HANDLER);
    const success=await exec(probe,[handler,instance,dir,'success'],{windowsHide:true,timeout:15000});assert.match(success.stdout,/PASS/);
    await fs.writeFile(path.join(dir,'fail-helper'),'fail');
    const failure=await exec(probe,[handler,instance,dir,'failure'],{windowsHide:true,timeout:15000});assert.match(failure.stdout,/PASS/);
  }finally{await fs.rm(root,{recursive:true,force:true});}
});
