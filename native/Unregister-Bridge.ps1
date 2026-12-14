$ErrorActionPreference='Stop'
$key='HKCU:\Software\Google\Chrome\NativeMessagingHosts\com.flowpilot.bridge'
if(Test-Path -LiteralPath $key){Remove-Item -LiteralPath $key -Force}
$file=Join-Path $env:LOCALAPPDATA 'FlowPilot\native-host.json'
if(Test-Path -LiteralPath $file){Remove-Item -LiteralPath $file -Force}
Write-Output 'FlowPilot bridge registration removed.'
