const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const AdmZip = require('adm-zip');
const { httpGetJson, requestBuffer, ensureModsDir } = require('./extras');

// CustomSkinLoader reads ExtraList on startup, prepending new sources without
// replacing the player's own configuration. Keep launcher skins separate.
const localSource = (model) => ({
  name: 'ErenZeka',
  type: 'Legacy',
  skin: 'ErenZeka/skins/{USERNAME}.png',
  model: model === 'slim' ? 'slim' : 'default',
});

function writeAtomic(file, bytes) {
  fs.mkdirSync(path.dirname(file), {recursive:true});
  const temp = `${file}.${crypto.randomUUID()}.tmp`;
  try {
    fs.writeFileSync(temp, bytes);
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, {force:true});
  }
}

async function ensureSkinMod({gameDir, version, modLoader}) {
  const mods = ensureModsDir(gameDir);
  const existing = fs.readdirSync(mods).filter(name => /^customskinloader.*\.jar$/i.test(name));
  const metadata = path.join(gameDir, 'CustomSkinLoader', 'ErenZeka', 'mod.json');
  const matches = (data, hash) => crypto.createHash('sha512').update(data).digest('hex') === hash;
  if (existing.length === 1 && fs.existsSync(metadata)) {
    const info = JSON.parse(fs.readFileSync(metadata, 'utf8'));
    if (info.file === existing[0] && info.versions.includes(version) && info.loaders.includes(modLoader) &&
        matches(fs.readFileSync(path.join(mods, existing[0])), info.hash)) return;
  }
  const query = new URLSearchParams({
    loaders: JSON.stringify([modLoader]), game_versions: JSON.stringify([version]),
  });
  const releases = await httpGetJson(`https://api.modrinth.com/v2/project/idMHQ4n2/version?${query}`);
  if (!releases.length) throw Error('skinUnsupported');
  const release = releases.find(r => r.version_type === 'release') || releases[0];
  const file = release.files.find(f => f.primary) || release.files[0];
  if (!file?.hashes?.sha512 || !/^customskinloader[\w.+-]*\.jar$/i.test(file.filename) ||
      !file.url.startsWith('https://cdn.modrinth.com/')) throw Error('skinModFailed');
  if (existing.length) {
    if (existing.length !== 1 || !releases.some(r => r.files.some(f => f.filename === existing[0]))) {
      throw Error('skinModConflict');
    }
    return;
  }
  const jar = await requestBuffer(file.url, {timeout:60000});
  if (!matches(jar, file.hashes.sha512)) throw Error('skinModFailed');
  writeAtomic(path.join(mods,file.filename),jar);
  writeAtomic(metadata,JSON.stringify({
    file:file.filename, hash:file.hashes.sha512, versions:release.game_versions, loaders:release.loaders,
  }));
}

async function applyLocalSkin(config, bytes) {
  const {username,gameDir,modLoader,skinModel} = config;
  if (!/^[A-Za-z0-9_]{3,16}$/.test(username) || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(username)) {
    throw Error('usernameInvalid');
  }
  if (!['fabric','forge'].includes(modLoader)) throw Error('skinLoaderNeeded');
  await ensureSkinMod(config);
  const root = path.join(gameDir,'CustomSkinLoader');
  writeAtomic(path.join(root,'ErenZeka','skins',`${username}.png`),bytes);
  writeAtomic(path.join(root,'ExtraList','ErenZeka.json'),JSON.stringify(localSource(skinModel),null,2));
}

async function uploadSkin(accessToken, bytes, model = 'classic') {
  const body = new FormData();
  body.set('variant',model === 'slim' ? 'slim' : 'classic');
  body.set('file',new Blob([bytes],{type:'image/png'}),'skin.png');
  const response = await fetch('https://api.minecraftservices.com/minecraft/profile/skins', {
    method:'POST', headers:{Authorization:`Bearer ${accessToken}`}, body,
    signal:AbortSignal.timeout(30000), redirect:'error',
  });
  if (!response.ok) throw Error(response.status === 401 ? 'skinLoginNeeded' : 'skinUploadFailed');
}

// Resolve a classic player texture from the installed client, never bundle a game JAR.
const templates = {
  steve: ['wide/steve.png', 'steve.png'],
  alex: ['slim/alex.png', 'wide/alex.png'],
  'steve-slim': ['slim/steve.png', 'wide/steve.png'],
};
function readTemplate({gameDir,version,modLoader}, template = 'steve') {
  const root = path.join(gameDir,'versions');
  if (!fs.existsSync(root)) return null;
  const installed = fs.readdirSync(root,{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>d.name);
  const preferred = modLoader === 'fabric' ? [`fabric-${version}`,version] : [version];
  const names = templates[template] || templates.steve;
  for (const id of new Set([...preferred,...installed])) {
    if (!installed.includes(id)) continue;
    const jar = path.join(root,id,`${id}.jar`);
    if (!fs.existsSync(jar)) continue;
    try {
      const zip = new AdmZip(jar);
      let entry = null;
      for (const name of names) {
        entry = zip.getEntry(`assets/minecraft/textures/entity/player/${name}`);
        if (entry) break;
      }
      if (!entry || entry.header.size > 131072) continue;
      const bytes = entry.getData();
      if (bytes.readUInt32BE(16) === 64 && bytes.readUInt32BE(20) === 64) return bytes;
    } catch { /* A partially downloaded client must not prevent editing. */ }
  }
  return null;
}
function readSteve(config) {
  return readTemplate(config, 'steve');
}

module.exports = { applyLocalSkin, uploadSkin, readTemplate, readSteve };
