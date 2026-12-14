param(
 [Parameter(Mandatory=$true)][ValidatePattern('^[a-p]{32}$')][string]$ExtensionId,
 [Parameter(Mandatory=$true)][string]$Executable
)
$ErrorActionPreference = 'Stop'
$exe = (Resolve-Path -LiteralPath $Executable).Path
if (-not (Test-Path -LiteralPath $exe -PathType Leaf) -or [IO.Path]::GetExtension($exe) -ne '.exe') { throw 'Executable must be an existing EXE file' }
$folder = Join-Path $env:LOCALAPPDATA 'FlowPilot'
New-Item -ItemType Directory -Path $folder -Force | Out-Null
$manifest = Join-Path $folder 'native-host.json'
$data = @{name='com.flowpilot.bridge';description='FlowPilot local bridge';path=$exe;type='stdio';allowed_origins=@("chrome-extension://$ExtensionId/")}
[IO.File]::WriteAllText($manifest, ($data | ConvertTo-Json -Depth 4), [Text.UTF8Encoding]::new($false))
$key = 'HKCU:\Software\Google\Chrome\NativeMessagingHosts\com.flowpilot.bridge'
New-Item -Path $key -Force | Out-Null
Set-Item -Path $key -Value $manifest
Write-Output 'FlowPilot bridge registered for current user.'
