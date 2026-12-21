package net.kdt.pojavlaunch;

import android.content.ClipboardManager;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Native (libpojavexec_awt.so) tarafından JNI ile çağrılan uyum shim'i.
 * AWT/cacio geçişlerinde MainActivity.openLink / querySystemClipboard / putClipboardData
 * statik metodlarına çevrilir.
 */
public class MainActivity {
    private static final AtomicReference<Context> sContextRef = new AtomicReference<>();
    private static ClipboardManager sClipboard = null;

    public static void init(Context context) {
        sContextRef.set(context);
        getClipboardManager();
    }

    public static ClipboardManager getClipboardManager() {
        if (sClipboard == null) {
            Context context = sContextRef.get();
            if (context != null) {
                sClipboard = (ClipboardManager) context.getSystemService(Context.CLIPBOARD_SERVICE);
            }
        }
        return sClipboard;
    }

    public static void openLink(String url) {
        Context context = sContextRef.get();
        if (context == null) return;
        try {
            context.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (Exception ignored) {
        }
    }

    public static void openPath(String path) {
        openLink(path.startsWith("file:") ? path : "file://" + path);
    }

    public static void querySystemClipboard() {
        ClipboardManager systemCm;
        Context context = sContextRef.get();
        if (context == null) return;
        systemCm = (ClipboardManager) context.getSystemService(Context.CLIPBOARD_SERVICE);
        ClipboardManager cm = getClipboardManager();
        if (cm == null || systemCm == null) return;
        ClipData clip = systemCm.getPrimaryClip();
        if (clip != null) {
            cm.setPrimaryClip(clip);
        }
    }

    public static void putClipboardData(String text, String mime) {
        ClipboardManager cm = getClipboardManager();
        if (cm == null) return;
        cm.setPrimaryClip(ClipData.newPlainText("cacio", text == null ? "" : text));
    }
}
