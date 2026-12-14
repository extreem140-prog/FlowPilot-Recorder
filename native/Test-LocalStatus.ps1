param([Parameter(Mandatory=$true)][string]$Executable)
$ErrorActionPreference='Stop'
$p=[Diagnostics.Process]::new()
$p.StartInfo.FileName=(Resolve-Path -LiteralPath $Executable).Path
$p.StartInfo.UseShellExecute=$false
$p.StartInfo.RedirectStandardInput=$true
$p.StartInfo.RedirectStandardOutput=$true
$p.StartInfo.CreateNoWindow=$true
$started=$false
try {
 $started=$p.Start()
 if(-not $started){throw 'Bridge start failed'}
 $pipe=[IO.Pipes.NamedPipeClientStream]::new('.', 'FlowPilot.Status.v1',[IO.Pipes.PipeDirection]::InOut)
 try {
  $pipe.Connect(5000)
  $pipe.WriteByte(1)
  $pipe.Flush()
  $buffer=[byte[]]::new(1)
  $task=$pipe.ReadAsync($buffer,0,1)
  if(-not $task.Wait(5000)){throw 'IPC response timeout'}
  if($task.Result -ne 1 -or $buffer[0] -ne 1){throw 'Invalid IPC response'}
 } finally {$pipe.Dispose()}
 $reader=[IO.BinaryReader]::new($p.StandardOutput.BaseStream)
 foreach($code in @(2,3)){
  $client=[IO.Pipes.NamedPipeClientStream]::new('.', 'FlowPilot.Status.v1',[IO.Pipes.PipeDirection]::InOut)
  try{
   $client.Connect(5000)
   $client.WriteByte($code)
   if($client.ReadByte() -ne $code){throw 'Command not acknowledged'}
   $n=$reader.ReadUInt32()
   if($n -gt 128){throw 'Invalid command size'}
   $msg=[Text.Encoding]::UTF8.GetString($reader.ReadBytes($n))|ConvertFrom-Json
   if($msg.protocol -ne 1 -or $msg.action -ne @('resume','stop')[$code-2]){throw 'Unexpected command'}
  }finally{$client.Dispose()}
 }
 $p.StandardInput.Close()
 if(-not $p.WaitForExit(5000) -or $p.ExitCode -ne 0){throw 'Bridge shutdown failed'}
 Write-Output 'Local IPC status test passed.'
} finally {if($started -and -not $p.HasExited){$p.Kill()};$p.Dispose()}
