$ErrorActionPreference='Stop'
$tv=Split-Path (Split-Path $PSScriptRoot)
Push-Location "$tv/.build/player"
try {
    New-Item -ItemType Directory cinema -Force | Out-Null
    Copy-Item "$PSScriptRoot/appinfo.json","$PSScriptRoot/icon.png","$PSScriptRoot/largeIcon.png" cinema
    python "$PSScriptRoot/seed.py"
    if ($LASTEXITCODE) { throw 'Seed failed' }
    & ..\native\py\ziglang\zig.exe cc -target arm-linux-gnueabi.2.31 -mcpu=cortex_a9 -Os -DPRODUCTION -I ../native/SDL2-2.0.14/include -Wall -Wextra -Werror "$PSScriptRoot/main.c" ../native/libSDL2-2.0.so.0 ./libSDL2_ttf-2.0.so.0 ./libSDL2_image-2.0.so.0 ./libcurl.so.4 ../native/libglib-2.0.so.0 ../native/libluna-service2.so.3 ../native/libjson-c.so.5 -lm -o cinema/dark-cinema -s
    if ($LASTEXITCODE) { throw 'Build failed' }
    python "$tv/tools/package_ipk.py" cinema
    if ($LASTEXITCODE) { throw 'Packaging failed' }
} finally { Pop-Location }
