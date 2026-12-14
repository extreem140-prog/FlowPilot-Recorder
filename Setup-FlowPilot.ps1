param([Parameter(Mandatory=$true)][ValidatePattern('^[a-p]{32}$')][string]$ExtensionId)
$ErrorActionPreference='Stop'
$root=$PSScriptRoot
$exe=Join-Path $root 'native\FlowPilot.Bridge.exe'
$desktop=Join-Path $root 'desktop\FlowPilot.Desktop.exe'
foreach($file in @($exe,$desktop)){if(-not(Test-Path -LiteralPath $file -PathType Leaf)){throw "Missing published executable: $file"}}
& (Join-Path $root 'native\Register-Bridge.ps1') -ExtensionId $ExtensionId -Executable $exe
Write-Output 'Bridge registered. Keep the extracted folder in its current location.'
Start-Process -FilePath $desktop
