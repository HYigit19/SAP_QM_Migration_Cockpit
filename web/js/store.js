// Datenhaltung des Cockpits.
//
// Jeder Excel-Upload wird als ein Import gespeichert: ein kleiner Eintrag
// in "imports" und die Zeilen in Paketen in "chunks" (ein Dokument darf
// höchstens 256 KiB groß sein, die Datenbank höchstens 25.000 Dokumente
// halten, darum Pakete statt ein Dokument je Zeile).
//
// Der Bestand entsteht, indem alle Importe in zeitlicher Reihenfolge
// übereinandergelegt werden: eine später hochgeladene Zeile mit demselben
// Schlüssel ersetzt die frühere.
//
// Ohne Datenbank (Vorschau, nicht angemeldet) läuft alles im Arbeitsspeicher.

import { TABLES, keyOf } from './schema.js';
import { rootOf } from './ladedatei.js';

const CHUNK_BYTES = 150 * 1024;
const enc = new TextEncoder();

// Zeilen je Tabelle in Pakete unter der Größengrenze teilen.
export function makeChunks(rowsByTable) {
  const chunks = [];
  for (const [t, rows] of Object.entries(rowsByTable)) {
    let cur = [], size = 0;
    for (const r of rows) {
      const b = enc.encode(JSON.stringify(r)).length + 1;
      if (cur.length && size + b > CHUNK_BYTES) { chunks.push({ t, rows: cur }); cur = []; size = 0; }
      cur.push(r); size += b;
    }
    if (cur.length) chunks.push({ t, rows: cur });
  }
  return chunks;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function retry(fn) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      const transient = e && (e.code === 'unavailable' || e.code === 'resource_exhausted');
      if (!transient || i >= 4) throw e;
      await wait(800 * 2 ** i + Math.random() * 400);
    }
  }
}

export function fehlertext(e) {
  if (e && e.code === 'quota_exceeded') return 'Der Speicher des Cockpits ist voll. Ältere Importe im Protokoll löschen und erneut versuchen.';
  if (e && e.code === 'invalid_argument') return 'Speichern wurde abgelehnt. Vermutlich fehlt dir das Schreibrecht für dieses Cockpit.';
  if (e && e.code === 'revoked') return 'Die Verbindung zum Speicher ist getrennt. Seite neu öffnen.';
  return 'Der Speicher ist gerade nicht erreichbar. Bitte in einem Moment erneut versuchen.';
}

export const store = {
  mode: 'laden',        // laden | db | lokal
  stale: false,         // Daten konnten noch nicht bestätigt werden
  imports: [],          // nach Zeit aufsteigend
  tables: {},           // tableId -> Map(key -> row)
  texts: {},            // tableId -> Map(key -> {SPRACHE: text})
  results: [],          // eingelesene Ergebnisdateien aus SAP, nach Zeit aufsteigend
  sap: new Map(),       // "tabelle|schlüssel" des Kopfsatzes -> {s, m, ts, mode}
  _res: new Map(), _resLoading: new Set(),
  _db: null, _chunks: new Map(), _subs: new Set(), _loading: new Set(), _version: 0,

  subscribe(fn) { this._subs.add(fn); return () => this._subs.delete(fn); },
  _emit() { this._version++; for (const fn of this._subs) fn(); },

  async init() {
    let db = null;
    try { db = window.claude && window.claude.use ? await window.claude.use('db') : null; } catch { db = null; }
    if (!db) { this.mode = 'lokal'; this._rebuild(); return; }
    this._db = db;
    const timer = setTimeout(() => { if (this.mode === 'laden') { this.stale = true; this._emit(); } }, 10000);
    db.collection('imports').onSnapshot((snap) => {
      if (!snap.metadata.fromCache) { clearTimeout(timer); this.stale = false; }
      this._onImports(snap.docs.map((d) => ({ id: d.id, ...d.data() })), !snap.metadata.fromCache);
    }, () => { clearTimeout(timer); this.mode = 'db'; this.stale = true; this._emit(); });
    db.collection('sapres').onSnapshot((snap) => {
      this._onResults(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, () => {});
  },

  async _onResults(list) {
    list = list.filter((r) => typeof r.chunks === 'number');
    list.sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));
    this.results = list;
    const fehlend = list.filter((r) => !this._res.has(r.id) && !this._resLoading.has(r.id));
    for (const r of fehlend) this._resLoading.add(r.id);
    await Promise.all(fehlend.map(async (r) => {
      try {
        const out = [];
        for (let n = 0; n < r.chunks; n++) {
          const s = await retry(() => this._db.doc(`sapreschunks/${r.id}_${n}`).get());
          if (s.exists) out.push(...(s.data().rows || []));
        }
        this._res.set(r.id, out);
      } catch { /* nächster Snapshot versucht es erneut */ }
      this._resLoading.delete(r.id);
    }));
    this._rebuild();
  },

  async _onImports(list, sicher) {
    list = list.filter((i) => typeof i.chunks === 'number');
    list.sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));
    this.imports = list;
    const fehlend = list.filter((i) => !this._chunks.has(i.id) && !this._loading.has(i.id));
    for (const i of fehlend) this._loading.add(i.id);
    await Promise.all(fehlend.map((i) => this._loadChunks(i)));
    if (sicher || list.length) this.mode = 'db';
    this._rebuild();
  },

  async _loadChunks(imp) {
    try {
      const out = [];
      for (let n = 0; n < imp.chunks; n += 4) {
        const part = await Promise.all([0, 1, 2, 3].filter((k) => n + k < imp.chunks)
          .map((k) => retry(() => this._db.doc(`chunks/${imp.id}_${n + k}`).get())));
        for (const s of part) if (s.exists) out.push(s.data());
      }
      this._chunks.set(imp.id, out);
    } catch { /* bleibt unvollständig; nächster Snapshot versucht es erneut */ }
    this._loading.delete(imp.id);
  },

  _rebuild() {
    const tables = {}, texts = {};
    for (const id of Object.keys(TABLES)) { tables[id] = new Map(); texts[id] = new Map(); }
    for (const imp of this.imports) {
      for (const ch of this._chunks.get(imp.id) || []) {
        const table = TABLES[ch.t];
        if (!table) continue;
        for (const r of ch.rows) tables[ch.t].set(keyOf(table, r), { ...r, _imp: imp.id, _t: ch.t });
      }
    }
    // Texte je Datensatz und Sprache: Grundsprache aus der Zeile, weitere aus den Übersetzungsspalten
    for (const table of Object.values(TABLES)) {
      if (!table.text) continue;
      for (const [k, r] of tables[table.id]) {
        const t = { ...(r.tx || {}) };
        if (r[table.text]) t[r.sprache || 'DE'] = r[table.text];
        if (Object.keys(t).length) texts[table.id].set(k, t);
      }
    }
    // Stand je Kopfsatz aus den Ergebnisdateien: die spätere Datei gilt; ein Testlauf
    // nimmt einem angelegten Datensatz den Stand nicht wieder weg.
    const sap = new Map();
    for (const res of this.results) {
      for (const r of this._res.get(res.id) || []) {
        const id = r.t + '|' + r.k, alt = sap.get(id);
        if (alt && (alt.s === 'S' || alt.s === 'V') && r.s !== 'S' && r.s !== 'V') continue;
        sap.set(id, { s: r.s, m: r.m, ts: res.ts, mode: res.mode });
      }
    }
    this.tables = tables; this.texts = texts; this.sap = sap;
    this._emit();
  },

  rows(tableId) { return this.tables[tableId] ? [...this.tables[tableId].values()] : []; },
  count(tableId) { return this.tables[tableId] ? this.tables[tableId].size : 0; },
  importById(id) { return this.imports.find((i) => i.id === id); },
  textsOf(tableId, row) { return (this.texts[tableId] && this.texts[tableId].get(keyOf(TABLES[tableId], row))) || {}; },
  // Alle Sprachen, die im Bestand vorkommen, DE zuerst
  languages() {
    const set = new Set();
    for (const m of Object.values(this.texts)) for (const t of m.values()) for (const l of Object.keys(t)) set.add(l);
    return [...set].sort((a, b) => (a === 'DE' ? -1 : b === 'DE' ? 1 : a.localeCompare(b)));
  },

  // Einen geprüften Upload speichern. meta: {module, file, demo, skipped, warn}
  async addImport(meta, rowsByTable, onProgress = () => {}) {
    const id = 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const chunks = makeChunks(rowsByTable);
    const counts = {};
    for (const [t, rows] of Object.entries(rowsByTable)) counts[t] = rows.length;
    const imp = { ...meta, ts: new Date().toISOString(), tables: counts, chunks: chunks.length, sap: 'offen' };
    if (this._db) {
      let done = 0;
      try {
        for (const [n, ch] of chunks.entries()) {
          await retry(() => this._db.doc(`chunks/${id}_${n}`).set({ imp: id, n, t: ch.t, rows: ch.rows }));
          onProgress(++done / (chunks.length + 1));
        }
        this._chunks.set(id, chunks);
        await retry(() => this._db.doc(`imports/${id}`).set(imp));
        // sofort anzeigen; der nächste Snapshot bestätigt den Stand
        if (!this.importById(id)) { this.imports = [...this.imports, { id, ...imp }]; this._rebuild(); }
      } catch (e) {
        this._chunks.delete(id);
        for (let n = 0; n < done; n++) this._db.doc(`chunks/${id}_${n}`).delete().catch(() => {});
        throw e;
      }
    } else {
      this._chunks.set(id, chunks);
      this.imports = [...this.imports, { id, ...imp }];
      this._rebuild();
    }
    onProgress(1);
    return id;
  },

  async removeImport(id) {
    const imp = this.importById(id);
    if (!imp) return;
    if (this._db) {
      await retry(() => this._db.doc(`imports/${id}`).delete());
      for (let n = 0; n < imp.chunks; n++) await retry(() => this._db.doc(`chunks/${id}_${n}`).delete()).catch(() => {});
    }
    this._chunks.delete(id);
    this.imports = this.imports.filter((i) => i.id !== id);
    this._rebuild();
  },

  // Stand eines Datensatzes laut SAP: {s: S angelegt | V vorhanden | E Fehler | T Testlauf fehlerfrei, m, ts, mode} oder null.
  // Ein Ergebnis gilt nicht mehr, wenn die Zeile danach neu hochgeladen wurde.
  sapStateOf(row) {
    if (!row || !row._t || !this.sap.size) return null;
    const root = rootOf(row._t, row);
    const st = this.sap.get(root.table + '|' + root.key);
    if (!st) return null;
    const imp = this.importById(row._imp);
    return imp && imp.ts > st.ts ? null : st;
  },

  // Ergebnisdatei aus SAP speichern. res: Ergebnis von parseResult, file: Dateiname
  async addResult(file, res) {
    const id = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const chunks = makeChunks({ r: res.records });
    const meta = { ts: new Date().toISOString(), file, sapts: res.sapts, system: res.system, client: res.client, mode: res.mode,
      counts: res.counts, notes: res.notes.slice(0, 80).map((n) => ({ ...n, m: n.m.slice(0, 400) })), notesTotal: res.notes.length, chunks: chunks.length };
    if (this._db) {
      let done = 0;
      try {
        for (const [n, ch] of chunks.entries()) {
          await retry(() => this._db.doc(`sapreschunks/${id}_${n}`).set({ res: id, n, rows: ch.rows }));
          done++;
        }
        this._res.set(id, res.records);
        await retry(() => this._db.doc(`sapres/${id}`).set(meta));
      } catch (e) {
        this._res.delete(id);
        for (let n = 0; n < done; n++) this._db.doc(`sapreschunks/${id}_${n}`).delete().catch(() => {});
        throw e;
      }
    } else {
      this._res.set(id, res.records);
    }
    if (!this.results.find((r) => r.id === id)) { this.results = [...this.results, { id, ...meta }]; this._rebuild(); }
    return id;
  },

  async removeResult(id) {
    const res = this.results.find((r) => r.id === id);
    if (!res) return;
    if (this._db) {
      await retry(() => this._db.doc(`sapres/${id}`).delete());
      for (let n = 0; n < res.chunks; n++) await retry(() => this._db.doc(`sapreschunks/${id}_${n}`).delete()).catch(() => {});
    }
    this._res.delete(id);
    this.results = this.results.filter((r) => r.id !== id);
    this._rebuild();
  },

  // Zuordnung einer SAP-Vorlage (Blätter und Felder) je Migrationsobjekt
  _maps: new Map(),
  async loadSapMap(key) {
    if (this._db) {
      try {
        const snap = await retry(() => this._db.doc(`sapmap/${key}`).get());
        if (snap.exists) { const d = snap.data(); return { sheets: JSON.parse(JSON.stringify(d.sheets || [])), ts: d.ts }; }
        return snap.metadata && snap.metadata.fromCache ? undefined : null;
      } catch { return undefined; }   // undefined: Stand unbekannt
    }
    return this._maps.get(key) || null;
  },
  async saveSapMap(key, meta, mapping) {
    const doc = { ...meta, sheets: mapping.sheets, ts: new Date().toISOString() };
    if (this._db) await retry(() => this._db.doc(`sapmap/${key}`).set(doc));
    else this._maps.set(key, JSON.parse(JSON.stringify(doc)));
  },

  async setSap(id, sap) {
    if (this._db) await retry(() => this._db.doc(`imports/${id}`).update({ sap }));
    this.imports = this.imports.map((i) => (i.id === id ? { ...i, sap } : i));
    this._rebuild();
  },
};
