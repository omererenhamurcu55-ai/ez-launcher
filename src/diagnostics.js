const fs = require('fs');
const os = require('os');
const path = require('path');

function listVersions(gameDir) {
  const root = path.join(gameDir, 'versions');
  try {
    return fs.readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
  } catch {
    return [];
  }
}

function clientJar(gameDir, version, modLoader) {
  const versions = listVersions(gameDir);
  const ids = modLoader === 'fabric' ? [`fabric-${version}`, version] : modLoader === 'forge' ? [version] : [version];
  for (const id of ids) {
    const jar = path.join(gameDir, 'versions', id, `${id}.jar`);
    if (fs.existsSync(jar)) return jar;
  }
  return '';
}

function runtimeJavas(userData) {
  const root = path.join(userData, 'runtime');
  const found = [];
  try {
    for (const dir of fs.readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
      const base = path.join(root, dir.name);
      for (const child of fs.readdirSync(base, { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
        for (const exe of ['javaw.exe', 'java.exe']) {
          const candidate = path.join(base, child.name, 'bin', exe);
          if (fs.existsSync(candidate)) {
            found.push({ name: dir.name, path: candidate });
            break;
          }
        }
      }
    }
  } catch { /* No runtime folder yet. */ }
  return found;
}

function modSummary(gameDir) {
  const dir = path.join(gameDir, 'mods');
  try {
    const names = fs.readdirSync(dir).filter((name) => name.endsWith('.jar') || name.endsWith('.jar.disabled'));
    return { total: names.length, disabled: names.filter((name) => name.endsWith('.disabled')).length };
  } catch {
    return { total: 0, disabled: 0 };
  }
}

function gather({ config, userData, appVersion, portable, rendererLog }) {
  const jar = clientJar(config.gameDir, config.version, config.modLoader);
  const runtimes = runtimeJavas(userData);
  const mods = modSummary(config.gameDir);
  const skin = path.join(config.gameDir, 'CustomSkinLoader', 'ErenZeka', 'skins', `${config.username}.png`);
  const log = path.join(config.gameDir, 'logs', 'latest.log');
  const checks = [
    { id: 'gameDir', ok: fs.existsSync(config.gameDir), detail: config.gameDir },
    { id: 'clientJar', ok: Boolean(jar), detail: jar || `${config.version} istemci jar'ı bulunamadı` },
    { id: 'java', ok: Boolean(config.javaPath || runtimes.length), detail: config.javaPath || (runtimes[0] && runtimes[0].path) || 'Java bulunamadı' },
    { id: 'mods', ok: mods.total >= 0, detail: `${mods.total} mod${mods.disabled ? ` · ${mods.disabled} devre dışı` : ''}` },
    { id: 'skin', ok: fs.existsSync(skin), detail: fs.existsSync(skin) ? skin : 'Yerel skin henüz uygulanmadı' },
    { id: 'log', ok: fs.existsSync(log), detail: fs.existsSync(log) ? log : 'Oyun günlüğü yok' },
    { id: 'install', ok: true, detail: portable ? 'Taşınabilir sürüm' : 'Kurulumlu sürüm' },
  ];
  return {
    appVersion,
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    os: `${os.type()} ${os.release()} (${os.arch()})`,
    host: os.hostname(),
    memory: `${Math.round(os.freemem() / 1024 / 1024)} MB boş / ${Math.round(os.totalmem() / 1024 / 1024)} MB`,
    config: {
      version: config.version,
      modLoader: config.modLoader,
      accountType: config.accountType,
      username: config.username,
      ram: config.ram,
      gameDir: config.gameDir,
    },
    versions: listVersions(config.gameDir).length,
    runtimes,
    checks,
    rendererLog: String(rendererLog || '').slice(0, 120000),
  };
}

function reportText(diag) {
  const lines = [
    'EZ LAUNCHER tanılama raporu',
    `Tarih: ${new Date().toISOString()}`,
    '',
    `Launcher: ${diag.appVersion}`,
    `Electron: ${diag.electron} · Chrome: ${diag.chrome} · Node: ${diag.node}`,
    `Sistem: ${diag.os}`,
    `Bellek: ${diag.memory}`,
    '',
    `Sürüm: ${diag.config.version} · Yükleyici: ${diag.config.modLoader}`,
    `Hesap: ${diag.config.accountType} · ${diag.config.username}`,
    `RAM: ${diag.config.ram} MB`,
    `Oyun dizini: ${diag.config.gameDir}`,
    `Kurulu sürüm sayısı: ${diag.versions}`,
    '',
    'Kontroller:',
    ...diag.checks.map((check) => `- [${check.ok ? 'OK' : 'UYARI'}] ${check.id}: ${check.detail}`),
    '',
    `Java çalışma zamanları: ${diag.runtimes.length ? diag.runtimes.map((item) => `${item.name} (${item.path})`).join(', ') : 'yok'}`,
  ];
  if (diag.rendererLog) lines.push('', 'Launcher günlüğü:', diag.rendererLog);
  return lines.join('\r\n');
}

module.exports = { gather, reportText };
