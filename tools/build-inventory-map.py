"""Ordnet jede Antwort und jede Zutat ihrem Minecraft-Item zu und stellt alle Icon-Listen auf assets/mc/inv/<item>.png um.
Aufruf: python tools/build-inventory-map.py <client.jar> <de_de.json>   danach: python tools/render-inventory-icons.py <client.jar>
Schreibt: assets/mc/icons.json, ingredient-icons.json, craft-items.json (nur die Bildpfade) und inv-list.json."""
import json, zipfile, collections, sys, os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
J = zipfile.ZipFile(sys.argv[1]); N = set(J.namelist()); rd = lambda p: json.load(open(p, encoding='utf8'))
de, enl = rd(sys.argv[2]), json.loads(J.read('assets/minecraft/lang/en_us.json'))
items = {n.split('/')[-1][:-5] for n in N if n.startswith('assets/minecraft/items/') and n.endswith('.json')}
def rev(L):
    r = collections.defaultdict(list)
    for k, v in L.items():
        p = k.split('.')
        if len(p) == 3 and p[1] == 'minecraft' and p[0] in ('item', 'block', 'entity'):
            key = p[2] + ('_spawn_egg' if p[0] == 'entity' else '')
            if key in items and key not in r[v.lower()]: r[v.lower()].append(key)
    return r
RE, RD = rev(enl), rev(de)
# Keine Items: Biome, Bauwerke, Personen, Befehle ... bekommen ein passendes, aber nicht verratendes Bild
T = '''oak_planks: 
grass_block: Ebene|Oberwelt|Überfälle und Außenposten|Sumpf oder Schleimchunks|Far Lands
oak_sapling: Wald|Zerzauster Wald
birch_sapling: Birkenwald
dark_oak_sapling: Dunkler Wald|Waldanwesen
cherry_sapling: Kirschberghain
pale_oak_sapling: Blasser Garten
jungle_sapling: Dschungel|Lichter Dschungel
bamboo: Bambusdschungel|Bambus-Dschungel
acacia_sapling: Savanne|Zerzauste Savanne
spruce_sapling: Taiga|Verschneite Taiga|Berghain
podzol: Kiefern-Urtaiga|Fichten-Urtaiga
mangrove_propagule: Mangrovensumpf
lily_pad: Sumpf|Sumpfhütte
red_mushroom_block: Pilzland
sand: Strand|Wüste
sandstone: Wüstenpyramide
snow_block: Verschneite Ebene|Verschneiter Strand|Verschneite Hänge|Iglu
packed_ice: Eiszapfentundra|Vereiste Gipfel|Vereister Fluss
ice: Vereister Ozean|Vereiste Tiefsee
water_bucket: Ozean|Ozeane|Fluss|Kalter Ozean|Warmer Ozean|Warme Ozeane|Lauwarmer Ozean|Lauwarme Tiefsee|Kalte Tiefsee|Tiefsee|Wasser
sunflower: Sonnenblumenebene
pink_tulip: Alm
stone: Steinige Gipfel|Steinige Küste|Zerklüftete Gipfel
gravel: Zerzauste Geröllhügel|Zerzauste Hügel
terracotta: Tafelberge|Bewaldete Tafelberge|Abgetragene Tafelberge
sculk: Tiefes Dunkel|Antiken Stadt
moss_block: Üppige Höhlen
dripstone_block: Tropfsteinhöhlen
warped_nylium: Wirrwald
crimson_nylium: Karmesinwald
netherrack: Nether|Nether-Ödland|Nether und Ende
soul_sand: Seelensandtal
basalt: Basaltdelta|Basaltdeltas
end_stone: Ende|Ende (Äußere Inseln)|Kleine Endinseln|End-Hochland
purpur_block: Endstadt|End-Schiff|Endschiff
prismarine_bricks: Ozean-Monument|Ozeanmonument
stone_bricks: Festung|Enderfestung
end_portal_frame: Endportal|Es gibt kein Endportal
obsidian: Netherportal
gilded_blackstone: Bastionsruine
nether_bricks: Netherfestung
mossy_cobblestone: Verlies
rail: Minen
amethyst_block: Amethyst-Geode
dark_oak_log: Plünderer-Außenposten
spawner: Silberfischchen-Spawner|Magmawürfel-Spawner|Despawn
piglin_brute_spawn_egg: Piglin-Barbaren
blaze_spawn_egg: Lohen und Witherskelette
sticky_piston: Klebrige Kolben
filled_map: Entdeckerkarte|Markierung der Himmelsrichtungen
note_block: Notenblöcke|Er spielt das Geräusch der Kreatur
ochre_froglight: Froschlicht
white_wool: Wollblock
redstone: Redstone
ancient_debris: Antikes Gestein
bucket: Es verdampft sofort
villager_spawn_egg: Bibliothekar|Bauer|Fischer|Schäfer|Pfeilmacher|Kartograf|Geistlicher|Panzermacher|Waffenschmied|Grobschmied|Metzger|Gerber|Maurer|Geselle|Bart
crafting_table: 5 Eisenbarren + 1 Truhe|6 Goldbarren + 1 Stock + 1 Redstone|6 Planken + 3 Bücher|6 Bambusstöcke + 1 Faden|2 Stöcke + 1 Steinplatte + 2 Planken|4 Obsidian + 2 Diamanten + 1 Buch|5 Eisenbarren|1 Lore + 1 Truhe|5 Leder|2 Holzplanken + 2 Fäden|3 Papier + 1 Leder|3 Kieselsteine + 1 Lohenrute|2x2|4 mal 5
book: 2011|1.8|1.9|1.14|1.16|1.17|1.20|1.0.0|1.7.10|Indev 0.31|Alpha v1.2.0|2,5 Milliarden|Cave Game|Pocket Edition|Halloween Update|Dezember 2010|MineCon 2012|Stockholm|Mojang Specifications|Microsoft|Infiniminer|0x10c|Commodore 128|8/3|7/8|Slenderman|Whispers in Akarra|Das Schloss im Himmel|Theobromin|Newton
player_head: Notch|Alex|Markus|Jeb|jeb_|Dinnerbone|Herobrine|ZipKrowd|Jean
music_disc_13: C418
music_disc_5: Schallplatte
snow_block: Schneeige Biome
stone: Unterirdisch
emerald: Neutral|Ja|Wahr
tnt: Nein|Mythos
name_tag: Toast|Jellie|Ghost|ein Baby|Skelett tötet Creeper|Schwer
turtle_scute: Meeresschuppe|Hornschild
phantom_membrane: Phantommembran
lightning_rod: Blitz
red_bed: Bett
iron_axe: Axt
iron_shovel: Schaufel
iron_hoe: Hacke
iron_pickaxe: Spitzhacke
enchanted_book: Eisläufer|Explosionsschutz|Effizienz|Reparatur|Durchschuss|Mehrfachschuss|Wasseraffinität|Durchbruch|Flamme|Glück des Meeres|Schlag|Feuerschutz|Bann|Unendlichkeit|Windstoß|Fluch der Bindung|Rückstoß|Köder|Behutsamkeit|Harpune|Federfall|Fluch des Verschwindens|Schwungkraft|Entladung|Schnellladen|Huschen|Treue
hay_block: Strohhut
ominous_bottle: Überfall
pillager_spawn_egg: Räuberhauptmann
potion: Unsichtbarkeitstrank
oak_leaves: Laub
zombified_piglin_spawn_egg: Pigmen
husk_spawn_egg: Dürre
iron_chain: Kette
evoker_spawn_egg: Illusionist
zombie_spawn_egg: Riese
ender_eye: Zuschauermodus
command_block: /gamemode|/tp|/seed|/give|/time|/weather|/difficulty|/setworldspawn|F3+G|F3+C
emerald: Positiv
spider_eye: Negativ
pufferfish: Kugelfisch
tropical_fish: Tropenfisch'''
HAND = {}
for l in T.split('\n'):
    k, v = l.split(': ', 1) if ': ' in l else (l[:-1], '')
    assert k in items, k
    for x in v.split('|'):
        if x: HAND[x] = k
Q = rd('questions.json'); toEn = rd('assets/mc/answers.en.json')['toEn']; C = rd('assets/mc/craft-items.json'); ic = rd('assets/mc/icons.json'); ing = rd('assets/mc/ingredient-icons.json')
OLD = {'chain': 'iron_chain', 'grass': 'short_grass', 'scute': 'turtle_scute'}
ck = {}
for c in C: ck[c['de'].lower()] = c['key']; ck.setdefault(c['en'].lower(), c['key'])
cats = collections.defaultdict(collections.Counter)
for q in Q:
    if q['type'] == 'number' or q.get('fmt') == 'tf': continue
    for x in (q.get('choices') or []) + [q['answer']]: cats[x][q['category']] += 1
for x in ic: cats[x]
new, offen, used = {}, [], set()
for x in cats:
    if x in HAND: new[x] = HAND[x]; continue
    c = [OLD.get(k, k) for s in (RE.get((toEn.get(x) or x).lower()), RD.get(x.lower()), [ck[x.lower()]] if x.lower() in ck else []) for k in s or []]; c = [k for k in c if k in items]
    if cats[x]['Mobs'] * 2 > sum(cats[x].values()): c.sort(key=lambda k: not k.endswith('_spawn_egg'))
    if c: new[x] = c[0]
    else: offen.append(x)
# Alle Namen der Vorschlagsliste (names.json, DE und EN), auch wenn sie in keiner Frage vorkommen
NEN = {'vines': 'vine', 'disc fragment': 'disc_fragment_5', 'smithing template': 'netherite_upgrade_smithing_template', 'dark oak': 'dark_oak_log'}
NC = rd('assets/mc/names.json')['categories']; toDe = {v.lower(): k for k, v in toEn.items()}; NAMEN = []
for cat, L in NC.items():
    for lg, R, L2 in (('de', RD, L.get('de', [])), ('en', RE, L.get('en', []))):
        for x in L2:
            if x in new or x in HAND: continue
            y = x.lower(); c = [OLD.get(k, k) for k in R.get(y, []) + ([ck[y]] if y in ck else [])] + [NEN.get(y, '')]
            if y.endswith(' boat with chest'): c.append(y.split(' boat')[0].replace(' ', '_') + '_chest_boat')
            if lg == 'en' and cat == 'Mobs': c.append(y.replace(' ', '_') + '_spawn_egg')
            c = [k for k in c if k in items]
            if cat == 'Mobs': c.sort(key=lambda k: not k.endswith('_spawn_egg'))
            if toDe.get(y) in new: new[x] = new[toDe[y]]
            elif c: new[x] = c[0]
            else: NAMEN.append(x)
print('Vorschlagsliste ohne Bild:', NAMEN)
used |= set(new.values()); miss = []
for x, k in new.items(): ic[x] = 'inv/%s.png' % k
for k, v in ing.items():
    i = OLD.get(k, k)
    if i in items: v['icon'] = 'inv/%s.png' % i; used.add(i)
    else: miss.append(k)
for c in C:
    i = OLD.get(c['key'], c['key'])
    if i in items: c['icon'] = 'inv/' + i; used.add(i)
    else: miss.append('katalog ' + c['key'])
def w(p, d): open(p, 'w', encoding='utf8', newline='\n').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')) + '\n')
w('assets/mc/icons.json', ic); w('assets/mc/ingredient-icons.json', ing); w('assets/mc/craft-items.json', C); w('assets/mc/inv-list.json', sorted(used))
print('Antworten', len(new), '| offen', offen, '| ohne Item', miss, '| Bilder', len(used))
