import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd(),compiler=path.join(process.env.WINDIR||'C:\\Windows','Microsoft.NET','Framework64','v4.0.30319','csc.exe');
test('the real launcher binds the saved player order and launches once without repeated controller presses',{skip:process.platform!=='win32'||!fs.existsSync(compiler)},()=>{
  const output=path.join(root,'.local','launcher-binding-test.exe');fs.mkdirSync(path.dirname(output),{recursive:true});
  execFileSync(compiler,['/nologo','/target:exe','/platform:x86','/main:GalacticConquest.LauncherBindingProbe','/reference:System.Windows.Forms.dll','/reference:System.Web.Extensions.dll',`/out:${output}`,path.join(root,'integration','GC.Launcher.cs'),path.join(root,'tests','fixtures','launcher-binding-probe.cs')],{cwd:root});
  assert.match(execFileSync(output,[path.dirname(output)],{encoding:'utf8'}),/Native launcher controller handoff passed/);
});
