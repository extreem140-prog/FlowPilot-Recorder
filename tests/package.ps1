$ErrorActionPreference='Stop'
function Test-Launch([string]$folder) {
  foreach($file in @('extension\manifest.json','native\FlowPilot.Bridge.exe','README.txt')){
    if(!(Test-Path (Join-Path $folder $file))){throw 'Incomplete distribution'}
  }
  $p=Start-Process (Join-Path $folder 'desktop\FlowPilot.Desktop.exe') -PassThru
  try{
    for($i=0;$i -lt 60;$i++){
      Start-Sleep -Milliseconds 250
      $p.Refresh()
      if($p.HasExited){throw 'Desktop exited early'}
      if($p.MainWindowTitle -like 'FlowPilot*' -and $p.Responding){return}
    }
    throw 'Desktop window did not open'
  }finally{
    if(!$p.HasExited){$null=$p.CloseMainWindow();if(!$p.WaitForExit(5000)){$p.Kill();throw 'Desktop shutdown failed'}}
    $p.Dispose()
  }
}
$portable=Join-Path $env:RUNNER_TEMP 'Portable test'
Expand-Archive dist/*portable.zip $portable
Test-Launch $portable
$installed=Join-Path $env:RUNNER_TEMP 'Installed test'
$setup=(Get-Item dist/*setup.exe).FullName
function Install-TestCopy {
$result=Start-Process $setup -ArgumentList "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /DIR=`"$installed`"" -Wait -PassThru
if($result.ExitCode){throw 'Installation failed'}
}
function Remove-TestCopy {
$result=Start-Process (Join-Path $installed 'unins000.exe') -ArgumentList '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART' -Wait -PassThru
if($result.ExitCode -or (Test-Path "$installed\desktop\FlowPilot.Desktop.exe")){throw 'Uninstall failed'}

}
$manifest=Join-Path $env:LOCALAPPDATA 'FlowPilot\native-host.json'
$key='HKCU:\Software\Google\Chrome\NativeMessagingHosts\com.flowpilot.bridge'
if((Test-Path $manifest) -or (Test-Path $key)){throw 'Expected a clean test profile'}
function Register-TestCopy([string]$folder) {
  & (Join-Path $folder 'native\Register-Bridge.ps1') -ExtensionId ('a'*32) -Executable (Join-Path $folder 'native\FlowPilot.Bridge.exe')
}
Install-TestCopy
Test-Launch $installed
Register-TestCopy $installed
& (Join-Path $portable 'native\Unregister-Bridge.ps1')
if(!(Test-Path $manifest) -or !(Test-Path $key)){throw 'Portable copy removed installed registration'}
Remove-TestCopy
if((Test-Path $manifest) -or (Test-Path $key)){throw 'Stale installed registration'}
Install-TestCopy
Register-TestCopy $portable
Remove-TestCopy
if(!(Test-Path $manifest) -or !(Test-Path $key)){throw 'Uninstaller removed portable registration'}
if((Get-Content -Raw $manifest|ConvertFrom-Json).path -ne (Join-Path $portable 'native\FlowPilot.Bridge.exe')){throw 'Wrong registration owner'}
& (Join-Path $portable 'native\Unregister-Bridge.ps1')
if((Test-Path $manifest) -or (Test-Path $key)){throw 'Stale portable registration'}
