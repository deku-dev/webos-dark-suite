//! A single in-memory VOD playlist. webOS accepts a continuous TS response.
//! No segment files, external redirects, keys or encrypted playlists.
use super::*;
use std::{process::Stdio, sync::Arc};
struct Playlist {
    key: String,
    created: Instant,
    parts: Vec<(u64, String)>,
    duration: u64,
}
static CURRENT: Mutex<Option<Arc<Playlist>>> = Mutex::new(None);
fn fetch(
    url: &str,
    limit: usize,
    mut consume: impl FnMut(&[u8]) -> io::Result<()>,
) -> io::Result<()> {
    // No ticket in argv or diagnostics. The URL comes only from the fixed provider.
    if !url.starts_with("https://cache.libria.fun/")
        || url.len() > 4096
        || url
            .bytes()
            .any(|c| !(33..=126).contains(&c) || matches!(c, b'"' | b'\\' | b'#'))
    {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    let mut child = Command::new("/usr/bin/curl")
        .args([
            "-q",
            "-fs",
            "--globoff",
            "--connect-timeout",
            "5",
            "--max-time",
            "25",
            "--config",
            "-",
        ])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()?;
    let result = (|| -> io::Result<()> {
        let mut input = child.stdin.take().unwrap();
        writeln!(input, "url = \"{url}\"")?;
        drop(input);
        let mut pipe = child.stdout.take().unwrap();
        let mut buf = [0; 32768];
        let mut total = 0;
        loop {
            let n = pipe.read(&mut buf)?;
            if n == 0 {
                break;
            }
            total += n;
            if total > limit {
                return Err(io::ErrorKind::InvalidData.into());
            }
            consume(&buf[..n])?;
        }
        if total == 0 {
            return Err(io::ErrorKind::UnexpectedEof.into());
        }
        Ok(())
    })();
    if result.is_err() {
        let _ = child.kill();
    }
    let status = child.wait()?;
    result?;
    if !status.success() {
        return Err(io::ErrorKind::UnexpectedEof.into());
    }
    Ok(())
}
fn parse(key: &str, text: &str) -> Result<Playlist> {
    let mut p = Playlist {
        key: key.into(),
        created: Instant::now(),
        parts: vec![],
        duration: 0,
    };
    if !text.starts_with("#EXTM3U") || !text.contains("#EXT-X-ENDLIST") {
        return Err("unavailable");
    }
    let mut duration = None;
    for line in text.lines().map(str::trim) {
        if line.starts_with("#EXT-X-KEY")
            || line.starts_with("#EXT-X-BYTERANGE")
            || line.starts_with("#EXT-X-MAP")
        {
            return Err("unavailable");
        }
        if let Some(rest) = line.strip_prefix("#EXTINF:") {
            let seconds = rest
                .split(',')
                .next()
                .unwrap_or("")
                .parse::<f64>()
                .map_err(|_| "source")?;
            if !(0.001..=120.).contains(&seconds) {
                return Err("source");
            }
            duration = Some((seconds * 1000.).round() as u64);
        } else if !line.starts_with('#') && !line.is_empty() {
            if !line.starts_with("https://cache.libria.fun/")
                || !line.split('?').next().unwrap_or("").ends_with(".ts")
                || p.parts.len() >= 5000
            {
                return Err("unavailable");
            }
            p.parts.push((p.duration, line.to_owned()));
            p.duration += duration.take().ok_or("source")?;
        }
    }
    if p.parts.is_empty() {
        return Err("unavailable");
    }
    Ok(p)
}
pub fn prepare(key: &str, url: &str) -> Result<()> {
    let mut buf = Vec::new();
    fetch(url, 1024 * 1024, |b| {
        buf.extend_from_slice(b);
        Ok(())
    })
    .map_err(|_| "source")?;
    let p = parse(key, std::str::from_utf8(&buf).map_err(|_| "source")?)?;
    *CURRENT.lock().map_err(|_| "source")? = Some(Arc::new(p));
    Ok(())
}
fn current(key: &str) -> Result<Arc<Playlist>> {
    let mut slot = CURRENT.lock().map_err(|_| "source")?;
    if slot
        .as_ref()
        .is_some_and(|p| p.created.elapsed() > ms(4 * 3600 * 1000))
    {
        *slot = None;
    }
    slot.as_ref()
        .filter(|p| p.key == key)
        .cloned()
        .ok_or("missing")
}
pub fn lookup(key_time: &str) -> Result<J> {
    let (key, time) = key_time.rsplit_once('/').ok_or("invalid")?;
    let p = current(key)?;
    let pos = time.parse::<u64>().map_err(|_| "invalid")?;
    let i = p
        .parts
        .partition_point(|(t, _)| *t <= pos)
        .saturating_sub(1);
    Ok(
        json!({"url":format!("http://127.0.0.1:18888/api/anime.ts?path={key}&part={i}"),"offset":p.parts[i].0,"duration":p.duration}),
    )
}
pub fn stream(r: &Req, t: &mut TcpStream) -> io::Result<()> {
    if !r.local || !r.h("origin").is_empty() || r.h("host") != r.host.to_string() {
        return head(t, 403, "text/plain", 0, "");
    }
    let Ok(p) = current(&r.q("path")) else {
        return head(t, 404, "text/plain", 0, "");
    };
    let Some(parts) = r
        .q("part")
        .parse::<usize>()
        .ok()
        .and_then(|i| p.parts.get(i..))
        .filter(|p| !p.is_empty())
    else {
        return head(t, 400, "text/plain", 0, "");
    };
    t.write_all(b"HTTP/1.1 200 OK\r\nContent-Type: video/mp2t\r\nCache-Control: no-store\r\nConnection: close\r\nTransfer-Encoding: chunked\r\n\r\n")?;
    if r.method == "HEAD" {
        return Ok(());
    }
    for (_, url) in parts {
        let mut first = true;
        fetch(url, 48 * 1024 * 1024, |b| {
            if first && b[0] != 0x47 {
                return Err(io::ErrorKind::InvalidData.into());
            }
            first = false;
            write!(t, "{:x}\r\n", b.len())?;
            t.write_all(b)?;
            t.write_all(b"\r\n")
        })?;
    }
    t.write_all(b"0\r\n\r\n")
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn clear_vod() {
        let text = "#EXTM3U\n#EXTINF:5.25,\nhttps://cache.libria.fun/a.ts\n#EXTINF:6,\nhttps://cache.libria.fun/b.ts?key=2\n#EXT-X-ENDLIST";
        let p = parse("anime/1/abc", text).unwrap();
        assert_eq!(p.duration, 11250);
        *CURRENT.lock().unwrap() = Some(Arc::new(p));
        assert_eq!(lookup("anime/1/abc/5500").unwrap()["offset"], 5250);
        assert!(
            parse(
                "x",
                &text.replace("#EXTM3U", "#EXTM3U\n#EXT-X-KEY:METHOD=AES-128")
            )
            .is_err()
        );
        assert!(parse("x", &text.replace("cache.libria.fun", "elsewhere.invalid")).is_err());
    }
}
