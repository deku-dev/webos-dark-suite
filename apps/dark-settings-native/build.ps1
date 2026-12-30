$ErrorActionPreference = 'Stop'
$tv = Split-Path (Split-Path $PSScriptRoot)
$build = Join-Path $tv '.build/settings-native'
New-Item -ItemType Directory -Path "$build/runtime" -Force | Out-Null

Copy-Item "$PSScriptRoot/appinfo.json" "$build/runtime/appinfo.json" -Force
Copy-Item "$tv/apps/dark-settings/icon.png","$tv/apps/dark-settings/largeIcon.png" "$build/runtime" -Force

$zig = Join-Path $tv '.build/native/py/ziglang/zig.exe'
$inc = Join-Path $tv '.build/native/SDL2-2.0.14/include'
$nat = Join-Path $tv '.build/native'
$ply = Join-Path $tv '.build/player'

& $zig cc -target arm-linux-gnueabi.2.31 -mcpu=cortex_a9 -Os `
    -I $inc -Wall -Wextra -Werror `
    "$PSScriptRoot/main.c" `
    "$nat/libSDL2-2.0.so.0" "$ply/libSDL2_ttf-2.0.so.0" `
    "$nat/libglib-2.0.so.0" "$nat/libluna-service2.so.3" "$nat/libjson-c.so.5" `
    -lm -ldl -o "$build/runtime/dark-settings" -s
if ($LASTEXITCODE) { throw 'Failed to compile dark-settings' }

python "$tv/tools/package_ipk.py" "$build/runtime"
if ($LASTEXITCODE) { throw 'Failed to package dark-settings' }
