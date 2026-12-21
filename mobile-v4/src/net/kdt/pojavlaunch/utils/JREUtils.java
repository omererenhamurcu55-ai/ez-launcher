package net.kdt.pojavlaunch.utils;

import android.app.Activity;
import android.content.Context;
import android.os.Build;
import com.oracle.dalvik.VMLauncher;
import net.kdt.pojavlaunch.Logger;

import java.io.File;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TimeZone;

/**
 * Native köprü kütüphanelerinin (libpojavexec, libpojavexec_awt, libexithook) JNI ile
 * aradığı JREUtils sözleşmesinin ince uyumluluk katmanı + JVM başlatma akışı.
 * Native metod imzaları:
 *   chdir(String)I, dlopen(String)Z, initializeHooks()V, releaseBridgeWindow()V,
 *   renderAWTScreenFrame()[I, setLdLibraryPath(String)V, setupBridgeWindow(Object)V,
 *   setupExitMethod(Context)V
 */
public class JREUtils {
    public static String LD_LIBRARY_PATH;
    public static String jvmLibraryPath;

    // GameLauncher tarafından doldurulan yollar
    public static String NATIVE_LIB_DIR;
    public static String DIR_GAME_HOME;
    public static String DIR_CACHE;
    public static String jreHome;
    public static String DIR_DATA;
    public static String jvmLibDir;
    /** Oyun penceresi (SurfaceView) piksel boyutu; MainActivity surfaceChanged'de günceller. */
    public static volatile int windowWidth = 854;
    public static volatile int windowHeight = 480;

    public static native int chdir(String str);
    public static native boolean dlopen(String str);
    public static native void initializeHooks();
    public static native void releaseBridgeWindow();
    public static native int[] renderAWTScreenFrame();
    public static native void setLdLibraryPath(String str);
    public static native void setupBridgeWindow(Object obj);
    public static native void setupExitMethod(Context context);

    static {
        System.loadLibrary("exithook");
        System.loadLibrary("pojavexec");
        System.loadLibrary("pojavexec_awt");
    }

    public static String findInLdLibPath(String libName) {
        if (System.getenv("LD_LIBRARY_PATH") == null) {
            if (LD_LIBRARY_PATH != null) {
                setEnv("LD_LIBRARY_PATH", LD_LIBRARY_PATH);
            }
            return libName;
        }
        for (String libPath : System.getenv("LD_LIBRARY_PATH").split(":")) {
            File f = new File(libPath, libName);
            if (f.exists() && f.isFile()) {
                return f.getAbsolutePath();
            }
        }
        return libName;
    }

    public static ArrayList<File> locateLibs(File path) {
        ArrayList<File> returnValue = new ArrayList<>();
        File[] list = path.listFiles();
        if (list != null) {
            for (File f : list) {
                if (f.isFile() && f.getName().endsWith(".so")) {
                    returnValue.add(f);
                } else if (f.isDirectory()) {
                    returnValue.addAll(locateLibs(f));
                }
            }
        }
        return returnValue;
    }

    public static void initJavaRuntime(String runtimeHome) {
        dlopen(findInLdLibPath("libjli.so"));
        if (!dlopen("libjvm.so")) {
            dlopen(jvmLibraryPath + "/libjvm.so");
        }
        dlopen(findInLdLibPath("libverify.so"));
        dlopen(findInLdLibPath("libjava.so"));
        dlopen(findInLdLibPath("libnet.so"));
        dlopen(findInLdLibPath("libnio.so"));
        dlopen(findInLdLibPath("libawt.so"));
        dlopen(findInLdLibPath("libawt_headless.so"));
        dlopen(findInLdLibPath("libfreetype.so"));
        dlopen(findInLdLibPath("libfontmanager.so"));
        for (File f : locateLibs(new File(runtimeHome, jvmLibDir))) {
            dlopen(f.getAbsolutePath());
        }
        if (NATIVE_LIB_DIR != null) {
            dlopen(NATIVE_LIB_DIR + "/libopenal.so");
        }
    }

    public static void setJavaEnvironment(Context activity) throws Throwable {
        if (jvmLibDir == null) {
            relocateLibPath();
        }
        Map<String, String> envMap = new HashMap<>();
        envMap.put("POJAV_NATIVEDIR", NATIVE_LIB_DIR);
        envMap.put("JAVA_HOME", jreHome);
        envMap.put("HOME", DIR_GAME_HOME);
        envMap.put("TMPDIR", DIR_CACHE);
        envMap.put("LIBGL_MIPMAP", "3");
        envMap.put("LIBGL_NOERROR", "1");
        envMap.put("LIBGL_NOINTOVLHACK", "1");
        envMap.put("LIBGL_NORMALIZE", "1");
        // GL4ES + EGL köprüsü: Pojav v3 opengles2 yolu (libgl4es_114.so / libEGL.so).
        // egl_bridge.c bu iki değişkeni getenv ile okur; FORCE_VSYNC null olursa strcmp çöker.
        envMap.put("LIBGL_ES", "2");
        envMap.put("POJAV_RENDERER", "opengles2");
        envMap.put("FORCE_VSYNC", "false");
        envMap.put("MESA_GLSL_CACHE_DIR", DIR_CACHE);
        envMap.put("MESA_LOADER_DRIVER_OVERRIDE", "zink");
        envMap.put("allow_higher_compat_version", "true");
        envMap.put("allow_glsl_extension_directive_midshader", "true");
        envMap.put("LD_LIBRARY_PATH", LD_LIBRARY_PATH);
        StringBuilder path = new StringBuilder();
        path.append(jreHome).append("/bin");
        String userPath = System.getenv("PATH");
        if (userPath != null) {
            path.append(":").append(userPath);
        }
        envMap.put("PATH", path.toString());
        envMap.put("AWTSTUB_WIDTH", String.valueOf(windowWidth > 0 ? windowWidth : 854));
        envMap.put("AWTSTUB_HEIGHT", String.valueOf(windowHeight > 0 ? windowHeight : 480));
        for (Map.Entry<String, String> entry : envMap.entrySet()) {
            setEnv(entry.getKey(), entry.getValue());
        }
        setLdLibraryPath(jvmLibraryPath + ":" + LD_LIBRARY_PATH);
    }

    private static void setEnv(String key, String value) {
        if (value == null) return;
        try {
            android.system.Os.setenv(key, value, true);
        } catch (Throwable ignored) {
        }
    }

    /** Cihaz ABI'sına göre JRE içindeki lib klasörünü bulur. */
    public static void relocateLibPath() {
        if (jvmLibDir == null) {
            String[] candidates;
            String abi = "";
            try {
                if (Build.SUPPORTED_ABIS != null && Build.SUPPORTED_ABIS.length > 0) abi = Build.SUPPORTED_ABIS[0];
            } catch (Throwable ignored) {
            }
            if (abi.startsWith("arm64")) candidates = new String[]{"lib/aarch64"};
            else if (abi.startsWith("armeabi")) candidates = new String[]{"lib/arm"};
            else if (abi.startsWith("x86_64")) candidates = new String[]{"lib/amd64"};
            else candidates = new String[]{"lib/i386", "lib/i486", "lib/i586", "lib/aarch64", "lib/arm", "lib/amd64"};

            jvmLibDir = "lib";
            for (String candidate : candidates) {
                if (new File(jreHome, candidate).isDirectory()) {
                    jvmLibDir = candidate;
                    break;
                }
            }
        }
        String libName = "lib64";
        if (Build.VERSION.SDK_INT < 24) libName = "lib";
        StringBuilder ldLibraryPath = new StringBuilder();
        ldLibraryPath.append(jreHome).append("/").append(jvmLibDir).append("/jli:");
        ldLibraryPath.append(jreHome).append("/").append(jvmLibDir).append(":");
        ldLibraryPath.append("/system/").append(libName).append(":");
        ldLibraryPath.append("/vendor/").append(libName).append(":");
        ldLibraryPath.append("/vendor/").append(libName).append("/hw:");
        if (NATIVE_LIB_DIR != null) {
            ldLibraryPath.append(NATIVE_LIB_DIR);
        }
        LD_LIBRARY_PATH = ldLibraryPath.toString();
        File serverFile = new File(jreHome, jvmLibDir + "/server/libjvm.so");
        if (serverFile.exists()) {
            jvmLibraryPath = jreHome + "/" + jvmLibDir + "/server";
        } else {
            jvmLibraryPath = jreHome + "/" + jvmLibDir;
        }
    }

    public static String loadGraphicsLibrary() {
        String renderLibrary = "libgl4es_114.so";
        if (NATIVE_LIB_DIR != null && new File(NATIVE_LIB_DIR, renderLibrary).exists()) {
            dlopen(renderLibrary);
            return renderLibrary;
        }
        if (NATIVE_LIB_DIR != null && new File(NATIVE_LIB_DIR, "libOSMesa.so").exists()) {
            dlopen("libOSMesa.so");
            return "libOSMesa.so";
        }
        if (NATIVE_LIB_DIR != null && new File(NATIVE_LIB_DIR, "libltw.so").exists()) {
            dlopen("libltw.so");
            return "libltw.so";
        }
        return null;
    }

    public static List<String> getJavaArgs(Context ctx, String runtimeHome, String userArgumentsString) {
        List<String> userArguments = parseJavaArguments(userArgumentsString);
        String resolvFile = new File(DIR_DATA, "resolv.conf").getAbsolutePath();
        List<String> overridableArguments = new ArrayList<>();
        overridableArguments.add("-Djava.home=" + runtimeHome);
        overridableArguments.add("-Djava.io.tmpdir=" + DIR_CACHE);
        overridableArguments.add("-Djna.boot.library.path=" + NATIVE_LIB_DIR);
        overridableArguments.add("-Duser.home=" + DIR_GAME_HOME);
        overridableArguments.add("-Duser.language=en");
        overridableArguments.add("-Dos.name=Linux");
        overridableArguments.add("-Dos.version=Android-" + Build.VERSION.RELEASE);
        overridableArguments.add("-Dpojav.path.minecraft=" + DIR_GAME_HOME);
        overridableArguments.add("-Dpojav.path.private.account=" + DIR_GAME_HOME);
        overridableArguments.add("-Duser.timezone=" + TimeZone.getDefault().getID());
        overridableArguments.add("-Dorg.lwjgl.vulkan.libname=libvulkan.so");
        overridableArguments.add("-Dglfwstub.windowWidth=" + (windowWidth > 0 ? windowWidth : 854));
        overridableArguments.add("-Dglfwstub.windowHeight=" + (windowHeight > 0 ? windowHeight : 480));
        overridableArguments.add("-Dglfwstub.initEgl=false");
        overridableArguments.add("-Dext.net.resolvPath=" + resolvFile);
        overridableArguments.add("-Dlog4j2.formatMsgNoLookups=true");
        overridableArguments.add("-Dnet.minecraft.clientmodname=EZ LAUNCHER");
        overridableArguments.add("-Dfml.earlyprogresswindow=false");
        overridableArguments.add("-Dloader.disable.forked.guis=true");
        overridableArguments.add("-Djdk.lang.Process.launchMechanism=FORK");
        List<String> additionalArguments = new ArrayList<>();
        for (String arg : overridableArguments) {
            String strippedArg = arg.substring(0, arg.indexOf('='));
            boolean add = true;
            for (String uarg : userArguments) {
                if (uarg.startsWith(strippedArg)) {
                    add = false;
                    break;
                }
            }
            if (add) {
                additionalArguments.add(arg);
            }
        }
        userArguments.addAll(additionalArguments);
        return userArguments;
    }

    /**
     * JVM'yi bu süreç içinde başlatır ve JVM kapanana kadar bloklar.
     * JVMArgs: sürüme özel JVM argümanları + "-cp" + classpath + ana sınıf + oyun argümanları.
     * Dönüş: JVM çıkış kodu.
     */
    public static int launchJavaVM(Activity activity, File gameDirectory, List<String> JVMArgs, String userArgsString) throws Throwable {
        if (jvmLibDir == null) {
            relocateLibPath();
        }
        setJavaEnvironment(activity);
        String graphicsLib = loadGraphicsLibrary();
        List<String> userArgs = getJavaArgs(activity, jreHome, userArgsString);
        if (graphicsLib != null) {
            userArgs.add("-Dorg.lwjgl.opengl.libname=" + graphicsLib);
        }
        userArgs.add("-Dorg.lwjgl.freetype.libname=" + NATIVE_LIB_DIR + "/libfreetype.so");
        userArgs.add("-XX:ActiveProcessorCount=" + Runtime.getRuntime().availableProcessors());
        userArgs.addAll(JVMArgs);
        initJavaRuntime(jreHome);
        setupExitMethod(activity.getApplication());
        initializeHooks();
        chdir(gameDirectory == null ? DIR_GAME_HOME : gameDirectory.getAbsolutePath());
        userArgs.add(0, "java");
        final int exitCode = VMLauncher.launchJVM(userArgs.toArray(new String[0]));
        Logger.appendToLog("Java Exit code: " + exitCode);
        return exitCode;
    }

    private static List<String> parseJavaArguments(String args) {
        List<String> parsedArguments = new ArrayList<>();
        if (args == null || args.trim().isEmpty()) {
            return parsedArguments;
        }
        for (String token : args.trim().split("\\s+")) {
            if (token.startsWith("-")) {
                parsedArguments.add(token);
            }
        }
        return parsedArguments;
    }
}
