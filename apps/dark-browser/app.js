(function () {
  "use strict";

  var LOCAL_API = "http://127.0.0.1:18888/api/browse";
  var LS_BM = "db_bookmarks_v1";
  var LS_HIST = "db_history_v1";
  var LS_ENGINE = "db_engine_v2";

  var DEFAULT_BOOKMARKS = [
    { title: "Google", url: "https://www.google.com" },
    { title: "Wikipedia", url: "https://uk.wikipedia.org" },
    { title: "DuckDuckGo Lite", url: "https://lite.duckduckgo.com/lite/" },
    { title: "Погода", url: "https://sinoptik.ua" },
    { title: "Новини", url: "https://www.pravda.com.ua" },
    { title: "GitHub", url: "https://github.com" },
    { title: "Speedtest", url: "https://fast.com" }
  ];

  var ENGINES = [
    { id: "full", label: "Режим: З навігацією" },
    { id: "tiny", label: "Режим: Без панелі (Tiny)" },
    { id: "direct", label: "Режим: Прямий" }
  ];

  var bookmarks = [];
  var historyList = [];
  var engineIdx = 0;

  // Focus model: rows of focusable entries
  // Row 0: [urlInput, goBtn, engineBtn]
  // Row 1..N: bookmark grid (4 cols)
  // Last row: history pills + clearHistoryBtn
  var focusRows = [];
  var fRow = 0;
  var fCol = 0;
  var modalOpen = false;
  var toastTimer = null;

  var clockEl = document.getElementById("clock");
  var engineBtn = document.getElementById("engineBtn");
  var urlInput = document.getElementById("urlInput");
  var goBtn = document.getElementById("goBtn");
  var bookmarksGrid = document.getElementById("bookmarksGrid");
  var historyBar = document.getElementById("historyBar");
  var clearHistoryBtn = document.getElementById("clearHistoryBtn");
  var statusEl = document.getElementById("status");
  var toastEl = document.getElementById("toast");

  var modalEl = document.getElementById("modal");
  var bmTitleEl = document.getElementById("bmTitle");
  var bmUrlEl = document.getElementById("bmUrl");
  var bmCancelEl = document.getElementById("bmCancel");
  var bmSaveEl = document.getElementById("bmSave");

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("show");
    }, 2200);
  }

  function updateClock() {
    var d = new Date();
    clockEl.textContent = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  function loadStorage() {
    try {
      var rawBm = localStorage.getItem(LS_BM);
      bookmarks = rawBm ? JSON.parse(rawBm) : DEFAULT_BOOKMARKS.slice();
    } catch (_) {
      bookmarks = DEFAULT_BOOKMARKS.slice();
    }
    try {
      var rawH = localStorage.getItem(LS_HIST);
      historyList = rawH ? JSON.parse(rawH) : [];
    } catch (_) {
      historyList = [];
    }
    try {
      var savedEng = localStorage.getItem(LS_ENGINE);
      var idx = ENGINES.findIndex(function (e) { return e.id === savedEng; });
      if (idx >= 0) engineIdx = idx;
    } catch (_) {}
  }

  function saveBookmarks() {
    try { localStorage.setItem(LS_BM, JSON.stringify(bookmarks)); } catch (_) {}
  }

  function saveHistory() {
    try { localStorage.setItem(LS_HIST, JSON.stringify(historyList)); } catch (_) {}
  }

  function normalizeTarget(raw) {
    var s = (raw || "").trim();
    if (!s) return null;
    if (/^https?:\/\//i.test(s)) return s;
    // Domain or IP check (no spaces and has a dot)
    if (!/\s/.test(s) && /\.[a-z0-9]{2,}/i.test(s)) {
      return "https://" + s;
    }
    return "https://www.google.com/search?q=" + encodeURIComponent(s);
  }

  function shortHost(u) {
    try {
      return new URL(u).hostname.replace(/^www\./, "");
    } catch (_) {
      return u;
    }
  }

  function recordHistory(targetUrl) {
    historyList = historyList.filter(function (x) { return x !== targetUrl; });
    historyList.unshift(targetUrl);
    if (historyList.length > 6) historyList = historyList.slice(0, 6);
    saveHistory();
  }

  function openViaServer(targetUrl, engId) {
    var xhr = new XMLHttpRequest();
    xhr.open("GET", LOCAL_API + "?url=" + encodeURIComponent(targetUrl) + "&engine=" + encodeURIComponent(engId), true);
    xhr.timeout = 4000;
    xhr.onload = function () {
      if (xhr.status === 200) {
        statusEl.textContent = "Відкрито: " + shortHost(targetUrl);
      } else {
        window.location.href = targetUrl;
      }
    };
    xhr.onerror = xhr.ontimeout = function () {
      window.location.href = targetUrl;
    };
    xhr.send();
  }

  function openUrl(raw) {
    var targetUrl = normalizeTarget(raw);
    if (!targetUrl) {
      showToast("Введи адресу або запит");
      return;
    }

    recordHistory(targetUrl);
    renderAll();

    var eng = ENGINES[engineIdx].id;
    statusEl.textContent = "Відкриваю " + shortHost(targetUrl) + "...";
    showToast("Відкриваю " + shortHost(targetUrl));

    if (eng === "direct") {
      window.location.href = targetUrl;
      return;
    }

    if (typeof window.PalmServiceBridge === "function") {
      try {
        var bridge = new window.PalmServiceBridge();
        var payload = eng === "full"
          ? { id: "com.webos.app.browser", params: { target: targetUrl } }
          : { id: "com.webos.app.tinybrowser", params: { contentTarget: targetUrl } };

        bridge.onservicecallback = function (msg) {
          try {
            var res = JSON.parse(msg);
            if (!res.returnValue) {
              openViaServer(targetUrl, eng);
            }
          } catch (_) {
            openViaServer(targetUrl, eng);
          }
        };
        bridge.call("luna://com.webos.applicationManager/launch", JSON.stringify(payload));
        return;
      } catch (_) {}
    }

    openViaServer(targetUrl, eng);
  }

  function cycleEngine() {
    engineIdx = (engineIdx + 1) % ENGINES.length;
    engineBtn.textContent = ENGINES[engineIdx].label;
    try { localStorage.setItem(LS_ENGINE, ENGINES[engineIdx].id); } catch (_) {}
    showToast(ENGINES[engineIdx].label);
  }

  function returnToLauncher() {
    if (typeof window.PalmServiceBridge === "function") {
      try {
        var b = new window.PalmServiceBridge();
        b.call("luna://com.webos.applicationManager/launch", JSON.stringify({ id: "com.deku.darklauncher" }));
        return;
      } catch (_) {}
    }
    window.close();
  }

  // Modal
  function openModal() {
    modalOpen = true;
    bmTitleEl.value = "";
    bmUrlEl.value = "";
    modalEl.classList.remove("hidden");
    setTimeout(function () { bmTitleEl.focus(); }, 60);
  }

  function closeModal() {
    modalOpen = false;
    modalEl.classList.add("hidden");
    bmTitleEl.blur();
    bmUrlEl.blur();
    applyFocus();
  }

  function saveNewBookmark() {
    var u = normalizeTarget(bmUrlEl.value);
    if (!u) {
      showToast("Вкажи адресу сайту");
      return;
    }
    var t = (bmTitleEl.value || "").trim() || shortHost(u);
    bookmarks.push({ title: t, url: u });
    saveBookmarks();
    closeModal();
    renderAll();
    showToast("Закладку додано");
  }

  function renderAll() {
    engineBtn.textContent = ENGINES[engineIdx].label;
    bookmarksGrid.innerHTML = "";
    historyBar.innerHTML = "";

    var rows = [];
    // Row 0: Search input, Go button, Engine toggle
    rows.push([
      { el: urlInput, action: function () { urlInput.focus(); } },
      { el: goBtn, action: function () { openUrl(urlInput.value); } },
      { el: engineBtn, action: cycleEngine }
    ]);

    // Bookmark cards + Add card (4 columns per row)
    var cards = [];
    bookmarks.forEach(function (bm, i) {
      var card = document.createElement("div");
      card.className = "bm-card";
      var host = shortHost(bm.url);
      var letter = (bm.title || host || "W").charAt(0).toUpperCase();

      card.innerHTML =
        '<div class="bm-top">' +
          '<div class="bm-badge"></div>' +
          '<button class="bm-del" type="button" title="Видалити">✕</button>' +
        "</div>" +
        '<div><div class="bm-name"></div><div class="bm-host"></div></div>';

      card.querySelector(".bm-badge").textContent = letter;
      card.querySelector(".bm-name").textContent = bm.title;
      card.querySelector(".bm-host").textContent = host;

      card.querySelector(".bm-del").addEventListener("click", function (ev) {
        ev.stopPropagation();
        bookmarks.splice(i, 1);
        saveBookmarks();
        renderAll();
        showToast("Закладку видалено");
      });

      card.addEventListener("click", function () { openUrl(bm.url); });
      bookmarksGrid.appendChild(card);
      cards.push({ el: card, action: function () { openUrl(bm.url); } });
    });

    // Add bookmark card
    var addCard = document.createElement("div");
    addCard.className = "bm-card add-card";
    addCard.innerHTML = '<div class="add-plus">+</div><div class="bm-name" style="font-size:21px;">Додати сайт</div>';
    addCard.addEventListener("click", openModal);
    bookmarksGrid.appendChild(addCard);
    cards.push({ el: addCard, action: openModal });

    for (var i = 0; i < cards.length; i += 4) {
      rows.push(cards.slice(i, i + 4));
    }

    // History row
    var hRow = [];
    if (!historyList.length) {
      var emp = document.createElement("div");
      emp.className = "hist-empty";
      emp.textContent = "Історія поки порожня";
      historyBar.appendChild(emp);
    } else {
      historyList.forEach(function (u) {
        var pill = document.createElement("div");
        pill.className = "hist-pill";
        pill.textContent = shortHost(u);
        pill.addEventListener("click", function () { openUrl(u); });
        historyBar.appendChild(pill);
        hRow.push({ el: pill, action: function () { openUrl(u); } });
      });
      hRow.push({
        el: clearHistoryBtn,
        action: function () {
          historyList = [];
          saveHistory();
          renderAll();
          showToast("Історію очищено");
        }
      });
      rows.push(hRow);
    }

    // Bind mouseenter for all focusable elements
    rows.forEach(function (r, rIdx) {
      r.forEach(function (entry, cIdx) {
        entry.el.onmouseenter = function () {
          fRow = rIdx;
          fCol = cIdx;
          applyFocus();
        };
      });
    });

    focusRows = rows;
    if (fRow >= focusRows.length) fRow = focusRows.length - 1;
    if (fCol >= focusRows[fRow].length) fCol = focusRows[fRow].length - 1;
    applyFocus();
  }

  function applyFocus() {
    focusRows.forEach(function (r, rIdx) {
      r.forEach(function (entry, cIdx) {
        entry.el.classList.toggle("focused", rIdx === fRow && cIdx === fCol);
      });
    });
  }

  // Events
  engineBtn.addEventListener("click", cycleEngine);
  goBtn.addEventListener("click", function () { openUrl(urlInput.value); });
  clearHistoryBtn.addEventListener("click", function () {
    historyList = [];
    saveHistory();
    renderAll();
    showToast("Історію очищено");
  });
  urlInput.addEventListener("keydown", function (e) {
    if ((e.keyCode || e.which) === 13) {
      e.preventDefault();
      urlInput.blur();
      openUrl(urlInput.value);
    }
  });
  bmCancelEl.addEventListener("click", closeModal);
  bmSaveEl.addEventListener("click", saveNewBookmark);
  bmUrlEl.addEventListener("keydown", function (e) {
    if ((e.keyCode || e.which) === 13) {
      e.preventDefault();
      saveNewBookmark();
    }
  });

  document.addEventListener("keydown", function (e) {
    var code = e.keyCode || e.which;

    if (modalOpen) {
      if (code === 461 || code === 27) {
        e.preventDefault();
        closeModal();
      }
      return;
    }

    // If user is typing inside URL input, let left/right/text work normally
    if (document.activeElement === urlInput) {
      if (code === 40) { // Down exits input to bookmarks
        e.preventDefault();
        urlInput.blur();
        fRow = Math.min(focusRows.length - 1, 1);
        fCol = 0;
        applyFocus();
      } else if (code === 461 || code === 27) {
        e.preventDefault();
        urlInput.blur();
      }
      return;
    }

    if (code === 461 || code === 27) {
      e.preventDefault();
      returnToLauncher();
    } else if (code === 37) { // Left
      e.preventDefault();
      fCol = fCol > 0 ? fCol - 1 : focusRows[fRow].length - 1;
      applyFocus();
    } else if (code === 39) { // Right
      e.preventDefault();
      fCol = (fCol + 1) % focusRows[fRow].length;
      applyFocus();
    } else if (code === 38) { // Up
      e.preventDefault();
      fRow = fRow > 0 ? fRow - 1 : focusRows.length - 1;
      fCol = Math.min(fCol, focusRows[fRow].length - 1);
      applyFocus();
    } else if (code === 40) { // Down
      e.preventDefault();
      fRow = (fRow + 1) % focusRows.length;
      fCol = Math.min(fCol, focusRows[fRow].length - 1);
      applyFocus();
    } else if (code === 13) { // OK
      e.preventDefault();
      var item = focusRows[fRow] && focusRows[fRow][fCol];
      if (item && item.action) item.action();
    }
  });

  loadStorage();
  renderAll();
  updateClock();
  setInterval(updateClock, 15000);
})();
