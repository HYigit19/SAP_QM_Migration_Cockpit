// Massendaten für den Test in S4H/500: erzeugt mit den Modulen des Web-Cockpits
// (schema.js, validate.js, ladedatei.js), Export wie über "Ladedatei erzeugen".
import fs from 'node:fs';
import { TABLES, MODULES, keyOf } from './js/schema.js';
import { buildLoadFile } from './js/ladedatei.js';
import { crossCheck } from './js/validate.js';

const W = '1010', AB = '2026-01-01';
const p2 = (n) => String(n).padStart(2, '0'), p4 = (n) => String(n).padStart(4, '0');
const D = Object.fromEntries(Object.keys(TABLES).map((t) => [t, []]));

// 1 Kataloge
const C1 = [['In Ordnung', 'OK'], ['Grenzwertig, akzeptiert', 'Borderline, accepted'], ['Nacharbeit nötig', 'Rework required'], ['Nicht in Ordnung', 'Not OK'], ['Ausschuss', 'Scrap']];
const C9 = [['Werkzeugverschleiß', 'Tool wear'], ['Materialfehler', 'Material defect'], ['Bedienfehler', 'Operating error'], ['Transportschaden', 'Transport damage'], ['Messmittel fehlerhaft', 'Faulty measuring equipment']];
for (let i = 1; i <= 12; i++) {
  const k9 = i > 8, ka = k9 ? '5' : '1', cg = k9 ? 'ZMUR' + p2(i - 8) : 'ZMCG' + p2(i);
  D.kat_gruppen.push({ katalogart: ka, codegruppe: cg, kurztext: (k9 ? 'Ursachen Gruppe ' : 'Prüfergebnis Gruppe ') + p2(k9 ? i - 8 : i), sprache: 'DE', status: '2',
    tx: { EN: (k9 ? 'Causes group ' : 'Inspection result group ') + p2(k9 ? i - 8 : i) } });
  (k9 ? C9 : C1).forEach(([de, en], j) => D.kat_codes.push({ katalogart: ka, codegruppe: cg, code: p4((j + 1) * 10), kurztext: de, sprache: 'DE',
    langtext: j === 2 ? `Langtext zu ${cg} ${p4((j + 1) * 10)}.\nZweite Zeile: Befund dokumentieren und Maßnahme festlegen.` : '', tx: { EN: en } }));
}
// 2 Auswahlmengen
for (let i = 1; i <= 8; i++) {
  D.am_mengen.push({ katalogart: '1', werk: W, auswahlmenge: 'ZMAS' + p2(i), kurztext: 'Auswahlmenge Prüfergebnis ' + p2(i), sprache: 'DE', status: '2', tx: i <= 2 ? { EN: 'Selected set inspection result ' + p2(i) } : {} });
  C1.forEach((_, j) => D.am_codes.push({ katalogart: '1', werk: W, auswahlmenge: 'ZMAS' + p2(i), codegruppe: 'ZMCG' + p2(i), code: p4((j + 1) * 10), bewertung: j < 2 ? 'A' : 'R', fehlerklasse: j < 2 ? '' : '02' }));
}
// 3 Prüfmethoden
const MA = ['Messschieber', 'Bügelmessschraube', 'Sichtprüfung', 'Lehrenprüfung', 'Härteprüfung'];
const MAe = ['Caliper', 'Micrometer', 'Visual inspection', 'Gauge inspection', 'Hardness test'];
for (let i = 1; i <= 20; i++) {
  D.me_methoden.push({ werk: W, methode: 'ZMME' + p4(i), version: '1', gueltigab: AB, kurztext: `Prüfmethode ${p2(i)} ${MA[i % 5]}`, sprache: 'DE',
    langtext: i <= 5 ? `Beschreibung der Prüfmethode ${p2(i)}.\nMessmittel vor der Prüfung kalibrieren.` : '', suchfeld: 'ZMMIG', infofeld1: i <= 10 ? 'INFO' + p2(i) : '', infofeld2: i <= 5 ? 'Massentest' : '', infofeld3: '', status: '2',
    tx: { EN: `Inspection method ${p2(i)} ${MAe[i % 5]}` } });
}
// 4 Stammprüfmerkmale: 1-24 quantitativ, 25-40 qualitativ
const QN = ['Länge', 'Breite', 'Höhe', 'Durchmesser', 'Wandstärke', 'Bohrungsabstand'], QNe = ['Length', 'Width', 'Height', 'Diameter', 'Wall thickness', 'Hole spacing'];
const QL = ['Oberfläche', 'Beschriftung', 'Verpackung', 'Farbe'], QLe = ['Surface', 'Labelling', 'Packaging', 'Colour'];
const mic = (n) => 'ZMMK' + p4(n);
for (let i = 1; i <= 40; i++) {
  const qn = i <= 24, soll = 10 + i;
  D.mk_merkmale.push({ werk: W, merkmal: mic(i), version: '1', gueltigab: AB, kurztext: qn ? `${QN[i % 6]} Merkmal ${p2(i)}` : `${QL[i % 4]} Merkmal ${p2(i)}`, sprache: 'DE',
    langtext: i % 10 === 0 ? `Prüfanweisung zu Merkmal ${p2(i)}.\nErgebnis im Prüflos erfassen.` : '', art: qn ? 'QN' : 'QL', status: '2', suchfeld: 'ZMMIG',
    infofeld1: i <= 8 ? 'MIG' + p2(i) : '', infofeld2: '', infofeld3: '', pflicht: 'X', erfassung: i % 2 ? 'E' : 'S', stichprobe: 'X',
    nachkommastellen: qn ? 2 : '', masseinheit: qn ? 'MM' : '', sollwert: qn ? soll : '', untergrenze: qn ? soll - 0.25 : '', obergrenze: qn ? soll + 0.25 : '',
    katalogart: qn ? '' : '1', auswahlmenge: qn ? '' : 'ZMAS' + p2(((i - 25) % 8) + 1), auswahlmenge_werk: qn ? '' : W,
    tx: { EN: qn ? `${QNe[i % 6]} characteristic ${p2(i)}` : `${QLe[i % 4]} characteristic ${p2(i)}` } });
  if (i <= 20) D.mk_methoden.push({ werk: W, merkmal: mic(i), version: '1', methode_werk: W, methode: 'ZMME' + p4(i), methode_version: '1' });
}
// 5 Arbeitsplätze
for (let i = 1; i <= 10; i++) D.ap_plaetze.push({ werk: W, arbeitsplatz: 'ZMAP' + p4(i), art: '0001', kurztext: `Prüfplatz ${p2(i)} Wareneingang`, sprache: 'DE', verantwortlicher: '001', planverwendung: '009',
  steuerschluessel: 'QM01', kostenstelle: '', gueltigab: AB, tx: i <= 2 ? { EN: `Inspection station ${p2(i)} goods receipt` } : {} });
// 6 Prüfpläne
const MAT = ['54', '63', '67', '73', '74', '75', '79', '83', '84', '87', '89', '90', '91', '95', '96', '97', '101', '102', '106', '107'];
for (let i = 1; i <= 25; i++) {
  const g = 'ZMPL' + p4(i), k = { plangruppe: g, zaehler: '01' };
  D.pp_kopf.push({ ...k, kurztext: `Prüfplan ${p2(i)} Wareneingang`, langtext: i <= 2 ? `Hinweise zum Prüfplan ${p2(i)}.` : '', sprache: 'DE', werk: W, verwendung: '5', status: '4', gueltigab: AB, planergruppe: '',
    losvon: 1, losbis: 99999999, mengeneinheit: 'ST', pruefpunkte: '', dynebene: '', dynregel: '', tx: i <= 3 ? { EN: `Inspection plan ${p2(i)} goods receipt` } : {} });
  const ap = 'ZMAP' + p4(((i - 1) % 10) + 1);
  D.pp_vorgaenge.push({ ...k, vorgang: '0010', kurztext: 'Maßprüfung', langtext: '', arbeitsplatz: ap, werk: W, steuerschluessel: 'QM01', basismenge: 1, mengeneinheit: 'ST', erfassungssicht: '', stichprobenverfahren: 'SPFIX01', tx: {} });
  D.pp_vorgaenge.push({ ...k, vorgang: '0020', kurztext: 'Sichtprüfung', langtext: '', arbeitsplatz: ap, werk: W, steuerschluessel: 'QM01', basismenge: 1, mengeneinheit: 'ST', erfassungssicht: '', stichprobenverfahren: 'SPFIX01', tx: {} });
  const a = ((i - 1) % 20) + 1, b = ((i + 6) % 20) + 1, q1 = 25 + ((i - 1) % 16), q2 = 25 + ((i + 4) % 16);
  const base = { ...k, mic: '', mic_werk: '', mic_version: '', kurztext: '', langtext: '', pflicht: 'X', erfassung: 'E', methode: '', methode_werk: '', stichprobenverfahren: '', probemengeneinheit: 'ST', basisprobemenge: 1,
    nachkommastellen: '', masseinheit: '', sollwert: '', untergrenze: '', obergrenze: '', katalogart: '', auswahlmenge: '', auswahlmenge_werk: '', dynregel: '', infofeld1: '', infofeld2: '', infofeld3: '', tx: {} };
  const qnF = (n) => ({ art: 'QN', nachkommastellen: 2, masseinheit: 'MM', sollwert: 10 + n, untergrenze: 10 + n - 0.25, obergrenze: 10 + n + 0.25 });
  const qlF = (n) => ({ art: 'QL', katalogart: '1', auswahlmenge: 'ZMAS' + p2(((n - 25) % 8) + 1), auswahlmenge_werk: W });
  D.pp_merkmale.push(
    { ...base, vorgang: '0010', merkmalnr: '0010', mic: mic(a), mic_werk: W, mic_version: '1', kurztext: `${QN[a % 6]} Merkmal ${p2(a)}`, methode: 'ZMME' + p4(a), methode_werk: W, ...qnF(a), infofeld1: 'MIG' },
    { ...base, vorgang: '0010', merkmalnr: '0020', mic: mic(b), mic_werk: W, mic_version: '1', ...qnF(b) },
    { ...base, vorgang: '0010', merkmalnr: '0030', kurztext: `Freies Maß ${p2(i)} Kantenlänge`, methode: 'ZMME' + p4(((i + 2) % 20) + 1), methode_werk: W, ...qnF(i + 40), tx: { EN: `Free dimension ${p2(i)} edge length` } },
    { ...base, vorgang: '0010', merkmalnr: '0040', kurztext: `Freies Maß ${p2(i)} Gewicht summarisch`, erfassung: 'S', ...qnF(i + 70) },
    { ...base, vorgang: '0020', merkmalnr: '0010', mic: mic(q1), mic_werk: W, mic_version: '1', kurztext: `${QL[q1 % 4]} Merkmal ${p2(q1)}`, erfassung: 'S', ...qlF(q1) },
    { ...base, vorgang: '0020', merkmalnr: '0020', kurztext: `Freie Sichtprüfung ${p2(i)}`, erfassung: 'S', ...qlF(25 + (i % 8)) },
    { ...base, vorgang: '0020', merkmalnr: '0030', mic: mic(q2), mic_werk: W, mic_version: '1', erfassung: 'S', ...qlF(q2) },
  );
  D.pp_material.push({ ...k, material: MAT[(i - 1) % MAT.length], werk: W, lieferant: '', kunde: '' });
  if (i % 3 === 0) D.pp_material.push({ ...k, material: MAT[(i + 9) % MAT.length], werk: W, lieferant: '', kunde: '' });
}

const rowsOf = (t) => D[t];
// Prüfung wie im Cockpit: Pflichtfelder, Längen, erlaubte Werte, doppelte Schlüssel, Verweise
const probleme = [];
for (const [tid, t] of Object.entries(TABLES)) {
  const seen = new Set();
  for (const r of D[tid]) {
    const key = keyOf(t, r);
    if (seen.has(key)) probleme.push(`${tid} ${key}: doppelt`); seen.add(key);
    for (const c of t.columns) {
      const v = r[c.key];
      if (c.req && (v === '' || v == null)) probleme.push(`${tid} ${key}: ${c.key} fehlt`);
      if (c.len && !c.long && String(v ?? '').length > c.len) probleme.push(`${tid} ${key}: ${c.key} zu lang (${String(v).length} > ${c.len})`);
      if (c.values && v !== '' && v != null && !(v in c.values)) probleme.push(`${tid} ${key}: ${c.key} unzulässig (${v})`);
    }
    for (const rule of t.rules || []) for (const x of rule(r)) if (x.level === 'error') probleme.push(`${tid} ${key}: ${x.msg}`);
  }
}
let cross = [];
try { cross = crossCheck(rowsOf) || []; } catch (e) { cross = [{ msg: 'crossCheck: ' + e.message }]; }
const out = buildLoadFile({ rowsOf });
fs.writeFileSync('/home/claude/massendaten/qm_massendaten.txt', out.text, 'utf8');
fs.writeFileSync('/home/claude/massendaten/daten.json', JSON.stringify(D), 'utf8');
console.log(JSON.stringify({ counts: out.counts, total: out.total, bytes: Buffer.byteLength(out.text), probleme: probleme.slice(0, 20), nProbleme: probleme.length, cross: Array.isArray(cross) ? cross.slice(0, 5) : cross }, null, 1));
