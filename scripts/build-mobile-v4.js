/**
 * EZ LAUNCHER Mobil 4.0.1 — APK derleme betiği (Gradle gerektirmez).
 *
 * Kullanım: node scripts/build-mobile-v4.js
 *
 * - Kaynak: mobile-v4/ (kendi Java kodu + JNI sözleşme shim'leri)
 * - Runtime bileşenleri: PojavLauncher APK'dan alınan .so (lib/<abi>/) ve
 *   components (JRE paketleri, lwjgl3 jar, caciocavallo jar'ları) assets/
 *   altına eklenir.
 *
 * Çıktı: dist\EZLauncher-Mobile-<sürüm>.apk
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const MOBILE = path.join(ROOT, 'mobile-v4');
const BUILD = path.join(MOBILE, 'build');
const DIST = path.join(ROOT, 'dist');
const KEYSTORE = path.join(MOBILE, 'keystore', 'ezlauncher-mobile.jks');
const KS_PASS = process.env.EZ_MOBILE_KS_PASS || 'ezlauncher-mobile';
const KS_ALIAS = process.env.EZ_MOBILE_KS_ALIAS || 'ezlauncher';
const POJAV_DECODED = 'C:/Users/omere/android-build/pojav/decoded';

function fail(message) {
  console.error('[mobil4] HATA: ' + message);
  process.exit(1);
}

function log(message) {
  console.log('[mobil4] ' + message);
}

function findJdk() {
  const candidates = [];
  if (process.env.JAVA_HOME) candidates.push(process.env.JAVA_HOME);
  const base = process.env.ANDROID_BUILD_DIR || path.join(process.env.USERPROFILE || '', 'android-build');
  const jdkRoot = path.join(base, 'jdk');
  if (fs.existsSync(jdkRoot)) {
    for (const entry of fs.readdirSync(jdkRoot)) {
      const dir = path.join(jdkRoot, entry);
      if (fs.existsSync(path.join(dir, 'bin', 'javac.exe')) || fs.existsSync(path.join(dir, 'bin', 'javac'))) candidates.push(dir);
    }
  }
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'bin', process.platform === 'win32' ? 'javac.exe' : 'javac'))) return dir;
  }
  fail('JDK 17 bulunamadı.');
}

function findSdk() {
  const base = process.env.ANDROID_BUILD_DIR || path.join(process.env.USERPROFILE || '', 'android-build');
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    path.join(base, 'sdk'),
    path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk'),
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'platforms', 'android-34', 'android.jar')) && fs.existsSync(path.join(dir, 'build-tools', '34.0.0'))) return dir;
  }
  fail('Android SDK bulunamadı.');
}

function run(command, args, options = {}) {
  const useShell = process.platform === 'win32' && /\.bat$/i.test(command);
  const result = spawnSync(command, args, { cwd: ROOT, encoding: 'utf8', windowsHide: true, shell: useShell, ...options });
  if (result.error) fail(`${command} çalıştırılamadı: ${result.error.message}`);
  if (result.status !== 0) {
    fail(`${command} başarısız (çıkış ${result.status}):\n${(result.stdout || '') + (result.stderr || '')}`);
  }
  return result;
}

function walk(dir, filter, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, filter, out);
    else if (filter(full)) out.push(full);
  }
  return out;
}

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDirRecursive(s, d);
    else fs.copyFileSync(s, d);
  }
}

function stageRuntimeAssets(stageDir) {
  // assets/components/* (JRE paketleri, lwjgl3 jar, caciocavallo jar'ları)
  const compSrc = path.join(POJAV_DECODED, 'assets', 'components');
  if (!fs.existsSync(compSrc)) fail('POJAV_DECODED/components bulunamadı: ' + compSrc);
  for (const entry of fs.readdirSync(compSrc)) {
    copyDirRecursive(path.join(compSrc, entry), path.join(stageDir, 'assets', 'components', entry));
  }
  // lib/<abi>/*.so -> APK lib/<abi>/ (native lib) + assets/lib/<abi>/ (okuma için)
  for (const abi of fs.readdirSync(path.join(POJAV_DECODED, 'lib'))) {
    const srcDir = path.join(POJAV_DECODED, 'lib', abi);
    if (!fs.statSync(srcDir).isDirectory()) continue;
    fs.mkdirSync(path.join(stageDir, 'lib', abi), { recursive: true });
    for (const entry of fs.readdirSync(srcDir)) {
      if (!entry.endsWith('.so')) continue;
      fs.copyFileSync(path.join(srcDir, entry), path.join(stageDir, 'lib', abi, entry));
      fs.mkdirSync(path.join(stageDir, 'assets', 'lib', abi), { recursive: true });
      fs.copyFileSync(path.join(srcDir, entry), path.join(stageDir, 'assets', 'lib', abi, entry));
    }
  }
  // assets/resolv.conf (JVM DNS yapılandırması; ext.net.resolvPath için)
  const resolvSrc = path.join(POJAV_DECODED, 'assets', 'resolv.conf');
  if (fs.existsSync(resolvSrc)) {
    fs.mkdirSync(path.join(stageDir, 'assets'), { recursive: true });
    fs.copyFileSync(resolvSrc, path.join(stageDir, 'assets', 'resolv.conf'));
  }
  // components altındaki jar'ları da assets/components altında zaten kopyalandı.
}

function main() {
  const jdk = findJdk();
  process.env.JAVA_HOME = jdk;
  process.env.PATH = path.join(jdk, 'bin') + path.delimiter + (process.env.PATH || '');
  const sdk = findSdk();
  const buildTools = path.join(sdk, 'build-tools', '34.0.0');
  const androidJar = path.join(sdk, 'platforms', 'android-34', 'android.jar');
  const bin = (name) => path.join(jdk, 'bin', process.platform === 'win32' ? name + '.exe' : name);
  const win = process.platform === 'win32';
  const tool = (name) => {
    const bat = name === 'd8' || name === 'apksigner';
    return path.join(buildTools, win ? name + (bat ? '.bat' : '.exe') : name);
  };
  const manifest = fs.readFileSync(path.join(MOBILE, 'AndroidManifest.xml'), 'utf8');
  const versionName = (/android:versionName="([^"]+)"/.exec(manifest) || [])[1];
  const versionCode = (/android:versionCode="([^"]+)"/.exec(manifest) || [])[1];
  if (!versionName || !versionCode) fail('AndroidManifest.xml içinde versionName/versionCode bulunamadı.');

  log(`JDK: ${jdk}`);
  log(`SDK: ${sdk}`);
  log(`Sürüm: ${versionName} (${versionCode})`);

  if (!fs.existsSync(KEYSTORE)) {
    log('İmza anahtarı oluşturuluyor: mobile-v4/keystore/ezlauncher-mobile.jks');
    fs.mkdirSync(path.dirname(KEYSTORE), { recursive: true });
    run(bin('keytool'), [
      '-genkeypair', '-keystore', KEYSTORE, '-alias', KS_ALIAS, '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000',
      '-storepass', KS_PASS, '-keypass', KS_PASS,
      '-dname', 'CN=EZ LAUNCHER Mobile, OU=Mobile, O=Krezvilo, L=Istanbul, C=TR',
    ]);
  }

  fs.rmSync(BUILD, { recursive: true, force: true });
  fs.mkdirSync(path.join(BUILD, 'classes'), { recursive: true });
  fs.mkdirSync(path.join(BUILD, 'dex'), { recursive: true });
  fs.mkdirSync(path.join(BUILD, 'gen'), { recursive: true });
  fs.mkdirSync(DIST, { recursive: true });

  log('aapt2 compile (kaynaklar)…');
  const resZip = path.join(BUILD, 'res.zip');
  run(tool('aapt2'), ['compile', '--dir', path.join(MOBILE, 'res'), '-o', resZip]);

  log('aapt2 link (manifest + kaynaklar)…');
  const baseApk = path.join(BUILD, 'base.apk');
  run(tool('aapt2'), [
    'link', '-o', baseApk, '-I', androidJar, '--manifest', path.join(MOBILE, 'AndroidManifest.xml'),
    '-R', resZip, '--java', path.join(BUILD, 'gen'),
    '--min-sdk-version', '23', '--target-sdk-version', '34',
    '--version-code', versionCode, '--version-name', versionName, '--auto-add-overlay',
  ]);

  log('javac (Java kaynakları)…');
  const javaFiles = [
    ...walk(path.join(MOBILE, 'src'), (f) => f.endsWith('.java')),
    ...walk(path.join(BUILD, 'gen'), (f) => f.endsWith('.java')),
  ];
  const cpEntries = [
    androidJar,
    path.join(MOBILE, 'libs', 'commons-compress-1.26.1.jar'),
    path.join(MOBILE, 'libs', 'xz-1.10.jar'),
  ].join(path.delimiter);
  run(bin('javac'), ['--release', '11', '-encoding', 'UTF-8', '-cp', cpEntries, '-d', path.join(BUILD, 'classes'), ...javaFiles]);

  log('d8 (DEX)…');
  const classFiles = walk(path.join(BUILD, 'classes'), (f) => f.endsWith('.class'));
  run(tool('d8'), ['--release', '--lib', androidJar, '--min-api', '23', '--output', path.join(BUILD, 'dex'), ...classFiles]);

  log('classes.dex APK\'ya ekleniyor…');
  run(bin('jar'), ['--update', '--file', baseApk, '-C', path.join(BUILD, 'dex'), 'classes.dex']);

  log('Runtime bileşenleri stage ediliyor…');
  const stageDir = path.join(BUILD, 'stage');
  fs.mkdirSync(stageDir, { recursive: true });
  stageRuntimeAssets(stageDir);

  log('Runtime dosyaları APK\'ya ekleniyor (jar uf)…');
  run(bin('jar'), ['--update', '--file', baseApk, '-C', stageDir, '.']);

  log('zipalign…');
  const aligned = path.join(BUILD, 'aligned.apk');
  run(tool('zipalign'), ['-f', '-p', '4', baseApk, aligned]);

  const outName = `EZLauncher-Mobile-${versionName}.apk`;
  const outPath = path.join(DIST, outName);
  log('apksigner (imzalama)…');
  run(tool('apksigner'), [
    'sign', '--ks', KEYSTORE, '--ks-key-alias', KS_ALIAS, '--ks-pass', 'pass:' + KS_PASS, '--key-pass', 'pass:' + KS_PASS,
    '--out', outPath, aligned,
  ]);
  run(tool('apksigner'), ['verify', '--print-certs', outPath]);

  const stat = fs.statSync(outPath);
  log(`Hazır: dist\\${outName} (${stat.size} bayt)`);
  const badging = run(tool('aapt2'), ['dump', 'badging', outPath]).stdout || '';
  const pkgLine = badging.split(/\r?\n/).find((line) => line.startsWith('package:')) || '';
  log(pkgLine.trim());
}

main();
