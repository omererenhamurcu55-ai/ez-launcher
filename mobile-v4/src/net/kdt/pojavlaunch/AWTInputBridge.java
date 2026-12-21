package net.kdt.pojavlaunch;

/**
 * libpojavexec_awt.so tarafından JNI ile çağrılan uyum shim'i.
 * AWT input bridge native metod imzaları:
 *   nativeSendData(IIIII)V, nativeClipboardReceived(Ljava/lang/String;Ljava/lang/String;)V,
 *   nativeMoveWindow(II)V
 */
public class AWTInputBridge {
    public static final int EVENT_TYPE_CHAR = 1000;
    public static final int EVENT_TYPE_CURSOR_POS = 1003;
    public static final int EVENT_TYPE_KEY = 1005;
    public static final int EVENT_TYPE_MOUSE_BUTTON = 1006;

    public static native void nativeClipboardReceived(String str, String str2);
    public static native void nativeMoveWindow(int r0, int r1);
    public static native void nativeSendData(int r0, int r1, int r2, int r3, int r4);

    public static void sendKey(char keychar, int keycode) {
        nativeSendData(1005, keychar, keycode, 1, 0);
        nativeSendData(1005, keychar, keycode, 0, 0);
    }

    public static void sendKey(char keychar, int keycode, int state) {
        nativeSendData(1005, keychar, keycode, state, 0);
    }

    public static void sendChar(char keychar) {
        nativeSendData(1000, keychar, 0, 0, 0);
    }

    public static void sendMousePress(int r2, boolean z) {
        nativeSendData(1006, r2, z ? 1 : 0, 0, 0);
    }

    public static void sendMousePress(int awtButtons) {
        sendMousePress(awtButtons, true);
        sendMousePress(awtButtons, false);
    }

    public static void sendMousePos(int x, int y) {
        nativeSendData(1003, x, y, 0, 0);
    }

    static {
        System.loadLibrary("pojavexec_awt");
    }
}
