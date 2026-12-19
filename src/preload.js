const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = (_event, payload) => {
    try {
      callback(payload);
    } catch (err) {
      console.error(`Renderer callback error (${channel}):`, err);
    }
  };
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('launcher', {
  getConfig: () => ipcRenderer.invoke('config:get'),
  saveConfig: (config) => ipcRenderer.invoke('config:save', config),
  loadSkin: () => ipcRenderer.invoke('skin:load'),
  loadSteve: () => ipcRenderer.invoke('skin:steve'),
  loadTemplate: (template) => ipcRenderer.invoke('skin:template', template),
  appliedSkin: () => ipcRenderer.invoke('skin:applied'),
  saveSkin: (data, draft) => ipcRenderer.invoke('skin:save', data, draft),
  applySkin: (data, target) => ipcRenderer.invoke('skin:apply', data, target),
  getAppVersion: () => ipcRenderer.invoke('app:version'),
  getAppMode: () => ipcRenderer.invoke('app:mode'),
  minimize: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximize: () => ipcRenderer.invoke('window:toggleMaximize'),
  close: () => ipcRenderer.invoke('window:close'),
  selectGameDir: () => ipcRenderer.invoke('dialog:selectGameDir'),
  selectJava: () => ipcRenderer.invoke('dialog:selectJava'),
  openPath: (targetPath) => ipcRenderer.invoke('shell:openPath', targetPath),
  listVersions: (gameDir) => ipcRenderer.invoke('versions:list', gameDir),
  launch: (config) => ipcRenderer.invoke('game:launch', config),

  microsoftStatus: () => ipcRenderer.invoke('account:microsoftStatus'),
  microsoftLogin: () => ipcRenderer.invoke('account:microsoftLogin'),
  microsoftLogout: () => ipcRenderer.invoke('account:microsoftLogout'),
  listAccounts: () => ipcRenderer.invoke('account:list'),
  switchAccount: (id) => ipcRenderer.invoke('account:switch', id),
  removeAccount: (id) => ipcRenderer.invoke('account:remove', id),

  getGameOptions: (gameDir) => ipcRenderer.invoke('gameOptions:get', gameDir),
  saveGameOptions: (payload) => ipcRenderer.invoke('gameOptions:save', payload),
  listMods: (gameDir) => ipcRenderer.invoke('mods:list', gameDir),
  toggleMod: (payload) => ipcRenderer.invoke('mods:toggle', payload),
  deleteMod: (payload) => ipcRenderer.invoke('mods:delete', payload),
  openModsFolder: (gameDir) => ipcRenderer.invoke('mods:openFolder', gameDir),
  searchModrinth: (payload) => ipcRenderer.invoke('modrinth:search', payload),
  installModrinthMod: (payload) => ipcRenderer.invoke('modrinth:install', payload),
  getLoaderStatus: (payload) => ipcRenderer.invoke('loader:status', payload),
  installLoader: (payload) => ipcRenderer.invoke('loader:install', payload),

  checkUpdate: (url) => ipcRenderer.invoke('update:check', url),
  downloadUpdate: (info) => ipcRenderer.invoke('update:download', info),
  applyUpdate: (payload) => ipcRenderer.invoke('update:apply', payload),
  getStats: () => ipcRenderer.invoke('stats:get'),

  verifyVersion: (payload) => ipcRenderer.invoke('tools:verifyVersion', payload),
  listWorlds: () => ipcRenderer.invoke('worlds:list'),
  backupWorld: (payload) => ipcRenderer.invoke('worlds:backup', payload),
  cloneWorld: (payload) => ipcRenderer.invoke('worlds:clone', payload),
  deleteWorld: (payload) => ipcRenderer.invoke('worlds:delete', payload),
  openWorld: (folder) => ipcRenderer.invoke('worlds:open', folder),
  openWorldsFolder: () => ipcRenderer.invoke('worlds:openFolder'),
  listContentPacks: (payload) => ipcRenderer.invoke('content:list', payload),
  toggleContentPack: (payload) => ipcRenderer.invoke('content:toggle', payload),
  deleteContentPack: (payload) => ipcRenderer.invoke('content:delete', payload),
  openContentFolder: (payload) => ipcRenderer.invoke('content:openFolder', payload),
  exportModpack: (payload) => ipcRenderer.invoke('modpack:export', payload),
  listJavaRuntimes: () => ipcRenderer.invoke('java:list'),
  deleteJavaRuntime: (payload) => ipcRenderer.invoke('java:delete', payload),
  openJavaFolder: () => ipcRenderer.invoke('java:open'),
  ensureJava: (payload) => ipcRenderer.invoke('java:ensure', payload),
  listSkinLibrary: () => ipcRenderer.invoke('skinLibrary:list'),
  readSkinLibrary: (name) => ipcRenderer.invoke('skinLibrary:read', name),
  saveSkinLibrary: (payload) => ipcRenderer.invoke('skinLibrary:save', payload),
  deleteSkinLibrary: (name) => ipcRenderer.invoke('skinLibrary:delete', name),
  getNotifications: () => ipcRenderer.invoke('notifications:get'),

  listScreenshots: () => ipcRenderer.invoke('screenshots:list'),
  readScreenshot: (name) => ipcRenderer.invoke('screenshots:read', { name }),
  deleteScreenshot: (name) => ipcRenderer.invoke('screenshots:delete', { name }),
  openScreenshot: (name) => ipcRenderer.invoke('screenshots:open', name),
  openScreenshotsFolder: () => ipcRenderer.invoke('screenshots:openFolder'),
  listLogs: () => ipcRenderer.invoke('logs:list'),
  readLog: (payload) => ipcRenderer.invoke('logs:read', payload),
  openLogsFolder: () => ipcRenderer.invoke('logs:openFolder'),
  listAutoBackups: () => ipcRenderer.invoke('backup:listAuto'),
  restoreAutoBackup: (name) => ipcRenderer.invoke('backup:restoreAuto', { name }),
  deleteAutoBackup: (name) => ipcRenderer.invoke('backup:deleteAuto', { name }),
  importModpack: () => ipcRenderer.invoke('modpack:import'),
  checkModUpdates: () => ipcRenderer.invoke('mods:checkUpdates'),
  applyModUpdate: (update) => ipcRenderer.invoke('mods:applyUpdate', { update }),

  createBackup: () => ipcRenderer.invoke('backup:create'),
  restoreBackup: () => ipcRenderer.invoke('backup:restore'),
  getDiagnostics: (rendererLog) => ipcRenderer.invoke('diag:get', rendererLog),
  copyDiagnostics: (text) => ipcRenderer.invoke('diag:copy', text),
  saveDiagnostics: (text) => ipcRenderer.invoke('diag:save', text),
  openLogs: () => ipcRenderer.invoke('diag:open-logs'),
  pingServers: (servers) => ipcRenderer.invoke('server:pingAll', servers),

  onLaunchProgress: (callback) => subscribe('launch:progress', callback),
  onLaunchLog: (callback) => subscribe('launch:log', callback),
  onLaunchStarted: (callback) => subscribe('launch:started', callback),
  onLaunchExit: (callback) => subscribe('launch:exit', callback),
  onStatsUpdated: (callback) => subscribe('stats:updated', callback),
  onUpdateAvailable: (callback) => subscribe('update:available', callback),
  onUpdateError: (callback) => subscribe('update:error', callback),
  onUpdateProgress: (callback) => subscribe('update:progress', callback),
  onModsProgress: (callback) => subscribe('mods:progress', callback),
  onLoaderProgress: (callback) => subscribe('loader:progress', callback),
  onModsError: (callback) => subscribe('mods:error', callback),
  onToolsProgress: (callback) => subscribe('tools:progress', callback),
});
