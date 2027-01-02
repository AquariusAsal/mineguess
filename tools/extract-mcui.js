// Kopiert die fuer die Minecraft-Oberflaeche (mg-mcui) benoetigten ORIGINAL-Dateien aus der lokal installierten Minecraft-Java-Version
// (Client-JAR nur lesend + Asset-Index) nach assets/mcui/. Schreibt nichts ausserhalb des Projekts.
// Nutzung: node tools/extract-mcui.js [pfad/zum/client.jar] [pfad/zum/assets/indexes/34.json]
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const APP = process.env.APPDATA || '';
const JAR = process.argv[2] || path.join(APP, 'ModrinthApp', 'meta', 'versions', '26.3-0.20.1', '26.3-0.20.1.jar');
const IDX = process.argv[3] || path.join(APP, 'ModrinthApp', 'meta', 'assets', 'indexes', '34.json');
const OBJ = path.join(path.dirname(path.dirname(IDX)), 'objects');
const OUT = path.join(__dirname, '..', 'assets', 'mcui');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mcui-'));
const P = 'assets/minecraft/';
const patterns = ['textures/gui/sprites/widget/*', 'textures/gui/sprites/server_list/*', 'textures/gui/sprites/icon/*', 'textures/gui/sprites/world_list/*', 'textures/gui/sprites/tooltip/*', 'textures/gui/sprites/transferable_list/*', 'textures/gui/sprites/social_interactions/*',
  'textures/gui/sprites/pause_menu/*', 'textures/gui/sprites/realm_status/*', 'textures/gui/sprites/notification/*', 'textures/gui/sprites/popup/*',
  'textures/gui/title/*', 'textures/gui/header_separator.png', 'textures/gui/footer_separator.png', 'textures/gui/menu_list_background.png', 'textures/gui/inworld_menu_list_background.png', 'textures/gui/menu_background.png', 'textures/gui/inworld_menu_background.png', 'textures/gui/inworld_header_separator.png', 'textures/gui/inworld_footer_separator.png', 'textures/gui/tab_header_background.png',
  'textures/gui/sprites/toast/*', 'textures/gui/sprites/boss_bar/*', 'textures/gui/sprites/hud/hotbar*', 'textures/gui/sprites/hud/experience_bar*', 'textures/gui/sprites/container/slot.png', 'textures/gui/container/crafting_table.png',
  'textures/font/nonlatin_european.png', 'textures/font/ascii.png', 'textures/font/accented.png', 'font/default.json', 'font/include/*', 'lang/en_us.json'].map((s) => P + s);
cp.execFileSync('unzip', ['-o', '-q', JAR, ...patterns, '-d', tmp], { stdio: 'inherit' });
function copyDir(from, to) { if (!fs.existsSync(from)) return; fs.mkdirSync(to, { recursive: true }); for (const e of fs.readdirSync(from, { withFileTypes: true })) { const a = path.join(from, e.name), b = path.join(to, e.name); if (e.isDirectory()) copyDir(a, b); else fs.copyFileSync(a, b); } }
copyDir(path.join(tmp, P), path.join(OUT, 'minecraft'));
// Asset-Index: Logo, Panorama, Klickton
const idx = JSON.parse(fs.readFileSync(IDX, 'utf8')).objects;
const want = Object.keys(idx).filter((k) => /^minecraft\/(textures\/gui\/title\/|sounds\/random\/click\.ogg|sounds\/ui\/toast\/(in|out)\.ogg|sounds\/random\/orb\.ogg|sounds\/random\/levelup\.ogg|texts\/splashes\.txt)/.test(k));
for (const k of want) { const h = idx[k].hash, src = path.join(OBJ, h.slice(0, 2), h), dst = path.join(OUT, k); if (!fs.existsSync(src)) { console.log('FEHLT', k); continue; } fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(src, dst); }
fs.rmSync(tmp, { recursive: true, force: true });
console.log('fertig:', OUT);
