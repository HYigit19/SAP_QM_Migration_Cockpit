// Ladedatei für die SAP-Transaktion ZQM_DATA_MIGRATION und Ergebnisdatei zurück.
//
// Ladedatei: Text, UTF-8, Tabulator als Trenner, eine Tabelle je Blatt der Excel-Struktur.
//   #QMMIG <Tab> 1 <Tab> Zeitpunkt
//   #TABLE <Tab> KAT_GRUPPEN <Tab> Anzahl
//   _KEY <Tab> SPALTE … <Tab> TX_EN …      Kopfzeile
//   …                                       Datenzeilen
//   #END
// Datum als JJJJMMTT, Dezimalpunkt, Zeilenumbruch als \n, Rückstrich als \\.
// Ergebnisdatei: #QMMIGRESULT …, dann TABLE, KEY, STATUS, MESSAGE je Zeile, am Ende #END.

import { TABLES, MODULES, keyOf } from './schema.js';

// Ladereihenfolge; je Objekt ein ABAP-Programm
export const OBJEKTE = [
  { nr: 1, mod: 'kataloge', root: 'kat_gruppen', tables: ['kat_gruppen', 'kat_codes'], prog: 'ZQM_MIG_KATALOGE' },
  { nr: 2, mod: 'auswahlmengen', root: 'am_mengen', tables: ['am_mengen', 'am_codes'], prog: 'ZQM_MIG_AUSWAHLMENGEN' },
  { nr: 3, mod: 'methoden', root: 'me_methoden', tables: ['me_methoden'], prog: 'ZQM_MIG_METHODEN' },
  { nr: 4, mod: 'merkmale', root: 'mk_merkmale', tables: ['mk_merkmale', 'mk_methoden'], prog: 'ZQM_MIG_MERKMALE' },
  { nr: 5, mod: 'pruefplaene', root: 'pp_kopf', tables: ['pp_kopf', 'pp_vorgaenge', 'pp_merkmale', 'pp_material'], prog: 'ZQM_MIG_PRUEFPLAENE' },
].map((o) => ({ ...o, title: MODULES.find((m) => m.id === o.mod).title }));

// Kopfsatz, zu dem eine Zeile gehört: {table, key}. SAP meldet das Ergebnis je Kopfsatz.
export function rootOf(tableId, row) {
  let t = TABLES[tableId], r = row;
  while (t && t.parent) {
    const p = {};
    for (const [pk, ck] of Object.entries(t.parent.map)) p[pk] = r[ck];
    t = TABLES[t.parent.table]; r = p;
  }
  return { table: t.id, key: keyOf(t, r) };
}

const natural = (a, b) => a.localeCompare(b, 'de', { numeric: true });
const VERSIONEN = new Set(['version', 'methode_version', 'mic_version']);   // in SAP sechsstellig

function zahl(v) {
  let s = String(v);
  if (/e/i.test(s)) s = v.toFixed(12).replace(/0+$/, '').replace(/\.$/, '');
  return s;
}

function wert(c, v) {
  if (v == null || v === '') v = c.def != null ? c.def : '';
  if (v === '') return '';
  if (typeof v === 'number') return zahl(v);
  let s = String(v);
  if (c.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(s)) return s.replace(/-/g, '');
  if (VERSIONEN.has(c.key) && /^\d{1,6}$/.test(s)) s = s.padStart(6, '0');
  return s.replace(/\\/g, '\\\\').replace(/\r\n?|\n/g, '\\n').replace(/\t/g, ' ');
}

// data: { rowsOf(tableId) -> Zeilen, isOpen(kopfzeile) -> gehört in die Datei }
export function buildLoadFile({ rowsOf, isOpen = () => true }) {
  const zeilen = ['#QMMIG\t1\t' + new Date().toISOString()];
  const counts = {}, objekte = [];
  let total = 0;
  // Stichprobenverfahren des Vorgangs gilt für seine Merkmale, wenn dort nichts steht
  const vorgaenge = new Map(rowsOf('pp_vorgaenge').map((r) => [keyOf(TABLES.pp_vorgaenge, r), r]));
  for (const o of OBJEKTE) {
    const kopf = rowsOf(o.root).filter(isOpen);
    const keys = new Set(kopf.map((r) => keyOf(TABLES[o.root], r)));
    objekte.push({ ...o, koepfe: kopf.length });
    for (const tid of o.tables) {
      const t = TABLES[tid];
      let rows = tid === o.root ? kopf : rowsOf(tid).filter((r) => keys.has(rootOf(tid, r).key));
      if (!rows.length) continue;
      rows = [...rows].sort((a, b) => natural(keyOf(t, a), keyOf(t, b)));
      if (tid === 'pp_merkmale') {
        rows = rows.map((r) => {
          if (r.stichprobenverfahren) return r;
          const v = vorgaenge.get([r.plangruppe, r.zaehler, r.vorgang].join('|'));
          return v && v.stichprobenverfahren ? { ...r, stichprobenverfahren: v.stichprobenverfahren } : r;
        });
      }
      const langs = t.text ? [...new Set(rows.flatMap((r) => Object.keys(r.tx || {}).filter((l) => r.tx[l])))].sort() : [];
      zeilen.push(`#TABLE\t${tid.toUpperCase()}\t${rows.length}`);
      zeilen.push(['_KEY', ...t.columns.map((c) => c.key.toUpperCase()), ...langs.map((l) => 'TX_' + l)].join('\t'));
      for (const r of rows) {
        zeilen.push([wert({}, keyOf(t, r)), ...t.columns.map((c) => wert(c, r[c.key])), ...langs.map((l) => wert({}, (r.tx || {})[l]))].join('\t'));
      }
      counts[tid] = rows.length; total += rows.length;
    }
  }
  zeilen.push('#END');
  return { text: zeilen.join('\r\n') + '\r\n', counts, total, objekte };
}

const RANG = { E: 4, S: 3, V: 2, T: 1 };

// Ergebnisdatei aus SAP lesen. Wirft einen Fehler mit Klartext, wenn es keine ist.
export function parseResult(text) {
  const lines = String(text).replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l !== '');
  const head = (lines[0] || '').split('\t');
  if (head[0] !== '#QMMIGRESULT') {
    throw new Error(head[0] === '#QMMIG'
      ? 'Das ist die Ladedatei aus dem Cockpit, nicht das Ergebnis aus SAP. Die Ergebnisdatei schreibt die Transaktion ZQM_DATA_MIGRATION nach dem Lauf.'
      : 'Das ist keine Ergebnisdatei der Transaktion ZQM_DATA_MIGRATION (Kennung #QMMIGRESULT fehlt).');
  }
  if (!lines.includes('#END')) throw new Error('Die Ergebnisdatei ist unvollständig (Endekennung #END fehlt).');
  const je = new Map(), notes = [];
  for (const l of lines.slice(1)) {
    if (l === '#END') break;
    const [tab = '', key = '', status = '', ...rest] = l.split('\t');
    if (tab === 'TABLE' && key === 'KEY') continue;
    const m = rest.join(' ').trim();
    const t = tab.trim().toLowerCase(), k = key.trim(), s = status.trim().toUpperCase();
    if (k === '*' || !t || !RANG[s]) { if (m) notes.push({ t, s, m }); continue; }
    const id = t + '\u0001' + k;
    const alt = je.get(id);
    if (!alt) je.set(id, { t, k, s, m });
    else if (RANG[s] > RANG[alt.s]) je.set(id, { t, k, s, m });
    else if (RANG[s] === RANG[alt.s] && m && !alt.m.includes(m)) alt.m = alt.m ? `${alt.m} · ${m}` : m;
  }
  const records = [...je.values()].map((r) => ({ ...r, m: r.m.slice(0, 600) }));
  const counts = { S: 0, V: 0, E: 0, T: 0 };
  for (const r of records) counts[r.s]++;
  return { sapts: head[2] || '', system: head[3] || '', client: head[4] || '', mode: head[5] === 'LIVE' ? 'LIVE' : 'TEST', records, notes, counts };
}
