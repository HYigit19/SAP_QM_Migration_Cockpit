// Prüfung der hochgeladenen Zeilen gegen die Strukturdefinition.
// Kennt weder Excel noch die Oberfläche: bekommt Rohzeilen, gibt
// bereinigte Zeilen und Meldungen zurück.

import { LANGS, TABLES, MODULES, keyOf, txLabel } from './schema.js';

const leer = (v) => v === '' || v == null;
const LANG_BY_NAME = Object.fromEntries(Object.entries(LANGS).map(([k, v]) => [v.toLowerCase(), k]));
const pad2 = (n) => String(n).padStart(2, '0');

function datum(v) {
  if (v instanceof Date && !isNaN(v)) return `${v.getFullYear()}-${pad2(v.getMonth() + 1)}-${pad2(v.getDate())}`;
  if (typeof v === 'number' && isFinite(v) && v > 59 && v < 2958466) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000); // Excel-Tageszahl
    return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (m) return gueltig(+m[3], +m[2], +m[1]);
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return gueltig(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return gueltig(+m[1], +m[2], +m[3]);
  return null;
}
function gueltig(y, mo, d) {
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${pad2(mo)}-${pad2(d)}`;
}

function zahl(v) {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  let s = String(v).trim().replace(/\s/g, '');
  if (!s) return null;
  const komma = s.lastIndexOf(','), punkt = s.lastIndexOf('.');
  if (komma > -1 && punkt > -1) s = komma > punkt ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (komma > -1) s = s.replace(',', '.');
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  return Number(s);
}

// Einen Zellwert in das Format der Spalte bringen. Gibt {v} oder {err} zurück.
export function normalize(col, raw) {
  if (raw == null) raw = '';
  if (typeof raw === 'string') raw = raw.trim();
  if (raw === '') return { v: '' };
  let v;
  switch (col.type) {
    case 'num': {
      v = zahl(raw);
      if (v == null) return { err: 'ist keine Zahl' };
      return { v };
    }
    case 'int': {
      v = zahl(raw);
      if (v == null || !Number.isInteger(v) || v < 0) return { err: 'ist keine ganze Zahl' };
      return { v };
    }
    case 'date': {
      v = datum(raw);
      if (!v) return { err: 'ist kein Datum (erwartet TT.MM.JJJJ)' };
      return { v };
    }
    case 'flag': {
      const s = String(raw).toLowerCase();
      if (['x', 'ja', 'j', 'true', '1', 'yes', 'y'].includes(s)) return { v: 'X' };
      if (['nein', 'n', 'false', '0', 'no', '-'].includes(s)) return { v: '' };
      return { err: 'erwartet X oder leer' };
    }
    case 'lang': {
      const s = String(raw);
      v = LANG_BY_NAME[s.toLowerCase()] || s.toUpperCase();
      if (!/^[A-Z]{2}$/.test(v)) return { err: 'ist kein zweistelliger Sprachschlüssel' };
      return { v };
    }
    case 'key': {
      v = typeof raw === 'number' ? String(Number.isInteger(raw) ? raw : raw) : String(raw);
      v = v.toUpperCase();
      if (col.pad && /^\d+$/.test(v)) v = v.padStart(col.pad, '0');
      break;
    }
    default:
      v = String(raw);
  }
  if (col.values) {
    const hit = Object.keys(col.values).find((k) => k.toUpperCase() === v.toUpperCase())
      || Object.keys(col.values).find((k) => col.values[k].toLowerCase() === v.toLowerCase());
    if (hit == null) return { err: `„${v}“ ist nicht erlaubt (${Object.keys(col.values).join(', ')})` };
    v = hit;
  }
  if (col.len && v.length > col.len) return { err: `ist mit ${v.length} Zeichen zu lang (höchstens ${col.len})` };
  return { v };
}

// Nachschlagen, ob es zu einer Feldkombination einen Datensatz gibt.
// rowsOf(tableId) liefert alle bekannten Zeilen (Bestand + gültige aus dem Upload).
function makeLookup(rowsOf) {
  const cache = new Map();
  return (tableId, fields, values) => {
    const id = tableId + '#' + fields.join(',');
    let set = cache.get(id);
    if (!set) {
      set = new Set();
      for (const r of rowsOf(tableId)) set.add(fields.map((f) => r[f] ?? '').join('|'));
      cache.set(id, set);
    }
    return set.has(values.join('|'));
  };
}

function checkRef(ref, row, has) {
  if (ref.when && !ref.when(row)) return true;
  const pairs = Object.entries(ref.map).filter(([child]) => !(ref.optional || []).includes(child) || !leer(row[child]));
  if (pairs.some(([child]) => leer(row[child]))) return true; // unvollständig: Pflichtfeldprüfung meldet das
  return has(ref.table, pairs.map(([, p]) => p), pairs.map(([c]) => row[c]));
}

/**
 * @param mod     Moduldefinition
 * @param parsed  { [tableId]: { rows: [{_row, ...Rohwerte}], missing: [labels] } }
 * @param bestand (tableId) => Iterable der bereits gespeicherten Zeilen
 */
export function validateUpload(mod, parsed, bestand) {
  const issues = [];
  const result = {};
  const gueltige = {}; // tableId -> gültige Zeilen dieses Uploads
  const rowsOf = (tableId) => {
    const out = [...bestand(tableId)];
    if (gueltige[tableId]) out.push(...gueltige[tableId]);
    return out;
  };

  for (const table of mod.upload) {
    const p = parsed[table.id];
    if (!p) continue;
    const res = (result[table.id] = { table, rows: [], total: p.rows.length, ok: 0, err: 0, warn: 0, neu: 0, ersetzt: 0 });
    const add = (row, level, field, msg) => {
      const c = table.columns.find((x) => x.key === field);
      issues.push({ table: table.id, sheet: table.sheet, row: row._row, field: c ? c.label : field, level, msg });
      row._lv = level === 'error' ? 'error' : row._lv || 'warn';
    };
    for (const lang of p.txLangs || []) {
      if (!LANGS[lang]) issues.push({ table: table.id, sheet: table.sheet, row: 1, field: txLabel(lang), level: 'warn', msg: `Sprachschlüssel ${lang} ist nicht in der Sprachliste` });
    }
    for (const label of p.missing || []) {
      issues.push({ table: table.id, sheet: table.sheet, row: 1, field: label, level: 'error', msg: `Pflichtspalte „${label}“ fehlt im Blatt` });
    }

    const has = makeLookup(rowsOf); // Eltern und Verweise: Stand vor dieser Tabelle
    const bekannt = new Set();
    for (const r of bestand(table.id)) bekannt.add(keyOf(table, r));
    const gesehen = new Map();
    const clean = [];

    for (const raw of p.rows) {
      const row = { _row: raw._row };
      for (const c of table.columns) {
        const n = normalize(c, raw[c.key]);
        if (n.err) { row[c.key] = ''; add(row, 'error', c.key, `${c.label} ${n.err}`); continue; }
        let v = n.v;
        if (leer(v) && c.def != null) v = c.def;
        row[c.key] = v;
        if (leer(v) && c.req && !(p.missing || []).includes(c.label)) add(row, 'error', c.key, `${c.label} fehlt`);
        if (c.type === 'lang' && !leer(v) && !LANGS[v]) add(row, 'warn', c.key, `Sprachschlüssel ${v} ist nicht in der Sprachliste`);
      }
      // Übersetzungsspalten: je Sprache ein Text, gleiche Länge wie der Kurztext
      if (table.text && raw._tx) {
        const tc = table.columns.find((x) => x.key === table.text);
        const tx = {};
        for (const [lang, val] of Object.entries(raw._tx)) {
          const v = val == null ? '' : String(val).trim();
          if (!v) continue;
          if (tc.len && v.length > tc.len) { add(row, 'error', txLabel(lang), `${txLabel(lang)} ist mit ${v.length} Zeichen zu lang (höchstens ${tc.len})`); continue; }
          if (lang === (row.sprache || 'DE')) { add(row, 'warn', txLabel(lang), `${txLabel(lang)} wird nicht übernommen: ${lang} ist schon die Sprache des Kurztextes`); continue; }
          tx[lang] = v;
        }
        if (Object.keys(tx).length) row.tx = tx;
      }
      if ((p.missing || []).length) row._lv = 'error';
      for (const rule of table.rules || []) for (const m of rule(row)) add(row, m.level, m.field, m.msg);

      const key = keyOf(table, row);
      if (gesehen.has(key) && row._lv !== 'error') add(row, 'error', table.key[table.key.length - 1], `Schlüssel doppelt, bereits in Zeile ${gesehen.get(key)}`);
      else gesehen.set(key, row._row);
      clean.push(row);
    }

    // Übergeordnete Datensätze und Verweise
    for (const row of clean) {
      if (row._lv === 'error') continue;
      if (table.parent) {
        const pt = TABLES[table.parent.table];
        const fields = Object.values(table.parent.map), vals = Object.keys(table.parent.map).map((f) => row[f]);
        if (!has(pt.id, fields, vals))
          add(row, 'error', Object.keys(table.parent.map).pop(), `${pt.one} ${vals.join(' / ')} ist weder im Cockpit noch in dieser Datei vorhanden`);
      }
      if (row._lv === 'error') continue;
      for (const ref of table.refs || []) {
        if (!checkRef(ref, row, has)) {
          const vals = Object.keys(ref.map).map((f) => row[f]).filter((v) => !leer(v)).join(' / ');
          add(row, 'warn', Object.keys(ref.map).pop(), `${ref.label} ${vals} ist nicht im Cockpit. In SAP muss der Datensatz schon vorhanden sein`);
        }
      }
    }

    gueltige[table.id] = [];
    for (const row of clean) {
      if (row._lv === 'error') { res.err++; }
      else {
        if (row._lv === 'warn') res.warn++;
        res.ok++;
        if (bekannt.has(keyOf(table, row))) res.ersetzt++; else res.neu++;
        gueltige[table.id].push(row);
      }
      res.rows.push(row);
    }
    if (p.missing && p.missing.length && !p.rows.length) res.err = 1;
  }

  const sum = { total: 0, ok: 0, err: 0, warn: 0 };
  for (const r of Object.values(result)) { sum.total += r.total; sum.ok += r.ok; sum.err += r.err; sum.warn += r.warn; }
  issues.sort((a, b) => (a.level === b.level ? 0 : a.level === 'error' ? -1 : 1));
  return { tables: result, issues, sum };
}

// Gültige Zeilen ohne Hilfsfelder und ohne leere Felder, bereit zum Speichern.
export function rowsToStore(result) {
  const out = {};
  for (const [id, res] of Object.entries(result.tables)) {
    const rows = res.rows.filter((r) => r._lv !== 'error').map((r) => {
      const o = {};
      for (const [k, v] of Object.entries(r)) if (k[0] !== '_' && !leer(v)) o[k] = v;
      return o;
    });
    if (rows.length) out[id] = rows;
  }
  return out;
}

// Prüfhinweise über den gesamten Bestand: offene Verweise zwischen den Modulen
// und Prüfpläne, denen eine Stufe fehlt.
export function crossCheck(rowsOf) {
  const has = makeLookup(rowsOf);
  const hints = [];
  for (const mod of MODULES) {
    for (const table of mod.tables) {
      for (const ref of table.refs || []) {
        const offen = new Set();
        for (const row of rowsOf(table.id)) {
          if (!checkRef(ref, row, has)) offen.add(Object.keys(ref.map).map((f) => row[f]).filter((v) => !leer(v)).join(' / '));
        }
        if (offen.size) hints.push({ module: mod.id, table: table.id, ref: ref.table, label: ref.label, source: table.title, values: [...offen].sort() });
      }
    }
  }
  return hints;
}
