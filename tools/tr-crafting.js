'use strict';
// Crafting-Fragen (gen crafting, crafting2): feste Einleitungssaetze DE -> TR ({A} = Name des Ergebnisses)
const INTRO = {
  'Zäune sind 1,5 Blöcke hoch, deshalb springen Spieler und die meisten Mobs nicht darüber.': 'Çitler 1,5 blok yüksekliğindedir, bu yüzden oyuncular ve çoğu yaratık üzerinden atlayamaz.',
  'Hängeschilder bestehen aus Ketten und entrindeten Stämmen und lassen sich beschriften.': 'Asılı tabelalar zincirlerden ve kabuğu soyulmuş kütüklerden yapılır ve üzerine yazı yazılabilir.',
  'Holztüren öffnet man per Rechtsklick, Eisentüren nur mit Redstone.': 'Tahta kapılar sağ tıkla açılır, demir kapılar yalnızca redstone ile.',
  '{A} entsteht im Handwerksraster aus 2 Zutaten.': '{A} üretim ızgarasında 2 malzemeden yapılır.',
  '{A} entsteht im Handwerksraster aus 4 Zutaten.': '{A} üretim ızgarasında 4 malzemeden yapılır.',
  '{A} entsteht im Handwerksraster aus 9 Zutaten.': '{A} üretim ızgarasında 9 malzemeden yapılır.',
  '{A} entsteht im Handwerksraster aus 1 Zutat.': '{A} üretim ızgarasında 1 malzemeden yapılır.',
  'Treppen bestehen aus sechs Blöcken und ergeben vier Stufen auf einmal.': 'Merdivenler altı bloktan yapılır ve tek seferde dört basamak verir.',
  'Druckplatten senden ein Redstone-Signal, solange etwas darauf steht.': 'Basınç plakaları, üzerinde bir şey durduğu sürece redstone sinyali gönderir.',
  'Schilder lassen sich beschriften, mit Farbstoff färben und mit Honigwaben wachsen.': 'Tabelalara yazı yazılabilir, boyayla renklendirilebilir ve bal peteğiyle mumlanabilir.',
  'Falltüren lassen sich als Boden, Decke oder Leiter-Ersatz nutzen.': 'Tuzak kapıları zemin, tavan veya merdiven yerine kullanılabilir.',
  'Zauntore schließen Lücken im Zaun und öffnen sich per Rechtsklick.': 'Çit kapıları çitlerdeki boşlukları kapatır ve sağ tıkla açılır.',
  'Betten setzen den Spawnpunkt; im Nether und im Ende explodieren sie.': 'Yataklar yeniden doğma noktasını belirler; Nether\'da ve End\'de patlarlar.',
  'Glas ist durchsichtig; gefärbtes Glas entsteht mit Farbstoffen.': 'Cam şeffaftır; boyalı cam boyalarla yapılır.',
  'Mauern sind 1,5 Blöcke hoch und verbinden sich mit ihren Nachbarn.': 'Duvarlar 1,5 blok yüksekliğindedir ve komşularıyla birleşir.',
  'Teppiche sind sehr flach und dämpfen Vibrationen.': 'Halılar çok ince olur ve titreşimleri sönümler.',
  'Banner werden aus Wolle und einem Stock gebaut und lassen sich mit Farbstoffen mustern.': 'Sancaklar yünden ve bir çubuktan yapılır ve boyalarla desenlendirilebilir.',
  'Boote tragen Spieler über Wasser; es gibt sie für jede Holzart, Bambus wird zum Floß.': 'Tekneler oyuncuları suyun üzerinde taşır; her ağaç türü için vardır, bambu salı olur.',
  'Ziegel entstehen aus gebranntem Ton und ergeben Ziegelblöcke.': 'Tuğlalar pişmiş kilden yapılır ve tuğla blokları oluşturur.',
  'Platten sind halbe Blöcke, zwei übereinander ergeben einen vollen Block.': 'Basamaklar yarım bloklardır; iki tanesi üst üste konunca tam bir blok olur.',
  'Aus vier Stämmen entsteht Holz mit Rinde auf allen Seiten.': 'Dört kütükten her yüzü kabuklu bir ağaç bloğu yapılır.',
  'Terrakotta wird aus Ton gebrannt und lässt sich mit Farbstoff einfärben.': 'Terakota kilden pişirilir ve boyayla renklendirilebilir.',
  'Kupfer oxidiert mit der Zeit, Wachs hält den Zustand fest.': 'Bakır zamanla oksitlenir, balmumu bu durumu sabitler.',
  'Werkzeuge und Waffen unterscheiden sich in Haltbarkeit und Schaden je nach Material.': 'Aletler ve silahlar, malzemeye göre dayanıklılık ve hasar bakımından farklılık gösterir.',
  'Aus einem Stamm entstehen vier Bretter.': 'Bir kütükten dört tahta yapılır.',
  'Zementpulver wird zu Beton, sobald es mit Wasser in Berührung kommt.': 'Çimento, suyla temas eder etmez betona dönüşür.',
  'Knöpfe senden ein kurzes Redstone-Signal, Holzknöpfe länger als Steinknöpfe.': 'Düğmeler kısa bir redstone sinyali gönderir; tahta düğmeler taş düğmelerden daha uzun.',
  'Kerzen leuchten, wenn sie angezündet sind; bis zu vier passen in einen Block.': 'Mumlar yakıldığında ışık verir; bir bloğa en fazla dört tane sığar.',
  '': '',
};
module.exports = function craftingTR(x, aTr) {
  const mm = /^(.*?)\s*(?:Ein|Das) Rezept liefert (\d+) (?:Stück )?(.*)\.$/.exec(x.funFact || '');
  if (!mm) return null;
  const introDe = mm[1].split(x.answer).join('{A}');
  if (INTRO[introDe] === undefined) return null;
  const rest = mm[3] === x.answer ? aTr : null;
  if (rest === null) return null;
  const intro = INTRO[introDe].split('{A}').join(aTr);
  const q = /formloses/.test(x.question) ? 'Burada ne üretilir? (şekilsiz tarif)' : 'Burada ne üretilir?';
  const tail = (mm[1] ? ' Bir tarif' : 'Tarif') + ' ' + mm[2] + ' adet ' + aTr + ' verir.';
  return { question: q, funFact: (intro + tail).trim() };
};
