"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const url = require("url");
const net = require("net");
const dgram = require("dgram");
const crypto = require("crypto");
const { execFile, execFileSync } = require("child_process");

const HOST = "127.0.0.1";
const PORT = 18888;
const REMOTE_PORT = 8888;
const POINTER_UDP_PORT = 8889;
const REMOTE_DIR = "/var/lib/webosbrew/remote";
const SSAP_KEY_FILE = "/var/lib/webosbrew/ssap_key.txt";
const USB_ROOT = "/tmp/usb";

const ALLOWED_BUTTONS = new Set([
  "UP", "DOWN", "LEFT", "RIGHT", "ENTER", "BACK", "HOME", "MENU", "EXIT",
  "PLAY", "PAUSE", "STOP", "REWIND", "FASTFORWARD",
  "VOLUMEUP", "VOLUMEDOWN", "MUTE", "CHANNELUP", "CHANNELDOWN",
  "RED", "GREEN", "YELLOW", "BLUE",
  "0", "1", "2", "3", "4", "5", "6", "7", "8", "9"
]);

const ALLOWED_LAUNCH_APPS = new Set([
  "com.deku.darklauncher",
  "com.deku.darklauncher.native",
  "com.deku.darksettings",
  "com.deku.darkplayer",
  "com.deku.darkplayer.native",
  "com.deku.darkbrowser",
  "youtube.leanback.v4",
  "com.webos.app.hdmi1",
  "com.webos.app.hdmi2",
  "com.webos.app.hdmi3",
  "com.webos.app.livetv",
  "com.webos.app.miracast",
  "com.webos.app.discovery",
  "com.palm.app.settings",
  "com.webos.app.self-diagnosis",
  "org.webosbrew.hbchannel",
  "org.webosbrew.homechooser"
]);

const VIDEO_EXT = new Set([".mp4", ".mkv", ".webm", ".mov", ".m4v", ".avi", ".ts", ".m2ts", ".mpg", ".mpeg", ".flv", ".wmv", ".3gp"]);
const AUDIO_EXT = new Set([".mp3", ".flac", ".wav", ".ogg", ".m4a", ".aac", ".opus", ".wma"]);
const IMAGE_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp"]);
const SUB_EXT = new Set([".srt", ".vtt"]);

const SKIP_NAMES = new Set([
  "$RECYCLE.BIN",
  "System Volume Information",
  "LOST.DIR",
  ".Trash-1000",
  ".Spotlight-V100",
  ".fseventsd",
  ".Trashes",
  "Smart TV",
  "lost+found"
]);

const MIME_MAP = {
  ".mp4": "video/mp4",
  ".m4v": "video/mp4",
  ".mkv": "video/x-matroska",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".avi": "video/x-msvideo",
  ".ts": "video/mp2t",
  ".m2ts": "video/mp2t",
  ".mpg": "video/mpeg",
  ".mpeg": "video/mpeg",
  ".flv": "video/x-flv",
  ".wmv": "video/x-ms-wmv",
  ".3gp": "video/3gpp",
  ".mp3": "audio/mpeg",
  ".flac": "audio/flac",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".opus": "audio/opus",
  ".wma": "audio/x-ms-wma",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".bmp": "image/bmp"
};

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const statCache = new Map();
const mkvPatchCache = new Map(); // LRU in-RAM cache (max 64 files, 0 disk usage)

function readEbmlVint(buf, pos, keepMarker) {
  if (pos >= buf.length) return null;
  const first = buf[pos];
  let len = 1;
  let mask = 0x80;
  while (len <= 8 && (first & mask) === 0) {
    mask >>= 1;
    len++;
  }
  if (len > 8 || pos + len > buf.length) return null;
  let val = keepMarker ? first : (first & (mask - 1));
  for (let i = 1; i < len; i++) {
    val = val * 256 + buf[pos + i];
  }
  return { val, len };
}

function encodeEbmlVintSize(value, byteLen) {
  // Encode unsigned integer `value` into an EBML VINT of exact length `byteLen` (1..8)
  const out = Buffer.alloc(byteLen);
  let v = value;
  for (let i = byteLen - 1; i >= 0; i--) {
    out[i] = v & 0xff;
    v = Math.floor(v / 256);
  }
  const marker = 0x80 >> (byteLen - 1);
  if ((out[0] & ~(marker - 1)) !== 0) return null; // overflow
  out[0] |= marker;
  return out;
}

function getMkvVoidPatch(filePath) {
  if (path.extname(filePath).toLowerCase() !== ".mkv") return null;
  if (mkvPatchCache.has(filePath)) return mkvPatchCache.get(filePath);

  let patch = null;
  try {
    const fd = fs.openSync(filePath, "r");
    const buf = Buffer.alloc(65536);
    const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);

    if (bytesRead > 64 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
      let pos = 0;
      const ebmlId = readEbmlVint(buf, pos, true);
      const ebmlSz = readEbmlVint(buf, pos + ebmlId.len, false);
      pos += ebmlId.len + ebmlSz.len + ebmlSz.val;

      const segId = readEbmlVint(buf, pos, true);
      if (segId && segId.val === 0x18538067) {
        const segSz = readEbmlVint(buf, pos + segId.len, false);
        pos += segId.len + segSz.len;

        for (let iter = 0; iter < 24 && pos + 12 < bytesRead; iter++) {
          const eid = readEbmlVint(buf, pos, true);
          if (!eid) break;
          const esz = readEbmlVint(buf, pos + eid.len, false);
          if (!esz) break;

          // Attachments (0x1941A469) > 64 KB -> mask header to Void (0xEC) in RAM!
          if (eid.val === 0x1941a469 && esz.val > 65536) {
            const hdrLen = eid.len + esz.len;
            const vintSz = encodeEbmlVintSize(esz.val, hdrLen - 1);
            if (vintSz) {
              const repl = Buffer.concat([Buffer.from([0xec]), vintSz]);
              patch = { offset: pos, data: repl, skippedBytes: esz.val };
            }
            break;
          }
          // Stop at first Cluster (0x1F43B675)
          if (eid.val === 0x1f43b675) break;
          pos += eid.len + esz.len + esz.val;
        }
      }
    }
  } catch (_) {}

  if (mkvPatchCache.size >= 64) {
    const oldest = mkvPatchCache.keys().next().value;
    mkvPatchCache.delete(oldest);
  }
  mkvPatchCache.set(filePath, patch);
  return patch;
}

function createPatchedStream(filePath, opts, patch) {
  const raw = fs.createReadStream(filePath, opts);
  if (!patch) return raw;
  const { Transform } = require("stream");
  let cursor = opts.start || 0;
  const pStart = patch.offset;
  const pEnd = patch.offset + patch.data.length;

  const xf = new Transform({
    transform(chunk, _enc, cb) {
      const cStart = cursor;
      const cEnd = cursor + chunk.length;
      cursor = cEnd;
      if (cEnd > pStart && cStart < pEnd) {
        const copy = Buffer.from(chunk);
        const oStart = Math.max(cStart, pStart);
        const oEnd = Math.min(cEnd, pEnd);
        for (let p = oStart; p < oEnd; p++) {
          copy[p - cStart] = patch.data[p - pStart];
        }
        cb(null, copy);
      } else {
        cb(null, chunk);
      }
    }
  });
  raw.on("error", (e) => xf.destroy(e));
  xf.on("close", () => { if (!raw.destroyed) raw.destroy(); });
  raw.pipe(xf);
  return xf;
}

function safeResolveUsb(inputPath) {
  if (!inputPath || typeof inputPath !== "string") return null;
  const now = Date.now();
  const cached = statCache.get(inputPath);
  if (cached && now - cached.ts < 10000) return cached.resolved;
  try {
    const resolved = fs.realpathSync(inputPath);
    const rootReal = fs.realpathSync(USB_ROOT);
    if (resolved === rootReal || resolved.startsWith(rootReal + "/")) {
      statCache.set(inputPath, { resolved, ts: now });
      if (statCache.size > 128) statCache.clear();
      return resolved;
    }
  } catch (_) {}
  return null;
}

const GENERIC_LABELS = /^(новый том|новий том|new volume|local disk|локальный диск|локальний диск|no name|noname|untitled|usb disk|removable disk|volume|system reserved|зарезервировано системой)$/i;
const HIDDEN_PARTLABELS = /^(efi system partition|microsoft reserved partition|windows recovery|recovery|bios boot|system reserved)/i;

function decodeUdevEscapes(str) {
  // Decode \xHH byte escapes into UTF-8 while preserving already-UTF-8 characters
  const parts = [];
  let i = 0;
  while (i < str.length) {
    if (str[i] === "\\" && str[i + 1] === "x" && i + 3 < str.length && /^[0-9a-fA-F]{2}$/.test(str.slice(i + 2, i + 4))) {
      const bytes = [];
      while (i < str.length && str[i] === "\\" && str[i + 1] === "x" && i + 3 < str.length && /^[0-9a-fA-F]{2}$/.test(str.slice(i + 2, i + 4))) {
        bytes.push(parseInt(str.slice(i + 2, i + 4), 16));
        i += 4;
      }
      parts.push(Buffer.from(bytes).toString("utf8"));
    } else {
      parts.push(str[i]);
      i++;
    }
  }
  return parts.join("").trim();
}

function getPartitionMetaMap() {
  const byPart = {};

  // 1) Read clean UTF-8 volume labels from /dev/disk/by-label
  try {
    const lblDir = "/dev/disk/by-label";
    if (fs.existsSync(lblDir)) {
      for (const entry of fs.readdirSync(lblDir)) {
        try {
          const target = fs.readlinkSync(path.join(lblDir, entry));
          const partName = path.basename(target);
          if (!byPart[partName]) byPart[partName] = {};
          byPart[partName].label = decodeUdevEscapes(entry);
        } catch (_) {}
      }
    }
  } catch (_) {}

  // 2) Read PARTLABEL and TYPE from blkid (to detect EFI / Recovery / internal system partitions)
  try {
    const out = execFileSync("/sbin/blkid", ["-o", "export"], { encoding: "utf8", timeout: 1500 });
    for (const block of out.split(/\n\s*\n/)) {
      const info = {};
      for (const line of block.split("\n")) {
        const eq = line.indexOf("=");
        if (eq > 0) info[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
      }
      if (!info.DEVNAME) continue;
      const partName = path.basename(info.DEVNAME);
      if (!byPart[partName]) byPart[partName] = {};
      if (info.PARTLABEL) byPart[partName].partLabel = info.PARTLABEL.replace(/\\ /g, " ").trim();
      if (info.TYPE) byPart[partName].fsType = info.TYPE.toLowerCase();
    }
  } catch (_) {}

  return byPart;
}

function getDiskHardwareName(dev) {
  const readSys = (f) => {
    try { return fs.readFileSync(f, "utf8").replace(/\s+/g, " ").trim(); } catch (_) { return ""; }
  };
  const vendor = readSys(`/sys/block/${dev}/device/vendor`);
  const model = readSys(`/sys/block/${dev}/device/model`);
  const bad = /^(generic|usb|mass storage|flash disk|best usb device|unknown|ata|scsi)$/i;
  const v = bad.test(vendor) ? "" : vendor;
  const m = bad.test(model) ? "" : model;
  if (v && m) {
    return m.toLowerCase().startsWith(v.toLowerCase()) ? m : `${v} ${m}`;
  }
  return m || v || "";
}

function getDrives() {
  const drives = [];
  if (!fs.existsSync(USB_ROOT)) return drives;

  let devs = [];
  try { devs = fs.readdirSync(USB_ROOT); } catch (_) { return drives; }

  const metaMap = getPartitionMetaMap();

  for (const dev of devs.sort()) {
    // Only external USB/SCSI block devices (skip any internal mmc/loop/virtual dirs)
    if (!/^sd[a-z]+$/i.test(dev)) continue;

    const devPath = path.join(USB_ROOT, dev);
    let st;
    try { st = fs.statSync(devPath); } catch (_) { continue; }
    if (!st.isDirectory()) continue;

    const hwName = getDiskHardwareName(dev);

    let parts = [];
    try { parts = fs.readdirSync(devPath); } catch (_) { continue; }

    const devDrives = [];
    for (const part of parts.sort()) {
      const partPath = path.join(devPath, part);
      try {
        if (!fs.statSync(partPath).isDirectory()) continue;
        const meta = metaMap[part] || {};

        // Hide EFI / MSR / Recovery / internal system partitions
        if (meta.partLabel && HIDDEN_PARTLABELS.test(meta.partLabel)) continue;
        if (meta.fsType === "swap" || meta.fsType === "squashfs") continue;

        const entries = fs.readdirSync(partPath).filter(n => !n.startsWith(".") && !SKIP_NAMES.has(n));

        // Extra guard: hide vfat boot partitions that contain ONLY an EFI/BOOT folder
        if (meta.fsType === "vfat" && entries.length > 0 && entries.every(n => /^(efi|boot|bootmgr|bootnxt)$/i.test(n))) {
          continue;
        }

        const label = (meta.label || "").trim();
        const isGeneric = !label || GENERIC_LABELS.test(label);
        let displayName = "";
        if (!isGeneric) {
          displayName = label;
        } else if (hwName) {
          displayName = hwName;
        } else if (label) {
          displayName = label;
        } else {
          displayName = `USB ${part.toUpperCase()}`;
        }

        devDrives.push({
          id: `${dev}/${part}`,
          name: displayName,
          model: hwName,
          label,
          path: partPath,
          count: entries.length
        });
      } catch (_) {}
    }

    // If a single physical disk has multiple visible user partitions with identical names, distinguish them
    if (devDrives.length > 1) {
      const seen = new Map();
      for (const d of devDrives) {
        const cnt = (seen.get(d.name) || 0) + 1;
        seen.set(d.name, cnt);
      }
      const idxMap = new Map();
      for (const d of devDrives) {
        if (seen.get(d.name) > 1) {
          const n = (idxMap.get(d.name) || 0) + 1;
          idxMap.set(d.name, n);
          d.name = d.label && d.label !== d.name ? `${d.name} (${d.label})` : `${d.name} (${n})`;
        }
      }
    }

    drives.push(...devDrives);
  }
  return drives;
}

function listDir(dirPath) {
  const safe = safeResolveUsb(dirPath);
  if (!safe) return { error: "Invalid path" };

  let entries;
  try {
    entries = fs.readdirSync(safe, { withFileTypes: true });
  } catch (e) {
    return { error: e.message };
  }

  const subSet = new Set();
  for (const ent of entries) {
    if (!ent.isDirectory()) {
      const ext = path.extname(ent.name).toLowerCase();
      if (SUB_EXT.has(ext)) {
        subSet.add(ent.name.slice(0, -ext.length).toLowerCase());
      }
    }
  }

  const folders = [];
  const files = [];

  for (const ent of entries) {
    const name = ent.name;
    if (name.startsWith(".") || SKIP_NAMES.has(name)) continue;

    const full = path.join(safe, name);
    let st;
    try { st = fs.statSync(full); } catch (_) { continue; }

    if (st.isDirectory()) {
      folders.push({
        name,
        path: full,
        kind: "dir",
        size: 0,
        mtime: st.mtimeMs
      });
    } else {
      const ext = path.extname(name).toLowerCase();
      let kind = null;
      if (VIDEO_EXT.has(ext)) kind = "video";
      else if (AUDIO_EXT.has(ext)) kind = "audio";
      else if (IMAGE_EXT.has(ext)) kind = "image";
      if (!kind) continue;

      let subPath = null;
      if (kind === "video") {
        const base = name.slice(0, -ext.length);
        if (subSet.has(base.toLowerCase())) {
          for (const se of [".vtt", ".srt"]) {
            const candidate = path.join(safe, base + se);
            if (fs.existsSync(candidate)) {
              subPath = candidate;
              break;
            }
          }
        }
      }

      files.push({
        name,
        path: full,
        kind,
        ext: ext.slice(1).toUpperCase(),
        size: st.size,
        mtime: st.mtimeMs,
        sub: subPath
      });
    }
  }

  folders.sort((a, b) => collator.compare(a.name, b.name));
  files.sort((a, b) => collator.compare(a.name, b.name));

  return {
    path: safe,
    parent: path.dirname(safe),
    items: folders.concat(files)
  };
}

function sendJson(res, status, obj) {
  const body = Buffer.from(JSON.stringify(obj), "utf8");
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": body.length,
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function streamFile(req, res, filePath) {
  const safe = safeResolveUsb(filePath);
  if (!safe) {
    res.writeHead(403, { "Access-Control-Allow-Origin": "*" });
    res.end("Forbidden");
    return;
  }

  let st;
  try {
    st = fs.statSync(safe);
    if (!st.isFile()) throw new Error("Not file");
  } catch (_) {
    res.writeHead(404, { "Access-Control-Allow-Origin": "*" });
    res.end("Not found");
    return;
  }

  const ext = path.extname(safe).toLowerCase();
  const mime = MIME_MAP[ext] || "application/octet-stream";
  const total = st.size;
  const range = req.headers.range;
  const patch = getMkvVoidPatch(safe);

  if (req.socket && req.socket.setNoDelay) req.socket.setNoDelay(true);

  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!m) {
      res.writeHead(416, { "Content-Range": `bytes */${total}`, "Access-Control-Allow-Origin": "*" });
      res.end();
      return;
    }
    const start = m[1] ? parseInt(m[1], 10) : 0;
    const end = m[2] ? Math.min(parseInt(m[2], 10), total - 1) : total - 1;
    if (start >= total || start > end) {
      res.writeHead(416, { "Content-Range": `bytes */${total}`, "Access-Control-Allow-Origin": "*" });
      res.end();
      return;
    }

    res.writeHead(206, {
      "Content-Range": `bytes ${start}-${end}/${total}`,
      "Accept-Ranges": "bytes",
      "Content-Length": end - start + 1,
      "Content-Type": mime,
      "Access-Control-Allow-Origin": "*"
    });

    if (req.method === "HEAD") { res.end(); return; }
    const stream = createPatchedStream(safe, { start, end, highWaterMark: 256 * 1024 }, patch);
    const cleanup = () => { if (!stream.destroyed) stream.destroy(); };
    req.on("close", cleanup);
    res.on("close", cleanup);
    stream.on("error", () => { cleanup(); res.destroy(); });
    stream.pipe(res);
  } else {
    res.writeHead(200, {
      "Accept-Ranges": "bytes",
      "Content-Length": total,
      "Content-Type": mime,
      "Access-Control-Allow-Origin": "*"
    });
    if (req.method === "HEAD") { res.end(); return; }
    const stream = createPatchedStream(safe, { highWaterMark: 256 * 1024 }, patch);
    const cleanup = () => { if (!stream.destroyed) stream.destroy(); };
    req.on("close", cleanup);
    res.on("close", cleanup);
    stream.on("error", () => { cleanup(); res.destroy(); });
    stream.pipe(res);
  }
}

function serveSubtitle(res, filePath) {
  const safe = safeResolveUsb(filePath);
  if (!safe) {
    res.writeHead(403, { "Access-Control-Allow-Origin": "*" });
    res.end();
    return;
  }
  try {
    let text = fs.readFileSync(safe, "utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
    if (!text.startsWith("WEBVTT")) {
      text = "WEBVTT\n\n" + text.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
    }
    const buf = Buffer.from(text, "utf8");
    res.writeHead(200, {
      "Content-Type": "text/vtt; charset=utf-8",
      "Content-Length": buf.length,
      "Access-Control-Allow-Origin": "*"
    });
    res.end(buf);
  } catch (_) {
    res.writeHead(404, { "Access-Control-Allow-Origin": "*" });
    res.end();
  }
}

const server = http.createServer((req, res) => {
  const parsed = url.parse(req.url, true);
  const p = parsed.pathname;
  if (p === "/api/settings/panel") return quickSettings(req, res, parsed.query.group, true);
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      "Access-Control-Allow-Headers": "Range"
    });
    res.end();
    return;
  }

  if (p === "/api/health") {
    return sendJson(res, 200, { ok: true });
  }
  if (p === "/api/drives") {
    return sendJson(res, 200, { drives: getDrives() });
  }
  if (p === "/api/list") {
    const data = listDir(parsed.query.path);
    return sendJson(res, data.error ? 400 : 200, data);
  }
  if (p === "/api/stream") {
    return streamFile(req, res, parsed.query.path);
  }
  if (p === "/api/sub") {
    return serveSubtitle(res, parsed.query.path);
  }
  if (p === "/api/select-track") {
    const mediaId = parsed.query.mediaId || "";
    const type = parsed.query.type === "text" ? "text" : "audio";
    const index = parseInt(parsed.query.index, 10);
    if (!mediaId || !/^[A-Za-z0-9_.\-:]+$/.test(mediaId) || isNaN(index) || index < 0 || index > 32) {
      return sendJson(res, 400, { ok: false, error: "Invalid params" });
    }
    const payload = JSON.stringify({ mediaId, type, index });
    execFile("/usr/bin/luna-send", ["-n", "1", "luna://com.webos.media/selectTrack", payload], { timeout: 5000 }, (err, stdout) => {
      if (err) return sendJson(res, 500, { ok: false, error: err.message });
      return sendJson(res, 200, { ok: true, out: (stdout || "").trim() });
    });
    return;
  }
  if (p === "/api/mkv-info") {
    const safe = safeResolveUsb(parsed.query.path);
    if (!safe) return sendJson(res, 400, { hasHeavyAttachments: false });
    const patch = getMkvVoidPatch(safe);
    return sendJson(res, 200, { hasHeavyAttachments: !!patch, skippedBytes: patch ? patch.skippedBytes : 0 });
  }
  if (p === "/api/browse") {
    const target = parsed.query.url || "";
    const engine = parsed.query.engine || "tiny";
    if (!/^https?:\/\/\S+$/i.test(target) || target.length > 2048) {
      return sendJson(res, 400, { ok: false, error: "Invalid URL" });
    }
    const payload = engine === "full"
      ? JSON.stringify({ id: "com.webos.app.browser", params: { target } })
      : JSON.stringify({ id: "com.webos.app.tinybrowser", params: { contentTarget: target } });
    execFile("/usr/bin/luna-send", ["-n", "1", "luna://com.webos.applicationManager/launch", payload], { timeout: 5000 }, (err, stdout) => {
      if (err) return sendJson(res, 500, { ok: false, error: err.message });
      return sendJson(res, 200, { ok: true, out: (stdout || "").trim() });
    });
    return;
  }

  res.writeHead(404, { "Access-Control-Allow-Origin": "*" });
  res.end("Not found");
});

server.listen(PORT, HOST, () => {
  console.log(`DarkPlayer server listening on http://${HOST}:${PORT}`);
});

// ==========================================================
// Official Local SSAP Pointer WebSocket Bridge (127.0.0.1:3000)
// ==========================================================
function connectLocalWs(host, port, wsPath, onOpen, onMsg, onClose) {
  const sock = net.connect(port, host);
  sock.setNoDelay(true);
  const key = crypto.randomBytes(16).toString("base64");
  sock.write(
    `GET ${wsPath} HTTP/1.1\r\nHost: ${host}:${port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`
  );
  let upgraded = false;
  let buf = Buffer.alloc(0);

  function sendFrame(opcode, payloadBuf) {
    if (sock.destroyed) return;
    const mask = crypto.randomBytes(4);
    let hdr;
    if (payloadBuf.length < 126) {
      hdr = Buffer.alloc(6);
      hdr[0] = 0x80 | opcode;
      hdr[1] = 0x80 | payloadBuf.length;
      mask.copy(hdr, 2);
    } else if (payloadBuf.length < 65536) {
      hdr = Buffer.alloc(8);
      hdr[0] = 0x80 | opcode;
      hdr[1] = 0x80 | 126;
      hdr.writeUInt16BE(payloadBuf.length, 2);
      mask.copy(hdr, 4);
    } else {
      hdr = Buffer.alloc(14);
      hdr[0] = 0x80 | opcode;
      hdr[1] = 0x80 | 127;
      hdr.writeBigUInt64BE(BigInt(payloadBuf.length), 2);
      mask.copy(hdr, 10);
    }
    const masked = Buffer.alloc(payloadBuf.length);
    for (let i = 0; i < payloadBuf.length; i++) masked[i] = payloadBuf[i] ^ mask[i % 4];
    sock.write(Buffer.concat([hdr, masked]));
  }

  const ws = {
    send(txt) { sendFrame(0x1, Buffer.from(txt, "utf8")); },
    ping() { sendFrame(0x9, Buffer.alloc(0)); },
    close() { try { sock.destroy(); } catch (_) {} },
    isOpen() { return upgraded && !sock.destroyed; }
  };

  sock.on("data", (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    if (!upgraded) {
      const idx = buf.indexOf("\r\n\r\n");
      if (idx === -1) return;
      const hdrTxt = buf.slice(0, idx).toString("ascii");
      buf = buf.slice(idx + 4);
      if (!hdrTxt.includes("101")) { sock.destroy(); return; }
      upgraded = true;
      onOpen && onOpen(ws);
    }
    while (buf.length >= 2) {
      const op = buf[0] & 0x0f;
      const isMasked = (buf[1] & 0x80) !== 0;
      let len = buf[1] & 0x7f;
      let off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      if (isMasked) off += 4;
      if (buf.length < off + len) return;
      const payload = buf.slice(off, off + len);
      buf = buf.slice(off + len);
      if (op === 0x9) sendFrame(0xA, payload);
      else if (op === 0x8) { sock.destroy(); return; }
      else if (op === 0x1 && onMsg) onMsg(payload.toString("utf8"));
    }
  });
  sock.on("error", () => {});
  sock.on("close", () => onClose && onClose());
  return ws;
}

let ssapWs = null;
let pointerWs = null;
let ssapConnecting = false;

function connectSsapPointer() {
  if (ssapConnecting || (pointerWs && pointerWs.isOpen())) return;
  let clientKey = "";
  try { clientKey = fs.readFileSync(SSAP_KEY_FILE, "utf8").trim(); } catch (_) {}
  if (!clientKey) { console.log("Missing SSAP key file"); return; }

  ssapConnecting = true;
  if (ssapWs) { ssapWs.close(); ssapWs = null; }
  if (pointerWs) { pointerWs.close(); pointerWs = null; }

  ssapWs = connectLocalWs(
    "127.0.0.1",
    3000,
    "/",
    (ws) => {
      ws.send(JSON.stringify({
        type: "register",
        id: "reg_1",
        payload: {
          forcePairing: false,
          pairingType: "PROMPT",
          "client-key": clientKey,
          manifest: {
            manifestVersion: 1,
            permissions: ["CONTROL_INPUT_TV", "CONTROL_MOUSE_AND_KEYBOARD", "CONTROL_POWER", "CONTROL_AUDIO", "LAUNCH"]
          }
        }
      }));
    },
    (txt) => {
      try {
        const m = JSON.parse(txt);
        if (m.type === "registered" && ssapWs && ssapWs.isOpen()) {
          ssapWs.send(JSON.stringify({
            type: "request",
            id: "ptr_1",
            uri: "ssap://com.webos.service.networkinput/getPointerInputSocket"
          }));
        } else if (m.id === "ptr_1" && m.payload && m.payload.socketPath) {
          const u = new URL(m.payload.socketPath);
          pointerWs = connectLocalWs(
            "127.0.0.1",
            Number(u.port) || 3000,
            u.pathname,
            () => {
              ssapConnecting = false;
              console.log("SSAP Pointer WebSocket READY!");
            },
            null,
            () => {
              pointerWs = null;
              ssapConnecting = false;
              setTimeout(connectSsapPointer, 2000);
            }
          );
        }
      } catch (_) {}
    },
    () => {
      ssapWs = null;
      ssapConnecting = false;
      if (!pointerWs || !pointerWs.isOpen()) {
        setTimeout(connectSsapPointer, 2500);
      }
    }
  );
}

setInterval(() => {
  if (ssapWs && ssapWs.isOpen()) ssapWs.ping();
  if (pointerWs && pointerWs.isOpen()) pointerWs.ping();
  else connectSsapPointer();
}, 20000);

connectSsapPointer();

function sendPointerRaw(msg, cb) {
  if (pointerWs && pointerWs.isOpen()) {
    try {
      pointerWs.send(msg);
      return cb && cb(null);
    } catch (e) {
      pointerWs = null;
      connectSsapPointer();
      return cb && cb(e);
    }
  }
  connectSsapPointer();
  cb && cb(new Error("Pointer WS reconnecting"));
}

function callLuna(uri, obj, cb) {
  execFile("/usr/bin/luna-send", ["-n", "1", uri, JSON.stringify(obj || {})], { timeout: 4000 }, (err, stdout) => {
    if (err) return cb(err, null);
    try { cb(null, JSON.parse((stdout || "").trim())); }
    catch (_) { cb(null, { raw: (stdout || "").trim() }); }
  });
}

function readJsonBody(req, cb) {
  let body = "";
  req.on("data", (chunk) => {
    body += chunk;
    if (body.length > 16384) req.destroy();
  });
  req.on("end", () => {
    try { cb(null, body ? JSON.parse(body) : {}); }
    catch (e) { cb(e, null); }
  });
}

// Phone quick settings. Keep the RPC methods and parameter names server-side.
const settingsService = "luna://com.webos.settingsservice/";
const audioService = "luna://com.webos.service.apiadapter/audio/";
const sleepChoices = ["off", "10", "20", "30", "60", "90", "120", "180", "240"];
const soundChoices = ["tv_speaker", "bt_soundbar", "external_arc"];
let rebootChallenge;

function quickLuna(uri, payload, partialField) {
  return new Promise((resolve, reject) => {
    callLuna(uri, payload, (err, reply) => {
      // Bulk reads return partial data with returnValue:false for unsupported inputs.
      const partial = partialField && reply?.[partialField] && Array.isArray(reply.errorKey);
      if (err || !reply || (reply.returnValue !== true && !partial)) return reject(new Error("luna"));
      resolve(reply);
    });
  });
}

async function pictureChoices() {
  const result = await quickLuna(settingsService + "getSystemSettingValues", {
    category: "picture", key: "pictureMode"
  });
  return result.values.arrayExt.filter(o => o.visible && o.active).map(o => o.value);
}

async function readQuickSettings() {
  const [picture, modes, sound, time] = await Promise.all([
    quickLuna(settingsService + "getSystemSettings", { category: "picture", keys: ["backlight", "pictureMode"] }),
    pictureChoices(), quickLuna(audioService + "getSoundOutput", {}),
    quickLuna(settingsService + "getSystemSettings", { category: "time", keys: ["sleepTimer"] })
  ]);
  return {
    ok: true, backlight: picture.settings.backlight, pictureMode: picture.settings.pictureMode,
    dynamicRange: picture.dimension?.dynamicRange, modes,
    soundOutput: sound.soundOutput, soundChoices, sleepTimer: time.settings.sleepTimer, sleepChoices,
    groups: Object.entries(panelGroups).map(([id, group]) => ({ id, label: group.label }))
  };
}

async function writeQuickSetting(body, peer) {
  const { key, value } = body || {};
  const invalid = () => { throw new Error("invalid"); };
  switch (key) {
    case "pictureMode":
      if (typeof value !== "string" || !(await pictureChoices()).includes(value)) invalid();
      break;
    case "backlight":
      if (!Number.isInteger(value) || value < 0 || value > 100) invalid();
      break;
    case "sleepTimer":
      if (!sleepChoices.includes(value)) invalid();
      break;
    case "soundOutput":
      if (!soundChoices.includes(value)) invalid();
      await quickLuna(audioService + "changeSoundOutput", { output: value });
      return;
    case "clean":
      if (value !== "removeAllRecents") invalid();
      await quickLuna("luna://com.webos.service.recent/removeAllRecents", {});
      return;
    case "requestCode": {
      // The remote lives on the LAN. Require physical access to the screen to reboot.
      const now = Date.now();
      if (rebootChallenge && now < rebootChallenge.sent + 10000) throw new Error("wait");
      const code = String(crypto.randomInt(1000, 10000));
      rebootChallenge = { peer, sent: now, code };
      await quickLuna("luna://com.webos.notification/createToast", {
        message: "LG Remote · Код перезапуску ТВ — " + code
      });
      return;
    }
    case "reboot": {
      const token = rebootChallenge;
      if (!token || peer !== token.peer || Date.now() > token.sent + 60000) throw new Error("code");
      rebootChallenge = null;
      if (value !== token.code) throw new Error("code");
      await quickLuna("luna://com.webos.service.devicereset/requestReboot", { reason: "broadcastSystemChanged" });
      return;
    }
    default: invalid();
  }
  await quickLuna(settingsService + "setSystemSettings", {
    category: key === "sleepTimer" ? "time" : "picture", settings: { [key]: value }
  });
}

// Both clients render this allowlist. The TV supplies current values, ranges and
// active options, which can change after switching inputs or picture modes.
const panelGroups = {
  picture: { label: "Зображення", categories: {
    picture: {
      pictureMode: "Режим зображення", backlight: "Підсвітка", contrast: "Контрастність",
      brightness: "Яскравість", sharpness: "Чіткість", color: "Насиченість", tint: "Відтінок",
      energySaving: "Енергозбереження", eyeComfortMode: "Зменшення синього світла",
      motionEyeCare: "Комфорт для очей під час руху", colorTemperature: "Температура кольору",
      whiteBalanceColorTemperature: "Баланс білого", gamma: "Гама", colorGamut: "Колірне охоплення",
      dynamicContrast: "Динамічна контрастність", dynamicColor: "Динамічний колір",
      superResolution: "Суперроздільність", noiseReduction: "Зменшення шуму",
      mpegNoiseReduction: "Зменшення шуму MPEG", smoothGradation: "Плавні переходи кольорів",
      realCinema: "Режим Real Cinema", filmMakerMode: "Автоматичний Filmmaker Mode", aspectRatio: "Формат екрана"
    }
  } },
  sound: { label: "Звук", categories: {
    sound: {
      soundOutput: "Вихід звуку", soundMode: "Режим звуку", audioBalance: "Баланс лівого й правого каналів",
      autoVolume: "Вирівнювання гучності", clearVoice: "Чіткість голосу", virtualSurround: "Об’ємний звук",
      avSyncBypassInput: "Звук без затримки", avSyncSpeaker: "Затримка динаміків ТВ",
      soundOutputDigital: "Цифровий аудіовихід", tvSetupConfiguration: "Розташування телевізора",
      tvPowerSound: "Звук увімкнення ТВ"
    }
  } },
  system: { label: "Система", categories: {
    time: {
      sleepTimer: "Таймер сну", automaticStandBy: "Вимкнення за бездіяльності",
      autoOff15Min: "Вимкнення без сигналу за 15 хв", autoOff2HourOnTimer: "Автовимкнення після запуску за таймером"
    },
    option: {
      screenSaverTimer: "Затримка заставки", standByLight: "Індикатор у режимі очікування",
      pointerSize: "Розмір курсора", pointerSpeed: "Швидкість курсора LG",
      menuTransparency: "Прозорість меню LG", helpOnSettings: "Підказки в меню LG"
    }
  } },
  access: { label: "Доступність", categories: {
    option: {
      highContrast: "Висока контрастність меню", focusEmphasis: "Виділення фокуса",
      focusedItemEnlarged: "Збільшення вибраного елемента", audioGuidance: "Озвучування меню",
      audioGuidanceVolume: "Гучність озвучування", audioGuidanceSpeed: "Швидкість озвучування",
      audioGuidancePitch: "Висота голосу"
    },
    sound: { audioDescription: "Аудіоопис", audioDescriptionVolume: "Гучність аудіоопису" }
  } }
};

const choiceLabels = {
  on: "Увімкнено", off: "Вимкнено", auto: "Автоматично", min: "Мінімальне", med: "Середнє", max: "Максимальне",
  veryLow: "Дуже низький", low: "Низький", medium: "Середній", high: "Високий", veryHigh: "Дуже високий",
  small: "Малий", large: "Великий", slow: "Повільно", verySlow: "Дуже повільно", fast: "Швидко", veryFast: "Дуже швидко",
  normal: "Стандарт", standard: "Стандарт", vivid: "Яскравий", eco: "Еко", cinema: "Кіно", sports: "Спорт",
  game: "Ігри", filmMaker: "Filmmaker", expert1: "Експерт 1", expert2: "Експерт 2", personalized: "Персональний",
  movie: "Кіно", news: "Новини", music: "Музика", aiSoundPlus: "AI Sound Pro",
  cool: "Холодний", warm1: "Теплий 1", warm2: "Теплий 2", warm3: "Теплий 3", native: "Власне", user: "Власні параметри",
  level1: "Рівень 1", level2: "Рівень 2", level3: "Рівень 3", stand: "На підставці", wall_mount: "На стіні",
  tv_speaker: "Динаміки ТВ", external_arc: "HDMI ARC", bt_soundbar: "Bluetooth", external_optical: "Оптичний вихід",
  passThrough: "Наскрізний", pcm: "PCM", "16x9": "16:9", "4x3": "4:3", "14x9": "14:9", original: "Оригінальний",
  full_wide: "На весь екран", zoom: "Масштаб", cinema_zoom: "Масштаб кіно", cinemaBright: "Кіно вдома"
};

function choiceLabel(key, value) {
  if (key === "automaticStandBy") return value === "0" ? "Вимкнено" : value + " год";
  if (key === "sleepTimer" || key === "screenSaverTimer") return value === "off" ? "Вимкнено" : value + " хв";
  if (key === "gamma") return ({ low: "1.9", medium: "2.2", high1: "2.4", high2: "BT.1886" })[value] || value;
  if (key === "pointerSpeed" && value === "normal") return "Звичайна";
  if (key === "audioGuidanceSpeed" && value === "medium") return "Звичайна";
  const name = key === "pictureMode" ? value.replace(/^(dolbyHdr|hdr)([A-Z])/, (_, p, c) => c.toLowerCase()) : value;
  return choiceLabels[name] || value;
}

function panelItem(desc, label, raw) {
  if (!desc?.ui?.visible || !desc.ui.active) return null;
  const key = desc.key;
  if (desc.vtype === "Range") {
    const { min, max, interval: step } = desc.values.range;
    const value = typeof raw === "string" && /^-?\d+$/.test(raw) ? Number(raw) : raw;
    if (![min, max, step, value].every(Number.isSafeInteger) || step <= 0 || min >= max || value < min || value > max) return null;
    return { key, label, value, type: "range", min, max, step };
  }
  if (desc.vtype !== "ArrayExt" || typeof raw !== "string") return null;
  const options = desc.values.arrayExt.filter(({ visible, active, value }) =>
    visible && active && typeof value === "string" &&
    (key !== "soundOutput" || soundChoices.includes(value) || value === "external_optical") &&
    (key !== "sleepTimer" || sleepChoices.includes(value))
  ).map(({ value }) => ({ value, label: choiceLabel(key, value) }));
  if (options.length < 2 || !options.some(option => option.value === raw)) return null;
  return { key, label, value: raw, type: "select", options };
}

async function panelCategory(category, labels) {
  const keys = Object.keys(labels);
  const guardColors = keys.includes("highContrast") || keys.includes("focusEmphasis");
  const [state, schema] = await Promise.all([
    quickLuna(settingsService + "getSystemSettings", { category, keys: guardColors ? keys.concat("adjustments") : keys }, "settings"),
    quickLuna(settingsService + "getSystemSettingDesc", { category, keys }, "results")
  ]);
  const values = state.settings;
  const items = [];
  for (const key of keys) {
    // LG treats colour filters and highlights as mutually exclusive. Never
    // silently reset existing accessibility filters from the lightweight UI.
    if ((key === "highContrast" || key === "focusEmphasis") &&
        (values.adjustments?.blackAndWhite !== "off" || values.adjustments.colorInversion !== "off")) continue;
    const item = panelItem(schema.results.find(d => d.key === key), labels[key], values[key]);
    if (item) items.push(item);
  }
  return { items, values };
}

async function readPanel(group) {
  const { categories, label } = panelGroups[group];
  const sections = await Promise.allSettled(Object.entries(categories).map(([category, labels]) => panelCategory(category, labels)));
  const items = sections.flatMap(s => s.status === "fulfilled" ? s.value.items : []);
  if (!items.length) throw new Error(sections.some(s => s.status === "rejected") ? "luna" : "unavailable");
  return { ok: true, group, label, items };
}

async function writePanel(group, body) {
  const { key, value } = body || {};
  const section = Object.entries(panelGroups[group].categories).find(([, labels]) =>
    typeof key === "string" && Object.hasOwn(labels, key));
  if (!section) throw new Error("invalid");
  const [category, labels] = section;
  const { items: [item], values } = await panelCategory(category, { [key]: labels[key] });
  if (!item) throw new Error("unavailable");
  const valid = item.type === "range"
    ? Number.isSafeInteger(value) && value >= item.min && value <= item.max && (value - item.min) % item.step === 0
    : item.options.some(o => o.value === value);
  if (!valid) throw new Error("invalid");
  if (key === "soundOutput") return quickLuna(audioService + "changeSoundOutput", { output: value });
  const settings = { [key]: typeof values[key] === "string" ? String(value) : value };
  if (key === "screenSaverTimer") settings.checkChangedScreenSaverTimerByUser = "user";
  await quickLuna(settingsService + "setSystemSettings", { category, settings });
}

function quickSettings(req, res, group = null, local = false) {
  const reply = (status, data) => {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(JSON.stringify(data));
  };
  const host = req.socket.localAddress + ":" + (local ? PORT : REMOTE_PORT);
  const origin = req.headers.origin;
  if (req.headers.host !== host) return reply(403, { ok: false });
  if (local) {
    if (req.socket.remoteAddress !== "127.0.0.1" ||
        (origin && !["null", "file://", "file://com.deku.darksettings", "app://com.deku.darksettings"].includes(origin)))
      return reply(403, { ok: false });
    res.setHeader("Access-Control-Allow-Origin", origin || "null");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Requested-With");
    if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }
  } else if (origin && origin !== "http://" + host) return reply(403, { ok: false });
  if ((local || group !== null) && (typeof group !== "string" || !Object.hasOwn(panelGroups, group)))
    return reply(400, { ok: false, error: "invalid" });
  const failed = err => reply(err.message === "luna" ? 502 : 400, {
    ok: false, error: ["invalid", "unavailable", "code", "wait"].includes(err.message) ? err.message : "luna"
  });
  if (req.method === "GET") return (group ? readPanel(group) : readQuickSettings()).then(data => reply(200, data), failed);
  if (req.method !== "POST") return reply(405, { ok: false });
  if (!origin || !/^application\/json(?:;\s*charset=utf-8)?$/i.test(req.headers["content-type"] || ""))
    return reply(403, { ok: false });
  readJsonBody(req, (err, body) => {
    if (err) return reply(400, { ok: false });
    (group ? writePanel(group, body) : writeQuickSetting(body, req.socket.remoteAddress))
      .then(() => reply(200, { ok: true }), failed);
  });
}

const STATIC_MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml"
};

// A running SDL player receives the next USB file on loopback. Do not open a
// second player on an ambiguous timeout, the first one may already be playing.
function playUsbFile(file, res) {
  const manager = "luna://com.webos.applicationManager/";
  const native = "com.deku.darkplayer.native";
  const legacy = "com.deku.darkplayer";
  const finish = (ok, r) => sendJson(res, ok ? 200 : 502, {ok, r});
  function start(id) {
    callLuna(manager + "launch", {id, params:{playFile:file}}, (err, r) => {
      if (!err && r && r.returnValue === false && id === native) return start(legacy);
      finish(!!(!err && r && r.returnValue), r);
    });
  }
  callLuna(manager + "getForegroundAppInfo", {}, (err, fg) => {
    if (err || !fg || !fg.returnValue) return finish(false, fg);
    if (fg.appId === legacy) return start(legacy);
    if (fg.appId !== native) return start(native);
    const sock = dgram.createSocket("udp4");
    let done = false;
    const timer = setTimeout(() => end(false), 5000);
    function end(ok) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      sock.close();
      finish(ok, {returnValue:ok});
    }
    sock.on("error", () => end(false));
    sock.once("message", data => end(data.toString() === "1"));
    sock.connect(18891, "127.0.0.1", () => sock.send(Buffer.from(file)));
  });
}

const remoteServer = http.createServer((req, res) => {
  const parsed = url.parse(req.url, true);
  const p = parsed.pathname;
  if (p === "/r/settings") return quickSettings(req, res);
  if (p === "/r/settings/panel") return quickSettings(req, res, parsed.query.group ?? "");
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    });
    res.end();
    return;
  }

  if (p === "/r/status" && req.method === "GET") {
    callLuna("luna://com.webos.audio/getVolume", {}, (_e1, vol) => {
      callLuna("luna://com.webos.applicationManager/getForegroundAppInfo", {}, (_e2, fg) => {
        callLuna("luna://com.webos.service.tvpower/power/getPowerState", {}, (_e3, pw) => {
          sendJson(res, 200, {
            ok: true,
            volume: vol && typeof vol.volume === "number" ? vol.volume : 0,
            muted: !!(vol && vol.muteStatus),
            appId: (fg && fg.appId) || "",
            powerState: (pw && pw.state) || "Active"
          });
        });
      });
    });
    return;
  }

  if (p === "/r/drives" && req.method === "GET") {
    return sendJson(res, 200, { drives: getDrives() });
  }

  if (p === "/r/list" && req.method === "GET") {
    const data = listDir(parsed.query.path);
    return sendJson(res, data.error ? 400 : 200, data);
  }

  if (p === "/r/button" && req.method === "POST") {
    return readJsonBody(req, (err, body) => {
      const name = String((body && body.name) || "").toUpperCase();
      if (err || !ALLOWED_BUTTONS.has(name)) return sendJson(res, 400, { ok: false, error: "Invalid button" });
      sendPointerRaw(`type:button\nname:${name}\n\n`, (se) => {
        sendJson(res, se ? 500 : 200, { ok: !se });
      });
    });
  }

  if (p === "/r/pointer" && req.method === "POST") {
    return readJsonBody(req, (err, body) => {
      if (err || !body) return sendJson(res, 400, { ok: false });
      let msg = "";
      if (body.action === "move") {
        const dx = Math.max(-120, Math.min(120, Math.round(Number(body.dx) || 0)));
        const dy = Math.max(-120, Math.min(120, Math.round(Number(body.dy) || 0)));
        msg = `type:move\ndx:${dx}\ndy:${dy}\ndown:0\n\n`;
      } else if (body.action === "click") {
        msg = "type:click\n\n";
      } else if (body.action === "scroll") {
        const dy = Math.max(-20, Math.min(20, Math.round(Number(body.dy) || 0)));
        msg = `type:scroll\ndx:0\ndy:${dy}\n\n`;
      } else {
        return sendJson(res, 400, { ok: false });
      }
      sendPointerRaw(msg, (se) => sendJson(res, se ? 500 : 200, { ok: !se }));
    });
  }

  if (p === "/r/volume" && req.method === "POST") {
    return readJsonBody(req, (err, body) => {
      if (err || !body) return sendJson(res, 400, { ok: false });
      if (typeof body.mute === "boolean") {
        return callLuna("luna://com.webos.audio/setMute", { mute: body.mute }, (e, r) => sendJson(res, e ? 500 : 200, { ok: !e, r }));
      }
      if (typeof body.volume === "number") {
        const v = Math.max(0, Math.min(100, Math.round(body.volume)));
        return callLuna("luna://com.webos.audio/setVolume", { volume: v }, (e, r) => sendJson(res, e ? 500 : 200, { ok: !e, volume: v, r }));
      }
      if (body.step === "up") return callLuna("luna://com.webos.audio/volumeUp", {}, (e, r) => sendJson(res, e ? 500 : 200, { ok: !e, r }));
      if (body.step === "down") return callLuna("luna://com.webos.audio/volumeDown", {}, (e, r) => sendJson(res, e ? 500 : 200, { ok: !e, r }));
      sendJson(res, 400, { ok: false });
    });
  }

  if (p === "/r/launch" && req.method === "POST") {
    return readJsonBody(req, (err, body) => {
      const id = String((body && body.id) || "");
      if (err || !ALLOWED_LAUNCH_APPS.has(id)) return sendJson(res, 400, { ok: false, error: "Invalid app" });
      callLuna("luna://com.webos.applicationManager/launch", { id }, (e, r) => sendJson(res, e ? 500 : 200, { ok: !e, r }));
    });
  }

  if (p === "/r/playfile" && req.method === "POST") {
    return readJsonBody(req, (err, body) => {
      const safe = safeResolveUsb(body && body.path);
      const ext = safe && path.extname(safe).toLowerCase();
      if (err || !safe || ![VIDEO_EXT,AUDIO_EXT,IMAGE_EXT].some(s => s.has(ext)))
        return sendJson(res, 400, { ok: false, error: "Invalid USB file" });
      fs.stat(safe, (error, stat) => {
        if (error || !stat.isFile()) return sendJson(res, 404, {ok:false, error:"USB file unavailable"});
        playUsbFile(safe, res);
      });
    });
  }

  if (p === "/r/text" && req.method === "POST") {
    return readJsonBody(req, (err, body) => {
      if (err || !body) return sendJson(res, 400, { ok: false });
      if (body.backspace) {
        return callLuna("luna://com.webos.service.ime/deleteCharacters", { count: 1 }, (e, r) => sendJson(res, e ? 500 : 200, { ok: !e, r }));
      }
      const txt = String(body.text || "");
      callLuna("luna://com.webos.service.ime/insertText", { text: txt, replace: 0 }, (e) => {
        if (e) return sendJson(res, 500, { ok: false });
        if (body.enter) {
          return callLuna("luna://com.webos.service.ime/sendEnterKey", {}, (e2) => sendJson(res, e2 ? 500 : 200, { ok: !e2 }));
        }
        sendJson(res, 200, { ok: true });
      });
    });
  }

  if (p === "/r/url" && req.method === "POST") {
    return readJsonBody(req, (err, body) => {
      const target = String((body && body.url) || "").trim();
      if (err || !/^https?:\/\/\S+$/i.test(target) || target.length > 2048) {
        return sendJson(res, 400, { ok: false, error: "Invalid URL" });
      }
      callLuna("luna://com.webos.applicationManager/launch", {
        id: "com.webos.app.browser",
        params: { target }
      }, (e, r) => sendJson(res, e ? 500 : 200, { ok: !e, r }));
    });
  }

  if (p === "/r/power" && req.method === "POST") {
    return readJsonBody(req, (err, body) => {
      const act = body && body.action;
      if (act === "screenOff") {
        return callLuna("luna://com.webos.service.tvpower/power/turnOffScreen", { standbyMode: "active" }, (e, r) => sendJson(res, e ? 500 : 200, { ok: !e, r }));
      }
      if (act === "screenOn") {
        return callLuna("luna://com.webos.service.tvpower/power/turnOnScreen", { standbyMode: "active" }, (e, r) => sendJson(res, e ? 500 : 200, { ok: !e, r }));
      }
      if (act === "powerOff") {
        return callLuna("luna://com.webos.service.tvpower/power/powerOff", { reason: "remoteKey" }, (e, r) => sendJson(res, e ? 500 : 200, { ok: !e, r }));
      }
      sendJson(res, 400, { ok: false });
    });
  }

  if (p === "/r/ui-version" && req.method === "GET") {
    let ver = 0;
    for (const f of ["index.html", "style.css", "app.js"]) {
      try { ver += Math.floor(fs.statSync(path.join(REMOTE_DIR, f)).mtimeMs); } catch (_) {}
    }
    return sendJson(res, 200, { ok: true, uiVersion: String(ver) });
  }

  if (p === "/r/apk-version" && req.method === "GET") {
    const vFile = path.join(REMOTE_DIR, "apk-version.json");
    fs.readFile(vFile, "utf8", (err, txt) => {
      if (err) return sendJson(res, 200, { versionCode: 1, versionName: "1.0.0" });
      try { sendJson(res, 200, JSON.parse(txt)); }
      catch (_) { sendJson(res, 200, { versionCode: 1, versionName: "1.0.0" }); }
    });
    return;
  }

  if (p === "/download/lg-dark-remote.apk" && req.method === "GET") {
    const apkPath = path.join(REMOTE_DIR, "lg-dark-remote.apk");
    fs.stat(apkPath, (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404); res.end("APK not found"); return; }
      res.writeHead(200, {
        "Content-Type": "application/vnd.android.package-archive",
        "Content-Disposition": 'attachment; filename="LG-Dark-Remote.apk"',
        "Content-Length": st.size,
        "Cache-Control": "no-store"
      });
      fs.createReadStream(apkPath).pipe(res);
    });
    return;
  }

  // Static PWA files from REMOTE_DIR
  const rel = p === "/" ? "index.html" : p.replace(/^\/+/, "");
  if (rel.includes("..") || rel.includes("\\")) {
    res.writeHead(403); res.end(); return;
  }
  const full = path.join(REMOTE_DIR, rel);
  fs.readFile(full, (err, data) => {
    if (err) {
      res.writeHead(404); res.end("Not found"); return;
    }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, {
      "Content-Type": STATIC_MIME[ext] || "application/octet-stream",
      "Content-Length": data.length,
      "Cache-Control": [".html", ".css", ".js"].includes(ext) ? "no-cache" : "public, max-age=3600"
    });
    res.end(data);
  });
});

remoteServer.listen(REMOTE_PORT, "0.0.0.0", () => {
  console.log(`LG Phone Remote PWA listening on http://0.0.0.0:${REMOTE_PORT}`);
});

// Ultra-low-latency 60Hz UDP Air-Mouse listener (port 8889) -> /tmp/netinput.pointer.sock
const udpPointer = dgram.createSocket("udp4");
udpPointer.on("message", (msg) => {
  const parts = msg.toString("ascii").trim().split(" ");
  if (parts[0] === "M" && parts.length === 3) {
    const dx = Math.max(-120, Math.min(120, Math.round(Number(parts[1]) || 0)));
    const dy = Math.max(-120, Math.min(120, Math.round(Number(parts[2]) || 0)));
    if (dx !== 0 || dy !== 0) {
      sendPointerRaw(`type:move\ndx:${dx}\ndy:${dy}\ndown:0\n\n`);
    }
  } else if (parts[0] === "C") {
    sendPointerRaw("type:click\n\n");
  } else if (parts[0] === "S" && parts.length === 2) {
    const dy = Math.max(-20, Math.min(20, Math.round(Number(parts[1]) || 0)));
    if (dy !== 0) sendPointerRaw(`type:scroll\ndx:0\ndy:${dy}\n\n`);
  }
});
udpPointer.bind(POINTER_UDP_PORT, "0.0.0.0", () => {
  console.log(`LG Air-Mouse UDP listener ready on 0.0.0.0:${POINTER_UDP_PORT}`);
});
