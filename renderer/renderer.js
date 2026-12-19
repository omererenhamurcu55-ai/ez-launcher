/**
 * EZ LAUNCHER - Renderer
 * Gerçek Minecraft başlatma akışı, sürüm/hesap yönetimi ve arayüz mantığı.
 */

const state = {
  config: {
    username: 'Player',
    accountType: 'offline', // 'offline' | 'microsoft'
    microsoftAccount: null, // { name, uuid }
    version: '1.20',
    favorites: [],
    presets: [],
    ram: 2048,
    gameDir: '',
    javaPath: '',
    keepOpen: true,
    turkish: true,
    theme: 'blue',
    language: 'tr',
    modLoader: 'vanilla',
    servers: [],
    accounts: [],
    stats: { launches: 0, playtimeMs: 0, lastSessionMs: 0, firstPlayed: null },
    updateUrl: 'https://krezvilo.com.tr/launcher/latest.json',
    autoUpdateCheck: true,
    lastPlayed: null,
  },
  versions: [],
  versionQuery: '',
  versionFilter: 'all',
  versionLimit: 120,
  accounts: [],
  launching: false,
  running: false,
  exitedEarly: false,
  msBusy: false,
  msHasToken: false,
};

window.launcherState = state;

// Manifest'e erişilemediğinde kullanılacak tüm yayın sürümleri.
const KNOWN_VERSIONS = [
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

// ---------- Utilities ----------
const $ = (id) => document.getElementById(id);
const qa = (sel) => Array.from(document.querySelectorAll(sel));

function t(key, vars) {
  if (window.i18n && typeof window.i18n.t === 'function') return window.i18n.t(key, vars);
  return key;
}

function hasBridge() {
  return typeof window.launcher === 'object' && window.launcher !== null;
}

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function isValidUsername(name) {
  return /^[A-Za-z0-9_]{3,16}$/.test(name);
}

function formatDate(iso) {
  if (!iso) return t('neverPlayed');
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return t('neverPlayed');
  const locale = state.config.language === 'en' ? 'en-US' : 'tr-TR';
  return d.toLocaleString(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatPlaytime(ms) {
  const totalMinutes = Math.floor((Number(ms) || 0) / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return t('hoursMinutes', { h: hours, m: minutes });
  return t('minutes', { n: minutes });
}

function formatNumber(n) {
  const locale = state.config.language === 'en' ? 'en-US' : 'tr-TR';
  return new Intl.NumberFormat(locale).format(Number(n) || 0);
}

function shortPath(p) {
  if (!p) return '-';
  if (p.length <= 42) return p;
  return '...' + p.slice(-39);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function showToast(message, type = 'info') {
  const container = $('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function showModal({ title, body, kind = 'info' }) {
  $('modal-title').textContent = title || t('info');
  $('modal-body').textContent = body;
  const icon = $('modal-icon');
  icon.className = `modal-icon ${kind === 'error' ? 'error' : kind === 'success' ? 'success' : ''}`;
  icon.textContent = kind === 'error' ? '!' : kind === 'success' ? '✓' : 'i';
  const backdrop = $('modal-backdrop');
  backdrop.classList.add('show');
  backdrop.setAttribute('aria-hidden', 'false');
}

function hideModal() {
  const backdrop = $('modal-backdrop');
  backdrop.classList.remove('show');
  backdrop.setAttribute('aria-hidden', 'true');
}

function applyTheme(theme) {
  const name = ['blue', 'green', 'purple', 'crimson', 'custom'].includes(theme) ? theme : 'blue';
  const overlay = $('theme-overlay');
  if (overlay) overlay.href = ['blue', 'custom'].includes(name) ? '' : `theme-${name}.css`;
  const custom = state.config.customTheme || {};
  const rootStyle = document.documentElement.style;
  for (const [key, variable] of [['accent', '--emerald'], ['accent', '--accent'], ['accent', '--gold'], ['bg', '--bg'], ['panel', '--panel'], ['rail', '--rail']]) {
    rootStyle.removeProperty(variable);
    if (name === 'custom' && custom[key]) rootStyle.setProperty(variable, custom[key]);
  }
  qa('#theme-choices .choice').forEach((btn) => btn.classList.toggle('active', btn.dataset.theme === name));
  state.config.theme = name;
  return name;
}

// ---------- Play button / status ----------
function updateStatusPill(kind, text) {
  const map = { ready: 'ready', busy: 'busy', error: 'error' };
  $('home-status').innerHTML = `<span class="status-pill ${map[kind] || 'ready'}">${escapeHtml(text)}</span>`;
}

function setPlayState(mode, note) {
  const btn = $('play-btn');
  const label = $('play-btn-main');
  const playNote = $('play-note');
  playNote.hidden = mode === 'ready' && !note;

  if (mode === 'launching') {
    btn.disabled = true;
    label.textContent = t('wait');
    playNote.textContent = note || t('playLaunching');
    updateStatusPill('busy', t('busy'));
  } else if (mode === 'running') {
    btn.disabled = true;
    label.textContent = t('inGame');
    playNote.textContent = note || t('playRunning');
    updateStatusPill('busy', t('gameOpen'));
  } else if (mode === 'error') {
    btn.disabled = false;
    label.textContent = t('play');
    playNote.textContent = note || t('playFailed');
    updateStatusPill('error', t('error'));
  } else {
    btn.disabled = false;
    label.textContent = t('play');
    playNote.textContent = note || t('playReady');
    updateStatusPill('ready', t('ready'));
  }
}

// ---------- Progress panel / log ----------
function setProgress(message, percent) {
  $('progress-stage').textContent = message || t('preparing');
  const fill = $('progress-fill');
  const pctEl = $('progress-percent');

  if (percent === null || percent === undefined || Number.isNaN(Number(percent))) {
    fill.classList.add('indeterminate');
    fill.style.width = '';
    pctEl.textContent = '…';
  } else {
    const p = clamp(Math.round(Number(percent)), 0, 100);
    fill.classList.remove('indeterminate');
    fill.style.width = `${p}%`;
    pctEl.textContent = `${p}%`;
  }
}

function showProgressPanel() {
  const panel = $('launch-progress');
  panel.hidden = false;
  panel.classList.remove('done', 'error', 'success', 'running');
}

function handleLaunchProgress(data) {
  if (!data) return;
  const panel = $('launch-progress');
  panel.hidden = false;
  panel.classList.remove('done', 'error', 'success', 'running');

  if (data.stage === 'error') {
    panel.classList.add('done', 'error');
    setProgress(data.message || t('launchFailed'), 100);
    return;
  }

  if (data.stage === 'running') {
    panel.classList.add('done', 'success', 'running');
    setProgress(data.message || t('runningMsg'), 100);
    return;
  }

  setProgress(data.message || t('preparing'), data.percent);
}

function appendLog(line) {
  const logEl = $('launch-log');
  if (!logEl) return;
  const current = logEl.textContent ? logEl.textContent.split('\n') : [];
  current.push(String(line));
  while (current.length > 250) current.shift();
  logEl.textContent = current.join('\n');
  if (!logEl.hidden) logEl.scrollTop = logEl.scrollHeight;
}

function clearLog() {
  const logEl = $('launch-log');
  logEl.textContent = '';
}

function initLogToggle() {
  const btn = $('log-toggle');
  const logEl = $('launch-log');
  btn.addEventListener('click', () => {
    const willShow = logEl.hidden;
    logEl.hidden = !willShow;
    btn.textContent = willShow ? t('hideLog') : t('showLog');
    if (willShow) logEl.scrollTop = logEl.scrollHeight;
  });
  btn.textContent = t('showLog');
}

// ---------- Navigation ----------
function initNavigation() {
  const navItems = qa('.nav-item[data-page]');
  document.addEventListener('keydown', event => {
    if (!event.ctrlKey || event.key.toLowerCase() !== 'k' || $('presets').open ||
        $('modal-backdrop').classList.contains('show')) return;
    event.preventDefault();
    document.querySelector('[data-page="versions"]').click();
    $('version-search').select();
  });
  navItems.forEach((btn) => {
    btn.addEventListener('click', () => {
      const page = btn.dataset.page;
      navItems.forEach((b) => b.classList.toggle('active', b === btn));
      qa('.page').forEach((p) => p.classList.toggle('active', p.id === `page-${page}`));
      onPageShown(page);
    });
  });
}

function onPageShown(page) {
  document.querySelector('.main').scrollTop = 0;
  if (page === 'versions') renderVersions();
  if (window.launcherExtras && typeof window.launcherExtras.onPage === 'function') {
    window.launcherExtras.onPage(page);
  }
}

// ---------- Window controls ----------
function initWindowControls() {
  $('btn-maximize').onclick = () => window.launcher?.toggleMaximize();
  $('btn-minimize').addEventListener('click', async () => {
    if (hasBridge()) await window.launcher.minimize();
  });
  $('btn-close').addEventListener('click', async () => {
    await persistConfig(false);
    if (hasBridge()) await window.launcher.close();
    else window.close();
  });
}

// ---------- Account UI ----------
function isMicrosoftMode() {
  return state.config.accountType === 'microsoft';
}

function isMsLoggedIn() {
  return !!(
    isMicrosoftMode() &&
    state.msHasToken &&
    state.config.microsoftAccount &&
    state.config.microsoftAccount.name
  );
}

function activeAccountId() {
  const active = state.config.microsoftAccount;
  if (!active) return null;
  const found = state.accounts.find((a) => a.id === active.uuid || a.uuid === active.uuid);
  return found ? found.id : active.uuid || null;
}

function updateSidebarProfile() {
  const c = state.config;
  const isMs = isMicrosoftMode();
  const loggedIn = isMsLoggedIn();

  let displayName = c.username || 'Player';
  let label = t('player');
  let modeText = t('offlineMode');
  let dotClass = '';
  let statusClass = 'avatar-status';
  let statusTitle = t('offlineMode');
  let avatarName = c.username || 'Steve';

  if (isMs) {
    label = 'MICROSOFT';
    if (loggedIn) {
      displayName = c.microsoftAccount.name;
      modeText = t('onlineMode');
      dotClass = 'online';
      statusClass = 'avatar-status online';
      statusTitle = t('msAccountLinked');
      avatarName = c.microsoftAccount.name;
    } else {
      displayName = t('msRequired');
      modeText = t('msLoginRequired');
      dotClass = 'pending';
      statusClass = 'avatar-status pending';
      statusTitle = t('msLoginRequired');
      avatarName = 'Steve';
    }
  }

  $('profile-label').textContent = label;
  $('sidebar-username').textContent = displayName;
  $('profile-mode-text').textContent = modeText;
  $('profile-dot').className = `dot${dotClass ? ' ' + dotClass : ''}`;
  $('avatar-status').className = statusClass;
  $('avatar-status').title = statusTitle;

  const avatar = $('avatar-img');
  if (avatar.dataset.name !== avatarName) {
    avatar.dataset.name = avatarName;
    avatar.src = `https://mc-heads.net/avatar/${encodeURIComponent(avatarName)}/96`;
    avatar.onerror = () => {
      avatar.onerror = null;
      avatar.src = 'https://mc-heads.net/avatar/Steve/96';
    };
  }
}

function updateAccountUI() {
  const isMs = isMicrosoftMode();
  const loggedIn = isMsLoggedIn();

  $('account-tab-offline').classList.toggle('active', !isMs);
  $('account-tab-offline').setAttribute('aria-selected', String(!isMs));
  $('account-tab-microsoft').classList.toggle('active', isMs);
  $('account-tab-microsoft').setAttribute('aria-selected', String(isMs));

  $('offline-account-box').hidden = isMs;
  $('microsoft-account-box').hidden = !isMs;
  $('ms-logged-out').hidden = loggedIn || state.accounts.length > 0;
  $('ms-logged-in').hidden = !loggedIn;

  if (loggedIn) {
    const name = state.config.microsoftAccount.name;
    $('ms-account-name').textContent = name;
    const msAvatar = $('ms-avatar');
    const src = `https://mc-heads.net/avatar/${encodeURIComponent(name)}/96`;
    if (msAvatar.src !== src) {
      msAvatar.src = src;
      msAvatar.onerror = () => {
        msAvatar.onerror = null;
        msAvatar.src = 'https://mc-heads.net/avatar/Steve/96';
      };
    }
  }

  if (window.launcherExtras && typeof window.launcherExtras.renderAccounts === 'function') {
    window.launcherExtras.renderAccounts(state.accounts);
    window.launcherExtras.renderServers();
  }
  updateSidebarProfile();
}

async function setAccountType(type) {
  if (state.launching || state.running) {
    showToast(t('accountLock'), 'error');
    return;
  }
  const next = type === 'microsoft' ? 'microsoft' : 'offline';
  if (state.config.accountType === next) return;
  state.config.accountType = next;
  if (next === 'microsoft' && !isMsLoggedIn()) {
    $('ms-account-hint').textContent = t('msHint');
    $('ms-account-hint').className = 'field-hint';
  }
  updateAccountUI();
  await persistConfig(false);
}

async function microsoftLogin() {
  if (state.msBusy) return;
  if (state.launching || state.running) {
    showToast(t('msLoginLock'), 'error');
    return;
  }
  if (!hasBridge() || typeof window.launcher.microsoftLogin !== 'function') {
    showToast(t('electronRequired'), 'error');
    return;
  }

  state.msBusy = true;
  const btn = $('btn-ms-login');
  const hint = $('ms-account-hint');
  btn.disabled = true;
  $('btn-ms-login-text').textContent = t('msLoginOpening');
  hint.textContent = t('msLoginProgress');
  hint.className = 'field-hint';

  try {
    const res = await window.launcher.microsoftLogin();
    if (res && res.ok && res.microsoftAccount) {
      state.msHasToken = true;
      state.accounts = Array.isArray(res.accounts) ? res.accounts : state.accounts;
      state.config.accountType = 'microsoft';
      state.config.microsoftAccount = res.microsoftAccount;
      hint.textContent = t('msHint');
      hint.className = 'field-hint';
      updateAccountUI();
      showToast(t('msLoginDone', { name: res.microsoftAccount.name }), 'success');
    } else {
      const msg = (res && res.error) || t('msLoginFail');
      hint.textContent = msg;
      hint.className = 'field-hint error';
      showModal({ title: t('msLoginFail'), body: msg, kind: 'error' });
    }
  } catch (err) {
    const msg = String(err && err.message ? err.message : err);
    hint.textContent = msg;
    hint.className = 'field-hint error';
    showModal({ title: t('msLoginFail'), body: msg, kind: 'error' });
  } finally {
    state.msBusy = false;
    btn.disabled = false;
    $('btn-ms-login-text').textContent = t('msLogin');
  }
}

async function microsoftLogout() {
  if (state.running || state.launching) {
    showToast(t('msLogoutLock'), 'error');
    return;
  }
  if (!hasBridge() || typeof window.launcher.microsoftLogout !== 'function') {
    showToast(t('electronRequired'), 'error');
    return;
  }
  try {
    const result = await window.launcher.microsoftLogout();
    const status = result && result.status ? result.status : await window.launcher.microsoftStatus();
    state.accounts = Array.isArray(status.accounts) ? status.accounts : [];
    state.msHasToken = !!status.hasToken;
    state.config.accountType = status.accountType === 'microsoft' && status.microsoftAccount ? 'microsoft' : 'offline';
    state.config.microsoftAccount = state.config.accountType === 'microsoft' ? status.microsoftAccount : null;
    $('ms-account-hint').textContent = t('msHint');
    $('ms-account-hint').className = 'field-hint';
    updateAccountUI();
    showToast(t('msLoginRemoved'), 'success');
  } catch (err) {
    showToast(String(err && err.message ? err.message : err), 'error');
  }
}

// ---------- Config / UI sync ----------
function applyConfigToUI() {
  const c = state.config;
  $('username-input').value = c.username || '';
  const avatar = $('avatar-img');
  if (!isMicrosoftMode()) {
    if (avatar.dataset.name !== (c.username || 'Steve')) {
      avatar.dataset.name = c.username || 'Steve';
      avatar.src = `https://mc-heads.net/avatar/${encodeURIComponent(c.username || 'Steve')}/96`;
      avatar.onerror = () => {
        avatar.onerror = null;
        avatar.src = 'https://mc-heads.net/avatar/Steve/96';
      };
    }
  }

  $('ram-slider').value = String(c.ram);
  syncRamUI(c.ram);

  $('gamedir-input').value = c.gameDir || '';
  $('home-gamedir').textContent = shortPath(c.gameDir) || '-';
  $('home-gamedir').title = c.gameDir || '';

  $('java-input').value = c.javaPath && c.javaPath !== 'javaw' ? c.javaPath : '';
  $('keep-open-toggle').checked = !!c.keepOpen;
  $('turkish-toggle').checked = c.turkish !== false;
  $('last-played').textContent = formatDate(c.lastPlayed);

  applyTheme(c.theme);
  qa('#language-choices .choice').forEach((btn) => btn.classList.toggle('active', btn.dataset.lang === (c.language || 'tr')));

  $('loader-select').value = c.modLoader || 'vanilla';
  $('mod-loader-select').value = c.modLoader || 'vanilla';
  syncLoaderUI();

  $('update-url').value = c.updateUrl || '';
  $('auto-update-toggle').checked = c.autoUpdateCheck !== false;

  syncVersionUI();
  validateUsername();
  updateAccountUI();
  if (window.launcherTools && typeof window.launcherTools.applyConfigToUI === 'function') {
    window.launcherTools.applyConfigToUI(c);
  }
}

function readUIToConfig() {
  const username = $('username-input').value.trim() || state.config.username || 'Player';
  const ram = clamp(Number($('ram-slider').value) || 2048, 1024, 8192);
  const gameDir = $('gamedir-input').value.trim() || state.config.gameDir;
  const javaRaw = $('java-input').value.trim();
  const keepOpen = $('keep-open-toggle').checked;
  const turkish = $('turkish-toggle').checked;
  const version = $('version-select').value || state.config.version || '1.20';
  const accountType = state.config.accountType === 'microsoft' ? 'microsoft' : 'offline';

  state.config = {
    ...state.config,
    username,
    accountType,
    microsoftAccount: state.config.microsoftAccount || null,
    ram,
    gameDir,
    javaPath: javaRaw || '',
    keepOpen,
    turkish,
    version,
    modLoader: $('loader-select').value || state.config.modLoader || 'vanilla',
    theme: state.config.theme || 'blue',
    language: state.config.language || 'tr',
    servers: state.config.servers || [],
    accounts: state.accounts,
    stats: state.config.stats || {},
    updateUrl: $('update-url').value.trim(),
    autoUpdateCheck: $('auto-update-toggle').checked,
  };
  return state.config;
}

function syncRamUI(value) {
  const v = clamp(Number(value) || 2048, 1024, 8192);
  $('ram-badge-value').textContent = `${v} MB`;
  $('ram-setting-value').textContent = `${v} MB`;
  const slider = $('ram-slider');
  const min = Number(slider.min);
  const max = Number(slider.max);
  const pct = ((v - min) / (max - min)) * 100;
  slider.style.setProperty('--fill', pct + '%');
}

function syncLoaderUI() {
  const loader = state.config.modLoader || 'vanilla';
  const labels = { vanilla: t('vanilla'), fabric: 'Fabric', forge: 'Forge' };
  $('loader-hint').textContent = loader === 'vanilla' ? t('loaderHint') : `${labels[loader] || loader} • Modlar klasörü kullanılacak`;
  $('play-btn-sub').textContent = `${state.config.version || '1.20'}  ·  ${labels[loader]}`;
}

function syncVersionUI() {
  const v = state.config.version || '1.20';
  const select = $('version-select');
  if (![...select.options].some((o) => o.value === v)) {
    const opt = document.createElement('option');
    opt.value = v;
    opt.textContent = v;
    select.appendChild(opt);
  }
  select.value = v;
  syncLoaderUI();

  const hint = $('version-hint');
  const meta = state.versions.find((x) => x.id === v);
  if (meta && meta.installed) {
    hint.textContent = t('versionInstalled');
    hint.className = 'field-hint ok';
  } else {
    hint.textContent = t('versionWillDownload');
    hint.className = 'field-hint';
  }
}

function validateUsername() {
  const name = $('username-input').value.trim();
  const hint = $('username-hint');
  if (!name) {
    hint.textContent = t('usernameRequired');
    hint.className = 'field-hint error';
    return false;
  }
  if (!isValidUsername(name)) {
    hint.textContent = t('usernameInvalid');
    hint.className = 'field-hint error';
    return false;
  }
  hint.textContent = t('usernameOk');
  hint.className = 'field-hint ok';
  return true;
}

async function persistConfig(showFeedback = true) {
  readUIToConfig();
  $('sidebar-username').textContent = isMicrosoftMode() && state.config.microsoftAccount ? state.config.microsoftAccount.name : state.config.username;
  $('home-gamedir').textContent = shortPath(state.config.gameDir);
  $('home-gamedir').title = state.config.gameDir || '';
  syncVersionUI();

  if (!hasBridge()) {
    if (showFeedback) {
      $('save-status').textContent = t('electronRequired');
      $('save-status').className = 'save-status error';
    }
    return false;
  }
  const res = await window.launcher.saveConfig(state.config);
  if (showFeedback) {
    if (res && res.ok) {
      $('save-status').textContent = t('settingsSaved');
      $('save-status').className = 'save-status';
      showToast(t('settingsSaved'), 'success');
      setTimeout(() => {
        $('save-status').textContent = '';
      }, 2500);
    } else {
      $('save-status').textContent = t('settingsSaveFail', { error: (res && res.error) || '?' });
      $('save-status').className = 'save-status error';
    }
  }
  return !!(res && res.ok);
}

// ---------- Versions ----------
function getFallbackVersions() {
  return KNOWN_VERSIONS.map((id) => ({ id, installed: false, type: 'release', remote: true }));
}

function allVersions() {
  return state.versions.length ? state.versions : getFallbackVersions();
}

function filteredVersions() {
  const query = state.versionQuery.trim().toLocaleLowerCase('en');
  return allVersions().filter((v) => {
    if (state.versionFilter === 'release' && v.type !== 'release' && v.type !== 'fabric') return false;
    if (state.versionFilter === 'snapshot' && v.type !== 'snapshot') return false;
    if (state.versionFilter === 'installed' && !v.installed) return false;
    if (state.versionFilter === 'favorites' && !state.config.favorites.includes(v.id)) return false;
    if (query && !String(v.id).toLocaleLowerCase('en').includes(query)) return false;
    return true;
  });
}

function populateVersionSelect() {
  const select = $('version-select');
  const current = state.config.version || '1.20';
  select.innerHTML = '';

  const favorites = new Set(state.config.favorites);
  const list = allVersions().filter(v => !favorites.has(v.id));
  const groups = [
    { label: t('favorites'), items: allVersions().filter(v => favorites.has(v.id)) },
    { label: t('releases'), items: list.filter((v) => v.type !== 'snapshot') },
    { label: t('snapshots'), items: list.filter((v) => v.type === 'snapshot') },
  ];
  for (const group of groups) {
    if (!group.items.length) continue;
    const og = document.createElement('optgroup');
    og.label = group.label;
    for (const v of group.items) {
      const opt = document.createElement('option');
      opt.value = v.id;
      opt.textContent = v.installed ? `${v.id}  (${t('installed')})` : v.id;
      og.appendChild(opt);
    }
    select.appendChild(og);
  }

  if ([...select.options].some((o) => o.value === current)) {
    select.value = current;
  }
  syncVersionUI();
}

function renderVersions() {
  const container = $('versions-list');
  if (!container) return;
  container.innerHTML = '';

  const filtered = filteredVersions();
  const shown = filtered.slice(0, state.versionLimit);
  if (!shown.length) {
    container.innerHTML = `<div class="empty-state">${escapeHtml(t('noVersionResults'))}</div>`;
  }

  for (const v of shown) {
    const row = document.createElement('div');
    row.className = 'version-row' + (v.id === state.config.version ? ' selected' : '');

    const icon = document.createElement('div');
    icon.className = 'version-icon ' + (v.installed ? 'local' : v.type === 'snapshot' ? 'snapshot' : 'release');
    icon.textContent = v.installed ? 'OK' : v.type === 'snapshot' ? 'DEV' : 'MC';

    const info = document.createElement('div');
    info.className = 'version-info';

    const name = document.createElement('div');
    name.className = 'version-name';
    name.innerHTML =
      `<span>${escapeHtml(v.id)}</span>` +
      `<span class="version-badge ${v.installed ? 'installed' : 'remote'}">${
        v.installed ? t('installed') : t('downloadable')
      }</span>`;
    if (v.id === '1.20') {
      name.innerHTML += `<span class="version-badge installed">${escapeHtml(t('default'))}</span>`;
    }
    if (v.type === 'snapshot') {
      name.innerHTML += `<span class="version-badge snapshot">${escapeHtml(t('snapshot'))}</span>`;
    }
    if (v.type === 'fabric') {
      name.innerHTML += '<span class="version-badge installed">Fabric</span>';
    }

    const meta = document.createElement('div');
    meta.className = 'version-meta';
    meta.textContent = v.installed ? t('versionInstalled') : t('versionWillDownload');

    info.appendChild(name);
    info.appendChild(meta);

    const actions = document.createElement('div');
    actions.className = 'version-actions';
    const btn = document.createElement('button');
    btn.className = 'btn-small' + (v.id === state.config.version ? ' active' : '');
    btn.textContent = v.id === state.config.version ? t('selected') : t('select');
    btn.addEventListener('click', async () => {
      if (state.launching || state.running) {
        showToast(t('versionLock'), 'error');
        return;
      }
      state.config.version = v.id;
      populateVersionSelect();
      renderVersions();
      await persistConfig(false);
      if (window.launcherExtras) window.launcherExtras.refreshAll();
      showToast(t('versionSelected', { v: v.id }), 'success');
    });
    actions.appendChild(btn);

    row.appendChild(icon);
    row.appendChild(info);
    const star = document.createElement('button');
    star.className = 'favorite';
    star.title = `${t('favorites')} · ${v.id}`;
    star.setAttribute('aria-label', star.title);
    function paintStar() {
      const selected = state.config.favorites.includes(v.id);
      star.setAttribute('aria-pressed', String(selected));
      star.textContent = selected ? '★' : '☆';
    }
    paintStar();
    star.addEventListener('click', async () => {
      const previous = state.config.favorites;
      const next = previous.includes(v.id) ? previous.filter(id => id !== v.id) : [...previous, v.id];
      state.config.favorites = next;
      paintStar();
      populateVersionSelect();
      if (!await persistConfig(false) && state.config.favorites === next) {
        state.config.favorites = previous;
        paintStar();
        populateVersionSelect();
        showToast(t('settingsSaveFail', {error:v.id}), 'error');
      }
      if (state.versionFilter === 'favorites') renderVersions();
    });
    row.appendChild(star);
    row.appendChild(actions);
    container.appendChild(row);
  }

  const countEl = $('versions-count');
  if (countEl) {
    countEl.textContent = t('versionCount', { shown: shown.length, total: filtered.length });
  }
  const moreBtn = $('btn-more-versions');
  if (moreBtn) moreBtn.hidden = shown.length >= filtered.length;
}

function initVersionControls() {
  const search = $('version-search');
  search.setAttribute('aria-keyshortcuts', 'Control+k');
  search.title = 'Ctrl + K';
  if (search) {
    search.addEventListener('input', () => {
      state.versionQuery = search.value;
      state.versionLimit = 120;
      renderVersions();
    });
  }
  qa('#version-filters .filter-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.versionFilter = btn.dataset.filter;
      state.versionLimit = 120;
      qa('#version-filters .filter-chip').forEach((b) => b.classList.toggle('active', b === btn));
      renderVersions();
    });
  });
  const more = $('btn-more-versions');
  if (more) {
    more.addEventListener('click', () => {
      state.versionLimit += 120;
      renderVersions();
    });
  }
}

async function refreshVersions() {
  if (!hasBridge()) {
    state.versions = getFallbackVersions();
    populateVersionSelect();
    renderVersions();
    return;
  }
  try {
    const list = await window.launcher.listVersions(state.config.gameDir);
    state.versions = Array.isArray(list) && list.length ? list : getFallbackVersions();
    populateVersionSelect();
    renderVersions();
  } catch (err) {
    console.error('Version refresh failed:', err);
    state.versions = getFallbackVersions();
    populateVersionSelect();
    renderVersions();
  }
}

// ---------- Launch flow ----------
async function handlePlay(quickServer = null) {
  if (state.launching || state.running) return false;

  readUIToConfig();
  if (isMicrosoftMode()) {
    if (!isMsLoggedIn()) {
      showToast(t('accountRequired'), 'error');
      showModal({
        title: t('msRequired'),
        body: t('accountRequiredBody'),
        kind: 'info',
      });
      return false;
    }
  } else if (!validateUsername()) {
    showToast(t('usernameCheck'), 'error');
    $('username-input').focus();
    return false;
  }

  state.launching = true;
  state.exitedEarly = false;

  await persistConfig(false);
  syncVersionUI();

  if (!hasBridge()) {
    state.launching = false;
    showModal({ title: t('electronRequired'), body: t('electronRequiredBody'), kind: 'info' });
    return false;
  }

  setPlayState('launching');
  clearLog();
  showProgressPanel();
  setProgress(t('launchStart', { v: state.config.version }), null);

  try {
    const payload = { ...state.config };
    if (quickServer) payload.quickPlay = quickServer;
    const result = await window.launcher.launch(payload);
    if (result && result.ok) {
      state.launching = false;
      if (state.exitedEarly) {
        state.running = false;
        setPlayState('ready', t('playClosed'));
        return false;
      }
      state.running = true;
      setPlayState('running');

      if (result.lastPlayed) {
        state.config.lastPlayed = result.lastPlayed;
        $('last-played').textContent = formatDate(result.lastPlayed);
      }
      if (result.gameDir) {
        state.config.gameDir = result.gameDir;
        $('home-gamedir').textContent = shortPath(result.gameDir);
        $('home-gamedir').title = result.gameDir;
      }
      if (result.accountType === 'microsoft' && result.microsoftAccount) {
        state.config.accountType = 'microsoft';
        state.config.microsoftAccount = result.microsoftAccount;
        state.msHasToken = true;
        updateAccountUI();
      }
      if (result.stats) {
        state.config.stats = result.stats;
        if (window.launcherExtras) window.launcherExtras.renderStats();
      }

      const panel = $('launch-progress');
      panel.classList.add('done', 'success', 'running');
      setProgress(t('launcherDone', { v: result.version || state.config.version }), 100);
      showToast(t('launcherStarted'), 'success');
      return true;
    } else {
      state.launching = false;
      state.running = false;
      const msg = (result && result.error) || '?';
      const panel = $('launch-progress');
      panel.hidden = false;
      panel.classList.add('done', 'error');
      setProgress(t('launchFailed'), 100);
      setPlayState('error', t('playFailed'));
      showModal({ title: t('launchFailed'), body: msg, kind: 'error' });
      return false;
    }
  } catch (err) {
    console.error(err);
    state.launching = false;
    state.running = false;
    const msg = String(err && err.message ? err.message : err);
    const panel = $('launch-progress');
    panel.hidden = false;
    panel.classList.add('done', 'error');
    setProgress(t('launchFailed'), 100);
    setPlayState('error', t('playFailed'));
    showModal({ title: t('unexpectedError'), body: msg, kind: 'error' });
    return false;
  }
}

function initLaunchEvents() {
  if (!hasBridge()) return;

  window.launcher.onLaunchProgress(handleLaunchProgress);
  window.launcher.onLaunchLog(appendLog);

  window.launcher.onLaunchStarted((data) => {
    if (data && data.pid) appendLog(`[Launcher] Minecraft PID ${data.pid}`);
  });

  window.launcher.onStatsUpdated((stats) => {
    if (stats) {
      state.config.stats = stats;
      if (window.launcherExtras) window.launcherExtras.renderStats();
    }
  });

  window.launcher.onLaunchExit((data) => {
    if (window.launcherFeatures && typeof window.launcherFeatures.onLaunchExit === 'function') {
      try { window.launcherFeatures.onLaunchExit(data || {}); } catch (err) { console.error('Session report error:', err); }
    }
    const code = data && typeof data.code === 'number' ? data.code : 0;
    state.exitedEarly = true;
    state.launching = false;
    state.running = false;

    if (data && data.stats) {
      state.config.stats = data.stats;
      if (window.launcherExtras) window.launcherExtras.renderStats();
    }

    const panel = $('launch-progress');
    panel.hidden = false;
    panel.classList.remove('running');
    panel.classList.add('done');
    panel.classList.toggle('success', code === 0);
    panel.classList.toggle('error', code !== 0);
    setProgress(
      code === 0 ? t('playClosed') : t('playClosedError', { code }),
      100
    );
    appendLog(`[Launcher] Minecraft closed (${code})`);

    if (code === 0) setPlayState('ready', t('playClosedReady'));
    else setPlayState('error', t('playClosedError', { code }));
  });
}

// ---------- Settings actions ----------
function initSettingsActions() {
  const grid = document.querySelector('.settings-grid');
  const save = $('btn-save-settings').parentElement;
  grid.after(save);
  const sections = {
    general: ['theme-choices','keep-open-toggle'],
    runtime: ['ram-slider','gamedir-input','java-input','java-runtime-list','jvm-args-input'],
    game: ['opt-render'],
    updates: ['update-url','update-channel'],
    backup: ['backup-create','auto-backup-toggle','auto-backup-list'],
    diagnostics: ['diag-refresh'],
  };
  const tabs = qa('.settings-nav button');
  function switchSection(section) {
    grid.dataset.view = section;
    for (const [key, ids] of Object.entries(sections)) {
      for (const id of ids) $(id).closest('.setting-card').hidden = section !== key;
    }
    for (const tab of tabs) {
      tab.classList.toggle('active', tab.dataset.section === section);
      tab.setAttribute('aria-pressed', String(tab.dataset.section === section));
    }
    save.hidden = ['game', 'backup', 'diagnostics'].includes(section);
  }
  tabs.forEach(tab => tab.addEventListener('click', () => switchSection(tab.dataset.section)));
  switchSection('general');
  $('ram-slider').addEventListener('input', (e) => {
    syncRamUI(e.target.value);
    state.config.ram = Number(e.target.value);
  });

  $('btn-save-settings').addEventListener('click', async () => {
    readUIToConfig();
    state.config.modLoader = $('mod-loader-select').value;
    $('loader-select').value = state.config.modLoader;
    syncLoaderUI();
    await persistConfig(true);
    if (window.launcherExtras) window.launcherExtras.refreshAll();
  });

  $('btn-reset-settings').addEventListener('click', async () => {
    const keepName = $('username-input').value.trim() || state.config.username;
    state.config = {
      ...state.config,
      username: keepName,
      accountType: 'offline',
      microsoftAccount: null,
      version: '1.20',
      ram: 2048,
      javaPath: '',
      keepOpen: true,
      turkish: true,
      modLoader: 'vanilla',
      updateUrl: 'https://krezvilo.com.tr/launcher/latest.json',
      autoUpdateCheck: true,
      updateChannel: 'stable',
      autoBackupBeforeLaunch: false,
      jvmArgs: '',
      customTheme: null,
      theme: 'blue',
    };
    state.msHasToken = state.accounts.length > 0;
    applyConfigToUI();
    await persistConfig(false);
    await refreshVersions();
    if (window.launcherExtras) window.launcherExtras.refreshAll();
    showToast(t('resetDone'), 'success');
  });

  $('btn-browse-gamedir').addEventListener('click', async () => {
    if (!hasBridge()) return showToast(t('electronRequired'), 'error');
    const selected = await window.launcher.selectGameDir();
    if (selected) {
      $('gamedir-input').value = selected;
      state.config.gameDir = selected;
      $('home-gamedir').textContent = shortPath(selected);
      $('home-gamedir').title = selected;
      await persistConfig(false);
      await refreshVersions();
      if (window.launcherExtras) window.launcherExtras.refreshAll();
      showToast(t('gameDirUpdated'), 'success');
    }
  });

  $('btn-open-gamedir').addEventListener('click', async () => {
    const dir = $('gamedir-input').value.trim() || state.config.gameDir;
    if (!dir) return;
    if (!hasBridge()) return showToast(t('electronRequired'), 'error');
    const res = await window.launcher.openPath(dir);
    if (!res || !res.ok) showToast(t('openFolderFail'), 'error');
  });

  $('btn-browse-java').addEventListener('click', async () => {
    if (!hasBridge()) return showToast(t('electronRequired'), 'error');
    const selected = await window.launcher.selectJava();
    if (selected) {
      $('java-input').value = selected;
      state.config.javaPath = selected;
      await persistConfig(false);
      showToast(t('javaUpdated'), 'success');
    }
  });

  $('btn-refresh-versions').addEventListener('click', async () => {
    readUIToConfig();
    await refreshVersions();
    showToast(t('refresh'), 'success');
  });

  initVersionControls();
}

function initPresets() {
  const dialog = $('presets');
  const input = $('preset-name');
  const summary = p => `${p.version} · ${p.modLoader === 'vanilla' ? t('vanilla') : p.modLoader === 'forge' ? 'Forge' : 'Fabric'} · ${p.ram} MB`;
  async function saveList(next) {
    const previous = state.config.presets;
    state.config.presets = next;
    if (!await persistConfig(false)) {
      state.config.presets = previous;
      $('preset-summary').textContent = t('presetFailed');
      return;
    }
    input.value = '';
    render();
  }
  function render() {
    $('preset-summary').textContent = summary(state.config);
    const list = $('preset-list');
    list.replaceChildren();
    for (const p of state.config.presets) {
      const row = document.createElement('div');
      row.className = 'preset-row';
      row.innerHTML = `<div>${escapeHtml(p.name)}<p class="row-meta">${escapeHtml(summary(p))}</p></div>
        <button class="btn-small">${t('usePreset')}</button>
        <button class="btn-small danger">${t('delete')}</button>`;
      row.lastElementChild.onclick = () => saveList(state.config.presets.filter(item => item !== p));
      row.querySelector('button').onclick = async () => {
        if (state.launching || state.running) return showError('versionLock');
        if (!allVersions().some(v => v.id === p.version)) return showError('presetUnavailable');
        const previous = {...state.config};
        Object.assign(state.config, {version:p.version, ram:p.ram, modLoader:p.modLoader});
        applyConfigToUI();
        if (!await persistConfig(false)) {
          state.config = previous;
          applyConfigToUI();
          return showError('presetFailed');
        }
        dialog.close();
        window.launcherExtras?.refreshAll();
        showToast(`${p.name} · ${summary(p)}`, 'success');
      };
      list.append(row);
    }
  }
  function showError(key) { $('preset-summary').textContent = t(key); }
  $('presets-open').onclick = () => {
    readUIToConfig();
    input.value = '';
    render();
    dialog.showModal();
    input.focus();
  };
  $('presets-close').onclick = () => dialog.close();
  $('preset-form').onsubmit = e => {
    e.preventDefault();
    const name = input.value.trim();
    if (!name) return input.focus();
    const {presets, version, modLoader, ram} = state.config;
    if (presets.some(p => p.name.toLowerCase() === name.toLowerCase())) return showError('duplicatePreset');
    saveList([...presets, {name, version, modLoader, ram}]);
  };
}

function initPlayPanel() {
  $('play-btn').addEventListener('click', () => handlePlay());
  $('btn-quick-join').addEventListener('click', () => {
    if (window.launcherExtras) window.launcherExtras.quickJoin();
  });

  $('account-tab-offline').addEventListener('click', () => setAccountType('offline'));
  $('account-tab-microsoft').addEventListener('click', () => setAccountType('microsoft'));
  $('btn-ms-login').addEventListener('click', microsoftLogin);
  $('btn-ms-logout').addEventListener('click', microsoftLogout);

  $('username-input').addEventListener('input', () => {
    validateUsername();
    state.config.username = $('username-input').value.trim() || 'Player';
    if (!isMicrosoftMode()) updateSidebarProfile();
  });

  $('username-input').addEventListener('change', async () => {
    readUIToConfig();
    await persistConfig(false);
  });

  $('version-select').addEventListener('change', async () => {
    if (state.launching || state.running) {
      $('version-select').value = state.config.version;
      showToast(t('versionLock'), 'error');
      return;
    }
    state.config.version = $('version-select').value;
    syncVersionUI();
    renderVersions();
    await persistConfig(false);
    if (window.launcherExtras) window.launcherExtras.refreshAll();
  });

  const loaderChange = async (e) => {
    if (state.launching || state.running) {
      e.target.value = state.config.modLoader;
      showToast(t('versionLock'), 'error');
      return;
    }
    state.config.modLoader = e.target.value;
    $('loader-select').value = state.config.modLoader;
    $('mod-loader-select').value = state.config.modLoader;
    syncLoaderUI();
    await persistConfig(false);
    if (window.launcherExtras) window.launcherExtras.refreshAll();
  };
  $('loader-select').addEventListener('change', loaderChange);
  $('mod-loader-select').addEventListener('change', loaderChange);
}

function initModal() {
  $('modal-close').addEventListener('click', hideModal);
  $('modal-backdrop').addEventListener('click', (e) => {
    if (e.target === $('modal-backdrop')) hideModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hideModal();
  });
}

// Misc helpers exposed to extras.js
function setStatus(text, type) {
  showToast(text, type);
}

window.launcherUI = {
  t,
  state,
  $,
  qa,
  escapeHtml,
  showToast,
  showModal,
  setStatus,
  persistConfig,
  refreshVersions,
  populateVersionSelect,
  renderVersions,
  updateAccountUI,
  applyConfigToUI,
  applyTheme,
  formatDate,
  formatPlaytime,
  formatNumber,
  handlePlay,
  setPlayState,
  onPageShown,
};

// ---------- Boot ----------
async function boot() {
  initNavigation();
  initWindowControls();
  initModal();
  initPlayPanel();
  initSettingsActions();
  initPresets();
  initLogToggle();
  initLaunchEvents();

  if (hasBridge()) {
    try {
      const cfg = await window.launcher.getConfig();
      if (cfg && typeof cfg === 'object') {
        state.config = { ...state.config, ...cfg };
        if (Array.isArray(cfg.stats)) state.config.stats = {};
      }
    } catch (err) {
      console.error('Config load failed:', err);
      showToast(t('configFailed'), 'error');
    }
  } else {
    console.warn('Launcher bridge not available. Running in preview mode.');
  }

  if (hasBridge() && typeof window.launcher.getAppVersion === 'function') {
    try {
      const info = await window.launcher.getAppVersion();
      const tag = document.querySelector('.version-tag');
      if (tag && info && info.version) tag.textContent = `v${info.version}`;
    } catch { /* Keep the static fallback label. */ }
  }

  if (!state.config.version) state.config.version = '1.20';
  if (!state.config.gameDir) {
    state.config.gameDir = 'C:\\Users\\%USERNAME%\\AppData\\Roaming\\.minecraft';
  }
  if (state.config.turkish === undefined) state.config.turkish = true;
  if (!Array.isArray(state.config.servers)) state.config.servers = [];
  if (!state.config.stats || typeof state.config.stats !== 'object') {
    state.config.stats = { launches: 0, playtimeMs: 0, lastSessionMs: 0, firstPlayed: null };
  }

  if (window.i18n) window.i18n.setLanguage(state.config.language || 'tr');
  applyTheme(state.config.theme || 'blue');

  if (hasBridge() && typeof window.launcher.microsoftStatus === 'function') {
    try {
      const status = await window.launcher.microsoftStatus();
      if (status && typeof status === 'object') {
        state.accounts = Array.isArray(status.accounts) ? status.accounts : [];
        state.msHasToken = !!status.hasToken;
        state.config.accountType = status.accountType === 'microsoft' ? 'microsoft' : 'offline';
        state.config.microsoftAccount = status.microsoftAccount || state.config.microsoftAccount || null;
      }
    } catch (err) {
      console.error('Microsoft status load failed:', err);
    }
  }

  if (window.launcherExtras && typeof window.launcherExtras.init === 'function') {
    await window.launcherExtras.init(state.config);
  }
  if (window.launcherTools && typeof window.launcherTools.init === 'function') {
    await window.launcherTools.init(state.config);
  }
  if (window.launcherFeatures && typeof window.launcherFeatures.init === 'function') {
    await window.launcherFeatures.init(state.config);
  }

  applyConfigToUI();
  setPlayState('ready');
  window.refreshLocalSkin?.();
  $('log-toggle').textContent = t('showLog');
  await refreshVersions();
  appendLog(t('readyLog'));
}

document.addEventListener('DOMContentLoaded', boot);
