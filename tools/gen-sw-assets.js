/**
 * Erzeugt die Asset-Listen in sw.js aus dem tatsächlichen Dateibestand und erhöht die Cache-Version.
 * Aufruf (im Projektordner): node tools/gen-sw-assets.js
 * Nur Steve/Alex-Skin werden vorgecacht (nur diese nutzt die UI standardmäßig); die übrigen
 * Standard-Skins werden bei Bedarf geladen und dann durch die Laufzeit-Strategie gecacht.
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const swPath = path.join(root, 'sw.js');

function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push('/' + path.relative(root, p).split(path.sep).join('/'));
  }
  return out;
}

let onDemandList = [];
try { onDemandList = JSON.parse(fs.readFileSync(path.join(root, 'assets', 'mc', 'ondemand.json'), 'utf8')); } catch (e) {}
const onDemand = new Set(onDemandList);
const KEEP_SKINS = new Set(['/assets/mc/entity/player/wide/steve.png', '/assets/mc/entity/player/slim/alex.png']);
const mcui = fs.existsSync(path.join(root, 'assets', 'mcui')) ? walk(path.join(root, 'assets', 'mcui'), []).filter(f => /\.(png|json|ogg)$/i.test(f) && !/\/(sprites\/(pause_menu|realm_status|notification|popup|social_interactions|transferable_list)|title\/(mojangstudios|realms|minceraft)|background\/panorama_overlay)/.test(f) && !/\/lang\//.test(f)).sort() : [];
const mc = walk(path.join(root, 'assets', 'mc'), [])
  .filter(f => !f.startsWith('/assets/mc/entity/player/') || KEEP_SKINS.has(f))
  .filter(f => /\.(png|svg|webp|jpg)$/i.test(f) && !f.startsWith('/assets/mc/inv/'))   // Inventar-Bilder nur bei Bedarf
  .filter(f => !onDemand.has(f.replace('/assets/mc/', '')))   // per tools/fetch-icons.js geladene Icons nur on demand
  .sort();
mc.push(...mcui);

const rootCandidates = [
  '/', '/index.html', '/game.html', '/multiplayer.html', '/impressum.html', '/datenschutz.html',
  '/mg.css', '/mg-mcui.css', '/mg-mcgame.css', '/mg-mcgame.js', '/mg-mcpage.js', '/404.html', '/mg-mcui.js', '/mg-title.js', '/mg-meadow.js', '/mg-world.js', '/mg-find.js', '/mg-stage.js', '/mg-meadow-life.js', '/assets/meadow/day.webp', '/assets/meadow/night.webp', '/assets/meadow/day-tall.webp', '/assets/meadow/night-tall.webp', '/sounds/mob-bee.mp3', '/sounds/mob-chicken.mp3', '/sounds/mob-dog.mp3', '/sounds/mob-villager.mp3', '/sounds/mob-villager-yes.mp3', '/sounds/mob-leaves.mp3', '/sounds/thunder.mp3', '/sounds/mob-rabbit.mp3', '/mg-mcopt.js', '/mg-mcscreens.js', '/mg-mcsettings.js', '/mg-menu-neu.css', '/mg-consent.js', '/mg-presence.js', '/mg-share.js', '/mg-after.js', '/sounds/button_click.mp3', '/sounds/language_change.mp3', '/sounds/craftung_place.mp3', '/sounds/New%20countdown...3times.mp3', '/emotes.json', '/mg-audio.js', '/mg-spotify.js', '/spotify-config.js', '/mg-skin.js', '/mg-icons.js', '/mg-scene.js', '/mg-png.js', '/answer-check.js', '/ranked.js', '/mg-badges.js', '/mg-adv.js', '/game-main.js', '/mg-numline.js', '/mg-riddle.js', '/mg-rules.js', '/game-late.js', '/mg-panorama.js', '/mg-craft.js', '/craft-check.js', '/pairs.js', '/pairs.json', '/modes.js', '/challenge.js', '/challenge-pool.json', '/mg-craft-build.js', '/mg-hl.js', '/mg-hand.js', '/mg-profile.js', '/mg-video.js', '/mg-lang.js', '/mg-emote.js', '/mg-fpv.js', '/fpv-rules.js', '/emotes.json', '/mg-qen.js', '/mg-ac.js', '/mg-settings.js', '/mg-tutorial.js', '/mg-report.js', '/mg-rounds.js', '/mg-social.js', '/mg-social2.js', '/mg-i18n.js', '/mg-iso.js', '/mg-device.js', '/news.html', '/mg-latest.js', '/mg-qr.js', '/mg-roomtools.js', '/mg-learn.js', '/mg-speak.js', '/mg-telemetry.js', '/mg-legal.js', '/barrierefreiheit.html', '/assets/mc/block-list.json', '/assets/mc/craft-items.json', '/i18n-en.json', '/i18n-tr.json', '/mg-mp2.js', '/fonts/AtkinsonHyperlegible-Regular.ttf', '/fonts/AtkinsonHyperlegible-Bold.ttf', '/mg-ranklist.js', '/assets/ui/buch.png', '/sounds/bell.mp3', '/sounds/orb.mp3', '/sounds/totem.mp3', '/sounds/rare-achievement.mp3', '/sounds/anvil-drop.mp3', '/questions.json',
  '/multiplayer-config.js', '/manifest.webmanifest', '/assets/brand/og-image.png', '/facts.json', '/assets/brand/icon-192.png', '/assets/brand/icon-512.png', '/assets/brand/icon-maskable-512.png', '/assets/brand/apple-touch-icon.png', '/assets/brand/brand-64.png', '/assets/brand/brand-128.png', '/assets/brand/brand-192.png', '/assets/brand/brand-512.png', '/assets/brand/banner-600.png', '/assets/brand/banner-dark-44.png', '/assets/brand/banner-dark-60.png', '/assets/brand/banner-dark-88.png', '/assets/brand/banner-dark-120.png', '/assets/brand/banner-light-44.png', '/assets/brand/banner-light-60.png', '/assets/brand/banner-light-88.png', '/assets/brand/banner-light-120.png', '/assets/brand/favicon-16.png', '/assets/brand/favicon-32.png', '/assets/brand/favicon-48.png', '/assets/brand/favicon-96.png',
];
const rootFiles = rootCandidates.filter(f => f === '/' || fs.existsSync(path.join(root, decodeURIComponent(f))));
// Video: nur Liste und Poster vorcachen (die mp4-Dateien nie)
const videoDir = path.join(root, 'assets', 'video');
const videoMeta = [];
if (fs.existsSync(path.join(videoDir, 'clips.json'))) videoMeta.push('/assets/video/clips.json');
if (fs.existsSync(path.join(videoDir, 'poster'))) fs.readdirSync(path.join(videoDir, 'poster')).filter(f => /\.webp$/i.test(f)).sort().forEach(f => videoMeta.push('/assets/video/poster/' + f));
const fonts = fs.existsSync(path.join(root, 'fonts'))
  ? fs.readdirSync(path.join(root, 'fonts')).filter(f => /\.(woff2?|ttf)$/i.test(f)).map(f => '/fonts/' + f).sort()
  : [];

// Beim ersten Besuch nur den Kern laden (Seiten, Skripte, Styles, Schrift, kleine Symbole). Daten, Toene, Texturen und grosse
// Bilder holt der Service Worker spaeter im Hintergrund (Nachricht "warm"); die Sprachdateien nur fuer die gewaehlte Sprache.
const CORE = /\.(html|js|css|webmanifest)$|\.woff2$|\/assets\/brand\/(favicon-\d+|apple-touch-icon|brand-64|brand-128|icon-192|banner-(dark|light)-\d+)\.png$|^\/$/;
const LANG_FILE = /^\/(i18n-(en|tr)|facts\.(en|tr))\.json$/;
const all = [...rootFiles, ...fonts, ...videoMeta].filter((f, i, a) => a.indexOf(f) === i && !LANG_FILE.test(f));
const core = all.filter(f => CORE.test(f) && !videoMeta.includes(f));
const later = all.filter(f => !core.includes(f));

let sw = fs.readFileSync(swPath, 'utf8');

// Cache-Version erhöhen
sw = sw.replace(/const CACHE = 'mineguess-v(\d+)';/, (m, n) => `const CACHE = 'mineguess-v${Number(n) + 1}';`);

// Feste Liste (zwischen Markern)
const assetsBlock = `// ASSETS_START (generiert von tools/gen-sw-assets.js)\nconst ASSETS = ${JSON.stringify(core, null, 2)};\n// ASSETS_END`;
if (/\/\/ ASSETS_START[\s\S]*?\/\/ ASSETS_END/.test(sw)) {
  sw = sw.replace(/\/\/ ASSETS_START[\s\S]*?\/\/ ASSETS_END/, assetsBlock);
} else {
  sw = sw.replace(/const ASSETS = \[[\s\S]*?\];/, assetsBlock);
}

const laterBlock = `// ASSETS_LATER_START (generiert)\nconst ASSETS_LATER = ${JSON.stringify(later)};\n// ASSETS_LATER_END`;
sw = sw.replace(/\/\/ ASSETS_LATER_START[\s\S]*?\/\/ ASSETS_LATER_END/, () => laterBlock);

const mcBlock = `// ASSETS_MC_START (generiert aus assets/mc/ von tools/gen-sw-assets.js)\nconst ASSETS_MC = ${JSON.stringify(mc)};\n// ASSETS_MC_END`;
sw = sw.replace(/\/\/ ASSETS_MC_START[\s\S]*?\/\/ ASSETS_MC_END/, mcBlock);

fs.writeFileSync(swPath, sw);
const v = sw.match(/mineguess-v(\d+)/)[1];
console.log(`sw.js: Cache v${v}, ${core.length} Kerndateien, ${later.length} spaetere Dateien, ${mc.length} Texturen`);
