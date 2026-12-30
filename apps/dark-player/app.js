(function () {
  "use strict";

  var API = "http://127.0.0.1:18888";
  var SPEEDS = [1.0, 1.25, 1.5, 2.0, 0.75];
  var FILTERS = [
    { id: "all", label: "Усі" },
    { id: "video", label: "Відео" },
    { id: "audio", label: "Музика" },
    { id: "image", label: "Фото" }
  ];

  var ICONS = {
    up: '<svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg>',
    dir: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    video: '<svg viewBox="0 0 24 24"><polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none"/></svg>',
    audio: '<svg viewBox="0 0 24 24"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
    image: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><polyline points="21 15 16 10 5 20"/></svg>'
  };

  var state = {
    mode: "browser",       // "browser" | "player"
    zone: "files",         // "nav" | "files"
    drives: [],
    activeDrive: null,
    currentPath: "",
    filter: "all",
    rawItems: [],
    visibleItems: [],
    navItems: [],
    navIndex: 0,
    fileIndex: 0,
    pathStack: [],
    playlist: [],
    playIndex: -1,
    currentMedia: null,
    speedIdx: 0,
    subEnabled: true,
    audioTrackIdx: 0,
    usingFallback: false,
    loadStartTs: 0,
    osdTimer: null,
    hudTimer: null,
    toastTimer: null,
    saveTimer: null
  };

  // DOM
  var browserView = document.getElementById("browserView");
  var playerView = document.getElementById("playerView");
  var drivePillsEl = document.getElementById("drivePills");
  var filterSegEl = document.getElementById("filterSeg");
  var fileListEl = document.getElementById("fileList");
  var emptyEl = document.getElementById("emptyState");
  var breadcrumbEl = document.getElementById("breadcrumb");
  var folderTitleEl = document.getElementById("folderTitle");
  var itemCountEl = document.getElementById("itemCount");
  var browserStatusEl = document.getElementById("browserStatus");
  var clockEl = document.getElementById("clock");
  var playerClockEl = document.getElementById("playerClock");
  var toastEl = document.getElementById("toast");

  var videoEl = document.getElementById("videoEl");
  var loaderEl = document.getElementById("loader");
  var centerHudEl = document.getElementById("centerHud");
  var audioStage = document.getElementById("audioStage");
  var audioTitle = document.getElementById("audioTitle");
  var photoStage = document.getElementById("photoStage");
  var photoEl = document.getElementById("photoEl");
  var osdEl = document.getElementById("osd");
  var playerFolder = document.getElementById("playerFolder");
  var playerTitle = document.getElementById("playerTitle");
  var specBadgesEl = document.getElementById("specBadges");
  var seekWrap = document.getElementById("seekWrap");
  var seekHit = document.getElementById("seekHit");
  var seekHover = document.getElementById("seekHover");
  var seekTrack = document.getElementById("seekTrack");
  var seekFill = document.getElementById("seekFill");
  var timeCur = document.getElementById("timeCur");
  var timeRem = document.getElementById("timeRem");
  var btnPlay = document.getElementById("btnPlay");
  var btnSpeed = document.getElementById("btnSpeed");
  var btnSub = document.getElementById("btnSub");
  var btnAudio = document.getElementById("btnAudio");

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () {
      toastEl.classList.remove("show");
    }, 2000);
  }

  function showCenterHud(text) {
    centerHudEl.textContent = text;
    centerHudEl.classList.add("show");
    if (state.hudTimer) clearTimeout(state.hudTimer);
    state.hudTimer = setTimeout(function () {
      centerHudEl.classList.remove("show");
    }, 850);
  }

  function updateClock() {
    var d = new Date();
    var str = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
    clockEl.textContent = str;
    playerClockEl.textContent = str;
  }

  function fmtSize(bytes) {
    if (!bytes) return "";
    if (bytes >= 1073741824) return (bytes / 1073741824).toFixed(2) + " ГБ";
    if (bytes >= 1048576) return (bytes / 1048576).toFixed(0) + " МБ";
    if (bytes >= 1024) return Math.round(bytes / 1024) + " КБ";
    return bytes + " Б";
  }

  function fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) return "0:00";
    sec = Math.floor(sec);
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    var s = sec % 60;
    if (h > 0) return h + ":" + String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
    return m + ":" + String(s).padStart(2, "0");
  }

  function parseSpecs(name, ext, hasSub) {
    var specs = [];
    var u = (name || "").toUpperCase();
    if (u.indexOf("2160P") !== -1 || u.indexOf("4K") !== -1) specs.push("4K");
    else if (u.indexOf("1080P") !== -1) specs.push("HD");
    else if (u.indexOf("720P") !== -1) specs.push("720p");

    if (u.indexOf("HDR") !== -1) specs.push("HDR");
    if (u.indexOf("X265") !== -1 || u.indexOf("HEVC") !== -1) specs.push("HEVC");
    else if (u.indexOf("AV1") !== -1) specs.push("AV1");

    if (u.indexOf("FLAC") !== -1) specs.push("FLAC");
    else if (u.indexOf("ATMOS") !== -1) specs.push("ATMOS");

    if (hasSub) specs.push("CC");
    if (ext && specs.length < 4) specs.push(ext);
    return specs.slice(0, 4);
  }

  function cleanDisplayName(name, isDir) {
    if (isDir) return name;
    return name.replace(/\.[^.]+$/, "").replace(/_/g, " ");
  }

  function getProgressKey(filePath) {
    return "dp_pos:" + filePath;
  }

  function loadProgress(filePath) {
    try {
      var raw = localStorage.getItem(getProgressKey(filePath));
      return raw ? JSON.parse(raw) : null;
    } catch (_) { return null; }
  }

  function saveProgress(filePath, cur, dur) {
    if (!filePath || !isFinite(dur) || dur < 30) return;
    try {
      if (cur / dur > 0.95 || cur < 5) {
        localStorage.removeItem(getProgressKey(filePath));
      } else {
        localStorage.setItem(getProgressKey(filePath), JSON.stringify({ t: Math.floor(cur), d: Math.floor(dur) }));
      }
    } catch (_) {}
  }

  function httpGet(endpoint, cb) {
    var xhr = new XMLHttpRequest();
    xhr.open("GET", API + endpoint, true);
    xhr.timeout = 5000;
    xhr.onload = function () {
      if (xhr.status === 200) {
        try { cb(null, JSON.parse(xhr.responseText)); }
        catch (_) { cb("JSON error"); }
      } else {
        cb("HTTP " + xhr.status);
      }
    };
    xhr.onerror = xhr.ontimeout = function () { cb("Немає зв’язку з локальним сервером"); };
    xhr.send();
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

  // --- Apple TV Top Nav ---
  function renderNav() {
    state.navItems = [];
    drivePillsEl.innerHTML = "";
    filterSegEl.innerHTML = "";

    state.drives.forEach(function (drv) {
      var idx = state.navItems.length;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "nav-pill drive-pill" + (state.activeDrive && state.activeDrive.path === drv.path ? " active" : "");
      btn.textContent = drv.name;
      btn.onmouseenter = function () { state.zone = "nav"; state.navIndex = idx; updateFocus(); };
      btn.onclick = function () { openDrive(drv); };
      drivePillsEl.appendChild(btn);
      state.navItems.push({ el: btn, action: function () { openDrive(drv); } });
    });

    var rIdx = state.navItems.length;
    var rBtn = document.createElement("button");
    rBtn.type = "button";
    rBtn.className = "nav-pill drive-pill";
    rBtn.textContent = "↻";
    rBtn.onmouseenter = function () { state.zone = "nav"; state.navIndex = rIdx; updateFocus(); };
    rBtn.onclick = function () { loadDrives(true); };
    drivePillsEl.appendChild(rBtn);
    state.navItems.push({ el: rBtn, action: function () { loadDrives(true); } });

    FILTERS.forEach(function (f) {
      var idx = state.navItems.length;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "nav-pill" + (state.filter === f.id ? " active" : "");
      btn.textContent = f.label;
      btn.onmouseenter = function () { state.zone = "nav"; state.navIndex = idx; updateFocus(); };
      btn.onclick = function () {
        state.filter = f.id;
        renderNav();
        applyFilter();
        state.zone = "files";
        updateFocus();
      };
      filterSegEl.appendChild(btn);
      state.navItems.push({
        el: btn,
        action: function () {
          state.filter = f.id;
          renderNav();
          applyFilter();
          state.zone = "files";
          updateFocus();
        }
      });
    });

    if (state.navIndex >= state.navItems.length) state.navIndex = 0;
  }

  function applyFilter() {
    var list = [];
    if (state.activeDrive && state.currentPath !== state.activeDrive.path) {
      list.push({ kind: "up", name: "Назад до папки", path: state.currentPath });
    }
    state.rawItems.forEach(function (item) {
      if (item.kind === "dir" || state.filter === "all" || item.kind === state.filter) {
        list.push(item);
      }
    });
    state.visibleItems = list;
    state.fileIndex = Math.min(state.fileIndex, Math.max(0, list.length - 1));
    renderFiles();
    updateFocus();
  }

  function renderFiles() {
    fileListEl.innerHTML = "";
    var realCount = state.visibleItems.filter(function (i) { return i.kind !== "up"; }).length;
    itemCountEl.textContent = realCount + " елементів";

    if (!state.visibleItems.length) {
      emptyEl.classList.remove("hidden");
      return;
    }
    emptyEl.classList.add("hidden");

    var frag = document.createDocumentFragment();
    state.visibleItems.forEach(function (item, idx) {
      var row = document.createElement("div");
      row.className = "row";

      var specs = (item.kind === "video" || item.kind === "audio" || item.kind === "image")
        ? parseSpecs(item.name, item.ext, !!item.sub)
        : [];
      var specsHtml = specs.map(function (s) { return '<span class="spec">' + s + "</span>"; }).join("");

      var subMeta = item.kind === "dir" ? "Папка"
        : item.kind === "up" ? "Повернутися на рівень вище"
        : item.kind === "video" ? "Відео"
        : item.kind === "audio" ? "Аудіо" : "Зображення";

      var progHtml = "";
      if (item.kind === "video" || item.kind === "audio") {
        var p = loadProgress(item.path);
        if (p && p.d > 0) {
          var pct = Math.min(100, Math.round((p.t / p.d) * 100));
          subMeta = "Продовжити з " + fmtTime(p.t) + " · залишилось " + fmtTime(p.d - p.t);
          progHtml = '<div class="row-progress" style="width:' + pct + '%"></div>';
        }
      }

      row.innerHTML =
        '<div class="row-icon">' + (ICONS[item.kind] || ICONS.dir) + "</div>" +
        '<div class="row-main">' +
          '<div class="row-name"></div>' +
          '<div class="row-meta"></div>' +
        "</div>" +
        '<div class="row-specs">' + specsHtml + "</div>" +
        '<div class="row-size">' + fmtSize(item.size) + "</div>" +
        progHtml;

      row.querySelector(".row-name").textContent = cleanDisplayName(item.name, item.kind === "dir" || item.kind === "up");
      row.querySelector(".row-meta").textContent = subMeta;

      row.onmouseenter = function () {
        state.zone = "files";
        state.fileIndex = idx;
        updateFocus();
      };
      row.onclick = function () {
        state.zone = "files";
        state.fileIndex = idx;
        activateFileItem(item);
      };
      frag.appendChild(row);
    });
    fileListEl.appendChild(frag);
  }

  function updateFocus() {
    state.navItems.forEach(function (n, i) {
      n.el.classList.toggle("focused", state.zone === "nav" && i === state.navIndex);
    });
    var rows = fileListEl.children;
    for (var i = 0; i < rows.length; i++) {
      var isF = state.zone === "files" && i === state.fileIndex;
      rows[i].classList.toggle("focused", isF);
      if (isF) {
        var top = rows[i].offsetTop;
        var h = rows[i].offsetHeight;
        var viewTop = fileListEl.scrollTop;
        var viewH = fileListEl.clientHeight;
        if (top < viewTop + 24) {
          fileListEl.scrollTop = Math.max(0, top - 24);
        } else if (top + h > viewTop + viewH - 24) {
          fileListEl.scrollTop = top + h - viewH + 24;
        }
      }
    }
  }

  function openDrive(drv) {
    state.activeDrive = drv;
    state.pathStack = [];
    state.fileIndex = 0;
    renderNav();
    loadDir(drv.path, 0);
  }

  function loadDir(dirPath, restoreIndex) {
    browserStatusEl.textContent = "Відкриваю...";
    httpGet("/api/list?path=" + encodeURIComponent(dirPath), function (err, data) {
      if (err || !data || data.error) {
        browserStatusEl.textContent = "Помилка: " + (err || data.error);
        showToast("Не вдалося відкрити папку");
        return;
      }
      state.currentPath = data.path;
      state.rawItems = data.items || [];
      state.fileIndex = restoreIndex || 0;

      var rel = state.activeDrive ? data.path.replace(state.activeDrive.path, state.activeDrive.name) : data.path;
      var parts = rel.split("/").filter(Boolean);
      breadcrumbEl.textContent = parts.join("  ›  ");
      folderTitleEl.textContent = parts.length > 1 ? parts[parts.length - 1] : (state.activeDrive ? state.activeDrive.name : "Медіатека");
      browserStatusEl.textContent = "Apple TV Mode · USB HW";
      state.zone = state.rawItems.length ? "files" : "nav";
      applyFilter();
    });
  }

  function goUpFolder() {
    if (state.pathStack.length > 0) {
      var prev = state.pathStack.pop();
      loadDir(prev.path, prev.index);
    } else if (state.activeDrive && state.currentPath !== state.activeDrive.path) {
      loadDir(state.activeDrive.path, 0);
    } else {
      returnToLauncher();
    }
  }

  function activateFileItem(item) {
    if (!item) return;
    if (item.kind === "up") { goUpFolder(); return; }
    if (item.kind === "dir") {
      state.pathStack.push({ path: state.currentPath, index: state.fileIndex });
      loadDir(item.path, 0);
      return;
    }
    state.playlist = state.visibleItems.filter(function (x) {
      return item.kind === "image" ? x.kind === "image" : (x.kind === "video" || x.kind === "audio");
    });
    state.playIndex = state.playlist.findIndex(function (x) { return x.path === item.path; });
    openPlayer(item);
  }

  function loadDrives(showNotice) {
    httpGet("/api/drives", function (err, data) {
      if (err) {
        browserStatusEl.textContent = err;
        showToast("Сервер плеєра не відповідає");
        return;
      }
      state.drives = (data && data.drives) || [];
      if (!state.drives.length) {
        state.activeDrive = null;
        state.rawItems = [];
        renderNav();
        applyFilter();
        emptyEl.textContent = "USB-накопичувачі не знайдено";
        emptyEl.classList.remove("hidden");
        return;
      }
      emptyEl.textContent = "Немає медіафайлів у цій папці";
      if (showNotice) showToast("Знайдено дисків: " + state.drives.length);

      var chosen = state.activeDrive && state.drives.find(function (d) { return d.path === state.activeDrive.path; });
      if (!chosen) {
        chosen = state.drives.slice().sort(function (a, b) { return b.count - a.count; })[0];
      }
      openDrive(chosen);
    });
  }

  // --- Apple TV+ Cinema Player ---
  function encodeFileUri(filePath) {
    return "file://" + filePath.split("/").map(function (seg) {
      return encodeURIComponent(seg);
    }).join("/");
  }

  function clearMediaSources() {
    while (videoEl.firstChild) videoEl.removeChild(videoEl.firstChild);
    videoEl.removeAttribute("src");
  }

  function wakeOsd(keepOpen) {
    osdEl.classList.remove("hidden-osd");
    if (state.osdTimer) clearTimeout(state.osdTimer);
    if (!keepOpen && state.currentMedia && state.currentMedia.kind === "video" && !videoEl.paused) {
      state.osdTimer = setTimeout(function () {
        osdEl.classList.add("hidden-osd");
      }, 3200);
    }
  }

  function updateAudioTrackButton() {
    if (videoEl.audioTracks && videoEl.audioTracks.length > 1) {
      btnAudio.classList.remove("hidden");
      var idx = state.audioTrackIdx;
      if (idx < 0 || idx >= videoEl.audioTracks.length) idx = 0;
      var lang = (videoEl.audioTracks[idx].language || "").toUpperCase();
      btnAudio.textContent = "Аудіо " + (idx + 1) + "/" + videoEl.audioTracks.length + (lang ? " (" + lang + ")" : "");
    } else {
      btnAudio.classList.add("hidden");
    }
  }

  function cycleAudioTrack() {
    if (!videoEl.audioTracks || videoEl.audioTracks.length < 2) return;
    var next = (state.audioTrackIdx + 1) % videoEl.audioTracks.length;
    state.audioTrackIdx = next;

    var mediaId = videoEl.mediaId || "";
    if (mediaId) {
      httpGet("/api/select-track?mediaId=" + encodeURIComponent(mediaId) + "&type=audio&index=" + next, function (err, res) {
        if (err || !res || !res.ok) {
          showToast("Помилка зміни озвучки");
        }
      });
    }
    try {
      for (var i = 0; i < videoEl.audioTracks.length; i++) {
        videoEl.audioTracks[i].enabled = (i === next);
      }
    } catch (_) {}

    updateAudioTrackButton();
    showCenterHud(btnAudio.textContent);
    wakeOsd(false);
  }

  function startMediaPlayback(item, useHttpStream) {
    // For .mkv files, always use our zero-copy local Void-patched stream (skips heavy embedded fonts in RAM -> 0.4s start!)
    var isMkv = item.ext === "MKV";
    var useHttp = !!useHttpStream || isMkv;
    state.usingFallback = useHttp;
    state.audioTrackIdx = 0;
    state.loadStartTs = Date.now();
    clearMediaSources();

    var saved = loadProgress(item.path);
    var resumeSec = (saved && saved.t > 5 && saved.d > 30 && saved.t < saved.d - 15) ? saved.t : 0;

    if (!useHttp) {
      var opt = item.kind === "audio"
        ? {
            mediaTransportType: "USB",
            htmlMediaOption: { useUMSMediaInfo: true, useDassControl: true },
            option: { mediaFormat: { type: "audio", sourceAttribute: "MUSIC" }, useSoftwareAudioDecoder: true }
          }
        : {
            mediaTransportType: "USB",
            htmlMediaOption: { useDassControl: true },
            option: resumeSec > 0 ? { transmission: { playTime: { realTime: false, start: Math.floor(resumeSec * 1000) } } } : {}
          };
      var mimePrefix = item.kind === "audio" ? "audio/mp3" : "video/mp4";
      var srcEl = document.createElement("source");
      srcEl.src = encodeFileUri(item.path);
      srcEl.type = mimePrefix + "; mediaOption = " + escape(JSON.stringify(opt));
      videoEl.appendChild(srcEl);
    } else {
      videoEl.src = API + "/api/stream?path=" + encodeURIComponent(item.path);
    }

    if (item.sub) {
      var track = document.createElement("track");
      track.kind = "subtitles";
      track.label = "Субтитри";
      track.default = true;
      track.src = API + "/api/sub?path=" + encodeURIComponent(item.sub);
      videoEl.appendChild(track);
      state.subEnabled = true;
      btnSub.classList.remove("hidden");
    }

    videoEl.playbackRate = 1.0;
    videoEl.load();

    var didResume = false;
    var onMeta = function () {
      videoEl.removeEventListener("loadedmetadata", onMeta);
      if (videoEl.textTracks && videoEl.textTracks.length > 0) {
        videoEl.textTracks[0].mode = state.subEnabled ? "showing" : "hidden";
      }
      if (videoEl.audioTracks) {
        for (var i = 0; i < videoEl.audioTracks.length; i++) {
          if (videoEl.audioTracks[i].enabled) { state.audioTrackIdx = i; break; }
        }
      }
      updateAudioTrackButton();
    };
    var onCanPlay = function () {
      videoEl.removeEventListener("canplay", onCanPlay);
      if (!didResume && useHttp && resumeSec > 0 && isFinite(videoEl.duration) && resumeSec < videoEl.duration - 15) {
        didResume = true;
        videoEl.currentTime = resumeSec;
        showToast("Продовження з " + fmtTime(resumeSec));
      }
    };
    videoEl.addEventListener("loadedmetadata", onMeta);
    videoEl.addEventListener("canplay", onCanPlay);

    var p = videoEl.play();
    if (p && p.catch) p.catch(function () {});
  }

  function openPlayer(item) {
    state.mode = "player";
    state.currentMedia = item;
    browserView.classList.add("hidden");
    playerView.classList.remove("hidden");

    playerFolder.textContent = folderTitleEl.textContent || "";
    playerTitle.textContent = cleanDisplayName(item.name, false);

    var specs = parseSpecs(item.name, item.ext, !!item.sub);
    specBadgesEl.innerHTML = specs.map(function (s) { return '<span class="sbadge">' + s + "</span>"; }).join("");

    state.speedIdx = 0;
    btnSpeed.textContent = "1.0×";

    videoEl.pause();
    clearMediaSources();

    audioStage.classList.add("hidden");
    photoStage.classList.add("hidden");
    videoEl.classList.add("hidden");
    loaderEl.classList.add("hidden");
    btnSub.classList.add("hidden");
    btnAudio.classList.add("hidden");
    seekWrap.classList.remove("hidden");
    seekFill.style.width = "0%";
    timeCur.textContent = "0:00";
    timeRem.textContent = "-0:00";

    if (item.kind === "image") {
      photoStage.classList.remove("hidden");
      seekWrap.classList.add("hidden");
      photoEl.src = API + "/api/stream?path=" + encodeURIComponent(item.path);
      wakeOsd(false);
      return;
    }

    if (item.kind === "audio") {
      audioStage.classList.remove("hidden");
      audioTitle.textContent = cleanDisplayName(item.name, false);
    } else {
      videoEl.classList.remove("hidden");
      loaderEl.classList.remove("hidden");
    }

    startMediaPlayback(item, false);
    btnPlay.textContent = "❚❚";
    wakeOsd(false);

    if (state.saveTimer) clearInterval(state.saveTimer);
    state.saveTimer = setInterval(function () {
      if (state.mode === "player" && state.currentMedia && !videoEl.paused) {
        saveProgress(state.currentMedia.path, videoEl.currentTime, videoEl.duration);
      }
    }, 5000);
  }

  function closePlayer() {
    if (state.saveTimer) { clearInterval(state.saveTimer); state.saveTimer = null; }
    if (state.currentMedia && state.currentMedia.kind !== "image") {
      saveProgress(state.currentMedia.path, videoEl.currentTime, videoEl.duration);
    }
    videoEl.pause();
    clearMediaSources();
    videoEl.load();
    photoEl.removeAttribute("src");

    state.mode = "browser";
    state.currentMedia = null;
    playerView.classList.add("hidden");
    browserView.classList.remove("hidden");
    renderFiles();
    updateFocus();
  }

  function togglePlay() {
    if (!state.currentMedia || state.currentMedia.kind === "image") return;
    if (videoEl.paused) {
      videoEl.play();
      btnPlay.textContent = "❚❚";
      showCenterHud("▶");
      wakeOsd(false);
    } else {
      videoEl.pause();
      btnPlay.textContent = "▶";
      showCenterHud("❚❚");
      saveProgress(state.currentMedia.path, videoEl.currentTime, videoEl.duration);
      wakeOsd(true);
    }
  }

  function seekBy(delta) {
    if (!state.currentMedia || state.currentMedia.kind === "image" || !isFinite(videoEl.duration)) return;
    var next = Math.max(0, Math.min(videoEl.duration - 1, videoEl.currentTime + delta));
    videoEl.currentTime = next;
    showCenterHud((delta > 0 ? "+" : "") + delta + "с");
    wakeOsd(false);
  }

  function cycleSpeed() {
    if (!state.currentMedia || state.currentMedia.kind === "image") return;
    state.speedIdx = (state.speedIdx + 1) % SPEEDS.length;
    var sp = SPEEDS[state.speedIdx];
    videoEl.playbackRate = sp;
    btnSpeed.textContent = sp.toFixed(sp % 1 === 0 ? 1 : 2) + "×";
    showCenterHud(btnSpeed.textContent);
    wakeOsd(false);
  }

  function toggleSubtitles() {
    if (!videoEl.textTracks || !videoEl.textTracks.length) return;
    state.subEnabled = !state.subEnabled;
    videoEl.textTracks[0].mode = state.subEnabled ? "showing" : "hidden";
    showCenterHud(state.subEnabled ? "CC Увімк." : "CC Вимк.");
    wakeOsd(false);
  }

  function playSibling(step) {
    if (!state.playlist.length) return;
    var nextIdx = state.playIndex + step;
    if (nextIdx < 0 || nextIdx >= state.playlist.length) {
      showToast(step > 0 ? "Кінець списку" : "Початок списку");
      return;
    }
    if (state.currentMedia && state.currentMedia.kind !== "image") {
      saveProgress(state.currentMedia.path, videoEl.currentTime, videoEl.duration);
    }
    state.playIndex = nextIdx;
    openPlayer(state.playlist[nextIdx]);
  }

  videoEl.addEventListener("timeupdate", function () {
    if (!isFinite(videoEl.duration) || videoEl.duration <= 0) return;
    var pct = (videoEl.currentTime / videoEl.duration) * 100;
    seekFill.style.width = pct + "%";
    timeCur.textContent = fmtTime(videoEl.currentTime);
    timeRem.textContent = "-" + fmtTime(Math.max(0, videoEl.duration - videoEl.currentTime));
  });

  videoEl.addEventListener("ended", function () {
    if (!state.currentMedia || state.mode !== "player") return;
    // Guard against premature EOS during seek/resume
    if (isFinite(videoEl.duration) && videoEl.duration > 30 && videoEl.currentTime < videoEl.duration - 8) {
      return;
    }
    saveProgress(state.currentMedia.path, videoEl.duration, videoEl.duration);
    if (state.playIndex + 1 < state.playlist.length) playSibling(1);
    else closePlayer();
  });

  videoEl.addEventListener("waiting", function () {
    if (state.mode === "player" && state.currentMedia && state.currentMedia.kind === "video") {
      loaderEl.classList.remove("hidden");
    }
  });

  videoEl.addEventListener("playing", function () {
    loaderEl.classList.add("hidden");
    if (state.loadStartTs) state.loadStartTs = 0;
  });

  videoEl.addEventListener("canplay", function () {
    loaderEl.classList.add("hidden");
  });

  videoEl.addEventListener("error", function () {
    if (state.mode === "player" && state.currentMedia && !state.usingFallback) {
      startMediaPlayback(state.currentMedia, true);
      return;
    }
    loaderEl.classList.add("hidden");
    if (state.mode === "player" && state.currentMedia) {
      showToast("Кодек не підтримується телевізором");
      wakeOsd(true);
    }
  });

  playerView.addEventListener("mousemove", function () {
    if (state.mode === "player") wakeOsd(false);
  });

  // Click anywhere on video / center screen to toggle Play / Pause (Magic Remote friendly)
  playerView.addEventListener("click", function (e) {
    if (state.mode !== "player" || !state.currentMedia) return;
    if (state.currentMedia.kind === "image") return;
    if (e.target && e.target.closest && e.target.closest(".osd-bottom")) return;
    togglePlay();
  });

  var isDraggingSeek = false;
  function getSeekRatio(clientX) {
    var rect = seekHit.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  }

  function applyCursorSeek(clientX, showPreviewOnly) {
    if (!isFinite(videoEl.duration) || videoEl.duration <= 0) return;
    var ratio = getSeekRatio(clientX);
    var targetSec = ratio * videoEl.duration;
    seekHover.textContent = fmtTime(targetSec);
    seekHover.style.left = (ratio * 100) + "%";
    seekHover.classList.remove("hidden");
    if (!showPreviewOnly) {
      videoEl.currentTime = targetSec;
      seekFill.style.width = (ratio * 100) + "%";
      timeCur.textContent = fmtTime(targetSec);
      timeRem.textContent = "-" + fmtTime(Math.max(0, videoEl.duration - targetSec));
      showCenterHud(fmtTime(targetSec));
    }
    wakeOsd(false);
  }

  seekHit.addEventListener("mousemove", function (e) {
    e.stopPropagation();
    applyCursorSeek(e.clientX, !isDraggingSeek);
  });
  seekHit.addEventListener("mouseleave", function () {
    isDraggingSeek = false;
    seekHover.classList.add("hidden");
  });
  seekHit.addEventListener("mousedown", function (e) {
    e.stopPropagation();
    isDraggingSeek = true;
    applyCursorSeek(e.clientX, false);
  });
  document.addEventListener("mouseup", function () {
    isDraggingSeek = false;
  });
  seekHit.addEventListener("click", function (e) {
    e.stopPropagation();
    applyCursorSeek(e.clientX, false);
  });

  document.getElementById("btnPrev").onclick = function () { playSibling(-1); };
  document.getElementById("btnBack10").onclick = function () { seekBy(-10); };
  btnPlay.onclick = togglePlay;
  document.getElementById("btnFwd10").onclick = function () { seekBy(10); };
  document.getElementById("btnNext").onclick = function () { playSibling(1); };
  btnAudio.onclick = cycleAudioTrack;
  btnSub.onclick = toggleSubtitles;
  btnSpeed.onclick = cycleSpeed;
  document.getElementById("btnClose").onclick = closePlayer;

  document.addEventListener("keydown", function (e) {
    var code = e.keyCode || e.which;

    if (state.mode === "player") {
      if (code === 461 || code === 27 || code === 413) { e.preventDefault(); closePlayer(); }
      else if (code === 13 || code === 32 || code === 415 || code === 19) { e.preventDefault(); togglePlay(); }
      else if (code === 37 || code === 412) { e.preventDefault(); state.currentMedia && state.currentMedia.kind === "image" ? playSibling(-1) : seekBy(-10); }
      else if (code === 39 || code === 417) { e.preventDefault(); state.currentMedia && state.currentMedia.kind === "image" ? playSibling(1) : seekBy(10); }
      else if (code === 38) { e.preventDefault(); seekBy(60); }
      else if (code === 40) { e.preventDefault(); seekBy(-60); }
      else if (code === 33) { e.preventDefault(); playSibling(1); }
      else if (code === 34) { e.preventDefault(); playSibling(-1); }
      else if (code === 48) { e.preventDefault(); cycleSpeed(); }
      else if (code === 83 || code === 404) { e.preventDefault(); toggleSubtitles(); }
      else if (code === 65 || code === 405) { e.preventDefault(); cycleAudioTrack(); }
      return;
    }

    // Browser Mode (top tvOS nav bar <-> file list)
    if (code === 461 || code === 27) {
      e.preventDefault();
      goUpFolder();
    } else if (state.zone === "nav") {
      if (code === 37) { e.preventDefault(); state.navIndex = state.navIndex > 0 ? state.navIndex - 1 : state.navItems.length - 1; updateFocus(); }
      else if (code === 39) { e.preventDefault(); state.navIndex = (state.navIndex + 1) % state.navItems.length; updateFocus(); }
      else if (code === 40 && state.visibleItems.length) { e.preventDefault(); state.zone = "files"; updateFocus(); }
      else if (code === 13) { e.preventDefault(); if (state.navItems[state.navIndex]) state.navItems[state.navIndex].action(); }
    } else {
      if (code === 38) {
        e.preventDefault();
        if (state.fileIndex > 0) { state.fileIndex--; updateFocus(); }
        else { state.zone = "nav"; updateFocus(); }
      } else if (code === 40) {
        e.preventDefault();
        if (state.fileIndex < state.visibleItems.length - 1) { state.fileIndex++; updateFocus(); }
      } else if (code === 37) {
        e.preventDefault();
        goUpFolder();
      } else if (code === 13 || code === 39) {
        e.preventDefault();
        activateFileItem(state.visibleItems[state.fileIndex]);
      }
    }
  });

  function handleLaunchFileParam(rawParams) {
    try {
      var p = typeof rawParams === "string" ? JSON.parse(rawParams) : rawParams;
      if (!p || !p.playFile) return false;
      var fp = p.playFile;
      var dir = fp.slice(0, fp.lastIndexOf("/"));
      var name = fp.slice(fp.lastIndexOf("/") + 1);
      var ext = name.indexOf(".") !== -1 ? name.slice(name.lastIndexOf(".") + 1).toUpperCase() : "";
      httpGet("/api/list?path=" + encodeURIComponent(dir), function (err, data) {
        if (!err && data && data.items) {
          state.currentPath = data.path;
          state.rawItems = data.items;
          applyFilter();
          var found = state.rawItems.find(function (x) { return x.path === fp; });
          if (found) { activateFileItem(found); return; }
        }
        openPlayer({ path: fp, name: name, ext: ext, kind: "video", size: 0, sub: null });
      });
      return true;
    } catch (_) { return false; }
  }

  document.addEventListener("webOSRelaunch", function (e) {
    updateClock();
    if (e && e.detail && handleLaunchFileParam(e.detail)) return;
    if (window.PalmSystem && window.PalmSystem.launchParams && handleLaunchFileParam(window.PalmSystem.launchParams)) return;
    if (state.mode === "browser") loadDrives(false);
  });

  updateClock();
  setInterval(updateClock, 15000);
  loadDrives(false);
  if (window.PalmSystem && window.PalmSystem.launchParams) {
    handleLaunchFileParam(window.PalmSystem.launchParams);
  }
})();
