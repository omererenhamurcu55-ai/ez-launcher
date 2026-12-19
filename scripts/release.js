/**
 * EZ LAUNCHER — otomatik sürüm yayınlama.
 *
 * Kullanım:
 *   npm run release                 → setup'ı derler, R2'ye yükler, latest.json'u günceller
 *   npm run release:skip-build      → yeniden derlemeden mevcut setup'ı yayınlar
 *   npm run release:patch           → sürümü patch artırır ve yayınlar
 *   node scripts/release.js --notes "Kısa sürüm notu"
 *   node scripts/release.js --notes-file release-notes/2.9.0.md
 *
 * Yayınlanan adresler:
 *   https://krezvilo.com.tr/launcher/latest.json
 *   https://krezvilo.com.tr/launcher/download/EZLauncher-<sürüm>-Setup.exe
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SITE = 'https://krezvilo.com.tr';
const MANIFEST_URL = `${SITE}/launcher/latest.json`;
const HISTORY_URL = `${SITE}/launcher/releases.json`;
const DOWNLOAD_BASE = `${SITE}/launcher/download/`;
const BUCKET = 'eren-zeka-launcher-releases';
const RELEASE_PREFIX = 'releases';
const KEEP_RELEASES = 30;

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : '';
};

const skipBuild = flag('--skip-build');
const notesOption = option('--notes');
const notesFileOption = option('--notes-file');

function log(message) {
  console.log(`[yayın] ${message}`);
}

function fail(message) {
  console.error(`\n[hata] ${message}`);
  process.exit(1);
}

function run(command, commandArgs, extraEnv = {}) {
  const result = spawnSync(command, commandArgs, {
    cwd: ROOT,
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', ...extraEnv },
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.error) fail(`${command} çalıştırılamadı: ${result.error.message}`);
  if (result.status !== 0) fail(`${command} ${commandArgs.join(' ')} başarısız oldu (çıkış kodu ${result.status}).`);
}

function runWrangler(wranglerArgs) {
  const bin = path.join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
  if (!fs.existsSync(bin)) {
    fail('wrangler bulunamadı. Önce `npm install` çalıştırın.');
  }
  const result = spawnSync(process.execPath, [bin, ...wranglerArgs], {
    cwd: ROOT,
    env: {
      ...process.env,
      WRANGLER_SEND_METRICS: 'false',
      WRANGLER_HIDE_BANNER: 'true',
    },
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  const output = `${result.stdout || ''}\n${result.stderr || ''}`;
  if (result.error) fail(`wrangler çalıştırılamadı: ${result.error.message}`);
  if (result.status !== 0) {
    console.error(output.trim());
    if (/not authenticated|login|oauth|401|10000/i.test(output)) {
      fail('Cloudflare oturumu geçersiz veya süresi dolmuş. `npx wrangler login` ile yeniden giriş yapın.');
    }
    fail(`wrangler ${wranglerArgs.slice(0, 4).join(' ')} başarısız oldu (çıkış kodu ${result.status}).`);
  }
  return output;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 20000) {
  return fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function normalizeNotes(raw) {
  return String(raw || '')
    .split(/\r?\n/)
    .map((line) => line.replace(/^#{1,6}\s+/, '').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function readNotes(version) {
  if (notesOption) return normalizeNotes(notesOption);
  if (notesFileOption) {
    const customPath = path.resolve(ROOT, notesFileOption);
    if (!fs.existsSync(customPath)) fail(`Sürüm notu dosyası bulunamadı: ${customPath}`);
    return normalizeNotes(fs.readFileSync(customPath, 'utf8'));
  }
  const defaultFile = path.join(ROOT, 'release-notes', `${version}.md`);
  if (fs.existsSync(defaultFile)) return normalizeNotes(fs.readFileSync(defaultFile, 'utf8'));
  return `EZ LAUNCHER v${version} yayında.`;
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

async function loadExistingReleases() {
  try {
    const response = await fetchWithTimeout(`${HISTORY_URL}?t=${Date.now()}`, { headers: { Accept: 'application/json' } }, 15000);
    if (!response.ok) return [];
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

async function verifyManifest(entry) {
  let lastError = '';
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const response = await fetchWithTimeout(`${MANIFEST_URL}?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
      }, 15000);
      if (!response.ok) throw new Error(`manifest HTTP ${response.status}`);
      const data = await response.json();
      if (String(data.version) !== String(entry.version)) throw new Error(`manifest sürümü ${data.version}`);
      if (String(data.sha256 || '').toLowerCase() !== entry.sha256) throw new Error('manifest SHA-256 eşleşmiyor');
      if (String(data.url) !== entry.url) throw new Error('manifest indirme adresi eşleşmiyor');
      return;
    } catch (error) {
      lastError = error.message;
      if (attempt < 5) await sleep(1200);
    }
  }
  fail(`Canlı manifest doğrulanamadı: ${lastError}`);
}

async function verifyDownload(entry) {
  let lastError = '';
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const response = await fetchWithTimeout(entry.url, {
        method: 'HEAD',
        headers: { Range: 'bytes=0-0', 'Cache-Control': 'no-cache' },
      }, 20000);
      if (response.status !== 200 && response.status !== 206) {
        throw new Error(`indirme bağlantısı HTTP ${response.status}`);
      }
      const range = response.headers.get('content-range') || '';
      const total = parseInt(range.split('/').pop() || '', 10);
      if (range && Number.isFinite(total) && total !== entry.size) {
        throw new Error(`uzak dosya boyutu ${total}, beklenen ${entry.size}`);
      }
      return;
    } catch (error) {
      lastError = error.message;
      if (attempt < 5) await sleep(1200);
    }
  }
  fail(`Canlı indirme bağlantısı doğrulanamadı: ${lastError}`);
}

async function main() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const version = String(pkg.version || '').trim();
  if (!/^\d+\.\d+\.\d+$/.test(version)) fail(`Geçersiz package.json sürümü: "${version}"`);

  log(`EZ LAUNCHER v${version} yayınlanıyor…`);

  if (!skipBuild) {
    log('Setup derleniyor (electron-builder / NSIS)…');
    run('npm', ['run', 'dist'], { CSC_IDENTITY_AUTO_DISCOVERY: 'false' });
  }

  const setupName = `${pkg.productName || 'EZ LAUNCHER'}-${version}-Setup.exe`;
  const setupPath = path.join(ROOT, 'dist', setupName);
  if (!fs.existsSync(setupPath)) {
    fail(`Setup bulunamadı: ${setupPath}\nÖnce derlemeyi çalıştırın veya --skip-build kullanmayın.`);
  }

  const stat = fs.statSync(setupPath);
  const sha256 = await sha256File(setupPath);
  const notes = readNotes(version);
  const releasedAt = new Date().toISOString();
  const objectName = `EZLauncher-${version}-Setup.exe`;
  const objectKey = `${RELEASE_PREFIX}/${objectName}`;
  const downloadUrl = `${DOWNLOAD_BASE}${objectName}`;

  log(`Dosya: ${setupName}`);
  log(`Boyut: ${(stat.size / 1048576).toFixed(2)} MB (${stat.size} bayt)`);
  log(`SHA-256: ${sha256}`);

  log(`Setup R2'ye yükleniyor: ${BUCKET}/${objectKey}`);
  runWrangler([
    'r2', 'object', 'put', `${BUCKET}/${objectKey}`,
    '--file', setupPath,
    '--remote',
    '--content-type', 'application/vnd.microsoft.portable-executable',
  ]);

  const entry = {
    version,
    url: downloadUrl,
    sha256,
    fileName: setupName,
    size: stat.size,
    notes,
    releasedAt,
  };

  const existing = await loadExistingReleases();
  const history = [entry, ...existing.filter((item) => item && String(item.version) !== version)].slice(0, KEEP_RELEASES);

  const latestPath = path.join(ROOT, 'dist', 'latest.json');
  const historyPath = path.join(ROOT, 'dist', 'releases.json');
  fs.writeFileSync(latestPath, JSON.stringify(entry, null, 2) + '\n', 'utf8');
  fs.writeFileSync(historyPath, JSON.stringify(history, null, 2) + '\n', 'utf8');

  log('Güncelleme manifesti yükleniyor: latest.json');
  runWrangler([
    'r2', 'object', 'put', `${BUCKET}/latest.json`,
    '--file', latestPath,
    '--remote',
    '--content-type', 'application/json; charset=utf-8',
  ]);

  if (flag('--beta') || option('--channel') === 'beta') {
    const betaPath = path.join(ROOT, 'dist', 'beta.json');
    fs.writeFileSync(betaPath, JSON.stringify(entry, null, 2) + '\n', 'utf8');
    log('Beta manifesti yükleniyor: beta.json');
    runWrangler([
      'r2', 'object', 'put', `${BUCKET}/beta.json`,
      '--file', betaPath,
      '--remote',
      '--content-type', 'application/json; charset=utf-8',
    ]);
  }

  log('Sürüm geçmişi yükleniyor: releases.json');
  runWrangler([
    'r2', 'object', 'put', `${BUCKET}/releases.json`,
    '--file', historyPath,
    '--remote',
    '--content-type', 'application/json; charset=utf-8',
  ]);

  log('Canlı adresler doğrulanıyor…');
  await verifyManifest(entry);
  await verifyDownload(entry);

  console.log('');
  console.log('✓ Yayın tamamlandı');
  console.log(`  Sürüm       : v${version}`);
  console.log(`  Manifest    : ${MANIFEST_URL}`);
  console.log(`  İndirme     : ${downloadUrl}`);
  console.log(`  Site        : ${SITE}/`);
  console.log(`  SHA-256     : ${sha256}`);
  console.log(`  Boyut       : ${stat.size} bayt`);
  console.log(`  Sürüm notu  : ${notes.split('\n')[0].slice(0, 100)}${notes.length > 100 ? '…' : ''}`);
}

main().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
