# EZ LAUNCHER

Minecraft **1.20**'yi (ve tüm sürümleri) gerçekten indiren, kuran ve başlatan Electron tabanlı masaüstü launcher.

- Resmî site: **https://krezvilo.com.tr/**
- Güncelleme manifesti: **https://krezvilo.com.tr/launcher/latest.json**
- Güncel sürüm: **3.2.1**
- Mobil (Android): **https://krezvilo.com.tr/launcher/download/EZLauncher-Mobile-4.0.1.apk**

## Özellikler

- **Resmî Minecraft Launcher görünümü:** koyu kömür grisi zemin, Minecraft yeşili düğmeler ve bloklu kenarlıklar.
- **Tüm Minecraft sürümleri:** Mojang manifestinden yayın ve snapshot listesi; arama, filtre, favoriler. Varsayılan sürüm 1.20.
- **Microsoft ve çevrimdışı hesap:** `msmc` ile Microsoft girişi, çoklu hesap; kullanıcı adıyla çevrimdışı oyun.
- **Fabric / Forge / Modrinth:** Yükleyici kurulumu, Modrinth'ten mod arama ve indirme, yerel modları açma/kapatma/silme.
- **Sunucular:** Türk ve popüler sunucular, kayıtlı sunucular, hızlı katıl; canlı durum, oyuncu sayısı ve ping.
- **Skin stüdyosu:** 64×64 skin editörü; Steve, Alex (slim) ve boş şablon galerisi; çevrimdışı için CustomSkinLoader, Microsoft için `uploadSkin` (slim destekli).
- **Profil ve istatistikler:** Skin önizlemesi, başlatma sayısı, oynama süresi, son oturum.
- **Yedekle ve geri yükle:** Dünyalar, modlar, resource pack'ler, shader pack'leri, `config`, `CustomSkinLoader/ErenZeka`, `options.txt`, `servers.dat`, skin taslağı ve token içermeyen launcher ayarları tek ZIP'te. Geri yüklemede mevcut Microsoft hesapları korunur.
- **Tanılama paneli:** Launcher/Electron/Node sürümü, sistem, bellek, kurulu sürümler, Java çalışma zamanları; oyun dizini, istemci jar, Java, modlar, yerel skin, oyun günlüğü ve kurulum biçimi kontrolleri. Raporu kopyala/kaydet, log klasörünü aç.
- **Otomatik setup güncellemesi:** Kurulumlu sürüm resmî manifesti kontrol eder; yeni setup'ı indirir, SHA-256 ile doğrular, sessizce kurar ve yeniden açılır. Launcher kendi EXE'sini değiştirmez. Taşınabilir sürümde kendini güncelleme korunur.
- **Tema ve dil:** Ocean Blue, Emerald, Amethyst, Crimson; Türkçe / İngilizce arayüz. Minecraft dili varsayılan `tr_tr`.
- **Otomatik Java:** Eksik Temurin paketleri SHA-256 doğrulanarak indirilir.
- **Başlatma profilleri:** Sürüm, yükleyici ve RAM seçimini adlandırıp kaydetme.
- **Dosya doğrulama ve onarım:** Seçili sürümün tanımı, istemci jar'ı, kütüphaneleri ve asset'lerini kontrol eder; eksikleri yeniden indirir.
- **Dünyalar sayfası:** Dünya listesi, yedekleme, kopyalama ve silme.
- **Başlatmadan önce otomatik yedek:** Son 5 yedek saklanır.
- **Kaynak paketi & shader yöneticisi:** Paketleri etkinleştir/devre dışı bırak, sil; Modrinth'ten mod, kaynak paketi veya shader indir.
- **Mod paketi dışa aktarma:** Kurulu modlardan `.mrpack` oluşturma.
- **Java çalışma zamanı yöneticisi:** Kurulu JRE'leri listele, sil veya indir.
- **Özel tema editörü, skin kütüphanesi ve ilk açılış sihirbazı.**
- **Bildirim merkezi ve güncelleme kanalları:** Kararlı / Beta.
- **Ekran görüntüsü galerisi:** `screenshots` klasöründeki görüntüleri küçük resimlerle listele, önizle, aç veya sil.
- **Günlükler & çökme analizi:** `latest.log` ve `crash-reports` dosyalarını oku; bellek yetersizliği, Java sürümü uyumsuzluğu, mod/mixin, ekran kartı ve ağ sorunlarını otomatik tespit et.
- **Mod güncellemeleri:** Kurulu modların Modrinth'teki yeni sürümlerini bul, tek tıkla güncelle.
- **Mod paketi içe aktarma:** `.mrpack` / `.zip` paketlerini indirip `mods`, `config` ve diğer dosyaları oyun dizinine uygula.
- **Otomatik yedek yöneticisi:** Başlatma öncesi alınan son 5 yedeği listele, dünyaları geri yükle veya sil.
- **Performans profilleri (JVM):** FPS odaklı, düşük bellek veya özel JVM bayraklarını tek tıkla uygula.
- **İkinci Ekran (Companion Mod):** `0.0.0.0:26780` adresinde yerel ağ WebSocket dinleyicisi (port doluysa sıradaki 10 port denenir); bağlantı durumu, istemci sayısı, telemetri ve not/todo paneli. Panelde LAN adresleri (`ws://192.168.x.x:26780`) ve 6 haneli eşleştirme PIN'i gösterilir. PIN ile bağlanan istemciler canlı oyun verisi, paylaşım kodu, notlar ve oturum raporlarını iki yönlü eşitler. Companion modu telemetrisi PIN'siz kabul edilmeye devam eder; okuma/yazma için PIN zorunludur ve 3 hatalı denemede bağlantı kapatılır.
- **Arkadaş dünyası paylaşımı (P2P):** Dünyayı tek tıkla paylaş; LAN portu otomatik algılanır, 6 karakterlik davet kodu üretilir, WebRTC DataChannel tüneli `wss://krezvilo.com.tr/launcher/tunnel/signal` üzerinden sinyalleşir.
- **Anı Galerisi / Dünya Zaman Çizelgesi:** Ekran görüntülerini profiline ve sürüme göre kronolojik gör, anılara not/etiket ekle; küçük resimler arka planda önbelleğe alınır.
- **Konsol Modu:** F10 ile tam ekran profil seçici; ok tuşları, Enter veya gamepad ile seç ve başlat.
- **Oyun Sonu Raporu:** Süre, ortalama/en yüksek RAM, yeni ekran görüntüsü, `latest.log` hata/uyarı sayıları ve geçmiş oturumlar.
- **EZ LAUNCHER Mobil (Android):** Minecraft: Java Edition'ı telefonun kendi içinde çalıştırılan bağımsız launcher — Microsoft/çevrimdışı hesap, sürüm ve Java indirme, mod/mod pakete kurma, kontrol düzeni; harici launcher gerekmez. Uygulama, arayüz, hesap, sürüm/kütüphane/asset/JRE indirme, başlatma ve mod yönetimi kendi Java kodumuzla yazıldı; PojavLauncher'ın Java uygulama kodu ve arayüzü kullanılmaz. Native köprü kütüphaneleri ve JRE/LWJGL/GL4ES/OpenAL runtime bileşenleri açık kaynak bileşenler olarak gömülü. Site ana sayfasında indirme düğmesi, QR kod, boyut ve SHA-256 yer alır.

## Geliştirme

```bat
git clone https://github.com/omererenhamurcu55-ai/ez-launcher.git
cd ez-launcher
npm install
npm start
```

## Kurulum dosyası ve yayınlama

```bat
cd ez-launcher
set CSC_IDENTITY_AUTO_DISCOVERY=false&& npm run dist
```

NSIS kurulumu kullanıcı başına (`perMachine:false`) kurulur; yönetici izni gerektirmez, masaüstü ve Başlat menüsü kısayolu oluşturur. Çıktı: `dist\EZ LAUNCHER-<sürüm>-Setup.exe`.

### Yeni sürümü otomatik yayınlama

```bat
npm run release
```

Bu komut sırayla:

1. Setup'ı yeniden derler (`electron-builder --win nsis`).
2. `dist\EZ LAUNCHER-<sürüm>-Setup.exe` dosyasını Cloudflare R2'deki `eren-zeka-launcher-releases/releases/` altına yükler.
3. `release-notes\<sürüm>.md` dosyasındaki notlarla `latest.json` ve `releases.json` dosyalarını günceller.
4. Canlı `https://krezvilo.com.tr/launcher/latest.json` manifestini ve indirme bağlantısını doğrular.

Diğer komutlar:

```bat
npm run release:skip-build     :: yeniden derlemeden mevcut setup'ı yayınla
npm run release:patch          :: sürümü patch artır ve yayınla
npm run site:deploy            :: site çalışanını ve ekran görüntülerini yayınla
```

Yayınlama için Cloudflare Wrangler oturumu gerekir (`npx wrangler login`). Site kaynağı `site/` altındadır; normal bir sürüm yayınında sitenin yeniden dağıtılması gerekmez, site manifesti R2'den canlı okur.

## Mobil uygulama (Android)

Güncel mobil sürüm **EZ LAUNCHER Mobil 4.0.1**'dir: **kendi uygulamamız + native runtime kütüphaneleri**. Uygulama adı `EZ LAUNCHER`, paket `com.krezvilo.ezlauncher`, kendi arayüzü ve kendi launcher mantığı (Mojang manifest/sürüm JSON çözümleme, inheritsFrom zinciri, client jar + library + asset indirme, JRE bileşen kurulumu, başlatma argümanları, hesap, mod yönetimi) kendi Java kodumuzla yazıldı. PojavLauncher'ın Java uygulama kodu ve arayüzü kullanılmaz; yalnızca native köprü kütüphaneleri (`libpojavexec`, `libpojavexec_awt`, `libexithook`, JVM/AWT köprü sınıfları) ve runtime bileşenleri (JRE paketleri, LWJGL3, GL4ES, OpenAL, caciocavallo, log4j güvenlik yamaları) altyapı olarak kullanılıyor.

4.0.1, 4.0.0'ın düzeltmesidir: `VersionInfo` sürüm/argüman ayrıştırma ve zincir birleştirme, `GameLauncher` kütüphane/asset/JRE (Java 8/17/21) kurulumu ve `launchVersion`, `JREUtils` (GL4ES/EGL ortam değişkenleri, `POJAV_RENDERER=opengles2`, `LD_LIBRARY_PATH`, `VMLauncher.launchJVM`), `CallbackBridge` JNI shim'i (Pojav v3 `input_bridge_v3.c` sözleşmesi) yenilendi; `MainActivity`'ye uygulama içi oyun katmanı eklendi: `SurfaceView` (`setupBridgeWindow`), dokunmatik fare (dokun = sol tık, basılı tut = kaz, 2. parmak = sağ tık), ekran klavyesi/kontrolleri (WASD, SHIFT, SPACE, E, ESC, TAB, Q, sohbet çubuğu), `onBackPressed` = ESC. OYNA akışı: indir/kur → oyun katmanı → `surfaceCreated`/`surfaceChanged` → JVM (bloklayan) → çıkışta UI + dialog.

- Kaynak: `mobile-v4/` (JNI sözleşme shim'leri `net.kdt.pojavlaunch.*`, `org.lwjgl.glfw.CallbackBridge`, `com.oracle.dalvik.VMLauncher` ile, `scripts/build-mobile-v4.js` ile derlenir).
- Lisans: uygulama kodu bizim seçtiğimiz açık kaynak lisansıyla; bileşenler ayrı ayrı: OpenJDK (GPLv2+CE), LWJGL (BSD-3), GL4ES (MIT), OpenAL (LGPL), LTW (LGPL), caciocavallo (GPL-2), libpojavexec (LGPL-3) vb.
- Paket: `com.krezvilo.ezlauncher` · Sürüm: `4.0.1` (versionCode `4001`) · minSdk 23 (Android 6.0) / targetSdk 34 · ABI: arm64-v8a, armeabi-v7a, x86, x86_64.
- APK: `dist\EZLauncher-Mobile-4.0.1.apk` (169.443.088 bayt, SHA-256 `91f91879455a0b8f000da0221395d8d795f0d499f2636a263216925f939d0f7c`). R2'ye yüklemek için:

```powershell
node node_modules\wrangler\bin\wrangler.js r2 object put eren-zeka-launcher-releases/releases/EZLauncher-Mobile-4.0.1.apk --file dist\EZLauncher-Mobile-4.0.1.apk --remote --content-type application/vnd.android.package-archive
```

> **Cihaz testi notu:** 4.0.1 derlendi, imzası doğrulandı (`apksigner verify` v1/v2/v3) ve statik olarak Pojav v3 native sözleşmesine karşı incelendi; ancak geliştirme ortamında bağlı bir Android cihaz/emülatör yok (adb cihaz listesi boş), bu yüzden JVM başlatma, yüzey/EGL köprüsü ve oyun içi girdi akışı gerçek cihazda test edilemedi. Cihazda denenmeden "çalışıyor" denemez; ilk açılışta sorun olursa `files/data/latestlog.txt` (uygulama verisi) incelenmelidir.

Worker `/launcher/download/*` rotası `.exe` ve `.apk` dosyalarını doğru `Content-Type` ile sunar. APK'yı güncellediğinizde `site/public/index.html` içindeki SHA-256, boyut ve QR kodunu (`site/public/launcher/mobile-qr.png`) da yenileyin.

> `mobile/` altındaki saf Java kabuk (2.0.0, `node scripts/build-mobile.js` ile derlenir) harici launcher'a yönlendiren eski sürümdür; artık yayınlanmamaktadır. Masaüstü Companion protokolü (`mobile/` 1.0.0 döneminden) masaüstü tarafında aynen çalışmaya devam eder.

### Masaüstü Companion protokolü (WebSocket)

Masaüstü sunucusu `ws://0.0.0.0:<port>` dinler; panelde LAN adresleri ve 6 haneli PIN gösterilir. Doğrulanmış istemci bağlanınca:

1. `{ "t": "auth", "pin": "123456" }` → `{ "t": "auth", "ok": true, "snapshot": { status, state, notes, sessions, share } }` (yanlış PIN'de `ok:false`, `attemptsLeft`; 3 hatada bağlantı `4003` ile kapanır).
2. `{ "t": "get" }` → `{ "t": "snapshot", snapshot }`; `{ "t": "sessions:get" }` → `{ "t": "sessions", sessions }`.
3. `{ "t": "notes:save", notes: [...] }` → notlar kaydedilir ve tüm doğrulanmış istemcilere `{ "t": "notes", notes }` yayınlanır.
4. Sunucu, doğrulanmış istemcilere `{ "t": "state", state }` (telemetri geldikçe) ve `{ "t": "share", share }` (paylaşım durumu değiştikçe) yayınlar.
5. Companion modunun gönderdiği eski telemetri mesajları PIN'siz kabul edilir ve yine `state` olarak yayınlanır.

`companion.json` içinde `notes` ve `pin` saklanır; PIN yeniden üretilmez. (Mobil uygulamanın 1.0.0 sürümü bu protokolü kullanan bir Companion istemcisiydi; 2.0.0 harici launcher'a yönlendiren kabuk, 3.0.0 ise PojavLauncher tabanlı bağımsız Java launcher'dır.)

## Güncelleme manifesti

Resmî adres:

```
https://krezvilo.com.tr/launcher/latest.json
```

Örnek:

```json
{
  "version": "3.2.1",
  "url": "https://krezvilo.com.tr/launcher/download/EZLauncher-3.2.1-Setup.exe",
  "sha256": "b12b39def8c485e50967cc91701af64cd6164dea5d40c51179435e38ec6af2c0",
  "fileName": "EZ LAUNCHER-3.2.1-Setup.exe",
  "size": 77820053,
  "notes": "Sürüm notları...",
  "releasedAt": "2026-12-20T15:20:00.000Z"
}
```

`version` mevcut sürümden büyükse güncelleme önerilir. `sha256` doluysa indirilen dosya doğrulanır; eşleşmezse dosya silinir. Ayarlar → Otomatik güncelleme bölümünden farklı bir adres girilebilir; alan boş bırakılırsa resmî adres kullanılır. Açılışta kontrol `autoUpdateCheck` ile kapatılabilir.

## Site

`site/` klasörü `krezvilo.com.tr` için Cloudflare Worker + Assets projesidir:

- `krezvilo.com.tr/` ve `krezvilo.com.tr/launcher/` → launcher ana sayfası
- `krezvilo.com.tr/launcher/latest.json` → R2'deki güncel manifest
- `krezvilo.com.tr/launcher/releases.json` → sürüm geçmişi
- `krezvilo.com.tr/launcher/download/<dosya>.exe` → R2'den Range destekli indirme (setup)
- `krezvilo.com.tr/launcher/download/<dosya>.apk` → R2'den Range destekli indirme (Android APK, `application/vnd.android.package-archive`)
- `krezvilo.com.tr/launcher/mobile-qr.png` → mobil APK indirme QR kodu
- `krezvilo.com.tr/launcher/tunnel/signal` → WebSocket sinyalleşme (`TunnelRoom` Durable Object); P2P tünel oda kodu ve sinyal aktarımı
- `krezvilo.com.tr/games/terravex/` ve `/api/*` → mevcut Krezvilo/Terravex çalışanında kalır

## Veri konumları

- Minecraft: `%APPDATA%\.minecraft`
- Ayarlar, Java sürümleri, Microsoft hesapları: `%APPDATA%\EZ LAUNCHER` (eski `Eren Zeka Launcher` klasöründeki veriler ilk açılışta otomatik taşınır); `companion.json` notları ve eşleştirme PIN'ini tutar
- Kurulu uygulama: `%LOCALAPPDATA%\Programs\EZ LAUNCHER`

Microsoft oturum/refresh token'ları yedek ZIP'ine dahil edilmez.
