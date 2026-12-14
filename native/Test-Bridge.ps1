param([Parameter(Mandatory=$true)][string]$Executable)
$ErrorActionPreference='Stop'
$p=[Diagnostics.Process]::new()
$p.StartInfo.FileName=(Resolve-Path -LiteralPath $Executable).Path
$p.StartInfo.UseShellExecute=$false
$p.StartInfo.RedirectStandardInput=$true
$p.StartInfo.RedirectStandardOutput=$true
$p.StartInfo.CreateNoWindow=$true
try {
 if(-not $p.Start()){throw 'Cannot start bridge'}
 $writer=[IO.BinaryWriter]::new($p.StandardInput.BaseStream)
 $reader=[IO.BinaryReader]::new($p.StandardOutput.BaseStream)
 foreach($case in @(
  @{json='{"action":"progress-v1","state":3,"step":1,"total":5001}';ok=$false;status='unsupported'},
  @{json='{"action":"progress-v1","state":3,"step":1,"total":2,"extra":"SYNTHETIC"}';ok=$false;status='unsupported'},
  @{json='{"action":"progress-v1","state":4,"step":1,"total":2}';ok=$false;status='unsupported'},
  @{json='{"action":"progress-v1","state":255,"step":1,"total":2}';ok=$false;status='unsupported'},
  @{json='{"action":"ping"}';ok=$true;status='ready'},@{json='{"action":"ping","extra":"SYNTHETIC"}';ok=$false;status='unsupported'},@{json='{"action":"unknown"}';ok=$false;status='unsupported'},@{json='{';ok=$false;status='invalid_json'})){
  $bytes=[Text.Encoding]::UTF8.GetBytes($case.json)
  $writer.Write([uint32]$bytes.Length);$writer.Write($bytes);$writer.Flush()
  $length=$reader.ReadUInt32()
  if($length -eq 0 -or $length -gt 65536){throw 'Invalid response length'}
  $body=$reader.ReadBytes([int]$length)
  if($body.Length -ne $length){throw 'Truncated response'}
  $reply=[Text.Encoding]::UTF8.GetString($body)|ConvertFrom-Json
  if($reply.ok -ne $case.ok -or $reply.status -ne $case.status){throw 'Unexpected response'}
 }
 # With stdin held open, a competing profile must exit instead of advertising readiness.
 $other=[Diagnostics.Process]::new()
 $other.StartInfo=$p.StartInfo
 try{
  if(!$other.Start()){throw 'Cannot start competing bridge'}
  if(!$other.WaitForExit(4000) -or $other.ExitCode -eq 0){throw 'Second bridge accepted'}
 }finally{if(!$other.HasExited){$other.Kill()};$other.Dispose()}
 $p.StandardInput.Close()
 if(-not $p.WaitForExit(5000) -or $p.ExitCode -ne 0){throw 'Bridge did not exit cleanly'}
 Write-Output 'Bridge protocol and exclusivity tests passed.'
} finally {if(-not $p.HasExited){$p.Kill()};$p.Dispose()}
