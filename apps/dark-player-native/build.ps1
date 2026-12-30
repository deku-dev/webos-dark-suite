param([switch]$Probe,[switch]$Fixture)
$ErrorActionPreference='Stop'
$tv=Split-Path (Split-Path $PSScriptRoot)
Push-Location "$tv/.build/player"
try {
    New-Item -ItemType Directory runtime -Force | Out-Null
    Copy-Item "$PSScriptRoot/appinfo.json","$PSScriptRoot/icon.png","$PSScriptRoot/largeIcon.png" runtime
    $source=if ($Probe) { 'probe.c' } else { 'main.c' }
    $output=if ($Probe -or $Fixture) { 'test-player' } else { 'runtime/dark-player' }
    $flags=if ($Fixture) { '-DQA_ONLY' } else { '-DPRODUCTION' }
    & ..\native\py\ziglang\zig.exe cc -target arm-linux-gnueabi.2.31 -mcpu=cortex_a9 -Os $flags -I ../native/SDL2-2.0.14/include -Wall -Wextra -Werror "$PSScriptRoot/$source" ../native/libSDL2-2.0.so.0 ./libSDL2_ttf-2.0.so.0 ./libSDL2_image-2.0.so.0 ./libcurl.so.4 ../native/libglib-2.0.so.0 ../native/libluna-service2.so.3 ../native/libjson-c.so.5 -lm -o $output -s
    if ($LASTEXITCODE) { throw 'Build failed' }
    if (!$Probe -and !$Fixture) {
        python "$tv/tools/package_ipk.py" runtime
        if ($LASTEXITCODE) { throw 'Packaging failed' }
    }
} finally { Pop-Location }
