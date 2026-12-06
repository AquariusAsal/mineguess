'use strict';
/**
 * Tuerkische Fassung erzeugen (Runde 49): questions.tr.json + assets/mc/answers.tr.json.
 * - Vorlagen-Fragen (Generatoren): automatisch aus der deutschen Frage + funFact, Namen ueber tools/tr-dict.js (Glossar + tools/tr-extra.json).
 * - Handuebersetzte Fragen: tools/tr-manual/*.json ({ "<id>": { question, answer?, acceptedAnswers?, choices?, funFact?, unit? } }), haben Vorrang.
 * - Alles andere bleibt null (noch nicht uebersetzt). Aufruf: node tools/gen-tr.js [--report]
 */
const fs = require('fs'), path = require('path');
const D = require('./tr-dict.js');
const root = path.join(__dirname, '..');
const { qs, en } = D;
const N = (n) => { const t = D.tr(n); if (t === null) throw new Error('Name ohne TR: ' + n); return t; };
const UNIT = { 'Bloecke': 'blok', 'Items': 'eşya', 'Stacks': 'stack', 'Slots': 'yuva', 'Y-Level': 'Y seviyesi', 'XP': 'XP', 'HPs': 'can puanı', 'Varianten': 'çeşit', 'Berufe': 'meslek', 'Schaden': 'hasar', 'Herzen': 'kalp', 'Signalstärke': 'sinyal gücü', 'Effekte': 'etki', 'Wellen': 'dalga', 'Tag': 'gün', 'Stufe': 'seviye', 'Mal': 'kez', 'Punkte': 'puan', 'Meter': 'metre', 'Lamas': 'lama', 'Schichten': 'katman', 'Typen': 'tür', 'Stärke': 'güç', 'Y': 'Y seviyesi', 'Y-Ebene': 'Y seviyesi', 'Blöcke': 'blok', 'Stück': 'adet', 'Haltbarkeit': 'dayanıklılık', 'Nahrungspunkte': 'açlık puanı', 'Hungerpunkte': 'açlık puanı', 'Lebenspunkte': 'can puanı', 'HP': 'can puanı', 'Verwendungen': 'kullanım', 'Felder': 'yuva', 'Plätze': 'yuva', 'Level': 'seviye', 'Lichtlevel': 'ışık seviyesi', 'Lichtstärke': 'ışık seviyesi', 'Stufen': 'seviye', 'Minuten': 'dakika', 'Sekunden': 'saniye', 'Ticks': 'tick', 'Verzauberungen': 'büyü', 'Tage': 'gün', '%': '%', 'Prozent': 'yüzde', 'Biome': 'biyom', 'Dimensionen': 'boyut', 'Rahmen': 'çerçeve', 'Redstone-Ticks': 'redstone tick', 'Spielticks': 'oyun tick\'i' };
const TOOL = { 'Axt': 'Balta', 'Spitzhacke': 'Kazma', 'Schaufel': 'Kürek', 'Hacke': 'Çapa', 'Schere': 'Makas', 'Schwert': 'Kılıç', 'Holzspitzhacke': 'Tahta Kazma', 'Steinspitzhacke': 'Taş Kazma', 'Eisenspitzhacke': 'Demir Kazma', 'Diamantspitzhacke': 'Elmas Kazma', 'Goldspitzhacke': 'Altın Kazma', 'Netheritspitzhacke': 'Netherit Kazma', 'Ja': 'Evet', 'Nein': 'Hayır', 'Positiv': 'Olumlu', 'Negativ': 'Olumsuz', 'Oberwelt': 'Dünya', 'Nether': 'Nether', 'Ende': 'End', 'Wahr': 'Doğru', 'Mythos': 'Efsane' };
let CTX = '';
const EFFECT_NAME = { 'Glück': 'Şans', 'Stärke': 'Kuvvet' };       // Statuseffekt Luck (nicht die Verzauberung Fortune = Servet)
const name = (n) => (CTX === 'd2_effect_type' && EFFECT_NAME[n] ? EFFECT_NAME[n] : TOOL[n] !== undefined ? TOOL[n] : N(n));
const num = (s) => s;                                   // Zahlen unveraendert (Dezimalkomma wie im Deutschen)
const NM = '([^“]+)';

// Regel: [regexFrage, vorlageFrage, regexFakt, vorlageFakt]; Gruppen n1.. = Namen (uebersetzt), v1.. = Werte (kopiert)
const R = (qre, qt, fre, ft, opt) => Object.assign({ qre: new RegExp('^' + qre + '$'), qt, fre: fre ? new RegExp('^' + fre + '$') : null, ft }, opt || {});
const HAERTE = (g) => g;
const RULES = {
  block_haerte: [R('Wie hoch ist die Härte des Blocks „(?<n1>' + NM + ')“\\?', '„{n1}“ adlı bloğun sertliği kaçtır?', '„(?<m1>' + NM + ')“ hat die Härte (?<v1>[\\d,]+)\\. Zum Vergleich: Stein hat (?<v2>[\\d,]+), Obsidian (?<v3>[\\d,]+)\\.', '„{n1}“ adlı bloğun sertliği {v1}. Karşılaştırma için: Taş {v2}, Obsidyen {v3}.')],
  block_resistance: [R('Wie hoch ist (?:der Explosionswiderstand|die Explosionsresistenz) des Blocks „(?<n1>' + NM + ')“\\?', '„{n1}“ adlı bloğun patlama direnci kaçtır?', '„(?<m1>' + NM + ')“ hat (?:den Explosionswiderstand|die Explosionsresistenz) (?<v1>[\\d,]+)\\. Zum Vergleich: Stein (?:hat )?(?<v2>[\\d,]+), Obsidian (?<v3>[\\d,]+)\\.', '„{n1}“ adlı bloğun patlama direnci {v1}. Karşılaştırma için: Taş {v2}, Obsidyen {v3}.')],
  block_light: [
    R('Welches Lichtlevel strahlt der Block „(?<n1>' + NM + ')“ aus\\?', '„{n1}“ adlı blok kaç ışık seviyesi yayar?', '„(?<m1>' + NM + ')“ leuchtet mit Lichtlevel (?<v1>\\d+) von maximal 15\\.', '„{n1}“ adlı blok {v1} ışık seviyesiyle parlar (en fazla 15).'),
    R('Welche Lichtstärke \\(0 bis 15\\) strahlt der Block „(?<n1>' + NM + ')“ aus\\?', '„{n1}“ adlı blok kaç ışık seviyesi (0 ile 15 arası) yayar?', '„(?<m1>' + NM + ')“ leuchtet mit Lichtstärke (?<v1>\\d+)\\.', '„{n1}“ adlı blok {v1} ışık seviyesiyle parlar.')],
  item_stack: [
    R('Wie groß ist die maximale Stapelgröße von „(?<n1>' + NM + ')“\\?', '„{n1}“ için en yüksek stack boyutu kaçtır?', '„(?<m1>' + NM + ')“ stapelt sich nur bis (?<v1>\\d+), nicht bis 64\\.', '„{n1}“ yalnızca {v1} adede kadar stacklenir, 64\'e kadar değil.'),
    R('Wie viele „(?<n1>' + NM + ')“ passen höchstens in einen Stapel \\(ein Inventarfeld\\)\\?', 'Bir stack\'e (tek envanter yuvasına) en fazla kaç adet „{n1}“ sığar?', '„(?<m1>' + NM + ')“ stapelt sich bis (?<v1>\\d+)\\.', '„{n1}“ {v1} adede kadar stacklenir.')],
  item_durability: [
    R('Wie hoch ist die Haltbarkeit von „(?<n1>' + NM + ')“\\?', '„{n1}“ için dayanıklılık kaçtır?', '„(?<m1>' + NM + ')“ hält (?<v1>\\d+) Nutzungen aus\\.', '„{n1}“ {v1} kullanıma dayanır.'),
    R('Wie viele Nutzungen hält „(?<n1>' + NM + ')“ aus \\(Haltbarkeit\\)\\?', '„{n1}“ kaç kullanıma dayanır (dayanıklılık)?', '„(?<m1>' + NM + ')“ hat eine Haltbarkeit von (?<v1>\\d+)\\.', '„{n1}“ için dayanıklılık {v1}.')],
  food_points: [
    R('Wie viele Nahrungspunkte stellt „(?<n1>' + NM + ')“ wieder her\\?', '„{n1}“ kaç açlık puanı yeniler?', '„(?<m1>' + NM + ')“ füllt (?<v1>\\d+) Nahrungspunkte auf, das ist (?<v2>[\\d,]+) Keulen? in der Hungerleiste\\.', '„{n1}“ {v1} açlık puanı doldurur; bu, açlık çubuğunda {v2} but demektir.'),
    R('Wie viele Hungerpunkte \\(halbe Keulen\\) füllt „(?<n1>' + NM + ')“ auf\\?', '„{n1}“ kaç açlık puanı (yarım but) doldurur?', '„(?<m1>' + NM + ')“ füllt (?<v1>\\d+) Hungerpunkte auf \\((?<v2>[\\d,]+) Keulen?\\)\\.', '„{n1}“ {v1} açlık puanı doldurur ({v2} but).')],
  item_repair: [R('Mit welchem Material repariert man „(?<n1>' + NM + ')“ im Amboss\\?', '„{n1}“ örste hangi malzemeyle onarılır?', '„(?<m1>' + NM + ')“ lässt sich im Amboss mit (?<n2>.+) reparieren\\.', '„{n1}“ örste {n2} ile onarılabilir.')],
  block_tool: [R('Mit welchem Werkzeug baut man den Block „(?<n1>' + NM + ')“ am schnellsten ab\\?', '„{n1}“ adlı blok hangi aletle en hızlı kırılır?', '„(?<m1>' + NM + ')“ wird mit (?:der|dem|den) (?<n2>.+) am schnellsten abgebaut\\.', '„{n1}“ en hızlı {n2} ile kırılır.')],
  block_drop: [R('Welches Item erhält man normalerweise, wenn man „(?<n1>' + NM + ')“ ohne Verzauberung abbaut\\?', '„{n1}“ büyüsüz kırıldığında normalde hangi eşyayı elde edersin?', '„(?<m1>' + NM + ')“ lässt beim Abbau (?<n2>.+) fallen, mit der richtigen Werkzeugstufe\\.', '„{n1}“, doğru alet seviyesiyle kırıldığında {n2} bırakır.')],
  mob_height: [R('Wie viele Blöcke hoch ist der Mob „(?<n1>' + NM + ')“\\?', '„{n1}“ adlı yaratık kaç blok yüksekliğindedir?', '„(?<m1>' + NM + ')“ ist (?<v1>[\\d,]+) Blöcke hoch\\. Der Spieler misst (?<v2>[\\d,]+) Blöcke\\.', '„{n1}“ {v1} blok yüksekliğindedir. Oyuncu {v2} blok yüksekliğindedir.')],
  mob_width: [R('Wie viele Blöcke breit ist der Mob „(?<n1>' + NM + ')“\\?', '„{n1}“ adlı yaratık kaç blok genişliğindedir?', '„(?<m1>' + NM + ')“ ist (?<v1>[\\d,]+) Blöcke breit\\. Der Spieler misst (?<v2>[\\d,]+) Blöcke\\.', '„{n1}“ {v1} blok genişliğindedir. Oyuncu {v2} blok genişliğindedir.')],
  mob_by_size: [R('Welcher Mob ist (?<v1>[\\d,]+) Blöcke breit und (?<v2>[\\d,]+) Blöcke hoch\\?', 'Hangi yaratık {v1} blok genişliğinde ve {v2} blok yüksekliğindedir?', '„(?<n1>' + NM + ')“ misst (?<v3>[\\d,]+) x (?<v4>[\\d,]+) Blöcke\\.', '„{n1}“ {v3} x {v4} blok ölçülerindedir.')],
  cmp_hardness: [R('Welcher Block ist härter: „(?<n1>' + NM + ')“ oder „(?<n2>' + NM + ')“\\?', 'Hangi blok daha serttir: „{n1}“ ya da „{n2}“?', '„(?<m1>' + NM + ')“ \\(Härte (?<v1>[\\d,]+)\\) ist härter als „(?<m2>' + NM + ')“ \\(Härte (?<v2>[\\d,]+)\\)\\.', '„{n1}“ (sertlik {v1}), „{n2}“ adlı bloktan (sertlik {v2}) daha serttir.')],
  cmp_resistance: [R('Welcher Block (?:hält Explosionen besser stand|widersteht Explosionen besser): „(?<n1>' + NM + ')“ oder „(?<n2>' + NM + ')“\\?', 'Hangi blok patlamalara daha iyi dayanır: „{n1}“ ya da „{n2}“?', '„(?<m1>' + NM + ')“ hat (?:den Explosionswiderstand|die Explosionsresistenz) (?<v1>[\\d,]+), „(?<m2>' + NM + ')“ nur (?<v2>[\\d,]+)\\.', '„{n1}“ için patlama direnci {v1}, „{n2}“ için yalnızca {v2}.')],
  cmp_height: [R('Welcher Mob ist höher: „(?<n1>' + NM + ')“ oder „(?<n2>' + NM + ')“\\?', 'Hangi yaratık daha uzundur: „{n1}“ ya da „{n2}“?', '„(?<m1>' + NM + ')“ ist (?<v1>[\\d,]+) Blöcke hoch, „(?<m2>' + NM + ')“ nur (?<v2>[\\d,]+)\\.', '„{n1}“ {v1} blok yüksekliğinde, „{n2}“ ise yalnızca {v2} blok.')],
  cmp_width: [R('Welcher Mob ist breiter: „(?<n1>' + NM + ')“ oder „(?<n2>' + NM + ')“\\?', 'Hangi yaratık daha geniştir: „{n1}“ ya da „{n2}“?', '„(?<m1>' + NM + ')“ ist (?<v1>[\\d,]+) Blöcke breit, „(?<m2>' + NM + ')“ nur (?<v2>[\\d,]+)\\.', '„{n1}“ {v1} blok genişliğinde, „{n2}“ ise yalnızca {v2} blok.')],
  cmp_durability: [R('Was hält länger: „(?<n1>' + NM + ')“ oder „(?<n2>' + NM + ')“\\?', 'Hangisi daha uzun dayanır: „{n1}“ ya da „{n2}“?', '„(?<m1>' + NM + ')“ hält (?<v1>\\d+) Nutzungen aus, „(?<m2>' + NM + ')“ nur (?<v2>\\d+)\\.', '„{n1}“ {v1} kullanıma dayanır, „{n2}“ ise yalnızca {v2}.'),
    R('Was hält länger: „(?<n1>' + NM + ')“ oder „(?<n2>' + NM + ')“\\?', 'Hangisi daha uzun dayanır: „{n1}“ ya da „{n2}“?', '„(?<m1>' + NM + ')“ hat Haltbarkeit (?<v1>\\d+), „(?<m2>' + NM + ')“ nur (?<v2>\\d+)\\.', '„{n1}“ için dayanıklılık {v1}, „{n2}“ için yalnızca {v2}.')],
  cmp_food: [R('Was stellt mehr (?:Nahrungspunkte|Hungerpunkte) wieder her: „(?<n1>' + NM + ')“ oder „(?<n2>' + NM + ')“\\?', 'Hangisi daha fazla açlık puanı yeniler: „{n1}“ ya da „{n2}“?', '„(?<m1>' + NM + ')“ füllt (?<v1>\\d+) (?:Nahrungspunkte|Hungerpunkte) auf, „(?<m2>' + NM + ')“ nur (?<v2>\\d+)\\.', '„{n1}“ {v1} açlık puanı doldurur, „{n2}“ ise yalnızca {v2}.')],
  cmp_light: [R('Welcher Block leuchtet heller: „(?<n1>' + NM + ')“ oder „(?<n2>' + NM + ')“\\?', 'Hangi blok daha parlak ışık verir: „{n1}“ ya da „{n2}“?', '„(?<m1>' + NM + ')“ leuchtet mit Lichtlevel (?<v1>\\d+), „(?<m2>' + NM + ')“ nur mit (?<v2>\\d+)\\.', '„{n1}“ için ışık seviyesi {v1}, „{n2}“ için yalnızca {v2}.'),
    R('Welcher Block leuchtet heller: „(?<n1>' + NM + ')“ oder „(?<n2>' + NM + ')“\\?', 'Hangi blok daha parlak ışık verir: „{n1}“ ya da „{n2}“?', '„(?<m1>' + NM + ')“ \\(Lichtstärke (?<v1>\\d+)\\) leuchtet heller als „(?<m2>' + NM + ')“ \\(Lichtstärke (?<v2>\\d+)\\)\\.', '„{n1}“ (ışık seviyesi {v1}), „{n2}“ adlı bloktan (ışık seviyesi {v2}) daha parlak ışık verir.')],
  cmp_enchant: [R('Welche Verzauberung hat die höhere Maximalstufe: „(?<n1>' + NM + ')“ oder „(?<n2>' + NM + ')“\\?', 'Hangi büyünün en yüksek seviyesi daha fazladır: „{n1}“ ya da „{n2}“?', '„(?<m1>' + NM + ')“ geht bis Stufe (?<v1>\\d+), „(?<m2>' + NM + ')“ nur bis Stufe (?<v2>\\d+)\\.', '„{n1}“ en fazla {v1}. seviyeye, „{n2}“ ise yalnızca {v2}. seviyeye kadar gider.')],
  cmp_biome_temp: [
    R('Welches Biom (?:hat die höhere Basistemperatur|ist wärmer \\(höhere Temperatur\\)): „(?<n1>' + NM + ')“ oder „(?<n2>' + NM + ')“\\?', 'Hangi biyomun sıcaklığı daha yüksektir: „{n1}“ ya da „{n2}“?', '„(?<m1>' + NM + ')“ hat die (?:Basistemperatur|Temperatur) (?<v1>[\\d,.-]+), „(?<m2>' + NM + ')“ nur (?<v2>[\\d,.-]+)\\.', '„{n1}“ için sıcaklık {v1}, „{n2}“ için yalnızca {v2}.')],
  block_by_hardness: [R('Welcher Block hat die Härte (?<v1>[\\d,]+)\\?', 'Sertliği {v1} olan blok hangisidir?', '„(?<n1>' + NM + ')“ ist der einzige Block mit Härte (?<v2>[\\d,]+)\\.', '„{n1}“, sertliği {v2} olan tek bloktur.')],
  block_by_resistance: [R('Welcher Block hat den Explosionswiderstand (?<v1>[\\d,]+)\\?', 'Patlama direnci {v1} olan blok hangisidir?', '„(?<n1>' + NM + ')“ ist der einzige Block mit Explosionswiderstand (?<v2>[\\d,]+)\\.', '„{n1}“, patlama direnci {v2} olan tek bloktur.')],
  enchant_max: [R('Bis zu welcher Stufe lässt sich „(?<n1>' + NM + ')“ (?:normal )?verzaubern\\?', '„{n1}“ büyüsü en fazla hangi seviyeye kadar uygulanabilir?', '„(?<m1>' + NM + ')“ geht im Normalfall bis Stufe (?<v1>\\d+)\\.', '„{n1}“ normalde {v1}. seviyeye kadar çıkar.')],
  biome_dimension: [R('(?:Zu welcher Dimension gehört das Biom|In welcher Dimension liegt das Biom) „(?<n1>' + NM + ')“\\?', '„{n1}“ biyomu hangi boyuta aittir?', 'Das Biom „(?<m1>' + NM + ')“ gehört zur Dimension (?<n2>.+)\\.', '„{n1}“ biyomu {n2} boyutuna aittir.')],
  craft_result: [R('Wie viele „(?<n1>' + NM + ')“ (?:liefert ein einzelnes Standardrezept|entstehen bei einem einzigen Crafting-Rezept)\\?', 'Tek bir standart tarif kaç adet „{n1}“ verir?', '(?:Ein Rezept für „(?<m1>' + NM + ')“ liefert (?<v1>\\d+) Stück|Ein Rezept liefert (?<v2>\\d+) Stück „(?<m2>' + NM + ')“)\\.', '{v1}{v2} adet „{n1}“ bir tarifle elde edilir.')],
  craft_slots: [R('Wie viele Felder des Handwerksrasters belegt das Standardrezept für „(?<n1>' + NM + ')“\\?', '„{n1}“ için standart tarif üretim ızgarasında kaç yuva kaplar?', 'Das Rezept für „(?<m1>' + NM + ')“ belegt (?<v1>\\d+) Felder\\.', '„{n1}“ tarifi {v1} yuva kaplar.')],
  craft_compress: [R('Was stellt man im Handwerksraster aus (?<v1>\\d+) Stück „(?<n1>' + NM + ')“ her\\?', 'Üretim ızgarasında {v1} adet „{n1}“ ile ne yapılır?', 'Aus (?<v2>\\d+) mal (?<n3>[^„]+?) entsteht „(?<n2>' + NM + ')“\\.', '{v2} adet {n3} ile „{n2}“ yapılır.')],
  craft_ingredient: [R('Aus welcher einzigen Zutat stellt man „(?<n1>' + NM + ')“ im Handwerksraster her\\?', '„{n1}“ üretim ızgarasında hangi tek malzemeyle yapılır?', 'Für „(?<m1>' + NM + ')“ braucht man (?<v1>\\d+) mal (?<n2>.+)\\.', '„{n1}“ için {v1} adet {n2} gerekir.')],
  w2_mob_health: [R('Wie viele Lebenspunkte \\(ein Herz = 2 Lebenspunkte\\) hat der Mob „(?<n1>' + NM + ')“\\?', '„{n1}“ adlı yaratığın kaç can puanı vardır (1 kalp = 2 can puanı)?', '„(?<m1>' + NM + ')“ hat (?<v1>[\\d,]+) Lebenspunkte, das sind (?<v2>[\\d,]+) Herzen\\. Der Spieler hat (?<v3>\\d+) Lebenspunkte \\((?<v4>\\d+) Herzen\\)\\.', '„{n1}“ {v1} can puanına sahiptir; bu {v2} kalp eder. Oyuncunun {v3} can puanı ({v4} kalp) vardır.')],
  w2_job_block: [R('Welcher Block ist der Arbeitsplatz eines Dorfbewohners mit dem Beruf „(?<n1>' + NM + ')“\\?', '„{n1}“ mesleğindeki bir köylünün iş istasyonu hangi bloktur?', 'Der Beruf „(?<m1>' + NM + ')“ gehört zum Block „(?<n2>' + NM + ')“\\.', '„{n1}“ mesleği „{n2}“ bloğuna aittir.')],
  w2_block_job: [R('Welchen Beruf bekommt ein Dorfbewohner, wenn er den Block „(?<n1>' + NM + ')“ als Arbeitsplatz nutzt\\?', 'Bir köylü „{n1}“ bloğunu iş istasyonu olarak kullanırsa hangi mesleği alır?', 'Am Block „(?<m1>' + NM + ')“ arbeitet der Beruf „(?<n2>' + NM + ')“\\.', '„{n1}“ bloğunda „{n2}“ mesleği çalışır.')],
  w2_brew: [R('Welche Zutat braucht man, um aus einem Seltsamen Trank „(?<n1>' + NM + ')“ zu brauen\\?', 'Acayip İksir\'den „{n1}“ yapmak için hangi malzeme gerekir?', '„(?<m1>' + NM + ')“ entsteht aus dem Seltsamen Trank und (?<n2>.+)\\.', '„{n1}“, Acayip İksir ve {n2} ile yapılır.')],
  w2_mob_drop: [R('Welches Item lässt der Mob „(?<n1>' + NM + ')“ als typischen Drop fallen oder liefert er\\?', '„{n1}“ adlı yaratık tipik olarak hangi eşyayı bırakır veya verir?', '„(?<m1>' + NM + ')“ lässt „(?<n2>' + NM + ')“ fallen\\.', '„{n1}“, „{n2}“ bırakır.')],
  w2_drop_mob: [R('Welcher Mob lässt „(?<n1>' + NM + ')“ fallen\\?', 'Hangi yaratık „{n1}“ bırakır?', '„(?<m1>' + NM + ')“ bekommt man von „(?<n2>' + NM + ')“\\.', '„{n1}“ eşyasını „{n2}“ yaratığından alırsın.')],
  w2_breed: [R('Mit welchem Item bringt man den Mob „(?<n1>' + NM + ')“ in den Liebesmodus \\(Nachwuchs\\)\\?', '„{n1}“ adlı yaratığı hangi eşyayla aşk moduna sokarsın (yavru için)?', '„(?<m1>' + NM + ')“ vermehrt sich mit „(?<n2>' + NM + ')“\\.', '„{n1}“, „{n2}“ ile çoğalır.')],
  d2_effect_type: [R('Gilt der Statuseffekt „(?<n1>' + NM + ')“ im Spiel als positiv oder negativ\\?', '„{n1}“ durum etkisi oyunda olumlu mu yoksa olumsuz mu sayılır?', '„(?<m1>' + NM + ')“ ist ein (?<n2>positiver|negativer|neutraler) Effekt\\.', '„{n1}“ {n2} bir etkidir.')],
  d2_biome_precip: [R('Gibt es im Biom „(?<n1>' + NM + ')“ Niederschlag \\(Regen oder Schnee\\)\\?', '„{n1}“ biyomunda yağış (yağmur veya kar) var mı?', 'Im Biom „(?<m1>' + NM + ')“ (?<n2>regnet oder schneit es|gibt es keinen Niederschlag|fällt kein Regen oder Schnee)\\.', '„{n1}“ biyomunda {n2}.')],
  d2_min_pickaxe: [R('Welche Spitzhacke ist mindestens nötig, damit „(?<n1>' + NM + ')“ beim Abbau etwas fallen lässt\\?', '„{n1}“ kırıldığında bir şey bırakması için en az hangi kazma gerekir?', '„(?<m1>' + NM + ')“ lässt erst ab der (?<n2>.+) etwas fallen\\.', '„{n1}“ ancak {n2} ile bir şey bırakır.')],
};
['d2_block_haerte'].forEach((k) => { RULES[k] = RULES.block_haerte; });
RULES.d2_block_resistance = RULES.block_resistance; RULES.d2_block_light = RULES.block_light; RULES.d2_item_stack = RULES.item_stack; RULES.d2_item_durability = RULES.item_durability; RULES.d2_food_points = RULES.food_points;
RULES.d2_mob_height = RULES.mob_height; RULES.d2_mob_width = RULES.mob_width; RULES.d2_cmp_hardness = RULES.cmp_hardness; RULES.d2_cmp_resistance = RULES.cmp_resistance; RULES.d2_cmp_height = RULES.cmp_height; RULES.d2_cmp_width = RULES.cmp_width;
RULES.d2_cmp_durability = RULES.cmp_durability; RULES.d2_cmp_food = RULES.cmp_food; RULES.d2_cmp_light = RULES.cmp_light; RULES.d2_cmp_biome_temp = RULES.cmp_biome_temp; RULES.d2_enchant_max = RULES.enchant_max; RULES.d2_block_tool = RULES.block_tool; RULES.d2_block_drop = RULES.block_drop;
RULES.d2_craft_count = RULES.craft_result; RULES.d2_biome_dimension = RULES.biome_dimension; RULES.d2_block_light = RULES.block_light;
RULES.d2_block_resistance = [RULES.block_resistance[0], R('Wie hoch ist (?:der Explosionswiderstand|die Explosionsresistenz) des Blocks „(?<n1>' + NM + ')“\\?', '„{n1}“ adlı bloğun patlama direnci kaçtır?', '„(?<m1>' + NM + ')“ hat (?:den Explosionswiderstand|die Explosionsresistenz) (?<v1>[\\d,]+)\\. Zum Vergleich: Stein (?:hat )?(?<v2>[\\d,]+), Obsidian (?<v3>[\\d,]+)\\.', '„{n1}“ adlı bloğun patlama direnci {v1}. Karşılaştırma için: Taş {v2}, Obsidyen {v3}.')];

// zusaetzliche Fakt-Varianten fuer cmp_resistance (d2): Klammer-Form
RULES.cmp_resistance.push(R('Welcher Block (?:hält Explosionen besser stand|widersteht Explosionen besser): „(?<n1>' + NM + ')“ oder „(?<n2>' + NM + ')“\\?', 'Hangi blok patlamalara daha iyi dayanır: „{n1}“ ya da „{n2}“?', '„(?<m1>' + NM + ')“ \\((?:Resistenz|Widerstand) (?<v1>[\\d,]+)\\) hält mehr aus als „(?<m2>' + NM + ')“ \\((?:Resistenz|Widerstand) (?<v2>[\\d,]+)\\)\\.', '„{n1}“ (direnç {v1}), „{n2}“ adlı bloktan (direnç {v2}) daha çok dayanır.'));


require('./tr-rules2.js')(RULES, R, NM);
const EFFECT_WORD = { 'positiver': 'olumlu', 'negativer': 'olumsuz', 'neutraler': 'nötr' };
const PRECIP = { 'regnet oder schneit es': 'yağmur veya kar yağar', 'gibt es keinen Niederschlag': 'yağış yoktur', 'fällt kein Regen oder Schnee': 'yağmur veya kar yağmaz' };

PRECIP['gibt es weder Regen noch Schnee'] = 'yağmur da kar da yoktur'; EFFECT_WORD['eine halbe Keule'] = 'yarım but'; EFFECT_WORD['eine Keule'] = '1 but';
function fill(tpl, g, tmap) {
  return tpl.replace(/\{(n\d|v\d)\}/g, (m, k) => {
    if (k[0] === 'v') return g[k] !== undefined ? num(g[k]).replace(/(\d)\.(\d)/, '$1,$2') : '';
    const raw = g[k]; if (raw === undefined) return '';
    if (EFFECT_WORD[raw]) return EFFECT_WORD[raw];
    if (PRECIP[raw]) return PRECIP[raw];
    return name(raw.replace(/^(?:der|die|das) /, ''));
  });
}
const craftingTR = require('./tr-crafting.js');
function applyRules(x) {
  CTX = x.gen || '';
  if (x.gen === 'crafting' || x.gen === 'crafting2') return craftingTR(x, name(x.answer));
  const rules = RULES[x.gen]; if (!rules) return null;
  for (const r of rules) {
    const mq = r.qre.exec(x.question); if (!mq) continue;
    const g = Object.assign({}, mq.groups);
    let ft = '';
    if (x.funFact) {
      const mf = r.fre ? r.fre.exec(x.funFact) : null; if (!mf) continue;
      Object.keys(mf.groups).forEach((k) => { if (mf.groups[k] !== undefined) g[k] = mf.groups[k]; });
      // n1 aus Frage, falls Fakt-Name anders benannt (m1/m2)
      // Vergleichsfragen: im Fakt steht der Gewinner zuerst (m1/m2), nicht die Reihenfolge der Frage (n1/n2)
      const gf = (g.m1 !== undefined && g.m2 !== undefined) ? Object.assign({}, g, { n1: g.m1, n2: g.m2 }) : g;
      ft = fill(r.ft, gf);
    }
    const q = fill(r.qt, g);
    return { question: q, funFact: ft };
  }
  return null;
}
function trAnswerFields(x, base) {
  const e = en[x.id];
  if (x.type === 'number') {
    if (x.unit) { const u = UNIT[x.unit]; if (u === undefined) return null; base.unit = u; }
    return base;
  }
  const a = name(x.answer);
  const acc = [a];
  if (e) [e.answer].concat(e.acceptedAnswers || []).forEach((s) => { if (s && !acc.includes(s) && !/^(true|myth|yes|no)$/i.test(s)) acc.push(s); });
  base.answer = a; base.acceptedAnswers = acc;
  if (Array.isArray(x.choices)) base.choices = x.choices.map(name);
  return base;
}

// Handuebersetzung (kompakte Zeilen): number [id, frage, fakt, einheit?] | tf [id, frage, fakt] | entity [id, frage, fakt, antwort, [weitere akzeptierte]?, [optionen]?]
function manualRow(x, row) {
  if (!x) return null;
  const e = en[x.id] || {};
  const base = { question: row[1], funFact: row[2] || '' };
  if (x.type === 'number') { if (x.unit) { base.unit = row[3] || UNIT[x.unit]; if (!base.unit) return null; } return base; }
  if (x.fmt === 'tf') { const a = TOOL[x.answer]; base.answer = a; base.acceptedAnswers = [a]; base.choices = x.choices.map((c) => TOOL[c]); return base; }
  const a = row[3]; if (!a) return null;
  const acc = [a].concat(row[4] || []); [e.answer].concat(e.acceptedAnswers || []).forEach((s) => { if (s && !acc.includes(s)) acc.push(s); });
  base.answer = a; base.acceptedAnswers = acc;
  if (Array.isArray(x.choices)) { base.choices = row[5] || null; if (!base.choices || base.choices.length !== x.choices.length) return null; }
  return base;
}
function build() {
  const manual = {};
  const dir = path.join(__dirname, 'tr-manual');
  const byId = new Map(qs.map((x) => [String(x.id), x]));
  if (fs.existsSync(dir)) fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort().forEach((f) => {
    JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).forEach((row) => { const e = manualRow(byId.get(String(row[0])), row); if (e) manual[row[0]] = e; else console.log('Zeile unbrauchbar:', f, row[0]); });
  });
  const out = {}, stats = { auto: 0, manual: 0, pending: 0 }, pendingBy = {}, errs = [];
  const trFile = JSON.parse(fs.readFileSync(path.join(root, 'questions.tr.json'), 'utf8'));
  qs.forEach((x) => {
    if (manual[x.id]) { out[x.id] = manual[x.id]; stats.manual++; return; }
    try {
      const r = applyRules(x);
      if (r) { const e = trAnswerFields(x, { question: r.question, funFact: r.funFact }); if (e) { out[x.id] = e; stats.auto++; return; } }
    } catch (err) { errs.push(x.id + ': ' + err.message); }
    out[x.id] = null; stats.pending++; (pendingBy[x.gen || '?'] = pendingBy[x.gen || '?'] || []).push(x.id);
  });
  fs.writeFileSync(path.join(root, 'questions.tr.json'), JSON.stringify({ v: 1, categories: trFile.categories, q: out }));
  // Namensliste fuer Suche/Optionen: DE -> TR aller Antwortnamen
  const toTr = {}, names = new Set();
  qs.forEach((x) => { const t = out[x.id]; if (t && t.answer && typeof x.answer === 'string') { toTr[x.answer] = t.answer; names.add(t.answer); } });
  const ac = path.join(root, 'assets/mc/answers.tr.json');
  fs.writeFileSync(ac, JSON.stringify({ v: 1, names: [...names].sort(), toTr }));
  return { stats, pendingBy, errs };
}
if (require.main === module) {
  const r = build();
  console.log(JSON.stringify(r.stats), 'Fehler:', r.errs.length);
  if (process.argv.includes('--report')) { Object.entries(r.pendingBy).sort((a, b) => b[1].length - a[1].length).forEach(([k, v]) => console.log(k, v.length, v.slice(0, 5).join(','))); r.errs.slice(0, 15).forEach((e) => console.log(e)); }
}
module.exports = { build };
