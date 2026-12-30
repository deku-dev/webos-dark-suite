use super::*;
use std::sync::atomic::{AtomicU8, Ordering};

// 0 = uk, 1 = ru, 2 = en
static LANG: AtomicU8 = AtomicU8::new(0);
const LANG_FILE: &str = "/var/lib/webosbrew/lang.txt";

fn parse_code(s: &str) -> Option<u8> {
    match s.trim().to_ascii_lowercase().as_str() {
        "uk" | "ua" => Some(0),
        "ru" => Some(1),
        "en" => Some(2),
        _ => None,
    }
}

pub fn code_str(v: u8) -> &'static str {
    match v {
        1 => "ru",
        2 => "en",
        _ => "uk",
    }
}

fn detect_tv_locale() -> u8 {
    // Auto-detect from LG webOS TV system locale/region (UI language first, then country)
    if let Ok(v) = luna(
        "settingsservice/getSystemSettings",
        json!({"category":"option","keys":["localeInfo","country"]}),
    ) {
        let ui = s(&v["settings"]["localeInfo"]["locales"]["UI"]).to_ascii_lowercase();
        if ui.starts_with("uk") {
            return 0;
        }
        if ui.starts_with("ru") {
            return 1;
        }
        if !ui.is_empty() {
            return 2;
        }
        let country = s(&v["settings"]["country"]).to_ascii_uppercase();
        if matches!(country.as_str(), "UKR" | "UA") {
            return 0;
        }
        if matches!(country.as_str(), "RUS" | "RU" | "BLR" | "BY" | "KAZ" | "KZ") {
            return 1;
        }
    }
    2 // Default fallback for international TVs: English
}

pub fn init() {
    if let Ok(txt) = fs::read_to_string(LANG_FILE) {
        let trimmed = txt.trim();
        if !trimmed.eq_ignore_ascii_case("auto") {
            if let Some(c) = parse_code(trimmed) {
                LANG.store(c, Ordering::Relaxed);
                return;
            }
        }
    }
    LANG.store(detect_tv_locale(), Ordering::Relaxed);
}

pub fn current() -> u8 {
    LANG.load(Ordering::Relaxed)
}

pub fn current_str() -> &'static str {
    code_str(current())
}

pub fn set(s: &str) -> Result<&'static str> {
    if s.trim().eq_ignore_ascii_case("auto") {
        let c = detect_tv_locale();
        LANG.store(c, Ordering::Relaxed);
        let _ = fs::remove_file(LANG_FILE);
        return Ok(code_str(c));
    }
    let c = parse_code(s).ok_or("invalid")?;
    LANG.store(c, Ordering::Relaxed);
    let _ = fs::write(LANG_FILE, code_str(c));
    Ok(code_str(c))
}

pub fn group_label(id: &str, lang: u8) -> &'static str {
    match (id, lang) {
        ("picture", 1) => "Изображение",
        ("picture", 2) => "Picture",
        ("picture", _) => "Зображення",
        ("sound", 1) => "Звук",
        ("sound", 2) => "Sound",
        ("sound", _) => "Звук",
        ("system", 1) => "Система",
        ("system", 2) => "System",
        ("system", _) => "Система",
        ("access", 1) => "Спецвозможности",
        ("access", 2) => "Accessibility",
        ("access", _) => "Доступність",
        _ => "Settings",
    }
}

pub fn setting_label(key: &str, uk_fallback: &str, lang: u8) -> String {
    if lang == 0 {
        return uk_fallback.to_string();
    }
    let tr: Option<(&str, &str)> = match key {
        "pictureMode" => Some(("Режим изображения", "Picture Mode")),
        "backlight" => Some(("Подсветка", "Backlight")),
        "contrast" => Some(("Контрастность", "Contrast")),
        "brightness" => Some(("Яркость", "Brightness")),
        "sharpness" => Some(("Чёткость", "Sharpness")),
        "color" => Some(("Насыщенность", "Color")),
        "tint" => Some(("Оттенок", "Tint")),
        "energySaving" => Some(("Энергосбережение", "Energy Saving")),
        "eyeComfortMode" => Some(("Защита глаз (синий свет)", "Eye Comfort Mode")),
        "motionEyeCare" => Some(("Комфорт глаз в движении", "Motion Eye Care")),
        "colorTemperature" => Some(("Цветовая температура", "Color Temperature")),
        "whiteBalanceColorTemperature" => Some(("Баланс белого", "White Balance")),
        "gamma" => Some(("Гамма", "Gamma")),
        "colorGamut" => Some(("Цветовой охват", "Color Gamut")),
        "dynamicContrast" => Some(("Динамический контраст", "Dynamic Contrast")),
        "dynamicColor" => Some(("Динамический цвет", "Dynamic Color")),
        "superResolution" => Some(("Суперразрешение", "Super Resolution")),
        "noiseReduction" => Some(("Шумоподавление", "Noise Reduction")),
        "mpegNoiseReduction" => Some(("Шумоподавление MPEG", "MPEG Noise Reduction")),
        "smoothGradation" => Some(("Плавная градация", "Smooth Gradation")),
        "realCinema" => Some(("Режим Real Cinema", "Real Cinema")),
        "filmMakerMode" => Some(("Авто Filmmaker Mode", "Filmmaker Mode Auto")),
        "aspectRatio" => Some(("Формат экрана", "Aspect Ratio")),
        "soundOutput" => Some(("Выход звука", "Sound Out")),
        "soundMode" => Some(("Режим звука", "Sound Mode")),
        "audioBalance" => Some(("Баланс каналов (Л/П)", "Audio Balance")),
        "autoVolume" => Some(("Автовыравнивание громкости", "Auto Volume")),
        "clearVoice" => Some(("Чёткость голоса", "Clear Voice")),
        "virtualSurround" => Some(("Объёмный звук", "Virtual Surround")),
        "avSyncBypassInput" => Some(("Звук без задержки (Bypass)", "AV Sync Bypass")),
        "avSyncSpeaker" => Some(("Задержка динамиков ТВ", "TV Speaker Delay")),
        "soundOutputDigital" => Some(("Цифровой аудиовыход", "Digital Sound Output")),
        "tvSetupConfiguration" => Some(("Установка телевизора", "TV Installation")),
        "tvPowerSound" => Some(("Звук включения ТВ", "TV Power Sound")),
        "sleepTimer" => Some(("Таймер сна", "Sleep Timer")),
        "automaticStandBy" => Some(("Отключение при простое", "Auto Power Off")),
        "autoOff15Min" => Some(("Отключение без сигнала (15 мин)", "No-Signal Auto Off (15m)")),
        "autoOff2HourOnTimer" => Some(("Автоотключение по таймеру", "Timer Auto Off (2h)")),
        "screenSaverTimer" => Some(("Задержка заставки", "Screen Saver Delay")),
        "standByLight" => Some(("Индикатор ожидания", "Standby Light")),
        "pointerSize" => Some(("Размер курсора", "Pointer Size")),
        "pointerSpeed" => Some(("Скорость курсора LG", "LG Pointer Speed")),
        "menuTransparency" => Some(("Прозрачность меню LG", "LG Menu Transparency")),
        "helpOnSettings" => Some(("Подсказки в меню LG", "LG Settings Hints")),
        "highContrast" => Some(("Высокая контрастность меню", "High Contrast")),
        "focusEmphasis" => Some(("Выделение фокуса", "Focus Emphasis")),
        "focusedItemEnlarged" => Some(("Увеличение выбранного пункта", "Enlarge Focused Item")),
        "audioGuidance" => Some(("Озвучивание меню", "Audio Guidance")),
        "audioGuidanceVolume" => Some(("Громкость озвучивания", "Audio Guidance Volume")),
        "audioGuidanceSpeed" => Some(("Скорость озвучивания", "Audio Guidance Speed")),
        "audioGuidancePitch" => Some(("Высота голоса", "Audio Guidance Pitch")),
        "audioDescription" => Some(("Аудиоописание", "Audio Description")),
        "audioDescriptionVolume" => Some(("Громкость аудиоописания", "Audio Description Volume")),
        _ => None,
    };
    match tr {
        Some((ru, en)) => if lang == 1 { ru } else { en }.to_string(),
        None => uk_fallback.to_string(),
    }
}

pub fn value_label(key: &str, val: &str, uk_fallback: &str, lang: u8) -> String {
    if key == "automaticStandBy" {
        return if val == "0" {
            match lang { 1 => "Выкл", 2 => "Off", _ => "Вимкнено" }.into()
        } else {
            match lang { 1 => format!("{val} ч"), 2 => format!("{val} h"), _ => format!("{val} год") }
        };
    }
    if matches!(key, "sleepTimer" | "screenSaverTimer") {
        return if val == "off" {
            match lang { 1 => "Выкл", 2 => "Off", _ => "Вимкнено" }.into()
        } else {
            match lang { 1 => format!("{val} мин"), 2 => format!("{val} min"), _ => format!("{val} хв") }
        };
    }
    if lang == 0 {
        return uk_fallback.to_string();
    }
    if key == "pointerSpeed" && val == "normal" {
        return if lang == 1 { "Обычная" } else { "Normal" }.into();
    }
    if key == "audioGuidanceSpeed" && val == "medium" {
        return if lang == 1 { "Обычная" } else { "Normal" }.into();
    }
    let mut name = val.to_string();
    if key == "pictureMode" {
        if let Some(rest) = val.strip_prefix("dolbyHdr").or_else(|| val.strip_prefix("hdr")) {
            name = rest.to_string();
            if let Some(first) = name.get_mut(..1) {
                first.make_ascii_lowercase();
            }
        }
    }
    let tr: Option<(&str, &str)> = match name.as_str() {
        "on" => Some(("Вкл", "On")),
        "off" => Some(("Выкл", "Off")),
        "auto" => Some(("Авто", "Auto")),
        "min" => Some(("Минимум", "Minimum")),
        "med" => Some(("Среднее", "Medium")),
        "max" => Some(("Максимум", "Maximum")),
        "veryLow" => Some(("Очень низкий", "Very Low")),
        "low" => Some(("Низкий", "Low")),
        "medium" => Some(("Средний", "Medium")),
        "high" => Some(("Высокий", "High")),
        "veryHigh" => Some(("Очень высокий", "Very High")),
        "small" => Some(("Малый", "Small")),
        "large" => Some(("Большой", "Large")),
        "slow" => Some(("Медленно", "Slow")),
        "verySlow" => Some(("Очень медленно", "Very Slow")),
        "fast" => Some(("Быстро", "Fast")),
        "veryFast" => Some(("Очень быстро", "Very Fast")),
        "normal" | "standard" => Some(("Стандарт", "Standard")),
        "vivid" => Some(("Яркий", "Vivid")),
        "eco" => Some(("Эко", "Eco")),
        "cinema" => Some(("Кино", "Cinema")),
        "cinemaBright" => Some(("Кино дома", "Cinema Home")),
        "sports" => Some(("Спорт", "Sports")),
        "game" => Some(("Игры", "Game")),
        "filmMaker" => Some(("Filmmaker", "Filmmaker")),
        "expert1" => Some(("Эксперт 1", "Expert (Bright)")),
        "expert2" => Some(("Эксперт 2", "Expert (Dark)")),
        "personalized" => Some(("Персональный", "Personalized")),
        "movie" => Some(("Кино", "Cinema")),
        "news" => Some(("Новости", "Clear Voice")),
        "music" => Some(("Музыка", "Music")),
        "aiSoundPlus" => Some(("AI Sound Pro", "AI Sound Pro")),
        "cool" => Some(("Холодный", "Cool")),
        "warm1" => Some(("Тёплый 1", "Warm 1")),
        "warm2" => Some(("Тёплый 2", "Warm 2")),
        "warm3" => Some(("Тёплый 3", "Warm 3")),
        "native" => Some(("Исходный", "Native")),
        "user" => Some(("Пользовательский", "User")),
        "level1" => Some(("Уровень 1", "Level 1")),
        "level2" => Some(("Уровень 2", "Level 2")),
        "level3" => Some(("Уровень 3", "Level 3")),
        "stand" => Some(("На подставке", "Stand")),
        "wall_mount" => Some(("На стене", "Wall Mount")),
        "tv_speaker" => Some(("Динамики ТВ", "TV Speaker")),
        "external_arc" => Some(("HDMI ARC", "HDMI ARC")),
        "bt_soundbar" => Some(("Bluetooth", "Bluetooth")),
        "external_optical" => Some(("Оптический выход", "Optical Out")),
        "passThrough" => Some(("Сквозной", "Pass Through")),
        "pcm" => Some(("PCM", "PCM")),
        "original" => Some(("Оригинал", "Original")),
        "full_wide" => Some(("На весь экран", "Full Wide")),
        "zoom" => Some(("Масштаб", "Zoom")),
        "cinema_zoom" => Some(("Масштаб кино", "Cinema Zoom")),
        _ => None,
    };
    match tr {
        Some((ru, en)) => if lang == 1 { ru } else { en }.to_string(),
        None => uk_fallback.to_string(),
    }
}
