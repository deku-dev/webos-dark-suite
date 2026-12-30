#include "../dark-native-common/dark_ui.h"

#define APP_ID "com.deku.darksettings"
#define VISIBLE_ROWS 7

enum { M_NAV = 0, M_ROWS = 1, M_CHOICES = 2, M_RANGE = 3 };

static const char *GROUP_IDS[4] = {"picture", "sound", "system", "access"};

static const char *group_label_i18n(int i) {
    switch (i) {
    case 0: return T("Зображення", "Изображение", "Picture");
    case 1: return T("Звук", "Звук", "Sound");
    case 2: return T("Система", "Система", "System");
    case 3: return T("Доступність", "Спецвозможности", "Accessibility");
    default: return T("Усі налаштування LG", "Все настройки LG", "All LG Settings");
    }
}

static bool g_running = true;
static bool g_dirty = true;

static int g_mode = M_NAV;
static int g_group = 0;      // active loaded section 0..3
static int g_tab = 0;        // focused sidebar item 0..4
static int g_row = 0;        // focused item in rows
static int g_row_top = 0;
static int g_choice = 0;     // focused option in choices
static int g_choice_top = 0;

static int g_range_val = 0;
static int g_range_min = 0;
static int g_range_max = 100;
static int g_range_step = 1;

static Json *g_panel = NULL; // response from /api/settings/panel
static char g_status[160] = "";
static bool g_status_err = false;

static const SDL_Rect BTN_LANG    = {1432, 56, 134, 66};
static const SDL_Rect BTN_REFRESH = {1586, 56, 158, 66};
static const SDL_Rect BTN_EXIT    = {1764, 56, 66, 66};
static const SDL_Rect BTN_MINUS   = {760, 560, 96, 80};
static const SDL_Rect SLIDER_BAR  = {890, 586, 640, 28};
static const SDL_Rect BTN_PLUS    = {1564, 560, 96, 80};
static const SDL_Rect BTN_APPLY   = {1070, 700, 300, 78};

static SDL_Rect nav_rect(int i) {
    if (i < 4) return (SDL_Rect){88, 198 + i * 94, 458, 76};
    return (SDL_Rect){88, 616, 458, 76};
}

static SDL_Rect row_rect(int slot) {
    return (SDL_Rect){646, 260 + slot * 96, 1184, 82};
}

static Json *items_arr(void) { return g_panel ? jget(g_panel, "items") : NULL; }
static int items_count(void) { return jlen(items_arr()); }
static Json *cur_item(void)  { return jat(items_arr(), g_row); }

static void set_status(const char *msg, bool err) {
    snprintf(g_status, sizeof g_status, "%s", msg ? msg : "");
    g_status_err = err;
    g_dirty = true;
}

static void clamp_row_scroll(void) {
    int n = items_count();
    if (n <= 0) { g_row = 0; g_row_top = 0; return; }
    g_row = CLAMP(g_row, 0, n - 1);
    if (g_row < g_row_top) g_row_top = g_row;
    if (g_row >= g_row_top + VISIBLE_ROWS) g_row_top = g_row - VISIBLE_ROWS + 1;
    if (g_row_top > n - VISIBLE_ROWS) g_row_top = SDL_max(0, n - VISIBLE_ROWS);
}

static void clamp_choice_scroll(int n) {
    if (n <= 0) { g_choice = 0; g_choice_top = 0; return; }
    g_choice = CLAMP(g_choice, 0, n - 1);
    if (g_choice < g_choice_top) g_choice_top = g_choice;
    if (g_choice >= g_choice_top + VISIBLE_ROWS) g_choice_top = g_choice - VISIBLE_ROWS + 1;
    if (g_choice_top > n - VISIBLE_ROWS) g_choice_top = SDL_max(0, n - VISIBLE_ROWS);
}

static bool on_lg_launched(LSHandle *h, LSMessage *msg, void *unused) {
    (void)h; (void)unused;
    Json *j = json_tokener_parse(LSMessageGetPayload(msg));
    if (jbool(j, "returnValue")) g_running = false;
    else set_status(T("Не вдалося відкрити меню LG", "Не удалось открыть меню LG", "Failed to open LG Settings"), true);
    if (j) json_object_put(j);
    return true;
}

static void open_lg_settings(void) {
    set_status(T("Відкриваю меню LG…", "Открываю меню LG…", "Opening LG Settings…"), false);
    if (!LSCallOneReply(g_bus, "luna://com.webos.applicationManager/launch",
                        "{\"id\":\"com.palm.app.settings\"}", on_lg_launched, NULL, NULL, NULL)) {
        set_status(T("Не вдалося відкрити меню LG", "Не удалось открыть меню LG", "Failed to open LG Settings"), true);
    }
}

static void render(void);

static void load_group(int idx, int next_mode, const char *feedback, bool fb_err) {
    char prior_key[96] = "";
    if (g_group == idx && cur_item()) {
        snprintf(prior_key, sizeof prior_key, "%s", jstr(cur_item(), "key"));
    }
    g_group = idx;
    g_tab = idx;
    g_mode = M_NAV;
    set_status(T("Зчитую налаштування…", "Загрузка настроек…", "Loading settings…"), false);
    render();

    char path[128];
    snprintf(path, sizeof path, "/api/settings/panel?group=%s", GROUP_IDS[idx]);
    Json *res = local_http_json("GET", path, NULL, NULL, 7000);
    if (res && jbool(res, "ok") && jlen(jget(res, "items")) > 0) {
        if (g_panel) json_object_put(g_panel);
        g_panel = res;
        g_row = 0;
        if (*prior_key) {
            for (int i = 0; i < items_count(); i++) {
                if (!strcmp(jstr(jat(items_arr(), i), "key"), prior_key)) { g_row = i; break; }
            }
        }
        clamp_row_scroll();
        g_mode = next_mode;
        set_status(feedback ? feedback : "", fb_err);
    } else {
        if (res) json_object_put(res);
        if (g_panel) { json_object_put(g_panel); g_panel = NULL; }
        g_row = 0; g_row_top = 0;
        g_mode = M_NAV;
        set_status(T("Параметри недоступні. Натисни OK, щоб повторити.",
                     "Параметры недоступны. Нажмите OK для повтора.",
                     "Settings unavailable. Press OK to retry."), true);
    }
}

static void enter_edit(void) {
    Json *it = cur_item();
    if (!it) return;
    set_status("", false);
    if (!strcmp(jstr(it, "type"), "range")) {
        g_range_min  = (int)jnum(it, "min");
        g_range_max  = (int)jnum(it, "max");
        g_range_step = (int)jnum(it, "step");
        if (g_range_step <= 0) g_range_step = 1;
        g_range_val  = (int)jnum(it, "value");
        g_mode = M_RANGE;
    } else {
        Json *opts = jget(it, "options");
        int n = jlen(opts);
        const char *curv = jstr(it, "value");
        g_choice = 0;
        for (int i = 0; i < n; i++) {
            if (!strcmp(jstr(jat(opts, i), "value"), curv)) { g_choice = i; break; }
        }
        g_choice_top = 0;
        clamp_choice_scroll(n);
        g_mode = M_CHOICES;
    }
    g_dirty = true;
}

static void save_choice_value(const char *val) {
    Json *it = cur_item();
    if (!it || !val) return;
    if (!strcmp(jstr(it, "value"), val)) { g_mode = M_ROWS; g_dirty = true; return; }

    const char *key = jstr(it, "key");
    bool is_sound = !strcmp(key, "soundOutput");
    set_status(T("Застосовую…", "Применяю…", "Applying…"), false);
    render();

    Json *body = json_object_new_object();
    json_object_object_add(body, "key", json_object_new_string(key));
    json_object_object_add(body, "value", json_object_new_string(val));
    const char *payload = json_object_to_json_string_ext(body, 0);

    char path[128];
    snprintf(path, sizeof path, "/api/settings/panel?group=%s", GROUP_IDS[g_group]);
    Json *res = local_http_json("POST", path, APP_ID, payload, 7000);
    json_object_put(body);

    bool ok = res && jbool(res, "ok");
    if (res) json_object_put(res);
    if (ok && is_sound) usleep(850000);
    load_group(g_group, M_ROWS, ok ? "" : T("ТВ не підтвердив зміну", "ТВ не подтвердил изменение", "TV did not confirm change"), !ok);
}

static void save_range_value(int val) {
    Json *it = cur_item();
    if (!it) return;
    if ((int)jnum(it, "value") == val) { g_mode = M_ROWS; g_dirty = true; return; }

    const char *key = jstr(it, "key");
    set_status(T("Застосовую…", "Применяю…", "Applying…"), false);
    render();

    Json *body = json_object_new_object();
    json_object_object_add(body, "key", json_object_new_string(key));
    json_object_object_add(body, "value", json_object_new_int64(val));
    const char *payload = json_object_to_json_string_ext(body, 0);

    char path[128];
    snprintf(path, sizeof path, "/api/settings/panel?group=%s", GROUP_IDS[g_group]);
    Json *res = local_http_json("POST", path, APP_ID, payload, 7000);
    json_object_put(body);

    bool ok = res && jbool(res, "ok");
    if (res) json_object_put(res);
    load_group(g_group, M_ROWS, ok ? "" : T("ТВ не підтвердив зміну", "ТВ не подтвердил изменение", "TV did not confirm change"), !ok);
}

static void choose_section(int idx) {
    if (idx == 4) { open_lg_settings(); return; }
    if (idx == g_group && g_mode == M_NAV && items_count() > 0) {
        g_mode = M_ROWS;
        g_dirty = true;
    } else {
        load_group(idx, M_ROWS, "", false);
    }
}

static void go_back(void) {
    if (g_mode == M_NAV) g_running = false;
    else if (g_mode == M_ROWS) { g_tab = g_group; g_mode = M_NAV; g_dirty = true; }
    else { g_mode = M_ROWS; g_dirty = true; }
}

static const char *option_label(Json *it) {
    const char *val = jstr(it, "value");
    Json *opts = jget(it, "options");
    int n = jlen(opts);
    for (int i = 0; i < n; i++) {
        Json *o = jat(opts, i);
        if (!strcmp(jstr(o, "value"), val)) {
            const char *lbl = jstr(o, "label");
            if (*lbl) return lbl;
        }
    }
    return *val ? val : "—";
}

static void render(void) {
    SDL_SetRenderDrawBlendMode(g_ren, SDL_BLENDMODE_NONE);
    SDL_SetRenderDrawColor(g_ren, RGB(C_BG), 255);
    SDL_RenderClear(g_ren);

    // Header
    ui_text(T("Налаштування", "Настройки", "Settings"), 4, 88, 88, 600, -1, C_WHITE);
    ui_rbox_border(BTN_LANG.x, BTN_LANG.y, BTN_LANG.w, BTN_LANG.h, 16, C_BORDER, C_SURFACE, 1);
    ui_text(T("Мова: UK", "Язык: RU", "Lang: EN"), 1, BTN_LANG.x + BTN_LANG.w / 2, BTN_LANG.y + 33, 120, 0, C_LILAC);
    ui_rbox_border(BTN_REFRESH.x, BTN_REFRESH.y, BTN_REFRESH.w, BTN_REFRESH.h, 16, C_BORDER, C_SURFACE, 1);
    ui_text(T("Оновити", "Обновить", "Refresh"), 1, BTN_REFRESH.x + BTN_REFRESH.w / 2, BTN_REFRESH.y + 33, 140, 0, C_WHITE);
    ui_rbox_border(BTN_EXIT.x, BTN_EXIT.y, BTN_EXIT.w, BTN_EXIT.h, 16, C_BORDER, C_SURFACE, 1);
    ui_text("×", 3, BTN_EXIT.x + 33, BTN_EXIT.y + 31, 50, 0, C_WHITE);

    // Left Sidebar
    for (int i = 0; i < 5; i++) {
        SDL_Rect rc = nav_rect(i);
        bool focused = (g_mode == M_NAV && g_tab == i);
        bool active  = (i < 4 && g_group == i);
        if (focused) {
            ui_rbox_border(rc.x, rc.y, rc.w, rc.h, 16, C_WHITE, 0x2a2947, 2);
        } else if (active) {
            ui_rbox(rc.x, rc.y, rc.w, rc.h, 16, 0x23223b);
        } else if (i == 4) {
            ui_rbox_border(rc.x, rc.y, rc.w, rc.h, 16, C_BORDER, 0x12131c, 1);
        }
        int col = focused ? C_WHITE : (active ? C_LILAC : C_GREY);
        if (i < 4) {
            char num[8];
            snprintf(num, sizeof num, "%d", i + 1);
            ui_rbox(rc.x + 18, rc.y + 21, 34, 34, 8, active || focused ? 0x3b3870 : 0x1c1d2a);
            ui_text(num, 0, rc.x + 35, rc.y + 38, 30, 0, active || focused ? C_WHITE : C_GREY);
            ui_text(group_label_i18n(i), 2, rc.x + 68, rc.y + 38, rc.w - 86, -1, col);
        } else {
            char lgb[96];
            snprintf(lgb, sizeof lgb, "↗  %s", group_label_i18n(4));
            ui_text(lgb, 2, rc.x + 24, rc.y + 38, rc.w - 48, -1, focused ? C_WHITE : C_GREY);
        }
    }

    // Vertical divider
    ui_rect(592, 184, 2, 756, 0x222332, 255);

    // Right Pane Header
    const char *heading = (g_mode == M_CHOICES || g_mode == M_RANGE) && cur_item()
                              ? jstr(cur_item(), "label")
                              : group_label_i18n(g_group);
    ui_text(heading, 3, 646, 206, 980, -1, C_WHITE);

    char cnt[32] = "";
    if (g_mode == M_ROWS && items_count() > 0) snprintf(cnt, sizeof cnt, "%d / %d", g_row + 1, items_count());
    else if (g_mode == M_CHOICES && cur_item()) {
        int n = jlen(jget(cur_item(), "options"));
        if (n > 0) snprintf(cnt, sizeof cnt, "%d / %d", g_choice + 1, n);
    }
    if (*cnt) ui_text(cnt, 1, 1830, 206, 180, 1, C_GREY);

    // Right Pane Body
    if (g_mode == M_RANGE && cur_item()) {
        char val_txt[32];
        snprintf(val_txt, sizeof val_txt, "%d", g_range_val);
        ui_rbox_border(646, 280, 1184, 540, 22, C_BORDER, C_CARD, 2);
        ui_text(val_txt, 4, 1238, 420, 400, 0, C_WHITE);

        char bounds[64];
        snprintf(bounds, sizeof bounds, "%d … %d", g_range_min, g_range_max);
        ui_text(bounds, 1, 1238, 490, 300, 0, C_GREY);

        ui_rbox(BTN_MINUS.x, BTN_MINUS.y, BTN_MINUS.w, BTN_MINUS.h, 16, 0x222334);
        ui_text("−", 4, BTN_MINUS.x + BTN_MINUS.w / 2, BTN_MINUS.y + BTN_MINUS.h / 2 - 2, 60, 0, C_WHITE);

        ui_rbox(SLIDER_BAR.x, SLIDER_BAR.y, SLIDER_BAR.w, SLIDER_BAR.h, 14, 0x26283a);
        int span = g_range_max - g_range_min;
        int fw = span > 0 ? (int)((long long)SLIDER_BAR.w * CLAMP(g_range_val - g_range_min, 0, span) / span) : 0;
        if (fw > 0) ui_rbox(SLIDER_BAR.x, SLIDER_BAR.y, fw < 24 ? 24 : fw, SLIDER_BAR.h, 14, C_ACCENT);

        ui_rbox(BTN_PLUS.x, BTN_PLUS.y, BTN_PLUS.w, BTN_PLUS.h, 16, 0x222334);
        ui_text("+", 4, BTN_PLUS.x + BTN_PLUS.w / 2, BTN_PLUS.y + BTN_PLUS.h / 2 - 2, 60, 0, C_WHITE);

        ui_rbox(BTN_APPLY.x, BTN_APPLY.y, BTN_APPLY.w, BTN_APPLY.h, 18, C_WHITE);
        ui_text(T("Застосувати", "Применить", "Apply"), 2, BTN_APPLY.x + BTN_APPLY.w / 2, BTN_APPLY.y + BTN_APPLY.h / 2, 260, 0, C_INK);
    } else if (g_mode == M_CHOICES && cur_item()) {
        Json *opts = jget(cur_item(), "options");
        int n = jlen(opts);
        const char *saved = jstr(cur_item(), "value");
        for (int s = 0; s < VISIBLE_ROWS && g_choice_top + s < n; s++) {
            int i = g_choice_top + s;
            Json *o = jat(opts, i);
            SDL_Rect rc = row_rect(s);
            bool on = (i == g_choice);
            bool chosen = !strcmp(jstr(o, "value"), saved);
            if (on) ui_rbox_border(rc.x, rc.y, rc.w, rc.h, 16, C_WHITE, 0x232438, 2);
            else ui_rbox(rc.x, rc.y, rc.w, rc.h, 16, C_ROW);

            ui_text(jstr(o, "label"), 2, rc.x + 28, rc.y + 41, rc.w - 160, -1, C_WHITE);
            if (chosen) ui_text(T("✓  Активно", "✓  Активно", "✓  Active"), 1, rc.x + rc.w - 28, rc.y + 41, 180, 1, C_LILAC);
        }
        if (n > VISIBLE_ROWS) {
            int h = SDL_max(40, 658 * VISIBLE_ROWS / n);
            ui_rbox(1852, 260, 6, 658, 3, 0x222332);
            ui_rbox(1852, 260 + (658 - h) * g_choice_top / (n - VISIBLE_ROWS), 6, h, 3, C_LILAC);
        }
    } else {
        int n = items_count();
        for (int s = 0; s < VISIBLE_ROWS && g_row_top + s < n; s++) {
            int i = g_row_top + s;
            Json *it = jat(items_arr(), i);
            SDL_Rect rc = row_rect(s);
            bool on = (g_mode == M_ROWS && i == g_row);
            if (on) ui_rbox_border(rc.x, rc.y, rc.w, rc.h, 16, C_WHITE, 0x202133, 2);
            else ui_rbox(rc.x, rc.y, rc.w, rc.h, 16, C_ROW);

            ui_text(jstr(it, "label"), 2, rc.x + 28, rc.y + 41, 680, -1, C_WHITE);

            if (!strcmp(jstr(it, "type"), "range")) {
                int mn = (int)jnum(it, "min"), mx = (int)jnum(it, "max"), v = (int)jnum(it, "value");
                int span = mx - mn;
                int bx = rc.x + rc.w - 340, bw = 200;
                ui_rbox(bx, rc.y + 37, bw, 8, 4, 0x2c2e42);
                int fw = span > 0 ? (int)((long long)bw * CLAMP(v - mn, 0, span) / span) : 0;
                if (fw > 0) ui_rbox(bx, rc.y + 37, fw < 8 ? 8 : fw, 8, 4, C_LILAC);
                char num[24];
                snprintf(num, sizeof num, "%d  ›", v);
                ui_text(num, 2, rc.x + rc.w - 26, rc.y + 41, 120, 1, C_LILAC);
            } else {
                char val_buf[160];
                snprintf(val_buf, sizeof val_buf, "%s  ›", option_label(it));
                ui_text(val_buf, 2, rc.x + rc.w - 26, rc.y + 41, 440, 1, C_LILAC);
            }
        }
        if (n > VISIBLE_ROWS) {
            int h = SDL_max(40, 658 * VISIBLE_ROWS / n);
            ui_rbox(1852, 260, 6, 658, 3, 0x222332);
            ui_rbox(1852, 260 + (658 - h) * g_row_top / (n - VISIBLE_ROWS), 6, h, 3, C_LILAC);
        }
    }

    // Footer
    ui_rect(88, 956, 1744, 1, 0x242535, 255);
    const char *hint = g_mode == M_NAV
        ? T("▲ ▼  Розділ     OK  Відкрити     1–4  Розділи     0  Мова     Назад  Закрити",
            "▲ ▼  Раздел     OK  Открыть     1–4  Разделы     0  Язык     Назад  Закрыть",
            "▲ ▼  Section     OK  Open     1–4  Sections     0  Language     Back  Close")
        : g_mode == M_ROWS
        ? T("▲ ▼  Параметр     OK  Змінити     ◀  До розділів",
            "▲ ▼  Параметр     OK  Изменить     ◀  К разделам",
            "▲ ▼  Setting     OK  Edit     ◀  Sections")
        : g_mode == M_CHOICES
        ? T("▲ ▼  Вибрати     OK  Застосувати     Назад  Скасувати",
            "▲ ▼  Выбрать     OK  Применить     Назад  Отмена",
            "▲ ▼  Select     OK  Apply     Back  Cancel")
        : T("◀ ▶  Крок     ▲ ▼  ×10     OK  Застосувати     Назад  Скасувати",
            "◀ ▶  Шаг     ▲ ▼  ×10     OK  Применить     Назад  Отмена",
            "◀ ▶  Step     ▲ ▼  ×10     OK  Apply     Back  Cancel");
    ui_text(hint, 0, 88, 1004, 1280, -1, C_GREY);
    if (*g_status) {
        ui_text(g_status, 1, 1832, 1004, 540, 1, g_status_err ? C_RED : C_LILAC);
    }

    SDL_RenderPresent(g_ren);
    g_dirty = false;
}

static void handle_mouse(int x, int y, bool click) {
    if (click) {
        if (pt_in(BTN_EXIT, x, y)) { g_running = false; return; }
        if (pt_in(BTN_LANG, x, y)) { ui_set_lang(g_lang + 1); ui_clear_labels(); load_group(g_group, g_mode == M_NAV ? M_NAV : M_ROWS, "", false); return; }
        if (pt_in(BTN_REFRESH, x, y)) { load_group(g_group, M_ROWS, "", false); return; }
    }
    for (int i = 0; i < 5; i++) {
        if (pt_in(nav_rect(i), x, y)) {
            if (click) choose_section(i);
            else if (g_mode == M_NAV && g_tab != i) { g_tab = i; g_dirty = true; }
            return;
        }
    }
    if (g_mode == M_RANGE) {
        if (!click) return;
        if (pt_in(BTN_MINUS, x, y)) { g_range_val = CLAMP(g_range_val - g_range_step, g_range_min, g_range_max); g_dirty = true; }
        else if (pt_in(BTN_PLUS, x, y)) { g_range_val = CLAMP(g_range_val + g_range_step, g_range_min, g_range_max); g_dirty = true; }
        else if (pt_in((SDL_Rect){SLIDER_BAR.x, SLIDER_BAR.y - 24, SLIDER_BAR.w, SLIDER_BAR.h + 48}, x, y)) {
            double f = (double)(x - SLIDER_BAR.x) / (double)SLIDER_BAR.w;
            int raw = g_range_min + (int)llround(f * (g_range_max - g_range_min));
            raw = g_range_min + ((raw - g_range_min + g_range_step / 2) / g_range_step) * g_range_step;
            g_range_val = CLAMP(raw, g_range_min, g_range_max);
            g_dirty = true;
        } else if (pt_in(BTN_APPLY, x, y)) {
            save_range_value(g_range_val);
        }
        return;
    }
    for (int s = 0; s < VISIBLE_ROWS; s++) {
        if (pt_in(row_rect(s), x, y)) {
            if (g_mode == M_CHOICES && cur_item()) {
                int idx = g_choice_top + s;
                Json *opts = jget(cur_item(), "options");
                if (idx < jlen(opts)) {
                    g_choice = idx;
                    g_dirty = true;
                    if (click) save_choice_value(jstr(jat(opts, idx), "value"));
                }
            } else {
                int idx = g_row_top + s;
                if (idx < items_count()) {
                    g_mode = M_ROWS;
                    g_row = idx;
                    g_dirty = true;
                    if (click) enter_edit();
                }
            }
            return;
        }
    }
}

static void handle_key(KeyLG e) {
    SDL_Keycode k = e.keysym.sym;
    if (is_back_key(e)) { if (!e.repeat) go_back(); return; }
    if (!e.repeat && (k == SDLK_0 || k == SDLK_KP_0)) { ui_set_lang(g_lang + 1); ui_clear_labels(); load_group(g_group, g_mode == M_NAV ? M_NAV : M_ROWS, "", false); return; }
    if (!e.repeat && k >= SDLK_1 && k <= SDLK_4) { choose_section(k - SDLK_1); return; }
    if (!e.repeat && k >= SDLK_KP_1 && k <= SDLK_KP_4) { choose_section(k - SDLK_KP_1); return; }

    bool ok = is_ok_key(e);
    if (g_mode == M_RANGE) {
        if (ok && !e.repeat) { save_range_value(g_range_val); return; }
        int delta = 0;
        if (k == SDLK_LEFT) delta = -g_range_step;
        else if (k == SDLK_RIGHT) delta = g_range_step;
        else if (k == SDLK_UP) delta = g_range_step * 10;
        else if (k == SDLK_DOWN) delta = -g_range_step * 10;
        if (delta) { g_range_val = CLAMP(g_range_val + delta, g_range_min, g_range_max); g_dirty = true; }
    } else if (g_mode == M_NAV) {
        if ((ok || k == SDLK_RIGHT) && !e.repeat) choose_section(g_tab);
        else if (k == SDLK_UP)   { g_tab = (g_tab + 4) % 5; g_dirty = true; }
        else if (k == SDLK_DOWN) { g_tab = (g_tab + 1) % 5; g_dirty = true; }
    } else if (g_mode == M_ROWS) {
        if (k == SDLK_LEFT) { g_tab = g_group; g_mode = M_NAV; g_dirty = true; }
        else if ((ok || k == SDLK_RIGHT) && !e.repeat) enter_edit();
        else if (k == SDLK_UP)   { g_row = (g_row + items_count() - 1) % SDL_max(1, items_count()); clamp_row_scroll(); g_dirty = true; }
        else if (k == SDLK_DOWN) { g_row = (g_row + 1) % SDL_max(1, items_count()); clamp_row_scroll(); g_dirty = true; }
    } else if (g_mode == M_CHOICES && cur_item()) {
        Json *opts = jget(cur_item(), "options");
        int n = jlen(opts);
        if (n <= 0) return;
        if (ok && !e.repeat) save_choice_value(jstr(jat(opts, g_choice), "value"));
        else if (k == SDLK_UP)   { g_choice = (g_choice + n - 1) % n; clamp_choice_scroll(n); g_dirty = true; }
        else if (k == SDLK_DOWN) { g_choice = (g_choice + 1) % n; clamp_choice_scroll(n); g_dirty = true; }
    }
}

static void handle_event(SDL_Event *e) {
    switch (e->type) {
    case SDL_QUIT:
    case SDL_APP_TERMINATING:
        g_running = false;
        break;
    case SDL_APP_DIDENTERFOREGROUND:
        ui_fetch_lang();
        load_group(g_group, M_NAV, "", false);
        break;
    case SDL_WINDOWEVENT:
        if (e->window.event == SDL_WINDOWEVENT_CLOSE) g_running = false;
        else g_dirty = true;
        break;
    case SDL_RENDER_DEVICE_RESET:
        ui_clear_labels();
        g_dirty = true;
        break;
    case SDL_MOUSEMOTION:
        handle_mouse(e->motion.x, e->motion.y, false);
        break;
    case SDL_MOUSEBUTTONDOWN:
        if (e->button.button == SDL_BUTTON_LEFT) handle_mouse(e->button.x, e->button.y, true);
        break;
    case SDL_MOUSEWHEEL:
        if (g_mode == M_ROWS && items_count() > 0) {
            g_row = CLAMP(g_row - e->wheel.y, 0, items_count() - 1);
            clamp_row_scroll();
            g_dirty = true;
        } else if (g_mode == M_CHOICES && cur_item()) {
            int n = jlen(jget(cur_item(), "options"));
            if (n > 0) { g_choice = CLAMP(g_choice - e->wheel.y, 0, n - 1); clamp_choice_scroll(n); g_dirty = true; }
        }
        break;
    case SDL_KEYDOWN: {
        KeyLG k;
        memcpy(&k, e, sizeof k);
        handle_key(k);
        break;
    }
    }
}

int main(int argc, char **argv) {
    (void)argc; (void)argv;
    if (!ui_init(APP_ID, false)) return 1;

    ui_fetch_lang();
    load_group(0, M_NAV, "", false);

    while (g_running) {
        while (g_main_context_iteration(g_ctx, 0)) {}
        if (g_dirty) render();

        SDL_Event e;
        if (SDL_WaitEventTimeout(&e, 250)) {
            do { handle_event(&e); } while (g_running && SDL_PollEvent(&e));
        }
    }

    if (g_panel) json_object_put(g_panel);
    ui_shutdown();
    return 0;
}
