$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try {
    $target='armv7-unknown-linux-musleabi'
    $env:CARGO_TARGET_ARMV7_UNKNOWN_LINUX_MUSLEABI_LINKER='rust-lld'
    $cargo=Join-Path $HOME '.cargo/bin/cargo.exe'
    & $cargo build --release --locked --target $target
    if($LASTEXITCODE){ throw 'Rust build failed' }
    & $cargo test --no-run --release --locked --target $target
    if($LASTEXITCODE){ throw 'Rust test build failed' }
    Copy-Item "target/$target/release/dark-server" '../packages/dark-server-1.6.0-arm'
} finally {Pop-Location}
