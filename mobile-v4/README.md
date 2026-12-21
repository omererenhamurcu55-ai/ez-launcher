# EZ LAUNCHER Mobil 4.0.1 — Kendi Uygulamamız + Native Runtime Kütüphaneleri

Bu klasör, EZ LAUNCHER Android uygulamasının 4.0.1 sürümünün kaynağıdır.
Uygulama kodu, arayüz, hesap yönetimi, sürüm/kütüphane/asset/JRE indirme, başlatma
argümanları ve mod yönetimi tarafımızca sıfırdan yazılmıştır. PojavLauncher'ın Java
uygulama kodu ve arayüzü kullanılmaz.

## 4.0.1 değişiklikleri (4.0.0'a göre)

- `VersionInfo`: sürüm JSON'u, `inheritsFrom` zinciri, `arguments.game/jvm` (kural
  nesneleri dahil) ve `javaVersion` ayrıştırma; zincir tabandan çocuğa birleştirilir.
- `GameLauncher`: ham sürüm JSON'ları, client jar, Maven kütüphaneleri (org.lwjgl
  atlanır), JNA `.aar` native çıkarma, asset index + objects, gömülü JRE 8/17/21
  (`universal.tar.xz` + `bin-<abi>.tar.xz`, `unpack200`, `postPrepare`) kurulumu;
  `launchVersion` JVM argümanları (caciocavallo, log4j güvenlik yapılandırması,
  bellek, `java.library.path`, sürüm JVM argümanları, `-cp`, mainClass, oyun
  argümanları) ve `CallbackBridge.nativeSetUseInputStackQueue(true)`.
- `JREUtils`: `POJAV_RENDERER=opengles2`, `FORCE_VSYNC=false`, `LIBGL_ES=2`,
  `LD_LIBRARY_PATH`, cihaz ABI'sına göre `lib/<arch>` seçimi, GL4ES yükleme,
  `initJavaRuntime` + `VMLauncher.launchJVM`.
- `CallbackBridge` (Dalvik shim): `libpojavexec.so` yükleme, Pojav v3
  `input_bridge_v3.c` sözleşmesindeki 8 native girdi metodu ve
  `nativeSetInputReady/nativeSetGrabbing/nativeSetWindowAttrib`,
  `onGrabStateChanged/onDirectInputEnable`; dokunmatik fare/klavye yardımcıları.
- `MainActivity`: uygulama içi oyun katmanı (`SurfaceView` +
  `JREUtils.setupBridgeWindow`, `surfaceChanged` → JVM thread), dokunmatik fare
  (kısa dokunuş = sol tık, basılı tut = kaz, 2. parmak = sağ tık, sürükleme =
  imleç), ekran kontrolleri (W/A/S/D, SHIFT, SPACE, E, ESC, TAB, Q, sohbet
  çubuğu), `onBackPressed` oyunda ESC, çıkışta dialog + UI'ya dönüş.
- `resolv.conf` APK `assets/` köküne eklendi (`-Dext.net.resolvPath`).
- AndroidManifest: `versionCode 4001`, `versionName 4.0.1`.

> Cihaz notu: Bu ortamda Android cihaz/emülatör yok; derleme, imza doğrulaması ve
> native sözleşme incelemesi yapıldı, gerçek cihaz testi yapılamadı.

## Yapı

- `src/com/krezvilo/ezlauncher/` — uygulama: `MainActivity` (kendi arayüzü),
  `GameLauncher` (Mojang manifest/JSON, client jar + library + asset indirme,
  JRE kurulumu, başlatma), `VersionInfo`, `Net`.
- `src/net/kdt/pojavlaunch/` — native köprü kütüphanelerinin (`libpojavexec.so`,
  `libpojavexec_awt.so`, `libexithook.so`) JNI ile aradığı ince uyumluluk
  sınıfları: `MainActivity` (openLink / querySystemClipboard / putClipboardData),
  `Logger`, `ExitActivity`, `AWTInputBridge`, `CriticalNativeTest`,
  `GrabListener`, `utils/JREUtils` (dlopen/chdir/setLdLibraryPath/setupBridgeWindow/
  setupExitMethod/initializeHooks + JVM başlatma akışı).
- `src/org/lwjgl/glfw/CallbackBridge.java` — Dalvik tarafı `CallbackBridge` shim'i
  (native'ın kaydettiği `nativeSend*` metodları + `accessAndroidClipboard` /
  `onGrabStateChanged` / `onDirectInputEnable`).
- `src/com/oracle/dalvik/VMLauncher.java` — `launchJVM(String[])` native bildirimi.
- `res/`, `AndroidManifest.xml` — paket `com.krezvilo.ezlauncher`, sürüm 4.0.1 (4001).
- `libs/` — `commons-compress` (Apache-2.0) ve `xz` (Public Domain) jar'ları:
  JRE `.tar.xz` paketlerini açmak için.
- `keystore/ezlauncher-mobile.jks` — imza anahtarı (alias `ezlauncher`).

## Derleme

```powershell
node scripts\build-mobile-v4.js
```

Çıktı: `dist\EZLauncher-Mobile-4.0.1.apk` (169.443.088 bayt,
SHA-256 `91f91879455a0b8f000da0221395d8d795f0d499f2636a263216925f939d0f7c`).

Gereksinimler: JDK 17 (`%USERPROFILE%\android-build\jdk\jdk-*`) ve Android SDK
(`platforms;android-34`, `build-tools;34.0.0`). Derleme betiği; `aapt2`, `javac`,
`d8`, `jar`, `zipalign`, `apksigner` araçlarını kullanır ve `android-build/pojav/decoded`
altındaki runtime bileşenlerini (`assets/components/*`, `lib/<abi>/*.so`) APK'ya gömer.

## Runtime bileşenleri ve lisanslar

Uygulamanın kendi kodu dışında APK'ya gömülen açık kaynak bileşenler ve lisansları:

| Bileşen | Lisans | Kaynak |
| --- | --- | --- |
| OpenJDK / JRE 8, 17, 21 paketleri | GPLv2 + Classpath Exception | https://openjdk.org/ |
| LWJGL 3 (`lwjgl-glfw-classes.jar`, `liblwjgl*.so`) | BSD-3-Clause | https://www.lwjgl.org/ |
| GL4ES (`libgl4es_114.so`) | MIT | https://github.com/ptitSeb/gl4es |
| libltw (`libltw.so`) | LGPL | https://github.com/PojavLauncherTeam/ |
| OpenAL Soft (`libopenal.so`) | LGPL-2.1 | https://openal-soft.org/ |
| caciocavallo / caciocavallo17 | GPL-2.0 | https://github.com/caciocavallo |
| libpojavexec / libpojavexec_awt / libexithook | LGPL-3.0 | https://github.com/PojavLauncherTeam/PojavLauncher |
| libbytehook / liblinkerhook | MIT | https://github.com/bytedance/bhook |
| FreeType (`libfreetype.so`) | FTL / GPLv2 | https://freetype.org/ |
| Apache Commons Compress | Apache-2.0 | https://commons.apache.org/compress/ |
| XZ for Java | Public Domain | https://tukaani.org/xz/java.html |

JRE bileşenleri, LWJGL/GL4ES/OpenAL/LTW native kütüphaneleri ve JNI köprü
kütüphaneleri, kullanıcının açık onayıyla ("kendi uygulamamız + native runtime
kütüphaneleri") PojavLauncher APK'sının `assets/components` ve `lib/<abi>`
klasörlerinden altyapı bileşeni olarak alınmıştır; kaynak kodları yukarıdaki
projelerde açıktır. Bu kütüphanelerin lisans metinleri ilgili projelerde yer alır.
