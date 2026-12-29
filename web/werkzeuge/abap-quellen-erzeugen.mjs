// Erzeugt web/js/abap-sources.js aus den ABAP-Quelltexten in abap/src.
// Die Webanwendung zeigt diese Quelltexte unter "Übergabe an SAP" zum Kopieren an.
// Aufruf im Ordner web:  node werkzeuge/abap-quellen-erzeugen.mjs
import fs from 'node:fs';

const QUELLEN = [
  ['ZQM_MIG_COMMON', 'Include', 'Gemeinsamer Kern: Ladedatei lesen, Baustein aufrufen, Protokoll, Ergebnisdatei', ''],
  ['ZQM_MIG_SELSCR', 'Include', 'Selektionsbild der fünf Objektprogramme', ''],
  ['ZQM_DATA_MIGRATION', 'Programm', 'Transaktion ZQM_DATA_MIGRATION: startet die Objektprogramme in Ladereihenfolge', ''],
  ['ZQM_MIG_KATALOGE', 'Programm', 'Codegruppen und Codes mit Übersetzungen und Langtext', 'im Test abgeglichen'],
  ['ZQM_MIG_AUSWAHLMENGEN', 'Programm', 'Auswahlmengen und ihre Codes', 'im Test abgeglichen'],
  ['ZQM_MIG_METHODEN', 'Programm', 'Prüfmethoden mit Übersetzungen und Langtext', 'im Test abgeglichen'],
  ['ZQM_MIG_MERKMALE', 'Programm', 'Stammprüfmerkmale mit Methodenzuordnung, Übersetzungen und Langtext', 'im Test abgeglichen'],
  ['ZQM_MIG_PRUEFPLAENE', 'Programm', 'Prüfpläne: Plankopf, Vorgänge, Prüfmerkmale, Materialzuordnung', 'im Test abgeglichen'],
];

const eintraege = QUELLEN.map(([name, art, zweck, stand]) => {
  const datei = new URL(`../../abap/src/${name.toLowerCase()}.prog.abap`, import.meta.url);
  const text = fs.readFileSync(datei, 'utf8').replaceAll('\r\n', '\n');
  return { name, art, zweck, stand, file: `${name.toLowerCase()}.abap`, zeilen: text.split('\n').length - 1, text };
});
const js = '// Erzeugt aus abap/src. Nicht von Hand ändern: werkzeuge/abap-quellen-erzeugen.mjs\nexport const ABAP = [\n'
  + eintraege.map((e) => JSON.stringify(e, null, 0)).join(',\n') + '\n];\n';
fs.writeFileSync(new URL('../js/abap-sources.js', import.meta.url), js, 'utf8');
console.log(eintraege.map((e) => `${e.name} ${e.zeilen}`).join('\n'));
