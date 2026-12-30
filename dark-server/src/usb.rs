use super::*;
use std::os::unix::fs::FileExt;
const ROOT: &str = "/tmp/usb";
pub fn safe(path: &str) -> Result<PathBuf> {
    let p = fs::canonicalize(path).map_err(|_| "invalid")?;
    if !p.starts_with(ROOT) {
        return Err("invalid");
    }
    Ok(p)
}
fn ext(p: &Path) -> String {
    format!(
        ".{}",
        p.extension()
            .unwrap_or_default()
            .to_string_lossy()
            .to_ascii_lowercase()
    )
}
pub fn kind(p: &Path) -> Option<&'static str> {
    let e = J::String(ext(p));
    ["video", "audio", "image"]
        .into_iter()
        .find(|k| arr(&CAT[*k]).contains(&e))
}
fn entries(p: &Path) -> Vec<String> {
    let mut out: Vec<_> = fs::read_dir(p)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| e.file_name().into_string().ok())
        .filter(|n| !n.starts_with('.') && !arr(&CAT["skip"]).iter().any(|x| x == n))
        .collect();
    out.sort_by_cached_key(|n| {
        let mut k = String::new();
        let mut digits = String::new();
        for ch in n.to_lowercase().chars().chain(['\0']) {
            if ch.is_ascii_digit() {
                digits.push(ch)
            } else {
                if !digits.is_empty() {
                    k.push_str(&format!("{digits:0>20}"));
                    digits.clear()
                }
                k.push(ch)
            }
        }
        k
    });
    out
}
pub fn drives() -> J {
    let root = Path::new(ROOT);
    let meta = Command::new("/usr/bin/timeout")
        .args(["2", "/sbin/blkid", "-o", "export"])
        .output()
        .map(|v| {
            String::from_utf8_lossy(&v.stdout)
                .replace("\\ ", " ")
                .to_lowercase()
        })
        .unwrap_or_default();
    let mut out = Vec::new();
    for dev in entries(root) {
        if !dev.starts_with("sd") || !dev[2..].bytes().all(|c| c.is_ascii_lowercase()) {
            continue;
        }
        let read = |k: &str| {
            let v = fs::read_to_string(format!("/sys/block/{dev}/device/{k}"))
                .unwrap_or_default()
                .split_whitespace()
                .collect::<Vec<_>>()
                .join(" ");
            if matches!(
                v.to_lowercase().as_str(),
                "ata"
                    | "generic"
                    | "unknown"
                    | "scsi"
                    | "usb"
                    | "flash disk"
                    | "mass storage"
                    | "best usb device"
            ) {
                String::new()
            } else {
                v
            }
        };
        let (v, m) = (read("vendor"), read("model"));
        let model = if m.to_lowercase().starts_with(&v.to_lowercase()) {
            m
        } else {
            format!("{v} {m}").trim().to_string()
        };
        for part in entries(&root.join(&dev)) {
            let id = format!("{dev}/{part}");
            let p = root.join(&id);
            if !p.is_dir() || safe(&p.to_string_lossy()).is_err() {
                continue;
            }
            let block = meta
                .split("\n\n")
                .find(|b| b.lines().any(|l| l == format!("devname=/dev/{part}")))
                .unwrap_or("");
            if [
                "efi system partition",
                "microsoft reserved partition",
                "windows recovery",
                "recovery",
                "bios boot",
                "type=swap",
                "type=squashfs",
            ]
            .iter()
            .any(|n| block.contains(n))
            {
                continue;
            }
            let names = entries(&p);
            if !names.is_empty()
                && names.iter().all(|n| {
                    matches!(
                        n.to_lowercase().as_str(),
                        "efi" | "boot" | "bootmgr" | "bootnxt"
                    )
                })
            {
                continue;
            }
            let labels = Path::new("/dev/disk/by-label");
            let label = entries(labels)
                .into_iter()
                .find(|n| fs::read_link(labels.join(n)).is_ok_and(|l| l.ends_with(&part)))
                .map(|n| {
                    percent_encoding::percent_decode_str(&n.replace('%', "%25").replace("\\x", "%"))
                        .decode_utf8_lossy()
                        .into_owned()
                })
                .unwrap_or_default();
            let name = if !model.is_empty()
                && matches!(
                    label.to_lowercase().as_str(),
                    "" | "новый том"
                        | "новий том"
                        | "new volume"
                        | "local disk"
                        | "локальный диск"
                        | "локальний диск"
                        | "volume"
                        | "no name"
                        | "noname"
                        | "untitled"
                        | "usb disk"
                        | "removable disk"
                        | "volume label"
                        | "system reserved"
                ) {
                model.clone()
            } else if label.is_empty() {
                format!("USB {}", part.to_uppercase())
            } else {
                label.clone()
            };
            out.push(json!({"id":id,"name":name,"model":model,"label":label,"path":p,"count":names.len()}));
        }
    }
    let mut seen = std::collections::HashMap::new();
    for x in &out {
        *seen.entry(x["name"].to_string()).or_insert(0) += 1
    }
    for x in &mut out {
        if seen[&x["name"].to_string()] > 1 {
            x["name"] = json!(format!("{} ({})", s(&x["name"]), s(&x["id"])))
        }
    }
    json!({"drives":out})
}
pub fn mtime(m: &fs::Metadata) -> u64 {
    m.modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or_default()
}
pub fn list(path: &str) -> Result<J> {
    let dir = safe(path)?;
    if !dir.is_dir() {
        return Err("invalid");
    }
    let mut items = vec![];
    let mut files = vec![];
    for name in entries(&dir) {
        let p = dir.join(&name);
        let Ok(m) = p.symlink_metadata() else {
            continue;
        };
        if m.is_dir() {
            items.push(json!({"kind":"dir","name":name,"path":p,"size":0,"mtime":mtime(&m)}));
            continue;
        }
        if !m.is_file() {
            continue;
        }
        let Some(k) = kind(&p) else { continue };
        let sub = if k == "video" {
            ["vtt", "srt", "VTT", "SRT"]
                .map(|e| p.with_extension(e))
                .into_iter()
                .find(|f| f.is_file())
        } else {
            None
        };
        files.push(json!({"kind":k,"name":name,"path":p,"size":m.len(),"mtime":mtime(&m),"ext":ext(&p)[1..].to_ascii_uppercase(),"sub":sub}));
    }
    items.extend(files);
    Ok(json!({"path":dir,"parent":dir.parent(),"items":items}))
}
pub fn sub(path: &str) -> Result<J> {
    let p = safe(path)?;
    if !matches!(ext(&p).as_str(), ".srt" | ".vtt") || !p.is_file() {
        return Err("invalid");
    }
    let mut raw = Vec::new();
    fs::File::open(p)
        .map_err(|_| "missing")?
        .take(8_000_000)
        .read_to_end(&mut raw)
        .map_err(|_| "missing")?;
    let text = String::from_utf8_lossy(&raw)
        .trim_start_matches('\u{feff}')
        .replace("\r\n", "\n");
    if text.starts_with("WEBVTT") {
        return Ok(J::String(text));
    }
    let mut out = String::from("WEBVTT\n\n");
    for line in text.split_inclusive('\n') {
        if line.contains("-->") {
            out.push_str(&line.replace(',', "."))
        } else {
            out.push_str(line)
        }
    }
    Ok(J::String(out))
}
struct Patch {
    offset: u64,
    data: Vec<u8>,
    size: u64,
}
fn vint(buf: &[u8], pos: &mut usize, id: bool) -> Option<u64> {
    let first = *buf.get(*pos)?;
    if first == 0 {
        return None;
    }
    let n = first.leading_zeros() as usize + 1;
    let mut v = if id { first } else { first ^ (128 >> (n - 1)) } as u64;
    for &b in buf.get(*pos + 1..*pos + n)? {
        v = v * 256 + b as u64
    }
    *pos += n;
    Some(v)
}
fn patch(buf: &[u8], total: u64) -> Option<Patch> {
    let mut pos = 0;
    if vint(buf, &mut pos, true)? != 0x1a45dfa3 {
        return None;
    }
    let n = vint(buf, &mut pos, false)?;
    pos = pos.checked_add(n.try_into().ok()?)?;
    if vint(buf, &mut pos, true)? != 0x18538067 {
        return None;
    }
    vint(buf, &mut pos, false)?;
    for _ in 0..24 {
        let start = pos;
        let id = vint(buf, &mut pos, true)?;
        let size = vint(buf, &mut pos, false)?;
        if id == 0x1f43b675 || size + pos as u64 > total {
            return None;
        }
        if id == 0x1941a469 && size > 65536 {
            let width = pos - start - 1;
            if width > 8 {
                return None;
            }
            let mut data = vec![0xec];
            data.extend_from_slice(&(size | (1u64 << (width * 7))).to_be_bytes()[8 - width..]);
            return Some(Patch {
                offset: start as u64,
                data,
                size,
            });
        }
        pos = pos.checked_add(size.try_into().ok()?)?;
    }
    None
}
fn inspect(f: &fs::File, p: &Path, total: u64) -> Option<Patch> {
    if ext(p) != ".mkv" {
        return None;
    }
    let mut buf = vec![0; 65536];
    let n = f.read_at(&mut buf, 0).ok()?;
    patch(&buf[..n], total)
}
pub fn info(path: &str) -> Result<J> {
    let p = safe(path)?;
    if !p.is_file() {
        return Err("invalid");
    }
    let f = fs::File::open(&p).map_err(|_| "missing")?;
    let a = inspect(&f, &p, f.metadata().map_err(|_| "missing")?.len());
    Ok(json!({"hasHeavyAttachments":a.is_some(),"skippedBytes":a.map_or(0,|a|a.size)}))
}
fn range(raw: &str, len: u64) -> Option<(u64, u64)> {
    if raw.is_empty() {
        return Some((0, len));
    }
    let (a, b) = raw.strip_prefix("bytes=")?.split_once('-')?;
    let (start, end) = if a.is_empty() {
        (len.saturating_sub(b.parse().ok()?), len)
    } else {
        (
            a.parse().ok()?,
            if b.is_empty() {
                len
            } else {
                b.parse::<u64>().ok()?.saturating_add(1).min(len)
            },
        )
    };
    (start < end).then_some((start, end))
}
fn copy(f: &mut fs::File, t: &mut TcpStream, start: u64, end: u64) -> io::Result<()> {
    if start >= end {
        return Ok(());
    }
    f.seek(io::SeekFrom::Start(start))?;
    // File -> TcpStream allows the Linux standard library to use sendfile.
    io::copy(&mut f.take(end - start), t)?;
    Ok(())
}
pub fn stream(r: &Req, t: &mut TcpStream, cors: &str) -> io::Result<()> {
    let Ok(p) = safe(&r.q("path")) else {
        return head(t, 403, "text/plain", 0, cors);
    };
    if !p.is_file() || kind(&p).is_none() {
        return head(t, 404, "text/plain", 0, cors);
    }
    serve_file(p, r.h("range"), r.method == "HEAD", t, cors)
}
fn serve_file(
    p: PathBuf,
    raw: &str,
    headers_only: bool,
    t: &mut TcpStream,
    cors: &str,
) -> io::Result<()> {
    let mut f = fs::File::open(&p)?;
    let len = f.metadata()?.len();
    let Some((start, end)) = range(raw, len) else {
        return head(
            t,
            416,
            "text/plain",
            0,
            &format!("{cors}Content-Range: bytes */{len}\r\n"),
        );
    };
    let mut extra = format!("{cors}Accept-Ranges: bytes\r\n");
    if !raw.is_empty() {
        extra += &format!("Content-Range: bytes {start}-{}/{len}\r\n", end - 1)
    }
    head(
        t,
        if raw.is_empty() { 200 } else { 206 },
        CAT["mime"][ext(&p)]
            .as_str()
            .unwrap_or("application/octet-stream"),
        end - start,
        &extra,
    )?;
    if headers_only {
        return Ok(());
    }
    if start < 65536 {
        if let Some(a) = inspect(&f, &p, len) {
            let lo = start.max(a.offset);
            let hi = end.min(a.offset + a.data.len() as u64);
            if lo < hi {
                copy(&mut f, t, start, lo)?;
                t.write_all(&a.data[(lo - a.offset) as usize..(hi - a.offset) as usize])?;
                return copy(&mut f, t, hi, end);
            }
        }
    }
    copy(&mut f, t, start, end)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn stream_ranges() -> io::Result<()> {
        let path = PathBuf::from(format!("range-{}.mkv", std::process::id()));
        let mut f = fs::File::create_new(&path)?;
        let mut src = vec![
            0x1a, 0x45, 0xdf, 0xa3, 0x80, 0x18, 0x53, 0x80, 0x67, 0xff, 0x19, 0x41, 0xa4, 0x69,
            0x21, 0, 1,
        ];
        src.resize(70000, 42);
        f.write_all(&src)?;
        drop(f);
        let request = |raw: &str, headers: bool| -> io::Result<(String, Vec<u8>)> {
            let l = TcpListener::bind("127.0.0.1:0")?;
            let mut client = TcpStream::connect(l.local_addr()?)?;
            let (mut server, _) = l.accept()?;
            serve_file(path.clone(), raw, headers, &mut server, "")?;
            drop(server);
            let mut reply = Vec::new();
            client.read_to_end(&mut reply)?;
            let cut = reply.windows(4).position(|w| w == b"\r\n\r\n").unwrap() + 4;
            let body = reply.split_off(cut);
            Ok((String::from_utf8(reply).unwrap(), body))
        };
        let (h, body) = request("bytes=8-20", false)?;
        assert!(h.contains("Content-Range: bytes 8-20/70000"));
        assert_eq!(body.len(), 13);
        assert_eq!(body[2], 0xec);
        assert_eq!(request("bytes=11-15", false)?.1, body[3..8]);
        assert_eq!(request("bytes=69995-", false)?.1, vec![42; 5]);
        assert!(request("bytes=1-", true)?.1.is_empty());
        assert!(request("bytes=70000-", false)?.0.contains("416"));
        assert_eq!(fs::read(&path)?, src);
        fs::remove_file(path)
    }
    #[test]
    fn ranges() {
        assert_eq!(
            range("bytes=5000000000-", 6000000000),
            Some((5000000000, 6000000000))
        );
        assert_eq!(range("bytes=-3", 10), Some((7, 10)));
        assert_eq!(range("bytes=10-", 10), None);
    }
    #[test]
    fn void() {
        let buf = [
            0x1a, 0x45, 0xdf, 0xa3, 0x80, 0x18, 0x53, 0x80, 0x67, 0xff, 0x19, 0x41, 0xa4, 0x69,
            0x21, 0x00, 0x01,
        ];
        let a = patch(&buf, 70000).unwrap();
        assert_eq!(a.offset, 10);
        assert_eq!(a.data.len(), 7);
        assert_eq!(a.data[0], 0xec);
        assert_eq!(vint(&a.data, &mut 1, false), Some(65537));
        assert!(patch(&buf, 100).is_none());
    }
}
