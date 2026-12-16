# Run with Windows PowerShell in a fresh process, not the running game.
param([string]$SteamApps = 'F:\SteamLibrary\steamapps')
$ErrorActionPreference = 'Stop'
$managed = Join-Path $SteamApps 'common\PlateUp\PlateUp\PlateUp_Data\Managed'
$mods = Join-Path $SteamApps 'workshop\content\1599600'
foreach ($file in @('UnityEngine.CoreModule','Unity.Entities','KitchenMods','Kitchen.Layouts','Kitchen.GameData','Kitchen.Common','KitchenMode','Kitchen.RestaurantMode','Kitchen.FranchiseMode','Newtonsoft.Json')) {
    [void][Reflection.Assembly]::LoadFrom("$managed/$file.dll")
}
[void][Reflection.Assembly]::LoadFrom("$mods/2898033283/0Harmony.dll")
$kd = [Reflection.Assembly]::LoadFrom("$mods/2901012380/ONe.KitchenDesigner.dll")
$mod = [Reflection.Assembly]::LoadFrom("$PSScriptRoot/bin/HutDiagnostics.dll")
$capture = $mod.GetType('HutDiagnostics.Capture', $true)
$loader = $kd.GetType('ONe.KitchenDesigner.KitchenDesigns.KitchenDesignLoader', $true)
$system = [Kitchen.ChristmasPlaceSheds]
$flags = [Reflection.BindingFlags]'DeclaredOnly,Public,NonPublic,Static,Instance'
function Check-Hook([type]$owner, [string]$method, [string]$observer) {
    $original = $owner.GetMethod($method, $flags)
    $hook = $capture.GetMethod($observer, $flags)
    if (!$original -or !$hook) { throw "Missing target or handler: $method -> $observer" }
    foreach ($arg in $hook.GetParameters()) {
        $expected = switch -Regex ($arg.Name) {
            '^__instance$' { $owner }
            '^__result$' { $original.ReturnType }
            '^___(.+)$' { $owner.GetField($Matches[1], $flags).FieldType }
            '^__(\d+)$' { $original.GetParameters()[[int]$Matches[1]].ParameterType }
            default { throw "Unknown hook parameter: $($arg.Name)" }
        }
        if ($expected -ne $arg.ParameterType) { throw "$observer $($arg.Name) expects $($arg.ParameterType), found $expected" }
    }
    Write-Output "$($owner.FullName).$method -> $observer signatures match"
}
Check-Hook $loader CreateMapItem Generated
Check-Hook $system OnUpdate BeginRun
Check-Hook $system Replace Replaced
Check-Hook $system OnUpdate EndRun
if (!$kd.GetType('ONe.KitchenDesigner.KitchenDesignerWindow').GetField('_kitchenDesignValue', $flags)) { throw 'Missing Kitchen Designer code field.' }
