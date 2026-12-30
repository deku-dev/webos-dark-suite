package com.deku.lgremote;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity implements SensorEventListener {
    private static final int APP_VERSION_CODE = 8;
    private static final String APP_VERSION_NAME = "1.6.0";
    private static final String DEFAULT_TV_IP = "192.168.1.100";
    private static final int TV_PORT = 8888;
    private static final int TV_UDP_PORT = 8889;
    // Replace with your LG TV Wi-Fi / Ethernet MAC address(es) for Wake-on-LAN
    private static final String[] TV_MACS = {"00:00:00:00:00:00"};
    private static final String PREFS = "lg_remote_prefs";

    private WebView webView;
    private SharedPreferences prefs;
    private SensorManager sensorManager;
    private Sensor rotVecSensor;
    private Sensor gyroSensor;
    private DatagramSocket udpSock;
    private volatile InetAddress tvAddr;

    private volatile boolean gyroEnabled = false;
    private volatile float gyroSensitivity = 1.0f;

    // Precision Laser-Pointer state (Orthonormal Tangent Plane + 1-Euro Filter)
    private final float[] rotMatrix = new float[9];
    private boolean hasPrevVec = false;
    private final float[] previous = new float[9];
    private boolean comfort = true;
    private boolean hybrid = false;
    private final HybridMotion wrist = new HybridMotion();
    private long gyroStartNs = 0L;
    private long lastSensorNs = 0L;
    private long lastGyroSendNs = 0L;
    private float remX = 0f;
    private float remY = 0f;

    // 1-Euro Filter state for X and Y angular velocities
    private float fVx = 0f, fVy = 0f;
    private float fDvx = 0f, fDvy = 0f;
    private float lastRawVx = 0f, lastRawVy = 0f;

    private final ExecutorService io = Executors.newCachedThreadPool();
    private final ExecutorService udpExec = Executors.newSingleThreadExecutor();
    private final Handler ui = new Handler(Looper.getMainLooper());
    private boolean showingOffline = false;
    private final Runnable offlineTimeout = () -> {
        if (!showingOffline) {
            webView.stopLoading();
            showOfflinePage();
        }
    };
    private long lastBackPress = 0;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);

        sensorManager = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager != null) {
            rotVecSensor = sensorManager.getDefaultSensor(Sensor.TYPE_GAME_ROTATION_VECTOR);
            if (rotVecSensor == null) {
                rotVecSensor = sensorManager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
            }
            gyroSensor = sensorManager.getDefaultSensor(Sensor.TYPE_GYROSCOPE);
        }
        resolveTvAddress();

        Window w = getWindow();
        w.setStatusBarColor(Color.parseColor("#070709"));
        w.setNavigationBarColor(Color.parseColor("#070709"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#070709"));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);

        webView.addJavascriptInterface(new NativeBridge(), "AndroidBridge");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                if (!showingOffline && url != null && url.startsWith(getBaseUrl() + "/")) {
                    ui.removeCallbacks(offlineTimeout);
                    showingOffline = false;
                    checkApkUpdate();
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) {
                    stopGyroInternal();
                    showOfflinePage();
                }
            }
        });

        setContentView(webView);
        loadRemoteUi();
    }

    @Override
    protected void onPause() {
        super.onPause();
        // Always pause gyro when screen turns off or app goes background (saves battery!)
        if (gyroEnabled && sensorManager != null) {
            sensorManager.unregisterListener(this);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (showingOffline) {
            loadRemoteUi();
        } else if (gyroEnabled && sensorManager != null) {
            registerGyroSensors();
        }
    }

    @Override
    protected void onDestroy() {
        ui.removeCallbacks(offlineTimeout);
        ++wakeAttempt;
        stopGyroInternal();
        if (udpSock != null && !udpSock.isClosed()) {
            udpSock.close();
        }
        super.onDestroy();
    }

    private void resolveTvAddress() {
        udpExec.execute(() -> {
            try {
                tvAddr = InetAddress.getByName(getTvIp());
                if (udpSock == null || udpSock.isClosed()) {
                    udpSock = new DatagramSocket();
                }
            } catch (Exception ignored) {}
        });
    }

    private void sendUdpPointer(final String payload) {
        udpExec.execute(() -> {
            try {
                if (udpSock == null || udpSock.isClosed()) udpSock = new DatagramSocket();
                if (tvAddr == null) tvAddr = InetAddress.getByName(getTvIp());
                byte[] data = payload.getBytes(StandardCharsets.US_ASCII);
                udpSock.send(new DatagramPacket(data, data.length, tvAddr, TV_UDP_PORT));
            } catch (Exception ignored) {}
        });
    }

    private void registerGyroSensors() {
        if (sensorManager == null) return;
        if (rotVecSensor != null) {
            sensorManager.registerListener(this, rotVecSensor, SensorManager.SENSOR_DELAY_FASTEST);
        } else if (gyroSensor != null) {
            sensorManager.registerListener(this, gyroSensor, SensorManager.SENSOR_DELAY_FASTEST);
        }
    }

    private static float lowPassAlpha(float dt, float cutoffHz) {
        float tau = 1.0f / (float) (2.0 * Math.PI * cutoffHz);
        return 1.0f / (1.0f + tau / dt);
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (!gyroEnabled) return;
        int type = event.sensor.getType();
        boolean raw = type == Sensor.TYPE_GYROSCOPE;
        if (!raw && type != Sensor.TYPE_GAME_ROTATION_VECTOR && type != Sensor.TYPE_ROTATION_VECTOR) return;
        long now = event.timestamp;
        float dt = (now - lastSensorNs) * 1e-9f;
        lastSensorNs = now;
        if (!raw) SensorManager.getRotationMatrixFromVector(rotMatrix, event.values);
        if (!hasPrevVec || dt > 0.1f) {
            gyroStartNs = now;
            hasPrevVec = true;
            fVx = fVy = fDvx = fDvy = lastRawVx = lastRawVy = remX = remY = 0;
        }
        float rawVx = 0, rawVy = 0;
        boolean valid = dt > 0.0005f && now - gyroStartNs >= 40_000_000L;
        if (raw) {
            rawVx = -event.values[2];
            rawVy = -event.values[0];
        } else {
            if (valid && comfort) {
                rawVx = WristMotion.right(previous, rotMatrix, dt);
                rawVy = WristMotion.down(previous, rotMatrix, dt);
            } else if (valid) {
                float wx = rotMatrix[1], wy = rotMatrix[4], wz = rotMatrix[7];
                float dx = wx-previous[1], dy = wy-previous[4], dz = wz-previous[7];
                float xy = (float)Math.hypot(wx, wy);
                if (xy < 0.15f) valid = false;
                else {
                    rawVx = (dx*wy-dy*wx)/(xy*dt);
                    rawVy = ((dx*wx+dy*wy)*wz/xy-dz*xy)/dt;
                }
            }
            System.arraycopy(rotMatrix, 0, previous, 0, 9);
        }
        if (hybrid && now - gyroStartNs < 40_000_000L) {
            wrist.center(raw ? null : rotMatrix);
            return;
        }
        if (!valid) return;
        if (Math.hypot(rawVx, rawVy) > 12) {
            if (hybrid) hasPrevVec = false;
            return;
        }
        if (hybrid) {
            wrist.update(raw ? null : rotMatrix, rawVx, rawVy, dt, gyroSensitivity);
            remX += wrist.dx;
            remY += wrist.dy;
            flushPointer(now);
            return;
        }

        // True One-Euro (1€) Filter: minCutoff = 1.4 Hz (rock-steady aim), beta = 0.45 (zero lag when moving)
        float dAlpha = lowPassAlpha(dt, 1.0f);
        float dvx = (rawVx - lastRawVx) / dt;
        float dvy = (rawVy - lastRawVy) / dt;
        lastRawVx = rawVx;
        lastRawVy = rawVy;
        fDvx += dAlpha * (dvx - fDvx);
        fDvy += dAlpha * (dvy - fDvy);

        float cutoffX = 1.4f + 0.45f * Math.abs(fDvx);
        float cutoffY = 1.4f + 0.45f * Math.abs(fDvy);
        fVx += lowPassAlpha(dt, cutoffX) * (rawVx - fVx);
        fVy += lowPassAlpha(dt, cutoffY) * (rawVy - fVy);

        // Soft circular deadzone (eliminates micro hand tremor cleanly)
        float dz = 0.025f; // rad/s (~1.4 deg/s)
        float spd = (float) Math.hypot(fVx, fVy);
        if (spd <= dz) return;
        float scale = (spd - dz) / spd;

        float sensitivity = gyroSensitivity;
        float gain = 1500f * (comfort ? WristMotion.gain(Math.min(spd,
                (float)Math.hypot(rawVx,rawVy)), sensitivity) : sensitivity);
        remX += (fVx * scale) * dt * gain;
        remY += (fVy * scale) * dt * gain;

        flushPointer(now);
    }

    private void flushPointer(long now) {
        if (now - lastGyroSendNs < 16_000_000L) return; // steady 60 Hz output

        int dx = (int) remX;
        int dy = (int) remY;
        if (dx == 0 && dy == 0) return;

        remX -= dx;
        remY -= dy;
        lastGyroSendNs = now;
        sendUdpPointer("M " + dx + " " + dy);
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    private void startGyroInternal() {
        if (sensorManager == null || (rotVecSensor == null && gyroSensor == null)) return;
        hasPrevVec = false;
        fVx = 0f; fVy = 0f;
        fDvx = 0f; fDvy = 0f;
        lastRawVx = 0f; lastRawVy = 0f;
        remX = 0f; remY = 0f;
        lastGyroSendNs = 0L;
        gyroEnabled = true;
        resolveTvAddress();
        registerGyroSensors();
    }

    private void stopGyroInternal() {
        gyroEnabled = false;
        if (sensorManager != null) {
            sensorManager.unregisterListener(this);
        }
    }

    private String getTvIp() {
        return prefs.getString("tv_ip", DEFAULT_TV_IP);
    }

    private String getBaseUrl() {
        return "http://" + getTvIp() + ":" + TV_PORT;
    }

    private void loadRemoteUi() {
        ++wakeAttempt;
        showingOffline = false;
        ui.removeCallbacks(offlineTimeout);
        ui.postDelayed(offlineTimeout, 4500);
        webView.clearCache(true);
        webView.loadUrl(getBaseUrl() + "/?v=" + System.currentTimeMillis());
    }

    private void showOfflinePage() {
        ui.removeCallbacks(offlineTimeout);
        showingOffline = true;
        String ip = getTvIp();
        String html = "<!DOCTYPE html><html lang='uk'><head><meta charset='UTF-8'/>"
                + "<meta name='viewport' content='width=device-width,initial-scale=1,user-scalable=no'/>"
                + "<style>*{box-sizing:border-box;margin:0;padding:0;font-family:-apple-system,sans-serif;}"
                + "body{background:#070709;color:#f5f5f7;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:28px;text-align:center;gap:18px;}"
                + ".ring{width:88px;height:88px;border-radius:50%;background:radial-gradient(circle,#1e1e2c,#111117);border:1px solid rgba(255,255,255,0.12);display:flex;align-items:center;justify-content:center;}"
                + "h1{font-size:23px;font-weight:600;letter-spacing:-0.02em;}p{font-size:14px;color:#8e8e9a;max-width:280px;line-height:1.5;}"
                + "button{width:100%;max-width:300px;height:54px;border-radius:16px;border:1px solid rgba(255,255,255,0.1);background:#15151d;color:#fff;font-size:16px;font-weight:600;}"
                + "button.primary{background:linear-gradient(180deg,#ffffff,#e4e4ec);color:#070709;border:none;}"
                + ".iprow{display:flex;gap:8px;width:100%;max-width:300px;margin-top:8px;}"
                + "input{flex:1;height:44px;border-radius:12px;border:1px solid #2b2b36;background:#101016;color:#fff;padding:0 14px;font-size:15px;}"
                + ".save{width:84px;height:44px;border-radius:12px;font-size:14px;}"
                + "</style></head><body>"
                + "<div class='ring'><svg width='34' height='34' viewBox='0 0 24 24' fill='none' stroke='#f5f5f7' stroke-width='2' stroke-linecap='round'><path d='M18.36 6.64a9 9 0 1 1-12.73 0'/><line x1='12' y1='2' x2='12' y2='12'/></svg></div>"
                + "<h1>ТВ недоступний</h1>"
                + "<p>LG 55UR7800 (" + ip + ") зараз вимкнений або недоступний у Wi-Fi.</p>"
                + "<button class='primary' onclick='wake()'>Увімкнути телевізор (WoL)</button>"
                + "<button onclick='AndroidBridge.reloadUi()'>Перепідключити</button>"
                + "<div class='iprow'><input id='ip' value='" + ip + "'/><button class='save' onclick='saveIp()'>IP</button></div>"
                + "<script>"
                + "function wake(){document.querySelector('h1').textContent='Чекаю на телевізор…';AndroidBridge.wakeTv();}"
                + "function saveIp(){var v=document.getElementById(\"ip\").value.trim();if(v){AndroidBridge.setTvIp(v);AndroidBridge.reloadUi();}}"
                + "</script></body></html>";
        webView.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int code = event.getKeyCode();
        if (code == KeyEvent.KEYCODE_VOLUME_UP || code == KeyEvent.KEYCODE_VOLUME_DOWN) {
            if (event.getAction() == KeyEvent.ACTION_DOWN) {
                vibrateMs(10);
                final String step = (code == KeyEvent.KEYCODE_VOLUME_UP) ? "up" : "down";
                io.execute(() -> postJson(getBaseUrl() + "/r/volume", "{\"step\":\"" + step + "\"}"));
            }
            return true;
        }
        if (code == KeyEvent.KEYCODE_BACK && event.getAction() == KeyEvent.ACTION_DOWN) {
            long now = System.currentTimeMillis();
            if (now - lastBackPress < 1800) {
                finish();
            } else {
                lastBackPress = now;
                Toast.makeText(this, "Натисни Назад ще раз для виходу", Toast.LENGTH_SHORT).show();
            }
            return true;
        }
        return super.dispatchKeyEvent(event);
    }

    private void vibrateMs(int ms) {
        try {
            Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null && v.hasVibrator()) {
                v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
            }
        } catch (Exception ignored) {}
    }

    private void sendWakeOnLan() {
        io.execute(() -> {
            int sent = 0;
            try (DatagramSocket sock = new DatagramSocket()) {
                sock.setBroadcast(true);
                String ip = getTvIp();
                String broadcast = ip.substring(0, ip.lastIndexOf('.') + 1) + "255";
                for (int rep = 0; rep < 3; rep++) {
                    for (String mac : TV_MACS) {
                        byte[] magic = WakePacket.create(mac);
                        for (String host : new String[]{broadcast, "255.255.255.255"}) {
                            try {
                                sock.send(new DatagramPacket(magic, magic.length, InetAddress.getByName(host), 9));
                                sent++;
                            } catch (java.io.IOException ignored) {}
                        }
                    }
                    if (rep < 2) Thread.sleep(200);
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            } catch (java.io.IOException ignored) {}
            final String message = sent > 0 ? "Сигнал надіслано. Чекаю на ТВ…" : "Не вдалося надіслати сигнал. Перевір Wi-Fi";
            ui.post(() -> Toast.makeText(this, message, Toast.LENGTH_SHORT).show());
        });
    }

    // Only the offline screen needs native polling. The loaded remote polls /r/status.
    private volatile int wakeAttempt;
    private void awaitTv() {
        int attempt = ++wakeAttempt;
        io.execute(() -> {
            long deadline = android.os.SystemClock.elapsedRealtime() + 60000;
            while (attempt == wakeAttempt && android.os.SystemClock.elapsedRealtime() < deadline) {
                HttpURLConnection conn = null;
                try {
                    conn = (HttpURLConnection) new URL(getBaseUrl() + "/r/ui-version").openConnection();
                    conn.setConnectTimeout(1200);
                    conn.setReadTimeout(1500);
                    conn.setUseCaches(false);
                    if (conn.getResponseCode() == 200) {
                        ui.post(() -> { if (attempt == wakeAttempt && showingOffline) loadRemoteUi(); });
                        return;
                    }
                } catch (java.io.IOException ignored) {
                } finally { if (conn != null) conn.disconnect(); }
                try { Thread.sleep(1500); } catch (InterruptedException e) { return; }
            }
            ui.post(() -> {
                if (attempt == wakeAttempt && showingOffline)
                    webView.evaluateJavascript("document.querySelector('h1').textContent='ТВ не відповів. Перевір Wi-Fi'", null);
            });
        });
    }

    private void checkApkUpdate() {
        io.execute(() -> {
            try {
                URL u = new URL(getBaseUrl() + "/r/apk-version");
                HttpURLConnection conn = (HttpURLConnection) u.openConnection();
                conn.setConnectTimeout(2500);
                conn.setReadTimeout(2500);
                if (conn.getResponseCode() == 200) {
                    BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
                    StringBuilder sb = new StringBuilder();
                    String line;
                    while ((line = br.readLine()) != null) sb.append(line);
                    br.close();
                    JSONObject obj = new JSONObject(sb.toString());
                    int latest = obj.optInt("versionCode", APP_VERSION_CODE);
                    String latestName = obj.optString("versionName", APP_VERSION_NAME);
                    if (latest > APP_VERSION_CODE) {
                        ui.post(() -> webView.evaluateJavascript(
                                "window.showApkUpdate && window.showApkUpdate('" + latestName + "')", null));
                    }
                }
                conn.disconnect();
            } catch (Exception ignored) {}
        });
    }

    private void postJson(String urlStr, String json) {
        try {
            HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
            conn.setRequestMethod("POST");
            conn.setConnectTimeout(2000);
            conn.setReadTimeout(2000);
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json");
            try (OutputStream os = conn.getOutputStream()) {
                os.write(json.getBytes(StandardCharsets.UTF_8));
            }
            conn.getResponseCode();
            conn.disconnect();
        } catch (Exception ignored) {}
    }

    private class NativeBridge {
        @JavascriptInterface
        public boolean hasGyro() {
            return rotVecSensor != null || gyroSensor != null;
        }

        @JavascriptInterface
        public void setGyroEnabled(boolean enabled) {
            ui.post(() -> {
                if (enabled) startGyroInternal();
                else stopGyroInternal();
            });
        }

        @JavascriptInterface
        public void configureHybrid(boolean enabled, float dead, float fast, float hold) {
            if (!(dead >= 0.5f && dead < fast && fast < hold && hold <= 25)) return;
            ui.post(() -> {
                wrist.dead = dead;
                wrist.fast = fast;
                wrist.hold = hold;
                hybrid = enabled;
                hasPrevVec = false;
            });
        }

        @JavascriptInterface
        public void setGyroComfort(boolean enabled) {
            ui.post(() -> {
                comfort = enabled;
                hasPrevVec = false;
            });
        }

        @JavascriptInterface
        public void setGyroSensitivity(float sens) {
            gyroSensitivity = Math.max(0.4f, Math.min(3.5f, sens));
        }

        @JavascriptInterface
        public void udpMove(int dx, int dy) {
            sendUdpPointer("M " + dx + " " + dy);
        }

        @JavascriptInterface
        public void udpClick() {
            vibrateMs(16);
            sendUdpPointer("C");
        }

        @JavascriptInterface
        public void udpScroll(int dy) {
            vibrateMs(8);
            sendUdpPointer("S " + dy);
        }

        @JavascriptInterface
        public void wakeTv() {
            vibrateMs(20);
            sendWakeOnLan();
            ui.post(() -> { if (showingOffline) awaitTv(); });
        }

        @JavascriptInterface
        public void reloadUi() {
            ui.post(() -> loadRemoteUi());
        }

        @JavascriptInterface
        public void vibrate(int ms) {
            vibrateMs(Math.max(5, Math.min(100, ms)));
        }

        @JavascriptInterface
        public int getVersionCode() {
            return APP_VERSION_CODE;
        }

        @JavascriptInterface
        public String getVersionName() {
            return APP_VERSION_NAME;
        }

        @JavascriptInterface
        public String getTvIp() {
            return MainActivity.this.getTvIp();
        }

        @JavascriptInterface
        public void setTvIp(String ip) {
            prefs.edit().putString("tv_ip", ip.trim()).apply();
            resolveTvAddress();
        }

        @JavascriptInterface
        public void downloadApkUpdate() {
            ui.post(() -> {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(getBaseUrl() + "/download/lg-dark-remote.apk"));
                startActivity(intent);
            });
        }
    }
}
