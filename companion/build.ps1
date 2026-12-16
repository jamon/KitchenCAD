[CmdletBinding()]
param(
    [string]$SteamApps = 'F:\SteamLibrary\steamapps',
    [string]$Game = (Join-Path $SteamApps 'common\PlateUp\PlateUp'),
    [string]$Harmony = (Join-Path $SteamApps 'workshop\content\1599600\2898033283\0Harmony.dll'),
    [switch]$Install
)
$ErrorActionPreference = 'Stop'
$managed = Join-Path $Game 'PlateUp_Data\Managed'
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$refs = @('mscorlib','netstandard','System','System.Core','System.Runtime','System.Runtime.Serialization',
    'System.Xml','UnityEngine.CoreModule','Unity.Collections','Unity.Entities','Unity.Mathematics',
    'Unity.Jobs','Unity.Burst','KitchenMods','Kitchen.Common','Kitchen.Layouts','Kitchen.GameData',
    'Kitchen.RestaurantMode','KitchenMode','Kitchen.FranchiseMode','Newtonsoft.Json',
    'Sirenix.Serialization','Kitchen.Persistence') |
    ForEach-Object { Join-Path $managed "$_.dll" }
$refs += $Harmony
foreach ($file in @($csc) + $refs) {
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing build dependency: $file" }
}
$out = Join-Path $PSScriptRoot 'bin\HutDiagnostics.dll'
New-Item -ItemType Directory -Force -Path (Split-Path $out) | Out-Null
$references = $refs | ForEach-Object { "/reference:$_" }
& $csc /nologo /noconfig /nostdlib+ /target:library /optimize+ /warn:4 "/out:$out" @references (Join-Path $PSScriptRoot 'HutDiagnostics.cs')
if ($LASTEXITCODE) { throw 'Companion build failed. Nothing installed.' }
Write-Host "Built $out"
if ($Install) {
    if (Get-Process -Name PlateUp -ErrorAction SilentlyContinue) { throw 'Close PlateUp before installing. The build is ready; nothing was installed.' }
    $target = Join-Path $Game 'Mods\HutDiagnostics\Content\HutDiagnostics.dll'
    New-Item -ItemType Directory -Force -Path (Split-Path $target) | Out-Null
    Copy-Item -LiteralPath $out -Destination $target
    if ((Get-FileHash -LiteralPath $target).Hash -ne (Get-FileHash -LiteralPath $out).Hash) { throw "Installed file differs from build: $target" }
    Write-Host "Installed $target. Start PlateUp normally."
}
