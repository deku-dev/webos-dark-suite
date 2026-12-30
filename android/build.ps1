$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot
$Sdk = "$env:LOCALAPPDATA\Android\Sdk"
$BuildTools = "$Sdk\build-tools\35.0.0"
$AndroidJar = "$Sdk\platforms\android-35\android.jar"

$Out = Join-Path $Root "build"
$Obj = Join-Path $Out "obj"
$ResFlat = Join-Path $Out "res_flat"
$DexDir = Join-Path $Out "dex"

Remove-Item -Recurse -Force $Out -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $Obj, $ResFlat, $DexDir, "$Root\res\mipmap-xxhdpi", "$Root\res\mipmap-xxxhdpi" | Out-Null

# Copy crisp app icons
Copy-Item (Join-Path $Root "..\remote-ui\icon.png") "$Root\res\mipmap-xxhdpi\ic_launcher.png" -Force
Copy-Item (Join-Path $Root "..\remote-ui\icon512.png") "$Root\res\mipmap-xxxhdpi\ic_launcher.png" -Force

# 1. Compile resources with aapt2
& "$BuildTools\aapt2.exe" compile --dir "$Root\res" -o "$ResFlat\resources.zip"

# 2. Link resources & manifest -> base APK + R.java
& "$BuildTools\aapt2.exe" link `
    -I $AndroidJar `
    --manifest "$Root\AndroidManifest.xml" `
    --java $Obj `
    -o "$Out\unaligned.apk" `
    "$ResFlat\resources.zip"

# 3. Compile Java sources
$javaFiles = @(Get-ChildItem -Recurse "$Root\src", $Obj -Filter "*.java" | ForEach-Object { $_.FullName })
javac --release 11 -classpath $AndroidJar -d $Obj $javaFiles

# 4. Convert .class -> classes.dex with d8
$classFiles = @(Get-ChildItem -Recurse $Obj -Filter "*.class" | ForEach-Object { $_.FullName })
& "$BuildTools\d8.bat" --min-api 26 --lib $AndroidJar --output $DexDir $classFiles

# 5. Add classes.dex into unaligned.apk
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open("$Out\unaligned.apk", "Update")
[System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, "$DexDir\classes.dex", "classes.dex") | Out-Null
$zip.Dispose()

# 6. Zipalign
& "$BuildTools\zipalign.exe" -f 4 "$Out\unaligned.apk" "$Out\aligned.apk"

# 7. Ensure persistent signing keystore (so future APK updates upgrade in-place!)
$Keystore = Join-Path $Root "release.keystore"
$KeystorePass = if ($env:KEYSTORE_PASS) { $env:KEYSTORE_PASS } else { "changeit" }
if (-not (Test-Path $Keystore)) {
    keytool -genkeypair -v -keystore $Keystore -alias lgremote -keyalg RSA -keysize 2048 -validity 10000 `
        -storepass $KeystorePass -keypass $KeystorePass `
        -dname "CN=Deku, OU=Home, O=LGDarkRemote, L=UA, C=UA"
}

# 8. Sign APK (v1 + v2 + v3)
$FinalApk = Join-Path $Out "lg-dark-remote.apk"
& "$BuildTools\apksigner.bat" sign `
    --ks $Keystore `
    --ks-key-alias lgremote `
    --ks-pass "pass:$KeystorePass" `
    --key-pass "pass:$KeystorePass" `
    --out $FinalApk `
    "$Out\aligned.apk"

& "$BuildTools\apksigner.bat" verify --verbose $FinalApk
$sizeKb = [math]::Round((Get-Item $FinalApk).Length / 1024, 1)
Write-Output "APK_BUILD_OK: $FinalApk ($sizeKb KB)"
