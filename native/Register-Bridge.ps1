param(
 [Parameter(Mandatory=$true)][ValidatePattern('^[a-p]{32}$')][string]$ExtensionId,
 [Parameter(Mandatory=$true)][string]$Executable
)
$ErrorActionPreference = 'Stop'
if ($ExtensionId -cnotmatch '\A[a-p]{32}\z') { throw 'Invalid extension ID' }
$exe = (Resolve-Path -LiteralPath $Executable).Path
if (-not (Test-Path -LiteralPath $exe -PathType Leaf) -or [IO.Path]::GetFileName($exe) -ne 'FlowPilot.Bridge.exe') { throw 'Select FlowPilot.Bridge.exe' }
$folder = Join-Path $env:LOCALAPPDATA 'FlowPilot'
New-Item -ItemType Directory -Path $folder -Force | Out-Null
$manifest = Join-Path $folder 'native-host.json'
$data = @{name='com.flowpilot.bridge';description='FlowPilot local bridge';path=$exe;type='stdio';allowed_origins=@("chrome-extension://$ExtensionId/")}
[IO.File]::WriteAllText($manifest, ($data | ConvertTo-Json -Depth 4), [Text.UTF8Encoding]::new($false))
$key = 'HKCU:\Software\Google\Chrome\NativeMessagingHosts\com.flowpilot.bridge'
New-Item -Path $key -Force | Out-Null
Set-Item -Path $key -Value $manifest
Write-Output 'FlowPilot bridge registered for current user.'
