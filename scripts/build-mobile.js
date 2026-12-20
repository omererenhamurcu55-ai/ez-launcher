/**
 * EZ LAUNCHER Mobil — APK derleme betiği (Gradle gerektirmez).
 *
 * Gereksinimler:
 *   - JDK 17 (JAVA_HOME veya %USERPROFILE%\android-build\jdk\jdk-*)
 *   - Android SDK: platforms;android-34, build-tools;34.0.0
 *     (ANDROID_HOME veya %USERPROFILE%\android-build\sdk veya %LOCALAPPDATA%\Android\Sdk)
 *
 * Kullanım:
 *   node scripts/build-mobile.js
 *
 * Çıktı: dist\EZLauncher-Mobile-<sürüm>.apk (imzalı, zipalign'li)
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const MOBILE = path.join(ROOT, 'mobile');
const BUILD = path.join(MOBILE, 'build');
const DIST = path.join(ROOT, 'dist');
const KEYSTORE = path.join(MOBILE, 'keystore', 'ezlauncher-mobile.jks');
const KS_PASS = process.env.EZ_MOBILE_KS_PASS || 'ezlauncher-mobile';
const KS_ALIAS = process.env.EZ_MOBILE_KS_ALIAS || 'ezlauncher';

function fail(message) {
  console.error('[mobil] HATA: ' + message);
  process.exit(1);
}

function log(message) {
  console.log('[mobil] ' + message);
}

function findJdk() {
  const candidates = [];
  if (process.env.JAVA_HOME) candidates.push(process.env.JAVA_HOME);
  const base = process.env.ANDROID_BUILD_DIR || path.join(os.homedir(), 'android-build');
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
  fail('JDK 17 bulunamadı. JAVA_HOME ayarlayın veya JDK\'yı ' + jdkRoot + ' altına çıkarın.');
}

function findSdk() {
  const base = process.env.ANDROID_BUILD_DIR || path.join(os.homedir(), 'android-build');
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    path.join(base, 'sdk'),
    path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk'),
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'platforms', 'android-34', 'android.jar')) && fs.existsSync(path.join(dir, 'build-tools', '34.0.0'))) {
      return dir;
    }
  }
  fail('Android SDK (platforms;android-34 + build-tools;34.0.0) bulunamadı. ANDROID_HOME ayarlayın.');
}

function run(command, args, options = {}) {
  const useShell = process.platform === 'win32' && /\.bat$/i.test(command);
  const result = spawnSync(command, args, { cwd: ROOT, encoding: 'utf8', windowsHide: true, shell: useShell, ...options });
  if (result.error) fail(`${path.basename(command)} çalıştırılamadı: ${result.error.message}`);
  if (result.status !== 0) {
    fail(`${path.basename(command)} başarısız (çıkış ${result.status}):\n${(result.stdout || '') + (result.stderr || '')}`);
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
    log('İmza anahtarı oluşturuluyor: mobile/keystore/ezlauncher-mobile.jks');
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
  run(bin('javac'), ['--release', '11', '-encoding', 'UTF-8', '-cp', androidJar, '-d', path.join(BUILD, 'classes'), ...javaFiles]);

  log('d8 (DEX)…');
  const classFiles = walk(path.join(BUILD, 'classes'), (f) => f.endsWith('.class'));
  run(tool('d8'), ['--release', '--lib', androidJar, '--min-api', '23', '--output', path.join(BUILD, 'dex'), ...classFiles]);

  log('classes.dex APK\'ya ekleniyor…');
  run(bin('jar'), ['--update', '--file', baseApk, '-C', path.join(BUILD, 'dex'), 'classes.dex']);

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
