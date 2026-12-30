use super::*;
use tungstenite::{Message, WebSocket, client};
type Ws = WebSocket<TcpStream>;
type Fallible<T> = std::result::Result<T, Box<dyn std::error::Error>>;
static QUEUE: std::sync::OnceLock<std::sync::mpsc::SyncSender<String>> = std::sync::OnceLock::new();
static READY: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
use std::sync::atomic::Ordering::Relaxed;
pub fn send(msg: String) -> Result<J> {
    if !READY.load(Relaxed) {
        return Err("pointer");
    }
    QUEUE
        .get()
        .ok_or("pointer")?
        .try_send(msg)
        .map_err(|_| "pointer")?;
    Ok(json!({"ok":true}))
}
fn connect(port: u16, path: &str) -> Fallible<Ws> {
    let t = TcpStream::connect_timeout(&SocketAddr::from(([127, 0, 0, 1], port)), ms(2000))?;
    t.set_nodelay(true)?;
    t.set_read_timeout(Some(ms(4000)))?;
    t.set_write_timeout(Some(ms(1500)))?;
    Ok(client(format!("ws://127.0.0.1:{port}{path}"), t)?.0)
}
fn registered() -> Fallible<Ws> {
    let key = fs::read_to_string(format!("{BASE}/ssap_key.txt"))?;
    if key.trim().is_empty() {
        return Err("pairing unavailable".into());
    }
    let mut control = connect(3000, "/")?;
    control.send(Message::text(json!({"type":"register","id":"reg_1","payload":{"forcePairing":false,"pairingType":"PROMPT","client-key":key.trim(),"manifest":{"manifestVersion":1,"permissions":["CONTROL_INPUT_TV","CONTROL_MOUSE_AND_KEYBOARD","CONTROL_POWER","CONTROL_AUDIO","LAUNCH"]}}}).to_string()))?;
    let reply = read_reply(&mut control, "reg_1")?;
    if reply["type"] != "registered" {
        return Err("registration declined".into());
    }
    Ok(control)
}

fn read_reply(ws: &mut Ws, id: &str) -> Fallible<J> {
    for _ in 0..8 {
        let msg = ws.read()?;
        if msg.is_close() {
            break;
        }
        if msg.is_text() {
            let v: J = serde_json::from_str(msg.to_text()?)?;
            if v["id"] == id || (id == "reg_1" && v["type"] == "registered") {
                return Ok(v);
            }
        }
    }
    Err("no SSAP response".into())
}

// Keep a shutdown request independent of the high-rate mouse queue.
fn power_request(uri: &str) -> Result<J> {
    let mut control = registered().map_err(|_| "pairing")?;
    let req = json!({"id":"power_1","type":"request","uri":uri,"payload":{}});
    control.send(Message::text(req.to_string())).map_err(|_| "send")?;
    let mut response = read_reply(&mut control, "power_1").map_err(|_| "no_reply")?;
    if response["type"] != "response" || response["payload"]["returnValue"] != true {
        return Err("rejected");
    }
    Ok(response["payload"].take())
}

pub fn turn_off() -> J {
    match power_request("ssap://system/turnOff") {
        Ok(reply) => json!({"ok":true,"r":reply}),
        Err(reason) => {
            eprintln!("SSAP turnOff: {reason}");
            json!({"ok":false,"error":reason})
        }
    }
}

#[cfg(test)]
#[test]
#[ignore = "Reads the TV power state without switching power"]
fn tv_read_power() {
    let status = power_request("ssap://com.webos.service.tvpower/power/getPowerState").unwrap();
    assert!(status["state"].is_string());
    println!("TV state {}", status["state"]);
}

fn session(q: &std::sync::mpsc::Receiver<String>) -> Fallible<()> {
    use std::os::fd::AsRawFd;
    let mut control = registered()?;
    control.send(Message::text(r#"{"type":"request","id":"ptr_1","uri":"ssap://com.webos.service.networkinput/getPointerInputSocket"}"#))?;
    let mut mouse = loop {
        let m = control.read()?;
        if !m.is_text() {
            continue;
        }
        let v: J = serde_json::from_str(m.to_text()?)?;
        if v["id"] == "ptr_1" {
            let u = s(&v["payload"]["socketPath"]).parse::<tungstenite::http::Uri>()?;
            break connect(u.port_u16().unwrap_or(3000), u.path())?;
        } else {
            return Err("registration declined".into());
        }
    };
    while q.try_recv().is_ok() {}
    READY.store(true, Relaxed);
    eprintln!("SSAP Pointer WebSocket READY!");
    let mut ping = Instant::now();
    let mut check = ping;
    loop {
        if let Ok(msg) = q.recv_timeout(ms(200)) {
            mouse.send(Message::text(msg))?
        }
        if check.elapsed() > ms(200) {
            for ws in [&mut mouse, &mut control] {
                let mut fd = libc::pollfd {
                    fd: ws.get_ref().as_raw_fd(),
                    events: libc::POLLIN,
                    revents: 0,
                };
                // Poll the connected socket without blocking pointer dispatch.
                if unsafe { libc::poll(&mut fd, 1, 0) } > 0 {
                    if ws.read()?.is_close() {
                        return Err("closed".into());
                    }
                    ws.flush()?
                }
                if ping.elapsed() > ms(20000) {
                    ws.send(Message::Ping(Default::default()))?
                }
            }
            if ping.elapsed() > ms(20000) {
                ping = Instant::now()
            }
            check = Instant::now();
        }
    }
}
pub fn format_action(action: &str, x: f64, y: f64) -> Result<String> {
    let x = x.round().clamp(-120., 120.) as i32;
    let y = y.round().clamp(-120., 120.) as i32;
    Ok(match action {
        "move" => format!("type:move\ndx:{x}\ndy:{y}\ndown:0\n\n"),
        "click" => "type:click\n\n".into(),
        "scroll" => format!("type:scroll\ndx:0\ndy:{}\n\n", y.clamp(-20, 20)),
        _ => return Err("invalid"),
    })
}
pub fn start() -> io::Result<()> {
    let sock = UdpSocket::bind("0.0.0.0:8889")?;
    let (tx, rx) = std::sync::mpsc::sync_channel(32);
    let _ = QUEUE.set(tx);
    thread::spawn(move || {
        loop {
            let _ = session(&rx);
            READY.store(false, Relaxed);
            thread::sleep(ms(2000))
        }
    });
    thread::spawn(move || {
        let mut buf = [0; 128];
        while let Ok((n, _)) = sock.recv_from(&mut buf) {
            let Ok(line) = std::str::from_utf8(&buf[..n]) else {
                continue;
            };
            let mut it = line.split_ascii_whitespace();
            let parse = |x: Option<&str>| x.and_then(|w| w.parse::<f64>().ok()).unwrap_or(0.);
            let m = match it.next() {
                Some("C") => format_action("click", 0., 0.),
                Some("M") => format_action("move", parse(it.next()), parse(it.next())),
                Some("S") => format_action("scroll", 0., parse(it.next())),
                _ => continue,
            };
            if let Ok(msg) = m {
                let _ = send(msg);
            }
        }
    });
    Ok(())
}
