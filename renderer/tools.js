/**
 * EZ LAUNCHER - araçlar arayüzü
 * Dünyalar, dosya doğrulama, kaynak/shader paketleri, mod paketi dışa aktarma,
 * Java çalışma zamanları, skin kütüphanesi, özel tema, güncelleme kanalı,
 * bildirimler ve ilk açılış sihirbazı.
 */
(function () {
  const UI = () => window.launcherUI;
  const S = () => window.launcherState;
  const B = () => window.launcher;
  const $ = (id) => document.getElementById(id);
  const qa = (sel) => Array.from(document.querySelectorAll(sel));

  const TEXT = {
    tr: {
      navWorlds: 'Dünyalar',
      worldsEyebrow: 'DÜNYALAR',
      worldsTitle: 'Dünyalar',
      worldsSub: 'Kayıtlı dünyalarını yedekle, kopyala veya temizle.',
      savedWorlds: 'Kayıtlı dünyalar',
      openFolder: 'Klasörü aç',
      refresh: 'Yenile',
      verifyRepair: 'Doğrula ve onar',
      exportModpack: 'Mod paketi dışa aktar',
      resourcePacks: 'Kaynak paketleri',
      shaderPacks: 'Shader paketleri',
      themeCustom: 'Özel',
      accentColor: 'Vurgu rengi',
      bgColor: 'Arka plan',
      panelColor: 'Panel',
      railColor: 'Kenar çubuğu',
      resetTheme: 'Sıfırla',
      javaRuntimes: 'Java çalışma zamanları',
      javaRuntimesDesc: 'Launcher klasöründe indirilmiş Java sürümleri.',
      downloadJava: 'Java indir',
      autoBackupLaunch: 'Başlatmadan önce otomatik yedek al',
      updateChannel: 'Kanal',
      channelStable: 'Kararlı',
      channelBeta: 'Beta',
      skinLibrary: 'Skin kütüphanesi',
      saveToLibrary: 'Kütüphaneye kaydet',
      wizardEyebrow: 'İLK KURULUM',
      wizardTitle: 'EZ LAUNCHER kurulumu',
      wizardSub: 'Üç kısa adımda hazır ol.',
      wizardStepAccount: 'Oyuncu adı',
      wizardAccountHint: 'Çevrimdışı oynayabilirsin; Microsoft hesabını sonra bağlayabilirsin.',
      wizardStepVersion: 'Minecraft sürümü',
      wizardVersionHint: 'İlk oyunda gerekli dosyalar otomatik indirilir.',
      wizardStepRam: 'Bellek (RAM)',
      skip: 'Atla',
      back: 'Geri',
      next: 'İleri',
      finish: 'Bitir',
      worldEmpty: 'Henüz kayıtlı dünya yok.',
      packEmpty: 'Henüz paket yok.',
      open: 'Aç',
      backup: 'Yedekle',
      clone: 'Kopyala',
      delete: 'Sil',
      enable: 'Etkinleştir',
      disable: 'Devre dışı',
      confirmDelete: 'Emin misin?',
      worldBackedUp: 'Dünya yedeklendi: {path}',
      worldCloned: 'Dünya kopyalandı: {name}',
      worldDeleted: 'Dünya silindi.',
      packToggled: 'Paket güncellendi: {name}',
      packDeleted: 'Paket silindi.',
      verifyRunning: 'Sürüm doğrulanıyor…',
      verifyDone: 'Doğrulama tamam: {version} · {missing} eksik dosya onarıldı.',
      verifyFailed: 'Doğrulama başarısız: {error}',
      modpackDone: 'Mod paketi oluşturuldu: {path}',
      javaDownloading: 'Java indiriliyor…',
      javaReady: 'Java hazır: {path}',
      javaDeleted: 'Java çalışma zamanı silindi.',
      skinSaved: 'Skin kütüphaneye kaydedildi: {name}',
      skinLoaded: 'Skin editöre yüklendi.',
      skinDeleted: 'Skin kütüphaneden silindi.',
      notificationsEmpty: 'Bildirim yok.',
      markAllRead: 'Tümünü okundu işaretle',
      channelChanged: 'Güncelleme kanalı: {channel}',
      themeSaved: 'Özel tema kaydedildi.',
      wizardDone: 'Kurulum tamamlandı. İyi oyunlar!',
      openPathFailed: 'Klasör açılamadı.',
      errorGeneric: 'İşlem başarısız: {error}',
      navGallery: 'Galeri',
      navLogs: 'Günlükler',
      galleryEyebrow: 'EKRAN GÖRÜNTÜLERİ',
      galleryTitle: 'Galeri',
      gallerySub: 'Oyun içinde aldığın ekran görüntülerini görüntüle ve yönet.',
      galleryShots: 'Ekran görüntüleri',
      galleryEmpty: 'Henüz ekran görüntüsü yok. Oyun içinde F2 ile fotoğraf çek.',
      galleryOpen: 'Aç',
      galleryView: 'Önizle',
      galleryDeleted: 'Ekran görüntüsü silindi.',
      close: 'Kapat',
      logsEyebrow: 'TANILAMA',
      logsTitle: 'Günlükler',
      logsSub: 'Oyun günlüğünü ve çökme raporlarını oku; olası nedeni anında gör.',
      latestLog: 'SON GÜNLÜK',
      crashReports: 'ÇÖKME RAPORLARI',
      logsEmpty: 'Henüz günlük dosyası yok. Oyunu bir kez başlatınca burada görünür.',
      logsNoCrash: 'Çökme raporu yok.',
      logsNoFile: 'Günlük dosyası okunamadı.',
      copyLog: 'Kopyala',
      logCopied: 'Günlük kopyalandı.',
      logLevelOk: 'Sorun algılanmadı',
      logLevelWarn: 'Dikkat',
      logLevelError: 'Hata algılandı',
      modUpdates: 'Mod güncellemeleri',
      modUpdatesDesc: 'Modrinth üzerindeki kurulu modların yeni sürümlerini bul ve tek tıkla güncelle.',
      checkModUpdates: 'Güncellemeleri kontrol et',
      modUpdatesChecking: 'Modrinth kontrol ediliyor…',
      modUpdatesNone: 'Tüm modlar güncel.',
      modUpdatesFound: '{count} güncelleme bulundu · {checked} mod kontrol edildi.',
      modUpdatesUnknown: 'Modrinth’te bulunamayan mod: {count}',
      update: 'Güncelle',
      modUpdated: 'Mod güncellendi: {name} ({version})',
      importModpack: 'Mod paketi içe aktar',
      importDone: 'Paket içe aktarıldı: {name} · {downloaded} dosya indirildi, {overrides} dosya kopyalandı.',
      importFailed: 'İçe aktarma başarısız: {error}',
      autoBackupsTitle: 'OTOMATİK YEDEKLER',
      autoBackupEmpty: 'Henüz otomatik yedek yok.',
      restore: 'Geri yükle',
      restoredAuto: 'Dünyalar geri yüklendi: {files} dosya ({worlds} dünya).',
      autoDeleted: 'Otomatik yedek silindi.',
      perfTitle: 'Performans profilleri (JVM)',
      perfDesc: 'Minecraft’a eklenecek ek Java bayraklarını seç veya kendin yaz.',
      perfFps: 'FPS odaklı',
      perfLowMem: 'Düşük bellek',
      perfDefault: 'Varsayılan',
      apply: 'Uygula',
      perfApplied: 'Performans ayarları kaydedildi.',
      perfActive: 'Etkin: {name}',
    },
    en: {
      navWorlds: 'Worlds',
      worldsEyebrow: 'WORLDS',
      worldsTitle: 'Worlds',
      worldsSub: 'Back up, clone or clean up your saved worlds.',
      savedWorlds: 'Saved worlds',
      openFolder: 'Open folder',
      refresh: 'Refresh',
      verifyRepair: 'Verify & repair',
      exportModpack: 'Export mod pack',
      resourcePacks: 'Resource packs',
      shaderPacks: 'Shader packs',
      themeCustom: 'Custom',
      accentColor: 'Accent color',
      bgColor: 'Background',
      panelColor: 'Panel',
      railColor: 'Sidebar',
      resetTheme: 'Reset',
      javaRuntimes: 'Java runtimes',
      javaRuntimesDesc: 'Java versions downloaded in the launcher folder.',
      downloadJava: 'Download Java',
      autoBackupLaunch: 'Auto backup before launching',
      updateChannel: 'Channel',
      channelStable: 'Stable',
      channelBeta: 'Beta',
      skinLibrary: 'Skin library',
      saveToLibrary: 'Save to library',
      wizardEyebrow: 'FIRST RUN',
      wizardTitle: 'EZ LAUNCHER setup',
      wizardSub: 'Ready in three short steps.',
      wizardStepAccount: 'Player name',
      wizardAccountHint: 'You can play offline; link a Microsoft account later.',
      wizardStepVersion: 'Minecraft version',
      wizardVersionHint: 'Required files download automatically on first play.',
      wizardStepRam: 'Memory (RAM)',
      skip: 'Skip',
      back: 'Back',
      next: 'Next',
      finish: 'Finish',
      worldEmpty: 'No saved worlds yet.',
      packEmpty: 'No packs yet.',
      open: 'Open',
      backup: 'Back up',
      clone: 'Clone',
      delete: 'Delete',
      enable: 'Enable',
      disable: 'Disable',
      confirmDelete: 'Are you sure?',
      worldBackedUp: 'World backed up: {path}',
      worldCloned: 'World cloned: {name}',
      worldDeleted: 'World deleted.',
      packToggled: 'Pack updated: {name}',
      packDeleted: 'Pack deleted.',
      verifyRunning: 'Verifying version…',
      verifyDone: 'Verification done: {version} · {missing} missing files repaired.',
      verifyFailed: 'Verification failed: {error}',
      modpackDone: 'Mod pack created: {path}',
      javaDownloading: 'Downloading Java…',
      javaReady: 'Java ready: {path}',
      javaDeleted: 'Java runtime deleted.',
      skinSaved: 'Skin saved to library: {name}',
      skinLoaded: 'Skin loaded into the editor.',
      skinDeleted: 'Skin removed from library.',
      notificationsEmpty: 'No notifications.',
      markAllRead: 'Mark all as read',
      channelChanged: 'Update channel: {channel}',
      themeSaved: 'Custom theme saved.',
      wizardDone: 'Setup complete. Have fun!',
      openPathFailed: 'Could not open folder.',
      errorGeneric: 'Action failed: {error}',
      navGallery: 'Gallery',
      navLogs: 'Logs',
      galleryEyebrow: 'SCREENSHOTS',
      galleryTitle: 'Gallery',
      gallerySub: 'View and manage the screenshots you took in game.',
      galleryShots: 'Screenshots',
      galleryEmpty: 'No screenshots yet. Press F2 in game to capture one.',
      galleryOpen: 'Open',
      galleryView: 'Preview',
      galleryDeleted: 'Screenshot deleted.',
      close: 'Close',
      logsEyebrow: 'DIAGNOSTICS',
      logsTitle: 'Logs',
      logsSub: 'Read the game log and crash reports; see the likely cause instantly.',
      latestLog: 'LATEST LOG',
      crashReports: 'CRASH REPORTS',
      logsEmpty: 'No log files yet. They appear here after you launch the game once.',
      logsNoCrash: 'No crash reports.',
      logsNoFile: 'Could not read the log file.',
      copyLog: 'Copy',
      logCopied: 'Log copied.',
      logLevelOk: 'No issue detected',
      logLevelWarn: 'Attention',
      logLevelError: 'Error detected',
      modUpdates: 'Mod updates',
      modUpdatesDesc: 'Find newer versions of installed mods on Modrinth and update with one click.',
      checkModUpdates: 'Check for updates',
      modUpdatesChecking: 'Checking Modrinth…',
      modUpdatesNone: 'All mods are up to date.',
      modUpdatesFound: '{count} updates found · {checked} mods checked.',
      modUpdatesUnknown: 'Mods not found on Modrinth: {count}',
      update: 'Update',
      modUpdated: 'Mod updated: {name} ({version})',
      importModpack: 'Import mod pack',
      importDone: 'Pack imported: {name} · {downloaded} files downloaded, {overrides} files copied.',
      importFailed: 'Import failed: {error}',
      autoBackupsTitle: 'AUTO BACKUPS',
      autoBackupEmpty: 'No automatic backups yet.',
      restore: 'Restore',
      restoredAuto: 'Worlds restored: {files} files ({worlds} worlds).',
      autoDeleted: 'Automatic backup deleted.',
      perfTitle: 'Performance profiles (JVM)',
      perfDesc: 'Pick extra Java flags for Minecraft or write your own.',
      perfFps: 'FPS focused',
      perfLowMem: 'Low memory',
      perfDefault: 'Default',
      apply: 'Apply',
      perfApplied: 'Performance settings saved.',
      perfActive: 'Active: {name}',
    },
  };

  function L(key, vars) {
    const lang = S()?.config?.language === 'en' ? 'en' : 'tr';
    let value = TEXT[lang][key] ?? TEXT.tr[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) value = value.split(`{${k}}`).join(String(v));
    return value;
  }

  const esc = (value) => (UI() ? UI().escapeHtml(String(value ?? '')) : String(value ?? ''));
  const toast = (message, type) => UI()?.showToast(message, type);
  const persist = () => UI()?.persistConfig(false) || Promise.resolve(false);

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n >= 1073741824) return `${(n / 1073741824).toFixed(1)} GB`;
    if (n >= 1048576) return `${(n / 1048576).toFixed(1)} MB`;
    if (n >= 1024) return `${Math.round(n / 1024)} KB`;
    return `${n} B`;
  }

  function applyLabels() {
    qa('[data-tools-label]').forEach((el) => {
      el.textContent = L(el.dataset.toolsLabel);
    });
  }

  function armConfirm(button, action) {
    if (button.dataset.armed === '1') {
      delete button.dataset.armed;
      return action();
    }
    button.dataset.armed = '1';
    const original = button.textContent;
    button.textContent = L('confirmDelete');
    setTimeout(() => {
      if (document.body.contains(button)) {
        button.dataset.armed = '';
        button.textContent = original;
      }
    }, 3200);
    return null;
  }

  // ---------- Dünyalar ----------
  async function loadWorlds() {
    if (!B()?.listWorlds || !$('world-list')) return;
    const res = await B().listWorlds();
    const worlds = (res && res.worlds) || [];
    const count = $('world-count');
    if (count) count.textContent = worlds.length;
    const list = $('world-list');
    if (!worlds.length) {
      list.innerHTML = `<div class="empty-state">${esc(L('worldEmpty'))}</div>`;
      return;
    }
    list.innerHTML = worlds
      .map(
        (world) => `
        <div class="world-row" data-folder="${esc(world.folder)}">
          <div class="row-icon">${esc(String(world.folder).slice(0, 2).toUpperCase())}</div>
          <div class="row-info">
            <p class="row-title">${esc(world.name)}</p>
            <p class="row-sub">${esc(world.folder)} · ${esc(formatBytes(world.size))} · ${esc(String(world.modifiedAt || '').slice(0, 10))}</p>
          </div>
          <div class="row-actions">
            <button class="btn-small" data-action="open">${esc(L('open'))}</button>
            <button class="btn-small" data-action="backup">${esc(L('backup'))}</button>
            <button class="btn-small" data-action="clone">${esc(L('clone'))}</button>
            <button class="btn-small danger" data-action="delete">${esc(L('delete'))}</button>
          </div>
        </div>`
      )
      .join('');
  }

  function bindWorlds() {
    $('btn-worlds-refresh')?.addEventListener('click', () => loadWorlds());
    $('btn-worlds-folder')?.addEventListener('click', async () => {
      const res = await B()?.openWorldsFolder?.();
      if (res && !res.ok) toast(L('openPathFailed'), 'error');
    });
    $('world-list')?.addEventListener('click', async (event) => {
      const button = event.target.closest('button[data-action]');
      if (!button) return;
      const row = button.closest('.world-row');
      const folder = row?.dataset.folder;
      if (!folder) return;
      const action = button.dataset.action;
      if (action === 'delete') {
        return armConfirm(button, async () => {
          const res = await B().deleteWorld({ folder });
          if (res && res.ok) {
            toast(L('worldDeleted'), 'success');
            loadWorlds();
          } else toast(L('errorGeneric', { error: res?.error || '?' }), 'error');
        });
      }
      if (action === 'open') {
        const res = await B().openWorld(folder);
        if (res && !res.ok) toast(L('openPathFailed'), 'error');
      }
      if (action === 'backup') {
        const res = await B().backupWorld({ folder });
        if (res && res.ok) toast(L('worldBackedUp', { path: res.path }), 'success');
        else toast(L('errorGeneric', { error: res?.error || '?' }), 'error');
      }
      if (action === 'clone') {
        const res = await B().cloneWorld({ folder });
        if (res && res.ok) {
          toast(L('worldCloned', { name: res.folder }), 'success');
          loadWorlds();
        } else toast(L('errorGeneric', { error: res?.error || '?' }), 'error');
      }
    });
  }

  // ---------- Kaynak / shader paketleri ----------
  async function loadPacks(kind) {
    if (!B()?.listContentPacks) return;
    const res = await B().listContentPacks({ kind });
    const packs = (res && res.packs) || [];
    const list = $(kind === 'shader' ? 'shaderpack-list' : 'resourcepack-list');
    const count = $(kind === 'shader' ? 'shaderpack-count' : 'resourcepack-count');
    if (count) count.textContent = packs.length;
    if (!list) return;
    if (!packs.length) {
      list.innerHTML = `<div class="empty-state">${esc(L('packEmpty'))}</div>`;
      return;
    }
    list.innerHTML = packs
      .map(
        (pack) => `
        <div class="pack-row" data-kind="${kind}" data-name="${esc(pack.name)}">
          <div class="row-icon">${esc(pack.directory ? 'DIR' : 'ZIP')}</div>
          <div class="row-info">
            <p class="row-title">${esc(pack.baseName)}</p>
            <p class="row-sub">${esc(formatBytes(pack.size))} · ${pack.enabled ? 'aktif' : 'devre dışı'}</p>
          </div>
          <div class="row-actions">
            <button class="btn-small" data-action="toggle">${esc(pack.enabled ? L('disable') : L('enable'))}</button>
            <button class="btn-small danger" data-action="delete">${esc(L('delete'))}</button>
          </div>
        </div>`
      )
      .join('');
  }

  function bindPacks() {
    for (const [kind, buttonId] of [['resource', 'btn-open-resourcepacks'], ['shader', 'btn-open-shaderpacks']]) {
      $(buttonId)?.addEventListener('click', async () => {
        const res = await B()?.openContentFolder?.({ kind });
        if (res && !res.ok) toast(L('openPathFailed'), 'error');
      });
      $(kind === 'shader' ? 'shaderpack-list' : 'resourcepack-list')?.addEventListener('click', async (event) => {
        const button = event.target.closest('button[data-action]');
        if (!button) return;
        const row = button.closest('.pack-row');
        const name = row?.dataset.name;
        if (!name) return;
        if (button.dataset.action === 'delete') {
          return armConfirm(button, async () => {
            const res = await B().deleteContentPack({ kind, name });
            if (res && res.ok) {
              toast(L('packDeleted'), 'success');
              loadPacks(kind);
            } else toast(L('errorGeneric', { error: res?.error || '?' }), 'error');
          });
        }
        const res = await B().toggleContentPack({ kind, name });
        if (res && res.ok) {
          toast(L('packToggled', { name: res.name }), 'success');
          loadPacks(kind);
        } else toast(L('errorGeneric', { error: res?.error || '?' }), 'error');
      });
    }
  }

  // ---------- Dosya doğrulama ----------
  function bindVerify() {
    $('btn-verify-version')?.addEventListener('click', async () => {
      if (!B()?.verifyVersion) return;
      const button = $('btn-verify-version');
      const status = $('verify-status');
      button.disabled = true;
      if (status) status.textContent = L('verifyRunning');
      const res = await B().verifyVersion({ version: S().config.version });
      button.disabled = false;
      if (res && res.ok) {
        if (status) status.textContent = L('verifyDone', { version: res.version, missing: res.missing });
      } else if (status) {
        status.textContent = L('verifyFailed', { error: res?.error || '?' });
      }
    });
  }

  // ---------- Mod paketi ----------
  function bindModpack() {
    $('btn-export-modpack')?.addEventListener('click', async () => {
      const res = await B()?.exportModpack?.({ name: `EZ-LAUNCHER-${S().config.version}` });
      if (!res || res.canceled) return;
      if (res.ok) toast(L('modpackDone', { path: res.path }), 'success');
      else toast(L('errorGeneric', { error: res.error || '?' }), 'error');
    });
  }

  // ---------- Java ----------
  async function loadJava() {
    if (!B()?.listJavaRuntimes || !$('java-runtime-list')) return;
    const res = await B().listJavaRuntimes();
    const runtimes = (res && res.runtimes) || [];
    const list = $('java-runtime-list');
    if (!runtimes.length) {
      list.innerHTML = `<div class="runtime-row"><div class="row-info"><p class="row-sub">Java ${S().config.version} için indirilecek.</p></div></div>`;
      return;
    }
    list.innerHTML = runtimes
      .map(
        (runtime) => `
        <div class="runtime-row" data-name="${esc(runtime.name)}">
          <div class="row-icon">J</div>
          <div class="row-info">
            <p class="row-title">${esc(runtime.name)}</p>
            <p class="row-sub">${esc(formatBytes(runtime.size))} · ${esc(runtime.javaExe || 'java.exe yok')}</p>
          </div>
          <div class="row-actions">
            <button class="btn-small danger" data-action="delete">${esc(L('delete'))}</button>
          </div>
        </div>`
      )
      .join('');
  }

  function bindJava() {
    $('java-runtime-list')?.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-action=delete]');
      if (!button) return;
      const name = button.closest('.runtime-row')?.dataset.name;
      if (!name) return;
      armConfirm(button, async () => {
        const res = await B().deleteJavaRuntime({ name });
        if (res && res.ok) {
          toast(L('javaDeleted'), 'success');
          loadJava();
        } else toast(L('errorGeneric', { error: res?.error || '?' }), 'error');
      });
    });
    $('btn-java-open')?.addEventListener('click', async () => {
      const res = await B()?.openJavaFolder?.();
      if (res && !res.ok) toast(L('openPathFailed'), 'error');
    });
    $('btn-java-download')?.addEventListener('click', async () => {
      const status = $('java-status');
      if (status) status.textContent = L('javaDownloading');
      const res = await B()?.ensureJava?.({ version: S().config.version });
      if (res && res.ok) {
        if (status) status.textContent = L('javaReady', { path: res.exe });
        loadJava();
      } else if (status) status.textContent = L('errorGeneric', { error: res?.error || '?' });
    });
  }

  // ---------- Skin kütüphanesi ----------
  async function loadSkinLibrary() {
    if (!B()?.listSkinLibrary || !$('skin-library-list')) return;
    const res = await B().listSkinLibrary();
    const skins = (res && res.skins) || [];
    const list = $('skin-library-list');
    if (!skins.length) {
      list.innerHTML = '';
      return;
    }
    const items = await Promise.all(
      skins.slice(0, 24).map(async (skin) => {
        const data = await B().readSkinLibrary(skin.name).catch(() => null);
        if (!data || !data.ok) return '';
        return `<div class="skin-library-item" data-name="${esc(skin.name)}">
          <img src="${data.dataUrl}" alt="${esc(skin.label)}" />
          <span title="${esc(skin.label)}">${esc(skin.label)}</span>
          <div class="choice-row">
            <button class="mini-btn" data-action="load">${esc(L('open'))}</button>
            <button class="mini-btn danger" data-action="delete">×</button>
          </div>
        </div>`;
      })
    );
    list.innerHTML = items.join('');
  }

  function bindSkinLibrary() {
    $('skin-library-save')?.addEventListener('click', async () => {
      const dataUrl = window.getSkinDataUrl ? window.getSkinDataUrl() : null;
      if (!dataUrl) return;
      const name = `${S().config.username || 'skin'}-${new Date().toISOString().slice(5, 16).replace(/[:T]/g, '-')}`;
      const res = await B().saveSkinLibrary({ name, dataUrl });
      if (res && res.ok) {
        toast(L('skinSaved', { name: res.name }), 'success');
        loadSkinLibrary();
      } else toast(L('errorGeneric', { error: res?.error || '?' }), 'error');
    });
    $('skin-library-list')?.addEventListener('click', async (event) => {
      const button = event.target.closest('button[data-action]');
      if (!button) return;
      const item = button.closest('.skin-library-item');
      const name = item?.dataset.name;
      if (!name) return;
      if (button.dataset.action === 'delete') {
        return armConfirm(button, async () => {
          const res = await B().deleteSkinLibrary(name);
          if (res && res.ok) {
            toast(L('skinDeleted'), 'success');
            loadSkinLibrary();
          }
        });
      }
      const data = await B().readSkinLibrary(name);
      if (data && data.ok && window.loadSkinDataUrl) {
        await window.loadSkinDataUrl(data.dataUrl);
        toast(L('skinLoaded'), 'success');
      }
    });
  }

  // ---------- Özel tema ----------
  const THEME_INPUTS = [
    ['custom-accent', 'accent'],
    ['custom-bg', 'bg'],
    ['custom-panel', 'panel'],
    ['custom-rail', 'rail'],
  ];

  function readCustomTheme() {
    const theme = {};
    for (const [id, key] of THEME_INPUTS) theme[key] = $(id)?.value || null;
    return theme;
  }

  function writeCustomTheme(theme) {
    const fallback = { accent: '#86c064', bg: '#141413', panel: '#232220', rail: '#1c1b1a' };
    for (const [id, key] of THEME_INPUTS) {
      if ($(id)) $(id).value = (theme && theme[key]) || fallback[key];
    }
  }

  function bindThemeEditor() {
    const editor = $('custom-theme-editor');
    if (!editor) return;
    writeCustomTheme(S().config.customTheme);
    editor.hidden = S().config.theme !== 'custom';
    for (const [id] of THEME_INPUTS) {
      $(id)?.addEventListener('input', () => {
        S().config.customTheme = readCustomTheme();
        if (S().config.theme === 'custom') UI().applyTheme('custom');
      });
      $(id)?.addEventListener('change', () => persist());
    }
    document.querySelector('#theme-choices [data-theme=custom]')?.addEventListener('click', () => {
      S().config.theme = 'custom';
      editor.hidden = false;
      UI().applyTheme('custom');
    });
    qa('#theme-choices .choice:not([data-theme=custom])').forEach((button) => {
      button.addEventListener('click', () => {
        editor.hidden = true;
      });
    });
    $('custom-theme-reset')?.addEventListener('click', async () => {
      S().config.customTheme = { accent: '#86c064', bg: '#141413', panel: '#232220', rail: '#1c1b1a' };
      writeCustomTheme(S().config.customTheme);
      S().config.theme = 'custom';
      UI().applyTheme('custom');
      editor.hidden = false;
      await persist();
      toast(L('themeSaved'), 'success');
    });
  }

  // ---------- Güncelleme kanalı / otomatik yedek ----------
  function bindConfigExtras() {
    const channel = $('update-channel');
    if (channel) {
      channel.value = S().config.updateChannel || 'stable';
      channel.addEventListener('change', async () => {
        S().config.updateChannel = channel.value === 'beta' ? 'beta' : 'stable';
        await persist();
        toast(L('channelChanged', { channel: channel.value === 'beta' ? L('channelBeta') : L('channelStable') }), 'success');
      });
    }
    const autoBackup = $('auto-backup-toggle');
    if (autoBackup) {
      autoBackup.checked = !!S().config.autoBackupBeforeLaunch;
      autoBackup.addEventListener('change', async () => {
        S().config.autoBackupBeforeLaunch = autoBackup.checked;
        await persist();
      });
    }
  }

  // ---------- Bildirimler ----------
  let notifications = [];

  function readNotificationIds() {
    try {
      return JSON.parse(localStorage.getItem('ez-notification-read') || '[]');
    } catch {
      return [];
    }
  }

  function renderNotifications() {
    const list = $('notif-list');
    if (!list) return;
    const read = new Set(readNotificationIds());
    if (!notifications.length) {
      list.innerHTML = `<div class="notif-empty">${esc(L('notificationsEmpty'))}</div>`;
    } else {
      list.innerHTML = notifications
        .map(
          (item) => `<div class="notif-item ${read.has(item.id) ? '' : 'unread'}">
            <strong>${esc(item.title)}</strong>
            ${item.body ? `<p>${esc(item.body)}</p>` : ''}
            ${item.date ? `<time>${esc(String(item.date).slice(0, 10))}</time>` : ''}
          </div>`
        )
        .join('');
    }
    const dot = $('bell-dot');
    if (dot) dot.hidden = !notifications.length || notifications.every((item) => read.has(item.id));
  }

  async function loadNotifications() {
    if (!B()?.getNotifications) return;
    const res = await B().getNotifications();
    notifications = (res && res.items) || [];
    renderNotifications();
  }

  function bindNotifications() {
    $('btn-notifications')?.addEventListener('click', () => {
      const panel = $('notif-panel');
      if (panel) panel.hidden = !panel.hidden;
      if (panel && !panel.hidden) loadNotifications();
    });
    $('notif-close')?.addEventListener('click', () => {
      if ($('notif-panel')) $('notif-panel').hidden = true;
    });
    $('notif-mark-read')?.addEventListener('click', () => {
      localStorage.setItem('ez-notification-read', JSON.stringify(notifications.map((item) => item.id)));
      renderNotifications();
    });
  }

  // ---------- İlk açılış sihirbazı ----------
  let wizardStep = 1;

  function wizardShowStep(step) {
    wizardStep = step;
    qa('#setup-wizard .wizard-step').forEach((el) => {
      el.hidden = Number(el.dataset.step) !== step;
    });
    if ($('wizard-back')) $('wizard-back').disabled = step === 1;
    if ($('wizard-next')) $('wizard-next').textContent = step === 3 ? L('finish') : L('next');
    if ($('wizard-dots')) {
      $('wizard-dots').innerHTML = [1, 2, 3].map((i) => `<span class="${i === step ? 'active' : ''}"></span>`).join('');
    }
    if (step === 2) fillWizardVersions();
  }

  function fillWizardVersions() {
    const select = $('wizard-version');
    if (!select || select.options.length) return;
    const main = $('version-select');
    const options = main ? Array.from(main.options) : [];
    if (options.length) {
      options.forEach((option) => select.add(new Option(option.textContent, option.value)));
    } else {
      [...new Set([S().config.version || '1.20', '1.20'])].forEach((version) => select.add(new Option(version, version)));
    }
    select.value = S().config.version || select.options[0].value;
  }

  function openWizard() {
    const dialog = $('setup-wizard');
    if (!dialog || dialog.open) return;
    $('wizard-username').value = S().config.username || '';
    $('wizard-ram').value = String(S().config.ram || 2048);
    $('wizard-ram-label').textContent = `${S().config.ram || 2048} MB`;
    wizardShowStep(1);
    dialog.showModal();
  }

  async function finishWizard(skipped) {
    const config = { ...S().config };
    if (!skipped) {
      config.username = ($('wizard-username').value || '').trim() || config.username;
      config.accountType = 'offline';
      config.microsoftAccount = null;
      config.version = $('wizard-version')?.value || config.version;
      config.ram = Number($('wizard-ram')?.value) || config.ram;
    }
    config.onboarded = true;
    S().config = config;
    UI().applyConfigToUI();
    await persist();
    $('setup-wizard')?.close();
    if (!skipped) toast(L('wizardDone'), 'success');
  }

  function bindWizard() {
    $('wizard-next')?.addEventListener('click', () => {
      if (wizardStep < 3) wizardShowStep(wizardStep + 1);
      else finishWizard(false);
    });
    $('wizard-back')?.addEventListener('click', () => {
      if (wizardStep > 1) wizardShowStep(wizardStep - 1);
    });
    $('wizard-skip')?.addEventListener('click', () => finishWizard(true));
    $('wizard-ram')?.addEventListener('input', (event) => {
      $('wizard-ram-label').textContent = `${event.target.value} MB`;
    });
  }

  // ---------- Ekran görüntüsü galerisi ----------
  let screenshots = [];

  async function loadGallery() {
    if (!B()?.listScreenshots || !$('screenshot-grid')) return;
    const res = await B().listScreenshots();
    screenshots = (res && res.screenshots) || [];
    const count = $('gallery-count');
    if (count) count.textContent = screenshots.length;
    const grid = $('screenshot-grid');
    if (!screenshots.length) {
      grid.innerHTML = `<div class="empty-state">${esc(L('galleryEmpty'))}</div>`;
      return;
    }
    grid.innerHTML = screenshots
      .map(
        (shot) => `
        <div class="shot-card" data-name="${esc(shot.name)}">
          <div class="shot-thumb">${shot.thumb ? `<img src="${shot.thumb}" alt="${esc(shot.name)}" loading="lazy" />` : '<span>PNG</span>'}</div>
          <div class="shot-meta">
            <p class="row-title" title="${esc(shot.name)}">${esc(shot.name)}</p>
            <p class="row-sub">${esc(formatBytes(shot.size))} · ${esc(String(shot.modifiedAt || '').slice(0, 10))}</p>
          </div>
          <div class="row-actions">
            <button class="btn-small" data-action="view">${esc(L('galleryView'))}</button>
            <button class="btn-small" data-action="open">${esc(L('galleryOpen'))}</button>
            <button class="btn-small danger" data-action="delete">${esc(L('delete'))}</button>
          </div>
        </div>`
      )
      .join('');
  }

  function bindGallery() {
    $('btn-gallery-refresh')?.addEventListener('click', () => loadGallery());
    $('btn-gallery-folder')?.addEventListener('click', async () => {
      const res = await B()?.openScreenshotsFolder?.();
      if (res && !res.ok) toast(L('openPathFailed'), 'error');
    });
    $('screenshot-viewer-close')?.addEventListener('click', () => $('screenshot-viewer')?.close());
    $('screenshot-grid')?.addEventListener('click', async (event) => {
      const button = event.target.closest('button[data-action]');
      if (!button) return;
      const card = button.closest('.shot-card');
      const name = card?.dataset.name;
      if (!name) return;
      const action = button.dataset.action;
      if (action === 'delete') {
        return armConfirm(button, async () => {
          const res = await B().deleteScreenshot(name);
          if (res && res.ok) {
            toast(L('galleryDeleted'), 'success');
            loadGallery();
          } else toast(L('errorGeneric', { error: res?.error || '?' }), 'error');
        });
      }
      if (action === 'open') {
        const res = await B().openScreenshot(name);
        if (res && !res.ok) toast(L('openPathFailed'), 'error');
        return;
      }
      const res = await B().readScreenshot(name);
      if (!res || !res.ok) {
        toast(L('errorGeneric', { error: res?.error || '?' }), 'error');
        return;
      }
      const dialog = $('screenshot-viewer');
      if (!dialog) return;
      $('screenshot-viewer-title').textContent = name;
      $('screenshot-viewer-img').src = res.dataUrl;
      if (!dialog.open) dialog.showModal();
    });
  }

  // ---------- Günlükler & çökme raporları ----------
  function logFileButton(kind, item) {
    return `<button type="button" class="log-file" data-kind="${kind}" data-name="${esc(item.name)}">
      <span class="log-file-name">${esc(item.name)}</span>
      <span class="log-file-meta">${esc(formatBytes(item.size))} · ${esc(String(item.modifiedAt || '').slice(0, 16).replace('T', ' '))}</span>
    </button>`;
  }

  async function loadLogs(selectLatest = true) {
    if (!B()?.listLogs || !$('log-latest-list')) return;
    const res = await B().listLogs();
    const latestList = $('log-latest-list');
    const crashList = $('log-crash-list');
    const latest = res && res.ok ? res.latest : null;
    const crashes = (res && res.ok && res.crashes) || [];
    latestList.innerHTML = latest ? logFileButton('latest', latest) : `<div class="empty-state small">${esc(L('logsEmpty'))}</div>`;
    crashList.innerHTML = crashes.length
      ? crashes.map((item) => logFileButton('crash', item)).join('')
      : `<div class="empty-state small">${esc(L('logsNoCrash'))}</div>`;
    if (selectLatest) {
      if (latest) await loadLogFile('latest', 'latest.log');
      else if (crashes.length) await loadLogFile('crash', crashes[0].name);
      else {
        if ($('log-title')) $('log-title').textContent = 'latest.log';
        if ($('log-content')) $('log-content').textContent = L('logsEmpty');
        if ($('log-findings')) $('log-findings').innerHTML = '';
        if ($('log-finding')) $('log-finding').hidden = true;
      }
    }
  }

  async function loadLogFile(kind, name) {
    if (!B()?.readLog) return;
    qa('.log-file').forEach((button) => {
      button.classList.toggle('active', button.dataset.kind === kind && button.dataset.name === name);
    });
    if ($('log-title')) $('log-title').textContent = name || 'latest.log';
    const res = await B().readLog({ kind, name });
    const content = $('log-content');
    const badge = $('log-finding');
    const findingsBox = $('log-findings');
    if (!res || !res.ok) {
      if (content) content.textContent = res?.error || L('logsNoFile');
      if (badge) badge.hidden = true;
      if (findingsBox) findingsBox.innerHTML = '';
      return;
    }
    if (content) {
      content.textContent = res.text || '';
      content.scrollTop = content.scrollHeight;
    }
    const analysis = res.analysis || { level: 'ok', findings: [] };
    if (badge) {
      badge.hidden = false;
      badge.className = `log-finding ${analysis.level}`;
      badge.textContent = analysis.level === 'error' ? L('logLevelError') : analysis.level === 'warn' ? L('logLevelWarn') : L('logLevelOk');
    }
    if (findingsBox) {
      findingsBox.innerHTML = (analysis.findings || [])
        .map(
          (item) => `<div class="log-finding-row ${esc(item.level)}">
            <strong>${esc(item.title)}</strong>
            <span>${esc(item.hint)}</span>
          </div>`
        )
        .join('');
    }
  }

  function bindLogs() {
    $('btn-logs-refresh')?.addEventListener('click', () => loadLogs(true));
    $('btn-logs-folder')?.addEventListener('click', async () => {
      const res = await B()?.openLogsFolder?.();
      if (res && !res.ok) toast(L('openPathFailed'), 'error');
    });
    const handler = (event) => {
      const button = event.target.closest('.log-file');
      if (!button) return;
      loadLogFile(button.dataset.kind, button.dataset.name);
    };
    $('log-latest-list')?.addEventListener('click', handler);
    $('log-crash-list')?.addEventListener('click', handler);
    $('btn-log-copy')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText($('log-content')?.textContent || '');
        toast(L('logCopied'), 'success');
      } catch {
        toast(L('errorGeneric', { error: 'clipboard' }), 'error');
      }
    });
  }

  // ---------- Mod güncellemeleri & paket içe aktarma ----------
  let modUpdates = [];

  function renderModUpdates() {
    const list = $('mod-updates-list');
    if (!list) return;
    if (!modUpdates.length) {
      list.innerHTML = '';
      return;
    }
    list.innerHTML = modUpdates
      .map(
        (item, index) => `
        <div class="update-row" data-index="${index}">
          <div class="row-icon">${esc(String(item.baseName || '?').slice(0, 2).toUpperCase())}</div>
          <div class="row-info">
            <p class="row-title">${esc(item.baseName)}</p>
            <p class="row-sub">${esc(item.currentVersion)} → ${esc(item.latestVersion)}${item.disabled ? ' · devre dışı' : ''}</p>
          </div>
          <div class="row-actions">
            <button class="btn-small" data-action="update">${esc(L('update'))}</button>
          </div>
        </div>`
      )
      .join('');
  }

  function bindModUpdates() {
    $('btn-check-mod-updates')?.addEventListener('click', async () => {
      if (!B()?.checkModUpdates) return;
      const button = $('btn-check-mod-updates');
      const status = $('mod-updates-status');
      button.disabled = true;
      if (status) status.textContent = L('modUpdatesChecking');
      const res = await B().checkModUpdates();
      button.disabled = false;
      if (!res || !res.ok) {
        if (status) status.textContent = L('errorGeneric', { error: res?.error || '?' });
        return;
      }
      modUpdates = res.updates || [];
      renderModUpdates();
      if (status) {
        const extra = res.unknown ? ` · ${L('modUpdatesUnknown', { count: res.unknown })}` : '';
        status.textContent = `${modUpdates.length ? L('modUpdatesFound', { count: modUpdates.length, checked: res.checked || 0 }) : L('modUpdatesNone')}${extra}`;
      }
      if (!modUpdates.length) toast(L('modUpdatesNone'), 'success');
    });
    $('mod-updates-list')?.addEventListener('click', async (event) => {
      const button = event.target.closest('button[data-action=update]');
      if (!button) return;
      const row = button.closest('.update-row');
      const index = Number(row?.dataset.index);
      const update = modUpdates[index];
      if (!update) return;
      const status = $('mod-updates-status');
      button.disabled = true;
      if (status) status.textContent = `${update.baseName} → ${update.latestVersion}…`;
      const res = await B().applyModUpdate(update);
      if (res && res.ok) {
        toast(L('modUpdated', { name: res.baseName, version: res.version }), 'success');
        modUpdates = modUpdates.filter((item) => item !== update);
        renderModUpdates();
        window.launcherExtras?.renderMods?.();
        if (status) status.textContent = modUpdates.length ? L('modUpdatesFound', { count: modUpdates.length, checked: modUpdates.length }) : L('modUpdatesNone');
      } else {
        button.disabled = false;
        if (status) status.textContent = L('errorGeneric', { error: res?.error || '?' });
        toast(L('errorGeneric', { error: res?.error || '?' }), 'error');
      }
    });
  }

  function bindImportModpack() {
    $('btn-import-modpack')?.addEventListener('click', async () => {
      const res = await B()?.importModpack?.();
      if (!res || res.canceled) return;
      if (res.ok) {
        toast(L('importDone', { name: res.name || 'Modpack', downloaded: res.downloaded || 0, overrides: res.overrides || 0 }), 'success');
      } else {
        toast(L('importFailed', { error: (res.failed && res.failed[0]) || res.error || '?' }), 'error');
      }
      loadPacks('resource');
      loadPacks('shader');
      window.launcherExtras?.renderMods?.();
    });
  }

  // ---------- Otomatik yedek listesi ----------
  async function loadAutoBackups() {
    if (!B()?.listAutoBackups || !$('auto-backup-list')) return;
    const res = await B().listAutoBackups();
    const backups = (res && res.backups) || [];
    const list = $('auto-backup-list');
    if (!backups.length) {
      list.innerHTML = `<div class="empty-state small">${esc(L('autoBackupEmpty'))}</div>`;
      return;
    }
    list.innerHTML = backups
      .map(
        (item) => `
        <div class="auto-backup-row" data-name="${esc(item.name)}">
          <div class="row-info">
            <p class="row-title">${esc(item.name)}</p>
            <p class="row-sub">${esc(formatBytes(item.size))} · ${esc(String(item.modifiedAt || '').slice(0, 16).replace('T', ' '))}</p>
          </div>
          <div class="row-actions">
            <button class="btn-small" data-action="restore">${esc(L('restore'))}</button>
            <button class="btn-small danger" data-action="delete">${esc(L('delete'))}</button>
          </div>
        </div>`
      )
      .join('');
  }

  function bindAutoBackups() {
    $('btn-auto-backup-refresh')?.addEventListener('click', () => loadAutoBackups());
    $('auto-backup-list')?.addEventListener('click', async (event) => {
      const button = event.target.closest('button[data-action]');
      if (!button) return;
      const row = button.closest('.auto-backup-row');
      const name = row?.dataset.name;
      if (!name) return;
      if (button.dataset.action === 'delete') {
        return armConfirm(button, async () => {
          const res = await B().deleteAutoBackup(name);
          if (res && res.ok) {
            toast(L('autoDeleted'), 'success');
            loadAutoBackups();
          } else toast(L('errorGeneric', { error: res?.error || '?' }), 'error');
        });
      }
      const confirmed = button.dataset.armed === '1' || (armConfirm(button, () => true) === true);
      if (!confirmed) return;
      delete button.dataset.armed;
      const res = await B().restoreAutoBackup(name);
      if (res && res.ok) {
        toast(L('restoredAuto', { files: res.files, worlds: res.worlds }), 'success');
        loadWorlds();
      } else toast(L('errorGeneric', { error: res?.error || '?' }), 'error');
      loadAutoBackups();
    });
  }

  let autoBackupsLoaded = false;
  async function refreshAutoBackups() {
    autoBackupsLoaded = true;
    await loadAutoBackups();
  }

  // ---------- Performans profilleri (JVM bayrakları) ----------
  const PERF_PRESETS = {
    fps: '-XX:+UseG1GC -XX:MaxGCPauseMillis=50 -XX:+ParallelRefProcEnabled',
    lowmem: '-XX:+UseSerialGC -XX:TieredStopAtLevel=1 -XX:MaxGCPauseMillis=60',
    default: '',
  };

  function applyPerfToUI(config) {
    const input = $('jvm-args-input');
    if (!input) return;
    const args = String((config && config.jvmArgs) || '');
    input.value = args;
    let active = 'custom';
    for (const [key, value] of Object.entries(PERF_PRESETS)) {
      if (value === args) active = key;
    }
    qa('#perf-presets .choice').forEach((button) => {
      button.classList.toggle('active', button.dataset.perf === active);
    });
    const status = $('jvm-args-status');
    if (status && config) {
      const label = active === 'fps' ? L('perfFps') : active === 'lowmem' ? L('perfLowMem') : active === 'default' ? L('perfDefault') : args ? L('perfCustom') : L('perfDefault');
      status.textContent = args ? `${L('perfActive', { name: label })} · ${args}` : L('perfDefault');
    }
  }

  function bindPerf() {
    const input = $('jvm-args-input');
    if (!input) return;
    qa('#perf-presets .choice').forEach((button) => {
      button.addEventListener('click', async () => {
        const preset = button.dataset.perf;
        input.value = PERF_PRESETS[preset] ?? '';
        S().config.jvmArgs = input.value;
        await persist();
        applyPerfToUI(S().config);
        toast(L('perfApplied'), 'success');
      });
    });
    $('btn-apply-jvm')?.addEventListener('click', async () => {
      S().config.jvmArgs = input.value.trim();
      await persist();
      const saved = await B()?.getConfig?.();
      if (saved && typeof saved.jvmArgs === 'string') S().config.jvmArgs = saved.jvmArgs;
      applyPerfToUI(S().config);
      toast(L('perfApplied'), 'success');
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') $('btn-apply-jvm')?.click();
    });
  }

  // ---------- Genel ----------
  function bindPageEvents() {
    qa('.nav-item[data-page]').forEach((button) => {
      button.addEventListener('click', () => {
        if (button.dataset.page === 'worlds') loadWorlds();
        if (button.dataset.page === 'gallery') loadGallery();
        if (button.dataset.page === 'logs') loadLogs(true);
        if (button.dataset.page === 'mods') {
          loadPacks('resource');
          loadPacks('shader');
        }
      });
    });
    $('btn-auto-backup-refresh')?.addEventListener('click', () => refreshAutoBackups());
    const settingsNav = document.querySelector('.settings-nav [data-section=backup]');
    settingsNav?.addEventListener('click', () => loadAutoBackups());
    qa('#language-choices .choice').forEach((button) => {
      button.addEventListener('click', () => {
        setTimeout(() => {
          applyLabels();
          loadWorlds();
          loadPacks('resource');
          loadPacks('shader');
          loadJava();
          loadSkinLibrary();
          renderNotifications();
          loadGallery();
          loadLogs(false);
          renderModUpdates();
          applyPerfToUI(S().config);
          if (autoBackupsLoaded) loadAutoBackups();
        }, 120);
      });
    });
  }

  async function init(config) {
    applyLabels();
    bindPageEvents();
    bindWorlds();
    bindPacks();
    bindVerify();
    bindModpack();
    bindImportModpack();
    bindModUpdates();
    bindJava();
    bindSkinLibrary();
    bindThemeEditor();
    bindConfigExtras();
    bindNotifications();
    bindWizard();
    bindGallery();
    bindLogs();
    bindAutoBackups();
    bindPerf();
    applyConfigToUI(config || S().config);
    if (B()?.onToolsProgress) {
      B().onToolsProgress((data) => {
        const status = $('verify-status');
        if (status && data && (data.message || data.percent !== undefined)) {
          status.textContent = `${data.message || ''}${data.percent !== null && data.percent !== undefined ? ` (${data.percent}%)` : ''}`.trim();
        }
        if (data && data.message && /indiriliyor|kopyalanıyor|içe aktar/i.test(String(data.message))) {
          const modStatus = $('mod-updates-status');
          if (modStatus) modStatus.textContent = String(data.message);
        }
      });
    }
    await Promise.allSettled([
      loadWorlds(),
      loadPacks('resource'),
      loadPacks('shader'),
      loadJava(),
      loadSkinLibrary(),
      loadNotifications(),
      loadGallery(),
      loadLogs(true),
    ]);
    if (config && config.onboarded === false) openWizard();
  }

  function refreshContent() {
    loadPacks('resource');
    loadPacks('shader');
  }

  function applyConfigToUI(config) {
    const c = config || S().config;
    if (!c) return;
    bindConfigStateVisual(c);
    applyPerfToUI(c);
  }

  function bindConfigStateVisual(c) {
    const channel = $('update-channel');
    if (channel) channel.value = c.updateChannel === 'beta' ? 'beta' : 'stable';
    const autoBackup = $('auto-backup-toggle');
    if (autoBackup) autoBackup.checked = !!c.autoBackupBeforeLaunch;
  }

  window.launcherTools = { init, applyLabels, openWizard, refreshContent, applyConfigToUI, refreshAutoBackups };
})();
