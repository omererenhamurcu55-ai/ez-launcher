# EZ LAUNCHER Mobil 3.0.0 — PojavLauncher tabanlı bağımsız Java launcher

`EZLauncher-Mobile-3.0.0.apk`, Android'de **Minecraft: Java Edition'ı kendi içinde çalıştıran** bağımsız bir launcher'dır. PojavLauncher'ın resmî `gladiolus` sürümü (v3_openjdk, 2025-01-28) temel alınarak EZ LAUNCHER adı, ikonu ve metinleriyle yeniden paketlenmiştir; harici bir uygulamaya ihtiyaç duymaz.

## Lisans ve atıf (GPLv3)

- Bu APK, **PojavLauncherTeam/PojavLauncher** projesinden türetilmiş değiştirilmiş bir sürümdür ve **GNU GPLv3** lisansı altında dağıtılır.
- Kaynak kod: https://github.com/PojavLauncherTeam/PojavLauncher (etiket: `gladiolus`)
- Üst proje: https://pojavlauncherteam.github.io/
- Lisans metni: `LICENSE-GPLv3.txt`
- Bu depodaki değişiklikler: uygulama adı/etiketi (`EZ LAUNCHER Mobil` / `EZ LAUNCHER`), uygulama ikonu (mipmap'ler + adaptive foreground/background), kullanıcıya görünen "PojavLauncher" metinlerinin "EZ LAUNCHER" yapılması ve APK'nın EZ LAUNCHER mobil imza anahtarıyla yeniden imzalanması. Değişiklik betikleri: `patch-strings.js`, `patch-icons.ps1`.

## Paket bilgileri

- Paket: `net.kdt.pojavlaunch.debug` (JNI/native kütüphane ve provider uyumluluğu için korundu)
- Sürüm adı: `gladiolus-20250128-32ff194-v3_openjdk` · versionCode `9939868`
- minSdk 21 / targetSdk 34 · ABI: arm64-v8a, armeabi-v7a, x86, x86_64
- Çıktı: `dist/EZLauncher-Mobile-3.0.0.apk` (151.042.058 bayt)
- SHA-256: `1419017a724c405bbf44217b51d88731aaf0666c30d09010436e6e6f6d82ad47`

## Yeniden üretme

Gereksinimler: JDK 17, Android build-tools 34.0.0, [apktool 3.0.3](https://github.com/iBotPeaches/Apktool/releases), internet.

```powershell
$dir = "$env:USERPROFILE\android-build\pojav"
New-Item -ItemType Directory -Force $dir | Out-Null
curl.exe -L -o "$dir\apktool.jar" "https://github.com/iBotPeaches/Apktool/releases/download/v3.0.3/apktool_3.0.3.jar"
curl.exe -L -o "$dir\PojavLauncher.apk" "https://github.com/PojavLauncherTeam/PojavLauncher/releases/download/gladiolus/PojavLauncher.apk"

java -Xmx4g -jar "$dir\apktool.jar" d -f -o "$dir\decoded" "$dir\PojavLauncher.apk"
node mobile-pojav/patch-strings.js "$dir\decoded"
powershell -NoProfile -ExecutionPolicy Bypass -File mobile-pojav/patch-icons.ps1 "$dir\decoded" "assets\icon.png"
# res/values/colors.xml içinde ic_launcher_background değerini #141413 yapın.
java -Xmx4g -jar "$dir\apktool.jar" b "$dir\decoded" -o "$dir\unsigned.apk"
```

Ardından `zipalign -f -p 4`, `apksigner sign` (anahtar: `mobile/keystore/ezlauncher-mobile.jks`) ve `apksigner verify` uygulanır. APK R2'ye yüklenir:

```powershell
node node_modules\wrangler\bin\wrangler.js r2 object put eren-zeka-launcher-releases/releases/EZLauncher-Mobile-3.0.0.apk --file dist\EZLauncher-Mobile-3.0.0.apk --remote --content-type application/vnd.android.package-archive
```

> Not: APK'yı güncellediğinizde `site/public/index.html` içindeki SHA-256, boyut ve QR kodunu (`site/public/launcher/mobile-qr.png`) güncelleyin.
