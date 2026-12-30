$ErrorActionPreference = 'Stop'
$tv = Split-Path (Split-Path $PSScriptRoot)
$build = Join-Path $tv '.build/native'
Push-Location $build
try {
    New-Item -ItemType Directory -Path runtime -Force | Out-Null
    Copy-Item "$PSScriptRoot/appinfo.json","$PSScriptRoot/icon.png","$PSScriptRoot/largeIcon.png" runtime
    node "$PSScriptRoot/assets.cjs"
    if ($LASTEXITCODE) { throw 'Failed to render atlas' }
    & .\py\ziglang\zig.exe cc -target arm-linux-gnueabi.2.31 -mcpu=cortex_a9 -Os -I SDL2-2.0.14/include -I . -Wall -Wextra -Werror "$PSScriptRoot/main.c" ./libSDL2-2.0.so.0 ./libz.so.1 ./libglib-2.0.so.0 ./libluna-service2.so.3 ./libjson-c.so.5 -o runtime/dark-home -s
    if ($LASTEXITCODE) { throw 'Failed to compile' }
    python "$tv/tools/package_ipk.py" runtime
    if ($LASTEXITCODE) { throw 'Failed to package' }
} finally {
    Pop-Location
}
