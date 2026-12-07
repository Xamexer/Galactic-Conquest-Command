# Recover only a launcher that already acknowledged this project's stop request.
$projectRoot=Split-Path -Parent $PSScriptRoot
$currentFile=Join-Path $projectRoot '.local\current-session.json'
if(-not (Test-Path -LiteralPath $currentFile)){return}
try {
  $current=Get-Content -LiteralPath $currentFile -Raw | ConvertFrom-Json
  $sessionRoot=[IO.Path]::GetFullPath((Join-Path $projectRoot '.local\sessions'))+[IO.Path]::DirectorySeparatorChar
  $sessionDir=[IO.Path]::GetFullPath($(if($current.launcherDir){$current.launcherDir}else{$current.dir}))
  if(-not $sessionDir.StartsWith($sessionRoot,[StringComparison]::OrdinalIgnoreCase)){return}
  if(-not (Test-Path -LiteralPath (Join-Path $sessionDir 'stop.request'))){return}
  if((Get-Content -LiteralPath (Join-Path $sessionDir 'launcher.status') -Raw).Trim() -ne 'stopped'){return}
  $owned=Get-Process -Id $current.pid -ErrorAction SilentlyContinue
  $expected=[IO.Path]::GetFullPath((Join-Path $projectRoot '.local\nucleus\GC.Launcher.exe'))
  if($owned -and $owned.Path -eq $expected){Stop-Process -Id $owned.Id -ErrorAction Stop}
}catch{Write-Verbose "Sitzungsbereinigung: $_"}
