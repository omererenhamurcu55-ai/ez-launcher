/**
 * EZ LAUNCHER - yardımcı araçlar (ana süreç)
 * Dosya doğrulama/onarım, dünya yöneticisi, otomatik yedek, kaynak/shader
 * paketleri, mod paketi dışa aktarma, Java çalışma zamanları, skin kütüphanesi
 * ve bildirimler.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const AdmZip = require('adm-zip');
const extras = require('./extras');

// ---------- Genel yardımcılar ----------
function safeChild(base, name) {
  const clean = path.basename(String(name || ''));
  if (!clean || clean !== String(name) || clean === '.' || clean === '..') throw new Error('Geçersiz dosya adı.');
  const target = path.resolve(base, clean);
  if (target !== path.resolve(base) && !target.startsWith(path.resolve(base) + path.sep)) {
    throw new Error('Güvenlik: hedef klasör dışında.');
  }
  return target;
}

function dirSize(dir) {
  let total = 0;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    try {
      if (entry.isDirectory()) total += dirSize(full);
      else if (entry.isFile()) total += fs.statSync(full).size;
    } catch { /* Dosya silinmiş olabilir. */ }
  }
  return total;
}

function stamp() {
  return new Date().toISOString().slice(0, 16).replace('T', '-').replace(':', '');
}

function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

async function downloadWithRetry(url, dest, onProgress) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await extras.downloadFile(url, dest, onProgress);
      return;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('İndirme başarısız.');
}

async function mapLimit(items, limit, worker) {
  let index = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const item = items[index++];
      await worker(item);
    }
  });
  await Promise.all(runners);
}

// ---------- 1) Dosya doğrulama & onarım ----------
async function fetchVersionJson(root, id, manifestCache) {
  const file = path.join(root, 'versions', id, `${id}.json`);
  if (fs.existsSync(file)) return { id, json: JSON.parse(fs.readFileSync(file, 'utf8')), downloaded: false };
  const manifest = await extras.fetchVersionManifest(manifestCache);
  const entry = manifest.find((v) => v.id === id);
  if (!entry || !entry.url) throw new Error(`Sürüm ${id} bulunamadı.`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await downloadWithRetry(entry.url, file);
  return { id, json: JSON.parse(fs.readFileSync(file, 'utf8')), downloaded: true };
}

async function resolveVersionChain(root, id, manifestCache, seen = new Set()) {
  if (seen.has(id)) throw new Error(`Sürüm zincirinde döngü: ${id}`);
  seen.add(id);
  const { json } = await fetchVersionJson(root, id, manifestCache);
  if (!json.inheritsFrom) return json;
  const parent = await resolveVersionChain(root, String(json.inheritsFrom), manifestCache, seen);
  return {
    ...parent,
    ...json,
    id,
    downloads: { ...(parent.downloads || {}), ...(json.downloads || {}) },
    libraries: [...(parent.libraries || []), ...(json.libraries || [])],
    assetIndex: json.assetIndex || parent.assetIndex,
    assets: json.assets || parent.assets,
  };
}

// ---------- 1) Dosya doğrulama & onarım ----------
async function verifyVersion({ gameDir, version, customVersionId, manifestCache, onProgress } = {}) {
  if (!gameDir || !version) throw new Error('Oyun dizini ve sürüm gerekli.');
  const root = path.resolve(gameDir);
  const progress = (message, percent = null) => onProgress?.({ message, percent });
  const missing = [];
  const failed = [];
  let changed = false;

  progress('Sürüm tanımı okunuyor...');
  const installedId = customVersionId || version;
  let detail;
  try {
    detail = await resolveVersionChain(root, installedId, manifestCache);
  } catch (err) {
    if (installedId === version) throw err;
    detail = await resolveVersionChain(root, version, manifestCache);
  }

  // 1) İstemci jar (özel profil, temel sürüm jar'ını miras alır)
  const jarIds = [...new Set([installedId, version, detail.id, detail.inheritsFrom].filter(Boolean))];
  const jarExists = jarIds.some((id) => fs.existsSync(path.join(root, 'versions', id, `${id}.jar`)));
  if (!jarExists && detail.downloads?.client?.url) {
    const target = path.join(root, 'versions', version, `${version}.jar`);
    missing.push(`${version}.jar`);
    progress('İstemci jar indiriliyor...');
    await downloadWithRetry(detail.downloads.client.url, target);
    changed = true;
  }

  // 2) Kütüphaneler
  const seenPaths = new Set();
  const libraries = [];
  for (const lib of detail.libraries || []) {
    const downloads = lib.downloads || {};
    const candidates = [downloads.artifact, ...Object.values(downloads.classifiers || {})];
    for (const artifact of candidates) {
      if (!artifact?.path || !artifact.url || seenPaths.has(artifact.path)) continue;
      seenPaths.add(artifact.path);
      libraries.push(artifact);
    }
  }
  let done = 0;
  for (const artifact of libraries) {
    const target = path.join(root, 'libraries', ...artifact.path.split('/'));
    if (!fs.existsSync(target)) {
      missing.push(artifact.path);
      try {
        await downloadWithRetry(artifact.url, target);
        changed = true;
      } catch (err) {
        failed.push(`${artifact.path}: ${err.message}`);
      }
    }
    done++;
    if (done % 8 === 0 || done === libraries.length) {
      progress(`Kütüphaneler kontrol ediliyor (${done}/${libraries.length})`, Math.round((done / Math.max(1, libraries.length)) * 60));
    }
  }

  // 3) Asset indeksi ve dosyaları
  const assetIndex = detail.assetIndex;
  if (assetIndex?.id && assetIndex.url) {
    const indexPath = path.join(root, 'assets', 'indexes', `${assetIndex.id}.json`);
    if (!fs.existsSync(indexPath)) {
      missing.push(`assets/indexes/${assetIndex.id}.json`);
      progress('Asset indeksi indiriliyor...');
      await downloadWithRetry(assetIndex.url, indexPath);
      changed = true;
    }
    try {
      const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
      const objects = Object.values(index.objects || {});
      const toFetch = objects.filter((object) => {
        const target = path.join(root, 'assets', 'objects', object.hash.slice(0, 2), object.hash);
        return !fs.existsSync(target);
      });
      if (toFetch.length) missing.push(...toFetch.map((o) => `assets/objects/${o.hash.slice(0, 2)}/${o.hash}`));
      let checked = 0;
      await mapLimit(toFetch, 6, async (object) => {
        const target = path.join(root, 'assets', 'objects', object.hash.slice(0, 2), object.hash);
        try {
          await downloadWithRetry(`https://resources.download.minecraft.net/${object.hash.slice(0, 2)}/${object.hash}`, target);
          changed = true;
        } catch (err) {
          failed.push(`asset ${object.hash.slice(0, 8)}: ${err.message}`);
        }
        checked++;
        if (checked % 25 === 0 || checked === toFetch.length) {
          progress(`Assetler onarılıyor (${checked}/${toFetch.length})`, 60 + Math.round((checked / Math.max(1, toFetch.length)) * 40));
        }
      });
      progress(`Assetler kontrol edildi (${objects.length} dosya).`, 100);
    } catch (err) {
      failed.push(`asset indeksi: ${err.message}`);
    }
  }

  return {
    ok: failed.length === 0,
    version: installedId,
    checked: libraries.length + 1,
    missing: missing.length,
    repaired: changed ? missing.length : 0,
    failed: failed.slice(0, 20),
  };
}
// ---------- 2) Dünya yöneticisi ----------
function worldsDir(gameDir) {
  return path.join(gameDir || '', 'saves');
}

function readWorldName(folder) {
  try {
    return fs.readFileSync(path.join(folder, 'levelname.txt'), 'utf8').trim() || path.basename(folder);
  } catch {
    return path.basename(folder);
  }
}

function listWorlds(gameDir) {
  const dir = worldsDir(gameDir);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const full = path.join(dir, entry.name);
      const stat = fs.statSync(full);
      let leveldat = null;
      try { leveldat = fs.statSync(path.join(full, 'level.dat')).mtime.toISOString(); } catch { /* yok */ }
      return {
        folder: entry.name,
        name: readWorldName(full),
        size: dirSize(full),
        modifiedAt: leveldat || stat.mtime.toISOString(),
        hasIcon: fs.existsSync(path.join(full, 'icon.png')),
      };
    })
    .sort((a, b) => String(b.modifiedAt).localeCompare(String(a.modifiedAt)));
}

function backupWorld({ gameDir, folder, destDir } = {}) {
  const base = worldsDir(gameDir);
  const source = safeChild(base, folder);
  if (!fs.existsSync(source)) throw new Error('Dünya bulunamadı.');
  const outDir = destDir || path.join(gameDir, '..', 'EZ LAUNCHER', 'backups', 'worlds');
  fs.mkdirSync(outDir, { recursive: true });
  const zip = new AdmZip();
  zip.addLocalFolder(source);
  const dest = path.join(outDir, `${folder}-${stamp()}.zip`);
  zip.writeZip(dest);
  return { ok: true, path: dest, bytes: fs.statSync(dest).size };
}

function cloneWorld({ gameDir, folder, newName } = {}) {
  const base = worldsDir(gameDir);
  const source = safeChild(base, folder);
  if (!fs.existsSync(source)) throw new Error('Dünya bulunamadı.');
  const clean = String(newName || `${folder} - kopya`).replace(/[<>:"/\\|?*]/g, '_').trim().slice(0, 60) || `${folder}-copy`;
  let target = path.join(base, clean);
  let n = 2;
  while (fs.existsSync(target)) target = path.join(base, `${clean} (${n++})`);
  fs.cpSync(source, target, { recursive: true });
  fs.writeFileSync(path.join(target, 'levelname.txt'), path.basename(target));
  return { ok: true, folder: path.basename(target) };
}

function deleteWorld({ gameDir, folder } = {}) {
  const target = safeChild(worldsDir(gameDir), folder);
  if (!fs.existsSync(target)) throw new Error('Dünya bulunamadı.');
  fs.rmSync(target, { recursive: true, force: true });
  return { ok: true };
}

// ---------- 3) Başlatmadan önce otomatik yedek ----------
function createAutoBackup({ gameDir, userData, keep = 5 } = {}) {
  const outDir = path.join(userData || gameDir, 'auto-backups');
  fs.mkdirSync(outDir, { recursive: true });
  const zip = new AdmZip();
  let files = 0;
  for (const folder of ['saves', 'config']) {
    const source = path.join(gameDir, folder);
    if (fs.existsSync(source)) zip.addLocalFolder(source, folder);
  }
  for (const file of ['options.txt', 'servers.dat']) {
    const source = path.join(gameDir, file);
    if (fs.existsSync(source)) zip.addFile(file, fs.readFileSync(source));
  }
  files = zip.getEntries().length;
  if (!files) return { ok: false, error: 'Yedeklenecek dosya yok.' };
  const dest = path.join(outDir, `auto-${stamp()}.zip`);
  zip.writeZip(dest);
  const old = fs.readdirSync(outDir)
    .filter((name) => /^auto-.*\.zip$/i.test(name))
    .sort()
    .reverse()
    .slice(keep);
  for (const name of old) fs.rmSync(path.join(outDir, name), { force: true });
  return { ok: true, path: dest, files, bytes: fs.statSync(dest).size, removed: old.length };
}

// ---------- 4) Kaynak paketi & shader yöneticisi ----------
function packsDir(gameDir, kind) {
  const folder = kind === 'shader' ? 'shaderpacks' : 'resourcepacks';
  return path.join(gameDir || '', folder);
}

function listContentPacks(gameDir, kind = 'resource') {
  const dir = packsDir(gameDir, kind);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => (entry.isFile() || entry.isDirectory()) && !entry.name.startsWith('.'))
    .map((entry) => {
      const full = path.join(dir, entry.name);
      const stat = fs.statSync(full);
      const disabled = /\.disabled$/i.test(entry.name);
      return {
        name: entry.name,
        baseName: disabled ? entry.name.replace(/\.disabled$/i, '') : entry.name,
        enabled: !disabled,
        directory: entry.isDirectory(),
        size: entry.isDirectory() ? dirSize(full) : stat.size,
        modifiedAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => a.baseName.localeCompare(b.baseName));
}

function toggleContentPack({ gameDir, kind, name } = {}) {
  const dir = packsDir(gameDir, kind);
  const current = safeChild(dir, name);
  if (!fs.existsSync(current)) throw new Error('Paket bulunamadı.');
  const next = /\.disabled$/i.test(current) ? current.replace(/\.disabled$/i, '') : `${current}.disabled`;
  fs.renameSync(current, next);
  return { ok: true, name: path.basename(next), enabled: !/\.disabled$/i.test(next) };
}

function deleteContentPack({ gameDir, kind, name } = {}) {
  const target = safeChild(packsDir(gameDir, kind), name);
  if (!fs.existsSync(target)) throw new Error('Paket bulunamadı.');
  fs.rmSync(target, { recursive: true, force: true });
  return { ok: true };
}

// ---------- 5) Mod paketi oluştur / dışa aktar ----------
function exportModpack({ gameDir, name, version, dest } = {}) {
  const modsDir = path.join(gameDir, 'mods');
  if (!fs.existsSync(modsDir)) throw new Error('Modlar klasörü bulunamadı.');
  const mods = fs.readdirSync(modsDir).filter((file) => /\.jar$/i.test(file));
  if (!mods.length) throw new Error('Dışa aktarılacak etkin mod yok.');
  const zip = new AdmZip();
  const index = {
    formatVersion: 1,
    game: 'minecraft',
    versionId: String(version || '1.0.0'),
    name: String(name || 'EZ LAUNCHER Mod Paketi'),
    summary: 'EZ LAUNCHER ile oluşturuldu.',
    files: [],
    dependencies: { minecraft: String(version || '1.20') },
  };
  zip.addFile('modrinth.index.json', Buffer.from(JSON.stringify(index, null, 2)));
  for (const mod of mods) zip.addFile(`overrides/mods/${mod}`, fs.readFileSync(path.join(modsDir, mod)));
  const configDir = path.join(gameDir, 'config');
  if (fs.existsSync(configDir)) zip.addLocalFolder(configDir, 'overrides/config');
  const safeName = String(name || 'EZ-Launcher-Modpack').replace(/[<>:"/\\|?*]/g, '_').trim() || 'EZ-Launcher-Modpack';
  const target = dest || path.join(gameDir, '..', `${safeName}.mrpack`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  zip.writeZip(target);
  return { ok: true, path: target, mods: mods.length, bytes: fs.statSync(target).size };
}

// ---------- 6) Java sürümü yöneticisi ----------
function findJavaExe(dir, depth = 0) {
  for (const candidate of [path.join(dir, 'bin', 'javaw.exe'), path.join(dir, 'bin', 'java.exe')]) {
    if (fs.existsSync(candidate)) return candidate;
  }
  if (depth >= 4) return null;
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const found = findJavaExe(path.join(dir, entry.name), depth + 1);
    if (found) return found;
  }
  return null;
}

function listJavaRuntimes(runtimeDir) {
  if (!runtimeDir || !fs.existsSync(runtimeDir)) return [];
  return fs
    .readdirSync(runtimeDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const full = path.join(runtimeDir, entry.name);
      return {
        name: entry.name,
        path: full,
        javaExe: findJavaExe(full),
        size: dirSize(full),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function deleteJavaRuntime({ runtimeDir, name } = {}) {
  const target = safeChild(runtimeDir, name);
  if (!fs.existsSync(target)) throw new Error('Java çalışma zamanı bulunamadı.');
  fs.rmSync(target, { recursive: true, force: true });
  return { ok: true };
}

// ---------- 8) Skin kütüphanesi ----------
function skinLibraryDir(userData) {
  return path.join(userData, 'skin-library');
}

function listSkinLibrary(userData) {
  const dir = skinLibraryDir(userData);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => /\.png$/i.test(name))
    .map((name) => {
      const full = path.join(dir, name);
      const stat = fs.statSync(full);
      return {
        name,
        label: name.replace(/\.png$/i, ''),
        savedAt: stat.mtime.toISOString(),
        size: stat.size,
      };
    })
    .sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
}

function readSkinLibrary(userData, name) {
  const target = safeChild(skinLibraryDir(userData), name);
  if (!fs.existsSync(target)) throw new Error('Skin bulunamadı.');
  return `data:image/png;base64,${fs.readFileSync(target).toString('base64')}`;
}

function saveSkinLibrary({ userData, name, dataUrl } = {}) {
  const prefix = 'data:image/png;base64,';
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith(prefix)) throw new Error('Geçersiz PNG.');
  const bytes = Buffer.from(dataUrl.slice(prefix.length), 'base64');
  if (bytes.length < 33 || bytes.toString('hex', 0, 8) !== '89504e470d0a1a0a' ||
      bytes.readUInt32BE(16) !== 64 || bytes.readUInt32BE(20) !== 64) {
    throw new Error('64x64 PNG gerekli.');
  }
  const dir = skinLibraryDir(userData);
  fs.mkdirSync(dir, { recursive: true });
  const clean = String(name || `skin-${stamp()}`).replace(/[^\w\- ]/g, '_').trim().slice(0, 40) || `skin-${stamp()}`;
  const target = path.join(dir, `${clean}.png`);
  fs.writeFileSync(target, bytes);
  return { ok: true, name: path.basename(target) };
}

function deleteSkinLibrary({ userData, name } = {}) {
  const target = safeChild(skinLibraryDir(userData), name);
  if (!fs.existsSync(target)) throw new Error('Skin bulunamadı.');
  fs.rmSync(target, { force: true });
  return { ok: true };
}

// ---------- 10) Bildirimler ----------
async function fetchNotifications({ url, cachePath } = {}) {
  const cache = () => {
    try {
      if (cachePath && fs.existsSync(cachePath)) return JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    } catch { /* Bozuk önbellek yok sayılır. */ }
    return null;
  };
  try {
    const data = await extras.httpGetJson(String(url), { timeout: 12000 });
    const items = (Array.isArray(data) ? data : data?.items || [])
      .filter((item) => item && item.title)
      .slice(0, 20)
      .map((item) => ({
        id: String(item.id || item.title).slice(0, 120),
        title: String(item.title).slice(0, 160),
        body: String(item.body || '').slice(0, 600),
        date: item.date ? String(item.date) : null,
        kind: ['info', 'update', 'warning'].includes(item.kind) ? item.kind : 'info',
        url: /^https?:\/\//i.test(String(item.url || '')) ? String(item.url) : null,
      }));
    const payload = { ok: true, items, fetchedAt: new Date().toISOString() };
    if (cachePath) {
      fs.mkdirSync(path.dirname(cachePath), { recursive: true });
      fs.writeFileSync(cachePath, JSON.stringify(payload, null, 2), 'utf8');
    }
    return payload;
  } catch (err) {
    const cached = cache();
    if (cached) return { ...cached, ok: true, cached: true, error: err.message };
    return { ok: false, items: [], error: extras.describeHttpError(err) };
  }
}

// ---------- 12) Ekran görüntüsü galerisi ----------
function screenshotsDir(gameDir) {
  return path.join(gameDir || '', 'screenshots');
}

function listScreenshots(gameDir) {
  const dir = screenshotsDir(gameDir);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(png|jpe?g)$/i.test(entry.name))
    .map((entry) => {
      const full = path.join(dir, entry.name);
      const stat = fs.statSync(full);
      return {
        name: entry.name,
        path: full,
        size: stat.size,
        modifiedAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => String(b.modifiedAt).localeCompare(String(a.modifiedAt)));
}

function screenshotFile(gameDir, name) {
  const target = safeChild(screenshotsDir(gameDir), name);
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) throw new Error('Ekran görüntüsü bulunamadı.');
  return target;
}

function deleteScreenshot({ gameDir, name } = {}) {
  fs.rmSync(screenshotFile(gameDir, name), { force: true });
  return { ok: true };
}

// ---------- 13) Günlükler & çökme raporları ----------
const LOG_READ_LIMIT = 200 * 1024;

function analyzeLogText(text = '') {
  const source = String(text || '');
  const findings = [];
  const add = (level, title, hint) => {
    if (findings.some((item) => item.title === title)) return;
    findings.push({ level, title, hint });
  };
  if (/OutOfMemoryError|Java heap space|GC overhead limit exceeded/i.test(source)) {
    add('error', 'Bellek yetersiz', 'Ayarlardan RAM miktarını artır veya gereksiz modları kapat.');
  }
  if (/UnsupportedClassVersionError|compiled by a more recent version|class file version/i.test(source)) {
    add('error', 'Java sürümü uyumsuz', 'Ayarlar → Java ve bellek bölümünden doğru Java sürümünü indir.');
  }
  if (/ModResolutionException|Incompatible mods found|Missing or unsupported mandatory dependencies|requires version/i.test(source)) {
    add('error', 'Mod uyumsuzluğu', 'Modlar sayfasından güncellemeleri kontrol et; birbiriyle çakışan modları devre dışı bırak.');
  }
  if (/Mixin apply failed|MixinTransformerError|org\.spongepowered\.asm\.mixin.*Exception/i.test(source)) {
    add('error', 'Mixin / mod hatası', 'Hatalı modun mixin hedefi bu Minecraft sürümüyle uyumlu değil. Modu güncelle veya kaldır.');
  }
  if (/GLFW error|Failed to create window|WGL: |OpenGL|Pixel format not accelerated/i.test(source)) {
    add('warn', 'Ekran kartı / sürücü sorunu', 'Ekran kartı sürücüsünü güncelle veya oyun ayarlarından tam ekranı kapat.');
  }
  if (/Could not find or load main class|ClassNotFoundException|NoClassDefFoundError/i.test(source)) {
    add('error', 'Eksik dosya veya sınıf', 'Sürümler sayfasında “Doğrula ve onar” ile eksik dosyaları onar.');
  }
  if (/Failed to download|ConnectException|UnknownHostException|SocketTimeoutException/i.test(source)) {
    add('warn', 'Ağ / indirme hatası', 'İnternet bağlantını kontrol et ve tekrar dene.');
  }
  if (/FATAL ERROR in native method|A fatal error has been detected|EXCEPTION_ACCESS_VIOLATION/i.test(source)) {
    add('error', 'Java çöktü', 'Ekran kartı sürücüsünü güncelle; sorun sürerse Java çalışma zamanını yeniden indir.');
  }
  const level = findings.some((item) => item.level === 'error')
    ? 'error'
    : findings.length ? 'warn' : 'ok';
  return { level, findings };
}

function listLogs(gameDir) {
  const logsDir = path.join(gameDir || '', 'logs');
  const crashDir = path.join(gameDir || '', 'crash-reports');
  let latest = null;
  try {
    const file = path.join(logsDir, 'latest.log');
    const stat = fs.statSync(file);
    if (stat.isFile()) {
      latest = { name: 'latest.log', path: file, size: stat.size, modifiedAt: stat.mtime.toISOString() };
    }
  } catch { /* Henüz oyun çalışmamış. */ }
  let crashes = [];
  if (fs.existsSync(crashDir)) {
    crashes = fs
      .readdirSync(crashDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.txt$/i.test(entry.name))
      .map((entry) => {
        const full = path.join(crashDir, entry.name);
        const stat = fs.statSync(full);
        return { name: entry.name, path: full, size: stat.size, modifiedAt: stat.mtime.toISOString() };
      })
      .sort((a, b) => String(b.modifiedAt).localeCompare(String(a.modifiedAt)));
  }
  return { latest, crashes };
}

function readLog({ gameDir, kind = 'latest', name } = {}) {
  let file;
  let label;
  if (kind === 'crash') {
    file = safeChild(path.join(gameDir || '', 'crash-reports'), name);
    label = String(name);
  } else {
    file = path.join(gameDir || '', 'logs', 'latest.log');
    label = 'latest.log';
  }
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new Error('Günlük dosyası bulunamadı.');
  const size = fs.statSync(file).size;
  const start = Math.max(0, size - LOG_READ_LIMIT);
  const fd = fs.openSync(file, 'r');
  try {
    const buffer = Buffer.alloc(size - start);
    fs.readSync(fd, buffer, 0, buffer.length, start);
    const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
    return {
      ok: true,
      name: label,
      kind: kind === 'crash' ? 'crash' : 'latest',
      size,
      truncated: start > 0,
      text,
      analysis: analyzeLogText(text),
    };
  } finally {
    fs.closeSync(fd);
  }
}

// ---------- 14) Otomatik yedek yöneticisi ----------
function autoBackupDir(userData) {
  return path.join(userData || '', 'auto-backups');
}

function listAutoBackups(userData) {
  const dir = autoBackupDir(userData);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /^auto-.*\.zip$/i.test(entry.name))
    .map((entry) => {
      const stat = fs.statSync(path.join(dir, entry.name));
      return { name: entry.name, size: stat.size, modifiedAt: stat.mtime.toISOString() };
    })
    .sort((a, b) => String(b.name).localeCompare(String(a.name)));
}

function autoBackupFile(userData, name) {
  if (!/^auto-[\w.-]+\.zip$/i.test(String(name || ''))) throw new Error('Geçersiz yedek adı.');
  return safeChild(autoBackupDir(userData), name);
}

function restoreAutoBackup({ gameDir, userData, name } = {}) {
  const zipPath = autoBackupFile(userData, name);
  if (!fs.existsSync(zipPath)) throw new Error('Yedek bulunamadı.');
  const root = path.resolve(gameDir || '');
  const zip = new AdmZip(zipPath);
  let files = 0;
  let worlds = 0;
  for (const entry of zip.getEntries()) {
    if (entry.isDirectory) continue;
    const entryName = String(entry.entryName || '').replace(/\\/g, '/');
    if (!entryName.startsWith('saves/')) continue;
    const rel = entryName.slice('saves/'.length);
    if (!rel || rel.split('/').some((part) => part === '..' || part === '')) continue;
    const target = path.resolve(root, 'saves', ...rel.split('/'));
    const savesRoot = path.resolve(root, 'saves');
    if (target !== savesRoot && !target.startsWith(savesRoot + path.sep)) continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, entry.getData());
    files++;
    if (rel.split('/').length === 2) worlds++;
  }
  return { ok: true, files, worlds, name };
}

function deleteAutoBackup({ userData, name } = {}) {
  const target = autoBackupFile(userData, name);
  if (!fs.existsSync(target)) throw new Error('Yedek bulunamadı.');
  fs.rmSync(target, { force: true });
  return { ok: true };
}

// ---------- 15) Mod paketi içe aktarma (.mrpack) ----------
async function importModpack({ gameDir, zipPath, onProgress } = {}) {
  if (!gameDir || !zipPath) throw new Error('Oyun dizini ve paket dosyası gerekli.');
  if (!fs.existsSync(zipPath)) throw new Error('Paket dosyası bulunamadı.');
  const zip = new AdmZip(zipPath);
  const indexEntry = zip.getEntry('modrinth.index.json');
  if (!indexEntry) throw new Error('Geçersiz mod paketi: modrinth.index.json bulunamadı.');
  let index;
  try {
    index = JSON.parse(indexEntry.getData().toString('utf8'));
  } catch {
    throw new Error('Mod paketi indeksi okunamadı.');
  }
  if (index.game && index.game !== 'minecraft') throw new Error('Yalnızca Minecraft mod paketleri destekleniyor.');
  const root = path.resolve(gameDir);
  fs.mkdirSync(root, { recursive: true });
  const resolveSafe = (rel) => {
    const clean = String(rel || '').replace(/\\/g, '/');
    if (!clean || clean.startsWith('/') || /^[A-Za-z]:/.test(clean)) throw new Error('Geçersiz dosya yolu.');
    if (clean.split('/').some((part) => part === '..' || part === '')) throw new Error('Geçersiz dosya yolu.');
    const target = path.resolve(root, ...clean.split('/'));
    if (target !== root && !target.startsWith(root + path.sep)) throw new Error('Güvenlik: hedef klasör dışında.');
    return target;
  };

  const files = Array.isArray(index.files) ? index.files : [];
  const failed = [];
  let downloaded = 0;
  let skipped = 0;
  let done = 0;
  for (const file of files) {
    done++;
    if (!file || typeof file !== 'object') continue;
    if (file.env && file.env.client === 'unsupported') {
      skipped++;
      continue;
    }
    let target;
    try {
      target = resolveSafe(file.path);
    } catch (err) {
      failed.push(`${String(file.path || '?')}: ${err.message}`);
      continue;
    }
    const downloads = (Array.isArray(file.downloads) ? file.downloads : []).filter((url) => /^https?:\/\//i.test(String(url || '')));
    if (!downloads.length) {
      skipped++;
      continue;
    }
    if (fs.existsSync(target) && (!file.fileSize || fs.statSync(target).size === file.fileSize)) {
      skipped++;
      continue;
    }
    try {
      onProgress?.({ message: `${String(file.path).split('/').pop()} indiriliyor... (${done}/${files.length})`, percent: Math.round((done / Math.max(1, files.length)) * 70) });
      await downloadWithRetry(downloads[0], target);
      downloaded++;
    } catch (err) {
      failed.push(`${String(file.path)}: ${err.message}`);
    }
  }

  let overrides = 0;
  for (const entry of zip.getEntries()) {
    if (entry.isDirectory) continue;
    const entryName = String(entry.entryName || '').replace(/\\/g, '/');
    let rel = null;
    if (entryName.startsWith('overrides/')) rel = entryName.slice('overrides/'.length);
    else if (entryName.startsWith('client-overrides/')) rel = entryName.slice('client-overrides/'.length);
    if (!rel) continue;
    try {
      const target = resolveSafe(rel);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, entry.getData());
      overrides++;
    } catch (err) {
      failed.push(`${rel}: ${err.message}`);
    }
  }
  onProgress?.({ message: 'İçe aktarma tamamlandı.', percent: 100 });
  return {
    ok: failed.length === 0,
    name: String(index.name || '').slice(0, 120),
    downloaded,
    overrides,
    skipped,
    failed: failed.slice(0, 10),
  };
}

module.exports = {
  verifyVersion,
  listWorlds,
  backupWorld,
  cloneWorld,
  deleteWorld,
  createAutoBackup,
  listContentPacks,
  toggleContentPack,
  deleteContentPack,
  exportModpack,
  importModpack,
  listJavaRuntimes,
  deleteJavaRuntime,
  listSkinLibrary,
  readSkinLibrary,
  saveSkinLibrary,
  deleteSkinLibrary,
  fetchNotifications,
  listScreenshots,
  screenshotFile,
  deleteScreenshot,
  listLogs,
  readLog,
  analyzeLogText,
  listAutoBackups,
  restoreAutoBackup,
  deleteAutoBackup,
  sha256File,
};
