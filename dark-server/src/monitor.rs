use super::*;
#[derive(Default, Clone, Copy)]
struct Sample {
    ticks: u64,
    idle: u64,
    rx: u64,
    tx: u64,
}
static LAST: Mutex<Option<(Instant, Sample, J)>> = Mutex::new(None);
fn numbers(s: &str) -> Vec<u64> {
    s.split_whitespace()
        .map(|v| v.parse().unwrap_or(0))
        .collect()
}
fn sample(cpu: &str, net: &str) -> Result<Sample> {
    let ticks = numbers(cpu.lines().next().ok_or("unavailable")?);
    if ticks.len() < 6 {
        return Err("unavailable");
    }
    let mut out = Sample {
        ticks: ticks.iter().skip(1).take(8).sum(),
        idle: ticks[4] + ticks[5],
        ..Default::default()
    };
    for line in net.lines() {
        if let Some((name, counts)) = line.split_once(':') {
            if !matches!(name.trim(), "eth0" | "wlan0") {
                continue;
            }
            let n = numbers(counts);
            if n.len() >= 9 {
                out.rx += n[0];
                out.tx += n[8];
            }
        }
    }
    Ok(out)
}
fn delta(a: Sample, b: Sample, secs: f64) -> J {
    let d = b.ticks.saturating_sub(a.ticks);
    if d == 0 || secs <= 0.0 || secs > 10.0 {
        return J::Null;
    }
    let cpu = 100 * d.saturating_sub(b.idle.saturating_sub(a.idle)) / d;
    let rate = |x: u64, y: u64| y.saturating_sub(x) as f64 * 8.0 / secs / 1e6;
    json!({"cpu":cpu,"down":rate(a.rx,b.rx),"up":rate(a.tx,b.tx)})
}
pub fn read() -> Result<J> {
    let mut state = LAST.lock().map_err(|_| "unavailable")?;
    let now = Instant::now();
    if let Some((when, _, last)) = &*state {
        if when.elapsed() < ms(950) {
            return Ok(last.clone());
        }
    }
    let read = |p: &str| fs::read_to_string(p).map_err(|_| "unavailable");
    let mem = read("/proc/meminfo")?;
    let kb = |k: &str| {
        mem.lines().find_map(|s| {
            s.strip_prefix(k)?
                .split_whitespace()
                .next()?
                .parse::<u64>()
                .ok()
        })
    };
    let total = kb("MemTotal:").ok_or("unavailable")?;
    let avail = kb("MemAvailable:").ok_or("unavailable")?;
    let current = sample(&read("/proc/stat")?, &read("/proc/net/dev")?)?;
    let rates = state
        .as_ref()
        .map(|(t, a, _)| delta(*a, current, now.duration_since(*t).as_secs_f64()));
    let v = luna("service.videooutput/getStatus", json!({})).unwrap_or(J::Null);
    let video=arr(&v["video"]).iter().find(|s|s["sink"]=="MAIN"&&s["connected"]==true)
        .map(|s|json!({"source":s["connectedSource"],"width":s["width"],"height":s["height"],"fps":s["frameRate"]}));
    let out = json!({"ok":true,"total":total/1024,"available":avail/1024,"rates":rates,"video":video,"videoKnown":v["video"].is_array()});
    *state = Some((now, current, out.clone()));
    Ok(out)
}
#[test]
fn sample_rates() {
    let b = sample(
        "cpu 10 0 10 70 10 0 0 0 40 0",
        "lo: 9000 0 0 0 0 0 0 0 0\nwlan0: 250000 0 0 0 0 0 0 0 500000",
    )
    .unwrap();
    let r = delta(Sample::default(), b, 2.);
    assert_eq!(r["cpu"], 20);
    assert_eq!(r["down"], 1.0);
    assert_eq!(r["up"], 2.0);
    assert!(delta(b, b, 1.).is_null());
}
