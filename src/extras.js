/**
 * EZ LAUNCHER - ek özellik motoru
 * - Oyun ayarları (options.txt)
 * - Fabric / Forge yükleyici kurulumu
 * - Modrinth mod arama/kurma ve yerel mod yönetimi
 * - Güncelleme kontrolü / indirme / kurma
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const https = require('https');
const http = require('http');
const crypto = require('crypto');
const { spawn } = require('child_process');

const USER_AGENT = 'EZLauncher/3.0.0 (+https://krezvilo.com.tr)';
const MODRINTH_API = 'https://api.modrinth.com/v2';

// Mojang manifest'e erişilemediğinde kullanılacak tüm yayın sürümleri.
const FALLBACK_RELEASES = [
  '26.4', '26.3', '26.2', '26.1.2', '26.1.1', '26.1',
  '1.21.11', '1.21.10', '1.21.9', '1.21.8', '1.21.7', '1.21.6', '1.21.5', '1.21.4', '1.21.3', '1.21.2', '1.21.1', '1.21',
  '1.20.6', '1.20.5', '1.20.4', '1.20.3', '1.20.2', '1.20.1', '1.20',
  '1.19.4', '1.19.3', '1.19.2', '1.19.1', '1.19',
  '1.18.2', '1.18.1', '1.18', '1.17.1', '1.17',
  '1.16.5', '1.16.4', '1.16.3', '1.16.2', '1.16.1', '1.16',
  '1.15.2', '1.15.1', '1.15',
  '1.14.4', '1.14.3', '1.14.2', '1.14.1', '1.14',
  '1.13.2', '1.13.1', '1.13',
  '1.12.2', '1.12.1', '1.12', '1.11.2', '1.11.1', '1.11',
  '1.10.2', '1.10.1', '1.10',
  '1.9.4', '1.9.3', '1.9.2', '1.9.1', '1.9',
  '1.8.9', '1.8.8', '1.8.7', '1.8.6', '1.8.5', '1.8.4', '1.8.3', '1.8.2', '1.8.1', '1.8',
  '1.7.10', '1.7.9', '1.7.8', '1.7.7', '1.7.6', '1.7.5', '1.7.4', '1.7.3', '1.7.2',
  '1.6.4', '1.6.2', '1.6.1', '1.5.2', '1.5.1',
  '1.4.7', '1.4.6', '1.4.5', '1.4.4', '1.4.2', '1.3.2', '1.3.1',
  '1.2.5', '1.2.4', '1.2.3', '1.2.2', '1.2.1', '1.1', '1.0',
];

/** Mojang sürüm manifestini alır; offline durumda yerel cache/fallback kullanır. */
async function fetchVersionManifest(cachePath) {
  let manifest = null;
  try {
    manifest = await httpGetJson('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json', {
      timeout: 15000,
    });
    if (manifest && Array.isArray(manifest.versions) && cachePath) {
      const slim = manifest.versions.map((v) => ({ id: String(v.id), type: String(v.type || 'release'), url: v.url ? String(v.url) : undefined }));
      fs.mkdirSync(path.dirname(cachePath), { recursive: true });
      fs.writeFileSync(cachePath, JSON.stringify({ versions: slim }, null, 2), 'utf8');
    }
  } catch (err) {
    if (cachePath && fs.existsSync(cachePath)) {
      try {
        manifest = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
      } catch {
        manifest = null;
      }
    }
  }

  if (manifest && Array.isArray(manifest.versions)) {
    return manifest.versions.map((v) => ({
      id: String(v.id),
      type: v.type === 'snapshot' ? 'snapshot' : 'release',
      url: v.url ? String(v.url) : undefined,
    }));
  }
  return FALLBACK_RELEASES.map((id) => ({ id, type: 'release' }));
}

function transportFor(url) {
  return String(url).toLowerCase().startsWith('http://') ? http : https;
}

function requestBuffer(url, { headers = {}, redirects = 0, timeout = 30000 } = {}) {
  return new Promise((resolve, reject) => {
    if (redirects > 10) return reject(new Error('Çok fazla yönlendirme'));
    const req = transportFor(url).get(
      url,
      { headers: { 'User-Agent': USER_AGENT, ...headers } },
      (res) => {
        const status = res.statusCode || 0;
        if ([301, 302, 303, 307, 308].includes(status)) {
          const location = res.headers.location;
          res.resume();
          if (!location) return reject(new Error('Yönlendirme adresi eksik'));
          return requestBuffer(new URL(location, url).toString(), {
            headers,
            redirects: redirects + 1,
            timeout,
          }).then(resolve, reject);
        }
        if (status < 200 || status >= 300) {
          res.resume();
          const err = new Error(`HTTP ${status}`);
          err.statusCode = status;
          return reject(err);
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks)));
        res.on('error', reject);
      }
    );
    req.on('error', reject);
    req.setTimeout(timeout, () => req.destroy(new Error('İstek zaman aşımına uğradı')));
  });
}

async function httpGetJson(url, options = {}) {
  const buffer = await requestBuffer(url, {
    ...options,
    headers: { Accept: 'application/json', ...(options.headers || {}) },
  });
  try {
    return JSON.parse(buffer.toString('utf8'));
  } catch (err) {
    throw new Error('Sunucudan geçersiz JSON yanıtı geldi.');
  }
}

function downloadFile(url, dest, onProgress, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 10) return reject(new Error('Çok fazla yönlendirme'));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const req = transportFor(url).get(
      url,
      { headers: { 'User-Agent': USER_AGENT } },
      (res) => {
        const status = res.statusCode || 0;
        if ([301, 302, 303, 307, 308].includes(status)) {
          const location = res.headers.location;
          res.resume();
          if (!location) return reject(new Error('Yönlendirme adresi eksik'));
          return downloadFile(new URL(location, url).toString(), dest, onProgress, redirects + 1)
            .then(resolve)
            .catch(reject);
        }
        if (status !== 200) {
          res.resume();
          const err = new Error(`İndirme başarısız (HTTP ${status})`);
          err.statusCode = status;
          return reject(err);
        }
        const total = parseInt(res.headers['content-length'] || '0', 10);
        let received = 0;
        let lastReport = 0;
        let failed = false;
        const file = fs.createWriteStream(dest);
        const fail = (err) => {
          if (failed) return;
          failed = true;
          file.destroy();
          fs.rm(dest, { force: true }, () => reject(err));
        };
        res.on('data', (chunk) => {
          received += chunk.length;
          const now = Date.now();
          if (now - lastReport > 120) {
            lastReport = now;
            onProgress?.(total > 0 ? Math.min(99, Math.round((received / total) * 100)) : null);
          }
        });
        res.on('error', fail);
        res.pipe(file);
        file.on('error', fail);
        file.on('finish', () => {
          if (failed) return;
          file.close(() => {
            if (failed) return;
            onProgress?.(100);
            resolve(dest);
          });
        });
      }
    );
    req.on('error', (err) => {
      fs.rm(dest, { force: true }, () => reject(err));
    });
    req.setTimeout(180000, () => req.destroy(new Error('İndirme zaman aşımı')));
  });
}

function describeHttpError(err) {
  if (err && err.statusCode === 404) return 'Sunucuya ulaşıldı ancak dosya bulunamadı (HTTP 404).';
  if (err && err.statusCode) return `Sunucu hatası (HTTP ${err.statusCode}).`;
  const code = err && (err.code || err.message);
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'İnternet bağlantısı veya adres çözümlemesi başarısız.';
  if (code === 'ECONNRESET' || code === 'ETIMEDOUT' || /zaman aşımı/i.test(String(code))) {
    return 'Sunucuya bağlanılamadı (zaman aşımı).';
  }
  return err && err.message ? err.message : String(err);
}

// ---------- Oyun ayarları (options.txt) ----------
function getOptionsPath(gameDir) {
  return path.join(gameDir || '', 'options.txt');
}

function readGameOptions(gameDir) {
  const optionsPath = getOptionsPath(gameDir);
  const values = {};
  try {
    if (!fs.existsSync(optionsPath)) return { ok: true, exists: false, path: optionsPath, values };
    const content = fs.readFileSync(optionsPath, 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const idx = line.indexOf(':');
      if (idx <= 0) continue;
      const key = line.slice(0, idx).trim();
      values[key] = line.slice(idx + 1).trim();
    }
    return { ok: true, exists: true, path: optionsPath, values };
  } catch (err) {
    return { ok: false, error: err.message, path: optionsPath, values };
  }
}

function writeGameOptions(gameDir, updates = {}) {
  const optionsPath = getOptionsPath(gameDir);
  try {
    if (!gameDir) throw new Error('Oyun dizini boş');
    fs.mkdirSync(gameDir, { recursive: true });
    const existing = fs.existsSync(optionsPath)
      ? fs.readFileSync(optionsPath, 'utf8').split(/\r?\n/)
      : [];
    const keys = Object.keys(updates);
    const seen = new Set();
    const output = [];
    for (const line of existing) {
      const idx = line.indexOf(':');
      if (idx > 0) {
        const key = line.slice(0, idx).trim();
        if (keys.includes(key)) {
          if (!seen.has(key)) {
            output.push(`${key}:${updates[key]}`);
            seen.add(key);
          }
          continue;
        }
      }
      output.push(line);
    }
    while (output.length && output[output.length - 1] === '') output.pop();
    for (const key of keys) {
      if (!seen.has(key)) output.push(`${key}:${updates[key]}`);
    }
    fs.writeFileSync(optionsPath, output.join('\n') + '\n', 'utf8');
    return { ok: true, path: optionsPath, values: readGameOptions(gameDir).values };
  } catch (err) {
    return { ok: false, error: err.message, path: optionsPath };
  }
}

// ---------- Mod yükleyiciler ----------
async function installFabricLoader(gameDir, mcVersion, onProgress) {
  if (!/^\d+\.\d+(\.\d+)?$/.test(String(mcVersion))) throw new Error('Geçersiz Minecraft sürümü.');
  onProgress?.({ percent: null, message: `Fabric sürümleri sorgulanıyor...` });
  const list = await httpGetJson(
    `https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(mcVersion)}`
  );
  if (!Array.isArray(list) || !list.length) {
    throw new Error(`${mcVersion} için Fabric yükleyicisi bulunamadı.`);
  }
  const entry = list.find((item) => item.loader && item.loader.stable) || list[0];
  const loaderVersion = entry.loader && entry.loader.version;
  if (!loaderVersion) throw new Error('Fabric sürüm bilgisi alınamadı.');
  onProgress?.({ percent: null, message: `Fabric ${loaderVersion} profili indiriliyor...` });
  const profile = await httpGetJson(
    `https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(mcVersion)}/${encodeURIComponent(loaderVersion)}/profile/json`
  );
  const customId = `fabric-${mcVersion}`;
  profile.id = customId;
  profile.inheritsFrom = String(mcVersion);
  const versionDir = path.join(gameDir, 'versions', customId);
  fs.mkdirSync(versionDir, { recursive: true });
  fs.writeFileSync(path.join(versionDir, `${customId}.json`), JSON.stringify(profile, null, 2), 'utf8');

  // MCLC, version.custom kullanırken <custom>/<vanilla sürüm>.json dosyasını okur.
  // Dosya yoksa online manifest'e düşer; yerelde hazırlayarak başlatmayı hızlandırırız.
  const vanillaJson = path.join(versionDir, `${mcVersion}.json`);
  if (!fs.existsSync(vanillaJson)) {
    try {
      const localVanilla = path.join(gameDir, 'versions', mcVersion, `${mcVersion}.json`);
      if (fs.existsSync(localVanilla)) {
        fs.copyFileSync(localVanilla, vanillaJson);
      } else {
        const manifest = await httpGetJson('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json');
        const meta = (manifest.versions || []).find((v) => v.id === mcVersion);
        if (meta && meta.url) {
          const vanilla = await httpGetJson(meta.url);
          fs.writeFileSync(vanillaJson, JSON.stringify(vanilla, null, 2), 'utf8');
        }
      }
    } catch (err) {
      // Online/manifest erişilemezse MCLC kendi manifest akışını kullanır.
    }
  }
  return { ok: true, type: 'fabric', customId, loaderVersion, mcVersion };
}

async function getForgeVersion(mcVersion) {
  const data = await httpGetJson('https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json');
  const promos = (data && data.promos) || {};
  const version = promos[`${mcVersion}-recommended`] || promos[`${mcVersion}-latest`];
  if (!version) throw new Error(`${mcVersion} için Forge sürümü bulunamadı.`);
  return String(version);
}

function forgeInstallerPath(gameDir, mcVersion, forgeVersion) {
  return path.join(
    gameDir,
    'forge',
    'installers',
    `forge-${mcVersion}-${forgeVersion}-installer.jar`
  );
}

async function installForge(gameDir, mcVersion, onProgress) {
  if (!/^\d+\.\d+(\.\d+)?$/.test(String(mcVersion))) throw new Error('Geçersiz Minecraft sürümü.');
  const forgeVersion = await getForgeVersion(mcVersion);
  const dest = forgeInstallerPath(gameDir, mcVersion, forgeVersion);
  if (!fs.existsSync(dest) || fs.statSync(dest).size < 10000) {
    const fileName = path.basename(dest);
    const url = `https://maven.minecraftforge.net/net/minecraftforge/forge/${mcVersion}-${forgeVersion}/${fileName}`;
    onProgress?.({ percent: null, message: `Forge ${forgeVersion} indiriliyor...` });
    await downloadFile(url, dest, (percent) => onProgress?.({ percent, message: `Forge ${forgeVersion} indiriliyor...` }));
  }
  return { ok: true, type: 'forge', forgeVersion, mcVersion, installerPath: dest };
}

// ---------- Yerel modlar ----------
function getModsDir(gameDir) {
  return path.join(gameDir || '', 'mods');
}

function ensureModsDir(gameDir) {
  const dir = getModsDir(gameDir);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function listMods(gameDir) {
  const dir = getModsDir(gameDir);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.jar(\.disabled)?$/i.test(entry.name))
    .map((entry) => {
      const full = path.join(dir, entry.name);
      const stat = fs.statSync(full);
      const disabled = /\.disabled$/i.test(entry.name);
      return {
        name: entry.name,
        baseName: disabled ? entry.name.replace(/\.disabled$/i, '') : entry.name,
        enabled: !disabled,
        size: stat.size,
        modifiedAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => a.baseName.localeCompare(b.baseName));
}

function modFilePath(gameDir, name) {
  const safe = path.basename(String(name || ''));
  if (!safe || (safe !== String(name))) throw new Error('Geçersiz mod dosyası adı.');
  return path.join(getModsDir(gameDir), safe);
}

function toggleMod(gameDir, name) {
  const current = modFilePath(gameDir, name);
  if (!fs.existsSync(current)) throw new Error('Mod dosyası bulunamadı.');
  const next = /\.disabled$/i.test(current)
    ? current.replace(/\.disabled$/i, '')
    : `${current}.disabled`;
  fs.renameSync(current, next);
  return { ok: true, name: path.basename(next), enabled: !/\.disabled$/i.test(next) };
}

function deleteMod(gameDir, name) {
  const target = modFilePath(gameDir, name);
  if (!fs.existsSync(target)) throw new Error('Mod dosyası bulunamadı.');
  fs.rmSync(target, { force: true });
  return { ok: true };
}

// ---------- Modrinth ----------
async function searchModrinth({ query = '', mcVersion, loader = 'fabric', projectType = 'mod', limit = 12 } = {}) {
  const type = ['mod', 'resourcepack', 'shader'].includes(projectType) ? projectType : 'mod';
  const facets = [
    [`project_type:${type}`],
    ...(type === 'mod' ? [[`categories:${loader}`]] : []),
    ...(mcVersion ? [[`versions:${mcVersion}`]] : []),
  ];
  const params = new URLSearchParams({
    query: String(query || ''),
    limit: String(limit),
    index: 'downloads',
    facets: JSON.stringify(facets),
  });
  const data = await httpGetJson(`${MODRINTH_API}/search?${params.toString()}`);
  return (data.hits || []).map((hit) => ({
    id: hit.project_id || hit.slug,
    slug: hit.slug,
    title: hit.title,
    description: hit.description,
    iconUrl: hit.icon_url,
    downloads: hit.downloads || 0,
    author: hit.author,
  }));
}

async function installModrinthMod({ gameDir, projectId, mcVersion, loader = 'fabric', projectType = 'mod', onProgress }) {
  if (!projectId) throw new Error('Mod seçilmedi.');
  const type = ['mod', 'resourcepack', 'shader'].includes(projectType) ? projectType : 'mod';
  const params = new URLSearchParams({
    ...(type === 'mod' ? { loaders: JSON.stringify([loader]) } : {}),
    ...(mcVersion ? { game_versions: JSON.stringify([mcVersion]) } : {}),
  });
  const versions = await httpGetJson(
    `${MODRINTH_API}/project/${encodeURIComponent(projectId)}/version?${params.toString()}`
  );
  if (!Array.isArray(versions) || !versions.length) {
    throw new Error('Bu sürüm ve yükleyici için uygun mod dosyası bulunamadı.');
  }
  const version = versions[0];
  const file = (version.files || []).find((f) => f.primary) || (version.files || [])[0];
  if (!file || !file.url) throw new Error('Mod dosyası bağlantısı alınamadı.');

  const targetDir =
    type === 'resourcepack' ? path.join(gameDir, 'resourcepacks')
      : type === 'shader' ? path.join(gameDir, 'shaderpacks')
        : ensureModsDir(gameDir);
  fs.mkdirSync(targetDir, { recursive: true });
  const rawName = path.basename(file.filename || `${projectId}.jar`);
  const safeName = rawName.replace(/[^\w.\-+ ()[\]%]/g, '_');
  const fileName = type === 'mod' && !/\.jar$/i.test(safeName) ? `${safeName}.jar` : safeName;
  const dest = path.join(targetDir, fileName);
  if (fs.existsSync(dest) && (!file.size || fs.statSync(dest).size === file.size)) {
    return { ok: true, fileName, alreadyInstalled: true, versionNumber: version.version_number };
  }
  onProgress?.({ percent: null, message: `${fileName} indiriliyor...` });
  await downloadFile(file.url, dest, (percent) =>
    onProgress?.({ percent, message: `${fileName} indiriliyor...` })
  );
  return { ok: true, fileName, versionNumber: version.version_number };
}

// ---------- Güncellemeler ----------
function compareVersions(a, b) {
  const parse = (v) => String(v || '').replace(/^v/i, '').split(/[.\-]/).map((n) => parseInt(n, 10) || 0);
  const left = parse(a);
  const right = parse(b);
  const len = Math.max(left.length, right.length);
  for (let i = 0; i < len; i++) {
    const x = left[i] || 0;
    const y = right[i] || 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }
  return 0;
}

async function checkUpdate(manifestUrl, currentVersion) {
  if (!/^https?:\/\//i.test(String(manifestUrl || ''))) {
    throw new Error('Geçerli bir güncelleme adresi (http/https) girin.');
  }
  const data = await httpGetJson(String(manifestUrl), { timeout: 15000 });
  if (!data || !data.version || !data.url) {
    throw new Error('Güncelleme dosyası geçersiz (version/url alanları gerekli).');
  }
  return {
    ok: true,
    version: String(data.version),
    url: String(data.url),
    sha256: data.sha256 ? String(data.sha256).toLowerCase() : '',
    fileName: data.fileName ? String(data.fileName).slice(0, 180) : '',
    notes: data.notes ? String(data.notes) : '',
    hasUpdate: compareVersions(data.version, currentVersion) > 0,
    currentVersion: String(currentVersion),
  };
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

async function downloadUpdateFile({ url, version, sha256, fileName }, onProgress) {
  if (!/^https?:\/\//i.test(String(url || ''))) throw new Error('Geçersiz güncelleme dosyası adresi.');
  const urlName = decodeURIComponent(String(url).split(/[?#]/)[0].split('/').pop() || '');
  const rawName = String(fileName || urlName || `Eren-Zeka-Launcher-${version || 'update'}-Setup.exe`).replace(/[\\/]/g, '_');
  const safeName = rawName.replace(/[^\w.\- ()+]/g, '_').slice(-120);
  if (!/\.exe$/i.test(safeName)) throw new Error('Güncelleme dosyası .exe olmalı.');
  const dest = path.join(os.tmpdir(), `ErenZekaLauncher-${String(version || 'update').replace(/[^\w.\-]/g, '_')}-${safeName}`);
  if (fs.existsSync(dest)) fs.rmSync(dest, { force: true });
  await downloadFile(url, dest, (percent) => onProgress?.({ percent }));
  if (sha256) {
    const actual = await sha256File(dest);
    if (actual.toLowerCase() !== sha256.toLowerCase()) {
      fs.rmSync(dest, { force: true });
      throw new Error('İndirilen dosya doğrulanamadı (SHA-256 uyuşmuyor).');
    }
  }
  return { ok: true, path: dest, size: fs.statSync(dest).size };
}

// ---------- Modrinth mod güncellemeleri ----------
function fileSha1(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha1');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

async function checkModUpdates({ gameDir, mcVersion, loader = 'fabric', onProgress } = {}) {
  const dir = getModsDir(gameDir);
  if (!fs.existsSync(dir)) return { updates: [], checked: 0, unknown: 0, failed: [] };
  const names = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.jar(\.disabled)?$/i.test(entry.name))
    .map((entry) => entry.name)
    .sort();
  const updates = [];
  const failed = [];
  let checked = 0;
  let unknown = 0;
  for (const name of names) {
    const full = path.join(dir, name);
    try {
      const baseName = name.replace(/\.disabled$/i, '');
      const hash = await fileSha1(full);
      let current;
      try {
        current = await httpGetJson(`${MODRINTH_API}/version_file/${hash}?algorithm=sha1`, { timeout: 15000 });
      } catch {
        unknown++;
        continue;
      }
      if (!current || !current.project_id) {
        unknown++;
        continue;
      }
      checked++;
      const params = new URLSearchParams({
        loaders: JSON.stringify([loader]),
        ...(mcVersion ? { game_versions: JSON.stringify([mcVersion]) } : {}),
      });
      const versions = await httpGetJson(
        `${MODRINTH_API}/project/${encodeURIComponent(current.project_id)}/version?${params.toString()}`,
        { timeout: 15000 }
      );
      if (!Array.isArray(versions) || !versions.length) continue;
      const latest = versions[0];
      if (!latest || latest.id === current.id) continue;
      if (latest.date_published && current.date_published &&
          new Date(latest.date_published) <= new Date(current.date_published)) continue;
      const file = (latest.files || []).find((f) => f.primary) || (latest.files || [])[0];
      if (!file || !file.url) continue;
      updates.push({
        fileName: name,
        baseName,
        projectId: current.project_id,
        title: current.version_number ? `${baseName}` : baseName,
        projectTitle: current.name || current.project_id,
        currentVersion: current.version_number || current.name || '?',
        latestVersion: latest.version_number || latest.name || '?',
        latestFile: file.filename || null,
        url: file.url,
        size: file.size || null,
        versionId: latest.id,
        disabled: /\.disabled$/i.test(name),
      });
      onProgress?.({
        message: `${baseName}: ${current.version_number || '?'} → ${latest.version_number || '?'}`,
        percent: Math.round((checked / Math.max(1, names.length)) * 100),
      });
    } catch (err) {
      failed.push(`${name}: ${err.message}`);
    }
  }
  return { updates, checked, unknown, failed: failed.slice(0, 10) };
}

async function applyModUpdate({ gameDir, update, onProgress } = {}) {
  if (!update || !/^https?:\/\//i.test(String(update.url || ''))) throw new Error('Güncelleme bağlantısı geçersiz.');
  const dir = ensureModsDir(gameDir);
  const oldName = path.basename(String(update.fileName || ''));
  if (!oldName || !/\.jar(\.disabled)?$/i.test(oldName)) throw new Error('Geçersiz mod adı.');
  const disabled = /\.disabled$/i.test(oldName);
  let newBase = path.basename(String(update.latestFile || oldName.replace(/\.disabled$/i, '')))
    .replace(/[^\w.\-+ ()[\]%]/g, '_');
  if (!/\.jar$/i.test(newBase)) newBase = oldName.replace(/\.disabled$/i, '');
  const finalName = disabled ? `${newBase}.disabled` : newBase;
  const dest = path.join(dir, finalName);
  const tmp = path.join(dir, `.${newBase}.download`);
  onProgress?.({ message: `${newBase} indiriliyor...`, percent: null });
  try {
    await downloadFile(update.url, tmp, (percent) =>
      onProgress?.({ message: `${newBase} indiriliyor...`, percent })
    );
    fs.rmSync(dest, { force: true });
    fs.renameSync(tmp, dest);
    const oldPath = path.join(dir, oldName);
    if (oldPath.toLowerCase() !== dest.toLowerCase()) fs.rmSync(oldPath, { force: true });
  } catch (err) {
    fs.rmSync(tmp, { force: true });
    throw err;
  }
  return { ok: true, fileName: finalName, baseName: newBase, version: update.latestVersion };
}

function applyUpdate(newFile, targetExe) {
  if (!fs.existsSync(newFile)) throw new Error('Güncelleme dosyası bulunamadı.');
  const batPath = path.join(os.tmpdir(), `eren-zeka-update-${Date.now()}.cmd`);
  const script = [
    '@echo off',
    'ping -n 3 127.0.0.1 >nul',
    ':retry',
    `copy /Y "${newFile}" "${targetExe}" >nul 2>&1`,
    'if errorlevel 1 (',
    '  ping -n 2 127.0.0.1 >nul',
    '  goto retry',
    ')',
    `start "" "${targetExe}"`,
    'del "%~f0" >nul 2>&1',
  ].join('\r\n');
  fs.writeFileSync(batPath, script, 'utf8');
  const child = spawn('cmd.exe', ['/c', batPath], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
  return { ok: true, batPath };
}

module.exports = {
  requestBuffer,
  httpGetJson,
  downloadFile,
  describeHttpError,
  fetchVersionManifest,
  FALLBACK_RELEASES,
  readGameOptions,
  writeGameOptions,
  installFabricLoader,
  installForge,
  forgeInstallerPath,
  getForgeVersion,
  listMods,
  ensureModsDir,
  toggleMod,
  deleteMod,
  searchModrinth,
  installModrinthMod,
  checkModUpdates,
  applyModUpdate,
  checkUpdate,
  downloadUpdateFile,
  applyUpdate,
  compareVersions,
};
