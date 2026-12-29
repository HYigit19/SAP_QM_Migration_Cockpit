// Übergabe an das SAP-Migrationscockpit (App „Daten migrieren“).
//
// Geladen wird mit dem SAP-Standard. Dieses Modul liest die Vorlage eines
// Migrationsobjekts (XML, „XML-Kalkulationstabelle 2003“), ordnet ihre
// Felder den Spalten des Cockpits zu und schreibt die Daten in die Vorlage.
//
// Aufbau eines Datenblatts der SAP-Vorlage (Zeilen 4 bis 6 sind ausgeblendet):
//   Zeile 4  Name der Struktur, z. B. S_PLKO
//   Zeile 5  technische Feldnamen
//   Zeile 6  Feldtyp, z. B. ETE;80;0;C;80;0  (… ; ABAP-Typ ; Länge ; Dezimalen)
//   Zeile 7  Feldgruppen
//   Zeile 8  Feldbezeichnung mit Erklärung, Pflichtfelder enden auf *
//   ab 9     Daten

import { TABLES, MODULES, LANGS, keyOf } from './schema.js';

const SS = 'urn:schemas-microsoft-com:office:spreadsheet';
const TYP = /^[A-Z0-9]{2,4};\d+;\d+;[A-Za-z0-9];\d+;\d+$/;

const attr = (el, name) => el.getAttributeNS(SS, name) || el.getAttribute('ss:' + name) || '';
const kids = (el, name) => [...el.children].filter((c) => c.localName === name);

// Zeilen eines Blatts als Liste {nr, cells: Map(spalte -> text)}; berücksichtigt ss:Index und verbundene Zellen.
function readRows(table, limit) {
  const out = [];
  let nr = 0;
  for (const row of kids(table, 'Row')) {
    nr = attr(row, 'Index') ? Number(attr(row, 'Index')) : nr + 1;
    if (out.length < limit) {
      const cells = new Map();
      let col = 0;
      for (const cell of kids(row, 'Cell')) {
        col = attr(cell, 'Index') ? Number(attr(cell, 'Index')) : col + 1;
        const data = kids(cell, 'Data')[0];
        const text = data ? data.textContent : '';
        const span = Number(attr(cell, 'MergeAcross') || 0);
        for (let i = 0; i <= span; i++) if (text) cells.set(col + i, text);
        col += span;
      }
      out.push({ nr, cells });
    }
  }
  return { rows: out, last: nr };
}

// Eine SAP-Vorlage lesen. Wirft einen Fehler mit verständlichem Text, wenn die Datei keine ist.
export function parseTemplate(xml) {
  if (!/<Workbook[\s>]/.test(xml.slice(0, 4000))) throw new Error('Die Datei ist keine XML-Vorlage aus „Daten migrieren“. Erwartet wird die Vorlage im Format XML.');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('Die Datei lässt sich nicht als XML lesen.');
  const sheets = [];
  let title = '', version = '';
  const all = [...doc.getElementsByTagNameNS(SS, 'Worksheet')];
  all.forEach((ws, index) => {
    const table = kids(ws, 'Table')[0];
    if (!table) return;
    const { rows, last } = readRows(table, 14);
    const t = rows.findIndex((r) => { const v = [...r.cells.values()]; return v.length && v.every((x) => TYP.test(x.trim())); });
    if (t < 2) return; // kein Datenblatt (Einführung, Feldliste)
    const typen = rows[t], namen = rows[t - 1], struktur = rows[t - 2];
    const gruppen = rows[t + 1], texte = rows[t + 2];
    if (!title && rows[0]) { const v = [...rows[0].cells.values()][0] || ''; title = v.includes(':') ? v.slice(v.indexOf(':') + 1).trim() : v.trim(); }
    if (!version && rows[1]) version = ([...rows[1].cells.values()][0] || '').replace(/\s*©.*$/, '').trim();
    const fields = [];
    for (const [col, name] of [...namen.cells].sort((a, b) => a[0] - b[0])) {
      const spec = (typen.cells.get(col) || '').trim().split(';');
      const raw = texte ? texte.cells.get(col) || '' : '';
      const zeile1 = raw.split('\n')[0].trim();
      fields.push({
        col, name: name.trim(), kind: spec[3] || 'C', len: Number(spec[4] || spec[1] || 0), dec: Number(spec[5] || spec[2] || 0),
        group: gruppen ? gruppen.cells.get(col) || '' : '',
        label: zeile1.replace(/\*\s*$/, '').trim() || name.trim(), req: /\*\s*$/.test(zeile1),
        help: raw.split('\n').slice(1).join('\n').trim(),
      });
    }
    if (!fields.length) return;
    sheets.push({
      index, name: attr(ws, 'Name'), structure: ([...struktur.cells.values()][0] || '').trim(),
      fields, dataStart: (texte ? texte.nr : typen.nr + 2) + 1, last: Math.max(last, texte ? texte.nr : typen.nr),
    });
  });
  if (!sheets.length) throw new Error('In der Datei wurde kein Datenblatt einer SAP-Vorlage gefunden. Erwartet wird die XML-Vorlage, die „Daten migrieren“ je Migrationsobjekt zum Herunterladen anbietet.');
  const prop = doc.getElementsByTagNameNS('urn:schemas-microsoft-com:office:office', 'Title')[0];
  const id = (prop && prop.textContent.trim()) || title;
  return { title: title || id, version, id, key: id.replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 80) || 'vorlage', sheets, worksheets: all.length };
}

// ---------------------------------------------------------------- Quellen aus dem Cockpit

// Vorfahren einer Tabelle (Vorgang -> Plankopf), nächster zuerst
function ahnen(table) {
  const out = [];
  for (let t = table; t.parent; t = TABLES[t.parent.table]) out.push({ table: TABLES[t.parent.table], via: t });
  return out;
}

// Alle wählbaren Quellen: je Tabelle eine Zeile je Datensatz; bei Tabellen mit Kurztext zusätzlich je Sprache.
export function sources() {
  const out = [];
  for (const m of MODULES) for (const t of m.tables) {
    out.push({ id: t.id, label: `${t.title}`, group: m.title, table: t, mode: 'satz' });
    if (t.text) {
      out.push({ id: t.id + '#tx', label: `${t.title}: Texte je Sprache`, group: m.title, table: t, mode: 'tx' });
      out.push({ id: t.id + '#txo', label: `${t.title}: nur Übersetzungen`, group: m.title, table: t, mode: 'txo' });
    }
  }
  return out;
}
export const sourceById = (id) => sources().find((s) => s.id === id);

// Spalten, die eine Quelle anbietet: [{id, label, sap, group}]
export function sourceColumns(src) {
  const out = [];
  if (src.mode !== 'satz') {
    out.push({ id: '@sprache', label: 'Sprache des Textes', sap: 'SPRACHE', group: 'Text je Sprache' });
    out.push({ id: '@text', label: 'Kurztext in dieser Sprache', sap: 'KURZTEXT', group: 'Text je Sprache' });
  }
  for (const c of src.table.columns) out.push({ id: c.key, label: c.label, sap: c.sap, group: src.table.title, col: c });
  for (const a of ahnen(src.table)) for (const c of a.table.columns) {
    if (src.table.columns.some((x) => x.key === c.key)) continue;
    if (out.some((x) => x.id.endsWith('.' + c.key))) continue;
    out.push({ id: `${a.table.id}.${c.key}`, label: c.label, sap: c.sap, group: `aus ${a.table.title}`, col: c });
  }
  return out;
}

// Zeilen einer Quelle. rowsOf(tableId) liefert den Bestand, textsOf(tableId,row) die Texte je Sprache.
export function sourceRows(src, { rowsOf, textsOf, filter = () => true }) {
  const t = src.table;
  const index = new Map();
  const lookup = (table, row, map) => {
    if (!index.has(table.id)) index.set(table.id, new Map(rowsOf(table.id).map((r) => [keyOf(table, r), r])));
    const probe = {}; for (const [k, own] of Object.entries(map)) probe[k] = row[own];
    return index.get(table.id).get(keyOf(table, probe));
  };
  const base = rowsOf(t.id).filter(filter)
    .sort((a, b) => keyOf(t, a).localeCompare(keyOf(t, b), 'de', { numeric: true }))
    .map((row) => {
      const r = { ...row };
      let cur = row, tab = t;
      while (tab.parent && cur) {
        const p = lookup(TABLES[tab.parent.table], cur, tab.parent.map);
        if (p) for (const [k, v] of Object.entries(p)) if (!(`${tab.parent.table}.${k}` in r)) r[`${tab.parent.table}.${k}`] = v;
        cur = p; tab = TABLES[tab.parent.table];
      }
      // Vorgabe vom Vorgang: Stichprobenverfahren gilt für Merkmale ohne eigenen Eintrag
      if (t.id === 'pp_merkmale' && !r.stichprobenverfahren && r['pp_vorgaenge.stichprobenverfahren']) r.stichprobenverfahren = r['pp_vorgaenge.stichprobenverfahren'];
      return r;
    });
  if (src.mode === 'satz') return base;
  const out = [];
  for (const r of base) {
    const texte = textsOf(t.id, r);
    const grund = r.sprache || 'DE';
    const sprachen = Object.keys(texte).sort((a, b) => (a === grund ? -1 : b === grund ? 1 : a.localeCompare(b)));
    for (const l of sprachen) {
      if (src.mode === 'txo' && l === grund) continue;
      out.push({ ...r, '@sprache': l, '@text': texte[l] });
    }
  }
  return out;
}

// ---------------------------------------------------------------- Zuordnung

const norm = (s) => String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '');
const sapName = (c) => (c.sap || '').split('-').pop().toUpperCase();
const SPRACHFELD = /^(SPRAS|SPRACHE|LANGU|LANGUAGE|LANGU_ISO|SPRAS_ISO)$/;

function treffer(field, cols) {
  return cols.find((c) => sapName(c) === field.name.toUpperCase())
    || cols.find((c) => norm(c.label) && norm(c.label) === norm(field.label));
}

// Vorschlag für eine Vorlage: je Blatt die Quelle mit den meisten Treffern, je Feld die passende Spalte.
export function suggest(tpl) {
  const all = sources();
  const sheets = tpl.sheets.map((sh) => {
    let best = null;
    for (const src of all.filter((s) => s.mode === 'satz')) {
      const own = sourceColumns(src).filter((c) => !c.id.includes('.'));
      const n = sh.fields.filter((f) => treffer(f, own)).length;
      if (n >= 2 && (!best || n > best.n)) best = { src, n };
    }
    if (!best) return { name: sh.name, source: '', fields: [] };
    const tx = best.src.table.text && sh.fields.some((f) => SPRACHFELD.test(f.name.toUpperCase())) && sh.fields.length <= best.src.table.key.length + 3;
    const src = tx ? sourceById(best.src.table.id + '#tx') : best.src;
    return { name: sh.name, source: src.id, fields: suggestFields(sh, src) };
  });
  return { sheets };
}

export function suggestFields(sh, src) {
  const cols = sourceColumns(src);
  const out = [];
  for (const f of sh.fields) {
    let hit = null;
    if (src.mode !== 'satz') {
      if (SPRACHFELD.test(f.name.toUpperCase())) hit = cols[0];
      else if (/TEXT/.test(f.name.toUpperCase()) && !/LANG|LTEXT/.test(f.name.toUpperCase())) hit = cols[1];
    }
    hit = hit || treffer(f, cols.filter((c) => !c.id.includes('.'))) || treffer(f, cols);
    if (hit) out.push({ f: f.name, col: hit.id, fix: '', map: '' });
  }
  return out;
}

export const sheetMap = (mapping, name) => mapping.sheets.find((s) => s.name === name);
export const fieldMap = (sm, name) => (sm ? sm.fields.find((x) => x.f === name) : null);

// Umsetzung „QN=X; QL=; *=…“ anwenden. Ohne Treffer bleibt der Wert, außer es gibt * als Auffangwert.
export function umsetzen(regel, wert) {
  if (!regel || !regel.trim()) return wert;
  let rest;
  for (const teil of regel.split(';')) {
    const i = teil.indexOf('=');
    if (i < 0) continue;
    const von = teil.slice(0, i).trim(), nach = teil.slice(i + 1).trim();
    if (von === '*') { rest = nach; continue; }
    if (von.toUpperCase() === String(wert == null ? '' : wert).toUpperCase()) return nach;
  }
  return rest === undefined ? wert : rest;
}

const ZAHL = 'PIFbs8ae';
const istIso = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

// Wert einer Zelle für ein Feld der Vorlage: {v, type} mit type String | Number | DateTime
export function cellFor(field, fm, row) {
  if (!fm || !fm.col) return { v: '', type: 'String' };
  let v = fm.col === '@fix' ? fm.fix : row[fm.col];
  if (v == null) v = '';
  if (fm.col !== '@fix') v = umsetzen(fm.map, v);
  if (v === '') return { v: '', type: 'String' };
  if (field.kind === 'D' && istIso(v)) return { v, type: 'DateTime' };
  if (ZAHL.includes(field.kind) && v !== '' && isFinite(Number(v))) return { v: Number(v), type: 'Number' };
  if (istIso(v)) v = `${v.slice(8, 10)}.${v.slice(5, 7)}.${v.slice(0, 4)}`;
  return { v: String(v), type: 'String' };
}

// Alle Blätter füllen: {sheets: [{name, rows: [[cell…]], count}], issues: [{sheet, field, kind, n}]}
export function buildRows(tpl, mapping, data) {
  const sheets = [], issues = [];
  for (const sh of tpl.sheets) {
    const sm = sheetMap(mapping, sh.name);
    const src = sm && sm.source ? sourceById(sm.source) : null;
    if (!src) { sheets.push({ name: sh.name, rows: [], source: null }); continue; }
    const rows = sourceRows(src, data);
    const out = rows.map((r) => sh.fields.map((f) => cellFor(f, fieldMap(sm, f.name), r)));
    sh.fields.forEach((f, i) => {
      const fm = fieldMap(sm, f.name);
      const mapped = fm && fm.col;
      if (f.req && !mapped) issues.push({ sheet: sh.name, field: f, kind: 'offen', n: rows.length });
      if (!mapped || !rows.length) return;
      const leer = out.filter((r) => r[i].v === '').length;
      if (f.req && leer) issues.push({ sheet: sh.name, field: f, kind: 'leer', n: leer });
      const lang = f.len ? out.filter((r) => r[i].type === 'String' && r[i].v.length > f.len).length : 0;
      if (lang) issues.push({ sheet: sh.name, field: f, kind: 'lang', n: lang });
    });
    sheets.push({ name: sh.name, rows: out, source: src });
  }
  return { sheets, issues };
}

// ---------------------------------------------------------------- Vorlage füllen

const esc = (s) => String(s).replace(/[^\x09\x0A\x0D\x20-\uD7FF\uE000-\uFFFD]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\r?\n/g, '&#10;');

function rowXml(fields, cells, index) {
  let s = index ? `   <Row ss:Index="${index}">\n` : '   <Row>\n';
  let next = 1;
  fields.forEach((f, i) => {
    const c = cells[i];
    if (c.v === '') return;
    const pos = f.col === next ? '' : ` ss:Index="${f.col}"`;
    const wert = c.type === 'DateTime' ? `${c.v}T00:00:00.000` : esc(c.v);
    s += `    <Cell${pos}><Data ss:Type="${c.type}">${wert}</Data></Cell>\n`;
    next = f.col + 1;
  });
  return s + '   </Row>\n';
}

// Die Daten in den Text der Vorlage einfügen; alles andere bleibt Zeichen für Zeichen erhalten.
export function fillTemplate(xml, tpl, built) {
  const marks = [...xml.matchAll(/<Worksheet\b/g)].map((m) => m.index);
  if (marks.length !== tpl.worksheets) throw new Error('Die Vorlage hat sich seit dem Einlesen geändert. Bitte erneut wählen.');
  let out = '', pos = 0;
  for (const sh of tpl.sheets) {
    const b = built.sheets.find((x) => x.name === sh.name);
    if (!b || !b.rows.length) continue;
    const start = marks[sh.index];
    const end = sh.index + 1 < marks.length ? marks[sh.index + 1] : xml.length;
    let teil = xml.slice(start, end);
    const zu = teil.indexOf('</Table>');
    if (zu < 0) throw new Error(`Im Blatt „${sh.name}“ fehlt die Tabelle.`);
    const rows = b.rows.map((cells, i) => rowXml(sh.fields, cells, i === 0 ? sh.last + 1 : 0)).join('');
    // Einrückung vor </Table> behalten
    const vor = teil.slice(0, zu).replace(/[ \t]*$/, '');
    teil = vor + rows + '  ' + teil.slice(zu);
    teil = teil.replace(/(<Table\b[^>]*?ss:ExpandedRowCount=")(\d+)(")/, (m, a, n, c) => a + (sh.last + b.rows.length) + c);
    out += xml.slice(pos, start) + teil;
    pos = end;
  }
  return out + xml.slice(pos);
}

export const langName = (l) => LANGS[l] || l;
