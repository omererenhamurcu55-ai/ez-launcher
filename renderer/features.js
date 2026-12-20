/**
 * EZ LAUNCHER 3.2 — Yeni özellik arayüzleri
 *  - İkinci Ekran (Companion WebSocket paneli + notlar)
 *  - Anı Galerisi / Dünya Zaman Çizelgesi (filtre, thumbnail kuyruğu, lightbox, not/etiket)
 *  - Oyun Sonu Raporu (oturum özeti kartı + geçmiş)
 *  - Konsol Modu (büyük profil kartları, klavye + gamepad, tam ekran)
 *  - Dünyayı Paylaş (WebRTC DataChannel P2P tünel: Host / Join, sinyalleşme)
 */
(function () {
  const UI = () => window.launcherUI;
  const S = () => window.launcherState;
  const B = () => window.launcher;
  const $ = (id) => document.getElementById(id);
  const qa = (sel) => Array.from(document.querySelectorAll(sel));
  const esc = (value) => {
    const ui = UI();
    if (ui && typeof ui.escapeHtml === 'function') return ui.escapeHtml(String(value === null || value === undefined ? '' : value));
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };
  const hasBridge = () => !!(B() && typeof B().getConfig === 'function');
  const toast = (message, type) => UI()?.showToast?.(message, type);
  const lang = () => (S()?.config?.language === 'en' ? 'en' : 'tr');

  const SIGNAL_URL = 'wss://krezvilo.com.tr/launcher/tunnel/signal';
  const ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];

  // ---------- i18n ----------
  const TEXT = {
    tr: {
      refresh: 'Yenile',
      openFolder: 'Klasörü aç',
      save: 'Kaydet',
      delete: 'Sil',
      copy: 'Kopyala',
      ok: 'Tamam',
      add: 'Ekle',
      join: 'Katıl',
      copyFailed: 'Panoya kopyalanamadı.',
      unitHour: 'sa',
      unitMin: 'dk',
      unitSec: 'sn',
      loaderVanilla: 'Vanilla',
      loaderFabric: 'Fabric',
      loaderForge: 'Forge',

      navCompanion: 'İkinci Ekran',
      navShare: 'Dünyayı Paylaş',

      companionEyebrow: 'İKİNCİ EKRAN',
      companionTitle: 'İkinci Ekran',
      companionSub: 'Companion modunun gönderdiği canlı oyun verileri ve hızlı notlar.',
      copyAddress: 'Adresi kopyala',
      companionPlayer: 'Oyuncu',
      companionHealth: 'Can',
      companionFood: 'Açlık',
      companionDimension: 'Boyut',
      companionDeaths: 'Ölüm',
      companionWorld: 'Aktif dünya',
      companionNotes: 'Notlar & Yapılacaklar',
      companionNotePlaceholder: 'Yeni not veya yapılacak ekle...',
      companionNotesHint: 'Notlar bu bilgisayarda yerel olarak saklanır.',
      companionHelpTitle: 'Companion modu nasıl bağlanır?',
      companionHelpBody: 'Companion modu yukarıdaki WebSocket adresine JSON gönderir. Örnek mesaj:',
      companionListening: 'Dinleniyor · {clients} bağlı istemci',
      companionStopped: 'Sunucu kapalı',
      companionError: 'Sunucu hatası: {error}',
      companionNoData: 'Veri bekleniyor...',
      companionLastUpdate: 'Son güncelleme {time}',
      companionAddressCopied: 'WebSocket adresi kopyalandı.',
      companionLanLabel: 'Telefon / LAN',
      companionPinLabel: 'Eşleştirme PIN',
      copyLan: 'LAN adresini kopyala',
      companionLanCopied: 'LAN adresi kopyalandı.',
      companionLanNone: 'LAN adresi yok — Wi-Fi veya Ethernet bağlantısını kontrol et.',
      companionNotesEmpty: 'Henüz not yok. Yukarıdan ilk notunu ekle.',
      companionNotesSaveFailed: 'Notlar kaydedilemedi: {error}',
      companionDataAgo: '{time} itibarıyla',
      dimOverworld: 'Overworld',
      dimNether: 'Nether',
      dimEnd: 'End',
      worldDay: 'Gün {day}',

      galleryEyebrow: 'EKRAN GÖRÜNTÜLERİ',
      galleryTitle: 'Anı Galerisi',
      gallerySub: 'Profil ve sürümlere göre zaman çizelgesi; not ve etiket ekle.',
      galleryEmpty: 'Henüz ekran görüntüsü yok. Oyun içinde F2 ile fotoğraf çek.',
      galleryFilterAll: 'Tümü',
      galleryItemCount: '{count} anı',
      galleryProfileCount: '{count} görüntü',
      galleryNoVersion: 'Sürüm bilinmiyor',
      galleryNoteLabel: 'NOT',
      galleryTagsLabel: 'ETİKETLER',
      galleryNotePh: 'Bu an için kısa bir not...',
      galleryTagsPh: 'üs, zafer, 2026 (virgülle)',
      galleryOpenFile: 'Dosyayı aç',
      galleryNoteSaved: 'Not ve etiketler kaydedildi.',
      galleryNoteFailed: 'Not kaydedilemedi: {error}',
      galleryDeleted: 'Ekran görüntüsü silindi.',
      galleryDeleteConfirm: 'Emin misin?',
      galleryDeleteFailed: 'Silinemedi: {error}',
      galleryLoadFailed: 'Galeri yüklenemedi: {error}',
      galleryImageFailed: 'Görüntü açılamadı.',
      galleryOpenFailed: 'Dosya açılamadı.',
      galleryLoading: 'Yükleniyor...',
      galleryToday: 'Bugün',
      galleryYesterday: 'Dün',
      galleryNoteBadge: 'Not',

      sessionHistory: 'Oyun geçmişi',
      sessionHistoryEmpty: 'Henüz oturum raporu yok. İlk oyunundan sonra burada görünecek.',
      sessionCount: '{count} oturum',
      sessionPeak: 'Zirve {mb} MB',
      sessionAvg: 'Ort. {mb} MB',
      sessionShotCount: '{count} ekran görüntüsü',
      reportEyebrow: 'OYUN SONU RAPORU',
      reportTitle: 'Oturum özeti',
      reportDuration: 'Oynama süresi',
      reportAvgRam: 'Ortalama RAM',
      reportPeakRam: 'Zirve RAM',
      reportShots: 'Yeni ekran görüntüsü',
      reportErrors: 'Hata',
      reportWarnings: 'Uyarı',
      reportHistory: 'Geçmişi gör',
      reportFootNormal: 'Normal kapanış',
      reportFootExit: 'Çıkış kodu: {code}',
      reportFootSamples: '{count} RAM örneği',
      reportRamValue: '{mb} MB',

      consoleKicker: 'KONSOL MODU',
      consoleTitle: 'Profil seç ve başlat',
      consoleExit: 'Çık',
      consoleExit2: 'Çık',
      consoleNav: 'Gezin',
      consoleLaunch: 'Başlat',
      consoleGamepadNone: 'Gamepad: bekleniyor',
      consoleGamepadConnected: 'Gamepad: {id}',
      consoleActiveProfile: 'Aktif Profil',
      consolePresetProfile: 'Kayıtlı Profil',
      consoleSelected: '{name} · {version} · {loader} · {ram} MB seçili',
      consoleLaunching: '{name} başlatılıyor...',
      consoleBusy: 'Başlatma zaten sürüyor...',
      consoleAlreadyRunning: 'Minecraft zaten çalışıyor.',
      consoleNoProfile: 'Profil yok',

      shareEyebrow: 'ARKADAŞ DÜNYASI',
      shareTitle: 'Dünyayı Paylaş',
      shareSub: 'Tek oyunculu dünyanı port açmadan, doğrudan P2P bağlantıyla arkadaşlarınla paylaş.',
      shareHostTitle: 'Dünyanı Paylaş',
      shareWorldLabel: 'DÜNYA',
      shareStart: 'Dünyayı Paylaş',
      shareStop: 'Paylaşımı Durdur',
      shareManualLabel: 'LAN PORTU (OTOMATİK BULUNAMAZSA)',
      shareManualStart: 'Port ile başlat',
      shareCodeLabel: 'DAVET KODU',
      shareStepGame: '1. Oyun',
      shareStepLan: '2. LAN',
      shareStepTunnel: '3. Tünel',
      shareConnected: 'Bağlı kişi',
      shareJoinTitle: 'Arkadaş Dünyasına Katıl',
      shareJoinCodeLabel: 'DAVET KODU',
      shareJoinHint: 'Arkadaşının paylaştığı 6 karakterlik kodu gir; bağlantı kurulunca Minecraft doğrudan başlar.',
      shareJoinStepCode: '1. Kod',
      shareJoinStepP2p: '2. P2P bağlantı',
      shareJoinStepGame: '3. Minecraft',
      shareJoinLaunch: "Minecraft'ı Başlat ve Katıl",
      shareJoinStop: 'Bağlantıyı Kes',
      shareSecurityNote: 'Bağlantı iki bilgisayar arasında doğrudan kurulur; davet kodu rastgele üretilir ve paylaşım durunca geçersiz olur. Yalnızca güvendiğin kişilerle paylaş; LAN dünyanda hile/izin ayarlarına dikkat et.',
      shareBadgeOff: 'Kapalı',
      shareBadgePreparing: 'Hazırlanıyor',
      shareBadgeConnecting: 'Bağlanıyor',
      shareBadgeSharing: 'Paylaşılıyor',
      shareBadgeSharingCount: 'Paylaşılıyor · {n} bağlı',
      shareBadgeConnected: 'Bağlı',
      shareBadgeError: 'Hata',
      shareGameRunningHint: "Minecraft çalışıyor. Dünyada Esc → LAN'a Aç seçeneğini kullan veya portu elle gir.",
      shareGameNotRunningHint: "Seçilen dünya başlatılır; dünyaya girince Esc → LAN'a Aç yap.",
      shareSelectWorld: 'Önce paylaşılacak dünyayı seç.',
      shareWorldsEmpty: 'Kayıtlı dünya bulunamadı.',
      shareWorldsFailed: 'Dünyalar yüklenemedi.',
      shareInvalidPort: 'Geçerli bir port gir (1-65535).',
      shareLaunchFailed: 'Dünya başlatılamadı.',
      shareGameOpened: 'Dünya açıldı: {world}',
      shareGameAlreadyRunning: 'Minecraft zaten çalışıyor.',
      shareStepGamePreparing: 'Dünya hazırlanıyor...',
      shareStepGameLanHint: "Oyun açıldı. Şimdi dünyadayken Esc → LAN'a Aç yap.",
      shareStepLanWaiting: 'LAN portu bekleniyor...',
      shareStepLanWaitingHint: "Dünyadayken Esc → \"LAN'a Aç\" seçeneğini seç; port otomatik algılanacak.",
      shareLanDetected: 'LAN portu bulundu: {port}',
      shareStepLanManual: 'Elle girilen port: {port}',
      shareLanTimeout: 'LAN portu bulunamadı.',
      shareLanTimeoutHint: "Portu manuel olarak girip \"Port ile başlat\"a bas.",
      shareTunnelConnecting: 'Davet odası oluşturuluyor...',
      shareTunnelReady: 'Davet odası hazır.',
      shareReadyMessage: 'Davet kodunu arkadaşına gönder. Bağlanan kişiler dünyana otomatik katılır.',
      shareCodeHint: "Arkadaşın \"Arkadaş Dünyasına Katıl\" bölümüne bu kodu girsin.",
      sharePeerConnected: '{name} bağlandı.',
      shareNoPeers: 'Henüz bağlanan yok.',
      sharePeerName: 'Oyuncu {n}',
      sharePeerOnline: 'bağlı',
      sharePeerConnecting: 'bağlanıyor',
      shareLanConnectFailed: "Yerel LAN portuna bağlanılamadı. Dünyada LAN'a Aç açık mı?",
      shareGameClosed: 'Oyun kapandı; paylaşım durduruldu.',
      shareStopped: 'Paylaşım durduruldu.',
      shareCodeCopied: 'Davet kodu kopyalandı.',
      shareInvalidCode: 'Davet kodu 6 karakter olmalı.',
      shareSignalFailed: 'Sinyal sunucusuna bağlanılamadı.',
      shareSignalClosed: 'Sinyal bağlantısı kesildi.',
      shareSignalTimeout: 'Sunucudan yanıt gelmedi.',
      shareP2pFailed: 'P2P bağlantısı kurulamadı.',
      shareBadgeFull: 'Oda dolu',
      shareJoinBadgeOff: 'Kapalı',
      joinConnectingRoom: 'Odaya bağlanılıyor...',
      joinCodeVerified: 'Kod doğrulandı.',
      joinWaitingHost: 'Paylaşan kişinin bağlantısı bekleniyor...',
      joinProxyPreparing: 'Yerel bağlantı hazırlanıyor...',
      joinP2pConnecting: 'P2P bağlantı kuruluyor...',
      joinConnected: 'P2P bağlantı kuruldu.',
      joinLocalProxyReady: 'Minecraft 127.0.0.1:{port} adresine bağlanacak.',
      joinReadyMessage: "Hazır! 127.0.0.1:{port} üzerinden bağlanacak. \"Minecraft'ı Başlat ve Katıl\"a bas.",
      joinGameAlreadyRunning: 'Minecraft zaten çalışıyor. Sunucular → Doğrudan Bağlan: 127.0.0.1:{port}',
      joinLaunching: 'Minecraft başlatılıyor...',
      joinGameLaunched: 'Minecraft açıldı ve sunucuya bağlanıyor.',
      joinLaunchFailed: 'Minecraft başlatılamadı.',
      joinStopped: 'Bağlantı kesildi.',
      joinNotFound: 'Davet kodu bulunamadı veya paylaşım sona erdi.',
      joinFull: 'Oda dolu.',
      joinHostLeft: 'Paylaşan kişi bağlantıyı kapattı.',
      joinTimeout: 'Sunucudan yanıt gelmedi.',
      joinProxyFailed: 'Yerel proxy açılamadı.',
      joinP2pFailed: 'P2P bağlantısı kurulamadı.',
      joinP2pLost: 'P2P bağlantısı koptu.',
      joinSignalingClosed: 'Sinyal bağlantısı kapandı.',
      joinFailed: 'Bağlanılamadı.',
      joinGameClosed: 'Oyun kapandı; bağlantı kesildi.',
    },

    en: {
      refresh: 'Refresh',
      openFolder: 'Open folder',
      save: 'Save',
      delete: 'Delete',
      copy: 'Copy',
      ok: 'OK',
      add: 'Add',
      join: 'Join',
      copyFailed: 'Could not copy to clipboard.',
      unitHour: 'h',
      unitMin: 'm',
      unitSec: 's',
      loaderVanilla: 'Vanilla',
      loaderFabric: 'Fabric',
      loaderForge: 'Forge',

      navCompanion: 'Second Screen',
      navShare: 'Share World',

      companionEyebrow: 'SECOND SCREEN',
      companionTitle: 'Second Screen',
      companionSub: 'Live game data sent by the companion mod plus quick notes.',
      copyAddress: 'Copy address',
      companionPlayer: 'Player',
      companionHealth: 'Health',
      companionFood: 'Food',
      companionDimension: 'Dimension',
      companionDeaths: 'Deaths',
      companionWorld: 'Active world',
      companionNotes: 'Notes & To-dos',
      companionNotePlaceholder: 'Add a new note or to-do...',
      companionNotesHint: 'Notes are stored locally on this computer.',
      companionHelpTitle: 'How does the companion mod connect?',
      companionHelpBody: 'The companion mod sends JSON to the WebSocket address above. Example message:',
      companionListening: 'Listening · {clients} connected client(s)',
      companionStopped: 'Server stopped',
      companionError: 'Server error: {error}',
      companionNoData: 'Waiting for data...',
      companionLastUpdate: 'Last update {time}',
      companionAddressCopied: 'WebSocket address copied.',
      companionLanLabel: 'Phone / LAN',
      companionPinLabel: 'Pairing PIN',
      copyLan: 'Copy LAN address',
      companionLanCopied: 'LAN address copied.',
      companionLanNone: 'No LAN address — check your Wi-Fi or Ethernet connection.',
      companionNotesEmpty: 'No notes yet. Add your first note above.',
      companionNotesSaveFailed: 'Could not save notes: {error}',
      companionDataAgo: 'as of {time}',
      dimOverworld: 'Overworld',
      dimNether: 'Nether',
      dimEnd: 'End',
      worldDay: 'Day {day}',

      galleryEyebrow: 'SCREENSHOTS',
      galleryTitle: 'Memory Gallery',
      gallerySub: 'A timeline by profile and version; add notes and tags.',
      galleryEmpty: 'No screenshots yet. Press F2 in game to capture one.',
      galleryFilterAll: 'All',
      galleryItemCount: '{count} memories',
      galleryProfileCount: '{count} shots',
      galleryNoVersion: 'Version unknown',
      galleryNoteLabel: 'NOTE',
      galleryTagsLabel: 'TAGS',
      galleryNotePh: 'A short note for this moment...',
      galleryTagsPh: 'win, victory, 2026 (comma separated)',
      galleryOpenFile: 'Open file',
      galleryNoteSaved: 'Note and tags saved.',
      galleryNoteFailed: 'Could not save note: {error}',
      galleryDeleted: 'Screenshot deleted.',
      galleryDeleteConfirm: 'Are you sure?',
      galleryDeleteFailed: 'Could not delete: {error}',
      galleryLoadFailed: 'Could not load gallery: {error}',
      galleryImageFailed: 'Could not open image.',
      galleryOpenFailed: 'Could not open file.',
      galleryLoading: 'Loading...',
      galleryToday: 'Today',
      galleryYesterday: 'Yesterday',
      galleryNoteBadge: 'Note',

      sessionHistory: 'Play history',
      sessionHistoryEmpty: 'No session reports yet. They will appear here after your first game.',
      sessionCount: '{count} session(s)',
      sessionPeak: 'Peak {mb} MB',
      sessionAvg: 'Avg {mb} MB',
      sessionShotCount: '{count} screenshot(s)',
      reportEyebrow: 'END-OF-GAME REPORT',
      reportTitle: 'Session summary',
      reportDuration: 'Play time',
      reportAvgRam: 'Average RAM',
      reportPeakRam: 'Peak RAM',
      reportShots: 'New screenshots',
      reportErrors: 'Errors',
      reportWarnings: 'Warnings',
      reportHistory: 'View history',
      reportFootNormal: 'Normal exit',
      reportFootExit: 'Exit code: {code}',
      reportFootSamples: '{count} RAM samples',
      reportRamValue: '{mb} MB',

      consoleKicker: 'CONSOLE MODE',
      consoleTitle: 'Pick a profile and launch',
      consoleExit: 'Exit',
      consoleExit2: 'Exit',
      consoleNav: 'Navigate',
      consoleLaunch: 'Launch',
      consoleGamepadNone: 'Gamepad: waiting',
      consoleGamepadConnected: 'Gamepad: {id}',
      consoleActiveProfile: 'Active Profile',
      consolePresetProfile: 'Saved Profile',
      consoleSelected: '{name} · {version} · {loader} · {ram} MB selected',
      consoleLaunching: 'Launching {name}...',
      consoleBusy: 'Launch already in progress...',
      consoleAlreadyRunning: 'Minecraft is already running.',
      consoleNoProfile: 'No profile',

      shareEyebrow: 'FRIENDS WORLD',
      shareTitle: 'Share World',
      shareSub: 'Share your singleplayer world directly over a P2P connection without port forwarding.',
      shareHostTitle: 'Share Your World',
      shareWorldLabel: 'WORLD',
      shareStart: 'Share World',
      shareStop: 'Stop Sharing',
      shareManualLabel: 'LAN PORT (IF NOT DETECTED AUTOMATICALLY)',
      shareManualStart: 'Start with port',
      shareCodeLabel: 'INVITE CODE',
      shareStepGame: '1. Game',
      shareStepLan: '2. LAN',
      shareStepTunnel: '3. Tunnel',
      shareConnected: 'Connected players',
      shareJoinTitle: "Join a Friend's World",
      shareJoinCodeLabel: 'INVITE CODE',
      shareJoinHint: 'Enter the 6-character code your friend shared; Minecraft launches and joins directly once connected.',
      shareJoinStepCode: '1. Code',
      shareJoinStepP2p: '2. P2P connection',
      shareJoinStepGame: '3. Minecraft',
      shareJoinLaunch: 'Launch & Join Minecraft',
      shareJoinStop: 'Disconnect',
      shareSecurityNote: 'The connection is established directly between two computers; the invite code is randomly generated and expires when sharing stops. Only share with people you trust; be mindful of cheats/permissions in your LAN world.',
      shareBadgeOff: 'Off',
      shareBadgePreparing: 'Preparing',
      shareBadgeConnecting: 'Connecting',
      shareBadgeSharing: 'Sharing',
      shareBadgeSharingCount: 'Sharing · {n} connected',
      shareBadgeConnected: 'Connected',
      shareBadgeError: 'Error',
      shareGameRunningHint: 'Minecraft is running. Use Esc → Open to LAN in the world or enter the port manually.',
      shareGameNotRunningHint: 'The selected world will launch; once inside press Esc → Open to LAN.',
      shareSelectWorld: 'Select a world to share first.',
      shareWorldsEmpty: 'No saved worlds found.',
      shareWorldsFailed: 'Could not load worlds.',
      shareInvalidPort: 'Enter a valid port (1-65535).',
      shareLaunchFailed: 'Could not launch the world.',
      shareGameOpened: 'World opened: {world}',
      shareGameAlreadyRunning: 'Minecraft is already running.',
      shareStepGamePreparing: 'Preparing the world...',
      shareStepGameLanHint: 'Game opened. Now press Esc → Open to LAN in the world.',
      shareStepLanWaiting: 'Waiting for the LAN port...',
      shareStepLanWaitingHint: 'While in the world, choose Esc → "Open to LAN"; the port is detected automatically.',
      shareLanDetected: 'LAN port detected: {port}',
      shareStepLanManual: 'Manual port: {port}',
      shareLanTimeout: 'LAN port not detected.',
      shareLanTimeoutHint: 'Enter the port manually and press "Start with port".',
      shareTunnelConnecting: 'Creating invite room...',
      shareTunnelReady: 'Invite room is ready.',
      shareReadyMessage: 'Send the invite code to your friend. Connected players join your world automatically.',
      shareCodeHint: 'Your friend enters this code under "Join a Friend\'s World".',
      sharePeerConnected: '{name} connected.',
      shareNoPeers: 'No one connected yet.',
      sharePeerName: 'Player {n}',
      sharePeerOnline: 'online',
      sharePeerConnecting: 'connecting',
      shareLanConnectFailed: 'Could not connect to the local LAN port. Is Open to LAN active in the world?',
      shareGameClosed: 'Game closed; sharing stopped.',
      shareStopped: 'Sharing stopped.',
      shareCodeCopied: 'Invite code copied.',
      shareInvalidCode: 'Invite code must be 6 characters.',
      shareSignalFailed: 'Could not connect to the signaling server.',
      shareSignalClosed: 'Signaling connection closed.',
      shareSignalTimeout: 'No response from the server.',
      shareP2pFailed: 'Could not establish the P2P connection.',
      shareBadgeFull: 'Room full',
      shareJoinBadgeOff: 'Off',
      joinConnectingRoom: 'Connecting to room...',
      joinCodeVerified: 'Code verified.',
      joinWaitingHost: 'Waiting for the host connection...',
      joinProxyPreparing: 'Preparing local connection...',
      joinP2pConnecting: 'Establishing P2P connection...',
      joinConnected: 'P2P connection established.',
      joinLocalProxyReady: 'Minecraft will connect to 127.0.0.1:{port}.',
      joinReadyMessage: 'Ready! Will connect via 127.0.0.1:{port}. Press "Launch & Join Minecraft".',
      joinGameAlreadyRunning: 'Minecraft is already running. Servers → Direct Connect: 127.0.0.1:{port}',
      joinLaunching: 'Launching Minecraft...',
      joinGameLaunched: 'Minecraft launched and is joining the server.',
      joinLaunchFailed: 'Could not launch Minecraft.',
      joinStopped: 'Disconnected.',
      joinNotFound: 'Invite code not found or sharing ended.',
      joinFull: 'Room is full.',
      joinHostLeft: 'The host ended the session.',
      joinTimeout: 'No response from the server.',
      joinProxyFailed: 'Could not open the local proxy.',
      joinP2pFailed: 'Could not establish the P2P connection.',
      joinP2pLost: 'P2P connection lost.',
      joinSignalingClosed: 'Signaling connection closed.',
      joinFailed: 'Could not connect.',
      joinGameClosed: 'Game closed; disconnected.',
    },
  };

  function L(key, vars) {
    const code = lang();
    let value = TEXT[code][key] ?? TEXT.tr[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) value = value.split(`{${k}}`).join(String(v));
    }
    return value;
  }

  function loaderLabel(modLoader) {
    if (modLoader === 'fabric') return 'Fabric';
    if (modLoader === 'forge') return 'Forge';
    return L('loaderVanilla');
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function toDate(value) {
    const d = value instanceof Date ? value : new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function fmtDate(value) {
    const d = toDate(value);
    if (!d) return '—';
    return new Intl.DateTimeFormat(lang() === 'en' ? 'en-US' : 'tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  }

  function fmtShortDate(value) {
    const d = toDate(value);
    if (!d) return '—';
    return new Intl.DateTimeFormat(lang() === 'en' ? 'en-US' : 'tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
  }

  function fmtTime(value) {
    const d = toDate(value);
    if (!d) return '—';
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function dayKey(value) {
    const d = toDate(value);
    if (!d) return 'unknown';
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function fmtDayHeading(key) {
    const today = dayKey(new Date());
    const y = new Date();
    y.setDate(y.getDate() - 1);
    if (key === today) return L('galleryToday');
    if (key === dayKey(y)) return L('galleryYesterday');
    const d = toDate(`${key}T12:00:00`);
    if (!d) return key;
    return new Intl.DateTimeFormat(lang() === 'en' ? 'en-US' : 'tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' }).format(d);
  }

  function fmtDuration(ms, compact = true) {
    const total = Math.max(0, Math.round((Number(ms) || 0) / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const hr = L('unitHour'); const mn = L('unitMin'); const sc = L('unitSec');
    if (h > 0) return `${h}${hr} ${m}${mn}`;
    if (m > 0) return compact ? `${m}${mn}` : `${m}${mn} ${s}${sc}`;
    return `${s}${sc}`;
  }

  function fmtBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n >= 1048576) return `${(n / 1048576).toFixed(1)} MB`;
    if (n >= 1024) return `${Math.round(n / 1024)} KB`;
    return `${n} B`;
  }

  function fmtNumber(value, digits = 1) {
    const n = Number(value);
    if (!Number.isFinite(n)) return '—';
    return String(Math.round(n * 10 ** digits) / 10 ** digits);
  }

  async function copyText(text) {
    const value = String(text || '');
    if (!value) return false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(value);
        return true;
      }
    } catch { /* fallback */ }
    try {
      const area = document.createElement('textarea');
      area.value = value;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.left = '-9999px';
      area.style.top = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return !!ok;
    } catch {
      return false;
    }
  }

  function bytesToB64(bytes) {
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (!arr.length) return '';
    let out = '';
    const step = 0x8000;
    for (let i = 0; i < arr.length; i += step) {
      out += String.fromCharCode.apply(null, arr.subarray(i, Math.min(arr.length, i + step)));
    }
    return btoa(out);
  }

  function b64ToBytes(text) {
    if (typeof text !== 'string' || !text) return null;
    try {
      const bin = atob(text);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
      return out;
    } catch {
      return null;
    }
  }

  /** [4-byte big-endian connId][payload] — join tarafı yerel TCP bağlantısı kimliği. */
  function frameBytes(connId, bytes) {
    const payload = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
    const out = new Uint8Array(4 + payload.length);
    const v = (Number(connId) || 0) >>> 0;
    out[0] = (v >>> 24) & 255;
    out[1] = (v >>> 16) & 255;
    out[2] = (v >>> 8) & 255;
    out[3] = v & 255;
    out.set(payload, 4);
    return out.buffer;
  }

  function parseFrame(data) {
    let bytes;
    if (data instanceof ArrayBuffer) bytes = new Uint8Array(data);
    else if (ArrayBuffer.isView(data)) bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    else return null;
    if (bytes.length <= 4) return null;
    const id = ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
    return { id, bytes: bytes.subarray(4) };
  }

  function setStep(id, state, text) {
    const el = $(id);
    if (!el) return;
    el.classList.remove('active', 'done', 'error');
    if (state) el.classList.add(state);
    const p = el.querySelector('p');
    if (p && text !== undefined && text !== null) p.textContent = text;
  }

  function applyLabels() {
    qa('[data-feat-label]').forEach((el) => {
      el.textContent = L(el.dataset.featLabel);
    });
    qa('[data-feat-ph]').forEach((el) => {
      el.placeholder = L(el.dataset.featPh);
    });
    // Dil değişince dinamik listeleri tazele.
    if (gallery.loaded) { renderGalleryFilters(); renderGalleryTimeline(); }
    if (session.loaded) renderSessionHistory();
    if (consoleMode.open) { renderConsoleCards(); updateConsoleSelection(); }
    updateHostHints();
  }

  // ---------- DOM kısayolları ----------
  function setText(id, text) {
    const el = $(id);
    if (el) el.textContent = text === null || text === undefined || text === '' ? '—' : String(text);
  }


  // ---------- Ortak durumlar ----------
  const companion = { status: null, state: null, notes: [] };
  const gallery = {
    loaded: false, items: [], profiles: [], filter: 'all',
    thumbs: new Map(), observer: null, queue: [], queued: new Set(), active: 0,
  };
  const lightbox = { open: false, list: [], index: -1, token: 0, readCache: new Map() };
  const session = { loaded: false, sessions: [], report: null };
  const consoleMode = { open: false, profiles: [], selected: 0, padTimer: null, padButtons: [], padAxisAt: 0 };
  const host = {
    launching: false, active: false, stopping: false, tunnelStarted: false,
    waitingPort: false, manualPort: null, port: null, code: null, worldName: '',
    ws: null, peers: new Map(), connections: new Map(), nextPeer: 1,
    lanTimeout: null, tunnelTimeout: null, keepalive: null,
  };
  const join = {
    ws: null, pc: null, dc: null, code: null, peerId: null, port: null,
    connected: false, remoteSet: false, pending: [], proxyPromise: null,
    timeout: null, stopping: false, launching: false, launchedGame: false,
  };

  // ======================================================================
  // İKİNCİ EKRAN (COMPANION)
  // ======================================================================
  function renderCompanionStatus(status) {
    companion.status = status || null;
    const st = status || {};
    const dot = $('companion-dot');
    const running = !!st.running;
    if (dot) dot.className = 'companion-dot' + (running ? ' on' : st.status === 'error' ? ' error' : '');
    const address = $('companion-address');
    if (address) address.textContent = st.url || `ws://${st.host || '127.0.0.1'}:${st.port || 26780}`;
    const text = $('companion-status-text');
    if (text) {
      if (running) text.textContent = L('companionListening', { clients: st.clients || 0 });
      else if (st.status === 'error') text.textContent = L('companionError', { error: st.error || '?' });
      else text.textContent = L('companionStopped');
    }
    const lan = $('companion-lan');
    if (lan) lan.textContent = Array.isArray(st.lanUrls) && st.lanUrls.length ? st.lanUrls.join('  ·  ') : L('companionLanNone');
    const pin = $('companion-pin');
    if (pin) pin.textContent = st.pin || '------';
  }

  function formatDimension(value) {
    if (value === null || value === undefined || value === '') return '—';
    const raw = String(value).toLowerCase().replace(/^minecraft:/, '');
    if (raw === 'overworld') return L('dimOverworld');
    if (raw === 'the_nether' || raw === 'nether') return L('dimNether');
    if (raw === 'the_end' || raw === 'end') return L('dimEnd');
    return String(value);
  }

  function setBar(fillId, ratio) {
    const el = $(fillId);
    if (!el) return;
    const pct = Number.isFinite(ratio) ? Math.max(0, Math.min(100, ratio * 100)) : 0;
    el.style.width = `${pct}%`;
  }

  function renderCompanionState(state) {
    companion.state = state || null;
    const st = state || {};
    const p = st.player || {};
    const w = st.world || {};
    const s = st.server || {};
    const num = (v) => (typeof v === 'number' && Number.isFinite(v));
    const hasData = !!st.receivedAt;

    setText('comp-player-name', p.name || (hasData ? '—' : L('companionNoData')));
    setText('comp-x', num(p.x) ? fmtNumber(p.x, 2) : '—');
    setText('comp-y', num(p.y) ? fmtNumber(p.y, 2) : '—');
    setText('comp-z', num(p.z) ? fmtNumber(p.z, 2) : '—');

    const maxHealth = num(p.maxHealth) && p.maxHealth > 0 ? p.maxHealth : 20;
    const health = num(p.health) ? p.health : null;
    setBar('comp-health-fill', health !== null ? health / maxHealth : 0);
    setText('comp-health', health !== null ? `${fmtNumber(health, 1)} / ${fmtNumber(maxHealth, 1)}` : '—');

    const food = num(p.food) ? p.food : null;
    setBar('comp-food-fill', food !== null ? food / 20 : 0);
    setText('comp-food', food !== null ? `${fmtNumber(food, 1)} / 20` : '—');

    setText('comp-dimension', formatDimension(p.dimension));
    const deaths = $('comp-deaths');
    if (deaths) deaths.textContent = num(p.deaths) ? String(Math.round(p.deaths)) : '—';

    const worldName = $('comp-world');
    if (worldName) worldName.textContent = w.name || (hasData ? '—' : L('companionNoData'));
    const worldSub = [];
    if (num(w.day)) worldSub.push(L('worldDay', { day: Math.round(w.day) }));
    const sub = $('comp-world-day');
    if (sub) sub.textContent = worldSub.join(' · ');

    setText('comp-tps', num(s.tps) ? fmtNumber(s.tps, 2) : '—');
    setText('comp-fps', num(s.fps) ? String(Math.round(s.fps)) : '—');

    const updated = $('companion-updated');
    if (updated) updated.textContent = st.receivedAt ? L('companionLastUpdate', { time: fmtTime(st.receivedAt) }) : '';
  }

  function renderCompanionNotes() {
    const list = $('comp-notes-list');
    const count = $('comp-notes-count');
    if (count) count.textContent = String(companion.notes.length);
    if (!list) return;
    if (!companion.notes.length) {
      list.innerHTML = `<div class="empty-state comp-notes-empty">${esc(L('companionNotesEmpty'))}</div>`;
      return;
    }
    list.innerHTML = companion.notes
      .map((note) => `
        <div class="comp-note ${note.done ? 'done' : ''}" data-note-id="${esc(note.id)}">
          <button type="button" class="comp-note-check" data-note-action="toggle" aria-label="${esc(note.done ? 'uncheck' : 'check')}" title="${esc(note.done ? 'uncheck' : 'check')}">${note.done ? '✓' : ''}</button>
          <div class="comp-note-body">
            <p class="comp-note-text">${esc(note.text)}</p>
            <span class="comp-note-date">${esc(fmtShortDate(note.createdAt))}</span>
          </div>
          <button type="button" class="comp-note-delete" data-note-action="delete" aria-label="${esc(L('delete'))}" title="${esc(L('delete'))}">×</button>
        </div>`)
      .join('');
  }

  async function persistCompanionNotes(next, previous) {
    if (!hasBridge() || typeof B().saveCompanionNotes !== 'function') {
      companion.notes = next;
      renderCompanionNotes();
      return true;
    }
    try {
      const res = await B().saveCompanionNotes(next);
      if (res && res.ok) {
        companion.notes = Array.isArray(res.notes) ? res.notes : next;
        renderCompanionNotes();
        return true;
      }
      companion.notes = previous;
      renderCompanionNotes();
      const msg = L('companionNotesSaveFailed', { error: (res && res.error) || '?' });
      toast(msg, 'error');
      return false;
    } catch (err) {
      companion.notes = previous;
      renderCompanionNotes();
      toast(L('companionNotesSaveFailed', { error: err.message || String(err) }), 'error');
      return false;
    }
  }

  async function refreshCompanion() {
    if (!hasBridge()) {
      renderCompanionStatus({ running: false, status: 'stopped', url: 'ws://127.0.0.1:26780' });
      renderCompanionState(null);
      renderCompanionNotes();
      return;
    }
    try {
      const [status, state, notesRes] = await Promise.all([
        B().companionStatus ? B().companionStatus() : Promise.resolve(null),
        B().companionState ? B().companionState() : Promise.resolve(null),
        B().getCompanionNotes ? B().getCompanionNotes() : Promise.resolve(null),
      ]);
      if (status) renderCompanionStatus(status);
      if (state) renderCompanionState(state);
      if (notesRes && Array.isArray(notesRes.notes)) { companion.notes = notesRes.notes; renderCompanionNotes(); }
    } catch (err) {
      console.error('Companion refresh failed:', err);
    }
  }

  function bindCompanion() {
    if (hasBridge()) {
      B().onCompanionStatus?.((status) => renderCompanionStatus(status));
      B().onCompanionUpdate?.((state) => renderCompanionState(state));
      B().onCompanionNotes?.((notes) => {
        if (Array.isArray(notes)) { companion.notes = notes; renderCompanionNotes(); }
      });
    }
    $('btn-companion-copy-lan')?.addEventListener('click', async () => {
      const urls = companion.status && Array.isArray(companion.status.lanUrls) ? companion.status.lanUrls : [];
      const text = urls.join(' ');
      if (!text) { toast(L('companionLanNone'), 'error'); return; }
      const ok = await copyText(text);
      toast(ok ? L('companionLanCopied') : L('copyFailed'), ok ? 'success' : 'error');
    });
    $('btn-companion-copy')?.addEventListener('click', async () => {
      const address = $('companion-address')?.textContent || '';
      const ok = await copyText(address);
      toast(ok ? L('companionAddressCopied') : L('copyFailed'), ok ? 'success' : 'error');
    });
    $('comp-note-form')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const input = $('comp-note-input');
      const text = (input?.value || '').trim();
      if (!text) return;
      const id = `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const previous = companion.notes;
      const next = [{ id, text, done: false, createdAt: new Date().toISOString() }, ...previous.map((n) => ({ ...n }))].slice(0, 100);
      companion.notes = next;
      renderCompanionNotes();
      const ok = await persistCompanionNotes(next, previous);
      if (ok && input) { input.value = ''; input.focus(); }
    });
    $('comp-notes-list')?.addEventListener('click', async (event) => {
      const btn = event.target.closest('[data-note-action]');
      if (!btn) return;
      const row = btn.closest('[data-note-id]');
      const id = row?.dataset.noteId;
      if (!id) return;
      const previous = companion.notes;
      const action = btn.dataset.noteAction;
      let next;
      if (action === 'toggle') next = previous.map((n) => (n.id === id ? { ...n, done: !n.done } : { ...n }));
      else if (action === 'delete') next = previous.filter((n) => n.id !== id);
      else return;
      companion.notes = next;
      renderCompanionNotes();
      await persistCompanionNotes(next, previous);
    });
  }

  // ======================================================================
  // ANI GALERİSİ / DÜNYA ZAMAN ÇİZELGESİ
  // ======================================================================
  function galleryFiltered() {
    if (gallery.filter === 'all') return gallery.items;
    return gallery.items.filter((item) => item.profileId === gallery.filter);
  }

  function setGallerySummary(text) {
    const el = $('gallery-summary');
    if (el) el.textContent = text || '';
  }

  function renderGalleryFilters() {
    const wrap = $('gallery-filters');
    if (!wrap) return;
    const counts = new Map();
    for (const item of gallery.items) counts.set(item.profileId, (counts.get(item.profileId) || 0) + 1);
    const chips = [{ id: 'all', name: L('galleryFilterAll'), count: gallery.items.length }];
    for (const p of gallery.profiles) chips.push({ id: p.id, name: p.name, count: counts.get(p.id) || 0 });
    if (gallery.filter !== 'all' && !chips.some((c) => c.id === gallery.filter)) gallery.filter = 'all';
    wrap.innerHTML = chips
      .map((c) => `<button type="button" class="filter-chip gallery-chip ${c.id === gallery.filter ? 'active' : ''}" data-gfilter="${esc(c.id)}">${esc(c.name)}<span class="gallery-chip-count">${c.count}</span></button>`)
      .join('');
  }

  function galleryCardHtml(item) {
    const versionText = item.version ? `v${item.version}` : L('galleryNoVersion');
    const tags = Array.isArray(item.tags) ? item.tags : [];
    return `<button type="button" class="gallery-card" data-gid="${esc(item.id)}" aria-label="${esc(item.name)}">
      <span class="gallery-thumb-wrap">
        <img class="gallery-thumb" alt="" decoding="async" draggable="false" />
        <span class="gallery-card-time">${esc(fmtTime(item.createdAt || item.modifiedAt))}</span>
        ${item.hasNote ? `<span class="gallery-note-pin" title="${esc(L('galleryNoteBadge'))}">✎</span>` : ''}
        <span class="gallery-card-version">${esc(versionText)}</span>
      </span>
      <span class="gallery-card-body">
        <span class="gallery-card-profile">${esc(item.profileName || '')}</span>
        <span class="gallery-card-name">${esc(item.name)}</span>
        ${tags.length ? `<span class="gallery-card-tags">${tags.slice(0, 4).map((t) => `<em>#${esc(t)}</em>`).join('')}</span>` : ''}
      </span>
    </button>`;
  }

  function renderGalleryTimeline() {
    const wrap = $('gallery-timeline');
    if (!wrap) return;
    if (gallery.observer) { try { gallery.observer.disconnect(); } catch { /* yok say */ } gallery.observer = null; }
    const items = galleryFiltered();
    const count = $('gallery-count');
    if (count) count.textContent = String(items.length);
    setGallerySummary(L('galleryItemCount', { count: items.length }));
    if (!items.length) {
      wrap.innerHTML = `<div class="empty-state" id="gallery-empty">${esc(L(gallery.loaded ? 'galleryEmpty' : 'galleryLoading'))}</div>`;
      return;
    }
    const groups = [];
    let current = null;
    for (const item of items) {
      const key = dayKey(item.createdAt || item.modifiedAt);
      if (!current || current.key !== key) { current = { key, items: [] }; groups.push(current); }
      current.items.push(item);
    }
    wrap.innerHTML = groups
      .map((group) => `
        <section class="gallery-day">
          <div class="gallery-day-head">
            <span class="gallery-day-title">${esc(fmtDayHeading(group.key))}</span>
            <span class="gallery-day-count">${esc(L('galleryProfileCount', { count: group.items.length }))}</span>
          </div>
          <div class="gallery-grid">${group.items.map(galleryCardHtml).join('')}</div>
        </section>`)
      .join('');
    setupGalleryObserver();
  }

  function enqueueThumb(id) {
    if (!id || gallery.thumbs.has(id) || gallery.queued.has(id)) return;
    if (!gallery.items.some((item) => item.id === id)) return;
    gallery.queued.add(id);
    gallery.queue.push(id);
    pumpThumbQueue();
  }

  function pumpThumbQueue() {
    while (gallery.active < 2 && gallery.queue.length) {
      const id = gallery.queue.shift();
      gallery.active += 1;
      loadGalleryThumb(id).finally(() => {
        gallery.queued.delete(id);
        gallery.active = Math.max(0, gallery.active - 1);
        pumpThumbQueue();
      });
    }
  }

  async function loadGalleryThumb(id) {
    if (gallery.thumbs.has(id)) return gallery.thumbs.get(id);
    if (typeof B()?.galleryThumb !== 'function') return null;
    let res = null;
    try { res = await B().galleryThumb(id); } catch { res = null; }
    if (!res || !res.ok || !res.dataUrl) return null;
    gallery.thumbs.set(id, res.dataUrl);
    const card = qa('#gallery-timeline .gallery-card').find((c) => c.dataset.gid === id);
    if (card) {
      const img = card.querySelector('.gallery-thumb');
      if (img) img.src = res.dataUrl;
      card.classList.add('thumb-ready');
      card.classList.remove('thumb-waiting');
    }
    return res.dataUrl;
  }

  function setupGalleryObserver() {
    const cards = qa('#gallery-timeline .gallery-card');
    if (!cards.length) return;
    if (!('IntersectionObserver' in window)) {
      cards.forEach((card) => {
        const id = card.dataset.gid;
        const cached = gallery.thumbs.get(id);
        const img = card.querySelector('.gallery-thumb');
        if (cached && img) { img.src = cached; card.classList.add('thumb-ready'); }
        else enqueueThumb(id);
      });
      return;
    }
    gallery.observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const card = entry.target;
        gallery.observer?.unobserve(card);
        const id = card.dataset.gid;
        const img = card.querySelector('.gallery-thumb');
        const cached = gallery.thumbs.get(id);
        if (cached && img) { img.src = cached; card.classList.add('thumb-ready'); }
        else {
          card.classList.add('thumb-waiting');
          enqueueThumb(id);
        }
      }
    }, { root: null, rootMargin: '180px 0px', threshold: 0.01 });
    cards.forEach((card) => gallery.observer.observe(card));
  }

  async function loadGallery() {
    if (!hasBridge() || typeof B().galleryList !== 'function') return;
    try {
      const res = await B().galleryList();
      gallery.loaded = true;
      if (!res || res.ok === false) {
        gallery.items = [];
        gallery.profiles = [];
        renderGalleryFilters();
        renderGalleryTimeline();
        if (res && res.error) setGallerySummary(L('galleryLoadFailed', { error: res.error }));
        return;
      }
      gallery.items = Array.isArray(res.items) ? res.items : [];
      gallery.profiles = Array.isArray(res.profiles) ? res.profiles : [];
      renderGalleryFilters();
      renderGalleryTimeline();
    } catch (err) {
      gallery.loaded = true;
      renderGalleryFilters();
      renderGalleryTimeline();
      setGallerySummary(L('galleryLoadFailed', { error: err.message || String(err) }));
    }
  }

  function updateGalleryCard(item) {
    const card = qa('#gallery-timeline .gallery-card').find((c) => c.dataset.gid === item.id);
    if (!card) return;
    const body = card.querySelector('.gallery-card-body');
    const tags = Array.isArray(item.tags) ? item.tags : [];
    if (body) {
      body.innerHTML = `<span class="gallery-card-profile">${esc(item.profileName || '')}</span>
        <span class="gallery-card-name">${esc(item.name)}</span>
        ${tags.length ? `<span class="gallery-card-tags">${tags.slice(0, 4).map((t) => `<em>#${esc(t)}</em>`).join('')}</span>` : ''}`;
    }
    const wrap = card.querySelector('.gallery-thumb-wrap');
    let pin = wrap?.querySelector('.gallery-note-pin');
    if (item.hasNote && wrap && !pin) {
      pin = document.createElement('span');
      pin.className = 'gallery-note-pin';
      pin.title = L('galleryNoteBadge');
      pin.textContent = '✎';
      wrap.appendChild(pin);
    } else if (!item.hasNote && pin) {
      pin.remove();
    }
  }

  function lightboxItem() {
    return lightbox.open ? lightbox.list[lightbox.index] || null : null;
  }

  function resetDeleteArm() {
    const btn = $('gl-delete');
    if (!btn) return;
    delete btn.dataset.armed;
    btn.textContent = L('delete');
  }

  function closeLightbox() {
    lightbox.open = false;
    lightbox.list = [];
    lightbox.index = -1;
    lightbox.token += 1;
    const box = $('gallery-lightbox');
    if (box) box.hidden = true;
    document.body.classList.remove('lightbox-open');
    const img = $('gl-img');
    if (img) { img.hidden = true; img.removeAttribute('src'); }
  }

  async function showLightboxItem() {
    const item = lightboxItem();
    if (!item) { closeLightbox(); return; }
    const meta = $('gl-meta');
    if (meta) {
      meta.textContent = [item.profileName, item.version ? `v${item.version}` : L('galleryNoVersion'), `${fmtDate(item.createdAt)} ${fmtTime(item.createdAt)}`]
        .filter(Boolean).join(' · ');
    }
    const title = $('gl-title');
    if (title) title.textContent = item.name;
    const note = $('gl-note');
    if (note) note.value = item.note || '';
    const tags = $('gl-tags');
    if (tags) tags.value = Array.isArray(item.tags) ? item.tags.join(', ') : '';
    const status = $('gl-status');
    if (status) { status.textContent = ''; status.className = 'field-hint'; }
    resetDeleteArm();
    const img = $('gl-img');
    const loading = $('gl-loading');
    if (img) { img.hidden = true; img.removeAttribute('src'); }
    if (loading) { loading.hidden = false; loading.textContent = L('galleryLoading'); }
    const single = lightbox.list.length < 2;
    const prev = $('gl-prev'); const next = $('gl-next');
    if (prev) prev.hidden = single;
    if (next) next.hidden = single;

    const id = item.id;
    const token = (lightbox.token += 1);
    let dataUrl = lightbox.readCache.get(id);
    if (!dataUrl) {
      if (typeof B()?.galleryRead !== 'function') {
        if (loading) loading.textContent = L('galleryImageFailed');
        return;
      }
      let res = null;
      try { res = await B().galleryRead(id); } catch { res = null; }
      if (!lightbox.open || token !== lightbox.token) return;
      if (!res || !res.ok || !res.dataUrl) {
        if (loading) loading.textContent = L('galleryImageFailed');
        return;
      }
      dataUrl = res.dataUrl;
      lightbox.readCache.set(id, dataUrl);
      if (lightbox.readCache.size > 4) lightbox.readCache.delete(lightbox.readCache.keys().next().value);
    }
    if (!lightbox.open || token !== lightbox.token) return;
    if (img) { img.src = dataUrl; img.hidden = false; }
    if (loading) loading.hidden = true;
  }

  function openLightbox(id) {
    const list = galleryFiltered();
    const index = list.findIndex((item) => item.id === id);
    if (index < 0) return;
    lightbox.open = true;
    lightbox.list = list.slice();
    lightbox.index = index;
    const box = $('gallery-lightbox');
    if (box) box.hidden = false;
    document.body.classList.add('lightbox-open');
    showLightboxItem();
  }

  function navLightbox(delta) {
    if (!lightbox.open || lightbox.list.length < 2) return;
    lightbox.index = (lightbox.index + delta + lightbox.list.length) % lightbox.list.length;
    showLightboxItem();
  }

  async function saveLightboxNote() {
    const item = lightboxItem();
    if (!item) return;
    const status = $('gl-status');
    const note = $('gl-note')?.value || '';
    const tags = (($('gl-tags')?.value || '').split(',')).map((t) => t.trim().replace(/^#+/, '')).filter(Boolean);
    if (typeof B()?.gallerySaveNote !== 'function') return;
    let res = null;
    try { res = await B().gallerySaveNote({ id: item.id, note, tags }); } catch { res = null; }
    if (!res || !res.ok) {
      const msg = L('galleryNoteFailed', { error: (res && res.error) || '?' });
      if (status) { status.textContent = msg; status.className = 'field-hint error'; }
      toast(msg, 'error');
      return;
    }
    item.note = res.note || '';
    item.tags = Array.isArray(res.tags) ? res.tags : [];
    item.hasNote = !!res.hasNote;
    const master = gallery.items.find((it) => it.id === item.id);
    if (master) { master.note = item.note; master.tags = item.tags; master.hasNote = item.hasNote; updateGalleryCard(master); }
    if (status) { status.textContent = L('galleryNoteSaved'); status.className = 'field-hint ok'; }
  }

  async function deleteLightboxItem() {
    const item = lightboxItem();
    if (!item) return;
    const btn = $('gl-delete');
    const status = $('gl-status');
    if (!btn || btn.dataset.armed !== '1') {
      if (btn) { btn.dataset.armed = '1'; btn.textContent = L('galleryDeleteConfirm'); }
      return;
    }
    delete btn.dataset.armed;
    if (typeof B()?.galleryDelete !== 'function') return;
    let res = null;
    try { res = await B().galleryDelete(item.id); } catch { res = null; }
    if (!res || !res.ok) {
      const msg = L('galleryDeleteFailed', { error: (res && res.error) || '?' });
      resetDeleteArm();
      if (status) { status.textContent = msg; status.className = 'field-hint error'; }
      toast(msg, 'error');
      return;
    }
    gallery.items = gallery.items.filter((it) => it.id !== item.id);
    gallery.thumbs.delete(item.id);
    lightbox.readCache.delete(item.id);
    toast(L('galleryDeleted'), 'success');
    renderGalleryFilters();
    renderGalleryTimeline();
    lightbox.list = galleryFiltered();
    if (!lightbox.list.length) { closeLightbox(); return; }
    lightbox.index = Math.min(lightbox.index, lightbox.list.length - 1);
    resetDeleteArm();
    showLightboxItem();
  }

  function bindGallery() {
    $('btn-gallery-refresh')?.addEventListener('click', () => loadGallery());
    $('btn-gallery-folder')?.addEventListener('click', async () => {
      const res = await B()?.openScreenshotsFolder?.();
      if (res && res.ok === false) toast(L('galleryOpenFailed'), 'error');
    });
    $('gallery-filters')?.addEventListener('click', (event) => {
      const chip = event.target.closest('[data-gfilter]');
      if (!chip) return;
      gallery.filter = chip.dataset.gfilter || 'all';
      renderGalleryFilters();
      renderGalleryTimeline();
    });
    $('gallery-timeline')?.addEventListener('click', (event) => {
      const card = event.target.closest('.gallery-card');
      if (!card) return;
      openLightbox(card.dataset.gid);
    });
    const box = $('gallery-lightbox');
    $('gl-close')?.addEventListener('click', () => closeLightbox());
    box?.addEventListener('mousedown', (event) => { if (event.target === box) closeLightbox(); });
    $('gl-prev')?.addEventListener('click', () => navLightbox(-1));
    $('gl-next')?.addEventListener('click', () => navLightbox(1));
    $('gl-save')?.addEventListener('click', () => saveLightboxNote());
    $('gl-delete')?.addEventListener('click', () => deleteLightboxItem());
    $('gl-open')?.addEventListener('click', async () => {
      const item = lightboxItem();
      if (!item) return;
      const status = $('gl-status');
      const res = await B()?.galleryOpen?.(item.id);
      if (res && res.ok === false) {
        if (status) { status.textContent = L('galleryOpenFailed'); status.className = 'field-hint error'; }
      }
    });
  }

  // ======================================================================
  // OYUN SONU RAPORU (SESSION REPLAY)
  // ======================================================================
  function renderSessionHistory() {
    const list = $('session-history-list');
    const count = $('session-history-count');
    if (count) count.textContent = String(session.sessions.length);
    if (!list) return;
    if (!session.sessions.length) {
      list.innerHTML = `<div class="empty-state session-empty">${esc(L('sessionHistoryEmpty'))}</div>`;
      return;
    }
    list.innerHTML = session.sessions
      .slice(0, 30)
      .map((s) => {
        const started = toDate(s.startedAt);
        const ended = toDate(s.endedAt);
        const exitBad = typeof s.exitCode === 'number' && s.exitCode !== 0;
        const ram = Number.isFinite(s.avgRamMb) || Number.isFinite(s.peakRamMb)
          ? [Number.isFinite(s.avgRamMb) ? L('sessionAvg', { mb: Math.round(s.avgRamMb) }) : '', Number.isFinite(s.peakRamMb) ? L('sessionPeak', { mb: Math.round(s.peakRamMb) }) : ''].filter(Boolean).join(' · ')
          : '—';
        const metrics = [
          `<span class="session-metric">⏱ ${esc(fmtDuration(s.durationMs))}</span>`,
          `<span class="session-metric">RAM ${esc(ram)}</span>`,
          s.newScreenshots ? `<span class="session-metric shots">${esc(L('sessionShotCount', { count: s.newScreenshots }))}</span>` : '',
          s.errors ? `<span class="session-metric err">${esc(L('reportErrors'))}: ${esc(s.errors)}</span>` : '',
          s.warnings ? `<span class="session-metric warn">${esc(L('reportWarnings'))}: ${esc(s.warnings)}</span>` : '',
          exitBad ? `<span class="session-metric err">${esc(L('reportFootExit', { code: s.exitCode }))}</span>` : '',
        ].filter(Boolean).join('');
        const sub = [s.version ? `v${s.version}` : '', loaderLabel(s.modLoader), s.username || ''].filter(Boolean).join(' · ');
        return `<div class="session-row${exitBad ? ' bad-exit' : ''}">
          <div class="session-when">
            <strong>${esc(fmtShortDate(started))}</strong>
            <span>${esc(fmtTime(started))}${ended ? ` – ${esc(fmtTime(ended))}` : ''}</span>
          </div>
          <div class="session-info">
            <p class="session-title">${esc(fmtDuration(s.durationMs))}</p>
            <p class="row-meta">${esc(sub || '—')}</p>
          </div>
          <div class="session-metrics">${metrics}</div>
        </div>`;
      })
      .join('');
  }

  async function loadSessions() {
    if (!hasBridge() || typeof B().listSessions !== 'function') {
      session.loaded = true;
      renderSessionHistory();
      return;
    }
    try {
      const res = await B().listSessions();
      session.loaded = true;
      session.sessions = res && Array.isArray(res.sessions) ? res.sessions.filter((s) => s && typeof s === 'object') : [];
      renderSessionHistory();
    } catch (err) {
      session.loaded = true;
      renderSessionHistory();
      console.error('Sessions load failed:', err);
    }
  }

  function reportRam(value) {
    return Number.isFinite(value) ? L('reportRamValue', { mb: Math.round(value) }) : '—';
  }

  function showSessionReport(report) {
    if (!report || typeof report !== 'object') return;
    session.report = report;
    const box = $('session-report');
    if (!box) return;
    const sub = $('session-report-sub');
    if (sub) {
      sub.textContent = [report.username || '', report.version ? `v${report.version}` : '', loaderLabel(report.modLoader), `${fmtShortDate(report.startedAt)} ${fmtTime(report.startedAt)}`]
        .filter(Boolean).join(' · ');
    }
    setText('sr-duration', fmtDuration(report.durationMs));
    setText('sr-avg', reportRam(report.avgRamMb));
    setText('sr-peak', reportRam(report.peakRamMb));
    setText('sr-shots', String(Math.max(0, Math.round(Number(report.newScreenshots) || 0))));
    setText('sr-errors', String(Math.max(0, Math.round(Number(report.errors) || 0))));
    setText('sr-warnings', String(Math.max(0, Math.round(Number(report.warnings) || 0))));
    const foot = $('session-report-foot');
    if (foot) {
      const exitText = !report.exitCode ? L('reportFootNormal') : L('reportFootExit', { code: report.exitCode });
      foot.textContent = `${exitText} · ${L('reportFootSamples', { count: report.samples || 0 })}`;
    }
    const grid = box.querySelector('.report-grid');
    if (grid) {
      grid.classList.toggle('good', !report.errors);
    }
    box.dataset.severity = report.errors ? 'error' : report.warnings ? 'warn' : 'ok';
    box.hidden = false;
  }

  function hideSessionReport() {
    const box = $('session-report');
    if (box) box.hidden = true;
  }

  function showReportHistory() {
    hideSessionReport();
    const nav = document.querySelector('.nav-item[data-page="profile"]');
    if (nav) nav.click();
    loadSessions();
  }

  async function onLaunchExit(data) {
    const report = data && data.session;
    if (report && typeof report === 'object') {
      showSessionReport(report);
      loadSessions();
    }
    if (host.launching || host.active) stopHost('gameExited');
    if (join.launchedGame) {
      join.launchedGame = false;
      if (join.pc || join.ws) {
        const hadProxy = join.port !== null;
        stopJoin({ silent: true });
        resetJoinUi();
        if (hadProxy) setJoinMessage(L('joinGameClosed'), 'info');
      }
    }
  }

  function bindSessionReport() {
    $('session-report-close')?.addEventListener('click', () => hideSessionReport());
    $('session-report-ok')?.addEventListener('click', () => hideSessionReport());
    $('session-report-history')?.addEventListener('click', () => showReportHistory());
    $('session-report')?.addEventListener('mousedown', (event) => {
      if (event.target === $('session-report')) hideSessionReport();
    });
    $('btn-session-history-refresh')?.addEventListener('click', () => loadSessions());
  }

  // ======================================================================
  // DÜNYAYI PAYLAŞ (P2P TÜNEL — HOST / JOIN)
  // ======================================================================
  function setBadge(id, text, kind) {
    const el = $(id);
    if (!el) return;
    el.textContent = text;
    el.className = 'share-badge' + (kind ? ` ${kind}` : '');
  }

  function setShareMessage(text, kind) {
    const el = $('share-host-message');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'field-hint share-message' + (kind ? ` ${kind}` : '');
  }

  function setJoinMessage(text, kind) {
    const el = $('share-join-message');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'field-hint share-message' + (kind ? ` ${kind}` : '');
  }

  function lanDoneText(port) {
    return host.portSource === 'manual' ? L('shareStepLanManual', { port }) : L('shareLanDetected', { port });
  }

  function updateHostHints() {
    const hint = $('share-host-hint');
    if (hint) hint.textContent = S()?.running ? L('shareGameRunningHint') : L('shareGameNotRunningHint');
  }

  function publishShare() {
    try {
      B()?.publishCompanionShare?.({
        active: !!(host.active && host.code),
        code: host.code || '',
        world: host.worldName || '',
        port: host.port || 0,
        peers: host.peers.size,
      });
    } catch { /* yok say */ }
  }

  function updateHostUi() {
    publishShare();
    const peers = Array.from(host.peers.values());
    const online = peers.filter((p) => p.open).length;
    const count = $('share-peer-count');
    if (count) count.textContent = String(online);
    const list = $('share-peer-list');
    if (list) {
      list.innerHTML = peers.length
        ? peers.map((p) => `<span class="share-peer ${p.open ? 'connected' : 'pending'}"><i></i>${esc(L('sharePeerName', { n: p.num }))} · ${esc(p.open ? L('sharePeerOnline') : L('sharePeerConnecting'))}</span>`).join('')
        : `<span class="share-peer-empty">${esc(L('shareNoPeers'))}</span>`;
    }
    if (host.active) setBadge('share-host-badge', online ? L('shareBadgeSharingCount', { n: online }) : L('shareBadgeSharing'), 'on');
    updateHostHints();
  }

  function resetHostUi() {
    const codeBox = $('share-code-box');
    if (codeBox) codeBox.hidden = true;
    const codeEl = $('share-code');
    if (codeEl) codeEl.textContent = '------';
    const start = $('btn-share-start');
    if (start) { start.hidden = false; start.disabled = false; }
    const manual = $('btn-share-manual');
    if (manual) manual.disabled = false;
    const stop = $('btn-share-stop');
    if (stop) stop.hidden = true;
    setBadge('share-host-badge', L('shareBadgeOff'), 'off');
    ['share-step-game', 'share-step-lan', 'share-step-tunnel'].forEach((id) => setStep(id, '', ''));
    const count = $('share-peer-count');
    if (count) count.textContent = '0';
    const peers = $('share-peer-list');
    if (peers) peers.innerHTML = '';
    updateHostHints();
  }

  function hostErrorText(reason) {
    switch (reason) {
      case 'signalFailed': return L('shareSignalFailed');
      case 'signalClosed': return L('shareSignalClosed');
      case 'signalTimeout': return L('shareSignalTimeout');
      case 'p2pFailed': return L('shareP2pFailed');
      default: return L('shareSignalClosed');
    }
  }

  function sendHostSignal(peerId, data) {
    const ws = host.ws;
    if (!ws || ws.readyState !== 1) return;
    try { ws.send(JSON.stringify({ type: 'signal', to: peerId, data })); } catch { /* yok say */ }
  }

  function sendDcText(dc, obj) {
    if (!dc || dc.readyState !== 'open') return;
    try { dc.send(JSON.stringify(obj)); } catch { /* yok say */ }
  }

  function flushPeerCandidates(peer) {
    peer.remoteSet = true;
    for (const candidate of peer.pending.splice(0)) {
      try { peer.pc.addIceCandidate(candidate).catch(() => {}); } catch { /* yok say */ }
    }
  }

  async function handleHostSignal(from, data) {
    const peer = host.peers.get(from);
    if (!peer || !data || typeof data !== 'object') return;
    try {
      if (data.kind === 'answer' && data.sdp && typeof data.sdp.sdp === 'string') {
        if (peer.pc.signalingState === 'have-local-offer') {
          await peer.pc.setRemoteDescription({ type: 'answer', sdp: data.sdp.sdp });
        }
        flushPeerCandidates(peer);
      } else if (data.kind === 'ice' && data.candidate) {
        if (!peer.remoteSet) { peer.pending.push(data.candidate); return; }
        peer.pc.addIceCandidate(data.candidate).catch(() => {});
      }
    } catch {
      dropHostPeer(from, 'p2pFailed');
    }
  }

  function dropHostPeer(peerId, reason, fromStop = false) {
    const peer = host.peers.get(peerId);
    if (!peer) return;
    host.peers.delete(peerId);
    try {
      if (peer.dc) { peer.dc.onclose = null; peer.dc.onmessage = null; peer.dc.close(); }
    } catch { /* yok say */ }
    try {
      peer.pc.onconnectionstatechange = null;
      peer.pc.onicecandidate = null;
      peer.pc.close();
    } catch { /* yok say */ }
    const prefix = `${peerId}:`;
    for (const key of Array.from(host.connections.keys())) {
      if (!key.startsWith(prefix)) continue;
      host.connections.delete(key);
      if (!fromStop) { try { B()?.tunnelHostClose?.(key); } catch { /* yok say */ } }
    }
    if (!fromStop) {
      updateHostUi();
      if (reason && host.active && !host.stopping) setShareMessage(L('shareP2pFailed'), 'error');
    }
  }

  function handleHostDcMessage(peer, data) {
    if (typeof data === 'string') {
      let msg;
      try { msg = JSON.parse(data); } catch { return; }
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'open' && Number.isInteger(msg.id)) {
        const connId = msg.id;
        const key = `${peer.id}:${connId}`;
        if (!host.active || !host.port) { sendDcText(peer.dc, { t: 'close', id: connId }); return; }
        host.connections.set(key, { peerId: peer.id, connId, dc: peer.dc });
        Promise.resolve(B()?.tunnelHostConnect?.({ id: key, port: host.port })).then((res) => {
          if (res && res.ok === false) {
            const conn = host.connections.get(key);
            if (conn) {
              host.connections.delete(key);
              sendDcText(conn.dc, { t: 'close', id: connId });
              setShareMessage(L('shareLanConnectFailed'), 'error');
            }
          }
        }).catch(() => {});
      } else if (msg.t === 'close' && Number.isInteger(msg.id)) {
        const key = `${peer.id}:${msg.id}`;
        if (host.connections.delete(key)) {
          try { B()?.tunnelHostClose?.(key); } catch { /* yok say */ }
        }
      }
      return;
    }
    const frame = parseFrame(data);
    if (!frame || !frame.bytes.length) return;
    const key = `${peer.id}:${frame.id}`;
    if (!host.connections.has(key)) return;
    const b64 = bytesToB64(frame.bytes);
    if (b64) { try { B()?.tunnelHostSend?.({ id: key, data: b64 }); } catch { /* yok say */ } }
  }

  function attachHostChannel(peer, dc) {
    peer.dc = dc;
    dc.binaryType = 'arraybuffer';
    dc.onopen = () => {
      if (host.peers.get(peer.id) !== peer) return;
      peer.open = true;
      setShareMessage(L('sharePeerConnected', { name: L('sharePeerName', { n: peer.num }) }), 'ok');
      updateHostUi();
    };
    dc.onclose = () => {
      if (host.peers.get(peer.id) === peer) dropHostPeer(peer.id, null);
    };
    dc.onmessage = (event) => {
      if (host.peers.get(peer.id) !== peer) return;
      handleHostDcMessage(peer, event.data);
    };
  }

  function createHostPeer(peerId) {
    if (!peerId || host.peers.has(peerId)) return;
    let pc;
    try { pc = new RTCPeerConnection({ iceServers: ICE_SERVERS }); } catch { return; }
    const peer = { id: peerId, num: host.nextPeer++, pc, dc: null, open: false, remoteSet: false, pending: [] };
    host.peers.set(peerId, peer);
    pc.onicecandidate = (event) => {
      if (event.candidate) sendHostSignal(peerId, { kind: 'ice', candidate: event.candidate.toJSON() });
    };
    pc.onconnectionstatechange = () => {
      if (host.peers.get(peerId) !== peer) return;
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') dropHostPeer(peerId, 'p2pFailed');
    };
    try {
      const dc = pc.createDataChannel('mc', { ordered: true });
      attachHostChannel(peer, dc);
    } catch { dropHostPeer(peerId, 'p2pFailed'); return; }
    (async () => {
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        if (host.peers.get(peerId) !== peer) return;
        const desc = pc.localDescription;
        sendHostSignal(peerId, { kind: 'offer', sdp: { type: desc.type, sdp: desc.sdp } });
        updateHostUi();
      } catch {
        dropHostPeer(peerId, 'p2pFailed');
      }
    })();
  }

  function failHost(reason) {
    if (host.stopping) return;
    const text = hostErrorText(reason);
    stopHost(reason, { silent: true });
    setBadge('share-host-badge', L('shareBadgeError'), 'error');
    setStep('share-step-tunnel', 'error', text);
    setShareMessage(text, 'error');
  }

  function startHostTunnel() {
    if (host.tunnelStarted || !host.port) return;
    host.tunnelStarted = true;
    host.waitingPort = false;
    clearTimeout(host.lanTimeout);
    setStep('share-step-tunnel', 'active', L('shareTunnelConnecting'));
    setBadge('share-host-badge', L('shareBadgeConnecting'), 'busy');
    setShareMessage('');
    const startBtn = $('btn-share-start'); if (startBtn) startBtn.hidden = true;
    const manualBtn = $('btn-share-manual'); if (manualBtn) manualBtn.disabled = true;
    const stopBtn = $('btn-share-stop'); if (stopBtn) stopBtn.hidden = false;
    let ws;
    try { ws = new WebSocket(SIGNAL_URL); } catch { failHost('signalFailed'); return; }
    host.ws = ws;
    clearTimeout(host.tunnelTimeout);
    host.tunnelTimeout = setTimeout(() => { if (host.ws === ws && !host.active) failHost('signalTimeout'); }, 12000);
    ws.onopen = () => {
      if (host.ws !== ws) return;
      try { ws.send('{"type":"ping"}'); } catch { /* yok say */ }
    };
    ws.onmessage = (event) => {
      if (host.ws !== ws) return;
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'created' && typeof msg.code === 'string') {
        clearTimeout(host.tunnelTimeout);
        host.keepalive = setInterval(() => {
          if (host.ws === ws && ws.readyState === 1) { try { ws.send('{"type":"keepalive"}'); } catch { /* yok say */ } }
        }, 25000);
        host.code = msg.code;
        host.active = true;
        const codeEl = $('share-code'); if (codeEl) codeEl.textContent = msg.code;
        const hint = $('share-code-hint'); if (hint) hint.textContent = L('shareCodeHint');
        const box = $('share-code-box'); if (box) box.hidden = false;
        setStep('share-step-tunnel', 'done', L('shareTunnelReady'));
        setShareMessage(L('shareReadyMessage'), 'ok');
        const manual = $('btn-share-manual'); if (manual) manual.disabled = true;
        updateHostUi();
      } else if (msg.type === 'peer-joined' && typeof msg.peerId === 'string') {
        if (host.active) createHostPeer(msg.peerId);
      } else if (msg.type === 'signal' && typeof msg.from === 'string') {
        handleHostSignal(msg.from, msg.data);
      } else if (msg.type === 'peer-left' && typeof msg.peerId === 'string') {
        dropHostPeer(msg.peerId, null);
        if (host.active && !host.peers.size && host.code) setShareMessage(L('shareReadyMessage'), 'info');
      }
    };
    ws.onerror = () => { /* onclose ardından gelir */ };
    ws.onclose = () => {
      if (host.ws !== ws) return;
      clearTimeout(host.tunnelTimeout);
      clearInterval(host.keepalive);
      if (!host.stopping) failHost('signalClosed');
    };
  }

  function stopHost(reason, { silent = false } = {}) {
    if (host.stopping) return;
    host.stopping = true;
    clearTimeout(host.lanTimeout);
    clearTimeout(host.tunnelTimeout);
    clearInterval(host.keepalive);
    host.lanTimeout = null;
    host.tunnelTimeout = null;
    host.keepalive = null;
    for (const peerId of Array.from(host.peers.keys())) dropHostPeer(peerId, null, true);
    for (const key of Array.from(host.connections.keys())) {
      host.connections.delete(key);
      try { B()?.tunnelHostClose?.(key); } catch { /* yok say */ }
    }
    const ws = host.ws;
    host.ws = null;
    if (ws) {
      try { ws.onclose = null; ws.onmessage = null; ws.onerror = null; ws.close(); } catch { /* yok say */ }
    }
    host.launching = false;
    host.active = false;
    host.tunnelStarted = false;
    host.waitingPort = false;
    host.manualPort = null;
    host.port = null;
    host.portSource = null;
    host.code = null;
    host.worldName = '';
    host.nextPeer = 1;
    host.stopping = false;
    resetHostUi();
    publishShare();
    if (silent) return;
    if (reason === 'gameExited') setShareMessage(L('shareGameClosed'), 'info');
    else if (reason === 'user') setShareMessage(L('shareStopped'), 'info');
    else if (reason) {
      const text = hostErrorText(reason);
      setBadge('share-host-badge', L('shareBadgeError'), 'error');
      setStep('share-step-tunnel', 'error', text);
      setShareMessage(text, 'error');
    }
  }

  function resetAfterHostFailure(message) {
    host.launching = false;
    clearTimeout(host.lanTimeout);
    host.waitingPort = false;
    host.tunnelStarted = false;
    host.manualPort = null;
    host.port = null;
    host.portSource = null;
    resetHostUi();
    if (message) {
      setBadge('share-host-badge', L('shareBadgeError'), 'error');
      setStep('share-step-game', 'error', message);
      setShareMessage(message, 'error');
    }
  }

  async function startHostFlow(manualFlag) {
    if (host.launching || host.tunnelStarted || host.active) return;
    let manualPort = null;
    if (manualFlag) {
      manualPort = parseInt(String($('share-manual-port')?.value || '').trim(), 10);
      if (!Number.isInteger(manualPort) || manualPort < 1 || manualPort > 65535) {
        setShareMessage(L('shareInvalidPort'), 'error');
        return;
      }
    }
    const running = !!S().running;
    const select = $('share-world-select');
    const folder = select ? select.value : '';
    if (!running && !folder) {
      setShareMessage(L('shareSelectWorld'), 'error');
      return;
    }
    const worldName = select && select.selectedOptions[0] ? select.selectedOptions[0].textContent : folder;

    host.launching = true;
    host.stopping = false;
    host.manualPort = manualPort;
    host.port = manualPort;
    host.portSource = manualPort ? 'manual' : null;
    host.code = null;
    host.worldName = worldName || '';
    host.tunnelStarted = false;
    host.waitingPort = false;
    host.nextPeer = 1;
    setShareMessage('');
    setBadge('share-host-badge', L('shareBadgePreparing'), 'busy');
    const startBtn = $('btn-share-start'); if (startBtn) startBtn.disabled = true;
    const manualBtn = $('btn-share-manual'); if (manualBtn) manualBtn.disabled = false;
    const stopBtn = $('btn-share-stop'); if (stopBtn) stopBtn.hidden = false;
    const box = $('share-code-box'); if (box) box.hidden = true;
    setStep('share-step-lan', '', '');
    setStep('share-step-tunnel', '', '');
    setStep('share-step-game', 'active', L('shareStepGamePreparing'));

    if (!running) {
      const ui = UI();
      if (!ui || typeof ui.handlePlay !== 'function') { resetAfterHostFailure(L('shareLaunchFailed')); return; }
      let ok = false;
      try { ok = await ui.handlePlay({ type: 'singleplayer', identifier: folder, name: worldName }); } catch { ok = false; }
      if (!host.launching) return; // bu sırada kullanıcı durdurdu
      host.launching = false;
      if (!ok) { resetAfterHostFailure(L('shareLaunchFailed')); return; }
      if (host.tunnelStarted) return;
      setStep('share-step-game', 'done', L('shareGameOpened', { world: worldName || folder }));
    } else {
      host.launching = false;
      setStep('share-step-game', 'done', L('shareGameAlreadyRunning'));
      if (!manualPort) {
        let lan = null;
        try { lan = await B()?.getLanStatus?.(); } catch { lan = null; }
        if (host.tunnelStarted) return;
        if (lan && lan.port) {
          host.port = lan.port;
          host.portSource = 'lan';
          host.manualPort = null;
        }
      }
      if (host.port) {
        setStep('share-step-lan', 'done', lanDoneText(host.port));
        startHostTunnel();
        return;
      }
    }

    if (host.manualPort) {
      host.port = host.manualPort;
      host.portSource = 'manual';
      setStep('share-step-lan', 'done', lanDoneText(host.port));
      startHostTunnel();
      return;
    }

    host.waitingPort = true;
    setStep('share-step-lan', 'active', L('shareStepLanWaiting'));
    setShareMessage(L('shareStepLanWaitingHint'), 'info');
    clearTimeout(host.lanTimeout);
    host.lanTimeout = setTimeout(() => {
      if (!host.waitingPort || host.tunnelStarted) return;
      setStep('share-step-lan', 'error', L('shareLanTimeout'));
      setShareMessage(L('shareLanTimeoutHint'), 'error');
      const manual = $('btn-share-manual'); if (manual) manual.disabled = false;
    }, 180000);
  }

  async function loadShareWorlds() {
    const select = $('share-world-select');
    if (!select) return;
    const previous = select.value;
    if (!hasBridge() || typeof B().listWorlds !== 'function') {
      select.innerHTML = `<option value="">${esc(L('shareWorldsEmpty'))}</option>`;
      updateHostHints();
      return;
    }
    let res = null;
    try { res = await B().listWorlds(); } catch { res = null; }
    const worlds = res && Array.isArray(res.worlds) ? res.worlds : [];
    if (!worlds.length) {
      select.innerHTML = `<option value="">${esc(L('shareWorldsEmpty'))}</option>`;
      updateHostHints();
      return;
    }
    select.innerHTML = worlds
      .map((w) => `<option value="${esc(w.folder)}">${esc(w.name || w.folder)} — ${esc(w.folder)}</option>`)
      .join('');
    if (previous && worlds.some((w) => w.folder === previous)) select.value = previous;
    updateHostHints();
  }

  // ---------- Katılan taraf ----------
  function joinErrorText(reason) {
    switch (reason) {
      case 'notFound': return L('joinNotFound');
      case 'full': return L('joinFull');
      case 'hostLeft': return L('joinHostLeft');
      case 'timeout': return L('joinTimeout');
      case 'proxyFailed': return L('joinProxyFailed');
      case 'p2pFailed': return L('joinP2pFailed');
      case 'p2pLost': return L('joinP2pLost');
      case 'signalingClosed': return L('joinSignalingClosed');
      case 'joinGameClosed': return L('joinGameClosed');
      default: return L('joinFailed');
    }
  }

  function resetJoinUi() {
    const launch = $('btn-join-launch'); if (launch) launch.hidden = true;
    const stop = $('btn-join-stop'); if (stop) stop.hidden = true;
    const start = $('btn-join-start'); if (start) start.disabled = false;
    setBadge('share-join-badge', L('shareJoinBadgeOff'), 'off');
    ['join-step-code', 'join-step-p2p', 'join-step-game'].forEach((id) => setStep(id, '', ''));
  }

  function stopJoin({ silent = true } = {}) {
    join.stopping = true;
    if (join.timeout) { clearTimeout(join.timeout); join.timeout = null; }
    const ws = join.ws;
    join.ws = null;
    if (ws) {
      try { ws.onmessage = null; ws.onclose = null; ws.onerror = null; ws.close(); } catch { /* yok say */ }
    }
    const dc = join.dc;
    join.dc = null;
    if (dc) {
      try { dc.onopen = null; dc.onclose = null; dc.onmessage = null; dc.close(); } catch { /* yok say */ }
    }
    const pc = join.pc;
    join.pc = null;
    if (pc) {
      try { pc.onicecandidate = null; pc.onconnectionstatechange = null; pc.ondatachannel = null; pc.close(); } catch { /* yok say */ }
    }
    const hadPort = join.port !== null;
    join.port = null;
    join.code = null;
    join.peerId = null;
    join.connected = false;
    join.remoteSet = false;
    join.pending = [];
    join.proxyPromise = null;
    join.launching = false;
    join.launchedGame = false;
    if (hadPort) { try { B()?.tunnelJoinStop?.(); } catch { /* yok say */ } }
    join.stopping = false;
    if (!silent) resetJoinUi();
  }

  function failJoin(reason) {
    const text = joinErrorText(reason);
    stopJoin({ silent: true });
    resetJoinUi();
    setBadge('share-join-badge', L('shareBadgeError'), 'error');
    setStep('join-step-p2p', 'error', text);
    setJoinMessage(text, 'error');
  }

  function sendJoinSignal(data) {
    const ws = join.ws;
    if (!ws || ws.readyState !== 1) return;
    try { ws.send(JSON.stringify({ type: 'signal', data })); } catch { /* yok say */ }
  }

  async function handleJoinOffer(data) {
    const pc = join.pc;
    if (!pc || !data.sdp || typeof data.sdp.sdp !== 'string') return;
    await pc.setRemoteDescription({ type: 'offer', sdp: data.sdp.sdp });
    if (join.pc !== pc) return;
    join.remoteSet = true;
    for (const candidate of join.pending.splice(0)) {
      try { await pc.addIceCandidate(candidate); } catch { /* yok say */ }
    }
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    const desc = pc.localDescription;
    sendJoinSignal({ kind: 'answer', sdp: { type: desc.type, sdp: desc.sdp } });
  }

  function handleJoinSignal(data) {
    const pc = join.pc;
    if (!pc || !data || typeof data !== 'object') return;
    if (data.kind === 'offer' && data.sdp) {
      handleJoinOffer(data).catch(() => { if (join.pc === pc) failJoin('p2pFailed'); });
    } else if (data.kind === 'ice' && data.candidate) {
      if (!join.remoteSet) { join.pending.push(data.candidate); return; }
      pc.addIceCandidate(data.candidate).catch(() => {});
    }
  }

  function attachJoinChannel(dc) {
    join.dc = dc;
    dc.binaryType = 'arraybuffer';
    dc.onopen = async () => {
      try { await join.proxyPromise; } catch { /* yok say */ }
      if (join.dc !== dc || !Number.isInteger(join.port)) return;
      join.connected = true;
      setStep('join-step-code', 'done', L('joinCodeVerified'));
      setStep('join-step-p2p', 'done', L('joinConnected'));
      setBadge('share-join-badge', L('shareBadgeConnected'), 'on');
      const gameText = $('join-step-game-text');
      if (gameText) gameText.textContent = L('joinLocalProxyReady', { port: join.port });
      const stopBtn = $('btn-join-stop'); if (stopBtn) stopBtn.hidden = false;
      const launchBtn = $('btn-join-launch');
      if (S().running) {
        if (launchBtn) launchBtn.hidden = true;
        setStep('join-step-game', 'active', L('joinGameAlreadyRunning', { port: join.port }));
        setJoinMessage(L('joinGameAlreadyRunning', { port: join.port }), 'info');
      } else {
        if (launchBtn) launchBtn.hidden = false;
        const readyMsg = L('joinReadyMessage', { port: join.port });
        setStep('join-step-game', 'active', readyMsg);
        setJoinMessage(readyMsg, 'ok');
      }
    };
    dc.onmessage = (event) => {
      if (join.dc !== dc) return;
      const frame = parseFrame(event.data);
      if (!frame || !frame.bytes.length) return;
      const b64 = bytesToB64(frame.bytes);
      if (b64) { try { B()?.tunnelJoinSend?.({ id: frame.id, data: b64 }); } catch { /* yok say */ } }
    };
    dc.onclose = () => {
      if (join.dc === dc) failJoin('p2pLost');
    };
  }

  function createJoinPeer() {
    let pc;
    try { pc = new RTCPeerConnection({ iceServers: ICE_SERVERS }); } catch { failJoin('p2pFailed'); return; }
    join.pc = pc;
    join.remoteSet = false;
    join.pending = [];
    pc.onicecandidate = (event) => {
      if (join.pc !== pc || !event.candidate) return;
      sendJoinSignal({ kind: 'ice', candidate: event.candidate.toJSON() });
    };
    pc.ondatachannel = (event) => {
      if (join.pc === pc) attachJoinChannel(event.channel);
    };
    pc.onconnectionstatechange = () => {
      if (join.pc !== pc) return;
      if (pc.connectionState === 'failed') failJoin('p2pFailed');
    };
    join.proxyPromise = Promise.resolve(B()?.tunnelJoinStart?.()).then((res) => {
      if (join.pc !== pc) return;
      if (!res || !res.ok || !Number.isInteger(res.port)) { failJoin('proxyFailed'); return; }
      join.port = res.port;
      const gameText = $('join-step-game-text');
      if (gameText && !join.connected) gameText.textContent = L('joinLocalProxyReady', { port: res.port });
    }).catch(() => {
      if (join.pc === pc) failJoin('proxyFailed');
    });
  }

  function startJoin(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!/^[A-Z2-9]{6}$/.test(code)) {
      setJoinMessage(L('shareInvalidCode'), 'error');
      const input = $('join-code-input');
      if (input) input.focus();
      return;
    }
    stopJoin({ silent: true });
    resetJoinUi();
    join.code = code;
    const start = $('btn-join-start'); if (start) start.disabled = true;
    setBadge('share-join-badge', L('shareBadgeConnecting'), 'busy');
    setJoinMessage('');
    setStep('join-step-code', 'active', L('joinConnectingRoom'));
    setStep('join-step-p2p', '', '');
    setStep('join-step-game', '', '');
    let ws;
    try { ws = new WebSocket(`${SIGNAL_URL}?code=${encodeURIComponent(code)}`); } catch { failJoin('signalingClosed'); return; }
    join.ws = ws;
    join.timeout = setTimeout(() => {
      if (join.ws === ws && !join.pc) failJoin(join.connected ? 'p2pLost' : 'timeout');
    }, 12000);
    ws.onmessage = (event) => {
      if (join.ws !== ws) return;
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'joined' && typeof msg.peerId === 'string') {
        if (join.timeout) { clearTimeout(join.timeout); join.timeout = null; }
        join.peerId = msg.peerId;
        setStep('join-step-code', 'done', L('joinCodeVerified'));
        setStep('join-step-p2p', 'active', L('joinWaitingHost'));
        createJoinPeer();
      } else if (msg.type === 'signal' && msg.from === 'host') {
        handleJoinSignal(msg.data);
      } else if (msg.type === 'error') {
        failJoin(msg.error || 'failed');
      } else if (msg.type === 'host-left') {
        failJoin('hostLeft');
      }
    };
    ws.onclose = () => {
      if (join.ws !== ws) return;
      if (join.timeout) { clearTimeout(join.timeout); join.timeout = null; }
      if (!join.stopping) failJoin(join.pc ? 'p2pLost' : 'signalingClosed');
    };
    ws.onerror = () => { /* onclose ardından gelir */ };
  }

  function bindShare() {
    $('btn-share-refresh-worlds')?.addEventListener('click', () => loadShareWorlds());
    $('btn-share-start')?.addEventListener('click', () => startHostFlow(false));
    $('btn-share-manual')?.addEventListener('click', () => {
      if (host.tunnelStarted) return;
      const port = parseInt(String($('share-manual-port')?.value || '').trim(), 10);
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        setShareMessage(L('shareInvalidPort'), 'error');
        return;
      }
      if (host.launching || host.waitingPort) {
        host.manualPort = port;
        host.port = port;
        host.portSource = 'manual';
        if (host.waitingPort) {
          clearTimeout(host.lanTimeout);
          host.waitingPort = false;
          setStep('share-step-lan', 'done', lanDoneText(port));
          startHostTunnel();
        }
        return;
      }
      startHostFlow(true);
    });
    $('btn-share-stop')?.addEventListener('click', () => stopHost('user'));
    $('btn-share-copy')?.addEventListener('click', async () => {
      if (!host.code) return;
      const ok = await copyText(host.code);
      toast(ok ? L('shareCodeCopied') : L('copyFailed'), ok ? 'success' : 'error');
    });
    $('btn-join-start')?.addEventListener('click', () => startJoin($('join-code-input')?.value || ''));
    $('join-code-input')?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        startJoin($('join-code-input')?.value || '');
      }
    });
    $('btn-join-stop')?.addEventListener('click', () => {
      stopJoin({ silent: true });
      resetJoinUi();
      setJoinMessage(L('joinStopped'), 'info');
    });
    $('btn-join-launch')?.addEventListener('click', async () => {
      if (!join.connected || !Number.isInteger(join.port) || join.launching) return;
      if (S().launching || S().running) {
        setJoinMessage(L('joinGameAlreadyRunning', { port: join.port }), 'info');
        return;
      }
      const pcRef = join.pc;
      join.launching = true;
      setStep('join-step-game', 'active', L('joinLaunching'));
      let ok = false;
      try { ok = await UI().handlePlay({ host: '127.0.0.1', port: join.port, name: `P2P ${join.code || ''}`.trim() }); } catch { ok = false; }
      join.launching = false;
      if (!pcRef || join.pc !== pcRef) return;
      if (ok) {
        join.launchedGame = true;
        setStep('join-step-game', 'done', L('joinGameLaunched'));
        const launchBtn = $('btn-join-launch'); if (launchBtn) launchBtn.hidden = true;
      } else {
        setStep('join-step-game', 'error', L('joinLaunchFailed'));
      }
    });

    if (!hasBridge()) return;
    B().onLanDetected?.((info) => {
      if (!info || !Number.isInteger(info.port)) return;
      if (host.tunnelStarted || host.manualPort) return;
      if (!host.launching && !host.waitingPort) return;
      clearTimeout(host.lanTimeout);
      host.port = info.port;
      host.portSource = 'lan';
      host.waitingPort = false;
      setStep('share-step-lan', 'done', lanDoneText(info.port));
      setShareMessage('');
      startHostTunnel();
    });
    B().onLanReset?.(() => { /* oyun kapanınca onLaunchExit paylaşımı durdurur */ });

    B().onTunnelHostData?.((payload) => {
      if (!payload || typeof payload.id !== 'string' || typeof payload.data !== 'string') return;
      const conn = host.connections.get(payload.id);
      if (!conn || !conn.dc || conn.dc.readyState !== 'open') return;
      const bytes = b64ToBytes(payload.data);
      if (!bytes) return;
      try { conn.dc.send(frameBytes(conn.connId, bytes)); } catch { /* yok say */ }
    });
    B().onTunnelHostClosed?.((payload) => {
      if (!payload || typeof payload.id !== 'string') return;
      const conn = host.connections.get(payload.id);
      if (!conn) return;
      host.connections.delete(payload.id);
      sendDcText(conn.dc, { t: 'close', id: conn.connId });
    });
    B().onTunnelHostError?.((payload) => {
      if (!payload || typeof payload.id !== 'string') return;
      const conn = host.connections.get(payload.id);
      if (!conn) return;
      host.connections.delete(payload.id);
      sendDcText(conn.dc, { t: 'close', id: conn.connId });
      setShareMessage(L('shareLanConnectFailed'), 'error');
    });

    B().onTunnelJoinAccept?.((payload) => {
      if (!payload || !Number.isInteger(payload.id)) return;
      if (join.dc && join.dc.readyState === 'open') sendDcText(join.dc, { t: 'open', id: payload.id });
    });
    B().onTunnelJoinData?.((payload) => {
      if (!payload || !Number.isInteger(payload.id) || typeof payload.data !== 'string') return;
      if (!join.dc || join.dc.readyState !== 'open') return;
      const bytes = b64ToBytes(payload.data);
      if (!bytes) return;
      try { join.dc.send(frameBytes(payload.id, bytes)); } catch { /* yok say */ }
    });
    B().onTunnelJoinClosed?.((payload) => {
      if (!payload || !Number.isInteger(payload.id)) return;
      if (join.dc && join.dc.readyState === 'open') sendDcText(join.dc, { t: 'close', id: payload.id });
    });
  }

  // ======================================================================
  // KONSOL MODU (tam ekran büyük profil kartları + klavye/gamepad)
  // ======================================================================
  function consoleProfiles() {
    const config = S()?.config || {};
    const profiles = [{
      key: 'active',
      name: config.username || 'Player',
      role: L('consoleActiveProfile'),
      version: config.version || '1.20',
      modLoader: config.modLoader || 'vanilla',
      ram: Number(config.ram) || 2048,
      active: true,
      preset: null,
    }];
    const presets = Array.isArray(config.presets) ? config.presets : [];
    presets.forEach((p, i) => {
      if (!p || typeof p !== 'object') return;
      profiles.push({
        key: `preset-${i}`,
        name: p.name || `${L('consolePresetProfile')} ${i + 1}`,
        role: L('consolePresetProfile'),
        version: p.version || '1.20',
        modLoader: p.modLoader || 'vanilla',
        ram: Number(p.ram) || 2048,
        active: false,
        preset: p,
      });
    });
    return profiles;
  }

  function renderConsoleCards() {
    const wrap = $('console-cards');
    if (!wrap) return;
    consoleMode.profiles = consoleProfiles();
    if (consoleMode.selected >= consoleMode.profiles.length) consoleMode.selected = 0;
    if (!consoleMode.profiles.length) {
      wrap.innerHTML = `<div class="empty-state">${esc(L('consoleNoProfile'))}</div>`;
      return;
    }
    wrap.innerHTML = consoleMode.profiles
      .map((p, i) => {
        const initial = String(p.name || 'EZ').trim().slice(0, 2).toUpperCase() || 'EZ';
        const selected = i === consoleMode.selected;
        return `<button type="button" class="console-card${selected ? ' selected' : ''}${p.active ? ' active-profile' : ''}" data-console-index="${i}" role="option" aria-selected="${selected ? 'true' : 'false'}">
          <span class="console-card-top"><span class="console-card-role">${esc(p.role)}</span><span class="console-card-num">${i + 1}</span></span>
          <span class="console-card-avatar">${esc(initial)}</span>
          <strong class="console-card-name">${esc(p.name)}</strong>
          <span class="console-card-version">v${esc(p.version)}</span>
          <span class="console-card-meta">${esc(loaderLabel(p.modLoader))} · ${esc(p.ram)} MB</span>
        </button>`;
      })
      .join('');
  }

  function updateConsoleSelection() {
    const cards = qa('#console-cards .console-card');
    cards.forEach((card, i) => {
      const selected = i === consoleMode.selected;
      card.classList.toggle('selected', selected);
      card.setAttribute('aria-selected', selected ? 'true' : 'false');
      if (selected && typeof card.scrollIntoView === 'function') card.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    const profile = consoleMode.profiles[consoleMode.selected];
    const status = $('console-status');
    if (status) {
      status.textContent = profile
        ? L('consoleSelected', { name: profile.name, version: profile.version, loader: loaderLabel(profile.modLoader), ram: profile.ram })
        : '';
    }
  }

  function consoleCols() {
    const wrap = $('console-cards');
    const first = wrap?.querySelector('.console-card');
    if (!wrap || !first) return 1;
    const gap = 14;
    const width = first.getBoundingClientRect().width;
    if (!width) return 1;
    return Math.max(1, Math.round((wrap.clientWidth + gap) / (width + gap)));
  }

  function moveConsole(delta) {
    const total = consoleMode.profiles.length;
    if (!total || !delta) return;
    consoleMode.selected = ((consoleMode.selected + delta) % total + total) % total;
    updateConsoleSelection();
  }

  async function launchConsoleProfile(profile) {
    if (!profile) return;
    const ui = UI();
    const st = S();
    if (!ui || !st) return;
    if (st.launching || st.running) {
      const status = $('console-status');
      if (status) status.textContent = st.running ? L('consoleAlreadyRunning') : L('consoleBusy');
      return;
    }
    if (profile.preset) {
      const p = profile.preset;
      st.config = {
        ...st.config,
        version: p.version || st.config.version,
        modLoader: p.modLoader || 'vanilla',
        ram: Number(p.ram) || st.config.ram,
      };
    }
    try { ui.applyConfigToUI(); } catch (err) { console.error('Console profile apply failed:', err); }
    try { await ui.persistConfig?.(false); } catch { /* yok say */ }
    closeConsole();
    try { await ui.handlePlay(null); } catch (err) { console.error('Console launch failed:', err); }
  }

  function pollGamepad() {
    if (!consoleMode.open) return;
    const label = $('console-gamepad');
    const pads = typeof navigator.getGamepads === 'function' ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
    if (!pads.length) {
      consoleMode.padButtons = [];
      if (label) label.textContent = L('consoleGamepadNone');
      return;
    }
    const pad = pads[0];
    if (label) label.textContent = L('consoleGamepadConnected', { id: String(pad.id || 'Gamepad').slice(0, 26) });
    const now = (pad.buttons || []).map((b) => !!(b && b.pressed));
    const prev = consoleMode.padButtons || [];
    const just = (i) => !!now[i] && !prev[i];
    if (just(14)) moveConsole(-1);
    if (just(15)) moveConsole(1);
    if (just(12)) moveConsole(-consoleCols());
    if (just(13)) moveConsole(consoleCols());
    if (just(0)) {
      const profile = consoleMode.profiles[consoleMode.selected];
      if (profile) launchConsoleProfile(profile);
    }
    if (just(1)) closeConsole();
    const nowMs = performance.now();
    if (nowMs - (consoleMode.padAxisAt || 0) > 260) {
      const ax = Number(pad.axes && pad.axes[0]) || 0;
      const ay = Number(pad.axes && pad.axes[1]) || 0;
      if (ax < -0.6) { moveConsole(-1); consoleMode.padAxisAt = nowMs; }
      else if (ax > 0.6) { moveConsole(1); consoleMode.padAxisAt = nowMs; }
      else if (ay < -0.6) { moveConsole(-consoleCols()); consoleMode.padAxisAt = nowMs; }
      else if (ay > 0.6) { moveConsole(consoleCols()); consoleMode.padAxisAt = nowMs; }
    }
    consoleMode.padButtons = now;
  }

  function openConsole() {
    if (consoleMode.open) return;
    const overlay = $('console-mode');
    if (!overlay) return;
    consoleMode.open = true;
    consoleMode.selected = 0;
    renderConsoleCards();
    overlay.hidden = false;
    document.body.classList.add('console-open');
    updateConsoleSelection();
    const pad = $('console-gamepad');
    if (pad) pad.textContent = L('consoleGamepadNone');
    try { B()?.setFullScreen?.(true); } catch { /* yok say */ }
    consoleMode.padButtons = [];
    clearInterval(consoleMode.padTimer);
    consoleMode.padTimer = setInterval(pollGamepad, 100);
  }

  function closeConsole() {
    if (!consoleMode.open) return;
    consoleMode.open = false;
    const overlay = $('console-mode');
    if (overlay) overlay.hidden = true;
    document.body.classList.remove('console-open');
    clearInterval(consoleMode.padTimer);
    consoleMode.padTimer = null;
    try { B()?.setFullScreen?.(false); } catch { /* yok say */ }
  }

  function bindConsole() {
    $('btn-console-mode')?.addEventListener('click', () => openConsole());
    $('console-exit')?.addEventListener('click', () => closeConsole());
    $('console-cards')?.addEventListener('click', (event) => {
      const card = event.target.closest('.console-card');
      if (!card) return;
      const index = Number(card.dataset.consoleIndex);
      if (!Number.isInteger(index) || !consoleMode.profiles[index]) return;
      if (index === consoleMode.selected) {
        launchConsoleProfile(consoleMode.profiles[index]);
        return;
      }
      consoleMode.selected = index;
      updateConsoleSelection();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'F10') {
        event.preventDefault();
        if (consoleMode.open) closeConsole();
        else openConsole();
        return;
      }
      if (consoleMode.open) {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeConsole(); return; }
        if (event.key === 'ArrowLeft') { event.preventDefault(); event.stopPropagation(); moveConsole(-1); return; }
        if (event.key === 'ArrowRight') { event.preventDefault(); event.stopPropagation(); moveConsole(1); return; }
        if (event.key === 'ArrowUp') { event.preventDefault(); event.stopPropagation(); moveConsole(-consoleCols()); return; }
        if (event.key === 'ArrowDown') { event.preventDefault(); event.stopPropagation(); moveConsole(consoleCols()); return; }
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          const profile = consoleMode.profiles[consoleMode.selected];
          if (profile) launchConsoleProfile(profile);
          return;
        }
      }
      if (lightbox.open) {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeLightbox(); return; }
        if (event.key === 'ArrowLeft') { event.preventDefault(); event.stopPropagation(); navLightbox(-1); return; }
        if (event.key === 'ArrowRight') { event.preventDefault(); event.stopPropagation(); navLightbox(1); return; }
      }
      const report = $('session-report');
      if (report && !report.hidden && event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        hideSessionReport();
      }
    }, true);
  }

  // ======================================================================
  // SAYFA GEÇİŞLERİ + BAŞLATMA
  // ======================================================================
  function onPage(page) {
    if (page === 'gallery') loadGallery();
    else if (page === 'companion') refreshCompanion();
    else if (page === 'share') { loadShareWorlds(); updateHostUi(); }
    else if (page === 'profile') loadSessions();
  }

  async function init(config) {
    applyLabels();
    bindCompanion();
    bindGallery();
    bindSessionReport();
    bindConsole();
    bindShare();
    updateHostHints();
    if (hasBridge()) {
      renderCompanionState(null);
      renderCompanionNotes();
      refreshCompanion();
      loadSessions();
    } else {
      renderCompanionStatus({ running: false, status: 'stopped', url: 'ws://127.0.0.1:26780' });
      renderCompanionState(null);
      renderCompanionNotes();
    }
  }

  window.launcherFeatures = {
    init,
    applyLabels,
    onPage,
    loadGallery,
    onLaunchExit,
    refreshCompanion,
    openConsole,
    closeConsole,
  };
})();
