/**
 * EZ LAUNCHER - Minecraft motoru
 * - Minecraft sürümüne uygun Java çalışma ortamını seçer
 * - Microsoft hesabı ile online (MSA) veya çevrimdışı hesap desteği
 * - Minecraft'ı gerçekten indirir ve başlatır (MCLC)
 * - Oyun dilini otomatik Türkçe (tr_tr) yapar
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const https = require('https');
const { execFile } = require('child_process');
const AdmZip = require('adm-zip');

const { createHash } = require('crypto');
const { httpGetJson } = require('./extras');

async function requiredJavaMajor({ gameDir, version, customVersionId, onLog }) {
  const majorOf = meta => {
    const n = meta?.javaVersion?.majorVersion;
    return Number.isInteger(n) && n >= 8 && n <= 99 ? n : null;
  };
  // Fabric's loader profile inherits the Java requirement from the vanilla JSON.
  for (const dir of new Set([customVersionId, version].filter(Boolean))) {
    const file = path.join(gameDir, 'versions', dir, `${version}.json`);
    if (!fs.existsSync(file)) continue;
    try {
      const major = majorOf(JSON.parse(fs.readFileSync(file, 'utf8')));
      if (major) return major;
    } catch (err) {
      onLog?.(`[Java] ${file}: ${err.message}`);
    }
  }
  try {
    const manifest = await httpGetJson('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json', {timeout: 8000});
    const entry = manifest.versions.find(item => item.id === version);
    if (entry) {
      const major = majorOf(await httpGetJson(entry.url, {timeout: 8000}));
      if (major) return major;
    }
  } catch (err) {
    onLog?.(`[Java] Mojang sürüm bilgisi alınamadı: ${err.message}`);
  }
  const [,series,minor,patch] = /^(\d+)\.(\d+)(?:\.(\d+))?/.exec(version) || [];
  if (Number(series) >= 26) return 25;
  if (series === '1') {
    if (Number(minor) >= 21 || (minor === '20' && Number(patch) >= 5)) return 21;
    if (Number(minor) === 17) return 16;
    if (Number(minor) < 17) return 8;
  }
  return 17;
}

const PHASE_LABELS = {
  assets: 'Varlıklar (ses/dil) indiriliyor',
  'assets-copy': 'Varlıklar kopyalanıyor',
  classes: 'Kütüphaneler indiriliyor',
  'classes-custom': 'Özel kütüphaneler indiriliyor',
  natives: 'Yerel kütüphaneler hazırlanıyor',
  'version-jar': 'Minecraft jar indiriliyor',
  'asset-json': 'Varlık listesi indiriliyor',
  log4j: 'Güvenlik yapılandırması indiriliyor',
  'client-package': 'İstemci paketi indiriliyor',
};

function parseJavaMajor(version) {
  if (!version) return 0;
  const parts = String(version).split('.');
  const first = parseInt(parts[0], 10);
  if (first === 1 && parts.length > 1) return parseInt(parts[1], 10) || 0;
  return first || 0;
}

/**
 * Java çalıştırılabilir dosyasını -version ile kontrol eder.
 */
function checkJava(javaExe) {
  return new Promise((resolve) => {
    if (!javaExe || !fs.existsSync(javaExe)) {
      return resolve({ ok: false, error: 'Java bulunamadı' });
    }

    // javaw.exe GUI alt sistemlidir; sürüm sorgusu için yanındaki java.exe'yi kullan
    let probe = javaExe;
    if (path.basename(javaExe).toLowerCase() === 'javaw.exe') {
      const sibling = path.join(path.dirname(javaExe), 'java.exe');
      if (fs.existsSync(sibling)) probe = sibling;
    }

    execFile(
      probe,
      ['-version'],
      { windowsHide: true, timeout: 10000 },
      (err, stdout, stderr) => {
        const out = `${stderr || ''}\n${stdout || ''}`;
        const match = out.match(/version "([^"]+)"/i);
        if (!match) {
          return resolve({
            ok: false,
            error: err ? err.message : 'Java sürümü okunamadı',
          });
        }
        const version = match[1];
        const major = parseJavaMajor(version);
        resolve({ ok: true, version, major, exe: javaExe });
      }
    );
  });
}

function listDirs(parent) {
  try {
    return fs
      .readdirSync(parent, { withFileTypes: true })
      .filter((d) => d.isDirectory() || d.isSymbolicLink())
      .map((d) => path.join(parent, d.name));
  } catch {
    return [];
  }
}

/**
 * Bir klasörün içinde (derinlemesine) bin/javaw.exe veya bin/java.exe arar.
 */
function findJavaExe(dir, maxDepth = 5) {
  try {
    if (!fs.existsSync(dir)) return null;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name.toLowerCase() === 'bin') {
          const javaw = path.join(full, 'javaw.exe');
          if (fs.existsSync(javaw)) return javaw;
          const java = path.join(full, 'java.exe');
          if (fs.existsSync(java)) return java;
        } else if (maxDepth > 0) {
          const nested = findJavaExe(full, maxDepth - 1);
          if (nested) return nested;
        }
      }
    }
  } catch {
    // yoksay
  }
  return null;
}

function getSystemJavaCandidates() {
  const candidates = [];
  if (process.env.JAVA_HOME) {
    candidates.push(path.join(process.env.JAVA_HOME, 'bin', 'javaw.exe'));
    candidates.push(path.join(process.env.JAVA_HOME, 'bin', 'java.exe'));
  }

  const roots = [
    'C:\\Program Files\\Java',
    'C:\\Program Files (x86)\\Java',
    'C:\\Program Files\\Eclipse Adoptium',
    'C:\\Program Files\\AdoptOpenJDK',
    'C:\\Program Files\\Microsoft',
    'C:\\Program Files\\Zulu',
    'C:\\Program Files\\BellSoft',
    'C:\\Program Files\\Amazon Corretto',
  ];
  for (const root of roots) {
    for (const dir of listDirs(root)) {
      candidates.push(path.join(dir, 'bin', 'javaw.exe'));
    }
  }
  return candidates;
}

function findWhereJava() {
  return new Promise((resolve) => {
    const cmd = process.platform === 'win32' ? 'where.exe' : 'which';
    execFile(cmd, ['java'], { windowsHide: true, timeout: 5000 }, (err, stdout) => {
      if (err || !stdout) return resolve([]);
      const lines = stdout
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((p) => p.replace(/java\.exe$/i, 'javaw.exe'));
      resolve(lines);
    });
  });
}

function downloadFile(url, dest, onProgress, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 10) return reject(new Error('Çok fazla yönlendirme'));

    const req = https.get(
      url,
      { headers: { 'User-Agent': 'EZLauncher/2.9.1' } },
      (res) => {
        const status = res.statusCode || 0;
        if ([301, 302, 303, 307, 308].includes(status)) {
          const location = res.headers.location;
          res.resume();
          if (!location) return reject(new Error('Yönlendirme adresi eksik'));
          const next = new URL(location, url).toString();
          return downloadFile(next, dest, onProgress, redirects + 1)
            .then(resolve)
            .catch(reject);
        }

        if (status !== 200) {
          res.resume();
          return reject(new Error(`İndirme başarısız (HTTP ${status})`));
        }

        const total = parseInt(res.headers['content-length'] || '0', 10);
        let received = 0;
        let lastReport = 0;
        const file = fs.createWriteStream(dest);
        let failed = false;

        const fail = (err) => {
          if (failed) return;
          failed = true;
          file.destroy();
          fs.rm(dest, { force: true }, () => reject(err));
        };

        res.on('data', (chunk) => {
          received += chunk.length;
          const now = Date.now();
          if (now - lastReport > 150) {
            lastReport = now;
            const pct = total > 0 ? Math.min(99, Math.round((received / total) * 100)) : null;
            onProgress?.(pct, received, total);
          }
        });
        res.on('error', fail);
        res.pipe(file);
        file.on('error', fail);
        file.on('finish', () => {
          if (failed) return;
          file.close(() => {
            if (failed) return;
            onProgress?.(100, received, total);
            resolve(dest);
          });
        });
      }
    );

    req.on('error', (err) => {
      fs.rm(dest, { force: true }, () => reject(err));
    });
    req.setTimeout(120000, () => {
      req.destroy(new Error('İndirme zaman aşımı'));
    });
  });
}

/**
 * Her Java sürümünü ayrı bir dizinde tutar.
 * @returns {Promise<string>} javaw.exe / java.exe tam yolu
 */
async function ensureJava({ major, runtimeDir, customJavaPath, onProgress, onLog }) {
  const log = (msg) => onLog?.(`[Java] ${msg}`);
  const extractDir = path.join(runtimeDir, `jre${major}`);
  log(`Gerekli sürüm: Java ${major}`);

  // 1) Kullanıcının seçtiği Java
  if (customJavaPath && fs.existsSync(customJavaPath)) {
    log(`Özel Java kontrol ediliyor: ${customJavaPath}`);
    const custom = await checkJava(customJavaPath);
    if (custom.ok && custom.major >= major) {
      log(`Java ${custom.version} kullanılacak.`);
      return custom.exe;
    }
    log(
      `Seçili Java (${custom.version || custom.error || 'bilinmiyor'}) uygun değil. Java ${major} aranıyor.`
    );
  }

  // 2) Yalnızca istenen sürümün önbelleğine bak.
  const exe = findJavaExe(extractDir);
  if (exe) {
    const cached = await checkJava(exe);
    if (cached.ok && cached.major === major) {
      log(`Önbellekteki Java ${cached.version} kullanılacak: ${exe}`);
      return cached.exe;
    }
  }

  // 3) Sistemde kurulu eşleşen Java
  const systemCandidates = getSystemJavaCandidates();
  const whereCandidates = await findWhereJava();
  for (const candidate of [...systemCandidates, ...whereCandidates]) {
    if (!candidate || !fs.existsSync(candidate)) continue;
    const checked = await checkJava(candidate);
    if (checked.ok && checked.major === major) {
      log(`Sistemdeki Java ${checked.version} kullanılacak: ${checked.exe}`);
      return checked.exe;
    }
  }

  // 4) Temurin arşivini açmadan önce SHA-256 doğrula.
  log(`Adoptium Temurin JRE ${major} indiriliyor...`);
  fs.mkdirSync(runtimeDir, { recursive: true });
  const zipPath = path.join(runtimeDir, `jre${major}.zip`);

  onProgress?.({
    stage: 'java',
    message: `Java ${major} hazırlanıyor...`,
    percent: 0,
  });

  const releases = await httpGetJson(`https://api.adoptium.net/v3/assets/latest/${major}/hotspot?architecture=x64&image_type=jre&os=windows&vendor=eclipse`);
  const archive = releases[0]?.binary?.package;
  if (!archive?.link || !archive.checksum) throw new Error(`Java ${major} için Windows paketi bulunamadı.`);
  await downloadFile(archive.link, zipPath, (pct) => {
    onProgress?.({
      stage: 'java',
      message: `Java ${major} indiriliyor (tek seferlik)...`,
      percent: pct,
    });
  });

  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(zipPath)) hash.update(chunk);
  if (hash.digest('hex') !== archive.checksum) {
    fs.rmSync(zipPath, { force:true });
    throw new Error(`Java ${major} arşivinin SHA-256 doğrulaması başarısız.`);
  }
  onProgress?.({
    stage: 'java',
    message: `Java ${major} çıkarılıyor...`,
    percent: null,
  });
  log(`Java ${major} arşivi doğrulandı, çıkarılıyor...`);

  fs.rmSync(extractDir, { recursive: true, force: true });
  fs.mkdirSync(extractDir, { recursive: true });
  const zip = new AdmZip(zipPath);
  zip.extractAllTo(extractDir, true);
  fs.rmSync(zipPath, { force: true });

  const downloadedExe = findJavaExe(extractDir);
  if (!downloadedExe) {
    throw new Error(`Java ${major} indirildi ama çalıştırılabilir dosya bulunamadı.`);
  }
  const checked = await checkJava(downloadedExe);
  if (!checked.ok || checked.major !== major) {
    throw new Error(
      `Java ${major} kurulumu doğrulanamadı (${checked.version || checked.error || 'bilinmiyor'}).`
    );
  }
  log(`Java ${checked.version} hazır: ${checked.exe}`);
  return checked.exe;
}

// ---------- Microsoft hesabı (msmc) ----------
const AUTH_ERROR_MESSAGES = {
  'error.gui.closed': 'Giriş penceresi kapatıldı.',
  'error.auth.microsoft':
    'Microsoft hesabına giriş yapılamadı. E-posta/şifre veya oturum bilgisini kontrol edip tekrar dene.',
  'error.auth.xboxLive': 'Xbox Live oturumu açılamadı. İnternet bağlantını kontrol et.',
  'error.auth.xsts': 'Xbox güvenlik doğrulaması başarısız oldu.',
  'error.auth.xsts.userNotFound':
    'Bu Microsoft hesabına bağlı bir Xbox profili yok. account.xbox.com üzerinden profil oluşturup tekrar dene.',
  'error.auth.xsts.bannedCountry':
    'Bu Microsoft hesabı Xbox Live’ın kullanılamadığı bir ülke/bölgede.',
  'error.auth.xsts.child':
    'Bu hesap 18 yaş altı görünüyor. Bir yetişkinin aile hesabına eklemesi gerekiyor.',
  'error.auth.xsts.child.SK': 'Güney Kore yasaları nedeniyle Xbox ebeveyn izni gerekiyor.',
  'error.auth.minecraft': 'Minecraft oturumu açılamadı.',
  'error.auth.minecraft.login': 'Xbox hesabı Minecraft ile doğrulanamadı.',
  'error.auth.minecraft.profile':
    'Bu Microsoft hesabında Minecraft: Java Edition bulunamadı veya profil alınamadı.',
  'error.auth.minecraft.entitlements': 'Minecraft sahiplik bilgisi alınamadı.',
  'error.state.invalid.gui': 'Giriş penceresi başlatılamadı.',
  'error.state.invalid.electron': 'Giriş penceresi başlatılamadı (Electron bağlantı hatası).',
};

const AUTH_LOAD_MESSAGES = {
  'load.auth.microsoft': 'Microsoft hesabına giriş yapılıyor...',
  'load.auth.xboxLive.1': 'Xbox Live oturumu açılıyor...',
  'load.auth.xboxLive.2': 'Xbox Live doğrulanıyor...',
  'load.auth.xsts': 'Xbox güvenlik anahtarı alınıyor...',
  'load.auth.minecraft.login': 'Minecraft oturumu açılıyor...',
  'load.auth.minecraft.profile': 'Minecraft profili alınıyor...',
  'load.auth.minecraft.gamepass': 'Game Pass sahipliği kontrol ediliyor...',
};

function authLoadMessage(code) {
  return AUTH_LOAD_MESSAGES[code] || 'Microsoft hesabı doğrulanıyor...';
}

/**
 * msmc'nin fırlattığı hata nesnelerini okunabilir Türkçe mesaja çevirir.
 */
function describeMicrosoftError(err) {
  if (err instanceof Error && err.message) return err.message;
  const code =
    typeof err === 'string' ? err : err && (err.ts || err.name || err.code) ? err.ts || err.name || err.code : '';
  const status =
    err && err.response && err.response.status ? ` (HTTP ${err.response.status})` : '';
  if (code && AUTH_ERROR_MESSAGES[code]) return `${AUTH_ERROR_MESSAGES[code]}${status}`;
  if (err && err.message) return `${err.message}${status}`;
  if (code) return `Microsoft giriş hatası (${code})${status}`;
  return 'Microsoft hesabına giriş yapılamadı.';
}

function createAuthManager(onLoad) {
  const { Auth } = require('msmc');
  const manager = new Auth('select_account');
  manager.on('load', (code) => {
    onLoad?.(code, authLoadMessage(code));
  });
  return manager;
}

const AUTH_POPUP_HOSTS = [
  'login.live.com',
  'login.microsoftonline.com',
  'login.microsoft.com',
  'account.live.com',
  'account.microsoft.com',
  'signup.live.com',
  'www.microsoft.com',
];

function isMicrosoftAuthUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      AUTH_POPUP_HOSTS.includes(host) ||
      host.endsWith('.live.com') ||
      host.endsWith('.microsoft.com') ||
      host.endsWith('.microsoftonline.com') ||
      host.endsWith('.msauth.net') ||
      host.endsWith('.msftauth.net')
    );
  } catch {
    return false;
  }
}

/**
 * Elektron giriş penceresini açar ve Microsoft hesabıyla giriş yapar.
 * msmc'nin Auth.createLink/login API'si kullanılır; pencere ve yönlendirmeler
 * burada kontrol edildiği için kapatma/iptal durumları düzgün sonlanır.
 * @returns {Promise<{name:string, uuid:string, refreshToken:string}>}
 */
async function loginMicrosoft({ parentWindow, onLoad, onLog } = {}) {
  const { BrowserWindow, shell } = require('electron');
  const manager = createAuthManager((code, message) => {
    onLog?.(`[Microsoft] ${message}`);
    onLoad?.(code, message);
  });

  const redirectUrl = manager.token.redirect;
  const loginUrl = manager.createLink();

  const props = {
    width: 520,
    height: 680,
    resizable: true,
    show: true,
    title: 'Microsoft Hesabı ile Giriş — EZ LAUNCHER',
    autoHideMenuBar: true,
    backgroundColor: '#0a1628',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      partition: 'persist:ms-login',
    },
  };
  if (parentWindow && !parentWindow.isDestroyed()) {
    props.parent = parentWindow;
    props.modal = true;
  }

  const loginWin = new BrowserWindow(props);
  loginWin.setMenu(null);
  onLog?.('[Microsoft] Giriş penceresi açılıyor...');

  return new Promise((resolve, reject) => {
    let settled = false;

    const closeWindow = () => {
      try {
        if (!loginWin.isDestroyed()) loginWin.destroy();
      } catch {
        // yoksay
      }
    };

    const fail = (err) => {
      if (settled) return;
      settled = true;
      closeWindow();
      reject(err instanceof Error ? err : new Error(describeMicrosoftError(err)));
    };

    const succeed = (result) => {
      if (settled) return;
      settled = true;
      closeWindow();
      resolve(result);
    };

    const handleUrl = (url) => {
      if (settled) return false;
      if (!url) return false;

      if (url.startsWith(redirectUrl)) {
        let parsed;
        try {
          parsed = new URL(url);
        } catch {
          return false;
        }
        const error = parsed.searchParams.get('error');
        if (error) {
          const description = parsed.searchParams.get('error_description');
          fail(
            new Error(
              error === 'access_denied'
                ? 'Microsoft girişi iptal edildi.'
                : `Microsoft girişi reddedildi: ${description || error}`
            )
          );
          return true;
        }
        const code = parsed.searchParams.get('code');
        if (!code) return false;

        // Kodu bir kez işle
        settled = true;
        closeWindow();
        onLog?.('[Microsoft] Giriş kodu alındı, oturum açılıyor...');

        (async () => {
          let xbox;
          try {
            xbox = await manager.login(code);
          } catch (err) {
            reject(new Error(describeMicrosoftError(err)));
            return;
          }
          onLog?.('[Microsoft] Xbox Live oturumu açıldı, Minecraft profili alınıyor...');
          let token;
          try {
            token = await xbox.getMinecraft();
          } catch (err) {
            reject(new Error(describeMicrosoftError(err)));
            return;
          }
          const refreshToken = typeof xbox.save === 'function' ? xbox.save() : null;
          if (!refreshToken) {
            reject(new Error('Microsoft yenileme anahtarı alınamadı.'));
            return;
          }
          resolve({
            name: token.profile.name,
            uuid: token.profile.id,
            refreshToken,
          });
        })();
        return true;
      }
      return false;
    };

    const handleOpen = (url) => {
      if (handleUrl(url)) return;
      if (isMicrosoftAuthUrl(url)) {
        // Microsoft'un kendi açtığı yardımcı pencereleri aynı pencerede aç
        loginWin.loadURL(url).catch(() => {});
      } else {
        try {
          shell.openExternal(url);
        } catch {
          // yoksay
        }
      }
    };

    const wc = loginWin.webContents;
    wc.on('will-redirect', (event, url) => {
      if (handleUrl(url)) event.preventDefault();
    });
    wc.on('will-navigate', (event, url) => {
      if (handleUrl(url)) event.preventDefault();
    });
    wc.on('did-finish-load', () => {
      handleUrl(wc.getURL());
    });
    wc.on('did-fail-load', (_event, code, desc, _url, isMainFrame) => {
      if (isMainFrame && code !== -3) {
        onLog?.(`[Microsoft] Giriş sayfası yüklenemedi (${code}): ${desc}`);
      }
    });
    wc.setWindowOpenHandler(({ url }) => {
      handleOpen(url);
      return { action: 'deny' };
    });

    loginWin.on('closed', () => {
      if (!settled) {
        settled = true;
        reject(new Error('Giriş penceresi kapatıldı.'));
      }
    });

    loginWin.loadURL(loginUrl).catch((err) => {
      onLog?.(`[Microsoft] Giriş sayfası açılamadı: ${err.message}`);
    });
  });
}

/**
 * Kayıtlı Microsoft yenileme anahtarıyla yeni Minecraft oturumu açar.
 * @returns {Promise<{authorization:object, refreshToken:string, name:string, uuid:string}>}
 */
async function getMicrosoftAuthorization({ refreshToken, onLoad, onLog } = {}) {
  if (!refreshToken) {
    throw new Error('Microsoft hesabıyla giriş yapılmamış. Önce Microsoft ile Giriş Yap’a bas.');
  }

  const manager = createAuthManager((code, message) => {
    onLog?.(`[Microsoft] ${message}`);
    onLoad?.(code, message);
  });

  let xbox;
  try {
    xbox = await manager.refresh(refreshToken);
  } catch (err) {
    throw new Error(describeMicrosoftError(err));
  }

  let token;
  try {
    token = await xbox.getMinecraft();
  } catch (err) {
    throw new Error(describeMicrosoftError(err));
  }

  const nextRefresh = typeof xbox.save === 'function' ? xbox.save() : refreshToken;
  const authorization = token.mclc();

  return {
    authorization,
    refreshToken: nextRefresh,
    name: token.profile.name,
    uuid: token.profile.id,
  };
}

// ---------- Dil (Türkçe) ----------
/**
 * Minecraft'ın options.txt dosyasında dili tr_tr yapar.
 */
function applyTurkishLanguage(gameDir, onLog) {
  try {
    if (!gameDir) throw new Error('Oyun dizini boş');
    fs.mkdirSync(gameDir, { recursive: true });
    const optionsPath = path.join(gameDir, 'options.txt');
    let lines = [];
    if (fs.existsSync(optionsPath)) {
      const content = fs.readFileSync(optionsPath, 'utf8');
      lines = content ? content.split(/\r?\n/) : [];
    }
    while (lines.length && lines[lines.length - 1] === '') lines.pop();

    let replaced = false;
    const output = [];
    for (const line of lines) {
      if (/^lang:/.test(line)) {
        if (!replaced) {
          output.push('lang:tr_tr');
          replaced = true;
        }
      } else {
        output.push(line);
      }
    }
    if (!replaced) output.push('lang:tr_tr');

    fs.writeFileSync(optionsPath, output.join('\n') + '\n', 'utf8');
    onLog?.(`[Dil] Minecraft dili Türkçe (tr_tr) olarak ayarlandı: ${optionsPath}`);
    return { ok: true, optionsPath };
  } catch (err) {
    onLog?.(`[Dil] Uyarı: Dil ayarı yazılamadı: ${err.message}`);
    return { ok: false, error: err.message };
  }
}

// ---------- Çevrimdışı hesap ----------
async function createOfflineAuth(username) {
  const { Authenticator } = require('minecraft-launcher-core');
  const auth = await Authenticator.getAuth(username);
  auth.meta = { type: 'msa', demo: false };
  return auth;
}

/**
 * Gerçek Minecraft istemcisini indirir ve çalıştırır (MCLC).
 */
async function launchMinecraft({
  username,
  authorization,
  accountLabel,
  version,
  ram,
  gameDir,
  javaPath,
  modLoader = 'vanilla',
  customVersionId = null,
  forgeInstaller = null,
  quickPlay = null,
  customArgs = null,
  onProgress,
  onLog,
  onStarted,
  onExit,
}) {
  const { Client } = require('minecraft-launcher-core');
  const client = new Client();

  let authLabel = accountLabel || 'Çevrimdışı';
  if (!authorization) {
    // Geriye dönük uyumluluk: kullanıcı adı verilmişse çevrimdışı hesap oluştur
    authorization = await createOfflineAuth(username);
    authLabel = 'Çevrimdışı';
  }

  const log = (msg) => {
    if (!msg) return;
    const text = String(msg).trimEnd();
    if (!text) return;
    onLog?.(text);
  };

  const errorLines = [];
  let started = false;

  client.on('debug', (msg) => {
    const text = String(msg || '');
    if (/failed|couldn't|error|exception/i.test(text)) {
      errorLines.push(text);
      if (errorLines.length > 30) errorLines.shift();
    }
    log(`[MCLC] ${text}`);
  });

  client.on('progress', (data) => {
    if (!data) return;
    const { type, task, total } = data;
    const label = PHASE_LABELS[type] || 'Dosyalar hazırlanıyor';
    const percent = total > 0 ? Math.min(100, Math.round((task / total) * 100)) : null;
    onProgress?.({
      stage: 'download',
      phase: type,
      message: total > 0 ? `${label} (${task}/${total})` : label,
      percent,
    });
  });

  let lastStatusAt = 0;
  client.on('download-status', (data) => {
    if (!data) return;
    // Sadece tek seferlik büyük dosyalar için ayrıntı göster; assets/classes progress() üzerinden gelir.
    if (!['version-jar', 'asset-json', 'log4j', 'client-package'].includes(data.type)) return;
    const now = Date.now();
    if (now - lastStatusAt < 150) return;
    lastStatusAt = now;
    const label = PHASE_LABELS[data.type] || 'Dosya indiriliyor';
    onProgress?.({
      stage: 'download',
      phase: data.type,
      message: label,
      percent: data.total > 0 ? Math.min(99, Math.round((data.current / data.total) * 100)) : null,
    });
  });

  client.on('data', (data) => {
    // Oyun çalışırken gelen çıktılar
    const lines = String(data || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    for (const line of lines) log(`[Oyun] ${line}`);
  });

  client.on('close', (code) => {
    if (!started) return;
    started = false;
    onExit?.(typeof code === 'number' ? code : 0);
  });

  onProgress?.({
    stage: 'prepare',
    message: `Minecraft ${version} hazırlanıyor...`,
    percent: null,
  });

  log(`Hesap hazır: ${authorization.name} — ${authLabel}`);
  if (modLoader && modLoader !== 'vanilla') {
    log(`Mod yükleyicisi: ${modLoader}`);
  }

  const versionConfig = {
    number: version,
    type: 'release',
  };
  if (customVersionId) versionConfig.custom = customVersionId;

  const opts = {
    authorization,
    root: gameDir,
    version: versionConfig,
    memory: {
      max: `${ram}M`,
      min: `${Math.min(512, ram)}M`,
    },
    javaPath,
    ...(Array.isArray(customArgs) && customArgs.length ? { customArgs } : {}),
    ...(forgeInstaller ? { forge: forgeInstaller } : {}),
    ...(quickPlay ? { quickPlay } : {}),
    timeout: 120000,
    window: { width: 925, height: 520 },
    overrides: {
      detached: true,
      maxSockets: 8,
      ...(customVersionId
        ? { versionJson: path.join(gameDir, 'versions', customVersionId, `${version}.json`) }
        : {}),
    },
  };

  let child = null;
  try {
    child = await client.launch(opts);
  } catch (err) {
    const detail = errorLines.length ? `\n\n${errorLines.slice(-5).join('\n')}` : '';
    throw new Error(`Minecraft başlatılamadı: ${err.message}${detail}`);
  }

  if (!child) {
    const detail = errorLines.length ? `\n\n${errorLines.slice(-8).join('\n')}` : '';
    throw new Error(
      `Minecraft başlatılamadı. Gerekli dosyalar indirilemedi veya Java çalıştırılamadı.${detail}`
    );
  }

  started = true;
  onProgress?.({
    stage: 'running',
    message: 'Minecraft çalışıyor — iyi oyunlar!',
    percent: 100,
  });
  onStarted?.(child);
  return child;
}

module.exports = {
  ensureJava,
  requiredJavaMajor,
  launchMinecraft,
  createOfflineAuth,
  loginMicrosoft,
  getMicrosoftAuthorization,
  applyTurkishLanguage,
  describeMicrosoftError,
  checkJava,
  parseJavaMajor,
  downloadFile,
  findJavaExe,
};
