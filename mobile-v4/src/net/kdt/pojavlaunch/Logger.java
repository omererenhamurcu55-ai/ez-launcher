package net.kdt.pojavlaunch;

/**
 * net/kdt/pojavlaunch/Logger$eventLogListener için gerekli interface.
 * libpojavexec.so (Logger_begin / Logger_appendToLog native metodları) bu listener'ın
 * onEventLogged(String) metodunu çağırır.
 */
public class Logger {
    public interface eventLogListener {
        void onEventLogged(String str);
    }

    public static native void appendToLog(String str);
    public static native void begin(String str);
    public static native void setLogListener(eventLogListener eventloglistener);
}
