$ErrorActionPreference='Stop'
$exe=Join-Path $PSScriptRoot 'FlowPilot.Bridge.exe'
if(!(Test-Path -LiteralPath $exe -PathType Leaf)){throw 'Run this script from the published native folder.'}
& $exe --unregister-owned-bridge
if($LASTEXITCODE -ne 0){throw 'Could not check or remove registration.'}
Write-Output 'Registration removed if owned by this copy.'
