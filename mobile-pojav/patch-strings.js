const fs = require('fs');
const path = require('path');
const root = process.argv[2];
const resDir = path.join(root, 'res');
let files = 0;
let labels = 0;
let replaced = 0;
for (const dir of fs.readdirSync(resDir)) {
  if (!/^values/.test(dir)) continue;
  const file = path.join(resDir, dir, 'strings.xml');
  if (!fs.existsSync(file)) continue;
  let text = fs.readFileSync(file, 'utf8');
  const before = text;
  text = text.replace(/<string name="app_name">[^<]*<\/string>/g, '<string name="app_name">EZ LAUNCHER Mobil</string>');
  text = text.replace(/<string name="app_short_name">[^<]*<\/string>/g, '<string name="app_short_name">EZ LAUNCHER</string>');
  // Kullanıcıya görünen PojavLauncher metinlerini EZ LAUNCHER yap; teknik satırlara dokunma.
  text = text.split(/\r?\n/).map((line) => {
    if (!line.includes('PojavLauncher')) return line;
    if (/net\.kdt|https?:\/\/|PojavLauncherTeam|application_package|Provider|Authority|authority|\.json|\.jar|\.so|github/i.test(line)) return line;
    replaced += 1;
    return line.split('PojavLauncher').join('EZ LAUNCHER');
  }).join('\n');
  if (text !== before) {
    fs.writeFileSync(file, text, 'utf8');
    files += 1;
    labels += 1;
  }
}
console.log('patched files:', files, 'PojavLauncher->EZ LAUNCHER lines:', replaced);
