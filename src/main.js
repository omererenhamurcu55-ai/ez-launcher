const {
  app, BrowserWindow, ipcMain, dialog, shell, Menu, screen, clipboard, nativeImage,
} = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');

const {
  ensureJava,
  requiredJavaMajor,
  launchMinecraft,
  createOfflineAuth,
  loginMicrosoft,
  getMicrosoftAuthorization,
  applyTurkishLanguage,
} = require('./minecraft');

const extras = require('./extras');
const { applyLocalSkin, uploadSkin, readSteve, readTemplate } = require('./skins');
const backup = require('./backup');
const diagnostics = require('./diagnostics');
const tools = require('./tools');
const serverping = require('./serverping');
const companion = require('./companion');
const galleryModule = require('./gallery');
const session = require('./session');
const { TunnelBridge } = require('./tunnel');
const { LanWatcher } = require('./lanwatch');
const APP_VERSION = require('../package.json').version;
const OFFICIAL_UPDATE_URL = 'https://krezvilo.com.tr/launcher/latest.json';
// electron-builder defines this only for the portable build. An installed copy
// lives in the user's Programs folder and must never overwrite itself.
const isPortableBuild = Boolean(process.env.PORTABLE_EXECUTABLE_DIR);

// The launcher was renamed from "Eren Zeka Launcher" to "EZ LAUNCHER".
// Carry the existing settings, skins, Microsoft accounts and Java runtimes over
// so an update never loses the player's data.
function prepareUserData() {
  const root = app.getPath('appData');
  const legacy = path.join(root, 'Eren Zeka Launcher');
  const current = path.join(root, 'EZ LAUNCHER');
  const keep = [
    'launcher-config.json',
    'microsoft-token.json',
    'microsoft-accounts.json',
    'skin-draft.png',
    'version-manifest-cache.json',
    'runtime',
  ];
  try {
    if (fs.existsSync(legacy) && !fs.existsSync(path.join(current, 'launcher-config.json'))) {
      fs.mkdirSync(current, { recursive: true });
      for (const name of keep) {
        const from = path.join(legacy, name);
        const to = path.join(current, name);
        if (fs.existsSync(from) && !fs.existsSync(to)) fs.cpSync(from, to, { recursive: true });
      }
      for (const name of fs.readdirSync(legacy)) {
        if (name.startsWith('skin-before-') && !fs.existsSync(path.join(current, name))) {
          fs.copyFileSync(path.join(legacy, name), path.join(current, name));
        }
      }
    }
  } catch {
    // If anything is locked or unreadable, keep using the old folder.
    if (fs.existsSync(path.join(legacy, 'launcher-config.json'))) return legacy;
  }
  return current;
}
app.setPath('userData', prepareUserData());

let mainWindow = null;
let microsoftLoginBusy = false;

const launchState = {
  launching: false,
  running: false,
  process: null,
  minimizedOnLaunch: false,
  startedAt: null,
};

function getConfigPath() {
  return path.join(app.getPath('userData'), 'launcher-config.json');
}

function getMicrosoftTokenPath() {
  return path.join(app.getPath('userData'), 'microsoft-token.json');
}

function getAccountsPath() {
  return path.join(app.getPath('userData'), 'microsoft-accounts.json');
}

function makeId() {
  return crypto.randomUUID ? crypto.randomUUID() : `acc-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

const SERVER_LIST_VERSION = 3;
const turkishServers = [
  { id: 'craftavia', name: 'Craftavia', host: 'play.craftavia.net', port: 25565 },
  { id: 'livamc', name: 'LivaMC', host: 'play.livamc.com', port: 25565 },
  { id: 'asilnetwork', name: 'AsilNetwork', host: 'play.asilnetwork.net', port: 25565 },
  { id: 'knightnw', name: 'Knight Network', host: 'play.knightnw.com', port: 25565 },
  { id: 'eldoria', name: 'Eldoria', host: 'play.eldoria.com.tr', port: 25565 },
];

function defaultServers() {
  return [
    ...turkishServers,
    { id: 'pika', name: 'PikaNetwork', host: 'play.pika-network.net', port: 25565 },
    { id: 'jartex', name: 'JartexNetwork', host: 'play.jartexnetwork.com', port: 25565 },
    { id: 'hypixel', name: 'Hypixel', host: 'mc.hypixel.net', port: 25565 },
    { id: 'cubecraft', name: 'CubeCraft', host: 'play.cubecraft.net', port: 25565 },
  ];
}

function migrateServers(servers, previousVersion) {
  const saved = servers.filter(s => s?.host && !(s.id === 'mineplex' && s.host === 'us.mineplex.com'));
  const candidates = previousVersion >= 2 ? turkishServers :
    defaultServers().filter(s => !['hypixel','cubecraft'].includes(s.id));
  const additions = candidates.filter(s =>
    !saved.some(old =>
      old.id === s.id || (String(old.host).trim().toLowerCase() === s.host && Number(old.port || 25565) === s.port)
    )
  );
  return [...additions.slice(0, Math.max(0, 50 - saved.length)), ...saved];
}

function getDefaultConfig() {
  return {
    username: 'Player',
    accountType: 'offline', // 'offline' | 'microsoft'
    microsoftAccount: null, // { name, uuid }
    version: '1.20',
    ram: 2048,
    gameDir: path.join(os.homedir(), 'AppData', 'Roaming', '.minecraft'),
    javaPath: '',
    keepOpen: true,
    turkish: true,
    theme: 'blue', // blue | green | purple | crimson
    language: 'tr', // tr | en
    modLoader: 'vanilla', // vanilla | fabric | forge
    skinModel: 'classic', // classic | slim
    servers: defaultServers(),
    serverListVersion: SERVER_LIST_VERSION,
    stats: { launches: 0, playtimeMs: 0, lastSessionMs: 0, firstPlayed: null },
    updateUrl: OFFICIAL_UPDATE_URL,
    autoUpdateCheck: true,
    updateChannel: 'stable', // stable | beta
    autoBackupBeforeLaunch: false,
    jvmArgs: '', // Ek JVM bayrakları (örn. -XX:+UseG1GC)
    customTheme: null, // { accent, bg, panel, rail }
    onboarded: false,
    lastPlayed: null,
  };
}

// Beta kanalı seçiliyse resmî adresin beta.json karşılığını kullan.
function effectiveUpdateUrl(config, override) {
  const url = String(override || config?.updateUrl || OFFICIAL_UPDATE_URL).trim() || OFFICIAL_UPDATE_URL;
  if (config?.updateChannel === 'beta' && /\/latest\.json$/i.test(url)) {
    return url.replace(/latest\.json$/i, 'beta.json');
  }
  return url;
}

function sanitizeJvmArgs(value) {
  const raw = Array.isArray(value) ? value.join(' ') : String(value || '');
  const tokens = raw
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => /^-[A-Za-z0-9_:+.,=${}@\/-]+$/.test(token) && token.length <= 160)
    .slice(0, 24);
  return tokens.join(' ');
}

function sanitizeCustomTheme(input) {
  if (!input || typeof input !== 'object') return null;
  const hex = (value) => (/^#[0-9a-f]{6}$/i.test(String(value || '')) ? String(value).toLowerCase() : null);
  const theme = {
    accent: hex(input.accent),
    bg: hex(input.bg),
    panel: hex(input.panel),
    rail: hex(input.rail),
  };
  if (!theme.accent && !theme.bg && !theme.panel && !theme.rail) return null;
  return theme;
}

// ---------- Microsoft hesap deposu (çoklu hesap) ----------
function readAccounts() {
  const accountsPath = getAccountsPath();
  try {
    if (fs.existsSync(accountsPath)) {
      const parsed = JSON.parse(fs.readFileSync(accountsPath, 'utf-8'));
      const list = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.accounts) ? parsed.accounts : [];
      return list
        .filter((a) => a && typeof a.refreshToken === 'string' && a.refreshToken)
        .map((a) => ({
          id: String(a.id || a.uuid || makeId()),
          uuid: String(a.uuid || a.id || ''),
          name: String(a.name || 'Oyuncu'),
          refreshToken: a.refreshToken,
          savedAt: a.savedAt || null,
        }));
    }

    // Eski sürümden tek hesaplı token dosyasını taşı
    const legacyPath = getMicrosoftTokenPath();
    if (fs.existsSync(legacyPath)) {
      const legacy = JSON.parse(fs.readFileSync(legacyPath, 'utf-8'));
      if (legacy && typeof legacy.refreshToken === 'string' && legacy.refreshToken) {
        const migrated = [
          {
            id: String(legacy.uuid || makeId()),
            uuid: String(legacy.uuid || ''),
            name: String(legacy.name || 'Oyuncu'),
            refreshToken: legacy.refreshToken,
            savedAt: legacy.savedAt || new Date().toISOString(),
          },
        ];
        writeAccounts(migrated);
        return migrated;
      }
    }
  } catch (err) {
    console.error('Microsoft accounts read error:', err);
  }
  return [];
}

function writeAccounts(accounts) {
  const accountsPath = getAccountsPath();
  fs.mkdirSync(path.dirname(accountsPath), { recursive: true });
  fs.writeFileSync(accountsPath, JSON.stringify(accounts, null, 2), { encoding: 'utf-8', mode: 0o600 });
}

function findAccount(identifier) {
  if (!identifier) return null;
  const key = String(identifier);
  return readAccounts().find((a) => a.id === key || a.uuid === key) || null;
}

function publicAccount(account) {
  if (!account) return null;
  return { id: account.id, uuid: account.uuid || account.id, name: account.name };
}

function upsertMicrosoftAccount(result) {
  const accounts = readAccounts();
  const uuid = String(result.uuid || '');
  const id = uuid || String(result.id || makeId());
  const entry = {
    id,
    uuid,
    name: String(result.name || 'Oyuncu'),
    refreshToken: result.refreshToken,
    savedAt: new Date().toISOString(),
  };
  const idx = accounts.findIndex((a) => (uuid && a.uuid === uuid) || a.id === id || a.name === entry.name);
  if (idx >= 0) accounts[idx] = { ...accounts[idx], ...entry };
  else accounts.push(entry);
  writeAccounts(accounts);
  return entry;
}

function updateStoredToken(identifier, refreshToken, name) {
  const accounts = readAccounts();
  const idx = accounts.findIndex((a) => a.id === identifier || a.uuid === identifier);
  if (idx >= 0) {
    accounts[idx].refreshToken = refreshToken;
    if (name) accounts[idx].name = name;
    accounts[idx].savedAt = new Date().toISOString();
    writeAccounts(accounts);
  }
}

function removeMicrosoftAccount(identifier) {
  const accounts = readAccounts();
  const next = accounts.filter((a) => a.id !== identifier && a.uuid !== identifier);
  writeAccounts(next);
  return next;
}

function accountStatus() {
  const config = loadConfig();
  const accounts = readAccounts();
  let active = publicAccount(findAccount(config.microsoftAccount && (config.microsoftAccount.uuid || config.microsoftAccount.id)));
  if (!active && accounts.length) active = publicAccount(accounts[0]);
  return {
    accountType: config.accountType === 'microsoft' && accounts.length ? 'microsoft' : 'offline',
    microsoftAccount: config.accountType === 'microsoft' ? active : active || null,
    hasToken: accounts.length > 0,
    accounts: accounts.map(publicAccount),
    activeId: active ? active.id : null,
  };
}

// ---------- Ayarlar ----------
function loadConfig() {
  const defaults = getDefaultConfig();
  try {
    const configPath = getConfigPath();
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      const cfg = { ...defaults, ...parsed, stats: { ...defaults.stats, ...(parsed.stats || {}) } };
      if ((parsed.serverListVersion || 1) < SERVER_LIST_VERSION && Array.isArray(parsed.servers)) {
        cfg.servers = migrateServers(parsed.servers, parsed.serverListVersion || 1);
        cfg.serverListVersion = SERVER_LIST_VERSION;
      }
      if (cfg.javaPath === 'javaw' || cfg.javaPath === 'java') cfg.javaPath = '';
      if (cfg.version === '1.20.4' && !parsed.version) cfg.version = '1.20';
      // Eski kurulumlar sihirbazı tekrar görmesin; sihirbaz yalnızca ilk kurulumda açılır.
      if (parsed.onboarded === undefined) cfg.onboarded = true;
      // Boş bırakılmış eski ayarlar da resmî güncelleme adresini kullanır.
      if (!/^https?:\/\//i.test(String(cfg.updateUrl || '').trim())) cfg.updateUrl = OFFICIAL_UPDATE_URL;
      return cfg;
    }
  } catch (err) {
    console.error('Config load error:', err);
  }
  return defaults;
}

function sanitizeConfig(input = {}) {
  const base = loadConfig();
  const merged = { ...base, ...(input || {}) };
  const ms = merged.microsoftAccount;
  const microsoftAccount =
    merged.accountType === 'microsoft' &&
    ms &&
    typeof ms === 'object' &&
    String(ms.name || '').trim()
      ? { name: String(ms.name).trim(), uuid: String(ms.uuid || ms.id || '') }
      : null;

  const servers = (Array.isArray(merged.servers) ? merged.servers : defaultServers())
    .slice(0, 50)
    .map((s) => {
      if (!s || typeof s !== 'object') return null;
      const host = String(s.host || '').trim();
      if (!host) return null;
      const port = parseInt(s.port, 10);
      return {
        id: String(s.id || makeId()),
        name: String(s.name || host).trim().slice(0, 48),
        host: host.slice(0, 255),
        port: Number.isFinite(port) ? Math.max(1, Math.min(65535, port)) : 25565,
      };
    })
    .filter(Boolean);

  const rawStats = merged.stats && typeof merged.stats === 'object' ? merged.stats : {};
  const num = (value) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };

  return {
    username: String(merged.username || '').trim(),
    accountType: merged.accountType === 'microsoft' ? 'microsoft' : 'offline',
    microsoftAccount,
    version: String(merged.version || '1.20'),
    favorites: Array.isArray(merged.favorites)
      ? [...new Set(merged.favorites.filter(id => typeof id === 'string' && id.length <= 128))] : [],
    presets: Array.isArray(merged.presets) ? merged.presets.filter(p =>
      p && typeof p.name === 'string' && p.name.trim() && p.name.length <= 32 &&
      typeof p.version === 'string' && p.version.length <= 128 &&
      ['vanilla','fabric','forge'].includes(p.modLoader) &&
      Number.isInteger(p.ram) && p.ram >= 1024 && p.ram <= 8192
    ).map(({name, version, modLoader, ram}) => ({name, version, modLoader, ram})) : [],
    ram: Math.max(1024, Math.min(16384, Number(merged.ram) || 2048)),
    gameDir: String(merged.gameDir || getDefaultConfig().gameDir).trim(),
    javaPath: String(merged.javaPath || '').trim(),
    keepOpen: !!merged.keepOpen,
    turkish: merged.turkish !== false,
    theme: ['blue', 'green', 'purple', 'crimson', 'custom'].includes(merged.theme) ? merged.theme : 'blue',
    language: merged.language === 'en' ? 'en' : 'tr',
    modLoader: ['vanilla', 'fabric', 'forge'].includes(merged.modLoader) ? merged.modLoader : 'vanilla',
    skinModel: merged.skinModel === 'slim' ? 'slim' : 'classic',
    servers,
    serverListVersion: SERVER_LIST_VERSION,
    stats: {
      launches: Math.floor(num(rawStats.launches)),
      playtimeMs: Math.floor(num(rawStats.playtimeMs)),
      lastSessionMs: Math.floor(num(rawStats.lastSessionMs)),
      firstPlayed: rawStats.firstPlayed ? String(rawStats.firstPlayed) : null,
    },
    updateUrl: /^https?:\/\//i.test(String(merged.updateUrl || '').trim())
      ? String(merged.updateUrl).trim()
      : OFFICIAL_UPDATE_URL,
    autoUpdateCheck: merged.autoUpdateCheck !== false,
    updateChannel: merged.updateChannel === 'beta' ? 'beta' : 'stable',
    autoBackupBeforeLaunch: !!merged.autoBackupBeforeLaunch,
    jvmArgs: sanitizeJvmArgs(merged.jvmArgs),
    customTheme: sanitizeCustomTheme(merged.customTheme),
    onboarded: !!merged.onboarded,
    lastPlayed: merged.lastPlayed ? String(merged.lastPlayed) : null,
  };
}

function saveConfig(input) {
  try {
    const configPath = getConfigPath();
    const config = sanitizeConfig(input);
    fs.mkdirSync(path.dirname(configPath), { recursive: true });
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf-8');
    return { ok: true, config };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

function createWindow() {
  const iconPath = path.join(__dirname, '..', 'assets', 'icon.ico');
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  mainWindow = new BrowserWindow({
    width: Math.min(1520, Math.round(width * 0.9)),
    height: Math.min(940, Math.round(height * 0.9)),
    minWidth: 960,
    minHeight: 620,
    frame: false,
    backgroundColor: '#0a1628',
    title: 'EZ LAUNCHER',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload);
}

// ---------- 3.2: İkinci Ekran, P2P paylaşım, anı galerisi, oturum raporu ----------
const companionHub = companion.createHub({
  userData: app.getPath('userData'),
  onState: (state) => sendToRenderer('companion:update', state),
  onStatus: (status) => sendToRenderer('companion:status', status),
  onNotes: (notes) => sendToRenderer('companion:notes', notes),
  getSessions: () => session.listSessions(app.getPath('userData'), 10),
});

const galleryStore = galleryModule.createGallery({
  userData: app.getPath('userData'),
  getConfig: () => loadConfig(),
  getSessions: () => session.listSessions(app.getPath('userData')),
  getDefaultGameDir: () => path.join(os.homedir(), 'AppData', 'Roaming', '.minecraft'),
});

const tunnelBridge = new TunnelBridge();
const lanWatcher = new LanWatcher({
  onDetected: (info) => sendToRenderer('lan:detected', info),
  onReset: () => sendToRenderer('lan:reset', {}),
});

app.setAppUserModelId('com.erenzeka.launcher');

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createWindow();
  companionHub.start().catch((err) => console.error('Companion server error:', err));

  const config = loadConfig();
  if (config.updateUrl && config.autoUpdateCheck) {
    setTimeout(async () => {
      try {
        const result = await extras.checkUpdate(effectiveUpdateUrl(config), APP_VERSION);
        sendToRenderer('update:available', result);
      } catch (err) {
        sendToRenderer('update:error', { error: extras.describeHttpError(err) });
      }
    }, 5000);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  try { companionHub.stop(); } catch { /* yok say */ }
  try { tunnelBridge.stopAll(); } catch { /* yok say */ }
  try { lanWatcher.stop(false); } catch { /* yok say */ }
});

// ---------- IPC: Config & pencere ----------
ipcMain.handle('app:version', () => ({ version: APP_VERSION }));
ipcMain.handle('app:mode', () => ({ portable: isPortableBuild, path: process.execPath }));

ipcMain.handle('config:get', () => loadConfig());
ipcMain.handle('config:save', (_event, config) => saveConfig(config));

const skinDraftPath = () => path.join(app.getPath('userData'), 'skin-draft.png');
ipcMain.handle('skin:steve', () => readSteve(loadConfig()));
ipcMain.handle('skin:template', (_event, template) => readTemplate(loadConfig(), template));
ipcMain.handle('skin:applied', () => {
  const {gameDir,username,accountType} = loadConfig();
  if (accountType !== 'offline' || !/^[A-Za-z0-9_]{3,16}$/.test(username)) return null;
  const file = path.join(gameDir,'CustomSkinLoader','ErenZeka','skins',`${username}.png`);
  if (!fs.existsSync(file) || fs.statSync(file).size > 131072) return null;
  let model = 'classic';
  try {
    const extra = JSON.parse(fs.readFileSync(path.join(gameDir,'CustomSkinLoader','ExtraList','ErenZeka.json'),'utf8'));
    if (extra.model === 'slim') model = 'slim';
  } catch { /* Default to the classic model. */ }
  return {username,bytes:fs.readFileSync(file),model};
});
ipcMain.handle('skin:load', () => {
  const file = skinDraftPath();
  return fs.existsSync(file) ? fs.readFileSync(file) : null;
});
function skinBytes(data) {
  const prefix = 'data:image/png;base64,';
  if (typeof data !== 'string' || data.length > 131072 || !data.startsWith(prefix)) throw Error('Invalid PNG');
  const bytes = Buffer.from(data.slice(prefix.length), 'base64');
  if (bytes.length < 33 || bytes.toString('hex',0,8) !== '89504e470d0a1a0a' ||
      bytes.readUInt32BE(16) !== 64 || bytes.readUInt32BE(20) !== 64) throw Error('Expected 64x64 PNG');
  return bytes;
}
ipcMain.handle('skin:save', async (event, data, draft) => {
  const bytes = skinBytes(data);
  if (draft === true) {
    fs.writeFileSync(skinDraftPath(), bytes);
    return true;
  }
  const result = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
    defaultPath: path.join(app.getPath('pictures'), 'EZ-Launcher-Skin.png'),
    filters: [{ name:'PNG', extensions:['png'] }],
  });
  if (result.canceled || !result.filePath) return false;
  if (path.extname(result.filePath).toLowerCase() !== '.png') throw Error('Expected .png');
  await fs.promises.writeFile(result.filePath, bytes);
  return true;
});

let applyingSkin = false;
ipcMain.handle('skin:apply', async (_event, data, target) => {
  if (applyingSkin || launchState.launching || launchState.running) return {error:'skinBusy'};
  applyingSkin = true;
  try {
    const config = loadConfig();
    const bytes = skinBytes(data);
    if (target?.type !== config.accountType) return {error:'skinAccountChanged'};
    if (config.accountType === 'microsoft') {
      const account = findAccount(config.microsoftAccount?.uuid);
      if (!account || account.uuid !== target.uuid) return {error:'skinLoginNeeded'};
      const auth = await getMicrosoftAuthorization({refreshToken:account.refreshToken});
      if (auth.uuid !== account.uuid) return {error:'skinAccountChanged'};
      if (auth.refreshToken) updateStoredToken(account.id,auth.refreshToken,auth.name);
      await uploadSkin(auth.authorization.access_token,bytes,target.model);
      return {ok:true, name:auth.name, online:true, model:target.model === 'slim' ? 'slim' : 'classic'};
    }
    if (config.username !== target.name || config.version !== target.version || config.modLoader !== target.loader ||
        (config.skinModel || 'classic') !== (target.model || 'classic')) {
      return {error:'skinAccountChanged'};
    }
    await applyLocalSkin(config,bytes);
    return {ok:true, name:config.username, online:false, model:config.skinModel || 'classic'};
  } catch (err) {
    const known = ['skinUnsupported','skinLoaderNeeded','skinModConflict','skinModFailed',
      'usernameInvalid','skinLoginNeeded','skinUploadFailed'];
    return {error:known.includes(err.message) ? err.message :
      target?.type === 'microsoft' ? 'skinUploadFailed' : 'skinModFailed'};
  } finally { applyingSkin = false; }
});

// ---------- IPC: Yedekleme, tanılama ve sunucu durumu ----------
ipcMain.handle('backup:create', async (event) => {
  const config = loadConfig();
  const stamp = new Date().toISOString().slice(0, 16).replace('T', '-').replace(':', '');
  const result = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
    title: config.language === 'en' ? 'Save launcher backup' : 'Launcher yedeğini kaydet',
    defaultPath: path.join(app.getPath('documents'), `EZ-Launcher-Yedek-${stamp}.zip`),
    filters: [{ name: 'ZIP', extensions: ['zip'] }],
  });
  if (result.canceled || !result.filePath) return { ok: false, canceled: true };
  const dest = path.extname(result.filePath).toLowerCase() === '.zip' ? result.filePath : `${result.filePath}.zip`;
  try {
    return backup.createBackup({ config, userData: app.getPath('userData'), dest });
  } catch (err) {
    const known = ['backupEmpty', 'backupTooLarge'];
    return { ok: false, error: known.includes(err.message) ? err.message : err.message };
  }
});

ipcMain.handle('backup:restore', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const config = loadConfig();
  const en = config.language === 'en';
  const picked = await dialog.showOpenDialog(win, {
    title: en ? 'Choose launcher backup' : 'Launcher yedeğini seç',
    properties: ['openFile'],
    filters: [{ name: 'ZIP', extensions: ['zip'] }],
  });
  if (picked.canceled || !picked.filePaths[0]) return { ok: false, canceled: true };
  try {
    const info = backup.inspectBackup(picked.filePaths[0]);
    if (!info.files) return { ok: false, error: 'backupInvalid' };
    const answer = await dialog.showMessageBox(win, {
      type: 'warning',
      title: en ? 'Restore backup?' : 'Yedek geri yüklensin mi?',
      message: en ? 'Existing files with the same names will be replaced.' : 'Aynı ada sahip mevcut dosyalar değiştirilecek.',
      detail: en
        ? `${info.files} files will be restored (${Math.round(info.bytes / 1024)} KB).`
        : `${info.files} dosya geri yüklenecek (${Math.round(info.bytes / 1024)} KB).`,
      buttons: en ? ['Restore', 'Cancel'] : ['Geri yükle', 'Vazgeç'],
      defaultId: 1,
      cancelId: 1,
      noLink: true,
    });
    if (answer.response !== 0) return { ok: false, canceled: true };
    return backup.restoreBackup({
      file: picked.filePaths[0],
      config,
      userData: app.getPath('userData'),
      applyConfig: (restored) => {
        const current = loadConfig();
        saveConfig({
          ...current,
          ...restored,
          accountType: current.accountType,
          microsoftAccount: current.microsoftAccount,
          stats: { ...current.stats, ...(restored.stats || {}) },
        });
      },
    });
  } catch (err) {
    return { ok: false, error: err.message || 'backupInvalid' };
  }
});

// ---------- IPC: Araçlar (doğrulama, dünyalar, paketler, Java, skin, bildirim) ----------
ipcMain.handle('tools:verifyVersion', async (event, { version } = {}) => {
  const config = loadConfig();
  try {
    const target = version || config.version;
    const result = await tools.verifyVersion({
      gameDir: config.gameDir,
      version: target,
      customVersionId: config.modLoader === 'fabric' ? `fabric-${target}` : null,
      manifestCache: path.join(app.getPath('userData'), 'version-manifest-cache.json'),
      onProgress: (data) => {
        if (!event.sender.isDestroyed()) event.sender.send('tools:progress', data || {});
      },
    });
    return { ok: true, ...result };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('worlds:list', () => {
  try {
    return { ok: true, worlds: tools.listWorlds(loadConfig().gameDir) };
  } catch (err) {
    return { ok: false, error: err.message, worlds: [] };
  }
});

ipcMain.handle('worlds:backup', (_event, { folder } = {}) => {
  try {
    return tools.backupWorld({
      gameDir: loadConfig().gameDir,
      folder,
      destDir: path.join(app.getPath('userData'), 'backups', 'worlds'),
    });
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('worlds:clone', (_event, { folder, newName } = {}) => {
  try {
    return tools.cloneWorld({ gameDir: loadConfig().gameDir, folder, newName });
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('worlds:delete', (_event, { folder } = {}) => {
  try {
    return tools.deleteWorld({ gameDir: loadConfig().gameDir, folder });
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('worlds:open', async (_event, folder) => {
  const dir = path.join(loadConfig().gameDir, 'saves', String(folder || ''));
  const err = await shell.openPath(dir);
  return err ? { ok: false, error: err } : { ok: true };
});

ipcMain.handle('worlds:openFolder', async () => {
  const dir = path.join(loadConfig().gameDir, 'saves');
  fs.mkdirSync(dir, { recursive: true });
  const err = await shell.openPath(dir);
  return err ? { ok: false, error: err } : { ok: true };
});

ipcMain.handle('content:list', (_event, { kind } = {}) => {
  try {
    return { ok: true, packs: tools.listContentPacks(loadConfig().gameDir, kind) };
  } catch (err) {
    return { ok: false, error: err.message, packs: [] };
  }
});

ipcMain.handle('content:toggle', (_event, { kind, name } = {}) => {
  try {
    return { ok: true, ...tools.toggleContentPack({ gameDir: loadConfig().gameDir, kind, name }) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('content:delete', (_event, { kind, name } = {}) => {
  try {
    return { ok: true, ...tools.deleteContentPack({ gameDir: loadConfig().gameDir, kind, name }) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('content:openFolder', async (_event, { kind } = {}) => {
  const dir = path.join(loadConfig().gameDir, kind === 'shader' ? 'shaderpacks' : 'resourcepacks');
  fs.mkdirSync(dir, { recursive: true });
  const err = await shell.openPath(dir);
  return err ? { ok: false, error: err } : { ok: true };
});

ipcMain.handle('modpack:export', async (event, { name } = {}) => {
  const config = loadConfig();
  const safeName = String(name || 'EZ-LAUNCHER-Modpack').replace(/[<>:"/\\|?*]/g, '_').trim() || 'EZ-LAUNCHER-Modpack';
  const picked = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
    title: config.language === 'en' ? 'Export mod pack' : 'Mod paketini dışa aktar',
    defaultPath: path.join(app.getPath('documents'), `${safeName}.mrpack`),
    filters: [{ name: 'Modrinth mod pack', extensions: ['mrpack'] }, { name: 'ZIP', extensions: ['zip'] }],
  });
  if (picked.canceled || !picked.filePath) return { ok: false, canceled: true };
  try {
    return tools.exportModpack({
      gameDir: config.gameDir,
      name: safeName,
      version: config.version,
      dest: picked.filePath,
    });
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('java:list', () => {
  try {
    return { ok: true, runtimes: tools.listJavaRuntimes(path.join(app.getPath('userData'), 'runtime')) };
  } catch (err) {
    return { ok: false, error: err.message, runtimes: [] };
  }
});

ipcMain.handle('java:delete', (_event, { name } = {}) => {
  try {
    return tools.deleteJavaRuntime({ runtimeDir: path.join(app.getPath('userData'), 'runtime'), name });
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('java:open', async () => {
  const dir = path.join(app.getPath('userData'), 'runtime');
  fs.mkdirSync(dir, { recursive: true });
  const err = await shell.openPath(dir);
  return err ? { ok: false, error: err } : { ok: true };
});

ipcMain.handle('java:ensure', async (event, { version } = {}) => {
  const config = loadConfig();
  const send = (channel, payload) => {
    if (!event.sender.isDestroyed()) event.sender.send(channel, payload);
  };
  try {
    const major = await requiredJavaMajor({
      gameDir: config.gameDir,
      version: version || config.version,
      customVersionId: null,
      onLog: (line) => send('launch:log', String(line)),
    });
    const exe = await ensureJava({
      major,
      runtimeDir: path.join(app.getPath('userData'), 'runtime'),
      customJavaPath: config.javaPath,
      onProgress: (payload) => send('launch:progress', payload),
      onLog: (line) => send('launch:log', String(line)),
    });
    return { ok: true, exe, major };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('skinLibrary:list', () => {
  try {
    return { ok: true, skins: tools.listSkinLibrary(app.getPath('userData')) };
  } catch (err) {
    return { ok: false, error: err.message, skins: [] };
  }
});

ipcMain.handle('skinLibrary:read', (_event, name) => {
  try {
    return { ok: true, dataUrl: tools.readSkinLibrary(app.getPath('userData'), name) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('skinLibrary:save', (_event, { name, dataUrl } = {}) => {
  try {
    return { ok: true, ...tools.saveSkinLibrary({ userData: app.getPath('userData'), name, dataUrl }) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('skinLibrary:delete', (_event, name) => {
  try {
    return { ok: true, ...tools.deleteSkinLibrary({ userData: app.getPath('userData'), name }) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('notifications:get', async () => {
  const url = new URL('/launcher/notifications.json', OFFICIAL_UPDATE_URL).toString();
  return tools.fetchNotifications({
    url,
    cachePath: path.join(app.getPath('userData'), 'notifications-cache.json'),
  });
});

// ---------- IPC: Galeri, günlükler, otomatik yedekler, mod güncellemeleri ----------
ipcMain.handle('screenshots:list', () => {
  try {
    const shots = tools.listScreenshots(loadConfig().gameDir).map((shot) => {
      let thumb = null;
      try {
        const image = nativeImage.createFromPath(shot.path);
        if (!image.isEmpty()) {
          thumb = `data:image/jpeg;base64,${image.resize({ width: 360, quality: 'good' }).toJPEG(78).toString('base64')}`;
        }
      } catch { /* Küçük resim oluşturulamadı. */ }
      return { name: shot.name, size: shot.size, modifiedAt: shot.modifiedAt, thumb };
    });
    return { ok: true, screenshots: shots, folder: path.join(loadConfig().gameDir, 'screenshots') };
  } catch (err) {
    return { ok: false, error: err.message, screenshots: [] };
  }
});

ipcMain.handle('screenshots:read', (_event, { name } = {}) => {
  try {
    const file = tools.screenshotFile(loadConfig().gameDir, name);
    if (fs.statSync(file).size > 25 * 1024 * 1024) throw new Error('Dosya çok büyük.');
    const mime = /\.jpe?g$/i.test(file) ? 'image/jpeg' : 'image/png';
    return { ok: true, dataUrl: `data:${mime};base64,${fs.readFileSync(file).toString('base64')}` };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('screenshots:delete', (_event, { name } = {}) => {
  try {
    return tools.deleteScreenshot({ gameDir: loadConfig().gameDir, name });
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('screenshots:open', async (_event, name) => {
  try {
    const file = tools.screenshotFile(loadConfig().gameDir, name);
    const err = await shell.openPath(file);
    return err ? { ok: false, error: err } : { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('screenshots:openFolder', async () => {
  const dir = path.join(loadConfig().gameDir, 'screenshots');
  fs.mkdirSync(dir, { recursive: true });
  const err = await shell.openPath(dir);
  return err ? { ok: false, error: err } : { ok: true };
});

ipcMain.handle('logs:list', () => {
  try {
    return { ok: true, ...tools.listLogs(loadConfig().gameDir) };
  } catch (err) {
    return { ok: false, error: err.message, latest: null, crashes: [] };
  }
});

ipcMain.handle('logs:read', (_event, { kind, name } = {}) => {
  try {
    return tools.readLog({ gameDir: loadConfig().gameDir, kind, name });
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('logs:openFolder', async () => {
  const dir = path.join(loadConfig().gameDir, 'logs');
  if (!fs.existsSync(dir)) return { ok: false, error: 'logMissing' };
  const err = await shell.openPath(dir);
  return err ? { ok: false, error: err } : { ok: true };
});

ipcMain.handle('backup:listAuto', () => {
  try {
    return { ok: true, backups: tools.listAutoBackups(app.getPath('userData')) };
  } catch (err) {
    return { ok: false, error: err.message, backups: [] };
  }
});

ipcMain.handle('backup:restoreAuto', (_event, { name } = {}) => {
  try {
    return tools.restoreAutoBackup({
      gameDir: loadConfig().gameDir,
      userData: app.getPath('userData'),
      name,
    });
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('backup:deleteAuto', (_event, { name } = {}) => {
  try {
    return tools.deleteAutoBackup({ userData: app.getPath('userData'), name });
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('modpack:import', async (event) => {
  const config = loadConfig();
  const picked = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
    title: config.language === 'en' ? 'Import mod pack' : 'Mod paketi içe aktar',
    properties: ['openFile'],
    filters: [{ name: 'Modrinth mod pack', extensions: ['mrpack', 'zip'] }],
  });
  if (picked.canceled || !picked.filePaths[0]) return { ok: false, canceled: true };
  try {
    return await tools.importModpack({
      gameDir: config.gameDir,
      zipPath: picked.filePaths[0],
      onProgress: (payload) => {
        if (!event.sender.isDestroyed()) event.sender.send('tools:progress', payload || {});
      },
    });
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('mods:checkUpdates', async (event) => {
  const config = loadConfig();
  try {
    const result = await extras.checkModUpdates({
      gameDir: config.gameDir,
      mcVersion: config.version,
      loader: config.modLoader === 'forge' ? 'forge' : 'fabric',
      onProgress: (payload) => {
        if (!event.sender.isDestroyed()) event.sender.send('mods:progress', payload || {});
      },
    });
    return { ok: true, ...result };
  } catch (err) {
    return { ok: false, error: extras.describeHttpError(err), updates: [] };
  }
});

ipcMain.handle('mods:applyUpdate', async (event, { update } = {}) => {
  const config = loadConfig();
  try {
    return await extras.applyModUpdate({
      gameDir: config.gameDir,
      update,
      onProgress: (payload) => {
        if (!event.sender.isDestroyed()) event.sender.send('mods:progress', payload || {});
      },
    });
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('diag:get', (_event, rendererLog) => {
  const data = diagnostics.gather({
    config: loadConfig(),
    userData: app.getPath('userData'),
    appVersion: APP_VERSION,
    portable: isPortableBuild,
    rendererLog,
  });
  return { ...data, report: diagnostics.reportText(data) };
});

ipcMain.handle('diag:copy', (_event, text) => {
  clipboard.writeText(String(text || '').slice(0, 200000));
  return { ok: true };
});

ipcMain.handle('diag:save', async (event, text) => {
  const config = loadConfig();
  const stamp = new Date().toISOString().slice(0, 16).replace('T', '-').replace(':', '');
  const result = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
    title: config.language === 'en' ? 'Save diagnostic report' : 'Tanılama raporunu kaydet',
    defaultPath: path.join(app.getPath('documents'), `EZ-Launcher-Tani-${stamp}.txt`),
    filters: [{ name: 'Text', extensions: ['txt'] }],
  });
  if (result.canceled || !result.filePath) return { ok: false, canceled: true };
  await fs.promises.writeFile(result.filePath, String(text || ''), 'utf8');
  return { ok: true, path: result.filePath };
});

ipcMain.handle('diag:open-logs', async () => {
  const dir = path.join(loadConfig().gameDir, 'logs');
  if (!fs.existsSync(dir)) return { ok: false, error: 'logMissing' };
  const err = await shell.openPath(dir);
  return err ? { ok: false, error: err } : { ok: true };
});

ipcMain.handle('server:pingAll', async (_event, servers) => {
  try {
    return { ok: true, results: await serverping.pingAll(servers) };
  } catch (err) {
    return { ok: false, error: err.message || 'pingFail' };
  }
});

ipcMain.handle('window:minimize', (event) => {
  BrowserWindow.fromWebContents(event.sender)?.minimize();
});
ipcMain.handle('window:toggleMaximize', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win?.isMaximized()) win.unmaximize();
  else win?.maximize();
});
ipcMain.handle('window:close', (event) => {
  BrowserWindow.fromWebContents(event.sender)?.close();
});

ipcMain.handle('dialog:selectGameDir', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const result = await dialog.showOpenDialog(win, {
    title: 'Minecraft Klasörünü Seç',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (result.canceled || !result.filePaths[0]) return null;
  return result.filePaths[0];
});

ipcMain.handle('dialog:selectJava', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const result = await dialog.showOpenDialog(win, {
    title: 'Java Executable Seç (javaw.exe / java.exe)',
    properties: ['openFile'],
    filters: [
      { name: 'Java Executables', extensions: ['exe'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  });
  if (result.canceled || !result.filePaths[0]) return null;
  return result.filePaths[0];
});

ipcMain.handle('shell:openPath', async (_event, targetPath) => {
  if (!targetPath) return { ok: false, error: 'Path empty' };
  const err = await shell.openPath(targetPath);
  return err ? { ok: false, error: err } : { ok: true };
});

// ---------- IPC: Sürümler ----------
ipcMain.handle('versions:list', async (_event, gameDir) => {
  const rootDir = gameDir || getDefaultConfig().gameDir;
  const versionsDir = path.join(rootDir, 'versions');
  const installedMap = new Map();

  try {
    if (fs.existsSync(versionsDir)) {
      const entries = fs.readdirSync(versionsDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const jsonPath = path.join(versionsDir, entry.name, `${entry.name}.json`);
        const jarPath = path.join(versionsDir, entry.name, `${entry.name}.jar`);
        if (fs.existsSync(jsonPath) && fs.existsSync(jarPath)) {
          installedMap.set(entry.name, {
            id: entry.name,
            installed: true,
            type: /^fabric-/.test(entry.name) ? 'fabric' : 'local',
          });
        }
      }
    }
  } catch (err) {
    console.error('Version scan error:', err);
  }

  // Tüm Minecraft sürümleri (yayınlar + snapshot'lar) Mojang manifest'inden gelir.
  // İnternet yoksa kaydedilmiş cache, o da yoksa gömülü yayın listesi kullanılır.
  const manifest = await extras.fetchVersionManifest(
    path.join(app.getPath('userData'), 'version-manifest-cache.json')
  );

  const map = new Map();
  for (const v of manifest) {
    map.set(v.id, { id: v.id, installed: false, type: v.type, remote: true });
  }
  for (const v of installedMap.values()) {
    map.set(v.id, { ...v, ...map.get(v.id), installed: true });
  }
  return Array.from(map.values());
});

// ---------- IPC: Çoklu Microsoft hesabı ----------
ipcMain.handle('account:microsoftStatus', () => accountStatus());
ipcMain.handle('account:list', () => ({ ok: true, accounts: accountStatus().accounts }));

ipcMain.handle('account:microsoftLogin', async (event) => {
  if (microsoftLoginBusy) {
    return { ok: false, error: 'Microsoft giriş penceresi zaten açık.' };
  }
  const sender = event.sender;
  const sendLog = (line) => {
    if (!sender.isDestroyed()) sender.send('launch:log', String(line));
  };
  const win = BrowserWindow.fromWebContents(sender);

  microsoftLoginBusy = true;
  try {
    sendLog('[Microsoft] Microsoft hesabı ile giriş başlatıldı...');
    const result = await loginMicrosoft({ parentWindow: win, onLog: sendLog });
    const entry = upsertMicrosoftAccount(result);
    const config = sanitizeConfig({
      ...loadConfig(),
      accountType: 'microsoft',
      microsoftAccount: { name: entry.name, uuid: entry.uuid || entry.id },
    });
    saveConfig(config);
    sendLog(`[Microsoft] Giriş başarılı: ${entry.name}`);
    return {
      ok: true,
      accountType: 'microsoft',
      microsoftAccount: { name: entry.name, uuid: entry.uuid || entry.id },
      accounts: accountStatus().accounts,
    };
  } catch (err) {
    const message = err && err.message ? err.message : String(err);
    sendLog(`[Microsoft] Giriş başarısız: ${message}`);
    return { ok: false, error: message };
  } finally {
    microsoftLoginBusy = false;
  }
});

ipcMain.handle('account:switch', async (_event, identifier) => {
  const account = findAccount(identifier);
  if (!account) return { ok: false, error: 'Hesap bulunamadı.' };
  const config = sanitizeConfig({
    ...loadConfig(),
    accountType: 'microsoft',
    microsoftAccount: { name: account.name, uuid: account.uuid || account.id },
  });
  saveConfig(config);
  return { ok: true, status: accountStatus() };
});

ipcMain.handle('account:remove', async (_event, identifier) => {
  if (launchState.running || launchState.launching) {
    return { ok: false, error: 'Oyun çalışırken hesap kaldırılamaz.' };
  }
  const accounts = removeMicrosoftAccount(identifier);
  const config = loadConfig();
  const isActive =
    config.microsoftAccount &&
    (config.microsoftAccount.uuid === identifier || config.microsoftAccount.id === identifier);
  let next = { ...config };
  if (isActive) {
    if (accounts.length) {
      next.accountType = 'microsoft';
      next.microsoftAccount = {
        name: accounts[0].name,
        uuid: accounts[0].uuid || accounts[0].id,
      };
    } else {
      next.accountType = 'offline';
      next.microsoftAccount = null;
    }
  }
  saveConfig(next);
  return { ok: true, status: accountStatus() };
});

ipcMain.handle('account:microsoftLogout', async () => {
  const status = accountStatus();
  if (!status.activeId) return { ok: true, status: accountStatus() };
  const accounts = removeMicrosoftAccount(status.activeId);
  const config = loadConfig();
  if (accounts.length) {
    config.accountType = 'microsoft';
    config.microsoftAccount = { name: accounts[0].name, uuid: accounts[0].uuid || accounts[0].id };
  } else {
    config.accountType = 'offline';
    config.microsoftAccount = null;
  }
  saveConfig(config);
  return { ok: true, status: accountStatus() };
});

// ---------- IPC: Oyun ayarları / modlar / güncelleme ----------
ipcMain.handle('gameOptions:get', async (_event, gameDir) => {
  return extras.readGameOptions(gameDir || loadConfig().gameDir);
});

ipcMain.handle('gameOptions:save', async (_event, { gameDir, updates }) => {
  return extras.writeGameOptions(gameDir || loadConfig().gameDir, updates || {});
});

ipcMain.handle('mods:list', async (_event, gameDir) => {
  try {
    return { ok: true, mods: extras.listMods(gameDir || loadConfig().gameDir) };
  } catch (err) {
    return { ok: false, error: err.message, mods: [] };
  }
});

ipcMain.handle('mods:toggle', async (event, { gameDir, name }) => {
  try {
    return { ok: true, ...extras.toggleMod(gameDir || loadConfig().gameDir, name) };
  } catch (err) {
    event.sender.send('mods:error', { error: err.message });
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('mods:delete', async (_event, { gameDir, name }) => {
  try {
    return { ok: true, ...extras.deleteMod(gameDir || loadConfig().gameDir, name) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('mods:openFolder', async (_event, gameDir) => {
  const dir = extras.ensureModsDir(gameDir || loadConfig().gameDir);
  const err = await shell.openPath(dir);
  return err ? { ok: false, error: err } : { ok: true, path: dir };
});

ipcMain.handle('modrinth:search', async (_event, { query, mcVersion, loader, projectType }) => {
  const config = loadConfig();
  try {
    const mods = await extras.searchModrinth({
      query,
      mcVersion: mcVersion || config.version,
      loader: loader || config.modLoader || 'fabric',
      projectType: projectType || 'mod',
      limit: 12,
    });
    return { ok: true, mods };
  } catch (err) {
    return { ok: false, error: extras.describeHttpError(err), mods: [] };
  }
});

ipcMain.handle('modrinth:install', async (event, { gameDir, projectId, mcVersion, loader, projectType }) => {
  const send = (payload) => {
    if (!event.sender.isDestroyed()) event.sender.send('mods:progress', payload);
  };
  const config = loadConfig();
  try {
    const result = await extras.installModrinthMod({
      gameDir: gameDir || config.gameDir,
      projectId,
      mcVersion: mcVersion || config.version,
      loader: loader || config.modLoader || 'fabric',
      projectType: projectType || 'mod',
      onProgress: send,
    });
    return { ok: true, ...result };
  } catch (err) {
    return { ok: false, error: extras.describeHttpError(err) };
  }
});

ipcMain.handle('loader:status', async (_event, { gameDir, mcVersion, loader }) => {
  const config = loadConfig();
  const root = gameDir || config.gameDir;
  const version = mcVersion || config.version;
  const type = loader || config.modLoader;
  if (type === 'fabric') {
    const customId = `fabric-${version}`;
    const profile = path.join(root, 'versions', customId, `${customId}.json`);
    return { ok: true, ready: fs.existsSync(profile), detail: customId };
  }
  if (type === 'forge') {
    const dir = path.join(root, 'forge', 'installers');
    let found = null;
    try {
      found = fs
        .readdirSync(dir)
        .find((f) => f.startsWith(`forge-${version}-`) && f.endsWith('-installer.jar'));
    } catch {
      found = null;
    }
    return { ok: true, ready: !!found, detail: found || '' };
  }
  return { ok: true, ready: true, detail: 'vanilla' };
});

ipcMain.handle('loader:install', async (event, { gameDir, mcVersion, loader }) => {
  const config = loadConfig();
  const root = gameDir || config.gameDir;
  const version = mcVersion || config.version;
  const send = (payload) => {
    if (!event.sender.isDestroyed()) event.sender.send('loader:progress', payload);
  };
  try {
    if (loader === 'fabric') {
      const result = await extras.installFabricLoader(root, version, send);
      return { ok: true, ...result };
    }
    if (loader === 'forge') {
      const result = await extras.installForge(root, version, send);
      return { ok: true, ...result };
    }
    return { ok: true, type: 'vanilla' };
  } catch (err) {
    return { ok: false, error: extras.describeHttpError(err) };
  }
});

ipcMain.handle('update:check', async (_event, url) => {
  const config = loadConfig();
  try {
    return await extras.checkUpdate(effectiveUpdateUrl(config, url), APP_VERSION);
  } catch (err) {
    return { ok: false, error: extras.describeHttpError(err) };
  }
});

ipcMain.handle('update:download', async (event, info) => {
  try {
    return await extras.downloadUpdateFile(info, (data) => {
      if (!event.sender.isDestroyed()) event.sender.send('update:progress', data || {});
    });
  } catch (err) {
    return { ok: false, error: extras.describeHttpError(err) };
  }
});

ipcMain.handle('update:apply', async (_event, { path: newFile }) => {
  if (!isPortableBuild) {
    if (!newFile || !/\.exe$/i.test(newFile) || !fs.existsSync(newFile)) {
      return { ok: false, error: 'Kurulum dosyası bulunamadı.' };
    }
    try {
      const batPath = path.join(os.tmpdir(), `eren-zeka-setup-${Date.now()}.cmd`);
      const script = [
        '@echo off',
        `powershell -NoProfile -WindowStyle Hidden -Command "$p=Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue; if($p){[void]$p.WaitForExit(15000)}"`,
        `start "" /WAIT "${newFile}" /S`,
        `del /f /q "${newFile}" >nul 2>&1`,
        `start "" "${process.execPath}"`,
        'del "%~f0" >nul 2>&1',
      ].join('\r\n');
      fs.writeFileSync(batPath, script, 'utf8');
      spawn('cmd.exe', ['/c', batPath], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
      setTimeout(() => app.quit(), 500);
      return { ok: true, mode: 'setup' };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }
  const exe = process.execPath;
  if (/electron(\.exe)?$/i.test(path.basename(exe))) {
    return { ok: false, error: 'Geliştirme modunda güncelleme uygulanamaz. Paketlenmiş EXE kullan.' };
  }
  try {
    const result = extras.applyUpdate(newFile, exe);
    setTimeout(() => app.quit(), 300);
    return { ok: true, ...result };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('stats:get', () => loadConfig().stats);

// ---------- IPC: İkinci Ekran (Companion) ----------
ipcMain.handle('companion:status', () => companionHub.getStatus());
ipcMain.handle('companion:state', () => companionHub.getState());
ipcMain.handle('companion:notes:get', () => companionHub.getNotes());
ipcMain.handle('companion:notes:save', (_event, notes) => companionHub.saveNotes(notes));
ipcMain.handle('companion:share', (_event, share) => companionHub.setShare(share));

// ---------- IPC: Anı Galerisi / Dünya Zaman Çizelgesi ----------
ipcMain.handle('gallery:list', () => galleryStore.list());
ipcMain.handle('gallery:thumb', (_event, payload) => galleryStore.thumb(payload || {}));
ipcMain.handle('gallery:read', (_event, payload) => galleryStore.read(payload || {}));
ipcMain.handle('gallery:saveNote', (_event, payload) => galleryStore.saveNote(payload || {}));
ipcMain.handle('gallery:delete', (_event, payload) => galleryStore.remove(payload || {}));
ipcMain.handle('gallery:open', async (_event, { id } = {}) => {
  try {
    const file = galleryStore.getPath(id);
    if (!file) return { ok: false, error: 'notFound' };
    const err = await shell.openPath(file);
    return err ? { ok: false, error: err } : { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// ---------- IPC: Oyun Sonu Raporu geçmişi ----------
ipcMain.handle('sessions:list', () => ({ ok: true, sessions: session.listSessions(app.getPath('userData')) }));

// ---------- IPC: LAN portu ve P2P tünel köprüsü ----------
ipcMain.handle('lan:get', () => lanWatcher.getStatus());

ipcMain.handle('tunnel:host-connect', (event, payload) => {
  try { return tunnelBridge.hostConnect(event.sender, payload || {}); }
  catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle('tunnel:host-send', (_event, payload) => {
  try { return tunnelBridge.hostSend(payload || {}); } catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle('tunnel:host-close', (_event, payload) => {
  try { return tunnelBridge.hostClose(payload && typeof payload === 'object' ? payload.id : payload); }
  catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle('tunnel:join-start', (event) => tunnelBridge.joinStart(event.sender));
ipcMain.handle('tunnel:join-send', (_event, payload) => {
  try { return tunnelBridge.joinSend(payload || {}); } catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle('tunnel:join-close', (_event, payload) => {
  try { return tunnelBridge.joinClose(payload && typeof payload === 'object' ? payload.id : payload); }
  catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle('tunnel:join-stop', () => tunnelBridge.joinStop());

// ---------- IPC: Tam ekran (Konsol Modu) ----------
ipcMain.handle('window:setFullScreen', (event, flag) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return { ok: false };
  win.setFullScreen(!!flag);
  return { ok: true, fullScreen: win.isFullScreen() };
});
ipcMain.handle('window:isFullScreen', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  return { ok: true, fullScreen: !!(win && win.isFullScreen()) };
});

// ---------- Yardımcılar ----------
function versionAtLeast(version, major, minor) {
  const parts = String(version || '').split(/[.-]/).map((n) => parseInt(n, 10) || 0);
  return parts[0] > major || (parts[0] === major && parts[1] >= minor);
}

function buildQuickPlay(server, version) {
  if (!server || typeof server !== 'object') return null;
  // Tek oyunculu dünyayı doğrudan açma (yalnızca Minecraft 1.20+ quickPlay destekler).
  if (server.type === 'singleplayer') {
    if (!versionAtLeast(version, 1, 20)) return null;
    const folder = String(server.identifier || '').trim();
    if (!folder || folder.length > 128 || folder === '.' || folder === '..' || /[\\/:*?"<>|]/.test(folder)) return null;
    return { type: 'singleplayer', identifier: folder };
  }
  if (!server.host) return null;
  const host = String(server.host).trim();
  if (!host) return null;
  const port = parseInt(server.port, 10) || 25565;
  const parts = String(version).split('.').map((n) => parseInt(n, 10) || 0);
  const is120Plus = parts[0] > 1 || (parts[0] === 1 && parts[1] >= 20);
  if (is120Plus) {
    return { type: 'multiplayer', identifier: port === 25565 ? host : `${host}:${port}` };
  }
  return { type: 'legacy', identifier: `${host}:${port}` };
}

function formatPlaytime(ms) {
  const minutes = Math.floor(ms / 60000);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours > 0) return `${hours}s ${rest}dk`;
  return `${rest}dk`;
}

// ---------- IPC: Gerçek Minecraft başlatma ----------
ipcMain.handle('game:launch', async (event, incomingConfig) => {
  if (applyingSkin) return {ok:false,error:'Skin uygulanıyor. İşlem tamamlandığında tekrar dene.'};
  const sender = event.sender;
  const send = (channel, payload) => {
    if (!sender.isDestroyed()) sender.send(channel, payload);
  };
  const sendProgress = (payload) => send('launch:progress', payload);
  const sendLog = (line) => send('launch:log', String(line));

  if (launchState.launching || launchState.running) {
    return {
      ok: false,
      error: launchState.running
        ? 'Minecraft zaten çalışıyor.'
        : 'Başlatma işlemi zaten devam ediyor. Lütfen bekle.',
    };
  }

  const quickPlayInput = incomingConfig && incomingConfig.quickPlay;
  const config = sanitizeConfig(incomingConfig);
  const isMicrosoft = config.accountType === 'microsoft';

  if (isMicrosoft) {
    const accounts = readAccounts();
    if (!accounts.length) {
      return {
        ok: false,
        error: 'Microsoft hesabıyla giriş yapılmamış. Önce "Microsoft ile Giriş Yap" butonuna bas.',
      };
    }
    const active = findAccount(config.microsoftAccount && (config.microsoftAccount.uuid || config.microsoftAccount.id)) || accounts[0];
    config.microsoftAccount = { name: active.name, uuid: active.uuid || active.id };
  } else {
    if (!config.username) return { ok: false, error: 'Kullanıcı adı boş olamaz.' };
    if (!/^[A-Za-z0-9_]{3,16}$/.test(config.username)) {
      return { ok: false, error: 'Kullanıcı adı 3-16 karakter olmalı (harf, rakam, alt çizgi).' };
    }
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(config.version)) {
    return { ok: false, error: 'Geçersiz sürüm seçimi.' };
  }

  launchState.launching = true;
  saveConfig(config);

  if (config.autoBackupBeforeLaunch) {
    try {
      const auto = tools.createAutoBackup({
        gameDir: config.gameDir,
        userData: app.getPath('userData'),
        keep: 5,
      });
      if (auto.ok) {
        sendLog(`[Yedek] Başlatma öncesi yedek alındı: ${auto.files} dosya, ${Math.round(auto.bytes / 1024)} KB.`);
      } else {
        sendLog(`[Yedek] Otomatik yedek atlandı: ${auto.error || 'dosya yok'}`);
      }
    } catch (err) {
      sendLog(`[Yedek] Otomatik yedek alınamadı: ${err.message}`);
    }
  }

  sendLog(`[Launcher] EZ LAUNCHER başlatma isteği: Minecraft ${config.version}`);
  sendLog(
    isMicrosoft
      ? `[Launcher] Hesap: Microsoft (online) — ${config.microsoftAccount ? config.microsoftAccount.name : 'bağlı hesap'} • RAM: ${config.ram} MB`
      : `[Launcher] Kullanıcı: ${config.username} (çevrimdışı) • RAM: ${config.ram} MB`
  );
  sendLog(`[Launcher] Oyun dizini: ${config.gameDir}`);
  if (config.modLoader !== 'vanilla') sendLog(`[Launcher] Mod yükleyicisi: ${config.modLoader}`);

  const runtimeDir = path.join(app.getPath('userData'), 'runtime');

  try {
    // 1) Hesap doğrulama (online ise Microsoft token yenile)
    let authorization = null;
    let accountLabel = 'Çevrimdışı';

    if (isMicrosoft) {
      sendProgress({ stage: 'prepare', message: 'Microsoft hesabı doğrulanıyor...', percent: null });
      sendLog('[Microsoft] Online oturum yenileniyor...');
      const active =
        findAccount(config.microsoftAccount && (config.microsoftAccount.uuid || config.microsoftAccount.id)) ||
        readAccounts()[0];
      try {
        const msAuth = await getMicrosoftAuthorization({
          refreshToken: active.refreshToken,
          onLog: sendLog,
          onLoad: (_code, message) => sendProgress({ stage: 'prepare', message, percent: null }),
        });
        authorization = msAuth.authorization;
        accountLabel = 'Microsoft (online)';
        if (msAuth.refreshToken) {
          updateStoredToken(active.id, msAuth.refreshToken, msAuth.name);
        }
        config.microsoftAccount = { name: msAuth.name, uuid: msAuth.uuid || active.uuid || active.id };
        sendLog(`[Microsoft] Hesap doğrulandı: ${msAuth.name}`);
      } catch (err) {
        const detail = err && err.message ? err.message : String(err);
        throw new Error(
          `Microsoft hesabı doğrulanamadı: ${detail}\n\nHesap listesinden hesabını kaldırıp tekrar giriş yapabilirsin.`
        );
      }
    } else {
      authorization = await createOfflineAuth(config.username);
    }

    // 2) Oyun dili Türkçe
    if (config.turkish !== false) {
      sendProgress({ stage: 'prepare', message: 'Minecraft dili Türkçe olarak ayarlanıyor...', percent: null });
      applyTurkishLanguage(config.gameDir, sendLog);
    }

    // 3) Mod yükleyicisi
    let customVersionId = null;
    let forgeInstaller = null;
    if (config.modLoader === 'fabric') {
      sendProgress({ stage: 'prepare', message: 'Fabric profili hazırlanıyor...', percent: null });
      const customId = `fabric-${config.version}`;
      const profile = path.join(config.gameDir, 'versions', customId, `${customId}.json`);
      if (!fs.existsSync(profile)) {
        sendLog('[Fabric] Loader profili indiriliyor...');
        await extras.installFabricLoader(config.gameDir, config.version, (payload) => {
          if (payload && payload.message) sendLog(`[Fabric] ${payload.message}`);
          sendProgress({ stage: 'prepare', message: payload?.message || 'Fabric hazırlanıyor...', percent: payload?.percent ?? null });
        });
      }
      customVersionId = customId;
      sendLog(`[Fabric] Profil hazır: ${customId}`);
    } else if (config.modLoader === 'forge') {
      sendProgress({ stage: 'prepare', message: 'Forge hazırlanıyor...', percent: null });
      const version = await extras.getForgeVersion(config.version);
      const installer = extras.forgeInstallerPath(config.gameDir, config.version, version);
      if (!fs.existsSync(installer) || fs.statSync(installer).size < 10000) {
        await extras.installForge(config.gameDir, config.version, (payload) => {
          if (payload && payload.message) sendLog(`[Forge] ${payload.message}`);
          sendProgress({ stage: 'prepare', message: payload?.message || 'Forge indiriliyor...', percent: payload?.percent ?? null });
        });
      }
      forgeInstaller = installer;
      sendLog(`[Forge] Kurulum dosyası hazır: ${path.basename(installer)}`);
    }

    // 4) Oyunun bildirdiği Java sürümünü hazırla
    sendProgress({stage:'prepare', message:'Java sürümü kontrol ediliyor...', percent:null});
    const major = await requiredJavaMajor({gameDir:config.gameDir, version:config.version, customVersionId, onLog:sendLog});
    const javaExe = await ensureJava({
      major,
      runtimeDir,
      customJavaPath: config.javaPath,
      onProgress: sendProgress,
      onLog: sendLog,
    });
    sendLog(`[Launcher] Kullanılacak Java: ${javaExe}`);

    // 5) Minecraft'ı indir ve başlat
    const quickPlay = buildQuickPlay(quickPlayInput, config.version);
    if (quickPlay) {
      const target = quickPlayInput.name || quickPlayInput.identifier || quickPlayInput.host;
      sendLog(`[Launcher] Hızlı katıl: ${target}`);
    }

    let startedProcess = null;
    let sessionTracker = null;
    const child = await launchMinecraft({
      authorization,
      accountLabel,
      version: config.version,
      ram: config.ram,
      gameDir: config.gameDir,
      javaPath: javaExe,
      modLoader: config.modLoader,
      customVersionId,
      forgeInstaller,
      quickPlay,
      customArgs: config.jvmArgs ? config.jvmArgs.split(/\s+/).filter(Boolean) : null,
      onProgress: sendProgress,
      onLog: sendLog,
      onStarted: (proc) => {
        startedProcess = proc;
        launchState.running = true;
        launchState.process = proc;
        launchState.startedAt = Date.now();
        send('lan:reset', {});
        lanWatcher.start(path.join(config.gameDir, 'logs', 'latest.log'));
        sessionTracker = session.createTracker({
          gameDir: config.gameDir,
          userData: app.getPath('userData'),
        });
        sessionTracker.start({
          pid: proc.pid,
          version: config.version,
          modLoader: config.modLoader,
          username: isMicrosoft ? (config.microsoftAccount?.name || config.username) : config.username,
        });
        send('launch:started', { pid: proc.pid });
      },
      onExit: (code) => {
        launchState.running = false;
        launchState.launching = false;
        launchState.process = null;
        lanWatcher.stop(true);

        const current = loadConfig();
        const startedAt = launchState.startedAt || Date.now();
        const duration = Math.max(0, Date.now() - startedAt);
        launchState.startedAt = null;
        current.stats = {
          ...current.stats,
          playtimeMs: (current.stats.playtimeMs || 0) + duration,
          lastSessionMs: duration,
        };
        saveConfig(current);
        send('stats:updated', current.stats);
        sendLog(`[Launcher] Oyun süresi: ${formatPlaytime(duration)}`);

        const tracker = sessionTracker;
        sessionTracker = null;
        (async () => {
          let report = null;
          if (tracker) {
            try {
              await new Promise((resolve) => setTimeout(resolve, 300)); // günlük dosyasının yazılmasını bekle
              report = await tracker.finish({ exitCode: code });
            } catch (err) {
              sendLog(`[Rapor] Oturum raporu oluşturulamadı: ${err.message}`);
            }
          }
          if (launchState.minimizedOnLaunch && mainWindow) {
            launchState.minimizedOnLaunch = false;
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.show();
          }
          send('launch:exit', { code, stats: current.stats, session: report });
        })();
      },
    });

    if (!child || !startedProcess) {
      throw new Error('Minecraft süreci başlatılamadı.');
    }

    launchState.launching = false;
    const updated = { ...config, lastPlayed: new Date().toISOString() };
    updated.stats = {
      ...updated.stats,
      launches: (updated.stats.launches || 0) + 1,
      firstPlayed: updated.stats.firstPlayed || updated.lastPlayed,
    };
    saveConfig(updated);
    send('stats:updated', updated.stats);

    if (!config.keepOpen && mainWindow) {
      launchState.minimizedOnLaunch = true;
      mainWindow.minimize();
    }

    return {
      ok: true,
      pid: child.pid,
      lastPlayed: updated.lastPlayed,
      version: config.version,
      javaPath: javaExe,
      gameDir: config.gameDir,
      accountType: config.accountType,
      microsoftAccount: config.microsoftAccount,
      username: config.username,
      modLoader: config.modLoader,
      stats: updated.stats,
    };
  } catch (err) {
    launchState.launching = false;
    launchState.running = false;
    launchState.process = null;
    launchState.startedAt = null;
    try { lanWatcher.stop(false); } catch { /* yok say */ }
    const message = err && err.message ? err.message : String(err);
    sendLog(`[HATA] ${message}`);
    sendProgress({ stage: 'error', message: message.split('\n')[0], percent: null });
    return { ok: false, error: message };
  }
});
