/**
 * EZ LAUNCHER — ek özellikler (renderer)
 * Sunucular, modlar, profil/istatistik, oyun ayarları, tema/dil ve güncelleme.
 */
(function () {
  const UI = () => window.launcherUI;
  const S = () => window.launcherState;
  const B = () => window.launcher;

  let pendingUpdate = null;
  let initialized = false;
  let serverPings = {};
  let serverPingSummary = '';

  const t = (key, vars) => (window.i18n && window.i18n.t ? window.i18n.t(key, vars) : key);
  const $ = (id) => document.getElementById(id);
  const qa = (sel) => Array.from(document.querySelectorAll(sel));

  function toast(message, type) {
    if (UI()) UI().showToast(message, type);
  }

  function modal(title, body, kind) {
    if (UI()) UI().showModal({ title, body, kind });
  }

  function hasBridge() {
    return typeof window.launcher === 'object' && window.launcher !== null;
  }

  function showPage(page) {
    qa('.nav-item[data-page]').forEach((btn) => btn.classList.toggle('active', btn.dataset.page === page));
    qa('.page').forEach((p) => p.classList.toggle('active', p.id === `page-${page}`));
    if (UI()) UI().onPageShown ? UI().onPageShown(page) : null;
  }

  function persist() {
    if (UI()) return UI().persistConfig(false);
    return Promise.resolve(false);
  }

  // ---------- Microsoft hesap listesi ----------
  function renderAccounts(accounts) {
    const container = $('ms-account-list');
    if (!container) return;
    const list = Array.isArray(accounts) ? accounts : [];
    S().accounts = list;
    if (!list.length) {
      container.hidden = true;
      container.innerHTML = '';
      return;
    }
    container.hidden = !(S().config.accountType === 'microsoft');
    const active = S().config.microsoftAccount;
    container.innerHTML = list
      .map((a) => {
        const isActive = active && (a.id === active.uuid || a.uuid === active.uuid || a.name === active.name);
        return `
          <div class="ms-account-row ${isActive ? 'active' : ''}" data-id="${UI().escapeHtml(a.id)}">
            <img src="https://mc-heads.net/avatar/${encodeURIComponent(a.name)}/36" alt="" />
            <span class="ms-row-name">${UI().escapeHtml(a.name)}</span>
            ${isActive ? `<span class="badge-active">${t('active')}</span>` : ''}
            <span class="ms-row-actions">
              ${isActive ? '' : `<button class="mini-btn" data-action="switch" title="${t('switch')}">${t('switch')}</button>`}
              <button class="mini-btn danger" data-action="remove" title="${t('remove')}">${t('remove')}</button>
            </span>
          </div>`;
      })
      .join('');

    container.querySelectorAll('button[data-action]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (S().launching || S().running) return toast(t('accountLock'), 'error');
        const id = btn.closest('.ms-account-row').dataset.id;
        const action = btn.dataset.action;
        if (!hasBridge()) return toast(t('electronRequired'), 'error');
        try {
          const res = action === 'switch'
            ? await B().switchAccount(id)
            : await B().removeAccount(id);
          if (!res || !res.ok) return toast((res && res.error) || '?', 'error');
          const status = res.status || (await B().microsoftStatus());
          S().accounts = Array.isArray(status.accounts) ? status.accounts : [];
          S().msHasToken = !!status.hasToken;
          S().config.accountType = status.accountType === 'microsoft' && status.microsoftAccount ? 'microsoft' : 'offline';
          S().config.microsoftAccount = S().config.accountType === 'microsoft' ? status.microsoftAccount : null;
          UI().updateAccountUI();
          await persist();
          toast(action === 'switch'
            ? t('msSwitchDone', { name: status.microsoftAccount ? status.microsoftAccount.name : '' })
            : t('msLoginRemoved'), 'success');
        } catch (err) {
          toast(String(err && err.message ? err.message : err), 'error');
        }
      });
    });
  }

  // ---------- Sunucular ----------
  function visibleServers() {
    const { servers, accountType } = S().config;
    if (!Array.isArray(servers)) return [];
    return servers.filter(s => accountType === 'microsoft' || !['hypixel','cubecraft'].includes(s.id));
  }

  const turkishHosts = new Set(['play.craftavia.net', 'play.livamc.com', 'play.asilnetwork.net',
    'play.knightnw.com', 'play.eldoria.com.tr']);
  function isTurkishServer(server) {
    return turkishHosts.has(server.host.toLowerCase()) && Number(server.port) === 25565;
  }

  function serverBadge(server) {
    const tr = isTurkishServer(server);
    if (tr || ['pika','jartex'].includes(server.id)) {
      const badge = tr ? '<span class="version-badge snapshot">TR</span> ' : '';
      return `${badge}<span class="version-badge installed">${t('offlineSupported')}</span>`;
    }
    if (['hypixel','cubecraft'].includes(server.id)) {
      return '<span class="version-badge snapshot">Microsoft</span>';
    }
    return '';
  }

  function serverPingBadge(server) {
    const status = serverPings[server.id];
    if (!status) return '';
    if (status.pending) return `<span class="server-ping pending">${t('checkingStatus')}</span>`;
    if (status.online) {
      const title = UI().escapeHtml([status.motd, status.version].filter(Boolean).join(' · '));
      return `<span class="server-ping online" title="${title}">${t('playersOnline', { online: status.players.online, max: status.players.max })} · ${status.pingMs} ms</span>`;
    }
    const reason = status.error === 'timeout' ? t('pingTimeout') : status.error === 'invalidHost' ? t('pingInvalidHost') : t('pingNoResponse');
    return `<span class="server-ping offline">${t('serverOffline')} · ${UI().escapeHtml(reason)}</span>`;
  }

  async function refreshServerStatus() {
    if (!hasBridge()) return toast(t('electronRequired'), 'error');
    const servers = visibleServers();
    const summary = $('server-status-summary');
    const btn = $('btn-refresh-server-status');
    if (!servers.length) {
      serverPings = {};
      serverPingSummary = '';
      if (summary) summary.textContent = '';
      renderServers();
      return;
    }
    if (btn) btn.disabled = true;
    const next = {};
    for (const server of servers) next[server.id] = { pending: true };
    serverPings = next;
    if (summary) summary.textContent = t('checkingStatus');
    renderServers();
    try {
      const res = await B().pingServers(servers.map((s) => ({ id: s.id, host: s.host, port: s.port })));
      if (!res || !res.ok) throw Error((res && res.error) || t('pingNoResponse'));
      serverPings = res.results || {};
      const online = Object.values(serverPings).filter((item) => item && item.online).length;
      const time = new Date().toLocaleTimeString(S().config.language === 'en' ? 'en-US' : 'tr-TR', { hour: '2-digit', minute: '2-digit' });
      serverPingSummary = `${t('serverStatusSummary', { online, total: servers.length })} · ${t('statusLastChecked', { time })}`;
    } catch (err) {
      serverPings = {};
      serverPingSummary = '';
      toast(String(err && err.message ? err.message : err), 'error');
    }
    if (summary) summary.textContent = serverPingSummary;
    renderServers();
    if (btn) btn.disabled = false;
  }

  function renderQuickServers() {
    const select = $('quick-server-select');
    if (!select) return;
    const servers = visibleServers();
    const current = select.value;
    select.innerHTML = `<option value="">${t('selectServer')}</option>`;
    for (const s of servers) {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = `${isTurkishServer(s) ? '[TR] ' : ''}${s.name} — ${s.host}${s.port && s.port !== 25565 ? ':' + s.port : ''}`;
      select.appendChild(opt);
    }
    if (servers.some((s) => s.id === current)) select.value = current;
  }

  function renderServers() {
    const container = $('server-list');
    if (!container) return;
    const servers = visibleServers();
    $('server-count').textContent = String(servers.length);
    const summary = $('server-status-summary');
    if (summary && serverPingSummary) summary.textContent = serverPingSummary;
    if (!servers.length) {
      container.innerHTML = `<div class="empty-state">${t('noServers')}</div>`;
      if (summary) summary.textContent = '';
      renderQuickServers();
      return;
    }

    container.innerHTML = servers
      .map(
        (s) => `
        <div class="server-row" data-id="${UI().escapeHtml(s.id)}">
          <div class="row-icon">${UI().escapeHtml(s.name.slice(0,2).toUpperCase())}</div>
          <div class="row-info">
            <p class="row-title">${UI().escapeHtml(s.name)} ${serverBadge(s)}</p>
            <p class="row-meta mono">${UI().escapeHtml(s.host)}:${Number(s.port) || 25565} ${serverPingBadge(s)}</p>
          </div>
          <div class="row-actions">
            <button class="btn-small" data-action="join">${t('join')}</button>
            <button class="btn-small" data-action="delete">${t('delete')}</button>
          </div>
        </div>`
      )
      .join('');

    container.querySelectorAll('.server-row').forEach((row) => {
      const server = servers.find((s) => s.id === row.dataset.id);
      if (!server) return;
      row.querySelector('[data-action="join"]').addEventListener('click', () => quickJoin(server));
      row.querySelector('[data-action="delete"]').addEventListener('click', async () => {
        S().config.servers = S().config.servers.filter((s) => s.id !== server.id);
        delete serverPings[server.id];
        await persist();
        renderServers();
        toast(t('serverRemoved'), 'success');
      });
    });
    renderQuickServers();
  }

  function quickJoin(serverArg) {
    let server = serverArg;
    if (!server) {
      const id = $('quick-server-select') && $('quick-server-select').value;
      server = visibleServers().find((s) => s.id === id);
      if (!server) return toast(t('selectServer'), 'error');
    }
    showPage('home');
    toast(t('serverJoin', { name: server.name }), 'info');
    if (UI()) UI().handlePlay(server);
  }

  function initServers() {
    const btn = $('btn-add-server');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      const name = $('server-name').value.trim();
      const host = $('server-host').value.trim();
      const port = parseInt($('server-port').value, 10) || 25565;
      const hint = $('server-form-hint');
      if (!name || !host) {
        hint.textContent = t('serverInvalid');
        hint.className = 'field-hint error';
        return;
      }
      if ((S().config.servers || []).some((s) => s.host.toLowerCase() === host.toLowerCase() && s.port === port)) {
        hint.textContent = t('serverExists');
        hint.className = 'field-hint error';
        return;
      }
      const server = {
        id: `srv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        name,
        host,
        port: Math.max(1, Math.min(65535, port)),
      };
      if (!Array.isArray(S().config.servers)) S().config.servers = [];
      S().config.servers.push(server);
      $('server-name').value = '';
      $('server-host').value = '';
      $('server-port').value = '25565';
      hint.textContent = '';
      hint.className = 'field-hint';
      await persist();
      renderServers();
      toast(t('serverAdded', { name }), 'success');
    });
    const refresh = $('btn-refresh-server-status');
    if (refresh) refresh.addEventListener('click', refreshServerStatus);
  }

  // ---------- Mod yükleyici ve Modrinth ----------
  function loaderLabel(loader) {
    if (loader === 'fabric') return 'Fabric';
    if (loader === 'forge') return 'Forge';
    return t('vanilla');
  }

  async function refreshLoaderStatus() {
    const el = $('loader-status');
    if (!el) return;
    const loader = S().config.modLoader || 'vanilla';
    if (loader === 'vanilla') {
      el.textContent = t('loaderVanilla');
      el.className = 'loader-status';
      return;
    }
    if (!hasBridge()) return;
    try {
      const res = await B().getLoaderStatus({
        gameDir: S().config.gameDir,
        mcVersion: S().config.version,
        loader,
      });
      el.textContent = res && res.ready ? `${loaderLabel(loader)}: ${t('loaderReady')}` : `${loaderLabel(loader)}: ${t('loaderMissing')}`;
      el.className = `loader-status${res && res.ready ? '' : ' missing'}`;
    } catch (err) {
      el.textContent = t('loaderInstallFail');
      el.className = 'loader-status missing';
    }
  }

  async function installLoader() {
    const loader = S().config.modLoader || 'vanilla';
    if (loader === 'vanilla') return toast(t('pickLoader'), 'error');
    if (!hasBridge()) return toast(t('electronRequired'), 'error');
    const btn = $('btn-install-loader');
    btn.disabled = true;
    $('loader-progress').innerHTML = `<span class="download-spin"></span>${t('loaderInstall', { loader: loaderLabel(loader) })}`;
    try {
      const res = await B().installLoader({
        gameDir: S().config.gameDir,
        mcVersion: S().config.version,
        loader,
      });
      if (!res || !res.ok) {
        modal(t('loaderInstallFail'), (res && res.error) || '?', 'error');
      } else {
        toast(t('loaderInstalled', { loader: loaderLabel(loader) }), 'success');
      }
    } catch (err) {
      modal(t('loaderInstallFail'), String(err && err.message ? err.message : err), 'error');
    } finally {
      btn.disabled = false;
      $('loader-progress').textContent = '';
      refreshLoaderStatus();
      if (B() && B().listVersions) UI().refreshVersions();
    }
  }

  async function searchMods() {
    const hint = $('mod-search-hint');
    const results = $('modrinth-results');
    if (!hint || !results) return;
    const type = $('mod-search-type')?.value || 'mod';
    const loader = S().config.modLoader || 'vanilla';
    if (type === 'mod' && loader === 'vanilla') {
      hint.textContent = t('pickLoader');
      hint.className = 'field-hint error';
      results.innerHTML = '';
      return;
    }
    if (!hasBridge()) return toast(t('electronRequired'), 'error');
    const query = $('mod-search-input').value.trim();
    hint.innerHTML = `<span class="download-spin"></span>${t('searching')}`;
    hint.className = 'field-hint';
    results.innerHTML = '';
    try {
      const res = await B().searchModrinth({
        query,
        mcVersion: S().config.version,
        loader,
        projectType: type,
      });
      if (!res || !res.ok) {
        hint.textContent = (res && res.error) || t('searchFail');
        hint.className = 'field-hint error';
        return;
      }
      if (!res.mods.length) {
        hint.textContent = t('searchEmpty');
        hint.className = 'field-hint';
        return;
      }
      hint.textContent = '';
      results.innerHTML = res.mods
        .map(
          (m) => `
          <div class="mod-card" data-id="${UI().escapeHtml(m.id)}">
            <img src="${UI().escapeHtml(m.iconUrl || '')}" alt="" onerror="this.style.visibility='hidden'" />
            <div class="row-info">
              <p class="row-title">${UI().escapeHtml(m.title)}</p>
              <p class="row-meta">${UI().escapeHtml(m.description || '')}</p>
              <p class="row-meta">${t('downloads', { n: UI().formatNumber(m.downloads) })} • ${t('byAuthor', { name: UI().escapeHtml(m.author || '-') })}</p>
            </div>
            <button class="btn-small" data-action="install">${t('install')}</button>
          </div>`
        )
        .join('');
      results.querySelectorAll('.mod-card').forEach((card) => {
        card.querySelector('[data-action="install"]').addEventListener('click', () => installMod(card.dataset.id, card));
      });
    } catch (err) {
      hint.textContent = t('searchFail');
      hint.className = 'field-hint error';
    }
  }

  async function installMod(projectId, card) {
    if (!hasBridge()) return toast(t('electronRequired'), 'error');
    const btn = card && card.querySelector('button');
    if (btn) btn.disabled = true;
    const hint = $('mod-search-hint');
    try {
      const type = $('mod-search-type')?.value || 'mod';
      const res = await B().installModrinthMod({
        gameDir: S().config.gameDir,
        projectId,
        mcVersion: S().config.version,
        loader: S().config.modLoader,
        projectType: type,
      });
      if (!res || !res.ok) {
        modal(t('modInstallFail'), (res && res.error) || '?', 'error');
      } else {
        toast(t('modInstalled', { name: res.fileName }), 'success');
        if (type === 'mod') refreshMods();
        else window.launcherTools?.refreshContent?.();
      }
    } catch (err) {
      modal(t('modInstallFail'), String(err && err.message ? err.message : err), 'error');
    } finally {
      if (btn) btn.disabled = false;
      if (hint) hint.textContent = '';
    }
  }

  async function refreshMods() {
    const container = $('mods-list');
    if (!container) return;
    if (!hasBridge()) {
      container.innerHTML = `<div class="empty-state">${t('noMods')}</div>`;
      return;
    }
    try {
      const res = await B().listMods(S().config.gameDir);
      const mods = res && Array.isArray(res.mods) ? res.mods : [];
      $('mod-count').textContent = String(mods.length);
      if (!mods.length) {
        container.innerHTML = `<div class="empty-state">${t('noMods')}</div>`;
        return;
      }
      container.innerHTML = mods
        .map(
          (m) => `
          <div class="mod-row ${m.enabled ? '' : 'disabled'}" data-name="${UI().escapeHtml(m.name)}">
            <div class="row-icon">JAR</div>
            <div class="row-info">
              <p class="row-title">${UI().escapeHtml(m.baseName)}</p>
              <p class="row-meta">${UI().formatNumber(m.size)} B • ${UI().formatDate(m.modifiedAt)}</p>
            </div>
            <span class="mod-badge ${m.enabled ? 'on' : 'off'}">${m.enabled ? t('enabled') : t('disabled')}</span>
            <div class="row-actions">
              <button class="btn-small" data-action="toggle">${m.enabled ? t('disabled') : t('enabled')}</button>
              <button class="btn-small" data-action="delete">${t('delete')}</button>
            </div>
          </div>`
        )
        .join('');
      container.querySelectorAll('.mod-row').forEach((row) => {
        const name = row.dataset.name;
        row.querySelector('[data-action="toggle"]').addEventListener('click', async () => {
          const res = await B().toggleMod({ gameDir: S().config.gameDir, name });
          if (res && res.ok) {
            toast(t('modToggle'), 'success');
            refreshMods();
          }
        });
        row.querySelector('[data-action="delete"]').addEventListener('click', async () => {
          const res = await B().deleteMod({ gameDir: S().config.gameDir, name });
          if (res && res.ok) {
            toast(t('modDelete'), 'success');
            refreshMods();
          }
        });
      });
    } catch (err) {
      container.innerHTML = `<div class="empty-state">${t('modsFailed') || '?'}</div>`;
    }
  }

  async function openModsFolder() {
    if (!hasBridge()) return toast(t('electronRequired'), 'error');
    const res = await B().openModsFolder(S().config.gameDir);
    if (!res || !res.ok) toast(t('openFolderFail'), 'error');
  }

  function initMods() {
    const installBtn = $('btn-install-loader');
    if (installBtn) installBtn.addEventListener('click', installLoader);
    const searchBtn = $('btn-search-mods');
    if (searchBtn) searchBtn.addEventListener('click', searchMods);
    const searchInput = $('mod-search-input');
    if (searchInput) {
      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') searchMods();
      });
    }
    const openBtn = $('btn-open-mods');
    if (openBtn) openBtn.addEventListener('click', openModsFolder);
  }

  // ---------- Profil / istatistikler ----------
  function renderStats() {
    const stats = (S().config && S().config.stats) || {};
    if ($('stat-launches')) $('stat-launches').textContent = UI().formatNumber(stats.launches || 0);
    if ($('stat-playtime')) $('stat-playtime').textContent = UI().formatPlaytime(stats.playtimeMs || 0);
    if ($('stat-session')) $('stat-session').textContent = UI().formatPlaytime(stats.lastSessionMs || 0);
    if ($('stat-version')) $('stat-version').textContent = S().config.version || '1.20';

    const nameInput = $('skin-name-input');
    if (nameInput && !nameInput.dataset.touched) {
      const active = S().config.accountType === 'microsoft' ? S().config.microsoftAccount : null;
      nameInput.value = active ? active.name : S().config.username || 'Steve';
    }
  }

  function previewSkin() {
    const name = ($('skin-name-input').value || '').trim() || 'Steve';
    const img = $('profile-skin-img');
    img.src = `https://mc-heads.net/body/${encodeURIComponent(name)}/180`;
    img.onerror = () => {
      img.onerror = null;
      img.src = 'https://mc-heads.net/body/Steve/180';
    };
  }

  function initProfile() {
    const input = $('skin-name-input');
    if (input) {
      input.addEventListener('input', () => {
        input.dataset.touched = '1';
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') previewSkin();
      });
    }
    const btn = $('btn-skin-preview');
    if (btn) btn.addEventListener('click', previewSkin);
  }

  // ---------- Oyun ayarları (options.txt) ----------
  const OPTION_KEYS = ['fov', 'renderDistance', 'guiScale', 'sensitivity', 'lang', 'fullscreen', 'vsync'];

  async function loadGameOptions(showToastMsg = false) {
    if (!hasBridge()) return;
    try {
      const res = await B().getGameOptions(S().config.gameDir);
      if (!res || !res.ok) throw new Error(res && res.error ? res.error : '?');
      const v = res.values || {};
      $('opt-fov').value = v.fov || '70';
      $('opt-render').value = ['8', '12', '16', '24', '32'].includes(v.renderDistance) ? v.renderDistance : '16';
      $('opt-gui').value = ['0', '1', '2', '3', '4'].includes(v.guiScale) ? v.guiScale : '0';
      $('opt-sensitivity').value = v.sensitivity || '0.5';
      $('opt-lang').value = v.lang === 'en_us' ? 'en_us' : 'tr_tr';
      $('opt-fullscreen').checked = v.fullscreen === 'true';
      $('opt-vsync').checked = v.vsync !== 'false';
      if (showToastMsg) toast(t('optionsLoaded'), 'success');
    } catch (err) {
      const status = $('options-status');
      if (status) {
        status.textContent = t('optionsFailed');
        status.className = 'save-status error';
      }
    }
  }

  async function saveGameOptions() {
    if (!hasBridge()) return toast(t('electronRequired'), 'error');
    const updates = {
      fov: $('opt-fov').value || '70',
      renderDistance: $('opt-render').value || '16',
      guiScale: $('opt-gui').value || '0',
      sensitivity: $('opt-sensitivity').value || '0.5',
      lang: $('opt-lang').value || 'tr_tr',
      fullscreen: $('opt-fullscreen').checked ? 'true' : 'false',
      vsync: $('opt-vsync').checked ? 'true' : 'false',
    };
    try {
      const res = await B().saveGameOptions({ gameDir: S().config.gameDir, updates });
      const status = $('options-status');
      if (res && res.ok) {
        status.textContent = t('optionsSaved');
        status.className = 'save-status';
        toast(t('optionsSaved'), 'success');
      } else {
        status.textContent = (res && res.error) || t('optionsFailed');
        status.className = 'save-status error';
      }
    } catch (err) {
      toast(String(err && err.message ? err.message : err), 'error');
    }
  }

  function initGameOptions() {
    const load = $('btn-load-options');
    const save = $('btn-save-options');
    if (load) load.addEventListener('click', () => loadGameOptions(true));
    if (save) save.addEventListener('click', saveGameOptions);
  }

  // ---------- Tema / dil / güncelleme ----------
  async function setTheme(theme) {
    UI().applyTheme(theme);
    S().config.theme = theme;
    await persist();
    toast(t('themeChanged'), 'success');
  }

  async function setLanguage(lang) {
    const next = lang === 'en' ? 'en' : 'tr';
    window.i18n.setLanguage(next);
    S().config.language = next;
    qa('#language-choices .choice').forEach((btn) => btn.classList.toggle('active', btn.dataset.lang === next));
    UI().applyConfigToUI();
    UI().populateVersionSelect();
    if (UI().setPlayState) UI().setPlayState(S().running ? 'running' : S().launching ? 'launching' : 'ready');
    if ($('log-toggle')) $('log-toggle').textContent = t('showLog');
    renderAccounts(S().accounts);
    renderServers();
    refreshMods();
    renderStats();
    UI().renderVersions();
    await persist();
    toast(t('languageChanged'), 'success');
  }

  function setUpdateProgress(percent, message) {
    const box = $('update-progress');
    const status = $('update-status');
    const fill = $('update-fill');
    if (!box || !status || !fill) return;
    box.hidden = false;
    if (percent === null || percent === undefined || Number.isNaN(Number(percent))) {
      fill.classList.add('indeterminate');
      fill.style.width = '';
    } else {
      const p = Math.max(0, Math.min(100, Math.round(Number(percent))));
      fill.classList.remove('indeterminate');
      fill.style.width = `${p}%`;
    }
    if (message) status.textContent = message;
  }

  function showUpdateResult(result, automatic) {
    if (!result) return;
    const status = $('update-status');
    const notes = $('update-notes');
    if (!result.ok) {
      if (status) status.textContent = (result.error || t('updateFail'));
      if (status) status.className = 'field-hint error';
      if (!automatic) modal(t('updateFail'), result.error || '?', 'error');
      return;
    }
    if (status) status.className = 'field-hint';
    pendingUpdate = result.hasUpdate ? result : null;
    if (result.hasUpdate) {
      if (status) status.textContent = t('updateAvailable', { v: result.version });
      if (notes) notes.textContent = result.notes ? t('updateNotes', { notes: result.notes }) : '';
      if (automatic) toast(t('updateAvailable', { v: result.version }), 'info');
    } else {
      if (status) status.textContent = t('updateNoUpdate', { v: result.currentVersion || S().config.version || '2.3.0' });
      if (notes) notes.textContent = '';
      if (!automatic) toast(status.textContent, 'success');
    }
  }

  async function checkUpdate() {
    if (!hasBridge()) return toast(t('electronRequired'), 'error');
    const url = $('update-url').value.trim() || S().config.updateUrl;
    if (!url) {
      toast(t('updateUrlEmpty'), 'error');
      return;
    }
    S().config.updateUrl = url;
    await persist();
    setUpdateProgress(null, t('updateChecking'));
    try {
      const res = await B().checkUpdate(url);
      showUpdateResult(res, false);
      if (!res || !res.ok || !res.hasUpdate) {
        const box = $('update-progress');
        if (box) box.hidden = true;
      }
    } catch (err) {
      showUpdateResult({ ok: false, error: String(err && err.message ? err.message : err) }, false);
    }
  }

  async function downloadUpdate() {
    if (!hasBridge()) return toast(t('electronRequired'), 'error');
    const url = $('update-url').value.trim() || S().config.updateUrl;
    if (!url) return toast(t('updateUrlEmpty'), 'error');
    if (!pendingUpdate || pendingUpdate.url === url) {
      setUpdateProgress(null, t('updateChecking'));
      const res = await B().checkUpdate(url);
      showUpdateResult(res, true);
      if (!res || !res.ok || !res.hasUpdate) return;
    }
    setUpdateProgress(0, t('updateDownloading'));
    try {
      const downloaded = await B().downloadUpdate(pendingUpdate);
      if (!downloaded || !downloaded.ok) {
        modal(t('updateFail'), (downloaded && downloaded.error) || '?', 'error');
        return;
      }
      setUpdateProgress(100, t('updateReady'));
      const applied = await B().applyUpdate({ path: downloaded.path });
      if (!applied || !applied.ok) {
        modal(t('updateFail'), (applied && applied.error) || t('updateDev'), 'error');
      } else if (applied.mode === 'setup') {
        setUpdateProgress(100, t('updateSetupApplying'));
      }
    } catch (err) {
      modal(t('updateFail'), String(err && err.message ? err.message : err), 'error');
    }
  }

  function initPreferencesAndUpdates() {
    qa('#theme-choices .choice').forEach((btn) => {
      btn.addEventListener('click', () => setTheme(btn.dataset.theme));
    });
    qa('#language-choices .choice').forEach((btn) => {
      btn.addEventListener('click', () => setLanguage(btn.dataset.lang));
    });
    const check = $('btn-check-update');
    if (check) check.addEventListener('click', checkUpdate);
    const download = $('btn-download-update');
    if (download) download.addEventListener('click', downloadUpdate);

    if (hasBridge()) {
      B().onUpdateAvailable((res) => showUpdateResult(res, true));
      B().onUpdateError((err) => {
        const status = $('update-status');
        if (status) {
          status.textContent = (err && err.error) || t('updateFail');
          status.className = 'field-hint error';
        }
      });
      B().onUpdateProgress((data) => setUpdateProgress(data && data.percent));
      B().onModsProgress((data) => {
        if (!data || !data.message) return;
        const hint = $('mod-search-hint');
        if (hint) {
          hint.innerHTML = `<span class="download-spin"></span>${UI().escapeHtml(data.message)}${
            data.percent !== null && data.percent !== undefined ? ` %${data.percent}` : ''
          }`;
          hint.className = 'field-hint';
        }
      });
      B().onLoaderProgress((data) => {
        const el = $('loader-progress');
        if (!el || !data) return;
        el.innerHTML = `<span class="download-spin"></span>${UI().escapeHtml(data.message || t('loaderInstall'))}${
          data.percent !== null && data.percent !== undefined ? ` %${data.percent}` : ''
        }`;
      });
      B().onModsError((err) => toast((err && err.error) || t('modInstallFail'), 'error'));
    }
  }

  // ---------- Yedekleme ve tanılama ----------
  let diagCache = null;

  function backupStatus(message) {
    const el = $('backup-status');
    if (el) el.textContent = message || '';
  }

  async function createBackup() {
    if (!hasBridge()) return toast(t('electronRequired'), 'error');
    const btn = $('backup-create');
    if (btn) btn.disabled = true;
    backupStatus(t('backupWorking'));
    try {
      const res = await B().createBackup();
      if (!res || res.canceled) return backupStatus(t('backupCanceled'));
      if (!res.ok) {
        const message = t(res.error || 'backupInvalid');
        backupStatus(message);
        return toast(message, 'error');
      }
      const name = String(res.path || '').split(/[\\/]/).pop();
      const detail = `${t('backupCreated', { name })} · ${t('backupCreatedDetail', { n: res.files, size: Math.round((res.bytes || 0) / 1024) })}`;
      backupStatus(detail);
      toast(detail, 'success');
      window.launcherTools?.refreshAutoBackups?.();
    } catch (err) {
      backupStatus(t('backupInvalid'));
      toast(String(err && err.message ? err.message : err), 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function restoreBackup() {
    if (!hasBridge()) return toast(t('electronRequired'), 'error');
    const btn = $('backup-restore');
    if (btn) btn.disabled = true;
    backupStatus(t('backupRestoring'));
    try {
      const res = await B().restoreBackup();
      if (!res || res.canceled) return backupStatus(t('backupCanceled'));
      if (!res.ok) {
        const message = t(res.error || 'backupInvalid');
        backupStatus(message);
        return toast(message, 'error');
      }
      const message = t('backupRestored', { n: res.files });
      backupStatus(message);
      toast(message, 'success');
      setTimeout(() => location.reload(), 700);
    } catch (err) {
      backupStatus(t('backupInvalid'));
      toast(String(err && err.message ? err.message : err), 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  const diagLabels = {
    gameDir: 'diagGameDir', clientJar: 'diagClientJar', java: 'diagJava', mods: 'diagMods',
    skin: 'diagSkin', log: 'diagLog', install: 'diagInstall',
  };

  function diagStatus(message) {
    const el = $('diag-status');
    if (el) el.textContent = message || '';
  }

  function renderDiagnostics(data) {
    diagCache = data;
    const esc = UI().escapeHtml;
    const info = $('diag-info');
    const rows = [
      [t('diagLauncherVersion'), data.appVersion],
      [t('diagElectron'), `${data.electron} · Node ${data.node}`],
      [t('diagOs'), data.os],
      [t('diagMemory'), data.memory],
      [t('diagVersions'), String(data.versions)],
      [t('diagRuntimes'), data.runtimes.length ? data.runtimes.map((r) => r.name).join(', ') : '-'],
    ];
    info.innerHTML = rows.map(([label, value]) => `<div class="diag-info-row"><span>${esc(label)}</span><strong>${esc(String(value))}</strong></div>`).join('');
    $('diag-checks').innerHTML = (data.checks || []).map((check) => `
      <div class="diag-check ${check.ok ? 'ok' : 'warn'}">
        <span class="diag-dot"></span>
        <div class="diag-check-body">
          <p class="diag-check-title">${esc(t(diagLabels[check.id] || check.id))} <span class="diag-badge ${check.ok ? 'ok' : 'warn'}">${esc(t(check.ok ? 'diagCheckOk' : 'diagCheckWarn'))}</span></p>
          <p class="row-meta diag-detail">${esc(String(check.detail || ''))}</p>
        </div>
      </div>`).join('');
  }

  async function loadDiagnostics(quiet) {
    if (!hasBridge()) return toast(t('electronRequired'), 'error');
    diagStatus(t('diagWorking'));
    try {
      const log = $('launch-log') ? $('launch-log').textContent : '';
      const data = await B().getDiagnostics(log);
      renderDiagnostics(data);
      diagStatus(new Date().toLocaleTimeString(S().config.language === 'en' ? 'en-US' : 'tr-TR', { hour: '2-digit', minute: '2-digit' }));
    } catch (err) {
      diagStatus(String(err && err.message ? err.message : err));
    }
  }

  async function ensureDiagnostics() {
    if (!diagCache) await loadDiagnostics(true);
    return diagCache;
  }

  function initBackupAndDiagnostics() {
    const create = $('backup-create');
    const restore = $('backup-restore');
    if (create) create.addEventListener('click', createBackup);
    if (restore) restore.addEventListener('click', restoreBackup);
    const refresh = $('diag-refresh');
    if (refresh) refresh.addEventListener('click', () => loadDiagnostics(true));
    const copy = $('diag-copy');
    if (copy) copy.addEventListener('click', async () => {
      const data = await ensureDiagnostics();
      if (data && await B().copyDiagnostics(data.report)) {
        diagStatus(t('diagCopied'));
        toast(t('diagCopied'), 'success');
      }
    });
    const save = $('diag-save');
    if (save) save.addEventListener('click', async () => {
      const data = await ensureDiagnostics();
      if (!data) return;
      const res = await B().saveDiagnostics(data.report);
      if (res && res.ok) {
        const name = String(res.path || '').split(/[\\/]/).pop();
        diagStatus(t('diagSaved', { name }));
        toast(t('diagSaved', { name }), 'success');
      } else if (res && !res.canceled) {
        diagStatus(t('skinFailure'));
      }
    });
    const open = $('diag-open-logs');
    if (open) open.addEventListener('click', async () => {
      const res = await B().openLogs();
      if (!res || !res.ok) toast(t('diagNoLog'), 'error');
    });
  }

  // ---------- Ortak yaşam döngüsü ----------
  async function init(config) {
    if (initialized) {
      refreshAll();
      return;
    }
    initialized = true;
    if (config) S().config = { ...S().config, ...config };
    initServers();
    initMods();
    initProfile();
    initGameOptions();
    initPreferencesAndUpdates();
    initBackupAndDiagnostics();
    refreshAll();
  }

  function refreshUpdateMode() {
    const note = $('update-mode-note');
    if (!note) return;
    if (!hasBridge() || !B().getAppMode) return;
    B().getAppMode().then((mode) => {
      note.textContent = mode && !mode.portable ? t('updateSetupNote') : '';
    }).catch(() => {});
  }

  function refreshAll() {
    renderAccounts(S().accounts);
    renderServers();
    renderQuickServers();
    renderStats();
    refreshLoaderStatus();
    refreshMods();
    loadGameOptions(false);
    refreshUpdateMode();
  }

  function onPage(page) {
    if (page === 'servers') {
      renderServers();
      if (visibleServers().length && !Object.keys(serverPings).length && !$('btn-refresh-server-status')?.disabled) {
        refreshServerStatus().catch(() => {});
      }
    }
    if (page === 'mods') {
      refreshLoaderStatus();
      refreshMods();
    }
    if (page === 'profile') {
      renderStats();
      previewSkin();
    }
    if (page === 'settings') {
      loadGameOptions(false);
      refreshUpdateMode();
      if (hasBridge()) loadDiagnostics(true).catch(() => {});
    }
    if (window.launcherFeatures && typeof window.launcherFeatures.onPage === 'function') {
      try { window.launcherFeatures.onPage(page); } catch (err) { console.error('Feature page hook failed:', err); }
    }
  }

  window.launcherExtras = {
    init,
    refreshAll,
    onPage,
    quickJoin,
    renderAccounts,
    renderServers,
    refreshServerStatus,
    renderQuickServers,
    renderMods: refreshMods,
    renderStats,
    previewSkin,
    setLanguage,
    setTheme,
  };
})();
