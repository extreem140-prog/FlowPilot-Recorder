# Run only in an isolated CI desktop. Never inject keyboard input.
$ErrorActionPreference='Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class KeysTest {
 [DllImport("user32.dll")] public static extern bool RegisterHotKey(IntPtr window,int id,uint modifiers,uint key);
 [DllImport("user32.dll")] public static extern bool UnregisterHotKey(IntPtr window,int id);
 [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window,uint message,IntPtr id,IntPtr data);
}
'@
function Test-Free([uint32]$key) {
  if([KeysTest]::RegisterHotKey([IntPtr]::Zero, 99, 0, $key)){
    [void][KeysTest]::UnregisterHotKey([IntPtr]::Zero,99)
    return $true
  }
  return $false
}
function Start-Editor {
  $app=Start-Process ./out/desktop/FlowPilot.Desktop.exe -PassThru
  for($i=0;$i -lt 80;$i++){
    Start-Sleep -Milliseconds 150
    $app.Refresh()
    if($app.MainWindowTitle -like 'FlowPilot*'){return $app}
    if($app.HasExited){throw 'Unexpected shutdown'}
  }
  throw 'No WPF window'
}
function Close-Editor($app) {
  if(!$app.HasExited){
    [void]$app.CloseMainWindow()
    if(!$app.WaitForExit(5000)){$app.Kill();throw 'Exit timeout'}
  }
  $app.Dispose()
}
if(!(Test-Free 119) -or !(Test-Free 120)){throw 'F8/F9 already occupied on runner'}
$app=Start-Editor
try{
  if((Test-Free 119) -or (Test-Free 120)){throw 'Missing global hotkey'}
  foreach($id in @(1,2)){
    $server=[IO.Pipes.NamedPipeServerStream]::new('FlowPilot.Status.v1',[IO.Pipes.PipeDirection]::InOut,1,[IO.Pipes.PipeTransmissionMode]::Byte,[IO.Pipes.PipeOptions]::Asynchronous)
    try{
      $wait=$server.WaitForConnectionAsync()
      if(![KeysTest]::PostMessage($app.MainWindowHandle,0x312,$id,(118+$id)*65536)){throw 'WM_HOTKEY failed'}
      if(!$wait.Wait(3500)){throw 'No desktop command'}
      $byte=$server.ReadByte()
      if($byte -ne ($id+1)){throw 'Incorrect desktop command'}
      $server.WriteByte($byte)
      Start-Sleep -Milliseconds 100
    }finally{$server.Dispose()}
  }
}finally{Close-Editor $app}
if(!(Test-Free 119) -or !(Test-Free 120)){throw 'Keys not released'}
if(![KeysTest]::RegisterHotKey([IntPtr]::Zero,98,0,119)){throw 'Cannot simulate conflict'}
try{
  $app=Start-Editor
  try{
    if(!(Test-Free 120)){throw 'Partial registration left after conflict'}
  }finally{Close-Editor $app}
}finally{[void][KeysTest]::UnregisterHotKey([IntPtr]::Zero,98)}

# Check startup with alternate bindings and a corrupted preference in an isolated runner.
if($env:GITHUB_ACTIONS -eq 'true'){
  $library=Join-Path $env:LOCALAPPDATA 'FlowPilot\Library'
  $settings=Join-Path $library 'hotkeys.bin'
  if(Test-Path -LiteralPath $settings){throw 'Expected a clean runner profile'}
  New-Item -ItemType Directory -Path $library -Force | Out-Null
  try{
    [IO.File]::WriteAllBytes($settings,[byte[]]@(1,5,6))
    $app=Start-Editor
    try{
      if((Test-Free 117) -or (Test-Free 118) -or !(Test-Free 119) -or !(Test-Free 120)){
        throw 'Custom F6/F7 pair was not restored'
      }
    }finally{Close-Editor $app}
    if(!(Test-Free 117) -or !(Test-Free 118)){throw 'Custom hotkeys not released'}
    [IO.File]::WriteAllBytes($settings,[byte[]]@(1,1,1))
    $app=Start-Editor
    try{
      if((Test-Free 119) -or (Test-Free 120)){throw 'Invalid preference did not fall back to F8/F9'}
    }finally{Close-Editor $app}
  }finally{
    if(Test-Path -LiteralPath $settings){Remove-Item -LiteralPath $settings}
  }
}
