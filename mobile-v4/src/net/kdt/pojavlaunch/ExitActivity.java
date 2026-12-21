package net.kdt.pojavlaunch;

import android.content.Context;

/**
 * libpojavexec.so (JREUtils_setupExitMethod native kodu) ExitActivity.showExitMessage(Context,int,boolean)
 * metodunu arar.
 */
public class ExitActivity {
    public static void showExitMessage(Context ctx, int code, boolean isSignal) {
        if (ctx != null) {
            android.widget.Toast.makeText(ctx, "Oyun sonlandı (kod " + code + ")", android.widget.Toast.LENGTH_SHORT).show();
        }
    }
}
