package com.oracle.dalvik;

/**
 * libpojavexec.so tarafından JNI olarak dışa aktarılan com.oracle.dalvik.VMLauncher.launchJVM.
 * Java tarafından (JREUtils.launchJavaVM) çağrılır; JVM'yi (JLI_Launch) başlatır.
 */
public final class VMLauncher {
    public static native int launchJVM(String[] strArr);

    private VMLauncher() {
    }
}
