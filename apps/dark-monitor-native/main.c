#include "../dark-native-common/dark_ui.h"

#define APP_ID "com.deku.darkmonitor"

static bool g_running = true;
static bool g_dirty = true;
static bool g_pinned = false;
static Uint32 g_expire_at = 0;
static Uint32 g_next_poll = 0;

static bool g_has_data = false;
static int g_cpu = -1;
static int g_ram_used = 0, g_ram_total = 0;
static double g_down = -1.0, g_up = 0.0;
static char g_video[160] = "Вимірюю…";

static const SDL_Rect CARD = {1416, 56, 444, 512};
static const SDL_Rect CLOSE_BTN = {1796, 72, 48, 48};

static void arm_timeout(void) {
    g_expire_at = g_pinned ? 0 : (SDL_GetTicks() + 60000);
    g_dirty = true;
}

static void poll_monitor(void) {
    Json *d = local_http_json("GET", "/api/monitor", NULL, NULL, 3000);
    if (!d || !jbool(d, "ok")) {
        g_has_data = false;
        snprintf(g_video, sizeof g_video, "%s", T("Немає даних", "Нет данных", "No data"));
        if (d) json_object_put(d);
        g_dirty = true;
        return;
    }

    g_has_data = true;
    int total = (int)jnum(d, "total");
    int avail = (int)jnum(d, "available");
    g_ram_total = total;
    g_ram_used = total > avail ? (total - avail) : 0;

    Json *rates = jget(d, "rates");
    if (rates && json_object_get_type(rates) == 4) {
        g_cpu = (int)jnum(rates, "cpu");
        g_down = jdbl(rates, "down");
        g_up = jdbl(rates, "up");
    } else {
        g_cpu = -1;
        g_down = -1.0;
    }

    Json *v = jget(d, "video");
    if (v && json_object_get_type(v) == 4) {
        const char *src = jstr(v, "source");
        int w = (int)jnum(v, "width");
        int h = (int)jnum(v, "height");
        int fps = (int)jnum(v, "fps");
        char out[160] = "";
        if (*src) snprintf(out, sizeof out, "%s", src);
        if (w > 0 && h > 0) {
            size_t l = strlen(out);
            snprintf(out + l, sizeof out - l, "%s%d×%d", l ? " · " : "", w, h);
        }
        if (fps > 0) {
            size_t l = strlen(out);
            snprintf(out + l, sizeof out - l, "%s%d FPS", l ? " · " : "", fps);
        }
        snprintf(g_video, sizeof g_video, "%s", *out ? out : T("Неактивний", "Неактивен", "Inactive"));
    } else {
        snprintf(g_video, sizeof g_video, "%s",
                 jbool(d, "videoKnown") ? T("Неактивний", "Неактивен", "Inactive")
                                        : T("Немає даних", "Нет данных", "No data"));
    }

    json_object_put(d);
    g_dirty = true;
}

static void draw_bar(int x, int y, int w, int h, int val, int maxv) {
    ui_rbox(x, y, w, h, h / 2, 0x262838);
    if (maxv > 0 && val > 0) {
        int fw = (int)((long long)w * CLAMP(val, 0, maxv) / maxv);
        if (fw < h) fw = h;
        if (fw > w) fw = w;
        ui_rbox(x, y, fw, h, h / 2, C_LILAC);
    }
}

static void render(void) {
    SDL_SetRenderDrawBlendMode(g_ren, SDL_BLENDMODE_NONE);
    SDL_SetRenderDrawColor(g_ren, 0, 0, 0, 0);
    SDL_RenderClear(g_ren);

    ui_rbox_border(CARD.x, CARD.y, CARD.w, CARD.h, 24, 0x2c2e42, C_CARD, 2);

    int lx = CARD.x + 32;
    int bw = CARD.w - 64;
    char buf[128];

    ui_text("DARK MONITOR", 2, lx, CARD.y + 42, 300, -1, C_WHITE);
    ui_rbox(CLOSE_BTN.x, CLOSE_BTN.y, CLOSE_BTN.w, CLOSE_BTN.h, 12, 0x1d1f2e);
    ui_text("×", 3, CLOSE_BTN.x + CLOSE_BTN.w / 2, CLOSE_BTN.y + CLOSE_BTN.h / 2 - 2, 40, 0, C_WHITE);

    // Section 1: CPU
    int y = CARD.y + 88;
    ui_rect(lx, y, bw, 1, 0x2a2c3c, 255);
    ui_text(T("Процесор", "Процессор", "CPU"), 1, lx, y + 24, bw, -1, C_GREY);
    if (!g_has_data) snprintf(buf, sizeof buf, "%s", T("Немає даних", "Нет данных", "No data"));
    else if (g_cpu < 0) snprintf(buf, sizeof buf, "%s", T("Вимірюю…", "Измеряю…", "Measuring…"));
    else snprintf(buf, sizeof buf, "%d %%", g_cpu);
    ui_text(buf, 2, lx, y + 58, bw, -1, C_WHITE);
    draw_bar(lx, y + 82, bw, 10, g_cpu >= 0 ? g_cpu : 0, 100);

    // Section 2: RAM
    y += 108;
    ui_rect(lx, y, bw, 1, 0x2a2c3c, 255);
    ui_text(T("ОЗП · зайнято / усього", "ОЗУ · занято / всего", "RAM · used / total"), 1, lx, y + 24, bw, -1, C_GREY);
    if (g_has_data && g_ram_total > 0)
        snprintf(buf, sizeof buf, "%d / %d %s", g_ram_used, g_ram_total, T("МіБ", "МиБ", "MiB"));
    else snprintf(buf, sizeof buf, "—");
    ui_text(buf, 2, lx, y + 58, bw, -1, C_WHITE);
    draw_bar(lx, y + 82, bw, 10, g_ram_used, g_ram_total);

    // Section 3: Network
    y += 108;
    ui_rect(lx, y, bw, 1, 0x2a2c3c, 255);
    ui_text(T("Мережа · Wi-Fi + Ethernet", "Сеть · Wi-Fi + Ethernet", "Network · Wi-Fi + Ethernet"), 1, lx, y + 24, bw, -1, C_GREY);
    if (!g_has_data) snprintf(buf, sizeof buf, "%s", T("Немає даних", "Нет данных", "No data"));
    else if (g_down < 0.0) snprintf(buf, sizeof buf, "%s", T("Вимірюю…", "Измеряю…", "Measuring…"));
    else snprintf(buf, sizeof buf, "↓ %.2f   ↑ %.2f %s", g_down, g_up, T("Мбіт/с", "Мбит/с", "Mbps"));
    ui_text(buf, 2, lx, y + 58, bw, -1, C_WHITE);

    // Section 4: Video Output
    y += 88;
    ui_rect(lx, y, bw, 1, 0x2a2c3c, 255);
    ui_text(T("Відеовихід MAIN", "Видеовыход MAIN", "Video Output MAIN"), 1, lx, y + 24, bw, -1, C_GREY);
    ui_text(g_video, 2, lx, y + 58, bw, -1, C_WHITE);

    // Footer hint
    const char *note = g_pinned
        ? T("Закріплено · Назад — закрити", "Закреплено · Назад — закрыть", "Pinned · Back — close")
        : T("OK — закріпити · Назад — закрити", "OK — закрепить · Назад — закрыть", "OK — pin · Back — close");
    ui_text(note, 0, lx, CARD.y + CARD.h - 26, bw, -1, C_LILAC);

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
        g_next_poll = 0;
        break;
    case SDL_WINDOWEVENT:
        if (e->window.event == SDL_WINDOWEVENT_CLOSE || e->window.event == SDL_WINDOWEVENT_HIDDEN) g_running = false;
        else g_dirty = true;
        break;
    case SDL_RENDER_DEVICE_RESET:
        ui_clear_labels();
        g_dirty = true;
        break;
    case SDL_MOUSEBUTTONDOWN:
        if (e->button.button == SDL_BUTTON_LEFT) {
            if (pt_in(CLOSE_BTN, e->button.x, e->button.y) || !pt_in(CARD, e->button.x, e->button.y)) {
                g_running = false;
            } else {
                g_pinned = !g_pinned;
                arm_timeout();
            }
        }
        break;
    case SDL_KEYDOWN: {
        KeyLG k;
        memcpy(&k, e, sizeof k);
        if (k.repeat) break;
        if (is_back_key(k)) g_running = false;
        else if (is_ok_key(k)) {
            g_pinned = !g_pinned;
            arm_timeout();
        }
        break;
    }
    }
}

int main(int argc, char **argv) {
    (void)argc; (void)argv;
    if (!ui_init(APP_ID, true)) return 1;

    ui_fetch_lang();
    arm_timeout();
    poll_monitor();
    g_next_poll = SDL_GetTicks() + 1100;

    while (g_running) {
        while (g_main_context_iteration(g_ctx, 0)) {}
        Uint32 now = SDL_GetTicks();
        if (g_expire_at && SDL_TICKS_PASSED(now, g_expire_at)) {
            g_running = false;
            break;
        }
        if (SDL_TICKS_PASSED(now, g_next_poll)) {
            poll_monitor();
            g_next_poll = SDL_GetTicks() + 2000;
        }
        if (g_dirty) render();

        SDL_Event e;
        if (SDL_WaitEventTimeout(&e, 250)) {
            do { handle_event(&e); } while (g_running && SDL_PollEvent(&e));
        }
    }

    ui_shutdown();
    return 0;
}
