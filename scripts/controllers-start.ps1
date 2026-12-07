param([Parameter(Mandatory=$true)][string]$NucleusRoot,[Parameter(Mandatory=$true)][int]$ParentPid)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$localRoot=Join-Path $projectRoot '.local'
New-Item -ItemType Directory -Path $localRoot -Force | Out-Null
$source=Join-Path $projectRoot 'integration\ControllerHost.cs'
$target=[IO.Path]::GetFullPath((Join-Path $localRoot 'GC.Controllers.exe'))
$liveFile=Join-Path $localRoot 'controllers-live.json'
$statusFile=Join-Path $localRoot 'controllers-start.json'
function Write-ControllerStatus([string]$state,[string]$message='') {
  $json=@{at=[DateTime]::UtcNow.ToString('o');state=$state;error=$message;parentPid=$ParentPid} | ConvertTo-Json -Compress
  $temporary=$statusFile+'.tmp'
  [IO.File]::WriteAllText($temporary,$json,[Text.UTF8Encoding]::new($false))
  if(Test-Path -LiteralPath $statusFile){[IO.File]::Replace($temporary,$statusFile,[System.Management.Automation.Language.NullString]::Value)}else{[IO.File]::Move($temporary,$statusFile)}
}
$hasher=[Security.Cryptography.SHA256]::Create()
try {$nameHash=[BitConverter]::ToString($hasher.ComputeHash([Text.Encoding]::UTF8.GetBytes($projectRoot.ToLowerInvariant()))).Replace('-','')}finally{$hasher.Dispose()}
$startMutex=[Threading.Mutex]::new($false,"Local\GC.Controllers.Start.$nameHash")
$ownsMutex=$false
try {
  try {$ownsMutex=$startMutex.WaitOne(5000)}catch [Threading.AbandonedMutexException]{$ownsMutex=$true}
  if(-not $ownsMutex){throw 'Der Controller-Monitor wird gerade gestartet. Bitte gleich erneut versuchen.'}
  foreach($dll in @('SharpDX.dll','SharpDX.DirectInput.dll')){if(-not (Test-Path -LiteralPath (Join-Path $NucleusRoot $dll))){throw "Controller-Bibliothek fehlt: $dll. Nucleus-Pfad unter System pruefen."}}
  if(-not (Get-Process -Id $ParentPid -ErrorAction SilentlyContinue)){throw 'Der lokale Spieldienst ist nicht mehr aktiv.'}
  $running=@(Get-Process -Name 'GC.Controllers' -ErrorAction SilentlyContinue | Where-Object {$_.Path -and [IO.Path]::GetFullPath($_.Path) -eq $target})
  $needsBuild=-not (Test-Path -LiteralPath $target) -or (Get-Item -LiteralPath $source).LastWriteTimeUtc -gt (Get-Item -LiteralPath $target).LastWriteTimeUtc
  $live=$null;try {$live=Get-Content -LiteralPath $liveFile -Raw | ConvertFrom-Json}catch{}
  # PowerShell 7 converts ISO JSON timestamps to DateTime; Windows PowerShell
  # keeps strings. Avoid a culture-dependent string round trip in either host.
  $liveAt=$null
  try {if($live.at -is [DateTime]){$liveAt=$live.at.ToUniversalTime()}elseif($live.at){$liveAt=[DateTime]::Parse([string]$live.at,[Globalization.CultureInfo]::InvariantCulture,[Globalization.DateTimeStyles]::RoundtripKind).ToUniversalTime()}}catch{}
  $fresh=$liveAt -and ([DateTime]::UtcNow-$liveAt).TotalSeconds -lt 3
  $healthy=-not $needsBuild -and $fresh -and $live.version -ge 7 -and $live.parentPid -eq $ParentPid -and @($running | Where-Object {$_.Id -eq $live.pid}).Count -eq 1
  if($healthy){Write-ControllerStatus 'ready';return}
  # Only this project's exact executable is stopped. A stale process is not a heartbeat.
  foreach($owned in $running){try {if(-not $owned.HasExited){$owned.Kill();$owned.WaitForExit(5000) | Out-Null}}catch{if(-not $owned.HasExited){throw}}}
  Write-ControllerStatus 'starting'
  if($needsBuild){
    foreach($dll in @('SharpDX.dll','SharpDX.DirectInput.dll')){Copy-Item -LiteralPath (Join-Path $NucleusRoot $dll) -Destination (Join-Path $localRoot $dll) -Force}
    $compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
    & $compiler /nologo /target:winexe /platform:x86 /reference:System.Windows.Forms.dll /reference:System.Web.Extensions.dll "/reference:$(Join-Path $NucleusRoot 'SharpDX.dll')" "/reference:$(Join-Path $NucleusRoot 'SharpDX.DirectInput.dll')" "/out:$target" $source
    if($LASTEXITCODE -ne 0){throw 'Controller-Monitor konnte nicht gebaut werden.'}
  }
  $started=Start-Process -FilePath $target -ArgumentList @('"'+$NucleusRoot+'"','--background','--parent',"$ParentPid") -WorkingDirectory $localRoot -WindowStyle Hidden -PassThru
  for($attempt=0;$attempt -lt 30;$attempt++){
    Start-Sleep -Milliseconds 100
    if($started.HasExited){throw 'Controller-Monitor wurde unerwartet beendet.'}
    try {$live=Get-Content -LiteralPath $liveFile -Raw | ConvertFrom-Json;if($live.version -ge 7 -and $live.pid -eq $started.Id -and $live.parentPid -eq $ParentPid){Write-ControllerStatus 'ready';return}}catch{}
  }
  throw 'Controller-Monitor sendet keine Daten. start.bat auf dem Windows-Desktop erneut oeffnen.'
} catch {Write-ControllerStatus 'error' $_.Exception.Message;throw}
finally {if($ownsMutex){$startMutex.ReleaseMutex()};$startMutex.Dispose()}
