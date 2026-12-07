$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$serverInfo=Join-Path $projectRoot '.local\server.json'
if(-not (Test-Path -LiteralPath $serverInfo)){exit 0}
$info=Get-Content -LiteralPath $serverInfo -Raw | ConvertFrom-Json
try {
  $boot=Invoke-RestMethod -Uri "http://127.0.0.1:$($info.port)/api/bootstrap" -TimeoutSec 2
  if($boot.instance.root -eq $projectRoot -and $boot.instance.pid -eq $info.pid){
    Invoke-RestMethod -Uri "http://127.0.0.1:$($info.port)/api/shutdown" -Method Post -ContentType 'application/json' -Headers @{'X-GC-Token'=$boot.token} -Body '{}' | Out-Null
  } else {Write-Host 'Der Dienst an diesem Port gehoert nicht zu diesem Projekt.';exit 1}
} catch {Write-Host 'Der lokale Dienst ist bereits beendet.'}
