# EZ LAUNCHER

Minecraft **1.20**'yi (ve tüm sürümleri) gerçekten indiren, kuran ve başlatan Electron tabanlı masaüstü launcher.

- Resmî site: **https://krezvilo.com.tr/**
- Güncelleme manifesti: **https://krezvilo.com.tr/launcher/latest.json**
- Güncel sürüm: **3.2.0**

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
- **İkinci Ekran (Companion Mod):** `ws://127.0.0.1:26780` adresinde yerel WebSocket dinleyicisi (port doluysa sıradaki 10 port denenir); bağlantı durumu, istemci sayısı, telemetri ve not/todo paneli.
- **Arkadaş dünyası paylaşımı (P2P):** Dünyayı tek tıkla paylaş; LAN portu otomatik algılanır, 6 karakterlik davet kodu üretilir, WebRTC DataChannel tüneli `wss://krezvilo.com.tr/launcher/tunnel/signal` üzerinden sinyalleşir.
- **Anı Galerisi / Dünya Zaman Çizelgesi:** Ekran görüntülerini profiline ve sürüme göre kronolojik gör, anılara not/etiket ekle; küçük resimler arka planda önbelleğe alınır.
- **Konsol Modu:** F10 ile tam ekran profil seçici; ok tuşları, Enter veya gamepad ile seç ve başlat.
- **Oyun Sonu Raporu:** Süre, ortalama/en yüksek RAM, yeni ekran görüntüsü, `latest.log` hata/uyarı sayıları ve geçmiş oturumlar.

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

## Güncelleme manifesti

Resmî adres:

```
https://krezvilo.com.tr/launcher/latest.json
```

Örnek:

```json
{
  "version": "3.2.0",
  "url": "https://krezvilo.com.tr/launcher/download/EZLauncher-3.2.0-Setup.exe",
  "sha256": "a08f73f97583f981a1a86e38c96e558d8ca7475ccc1074ca260b54c9d4786c68",
  "fileName": "EZ LAUNCHER-3.2.0-Setup.exe",
  "size": 77817583,
  "notes": "Sürüm notları...",
  "releasedAt": "2026-12-18T19:10:00.000Z"
}
```

`version` mevcut sürümden büyükse güncelleme önerilir. `sha256` doluysa indirilen dosya doğrulanır; eşleşmezse dosya silinir. Ayarlar → Otomatik güncelleme bölümünden farklı bir adres girilebilir; alan boş bırakılırsa resmî adres kullanılır. Açılışta kontrol `autoUpdateCheck` ile kapatılabilir.

## Site

`site/` klasörü `krezvilo.com.tr` için Cloudflare Worker + Assets projesidir:

- `krezvilo.com.tr/` ve `krezvilo.com.tr/launcher/` → launcher ana sayfası
- `krezvilo.com.tr/launcher/latest.json` → R2'deki güncel manifest
- `krezvilo.com.tr/launcher/releases.json` → sürüm geçmişi
- `krezvilo.com.tr/launcher/download/<dosya>.exe` → R2'den Range destekli indirme
- `krezvilo.com.tr/launcher/tunnel/signal` → WebSocket sinyalleşme (`TunnelRoom` Durable Object); P2P tünel oda kodu ve sinyal aktarımı
- `krezvilo.com.tr/games/terravex/` ve `/api/*` → mevcut Krezvilo/Terravex çalışanında kalır

## Veri konumları

- Minecraft: `%APPDATA%\.minecraft`
- Ayarlar, Java sürümleri, Microsoft hesapları: `%APPDATA%\EZ LAUNCHER` (eski `Eren Zeka Launcher` klasöründeki veriler ilk açılışta otomatik taşınır)
- Kurulu uygulama: `%LOCALAPPDATA%\Programs\EZ LAUNCHER`

Microsoft oturum/refresh token'ları yedek ZIP'ine dahil edilmez.
