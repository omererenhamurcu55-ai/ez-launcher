package org.lwjgl.glfw;

import android.content.ClipData;
import android.content.ClipboardManager;

import net.kdt.pojavlaunch.GrabListener;
import net.kdt.pojavlaunch.MainActivity;

import java.nio.ByteBuffer;
import java.util.ArrayList;

/**
 * Dalvik (Android UI) tarafı CallbackBridge uyum shim'i (PojavLauncher v3 sozlesmesi).
 *
 * libpojavexec.so icindeki input_bridge_v3.c bu sinifin asagidaki statik metodlarini arar:
 *   accessAndroidClipboard(int, String) -> String
 *   onGrabStateChanged(boolean)         -> void
 *   onDirectInputEnable()               -> void
 * ve JNI_OnLoad sirasinda RegisterNatives ile su native metodlari baglar:
 *   nativeSetUseInputStackQueue(boolean), nativeSendChar(char), nativeSendCharMods(char,int),
 *   nativeSendKey(int,int,int,int), nativeSendCursorPos(float,float),
 *   nativeSendMouseButton(int,int,int), nativeSendScroll(double,double), nativeSendScreenSize(int,int)
 * Ayrica standart JNI export'u olan nativeSetInputReady(boolean), nativeSetGrabbing(boolean),
 * nativeSetWindowAttrib(int,int) metodlari da burada bildirilir.
 *
 * NOT: Bu sinifin static baslaticisi libpojavexec.so'yu yukler; boylece JNI_OnLoad ilk kez
 * Dalvik VM ile calisir ve uygulama sureci "DVM" olarak kaydedilir. JVM (JLI_Launch) daha
 * sonra ayni surecte baslatildiginda kutuphane JVM tarafindan tekrar yuklenir ve ikinci VM
 * "runtime" olarak kaydedilir.
 */
public class CallbackBridge {
    public static final int CLIPBOARD_COPY = 2000;
    public static final int CLIPBOARD_PASTE = 2001;
    public static final int CLIPBOARD_OPEN = 2002;

    public static volatile int windowWidth = 854;
    public static volatile int windowHeight = 480;
    public static volatile int physicalWidth = 854;
    public static volatile int physicalHeight = 480;
    public static float mouseX = 0f;
    public static float mouseY = 0f;
    public static volatile boolean holdingAlt;
    public static volatile boolean holdingCapslock;
    public static volatile boolean holdingCtrl;
    public static volatile boolean holdingNumlock;
    public static volatile boolean holdingShift;

    private static boolean isGrabbing = false;
    private static final ArrayList<GrabListener> grabListeners = new ArrayList<>();

    public static native void nativeSetUseInputStackQueue(boolean useInputStackQueue);
    public static native boolean nativeSendChar(char codepoint);
    public static native boolean nativeSendCharMods(char codepoint, int mods);
    public static native void nativeSendKey(int key, int scancode, int action, int mods);
    public static native void nativeSendCursorPos(float x, float y);
    public static native void nativeSendMouseButton(int button, int action, int mods);
    public static native void nativeSendScroll(double xoffset, double yoffset);
    public static native void nativeSendScreenSize(int width, int height);

    public static native boolean nativeSetInputReady(boolean inputReady);
    public static native void nativeSetGrabbing(boolean grabbing);
    public static native void nativeSetWindowAttrib(int attrib, int value);
    public static native ByteBuffer nativeCreateGamepadButtonBuffer();
    public static native ByteBuffer nativeCreateGamepadAxisBuffer();

    static {
        System.loadLibrary("pojavexec");
    }

    // ---- JRE/native tarafindan cagrilan Java metodlari ----

    public static String accessAndroidClipboard(int action, String copyDst) {
        ClipboardManager cm;
        try {
            cm = MainActivity.getClipboardManager();
        } catch (Throwable ignored) {
            return null;
        }
        if (cm == null) return null;
        switch (action) {
            case CLIPBOARD_COPY: {
                if (copyDst == null) return null;
                cm.setPrimaryClip(ClipData.newPlainText("Copy", copyDst));
                return null;
            }
            case CLIPBOARD_PASTE: {
                try {
                    if (cm.hasPrimaryClip() && cm.getPrimaryClipDescription().hasMimeType("text/plain")) {
                        return cm.getPrimaryClip().getItemAt(0).getText().toString();
                    }
                } catch (Throwable ignored) {
                }
                return "";
            }
            case CLIPBOARD_OPEN: {
                if (copyDst != null) {
                    MainActivity.openLink(copyDst);
                }
                return null;
            }
            default:
                return null;
        }
    }

    public static void onGrabStateChanged(boolean grabbing) {
        isGrabbing = grabbing;
        synchronized (grabListeners) {
            for (GrabListener g : grabListeners) {
                try {
                    g.onGrabState(grabbing);
                } catch (Throwable ignored) {
                }
            }
        }
    }

    public static void onDirectInputEnable() {
    }

    // ---- fare / klavye yardimcilari ----

    public static int getCurrentMods() {
        int currMods = 0;
        if (holdingAlt) currMods |= 4;
        if (holdingCapslock) currMods |= 16;
        if (holdingCtrl) currMods |= 2;
        if (holdingNumlock) currMods |= 32;
        if (holdingShift) currMods |= 1;
        return currMods;
    }

    public static boolean isGrabbing() {
        return isGrabbing;
    }

    public static void addGrabListener(GrabListener listener) {
        if (listener == null) return;
        synchronized (grabListeners) {
            if (!grabListeners.contains(listener)) grabListeners.add(listener);
        }
        try {
            listener.onGrabState(isGrabbing);
        } catch (Throwable ignored) {
        }
    }

    public static void removeGrabListener(GrabListener listener) {
        if (listener == null) return;
        synchronized (grabListeners) {
            grabListeners.remove(listener);
        }
    }

    public static void setModifiers(int keyCode, boolean isDown) {
        switch (keyCode) {
            case 280: holdingCapslock = isDown; break;
            case 282: holdingNumlock = isDown; break;
            case 340: holdingShift = isDown; break;
            case 341: holdingCtrl = isDown; break;
            case 342: holdingAlt = isDown; break;
            default: break;
        }
    }

    public static void sendCursorPos(float x, float y) {
        mouseX = x;
        mouseY = y;
        nativeSendCursorPos(x, y);
    }

    public static void sendKeycode(int keycode, char keychar, int scancode, int modifiers, boolean isDown) {
        if (keycode != 0) nativeSendKey(keycode, scancode, isDown ? 1 : 0, modifiers);
        if (isDown && keychar != '\u0000') {
            nativeSendCharMods(keychar, modifiers);
            nativeSendChar(keychar);
        }
    }

    public static void sendChar(char keychar, int modifiers) {
        nativeSendCharMods(keychar, modifiers);
        nativeSendChar(keychar);
    }

    public static void sendKeyPress(int keyCode, int modifiers, boolean status) {
        sendKeyPress(keyCode, '\u0000', 0, modifiers, status);
    }

    public static void sendKeyPress(int keyCode, int scancode, int modifiers, boolean status) {
        sendKeyPress(keyCode, '\u0000', scancode, modifiers, status);
    }

    public static void sendKeyPress(int keyCode, char keyChar, int scancode, int modifiers, boolean status) {
        sendKeycode(keyCode, keyChar, scancode, modifiers, status);
    }

    /** Tek basimlik (down + up) tus olayi gonderir. */
    public static void sendKeyPress(int keyCode) {
        sendKeyPress(keyCode, getCurrentMods(), true);
        sendKeyPress(keyCode, getCurrentMods(), false);
    }

    public static void sendMouseButton(int button, boolean status) {
        sendMouseKeycode(button, getCurrentMods(), status);
    }

    public static void sendMouseKeycode(int button, int modifiers, boolean isDown) {
        nativeSendMouseButton(button, isDown ? 1 : 0, modifiers);
    }

    public static void sendMouseKeycode(int keycode) {
        sendMouseKeycode(keycode, getCurrentMods(), true);
        sendMouseKeycode(keycode, getCurrentMods(), false);
    }

    public static void sendScroll(double xoffset, double yoffset) {
        nativeSendScroll(xoffset, yoffset);
    }

    public static void sendUpdateWindowSize(int w, int h) {
        if (w <= 0 || h <= 0) return;
        windowWidth = w;
        windowHeight = h;
        nativeSendScreenSize(w, h);
    }

    public static void putMouseEventWithCoords(int button, float x, float y) {
        sendCursorPos(x, y);
        sendMouseKeycode(button, getCurrentMods(), true);
        new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(
                () -> sendMouseKeycode(button, getCurrentMods(), false), 40);
    }
}
