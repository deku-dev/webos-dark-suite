use super::*;
const GET: &str = "settingsservice/getSystemSettings";
const SET: &str = "settingsservice/setSystemSettings";
const SOUND: &str = "service.apiadapter/audio/changeSoundOutput";
fn checked(method: &str, args: J) -> Result<J> {
    let v = luna(method, args)?;
    if v["returnValue"] == true {
        Ok(v)
    } else {
        Err("luna")
    }
}
fn modes() -> Result<Vec<J>> {
    let v = checked(
        "settingsservice/getSystemSettingValues",
        json!({"category":"picture","key":"pictureMode"}),
    )?;
    Ok(arr(&v["values"]["arrayExt"])
        .iter()
        .filter(|o| active(o))
        .map(|o| o["value"].clone())
        .collect())
}
fn active(o: &J) -> bool {
    o["active"] == true && o["visible"] == true
}
fn read() -> Result<J> {
    let p = checked(
        GET,
        json!({"category":"picture","keys":["backlight","pictureMode"]}),
    )?;
    let t = checked(GET, json!({"category":"time","keys":["sleepTimer"]}))?;
    let a = checked("service.apiadapter/audio/getSoundOutput", json!({}))?;
    let lang = i18n::current();
    let groups: Vec<_> = arr(&CAT["groups"])
        .iter()
        .map(|g| {
            let id = s(&g["id"]);
            json!({"id":id,"label":i18n::group_label(id, lang)})
        })
        .collect();
    Ok(
        json!({"ok":true,"lang":i18n::current_str(),"groups":groups,"modes":modes()?,"backlight":p["settings"]["backlight"],"pictureMode":p["settings"]["pictureMode"],"dynamicRange":p["dimension"]["dynamicRange"],"soundOutput":a["soundOutput"],"soundChoices":CAT["sound"],"sleepTimer":t["settings"]["sleepTimer"],"sleepChoices":CAT["sleep"]}),
    )
}
static CODE: Mutex<Option<(IpAddr, Instant, String)>> = Mutex::new(None);
fn write(r: &Req) -> Result<J> {
    let key = s(&r.body["key"]);
    let v = &r.body["value"];
    let peer = r.peer.ip();
    match key {
        "backlight" if matches!(v.as_i64(), Some(0..=100)) => {}
        "pictureMode" if modes()?.contains(v) => {}
        "sleepTimer" if arr(&CAT["sleep"]).contains(v) => {}
        "soundOutput" if arr(&CAT["sound"]).contains(v) => {
            return checked(SOUND, json!({"output":v}));
        }
        "clean" if v == "removeAllRecents" => {
            return checked("service.recent/removeAllRecents", json!({}));
        }
        "requestCode" => {
            let mut state = CODE.lock().map_err(|_| "wait")?;
            if state
                .as_ref()
                .is_some_and(|(_, t, _)| t.elapsed() < ms(10000))
            {
                return Err("wait");
            }
            let mut bytes = [0; 4];
            fs::File::open("/dev/urandom")
                .and_then(|mut f| f.read_exact(&mut bytes))
                .map_err(|_| "luna")?;
            let pin = (1000 + u32::from_ne_bytes(bytes) % 9000).to_string();
            let out = checked(
                "notification/createToast",
                json!({"message":format!("LG Remote · Код перезапуску ТВ — {pin}")}),
            )?;
            *state = Some((peer, Instant::now(), pin));
            return Ok(out);
        }
        "reboot" => {
            let mut state = CODE.lock().map_err(|_| "code")?;
            if !state
                .as_ref()
                .is_some_and(|(ip, t, _)| peer == *ip && t.elapsed() < ms(60000))
            {
                return Err("code");
            }
            if state.take().ok_or("code")?.2 != s(v) {
                return Err("code");
            }
            return checked(
                "service.devicereset/requestReboot",
                json!({"reason":"broadcastSystemChanged"}),
            );
        }
        _ => return Err("invalid"),
    }
    checked(
        SET,
        json!({"category":if key=="sleepTimer"{"time"}else{"picture"},"settings":{(key):v}}),
    )
}
fn label(k: &str, v: &str) -> String {
    let lang = i18n::current();
    match k {
        "automaticStandBy" | "sleepTimer" | "screenSaverTimer" => {
            return i18n::value_label(k, v, v, lang);
        }
        "gamma" => {
            return match v {
                "low" => "1.9",
                "medium" => "2.2",
                "high1" => "2.4",
                "high2" => "BT.1886",
                _ => v,
            }
            .into();
        }
        "pointerSpeed" if v == "normal" => return i18n::value_label(k, v, "Звичайна", lang),
        "audioGuidanceSpeed" if v == "medium" => return i18n::value_label(k, v, "Звичайна", lang),
        _ => {}
    }
    let mut name = v.to_string();
    if k == "pictureMode" {
        if let Some(rest) = v.strip_prefix("dolbyHdr").or_else(|| v.strip_prefix("hdr")) {
            name = rest.to_string();
            if let Some(first) = name.get_mut(..1) {
                first.make_ascii_lowercase()
            }
        }
    }
    let uk = CAT["labels"][name].as_str().unwrap_or(v);
    i18n::value_label(k, v, uk, lang)
}
fn item(d: &J, title: &J, raw: &J) -> Option<J> {
    if !active(&d["ui"]) {
        return None;
    }
    let k = d["key"].as_str()?;
    if d["vtype"] == "Range" {
        let r = &d["values"]["range"];
        let (min, max, step) = (
            r["min"].as_i64()?,
            r["max"].as_i64()?,
            r["interval"].as_i64()?,
        );
        let value = raw.as_i64().or_else(|| s(raw).parse().ok())?;
        if step <= 0 || min >= max || !(min..=max).contains(&value) {
            return None;
        }
        return Some(
            json!({"type":"range","key":k,"label":title,"value":value,"min":min,"max":max,"step":step}),
        );
    }
    if d["vtype"] != "ArrayExt" || !raw.is_string() {
        return None;
    }
    let options: Vec<_> = arr(&d["values"]["arrayExt"])
        .iter()
        .filter(|o| {
            let v = &o["value"];
            active(o)
                && v.is_string()
                && match k {
                    "soundOutput" => arr(&CAT["sound"]).contains(v) || v == "external_optical",
                    "sleepTimer" => arr(&CAT["sleep"]).contains(v),
                    _ => true,
                }
        })
        .map(|o| json!({"value":o["value"],"label":label(k,s(&o["value"]))}))
        .collect();
    if options.len() < 2 || !options.iter().any(|o| o["value"] == *raw) {
        return None;
    }
    Some(json!({"key":k,"label":title,"value":raw,"type":"select","options":options}))
}
fn section(c: &J, only: Option<&str>) -> Result<(Vec<J>, J)> {
    let category = &c["category"];
    let keys = if let Some(k) = only {
        vec![json!(k)]
    } else {
        arr(&c["keys"]).to_vec()
    };
    let guarded = |k: &str| matches!(k, "highContrast" | "focusEmphasis");
    let mut query = keys.clone();
    if keys.iter().any(|k| guarded(s(k))) {
        query.push(json!("adjustments"))
    }
    let state = luna(GET, json!({"category":category,"keys":query}))?;
    let desc = luna(
        "settingsservice/getSystemSettingDesc",
        json!({"category":category,"keys":keys}),
    )?;
    let values = &state["settings"];
    if !values.is_object() || !desc["results"].is_array() {
        return Err("luna");
    }
    let mut items = vec![];
    for key in keys {
        let k = s(&key);
        let a = &values["adjustments"];
        if guarded(k) && (a["blackAndWhite"] != "off" || a["colorInversion"] != "off") {
            continue;
        }
        if let Some(d) = arr(&desc["results"]).iter().find(|d| d["key"] == key) {
            let lbl = json!(i18n::setting_label(k, s(&c["labels"][k]), i18n::current()));
            if let Some(i) = item(d, &lbl, &values[k]) {
                items.push(i)
            }
        }
    }
    Ok((items, values.clone()))
}
fn valid(i: &J, v: &J) -> bool {
    if i["type"] == "range" {
        let Some(n) = v.as_i64() else { return false };
        let min = i["min"].as_i64().unwrap();
        let max = i["max"].as_i64().unwrap();
        n >= min && n <= max && (n - min) % i["step"].as_i64().unwrap() == 0
    } else {
        arr(&i["options"]).iter().any(|o| o["value"] == *v)
    }
}
pub fn route(r: &Req) -> Result<J> {
    let post = r.method == "POST";
    if matches!(r.path, "/r/settings" | "/api/overlay") {
        if post
            && r.path == "/api/overlay"
            && !matches!(
                s(&r.body["key"]),
                "pictureMode" | "backlight" | "sleepTimer" | "soundOutput"
            )
        {
            return Err("invalid");
        }
        if !post {
            return read();
        }
        write(r)?;
        return Ok(json!({"ok":true}));
    }
    let id = r.q("group");
    let g = arr(&CAT["groups"])
        .iter()
        .find(|g| g["id"] == id)
        .ok_or("invalid")?;
    if !post {
        let mut items = vec![];
        let mut error = "unavailable";
        for c in arr(&g["categories"]) {
            match section(c, None) {
                Ok((v, _)) => items.extend(v),
                Err(e) => error = e,
            }
        }
        if items.is_empty() {
            return Err(error);
        }
        return Ok(json!({"ok":true,"lang":i18n::current_str(),"group":id,"label":i18n::group_label(&id, i18n::current()),"items":items}));
    }
    let k = s(&r.body["key"]);
    let v = &r.body["value"];
    let c = arr(&g["categories"])
        .iter()
        .find(|c| c["labels"].get(k).is_some())
        .ok_or("invalid")?;
    let (items, values) = section(c, Some(k))?;
    if !valid(items.first().ok_or("unavailable")?, v) {
        return Err("invalid");
    }
    if k == "soundOutput" {
        checked(SOUND, json!({"output":v}))?;
    } else {
        let mut settings = json!({(k):v});
        if values[k].is_string() && v.is_number() {
            settings[k] = json!(v.to_string())
        }
        if k == "screenSaverTimer" {
            settings["checkChangedScreenSaverTimerByUser"] = json!("user")
        }
        checked(SET, json!({"category":c["category"],"settings":settings}))?;
    }
    Ok(json!({"ok":true}))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn ranges() {
        let mut d = json!({"ui":{"active":true,"visible":true},"key":"audioBalance","vtype":"Range","values":{"range":{"min":-10,"max":10,"interval":2}}});
        let i = item(&d, &J::Null, &json!("0")).unwrap();
        assert!(valid(&i, &json!(-4)));
        assert!(!valid(&i, &json!(5)));
        assert!(!valid(&i, &json!(12)));
        d["ui"]["active"] = json!(false);
        assert!(item(&d, &J::Null, &json!("0")).is_none());
    }
}
