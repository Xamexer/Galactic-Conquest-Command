param([Parameter(Mandatory=$true)][string]$NucleusRoot)
$ErrorActionPreference='Stop'
Add-Type -Path (Join-Path $NucleusRoot 'SharpDX.dll')
Add-Type -Path (Join-Path $NucleusRoot 'SharpDX.DirectInput.dll')
Add-Type -AssemblyName System.Windows.Forms
$direct = New-Object SharpDX.DirectInput.DirectInput
$inputWindow=New-Object System.Windows.Forms.Form
$result = @()
try {
  $devices=$direct.GetDevices([SharpDX.DirectInput.DeviceClass]::GameControl,[SharpDX.DirectInput.DeviceEnumerationFlags]::AttachedOnly)
  foreach($device in $devices){
    $joystick=$null
    $pressed=$false
    $buttons=New-Object bool[] 16
    $axes=New-Object float[] 2
    $pollError=$null
    try {
      $joystick=New-Object SharpDX.DirectInput.Joystick($direct,$device.InstanceGuid)
      $joystick.SetCooperativeLevel($inputWindow.Handle,([SharpDX.DirectInput.CooperativeLevel]::Background -bor [SharpDX.DirectInput.CooperativeLevel]::NonExclusive))
      $joystick.Acquire()
      $joystick.Poll()
      $state=$joystick.GetCurrentState()
      $map=@(0,1,2,3,4,5,-1,-1,6,7,8,9)
      for($i=0;$i -lt $map.Length;$i++){if($map[$i] -ge 0 -and $map[$i] -lt $state.Buttons.Length){$buttons[$i]=$state.Buttons[$map[$i]]}}
      $trigger=($state.Z-32767.5)/32767.5;$buttons[6]=$trigger -gt .4;$buttons[7]=$trigger -lt -.4
      $pov=-1;if($state.PointOfViewControllers.Length){$pov=$state.PointOfViewControllers[0]}
      if($pov -ge 0){$buttons[12]=$pov -ge 31500 -or $pov -le 4500;$buttons[13]=$pov -ge 13500 -and $pov -le 22500;$buttons[14]=$pov -ge 22500 -and $pov -le 31500;$buttons[15]=$pov -ge 4500 -and $pov -le 13500}
      $axes[0]=[float]($state.X/32767.5-1);$axes[1]=[float]($state.Y/32767.5-1);$pressed=$buttons[0]
    } catch {$pollError=$_.Exception.Message} finally {if($joystick){try{$joystick.Unacquire()}catch{};$joystick.Dispose()}}
    $result+=@{guid=$device.InstanceGuid.ToString();name=$device.ProductName;pressed=$pressed;buttons=$buttons;axes=$axes;error=$pollError}
  }
} finally {$inputWindow.Dispose();$direct.Dispose()}
ConvertTo-Json -InputObject @($result) -Compress -Depth 4
