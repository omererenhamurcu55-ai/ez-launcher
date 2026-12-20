package com.krezvilo.ezlauncher;

import android.app.Activity;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.text.InputFilter;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/**
 * EZ LAUNCHER Mobil — site içeriği + masaüstü Companion (İkinci Ekran) istemcisi.
 */
public class MainActivity extends Activity {
    private static final int C_BG = 0xFF141413;
    private static final int C_RAIL = 0xFF1C1B1A;
    private static final int C_PANEL = 0xFF232220;
    private static final int C_PANEL_ALT = 0xFF1B1A18;
    private static final int C_GREEN = 0xFF3C8527;
    private static final int C_GREEN_LIGHT = 0xFF86C064;
    private static final int C_TEXT = 0xFFF2F0EA;
    private static final int C_MUTED = 0xFFA09C94;
    private static final int C_DANGER = 0xFFD9534F;
    private static final int C_INPUT = 0xFF171615;
    private static final String SITE_URL = "https://krezvilo.com.tr/launcher/";
    private static final String APP_VERSION = "1.0.0";

    private FrameLayout content;
    private final TextView[] tabButtons = new TextView[3];
    private int currentTab = 0;

    private WebView webView;
    private View siteView;
    private View companionView;
    private View aboutView;

    private SharedPreferences prefs;
    private CompanionClient client;
    private boolean connected = false;
    private boolean connecting = false;

    private EditText hostInput;
    private EditText portInput;
    private EditText pinInput;
    private Button connectBtn;
    private TextView connStatus;

    private TextView tvPlayer;
    private TextView tvCoords;
    private TextView tvHealth;
    private TextView tvFood;
    private TextView tvDim;
    private TextView tvDeaths;
    private TextView tvWorld;
    private TextView tvPerf;

    private TextView shareCode;
    private TextView shareInfo;
    private LinearLayout notesList;
    private TextView notesCount;
    private EditText noteInput;
    private LinearLayout sessionsList;

    private JSONArray notes = new JSONArray();
    private JSONArray sessions = new JSONArray();
    private boolean renderingNotes = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences("ez_mobile", MODE_PRIVATE);
        setContentView(buildRoot());
        client = new CompanionClient(new CompanionClient.Callback() {
            @Override public void onConnected() { runOnUiThread(() -> setConnStatus("PIN doğrulanıyor…", C_MUTED)); }
            @Override public void onAuth(boolean ok, JSONObject snapshot, String error, int attemptsLeft) {
                runOnUiThread(() -> {
                    if (ok) {
                        connecting = false;
                        connected = true;
                        connectBtn.setText("Bağlantıyı Kes");
                        setConnStatus("Bağlandı · PIN doğrulandı", C_GREEN_LIGHT);
                        applySnapshot(snapshot);
                    } else {
                        connecting = false;
                        connected = false;
                        connectBtn.setText("Bağlan");
                        setConnStatus("PIN hatalı. Kalan deneme: " + attemptsLeft, C_DANGER);
                    }
                });
            }
            @Override public void onSnapshot(JSONObject snapshot) { runOnUiThread(() -> applySnapshot(snapshot)); }
            @Override public void onState(JSONObject state) { runOnUiThread(() -> applyState(state)); }
            @Override public void onShare(JSONObject share) { runOnUiThread(() -> applyShare(share)); }
            @Override public void onNotes(JSONArray list) { runOnUiThread(() -> { notes = list; renderNotes(); }); }
            @Override public void onSessions(JSONArray list) { runOnUiThread(() -> { sessions = list; renderSessions(); }); }
            @Override public void onClosed(String reason) {
                runOnUiThread(() -> {
                    connecting = false;
                    if (connected) setConnStatus("Bağlantı kapandı. Yeniden bağlanabilirsin.", C_MUTED);
                    connected = false;
                    connectBtn.setText("Bağlan");
                });
            }
            @Override public void onError(String message) {
                runOnUiThread(() -> {
                    if (client != null && client.isAuthed()) {
                        Toast.makeText(MainActivity.this, "Hata: " + message, Toast.LENGTH_SHORT).show();
                        return;
                    }
                    connecting = false;
                    connected = false;
                    connectBtn.setText("Bağlan");
                    setConnStatus("Bağlanamadı: " + message, C_DANGER);
                });
            }
        });
        showTab(0);
    }

    // ---------- Tema yardımcıları ----------
    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private GradientDrawable box(int fill, int radiusDp, int stroke) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill);
        d.setCornerRadius(dp(radiusDp));
        d.setStroke(dp(1), stroke);
        return d;
    }

    private TextView text(String value, float sp, int color, boolean bold) {
        TextView tv = new TextView(this);
        tv.setText(value);
        tv.setTextSize(sp);
        tv.setTextColor(color);
        if (bold) tv.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        return tv;
    }

    private Button button(String label, boolean primary) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(13);
        b.setTextColor(Color.WHITE);
        b.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        b.setBackground(box(primary ? C_GREEN : 0xFF2E2C29, 3, primary ? 0xFF000000 : 0xFF3A3835));
        b.setPadding(dp(14), dp(8), dp(14), dp(8));
        b.setMinHeight(dp(40));
        b.setStateListAnimator(null);
        return b;
    }

    private EditText input(String hint, int inputType) {
        EditText e = new EditText(this);
        e.setHint(hint);
        e.setHintTextColor(C_MUTED);
        e.setTextColor(C_TEXT);
        e.setTextSize(14);
        e.setInputType(inputType);
        e.setSingleLine(true);
        e.setBackground(box(C_INPUT, 3, 0xFF000000));
        e.setPadding(dp(10), dp(9), dp(10), dp(9));
        return e;
    }

    private LinearLayout card(String title) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(box(C_PANEL, 4, 0xFF000000));
        card.setPadding(dp(14), dp(12), dp(14), dp(14));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, 0, 0, dp(12));
        card.setLayoutParams(lp);
        if (title != null) {
            TextView t = text(title, 13, C_GREEN_LIGHT, true);
            t.setAllCaps(true);
            t.setLetterSpacing(0.08f);
            LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            tlp.setMargins(0, 0, 0, dp(10));
            card.addView(t, tlp);
        }
        return card;
    }

    private TextView addInfoRow(LinearLayout parent, String label) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setPadding(0, dp(4), 0, dp(4));
        TextView l = text(label, 12, C_MUTED, false);
        row.addView(l, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView v = text("—", 13, C_TEXT, true);
        v.setGravity(Gravity.END);
        row.addView(v, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1.4f));
        parent.addView(row);
        return v;
    }

    // ---------- Kök ve sekmeler ----------
    private View buildRoot() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(C_BG);

        content = new FrameLayout(this);
        root.addView(content, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        LinearLayout nav = new LinearLayout(this);
        nav.setOrientation(LinearLayout.HORIZONTAL);
        nav.setBackgroundColor(C_RAIL);
        nav.setPadding(dp(4), dp(4), dp(4), dp(4));
        String[] labels = {"Site", "İkinci Ekran", "Hakkında"};
        for (int i = 0; i < 3; i++) {
            final int index = i;
            TextView b = text(labels[i], 12, C_MUTED, true);
            b.setGravity(Gravity.CENTER);
            b.setPadding(0, dp(12), 0, dp(12));
            b.setOnClickListener(v -> showTab(index));
            tabButtons[i] = b;
            nav.addView(b, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        }
        root.addView(nav, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return root;
    }

    private void showTab(int index) {
        currentTab = index;
        content.removeAllViews();
        View view;
        if (index == 0) {
            if (siteView == null) siteView = buildSiteView();
            view = siteView;
        } else if (index == 1) {
            if (companionView == null) companionView = buildCompanionView();
            view = companionView;
        } else {
            if (aboutView == null) aboutView = buildAboutView();
            view = aboutView;
        }
        content.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        for (int i = 0; i < tabButtons.length; i++) {
            tabButtons[i].setTextColor(i == index ? C_GREEN_LIGHT : C_MUTED);
            tabButtons[i].setBackground(i == index ? box(C_PANEL, 3, 0xFF000000) : null);
        }
    }

    // ---------- Site sekmesi ----------
    private View buildSiteView() {
        LinearLayout wrap = new LinearLayout(this);
        wrap.setOrientation(LinearLayout.VERTICAL);
        wrap.setBackgroundColor(C_BG);

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(C_RAIL);
        bar.setPadding(dp(12), dp(6), dp(8), dp(6));
        TextView title = text("krezvilo.com.tr", 13, C_TEXT, true);
        bar.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        Button reload = button("Yenile", false);
        reload.setTextSize(12);
        reload.setMinHeight(dp(34));
        reload.setPadding(dp(12), dp(4), dp(12), dp(4));
        reload.setOnClickListener(v -> { if (webView != null) webView.reload(); });
        bar.addView(reload);
        wrap.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        webView = new WebView(this);
        webView.setBackgroundColor(C_BG);
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return false;
            }
        });
        webView.loadUrl(SITE_URL);
        wrap.addView(webView, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        return wrap;
    }

    // ---------- Companion sekmesi ----------
    private View buildCompanionView() {
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(C_BG);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(14), dp(14), dp(14), dp(24));
        scroll.addView(col, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        TextView title = text("İkinci Ekran", 24, C_TEXT, true);
        col.addView(title);
        TextView sub = text("Aynı Wi-Fi ağındaki masaüstü EZ LAUNCHER'a bağlan; canlı oyunu, notları, paylaşım kodunu ve oturum raporlarını telefondan gör.", 12, C_MUTED, false);
        LinearLayout.LayoutParams subLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        subLp.setMargins(0, dp(2), 0, dp(14));
        col.addView(sub, subLp);

        // Bağlantı kartı
        LinearLayout conn = card("Masaüstüne Bağlan");
        TextView hint = text("Masaüstünde İkinci Ekran sayfasındaki LAN adresi (ws://192.168.x.x:26780) ve 6 haneli eşleştirme PIN'ini gir.", 12, C_MUTED, false);
        LinearLayout.LayoutParams hlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        hlp.setMargins(0, 0, 0, dp(10));
        conn.addView(hint, hlp);

        LinearLayout row1 = new LinearLayout(this);
        row1.setOrientation(LinearLayout.HORIZONTAL);
        hostInput = input("192.168.1.20", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        hostInput.setFilters(new InputFilter[]{new InputFilter.LengthFilter(64)});
        row1.addView(hostInput, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        portInput = input("26780", InputType.TYPE_CLASS_NUMBER);
        portInput.setFilters(new InputFilter[]{new InputFilter.LengthFilter(5)});
        LinearLayout.LayoutParams portLp = new LinearLayout.LayoutParams(dp(86), ViewGroup.LayoutParams.WRAP_CONTENT);
        portLp.setMargins(dp(8), 0, 0, 0);
        row1.addView(portInput, portLp);
        conn.addView(row1);

        LinearLayout row2 = new LinearLayout(this);
        row2.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams r2lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        r2lp.setMargins(0, dp(8), 0, 0);
        pinInput = input("6 haneli PIN", InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        pinInput.setFilters(new InputFilter[]{new InputFilter.LengthFilter(6)});
        pinInput.setTypeface(Typeface.MONOSPACE);
        row2.addView(pinInput, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        connectBtn = button("Bağlan", true);
        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        blp.setMargins(dp(8), 0, 0, 0);
        row2.addView(connectBtn, blp);
        conn.addView(row2);

        connStatus = text("Bağlı değil.", 12, C_MUTED, true);
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        slp.setMargins(0, dp(10), 0, 0);
        conn.addView(connStatus, slp);

        connectBtn.setOnClickListener(v -> {
            if (connected || connecting) {
                client.disconnect();
                connected = false;
                connecting = false;
                connectBtn.setText("Bağlan");
                setConnStatus("Bağlantı kesildi.", C_MUTED);
                return;
            }
            String host = hostInput.getText().toString().trim();
            String portText = portInput.getText().toString().trim();
            String pin = pinInput.getText().toString().trim();
            if (host.isEmpty()) { setConnStatus("Masaüstü IP adresini gir.", C_DANGER); return; }
            int port;
            try { port = Integer.parseInt(portText); } catch (Exception e) { port = -1; }
            if (port < 1 || port > 65535) { setConnStatus("Port 1-65535 arasında olmalı.", C_DANGER); return; }
            if (!pin.matches("\\d{6}")) { setConnStatus("PIN 6 haneli olmalı.", C_DANGER); return; }
            prefs.edit().putString("host", host).putString("port", String.valueOf(port)).putString("pin", pin).apply();
            connecting = true;
            connected = false;
            connectBtn.setText("İptal");
            setConnStatus("Bağlanıyor…", C_MUTED);
            client.connect(host, port, pin);
        });
        col.addView(conn);

        // Canlı oyun kartı
        LinearLayout live = card("Canlı Oyun");
        tvPlayer = addInfoRow(live, "Oyuncu");
        tvCoords = addInfoRow(live, "Konum (X / Y / Z)");
        tvHealth = addInfoRow(live, "Can");
        tvFood = addInfoRow(live, "Açlık");
        tvDim = addInfoRow(live, "Boyut");
        tvDeaths = addInfoRow(live, "Ölüm");
        tvWorld = addInfoRow(live, "Aktif dünya");
        tvPerf = addInfoRow(live, "TPS / FPS");
        col.addView(live);

        // Paylaşım kartı
        LinearLayout share = card("Paylaşım Kodu");
        shareCode = text("------", 32, C_GREEN_LIGHT, true);
        shareCode.setLetterSpacing(0.16f);
        shareCode.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        shareCode.setGravity(Gravity.CENTER);
        shareCode.setPadding(0, dp(4), 0, dp(6));
        share.addView(shareCode, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        shareInfo = text("Paylaşım kapalı.", 12, C_MUTED, false);
        shareInfo.setGravity(Gravity.CENTER);
        share.addView(shareInfo);
        col.addView(share);

        // Notlar kartı
        LinearLayout notesCard = card(null);
        LinearLayout notesHead = new LinearLayout(this);
        notesHead.setOrientation(LinearLayout.HORIZONTAL);
        notesHead.setGravity(Gravity.CENTER_VERTICAL);
        TextView notesTitle = text("NOTLAR & YAPILACAKLAR", 13, C_GREEN_LIGHT, true);
        notesTitle.setLetterSpacing(0.08f);
        notesHead.addView(notesTitle, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        notesCount = text("0", 12, C_TEXT, true);
        notesCount.setBackground(box(C_GREEN, 3, 0xFF000000));
        notesCount.setPadding(dp(8), dp(1), dp(8), dp(1));
        notesHead.addView(notesCount);
        LinearLayout.LayoutParams nhlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        nhlp.setMargins(0, 0, 0, dp(8));
        notesCard.addView(notesHead, nhlp);

        notesList = new LinearLayout(this);
        notesList.setOrientation(LinearLayout.VERTICAL);
        notesCard.addView(notesList, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        LinearLayout noteRow = new LinearLayout(this);
        noteRow.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams nrlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        nrlp.setMargins(0, dp(8), 0, 0);
        noteInput = input("Yeni not veya yapılacak...", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        noteInput.setFilters(new InputFilter[]{new InputFilter.LengthFilter(500)});
        noteRow.addView(noteInput, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        Button addBtn = button("Ekle", true);
        LinearLayout.LayoutParams al = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        al.setMargins(dp(8), 0, 0, 0);
        noteRow.addView(addBtn, al);
        notesCard.addView(noteRow);
        addBtn.setOnClickListener(v -> addNote());
        TextView noteHint = text("Notlar masaüstündeki EZ LAUNCHER ile eşitlenir.", 11, C_MUTED, false);
        LinearLayout.LayoutParams nhlp2 = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        nhlp2.setMargins(0, dp(8), 0, 0);
        notesCard.addView(noteHint, nhlp2);
        col.addView(notesCard);

        // Oturum raporları kartı
        LinearLayout sessionsCard = card("Oturum Raporları");
        sessionsList = new LinearLayout(this);
        sessionsList.setOrientation(LinearLayout.VERTICAL);
        sessionsCard.addView(sessionsList, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        col.addView(sessionsCard);

        renderNotes();
        renderSessions();
        restorePrefs();
        return scroll;
    }

    private void setConnStatus(String message, int color) {
        if (connStatus != null) {
            connStatus.setText(message);
            connStatus.setTextColor(color);
        }
    }

    private void applySnapshot(JSONObject snapshot) {
        if (snapshot == null) return;
        JSONObject state = snapshot.optJSONObject("state");
        if (state != null) applyState(state);
        JSONArray n = snapshot.optJSONArray("notes");
        if (n != null) notes = n;
        renderNotes();
        JSONArray s = snapshot.optJSONArray("sessions");
        if (s != null) sessions = s;
        renderSessions();
        JSONObject share = snapshot.optJSONObject("share");
        if (share != null) applyShare(share);
    }

    private static String fmtNum(JSONObject obj, String key, int decimals) {
        if (obj == null || !obj.has(key) || obj.isNull(key)) return "—";
        double v = obj.optDouble(key, Double.NaN);
        if (Double.isNaN(v)) return "—";
        return String.format(Locale.US, "%." + decimals + "f", v);
    }

    private static String fmtInt(JSONObject obj, String key) {
        if (obj == null || !obj.has(key) || obj.isNull(key)) return "—";
        double v = obj.optDouble(key, Double.NaN);
        if (Double.isNaN(v)) return "—";
        return String.valueOf(Math.round(v));
    }

    private void applyState(JSONObject state) {
        JSONObject p = state.optJSONObject("player");
        JSONObject w = state.optJSONObject("world");
        JSONObject s = state.optJSONObject("server");
        boolean hasData = state.optString("receivedAt", "").length() > 0;
        if (!hasData) {
            tvPlayer.setText("Veri bekleniyor…");
            return;
        }
        tvPlayer.setText(p != null && p.optString("name", "").length() > 0 ? p.optString("name") : "—");
        tvCoords.setText(fmtNum(p, "x", 1) + " / " + fmtNum(p, "y", 1) + " / " + fmtNum(p, "z", 1));
        String maxH = fmtNum(p, "maxHealth", 0);
        tvHealth.setText(p != null && p.has("health") ? fmtNum(p, "health", 1) + " / " + ("—".equals(maxH) ? "20" : maxH) : "—");
        tvFood.setText(p != null && p.has("food") ? fmtNum(p, "food", 1) + " / 20" : "—");
        tvDim.setText(dimensionName(p != null ? p.optString("dimension", "") : ""));
        tvDeaths.setText(fmtInt(p, "deaths"));
        String worldName = w != null ? w.optString("name", "") : "";
        String day = fmtInt(w, "day");
        tvWorld.setText((worldName.isEmpty() ? "—" : worldName) + ("—".equals(day) ? "" : " · Gün " + day));
        tvPerf.setText(fmtNum(s, "tps", 2) + " / " + fmtInt(s, "fps"));
    }

    private static String dimensionName(String raw) {
        if (raw == null || raw.isEmpty()) return "—";
        String v = raw.toLowerCase(Locale.US).replace("minecraft:", "");
        if (v.equals("overworld")) return "Overworld";
        if (v.equals("the_nether") || v.equals("nether")) return "Nether";
        if (v.equals("the_end") || v.equals("end")) return "End";
        return raw;
    }

    private void applyShare(JSONObject share) {
        boolean active = share.optBoolean("active", false);
        if (!active) {
            shareCode.setText("------");
            shareCode.setTextColor(C_MUTED);
            shareInfo.setText("Paylaşım kapalı.");
            return;
        }
        shareCode.setText(share.optString("code", "------"));
        shareCode.setTextColor(C_GREEN_LIGHT);
        StringBuilder sb = new StringBuilder();
        String world = share.optString("world", "");
        if (!world.isEmpty()) sb.append(world).append(" · ");
        sb.append(share.optInt("peers", 0)).append(" bağlı oyuncu");
        int port = share.optInt("port", 0);
        if (port > 0) sb.append(" · port ").append(port);
        shareInfo.setText(sb.toString());
    }

    // ---------- Notlar ----------
    private void renderNotes() {
        if (notesList == null) return;
        renderingNotes = true;
        notesList.removeAllViews();
        notesCount.setText(String.valueOf(notes.length()));
        if (notes.length() == 0) {
            TextView empty = text("Henüz not yok. İlk notunu ekle.", 12, C_MUTED, false);
            empty.setPadding(0, dp(6), 0, dp(2));
            notesList.addView(empty);
            renderingNotes = false;
            return;
        }
        for (int i = 0; i < notes.length(); i++) {
            final int index = i;
            JSONObject note = notes.optJSONObject(i);
            if (note == null) continue;
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setPadding(0, dp(2), 0, dp(2));
            CheckBox cb = new CheckBox(this);
            cb.setText(note.optString("text", ""));
            cb.setTextSize(14);
            cb.setTextColor(note.optBoolean("done", false) ? C_MUTED : C_TEXT);
            cb.setChecked(note.optBoolean("done", false));
            cb.setButtonTintList(android.content.res.ColorStateList.valueOf(C_GREEN_LIGHT));
            cb.setOnCheckedChangeListener((buttonView, isChecked) -> {
                if (renderingNotes) return;
                setNoteDone(index, isChecked);
            });
            row.addView(cb, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            TextView del = text("×", 20, C_MUTED, true);
            del.setPadding(dp(10), dp(2), dp(4), dp(2));
            del.setOnClickListener(v -> deleteNote(index));
            row.addView(del);
            notesList.addView(row);
        }
        renderingNotes = false;
    }

    private JSONArray copyNotes() {
        JSONArray out = new JSONArray();
        for (int i = 0; i < notes.length(); i++) {
            JSONObject n = notes.optJSONObject(i);
            if (n != null) out.put(n);
        }
        return out;
    }

    private void setNoteDone(int index, boolean done) {
        if (!connected) return;
        JSONArray next = copyNotes();
        JSONObject note = next.optJSONObject(index);
        if (note == null) return;
        try { note.put("done", done); } catch (Exception ignored) { /* yok say */ }
        notes = next;
        client.saveNotes(notes);
        renderNotes();
    }

    private void deleteNote(int index) {
        if (!connected) return;
        JSONArray next = new JSONArray();
        for (int i = 0; i < notes.length(); i++) {
            if (i == index) continue;
            JSONObject n = notes.optJSONObject(i);
            if (n != null) next.put(n);
        }
        notes = next;
        client.saveNotes(notes);
        renderNotes();
    }

    private void addNote() {
        String value = noteInput.getText().toString().trim();
        if (value.isEmpty()) return;
        if (!connected) {
            setConnStatus("Not eklemek için önce masaüstüne bağlan.", C_DANGER);
            return;
        }
        try {
            SimpleDateFormat iso = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
            iso.setTimeZone(TimeZone.getTimeZone("UTC"));
            String id = "n-" + Long.toString(System.currentTimeMillis(), 36) + "-" + Integer.toString((int) (Math.random() * 1296), 36);
            JSONObject note = new JSONObject();
            note.put("id", id);
            note.put("text", value);
            note.put("done", false);
            note.put("createdAt", iso.format(new Date()));
            JSONArray next = new JSONArray();
            next.put(note);
            for (int i = 0; i < notes.length() && next.length() < 100; i++) {
                JSONObject n = notes.optJSONObject(i);
                if (n != null) next.put(n);
            }
            notes = next;
            noteInput.setText("");
            client.saveNotes(notes);
            renderNotes();
        } catch (Exception err) {
            Toast.makeText(this, "Not eklenemedi.", Toast.LENGTH_SHORT).show();
        }
    }

    // ---------- Oturum raporları ----------
    private void renderSessions() {
        if (sessionsList == null) return;
        sessionsList.removeAllViews();
        if (sessions.length() == 0) {
            TextView empty = text("Henüz oturum raporu yok. Masaüstünde bir oyun oturumu tamamlanınca burada görünür.", 12, C_MUTED, false);
            sessionsList.addView(empty);
            return;
        }
        for (int i = 0; i < sessions.length(); i++) {
            JSONObject s = sessions.optJSONObject(i);
            if (s == null) continue;
            LinearLayout item = new LinearLayout(this);
            item.setOrientation(LinearLayout.VERTICAL);
            item.setBackground(box(C_PANEL_ALT, 3, 0xFF000000));
            item.setPadding(dp(10), dp(8), dp(10), dp(8));
            LinearLayout.LayoutParams ilp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            ilp.setMargins(0, 0, 0, dp(8));
            item.setLayoutParams(ilp);

            String when = fmtSessionDate(s.optString("startedAt", ""));
            String dur = fmtDuration(s.optLong("durationMs", 0));
            String ver = s.optString("version", "");
            String loader = s.optString("modLoader", "");
            String head = when + " · " + dur + (ver.isEmpty() ? "" : " · v" + ver) + (loader.isEmpty() || "vanilla".equals(loader) ? "" : " · " + loader);
            item.addView(text(head, 12, C_TEXT, true));

            String line = "RAM ort " + Math.round(s.optDouble("avgRamMb", 0)) + " / max " + Math.round(s.optDouble("peakRamMb", 0)) + " MB"
                    + " · " + s.optInt("newScreenshots", 0) + " ekran"
                    + " · " + s.optInt("errors", 0) + " hata / " + s.optInt("warnings", 0) + " uyarı";
            TextView sub = text(line, 11, C_MUTED, false);
            sub.setPadding(0, dp(3), 0, 0);
            item.addView(sub);
            sessionsList.addView(item);
        }
    }

    private static String fmtSessionDate(String iso) {
        try {
            String clean = iso.replace("Z", "").replaceAll("\\.\\d+$", "");
            SimpleDateFormat in = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US);
            in.setTimeZone(TimeZone.getTimeZone("UTC"));
            Date d = in.parse(clean);
            SimpleDateFormat out = new SimpleDateFormat("dd MMM HH:mm", new Locale("tr", "TR"));
            return out.format(d);
        } catch (Exception e) {
            return iso.length() >= 16 ? iso.substring(0, 16).replace('T', ' ') : "—";
        }
    }

    private static String fmtDuration(long ms) {
        long totalMin = Math.max(0, ms / 60000);
        long h = totalMin / 60;
        long m = totalMin % 60;
        if (h > 0) return h + "sa " + m + "dk";
        if (totalMin > 0) return totalMin + "dk";
        return Math.max(0, ms / 1000) + "sn";
    }

    // ---------- Hakkında sekmesi ----------
    private View buildAboutView() {
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(C_BG);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(14), dp(16), dp(14), dp(24));
        scroll.addView(col, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        col.addView(text("EZ LAUNCHER Mobil", 24, C_TEXT, true));
        TextView ver = text("Sürüm " + APP_VERSION + " · Android", 12, C_GREEN_LIGHT, true);
        LinearLayout.LayoutParams vlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        vlp.setMargins(0, dp(2), 0, dp(12));
        col.addView(ver, vlp);

        LinearLayout intro = card("Neler var?");
        intro.addView(text("• Site: krezvilo.com.tr'yi tek dokunuşla aç.\n• İkinci Ekran: aynı Wi-Fi'deki masaüstü EZ LAUNCHER'a bağlan.\n• Canlı oyun verileri, paylaşım kodu, notlar ve oturum raporları telefondan takip edilir.", 13, C_TEXT, false));
        col.addView(intro);

        LinearLayout desk = card("Masaüstü Launcher");
        desk.addView(text("Windows için EZ LAUNCHER 3.2.1 — tüm Minecraft sürümleri, modlar, sunucular ve P2P dünya paylaşımı.", 13, C_TEXT, false));
        LinearLayout btnRow = new LinearLayout(this);
        btnRow.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams brlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        brlp.setMargins(0, dp(10), 0, 0);
        Button openSite = button("Siteyi Aç", true);
        openSite.setOnClickListener(v -> showTab(0));
        btnRow.addView(openSite, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        Button dl = button("Windows Launcher'ı İndir", false);
        LinearLayout.LayoutParams dlp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        dlp.setMargins(dp(8), 0, 0, 0);
        dl.setOnClickListener(v -> {
            showTab(0);
            if (webView != null) webView.loadUrl("https://krezvilo.com.tr/launcher/#indir");
        });
        btnRow.addView(dl, dlp);
        desk.addView(btnRow);
        col.addView(desk);

        LinearLayout sec = card("Güvenlik");
        sec.addView(text("Companion bağlantısı yalnızca yerel ağda çalışır ve 6 haneli PIN ile doğrulanır. PIN 3 kez yanlış girilirse bağlantı kapatılır. Telefon verileri internete gönderilmez.", 13, C_TEXT, false));
        col.addView(sec);

        return scroll;
    }

    // ---------- Yaşam döngüsü ----------
    private void restorePrefs() {
        hostInput.setText(prefs.getString("host", ""));
        portInput.setText(prefs.getString("port", "26780"));
        pinInput.setText(prefs.getString("pin", ""));
    }

    @Override
    public void onBackPressed() {
        if (currentTab == 0 && webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        if (currentTab != 0) {
            showTab(0);
            return;
        }
        super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (client != null) client.disconnect();
        if (webView != null) {
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
