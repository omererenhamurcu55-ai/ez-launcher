/**
 * EZ LAUNCHER — Anı Galerisi / Dünya Zaman Çizelgesi.
 *
 * Etkin oyun klasörünün yanı sıra Minecraft'ın launcher_profiles.json
 * dosyasındaki profillerin kendi gameDir'lerini (screenshots klasörlerini)
 * tarar. Ekran görüntüleri oluşturulma zamanına göre kronolojik listelenir;
 * profil ve sürüm bilgisi oturum geçmişinden (sessions.json) çıkarılır.
 * Notlar/etiketler userData/gallery-notes.json içinde, küçük resimler ise
 * userData/thumbnails klasöründe önbelleğe alınır.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const tools = require('./tools');

const NOTE_MAX = 2000;
const TAGS_MAX = 10;
const TAG_LEN = 24;
const READ_MAX_BYTES = 30 * 1024 * 1024;
const THUMB_WIDTH = 480;

function dirKey(dir) {
  const resolved = path.resolve(String(dir || ''));
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function profileId(dir) {
  return crypto.createHash('sha1').update(dirKey(dir)).digest('hex').slice(0, 10);
}

function readLauncherProfiles(baseDir) {
  try {
    const file = path.join(baseDir, 'launcher_profiles.json');
    if (!fs.existsSync(file)) return [];
    const parsed = JSON.parse(fs.readFileSync(file, 'utf-8'));
    const raw = parsed && parsed.profiles;
    const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? Object.values(raw) : [];
    return list.filter((p) => p && typeof p === 'object');
  } catch {
    return [];
  }
}

/**
 * Etkin yapılandırma profili + launcher_profiles.json içindeki özel oyun
 * dizinleri. Aynı klasör birden fazla profilde geçiyorsa ilk kayıt tutulur.
 */
function scanProfiles({ gameDir, version = '', username = 'Player', launcherProfilesDir } = {}) {
  const profiles = [];
  const seen = new Set();
  const add = (dir, name, ver, active) => {
    if (!dir) return;
    let resolved;
    try { resolved = path.resolve(String(dir)); } catch { return; }
    const key = dirKey(resolved);
    if (seen.has(key)) return;
    seen.add(key);
    profiles.push({
      id: profileId(resolved),
      name: String(name || 'Profil').trim().slice(0, 64) || 'Profil',
      gameDir: resolved,
      version: String(ver || '').trim().slice(0, 96),
      active: !!active,
    });
  };

  if (gameDir) {
    const label = `${username || 'Oyuncu'} · Etkin profil`;
    add(gameDir, label, version, true);
  }

  const bases = [];
  if (gameDir) bases.push(gameDir);
  if (launcherProfilesDir) bases.push(launcherProfilesDir);
  const scannedBases = new Set();
  for (const base of bases) {
    let resolvedBase;
    try { resolvedBase = path.resolve(String(base)); } catch { continue; }
    const baseKey = dirKey(resolvedBase);
    if (scannedBases.has(baseKey)) continue;
    scannedBases.add(baseKey);
    for (const p of readLauncherProfiles(resolvedBase)) {
      const dir = p.gameDir || resolvedBase;
      add(dir, p.name || 'Minecraft profili', p.lastVersionId || '', false);
    }
  }
  return profiles;
}

function sanitizeTags(input) {
  const raw = Array.isArray(input)
    ? input
    : typeof input === 'string'
      ? input.split(/[,\n]/)
      : [];
  const tags = [];
  const seen = new Set();
  for (const item of raw) {
    const tag = String(item || '')
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/^#+/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, TAG_LEN);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
    if (tags.length >= TAGS_MAX) break;
  }
  return tags;
}

function sanitizeNoteText(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .slice(0, NOTE_MAX)
    .trim();
}

function notesPath(userData) {
  return path.join(userData, 'gallery-notes.json');
}

function readNotes(userData) {
  try {
    const file = notesPath(userData);
    if (!fs.existsSync(file)) return {};
    const parsed = JSON.parse(fs.readFileSync(file, 'utf-8'));
    const raw = parsed && typeof parsed === 'object' ? (parsed.notes || parsed) : {};
    const notes = {};
    for (const [id, value] of Object.entries(raw)) {
      if (!/^[a-f0-9]{24}$/i.test(id) || !value || typeof value !== 'object') continue;
      const note = sanitizeNoteText(value.note);
      const tags = sanitizeTags(value.tags);
      if (!note && !tags.length) continue;
      notes[id] = {
        note,
        tags,
        updatedAt: value.updatedAt && !Number.isNaN(Date.parse(value.updatedAt))
          ? new Date(value.updatedAt).toISOString()
          : new Date().toISOString(),
      };
    }
    return notes;
  } catch {
    return {};
  }
}

function writeNotes(userData, notes) {
  fs.mkdirSync(userData, { recursive: true });
  const file = notesPath(userData);
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, JSON.stringify({ notes }, null, 2), 'utf-8');
  fs.renameSync(temp, file);
}

function defaultMakeThumb(filePath) {
  // electron yalnızca çalışma zamanında gerekir; birim testleri kendi üreticisini enjekte eder.
  const { nativeImage } = require('electron');
  const image = nativeImage.createFromPath(filePath);
  if (!image || image.isEmpty()) return null;
  const size = image.getSize();
  const width = Math.min(THUMB_WIDTH, size.width || THUMB_WIDTH);
  const resized = image.resize({ width, quality: 'good' });
  return resized.toJPEG(78);
}

function findSessionForShot(sessions, shotMs, profile) {
  if (!Array.isArray(sessions) || !sessions.length) return null;
  const key = dirKey(profile.gameDir);
  let best = null;
  for (const s of sessions) {
    if (!s || !s.startedAt || !s.endedAt) continue;
    if (s.gameDir && dirKey(s.gameDir) !== key) continue;
    const start = Date.parse(s.startedAt);
    const end = Date.parse(s.endedAt);
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    if (shotMs < start - 120000 || shotMs > end + 300000) continue;
    if (!best || start > best._start) best = { ...s, _start: start };
  }
  return best;
}

function createGallery(options = {}) {
  const userData = options.userData;
  const getConfig = options.getConfig || (() => ({}));
  const getSessions = options.getSessions || (() => []);
  const getDefaultGameDir = options.getDefaultGameDir || (() => '');
  const makeThumb = typeof options.makeThumb === 'function' ? options.makeThumb : defaultMakeThumb;

  let byId = new Map();
  let items = [];

  function thumbDir() {
    return path.join(userData, 'thumbnails');
  }

  function pruneThumbs(id, keep) {
    try {
      const dir = thumbDir();
      if (!fs.existsSync(dir)) return;
      for (const name of fs.readdirSync(dir)) {
        if (name.startsWith(`${id}-`) && name !== keep) {
          try { fs.unlinkSync(path.join(dir, name)); } catch { /* yok say */ }
        }
      }
    } catch { /* yok say */ }
  }

  function buildListing() {
    const config = getConfig() || {};
    const profiles = scanProfiles({
      gameDir: config.gameDir,
      version: config.version,
      username: config.username,
      launcherProfilesDir: getDefaultGameDir() || undefined,
    });
    const sessions = typeof getSessions === 'function' ? getSessions() || [] : [];
    const notes = readNotes(userData);
    const out = [];
    const nextById = new Map();
    const seen = new Set();
    for (const profile of profiles) {
      const dir = path.join(profile.gameDir, 'screenshots');
      if (!fs.existsSync(dir)) continue;
      let shots = [];
      try { shots = tools.listScreenshots(profile.gameDir); } catch { shots = []; }
      for (const shot of shots) {
        let stat;
        try { stat = fs.statSync(shot.path); } catch { continue; }
        if (!stat.isFile()) continue;
        const key = path.resolve(shot.path);
        const lower = dirKey(key);
        if (seen.has(lower)) continue;
        seen.add(lower);
        const id = crypto.createHash('sha1').update(lower).digest('hex').slice(0, 24);
        const mtimeMs = stat.mtimeMs || Date.parse(shot.modifiedAt) || Date.now();
        const birthMs = stat.birthtimeMs && stat.birthtimeMs > 0 ? stat.birthtimeMs : mtimeMs;
        const createdAtMs = Math.min(birthMs, mtimeMs);
        const session = findSessionForShot(sessions, mtimeMs, profile);
        const version = (session && session.version) || profile.version || '';
        const note = notes[id] || { note: '', tags: [] };
        out.push({
          id,
          name: shot.name,
          size: shot.size || stat.size,
          createdAt: new Date(createdAtMs).toISOString(),
          modifiedAt: new Date(mtimeMs).toISOString(),
          profileId: profile.id,
          profileName: profile.name,
          profileActive: !!profile.active,
          version: String(version || ''),
          note: note.note || '',
          tags: Array.isArray(note.tags) ? note.tags : [],
          hasNote: !!(note.note || (note.tags && note.tags.length)),
        });
        nextById.set(id, {
          path: key,
          gameDir: profile.gameDir,
          name: shot.name,
          mtimeMs,
          size: stat.size || shot.size || 0,
        });
      }
    }
    out.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || a.name.localeCompare(b.name));
    byId = nextById;
    items = out;

    const summaries = new Map();
    for (const item of out) {
      let p = summaries.get(item.profileId);
      if (!p) {
        p = { id: item.profileId, name: item.profileName, active: !!item.profileActive, count: 0, latestAt: item.createdAt, versions: [] };
        summaries.set(item.profileId, p);
      }
      p.count += 1;
      if (item.createdAt > p.latestAt) p.latestAt = item.createdAt;
      if (item.version && !p.versions.includes(item.version)) p.versions.push(item.version);
    }
    return {
      ok: true,
      items: out,
      profiles: Array.from(summaries.values()),
      total: out.length,
      notesCount: out.filter((item) => item.hasNote).length,
    };
  }

  function list() {
    try {
      const result = buildListing();
      return result;
    } catch (err) {
      return { ok: false, error: err.message || 'galleryFailed', items: [], profiles: [], total: 0, notesCount: 0 };
    }
  }

  function entry(id) {
    if (typeof id !== 'string' || !/^[a-f0-9]{24}$/i.test(id)) return null;
    return byId.get(id) || null;
  }

  function thumb({ id } = {}) {
    try {
      const item = entry(id);
      if (!item) return { ok: false, error: 'notFound' };
      const dir = thumbDir();
      fs.mkdirSync(dir, { recursive: true });
      const cacheName = `${id}-${Math.round(item.mtimeMs)}-${item.size}.jpg`;
      const cachePath = path.join(dir, cacheName);
      let buffer = null;
      if (fs.existsSync(cachePath)) {
        try { buffer = fs.readFileSync(cachePath); } catch { buffer = null; }
      }
      if (!buffer || !buffer.length) {
        if (!fs.existsSync(item.path)) return { ok: false, error: 'fileMissing' };
        buffer = makeThumb(item.path);
        if (!buffer || !buffer.length) return { ok: false, error: 'thumbFailed' };
        try { fs.writeFileSync(cachePath, buffer); } catch { /* önbellek yazılamasa da göster */ }
        pruneThumbs(id, cacheName);
      }
      return { ok: true, dataUrl: `data:image/jpeg;base64,${Buffer.from(buffer).toString('base64')}` };
    } catch (err) {
      return { ok: false, error: err.message || 'thumbFailed' };
    }
  }

  function read({ id } = {}) {
    try {
      const item = entry(id);
      if (!item) return { ok: false, error: 'notFound' };
      const stat = fs.statSync(item.path);
      if (!stat.isFile()) return { ok: false, error: 'fileMissing' };
      if (stat.size > READ_MAX_BYTES) return { ok: false, error: 'fileTooLarge' };
      const mime = /\.jpe?g$/i.test(item.path) ? 'image/jpeg' : 'image/png';
      return {
        ok: true,
        dataUrl: `data:${mime};base64,${fs.readFileSync(item.path).toString('base64')}`,
        name: item.name,
      };
    } catch (err) {
      return { ok: false, error: err.message || 'readFailed' };
    }
  }

  function saveNote({ id, note, tags } = {}) {
    try {
      const item = entry(id);
      if (!item) return { ok: false, error: 'notFound' };
      const cleanNote = sanitizeNoteText(note);
      const cleanTags = sanitizeTags(tags);
      const notes = readNotes(userData);
      const updatedAt = new Date().toISOString();
      if (cleanNote || cleanTags.length) {
        notes[id] = { note: cleanNote, tags: cleanTags, updatedAt };
      } else {
        delete notes[id];
      }
      writeNotes(userData, notes);
      const target = items.find((it) => it.id === id);
      if (target) {
        target.note = cleanNote;
        target.tags = cleanTags;
        target.hasNote = !!(cleanNote || cleanTags.length);
      }
      return {
        ok: true,
        note: cleanNote,
        tags: cleanTags,
        updatedAt: cleanNote || cleanTags.length ? updatedAt : null,
        hasNote: !!(cleanNote || cleanTags.length),
      };
    } catch (err) {
      return { ok: false, error: err.message || 'noteSaveFailed' };
    }
  }

  function remove({ id } = {}) {
    try {
      const item = entry(id);
      if (!item) return { ok: false, error: 'notFound' };
      fs.rmSync(item.path, { force: true });
      const notes = readNotes(userData);
      if (notes[id]) {
        delete notes[id];
        writeNotes(userData, notes);
      }
      pruneThumbs(id, null);
      byId.delete(id);
      items = items.filter((it) => it.id !== id);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message || 'deleteFailed' };
    }
  }

  function getPath(id) {
    const item = entry(id);
    return item && fs.existsSync(item.path) ? item.path : null;
  }

  return { list, thumb, read, saveNote, remove, getPath, scanProfiles };
}

module.exports = {
  createGallery,
  scanProfiles,
  sanitizeTags,
  sanitizeNoteText,
  readNotes,
  writeNotes,
  notesPath,
  profileId,
  READ_MAX_BYTES,
};
