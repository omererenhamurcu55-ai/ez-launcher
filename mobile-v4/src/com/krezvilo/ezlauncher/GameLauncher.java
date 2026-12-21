package com.krezvilo.ezlauncher;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.Context;
import android.os.Build;
import net.kdt.pojavlaunch.Logger;
import net.kdt.pojavlaunch.utils.JREUtils;
import org.lwjgl.glfw.CallbackBridge;
import org.apache.commons.compress.archivers.tar.TarArchiveEntry;
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream;
import org.apache.commons.compress.compressors.xz.XZCompressorInputStream;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/**
 * EZ LAUNCHER Mobil — kendi launcher çekirdeğimiz.
 *
 * - Mojang resmî sürüm manifesti ve sürüm JSON'larını okur (inheritsFrom zinciri dahil).
 * - Minecraft Java istemcisini (client jar), kütüphaneleri ve asset'leri resmî
 *   sunuculardan indirir; SHA-1 doğrulaması yapar ve yarım kalan indirmeleri yeniden dener.
 * - APK'ya gömülü Java 8/17/21 (tar.xz) runtime paketlerini kurar; LWJGL3 (Android GLFW
 *   köprüsü + OpenGL), GL4ES, OpenAL ve JNI köprü kütüphanelerini kullanır.
 * - Oyunu başka bir launcher'a ihtiyaç duymadan uygulamanın kendi sürecinde
 *   VMLauncher.launchJVM (JLI_Launch) ile başlatır.
 */
public class GameLauncher {
    public interface ProgressListener {
        void onProgress(String stage, int percent);
    }

    public static final String APP_VERSION = "4.0.1";
    /** JVM (JLI_Launch) bu süreçte en az bir kez başlatıldı mı? Başlatıldıysa süreç yeniden JVM açamaz. */
    public static volatile boolean sJvmStarted = false;

    private static final String UA = "EZLauncherMobile/" + APP_VERSION + " (+https://krezvilo.com.tr)";
    private static final String MANIFEST_URL = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
    private static final String RESOURCES_URL = "https://resources.download.minecraft.net/";
    private static final String DEFAULT_LIBRARY_URL = "https://libraries.minecraft.net/";
    private static final String MAVEN_CENTRAL = "https://repo1.maven.org/maven2/";

    private static Context sContext;
    private static String sFilesDir;
    private static String sAccount = "Player";

    /** @param filesDir uygulamanın özel veri klasörü (versions, libraries, assets, jres burada tutulur) */
    public static void init(Context context, String filesDir, String accountName) {
        sContext = context.getApplicationContext();
        sFilesDir = filesDir;
        if (accountName != null && !accountName.trim().isEmpty()) sAccount = accountName.trim();
    }

    private static void report(ProgressListener listener, String stage, int percent) {
        if (listener != null) {
            try {
                listener.onProgress(stage, Math.max(0, Math.min(100, percent)));
            } catch (Throwable ignored) {
            }
        }
    }

    private static void sleep(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException ignored) {
        }
    }

    // ---------- HTTP yardımcıları ----------

    private static HttpURLConnection open(String url) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setConnectTimeout(20000);
        conn.setReadTimeout(60000);
        conn.setRequestProperty("User-Agent", UA);
        conn.setRequestProperty("Accept-Encoding", "identity");
        conn.setInstanceFollowRedirects(true);
        return conn;
    }

    /** Küçük metin dosyalarını (manifest, sürüm JSON'u) indirir; 3 denemeli. */
    public static String get(String url) throws Exception {
        Exception last = null;
        for (int attempt = 0; attempt < 3; attempt++) {
            HttpURLConnection conn = null;
            try {
                conn = open(url);
                int code = conn.getResponseCode();
                if (code < 200 || code >= 300) throw new Exception("HTTP " + code + " · " + url);
                try (InputStream in = conn.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    return new String(out.toByteArray(), "UTF-8");
                }
            } catch (Exception e) {
                last = e;
                sleep(400L * (attempt + 1));
            } finally {
                if (conn != null) conn.disconnect();
            }
        }
        throw last == null ? new Exception("İndirilemedi: " + url) : last;
    }

    /**
     * Dosyayı .part üzerinden indirip hedefe taşır. sha1 verilmişse doğrular,
     * hata halinde 3 kez dener.
     */
    public static void downloadTo(File target, String url, String sha1) throws Exception {
        if (target.isFile() && target.length() > 0) {
            if (sha1 == null || sha1.isEmpty()) return;
            String have = sha1File(target);
            if (sha1.equalsIgnoreCase(have)) return;
        }
        Exception last = null;
        File part = new File(target.getAbsolutePath() + ".part");
        for (int attempt = 0; attempt < 3; attempt++) {
            HttpURLConnection conn = null;
            try {
                File parent = target.getParentFile();
                if (parent != null && !parent.exists()) parent.mkdirs();
                conn = open(url);
                int code = conn.getResponseCode();
                if (code < 200 || code >= 300) throw new Exception("HTTP " + code + " · " + url);
                long total = conn.getContentLength();
                long read = 0;
                byte[] buf = new byte[32768];
                int n;
                try (InputStream in = conn.getInputStream(); OutputStream out = new FileOutputStream(part)) {
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        read += n;
                    }
                }
                if (read == 0 && total > 0) throw new Exception("Boş indirme: " + url);
                if (sha1 != null && !sha1.isEmpty()) {
                    String got = sha1File(part);
                    if (!sha1.equalsIgnoreCase(got)) throw new Exception("SHA-1 uyuşmuyor: " + target.getName());
                }
                if (target.exists()) target.delete();
                if (!part.renameTo(target)) {
                    copyFile(part, target);
                    part.delete();
                }
                return;
            } catch (Exception e) {
                last = e;
                if (part.exists()) part.delete();
                sleep(400L * (attempt + 1));
            } finally {
                if (conn != null) conn.disconnect();
            }
        }
        throw last == null ? new Exception("İndirilemedi: " + url) : last;
    }

    private static String sha1File(File file) {
        try (InputStream in = new FileInputStream(file)) {
            MessageDigest md = MessageDigest.getInstance("SHA-1");
            byte[] buf = new byte[32768];
            int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
            byte[] d = md.digest();
            StringBuilder sb = new StringBuilder(d.length * 2);
            for (byte b : d) sb.append(String.format("%02x", b & 0xff));
            return sb.toString();
        } catch (Throwable t) {
            return "";
        }
    }

    // ---------- cihaz bilgisi ----------

    private static String rawAbi() {
        try {
            if (Build.SUPPORTED_ABIS != null && Build.SUPPORTED_ABIS.length > 0) return Build.SUPPORTED_ABIS[0];
        } catch (Throwable ignored) {
        }
        return "arm64-v8a";
    }

    /** Cihazın ana ABI'sına göre APK içindeki runtime etiketi: arm64 / arm / x86_64 / x86. */
    public static String deviceAbiTag() {
        String abi = rawAbi();
        if (abi.startsWith("arm64")) return "arm64";
        if (abi.startsWith("armeabi")) return "arm";
        if (abi.startsWith("x86_64")) return "x86_64";
        if (abi.startsWith("x86") || abi.startsWith("i386") || abi.startsWith("i586") || abi.startsWith("i686")) return "x86";
        return "arm64";
    }

    // ---------- sürüm manifest / JSON ----------

    public static JSONObject fetchVersionManifest() throws Exception {
        return new JSONObject(get(MANIFEST_URL));
    }

    private static String versionUrl(JSONArray versions, String id) throws Exception {
        for (int i = 0; i < versions.length(); i++) {
            JSONObject v = versions.optJSONObject(i);
            if (v != null && id.equals(v.optString("id", ""))) {
                String url = v.optString("url", "");
                if (!url.isEmpty()) return url;
            }
        }
        throw new Exception("Sürüm manifestte bulunamadı: " + id);
    }

    /**
     * Sürümü ve inheritsFrom zincirini (Forge/Fabric/OptiFine vb.) indirir;
     * alanları tabandan (en eski ebeveyn) çocuğa doğru birleştirilmiş VersionInfo döner.
     */
    public static VersionInfo fetchVersion(String id) throws Exception {
        JSONArray versions = fetchVersionManifest().getJSONArray("versions");
        List<String> chainRaw = new ArrayList<>(); // [0] = istenen sürüm
        List<VersionInfo> chain = new ArrayList<>();
        String currentId = id;
        int guard = 0;
        while (currentId != null && !currentId.isEmpty() && guard++ < 10) {
            String raw = get(versionUrl(versions, currentId));
            VersionInfo part = VersionInfo.parse(raw);
            chainRaw.add(raw);
            chain.add(part);
            if (part.inheritsFrom == null || part.inheritsFrom.isEmpty() || part.inheritsFrom.equals(part.id)) break;
            currentId = part.inheritsFrom;
        }
        VersionInfo merged = new VersionInfo();
        merged.id = id;
        for (int i = chain.size() - 1; i >= 0; i--) {
            VersionInfo part = chain.get(i);
            merged.chainJson.put(part.id, chainRaw.get(i));
            if (part.type != null) merged.type = part.type;
            if (part.assets != null) merged.assets = part.assets;
            if (part.assetIndex != null) merged.assetIndex = part.assetIndex;
            if (part.javaVersion != null) merged.javaVersion = part.javaVersion;
            if (part.clientDownload != null) merged.clientDownload = part.clientDownload;
            if (part.mainClass != null) merged.mainClass = part.mainClass;
            if (part.logging != null) merged.logging = part.logging;
            if (part.minecraftArguments != null) merged.minecraftArguments = part.minecraftArguments;
            merged.libraries.addAll(part.libraries);
            merged.gameArgEntries = VersionInfo.concatArgs(merged.gameArgEntries, part.gameArgEntries);
            merged.jvmArgEntries = VersionInfo.concatArgs(merged.jvmArgEntries, part.jvmArgEntries);
        }
        merged.inheritsFrom = null;
        if (merged.type == null) merged.type = "release";
        return merged;
    }

    // ---------- yollar ----------

    private static File clientJarFile(VersionInfo vi) {
        return new File(sFilesDir, "versions/" + vi.id + "/" + vi.id + ".jar");
    }

    // ---------- sürüm kurulumu ----------

    /** Sürüm JSON'larını, client jar'ı, kütüphaneleri, JNA native'lerini, asset'leri ve JRE'yi hazırlar. */
    public static void installVersion(Context context, VersionInfo vi, ProgressListener listener) throws Exception {
        checkSupported(vi);
        if (sFilesDir == null) throw new Exception("GameLauncher.init çağrılmadı.");
        report(listener, "Sürüm bilgileri hazırlanıyor…", 1);

        // 1) Ham sürüm JSON'ları (zincirdeki her sürüm için)
        for (Map.Entry<String, String> entry : vi.chainJson.entrySet()) {
            File jf = new File(sFilesDir, "versions/" + entry.getKey() + "/" + entry.getKey() + ".json");
            if (!jf.isFile() || jf.length() == 0) writeTextFile(jf, entry.getValue());
        }

        // 2) İstemci (oyun motoru) jar'ı
        File clientJar = clientJarFile(vi);
        if (!(clientJar.isFile() && clientJar.length() > 0)) {
            String url = vi.clientDownload.optString("url", "");
            if (url.isEmpty()) throw new Exception("İstemci indirme adresi yok: " + vi.id);
            report(listener, "Minecraft istemcisi indiriliyor (" + vi.id + ")…", 2);
            downloadTo(clientJar, url, vi.clientDownload.optString("sha1", ""));
        }

        // 3) Kütüphaneler
        final File libsRoot = new File(sFilesDir, "libraries");
        List<Callable<Void>> jobs = new ArrayList<>();
        final List<File> jnaAars = new ArrayList<>();
        for (final JSONObject lib : vi.libraries) {
            if (!libAllowed(lib)) continue;
            final String name = lib.optString("name", "");
            // Pojav'un Android LWJGL3 paketi (lwjgl3/lwjgl-glfw-classes.jar) org.lwjgl'in tamamını içerir.
            if (name.startsWith("org.lwjgl")) continue;
            final String path = libraryPath(lib);
            if (path == null) continue;
            JSONObject downloads = lib.optJSONObject("downloads");
            JSONObject artifact = downloads == null ? null : downloads.optJSONObject("artifact");
            if (downloads != null && artifact == null) continue; // yalnızca natives içeren girdi (Android'de kullanılmaz)
            String url;
            String sha1 = null;
            if (artifact != null && artifact.optString("url", "").length() > 0) {
                url = artifact.optString("url");
                sha1 = artifact.optString("sha1", "");
            } else {
                String base = lib.optString("url", "");
                if (base.isEmpty()) base = DEFAULT_LIBRARY_URL;
                base = base.replace("http://", "https://");
                if (!base.endsWith("/")) base += "/";
                url = base + path;
            }
            final File target = new File(libsRoot, path);
            final String fUrl = url;
            final String fSha = sha1;
            jobs.add(() -> {
                if (!(target.isFile() && target.length() > 0)) downloadTo(target, fUrl, fSha);
                return null;
            });
            // JNA: Android native kütüphanesini (libjnidispatch.so) içeren .aar dosyasını da indir
            if (name.startsWith("net.java.dev.jna:jna:")) {
                int dot = path.lastIndexOf('.');
                if (dot > 0) {
                    final String aarPath = path.substring(0, dot) + ".aar";
                    final File aarTarget = new File(libsRoot, aarPath);
                    final String aarUrl = MAVEN_CENTRAL + aarPath;
                    jnaAars.add(aarTarget);
                    jobs.add(() -> {
                        if (!(aarTarget.isFile() && aarTarget.length() > 0)) {
                            try {
                                downloadTo(aarTarget, aarUrl, null);
                            } catch (Exception ignored) { /* JNA opsiyonel */ }
                        }
                        return null;
                    });
                }
            }
        }
        report(listener, "Kütüphaneler indiriliyor…", 5);
        runDownloads(jobs, listener, "Kütüphaneler", 5, 40);

        // JNA native .so dosyalarını cache/natives/<sürüm> içine çıkar
        File versionNatives = new File(sFilesDir, "cache/natives/" + vi.id);
        versionNatives.mkdirs();
        for (File aar : jnaAars) {
            if (aar.isFile()) extractAarNatives(aar, versionNatives);
        }

        // 4) Asset'ler (asset index + objects)
        if (vi.assetIndex != null) {
            String idxName = vi.assetIndex.optString("name", vi.assets == null ? "legacy" : vi.assets);
            File idxFile = new File(sFilesDir, "assets/indexes/" + idxName + ".json");
            if (!(idxFile.isFile() && idxFile.length() > 0)) {
                String u = vi.assetIndex.optString("url", "");
                if (u.isEmpty()) throw new Exception("Asset index adresi yok: " + idxName);
                report(listener, "Asset listesi indiriliyor…", 41);
                downloadTo(idxFile, u, vi.assetIndex.optString("sha1", ""));
            }
            JSONObject objects = new JSONObject(readTextFile(idxFile)).optJSONObject("objects");
            JSONArray names = objects == null ? null : objects.names();
            List<Callable<Void>> assetJobs = new ArrayList<>();
            for (int i = 0; names != null && i < names.length(); i++) {
                JSONObject info = objects.optJSONObject(names.getString(i));
                if (info == null) continue;
                final String hash = info.optString("hash", "");
                if (hash.length() < 2) continue;
                final File target = new File(sFilesDir, "assets/objects/" + hash.substring(0, 2) + "/" + hash);
                if (target.isFile() && target.length() == info.optLong("size", target.length()) && target.length() > 0) continue;
                final String u = RESOURCES_URL + hash.substring(0, 2) + "/" + hash;
                final long size = info.optLong("size", 0);
                assetJobs.add(() -> {
                    if (!(target.isFile() && target.length() == size && (size > 0 || target.length() > 0))) {
                        downloadTo(target, u, hash);
                    }
                    return null;
                });
            }
            if (!assetJobs.isEmpty()) {
                report(listener, "Oyun varlıkları (asset) indiriliyor: " + assetJobs.size() + " dosya…", 42);
                runDownloads(assetJobs, listener, "Varlıklar", 42, 72);
            }
        }

        // 5) Java runtime (gömülü jre / jre-new / jre-21 paketlerinden)
        ensureRuntime(context, vi, listener);
        report(listener, "Hazır", 100);
    }

    private static void runDownloads(List<Callable<Void>> jobs, ProgressListener listener, String label, int fromPct, int toPct) throws Exception {
        if (jobs.isEmpty()) return;
        ExecutorService pool = Executors.newFixedThreadPool(8);
        final int total = jobs.size();
        final AtomicInteger done = new AtomicInteger();
        final AtomicInteger lastPct = new AtomicInteger(-1);
        List<Callable<Void>> wrapped = new ArrayList<>();
        for (final Callable<Void> job : jobs) {
            wrapped.add(() -> {
                try {
                    return job.call();
                } finally {
                    int d = done.incrementAndGet();
                    if (d == total || d % 5 == 0) {
                        int pct = fromPct + (toPct - fromPct) * d / total;
                        if (pct != lastPct.getAndSet(pct)) {
                            report(listener, label + " (" + d + "/" + total + ")…", pct);
                        }
                    }
                }
            });
        }
        try {
            List<Future<Void>> futures = pool.invokeAll(wrapped);
            for (Future<Void> f : futures) {
                try {
                    f.get();
                } catch (ExecutionException ee) {
                    Throwable cause = ee.getCause();
                    if (cause instanceof Exception) throw (Exception) cause;
                    throw new Exception(cause);
                }
            }
        } finally {
            pool.shutdownNow();
        }
    }

    private static void checkSupported(VersionInfo vi) throws Exception {
        for (JSONObject lib : vi.libraries) {
            if (lib.optString("name", "").startsWith("org.lwjgl.lwjgl:")) {
                throw new Exception("Bu sürüm (" + vi.id + ") LWJGL 2 kullanıyor. EZ LAUNCHER Mobil 1.13 ve üzeri (LWJGL3) sürümleri destekler.");
            }
        }
        if (vi.clientDownload == null) throw new Exception("İstemci indirme bilgisi yok: " + vi.id);
        if (vi.mainClass == null || vi.mainClass.isEmpty()) throw new Exception("Ana sınıf bilgisi yok: " + vi.id);
    }

    // ---------- kütüphane kuralları / yolları ----------

    /** PojavLauncher'ın kuralı: allow + osx olan kütüphaneler Android'de kullanılmaz. */
    private static boolean libAllowed(JSONObject lib) {
        JSONArray rules = lib.optJSONArray("rules");
        if (rules == null) return true;
        for (int i = 0; i < rules.length(); i++) {
            JSONObject r = rules.optJSONObject(i);
            if (r == null) continue;
            JSONObject os = r.optJSONObject("os");
            if ("allow".equals(r.optString("action")) && os != null && "osx".equals(os.optString("name"))) return false;
        }
        return true;
    }

    /** Kütüphanenin libraries/ altındaki Maven yolu (downloads.artifact.path veya isimden türetilir). */
    private static String libraryPath(JSONObject lib) {
        JSONObject downloads = lib.optJSONObject("downloads");
        JSONObject artifact = downloads == null ? null : downloads.optJSONObject("artifact");
        if (artifact != null) {
            String p = artifact.optString("path", "");
            if (!p.isEmpty()) return p;
        }
        String name = lib.optString("name", "");
        if (name.isEmpty()) return null;
        String ext = "jar";
        int at = name.indexOf('@');
        if (at >= 0) {
            ext = name.substring(at + 1);
            name = name.substring(0, at);
        }
        String[] parts = name.split(":");
        if (parts.length < 3) return null;
        String classifier = parts.length >= 4 && !parts[3].isEmpty() ? "-" + parts[3] : "";
        return parts[0].replace('.', '/') + "/" + parts[1] + "/" + parts[2] + "/" + parts[1] + "-" + parts[2] + classifier + "." + ext;
    }

    private static void extractAarNatives(File aar, File targetDir) {
        String abi = rawAbi();
        try (ZipFile zip = new ZipFile(aar)) {
            Enumeration<? extends ZipEntry> entries = zip.entries();
            while (entries.hasMoreElements()) {
                ZipEntry e = entries.nextElement();
                String name = e.getName();
                if (e.isDirectory() || !name.endsWith(".so")) continue;
                if (!(name.startsWith("jni/" + abi + "/") || name.startsWith("jni/" + deviceAbiTag() + "/"))) continue;
                File out = new File(targetDir, name.substring(name.lastIndexOf('/') + 1));
                try (InputStream in = zip.getInputStream(e); OutputStream os = new FileOutputStream(out)) {
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
                }
                out.setExecutable(true, false);
            }
        } catch (Throwable ignored) {
        }
    }

    // ---------- JRE kurulumu ----------

    public static String runtimeNameFor(VersionInfo vi) {
        int major = vi.javaMajor();
        if (major >= 21) return "jre-21";
        if (major >= 17) return "jre-new";
        return "jre";
    }

    /** JRE kök klasörü: jres/<runtime> — Java 8/17/21 paketleri APK assets/components altından kurulur. */
    public static File ensureRuntime(Context context, VersionInfo vi, ProgressListener listener) throws Exception {
        String runtimeName = runtimeNameFor(vi);
        File jreHome = new File(sFilesDir, "jres/" + runtimeName);
        String expected = readAssetText(context, "components/" + runtimeName + "/version").trim();
        File marker = new File(jreHome, ".installed");
        if (marker.isFile() && expected.equals(readTextFile(marker).trim())
                && new File(jreHome, "release").isFile() && findJreLibDir(jreHome) != null) {
            return jreHome;
        }
        report(listener, "Java çalışma zamanı kuruluyor (" + runtimeName + ")…", 73);
        deleteRecursive(jreHome);
        if (!jreHome.mkdirs()) throw new Exception("JRE klasörü oluşturulamadı: " + jreHome);
        String abiTag = deviceAbiTag();
        try (InputStream in = context.getAssets().open("components/" + runtimeName + "/universal.tar.xz")) {
            extractTarXz(in, jreHome, listener, "Java runtime", 73, 82);
        }
        try (InputStream in = context.getAssets().open("components/" + runtimeName + "/bin-" + abiTag + ".tar.xz")) {
            extractTarXz(in, jreHome, listener, "Java runtime (" + abiTag + ")", 82, 88);
        }
        unpack200(context, jreHome, listener);
        postPrepare(context, jreHome);
        if (!new File(jreHome, "release").isFile()) throw new Exception("Java runtime kurulumu tamamlanamadı (release dosyası yok).");
        writeTextFile(marker, expected);
        writeTextFile(new File(jreHome, "pojav_version"), expected);
        report(listener, "Java runtime hazır", 90);
        return jreHome;
    }

    private static String readAssetText(Context context, String assetPath) throws Exception {
        try (InputStream in = context.getAssets().open(assetPath)) {
            return readFully(in);
        }
    }

    private static String readFully(InputStream in) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        return out.toString("UTF-8");
    }

    private static File findJreLibDir(File jreHome) {
        String[] candidates;
        String abi = rawAbi();
        if (abi.startsWith("arm64")) candidates = new String[]{"lib/aarch64"};
        else if (abi.startsWith("armeabi")) candidates = new String[]{"lib/arm"};
        else if (abi.startsWith("x86_64")) candidates = new String[]{"lib/amd64"};
        else candidates = new String[]{"lib/i386", "lib/i486", "lib/i586", "lib/aarch64", "lib/arm", "lib/amd64"};
        for (String c : candidates) {
            File d = new File(jreHome, c);
            if (d.isDirectory()) return d;
        }
        File lib = new File(jreHome, "lib");
        if (lib.isDirectory() && (new File(lib, "libjvm.so").isFile() || new File(lib, "server/libjvm.so").isFile() || new File(lib, "libjava.so").isFile())) {
            return lib;
        }
        return null;
    }

    /** tar.xz arşivini hedef klasöre açar (symlink ve çalıştırma izinleri dahil). */
    private static void extractTarXz(InputStream rawIn, File destDir, ProgressListener listener, String label, int fromPct, int toPct) throws Exception {
        int count = 0;
        try (InputStream xzin = new XZCompressorInputStream(rawIn);
             TarArchiveInputStream tar = new TarArchiveInputStream(xzin)) {
            TarArchiveEntry entry;
            byte[] buf = new byte[16384];
            while ((entry = tar.getNextTarEntry()) != null) {
                String name = cleanEntryName(entry.getName());
                if (name.isEmpty()) continue;
                File outFile = new File(destDir, name);
                if (entry.isSymbolicLink()) {
                    File parent = outFile.getParentFile();
                    if (parent != null) parent.mkdirs();
                    if (outFile.exists()) outFile.delete();
                    String link = entry.getLinkName();
                    String target = link;
                    if (link != null && !link.startsWith("/")) {
                        if (new File(parent, link).exists()) target = new File(parent, link).getAbsolutePath();
                        else if (new File(destDir, link).exists()) target = new File(destDir, link).getAbsolutePath();
                        else if (new File(destDir, "lib/" + link).exists()) target = new File(destDir, "lib/" + link).getAbsolutePath();
                    }
                    try {
                        android.system.Os.symlink(target, outFile.getAbsolutePath());
                    } catch (Throwable ignored) {
                    }
                } else if (entry.isDirectory()) {
                    outFile.mkdirs();
                } else if (entry.isFile()) {
                    File parent = outFile.getParentFile();
                    if (parent != null && !parent.exists()) parent.mkdirs();
                    try (OutputStream out = new FileOutputStream(outFile)) {
                        int n;
                        while ((n = tar.read(buf)) > 0) out.write(buf, 0, n);
                    }
                    if (name.startsWith("bin/") || name.endsWith(".so") || name.contains("/bin/")) {
                        outFile.setExecutable(true, false);
                    }
                }
                count++;
                if (count % 200 == 0) {
                    int pct = fromPct + (toPct - fromPct - 1) * Math.min(95, count / 20) / 100;
                    report(listener, label + " açılıyor…", pct);
                }
            }
        }
        report(listener, label + " açıldı (" + count + " dosya)", toPct);
    }

    private static String cleanEntryName(String raw) {
        if (raw == null) return "";
        String name = raw.replace('\\', '/');
        while (name.startsWith("./")) name = name.substring(2);
        while (name.startsWith("/")) name = name.substring(1);
        if (name.isEmpty() || name.equals(".")) return "";
        if (name.contains("../") || name.equals("..") || name.startsWith("..")) return "";
        return name;
    }

    /** Java 8 .pack dosyalarını APK'nın nativeLibraryDir'indeki libunpack200.so ile açar. */
    private static void unpack200(Context context, File jreHome, ProgressListener listener) {
        List<File> packs = new ArrayList<>();
        findFiles(jreHome, ".pack", packs);
        if (packs.isEmpty()) return;
        File nativeDir = new File(context.getApplicationInfo().nativeLibraryDir);
        File unpack = new File(nativeDir, "libunpack200.so");
        if (!unpack.isFile()) throw new IllegalStateException("libunpack200.so bulunamadı: " + unpack.getAbsolutePath());
        report(listener, "Java 8 sınıf kütüphaneleri açılıyor…", 88);
        int i = 0;
        for (File pack : packs) {
            String path = pack.getAbsolutePath();
            String jarPath = path.substring(0, path.length() - ".pack".length());
            try {
                ProcessBuilder pb = new ProcessBuilder(unpack.getAbsolutePath(), "-r", path, jarPath);
                pb.directory(nativeDir);
                pb.redirectErrorStream(true);
                Process p = pb.start();
                try (InputStream pin = p.getInputStream()) {
                    byte[] b = new byte[1024];
                    while (pin.read(b) >= 0) { /* çıktıyı boşalt */ }
                }
                int code = p.waitFor();
                if (code == 0) pack.delete();
            } catch (Throwable ignored) {
            }
            i++;
            report(listener, "Java 8 sınıf kütüphaneleri açılıyor… (" + i + "/" + packs.size() + ")", 88);
        }
    }

    /** Pojav postPrepare: libfreetype.so.6 -> libfreetype.so, dummy libawt_xawt.so kopyası. */
    private static void postPrepare(Context context, File jreHome) {
        File libDir = findJreLibDir(jreHome);
        if (libDir == null) return;
        try {
            File ftIn = new File(libDir, "libfreetype.so.6");
            File ftOut = new File(libDir, "libfreetype.so");
            if (ftIn.isFile() && (!ftOut.isFile() || ftIn.length() != ftOut.length())) {
                if (ftOut.exists()) ftOut.delete();
                if (!ftIn.renameTo(ftOut)) {
                    copyFile(ftIn, ftOut);
                    ftIn.delete();
                }
            }
            File dummy = new File(context.getApplicationInfo().nativeLibraryDir, "libawt_xawt.so");
            if (dummy.isFile()) {
                File target = new File(libDir, "libawt_xawt.so");
                if (!target.exists() || target.length() != dummy.length()) {
                    copyFile(dummy, target);
                    target.setExecutable(true, false);
                }
            }
        } catch (Throwable ignored) {
        }
    }

    // ---------- bileşen kopyası (lwjgl3, caciocavallo, security) ----------

    public static void copyRuntimeComponents(Context context) throws Exception {
        ensureAssetFile(context, "components/lwjgl3/lwjgl-glfw-classes.jar", new File(sFilesDir, "lwjgl3/lwjgl-glfw-classes.jar"));
        for (String comp : new String[]{"caciocavallo", "caciocavallo17"}) {
            String[] files = context.getAssets().list("components/" + comp);
            if (files == null) continue;
            for (String f : files) {
                if (f.endsWith(".jar") || f.endsWith(".xml")) {
                    ensureAssetFile(context, "components/" + comp + "/" + f, new File(sFilesDir, comp + "/" + f));
                }
            }
        }
        String[] secFiles = context.getAssets().list("components/security");
        if (secFiles != null) {
            for (String f : secFiles) {
                ensureAssetFile(context, "components/security/" + f, new File(sFilesDir, "security/" + f));
            }
        }
        try {
            ensureAssetFile(context, "resolv.conf", new File(sFilesDir, "data/resolv.conf"));
        } catch (Throwable ignored) {
        }
    }

    private static void ensureAssetFile(Context context, String assetPath, File target) throws Exception {
        if (target.isFile() && target.length() > 0) return;
        File parent = target.getParentFile();
        if (parent != null && !parent.exists()) parent.mkdirs();
        try (InputStream in = context.getAssets().open(assetPath); OutputStream out = new FileOutputStream(target)) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        }
    }

    // ---------- başlatma ----------

    /**
     * Oyunu uygulamanın kendi sürecinde başlatır; JVM kapanana kadar bloklar.
     * Bu metot döndüğünde süreçte JVM çalışmıştır; aynı süreçte tekrar çağrılmamalıdır.
     * @return JVM çıkış kodu
     */
    public static int launchVersion(Context context, VersionInfo vi, ProgressListener listener) throws Throwable {
        checkSupported(vi);
        File jreHome = ensureRuntime(context, vi, listener);
        report(listener, "Oyun ortamı hazırlanıyor…", 91);

        File gameDir = new File(sFilesDir, "game");
        gameDir.mkdirs();
        new File(gameDir, "mods").mkdirs();
        new File(gameDir, "config").mkdirs();
        new File(gameDir, "saves").mkdirs();
        File cacheDir = new File(sFilesDir, "cache");
        cacheDir.mkdirs();
        File dataDir = new File(sFilesDir, "data");
        dataDir.mkdirs();
        File assetsDir = new File(sFilesDir, "assets");
        assetsDir.mkdirs();
        File librariesDir = new File(sFilesDir, "libraries");

        String nativeDir = context.getApplicationInfo().nativeLibraryDir;
        JREUtils.NATIVE_LIB_DIR = nativeDir;
        JREUtils.DIR_GAME_HOME = sFilesDir;
        JREUtils.DIR_CACHE = cacheDir.getAbsolutePath();
        JREUtils.DIR_DATA = dataDir.getAbsolutePath();
        JREUtils.jreHome = jreHome.getAbsolutePath();
        JREUtils.jvmLibDir = null;
        JREUtils.relocateLibPath();

        File versionNatives = new File(sFilesDir, "cache/natives/" + vi.id);
        String[] vnList = versionNatives.isDirectory() ? versionNatives.list() : null;
        String javaLibPath = (vnList != null && vnList.length > 0) ? versionNatives.getAbsolutePath() + ":" + nativeDir : nativeDir;

        // Classpath: kütüphaneler + istemci jar'ı + Pojav'un Android LWJGL3 (GLFW/OpenGL) paketi
        List<String> cp = new ArrayList<>();
        for (JSONObject lib : vi.libraries) {
            if (!libAllowed(lib)) continue;
            String name = lib.optString("name", "");
            if (name.startsWith("org.lwjgl")) continue;
            String path = libraryPath(lib);
            if (path != null) addIfExists(cp, new File(librariesDir, path));
        }
        File clientJar = clientJarFile(vi);
        if (!(clientJar.isFile() && clientJar.length() > 0)) throw new Exception("Minecraft istemcisi bulunamadı: " + vi.id);
        addIfExists(cp, clientJar);
        addIfExists(cp, new File(sFilesDir, "lwjgl3/lwjgl-glfw-classes.jar"));
        String classpath = join(cp, ":");
        if (classpath.isEmpty()) throw new Exception("Classpath boş; sürüm dosyaları eksik.");

        int major = vi.javaMajor();
        boolean java8 = major <= 8;
        String account = sAccount;
        String assetIndexName = vi.assetIndex != null ? vi.assetIndex.optString("name", "") : "";
        if (assetIndexName.isEmpty()) assetIndexName = vi.assets != null ? vi.assets : "legacy";

        Map<String, String> vars = new HashMap<>();
        vars.put("natives_directory", nativeDir);
        vars.put("launcher_name", "EZLAUNCHER");
        vars.put("launcher_version", APP_VERSION);
        vars.put("classpath", classpath);
        vars.put("classpath_separator", ":");
        vars.put("library_directory", librariesDir.getAbsolutePath());
        vars.put("version_name", vi.id);
        vars.put("game_directory", gameDir.getAbsolutePath());
        vars.put("game_assets", assetsDir.getAbsolutePath());
        vars.put("assets_root", assetsDir.getAbsolutePath());
        vars.put("assets_index_name", assetIndexName);
        vars.put("auth_player_name", account);
        vars.put("auth_uuid", offlineUuid(account));
        vars.put("auth_access_token", "0");
        vars.put("auth_session", "0");
        vars.put("auth_xuid", "0");
        vars.put("clientid", "0");
        vars.put("user_type", "legacy");
        vars.put("user_properties", "{}");
        vars.put("version_type", vi.type == null ? "release" : vi.type);
        vars.put("resolution_width", String.valueOf(JREUtils.windowWidth > 0 ? JREUtils.windowWidth : 854));
        vars.put("resolution_height", String.valueOf(JREUtils.windowHeight > 0 ? JREUtils.windowHeight : 480));

        List<String> jvmArgs = new ArrayList<>();

        // Caciocavallo (AWT/GLFW köprüsü): Java 8 için -Xbootclasspath/p, Java 17/21 için /a + module opens
        List<String> cacioJars = listJars(new File(sFilesDir, java8 ? "caciocavallo" : "caciocavallo17"));
        if (!cacioJars.isEmpty()) {
            StringBuilder boot = new StringBuilder(java8 ? "-Xbootclasspath/p:" : "-Xbootclasspath/a:");
            for (int i = 0; i < cacioJars.size(); i++) {
                if (i > 0) boot.append(":");
                boot.append(cacioJars.get(i));
            }
            jvmArgs.add(boot.toString());
        }
        jvmArgs.add("-Djava.awt.headless=false");
        jvmArgs.add("-Dcacio.managed.screensize=720x600");
        jvmArgs.add("-Dcacio.font.fontmanager=sun.awt.X11FontManager");
        jvmArgs.add("-Dcacio.font.fontscaler=sun.font.FreetypeFontScaler");
        jvmArgs.add("-Dswing.defaultlaf=javax.swing.plaf.metal.MetalLookAndFeel");
        if (java8) {
            jvmArgs.add("-Dawt.toolkit=net.java.openjdk.cacio.ctc.CTCToolkit");
            jvmArgs.add("-Djava.awt.graphicsenv=net.java.openjdk.cacio.ctc.CTCGraphicsEnvironment");
        } else {
            jvmArgs.add("-Dawt.toolkit=com.github.caciocavallosilano.cacio.ctc.CTCToolkit");
            jvmArgs.add("-Djava.awt.graphicsenv=com.github.caciocavallosilano.cacio.ctc.CTCGraphicsEnvironment");
            jvmArgs.add("-Djava.system.class.loader=com.github.caciocavallosilano.cacio.ctc.CTCPreloadClassLoader");
            jvmArgs.add("--add-exports=java.desktop/java.awt=ALL-UNNAMED");
            jvmArgs.add("--add-exports=java.desktop/java.awt.peer=ALL-UNNAMED");
            jvmArgs.add("--add-exports=java.desktop/sun.awt.image=ALL-UNNAMED");
            jvmArgs.add("--add-exports=java.desktop/sun.java2d=ALL-UNNAMED");
            jvmArgs.add("--add-exports=java.desktop/java.awt.dnd.peer=ALL-UNNAMED");
            jvmArgs.add("--add-exports=java.desktop/sun.awt=ALL-UNNAMED");
            jvmArgs.add("--add-exports=java.desktop/sun.awt.event=ALL-UNNAMED");
            jvmArgs.add("--add-exports=java.desktop/sun.awt.datatransfer=ALL-UNNAMED");
            jvmArgs.add("--add-exports=java.desktop/sun.font=ALL-UNNAMED");
            jvmArgs.add("--add-exports=java.base/sun.security.action=ALL-UNNAMED");
            jvmArgs.add("--add-opens=java.base/java.util=ALL-UNNAMED");
            jvmArgs.add("--add-opens=java.desktop/java.awt=ALL-UNNAMED");
            jvmArgs.add("--add-opens=java.desktop/sun.font=ALL-UNNAMED");
            jvmArgs.add("--add-opens=java.desktop/sun.java2d=ALL-UNNAMED");
            jvmArgs.add("--add-opens=java.base/java.lang.reflect=ALL-UNNAMED");
            jvmArgs.add("--add-opens=java.base/java.net=ALL-UNNAMED");
        }

        // Log4j güvenlik yapılandırması (sürüm JSON'unda logging varsa; yoksa log4j-rce-patch fallback)
        if (vi.logging != null) {
            JSONObject client = vi.logging.optJSONObject("client");
            JSONObject file = client == null ? null : client.optJSONObject("file");
            String id = file == null ? "" : file.optString("id", "");
            if (!id.isEmpty()) {
                File cfg = new File(sFilesDir, "security/" + id.replace("client", "log4j-rce-patch"));
                if (!cfg.isFile()) cfg = new File(gameDir, id);
                if (cfg.isFile()) jvmArgs.add("-Dlog4j.configurationFile=" + cfg.getAbsolutePath());
            }
        }

        // Bellek ve native yolları
        int ramMb = memoryMb(context);
        jvmArgs.add("-Xms256M");
        jvmArgs.add("-Xmx" + ramMb + "M");
        jvmArgs.add("-Djava.library.path=" + javaLibPath);
        jvmArgs.add("-Djna.boot.library.path=" + javaLibPath);

        // Sürüm JSON'undaki JVM argümanları (ör. Forge; kurallar + değişkenler uygulanarak)
        evalArgs(vi.jvmArgEntries, vars, jvmArgs, true);

        jvmArgs.add("-cp");
        jvmArgs.add(classpath);
        jvmArgs.add(vi.mainClass);

        // Oyun argümanları
        if (vi.gameArgEntries != null && vi.gameArgEntries.length() > 0) {
            evalArgs(vi.gameArgEntries, vars, jvmArgs, false);
        } else if (vi.minecraftArguments != null) {
            for (String token : vi.minecraftArguments.trim().split("\\s+")) {
                if (!token.isEmpty()) jvmArgs.add(substitute(token, vars));
            }
        } else {
            throw new Exception("Oyun argümanları bulunamadı: " + vi.id);
        }
        if (listener != null) report(listener, "Oyun başlatılıyor…", 100);

        // Pojav input köprüsü: 1.13+ (arguments dizili) sürümlerde olay kuyruğu kullanılır.
        boolean useStackQueue = vi.gameArgEntries != null && vi.gameArgEntries.length() > 0;
        CallbackBridge.nativeSetUseInputStackQueue(useStackQueue);
        try {
            Logger.begin(new File(sFilesDir, "latestlog.txt").getAbsolutePath());
            Logger.appendToLog("EZ LAUNCHER Mobil " + APP_VERSION + " · " + vi.id
                    + " · java=" + major + " · renderer=opengles2 · stackQueue=" + useStackQueue);
            Logger.appendToLog("EZ args: " + classpath + " | main=" + vi.mainClass);
        } catch (Throwable ignored) {
        }

        sJvmStarted = true;
        return JREUtils.launchJavaVM((Activity) context, gameDir, jvmArgs, "");
    }

    private static int memoryMb(Context context) {
        int ram = 1536;
        try {
            ActivityManager am = (ActivityManager) context.getSystemService(Context.ACTIVITY_SERVICE);
            ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
            am.getMemoryInfo(mi);
            long totalMb = mi.totalMem / (1024L * 1024L);
            ram = (int) Math.max(768, Math.min(2048, totalMb / 3));
        } catch (Throwable ignored) {
        }
        return ram;
    }

    private static String offlineUuid(String name) {
        try {
            return UUID.nameUUIDFromBytes(("OfflinePlayer:" + name).getBytes("UTF-8")).toString().replace("-", "");
        } catch (Exception err) {
            return "00000000000000000000000000000000";
        }
    }

    /** arguments.jvm / arguments.game dizisini kurallara ve ${degisken} değerlerine göre çözer. */
    private static void evalArgs(JSONArray entries, Map<String, String> vars, List<String> out, boolean jvm) {
        if (entries == null) return;
        for (int i = 0; i < entries.length(); i++) {
            Object o = entries.opt(i);
            if (o instanceof String) {
                addTokens(sanitizeArg((String) o, jvm), vars, out, jvm);
            } else if (o instanceof JSONObject) {
                JSONObject obj = (JSONObject) o;
                if (!rulesAllow(obj.optJSONArray("rules"))) continue;
                Object value = obj.opt("value");
                if (value instanceof String) {
                    addTokens(sanitizeArg((String) value, jvm), vars, out, jvm);
                } else if (value instanceof JSONArray) {
                    JSONArray list = (JSONArray) value;
                    for (int k = 0; k < list.length(); k++) {
                        Object item = list.opt(k);
                        if (item instanceof String) addTokens(sanitizeArg((String) item, jvm), vars, out, jvm);
                    }
                }
            }
        }
    }

    /** Çakışan/zararlı JVM argümanlarını süzer: java.library.path'i biz belirleriz (sürüm native'leri dahil). */
    private static String sanitizeArg(String value, boolean jvm) {
        if (value == null) return null;
        if (jvm) {
            String v = value.trim();
            if (v.startsWith("-Djava.library.path=")) return null;
            if (v.startsWith("-Dos.name=") || v.startsWith("-Djava.io.tmpdir=") || v.startsWith("-Xms") || v.startsWith("-Xmx")) return null;
        }
        return value;
    }

    /** Cihaz ABI'sına karşılık gelen Maven/JSON os.arch adı. */
    private static String deviceArchName() {
        String tag = deviceAbiTag();
        if ("arm64".equals(tag)) return "aarch64";
        if ("arm".equals(tag)) return "arm";
        if ("x86_64".equals(tag)) return "x86_64";
        return "x86";
    }

    private static boolean rulesAllow(JSONArray rules) {
        if (rules == null) return true;
        boolean result = false;
        String arch = deviceArchName();
        for (int i = 0; i < rules.length(); i++) {
            JSONObject rule = rules.optJSONObject(i);
            if (rule == null) continue;
            boolean matches = true;
            JSONObject os = rule.optJSONObject("os");
            if (os != null) {
                // JVM'e -Dos.name=Linux veriyoruz; osx/windows kuralları eşleşmez.
                if (os.has("name") && !"linux".equals(os.optString("name", ""))) matches = false;
                if (os.has("arch")) {
                    String want = os.optString("arch", "");
                    boolean ok = arch.equals(want)
                            || ("x86".equals(want) && ("x86".equals(arch)))
                            || ("i386".equals(want) && "x86".equals(arch));
                    if (!ok) matches = false;
                }
            }
            JSONObject features = rule.optJSONObject("features");
            if (features != null) {
                JSONArray keys = features.names();
                for (int k = 0; keys != null && k < keys.length(); k++) {
                    String key = keys.optString(k, "");
                    boolean expected = features.optBoolean(key, false);
                    boolean actual = "has_custom_resolution".equals(key);
                    if (expected != actual) {
                        matches = false;
                        break;
                    }
                }
            }
            if (matches) result = "allow".equals(rule.optString("action", "allow"));
        }
        return result;
    }

    private static String substitute(String input, Map<String, String> vars) {
        String out = input;
        for (Map.Entry<String, String> e : vars.entrySet()) {
            String value = e.getValue() == null ? "" : e.getValue();
            out = out.replace("${" + e.getKey() + "}", value);
        }
        return out;
    }

    private static void addTokens(String value, Map<String, String> vars, List<String> out, boolean jvm) {
        if (value == null) return;
        for (String token : value.trim().split("\\s+")) {
            if (token.isEmpty()) continue;
            if (jvm && token.startsWith("-Djava.library.path=")) continue;
            if (jvm && (token.startsWith("-Dos.name=") || token.startsWith("-Djava.io.tmpdir="))) continue;
            out.add(substitute(token, vars));
        }
    }

    private static List<String> listJars(File dir) {
        List<String> out = new ArrayList<>();
        File[] files = dir.listFiles();
        if (files == null) return out;
        List<String> names = new ArrayList<>();
        for (File f : files) {
            if (f.isFile() && f.getName().endsWith(".jar")) names.add(f.getName());
        }
        Collections.sort(names);
        for (String n : names) out.add(new File(dir, n).getAbsolutePath());
        return out;
    }

    private static void addIfExists(List<String> list, File f) {
        if (f.isFile() && f.length() > 0) list.add(f.getAbsolutePath());
    }

    private static String join(List<String> list, String sep) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < list.size(); i++) {
            if (i > 0) sb.append(sep);
            sb.append(list.get(i));
        }
        return sb.toString();
    }

    // ---------- dosya yardımcıları ----------

    private static void copyFile(File src, File dst) throws Exception {
        File parent = dst.getParentFile();
        if (parent != null && !parent.exists()) parent.mkdirs();
        try (InputStream in = new FileInputStream(src); OutputStream out = new FileOutputStream(dst)) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        }
    }

    private static String readTextFile(File f) throws Exception {
        try (InputStream in = new FileInputStream(f)) {
            return readFully(in);
        }
    }

    private static void writeTextFile(File f, String text) throws Exception {
        File parent = f.getParentFile();
        if (parent != null && !parent.exists()) parent.mkdirs();
        try (OutputStream out = new FileOutputStream(f)) {
            out.write(text.getBytes("UTF-8"));
        }
    }

    private static void findFiles(File dir, String suffix, List<File> out) {
        File[] files = dir.listFiles();
        if (files == null) return;
        for (File f : files) {
            if (f.isDirectory()) findFiles(f, suffix, out);
            else if (f.getName().endsWith(suffix)) out.add(f);
        }
    }

    private static void deleteRecursive(File f) {
        if (f == null || !f.exists()) return;
        File[] children = f.listFiles();
        if (children != null) {
            for (File c : children) deleteRecursive(c);
        }
        f.setWritable(true, false);
        f.delete();
    }
}
