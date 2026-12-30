(function () {
  "use strict";

  var APPS = [
    {id:"com.deku.darkcinema.native",name:"Dark Cinema",desc:"Нативний каталог",bg:"#54469a",icon:'<svg viewBox="0 0 24 24"><path d="M6 3L21 12L6 21Z"/></svg>'},
    {id:"com.deku.darkmonitor",name:"Dark Monitor",desc:"CPU, ОЗП, мережа, відео",bg:"#285064",icon:'<svg viewBox="0 0 24 24"><path d="M2 12h5l3-8 4 16 3-8h5"/></svg>'},
    { id: "youtube.leanback.v4", name: "YouTube", desc: "AdFree + SB", bg: "#d92b2b", icon: '<svg viewBox="0 0 24 24"><polygon points="9 8 17 12 9 16 9 8" fill="currentColor" stroke="none"/></svg>' },
    { id: "com.deku.darkplayer.native", name: "Dark Player 3", desc: "Нативний USB", bg: "#5e5ce6", icon: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><polygon points="10 9 15 12 10 15 10 9" fill="currentColor" stroke="none"/></svg>' },
    { id: "com.deku.darkplayer", name: "Dark Player", desc: "Резервний 1.0", bg: "#393856", icon: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><polygon points="10 9 15 12 10 15 10 9" fill="currentColor" stroke="none"/></svg>' },
    { id: "com.deku.darkbrowser", name: "Dark Browser", desc: "Швидкий веб", bg: "#0a84ff", icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/></svg>' },
    { id: "com.deku.darklauncher", name: "Launcher", desc: "Головний", bg: "#2e2f3e", icon: '<svg viewBox="0 0 24 24"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></svg>' },
    { id: "com.deku.darklauncher.native", name: "Launcher 2", desc: "Нативний", bg: "#4a428f", icon: '<svg viewBox="0 0 24 24"><path d="M3 10.5L12 3l9 7.5M5 9.5V20h14V9.5M10 20v-6h4v6"/></svg>' },
    { id: "com.deku.darksettings", name: "Налаштування", desc: "Легке меню ТВ", bg: "#3a3a46", icon: '<svg viewBox="0 0 24 24"><path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/></svg>' },
    { id: "com.webos.app.hdmi1", name: "HDMI 1", desc: "Вхід 1", bg: "#2c3444", icon: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 12h10"/></svg>' },
    { id: "com.webos.app.hdmi2", name: "HDMI 2", desc: "ARC / ПК", bg: "#2c3444", icon: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 12h10"/></svg>' },
    { id: "com.webos.app.hdmi3", name: "HDMI 3", desc: "Вхід 3", bg: "#2c3444", icon: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 12h10"/></svg>' },
    { id: "com.webos.app.livetv", name: "ТБ-канали", desc: "Ефір", bg: "#263b38", icon: '<svg viewBox="0 0 24 24"><rect x="2" y="7" width="20" height="14" rx="2"/><polyline points="17 2 12 7 7 2"/></svg>' },
    { id: "com.webos.app.self-diagnosis", name: "Очистка ОЗП", desc: "Прискорення", bg: "#247a44", icon: '<svg viewBox="0 0 24 24"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>' },
    { id: "org.webosbrew.hbchannel", name: "Homebrew", desc: "Магазин", bg: "#b87414", icon: '<svg viewBox="0 0 24 24"><path d="M10 2v7l-4.5 7.5A2 2 0 0 0 7.2 20h9.6a2 2 0 0 0 1.7-3.5L14 9V2"/></svg>' },
    { id: "org.webosbrew.homechooser", name: "Вибір Home", desc: "Лаунчер", bg: "#4a376b", icon: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>' }
  ];

  var USB_ICONS = {
    drive: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="7.5" cy="12" r="1.2" fill="currentColor" stroke="none"/></svg>',
    up: '<svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg>',
    dir: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    video: '<svg viewBox="0 0 24 24"><polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none"/></svg>',
    audio: '<svg viewBox="0 0 24 24"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
    image: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/></svg>'
  };

  var APP_NAMES = {};
  APPS.forEach(function (a) { APP_NAMES[a.id] = a.name; });
  APP_NAMES["com.webos.app.browser"] = "LG Браузер";
  APP_NAMES["com.webos.app.tinybrowser"] = "Tiny Browser";
  APP_NAMES["com.webos.app.home"] = "LG Home";
  APP_NAMES["com.palm.app.settings"] = "Налаштування LG";

  var muted = false;
  var screenOff = false;
  var gyroOn = false;
  var toastTimer = null;
  var usbStack = [];

  var statusDot = document.getElementById("statusDot");
  var curAppEl = document.getElementById("curApp");
  var volValEl = document.getElementById("volVal");
  var volSlider = document.getElementById("volSlider");
  var volMuteBtn = document.getElementById("volMute");
  var btnScreen = document.getElementById("btnScreen");
  var toastEl = document.getElementById("toast");

  var gyroSurface = document.getElementById("gyroSurface");
  var gyroStatus = document.getElementById("gyroStatus");
  var gyroLockBtn = document.getElementById("gyroLockBtn");
  var gyroClutch = document.getElementById("gyroClutch");
  var gyroSens = document.getElementById("gyroSens");
  var gyroSensVal = document.getElementById("gyroSensVal");
  var gyroLocked = false;

  function hasNativeGyro() {
    return !!(window.AndroidBridge && typeof window.AndroidBridge.setGyroEnabled === "function");
  }

  function vib(ms) {
    if (window.AndroidBridge && window.AndroidBridge.vibrate) {
      try { window.AndroidBridge.vibrate(ms || 12); return; } catch (_) {}
    }
    if (navigator.vibrate) try { navigator.vibrate(ms || 12); } catch (_) {}
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 1900);
  }

  window.showApkUpdate = function (verName) {
    if (document.getElementById("apkUpdateBar")) return;
    var bar = document.createElement("button");
    bar.id = "apkUpdateBar";
    bar.type = "button";
    bar.textContent = "Оновити Android-пульт до " + verName + " · за бажанням";
    bar.className = "mini-pill";
    bar.onclick = function () {
      if (window.AndroidBridge && window.AndroidBridge.downloadApkUpdate) {
        window.AndroidBridge.downloadApkUpdate();
      } else {
        window.location.href = "/download/lg-dark-remote.apk";
      }
    };
    document.getElementById("tabSettings").appendChild(bar);
  };

  function apiPost(path, body) {
    return fetch(path, {
      method: "POST",
      signal: path==="/r/power" ? settingsTimeout(5500) : path.startsWith("/r/settings") ? settingsTimeout(10000) : undefined,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {})
    }).then(function (r) { return r.json(); }).catch(function () { return { ok: false }; });
  }

  function sendMove(dx, dy) {
    if (window.AndroidBridge && typeof window.AndroidBridge.udpMove === "function") {
      window.AndroidBridge.udpMove(Math.round(dx), Math.round(dy));
    } else {
      apiPost("/r/pointer", { action: "move", dx: dx, dy: dy });
    }
  }

  function sendClick() {
    if (window.AndroidBridge && typeof window.AndroidBridge.udpClick === "function") {
      window.AndroidBridge.udpClick();
    } else {
      vib(16);
      apiPost("/r/pointer", { action: "click" });
    }
  }

  function sendScroll(dy) {
    if (window.AndroidBridge && typeof window.AndroidBridge.udpScroll === "function") {
      window.AndroidBridge.udpScroll(dy);
    } else {
      vib(10);
      apiPost("/r/pointer", { action: "scroll", dy: dy });
    }
  }

  function setGyro(enable) {
    if (enable && !hasNativeGyro()) {
      showToast("Онови APK до v1.3.0 для гіроскопа!");
      return;
    }
    gyroOn = !!enable;
    if (hasNativeGyro()) {
      window.AndroidBridge.setGyroEnabled(gyroOn);
    }
    gyroSurface.classList.toggle("live", gyroOn);
    gyroClutch.classList.toggle("holding", gyroOn);
    gyroStatus.textContent = gyroOn ? (gyroLocked ? "ПОСТІЙНО · 60 FPS" : "АКТИВНИЙ · 60 FPS") : "ЗАТИСНИ ДЛЯ РУХУ";
    document.getElementById("gyroHint").textContent = gyroLocked ?
      (gyroOn ? "УТРИМУЙ — ПАУЗА" : "ВІДПУСТИ — РУХ") : (gyroOn ? "ВІДПУСТИ — ПАУЗА" : "УТРИМУЙ — РУХ");
    gyroLockBtn.textContent = gyroLocked ? "Вимкнути" : "Постійно";
  }

  const powerButton=document.getElementById("btnPower");
  const powerDialog=document.getElementById("powerDialog");
  let statusRequest=null, wakeUntil=0, shutdownUntil=0;
  function powerMode(wake){
    powerButton.classList.toggle("wake",wake);
    powerButton.title=wake?"Увімкнути ТВ":"Вимкнути ТВ";
    powerButton.setAttribute("aria-label",powerButton.title);
  }
  function refreshStatus() {
    if (!statusRequest) statusRequest=readStatus().finally(()=>{statusRequest=null;});
    return statusRequest;
  }
  async function readStatus() {
    try{
      const r=await fetch("/r/status",{cache:"no-store",signal:settingsTimeout(3000)});
      const d=await r.json();
      if(!r.ok||!d.ok)throw Error();
      const standby=["Suspend","Active Standby","Standby","Power Off"].includes(d.powerState);
      powerMode(standby||Date.now()<shutdownUntil);
      if(!standby&&wakeUntil){wakeUntil=0;showToast("ТВ підключено");}
      statusDot.classList.remove("off");
      curAppEl.textContent = APP_NAMES[d.appId] || d.appId || "Активний";
      volValEl.textContent = d.muted ? "0" : String(d.volume);
      if (document.activeElement !== volSlider) volSlider.value = d.volume;
      muted = !!d.muted;
      volMuteBtn.classList.toggle("muted", muted);
      screenOff = (d.powerState === "Screen Off");
      btnScreen.classList.toggle("active-eye", screenOff);
      if(standby)curAppEl.textContent="Режим очікування";
      return d;
    }catch(_){
      powerMode(true);
      statusDot.classList.add("off");
      if(wakeUntil&&Date.now()>=wakeUntil){wakeUntil=0;showToast("ТВ не відповів. Перевір Wi-Fi");}
      curAppEl.textContent=wakeUntil?"Чекаю на ТВ…":"ТВ недоступний";
      return null;
    }
  }

  // Buttons
  document.querySelectorAll("[data-btn]").forEach(function (el) {
    el.addEventListener("click", function () {
      vib(12);
      apiPost("/r/button", { name: el.getAttribute("data-btn") });
    });
  });

  // 3-Mode Switch: D-Pad / Touchpad / Gyro
  var modeDpad = document.getElementById("modeDpad");
  var modePad = document.getElementById("modePad");
  var modeGyro = document.getElementById("modeGyro");
  var dpadWrap = document.getElementById("dpadWrap");
  var padWrap = document.getElementById("padWrap");
  var gyroWrap = document.getElementById("gyroWrap");

  function selectRemoteMode(m) {
    vib(8);
    modeDpad.classList.toggle("active", m === "dpad");
    modePad.classList.toggle("active", m === "pad");
    modeGyro.classList.toggle("active", m === "gyro");
    dpadWrap.classList.toggle("hidden", m !== "dpad");
    padWrap.classList.toggle("hidden", m !== "pad");
    gyroWrap.classList.toggle("hidden", m !== "gyro");
    if (m !== "gyro") {
      gyroLocked = false;
      if (gyroOn) setGyro(false);
    }
  }

  modeDpad.onclick = function () { selectRemoteMode("dpad"); };
  modePad.onclick = function () { selectRemoteMode("pad"); };
  modeGyro.onclick = function () { selectRemoteMode("gyro"); };

  var comfortButton = document.getElementById("gyroComfort");
  if (comfortButton && window.AndroidBridge && window.AndroidBridge.configureHybrid) {
    var profiles = ["Гібрид", "Комфорт", "Класика"];
    var profile = 0;
    try { profile = Math.max(0, profiles.indexOf(localStorage.getItem("lg_profile"))); } catch (_) {}
    function applyProfile() {
      window.AndroidBridge.setGyroComfort(profile !== 2);
      window.AndroidBridge.configureHybrid(profile === 0, 2, 4, 7);
      comfortButton.textContent = profiles[profile];
      comfortButton.setAttribute("aria-label", "Режим руху · " + profiles[profile]);
    }
    gyroStatus.hidden = true;
    comfortButton.hidden = false;
    comfortButton.onclick = function () {
      profile = (profile + 1) % profiles.length;
      try { localStorage.setItem("lg_profile", profiles[profile]); } catch (_) {}
      applyProfile();
      vib(8);
    };
    applyProfile();
  } else if (comfortButton && window.AndroidBridge && window.AndroidBridge.setGyroComfort) {
    var comfortMode = true;
    try { comfortMode = localStorage.getItem("lg_gyro_comfort") !== "off"; } catch (_) {}
    function applyComfort() {
      window.AndroidBridge.setGyroComfort(comfortMode);
      comfortButton.textContent = comfortMode ? "Комфорт" : "Класика";
      comfortButton.setAttribute("aria-pressed", String(comfortMode));
    }
    gyroStatus.hidden = true;
    comfortButton.hidden = false;
    comfortButton.onclick = function () {
      comfortMode = !comfortMode;
      try { localStorage.setItem("lg_gyro_comfort", comfortMode ? "on" : "off"); } catch (_) {}
      applyComfort();
      vib(8);
    };
    applyComfort();
  }

  gyroLockBtn.onclick = function () {
    vib(14);
    gyroLocked = !gyroLocked;
    setGyro(gyroLocked);
  };

  // Confirm a double tap on release so a second press can still become a hold.
  var HOLD_DELAY_MS = 115;
  var DBL_GAP_MS = 380;


  var clutchTouchId = null;
  var fingerX = 0, fingerY = 0, sliding = false;
  var touchDownTs = 0;
  var lastTapEndTs = 0;
  var holdTimer = null;
  var secondTap = false;

  function findTouchById(list, id) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].identifier === id) return list[i];
    }
    return null;
  }

  gyroClutch.addEventListener("touchstart", function (e) {
    if (e.target && e.target.closest && e.target.closest(".inner-scroll")) return;
    e.preventDefault();
    if (clutchTouchId !== null) return;
    var t = e.changedTouches[0];
    if (!t) return;
    clutchTouchId = t.identifier;
    fingerX = t.clientX; fingerY = t.clientY; sliding = false;
    if (gyroLocked && gyroOn) setGyro(false);

    touchDownTs = Date.now();
    secondTap = lastTapEndTs > 0 && touchDownTs - lastTapEndTs <= DBL_GAP_MS;
    lastTapEndTs = 0;
    holdTimer = setTimeout(function () {
      holdTimer = null;
      if (clutchTouchId !== null && !gyroLocked) {
        vib(8);
        setGyro(true);
      }
    }, HOLD_DELAY_MS);
  }, { passive: false });

  // A deliberate swipe takes over from motion until this finger lifts.
  gyroClutch.addEventListener("touchmove", function (e) {
    if (clutchTouchId === null) return;
    // Once the thumb is holding, small slips must not move the cursor or cancel gyro.
    if (!sliding && (!holdTimer || Date.now() - touchDownTs >= HOLD_DELAY_MS)) return;
    var t = findTouchById(e.touches, clutchTouchId);
    if (!t) return;
    e.preventDefault();
    var dx = t.clientX - fingerX, dy = t.clientY - fingerY;
    if (!sliding) {
      if (Math.hypot(dx, dy) < 12) return;
      sliding = true;
      if (holdTimer) clearTimeout(holdTimer);
      holdTimer = null;
      if (gyroOn) setGyro(false);
      document.getElementById("gyroHint").textContent = "ТАЧПАД";
    }
    fingerX = t.clientX; fingerY = t.clientY;
    sendMove(dx * 2, dy * 2);
  }, { passive: false });

  function releaseClutch(e) {
    if (clutchTouchId === null) return;
    if (e && e.changedTouches && !findTouchById(e.changedTouches, clutchTouchId)) return;
    clutchTouchId = null;

    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
    if (gyroLocked && !gyroOn && !document.hidden) setGyro(true);
    if (sliding) {
      sliding = false;
      lastTapEndTs = 0;
      if (!gyroLocked) document.getElementById("gyroHint").textContent = "УТРИМУЙ — РУХ";
      return;
    }
    if (!gyroLocked && gyroOn) setGyro(false);
    var now = Date.now();
    if (now - touchDownTs < HOLD_DELAY_MS && e.type === "touchend") {
      if (secondTap) {
        sendClick();
        gyroClutch.classList.add("clicked");
        setTimeout(function () { gyroClutch.classList.remove("clicked"); }, 130);
      } else lastTapEndTs = now;
    }
  }
  gyroClutch.addEventListener("touchend", releaseClutch);
  gyroClutch.addEventListener("touchcancel", releaseClutch);

  // Integrated Left & Right Edge Scroll Zones inside the Gyro Button
  function bindInnerScroll(el) {
    if (!el) return;
    var scrollTouchId = null;
    var lastY = 0;
    var acc = 0;

    el.addEventListener("touchstart", function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (scrollTouchId !== null) return;
      var t = e.changedTouches[0];
      if (!t) return;
      scrollTouchId = t.identifier;
      lastY = t.clientY;
      acc = 0;
      el.classList.add("scrolling");
    }, { passive: false });

    el.addEventListener("touchmove", function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (scrollTouchId === null) return;
      var t = findTouchById(e.touches, scrollTouchId);
      if (!t) return;
      var cy = t.clientY;
      acc += (lastY - cy);
      lastY = cy;
      if (Math.abs(acc) >= 18) {
        var steps = Math.trunc(acc / 18);
        acc -= steps * 18;
        sendScroll(-steps * 3);
      }
    }, { passive: false });

    function endScroll(e) {
      e.stopPropagation();
      if (scrollTouchId === null) return;
      if (e && e.changedTouches && !findTouchById(e.changedTouches, scrollTouchId)) return;
      scrollTouchId = null;
      el.classList.remove("scrolling");
    }
    el.addEventListener("touchend", endScroll);
    el.addEventListener("touchcancel", endScroll);
  }

  bindInnerScroll(document.getElementById("gyroWheelLeft"));
  bindInnerScroll(document.getElementById("gyroWheelRight"));

  try {
    var savedSens = localStorage.getItem("lg_gyro_sens");
    if (savedSens) {
      gyroSens.value = savedSens;
      gyroSensVal.textContent = Number(savedSens).toFixed(1) + "×";
      if (window.AndroidBridge && window.AndroidBridge.setGyroSensitivity) {
        window.AndroidBridge.setGyroSensitivity(Number(savedSens));
      }
    }
  } catch (_) {}

  gyroSens.addEventListener("input", function () {
    var val = Number(gyroSens.value);
    gyroSensVal.textContent = val.toFixed(1) + "×";
    try { localStorage.setItem("lg_gyro_sens", String(val)); } catch (_) {}
    if (window.AndroidBridge && window.AndroidBridge.setGyroSensitivity) {
      window.AndroidBridge.setGyroSensitivity(val);
    }
  });

  var quick = document.getElementById("gyroQuick");
  if (quick) {
    function refreshQuick() {
      quick.textContent = Number(gyroSens.value) === 2.2 ? "Точно 1.0×" : "Рух 2.2×";
    }
    refreshQuick();
    gyroSens.addEventListener("input", refreshQuick);
    quick.onclick = function () {
      gyroSens.value = Number(gyroSens.value) === 2.2 ? "1.0" : "2.2";
      gyroSens.dispatchEvent(new Event("input"));
      vib(8);
    };
  }

  // Touchpad (uses native 60Hz UDP when inside APK!)
  var touchpad = document.getElementById("touchpad");
  var lastX = 0, lastY = 0, movedDist = 0, lastSend = 0, accDx = 0, accDy = 0;

  touchpad.addEventListener("touchstart", function (e) {
    if (!e.touches.length) return;
    lastX = e.touches[0].clientX;
    lastY = e.touches[0].clientY;
    movedDist = 0; accDx = 0; accDy = 0;
  }, { passive: true });

  touchpad.addEventListener("touchmove", function (e) {
    if (!e.touches.length) return;
    e.preventDefault();
    var tx = e.touches[0].clientX, ty = e.touches[0].clientY;
    var dx = (tx - lastX) * 2.0, dy = (ty - lastY) * 2.0;
    lastX = tx; lastY = ty;
    movedDist += Math.abs(dx) + Math.abs(dy);
    accDx += dx; accDy += dy;
    var now = Date.now();
    var interval = (window.AndroidBridge && window.AndroidBridge.udpMove) ? 16 : 32;
    if (now - lastSend >= interval && (Math.abs(accDx) >= 1 || Math.abs(accDy) >= 1)) {
      lastSend = now;
      sendMove(accDx, accDy);
      accDx = 0; accDy = 0;
    }
  }, { passive: false });

  touchpad.addEventListener("touchend", function () {
    if (movedDist < 12) sendClick();
    else if (Math.abs(accDx) >= 1 || Math.abs(accDy) >= 1) sendMove(accDx, accDy);
  });

  document.getElementById("scrollUp").onclick = function () { sendScroll(5); };
  document.getElementById("scrollDown").onclick = function () { sendScroll(-5); };

  // Volume
  document.getElementById("volDown").onclick = function () { vib(10); apiPost("/r/volume", { step: "down" }).then(refreshStatus); };
  document.getElementById("volUp").onclick = function () { vib(10); apiPost("/r/volume", { step: "up" }).then(refreshStatus); };
  volMuteBtn.onclick = function () { vib(15); muted = !muted; apiPost("/r/volume", { mute: muted }).then(refreshStatus); };
  var volDebounce = null;
  volSlider.addEventListener("input", function () {
    volValEl.textContent = volSlider.value;
    if (volDebounce) clearTimeout(volDebounce);
    volDebounce = setTimeout(function () { apiPost("/r/volume", { volume: Number(volSlider.value) }); }, 70);
  });

  // Screen and standby are separate operations.
  async function changeScreen(action){
    btnScreen.disabled=true;
    const result=await apiPost("/r/power",{action});
    btnScreen.disabled=false;
    if(!result.ok||result.r?.returnValue===false){
      showToast("ТВ не підтвердив зміну стану екрана");
    }else{
      screenOff=action==="screenOff";
      btnScreen.classList.toggle("active-eye",screenOff);
      showToast(screenOff?"Екран вимкнено":"Екран увімкнено");
    }
    setTimeout(refreshStatus,800);
  }
  btnScreen.onclick=()=>{vib(16);changeScreen(screenOff?"screenOn":"screenOff");};
  function wake(){
    if(!window.AndroidBridge?.wakeTv){showToast("Для пробудження відкрий LG Remote на Android");return;}
    if(wakeUntil>Date.now()+56000)return;
    shutdownUntil=0;wakeUntil=Date.now()+60000;
    window.AndroidBridge.wakeTv();
    curAppEl.textContent="Чекаю на ТВ…";
    setTimeout(refreshStatus,2200);
  }
  powerButton.onclick=async()=>{
    vib(16);
    if(powerButton.disabled||powerDialog.open)return;
    if(Date.now()<shutdownUntil){wake();return;}
    powerButton.disabled=true;
    const state=await refreshStatus();
    powerButton.disabled=false;
    if(!state||powerButton.classList.contains("wake")){wake();return;}
    if(screenOff){changeScreen("screenOn");return;}
    powerDialog.returnValue="";
    if(powerDialog.showModal)powerDialog.showModal();
    else powerDialog.setAttribute("open","");
  };
  powerDialog.querySelector("form").onsubmit=async e=>{
    e.preventDefault();
    if(powerDialog.close)powerDialog.close();else powerDialog.removeAttribute("open");
  };
  document.getElementById("powerYes").onclick=async()=>{
    if(powerButton.disabled||!powerDialog.hasAttribute("open"))return;
    if(powerDialog.close)powerDialog.close();else powerDialog.removeAttribute("open");
    gyroLocked=false;
    if(gyroOn)setGyro(false);
    powerButton.disabled=true;
    const result=await apiPost("/r/power",{action:"powerOff"});
    powerButton.disabled=false;
    if(result.ok&&result.r?.returnValue!==false){
      shutdownUntil=Date.now()+12000;powerMode(true);showToast("Команду вимкнення прийнято");
    }else{
      const state=await refreshStatus();
      const reasons={
        pairing:"Пульт не підключився до служби LG",
        rejected:"Служба LG відхилила вимкнення",
        send:"Не вдалося передати команду LG",
        no_reply:"Служба LG не підтвердила вимкнення"
      };
      showToast(state?(reasons[result.error]||"ТВ не підтвердив вимкнення"):"Зв’язок із ТВ перервано");
    }
    setTimeout(async()=>{
      const current=await refreshStatus();
      if(shutdownUntil>Date.now() && current?.powerState==="Active"){
        shutdownUntil=0;
        powerMode(false);
        showToast("ТВ залишається увімкненим");
      }
    },5000);
  };

  // Apps grid
  var appsGrid = document.getElementById("appsGrid");
  APPS.forEach(function (a) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "app-tile";
    btn.innerHTML =
      '<div class="app-ico" style="background:' + a.bg + '">' + a.icon + "</div>" +
      '<div class="app-txt"><strong>' + a.name + "</strong><span>" + a.desc + "</span></div>";
    btn.onclick = function () {
      vib(14);
      showToast("Запуск: " + a.name);
      apiPost("/r/launch", { id: a.id }).then(function (result) {
        if (!result.ok || (result.r && result.r.returnValue === false)) showToast("Не вдалося відкрити застосунок");
        else setTimeout(refreshStatus, 800);
      });
    };
    appsGrid.appendChild(btn);
  });

  // Keyboard & URL
  var tvText = document.getElementById("tvText");
  var tvUrl = document.getElementById("tvUrl");

  document.getElementById("btnSendText").onclick = function () {
    if (!tvText.value) return;
    vib(14);
    apiPost("/r/text", { text: tvText.value, enter: false }).then(function () { showToast("Текст надіслано"); tvText.value = ""; });
  };
  document.getElementById("btnSendEnter").onclick = function () {
    if (!tvText.value) return;
    vib(14);
    apiPost("/r/text", { text: tvText.value, enter: true }).then(function () { showToast("Пошук на ТВ"); tvText.value = ""; });
  };
  document.getElementById("btnBackspace").onclick = function () { vib(10); apiPost("/r/text", { backspace: true }); };
  document.getElementById("btnOpenUrl").onclick = function () {
    var raw = (tvUrl.value || "").trim();
    if (!raw) return;
    var target = /^https?:\/\//i.test(raw) ? raw : ("https://" + raw);
    vib(14);
    apiPost("/r/url", { url: target }).then(function () { showToast("Відкриваю сайт..."); tvUrl.value = ""; });
  };

  // USB Tab
  var usbListEl = document.getElementById("usbList");
  var usbCrumbEl = document.getElementById("usbCrumb");

  function fmtSize(b) {
    if (!b) return "";
    if (b >= 1073741824) return (b / 1073741824).toFixed(1) + " ГБ";
    if (b >= 1048576) return Math.round(b / 1048576) + " МБ";
    return Math.round(b / 1024) + " КБ";
  }

  function makeUsbRow(iconHtml, name, meta, onClick) {
    var row = document.createElement("div");
    row.className = "usb-row";
    row.innerHTML = '<div class="usb-ico">' + iconHtml + '</div><div class="usb-name"></div><div class="usb-meta"></div>';
    row.querySelector(".usb-name").textContent = name;
    row.querySelector(".usb-meta").textContent = meta;
    row.onclick = onClick;
    return row;
  }

  var activeUsbDrive = null;

  function loadUsbDrives() {
    usbStack = [];
    activeUsbDrive = null;
    usbCrumbEl.textContent = "USB НАКОПИЧУВАЧІ";
    usbListEl.innerHTML = '<div class="usb-meta">Завантаження...</div>';
    fetch("/r/drives").then(function (r) { return r.json(); }).then(function (d) {
      usbListEl.innerHTML = "";
      var drives = (d && d.drives) || [];
      if (!drives.length) {
        usbListEl.innerHTML = '<div class="usb-meta">USB-диски не підключено</div>';
        return;
      }
      drives.forEach(function (drv) {
        usbListEl.appendChild(makeUsbRow(USB_ICONS.drive, drv.name, drv.count + " шт.", function () {
          activeUsbDrive = drv;
          loadUsbDir(drv.path);
        }));
      });
    });
  }

  function loadUsbDir(dirPath) {
    var crumb = activeUsbDrive && dirPath.indexOf(activeUsbDrive.path) === 0
      ? activeUsbDrive.name + dirPath.slice(activeUsbDrive.path.length)
      : dirPath.replace("/tmp/usb/", "");
    usbCrumbEl.textContent = crumb.replace(/\//g, " › ").toUpperCase();
    usbListEl.innerHTML = '<div class="usb-meta">Читання...</div>';
    fetch("/r/list?path=" + encodeURIComponent(dirPath)).then(function (r) { return r.json(); }).then(function (d) {
      usbListEl.innerHTML = "";
      usbListEl.appendChild(makeUsbRow(USB_ICONS.up, "Назад", "вгору", function () {
        if (usbStack.length) loadUsbDir(usbStack.pop());
        else loadUsbDrives();
      }));
      ((d && d.items) || []).forEach(function (item) {
        var ico = USB_ICONS[item.kind] || USB_ICONS.dir;
        usbListEl.appendChild(makeUsbRow(ico, item.name, item.kind === "dir" ? "Папка" : fmtSize(item.size), function () {
          vib(14);
          if (item.kind === "dir") {
            usbStack.push(dirPath);
            loadUsbDir(item.path);
          } else {
            showToast("Запуск: " + item.name.slice(0, 22));
            apiPost("/r/playfile", { path: item.path }).then(function (result) {
              if (!result.ok) showToast("Не вдалося відкрити файл");
            });
          }
        }));
      });
    });
  }

  document.getElementById("usbRefresh").onclick = loadUsbDrives;

  // Quick settings are read only while the panel is in use.
  const el = id => document.getElementById(id);
  const panel = el("tabSettings");
  const dialog = el("qsDialog");
  const code = el("qsCode");
  const qsStatus = el("qsStatus");
  const labels = {
    vivid: "Яскравий", normal: "Стандарт", eco: "Еко", cinema: "Кіно", sports: "Спорт",
    game: "Ігри", filmMaker: "Filmmaker", expert1: "Експерт 1", expert2: "Експерт 2",
    hdrVivid: "Яскравий", hdrStandard: "Стандарт", hdrEco: "Еко", hdrCinema: "Кіно",
    hdrCinemaBright: "Кіно вдома", hdrGame: "Ігри", hdrFilmMaker: "Filmmaker",
    dolbyHdrVivid: "Яскравий", dolbyHdrStandard: "Стандарт", dolbyHdrCinema: "Кіно",
    dolbyHdrCinemaBright: "Кіно вдома", dolbyHdrGame: "Ігри",
    tv_speaker: "ТВ", bt_soundbar: "Bluetooth", external_arc: "HDMI ARC", external_optical: "Оптика"
  };
  const details = el("qsDetails");
  const groups = el("qsGroups").querySelectorAll("button");
  let group = "quick";
  let groupVersion = 0;
  let qsBusy = false;
  function busy(on, saving) {
    qsBusy = on;
    panel.setAttribute("aria-busy", String(on));
    groups.forEach(button => { button.disabled = !!saving; });
    ["qsRefresh", "qsPicture", "qsOther", "qsClean", "qsReboot", "qsDetails"].forEach(id => {
      el(id).disabled = on;
    });
  }

  function choices(id, key, options, current) {
    const grid = el(id);
    grid.textContent = "";
    const values = current && !options.includes(current) ? [current, ...options] : options;
    for (const value of values) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = labels[value] || value;
      button.setAttribute("aria-pressed", String(value === current));
      button.onclick = () => { if (value !== current) updatePanel(key, value); };
      grid.appendChild(button);
    }
  }

  function renderPanel(data) {
    const light = el("qsLight");
    light.disabled = !Number.isInteger(data.backlight);
    if (!light.disabled) light.value = data.backlight;
    el("qsLevel").textContent = light.disabled ? "—" : light.value + "%";
    el("qsRange").textContent = (data.dynamicRange || "").toUpperCase();
    choices("qsModes", "pictureMode", data.modes, data.pictureMode);
    choices("qsSound", "soundOutput", data.soundChoices, data.soundOutput);
    const sleep = el("qsSleep");
    sleep.textContent = "";
    data.sleepChoices.forEach(v => sleep.add(new Option(v === "off" ? "Вимкнено" : v + " хв", v)));
    sleep.value = data.sleepTimer;
  }

  function rangeControl(row, item) {
    const output = document.createElement("output");
    output.className = "tnum";
    output.textContent = item.value;
    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = item.min;
    slider.max = item.max;
    slider.step = item.step || 1;
    slider.value = item.value;
    slider.id = "qs-" + item.key;
    slider.oninput = () => { output.textContent = slider.value; };
    slider.onchange = () => updatePanel(item.key, slider.valueAsNumber);

    const controls = document.createElement("div");
    controls.className = "qs-adjust";
    function stepButton(up) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = up ? "+" : "−";
      button.setAttribute("aria-label", (up ? "Збільшити " : "Зменшити ") + item.label);
      button.disabled = up ? item.value >= item.max : item.value <= item.min;
      button.onclick = () => {
        if (up) slider.stepUp();
        else slider.stepDown();
        output.textContent = slider.value;
        slider.onchange();
      };
      return button;
    }
    controls.append(stepButton(false), slider, stepButton(true));
    row.append(output, controls);
  }

  function selectControl(row, item) {
    const values = item.options.map(o => o.value);
    const index = values.indexOf(item.value);
    const toggle = values.length === 2 && index >= 0 &&
      ((values.includes("on") && values.includes("off")) || (values.includes(true) && values.includes(false)));
    if (toggle) {
      const input = document.createElement("input");
      input.type = "checkbox";
      input.setAttribute("role", "switch");
      input.id = "qs-" + item.key;
      input.checked = item.value === "on" || item.value === true;
      input.onchange = () => updatePanel(item.key, values[1 - index]);
      row.append(input);
      return;
    }
    const select = document.createElement("select");
    select.id = "qs-" + item.key;
    // Store the index to preserve numeric and boolean values on the wire.
    item.options.forEach((option, i) => select.add(new Option(option.label, i)));
    if (index < 0) {
      const current = new Option(String(item.value), "-1");
      current.disabled = true;
      select.add(current);
    }
    select.value = String(index);
    select.onchange = () => updatePanel(item.key, values[select.value]);
    if (item.options.some(option => option.label.length > 14)) row.classList.add("qs-wide");
    row.append(select);
  }

  function renderGroup(data) {
    const rows = document.createDocumentFragment();
    for (const item of data.items) {
      const row = document.createElement("div");
      row.className = "qs-row";
      const label = document.createElement("label");
      label.htmlFor = "qs-" + item.key;
      label.textContent = item.label;
      row.append(label);
      if (item.type === "range") rangeControl(row, item);
      else selectControl(row, item);
      rows.append(row);
    }
    details.replaceChildren(rows);
    details.setAttribute("aria-label", data.label);
    if (!data.items.length) details.textContent = "Для цього входу немає доступних параметрів.";
  }

  function settingsTimeout(ms) {
    if (window.AbortSignal && AbortSignal.timeout) return AbortSignal.timeout(ms);
    const controller = new AbortController();
    setTimeout(() => controller.abort(), ms);
    return controller.signal;
  }

  async function readPanel(path) {
    const response = await fetch(path, { cache: "no-store", signal: settingsTimeout(8500) });
    const data = await response.json();
    if (!data.ok) throw Error(data.error || "read");
    return data;
  }

  async function updatePanel(key, value) {
    if (qsBusy) return;
    const version = groupVersion;
    const quick = group === "quick";
    const path = quick ? "/r/settings" : "/r/settings/panel?group=" + group;
    const confirmed = data => quick ? data[key] === value :
      data.items.some(item => item.key === key && item.value === value);
    busy(true, !!key);
    qsStatus.textContent = "";
    let valid = false;
    try {
      let warning = "";
      if (key) {
        vib(10);
        const result = await apiPost(path, { key, value });
        if (!result.ok) warning = "ТВ не прийняв зміну. Перевір доступність опції для цього входу.";
      }
      let data = await readPanel(path);
      if (version !== groupVersion) return;
      if (key && !warning && !confirmed(data)) {
        // ARC and Bluetooth may switch asynchronously.
        await new Promise(resolve => setTimeout(resolve, key === "soundOutput" ? 1250 : 250));
        data = await readPanel(path);
        if (!confirmed(data)) warning = key === "soundOutput"
          ? "Вихід не змінився. Перевір підключення пристрою й онови панель."
          : "ТВ не підтвердив зміну. Показано поточні значення.";
      }
      if (quick) renderPanel(data);
      else renderGroup(data);
      valid = true;
      qsStatus.textContent = warning;
    } catch (error) {
      if (version !== groupVersion) return;
      qsStatus.textContent = error.message === "unavailable"
        ? "Ці параметри недоступні для поточного входу."
        : "Не вдалося зчитати налаштування. Натисни ↻, щоб повторити.";
    } finally {
      if (version === groupVersion) {
        busy(false);
        el("qsPicture").disabled = el("qsOther").disabled = details.disabled = !valid;
        details.hidden = quick || !valid;
      }
    }
  }

  groups.forEach(button => {
    button.onclick = () => {
      panel.scrollTop = 0;
      if (button.dataset.group === group) return;
      vib(8);
      group = button.dataset.group;
      groupVersion++;
      qsBusy = false;
      groups.forEach(b => b.setAttribute("aria-pressed", String(b === button)));
      el("qsQuick").hidden = group !== "quick";
      details.hidden = group === "quick";
      details.textContent = "Зчитую налаштування…";
      updatePanel();
    };
  });

  el("qsRefresh").onclick = () => updatePanel();
  el("qsLight").oninput = e => { el("qsLevel").textContent = e.target.value + "%"; };
  el("qsLight").onchange = e => updatePanel("backlight", Number(e.target.value));
  el("qsSleep").onchange = e => updatePanel("sleepTimer", e.target.value);
  for(const [button,id] of [["cinOpenTv","darkcinema.native"],["qsMonitor","darkmonitor"],["qsOverlay","darkoverlay"]]){
    el(button).onclick=async()=>{
      const result=await apiPost("/r/launch",{id:"com.deku."+id});
      if(!result.ok)showToast("Не вдалося відкрити на ТВ");
    };
  }
  el("qsFull").onclick = () => apiPost("/r/launch", { id: "com.palm.app.settings" });

  function confirmSystem(reboot) {
    code.required = reboot;
    code.hidden = code.disabled = !reboot;
    code.value = "";
    el("qsPrompt").textContent = reboot ? "Перезапустити ТВ?" : "Очистити ОЗП?";
    el("qsWarning").textContent = reboot
      ? "Перегляд перерветься. Введи код з екрана ТВ протягом хвилини."
      : "Оптимізатор LG очистить список нещодавніх застосунків. Фонові застосунки можуть закритися.";
    el("qsAccept").textContent = reboot ? "Перезапустити" : "Очистити";
    dialog.showModal();
    if (reboot) code.focus();
  }
  el("qsCancel").onclick = () => dialog.close();
  el("qsClean").onclick = () => confirmSystem(false);
  el("qsReboot").onclick = async () => {
    el("qsReboot").disabled = true;
    const result = await apiPost("/r/settings", { key: "requestCode" });
    el("qsReboot").disabled = qsBusy;
    if (!panel.classList.contains("active") || dialog.open || group !== "quick") return;
    if (result.ok) confirmSystem(true);
    else qsStatus.textContent = result.error === "wait" ? "Повтори через 10 секунд." : "ТВ не показав код.";
  };
  el("qsForm").onsubmit = async e => {
    e.preventDefault();
    const reboot = code.required;
    const body = reboot ? { key: "reboot", value: code.value } : { key: "clean", value: "removeAllRecents" };
    dialog.close();
    const button = el(reboot ? "qsReboot" : "qsClean");
    button.disabled = true;
    const result = await apiPost("/r/settings", body);
    button.disabled = qsBusy;
    if (result.ok) showToast(reboot ? "Запит на перезапуск надіслано" : "Список нещодавніх очищено");
    else qsStatus.textContent = result.error === "code" ? "Код хибний або застарів. Запроси новий." : "ТВ не підтвердив команду.";
  };

  // Discovery runs on the phone. The TV resolves the selected episode independently.
  const cinema = (() => {
    const root = el("tabCinema"), results = el("cinResults"), files = el("cinFiles");
    const term = el("cinTerm"), note = el("cinNote"), more = el("cinMore");
    const status = el("cinStatus"), save = el("cinSave"), play = el("cinPlay");
    const library = "darkCinema.saved.v1";
    const episodes=el("cinEpisode");
    const animeBase="https://anilibria.top";
    const official=[
      ["FTG43MjzI9Q", "Потяг у 31 грудня", "FILM.UA Group", "feature_films"],
      ["3Ww6zLBdG4w", "Каховський об'єкт", "FILM.UA Group", "feature_films"],
      ["VjlSDlqWiFw", "Ціна правди", "FILM.UA Group", "feature_films"],
      ["CQ814w_dXIM", "Велика прогулянка", "FILM.UA Group", "feature_films"],
      ["m6OfGhFhYLw", "Коза Ностра. Мама їде", "FILM.UA Group", "feature_films"],
      ["mUmIzMYxa2k", "Скажене весілля 3", "FILM.UA Group", "feature_films"],
      ["WMcM_KByZlk", "Фортеця Хаджибей", "FILM.UA Group", "feature_films"],
      ["HJPm0LYf6bM", "Чому я живий", "FILM.UA Group", "feature_films"],
      ["ue4wesJebhM", "Красуня на всю голову", "Телеканал 1+1", "feature_films"],
      ["uvAo8SqQ9mM", "Новорічна зміна", "Серіали ICTV", "feature_films"],
      ["iUIblK2zN8Q", "Микита Кожум'яка", "FILM.UA Group", "animationandcartoons"],
      ["08fEEWr16pU", "Каяра", "Телеканал ПЛЮСПЛЮС", "animationandcartoons"],
      ["GCnECurqYuk", "Пес Патрон, усі серії", "Patron The Dog", "series"],
      ["cyx_vqi2f-I", "Прикордонники, усі серії", "FILM.UA Group", "series"],
      ["J3AAqPAf1so", "Метелики, усі серії", "FILM.UA Group", "series"],
      ["Ewfad0f6CFo", "Перші дні, усі серії", "FILM.UA Group", "series"],
      ["sMEJqBtvsxo", "Козаки. Абсолютно брехлива історія", "Серіали ICTV", "series"],
      ["IbKwzlEbW6M", "Штурм, усі серії", "Серіали ICTV", "series"],
      ["Gi8RpkkNnG0", "Іван Сила", "Державне агентство України з питань кіно", "feature_films"],
      ["IAHCJi9SXfA", "Звичайна справа", "Державне агентство України з питань кіно", "feature_films"],
      ["-_RXQDzZm_M", "Вона та війна", "Державне агентство України з питань кіно", "feature_films"],
      ["Sra6UEVxyaU", "Війна на нульовому кілометрі", "Державне агентство України з питань кіно", "feature_films"],
      ["N3VOR5G-XnU", "Подкидыш, все серии", "FILM.UA Group", "series"],
      ["kAAWP1YZ6ao", "Третьего не дано, все серии", "FILM.UA Group", "series"]
    ].map(([video,title,channel,group])=>({identifier:"yt-"+video,video,title,channel,group,source:"youtube"}));
    const picks = [
      ["Sintel","Sintel","2010"],["ElephantsDream","Elephants Dream","2006"],
      ["charlie_chaplin_film_fest","Charlie Chaplin Festival","1938"],["his_girl_friday","His Girl Friday","1940"],
      ["201112_New_York_City_Scenics","New York City Scenics",""],["BigBuckBunny_328","Big Buck Bunny","2008"],
      ["The_General_Buster_Keaton","The General","1926"],["203759_Up_and_Down_New_York","Up and Down New York",""]
    ].map(([identifier,title,year])=>({identifier,title,year}));
    let kind="all", page=0, current=null, request=null, scroll=0, saved=[];
    const valid = d => d && typeof d.title==="string" && /^[a-z0-9][a-z0-9._-]{0,149}$/i.test(d.identifier);
    try { saved=JSON.parse(localStorage.getItem(library)||"[]").filter(valid).slice(0,100); } catch (_) {}
    const historyKey="darkCinema.recent";
    let recent=[];
    try{recent=JSON.parse(localStorage.getItem(historyKey)||"[]").filter(valid).slice(0,20);}catch(_){}
    function remember(d){
      recent=[d,...recent.filter(x=>x.identifier!==d.identifier)].slice(0,20);
      try{localStorage.setItem(historyKey,JSON.stringify(recent));}catch(_){}
    }
    for(const id of ["cinAuto","cinSkip"]){
      const button=el(id);
      let on=id==="cinAuto";
      try{on=JSON.parse(localStorage.getItem(id)??String(on));}catch(_){}
      button.setAttribute("aria-pressed",String(on));
      button.onclick=()=>{
        on=!on;button.setAttribute("aria-pressed",String(on));
        try{localStorage.setItem(id,String(on));}catch(_){}
      };
    }
    const clean = v => String(v||"").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
    function artwork(d,small=false) {
      const img=new Image();
      img.alt=""; img.loading="lazy"; img.referrerPolicy="no-referrer";
      img.onerror=()=>{
        if(small&&d.thumb&&d.image&&img.src!==animeBase+d.image){
          img.onerror=()=>img.remove();img.src=animeBase+d.image;
        }else img.remove();
      };
      img.src=d.source==="yani"?d.image:d.source==="youtube"?"https://i.ytimg.com/vi/"+d.video+"/mqdefault.jpg":
        d.source==="anime"?animeBase+(small&&d.thumb?.startsWith("/")?d.thumb:d.image):"https://archive.org/services/img/"+encodeURIComponent(d.identifier);
      return img;
    }
    function card(d) {
      const button=document.createElement("button"), image=document.createElement("span");
      image.className="cinArt"; image.append(artwork(d,true));
      const title=document.createElement("strong"), sub=document.createElement("small");
      if(["anime","yani"].includes(d.source))image.classList.add("animePoster");
      title.textContent=clean(d.title);
      sub.textContent=d.source==="youtube"?d.channel:d.caption||[d.year,d.source==="anime"?"Озвучка RU":"MP4"].filter(Boolean).join(" · ");
      button.append(image,title,sub); button.onclick=()=>detail(d); results.append(button);
    }
    function cancel(){if(request)request.abort();request=null;}
    async function fetchIA(path,done,failed,base="https://archive.org/") {
      cancel();
      const token=request=new AbortController();
      const timer=setTimeout(()=>token.abort(),15000);
      try {
        const r=await fetch(base+path,{signal:token.signal,referrerPolicy:"no-referrer",credentials:"omit"});
        if(!r.ok)throw Error();
        const data=await r.json();
        if(request===token)done(data);
      } catch (_) { if(request===token)failed(); }
      finally { clearTimeout(timer); if(request===token)request=null; }
    }
    const available=d=>d.is_blocked_by_geo===false&&d.is_blocked_by_copyrights===false;
    const lists=el("aniLists"),days=el("aniDays");
    const weekdays=["Усі","Пн","Вт","Ср","Чт","Пт","Сб","Нд"];
    let animeList="fresh",day=0,week=[],seen=new Set();
    function animeCard(d,row){
      if(!d||!available(d)||!Number.isInteger(d.id)||!d.name?.main||seen.has(d.id))return;
      seen.add(d.id);
      const state=d.is_ongoing===true?"Виходить":d.is_ongoing===false?"Завершено":"";
      const rating=d.rating?.average>0?"★ "+Number(d.rating.average).toFixed(1):"";
      const episode=row?.published_release_episode?.ordinal, upcoming=row?.next_release_episode_number;
      const timing=row?[weekdays[d.publish_day?.value],episode?"Вийшла серія "+episode:upcoming?"Очікується серія "+upcoming:"Озвучка"]:[d.year,state,rating];
      card({source:"anime",identifier:"ani-"+d.id,release:d.id,title:d.name.main,
        year:d.year,image:d.poster?.src||"",thumb:d.poster?.optimized?.preview||d.poster?.preview,
        caption:timing.filter(Boolean).join(" · "),
        extra:[state,d.is_in_production?"Озвучують":null,d.episodes_total?d.episodes_total+" сер.":null,rating].filter(Boolean).join(" · ")});
    }
    function showWeek(){
      results.replaceChildren();seen.clear();
      const q=term.value.trim().toLowerCase();
      for(const row of week){
        const d=row.release;
        if(!d||(day&&d.publish_day?.value!==day))continue;
        if(q&&![d.name?.main,d.name?.english,d.name?.alternative].some(t=>t?.toLowerCase().includes(q)))continue;
        animeCard(d,row);
      }
      note.textContent=seen.size?"Розклад озвучки · "+seen.size+" · дати можуть змінюватися":"У розкладі немає збігів";
    }
    weekdays.forEach((name,i)=>{
      const button=document.createElement("button");
      button.textContent=name;button.setAttribute("aria-pressed",String(!i));
      button.onclick=()=>{
        day=i;
        for(const b of days.children)b.setAttribute("aria-pressed",String(b===button));
        if(week.length)showWeek();else search();
      };
      days.append(button);
    });
    for(const button of lists.children)button.onclick=()=>{
      animeList=button.dataset.list;
      for(const b of lists.children)b.setAttribute("aria-pressed",String(b===button));
      search();
    };
    const chitose=q=>/титос[еэ]|chitose/i.test(q);
    function extraAnime(q){
      const text=chitose(q)?"Титосэ внутри бутылки рамунэ":q.replace(/^\d+\s+сезон\s+/i,"").replace(/\s*(?:часть|сезон|part)\s*\d+$/i,"").replace(/[. |:-]+$/,"");
      const params=new URLSearchParams({limit:20,offset:page*20});
      if(text)params.set("q",text);
      note.textContent="Пошук у YummyAnime…";
      fetchIA("anime?"+params,data=>{
        const items=data.response;
        const first=results.children.length;
        if(chitose(q))items.sort((a,b)=>Number(b.anime_id===23364)-Number(a.anime_id===23364));
        for(const d of items){
          if(!Number.isInteger(d.anime_id)||!/^[a-z0-9_-]{1,239}$/i.test(d.anime_url)||!d.title||d.min_age?.value>=5)continue;
          const identifier="yani-"+d.anime_id;
          if(seen.has(identifier))continue;
          seen.add(identifier);
          card({source:"yani",identifier,slug:d.anime_url,title:d.title,year:d.year,
            image:d.poster?.fullsize?.startsWith("//static.yani.tv/posters/")?"https:"+d.poster.fullsize:"",
            caption:[d.year,"YummyAnime","Kodik"].join(" · ")});
        }
        page++;more.hidden=items.length<20;more.textContent="Показати ще";
        note.textContent=seen.size?"YummyAnime · Kodik · "+seen.size:"Немає збігів. Спробуй коротшу назву.";
        if(page>1)results.children[first]?.focus();
      },()=>{note.textContent="YummyAnime недоступний";more.hidden=false;more.textContent="Повторити";},"https://api.yani.tv/");
    }
    function findAnime(q){
      const mode=kind==="anime"?animeList:"fresh",calendar=mode==="week";
      if(!page)seen.clear();
      if(mode==="yani"||chitose(q)){
        if(kind==="anime"){
          animeList="yani";days.hidden=true;
          for(const b of lists.children)b.setAttribute("aria-pressed",String(b.dataset.list==="yani"));
        }
        return extraAnime(q);
      }
      note.textContent="Завантажуємо аніме…";
      const params=new URLSearchParams({limit:20,page:page+1,"f[sorting]":mode==="top"?"RATING_DESC":"FRESH_AT_DESC"});
      if(mode==="airing"||mode==="done")params.set("f[publish_statuses][]",mode==="airing"?"IS_ONGOING":"IS_NOT_ONGOING");
      if(q)params.set("f[search]",q);
      if(calendar)week=[];
      fetchIA(calendar?"anime/schedule/week":"anime/catalog/releases?"+params,data=>{
        if(calendar){
          week=data.sort((a,b)=>(a.release?.publish_day?.value||8)-(b.release?.publish_day?.value||8));
          showWeek();return;
        }
        const before=results.children.length;
        if(q&&mode==="fresh"&&!page&&!data.data.length){
          animeList="yani";
          for(const b of lists.children)b.setAttribute("aria-pressed",String(b.dataset.list==="yani"));
          return extraAnime(q);
        }
        for(const item of data.data)animeCard(item);
        page++;
        const total=data.meta?.pagination?.total_pages||1;
        more.textContent="Показати ще";more.hidden=page>=total;
        note.textContent=seen.size?"Аніме RU · "+seen.size+" · сторінка "+page+" з "+total:
          more.hidden?"Немає збігів. Зміни список або назву.":"На цій сторінці немає доступних тайтлів";
        if(page>1&&results.children[before])results.children[before].focus();
      },()=>{note.textContent="AniLiberty не відповідає";more.textContent="Повторити";more.hidden=false;},animeBase+"/api/v1/");
    }
    const prev=el("cinPrev"),nextEpisode=el("cinNext"),restart=el("cinRestart"),bar=el("cinProgress");
    function stepEpisode(delta){
      if(!episodes.options[episodes.selectedIndex+delta])return;
      episodes.selectedIndex+=delta;episodes.onchange();
      if(document.activeElement===document.body)episodes.focus();
      vib(8);
    }
    prev.onclick=()=>stepEpisode(-1);
    nextEpisode.onclick=()=>stepEpisode(1);
    function showPosition(positions,key){
      const pos=positions.find(x=>x.key===key);
      bar.hidden=restart.hidden=!pos;
      play.textContent="▶　Дивитися на ТВ";
      if(pos){
        bar.max=pos.d;bar.value=pos.t;
        const stamp=t=>Math.floor(t/60)+":"+String(t%60).padStart(2,"0");
        play.textContent="▶　Продовжити з "+stamp(pos.t);
        bar.setAttribute("aria-label",stamp(pos.t)+" / "+stamp(pos.d));
      }
    }
    function animeDetail(d,positions,latest){
      el("cinInfo").textContent=[d.year,"AniLiberty","Озвучка RU",d.extra].filter(Boolean).join(" · ");
      fetchIA("anime/releases/"+d.release,data=>{
        if(!available(data)){status.textContent="Цей реліз зараз недоступний.";return;}
        el("cinInfo").textContent=[data.year,"AniLiberty","Озвучка RU",data.is_ongoing?"Виходить":"Завершено",
          data.is_in_production?"Озвучують":null,data.episodes_total?data.episodes_total+" сер.":null].filter(Boolean).join(" · ");
        el("cinDescription").textContent=clean(data.description).slice(0,600);
        const qualities=e=>[1080,720,480].filter(q=>e["hls_"+q]?.startsWith("https://cache.libria.fun/"));
        const list=(data.episodes||[]).filter(e=>qualities(e).length).sort((a,b)=>a.ordinal-b.ordinal);
        if(!list.length){status.textContent="Відкритих серій поки немає.";return;}
        for(const ep of list)episodes.add(new Option("Серія "+ep.ordinal+(ep.name?" · "+ep.name:""),ep.id));
        const key="cinema.last."+d.release;
        let previous={};
        try{previous=JSON.parse(localStorage.getItem(key)||"{}")||{};}catch(_){}
        const choice=latest&&list.some(ep=>ep.id===latest)?latest:previous.episode;
        if(list.some(ep=>ep.id===choice))episodes.value=choice;
        episodes.onchange=()=>{
          prev.disabled=episodes.selectedIndex===0;
          nextEpisode.disabled=episodes.selectedIndex===list.length-1;
          showPosition(positions,episodes.value);
          const levels=qualities(list[episodes.selectedIndex]);
          const preferred=Number(files.value||previous.quality||720);
          files.replaceChildren(...levels.map(q=>new Option(q+"p · HLS · RU",String(q))));
          if(levels.includes(preferred))files.value=String(preferred);
          status.textContent="";el("cinRemote").hidden=true;
        };
        episodes.onchange();el("cinStep").hidden=el("cinPrefs").hidden=episodes.hidden=files.hidden=play.hidden=false;
      },()=>{status.textContent="Не вдалося отримати серії. Спробуй ще раз.";},animeBase+"/api/v1/");
    }
    function search(next=false) {
      cancel();
      if(!next){page=0;results.replaceChildren();root.scrollTop=0;}
      more.hidden=true;
      const q=term.value.trim();
      el("cinClear").hidden=kind!=="recent"||!recent.length;
      lists.hidden=kind!=="anime";
      days.hidden=lists.hidden||animeList!=="week";
      if(chitose(q)&&kind==="all"){
        kind="anime";lists.hidden=false;
        filters.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.kind==="anime")));
      }
      if(kind==="anime")return findAnime(q);
      if(kind==="recent"||kind==="suggest"){
        const suggest=kind==="suggest";
        if(suggest&&recent[0]?.source==="anime"&&!q)return findAnime(recent[0].title.split(" ").slice(0,2).join(" "));
        const score=d=>recent.reduce((n,x)=>n+(x.channel&&x.channel===d.channel?3:0)+(x.group&&x.group===d.group?2:0)+(x.source===d.source?1:0),0);
        const items=suggest?[...official,...picks].filter(d=>!recent.some(x=>x.identifier===d.identifier)).sort((a,b)=>score(b)-score(a)).slice(0,12):recent;
        const filtered=items.filter(x=>x.title.toLowerCase().includes(q.toLowerCase()));
        filtered.forEach(card);
        note.textContent=!filtered.length?"Поки порожньо":suggest?(recent.length?"За твоїми останніми виборами":"Спробуй із добірки"):"Останні вибори на цьому пристрої";
        return;
      }
      const normal=x=>x.toLowerCase().replace(/[’'ʼ]/g,"");
      const local=official.filter(d=>(kind==="all"||d.group===kind)&&normal(d.title+" "+d.channel).includes(normal(q)));
      if(!next&&!q&&kind!=="saved"&&local.length){
        const list=kind==="all"?[...local.slice(0,4),...picks.slice(0,4),...local.slice(4),...picks.slice(4)]:local;
        list.forEach(card);
        note.textContent=list.length?"Безкоштовно · "+list.length+" відео":"У добірці збігів немає";
        if(kind!=="all"){more.textContent="Дивитися також в Internet Archive";more.hidden=false;}
        return;
      }
      if(kind==="saved"){
        const list=saved.filter(d=>normal(d.title).includes(normal(q)));
        note.textContent=list.length?"Збережено на цьому пристрої":"Немає збережених назв за цим запитом";
        list.forEach(card);return;
      }
      const words=q.match(/[\p{L}\p{N}]+/gu)||[];
      if(!next)local.forEach(card);
      if(q&&!words.length){note.textContent="Введи назву фільму";return;}
      const collection=kind==="all"?"(collection:feature_films OR collection:animationandcartoons OR collection:prelinger OR collection:classic_tv)":"collection:"+(kind==="series"?"classic_tv":kind);
      const query=['mediatype:movies',collection,'(format:"MPEG4" OR format:"h.264" OR format:"h.264 IA")','NOT access-restricted-item:true'];
      words.forEach(word=>query.push('title:"'+word+'"'));
      const params=new URLSearchParams({q:query.join(" AND "),"fl[]":"identifier,title,year","sort[]":"downloads desc",rows:16,page:page+1,output:"json"});
      note.textContent="Шукаємо в Internet Archive…";
      fetchIA("advancedsearch.php?"+params,data=>{
        const {numFound,docs}=data.response;
        docs.filter(valid).forEach(card);page++;
        const count=numFound+local.length;
        note.textContent=count?"Знайдено "+count.toLocaleString("uk-UA"):"Спробуй оригінальну назву або іншу категорію";
        more.textContent="Показати ще";more.hidden=page*16>=numFound;
      },()=>{note.textContent="Не вдалося завантажити каталог";more.textContent="Повторити";more.hidden=false;});
    }
    function savedStatus(){
      const yes=saved.some(d=>d.identifier===current.identifier);
      save.textContent=yes?"✓ Збережено":"Зберегти";save.setAttribute("aria-pressed",String(yes));
    }
    async function detail(d) {
      current=d;scroll=root.scrollTop;
      el("cinBrowse").hidden=true;el("cinDetail").hidden=false;root.scrollTop=0;
      el("cinTitle").textContent=clean(d.title);
      el("cinInfo").textContent=[d.year,"Internet Archive"].filter(Boolean).join(" · ");
      el("cinCover").replaceChildren(artwork(d));
      el("cinCover").classList.toggle("animePoster",d.source==="anime");
      el("cinDescription").textContent="";
      files.replaceChildren();play.hidden=files.hidden=el("cinRemote").hidden=true;
      restart.disabled=play.disabled=false;status.textContent="Перевіряємо доступні файли…";savedStatus();
      el("cinStep").hidden=el("cinPrefs").hidden=episodes.hidden=true;episodes.replaceChildren();episodes.onchange=null;
      play.textContent="▶　Дивитися на ТВ";
      bar.hidden=restart.hidden=true;files.onchange=null;
      let positions=[],latest;
      if(d.source==="yani"){
        el("cinInfo").textContent=d.caption;
        status.textContent="Вибери серію й озвучку на ТВ.";
        play.textContent="Вибрати серію на ТВ";play.hidden=false;return;
      }
      if(d.source!=="youtube"){
        const query=d.source==="anime"?{release:d.release}:{id:d.identifier};
        const data=await Promise.race([apiPost("/r/cinema",{source:"positions",...query}),new Promise(resolve=>setTimeout(()=>resolve({}),1000))]);
        if(current!==d)return;
        if(data.ok&&Array.isArray(data.items)){
          positions=data.items;
          if(data.latest)latest=positions[0]?.key;
        }
        if(d.source==="anime")return animeDetail(d,positions,latest);
      }
      if(d.source==="youtube"){
        el("cinInfo").textContent=d.channel+" · YouTube";
        status.textContent="Відкриється в YouTube на телевізорі.";
        play.hidden=false;play.textContent="▶　Дивитися в YouTube на ТВ";return;
      }
      fetchIA("metadata/"+d.identifier,data=>{
        const meta=data.metadata||{};
        el("cinDescription").textContent=clean(meta.description).slice(0,600);
        const list=(data.files||[]).filter(f=>!f.private&&/\.mp4$/i.test(f.name)&&!f.name.startsWith("__")&&!f.name.includes(".thumbs/"));
        if(!list.length||String(meta["access-restricted-item"])==="true"){status.textContent="Немає відкритого MP4. Обери інший запис.";return;}
        const rank=f=>Number(f.height)>1080?0:Number(f.height)||1;
        list.sort((a,b)=>rank(b)-rank(a));
        for(const f of list){
          const tags=[f.height?f.height+"p":"MP4",Number(f.length)>0?Math.ceil(f.length/60)+" хв":"",Number(f.size)>0?Math.ceil(f.size/1048576)+" МБ":""];
          if(list.length>1)tags.unshift(f.name.replace(/\.mp4$/i,""));
          files.add(new Option(tags.filter(Boolean).join(" · "),f.name));
        }
        try{
          const last=localStorage.getItem("cinema.file."+d.identifier);
          if(list.some(f=>f.name===last))files.value=last;
        }catch(_){}
        if(list.some(f=>f.name===latest))files.value=latest;
        files.onchange=()=>showPosition(positions,files.value);
        files.onchange();
        files.hidden=play.hidden=false;status.textContent="";
      },()=>{status.textContent="Не вдалося завантажити файли. Відкрий картку ще раз.";});
    }
    play.onclick=()=>startVideo(false);
    restart.onclick=()=>startVideo(true);
    async function startVideo(fromStart){
      const d=current;if(!d||(!files.value&&!["youtube","yani"].includes(d.source))||play.disabled)return;
      const body=d.source==="anime"?{source:"anime",release:d.release,episode:episodes.value,quality:Number(files.value),auto:el("cinAuto").matches('[aria-pressed=true]'),skip:el("cinSkip").matches('[aria-pressed=true]')}:
        d.source==="youtube"?{source:"youtube",id:d.video}:{id:d.identifier,file:files.value,title:clean(d.title).slice(0,120)};
      if(fromStart)body.restart=true;
      vib(14);restart.disabled=play.disabled=true;status.textContent="Передаємо на ТВ…";
      // webOS may close the catalogue as soon as playback takes focus.
      const record=()=>{
        remember(d);
        try{
          if(body.source==="anime")localStorage.setItem("cinema.last."+d.release,JSON.stringify(body));
          if(body.file)localStorage.setItem("cinema.file."+body.id,body.file);
        }catch(_){}
      };
      const tv=location.protocol==="file:"||location.protocol==="app:";
      if(tv)record();
      const external=d.source==="yani";
      const result=await apiPost("/r/cinema",external?{source:"yani",release:Number(d.identifier.slice(5))}:body);
      if(!tv&&result.ok)record();
      if(current!==d)return;
      restart.disabled=play.disabled=false;el("cinRemote").hidden=!result.ok;
      status.textContent=result.ok&&external?"Обери серію на ТВ.":result.ok?"Передано на ТВ. OK на пульті ставить на паузу.":result.error==="blocked"?"Джерело обмежило доступ до релізу.":"Не вдалося запустити відео. Спробуй іншу якість або запис.";
    };
    el("cinRemote").onclick=()=>document.querySelector('[data-tab="tabRemote"]').click();
    save.onclick=()=>{
      const list=saved.filter(d=>d.identifier!==current.identifier);
      if(list.length===saved.length)list.unshift(current);
      try{localStorage.setItem(library,JSON.stringify(list.slice(0,100)));saved=list.slice(0,100);savedStatus();}
      catch(_){showToast("Немає доступу до сховища");}
    };
    el("cinBack").onclick=()=>{
      cancel();current=null;el("cinDetail").hidden=true;el("cinBrowse").hidden=false;
      if(kind==="saved"||kind==="recent")search();root.scrollTop=scroll;
    };
    el("cinClear").onclick=()=>{
      try{localStorage.removeItem(historyKey);recent=[];search();}catch(_){}
    };
    const filters=root.querySelectorAll("[data-kind]");
    filters.forEach(btn=>btn.onclick=()=>{
      if(["recent","suggest"].includes(btn.dataset.kind)||(kind!==btn.dataset.kind&&(kind==="anime"||btn.dataset.kind==="anime")))term.value="";
      kind=btn.dataset.kind;
      term.placeholder=kind==="anime"?"Назва російською або латиницею":"Назва фільму або серіалу";
      filters.forEach(b=>b.setAttribute("aria-pressed",String(b===btn)));
      search();
    });
    el("cinForm").onsubmit=e=>{e.preventDefault();term.blur();search();};
    term.oninput=()=>{cancel();more.hidden=true;};
    term.onsearch=()=>{if(!term.value)search();};
    more.onclick=()=>search(true);
    let initialized=false;
    return ()=>{if(!initialized){initialized=true;search();}};
  })();

  // Bottom Tabs
  document.querySelectorAll(".tbtn").forEach(function (btn) {
    btn.onclick = function () {
      vib(8);
      var target = btn.getAttribute("data-tab");
      if (target !== "tabRemote" && (gyroOn || gyroLocked)) {
        gyroLocked = false;
        setGyro(false);
      }
      document.querySelectorAll(".tbtn").forEach(function (b) { b.classList.toggle("active", b === btn); });
      document.querySelectorAll(".tab-pane").forEach(function (p) { p.classList.toggle("active", p.id === target); });
      if (target === "tabUsb" && !usbListEl.children.length) loadUsbDrives();
      if (target === "tabCinema") cinema();
      if (target === "tabSettings") updatePanel();
    };
  });

  // Automatic live UI OTA hot-reload (no need to restart the app ever!)
  try {
    var restoredMode = sessionStorage.getItem("remote.otaMode");
    sessionStorage.removeItem("remote.otaMode");
    if (restoredMode === "gyro" || restoredMode === "pad" || restoredMode === "dpad") selectRemoteMode(restoredMode);
  } catch (_) {}
  var currentUiVer = null;
  function checkUiHotReload() {
    fetch("/r/ui-version", { cache: "no-store" })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.uiVersion) return;
        if (currentUiVer === null) {
          currentUiVer = d.uiVersion;
        } else if (d.uiVersion !== currentUiVer) {
          if (clutchTouchId !== null || gyroOn || dialog.open || powerDialog.open || powerButton.disabled ||
              document.activeElement.matches("input, textarea, [contenteditable=true]")) return;
          try {
            sessionStorage.setItem("remote.otaMode", modeGyro.classList.contains("active") ?
              "gyro" : modePad.classList.contains("active") ? "pad" : "dpad");
          } catch (_) {}
          window.location.replace("/?v=" + encodeURIComponent(d.uiVersion));
        }
      })
      .catch(function () {});
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      if (holdTimer) clearTimeout(holdTimer);
      holdTimer = clutchTouchId = null;
      lastTapEndTs = 0;
      gyroLocked = false;
      if (gyroOn || hasNativeGyro()) setGyro(false);
    } else {
      refreshStatus();
      checkUiHotReload();
      if (panel.classList.contains("active") && !dialog.open) updatePanel();
    }
  });

  refreshStatus();
  checkUiHotReload();
  setInterval(refreshStatus, 5000);
  setInterval(checkUiHotReload, 6000);
})();

// === Unified Trilingual i18n (uk / ru / en + Auto TV locale) ===
(function () {
  var MAP = {
    "Гіроскоп": ["Гироскоп", "Gyroscope"],
    "Пульт": ["Пульт", "Remote"],
    "Тачпад": ["Тачпад", "Touchpad"],
    "Додатки": ["Приложения", "Apps"],
    "Кіно": ["Кино", "Cinema"],
    "Ввід": ["Ввод", "Input"],
    "Опції": ["Опции", "Settings"],
    "Назад": ["Назад", "Back"],
    "УТРИМУЙ · 2× ТАП КЛІК": ["УДЕРЖИВАЙ · 2× ТАП КЛИК", "HOLD · 2× TAP CLICK"],
    "ЗАТИСНИ ДЛЯ РУХУ": ["ЗАЖМИ ДЛЯ ДВИЖЕНИЯ", "HOLD TO MOVE"],
    "УТРИМУЙ — РУХ": ["УДЕРЖИВАЙ — ДВИЖЕНИЕ", "HOLD — MOVE"],
    "АКТИВНИЙ · 60 FPS": ["АКТИВЕН · 60 FPS", "ACTIVE · 60 FPS"],
    "ПОСТІЙНО · 60 FPS": ["ПОСТОЯННО · 60 FPS", "LOCKED · 60 FPS"],
    "Постійно": ["Постоянно", "Always On"],
    "Вимк. постійний": ["Выкл. постоянный", "Unlock"],
    "Комфорт": ["Комфорт", "Comfort"],
    "Гібрид": ["Гибрид", "Hybrid"],
    "Класика": ["Классика", "Classic"],
    "Центр": ["Центр", "Recenter"],
    "Рух 2.2×": ["Движение 2.2×", "Fast 2.2×"],
    "Точно 1.0×": ["Точно 1.0×", "Precise 1.0×"],
    "Води пальцем для курсора · Тап — клік": ["Ведите пальцем для курсора · Тап — клик", "Slide finger to move cursor · Tap to click"],
    "▲ Прокрутити вгору": ["▲ Прокрутить вверх", "▲ Scroll Up"],
    "▼ Прокрутити вниз": ["▼ Прокрутить вниз", "▼ Scroll Down"],
    "ДОДАТКИ ТА ВХОДИ": ["ПРИЛОЖЕНИЯ И ВХОДЫ", "APPS & INPUTS"],
    "КЛАВІАТУРА ДЛЯ ТБ": ["КЛАВИАТУРА ДЛЯ ТВ", "TV KEYBOARD"],
    "Відкрий пошук на телевізорі та вводь текст прямо з телефону.": ["Откройте поиск на ТВ и вводите текст прямо с телефона.", "Open search on TV and type directly from your phone."],
    "Вставити": ["Вставить", "Send"],
    "Пошук": ["Поиск", "Search"],
    "ВІДКРИТИ САЙТ НА ТВ": ["ОТКРЫТЬ САЙТ НА ТВ", "OPEN URL ON TV"],
    "Відкрити на телевізорі": ["Открыть на телевизоре", "Open on TV"],
    "КОЛЬОРОВІ КНОПКИ ПУЛЬТА": ["ЦВЕТНЫЕ КНОПКИ ПУЛЬТА", "COLOR REMOTE KEYS"],
    "Зелена — меню YouTube AdFree · Жовта — озвучка в Dark Player": ["Зелёная — меню YouTube AdFree · Жёлтая — озвучка в Dark Player", "Green — YouTube AdFree menu · Yellow — audio track in Dark Player"],
    "Каталог на ТВ ↗": ["Каталог на ТВ ↗", "TV Catalog ↗"],
    "Добірка": ["Подборка", "Featured"],
    "Аніме RU": ["Аниме RU", "Anime"],
    "Серіали": ["Сериалы", "Series"],
    "Фільми": ["Фильмы", "Movies"],
    "Анімація": ["Анимация", "Animation"],
    "Архів": ["Архив", "Archive"],
    "Нещодавні": ["Недавние", "Recent"],
    "Для тебе": ["Для тебя", "For You"],
    "Очистити": ["Очистить", "Clear"],
    "Оновлені": ["Обновлённые", "Updated"],
    "Виходять": ["Выходят", "Ongoing"],
    "Завершені": ["Завершённые", "Completed"],
    "За рейтингом": ["По рейтингу", "Top Rated"],
    "Розклад": ["Расписание", "Schedule"],
    "Ще аніме": ["Ещё аниме", "More Anime"],
    "Показати ще": ["Показать ещё", "Load More"],
    "‹ Каталог": ["‹ Каталог", "‹ Catalog"],
    "Зберегти": ["Сохранить", "Save"],
    "Автоперехід": ["Автопереход", "Auto-next"],
    "Пропуск заставок": ["Пропуск заставок", "Skip Intros"],
    "▶　Дивитися на ТВ": ["▶　Смотреть на ТВ", "▶　Watch on TV"],
    "З початку": ["С начала", "Start Over"],
    "Перейти до пульта": ["Перейти к пульту", "Open Remote"],
    "USB НАКОПИЧУВАЧІ": ["USB НАКОПИТЕЛИ", "USB DRIVES"],
    "Мова інтерфейсу (ТВ + Пульт)": ["Язык интерфейса (ТВ + Пульт)", "Interface Language (TV + Remote)"],
    "Авто": ["Авто", "Auto"],
    "Чутливість гіроскопа": ["Чувствительность гироскопа", "Gyroscope Sensitivity"],
    "Налаштування ТВ": ["Настройки ТВ", "TV Settings"],
    "Швидкі": ["Быстрые", "Quick"],
    "Екран": ["Экран", "Picture"],
    "Звук": ["Звук", "Sound"],
    "Система": ["Система", "System"],
    "Доступність": ["Доступность", "Access"],
    "Зчитую налаштування…": ["Загрузка настроек…", "Loading settings…"],
    "Підсвітка": ["Подсветка", "Backlight"],
    "Режим зображення": ["Режим изображения", "Picture Mode"],
    "Вихід звуку": ["Выход звука", "Sound Out"],
    "Таймер сну": ["Таймер сна", "Sleep Timer"],
    "Очистити ОЗП": ["Очистить ОЗУ", "Clean RAM"],
    "Перезапустити": ["Перезагрузить", "Reboot TV"],
    "Dark Monitor на ТВ ↗": ["Dark Monitor на ТВ ↗", "Dark Monitor on TV ↗"],
    "Швидка панель на ТВ ↗": ["Быстрая панель на ТВ ↗", "Quick Overlay on TV ↗"],
    "Усі налаштування LG": ["Все настройки LG", "All LG Settings"],
    "Вимкнути телевізор?": ["Выключить телевизор?", "Turn off TV?"],
    "Скасувати": ["Отмена", "Cancel"],
    "Вимкнути": ["Выключить", "Power Off"],
    "Підключення...": ["Подключение...", "Connecting..."],
    "Налаштування": ["Настройки", "Settings"],
    "Стандартний": ["Стандарт", "Standard"],
    "Стандарт": ["Стандарт", "Standard"],
    "Яскравий": ["Яркий", "Vivid"],
    "Еко": ["Эко", "Eco"],
    "Ігри": ["Игры", "Game"],
    "Спорт": ["Спорт", "Sports"],
    "Експерт 1": ["Эксперт 1", "Expert (Bright)"],
    "Експерт 2": ["Эксперт 2", "Expert (Dark)"],
    "Динаміки ТВ": ["Динамики ТВ", "TV Speaker"],
    "Вимкнено": ["Выкл", "Off"]
  };
  var PH = {
    "tvText": ["Пошуковий запит або текст...", "Поисковый запрос или текст...", "Search query or text..."],
    "cinTerm": ["Назва фільму або серіалу", "Название фильма или сериала", "Movie, series or anime title..."],
    "qsCode": ["Код з екрана ТВ", "Код с экрана ТВ", "Code from TV screen"]
  };

  var curLang = "uk";
  var prefMode = "auto";
  var origMap = new WeakMap();

  function tr(uk) {
    if (!uk || curLang === "uk") return uk;
    var t = uk.trim();
    if (MAP[t]) return uk.replace(t, MAP[t][curLang === "ru" ? 0 : 1]);
    if (curLang === "en") {
      if (t.indexOf("Безкоштовно") === 0) return t.replace("Безкоштовно", "Free").replace("відео", "videos");
      if (t.indexOf("Свайп — рух") === 0) return "Swipe — move · 2× — click";
      if (t === "Краї — скрол") return "Edges — scroll";
      if (t.indexOf("Оновлено") === 0) return t.replace("Оновлено", "Updated");
      if (t.indexOf("Готово") === 0) return t.replace("Готово", "Ready");
    } else if (curLang === "ru") {
      if (t.indexOf("Безкоштовно") === 0) return t.replace("Безкоштовно", "Бесплатно").replace("відео", "видео");
      if (t.indexOf("Свайп — рух") === 0) return "Свайп — курсор · 2× — клик";
      if (t === "Краї — скрол") return "Края — скролл";
    }
    return uk;
  }

  function translateTree(root) {
    if (!root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var node;
    while ((node = walker.nextNode())) {
      var val = node.nodeValue;
      if (!val || !val.trim()) continue;
      var base = origMap.get(node);
      if (base === undefined) {
        base = val;
        origMap.set(node, base);
      } else if (val !== tr(base) && val !== base) {
        base = val;
        origMap.set(node, base);
      }
      var next = tr(base);
      if (node.nodeValue !== next) node.nodeValue = next;
    }
    var idx = curLang === "ru" ? 1 : curLang === "en" ? 2 : 0;
    Object.keys(PH).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.placeholder = PH[id][idx];
    });
    document.documentElement.lang = curLang;
  }

  function syncButtons() {
    var btns = document.querySelectorAll("#langBar button[data-lang]");
    btns.forEach(function (b) {
      var m = b.getAttribute("data-lang");
      b.classList.toggle("active", prefMode === "auto" ? m === "auto" : m === curLang);
    });
  }

  function applyLang(lang, mode) {
    curLang = (lang === "ru" || lang === "en") ? lang : "uk";
    if (mode) prefMode = mode;
    syncButtons();
    translateTree(document.body);
  }

  var bar = document.getElementById("langBar");
  if (bar) {
    bar.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("button[data-lang]") : null;
      if (!b) return;
      var chosen = b.getAttribute("data-lang");
      try { localStorage.setItem("lg_ui_lang_mode", chosen); } catch (_) {}
      fetch("/r/lang", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lang: chosen })
      }).then(function (r) { return r.json(); }).then(function (d) {
        if (d && d.ok && d.lang) {
          applyLang(d.lang, chosen === "auto" ? "auto" : "manual");
          var rf = document.getElementById("qsRefresh");
          if (rf) rf.click();
        }
      }).catch(function () {});
    });
  }

  var mo = new MutationObserver(function () {
    if (curLang !== "uk") translateTree(document.body);
  });
  mo.observe(document.body, { childList: true, subtree: true, characterData: true });

  try { prefMode = localStorage.getItem("lg_ui_lang_mode") || "auto"; } catch (_) {}
  fetch("/r/lang", { cache: "no-store" })
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (d && d.ok && d.lang) applyLang(d.lang, prefMode);
    })
    .catch(function () {});
})();
