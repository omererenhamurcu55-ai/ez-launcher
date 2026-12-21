package com.krezvilo.ezlauncher;

import android.content.Context;
import net.kdt.pojavlaunch.utils.JREUtils;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;

/**
 * EZ LAUNCHER Mobil 4.0 - kendi launcher mantığı:
 * Mojang sürüm manifest/JSON'ı okur, client jar + library + asset indirebilir,
 * gömülü JRE bileşenlerini kurar ve oyunu kendi içinde başlatır.
 */
public class GameLauncher {
    public interface ProgressListener {
        void onProgress(int done, int total);
    }

    private static Context sContext;
    private static String sFilesDir;

    public static void init(Context context, String filesDir) {
        sContext = context;
        sFilesDir = filesDir;
    }

    // ---------- basit HTTP yardımcıları ----------

    public static String get(String url) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setConnectTimeout(8000);
        conn.setReadTimeout(20000);
        conn.setRequestProperty("User-Agent", "EZLauncherMobile/4.0");
        conn.setInstanceFollowRedirects(true);
        try {
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) throw new Exception("HTTP " + code + " for " + url);
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            InputStream in = conn.getInputStream();
            if (in != null) {
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                in.close();
            }
            return new String(out.toByteArray(), "UTF-8");
        } finally {
            conn.disconnect();
        }
    }

    public static void downloadTo(File target, String url) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setConnectTimeout(8000);
        conn.setReadTimeout(20000);
        conn.setRequestProperty("User-Agent", "EZLauncherMobile/4.0");
        conn.setInstanceFollowRedirects(true);
        try {
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) throw new Exception("HTTP " + code + " for " + url);
            File parent = target.getParentFile();
            if (parent != null && !parent.exists()) parent.mkdirs();
            try (InputStream in = conn.getInputStream(); OutputStream out = new FileOutputStream(target)) {
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            }
        } finally {
            conn.disconnect();
        }
    }

    // ---------- sürüm manifest / JSON ----------

    public static JSONObject fetchVersionManifest() throws Exception {
        String json = get("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json");
        return new JSONObject(json);
    }

    private static String versionJsonUrl(String id) throws Exception {
        JSONObject manifest = fetchVersionManifest();
        JSONArray versions = manifest.getJSONArray("versions");
        for (int i = 0; i < versions.length(); i++) {
            if (versions.getString(i).equals(id)) return versions.getString(i);
        }
        throw new Exception("Version not found: " + id);
    }

    public static VersionInfo fetchVersion(String id) throws Exception {
        String json = get(versionJsonUrl(id));
        VersionInfo vi = VersionInfo.parse(json);
        while (vi.inheritsFrom != null) {
            String parentJson = get(versionJsonUrl(vi.inheritsFrom));
            VersionInfo parent = VersionInfo.parse(parentJson);
            vi.libraries.addAll(parent.libraries);
            if (parent.javaVersion != null) vi.javaVersion = parent.javaVersion;
            if (parent.assets != null) vi.assets = parent.assets;
            if (parent.assetIndex != null) vi.assetIndex = parent.assetIndex;
            if (parent.clientDownload != null) vi.clientDownload = parent.clientDownload;
            if (parent.gameArgs != null && !parent.gameArgs.isEmpty()) vi.gameArgs = parent.gameArgs;
            if (parent.jvmArgs != null && !parent.jvmArgs.isEmpty()) vi.jvmArgs = parent.jvmArgs;
            vi.inheritsFrom = parent.inheritsFrom;
        }
        return vi;
    }

    // ---------- Yollar (tek seviye File) ----------

    private static File versionJsonFile(VersionInfo vi) {
        return new File(sFilesDir, "versions/" + vi.id + "/" + vi.id + ".json");
    }

    private static File clientJarFile(VersionInfo vi) {
        return new File(sFilesDir, "versions/" + vi.id + "/" + vi.id + ".jar");
    }

    // ---------- JRE kurulumu ----------

    private static String deviceArchTag() {
        String abi = System.getProperty("ro.product.cpu.abi");
        if (abi == null) abi = "arm64";
        if (abi.contains("64")) return "arm64";
        return "x86";
    }

    public static void installRuntime(Context context, VersionInfo vi) throws Exception {
        int major = vi.javaVersion == null ? 8 : ((Number) vi.javaVersion.get("majorVersion")).intValue();
        String runtimeName;
        if (major >= 21) runtimeName = "jre-21";
        else if (major >= 17) runtimeName = "jre-new";
        else if (major >= 8) runtimeName = "jre";
        else return;
        File jreHome = new File(sFilesDir, "jres/" + runtimeName);
        InputStream versionStream = context.getAssets().open("components/" + runtimeName + "/version");
        String expectedVersion = readFully(versionStream);
        versionStream.close();
        File versionOut = new File(jreHome, "version");
        versionOut.getParentFile().mkdirs();
        versionOut.createNewFile();
        versionOut.setWritable(true);
        try (java.io.FileOutputStream fos = new java.io.FileOutputStream(versionOut)) {
            fos.write(expectedVersion.getBytes("UTF-8"));
        }
        File tempUniversal = new File(sFilesDir, "universal-" + runtimeName + ".tar.xz");
        InputStream universalStream = context.getAssets().open("components/" + runtimeName + "/universal.tar.xz");
        copyStream(universalStream, tempUniversal);
        universalStream.close();
        extractTarXz(tempUniversal, jreHome);
        tempUniversal.delete();
        String binArch = deviceArchTag();
        File tempBin = new File(sFilesDir, "bin-" + runtimeName + "-" + binArch + ".tar.xz");
        InputStream binStream = context.getAssets().open("components/" + runtimeName + "/bin-" + binArch + ".tar.xz");
        copyStream(binStream, tempBin);
        binStream.close();
        extractTarXz(tempBin, jreHome);
        tempBin.delete();
    }

    private static String readFully(InputStream in) throws Exception {
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        return out.toString("UTF-8");
    }

    private static void copyStream(InputStream in, File target) throws Exception {
        File parent = target.getParentFile();
        if (parent != null && !parent.exists()) parent.mkdirs();
        try (OutputStream out = new FileOutputStream(target)) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        }
    }

    public static void extractTarXz(File archive, File destDir) throws Exception {
        try (InputStream fin = new FileInputStream(archive);
             InputStream xzin = new org.apache.commons.compress.compressors.xz.XZCompressorInputStream(fin);
             org.apache.commons.compress.archivers.tar.TarArchiveInputStream tar = new org.apache.commons.compress.archivers.tar.TarArchiveInputStream(xzin)) {
            org.apache.commons.compress.archivers.tar.TarArchiveEntry entry;
            while ((entry = tar.getNextTarEntry()) != null) {
                File outFile = new File(destDir, entry.getName());
                if (entry.isDirectory()) {
                    outFile.mkdirs();
                } else if (entry.isFile()) {
                    outFile.getParentFile().mkdirs();
                    long size = entry.getSize();
                    try (OutputStream out = new FileOutputStream(outFile)) {
                        byte[] buf = new byte[8192];
                        long remaining = size;
                        while (remaining > 0) {
                            int n = tar.read(buf, 0, (int) Math.min(buf.length, remaining));
                            if (n < 0) break;
                            out.write(buf, 0, n);
                            remaining -= n;
                        }
                    }
                }
            }
        }
    }

    // ---------- sürüm dosyalarını indir ----------

    public static void installVersion(Context context, VersionInfo vi, ProgressListener listener) throws Exception {
        File vjFile = versionJsonFile(vi);
        vjFile.getParentFile().mkdirs();
        if (!vjFile.exists()) {
            downloadTo(vjFile, versionJsonUrl(vi.id));
        }
        if (vi.clientDownload != null) {
            JSONObject cd = vi.clientDownload;
            File jarFile = clientJarFile(vi);
            if (!jarFile.exists()) {
                downloadTo(jarFile, cd.getString("url"));
            }
        }
        if (vi.libraries != null) {
            for (JSONObject lib : vi.libraries) {
                if (lib.has("name") && lib.getString("name").startsWith("org.lwjgl")) continue;
                String url = null;
                if (lib.has("downloads") && lib.getJSONObject("downloads").has("artifact")) {
                    url = lib.getJSONObject("downloads").getJSONObject("artifact").getString("url");
                } else if (lib.has("url")) {
                    url = lib.getString("url");
                }
                if (url != null) {
                    File target = libraryTarget(lib);
                    if (!target.exists()) downloadTo(target, url);
                }
            }
        }
        if (vi.assetIndex != null) {
            JSONObject ai = vi.assetIndex;
            File indexFile = new File(sFilesDir, "assets/indexes/" + ai.getString("name") + ".json");
            indexFile.getParentFile().mkdirs();
            if (!indexFile.exists()) {
                downloadTo(indexFile, ai.getString("url"));
            }
            String indexJson = GameLauncher.get(indexFile.getAbsolutePath());
            JSONObject objects = new JSONObject(indexJson).getJSONObject("objects");
            JSONArray names = objects.names();
            for (int i = 0; i < names.length(); i++) {
                String assetName = names.getString(i);
                JSONObject info = objects.getJSONObject(assetName);
                String hashedPath = info.getString("hash");
                File target = new File(sFilesDir, "assets/objects/" + hashedPath.substring(0, 2) + "/" + hashedPath);
                if (!target.exists()) {
                    downloadTo(target, "https://resources.download.minecraft.net/" + hashedPath.substring(0, 2) + "/" + hashedPath);
                }
            }
        }
        installRuntime(context, vi);
    }

    private static File libraryTarget(JSONObject lib) throws org.json.JSONException {
        String name = lib.getString("name");
        String[] parts = name.split(":");
        if (parts.length < 3) return new File(sFilesDir, "libs/" + name.replace('.', '/') + ".jar");
        String group = parts[0];
        String artifact = parts[1];
        String version = parts[2];
        return new File(sFilesDir, "libs/" + group.replace('.', '/') + "/" + artifact + "/" + version + "/" + artifact + "-" + version + ".jar");
    }

    // ---------- native .so ve bileşen kopyası ----------

    public static void copyRuntimeComponents(Context context) throws Exception {
        String arch = deviceArchTag();
        File abiDir = new File(sFilesDir, "jni/" + arch);
        abiDir.mkdirs();
        String[] soFiles = context.getAssets().list("lib/" + arch);
        if (soFiles != null) {
            for (String f : soFiles) {
                InputStream in = context.getAssets().open("lib/" + arch + "/" + f);
                File target = new File(abiDir, f);
                copyStream(in, target);
                in.close();
            }
        }
        InputStream lwjgl = context.getAssets().open("components/lwjgl3/lwjgl-glfw-classes.jar");
        File lwjglTarget = new File(sFilesDir, "components/lwjgl3/lwjgl-glfw-classes.jar");
        lwjglTarget.getParentFile().mkdirs();
        copyStream(lwjgl, lwjglTarget);
        lwjgl.close();
        for (String comp : new String[]{"caciocavallo", "caciocavallo17"}) {
            String[] jarFiles = context.getAssets().list("components/" + comp);
            if (jarFiles != null) {
                for (String f : jarFiles) {
                    if (!f.endsWith(".jar")) continue;
                    InputStream in = context.getAssets().open("components/" + comp + "/" + f);
                    File target = new File(sFilesDir, "components/" + comp + "/" + f);
                    target.getParentFile().mkdirs();
                    copyStream(in, target);
                    in.close();
                }
            }
        }
    }

    // ---------- launch ----------

    public static void launchVersion(Context context, VersionInfo vi) throws Throwable {
        File jreHome = null;
        if (vi.javaVersion != null && !vi.javaVersion.isNull("component") && !vi.javaVersion.getString("component").equals("jre-legacy")) {
            int major = ((Number) vi.javaVersion.get("majorVersion")).intValue();
            if (major >= 21) jreHome = new File(sFilesDir, "jres/jre-21");
            else if (major >= 17) jreHome = new File(sFilesDir, "jres/jre-new");
            else if (major >= 8) jreHome = new File(sFilesDir, "jres/jre");
        }
        if (jreHome == null || !new File(jreHome, "release").exists()) {
            throw new Exception("JRE bulunamadı: " + (jreHome == null ? "belirtilmemiş" : jreHome));
        }
        File gameDir = new File(sFilesDir, "game");
        File cacheDir = new File(sFilesDir, "cache");
        File dataDir = new File(sFilesDir, "data");
        File abiDir = new File(sFilesDir, "jni/" + deviceArchTag());
        JREUtils.NATIVE_LIB_DIR = abiDir.getAbsolutePath();
        JREUtils.DIR_GAME_HOME = gameDir.getAbsolutePath();
        JREUtils.DIR_CACHE = cacheDir.getAbsolutePath();
        JREUtils.DIR_DATA = dataDir.getAbsolutePath();
        JREUtils.jreHome = jreHome.getAbsolutePath();
        JREUtils.relocateLibPath();
        List<String> classpathEntries = new ArrayList<>();
        addJarIfExists(classpathEntries, new File(sFilesDir, "components/lwjgl3/lwjgl-glfw-classes.jar"));
        addJarIfExists(classpathEntries, new File(sFilesDir, "components/caciocavallo/cacio-shared-1.10-SNAPSHOT.jar"));
        addJarIfExists(classpathEntries, new File(sFilesDir, "components/caciocavallo17/cacio-shared-1.18-SNAPSHOT.jar"));
        File libsRoot = new File(sFilesDir, "libs");
        if (libsRoot.isDirectory()) {
            for (File f : libsRoot.listFiles()) {
                if (f.isDirectory()) {
                    for (File g : f.listFiles()) {
                        if (g.isFile() && g.getName().endsWith(".jar")) classpathEntries.add(g.getAbsolutePath());
                    }
                } else if (f.isFile() && f.getName().endsWith(".jar")) {
                    classpathEntries.add(f.getAbsolutePath());
                }
            }
        }
        addJarIfExists(classpathEntries, clientJarFile(vi));
        addJarIfExists(classpathEntries, versionJsonFile(vi));
        String classpath = join(classpathEntries, ":");
        List<String> jvmArgs = new ArrayList<>();
        if (vi.jvmArgs != null) jvmArgs.addAll(vi.jvmArgs);
        if (vi.jvmArgs == null || vi.jvmArgs.isEmpty()) {
            jvmArgs.add("-Xmx2G");
        }
        List<String> baseArgs = JREUtils.getJavaArgs(context, JREUtils.jreHome, "");
        jvmArgs.addAll(baseArgs);
        List<String> userArgsList = new ArrayList<>();
        if (vi.gameArgs != null) userArgsList.addAll(vi.gameArgs);
        String userArgsString = join(userArgsList, " ");
        JREUtils.launchJavaVM((android.app.Activity) context, gameDir, jvmArgs, userArgsString);
    }

    private static void addJarIfExists(List<String> list, File f) {
        if (f.exists() && f.isFile()) list.add(f.getAbsolutePath());
    }

    private static String join(List<String> list, String sep) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < list.size(); i++) {
            if (i > 0) sb.append(sep);
            sb.append(list.get(i));
        }
        return sb.toString();
    }
}
