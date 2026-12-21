package org.lwjgl.glfw;

import android.content.ClipData;
import android.content.ClipboardManager;
import net.kdt.pojavlaunch.MainActivity;
import java.util.ArrayList;

/**
 * Dalvik (Android) tarafı CallbackBridge uyum shim'i.
 * libpojavexec.so (input_bridge_v3.c) bu sınıfın şu statik metodlarını ister:
 *   accessAndroidClipboard(int, String) -> String
 *   onGrabStateChanged(boolean)
 *   onDirectInputEnable()
 * ve RegisterNatives ile şu native metodları kaydeder:
 *   nativeSetUseInputStackQueue(boolean), nativeSendChar(char), nativeSendCharMods(char,int),
 *   nativeSendKey(int,int,int,int), nativeSendCursorPos(float,float),
 *   nativeSendMouseButton(int,int,int), nativeSendScroll(double,double), nativeSendScreenSize(int,int)
 */
public class CallbackBridge {
    public static final int CLIPBOARD_COPY = 2000;
    public static final int CLIPBOARD_OPEN = 2002;
    public static final int CLIPBOARD_PASTE = 2001;
    public static volatile boolean holdingAlt;
    public static volatile boolean holdingCapslock;
    public static volatile boolean holdingCtrl;
    public static volatile boolean holdingNumlock;
    public static volatile boolean holdingShift;
    public static float mouseX;
    public static float mouseY;
    public static volatile int physicalHeight;
    public static volatile int physicalWidth;
    public static volatile int windowHeight;
    public static volatile int windowWidth;

    private static boolean isGrabbing = false;
    private static final ArrayList<net.kdt.pojavlaunch.GrabListener> grabListeners = new ArrayList<>();

    public static native void nativeSetUseInputStackQueue(boolean z);
    public static native boolean nativeSendChar(char c);
    public static native boolean nativeSendCharMods(char c, int r1);
    public static native void nativeSendKey(int r0, int r1, int r2, int r3);
    public static native void nativeSendCursorPos(float f, float f2);
    public static native void nativeSendMouseButton(int r0, int r1, int r2);
    public static native void nativeSendScroll(double d, double d2);
    public static native void nativeSendScreenSize(int r0, int r1);

    // ---- native tarafından çağrılan Java API'leri ----

    public static String accessAndroidClipboard(int action, String copyDst) {
        ClipboardManager cm;
        try {
            cm = (ClipboardManager) net.kdt.pojavlaunch.MainActivity.getClipboardManager();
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
                if (cm.hasPrimaryClip() && cm.getPrimaryClipDescription().hasMimeType("text/plain")) {
                    return cm.getPrimaryClip().getItemAt(0).getText().toString();
                }
                return "";
            }
            case CLIPBOARD_OPEN: {
                if (copyDst != null && copyDst.startsWith("minecraft://")) {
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
        for (net.kdt.pojavlaunch.GrabListener g : grabListeners) {
            g.onGrabState(grabbing);
        }
    }

    public static void onDirectInputEnable() {
    }

    // ---- yardımcılar ----

    public static int getCurrentMods() {
        int currMods = 0;
        if (holdingAlt) currMods = 0 | 4;
        if (holdingCapslock) currMods |= 16;
        if (holdingCtrl) currMods |= 2;
        if (holdingNumlock) currMods |= 32;
        if (holdingShift) return currMods | 1;
        return currMods;
    }

    public static boolean isGrabbing() {
        return isGrabbing;
    }

    public static void setModifiers(int keyCode, boolean isDown) {
        switch (keyCode) {
            case 280: holdingCapslock = isDown; break;
            case 282: holdingNumlock = isDown; break;
            case 340: holdingShift = isDown; break;
            case 341: holdingCtrl = isDown; break;
            case 342: holdingAlt = isDown; break;
        }
    }
}
