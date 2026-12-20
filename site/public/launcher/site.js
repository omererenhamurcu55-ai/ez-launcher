(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const bind = (name) => $$(`[data-bind="${name}"]`);

  const formatSize = (bytes) => {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n <= 0) return '—';
    return `${(n / 1048576).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;
  };

  const formatDate = (iso) => {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  };

  async function fetchJson(url) {
    const response = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }

  function setText(name, value) {
    bind(name).forEach((node) => {
      node.textContent = value === undefined || value === null || value === '' ? '—' : String(value);
    });
  }

  function enableDownloadLinks(manifest) {
    let url;
    try {
      url = new URL(manifest.url, window.location.origin);
    } catch {
      return;
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
    $$('[data-download]').forEach((link) => {
      link.href = url.toString();
      link.classList.remove('is-disabled');
      link.removeAttribute('aria-disabled');
      if (manifest.fileName) link.setAttribute('download', manifest.fileName);
    });
    $$('[data-download-label]').forEach((label) => {
      label.textContent = `Windows için İndir · v${manifest.version}`;
    });
  }

  function applyManifest(manifest) {
    if (!manifest || !manifest.version || !manifest.url) throw new Error('Geçersiz manifest');
    setText('version', manifest.version);
    setText('size', formatSize(manifest.size));
    setText('date', formatDate(manifest.releasedAt));
    setText('filename', manifest.fileName || `EZ LAUNCHER-${manifest.version}-Setup.exe`);
    setText('sha256', manifest.sha256 || 'SHA-256 yayınlanmadı');
    setText('notes', manifest.notes || `EZ LAUNCHER v${manifest.version} yayında.`);
    enableDownloadLinks(manifest);

    const copyButton = $('#copy-sha');
    if (copyButton && manifest.sha256) {
      copyButton.disabled = false;
      copyButton.addEventListener('click', async () => {
        const hash = manifest.sha256;
        try {
          await navigator.clipboard.writeText(hash);
        } catch {
          const area = document.createElement('textarea');
          area.value = hash;
          area.setAttribute('readonly', '');
          area.style.position = 'fixed';
          area.style.opacity = '0';
          document.body.appendChild(area);
          area.select();
          document.execCommand('copy');
          area.remove();
        }
        copyButton.textContent = 'Kopyalandı';
        setTimeout(() => { copyButton.textContent = 'Kopyala'; }, 1800);
      });
    }
  }

  function initMobileCopy() {
    const button = $('#copy-mobile-sha');
    const code = $('#mobile-sha256');
    if (!button || !code) return;
    button.addEventListener('click', async () => {
      const hash = code.textContent.trim();
      if (!hash) return;
      try {
        await navigator.clipboard.writeText(hash);
      } catch {
        const area = document.createElement('textarea');
        area.value = hash;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        area.remove();
      }
      button.textContent = 'Kopyalandı';
      setTimeout(() => { button.textContent = 'Kopyala'; }, 1800);
    });
  }

  function showDownloadError() {
    const error = $('#download-error');
    if (error) {
      error.textContent = 'İndirme bilgisi şu anda alınamadı. Lütfen sayfayı birkaç saniye sonra yenile.';
      error.hidden = false;
    }
  }

  function renderReleases(entries, latest) {
    const list = $('#release-list');
    if (!list) return;
    list.textContent = '';
    const releases = (Array.isArray(entries) ? entries : []).filter((item) => item && item.version && item.url);
    if (!releases.length && latest) releases.push(latest);
    if (!releases.length) {
      const empty = document.createElement('li');
      empty.className = 'release-empty';
      empty.textContent = 'Henüz yayınlanmış bir sürüm bulunmuyor.';
      list.appendChild(empty);
      return;
    }

    const latestVersion = latest && latest.version;
    releases.forEach((release, index) => {
      const item = document.createElement('li');
      item.className = 'release-item';

      const versionCell = document.createElement('div');
      versionCell.className = 'release-version';
      const strong = document.createElement('strong');
      strong.textContent = `v${release.version}`;
      if (release.version === latestVersion) {
        const badge = document.createElement('span');
        badge.className = 'release-badge';
        badge.textContent = 'GÜNCEL';
        strong.appendChild(badge);
      }
      const time = document.createElement('time');
      time.dateTime = release.releasedAt || '';
      time.textContent = formatDate(release.releasedAt);
      versionCell.append(strong, time);

      const body = document.createElement('div');
      body.className = 'release-body';
      const notes = document.createElement('p');
      notes.textContent = release.notes || `EZ LAUNCHER v${release.version} yayında.`;
      const meta = document.createElement('small');
      const bits = [release.fileName, formatSize(release.size)].filter(Boolean).join(' · ');
      meta.textContent = bits ? `${bits} · SHA-256 ` : 'SHA-256 ';
      const code = document.createElement('code');
      code.textContent = release.sha256 ? `${release.sha256.slice(0, 16)}…` : 'yok';
      if (release.sha256) code.title = release.sha256;
      meta.appendChild(code);
      body.append(notes, meta);

      const actions = document.createElement('div');
      actions.className = 'release-actions';
      let link = null;
      try {
        const safeUrl = new URL(release.url, window.location.origin);
        if (safeUrl.protocol === 'https:' || safeUrl.protocol === 'http:') link = safeUrl.toString();
      } catch { /* geçersiz adres */ }
      if (link) {
        const anchor = document.createElement('a');
        anchor.className = `btn btn-small ${index === 0 ? 'btn-gold' : 'btn-ghost'}`;
        anchor.href = link;
        anchor.textContent = index === 0 ? 'İndir' : 'Sürümü indir';
        actions.appendChild(anchor);
      }

      item.append(versionCell, body, actions);
      list.appendChild(item);
    });
  }

  function initNavigation() {
    const header = $('#site-header');
    const toggle = $('#nav-toggle');
    const nav = $('#site-nav');

    const onScroll = () => header && header.classList.toggle('is-scrolled', window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });

    if (toggle && nav) {
      const close = () => {
        nav.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.setAttribute('aria-label', 'Menüyü aç');
      };
      toggle.addEventListener('click', () => {
        const open = nav.classList.toggle('open');
        toggle.setAttribute('aria-expanded', String(open));
        toggle.setAttribute('aria-label', open ? 'Menüyü kapat' : 'Menüyü aç');
      });
      $$('a', nav).forEach((link) => link.addEventListener('click', close));
      document.addEventListener('click', (event) => {
        if (!nav.classList.contains('open')) return;
        if (!nav.contains(event.target) && !toggle.contains(event.target)) close();
      });
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') close();
      });
    }
  }

  function initLightbox() {
    const dialog = $('#lightbox');
    const image = $('#lightbox-img');
    const caption = $('#lightbox-caption');
    if (!dialog || !image || !caption || typeof dialog.showModal !== 'function') return;
    $$('.shot-trigger').forEach((trigger) => {
      trigger.addEventListener('click', () => {
        const src = trigger.dataset.shot;
        if (!src) return;
        image.src = src;
        image.alt = trigger.querySelector('img')?.alt || trigger.dataset.caption || 'Ekran görüntüsü';
        caption.textContent = trigger.dataset.caption || '';
        dialog.showModal();
      });
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
  }

  async function initManifest() {
    let latest = null;
    try {
      latest = await fetchJson('/launcher/latest.json');
      applyManifest(latest);
    } catch (error) {
      console.error('Manifest yüklenemedi:', error);
      showDownloadError();
    }

    try {
      const history = await fetchJson('/launcher/releases.json');
      renderReleases(history, latest);
    } catch (error) {
      console.error('Sürüm geçmişi yüklenemedi:', error);
      renderReleases(latest ? [latest] : [], latest);
    }
  }

  function init() {
    const year = $('#year');
    if (year) year.textContent = String(new Date().getFullYear());
    initNavigation();
    initLightbox();
    initMobileCopy();
    initManifest();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
