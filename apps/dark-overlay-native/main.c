#include "../dark-native-common/dark_ui.h"

#define APP_ID "com.deku.darkoverlay"

static const char *KEYS[4]   = {"backlight", "pictureMode", "soundOutput", "sleepTimer"};
static const char *title_for(int idx) {
    switch (idx) {
    case 0: return T("Підсвітка", "Подсветка", "Backlight");
    case 1: return T("Режим зображення", "Режим изображения", "Picture Mode");
    case 2: return T("Вихід звуку", "Выход звука", "Sound Out");
    default: return T("Таймер сну", "Таймер сна", "Sleep Timer");
    }
}

static const char *label_for(int idx, const char *v) {
    if (!v || !*v) return "—";
    static const struct { const char *k; const char *uk; const char *ru; const char *en; } MAP[] = {
        {"normal", "Стандартний", "Стандарт", "Standard"},
        {"vivid", "Яскравий", "Яркий", "Vivid"},
        {"cinema", "Кіно", "Кино", "Cinema"},
        {"eco", "Еко", "Эко", "Eco"},
        {"game", "Ігри", "Игры", "Game"},
        {"sports", "Спорт", "Спорт", "Sports"},
        {"filmMaker", "Filmmaker", "Filmmaker", "Filmmaker"},
        {"expert1", "Експерт 1", "Эксперт 1", "Expert (Bright)"},
        {"expert2", "Експерт 2", "Эксперт 2", "Expert (Dark)"},
        {"aps", "Автоекономія", "Автоэкономия", "Auto Power Save"},
        {"hdrStandard", "Стандартний HDR", "Стандарт HDR", "HDR Standard"},
        {"hdrVivid", "Яскравий HDR", "Яркий HDR", "HDR Vivid"},
        {"hdrCinema", "Кіно HDR", "Кино HDR", "HDR Cinema"},
        {"hdrCinemaBright", "Кіно (яскр.)", "Кино (ярк.)", "HDR Cinema Home"},
        {"hdrGame", "Ігри HDR", "Игры HDR", "HDR Game"},
        {"hdrFilmMaker", "Filmmaker HDR", "Filmmaker HDR", "HDR Filmmaker"},
        {"tv_speaker", "Динаміки ТВ", "Динамики ТВ", "TV Speaker"},
        {"bt_soundbar", "Bluetooth", "Bluetooth", "Bluetooth"},
        {"external_arc", "HDMI ARC", "HDMI ARC", "HDMI ARC"},
        {"off", "Вимкнено", "Выкл", "Off"}
    };
    for (size_t i = 0; i < SDL_arraysize(MAP); i++) {
        if (!strcmp(MAP[i].k, v)) return T(MAP[i].uk, MAP[i].ru, MAP[i].en);
    }
    static char tmp[64];
    if (idx == 0) { snprintf(tmp, sizeof tmp, "%s%%", v); return tmp; }
    if (idx == 3) { snprintf(tmp, sizeof tmp, "%s %s", v, T("хв", "мин", "min")); return tmp; }
    return v;
}

static bool g_running = true;
static bool g_dirty = true;
static Uint32 g_expire_at = 0;

static Json *g_data = NULL;
static int g_active = 0;
static int g_draft_bl = 50;
static char g_draft_str[64] = "";
static char g_hint[160] = "Зчитую налаштування…";

static const SDL_Rect CARD = {1372, 212, 490, 656};
static const SDL_Rect CLOSE_BTN = {1794, 236, 46, 46};

static SDL_Rect row_rect(int i) {
    return (SDL_Rect){CARD.x + 30, CARD.y + 98 + i * 118, CARD.w - 60, 102};
}

static void arm_timeout(void) {
    g_expire_at = SDL_GetTicks() + 18000;
}

static const char *current_val_str(int idx, char *buf, size_t sz) {
    if (!g_data) return "";
    if (idx == 0) {
        snprintf(buf, sz, "%lld", jnum(g_data, "backlight"));
        return buf;
    }
    return jstr(g_data, KEYS[idx]);
}

static void sync_draft_from_data(void) {
    if (!g_data) return;
    if (g_active == 0) {
        g_draft_bl = (int)jnum(g_data, "backlight");
        snprintf(g_draft_str, sizeof g_draft_str, "%d", g_draft_bl);
    } else {
        snprintf(g_draft_str, sizeof g_draft_str, "%s", jstr(g_data, KEYS[g_active]));
    }
}

static bool draft_changed(void) {
    if (!g_data) return false;
    if (g_active == 0) return g_draft_bl != (int)jnum(g_data, "backlight");
    return strcmp(g_draft_str, jstr(g_data, KEYS[g_active])) != 0;
}

static void update_hint(void) {
    if (!g_data) {
        snprintf(g_hint, sizeof g_hint, "%s", T("Недоступно · OK — повторити", "Недоступно · OK — повторить", "Unavailable · OK — retry"));
    } else if (draft_changed()) {
        snprintf(g_hint, sizeof g_hint, "%s", T("OK · Застосувати зміну", "OK · Применить", "OK · Apply change"));
    } else {
        snprintf(g_hint, sizeof g_hint, "%s", T("◀ ▶ Змінити   ·   Назад — закрити", "◀ ▶ Изменить   ·   Назад — закрыть", "◀ ▶ Change   ·   Back — close"));
    }
}

static void fetch_data(void) {
    Json *res = local_http_json("GET", "/api/overlay", NULL, NULL, 4000);
    if (res && jbool(res, "ok")) {
        if (g_data) json_object_put(g_data);
        g_data = res;
        sync_draft_from_data();
        update_hint();
    } else {
        if (res) json_object_put(res);
        snprintf(g_hint, sizeof g_hint, "%s", T("Недоступно · OK — повторити", "Недоступно · OK — повторить", "Unavailable · OK — retry"));
    }
    g_dirty = true;
}

static void select_row(int i) {
    i = (i + 4) % 4;
    if (i != g_active) {
        g_active = i;
        sync_draft_from_data();
        update_hint();
        g_dirty = true;
    }
}

static void step_draft(int dir) {
    if (!g_data) return;
    if (g_active == 0) {
        g_draft_bl = CLAMP(g_draft_bl + dir * 5, 0, 100);
        snprintf(g_draft_str, sizeof g_draft_str, "%d", g_draft_bl);
    } else {
        const char *arr_key = g_active == 1 ? "modes" : (g_active == 2 ? "soundChoices" : "sleepChoices");
        Json *opts = jget(g_data, arr_key);
        int n = jlen(opts);
        if (n > 0) {
            int cur = 0;
            for (int i = 0; i < n; i++) {
                const char *s = json_object_get_string(jat(opts, i));
                if (s && !strcmp(s, g_draft_str)) { cur = i; break; }
            }
            int next = (cur + dir + n) % n;
            const char *ns = json_object_get_string(jat(opts, next));
            snprintf(g_draft_str, sizeof g_draft_str, "%s", ns ? ns : "");
        }
    }
    update_hint();
    g_dirty = true;
}

static void render(void);

static void apply_draft(void) {
    if (!g_data) { fetch_data(); return; }
    if (!draft_changed()) return;

    snprintf(g_hint, sizeof g_hint, "%s", T("Застосовую…", "Применяю…", "Applying…"));
    render();

    Json *body = json_object_new_object();
    json_object_object_add(body, "key", json_object_new_string(KEYS[g_active]));
    if (g_active == 0) json_object_object_add(body, "value", json_object_new_int64(g_draft_bl));
    else json_object_object_add(body, "value", json_object_new_string(g_draft_str));

    const char *payload = json_object_to_json_string_ext(body, 0);
    Json *res = local_http_json("POST", "/api/overlay", APP_ID, payload, 5000);
    json_object_put(body);

    if (res && jbool(res, "ok")) {
        json_object_put(res);
        fetch_data();
    } else {
        if (res) json_object_put(res);
        snprintf(g_hint, sizeof g_hint, "%s", T("ТВ не підтвердив · OK повторити", "ТВ не подтвердил · OK повторить", "TV rejected · OK to retry"));
        g_dirty = true;
    }
}

static void render(void) {
    SDL_SetRenderDrawBlendMode(g_ren, SDL_BLENDMODE_NONE);
    SDL_SetRenderDrawColor(g_ren, 0, 0, 0, 0);
    SDL_RenderClear(g_ren);

    ui_rbox_border(CARD.x, CARD.y, CARD.w, CARD.h, 26, 0x2c2e42, C_CARD, 2);

    ui_text(T("Швидкі дії", "Быстрые действия", "Quick Actions"), 3, CARD.x + 32, CARD.y + 52, 340, -1, C_WHITE);
    ui_rbox(CLOSE_BTN.x, CLOSE_BTN.y, CLOSE_BTN.w, CLOSE_BTN.h, 12, 0x1e2030);
    ui_text("×", 3, CLOSE_BTN.x + CLOSE_BTN.w / 2, CLOSE_BTN.y + CLOSE_BTN.h / 2 - 2, 40, 0, C_WHITE);

    for (int i = 0; i < 4; i++) {
        SDL_Rect rc = row_rect(i);
        bool on = (i == g_active);
        if (on) ui_rbox_border(rc.x, rc.y, rc.w, rc.h, 16, C_LILAC, 0x3b3388, 3);
        else ui_rbox(rc.x, rc.y, rc.w, rc.h, 16, 0x1d1e2b);

        ui_text(title_for(i), 0, rc.x + 22, rc.y + 28, rc.w - 44, -1, on ? 0xe5e3ff : C_GREY);

        char raw[64] = "";
        const char *val = on ? g_draft_str : current_val_str(i, raw, sizeof raw);
        char line[128];
        snprintf(line, sizeof line, "‹   %s   ›", label_for(i, val));
        ui_text(line, 2, rc.x + 22, rc.y + 68, rc.w - 44, -1, C_WHITE);

        if (i == 0 && g_data) {
            int bl = on ? g_draft_bl : (int)jnum(g_data, "backlight");
            int bx = rc.x + rc.w - 140;
            int by = rc.y + 64;
            ui_rbox(bx, by, 118, 8, 4, on ? 0x26205a : 0x2d2f42);
            int fw = 118 * CLAMP(bl, 0, 100) / 100;
            if (fw > 0) ui_rbox(bx, by, fw < 8 ? 8 : fw, 8, 4, on ? C_WHITE : C_LILAC);
        }
    }

    int hint_color = draft_changed() ? C_LILAC : C_GREY;
    ui_text(g_hint, 1, CARD.x + 32, CARD.y + CARD.h - 42, CARD.w - 64, -1, hint_color);

    SDL_RenderPresent(g_ren);
    g_dirty = false;
}

static void handle_event(SDL_Event *e) {
    switch (e->type) {
    case SDL_QUIT:
    case SDL_APP_TERMINATING:
    case SDL_APP_WILLENTERBACKGROUND:
        g_running = false;
        break;
    case SDL_APP_DIDENTERFOREGROUND:
        arm_timeout();
        fetch_data();
        break;
    case SDL_WINDOWEVENT:
        if (e->window.event == SDL_WINDOWEVENT_CLOSE || e->window.event == SDL_WINDOWEVENT_HIDDEN) g_running = false;
        else g_dirty = true;
        break;
    case SDL_RENDER_DEVICE_RESET:
        ui_clear_labels();
        g_dirty = true;
        break;
    case SDL_MOUSEMOTION:
        for (int i = 0; i < 4; i++) {
            if (pt_in(row_rect(i), e->motion.x, e->motion.y)) {
                select_row(i);
                break;
            }
        }
        break;
    case SDL_MOUSEBUTTONDOWN:
        if (e->button.button == SDL_BUTTON_LEFT) {
            arm_timeout();
            int x = e->button.x, y = e->button.y;
            if (pt_in(CLOSE_BTN, x, y) || !pt_in(CARD, x, y)) {
                g_running = false;
                break;
            }
            for (int i = 0; i < 4; i++) {
                SDL_Rect rc = row_rect(i);
                if (pt_in(rc, x, y)) {
                    double frac = (double)(x - rc.x) / (double)rc.w;
                    if (frac < 0.28 || frac > 0.72) {
                        select_row(i);
                        step_draft(frac < 0.28 ? -1 : 1);
                    } else if (g_active == i) {
                        apply_draft();
                    } else {
                        select_row(i);
                    }
                    break;
                }
            }
        }
        break;
    case SDL_KEYDOWN: {
        KeyLG k;
        memcpy(&k, e, sizeof k);
        arm_timeout();
        if (is_back_key(k)) {
            if (!k.repeat) g_running = false;
            break;
        }
        if (is_ok_key(k)) {
            if (!k.repeat) apply_draft();
            break;
        }
        if (k.keysym.sym == SDLK_UP) select_row(g_active - 1);
        else if (k.keysym.sym == SDLK_DOWN) select_row(g_active + 1);
        else if (k.keysym.sym == SDLK_LEFT) step_draft(-1);
        else if (k.keysym.sym == SDLK_RIGHT) step_draft(1);
        break;
    }
    }
}

int main(int argc, char **argv) {
    (void)argc; (void)argv;
    if (!ui_init(APP_ID, true)) return 1;

    ui_fetch_lang();
    snprintf(g_hint, sizeof g_hint, "%s", T("Зчитую налаштування…", "Загрузка настроек…", "Loading settings…"));
    arm_timeout();
    render();
    fetch_data();

    while (g_running) {
        while (g_main_context_iteration(g_ctx, 0)) {}
        if (g_expire_at && SDL_TICKS_PASSED(SDL_GetTicks(), g_expire_at)) {
            g_running = false;
            break;
        }
        if (g_dirty) render();

        SDL_Event e;
        if (SDL_WaitEventTimeout(&e, 250)) {
            do { handle_event(&e); } while (g_running && SDL_PollEvent(&e));
        }
    }

    if (g_data) json_object_put(g_data);
    ui_shutdown();
    return 0;
}
