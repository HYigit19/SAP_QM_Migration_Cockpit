// Excel lesen und schreiben (SheetJS, als window.XLSX geladen).

import { LANGS, TEMPLATE_LANGS, txLabel, txLangOf } from './schema.js';

const X = () => window.XLSX;

// Überschriften vergleichbar machen: "Gültig ab" = "gueltig_ab" = "GUELTIGAB"
export const slug = (s) => String(s == null ? '' : s).toLowerCase()
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

function headerMap(table) {
  const map = new Map();
  for (const c of table.columns) {
    for (const name of [c.label, c.key]) if (!map.has(slug(name))) map.set(slug(name), c);
  }
  // SAP-Feldname nur, wenn er in der Tabelle eindeutig ist
  const seen = {};
  for (const c of table.columns) { const f = slug(c.sap.split('-').pop()); seen[f] = (seen[f] || 0) + 1; }
  for (const c of table.columns) { const f = slug(c.sap.split('-').pop()); if (seen[f] === 1 && !map.has(f)) map.set(f, c); }
  return map;
}

function grid(ws) {
  return X().utils.sheet_to_json(ws, { header: 1, raw: true, defval: '', blankrows: true });
}

function parseSheet(table, rows) {
  const hm = headerMap(table);
  let h = rows.findIndex((r) => r.some((v) => v !== '' && v != null));
  if (h < 0) return null;
  // Spalten "Übersetzung XX" gehören zum Kurztext des Blatts
  const txCols = rows[h].map((v) => (table.text ? txLangOf(v) : null));
  const cols = rows[h].map((v, i) => (txCols[i] ? null : hm.get(slug(v)) || null));
  const found = new Set(cols.filter(Boolean).map((c) => c.key));
  const unknown = rows[h].filter((v, i) => v !== '' && !cols[i] && !txCols[i]).map(String);
  const txLangs = [...new Set(txCols.filter(Boolean))];
  const missing = table.columns.filter((c) => c.req && !found.has(c.key)).map((c) => c.label);
  const out = [];
  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || !r.some((v) => v !== '' && v != null)) continue;
    const o = { _row: i + 1 };
    cols.forEach((c, j) => { if (c && !(c.key in o)) o[c.key] = r[j]; });
    if (txLangs.length) { o._tx = {}; txCols.forEach((l, j) => { if (l && !(l in o._tx)) o._tx[l] = r[j]; }); }
    out.push(o);
  }
  return { rows: out, unknown, missing, txLangs, score: found.size };
}

// Eine Datei lesen und ihre Blätter den Tabellen des Moduls zuordnen.
export async function readWorkbook(file, mod) {
  const buf = await file.arrayBuffer();
  const wb = X().read(buf, { type: 'array' });
  const parsed = {}, ignored = [], notes = [];
  const frei = [];
  for (const name of wb.SheetNames) {
    const table = mod.upload.find((t) => slug(t.sheet) === slug(name) || slug(t.id) === slug(name));
    if (table && !parsed[table.id]) {
      const p = parseSheet(table, grid(wb.Sheets[name]));
      if (p) { parsed[table.id] = p; if (p.unknown.length) notes.push(`Blatt „${name}“: unbekannte Spalten übersprungen (${p.unknown.join(', ')})`); }
    } else frei.push(name);
  }
  // Blätter mit anderem Namen: über die Überschriften zuordnen
  for (const name of frei) {
    if (slug(name) === 'anleitung') continue;
    const rows = grid(wb.Sheets[name]);
    let best = null;
    for (const table of mod.upload) {
      if (parsed[table.id]) continue;
      const p = parseSheet(table, rows);
      if (p && !p.missing.length && p.score >= 2 && (!best || p.score > best.p.score)) best = { table, p };
    }
    if (best) { parsed[best.table.id] = best.p; notes.push(`Blatt „${name}“ als „${best.table.sheet}“ gelesen`); }
    else ignored.push(name);
  }
  if (ignored.length) notes.push(`Nicht zugeordnete Blätter: ${ignored.join(', ')}`);
  return { parsed, notes, sheets: wb.SheetNames };
}

// Gespeicherte Daten sind JJJJ-MM-TT; alles andere (zum Beispiel die Beispielzeilen) bleibt, wie es ist
const fmtDate = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v.slice(8, 10) + '.' + v.slice(5, 7) + '.' + v.slice(0, 4) : v);

// Sprachen der Übersetzungsspalten eines Blatts: die der Vorlage und alle, die in den Zeilen vorkommen
export function txLangsFor(table, rows) {
  if (!table.text) return [];
  const set = new Set(TEMPLATE_LANGS);
  for (const r of rows || []) for (const l of Object.keys(r.tx || {})) set.add(l);
  return [...set];
}

function sheetFor(table, rows) {
  const langs = txLangsFor(table, rows);
  const aoa = [[...table.columns.map((c) => c.label), ...langs.map(txLabel)]];
  for (const r of rows || []) aoa.push([
    ...table.columns.map((c) => (r[c.key] == null ? '' : c.type === 'date' ? fmtDate(r[c.key]) : r[c.key])),
    ...langs.map((l) => (r.tx && r.tx[l]) || ''),
  ]);
  const ws = X().utils.aoa_to_sheet(aoa);
  ws['!cols'] = [...table.columns.map((c) => ({ wch: c.long ? 60 : Math.max(12, Math.min(34, c.label.length + 4)) })), ...langs.map(() => ({ wch: 34 }))];
  // Schlüssel wie 0010 als Text schreiben, damit Excel die Nullen nicht entfernt
  for (let i = 1; i < aoa.length; i++) table.columns.forEach((c, j) => {
    const cell = ws[X().utils.encode_cell({ r: i, c: j })];
    if (cell && c.type !== 'num' && c.type !== 'int') { cell.t = 's'; cell.v = String(cell.v); cell.z = '@'; }
  });
  return ws;
}

export const formatOf = (c) => {
  const t = { text: 'Text', key: 'Schlüssel', num: 'Zahl', int: 'Ganze Zahl', date: 'Datum', lang: 'Sprache', flag: 'Kennzeichen' }[c.type];
  return c.len ? `${t}, ${c.len}` : t;
};

// Arbeitsmappe eines Moduls: leere Vorlage, Vorlage mit Beispielen oder Bestand.
export function buildWorkbook(mod, rowsByTable = {}) {
  const wb = X().utils.book_new();
  const guide = [
    [`SAP QM Migrationscockpit · ${mod.fileTitle}`],
    ['Je Blatt steht in Zeile 1 die Überschrift, ab Zeile 2 ein Datensatz je Zeile. Die Reihenfolge der Spalten ist frei, die Überschriften müssen stimmen.'],
    [],
    ['Blatt', 'Spalte', 'Überschrift', 'SAP-Feld', 'Pflicht', 'Format', 'Erlaubte Werte', 'Erläuterung'],
  ];
  for (const t of mod.upload) {
    t.columns.forEach((c, i) => guide.push([
      t.sheet, X().utils.encode_col(i), c.label, c.sap, c.req ? 'ja' : '', formatOf(c),
      c.values ? Object.entries(c.values).map(([k, v]) => `${k} = ${v}`).join('; ') : (c.type === 'lang' ? Object.keys(LANGS).join(', ') : ''),
      c.desc || '',
    ]));
    if (!t.text) continue;
    const tc = t.columns.find((c) => c.key === t.text);
    txLangsFor(t, rowsByTable[t.id]).forEach((l, i) => guide.push([
      t.sheet, X().utils.encode_col(t.columns.length + i), txLabel(l), `${tc.sap} (${l})`, '', formatOf(tc), '',
      `Kurztext in ${LANGS[l] || l}. Für weitere Sprachen eine Spalte „Übersetzung XX“ anfügen (XX = Sprachschlüssel)`,
    ]));
  }
  for (const t of mod.upload) X().utils.book_append_sheet(wb, sheetFor(t, rowsByTable[t.id]), t.sheet);
  const gs = X().utils.aoa_to_sheet(guide);
  gs['!cols'] = [{ wch: 24 }, { wch: 7 }, { wch: 28 }, { wch: 20 }, { wch: 8 }, { wch: 14 }, { wch: 44 }, { wch: 70 }];
  X().utils.book_append_sheet(wb, gs, 'Anleitung');
  return X().write(wb, { bookType: 'xlsx', type: 'array' });
}

export function issuesWorkbook(issues) {
  const aoa = [['Art', 'Blatt', 'Zeile', 'Spalte', 'Meldung']];
  for (const i of issues) aoa.push([i.level === 'error' ? 'Fehler' : 'Warnung', i.sheet, i.row, i.field, i.msg]);
  const ws = X().utils.aoa_to_sheet(aoa);
  ws['!cols'] = [{ wch: 10 }, { wch: 26 }, { wch: 7 }, { wch: 28 }, { wch: 90 }];
  const wb = X().utils.book_new();
  X().utils.book_append_sheet(wb, ws, 'Prüfergebnis');
  return X().write(wb, { bookType: 'xlsx', type: 'array' });
}

// Datei an den Betrachter übergeben. Gibt 'saved' | 'declined' | 'unavailable' zurück.
export async function saveFile(filename, data) {
  let dl = null;
  try { dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null; } catch { dl = null; }
  if (dl) {
    try { await dl.save({ filename, data: new Blob([data]) }); return 'saved'; }
    catch (e) { return e && e.code === 'declined' ? 'declined' : 'unavailable'; }
  }
  if (window.claude && window.claude.use) return 'unavailable';
  // Außerhalb von Claude (lokaler Test): normaler Browser-Download
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  a.download = filename; document.body.append(a); a.click(); a.remove();
  return 'saved';
}
