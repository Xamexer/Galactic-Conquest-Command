import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd(),dll=name=>path.join(root,'.local',name),compiler=path.join(process.env.WINDIR||'C:\\Windows','Microsoft.NET','Framework64','v4.0.30319','csc.exe');
test('the real native controller host decodes both trigger directions with a quiet neutral zone and hysteresis',{skip:process.platform!=='win32'||!fs.existsSync(dll('SharpDX.DirectInput.dll'))},()=>{
  const output=dll('controller-trigger-test.exe');
  execFileSync(compiler,['/nologo','/target:exe','/platform:x86','/main:GalacticConquest.TriggerProbe','/reference:System.Windows.Forms.dll','/reference:System.Web.Extensions.dll',`/reference:${dll('SharpDX.dll')}`,`/reference:${dll('SharpDX.DirectInput.dll')}`,`/out:${output}`,path.join(root,'integration','ControllerHost.cs'),path.join(root,'tests','fixtures','controller-trigger-probe.cs')],{cwd:root});
  assert.match(execFileSync(output,[],{encoding:'utf8'}),/Native trigger thresholds and hysteresis passed/);
});
