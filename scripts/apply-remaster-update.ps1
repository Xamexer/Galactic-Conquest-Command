param([Parameter(Mandatory=$true)][string]$Plan)
$ErrorActionPreference='Stop'
$workspace=[IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
$entry=Get-Content -LiteralPath $Plan -Raw | ConvertFrom-Json
$expected='D:\Spiele\SteamLibrary\steamapps\common\Star Wars Battlefront II Classic\GameData'
$target=[IO.Path]::GetFullPath($entry.target).TrimEnd('\')
$source=[IO.Path]::GetFullPath($entry.source).TrimEnd('\')
$backup=[IO.Path]::GetFullPath($entry.backup.directory).TrimEnd('\')
if($target -ne $expected){throw 'Unerwartete Spielinstallation.'}
if(-not $source.StartsWith($workspace+'\.local\downloads\',[StringComparison]::OrdinalIgnoreCase)){throw 'Staging liegt außerhalb des Projekts.'}
if(-not $backup.StartsWith($workspace+'\.local\backups\',[StringComparison]::OrdinalIgnoreCase)){throw 'Sicherung liegt außerhalb des Projekts.'}
if(Get-Process -Name BattlefrontII,GC.Launcher -ErrorAction SilentlyContinue){throw 'Vor dem Update die eigene Spielsitzung schließen.'}
function ChildPath([string]$root,[string]$relative){$path=[IO.Path]::GetFullPath((Join-Path $root $relative));if(-not $path.StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase)){throw 'Unzulässiger Dateipfad.'};return $path}
$changes=@($entry.files | Where-Object {$_.action -in @('replace','add')})
New-Item -ItemType Directory -Path $backup -Force | Out-Null
foreach($file in $changes){
  $from=ChildPath $source $file.relative
  if((Get-FileHash -LiteralPath $from -Algorithm SHA256).Hash -ne $file.sha256){throw "Staging geändert: $($file.relative)"}
  $to=ChildPath $target $file.relative
  if($file.action -eq 'replace'){
    if((Get-FileHash -LiteralPath $to -Algorithm SHA256).Hash -ne $file.previousSha256){throw "Original inzwischen geändert: $($file.relative)"}
    $saved=ChildPath $backup $file.relative
    New-Item -ItemType Directory -Path (Split-Path -Parent $saved) -Force | Out-Null
    Copy-Item -LiteralPath $to -Destination $saved -Force
    if((Get-FileHash -LiteralPath $saved -Algorithm SHA256).Hash -ne $file.previousSha256){throw 'Sicherung konnte nicht bestätigt werden.'}
  }
}
$applied=[Collections.Generic.List[object]]::new()
try {
  foreach($file in $changes){
    $from=ChildPath $source $file.relative;$to=ChildPath $target $file.relative
    New-Item -ItemType Directory -Path (Split-Path -Parent $to) -Force | Out-Null
    $temporary=$to+'.gc-update-'+[Guid]::NewGuid().ToString('N')
    Copy-Item -LiteralPath $from -Destination $temporary
    $replaced=$to+'.gc-previous-'+[Guid]::NewGuid().ToString('N')
    if(Test-Path -LiteralPath $to){[IO.File]::Replace($temporary,$to,$replaced)}else{[IO.File]::Move($temporary,$to)}
    $applied.Add($file)
    if((Get-FileHash -LiteralPath $to -Algorithm SHA256).Hash -ne $file.sha256){throw "Übernahme nicht bestätigt: $($file.relative)"}
    if(Test-Path -LiteralPath $replaced){Remove-Item -LiteralPath $replaced}
  }
  @{completedAt=[DateTime]::UtcNow.ToString('o');plan=$Plan;target=$target;backup=$backup;files=$changes.Count;verified=$true} | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $backup 'installation.json') -Encoding UTF8
  Write-Output "November-Update übernommen und geprüft: $($changes.Count) Dateien. Sicherung: $backup"
}catch{
  foreach($file in $applied){$to=ChildPath $target $file.relative;if($file.action -eq 'replace'){Copy-Item -LiteralPath (ChildPath $backup $file.relative) -Destination $to -Force}else{Remove-Item -LiteralPath $to}}
  throw
}
