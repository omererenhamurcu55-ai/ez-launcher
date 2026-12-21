package com.krezvilo.ezlauncher;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.Editable;
import android.text.InputFilter;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import com.krezvilo.ezlauncher.GameLauncher;
import com.krezvilo.ezlauncher.VersionInfo;
import net.kdt.pojavlaunch.utils.JREUtils;
import org.json.JSONArray;
import org.json.JSONObject;
import org.lwjgl.glfw.CallbackBridge;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.net.URLEncoder;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * EZ LAUNCHER Mobil 4.0.1 — kendi uygulamamız + gömülü Java runtime.
 * Hesap, sürüm listesi, sunucular, Modrinth mod arama ve site tek uygulamada.
 * Minecraft Java oyun motoru (istemci) uygulamanın kendi sürecinde çalışır:
 * OYNA, seçili sürümü Mojang'ın resmî sunucularından indirir ve gömülü
 * Java 8/17/21 + LWJGL3 + GL4ES runtime'ı ile başlatır. Harici launcher gerekmez.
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
    private static final int C_BORDER = 0xFF000000;
    private static final String SITE_URL = "https://krezvilo.com.tr/launcher/";
    private static final String MANIFEST_URL = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
    private static final String MANIFEST_FALLBACK = "https://launchermeta.mojang.com/mc/game/version_manifest_v2.json";
    private static final String MODRINTH_URL = "https://api.modrinth.com/v2/search";
    private static final String SERVER_STATUS_URL = "https://api.mcsrvstat.us/3/";
    private static final String UA = "EZLauncherMobile/4.0.1 (+https://krezvilo.com.tr)";
    private static final String APP_VERSION = "4.0.1";
    private static final String[] TAB_LABELS = {"Ana Sayfa", "Sürümler", "Sunucular", "Modlar", "Site"};
    private static final String[][] DEFAULT_SERVERS = {
            {"Wynncraft", "play.wynncraft.com"},
            {"CubeCraft", "play.cubecraft.net"},
            {"2b2t", "connect.2b2t.org"},
            {"Minehut", "minehut.com"},
            {"PikaNetwork", "play.pika-network.net"},
            {"DonutSMP", "donutsmp.net"},
    };

    private SharedPreferences prefs;
    private FrameLayout content;
    private final TextView[] tabButtons = new TextView[TAB_LABELS.length];
    private final View[] tabViews = new View[TAB_LABELS.length];
    private int currentTab = 0;

    // Ana sayfa
    private TextView tvHomeAccount;
    private TextView tvHomeAccountType;
    private TextView tvHomeVersion;
    private TextView tvHomeVersionMeta;
    private TextView tvHomeLauncher;
    private Button btnPlay;
    private volatile boolean launching = false;

    // Sürümler
    private LinearLayout versionsList;
    private EditText versionSearch;
    private TextView versionsStatus;
    private final JSONArray versionsData = new JSONArray();
    private String latestRelease = "";
    private String latestSnapshot = "";
    private String versionFilter = "release";
    private boolean versionsLoading = false;
    private boolean versionsLoaded = false;
    private final TextView[] versionFilterChips = new TextView[4];

    // Sunucular
    private LinearLayout serversList;
    private EditText serverNameInput;
    private EditText serverIpInput;
    private final Map<String, String> serverStatus = new HashMap<>();

    // Modlar
    private LinearLayout modsList;
    private EditText modsSearch;
    private TextView modsStatus;
    private boolean modsLoading = false;
    private boolean modsLoaded = false;

    // Site
    private WebView webView;

    // Oyun katmanı (uygulama içi oyun yüzeyi + dokunmatik kontroller)
    private FrameLayout rootContainer;
    private FrameLayout gameLayer;
    private SurfaceView gameSurface;
    private LinearLayout gameControls;
    private LinearLayout gameChatBar;
    private EditText gameChatInput;
    private TextView gameControlsToggle;
    private TextView gameStatusText;

    private volatile boolean gameLaunchPending = false;
    private volatile boolean gameLaunchStarted = false;
    private volatile boolean gameSurfaceReady = false;
    private volatile boolean gameExited = false;
    private volatile VersionInfo pendingVersion;
    private int gameWindowW = 0;
    private int gameWindowH = 0;
    // Dokunmatik fare durumu (yalnızca UI iş parçacığı)
    private float touchStartX, touchStartY;
    private long touchDownAt;
    private boolean touchMoved;
    private boolean touchLeftHeld;
    private boolean touchRightHeld;
    private boolean landscapeForced = false;
    private final Runnable longPressRunnable = new Runnable() {
        @Override
        public void run() {
            if (!touchMoved && !touchLeftHeld && gameSurfaceReady) {
                touchLeftHeld = true;
                touchMoved = true; // uzun basıştan sonra "tık" sayılmasın
                CallbackBridge.sendMouseButton(0, true);
                if (gameStatusText != null) gameStatusText.setText("Madencilik / basılı tut: sol tuş");
            }
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences("ez_mobile_v2", MODE_PRIVATE);
        // JNI köprüleri: libpojavexec/pojavexec_awt/exithook yüklenir ve DVM (Dalvik) kaydedilir.
        // Bu, JVM başlatılmadan önce UI iş parçacığında yapılmalıdır.
        try {
            CallbackBridge.isGrabbing();
            net.kdt.pojavlaunch.MainActivity.init(getApplicationContext());
        } catch (Throwable t) {
            android.util.Log.e("EZLAUNCHER", "JNI köprüsü yüklenemedi", t);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setContentView(buildRoot());
        showTab(0);
        loadVersions(false);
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
        b.setBackground(box(primary ? C_GREEN : 0xFF2E2C29, 3, primary ? C_BORDER : 0xFF3A3835));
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
        e.setBackground(box(C_INPUT, 3, C_BORDER));
        e.setPadding(dp(10), dp(9), dp(10), dp(9));
        return e;
    }

    private LinearLayout card(String title) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(box(C_PANEL, 4, C_BORDER));
        card.setPadding(dp(14), dp(12), dp(14), dp(14));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, 0, 0, dp(12));
        card.setLayoutParams(lp);
        if (title != null) {
            TextView t = text(title, 12, C_GREEN_LIGHT, true);
            t.setAllCaps(true);
            t.setLetterSpacing(0.08f);
            LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            tlp.setMargins(0, 0, 0, dp(10));
            card.addView(t, tlp);
        }
        return card;
    }

    private ScrollView scrollColumn(LinearLayout col) {
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(C_BG);
        scroll.addView(col, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return scroll;
    }

    private LinearLayout pageColumn() {
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(14), dp(14), dp(14), dp(26));
        return col;
    }

    private void addTitle(LinearLayout col, String title, String subtitle) {
        col.addView(text(title, 24, C_TEXT, true));
        TextView sub = text(subtitle, 12, C_MUTED, false);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, dp(2), 0, dp(14));
        col.addView(sub, lp);
    }

    // ---------- Kök ve sekmeler ----------
    private View buildRoot() {
        rootContainer = new FrameLayout(this);
        rootContainer.setBackgroundColor(C_BG);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(C_BG);

        content = new FrameLayout(this);
        root.addView(content, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        LinearLayout nav = new LinearLayout(this);
        nav.setOrientation(LinearLayout.HORIZONTAL);
        nav.setBackgroundColor(C_RAIL);
        nav.setPadding(dp(4), dp(4), dp(4), dp(4));
        for (int i = 0; i < TAB_LABELS.length; i++) {
            final int index = i;
            TextView b = text(TAB_LABELS[i], 10.5f, C_MUTED, true);
            b.setGravity(Gravity.CENTER);
            b.setPadding(0, dp(12), 0, dp(12));
            b.setSingleLine(true);
            b.setOnClickListener(v -> showTab(index));
            tabButtons[i] = b;
            nav.addView(b, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        }
        root.addView(nav, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        rootContainer.addView(root, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        gameLayer = buildGameLayer();
        gameLayer.setVisibility(View.GONE);
        rootContainer.addView(gameLayer, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        return rootContainer;
    }

    // ---------- Oyun katmanı: SurfaceView + dokunmatik fare + ekran kontrolleri ----------

    private FrameLayout buildGameLayer() {
        FrameLayout layer = new FrameLayout(this);
        layer.setBackgroundColor(Color.BLACK);

        gameSurface = new SurfaceView(this);
        gameSurface.setFocusable(false);
        gameSurface.getHolder().addCallback(new SurfaceHolder.Callback() {
            @Override
            public void surfaceCreated(SurfaceHolder holder) {
                try {
                    JREUtils.setupBridgeWindow(holder.getSurface());
                } catch (Throwable t) {
                    android.util.Log.e("EZLAUNCHER", "setupBridgeWindow başarısız", t);
                }
            }

            @Override
            public void surfaceChanged(SurfaceHolder holder, int format, int width, int height) {
                if (width <= 0 || height <= 0) return;
                gameWindowW = width;
                gameWindowH = height;
                JREUtils.windowWidth = width;
                JREUtils.windowHeight = height;
                CallbackBridge.windowWidth = width;
                CallbackBridge.windowHeight = height;
                gameSurfaceReady = true;
                if (gameLaunchPending && !gameLaunchStarted) {
                    startGameJvm();
                }
                if (GameLauncher.sJvmStarted) {
                    try {
                        CallbackBridge.sendUpdateWindowSize(width, height);
                    } catch (Throwable ignored) {
                    }
                }
            }

            @Override
            public void surfaceDestroyed(SurfaceHolder holder) {
                gameSurfaceReady = false;
                if (!GameLauncher.sJvmStarted) {
                    try {
                        JREUtils.releaseBridgeWindow();
                    } catch (Throwable ignored) {
                    }
                }
            }
        });
        gameSurface.setOnTouchListener((v, ev) -> handleGameTouch(ev));
        layer.addView(gameSurface, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // Üst durum yazısı + kontrolleri gizle/göster
        FrameLayout overlay = new FrameLayout(this);

        gameStatusText = text("OYUN · dokun = sol tık · basılı tut = kaz · 2. parmak = sağ tık", 10, 0xCCFFFFFF, true);
        gameStatusText.setShadowLayer(3f, 1f, 1f, Color.BLACK);
        FrameLayout.LayoutParams stlp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        stlp.gravity = Gravity.TOP | Gravity.START;
        stlp.setMargins(dp(8), dp(6), dp(78), 0);
        overlay.addView(gameStatusText, stlp);

        gameControlsToggle = gameTextButton("GİZLE");
        FrameLayout.LayoutParams tglp = new FrameLayout.LayoutParams(dp(68), dp(34));
        tglp.gravity = Gravity.TOP | Gravity.END;
        tglp.setMargins(0, dp(4), dp(6), 0);
        gameControlsToggle.setOnClickListener(v -> {
            boolean show = gameControls.getVisibility() != View.VISIBLE;
            gameControls.setVisibility(show ? View.VISIBLE : View.GONE);
            gameControlsToggle.setText(show ? "GİZLE" : "KONTROL");
        });
        overlay.addView(gameControlsToggle, tglp);

        // Sohbet / yazı çubuğu (üstte, başlangıçta gizli)
        gameChatBar = new LinearLayout(this);
        gameChatBar.setOrientation(LinearLayout.HORIZONTAL);
        gameChatBar.setBackgroundColor(0xCC1C1B1A);
        gameChatBar.setPadding(dp(6), dp(4), dp(6), dp(4));
        gameChatInput = new EditText(this);
        gameChatInput.setHint("Sohbete yaz veya /komut");
        gameChatInput.setHintTextColor(C_MUTED);
        gameChatInput.setTextColor(C_TEXT);
        gameChatInput.setTextSize(13);
        gameChatInput.setSingleLine(true);
        gameChatInput.setInputType(InputType.TYPE_CLASS_TEXT);
        gameChatInput.setBackground(box(C_INPUT, 3, C_BORDER));
        gameChatInput.setPadding(dp(8), dp(6), dp(8), dp(6));
        gameChatBar.addView(gameChatInput, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView send = gameTextButton("GÖNDER");
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(dp(82), ViewGroup.LayoutParams.WRAP_CONTENT);
        slp.setMargins(dp(6), 0, 0, 0);
        send.setOnClickListener(v -> sendGameChat());
        gameChatBar.addView(send, slp);
        TextView closeChat = gameTextButton("KAPAT");
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(dp(74), ViewGroup.LayoutParams.WRAP_CONTENT);
        clp.setMargins(dp(6), 0, 0, 0);
        closeChat.setOnClickListener(v -> hideGameChat());
        gameChatBar.addView(closeChat, clp);
        FrameLayout.LayoutParams cblp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        cblp.gravity = Gravity.TOP;
        cblp.setMargins(dp(6), dp(42), dp(6), 0);
        gameChatBar.setVisibility(View.GONE);
        overlay.addView(gameChatBar, cblp);

        // Ekran kontrolleri
        gameControls = new LinearLayout(this);
        gameControls.setOrientation(LinearLayout.HORIZONTAL);
        FrameLayout.LayoutParams gclp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        gclp.gravity = Gravity.BOTTOM;
        gclp.setMargins(dp(8), 0, dp(8), dp(10));
        overlay.addView(gameControls, gclp);

        // Sol küme: W / A S D / SHIFT SPACE E
        LinearLayout left = new LinearLayout(this);
        left.setOrientation(LinearLayout.VERTICAL);
        LinearLayout rowW = new LinearLayout(this);
        rowW.setOrientation(LinearLayout.HORIZONTAL);
        rowW.addView(gameKeyPad("W", 87), keyLp(dp(50), 0));
        left.addView(rowW);
        LinearLayout rowAsd = new LinearLayout(this);
        rowAsd.setOrientation(LinearLayout.HORIZONTAL);
        rowAsd.addView(gameKeyPad("A", 65), keyLp(dp(50), 0));
        rowAsd.addView(gameKeyPad("S", 83), keyLp(dp(50), dp(6)));
        rowAsd.addView(gameKeyPad("D", 68), keyLp(dp(50), dp(6)));
        left.addView(rowAsd);
        LinearLayout rowSh = new LinearLayout(this);
        rowSh.setOrientation(LinearLayout.HORIZONTAL);
        rowSh.addView(gameKeyPad("SHIFT", 340), keyLp(dp(74), 0));
        rowSh.addView(gameKeyPad("SPACE", 32), keyLp(dp(92), dp(6)));
        rowSh.addView(gameKeyPad("E", 69), keyLp(dp(50), dp(6)));
        left.addView(rowSh);
        LinearLayout.LayoutParams llp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        gameControls.addView(left, llp);

        // Sağ küme: ESC TAB / YAZ Q
        LinearLayout right = new LinearLayout(this);
        right.setOrientation(LinearLayout.VERTICAL);
        LinearLayout rowTop = new LinearLayout(this);
        rowTop.setOrientation(LinearLayout.HORIZONTAL);
        rowTop.addView(gameKeyPad("ESC", 256), keyLp(dp(58), 0));
        rowTop.addView(gameKeyPad("TAB", 258), keyLp(dp(58), dp(6)));
        right.addView(rowTop);
        LinearLayout rowMid = new LinearLayout(this);
        rowMid.setOrientation(LinearLayout.HORIZONTAL);
        TextView chatBtn = gameTextButton("YAZ");
        LinearLayout.LayoutParams chatLp = new LinearLayout.LayoutParams(dp(64), dp(44));
        chatBtn.setOnClickListener(v -> showGameChat());
        rowMid.addView(chatBtn, chatLp);
        rowMid.addView(gameKeyPad("Q", 81), keyLp(dp(52), dp(6)));
        right.addView(rowMid);
        LinearLayout rowChat = new LinearLayout(this);
        rowChat.setOrientation(LinearLayout.HORIZONTAL);
        rowChat.addView(gameKeyPad("⇧", 344), keyLp(dp(56), 0));
        right.addView(rowChat);
        LinearLayout.LayoutParams rlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        gameControls.addView(right, rlp);

        layer.addView(overlay, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        layer.setOnClickListener(v -> {
        });
        return layer;
    }

    private LinearLayout.LayoutParams keyLp(int widthPx, int marginLeftPx) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(widthPx, dp(44));
        lp.setMargins(marginLeftPx, dp(3), 0, dp(3));
        return lp;
    }

    private TextView gameTextButton(String label) {
        TextView tv = new TextView(this);
        tv.setText(label);
        tv.setTextColor(0xFFFFFFFF);
        tv.setTextSize(11);
        tv.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        tv.setGravity(Gravity.CENTER);
        tv.setBackground(box(0x88232220, 4, 0xFF000000));
        tv.setPadding(dp(6), dp(6), dp(6), dp(6));
        tv.setClickable(true);
        tv.setFocusable(false);
        return tv;
    }

    /** Basılı tutulabilen GLFW tuş düğmesi (dokunma = tuş aşağı, bırakma = tuş yukarı). */
    private View gameKeyPad(String label, final int keyCode) {
        final TextView tv = new TextView(this);
        tv.setText(label);
        tv.setTextColor(0xFFFFFFFF);
        tv.setTextSize(12);
        tv.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        tv.setGravity(Gravity.CENTER);
        tv.setBackground(box(0x99232220, 4, 0xFF000000));
        tv.setFocusable(false);
        tv.setClickable(true);
        tv.setOnTouchListener((v, ev) -> {
            switch (ev.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    CallbackBridge.setModifiers(keyCode, true);
                    CallbackBridge.sendKeyPress(keyCode, 0, CallbackBridge.getCurrentMods(), true);
                    tv.setBackground(box(C_GREEN, 4, 0xFF000000));
                    return true;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    CallbackBridge.sendKeyPress(keyCode, 0, CallbackBridge.getCurrentMods(), false);
                    CallbackBridge.setModifiers(keyCode, false);
                    tv.setBackground(box(0x99232220, 4, 0xFF000000));
                    return true;
                default:
                    return true;
            }
        });
        return tv;
    }

    private boolean handleGameTouch(MotionEvent ev) {
        if (!gameSurfaceReady) return true;
        int action = ev.getActionMasked();
        switch (action) {
            case MotionEvent.ACTION_DOWN: {
                touchStartX = ev.getX();
                touchStartY = ev.getY();
                touchMoved = false;
                touchDownAt = System.currentTimeMillis();
                CallbackBridge.sendCursorPos(ev.getX(), ev.getY());
                gameSurface.removeCallbacks(longPressRunnable);
                gameSurface.postDelayed(longPressRunnable, ViewConfiguration.getLongPressTimeout());
                return true;
            }
            case MotionEvent.ACTION_POINTER_DOWN: {
                int idx = ev.getActionIndex();
                if (idx > 0 && !touchRightHeld) {
                    touchRightHeld = true;
                    CallbackBridge.sendCursorPos(ev.getX(idx), ev.getY(idx));
                    CallbackBridge.sendMouseButton(1, true);
                }
                return true;
            }
            case MotionEvent.ACTION_POINTER_UP: {
                int idx = ev.getActionIndex();
                if (idx > 0 && touchRightHeld) {
                    touchRightHeld = false;
                    CallbackBridge.sendMouseButton(1, false);
                }
                return true;
            }
            case MotionEvent.ACTION_MOVE: {
                int idx = ev.findPointerIndex(ev.getPointerId(0));
                if (idx < 0) idx = 0;
                float x = ev.getX(idx);
                float y = ev.getY(idx);
                float dx = x - touchStartX;
                float dy = y - touchStartY;
                int slop = dp(10);
                if (!touchMoved && dx * dx + dy * dy > (float) slop * slop) {
                    touchMoved = true;
                    gameSurface.removeCallbacks(longPressRunnable);
                }
                if (!touchLeftHeld) CallbackBridge.sendCursorPos(x, y);
                return true;
            }
            case MotionEvent.ACTION_UP: {
                gameSurface.removeCallbacks(longPressRunnable);
                if (touchRightHeld) {
                    touchRightHeld = false;
                    CallbackBridge.sendMouseButton(1, false);
                }
                if (touchLeftHeld) {
                    touchLeftHeld = false;
                    CallbackBridge.sendMouseButton(0, false);
                } else if (!touchMoved) {
                    // Kısa dokunuş = sol tık
                    CallbackBridge.sendMouseButton(0, true);
                    gameSurface.postDelayed(() -> {
                        if (!touchLeftHeld) CallbackBridge.sendMouseButton(0, false);
                    }, 45);
                }
                return true;
            }
            case MotionEvent.ACTION_CANCEL: {
                gameSurface.removeCallbacks(longPressRunnable);
                if (touchLeftHeld) {
                    touchLeftHeld = false;
                    CallbackBridge.sendMouseButton(0, false);
                }
                if (touchRightHeld) {
                    touchRightHeld = false;
                    CallbackBridge.sendMouseButton(1, false);
                }
                return true;
            }
            default:
                return true;
        }
    }

    private void showGameChat() {
        gameChatBar.setVisibility(View.VISIBLE);
        gameChatInput.setText("");
        gameChatInput.requestFocus();
        try {
            InputMethodManager imm = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
            if (imm != null) imm.showSoftInput(gameChatInput, InputMethodManager.SHOW_IMPLICIT);
        } catch (Throwable ignored) {
        }
    }

    private void hideGameChat() {
        gameChatBar.setVisibility(View.GONE);
        try {
            InputMethodManager imm = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
            if (imm != null) imm.hideSoftInputFromWindow(gameChatInput.getWindowToken(), 0);
        } catch (Throwable ignored) {
        }
        gameSurface.requestFocus();
    }

    private void sendGameChat() {
        String msg = gameChatInput.getText() == null ? "" : gameChatInput.getText().toString();
        hideGameChat();
        if (msg.isEmpty()) return;
        final Handler main = new Handler(Looper.getMainLooper());
        // T = sohbeti aç (vanilla varsayılan tuş ataması), ardından karakterler ve Enter.
        CallbackBridge.sendKeyPress(84, 't', 0, CallbackBridge.getCurrentMods(), true);
        CallbackBridge.sendKeyPress(84, '\u0000', 0, CallbackBridge.getCurrentMods(), false);
        main.postDelayed(() -> {
            for (int i = 0; i < msg.length(); i++) {
                char c = msg.charAt(i);
                if (c != '\n' && c != '\r') CallbackBridge.sendChar(c, 0);
            }
            main.postDelayed(() -> {
                CallbackBridge.sendKeyPress(257, CallbackBridge.getCurrentMods(), true);
                CallbackBridge.sendKeyPress(257, CallbackBridge.getCurrentMods(), false);
            }, 80);
        }, 180);
    }

    /** Oyun katmanını gösterir; SurfaceView yüzeyi hazır olunca JVM başlatılır. */
    private void enterGameLayer(VersionInfo vi) {
        pendingVersion = vi;
        gameLaunchPending = true;
        gameLaunchStarted = false;
        gameExited = false;
        gameSurfaceReady = false;
        gameChatBar.setVisibility(View.GONE);
        gameControls.setVisibility(View.VISIBLE);
        gameControlsToggle.setText("GİZLE");
        if (gameStatusText != null) gameStatusText.setText("OYUN başlatılıyor…");
        gameLayer.setVisibility(View.VISIBLE);
        // Yatay oyun deneyimi (Activity configChanges ile yeniden oluşturulmaz).
        try {
            if (!landscapeForced) {
                landscapeForced = true;
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
            }
        } catch (Throwable ignored) {
        }
        if (gameSurfaceReady && !gameLaunchStarted) startGameJvm();
    }

    private void startGameJvm() {
        if (gameLaunchStarted || pendingVersion == null) return;
        if (GameLauncher.sJvmStarted) {
            showGameExitUi(-1, "Bu uygulama oturumunda JVM zaten bir kez başlatıldı. Yeniden oynamak için uygulamayı kapatıp aç.", true);
            return;
        }
        gameLaunchStarted = true;
        final MainActivity activity = this;
        final VersionInfo vi = pendingVersion;
        Thread t = new Thread(() -> {
            int exitCode = -999;
            String error = null;
            try {
                GameLauncher.ProgressListener listener = (stage, percent) -> activity.runOnUiThread(() -> {
                    if (gameStatusText != null) gameStatusText.setText(stage + (percent > 0 && percent < 100 ? " · %" + percent : ""));
                });
                exitCode = GameLauncher.launchVersion(activity, vi, listener);
            } catch (Throwable e) {
                error = e.getMessage() == null ? e.toString() : e.getMessage();
                android.util.Log.e("EZLAUNCHER", "Oyun başlatma hatası", e);
            }
            final int code = exitCode;
            final String err = error;
            activity.runOnUiThread(() -> activity.showGameExitUi(code, err, false));
        }, "ez-jvm");
        t.setDaemon(true);
        t.start();
    }

    private void showGameExitUi(final int code, final String error, final boolean neverStarted) {
        gameLaunchPending = false;
        gameExited = true;
        launching = false;
        if (btnPlay != null) {
            btnPlay.setEnabled(true);
            btnPlay.setText("OYNA");
        }
        if (!neverStarted) {
            try {
                JREUtils.releaseBridgeWindow();
            } catch (Throwable ignored) {
            }
        }
        if (gameLayer != null) gameLayer.setVisibility(View.GONE);
        gameSurfaceReady = false;
        if (landscapeForced) {
            landscapeForced = false;
            try {
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
            } catch (Throwable ignored) {
            }
        }
        if (error != null) {
            if (tvHomeLauncher != null) {
                tvHomeLauncher.setText("Başlatılamadı: " + error);
                tvHomeLauncher.setTextColor(C_DANGER);
            }
            new AlertDialog.Builder(this)
                    .setTitle("Oyun başlatılamadı")
                    .setMessage(error + "\n\nİpucu: 1.13 ve üzeri bir sürüm seçtiğinden ve internet bağlantın olduğundan emin ol. Ayrıntılar: files/data/latestlog.txt")
                    .setPositiveButton("Kapat", null)
                    .show();
        } else {
            refreshLauncherStatus();
            if (GameLauncher.sJvmStarted) {
                if (btnPlay != null) tvHomeLauncher.setText("Oyun oturumu kapandı · yeniden oynamak için uygulamayı kapatıp aç");
                tvHomeLauncher.setTextColor(C_MUTED);
            }
            new AlertDialog.Builder(this)
                    .setTitle("Oyun kapandı")
                    .setMessage("Minecraft oturumu sona erdi (çıkış kodu " + code + ")."
                            + (GameLauncher.sJvmStarted ? "\n\nAndroid'de bir süreçte JVM yalnızca bir kez başlatılabilir; tekrar oynamak için EZ LAUNCHER'ı kapatıp yeniden açman gerekiyor." : ""))
                    .setPositiveButton("Tamam", null)
                    .show();
        }
    }

    private void showTab(int index) {
        currentTab = index;
        content.removeAllViews();
        if (tabViews[index] == null) {
            if (index == 0) tabViews[index] = buildHomeView();
            else if (index == 1) tabViews[index] = buildVersionsView();
            else if (index == 2) tabViews[index] = buildServersView();
            else if (index == 3) tabViews[index] = buildModsView();
            else tabViews[index] = buildSiteView();
        }
        content.addView(tabViews[index], new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        for (int i = 0; i < tabButtons.length; i++) {
            tabButtons[i].setTextColor(i == index ? C_GREEN_LIGHT : C_MUTED);
            tabButtons[i].setBackground(i == index ? box(C_PANEL, 3, C_BORDER) : null);
        }
        if (index == 1) {
            loadVersions(false);
            renderVersions();
        } else if (index == 2) {
            renderServers();
        } else if (index == 3 && !modsLoaded && !modsLoading) {
            searchMods("");
        } else if (index == 0) {
            updateHome();
        }
    }

    // ---------- Ana sayfa ----------
    private View buildHomeView() {
        LinearLayout col = pageColumn();

        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        TextView title = text("EZ LAUNCHER", 26, C_TEXT, true);
        head.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView badge = text("MOBİL " + APP_VERSION, 10, Color.WHITE, true);
        badge.setBackground(box(C_GREEN, 3, C_BORDER));
        badge.setPadding(dp(8), dp(4), dp(8), dp(4));
        head.addView(badge);
        col.addView(head);
        TextView sub = text("Kendi oyun motoru ve Java runtime'ı ile çalışır · hesap, sürüm, sunucu, mod tek yerde.", 12, C_MUTED, false);
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        slp.setMargins(0, dp(3), 0, dp(14));
        col.addView(sub, slp);

        // Hesap kartı
        LinearLayout acc = card("Hesap");
        LinearLayout accRow = new LinearLayout(this);
        accRow.setOrientation(LinearLayout.HORIZONTAL);
        accRow.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout accCol = new LinearLayout(this);
        accCol.setOrientation(LinearLayout.VERTICAL);
        tvHomeAccount = text("—", 18, C_TEXT, true);
        tvHomeAccountType = text("Çevrimdışı", 11, C_GREEN_LIGHT, true);
        accCol.addView(tvHomeAccount);
        accCol.addView(tvHomeAccountType);
        accRow.addView(accCol, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        Button accBtn = button("Değiştir", false);
        accBtn.setOnClickListener(v -> showAccountDialog());
        accRow.addView(accBtn);
        acc.addView(accRow);
        TextView accHint = text("Çevrimdışı hesap adı. Oyunu EZ LAUNCHER kendi içinde başlatır; başka bir launcher kurmanız gerekmez.", 11, C_MUTED, false);
        LinearLayout.LayoutParams ahlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        ahlp.setMargins(0, dp(8), 0, 0);
        acc.addView(accHint, ahlp);
        col.addView(acc);

        // Sürüm kartı
        LinearLayout ver = card("Seçili Sürüm");
        LinearLayout verRow = new LinearLayout(this);
        verRow.setOrientation(LinearLayout.HORIZONTAL);
        verRow.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout verCol = new LinearLayout(this);
        verCol.setOrientation(LinearLayout.VERTICAL);
        tvHomeVersion = text("—", 18, C_TEXT, true);
        tvHomeVersionMeta = text("Sürüm listesi yükleniyor…", 11, C_MUTED, false);
        verCol.addView(tvHomeVersion);
        verCol.addView(tvHomeVersionMeta);
        verRow.addView(verCol, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        Button verBtn = button("Sürüm Seç", false);
        verBtn.setOnClickListener(v -> showTab(1));
        verRow.addView(verBtn);
        ver.addView(verRow);
        col.addView(ver);

        // Oyna kartı
        LinearLayout play = card("Oyunu Başlat");
        btnPlay = button("OYNA", true);
        btnPlay.setTextSize(18);
        btnPlay.setMinHeight(dp(56));
        btnPlay.setOnClickListener(v -> handlePlay());
        play.addView(btnPlay, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        tvHomeLauncher = text("Oyun motoru hazır · kendi içinde başlatır", 12, C_TEXT, true);
        LinearLayout.LayoutParams lplp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lplp.setMargins(0, dp(10), 0, 0);
        play.addView(tvHomeLauncher, lplp);
        TextView playHint = text("OYNA: Seçili sürümün Minecraft istemcisini (oyun motoru) Mojang'ın resmî sunucularından indirir; gömülü Java 8/17/21, LWJGL3, GL4ES ve OpenAL runtime'ı ile telefonda uygulamanın kendi içinde başlatır. PojavLauncher / Fold Craft gibi başka bir launcher gerekmez.", 11, C_MUTED, false);
        LinearLayout.LayoutParams phlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        phlp.setMargins(0, dp(6), 0, 0);
        play.addView(playHint, phlp);
        col.addView(play);

        // Site kartı
        LinearLayout site = card("Krezvilo & Site");
        LinearLayout siteRow = new LinearLayout(this);
        siteRow.setOrientation(LinearLayout.HORIZONTAL);
        Button openSite = button("Siteyi Aç", true);
        openSite.setOnClickListener(v -> showTab(4));
        siteRow.addView(openSite, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        Button dlWin = button("Windows Launcher", false);
        LinearLayout.LayoutParams dlp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        dlp.setMargins(dp(8), 0, 0, 0);
        dlWin.setOnClickListener(v -> {
            showTab(4);
            if (webView != null) webView.loadUrl("https://krezvilo.com.tr/launcher/#indir");
        });
        siteRow.addView(dlWin, dlp);
        site.addView(siteRow);
        col.addView(site);

        // Bilgi kartı
        LinearLayout info = card("Hakkında");
        info.addView(text("Sürüm " + APP_VERSION + " · Android 6.0+ · Kendi uygulamamız + gömülü Java runtime\n\n• Minecraft Java istemcisi (oyun motoru) ilk açılışta Mojang'ın resmî sunucularından indirilir ve uygulamanın kendi içinde çalışır.\n• Java 8/17/21, LWJGL3, GL4ES, OpenAL ve JNI köprüleri uygulamayla birlikte gelir.\n• Desteklenen sürümler: 1.13 ve üzeri (LWJGL3). Eski LWJGL2 sürümleri desteklenmez.\n• Mod arama Modrinth API'sini kullanır.\n• Sunucu durumu mcsrvstat.us üzerinden sorgulanır.", 12, C_TEXT, false));
        LinearLayout linkRow = new LinearLayout(this);
        linkRow.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams lrlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lrlp.setMargins(0, dp(10), 0, 0);
        Button gh = button("GitHub", false);
        gh.setTextSize(12);
        gh.setOnClickListener(v -> openUrl("https://github.com/omererenhamurcu55-ai/ez-launcher"));
        linkRow.addView(gh, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        Button siteBtn = button("krezvilo.com.tr", false);
        siteBtn.setTextSize(12);
        LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        plp.setMargins(dp(8), 0, 0, 0);
        siteBtn.setOnClickListener(v -> openUrl("https://krezvilo.com.tr/launcher/"));
        linkRow.addView(siteBtn, plp);
        info.addView(linkRow, lrlp);
        col.addView(info);

        updateHome();
        return scrollColumn(col);
    }

    private void updateHome() {
        String account = prefs.getString("account_name", "");
        if (tvHomeAccount != null) tvHomeAccount.setText(account.isEmpty() ? "Hesap eklenmedi" : account);
        if (tvHomeAccountType != null) tvHomeAccountType.setText(account.isEmpty() ? "Değiştirmek için dokun" : "Çevrimdışı hesap");
        String selected = prefs.getString("selected_version", "");
        if (tvHomeVersion != null) tvHomeVersion.setText(selected.isEmpty() ? "—" : selected);
        if (tvHomeVersionMeta != null) {
            String type = prefs.getString("selected_version_type", "");
            String rel = latestRelease;
            if (selected.isEmpty()) {
                tvHomeVersionMeta.setText(versionsLoaded ? "Sürüm seçmek için Sürümler sekmesini aç" : "Sürüm listesi yükleniyor…");
            } else {
                String typeLabel = "release".equals(type) ? "Kararlı sürüm" : "snapshot".equals(type) ? "Snapshot" : "Eski sürüm";
                tvHomeVersionMeta.setText(typeLabel + (rel.isEmpty() || !rel.equals(selected) ? "" : " · Son kararlı"));
            }
        }
        refreshLauncherStatus();
    }

    private void refreshLauncherStatus() {
        if (tvHomeLauncher == null) return;
        if (launching) return;
        String version = prefs.getString("selected_version", "");
        tvHomeLauncher.setTextColor(C_GREEN_LIGHT);
        if (version.isEmpty()) {
            tvHomeLauncher.setText("Oyun motoru hazır · sürüm seç, OYNA ile kendi içinde başlat");
        } else {
            tvHomeLauncher.setText("Oyun motoru hazır · " + version + " kendi içinde başlatılır");
        }
    }

    private void showAccountDialog() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(20), dp(8), dp(20), dp(4));
        EditText name = input("Kullanıcı adı (3-16 karakter)", InputType.TYPE_CLASS_TEXT);
        name.setFilters(new InputFilter[]{new InputFilter.LengthFilter(16)});
        name.setText(prefs.getString("account_name", ""));
        box.addView(name);
        TextView hint = text("Yalnızca harf, rakam ve alt çizgi (3-16 karakter). Çevrimdışı hesap; oyun EZ LAUNCHER içinde bu adla başlatılır.", 11, C_MUTED, false);
        LinearLayout.LayoutParams hlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        hlp.setMargins(0, dp(8), 0, 0);
        box.addView(hint, hlp);
        new AlertDialog.Builder(this)
                .setTitle("Hesap")
                .setView(box)
                .setPositiveButton("Kaydet", (d, w) -> {
                    String value = name.getText().toString().trim();
                    if (!value.matches("^[A-Za-z0-9_]{3,16}$")) {
                        Toast.makeText(this, "Kullanıcı adı 3-16 karakter; harf, rakam, alt çizgi olmalı.", Toast.LENGTH_LONG).show();
                        return;
                    }
                    prefs.edit().putString("account_name", value).apply();
                    updateHome();
                    Toast.makeText(this, "Hesap kaydedildi: " + value, Toast.LENGTH_SHORT).show();
                })
                .setNegativeButton("İptal", null)
                .show();
    }

    private void handlePlay() {
        if (launching) {
            Toast.makeText(this, "Oyun zaten başlatılıyor…", Toast.LENGTH_SHORT).show();
            return;
        }
        if (GameLauncher.sJvmStarted) {
            new AlertDialog.Builder(this)
                    .setTitle("Yeniden başlatma gerekli")
                    .setMessage("Android'de bir süreçte JVM yalnızca bir kez başlatılabilir. Tekrar oynamak için EZ LAUNCHER'ı uygulama listesinden kapatıp yeniden aç.")
                    .setPositiveButton("Tamam", null)
                    .show();
            return;
        }
        String account = prefs.getString("account_name", "");
        if (account.isEmpty()) {
            showAccountDialog();
            return;
        }
        String selected = prefs.getString("selected_version", "");
        if (isLikelyUnsupported(selected)) {
            Toast.makeText(this, "Bu sürüm (" + selected + ") LWJGL 2 kullanıyor; Android'de 1.13 ve üzeri sürümler desteklenir.", Toast.LENGTH_LONG).show();
            return;
        }
        launching = true;
        if (btnPlay != null) {
            btnPlay.setEnabled(false);
            btnPlay.setText("HAZIRLANIYOR…");
        }
        final MainActivity activity = this;
        final String accountName = account;
        if (tvHomeLauncher != null) {
            tvHomeLauncher.setTextColor(C_GREEN_LIGHT);
            tvHomeLauncher.setText("Hazırlanıyor…");
        }
        Thread t = new Thread(() -> {
            String errorMessage = null;
            try {
                String ver = selected;
                if (ver == null || ver.isEmpty() || ver.equals("son sürüm")) {
                    ver = latestVersionId();
                }
                final String chosen = ver;
                GameLauncher.ProgressListener listener = (stage, percent) -> runOnUiThread(() -> {
                    if (tvHomeLauncher != null) tvHomeLauncher.setText(stage + (percent > 0 && percent < 100 ? " · %" + percent : ""));
                });
                runOnUiThread(() -> {
                    if (tvHomeLauncher != null) tvHomeLauncher.setText("Sürüm bilgileri alınıyor: " + chosen);
                });
                String filesDir = getFilesDir().getAbsolutePath() + "/data";
                GameLauncher.init(activity.getApplicationContext(), filesDir, accountName);
                runOnUiThread(() -> {
                    if (tvHomeLauncher != null) tvHomeLauncher.setText("Runtime bileşenleri hazırlanıyor…");
                });
                GameLauncher.copyRuntimeComponents(activity);
                VersionInfo vi = GameLauncher.fetchVersion(chosen);
                GameLauncher.installVersion(activity, vi, listener);
                runOnUiThread(() -> {
                    if (tvHomeLauncher != null) {
                        tvHomeLauncher.setText("Oyun başlatılıyor: " + chosen);
                        tvHomeLauncher.setTextColor(C_GREEN_LIGHT);
                    }
                    enterGameLayer(vi);
                });
            } catch (Throwable e) {
                errorMessage = e.getMessage() == null ? e.toString() : e.getMessage();
            }
            if (errorMessage != null) {
                final String err = errorMessage;
                android.util.Log.e("EZLAUNCHER", "Oyun hazırlanamadı", new Throwable(err));
                runOnUiThread(() -> {
                    launching = false;
                    if (btnPlay != null) {
                        btnPlay.setEnabled(true);
                        btnPlay.setText("OYNA");
                    }
                    if (tvHomeLauncher != null) {
                        tvHomeLauncher.setText("Başlatılamadı: " + err);
                        tvHomeLauncher.setTextColor(C_DANGER);
                    }
                    if (isFinishing() || isDestroyed()) return;
                    new AlertDialog.Builder(activity)
                            .setTitle("Oyun başlatılamadı")
                            .setMessage(err + "\n\nİpucu: 1.13 ve üzeri bir sürüm seçtiğinden ve internet bağlantın olduğundan emin ol.")
                            .setPositiveButton("Kapat", null)
                            .show();
                });
            }
        }, "ez-game-prepare");
        t.setDaemon(true);
        t.start();
    }

    private String latestVersionId() throws Exception {
        JSONObject manifest = GameLauncher.fetchVersionManifest();
        JSONObject latest = manifest.optJSONObject("latest");
        if (latest != null) {
            String rel = latest.optString("release", "");
            if (!rel.isEmpty()) return rel;
        }
        JSONArray versions = manifest.getJSONArray("versions");
        if (versions.length() == 0) throw new Exception("Sürüm listesi boş");
        return versions.getJSONObject(0).getString("id");
    }

    /** 1.13+ (LWJGL3) sürümler desteklenir; 1.12.x ve öncesi / alpha-beta / eski snapshot desteklenmez. */
    private static boolean isLikelyUnsupported(String id) {
        if (id == null || id.isEmpty()) return false;
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("^1\\.(\\d+)(?:[.\\-].*)?$").matcher(id);
        if (m.matches()) {
            try {
                return Integer.parseInt(m.group(1)) < 13;
            } catch (Exception ignored) {
                return false;
            }
        }
        java.util.regex.Matcher snap = java.util.regex.Pattern.compile("^(\\d{2})w\\d{2}[a-z]$").matcher(id);
        if (snap.matches()) {
            try {
                return Integer.parseInt(snap.group(1)) < 18;
            } catch (Exception ignored) {
                return false;
            }
        }
        return true; // a1.x, b1.x, c0.x, inf-*, eski snapshot'lar
    }

    private void openUrl(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (Exception err) {
            Toast.makeText(this, "Tarayıcı açılamadı.", Toast.LENGTH_SHORT).show();
        }
    }

    private void copyText(String value) {
        try {
            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("EZ LAUNCHER", value));
        } catch (Exception ignored) { /* yok say */ }
    }

    // ---------- Sürümler ----------
    private View buildVersionsView() {
        LinearLayout col = pageColumn();
        addTitle(col, "Sürümler", "Mojang'ın resmî sürüm manifesti. Bir sürüme dokunarak seç; OYNA seçili sürümü indirip uygulamanın içinde başlatır. (Android'de 1.13+ desteklenir)");

        versionSearch = input("Sürüm ara (örn. 1.20.1, 1.21)", InputType.TYPE_CLASS_TEXT);
        versionSearch.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) { }
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) { }
            @Override public void afterTextChanged(Editable s) { renderVersions(); }
        });
        col.addView(versionSearch);

        LinearLayout chips = new LinearLayout(this);
        chips.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        clp.setMargins(0, dp(10), 0, dp(8));
        String[] labels = {"Sürümler", "Snapshot", "Eski", "Tümü"};
        String[] values = {"release", "snapshot", "old", "all"};
        for (int i = 0; i < labels.length; i++) {
            final int idx = i;
            TextView chip = text(labels[i], 11, C_MUTED, true);
            chip.setGravity(Gravity.CENTER);
            chip.setPadding(dp(4), dp(8), dp(4), dp(8));
            chip.setOnClickListener(v -> {
                versionFilter = values[idx];
                updateFilterChips();
                renderVersions();
            });
            versionFilterChips[i] = chip;
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            if (i > 0) lp.setMargins(dp(6), 0, 0, 0);
            chips.addView(chip, lp);
        }
        col.addView(chips, clp);
        updateFilterChips();

        versionsStatus = text("", 12, C_MUTED, false);
        LinearLayout.LayoutParams stlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        stlp.setMargins(0, 0, 0, dp(8));
        col.addView(versionsStatus, stlp);

        versionsList = new LinearLayout(this);
        versionsList.setOrientation(LinearLayout.VERTICAL);
        col.addView(versionsList, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return scrollColumn(col);
    }

    private void updateFilterChips() {
        String[] values = {"release", "snapshot", "old", "all"};
        for (int i = 0; i < versionFilterChips.length; i++) {
            if (versionFilterChips[i] == null) continue;
            boolean on = values[i].equals(versionFilter);
            versionFilterChips[i].setTextColor(on ? C_TEXT : C_MUTED);
            versionFilterChips[i].setBackground(on ? box(C_GREEN, 3, C_BORDER) : box(C_PANEL_ALT, 3, C_BORDER));
        }
    }

    private void loadVersions(boolean force) {
        if (versionsLoading) return;
        if (!force && versionsLoaded) {
            renderVersions();
            updateHome();
            return;
        }
        String cache = prefs.getString("versions_cache", "");
        if (!force && !cache.isEmpty() && !versionsLoaded) {
            if (parseVersions(cache)) {
                versionsLoaded = true;
                renderVersions();
                updateHome();
                return;
            }
        }
        versionsLoading = true;
        if (versionsStatus != null) versionsStatus.setText("Mojang manifesti yükleniyor…");
        new Thread(() -> {
            String raw = null;
            String error = null;
            try {
                try {
                    raw = Net.get(MANIFEST_URL, UA);
                } catch (Exception first) {
                    raw = Net.get(MANIFEST_FALLBACK, UA);
                }
            } catch (Exception err) {
                error = err.getMessage() == null ? "Bağlantı hatası" : err.getMessage();
            }
            final String data = raw;
            final String fail = error;
            runOnUiThread(() -> {
                versionsLoading = false;
                if (data != null && parseVersions(data)) {
                    versionsLoaded = true;
                    prefs.edit().putString("versions_cache", data).apply();
                    if (prefs.getString("selected_version", "").isEmpty() && !latestRelease.isEmpty()) {
                        prefs.edit().putString("selected_version", latestRelease).putString("selected_version_type", "release").apply();
                    }
                    renderVersions();
                    updateHome();
                } else {
                    if (versionsStatus != null) {
                        versionsStatus.setText("Sürüm listesi alınamadı" + (fail == null ? "" : ": " + fail) + " · Tekrar denemek için Sürümler sekmesine dokun.");
                        versionsStatus.setTextColor(C_DANGER);
                    }
                    if (versionsList != null && versionsList.getChildCount() == 0) {
                        Button retry = button("Tekrar Dene", true);
                        retry.setOnClickListener(v -> loadVersions(true));
                        versionsList.addView(retry);
                    }
                    updateHome();
                }
            });
        }, "ez-versions").start();
    }

    private boolean parseVersions(String raw) {
        try {
            JSONObject root = new JSONObject(raw);
            JSONObject latest = root.optJSONObject("latest");
            if (latest != null) {
                latestRelease = latest.optString("release", latestRelease);
                latestSnapshot = latest.optString("snapshot", latestSnapshot);
            }
            JSONArray list = root.optJSONArray("versions");
            if (list == null) return false;
            synchronized (versionsData) {
                versionsData.length(); // dokunma
                while (versionsData.length() > 0) versionsData.remove(0);
                for (int i = 0; i < list.length(); i++) {
                    JSONObject v = list.optJSONObject(i);
                    if (v != null) versionsData.put(v);
                }
            }
            return versionsData.length() > 0;
        } catch (Exception err) {
            return false;
        }
    }

    private void renderVersions() {
        if (versionsList == null) return;
        versionsList.removeAllViews();
        String query = versionSearch == null ? "" : versionSearch.getText().toString().trim().toLowerCase(Locale.US);
        String selected = prefs.getString("selected_version", "");
        int shown = 0;
        int total = 0;
        synchronized (versionsData) {
            for (int i = 0; i < versionsData.length(); i++) {
                JSONObject v = versionsData.optJSONObject(i);
                if (v == null) continue;
                String id = v.optString("id", "");
                String type = v.optString("type", "");
                if (!"all".equals(versionFilter) && !versionFilter.equals(type)) continue;
                if (!query.isEmpty() && !id.toLowerCase(Locale.US).contains(query)) continue;
                total += 1;
                if (shown >= 120) continue;
                final String versionId = id;
                final String versionType = type;
                boolean isSelected = id.equals(selected);
                LinearLayout row = new LinearLayout(this);
                row.setOrientation(LinearLayout.HORIZONTAL);
                row.setGravity(Gravity.CENTER_VERTICAL);
                row.setBackground(box(C_PANEL, 3, isSelected ? C_GREEN : C_BORDER));
                row.setPadding(dp(12), dp(9), dp(12), dp(9));
                LinearLayout.LayoutParams rlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                rlp.setMargins(0, 0, 0, dp(6));
                row.setLayoutParams(rlp);

                LinearLayout left = new LinearLayout(this);
                left.setOrientation(LinearLayout.VERTICAL);
                TextView name = text(id, 15, C_TEXT, true);
                String releaseTime = v.optString("releaseTime", "");
                String date = releaseTime.length() >= 10 ? releaseTime.substring(0, 10) : "—";
                boolean isLatest = id.equals(latestRelease) || id.equals(latestSnapshot);
                boolean unsupported = isLikelyUnsupported(versionId);
                String metaText = date + (isSelected ? " · Seçili" : isLatest ? " · En son" : "") + (unsupported ? " · LWJGL2 (desteklenmez)" : "");
                TextView meta = text(metaText, 11, isSelected ? C_GREEN_LIGHT : (unsupported ? C_DANGER : C_MUTED), isSelected);
                left.addView(name);
                left.addView(meta);
                row.addView(left, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

                String typeLabel = "release".equals(type) ? "SÜRÜM" : "snapshot".equals(type) ? "SNAPSHOT" : "ESKİ";
                TextView typeBadge = text(typeLabel, 9, "release".equals(type) ? C_GREEN_LIGHT : C_MUTED, true);
                typeBadge.setBackground(box(C_PANEL_ALT, 3, C_BORDER));
                typeBadge.setPadding(dp(7), dp(3), dp(7), dp(3));
                row.addView(typeBadge);

                row.setOnClickListener(view -> {
                    prefs.edit().putString("selected_version", versionId).putString("selected_version_type", versionType).apply();
                    renderVersions();
                    updateHome();
                    Toast.makeText(this, (isLikelyUnsupported(versionId) ? "Uyarı: " + versionId + " LWJGL2 kullanır, Android'de desteklenmez. 1.13+ seçin." : "Sürüm seçildi: " + versionId), Toast.LENGTH_LONG).show();
                });
                versionsList.addView(row);
                shown += 1;
            }
        }
        if (versionsStatus != null) {
            versionsStatus.setTextColor(C_MUTED);
            if (versionsLoading) versionsStatus.setText("Mojang manifesti yükleniyor…");
            else if (total == 0) versionsStatus.setText("Eşleşen sürüm yok.");
            else versionsStatus.setText(total + " sürüm · " + shown + " tanesi gösteriliyor" + (latestRelease.isEmpty() ? "" : " · Son kararlı: " + latestRelease));
        }
    }

    // ---------- Sunucular ----------
    private View buildServersView() {
        LinearLayout col = pageColumn();
        addTitle(col, "Sunucular", "Türk ve popüler sunucular. IP'yi kopyala veya durumu sorgula; oyunda Çok Oyunculu → Sunucu Ekle bölümüne yapıştır.");

        LinearLayout addCard = card("Sunucu Ekle");
        serverNameInput = input("Sunucu adı", InputType.TYPE_CLASS_TEXT);
        serverNameInput.setFilters(new InputFilter[]{new InputFilter.LengthFilter(32)});
        addCard.addView(serverNameInput);
        LinearLayout addRow = new LinearLayout(this);
        addRow.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams arlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        arlp.setMargins(0, dp(8), 0, 0);
        serverIpInput = input("IP veya adres (örn. oyun.sunucu.net)", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        serverIpInput.setFilters(new InputFilter[]{new InputFilter.LengthFilter(64)});
        addRow.addView(serverIpInput, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        Button addBtn = button("Ekle", true);
        LinearLayout.LayoutParams abl = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        abl.setMargins(dp(8), 0, 0, 0);
        addRow.addView(addBtn, abl);
        addBtn.setOnClickListener(v -> addServer());
        addCard.addView(addRow, arlp);
        col.addView(addCard);

        serversList = new LinearLayout(this);
        serversList.setOrientation(LinearLayout.VERTICAL);
        col.addView(serversList, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        renderServers();
        return scrollColumn(col);
    }

    private JSONArray loadCustomServers() {
        try {
            return new JSONArray(prefs.getString("custom_servers", "[]"));
        } catch (Exception err) {
            return new JSONArray();
        }
    }

    private void addServer() {
        String name = serverNameInput.getText().toString().trim();
        String ip = serverIpInput.getText().toString().trim().toLowerCase(Locale.US);
        if (name.isEmpty() || ip.isEmpty()) {
            Toast.makeText(this, "Sunucu adı ve adresi gerekli.", Toast.LENGTH_SHORT).show();
            return;
        }
        if (!ip.matches("^[a-z0-9._:-]{3,64}$")) {
            Toast.makeText(this, "Geçersiz sunucu adresi.", Toast.LENGTH_SHORT).show();
            return;
        }
        JSONArray custom = loadCustomServers();
        if (custom.length() >= 20) {
            Toast.makeText(this, "En fazla 20 özel sunucu eklenebilir.", Toast.LENGTH_SHORT).show();
            return;
        }
        try {
            for (int i = 0; i < custom.length(); i++) {
                JSONObject s = custom.optJSONObject(i);
                if (s != null && ip.equals(s.optString("ip", ""))) {
                    Toast.makeText(this, "Bu sunucu zaten ekli.", Toast.LENGTH_SHORT).show();
                    return;
                }
            }
            custom.put(new JSONObject().put("name", name).put("ip", ip));
            prefs.edit().putString("custom_servers", custom.toString()).apply();
            serverNameInput.setText("");
            serverIpInput.setText("");
            renderServers();
            Toast.makeText(this, "Sunucu eklendi.", Toast.LENGTH_SHORT).show();
        } catch (Exception err) {
            Toast.makeText(this, "Sunucu eklenemedi.", Toast.LENGTH_SHORT).show();
        }
    }

    private void removeCustomServer(String ip) {
        JSONArray custom = loadCustomServers();
        JSONArray next = new JSONArray();
        for (int i = 0; i < custom.length(); i++) {
            JSONObject s = custom.optJSONObject(i);
            if (s != null && !ip.equals(s.optString("ip", ""))) next.put(s);
        }
        prefs.edit().putString("custom_servers", next.toString()).apply();
        serverStatus.remove(ip);
        renderServers();
    }

    private void renderServers() {
        if (serversList == null) return;
        serversList.removeAllViews();
        TextView head = text("POPÜLER SUNUCULAR", 12, C_GREEN_LIGHT, true);
        head.setLetterSpacing(0.08f);
        LinearLayout.LayoutParams hlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        hlp.setMargins(0, 0, 0, dp(8));
        serversList.addView(head, hlp);
        for (String[] s : DEFAULT_SERVERS) addServerRow(s[0], s[1], false);
        JSONArray custom = loadCustomServers();
        if (custom.length() > 0) {
            TextView ch = text("ÖZEL SUNUCULAR", 12, C_GREEN_LIGHT, true);
            ch.setLetterSpacing(0.08f);
            LinearLayout.LayoutParams chlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            chlp.setMargins(0, dp(8), 0, dp(8));
            serversList.addView(ch, chlp);
            for (int i = 0; i < custom.length(); i++) {
                JSONObject s = custom.optJSONObject(i);
                if (s != null) addServerRow(s.optString("name", "—"), s.optString("ip", ""), true);
            }
        }
    }

    private void addServerRow(String name, String ip, boolean custom) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(box(C_PANEL, 4, C_BORDER));
        card.setPadding(dp(12), dp(10), dp(12), dp(10));
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        clp.setMargins(0, 0, 0, dp(8));
        card.setLayoutParams(clp);

        LinearLayout top = new LinearLayout(this);
        top.setOrientation(LinearLayout.HORIZONTAL);
        top.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout names = new LinearLayout(this);
        names.setOrientation(LinearLayout.VERTICAL);
        names.addView(text(name, 15, C_TEXT, true));
        TextView ipView = text(ip, 12, C_GREEN_LIGHT, false);
        ipView.setTypeface(Typeface.MONOSPACE);
        names.addView(ipView);
        top.addView(names, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        Button copy = button("Kopyala", false);
        copy.setTextSize(11);
        copy.setMinHeight(dp(34));
        copy.setPadding(dp(10), dp(4), dp(10), dp(4));
        copy.setOnClickListener(v -> {
            copyText(ip);
            Toast.makeText(this, ip + " kopyalandı.", Toast.LENGTH_SHORT).show();
        });
        top.addView(copy);
        card.addView(top);

        String status = serverStatus.get(ip);
        TextView statusView = text(status == null ? "Durum sorgulanmadı." : status, 11, status == null ? C_MUTED : (status.startsWith("Çevrimiçi") ? C_GREEN_LIGHT : status.startsWith("Çevrimdışı") ? C_DANGER : C_MUTED), false);
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        slp.setMargins(0, dp(8), 0, 0);
        card.addView(statusView, slp);

        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams alps = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        alps.setMargins(0, dp(8), 0, 0);
        Button query = button("Durumu Sorgula", true);
        query.setTextSize(11);
        query.setMinHeight(dp(34));
        query.setPadding(dp(10), dp(4), dp(10), dp(4));
        query.setOnClickListener(v -> queryServer(ip));
        actions.addView(query, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        if (custom) {
            Button del = button("Sil", false);
            del.setTextSize(11);
            del.setMinHeight(dp(34));
            del.setPadding(dp(10), dp(4), dp(10), dp(4));
            LinearLayout.LayoutParams dlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            dlp.setMargins(dp(8), 0, 0, 0);
            del.setOnClickListener(v -> removeCustomServer(ip));
            actions.addView(del, dlp);
        }
        card.addView(actions, alps);
        serversList.addView(card);
    }

    private void queryServer(String ip) {
        serverStatus.put(ip, "Sorgulanıyor…");
        renderServers();
        new Thread(() -> {
            String result;
            try {
                String raw = Net.get(SERVER_STATUS_URL + URLEncoder.encode(ip, "UTF-8"), UA);
                JSONObject root = new JSONObject(raw);
                if (!root.optBoolean("online", false)) {
                    result = "Çevrimdışı veya yanıt vermiyor.";
                } else {
                    JSONObject players = root.optJSONObject("players");
                    JSONObject version = root.optJSONObject("version");
                    int online = players == null ? 0 : players.optInt("online", 0);
                    int max = players == null ? 0 : players.optInt("max", 0);
                    String ver = version == null ? "" : version.optString("name", "");
                    result = "Çevrimiçi · " + online + "/" + max + " oyuncu" + (ver.isEmpty() ? "" : " · " + ver);
                }
            } catch (Exception err) {
                result = "Sorgulanamadı: " + (err.getMessage() == null ? "bağlantı hatası" : err.getMessage());
            }
            final String out = result;
            runOnUiThread(() -> {
                serverStatus.put(ip, out);
                if (currentTab == 2) renderServers();
            });
        }, "ez-server-ping").start();
    }

    // ---------- Modlar (Modrinth) ----------
    private View buildModsView() {
        LinearLayout col = pageColumn();
        addTitle(col, "Modlar", "Modrinth'ten mod ara. Bir moda dokunarak Modrinth sayfasını tarayıcıda aç.");

        LinearLayout searchRow = new LinearLayout(this);
        searchRow.setOrientation(LinearLayout.HORIZONTAL);
        modsSearch = input("Mod ara (örn. sodium, lithium, jei)", InputType.TYPE_CLASS_TEXT);
        modsSearch.setFilters(new InputFilter[]{new InputFilter.LengthFilter(64)});
        searchRow.addView(modsSearch, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        Button searchBtn = button("Ara", true);
        LinearLayout.LayoutParams sblp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        sblp.setMargins(dp(8), 0, 0, 0);
        searchRow.addView(searchBtn, sblp);
        searchBtn.setOnClickListener(v -> searchMods(modsSearch.getText().toString().trim()));
        modsSearch.setOnEditorActionListener((v, actionId, event) -> {
            searchMods(modsSearch.getText().toString().trim());
            return true;
        });
        col.addView(searchRow);

        modsStatus = text("Popüler modlar yükleniyor…", 12, C_MUTED, false);
        LinearLayout.LayoutParams stlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        stlp.setMargins(0, dp(10), 0, dp(8));
        col.addView(modsStatus, stlp);

        modsList = new LinearLayout(this);
        modsList.setOrientation(LinearLayout.VERTICAL);
        col.addView(modsList, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return scrollColumn(col);
    }

    private void searchMods(String query) {
        if (modsLoading) return;
        modsLoading = true;
        if (modsStatus != null) {
            modsStatus.setTextColor(C_MUTED);
            modsStatus.setText("Modrinth'ten aranıyor…");
        }
        final String q = query == null ? "" : query.trim();
        new Thread(() -> {
            JSONArray hits = null;
            String error = null;
            try {
                String facets = URLEncoder.encode("[[\"project_type:mod\"]]", "UTF-8");
                String url = MODRINTH_URL + "?query=" + URLEncoder.encode(q, "UTF-8") + "&limit=20&index=relevance&facets=" + facets;
                JSONObject root = new JSONObject(Net.get(url, UA));
                hits = root.optJSONArray("hits");
            } catch (Exception err) {
                error = err.getMessage() == null ? "Bağlantı hatası" : err.getMessage();
            }
            final JSONArray data = hits;
            final String fail = error;
            runOnUiThread(() -> {
                modsLoading = false;
                modsLoaded = true;
                if (modsList != null) modsList.removeAllViews();
                if (data == null) {
                    if (modsStatus != null) {
                        modsStatus.setTextColor(C_DANGER);
                        modsStatus.setText("Modlar alınamadı: " + fail);
                    }
                    return;
                }
                if (modsStatus != null) {
                    modsStatus.setTextColor(C_MUTED);
                    modsStatus.setText(q.isEmpty() ? "Popüler modlar · " + data.length() + " sonuç" : "\"" + q + "\" için " + data.length() + " sonuç");
                }
                if (modsList == null) return;
                if (data.length() == 0) {
                    modsList.addView(text("Sonuç bulunamadı. Farklı bir arama dene.", 12, C_MUTED, false));
                    return;
                }
                for (int i = 0; i < data.length(); i++) {
                    JSONObject hit = data.optJSONObject(i);
                    if (hit == null) continue;
                    String title = hit.optString("title", "—");
                    String description = hit.optString("description", "");
                    String slug = hit.optString("slug", "");
                    String author = hit.optString("author", "");
                    long downloads = hit.optLong("downloads", 0);
                    int follows = hit.optInt("follows", 0);
                    LinearLayout card = new LinearLayout(this);
                    card.setOrientation(LinearLayout.VERTICAL);
                    card.setBackground(box(C_PANEL, 4, C_BORDER));
                    card.setPadding(dp(12), dp(10), dp(12), dp(10));
                    LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                    clp.setMargins(0, 0, 0, dp(8));
                    card.setLayoutParams(clp);
                    card.addView(text(title, 15, C_TEXT, true));
                    TextView desc = text(description, 12, C_MUTED, false);
                    desc.setMaxLines(3);
                    LinearLayout.LayoutParams dlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                    dlp.setMargins(0, dp(4), 0, 0);
                    card.addView(desc, dlp);
                    TextView meta = text("İndirme: " + fmtCount(downloads) + " · Takipçi: " + fmtCount(follows) + (author.isEmpty() ? "" : " · " + author) + " · Modrinth sayfası →", 11, C_GREEN_LIGHT, true);
                    LinearLayout.LayoutParams mlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                    mlp.setMargins(0, dp(6), 0, 0);
                    card.addView(meta, mlp);
                    final String url = slug.isEmpty() ? "https://modrinth.com/mods" : "https://modrinth.com/mod/" + slug;
                    card.setOnClickListener(v -> openUrl(url));
                    modsList.addView(card);
                }
            });
        }, "ez-modrinth").start();
    }

    private static String fmtCount(long n) {
        if (n >= 1_000_000L) return String.format(Locale.US, "%.1fM", n / 1_000_000.0);
        if (n >= 1_000L) return String.format(Locale.US, "%.1fK", n / 1_000.0);
        return String.valueOf(n);
    }

    // ---------- Site ----------
    private View buildSiteView() {
        LinearLayout wrap = new LinearLayout(this);
        wrap.setOrientation(LinearLayout.VERTICAL);
        wrap.setBackgroundColor(C_BG);

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(C_RAIL);
        bar.setPadding(dp(12), dp(6), dp(8), dp(6));
        bar.addView(text("krezvilo.com.tr", 13, C_TEXT, true), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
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

    // ---------- Yaşam döngüsü ----------
    @Override
    protected void onResume() {
        super.onResume();
        refreshLauncherStatus();
    }

    @Override
    public void onBackPressed() {
        if (gameLayer != null && gameLayer.getVisibility() == View.VISIBLE) {
            if (gameChatBar != null && gameChatBar.getVisibility() == View.VISIBLE) {
                hideGameChat();
                return;
            }
            // Oyun sırasında geri tuşu = ESC (oyun menüsü)
            CallbackBridge.sendKeyPress(256, CallbackBridge.getCurrentMods(), true);
            CallbackBridge.sendKeyPress(256, CallbackBridge.getCurrentMods(), false);
            return;
        }
        if (currentTab == 4 && webView != null && webView.canGoBack()) {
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
        if (gameLayer != null && gameLayer.getVisibility() == View.VISIBLE && !GameLauncher.sJvmStarted) {
            try {
                JREUtils.releaseBridgeWindow();
            } catch (Throwable ignored) {
            }
        }
        if (webView != null) {
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
