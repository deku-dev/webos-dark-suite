use super::*;
const FG: &str = "applicationManager/getForegroundAppInfo";
const LAUNCH: &str = "applicationManager/launch";
pub fn asset(path: &str, t: &mut TcpStream, cors: &str, skip: bool) -> io::Result<()> {
    let (name, mime) = match path {
        "/" | "/index.html" => ("index.html", "text/html; charset=utf-8"),
        "/app.js" => ("app.js", "application/javascript; charset=utf-8"),
        "/style.css" => ("style.css", "text/css; charset=utf-8"),
        "/icon.png" | "/icon512.png" => (&path[1..], "image/png"),
        "/manifest.json" | "/apk-version.json" => (&path[1..], "application/json"),
        "/download/lg-dark-remote.apk" => (
            "lg-dark-remote.apk",
            "application/vnd.android.package-archive",
        ),
        _ => return head(t, 404, "text/plain", 0, cors),
    };
    let Ok(mut f) = fs::File::open(format!("{BASE}/remote/{name}")) else {
        return head(t, 404, "text/plain", 0, cors);
    };
    head(t, 200, mime, f.metadata()?.len(), cors)?;
    if !skip {
        io::copy(&mut f, t)?;
    }
    Ok(())
}
fn play(path: &str) -> Result<J> {
    let file = usb::safe(path)?;
    if !file.is_file() || usb::kind(&file).is_none() {
        return Err("invalid");
    }
    dispatch(file.to_str().ok_or("invalid")?, false)
}
fn movie(b: &J) -> Result<String> {
    use percent_encoding::{NON_ALPHANUMERIC, utf8_percent_encode};
    let id = s(&b["id"]);
    let name = s(&b["file"]);
    let title = s(&b["title"]).trim();
    if id.is_empty()
        || id.len() > 150
        || !id.starts_with(|c: char| c.is_ascii_alphanumeric())
        || !id
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || b"._-".contains(&c))
        || !name.to_ascii_lowercase().ends_with(".mp4")
        || name.len() > 700
        || name.chars().any(|c| c.is_control() || c == '\\')
        || name.split('/').any(|v| matches!(v, "" | "." | ".."))
        || title.is_empty()
        || title.len() > 512
        || title.chars().any(char::is_control)
    {
        return Err("invalid");
    }
    const ESCAPE: &percent_encoding::AsciiSet =
        &NON_ALPHANUMERIC.remove(b'.').remove(b'_').remove(b'-');
    let path = name
        .split('/')
        .map(|part| utf8_percent_encode(part, ESCAPE).to_string())
        .collect::<Vec<_>>()
        .join("/");
    Ok(json!({"path":format!("https://archive.org/download/{id}/{path}"),"name":title,"kind":"video","ext":"MP4","restart":b["restart"]==true}).to_string())
}
// The remote submits an episode ID, never a remote URL. Resolve on the TV
// so availability, expiring links and region checks use the playback network.

fn episode(data: &J, id: &str, quality: u64) -> Result<(String, String)> {
    if data["is_blocked_by_geo"] != false || data["is_blocked_by_copyrights"] != false {
        return Err("blocked");
    }
    if !matches!(quality, 480 | 720 | 1080) {
        return Err("invalid");
    }
    let ep = arr(&data["episodes"])
        .iter()
        .find(|e| e["id"] == id)
        .ok_or("missing")?;
    let source = s(&ep[format!("hls_{quality}")]);
    let url = source
        .parse::<tungstenite::http::Uri>()
        .map_err(|_| "unavailable")?;
    if url.scheme_str() != Some("https")
        || url.authority().map(|a| a.as_str()) != Some("cache.libria.fun")
        || !url.path().ends_with(".m3u8")
        || source.len() > 4096
    {
        return Err("unavailable");
    }
    let title = format!(
        "{} · Серія {}",
        s(&data["name"]["main"])
            .chars()
            .take(120)
            .collect::<String>(),
        ep["ordinal"]
    );
    Ok((title, source.into()))
}
fn anime(b: &J) -> Result<J> {
    let release = b["release"]
        .as_u64()
        .filter(|id| *id > 0 && *id < 10000000)
        .ok_or("invalid")?;
    let id = s(&b["episode"]);
    let q = b["quality"].as_u64().ok_or("invalid")?;
    if id.len() != 36
        || !id.bytes().all(|c| c.is_ascii_hexdigit() || c == b'-')
        || !matches!(q, 480 | 720 | 1080)
    {
        return Err("invalid");
    }
    let out = Command::new("/usr/bin/curl")
        .args([
            "-fsS",
            "--max-time",
            "8",
            "--max-filesize",
            "4194304",
            &format!("https://anilibria.top/api/v1/anime/releases/{release}"),
        ])
        .output()
        .map_err(|_| "source")?;
    if !out.status.success() {
        return Err("source");
    }
    let data: J = serde_json::from_slice(&out.stdout).map_err(|_| "source")?;
    let (title, url) = episode(&data, id, q)?;
    let key = format!("anime/{release}/{id}");
    hls::prepare(&key, &url)?;
    let eps = arr(&data["episodes"]);
    let current = eps.iter().find(|e| e["id"] == id).ok_or("missing")?;
    let neighbor = |delta: i64| -> Option<&str> {
        let n = current["ordinal"].as_i64()?.checked_add(delta)?;
        let e = eps.iter().find(|e| e["ordinal"] == n)?;
        let other = e["id"].as_str()?;
        episode(&data, other, q).ok()?;
        Some(other)
    };
    Ok(
        json!({"path":key,"name":title,"kind":"video","ext":"HLS","restart":b["restart"]==true,"release":release,"quality":q,
      "next":neighbor(1),"previous":neighbor(-1),"auto":b["auto"]==true,"skip":b["skip"]==true,
      "opening":current["opening"],"ending":current["ending"]}),
    )
}
// Only return positions for the requested title. Never expose USB paths.
fn positions(b: &J, progress: &J) -> Result<J> {
    let anime = b["release"].as_u64().filter(|n| (1..10000000).contains(n));
    let prefix = if let Some(id) = anime {
        format!("anime/{id}/")
    } else {
        let id = s(&b["id"]);
        if id.is_empty()
            || id.len() > 150
            || !id
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || b"._-".contains(&c))
        {
            return Err("invalid");
        }
        format!("https://archive.org/download/{id}/")
    };
    let mut items = vec![];
    if let Some(map) = progress.as_object() {
        for (path, v) in map {
            let Some(tail) = path.strip_prefix(&prefix) else {
                continue;
            };
            let (Some(t), Some(d)) = (v["t"].as_u64(), v["d"].as_u64()) else {
                continue;
            };
            if t <= 5 || d < 30 || t >= d - 15 || d > 2147483 {
                continue;
            }
            let key = if anime.is_some() {
                if tail.len() != 36 || !tail.bytes().all(|c| c.is_ascii_hexdigit() || c == b'-') {
                    continue;
                }
                tail.to_string()
            } else {
                if tail.len() > 2100 || !tail.to_ascii_lowercase().ends_with(".mp4") {
                    continue;
                }
                percent_encoding::percent_decode_str(tail)
                    .decode_utf8_lossy()
                    .into_owned()
            };
            items.push((
                v["updated"].as_u64().unwrap_or(0),
                json!({"key":key,"t":t,"d":d}),
            ));
        }
    }
    items.sort_by_key(|(time, _)| std::cmp::Reverse(*time));
    let latest = items.first().is_some_and(|(stamp, _)| *stamp > 0);
    Ok(
        json!({"ok":true,"latest":latest,"items":items.into_iter().take(100).map(|(_,v)|v).collect::<Vec<_>>()}),
    )
}
fn resume(b: &J) -> Result<J> {
    let file = Path::new(
        "/media/developer/apps/usr/palm/applications/com.deku.darkplayer.native/data/resume.json",
    );
    let progress = if file.is_file()
        && file.canonicalize().ok().as_deref() == Some(file)
        && file.metadata().is_ok_and(|m| m.len() < 4000000)
    {
        let bytes = fs::read(file).map_err(|_| "unavailable")?;
        serde_json::from_slice(&bytes).map_err(|_| "unavailable")?
    } else {
        J::Null
    };
    positions(b, &progress)
}
fn dispatch(file: &str, online: bool) -> Result<J> {
    let fg = luna(FG, json!({}))?;
    if fg["returnValue"] != true {
        return Err("luna");
    }
    let native = "com.deku.darkplayer.native";
    let old = "com.deku.darkplayer";
    if fg["appId"] == native {
        let sock = UdpSocket::bind("127.0.0.1:0").map_err(|_| "luna")?;
        sock.set_read_timeout(Some(ms(5000))).map_err(|_| "luna")?;
        sock.connect("127.0.0.1:18891").map_err(|_| "luna")?;
        sock.send(file.as_bytes()).map_err(|_| "luna")?;
        let mut buf = [0; 1];
        if sock.recv(&mut buf).is_err() || buf[0] != b'1' {
            return Err("unavailable");
        }
        return Ok(json!({"returnValue":true}));
    }
    let start = |id: &str| luna(LAUNCH, json!({"id":id,"params":{"playFile":file}}));
    if !online && fg["appId"] == old {
        return start(old);
    }
    let reply = start(native)?;
    if !online && reply["returnValue"] == false {
        return start(old);
    }
    Ok(reply)
}
pub fn route(r: &Req) -> Result<J> {
    let b = &r.body;
    let reply = match (
        r.method,
        if r.path == "/api/cinema" {
            "/r/cinema"
        } else {
            r.path
        },
    ) {
        ("GET", "/r/status") => {
            let v = luna("audio/getVolume", json!({}))?;
            let f = luna(FG, json!({}))?;
            let p = luna("service.tvpower/power/getPowerState", json!({}))?;
            return Ok(
                json!({"ok":true,"volume":v["volume"].as_i64().unwrap_or(0),"muted":v["muteStatus"]==true,"appId":f["appId"],"powerState":p["state"].as_str().unwrap_or("Active")}),
            );
        }
        ("GET", "/r/ui-version") => {
            let ver: u64 = ["index.html", "app.js", "style.css"]
                .iter()
                .filter_map(|n| fs::metadata(format!("{BASE}/remote/{n}")).ok())
                .map(|m| usb::mtime(&m))
                .sum();
            return Ok(json!({"ok":true,"uiVersion":ver.to_string()}));
        }
        ("GET", "/r/apk-version") => {
            return Ok(
                fs::read_to_string(format!("{BASE}/remote/apk-version.json"))
                    .ok()
                    .and_then(|v| serde_json::from_str(&v).ok())
                    .unwrap_or(json!({"versionCode":1,"versionName":"1.0.0"})),
            );
        }
        ("POST", "/r/button") => {
            let name = s(&b["name"]).to_ascii_uppercase();
            if !arr(&CAT["buttons"]).iter().any(|x| x == &name) {
                return Err("invalid");
            }
            return pointer::send(format!("type:button\nname:{name}\n\n"));
        }
        ("POST", "/r/pointer") => {
            return pointer::send(pointer::format_action(
                s(&b["action"]),
                b["dx"].as_f64().unwrap_or_default(),
                b["dy"].as_f64().unwrap_or_default(),
            )?);
        }
        ("POST", "/r/volume") => {
            if b["mute"].is_boolean() {
                luna("audio/setMute", json!({"mute":b["mute"]}))?
            } else if let Some(v) = b["volume"].as_f64() {
                luna(
                    "audio/setVolume",
                    json!({"volume":v.round().clamp(0.,100.) as i32}),
                )?
            } else {
                luna(
                    match s(&b["step"]) {
                        "up" => "audio/volumeUp",
                        "down" => "audio/volumeDown",
                        _ => return Err("invalid"),
                    },
                    json!({}),
                )?
            }
        }
        ("POST", "/r/launch") if arr(&CAT["apps"]).contains(&b["id"]) => {
            luna(LAUNCH, json!({"id":b["id"]}))?
        }
        ("POST", "/r/playfile") => play(s(&b["path"]))?,
        ("GET", "/api/episode")
            if r.local && r.h("origin").is_empty() && r.h("host") == r.host.to_string() =>
        {
            return hls::lookup(&r.q("path"));
        }
        ("GET", "/api/advance")
            if r.local && r.h("origin").is_empty() && r.h("host") == r.host.to_string() =>
        {
            let key = r.q("path");
            let fields: Vec<_> = key.split('/').collect();
            let [release, id, quality, auto, skip] = fields.as_slice() else {
                return Err("invalid");
            };
            return anime(
                &json!({"release":release.parse::<u64>().map_err(|_|"invalid")?,"episode":id,
              "quality":quality.parse::<u64>().map_err(|_|"invalid")?,"auto":*auto=="1","skip":*skip=="1"}),
            );
        }
        ("POST", "/r/cinema") if b["source"] == "positions" => return resume(b),
        ("POST", "/r/cinema") if b["source"] == "anime" => dispatch(&anime(b)?.to_string(), true)?,
        ("POST", "/r/cinema") if b["source"] == "yani" => {
            let id = b["release"].as_u64().filter(|n| (1..=99999999).contains(n)).ok_or("invalid")?;
            luna(LAUNCH, json!({"id":"com.deku.darkepisodes","params":{"release":id}}))?
        }
        ("POST", "/r/cinema") if b["source"] == "youtube" => {
            let id = s(&b["id"]);
            if id.len() != 11
                || !id
                    .bytes()
                    .all(|c| c.is_ascii_alphanumeric() || b"_-".contains(&c))
            {
                return Err("invalid");
            }
            luna(
                LAUNCH,
                json!({"id":"youtube.leanback.v4","params":{"contentTarget":format!("v={id}")}}),
            )?
        }
        ("POST", "/r/cinema") => dispatch(&movie(b)?, true)?,
        ("POST", "/r/text") => {
            let text = s(&b["text"]);
            if text.is_empty() || text.len() > 8192 {
                return Err("invalid");
            }
            let v = luna("service.ime/insertText", json!({"text":text,"replace":0}))?;
            if b["enter"] == true {
                luna("service.ime/sendEnterKey", json!({}))?
            } else {
                v
            }
        }
        ("POST", "/r/power") => match s(&b["action"]) {
            "screenOff" => luna(
                "service.tvpower/power/turnOffScreen",
                json!({"standbyMode":"active"}),
            )?,
            "screenOn" => luna(
                "service.tvpower/power/turnOnScreen",
                json!({"standbyMode":"active"}),
            )?,
            "powerOff" => return Ok(pointer::turn_off()),
            _ => return Err("invalid"),
        },
        ("POST", "/r/url") | (_, "/api/browse") => {
            let target = if r.local {
                r.q("url")
            } else {
                s(&b["url"]).trim().into()
            };
            if target.len() > 2048
                || target.chars().any(char::is_whitespace)
                || !(target.starts_with("https://") || target.starts_with("http://"))
            {
                return Err("invalid");
            }
            luna(
                LAUNCH,
                if r.local && r.q("engine") != "full" {
                    json!({"id":"com.webos.app.tinybrowser","params":{"contentTarget":target}})
                } else {
                    json!({"id":"com.webos.app.browser","params":{"target":target}})
                },
            )?
        }
        (_, "/api/select-track") => {
            let id = r.q("mediaId");
            let index = r.q("index").parse::<u8>().map_err(|_| "invalid")?;
            if index > 32
                || id.is_empty()
                || !id
                    .bytes()
                    .all(|c| c.is_ascii_alphanumeric() || b"_.-:".contains(&c))
            {
                return Err("invalid");
            }
            luna(
                "media/selectTrack",
                json!({"mediaId":id,"type":if r.q("type")=="text"{"text"}else{"audio"},"index":index}),
            )?
        }
        _ => return Err("invalid"),
    };
    Ok(json!({"ok":reply["returnValue"]==true,"out":reply.to_string(),"r":reply}))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    #[ignore = "TV network check, retrieves metadata and playlist only"]
    fn provider_playlist() {
        let out = Command::new("/usr/bin/curl")
            .args([
                "-fsS",
                "--max-time",
                "8",
                "https://anilibria.top/api/v1/anime/releases/413",
            ])
            .output()
            .unwrap();
        let data: J = serde_json::from_slice(&out.stdout).unwrap();
        let id = s(&data["episodes"][0]["id"]);
        let (_, url) = episode(&data, id, 720).unwrap();
        hls::prepare("test", &url).unwrap();
        let info = hls::lookup("test/10000").unwrap();
        assert!(info["duration"].as_u64().unwrap() > 10000);
    }
    #[test]
    fn scoped_positions() {
        let data = json!({
          "/tmp/usb/test":{"t":42,"d":100},
          "anime/42/95b65a5e-789e-11ec-ae92-0242ac120002":{"t":33,"d":110},
          "https://archive.org/download/test/a%20b.mp4":{"t":55,"d":100,"updated":5},
          "https://archive.org/download/test/old.mp4":{"t":40,"d":90,"updated":1},
          "https://archive.org/download/test/done.mp4":{"t":98,"d":100},
          "https://archive.org/download/test2/c.mp4":{"t":10,"d":100}});
        let result = positions(&json!({"id":"test"}), &data).unwrap();
        assert_eq!(arr(&result["items"]).len(), 2);
        assert_eq!(result["items"][0]["key"], "a b.mp4");
        assert_eq!(
            positions(&json!({"release":42}), &data).unwrap()["items"][0]["t"],
            33
        );
        assert!(positions(&json!({"id":"../"}), &data).is_err());
    }
    #[test]
    fn episode_access() {
        let mut j = json!({"is_blocked_by_geo":false,"is_blocked_by_copyrights":false,
            "episodes":[{"id":"a","ordinal":1,"hls_720":"https://cache.libria.fun/stream.m3u8?foo=1"}]});
        assert!(episode(&j, "a", 720).is_ok());
        assert!(episode(&j, "a", 480).is_err());
        j["is_blocked_by_geo"] = json!(true);
        assert!(episode(&j, "a", 720).is_err());
        j["is_blocked_by_geo"] = json!(false);
        j["episodes"][0]["hls_720"] = json!("https://other.invalid/stream.m3u8");
        assert!(episode(&j, "a", 720).is_err());
    }
    #[test]
    fn movie_path() {
        let item = |file: &str| movie(&json!({"file":file,"id":"film_1","title":"Кіно"}));
        let data: J = serde_json::from_str(&item("part 1/A & B.mp4").unwrap()).unwrap();
        assert_eq!(
            data["path"],
            "https://archive.org/download/film_1/part%201/A%20%26%20B.mp4"
        );
        assert!(item("../a.mp4").is_err());
        assert!(item("index.html").is_err());
    }
}
