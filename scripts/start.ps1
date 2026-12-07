$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
& (Join-Path $PSScriptRoot 'recover-session.ps1')
$nodeCommand=Get-Command node.exe -ErrorAction SilentlyContinue
if(-not $nodeCommand){Write-Host 'Node.js 22 oder neuer wird benoetigt: https://nodejs.org/' -ForegroundColor Yellow;exit 1}
$nodeMajor=[int]((& $nodeCommand.Source --version).TrimStart('v').Split('.')[0])
if($nodeMajor -lt 22){Write-Host 'Bitte Node.js auf Version 22 oder neuer aktualisieren.';exit 1}
$port=3737
if($env:GC_PORT){$port=[int]$env:GC_PORT}
$url="http://127.0.0.1:$port"
function Open-CommandScreen {
  if($script:args -contains '--no-browser'){return}
  if($script:args -notcontains '--windowed'){
    $browserCandidates=@("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe","${env:ProgramFiles}\Microsoft\Edge\Application\msedge.exe","${env:ProgramFiles}\Google\Chrome\Application\chrome.exe")
    foreach($browserPath in $browserCandidates){
      if(Test-Path -LiteralPath $browserPath){
        $profileRoot=Join-Path $projectRoot '.local\browser-profile'
        New-Item -ItemType Directory -Path $profileRoot -Force | Out-Null
        Start-Process -FilePath $browserPath -ArgumentList @("--app=$url",'--start-fullscreen','--autoplay-policy=no-user-gesture-required',('--user-data-dir="'+$profileRoot+'"')) -WindowStyle Normal;return
      }
    }
  }
  Start-Process $url
}
$existing=$null
try {$existing=Invoke-RestMethod -Uri "$url/api/bootstrap" -TimeoutSec 2} catch {}
if($existing.token){
  try {& (Join-Path $PSScriptRoot 'controllers-start.ps1') -NucleusRoot $existing.system.nucleusDir -ParentPid $existing.instance.pid} catch {Write-Warning $_.Exception.Message}
  Open-CommandScreen;exit 0
}
$localRoot=Join-Path $projectRoot '.local'
New-Item -ItemType Directory -Path $localRoot -Force | Out-Null
$serverFile=Join-Path $projectRoot 'server.mjs'
$process=Start-Process -FilePath $nodeCommand.Source -ArgumentList @('"'+$serverFile+'"') -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $localRoot 'server.log') -RedirectStandardError (Join-Path $localRoot 'server-errors.log')
for($attempt=0;$attempt -lt 40;$attempt++){
  Start-Sleep -Milliseconds 250
  if($process.HasExited){Write-Host (Get-Content (Join-Path $localRoot 'server-errors.log') -Raw);exit 1}
  $ready=$null
  try {$ready=Invoke-RestMethod -Uri "$url/api/bootstrap" -TimeoutSec 1} catch {}
  if($ready.token){try {& (Join-Path $PSScriptRoot 'controllers-start.ps1') -NucleusRoot $ready.system.nucleusDir -ParentPid $ready.instance.pid} catch {Write-Warning $_.Exception.Message};Open-CommandScreen;exit 0}
}
Write-Host "Der lokale Dienst antwortet noch nicht. Log: $localRoot\server-errors.log"
exit 1
