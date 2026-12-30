# webOS Dark Suite

<p align="center">
  <strong>Ultra-fast, dark-minimalist native apps, Rust backend, Android Air-Mouse remote, and non-destructive debloat suite for rooted LG webOS TVs.</strong>
</p>

<p align="center">
  <img alt="Platform" src="https://img.shields.io/badge/webOS-10%20%2F%20Homebrew-a50034?style=flat-square" />
  <img alt="Native TV Apps" src="https://img.shields.io/badge/TV%20Apps-C%20%2B%20SDL2%2FGLES2-5e5ce6?style=flat-square" />
  <img alt="Backend" src="https://img.shields.io/badge/Server-Rust%20ARMv7%20(1.2%20MB)-orange?style=flat-square" />
  <img alt="Android Remote" src="https://img.shields.io/badge/Android%20APK-29%20KB%20Native-30d158?style=flat-square" />
  <img alt="Languages" src="https://img.shields.io/badge/Languages-EN%20%7C%20UK%20%7C%20RU%20(Auto)-6366f1?style=flat-square" />
  <img alt="License" src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" />
</p>

<p align="center">
  <img src="docs/screenshots/dark-launcher.png" alt="Dark Launcher 2 on LG webOS TV" width="92%" />
</p>

---

## Why This Project Exists

Entry-level and mid-range LG Smart TVs (such as the **LG 55UR78006LK** with α5 Gen6 and **1.3 GB RAM**) struggle under modern webOS: the stock Home launcher, React Settings menu, 84 MB Flutter screensaver, and dozens of telemetry/AI daemons consume most of the available memory and force constant swap thrashing.

**webOS Dark Suite** replaces the sluggish daily experience with **native C + SDL2/GLES2 TV apps**, a **1.2 MB static Rust ARMv7 server**, a **29 KB Android Gyroscope Air-Mouse remote with OTA hot-reload**, and **100% reversible boot scripts** — without ever modifying the read-only `/` root filesystem.

---

## Real Measured Performance (LG 55UR78006LK · 1.3 GB RAM · webOS 10.3.1)

| Component | Stock / Web Baseline | webOS Dark Suite | Improvement |
|---|---:|---:|---|
| **Home Launcher** | ~40 MB PSS (Chromium WebAppMgr) | **9.6 MB PSS** (`Dark Launcher 2`, C + SDL2) | **4.2× less RAM**, ~320 ms launch |
| **Background Server** | 20.4 MB PSS (Node.js v16) | **1.2 MB PSS** (`dark-server`, Rust ARMv7 musl) | **17× less RAM**, 0 GC pauses |
| **USB / Stream Player** | ~65 MB Chromium / slow stock player | **12.0 MB PSS** (`Dark Player 3`, C + SDL2 + uMediaServer) | Hardware 4K VDEC/ADEC + instant UI |
| **Heavy MKV Startup** *(972 MB x265 FLAC + 7.8 MB fonts)* | 7.42 s | **0.40 s** (zero-copy in-RAM EBML `Attachments → Void` patch) | **18.5× faster**, 0 disk writes |
| **Screen Saver** | 84 MB permanent Flutter resident | **0 MB** in background (2 KB dark clock bind-mount) | **−84 MB RAM** |
| **Active Background Services** | 104 systemd services | **74 services** (`40-debloat-tune`, Chromecast & BT preserved) | **−30 bloat services** |
| **Settings Menu** | 3–5 s laggy LG React Settings / 25.5 MB web | **10.2 MB PSS** (`Dark Settings 2.0`, C + SDL2) | **2.5× less RAM**, ~77 ms Luna read |
| **Quick Overlay & System Monitor** | ~25 MB PSS Chromium each | **8.7 MB PSS** (`Dark Overlay 2.0` & `Dark Monitor 2.0`, C + SDL2 Wayland Overlay) | True transparent overlay, **0 MB** when closed |

---

## Screenshots

### TV Applications (1920×1080)

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/dark-launcher.png" alt="Dark Launcher 2" />
      <p align="center"><strong>Dark Launcher 2</strong> — Native C + SDL2/GLES2 Home replacement</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/dark-player.png" alt="Dark Player" />
      <p align="center"><strong>Dark Player</strong> — Apple TV-style USB &amp; online stream player</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/dark-cinema-home.png" alt="Dark Cinema Native" />
      <p align="center"><strong>Dark Cinema Native</strong> — Native C + SDL2 movie &amp; catalog browser</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/dark-cinema-anime.png" alt="Dark Cinema Anime" />
      <p align="center"><strong>Dark Cinema (Anime)</strong> — Schedule, ratings, search &amp; 10-poster grid</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/dark-cinema-episode.png" alt="Dark Cinema Episode Card" />
      <p align="center"><strong>Episode Card</strong> — Quality selector, auto-next &amp; opening skip</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/dark-settings.png" alt="Dark Settings" />
      <p align="center"><strong>Dark Settings</strong> — Instant 50-parameter Luna TV settings menu</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/dark-overlay.png" alt="Dark Overlay" />
      <p align="center"><strong>Dark Overlay</strong> — Floating quick panel over active video/apps</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/dark-monitor.png" alt="Dark Monitor & Skip Opening" />
      <p align="center"><strong>Dark Monitor &amp; Opening Skip</strong> — Live CPU/RAM/Net/Video HUD</p>
    </td>
  </tr>
</table>

### Android Companion Remote (`LG Remote` · 29 KB Native APK + OTA UI)

<table>
  <tr>
    <td width="33%" align="center">
      <img src="docs/screenshots/remote-gyro.png" alt="LG Remote Gyroscope Air-Mouse" width="260" />
      <p><strong>Gyroscope Air-Mouse</strong><br/>Hybrid / Comfort / Classic profiles, 60 Hz UDP, built-in left &amp; right scroll zones</p>
    </td>
    <td width="33%" align="center">
      <img src="docs/screenshots/remote-settings.png" alt="LG Remote Quick Settings" width="260" />
      <p><strong>Quick Settings</strong><br/>Picture, Sound, System, Accessibility &amp; instant RAM cleanup</p>
    </td>
    <td width="33%" align="center">
      <img src="docs/screenshots/remote-cinema.png" alt="LG Remote Cinema" width="260" />
      <p><strong>Cinema &amp; USB Cast</strong><br/>Browse catalog or TV USB SSD and launch straight on TV</p>
    </td>
  </tr>
</table>

---

## Included Applications & Components

### Native & Lightweight TV Apps (`apps/`)

| App | App ID | Tech | Version | Highlights |
|---|---|---|---|---|
| **Dark Launcher 2** | `com.deku.darklauncher.native` | C + SDL2 / GLES2 | `2.4.0` | Native Home (via Home Chooser). Numeric shortcuts `0–9`, Air-Mouse & D-Pad, `UK/RU/EN` auto-locale, 9.6 MB PSS. |
| **Dark Player 3** | `com.deku.darkplayer.native` | C + SDL2 + uMediaServer | `3.3.0` | Hardware-accelerated USB & online player, resume tracking, audio/subtitle switching, manual/auto opening skip, `UK/RU/EN`. |
| **Dark Cinema Native** | `com.deku.darkcinema.native` | C + SDL2 / GLES2 | `4.3.0` | Fast native catalog (10 posters/page, bookmarks, resume sync, AniLiberty + official YouTube + Internet Archive + YummyAnime), `UK/RU/EN`. |
| **Dark Settings** | `com.deku.darksettings` | C + SDL2 / GLES2 | `2.1.0` | Native fullscreen TV settings (50 live Luna parameters, **10.2 MB PSS**, built-in `UK/RU/EN` language toggle, zero Chromium). |
| **Dark Overlay** | `com.deku.darkoverlay` | C + SDL2 (Wayland Overlay) | `2.1.0` | Native transparent floating quick-control panel (`_WEBOS_WINDOW_TYPE_OVERLAY`, **8.7 MB PSS**, `UK/RU/EN`). |
| **Dark Monitor** | `com.deku.darkmonitor` | C + SDL2 (Wayland Overlay) | `2.1.0` | Native on-demand transparent HUD (`_WEBOS_WINDOW_TYPE_OVERLAY`, **8.7 MB PSS**, `UK/RU/EN`): CPU %, RAM, Wi-Fi/ETH Mbps, active VDEC resolution & FPS. |
| **Dark Episodes** | `com.deku.darkepisodes` | Vanilla JS | `1.1.0` | YummyAnime episode & voiceover selector with embedded player support. |
| **Dark Browser** | `com.deku.darkbrowser` | Vanilla JS | `1.0.0` | Minimalist bookmarks launcher for LG Browser / TinyBrowser. |
| **Dark Screen Saver** | `com.webos.app.screensaver` | HTML/CSS (bind-mount) | `3.0.1` | 2 KB pitch-black drifting clock replacing the 84 MB Flutter screensaver (`closeOnBackground: true`). |
| *Legacy Web Fallbacks* | `dark-launcher`, `dark-player`, `dark-cinema` | Vanilla JS | `1.3.1` / `1.0.0` / `3.4.0` | Preserved lightweight web counterparts for backup/compatibility. |

### TV Backend & System Tweaks

- **`dark-server/` (Rust `1.6.0`, static ARMv7 musl, ~1.2 MB PSS):**
  - **Automatic TV Locale Detection (`EN` / `UK` / `RU`):** Reads the TV's webOS UI locale & region (`localeInfo` / `country`) automatically on first boot, with instant 1-tap override (`Auto / UK / RU / EN`) synced across all TV apps and the Phone Remote via `/api/lang` & `/r/lang`.
  - `127.0.0.1:18888` — Local USB drive scanner (reads real hardware vendor/model + UTF-8 volume labels, hides EFI/MSR/system partitions), HTTP Range streamer with **zero-copy in-RAM MKV `Attachments → Void (0xEC)` header patching**, SRT→WebVTT conversion, HLS→MPEG-TS proxy, Luna settings/monitor/cinema endpoints.
  - `0.0.0.0:8888` — Hosts the Phone Remote PWA, REST control API, live OTA `/r/ui-version` hot-reload, and APK self-updater `/r/apk-version`.
  - `0.0.0.0:8889` (UDP) — 60 Hz ultra-low-latency Air-Mouse listener bridged directly to the local webOS SSAP Pointer WebSocket (`ws://127.0.0.1:3000`).
- **`server/darkplayer-server.js`:** Pure Node.js fallback server with automatic failover in `30-darkplayer-server`.
- **`tv-init.d/` (100% reversible boot hooks for `/var/lib/webosbrew/init.d/`):**
  - `10-block-ads-updates` — Bind-mounts `/tmp/hosts` over `/etc/hosts` to block LG firmware update servers, ACR/telemetry, and ad networks.
  - `30-darkplayer-server` — Starts Rust `dark-server` (with automatic fallback to Node.js) using a clean PID file.
  - `40-debloat-tune` — Stops 30 unneeded background systemd services & Luna daemons (Voice AI, ThinQ, AirPlay, Miracast, Control4 SDDP, telemetry, USB contentminer, preload-manager), bind-mounts Dark Screen Saver, and tunes Linux VM (`vm.swappiness=30`, `vm.vfs_cache_pressure=150`). Preserves **Chromecast, Wi-Fi, Bluetooth, and SSAP Remote**.

### Android Companion App (`android/` + `remote-ui/`)

- **29 KB native Android APK (`v1.6.0`)** built directly with `aapt2` + `javac` + `d8` + `apksigner` (no bloated Gradle/React Native runtime).
- **Precision Gyroscope Air-Mouse:** `TYPE_GAME_ROTATION_VECTOR` + orthonormal tangent-plane projection + One-Euro (`1€`) filter, with **Hybrid / Comfort / Classic** motion profiles, built-in left & right edge scroll strips inside the clutch pad, and swipe-or-hold gesture handling.
- **Hardware Volume Keys** control TV volume directly, plus **Wake-on-LAN (UDP port 9)** when the TV is asleep.
- **Instant OTA UI Hot-Reload:** Edit files in `remote-ui/`, copy to `/var/lib/webosbrew/remote/`, and the phone updates itself within 6 seconds without rebuilding the APK.

---

## Architecture

```mermaid
flowchart LR
    Phone["Android LG Remote (29 KB APK)<br/>60 Hz Gyro + OTA WebView"]
    UDP["UDP :8889<br/>Air-Mouse"]
    HTTP["HTTP :8888<br/>Remote API + OTA UI"]
    Rust["dark-server (Rust ARMv7 · 1.2 MB)<br/>/var/lib/webosbrew/"]
    SSAP["Local SSAP WS<br/>127.0.0.1:3000"]
    Luna["webOS Luna Bus<br/>Settings / Audio / Media / Power"]
    LocalAPI["HTTP 127.0.0.1:18888<br/>USB + MKV Patcher + HLS + Cinema"]
    TVApps["Native C/SDL2 TV Apps<br/>Dark Launcher 2 · Dark Player 3 · Dark Cinema"]

    Phone -->|60 Hz M/C/S| UDP --> Rust
    Phone -->|REST + OTA| HTTP --> Rust
    Rust --> SSAP
    Rust --> Luna
    TVApps --> LocalAPI --> Rust
    TVApps --> Luna
```

---

## Quick Start

### Option 1: Install Prebuilt Binaries (Recommended)

Download the latest `.ipk` packages, `dark-server-arm`, and `lg-dark-remote.apk` from [**GitHub Releases**](../../releases).

1. **Prerequisites on TV:** Rooted LG webOS TV with [Homebrew Channel](https://github.com/webosbrew/webos-homebrew-channel) (SSH enabled) and [Home Chooser](https://github.com/webosbrew/home-chooser) (to set `Dark Launcher 2` as native Home).
2. **Install TV apps (`.ipk`)** via SSH on the TV:
   ```sh
   luna-send -n 1 luna://com.webos.appInstallService/dev/install \
     '{"id":"com.deku.darklauncher.native","ipkUrl":"/tmp/com.deku.darklauncher.native_2.3.0_arm.ipk","subscribe":false}'
   ```
   *(Repeat for `darkplayer.native`, `darkcinema.native`, `darksettings`, `darkoverlay`, `darkmonitor`, `darkepisodes`, `darkbrowser`.)*
3. **Deploy `dark-server`, `remote-ui/`, and boot hooks:**
   - Copy `dark-server-arm` → `/var/lib/webosbrew/dark-server-1.5.1/dark-server` (`chmod 755`)
   - Copy `remote-ui/*` → `/var/lib/webosbrew/remote/` (`chmod 644`)
   - Copy `apps/dark-screensaver/*` → `/var/lib/webosbrew/dark-screensaver/`
   - Copy `tv-init.d/*` → `/var/lib/webosbrew/init.d/` (`chmod 755`, Unix LF line endings)
   - Pair SSAP once and store the client key in `/var/lib/webosbrew/ssap_key.txt` (`chmod 600`)
4. **Install `lg-dark-remote.apk`** on Android (or open `http://<TV_IP>:8888/` in any mobile browser) and enter your TV's IP address.

### Option 2: Build Everything from Source

#### Rust Server (`dark-server/`)
```powershell
rustup target add armv7-unknown-linux-musleabi
.\dark-server\build.ps1
```

#### Native C + SDL2/GLES2 TV Apps (Zig 0.13.0 → ARMv7 EABI softfp)
```powershell
# Pull SDL2/webOS headers & libs from your TV once into .build/native/
$env:TV_IP = "192.168.1.100"
python apps\dark-launcher-native\prepare.py --player

.\apps\dark-launcher-native\build.ps1
.\apps\dark-player-native\build.ps1
.\apps\dark-cinema-native\build.ps1
.\apps\dark-monitor-native\build.ps1
.\apps\dark-overlay-native\build.ps1
.\apps\dark-settings-native\build.ps1
```

#### WebOS `.ipk` Packaging
```powershell
python tools\build_cinema.py
python tools\package_ipk.py apps\dark-launcher apps\dark-settings apps\dark-overlay apps\dark-monitor apps\dark-cinema apps\dark-episodes apps\dark-player apps\dark-browser
```

#### Android APK (`android/`)
Requires OpenJDK 11+ and Android SDK (`android-35`, `build-tools 35.0.0`).
Update `DEFAULT_TV_IP` and `TV_MACS` in `android/src/com/deku/lgremote/MainActivity.java` for Wake-on-LAN, then build:
```powershell
$env:KEYSTORE_PASS = "your-strong-keystore-password"
.\android\build.ps1
```

---

## Safety & Reversibility

- The read-only root filesystem (`/`) is **never remounted read-write or modified**.
- Every system tweak uses runtime `mount --bind` or `systemctl stop` inside `/var/lib/webosbrew/init.d/`.
- To completely revert any optimization, simply remove the corresponding script from `/var/lib/webosbrew/init.d/` and reboot your TV.

---

## License

Released under the [MIT License](LICENSE).
