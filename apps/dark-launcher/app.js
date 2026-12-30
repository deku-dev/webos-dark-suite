(function () {
  "use strict";

  var MAIN_TILES = [
    {
      id: "youtube.leanback.v4",
      title: "YouTube",
      desc: "Відео та стріми",
      hotkey: "1",
      icon: '<svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="4"/><polygon points="10 9 16 12 10 15 10 9" fill="currentColor" stroke="none"/></svg>'
    },
    {
      id: "com.webos.app.hdmi1",
      title: "HDMI 1",
      desc: "Зовнішній вхід 1",
      hotkey: "2",
      icon: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h10M9 14h6"/></svg>'
    },
    {
      id: "com.webos.app.hdmi2",
      title: "HDMI 2",
      desc: "ARC / Зовнішній вхід 2",
      hotkey: "3",
      icon: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h10M9 14h6"/></svg>'
    },
    {
      id: "com.webos.app.hdmi3",
      title: "HDMI 3",
      desc: "Зовнішній вхід 3",
      hotkey: "4",
      icon: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h10M9 14h6"/></svg>'
    },
    {
      id: "com.deku.darkplayer.native",
      title: "Dark Player 2",
      desc: "Нативний USB-плеєр",
      hotkey: "5",
      icon: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polygon points="10 10 15 13 10 16 10 10" fill="currentColor" stroke="none"/></svg>'
    },
    {
      id: "com.deku.darkbrowser",
      title: "Dark Browser",
      desc: "Швидкий веб без сміття",
      hotkey: "6",
      icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>'
    },
    {
      id: "com.webos.app.self-diagnosis",
      title: "Очистка ОЗП",
      desc: "Оптимізатор пам’яті",
      hotkey: "7",
      icon: '<svg viewBox="0 0 24 24"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>'
    },
    {
      id: "com.deku.darksettings",
      title: "Налаштування",
      desc: "Зображення, звук та система",
      hotkey: "8",
      icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>'
    }
  ];

  var QUICK_PILLS = [
    {
      id: "com.webos.app.livetv",
      title: "Телетрансляція",
      icon: '<svg viewBox="0 0 24 24"><rect x="2" y="7" width="20" height="14" rx="2"/><polyline points="17 2 12 7 7 2"/></svg>'
    },
    {
      id: "com.webos.app.miracast",
      title: "Screen Share",
      icon: '<svg viewBox="0 0 24 24"><path d="M2 16.1A5 5 0 0 1 5.9 20M2 12.05A9 9 0 0 1 9.95 20M2 8V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6"/><line x1="2" y1="20" x2="2.01" y2="20"/></svg>'
    },
    {
      id: "org.webosbrew.hbchannel",
      title: "Homebrew",
      icon: '<svg viewBox="0 0 24 24"><path d="M10 2v7.31l-4.6 7.66A2 2 0 0 0 7.11 20h9.78a2 2 0 0 0 1.71-3.03L14 9.31V2"/><path d="M8.5 2h7"/><path d="M7 15h10"/></svg>'
    },
    {
      id: "com.webos.app.discovery",
      title: "LG Apps",
      icon: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>'
    },
    {
      id: "org.webosbrew.homechooser",
      title: "Вибір Home",
      icon: '<svg viewBox="0 0 24 24"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></svg>'
    }
  ];

  var COLS = 4;
  var items = [];
  var focusIndex = 0;
  var toastTimer = null;

  var gridEl = document.getElementById("grid");
  var quickbarEl = document.getElementById("quickbar");
  var clockEl = document.getElementById("clock");
  var dateEl = document.getElementById("date");
  var statusEl = document.getElementById("status");
  var toastEl = document.getElementById("toast");

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("show");
    }, 2400);
  }

  function setStatus(msg) {
    statusEl.textContent = msg;
  }

  function updateClock() {
    var now = new Date();
    var hh = String(now.getHours()).padStart(2, "0");
    var mm = String(now.getMinutes()).padStart(2, "0");
    clockEl.textContent = hh + ":" + mm;

    try {
      dateEl.textContent = now.toLocaleDateString("uk-UA", {
        weekday: "long",
        day: "numeric",
        month: "long"
      });
    } catch (e) {
      dateEl.textContent = now.toDateString();
    }
  }

  function callLuna(uri, params, onOk, onErr) {
    if (typeof window.PalmServiceBridge !== "function") {
      if (onErr) onErr("PalmServiceBridge недоступний");
      return;
    }
    try {
      var bridge = new window.PalmServiceBridge();
      bridge.onservicecallback = function (msg) {
        try {
          var res = JSON.parse(msg);
          if (res.returnValue) {
            if (onOk) onOk(res);
          } else {
            if (onErr) onErr(res.errorText || ("Код " + res.errorCode));
          }
        } catch (err) {
          if (onErr) onErr("Помилка відповіді");
        }
      };
      bridge.call(uri, JSON.stringify(params || {}));
    } catch (err) {
      if (onErr) onErr(err.message || "Помилка виклику");
    }
  }

  var PC_HELPER_URL = "";

  function fallbackViaPc(item, errMsg) {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open("GET", PC_HELPER_URL + "?id=" + encodeURIComponent(item.id), true);
      xhr.timeout = 2500;
      xhr.onload = function () {
        if (xhr.status === 200) {
          setStatus("Відкрито: " + item.title);
        } else {
          setStatus("Помилка: " + item.title);
          showToast("Не вдалося відкрити (" + errMsg + ")");
        }
      };
      xhr.onerror = xhr.ontimeout = function () {
        setStatus("Помилка: " + item.title);
        showToast("Не вдалося відкрити (" + errMsg + ")");
      };
      xhr.send();
    } catch (e) {
      setStatus("Помилка: " + item.title);
      showToast("Не вдалося відкрити (" + errMsg + ")");
    }
  }

  function launchApp(item) {
    setStatus("Запуск: " + item.title + "...");
    showToast("Відкриваю " + item.title + "...");

    callLuna(
      "luna://com.webos.applicationManager/launch",
      { id: item.id },
      function () {
        setStatus("Відкрито: " + item.title);
      },
      function (err1) {
        // Fallback to alternative service URI
        callLuna(
          "luna://com.webos.service.applicationmanager/launch",
          { id: item.id },
          function () {
            setStatus("Відкрито: " + item.title);
          },
          function (err2) {
            if (item.id === "com.deku.darkplayer.native") {
              launchApp({id: "com.deku.darkplayer", title: "Dark Player"});
              return;
            }
            if (item.id === "com.deku.darksettings") {
              launchApp({id: "com.palm.app.settings", title: "Налаштування LG"});
              return;
            }
            fallbackViaPc(item, err2 || err1);
          }
        );
      }
    );
  }

  function setFocus(idx) {
    if (idx < 0 || idx >= items.length) return;
    if (items[focusIndex] && items[focusIndex].el) {
      items[focusIndex].el.classList.remove("focused");
    }
    focusIndex = idx;
    items[focusIndex].el.classList.add("focused");
  }

  function render() {
    items = [];
    gridEl.innerHTML = "";
    quickbarEl.innerHTML = "";

    MAIN_TILES.forEach(function (tile) {
      var idx = items.length;
      var el = document.createElement("div");
      el.className = "tile";
      el.innerHTML =
        '<div class="tile-top">' +
          '<div class="tile-icon">' + tile.icon + "</div>" +
          '<div class="tile-hotkey">' + tile.hotkey + "</div>" +
        "</div>" +
        '<div class="tile-info">' +
          '<div class="tile-title">' + tile.title + "</div>" +
          '<div class="tile-desc">' + tile.desc + "</div>" +
        "</div>";

      el.addEventListener("mouseenter", function () { setFocus(idx); });
      el.addEventListener("click", function () { setFocus(idx); launchApp(tile); });

      gridEl.appendChild(el);
      items.push({ el: el, data: tile });
    });

    QUICK_PILLS.forEach(function (pill) {
      var idx = items.length;
      var el = document.createElement("div");
      el.className = "pill";
      el.innerHTML = pill.icon + "<span>" + pill.title + "</span>";

      el.addEventListener("mouseenter", function () { setFocus(idx); });
      el.addEventListener("click", function () { setFocus(idx); launchApp(pill); });

      quickbarEl.appendChild(el);
      items.push({ el: el, data: pill });
    });

    setFocus(0);
  }

  function onKeyDown(e) {
    var code = e.keyCode || e.which;
    var mainCount = MAIN_TILES.length; // 8 (2 rows of 4)
    var inQuickbar = focusIndex >= mainCount;

    // Ignore Back button on LG remote so we don't drop back to LG Home
    if (code === 461 || code === 27) {
      e.preventDefault();
      return;
    }

    // Number keys 1..8
    if (code >= 49 && code <= 56) {
      var target = code - 49;
      if (target < mainCount) {
        e.preventDefault();
        setFocus(target);
        launchApp(MAIN_TILES[target]);
      }
      return;
    }

    if (code === 37) { // Left
      e.preventDefault();
      if (inQuickbar) {
        setFocus(focusIndex > mainCount ? focusIndex - 1 : items.length - 1);
      } else {
        var row = Math.floor(focusIndex / COLS);
        var col = focusIndex % COLS;
        setFocus(col > 0 ? focusIndex - 1 : row * COLS + COLS - 1);
      }
    } else if (code === 39) { // Right
      e.preventDefault();
      if (inQuickbar) {
        setFocus(focusIndex < items.length - 1 ? focusIndex + 1 : mainCount);
      } else {
        var rowR = Math.floor(focusIndex / COLS);
        var colR = focusIndex % COLS;
        setFocus(colR < COLS - 1 ? focusIndex + 1 : rowR * COLS);
      }
    } else if (code === 38) { // Up
      e.preventDefault();
      if (inQuickbar) {
        var qbCol = Math.min(COLS - 1, focusIndex - mainCount);
        setFocus(COLS + qbCol);
      } else if (focusIndex >= COLS) {
        setFocus(focusIndex - COLS);
      } else {
        setFocus(mainCount + Math.min(QUICK_PILLS.length - 1, focusIndex));
      }
    } else if (code === 40) { // Down
      e.preventDefault();
      if (inQuickbar) {
        setFocus(Math.min(COLS - 1, focusIndex - mainCount));
      } else if (focusIndex < COLS) {
        setFocus(focusIndex + COLS);
      } else {
        setFocus(mainCount + Math.min(QUICK_PILLS.length - 1, focusIndex - COLS));
      }
    } else if (code === 13) { // OK / Enter
      e.preventDefault();
      if (items[focusIndex]) {
        launchApp(items[focusIndex].data);
      }
    }
  }

  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("webOSRelaunch", function () {
    updateClock();
    if (window.PalmSystem && typeof window.PalmSystem.activate === "function") {
      window.PalmSystem.activate();
    }
  });

  render();
  updateClock();
  setInterval(updateClock, 15000);
})();
