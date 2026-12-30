use serde_json::{Value as J, json};
use std::{
    fs,
    io::{self, Read, Seek, Write},
    net::*,
    path::{Path, PathBuf},
    process::Command,
    sync::{LazyLock, Mutex},
    thread,
    time::{Duration, Instant},
};
mod hls;
mod i18n;
mod monitor;
mod pointer;
mod remote;
mod settings;
mod usb;
type Result<T> = std::result::Result<T, &'static str>;
static CAT: LazyLock<J> =
    LazyLock::new(|| serde_json::from_str(include_str!("catalog.json")).unwrap());
const BASE: &str = "/var/lib/webosbrew";
fn arr(v: &J) -> &[J] {
    v.as_array().map(Vec::as_slice).unwrap_or_default()
}
fn s(v: &J) -> &str {
    v.as_str().unwrap_or("")
}
fn ms(d: u64) -> Duration {
    Duration::from_millis(d)
}
fn luna(method: &str, body: J) -> Result<J> {
    let out = Command::new("/usr/bin/timeout")
        .args([
            "4",
            "/usr/bin/luna-send",
            "-n",
            "1",
            &format!("luna://com.webos.{method}"),
            &body.to_string(),
        ])
        .output()
        .map_err(|_| "luna")?;
    serde_json::from_slice(&out.stdout).map_err(|_| "luna")
}
struct Req<'a> {
    path: &'a str,
    query: &'a str,
    method: &'a str,
    headers: &'a [httparse::Header<'a>],
    body: J,
    peer: SocketAddr,
    host: SocketAddr,
    local: bool,
}
impl Req<'_> {
    fn h(&self, k: &str) -> &str {
        self.headers
            .iter()
            .find(|x| x.name.eq_ignore_ascii_case(k))
            .and_then(|x| std::str::from_utf8(x.value).ok())
            .unwrap_or("")
    }
    fn q(&self, k: &str) -> String {
        let raw = self
            .query
            .split('&')
            .filter_map(|x| x.split_once('='))
            .find(|x| x.0 == k)
            .map(|x| x.1)
            .unwrap_or("");
        percent_encoding::percent_decode_str(&raw.replace('+', " "))
            .decode_utf8_lossy()
            .into_owned()
    }
    fn settings(&self) -> bool {
        matches!(
            self.path,
            "/r/settings" | "/r/settings/panel" | "/api/settings/panel" | "/api/overlay"
        )
    }
    fn allowed(&self) -> bool {
        let o = self.h("origin");
        self.h("host") == self.host.to_string()
            && (o.is_empty()
                || if self.local {
                    (self.path == "/api/monitor"
                        && matches!(
                            o,
                            "file://com.deku.darkmonitor"
                                | "file://com.deku.darkmonitor-webos"
                                | "app://com.deku.darkmonitor"
                        ))
                        || (self.path == "/api/cinema"
                            && matches!(
                                o,
                                "file://com.deku.darkcinema"
                                    | "file://com.deku.darkcinema-webos"
                                    | "app://com.deku.darkcinema"
                            ))
                        || (self.path == "/api/overlay"
                            && matches!(
                                o,
                                "file://com.deku.darkoverlay"
                                    | "file://com.deku.darkoverlay-webos"
                                    | "app://com.deku.darkoverlay"
                            ))
                        || matches!(
                            o,
                            "null"
                                | "file://"
                                | "file://com.deku.darksettings"
                                | "file://com.deku.darksettings-webos"
                                | "app://com.deku.darksettings"
                        )
                } else {
                    o == format!("http://{}", self.host)
                })
            && (self.method != "POST"
                || ((!o.is_empty()
                    || (self.local
                        && self.peer.ip().is_loopback()
                        && matches!(
                            (self.path, self.h("x-requested-with")),
                            ("/api/cinema", "com.deku.darkcinema")
                                | ("/api/cinema", "com.deku.darkcinema.native")
                                | ("/api/overlay", "com.deku.darkoverlay")
                                | ("/api/settings/panel", "com.deku.darksettings")
                        )))
                    && matches!(
                        self.h("content-type")
                            .to_lowercase()
                            .replace(' ', "")
                            .as_str(),
                        "application/json" | "application/json;charset=utf-8"
                    )))
    }
}
fn head(t: &mut TcpStream, code: u16, mime: &str, len: u64, extra: &str) -> io::Result<()> {
    let reason = match code {
        200 => "OK",
        204 => "No Content",
        206 => "Partial Content",
        400 => "Bad Request",
        403 => "Forbidden",
        404 => "Not Found",
        416 => "Range Not Satisfiable",
        _ => "Error",
    };
    write!(
        t,
        "HTTP/1.1 {code} {reason}\r\nConnection: close\r\nContent-Type: {mime}\r\nContent-Length: {len}\r\nCache-Control: no-store\r\n{extra}\r\n"
    )
}
fn handle(mut t: TcpStream, local: bool) -> io::Result<()> {
    t.set_read_timeout(Some(ms(4000)))?;
    t.set_write_timeout(Some(ms(15000)))?;
    t.set_nodelay(true)?;
    let mut buf = [0; 16384];
    let mut n = 0;
    let offset = loop {
        let m = t.read(&mut buf[n..])?;
        if m == 0 {
            return Ok(());
        }
        n += m;
        if let Some(i) = buf[..n].windows(4).position(|w| w == b"\r\n\r\n") {
            break i + 4;
        }
    };
    let mut headers = [httparse::EMPTY_HEADER; 64];
    let mut req = httparse::Request::new(&mut headers);
    if !matches!(req.parse(&buf[..offset]), Ok(httparse::Status::Complete(_))) {
        return head(&mut t, 400, "text/plain", 0, "");
    }
    let uri = req.path.unwrap_or("");
    let (path, query) = uri.split_once('?').unwrap_or((uri, ""));
    let mut r = Req {
        path,
        query,
        headers: req.headers,
        method: req.method.unwrap_or(""),
        local,
        host: t.local_addr()?,
        peer: t.peer_addr()?,
        body: J::Null,
    };
    if r.local != path.starts_with("/api/")
        || (r.settings()
            || matches!(
                path,
                "/r/cinema" | "/api/cinema" | "/api/monitor" | "/r/monitor"
            ))
            && !r.allowed()
    {
        return head(&mut t, 403, "text/plain", 0, "");
    }
    let origin = if r.settings() || matches!(path, "/api/cinema" | "/api/monitor" | "/r/monitor") {
        match r.h("origin") {
            "" => "null",
            o => o,
        }
    } else {
        "*"
    };
    let cors = format!(
        "Access-Control-Allow-Origin: {origin}\r\nAccess-Control-Allow-Methods: GET, HEAD, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type, X-Requested-With, Range\r\nAccess-Control-Expose-Headers: Content-Range, Accept-Ranges, Content-Length\r\n"
    );
    if r.method == "OPTIONS" {
        return head(&mut t, 204, "text/plain", 0, &cors);
    }
    if r.method == "POST" {
        let size = r.h("content-length").parse::<usize>().unwrap_or(0);
        if size > 16384 || !r.h("transfer-encoding").is_empty() {
            return head(&mut t, 400, "text/plain", 0, &cors);
        }
        let mut b = vec![0; size];
        (&buf[offset..n]).chain(&mut t).read_exact(&mut b)?;
        r.body = serde_json::from_slice(&b).unwrap_or(J::Null);
        if !r.body.is_object() {
            return head(&mut t, 400, "text/plain", 0, &cors);
        }
    } else if !matches!(r.method, "GET" | "HEAD") {
        return head(&mut t, 405, "text/plain", 0, &cors);
    }
    if path == "/api/anime.ts" {
        return hls::stream(&r, &mut t);
    }
    if path == "/api/stream" {
        return usb::stream(&r, &mut t, &cors);
    }
    let mut mime = "application/json; charset=utf-8";
    let result = match path {
        "/api/monitor" | "/r/monitor" if r.method == "GET" => monitor::read(),
        "/api/lang" | "/r/lang" if r.method == "GET" => Ok(json!({"ok":true,"lang":i18n::current_str()})),
        "/api/lang" | "/r/lang" if r.method == "POST" => {
            i18n::set(s(&r.body["lang"])).map(|lang| json!({"ok":true,"lang":lang}))
        }
        "/api/health" => Ok(json!({"ok":true})),
        "/r/drives" | "/api/drives" => Ok(usb::drives()),
        "/r/list" | "/api/list" => usb::list(&r.q("path")),
        "/api/mkv-info" => usb::info(&r.q("path")),
        "/api/sub" => {
            mime = "text/vtt; charset=utf-8";
            usb::sub(&r.q("path"))
        }
        _ if r.settings() => settings::route(&r),
        _ if !local && !path.starts_with("/r/") => {
            return remote::asset(path, &mut t, &cors, r.method == "HEAD");
        }
        _ => remote::route(&r),
    };
    let (code, b) = match result {
        Ok(J::String(text)) => (200, text),
        Ok(v) => (200, v.to_string()),
        Err(e) => (
            match e {
                "luna" | "pointer" => 502,
                "missing" => 404,
                _ => 400,
            },
            json!({"ok":false,"error":e}).to_string(),
        ),
    };
    head(&mut t, code, mime, b.len() as u64, &cors)?;
    if r.method != "HEAD" {
        t.write_all(b.as_bytes())?
    }
    Ok(())
}
fn main() -> io::Result<()> {
    let test = std::env::args().nth(1).as_deref() == Some("--check");
    i18n::init();
    let api = TcpListener::bind(if test {
        "127.0.0.1:19888"
    } else {
        "127.0.0.1:18888"
    })?;
    let phone = TcpListener::bind(if test {
        "127.0.0.1:9888"
    } else {
        "0.0.0.0:8888"
    })?;
    if !test {
        pointer::start()?
    }
    for (listener, local) in [(api, true), (phone, false)] {
        for _ in 0..6 {
            let l = listener.try_clone()?;
            thread::Builder::new()
                .stack_size(512 * 1024)
                .spawn(move || {
                    loop {
                        match l.accept() {
                            Ok((t, _)) => {
                                let _ = handle(t, local);
                            }
                            Err(_) => thread::sleep(ms(100)),
                        }
                    }
                })?;
        }
    }
    eprintln!("Dark Server {} ready", env!("CARGO_PKG_VERSION"));
    loop {
        thread::park()
    }
}
