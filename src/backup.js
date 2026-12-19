const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');

const FOLDERS = ['saves', 'mods', 'resourcepacks', 'shaderpacks', 'config', 'CustomSkinLoader/ErenZeka'];
const FILES = ['options.txt', 'servers.dat'];
const MAX_ENTRY = 256 * 1024 * 1024;
const MAX_TOTAL = 4 * 1024 * 1024 * 1024;

function walk(dir, prefix, output) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const name = `${prefix}/${entry.name}`.replace(/\\/g, '/');
    if (entry.isDirectory()) walk(full, name, output);
    else if (entry.isFile() && !/\.(tmp|log)$/i.test(entry.name)) {
      try {
        output.push({ full, name, size: fs.statSync(full).size });
      } catch { /* Skip files that disappear while collecting. */ }
    }
  }
}

function collect(config, userData) {
  const output = [];
  for (const folder of FOLDERS) {
    const src = path.join(config.gameDir, ...folder.split('/'));
    if (fs.existsSync(src)) walk(src, `minecraft/${folder}`, output);
  }
  for (const file of FILES) {
    const src = path.join(config.gameDir, file);
    if (fs.existsSync(src) && fs.statSync(src).isFile()) {
      output.push({ full: src, name: `minecraft/${file}`, size: fs.statSync(src).size });
    }
  }
  const draft = path.join(userData, 'skin-draft.png');
  if (fs.existsSync(draft)) output.push({ full: draft, name: 'launcher/skin-draft.png', size: fs.statSync(draft).size });
  return output;
}

function createBackup({ config, userData, dest }) {
  const files = collect(config, userData);
  if (!files.length && !fs.existsSync(path.join(userData, 'launcher-config.json'))) {
    throw new Error('backupEmpty');
  }
  const zip = new AdmZip();
  let total = 0;
  for (const file of files) {
    if (file.size > MAX_ENTRY) throw new Error('backupTooLarge');
    total += file.size;
    if (total > MAX_TOTAL) throw new Error('backupTooLarge');
    zip.addFile(file.name, fs.readFileSync(file.full));
  }
  const safeConfig = JSON.parse(JSON.stringify(config));
  // Refresh tokens are stored separately and must never enter a shareable backup.
  delete safeConfig.microsoftAccount;
  zip.addFile('launcher/launcher-config.json', Buffer.from(JSON.stringify(safeConfig, null, 2)));
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  zip.writeZip(dest);
  return { ok: true, path: dest, files: files.length + 1, bytes: fs.statSync(dest).size };
}

function safeEntry(name) {
  const normalized = String(name || '').replace(/\\/g, '/');
  if (!normalized || normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) return null;
  const parts = normalized.split('/');
  if (parts.some((part) => !part || part === '.' || part === '..')) return null;
  if (!['minecraft', 'launcher'].includes(parts[0])) return null;
  return normalized;
}

function inspectBackup(file) {
  const zip = new AdmZip(file);
  const entries = zip.getEntries();
  let files = 0;
  let bytes = 0;
  const kinds = new Set();
  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const name = safeEntry(entry.entryName);
    if (!name) continue;
    files++;
    bytes += entry.header.size || 0;
    if (name === 'launcher/launcher-config.json') kinds.add('config');
    if (name.startsWith('minecraft/saves/')) kinds.add('saves');
    if (name.startsWith('minecraft/mods/')) kinds.add('mods');
    if (name.startsWith('launcher/skin-draft.png')) kinds.add('skin');
  }
  return { files, bytes, kinds: [...kinds] };
}

function restoreBackup({ file, config, userData, applyConfig }) {
  const zip = new AdmZip(file);
  const entries = zip.getEntries();
  let files = 0;
  let total = 0;
  let restoredConfig = null;
  const gameRoot = path.resolve(config.gameDir);
  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const name = safeEntry(entry.entryName);
    if (!name) continue;
    const size = entry.header.size || 0;
    if (size > MAX_ENTRY) throw new Error('backupTooLarge');
    total += size;
    if (total > MAX_TOTAL) throw new Error('backupTooLarge');
    if (name === 'launcher/launcher-config.json') {
      try {
        restoredConfig = JSON.parse(entry.getData().toString('utf8'));
      } catch { /* Ignore a corrupt config but still restore game files. */ }
      continue;
    }
    let target;
    if (name === 'launcher/skin-draft.png') {
      target = path.join(userData, 'skin-draft.png');
    } else {
      target = path.resolve(gameRoot, ...name.split('/').slice(1));
      if (target !== gameRoot && !target.startsWith(gameRoot + path.sep)) throw new Error('backupUnsafe');
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, entry.getData());
    files++;
  }
  if (restoredConfig && typeof applyConfig === 'function') applyConfig(restoredConfig);
  return { ok: true, files };
}

module.exports = { createBackup, inspectBackup, restoreBackup };
