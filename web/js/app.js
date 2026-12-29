// SAP QM Migrationscockpit – Oberfläche
// Ansichten: Übersicht, fünf Module (Daten · Import · Excel-Struktur), Übergabe an SAP, Protokoll.

import { MODULES, TABLES, LANGS, moduleById, keyOf, txLabel } from './schema.js';
import { store, fehlertext } from './store.js';
import { readWorkbook, buildWorkbook, issuesWorkbook, saveFile, formatOf, txLangsFor } from './excel.js';
import { validateUpload, rowsToStore, crossCheck } from './validate.js';
import { DEMO, demoParsed } from './demo.js';
import { viewUebergabe } from './uebergabe.js';

// ---------------------------------------------------------------- Zustand
const ui = { route: 'uebersicht', mods: {} };   // übersteht ein Neuladen der Seite
const staging = {};                              // laufende Uploads je Modul (nicht gespeichert)
const PAGE = 50;

function ms(id) {
  const mod = moduleById(id);
  return (ui.mods[id] ||= { tab: 'daten', table: mod.stages ? 'plaene' : mod.main, q: '', page: 0, lang: 'DE', plan: null, struct: mod.tables[0].id });
}

// Beispielzeilen für alle Blätter der Datei eines Moduls
function demoRows(mod) {
  return Object.assign({}, ...MODULES.filter((m) => mod.upload.some((t) => t.module === m.id)).map((m) => DEMO[m.id]));
}

// ---------------------------------------------------------------- Helfer
const $ = (id) => document.getElementById(id);

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  const add = (c) => {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(add);
    else el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  };
  kids.forEach(add);
  return el;
}

const nf = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 6 });
const fmtDate = (iso) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : '');
const fmtTs = (iso) => {
  const d = new Date(iso);
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ', ' + d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
};
const leer = (v) => v === '' || v == null;
const chip = (text, kind = 'mute', title) => h('span', { class: 'chip chip-' + kind, title }, text);
const mono = (text) => h('span', { class: 'mono' }, text);
const natural = (a, b) => a.localeCompare(b, 'de', { numeric: true });
// In SAP angelegt: laut Ergebnisdatei der Transaktion ZQM_DATA_MIGRATION oder von Hand im Importprotokoll markiert
const inSap = (row) => {
  const i = store.importById(row._imp);
  if (i && i.sap === 'uebertragen') return true;
  const st = store.sapStateOf(row);
  return !!st && (st.s === 'S' || st.s === 'V');
};
const sorted = (tableId) => { const t = TABLES[tableId]; return store.rows(tableId).sort((a, b) => natural(keyOf(t, a), keyOf(t, b))); };

function toast(msg, kind = 'info') {
  const t = $('toast');
  t.textContent = msg; t.className = 'show ' + kind;
  clearTimeout(toast._t); toast._t = setTimeout(() => { t.className = ''; }, 5000);
}

function confirmDialog(title, text, okLabel) {
  return new Promise((resolve) => {
    const close = (v) => { host.replaceChildren(); resolve(v); };
    const host = $('dialog-host');
    const ok = h('button', { class: 'btn btn-danger', onclick: () => close(true) }, okLabel);
    host.replaceChildren(h('div', { class: 'overlay', onclick: (e) => { if (e.target.classList.contains('overlay')) close(false); } },
      h('div', { class: 'dialog', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': title, onkeydown: (e) => { if (e.key === 'Escape') close(false); } },
        h('h2', {}, title), h('p', {}, text),
        h('div', { class: 'dialog-actions' }, h('button', { class: 'btn', onclick: () => close(false) }, 'Abbrechen'), ok))));
    ok.focus();
  });
}

async function download(filename, data) {
  const r = await saveFile(filename, data);
  if (r === 'unavailable') toast('Herunterladen ist in dieser Ansicht nicht möglich. Das Cockpit direkt in Claude öffnen.', 'err');
}

function go(route) {
  ui.route = route;
  if (location.hash.slice(1) !== route) location.hash = route;
  render();
  $('view').scrollTop = 0; window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- Auswertungen über den Bestand
let memo = { v: -1 };
function stats() {
  if (memo.v === store._version) return memo;
  const by = (tableId, fields) => {
    const m = new Map();
    for (const r of sorted(tableId)) { const k = fields.map((f) => r[f]).join('|'); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
    return m;
  };
  const P = ['plangruppe', 'zaehler'];
  const vorg = by('pp_vorgaenge', P), merk = by('pp_merkmale', P), mat = by('pp_material', P);
  const merkJeVorgang = by('pp_merkmale', [...P, 'vorgang']);
  const plans = sorted('pp_kopf').map((k) => {
    const key = keyOf(TABLES.pp_kopf, k);
    return { key, kopf: k, vorgaenge: vorg.get(key) || [], merkmale: merk.get(key) || [], material: mat.get(key) || [] };
  });
  memo = { v: store._version, plans, merkJeVorgang, hints: crossCheck((t) => store.rows(t)), langs: store.languages() };
  return memo;
}

function tableOf(id) { return TABLES[id]; }
// Wozu ein Import gehört: die Module, deren Tabellen er enthält
function importLabel(i) {
  const mods = MODULES.filter((m) => m.tables.some((t) => i.tables && i.tables[t.id]));
  return mods.length ? mods.map((m) => m.title).join(' und ') : (moduleById(i.module) ? moduleById(i.module).title : i.module);
}
function moduleRows(mod) { return mod.tables.reduce((n, t) => n + store.count(t.id), 0); }

// ---------------------------------------------------------------- Rahmen
function renderNav() {
  const item = (route, label, extra, nr) => h('a', {
    href: '#' + route, class: 'nav-item' + (ui.route === route ? ' on' : ''), 'aria-current': ui.route === route ? 'page' : null,
    onclick: (e) => { e.preventDefault(); go(route); },
  }, nr ? h('span', { class: 'nav-nr' }, nr) : null, h('span', { class: 'nav-label' }, label), extra != null ? h('span', { class: 'nav-count' }, extra) : null);
  $('nav').replaceChildren(
    item('uebersicht', 'Übersicht'),
    h('div', { class: 'nav-group' }, 'Stammdaten in Ladereihenfolge'),
    ...MODULES.map((m) => item(m.id, m.title, store.count(m.main) ? nf.format(store.count(m.main)) : null, m.nr)),
    h('div', { class: 'nav-group' }, 'Laden und Nachweis'),
    item('uebergabe', 'Übergabe an SAP'),
    item('protokoll', 'Importprotokoll', store.imports.length || null),
  );
  $('side-foot').replaceChildren(
    h('div', { class: 'foot-title' }, h('span', { class: 'dot dot-ok' }), 'Laden mit ZQM_DATA_MIGRATION'),
    h('p', {}, 'Das Cockpit prüft die Stammdaten und erzeugt die Ladedatei. Angelegt wird in SAP mit der eigenen Transaktion; ihr Ergebnis liest das Cockpit wieder ein.'),
  );
}

function renderTop() {
  const mod = moduleById(ui.route);
  const title = mod ? mod.title : ui.route === 'protokoll' ? 'Importprotokoll' : ui.route === 'uebergabe' ? 'Übergabe an SAP' : 'Übersicht';
  let state;
  if (store.mode === 'laden') state = chip(store.stale ? 'Speicher noch nicht erreichbar' : 'Daten werden geladen …', store.stale ? 'warn' : 'mute');
  else if (store.mode === 'lokal') state = chip('Vorschau: Daten werden nicht gespeichert', 'warn', 'In dieser Ansicht steht kein Speicher zur Verfügung. Importe bleiben nur bis zum Schließen der Seite erhalten.');
  else state = store.stale ? chip('Stand möglicherweise veraltet', 'warn') : chip('Im Cockpit gespeichert', 'ok');
  $('top-state').replaceChildren(h('span', { class: 'crumb' }, 'SAP QM Migrationscockpit'), h('span', { class: 'crumb-sep' }, '/'), h('span', { class: 'crumb on' }, title), state);
}

// Bausteine für Ansichten in eigenen Dateien
const ctx = { h, chip, mono, nf, store, toast, fehlertext, saveFile, fmtTs, inSap, confirmDialog: (...a) => confirmDialog(...a), ui: () => ui, go: (r) => go(r), render: () => render() };

let paintList = null; // zeichnet nur die Liste der aktuellen Ansicht neu (Suche, Blättern)

function render() {
  renderNav(); renderTop();
  paintList = null;
  const mod = moduleById(ui.route);
  const view = mod ? viewModule(mod) : ui.route === 'protokoll' ? viewProtokoll() : ui.route === 'uebergabe' ? viewUebergabe(ctx) : viewUebersicht();
  $('view').replaceChildren(view);
}

// ---------------------------------------------------------------- Übersicht
function viewUebersicht() {
  const st = stats();
  const page = h('div', { class: 'page' });
  page.append(h('header', { class: 'page-head' },
    h('h1', {}, 'Übersicht'),
    h('p', {}, 'Stand der hochgeladenen QM-Stammdaten. Die Module sind in der Reihenfolge nummeriert, in der SAP sie braucht: Jedes baut auf den vorherigen auf.')));

  const hasDemo = store.imports.some((i) => i.demo);
  if (store.mode !== 'laden' && !store.imports.length) {
    page.append(h('div', { class: 'notice' },
      h('div', {}, h('strong', {}, 'Das Cockpit ist noch leer.'), ' Öffne ein Modul und lade die erste Excel-Datei hoch, oder sieh dir das Cockpit zuerst mit Beispieldaten an.'),
      h('button', { class: 'btn btn-primary', onclick: loadDemo }, 'Beispieldaten laden')));
  } else if (hasDemo) {
    page.append(h('div', { class: 'notice notice-demo' },
      h('div', {}, h('strong', {}, 'Beispieldaten.'), ' Die Datensätze im Cockpit sind erfunden und dienen zum Ausprobieren. Vor dem ersten echten Import entfernen.'),
      h('button', { class: 'btn', onclick: removeDemo }, 'Beispieldaten entfernen')));
  }

  page.append(h('section', { class: 'mods', 'aria-label': 'Module' }, MODULES.map(modCard)));

  page.append(h('div', { class: 'cols' },
    cardPlaene(st), cardSprachen(st), cardHinweise(st), cardImporte()));
  return page;
}

function modCard(mod) {
  const main = tableOf(mod.main);
  const n = store.count(mod.main);
  const rows = store.rows(mod.main);
  const sap = rows.filter(inSap).length;
  const last = [...store.imports].reverse().find((i) => mod.tables.some((t) => i.tables && i.tables[t.id]));
  const rest = mod.tables.filter((t) => t.id !== mod.main && store.count(t.id)).map((t) => `${nf.format(store.count(t.id))} ${t.title}`);
  return h('a', { class: 'mod' + (n ? '' : ' mod-empty'), href: '#' + mod.id, onclick: (e) => { e.preventDefault(); go(mod.id); } },
    h('div', { class: 'mod-top' }, h('span', { class: 'mod-nr' }, mod.nr), h('span', { class: 'mod-title' }, mod.title), h('span', { class: 'tx' }, mod.tx)),
    n
      ? [
        h('div', { class: 'mod-count' }, h('span', { class: 'big' }, nf.format(n)), h('span', {}, n === 1 ? main.one : main.title)),
        h('div', { class: 'mod-rest' }, rest.join(' · ') || ' '),
        h('div', { class: 'bar', role: 'img', 'aria-label': `${sap} von ${n} in SAP angelegt` }, h('span', { style: `width:${(sap / n) * 100}%` })),
        h('div', { class: 'mod-foot' }, h('span', {}, `${nf.format(sap)} von ${nf.format(n)} in SAP angelegt`), last ? h('span', {}, fmtDate(last.ts.slice(0, 10))) : null),
      ]
      : [h('div', { class: 'mod-count' }, h('span', { class: 'big zero' }, '0'), h('span', {}, main.title)),
        h('div', { class: 'mod-rest' }, 'Noch keine Daten'), h('div', { class: 'bar' }), h('div', { class: 'mod-foot' }, h('span', { class: 'link' }, 'Excel hochladen'))]);
}

function card(title, sub, ...body) {
  return h('section', { class: 'card' }, h('header', { class: 'card-head' }, h('h2', {}, title), sub ? h('span', { class: 'card-sub' }, sub) : null), body);
}

function cardPlaene(st) {
  const n = st.plans.length;
  const stufen = [
    ['1', 'Plankopf', n],
    ['2', 'mit Vorgängen', st.plans.filter((p) => p.vorgaenge.length).length],
    ['3', 'mit Prüfmerkmalen', st.plans.filter((p) => p.merkmale.length).length],
    ['4', 'mit Materialzuordnung', st.plans.filter((p) => p.material.length).length],
  ];
  const voll = st.plans.filter((p) => p.vorgaenge.length && p.merkmale.length && p.material.length).length;
  if (!n) return card('Prüfpläne nach Stufe', null, h('p', { class: 'empty' }, 'Noch keine Prüfpläne im Cockpit.'));
  return card('Prüfpläne nach Stufe', `${voll} von ${n} vollständig`,
    h('div', { class: 'stufen' }, stufen.map(([nr, label, c]) => h('div', { class: 'stufe' },
      h('span', { class: 'stufe-nr' }, nr), h('span', { class: 'stufe-label' }, label),
      h('span', { class: 'bar bar-lg' }, h('span', { style: `width:${(c / n) * 100}%` })),
      h('span', { class: 'stufe-n' }, `${c} / ${n}`)))),
    h('p', { class: 'card-note' }, 'Ein Prüfplan ist ladefähig, wenn alle vier Stufen vorhanden sind.'));
}

function cardSprachen(st) {
  const tabs = Object.values(TABLES).filter((t) => t.text && store.count(t.id));
  if (!tabs.length) return card('Übersetzungsstand', null, h('p', { class: 'empty' }, 'Noch keine Texte im Cockpit.'));
  const langs = st.langs;
  const cell = (t, l) => {
    const rows = store.rows(t.id);
    const mit = rows.filter((r) => store.textsOf(t.id, r)[l]).length;
    const pct = rows.length ? Math.round((mit / rows.length) * 100) : 0;
    return h('td', { class: 'num', title: `${mit} von ${rows.length} ${t.title} haben einen Text in ${LANGS[l] || l}` },
      h('span', { class: 'pct ' + (pct === 100 ? 'pct-ok' : pct === 0 ? 'pct-none' : 'pct-part') }, pct + ' %'));
  };
  return card('Übersetzungsstand', 'Anteil der Datensätze mit Kurztext je Sprache',
    h('div', { class: 'scroll' }, h('table', { class: 'tbl tbl-compact' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Objekt'), langs.map((l) => h('th', { class: 'num', title: LANGS[l] || l }, l)))),
      h('tbody', {}, tabs.map((t) => h('tr', {}, h('td', {}, t.title, ' ', h('span', { class: 'muted' }, moduleById(t.module).title === t.title ? '' : '· ' + moduleById(t.module).title)), langs.map((l) => cell(t, l))))))));
}

function cardHinweise(st) {
  const list = [];
  for (const hnt of st.hints) {
    const n = hnt.values.length;
    list.push(h('li', {},
      h('span', { class: 'dot dot-warn' }),
      h('div', {},
        h('div', {}, h('strong', {}, `${n} ${hnt.label}${n === 1 ? '' : ' (verschiedene)'} nicht im Cockpit`), ` · verwendet in ${moduleById(hnt.module).title}, ${hnt.source}`),
        h('div', { class: 'mono small' }, hnt.values.slice(0, 6).join('   ') + (n > 6 ? `   +${n - 6}` : '')))));
  }
  const ohne = (label, f) => {
    const c = st.plans.filter(f).length;
    if (c) list.push(h('li', {}, h('span', { class: 'dot dot-warn' }), h('div', {}, h('strong', {}, `${c} ${c === 1 ? 'Prüfplan' : 'Prüfpläne'} ohne ${label}`),
      h('div', { class: 'mono small' }, st.plans.filter(f).slice(0, 6).map((p) => p.kopf.plangruppe + '/' + p.kopf.zaehler).join('   ')))));
  };
  ohne('Vorgänge', (p) => !p.vorgaenge.length);
  ohne('Prüfmerkmale', (p) => p.vorgaenge.length && !p.merkmale.length);
  ohne('Materialzuordnung', (p) => !p.material.length);
  return card('Prüfhinweise', list.length ? 'Vor dem Laden nach SAP klären' : null,
    list.length ? h('ul', { class: 'hints' }, list)
      : h('p', { class: 'empty' }, store.imports.length ? 'Keine offenen Verweise. Alle Bezüge zwischen den Modulen sind im Cockpit vorhanden.' : 'Hinweise erscheinen, sobald Daten im Cockpit sind.'));
}

function cardImporte() {
  const last = [...store.imports].reverse().slice(0, 5);
  return card('Letzte Importe', null,
    last.length
      ? [h('ul', { class: 'imports' }, last.map((i) => h('li', {},
        h('div', {}, h('strong', {}, importLabel(i)), ' ', i.demo ? chip('Beispiel', 'mute') : null,
          h('div', { class: 'muted small' }, i.file)),
        h('div', { class: 'right' }, h('div', {}, nf.format(Object.values(i.tables || {}).reduce((a, b) => a + b, 0)) + ' Zeilen'), h('div', { class: 'muted small' }, fmtTs(i.ts)))))),
      h('a', { class: 'link', href: '#protokoll', onclick: (e) => { e.preventDefault(); go('protokoll'); } }, 'Zum Importprotokoll')]
      : h('p', { class: 'empty' }, 'Noch kein Import.'));
}

async function loadDemo(e) {
  const btn = e && e.currentTarget; if (btn) { btn.disabled = true; btn.textContent = 'Beispieldaten werden geladen …'; }
  try {
    for (const m of MODULES) {
      const res = validateUpload(m, demoParsed(m.id), (t) => store.rows(t));
      await store.addImport({ module: m.id, file: 'Beispieldaten', demo: true, skipped: res.sum.err, warn: res.sum.warn }, rowsToStore(res));
    }
    toast('Beispieldaten geladen.', 'ok');
  } catch (err) { toast(fehlertext(err), 'err'); render(); }
}

async function removeDemo() {
  if (!await confirmDialog('Beispieldaten entfernen?', 'Alle Beispiel-Importe werden aus dem Cockpit gelöscht. Echte Importe bleiben erhalten.', 'Beispieldaten entfernen')) return;
  try {
    for (const i of store.imports.filter((x) => x.demo)) await store.removeImport(i.id);
    toast('Beispieldaten entfernt.', 'ok');
  } catch (err) { toast(fehlertext(err), 'err'); }
}

// ---------------------------------------------------------------- Modul
function viewModule(mod) {
  const s = ms(mod.id);
  const tab = (id, label, badge) => h('button', {
    class: 'tab' + (s.tab === id ? ' on' : ''), role: 'tab', 'aria-selected': s.tab === id ? 'true' : 'false', id: `tab-${mod.id}-${id}`,
    onclick: () => { s.tab = id; render(); },
  }, label, badge ? h('span', { class: 'tab-badge' }, badge) : null);
  const st = staging[mod.id];
  const page = h('div', { class: 'page' },
    h('header', { class: 'page-head' },
      h('div', { class: 'head-line' }, h('span', { class: 'mod-nr mod-nr-lg' }, mod.nr), h('h1', {}, mod.title, mod.short ? h('span', { class: 'h1-sub' }, mod.short) : null), h('span', { class: 'tx' }, 'Transaktion ' + mod.tx)),
      h('p', {}, mod.desc)),
    h('div', { class: 'tabs', role: 'tablist' },
      tab('daten', 'Daten', moduleRows(mod) ? nf.format(moduleRows(mod)) : null),
      tab('import', 'Import', st && st.phase === 'geprueft' ? '1' : null),
      tab('struktur', 'Excel-Struktur')));
  page.append(s.tab === 'import' ? tabImport(mod) : s.tab === 'struktur' ? tabStruktur(mod) : tabDaten(mod));
  return page;
}

// ---- Daten
function tabDaten(mod) {
  const s = ms(mod.id);
  const langs = stats().langs.length ? stats().langs : ['DE'];
  if (!langs.includes(s.lang)) s.lang = langs[0];
  const views = [...(mod.stages ? [{ id: 'plaene', title: 'Pläne', n: store.count('pp_kopf') }] : []), ...mod.tables.map((t) => ({ id: t.id, title: t.title, n: store.count(t.id) }))];
  if (!views.some((v) => v.id === s.table)) s.table = views[0].id;

  if (!moduleRows(mod)) {
    return h('div', { class: 'card empty-card' },
      h('h2', {}, `Noch keine ${mod.title} im Cockpit`),
      h('p', {}, 'Lade die Excel-Datei im Reiter Import hoch. Die passende Vorlage gibt es dort zum Herunterladen.'),
      h('button', { class: 'btn btn-primary', onclick: () => { s.tab = 'import'; render(); } }, 'Zum Import'));
  }

  const host = h('div', { class: 'list-host' });
  const search = h('input', {
    id: `q-${mod.id}`, class: 'input', type: 'search', placeholder: 'Suchen …', 'aria-label': 'Datensätze durchsuchen', value: s.q,
    oninput: (e) => { s.q = e.target.value; s.page = 0; paintList(); },
  });
  const langSel = h('select', { id: `lang-${mod.id}`, class: 'input', 'aria-label': 'Sprache der Texte', onchange: (e) => { s.lang = e.target.value; paintList(); } },
    langs.map((l) => h('option', { value: l, selected: l === s.lang }, `Texte: ${LANGS[l] || l}`)));
  const bar = h('div', { class: 'toolbar' },
    h('div', { class: 'seg', role: 'tablist', 'aria-label': 'Tabelle' }, views.map((v) => h('button', {
      class: 'seg-btn' + (s.table === v.id ? ' on' : ''), role: 'tab', 'aria-selected': s.table === v.id ? 'true' : 'false',
      onclick: () => { s.table = v.id; s.page = 0; s.q = ''; render(); },
    }, v.title, h('span', { class: 'seg-n' }, nf.format(v.n))))),
    h('div', { class: 'toolbar-right' }, search, s.table === 'plaene' ? langSel : null,
      h('button', { class: 'btn', onclick: () => exportBestand(mod) }, 'Bestand als Excel')));

  paintList = () => host.replaceChildren(s.table === 'plaene' ? plaeneView(mod, s) : tableView(tableOf(s.table), s));
  paintList();
  return h('div', {}, bar, host);
}

function exportBestand(mod) {
  const data = {};
  for (const t of mod.upload) data[t.id] = sorted(t.id);
  download(`QM_${mod.fileTitle}_Bestand_${new Date().toISOString().slice(0, 10)}.xlsx`, buildWorkbook(mod, data));
}

function matches(table, row, q) {
  if (!q) return true;
  q = q.toLowerCase();
  for (const c of table.columns) if (!leer(row[c.key]) && String(row[c.key]).toLowerCase().includes(q)) return true;
  if (table.text) for (const t of Object.values(store.textsOf(table.id, row))) if (String(t).toLowerCase().includes(q)) return true;
  return false;
}

// Kurztext in der gewählten Sprache; fehlt er, Grundtext mit Hinweis
function textIn(table, row, lang) {
  const texts = store.textsOf(table.id, row);
  if (texts[lang]) return texts[lang];
  const base = row[table.text] || Object.values(texts)[0] || '';
  return h('span', {}, h('span', { class: 'muted' }, base), ' ', chip(`${lang} fehlt`, 'warn'));
}

function cellOf(table, c, row) {
  const v = row[c.key];
  if (leer(v)) return '';
  if (c.values) return h('span', {}, mono(v), ' ', h('span', { class: 'muted' }, c.values[v] || ''));
  if (c.type === 'num' || c.type === 'int') return nf.format(v);
  if (c.type === 'date') return fmtDate(v);
  if (c.type === 'key' || c.type === 'lang' || c.type === 'flag') return mono(v);
  return String(v);
}

function statusChip(row) {
  const st = store.sapStateOf(row);
  if (st && st.s === 'V') return chip('In SAP vorhanden', 'ok', st.m);
  if (inSap(row)) return chip('In SAP angelegt', 'ok', st ? st.m : undefined);
  if (st && st.s === 'E') return chip(st.mode === 'TEST' ? 'Fehler im Testlauf' : 'Fehler in SAP', 'err', st.m);
  if (st && st.s === 'T') return chip('Testlauf fehlerfrei', 'info', st.m);
  return chip('Bereit', 'info');
}

function pager(s, total) {
  const pages = Math.max(1, Math.ceil(total / PAGE));
  if (s.page >= pages) s.page = pages - 1;
  const from = total ? s.page * PAGE + 1 : 0, to = Math.min(total, (s.page + 1) * PAGE);
  return h('div', { class: 'pager' },
    h('span', {}, `${nf.format(from)}–${nf.format(to)} von ${nf.format(total)}`),
    pages > 1 ? h('span', { class: 'pager-btns' },
      h('button', { class: 'btn btn-sm', disabled: s.page === 0, onclick: () => { s.page--; paintList(); } }, 'Zurück'),
      h('button', { class: 'btn btn-sm', disabled: s.page >= pages - 1, onclick: () => { s.page++; paintList(); } }, 'Weiter')) : null);
}

// Liste einer Tabelle, Spalten wie im Excel-Blatt: erst die Felder, dann je Sprache eine Übersetzungsspalte
function tableView(table, s) {
  const all = sorted(table.id).filter((r) => matches(table, r, s.q));
  const txLangs = txLangsFor(table, store.rows(table.id));
  const tc = table.text ? table.columns.find((c) => c.key === table.text) : null;
  const pg = pager(s, all.length);
  const rows = all.slice(s.page * PAGE, (s.page + 1) * PAGE);
  if (!all.length) return h('div', { class: 'card' }, h('p', { class: 'empty' }, s.q ? `Kein Treffer für „${s.q}“.` : `Noch keine ${table.title}.`));
  const txCell = (r, l) => {
    if (r.tx && r.tx[l]) return r.tx[l];
    if ((r.sprache || 'DE') === l) return h('span', { class: 'muted', title: 'Steht im Kurztext' }, '–');
    return chip('fehlt', 'warn');
  };
  return h('div', { class: 'card card-flush' },
    h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
      h('thead', {}, h('tr', {},
        table.columns.map((c) => h('th', { class: c.type === 'num' || c.type === 'int' ? 'num' : null }, c.label, h('span', { class: 'th-sap' }, c.sap))),
        txLangs.map((l) => h('th', { class: 'th-tx' }, txLabel(l), h('span', { class: 'th-sap' }, `${tc.sap} (${l})`))),
        h('th', {}, 'Status', h('span', { class: 'th-sap' }, 'Migration')))),
      h('tbody', {}, rows.map((r) => h('tr', {},
        table.columns.map((c) => h('td', { class: (c.type === 'num' || c.type === 'int' ? 'num ' : '') + (table.key.includes(c.key) ? 'is-key' : '') + (c.long ? 'desc td-long' : '') + (c.key === table.text ? ' td-text' : '') }, cellOf(table, c, r))),
        txLangs.map((l) => h('td', { class: 'td-tx' }, txCell(r, l))),
        h('td', {}, statusChip(r))))))),
    pg);
}

// ---- Prüfpläne: Liste links, Plan mit Vorgängen, Merkmalen und Material rechts
function plaeneView(mod, s) {
  const st = stats();
  const T = TABLES.pp_kopf;
  const q = s.q.toLowerCase();
  const list = st.plans.filter((p) => !q || matches(T, p.kopf, q)
    || p.merkmale.some((m) => matches(TABLES.pp_merkmale, m, q)) || p.material.some((m) => matches(TABLES.pp_material, m, q)) || p.vorgaenge.some((v) => matches(TABLES.pp_vorgaenge, v, q)));
  if (!list.length) return h('div', { class: 'card' }, h('p', { class: 'empty' }, s.q ? `Kein Treffer für „${s.q}“.` : 'Noch keine Prüfpläne. Zuerst das Blatt Plankopf hochladen.'));
  const cur = list.find((p) => p.key === s.plan) || list[0];
  const marks = (p) => h('span', { class: 'marks', 'aria-label': 'Stufen' },
    [['K', 'Plankopf', true], ['V', 'Vorgänge', p.vorgaenge.length], ['M', 'Prüfmerkmale', p.merkmale.length], ['Z', 'Materialzuordnung', p.material.length]]
      .map(([l, name, on]) => h('span', { class: 'mark' + (on ? ' on' : ''), title: `${name}: ${on === true ? 'vorhanden' : on ? on : 'fehlt'}` }, l)));
  const side = h('div', { class: 'plan-list card card-flush', role: 'listbox', 'aria-label': 'Prüfpläne' }, list.map((p) => h('button', {
    class: 'plan-item' + (p === cur ? ' on' : ''), role: 'option', 'aria-selected': p === cur ? 'true' : 'false',
    onclick: () => { s.plan = p.key; paintList(); },
  }, h('span', { class: 'plan-key mono' }, p.kopf.plangruppe + ' / ' + p.kopf.zaehler), marks(p),
  h('span', { class: 'plan-text' }, textIn(T, p.kopf, s.lang)))));
  return h('div', { class: 'plan-split' }, side, planDetail(cur, s, st));
}

function planDetail(p, s, st) {
  const k = p.kopf, K = TABLES.pp_kopf, V = TABLES.pp_vorgaenge, M = TABLES.pp_merkmale;
  const hat = (tableId, fields, vals) => store.rows(tableId).some((r) => fields.every((f, i) => leer(vals[i]) || r[f] === vals[i]));
  const fact = (label, value) => h('div', { class: 'fact' }, h('dt', {}, label), h('dd', {}, leer(value) ? '–' : value));
  const colK = (key) => K.columns.find((c) => c.key === key);
  const stufe = (nr, label, n, ok) => h('div', { class: 'pstufe' + (ok ? ' ok' : '') }, h('span', { class: 'stufe-nr' }, nr), h('span', {}, label), h('strong', {}, n));

  const vorgabe = (m) => {
    if (m.art === 'QN') {
      const e = m.masseinheit ? ' ' + m.masseinheit : '';
      const tol = !leer(m.untergrenze) && !leer(m.obergrenze) ? `${nf.format(m.untergrenze)} … ${nf.format(m.obergrenze)}${e}`
        : !leer(m.obergrenze) ? `≤ ${nf.format(m.obergrenze)}${e}` : !leer(m.untergrenze) ? `≥ ${nf.format(m.untergrenze)}${e}` : '';
      return h('span', {}, !leer(m.sollwert) ? h('span', {}, 'Soll ', nf.format(m.sollwert), e, tol ? ' · ' : '') : null, tol || (leer(m.sollwert) ? h('span', { class: 'muted' }, 'keine Grenzen') : null));
    }
    if (m.auswahlmenge) return h('span', {}, 'Auswahlmenge ', mono(m.auswahlmenge),
      hat('am_mengen', ['auswahlmenge', 'werk'], [m.auswahlmenge, m.auswahlmenge_werk]) ? null : [' ', chip('nicht im Cockpit', 'warn')]);
    return h('span', { class: 'muted' }, 'keine Auswahlmenge');
  };

  const vorgaenge = p.vorgaenge.map((v) => {
    const merk = st.merkJeVorgang.get([v.plangruppe, v.zaehler, v.vorgang].join('|')) || [];
    return h('div', { class: 'vorgang' },
      h('div', { class: 'vorgang-head' },
        h('span', { class: 'mono vorgang-nr' }, v.vorgang), h('span', { class: 'vorgang-text' }, textIn(V, v, s.lang)),
        v.arbeitsplatz ? h('span', { class: 'muted' }, 'Arbeitsplatz ', mono(v.arbeitsplatz)) : null,
        h('span', { class: 'muted' }, 'Steuerschlüssel ', mono(v.steuerschluessel || '–')),
        v.stichprobenverfahren ? h('span', { class: 'muted' }, 'Stichprobe ', mono(v.stichprobenverfahren)) : null,
        statusChip(v)),
      v.langtext ? h('p', { class: 'langtext vorgang-lang' }, v.langtext) : null,
      merk.length
        ? h('div', { class: 'scroll' }, h('table', { class: 'tbl tbl-compact' },
          h('thead', {}, h('tr', {}, ['Nr.', 'Stammprüfmerkmal', 'Kurztext', 'Art', 'Methode', 'Stichprobe', 'Vorgabe'].map((x) => h('th', {}, x)))),
          h('tbody', {}, merk.map((m) => h('tr', {},
            h('td', { class: 'is-key' }, mono(m.merkmalnr)),
            h('td', {}, m.mic ? [mono(m.mic), hat('mk_merkmale', ['merkmal', 'werk', 'version'], [m.mic, m.mic_werk, m.mic_version]) ? null : [' ', chip('nicht im Cockpit', 'warn')]] : h('span', { class: 'muted' }, 'ohne')),
            h('td', {}, textIn(M, m, s.lang), m.langtext ? h('div', { class: 'langtext' }, m.langtext) : null),
            h('td', {}, chip(m.art === 'QN' ? 'quantitativ' : 'qualitativ', 'mute'), m.pflicht ? [' ', chip('Pflicht', 'mute')] : null),
            h('td', {}, m.methode ? mono(m.methode) : ''),
            h('td', {}, m.stichprobenverfahren ? mono(m.stichprobenverfahren)
              : v.stichprobenverfahren ? [mono(v.stichprobenverfahren), ' ', h('span', { class: 'muted small' }, 'vom Vorgang')] : ''),
            h('td', {}, vorgabe(m)))))))
        : h('p', { class: 'empty empty-inline' }, 'Zu diesem Vorgang sind noch keine Prüfmerkmale hochgeladen.'));
  });

  return h('div', { class: 'plan-detail' },
    h('div', { class: 'card' },
      h('div', { class: 'plan-title' }, h('div', {}, h('div', { class: 'mono muted' }, `Plangruppe ${k.plangruppe} · Zähler ${k.zaehler}`), h('h2', {}, textIn(K, k, s.lang))), statusChip(k)),
      h('dl', { class: 'facts' },
        fact('Werk', k.werk), fact('Verwendung', k.verwendung), fact('Status', k.status ? `${k.status} · ${colK('status').values[k.status] || ''}` : ''),
        fact('Gültig ab', fmtDate(k.gueltigab)), fact('Losgröße', leer(k.losvon) && leer(k.losbis) ? '' : `${leer(k.losvon) ? '' : nf.format(k.losvon)} – ${leer(k.losbis) ? '' : nf.format(k.losbis)} ${k.mengeneinheit || ''}`),
        fact('Planergruppe', k.planergruppe)),
      k.langtext ? h('p', { class: 'langtext plan-lang' }, k.langtext) : null,
      h('div', { class: 'pstufen' },
        stufe('1', 'Plankopf', 'vorhanden', true), stufe('2', 'Vorgänge', p.vorgaenge.length, p.vorgaenge.length),
        stufe('3', 'Prüfmerkmale', p.merkmale.length, p.merkmale.length), stufe('4', 'Materialzuordnung', p.material.length, p.material.length))),
    h('div', { class: 'card' }, h('header', { class: 'card-head' }, h('h2', {}, 'Vorgänge und Prüfmerkmale')),
      vorgaenge.length ? vorgaenge : h('p', { class: 'empty' }, 'Zu diesem Plan sind noch keine Vorgänge hochgeladen.')),
    h('div', { class: 'card' }, h('header', { class: 'card-head' }, h('h2', {}, 'Materialzuordnung')),
      p.material.length
        ? h('div', { class: 'scroll' }, h('table', { class: 'tbl tbl-compact' },
          h('thead', {}, h('tr', {}, ['Material', 'Werk', 'Lieferant', 'Kunde', 'Status'].map((x) => h('th', {}, x)))),
          h('tbody', {}, p.material.map((m) => h('tr', {}, h('td', { class: 'is-key' }, mono(m.material)), h('td', {}, mono(m.werk)), h('td', {}, m.lieferant ? mono(m.lieferant) : ''), h('td', {}, m.kunde ? mono(m.kunde) : ''), h('td', {}, statusChip(m)))))))
        : h('p', { class: 'empty' }, 'Diesem Plan ist noch kein Material zugeordnet.')));
}

// ---- Import
function tabImport(mod) {
  const st = staging[mod.id];
  const wrap = h('div', { class: 'import' });

  // Schritt 1: Vorlage
  const sheets = mod.stages
    ? h('ol', { class: 'stages' }, mod.stages.map((id, i) => {
      const t = tableOf(id);
      return h('li', {}, h('span', { class: 'stufe-nr' }, i + 1), h('div', {}, h('strong', {}, 'Blatt ', t.sheet),
        h('div', { class: 'muted small' }, ['Kopfdaten des Plans. Muss zuerst vorhanden sein.', 'Braucht den Plankopf.', 'Mit allen Details. Braucht den Vorgang.', 'Braucht den Plankopf.'][i])),
      h('span', { class: 'muted small right' }, `${nf.format(store.count(id))} im Cockpit`));
    }))
    : h('ul', { class: 'sheetlist' }, mod.upload.map((t) => h('li', {}, h('strong', {}, 'Blatt ', t.sheet),
      h('span', { class: 'muted' }, ` · ${t.columns.length} Spalten${t.text ? ' und Übersetzungen' : ''} · ${t.sap}`),
      h('span', { class: 'muted small right' }, `${nf.format(store.count(t.id))} im Cockpit`))));

  wrap.append(h('div', { class: 'card' },
    h('header', { class: 'card-head' }, h('h2', {}, h('span', { class: 'step' }, '1'), 'Vorlage ausfüllen')),
    h('p', { class: 'card-text' }, mod.stages
      ? 'Eine Datei, ein Blatt je Stufe. Du kannst alle Blätter auf einmal hochladen oder Stufe für Stufe: Das Cockpit prüft jede Zeile gegen das, was schon geladen ist.'
      : mod.partner
        ? `Eine Datei für ${mod.fileTitle}, ein Blatt je Tabelle. Du kannst sie hier oder im Modul ${mod.partner.join(', ')} hochladen: Das Cockpit liest immer alle Blätter. Blätter, die du nicht brauchst, lässt du leer oder löschst sie.`
        : 'Eine Datei mit einem Blatt je Tabelle. Blätter, die du nicht brauchst, lässt du leer oder löschst sie.'),
    sheets,
    h('p', { class: 'card-note' }, 'Übersetzungen stehen im selben Blatt wie der Datensatz: je Sprache eine Spalte „Übersetzung EN“, „Übersetzung FR“ und so weiter, rechts neben den übrigen Spalten. Für eine weitere Sprache fügst du eine Spalte mit ihrem Sprachschlüssel an.'),
    h('div', { class: 'actions' },
      h('button', { class: 'btn', onclick: () => download(`QM-Vorlage_${mod.fileTitle}.xlsx`, buildWorkbook(mod)) }, 'Leere Vorlage'),
      h('button', { class: 'btn', onclick: () => download(`QM-Vorlage_${mod.fileTitle}_mit_Beispielen.xlsx`, buildWorkbook(mod, demoRows(mod))) }, 'Vorlage mit Beispielen'))));

  // Schritt 2: Datei
  const input = h('input', { type: 'file', id: `file-${mod.id}`, class: 'sr', accept: '.xlsx,.xlsm,.xls,.csv', onchange: (e) => { if (e.target.files[0]) handleFile(mod, e.target.files[0]); e.target.value = ''; } });
  const drop = h('label', { class: 'drop', for: `file-${mod.id}`, tabindex: '0',
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } },
    ondragover: (e) => { e.preventDefault(); drop.classList.add('over'); },
    ondragleave: () => drop.classList.remove('over'),
    ondrop: (e) => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) handleFile(mod, e.dataTransfer.files[0]); },
  }, h('strong', {}, 'Excel-Datei hierher ziehen'), h('span', {}, 'oder klicken und Datei wählen (.xlsx)'));
  wrap.append(h('div', { class: 'card' },
    h('header', { class: 'card-head' }, h('h2', {}, h('span', { class: 'step' }, '2'), 'Datei hochladen und prüfen')),
    input, drop,
    st && st.phase === 'liest' ? h('p', { class: 'card-text' }, `„${st.file}“ wird gelesen und geprüft …`) : null,
    st && st.phase === 'fehler' ? h('div', { class: 'msg msg-err' }, h('strong', {}, `„${st.file}“ konnte nicht verarbeitet werden. `), st.msg) : null));

  // Schritt 3: Ergebnis
  if (st && (st.phase === 'geprueft' || st.phase === 'speichert')) wrap.append(resultCard(mod, st));
  if (st && st.phase === 'fertig') {
    const s = ms(mod.id);
    wrap.append(h('div', { class: 'card' },
      h('div', { class: 'msg msg-ok' }, h('strong', {}, `${nf.format(st.count)} Zeilen aus „${st.file}“ übernommen.`), st.skipped ? ` ${nf.format(st.skipped)} fehlerhafte Zeilen wurden nicht übernommen.` : ''),
      h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', onclick: () => { delete staging[mod.id]; s.tab = 'daten'; render(); } }, 'Daten ansehen'))));
  }
  return wrap;
}

function resultCard(mod, st) {
  const { result } = st;
  const busy = st.phase === 'speichert';
  const filter = st.filter || 'alle';
  const shown = result.issues.filter((i) => filter === 'alle' || i.level === filter);
  const nErr = result.issues.filter((i) => i.level === 'error').length, nWarn = result.issues.length - nErr;
  const fbtn = (id, label) => h('button', { class: 'seg-btn' + (filter === id ? ' on' : ''), onclick: () => { st.filter = id; render(); } }, label);

  return h('div', { class: 'card' },
    h('header', { class: 'card-head' }, h('h2', {}, h('span', { class: 'step' }, '3'), 'Prüfergebnis'), h('span', { class: 'card-sub' }, st.file)),
    st.notes.length ? h('ul', { class: 'notes' }, st.notes.map((n) => h('li', {}, n))) : null,
    h('div', { class: 'scroll' }, h('table', { class: 'tbl tbl-compact' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Blatt'), ['Zeilen', 'fehlerfrei', 'davon neu', 'ersetzen', 'mit Warnung', 'fehlerhaft'].map((x) => h('th', { class: 'num' }, x)))),
      h('tbody', {}, mod.upload.map((t) => {
        const r = result.tables[t.id];
        if (!r) return h('tr', { class: 'row-mute' }, h('td', {}, t.sheet), h('td', { colspan: '6', class: 'muted' }, 'nicht in der Datei'));
        return h('tr', {}, h('td', {}, t.sheet), h('td', { class: 'num' }, nf.format(r.total)), h('td', { class: 'num' }, nf.format(r.ok)),
          h('td', { class: 'num' }, nf.format(r.neu)), h('td', { class: 'num' }, nf.format(r.ersetzt)),
          h('td', { class: 'num' }, r.warn ? chip(nf.format(r.warn), 'warn') : '0'), h('td', { class: 'num' }, r.err ? chip(nf.format(r.err), 'err') : '0'));
      })))),
    result.issues.length
      ? [h('div', { class: 'toolbar toolbar-tight' },
        h('div', { class: 'seg' }, fbtn('alle', `Alle ${result.issues.length}`), fbtn('error', `Fehler ${nErr}`), fbtn('warn', `Warnungen ${nWarn}`)),
        h('button', { class: 'btn btn-sm', onclick: () => download(`QM_${mod.fileTitle}_Pruefergebnis.xlsx`, issuesWorkbook(result.issues)) }, 'Meldungen als Excel')),
      h('div', { class: 'scroll issues' }, h('table', { class: 'tbl tbl-compact' },
        h('thead', {}, h('tr', {}, ['Art', 'Blatt', 'Zeile', 'Spalte', 'Meldung'].map((x) => h('th', {}, x)))),
        h('tbody', {}, shown.slice(0, 300).map((i) => h('tr', {},
          h('td', {}, chip(i.level === 'error' ? 'Fehler' : 'Warnung', i.level === 'error' ? 'err' : 'warn')),
          h('td', {}, i.sheet), h('td', { class: 'mono' }, i.row), h('td', {}, i.field), h('td', {}, i.msg)))))),
      shown.length > 300 ? h('p', { class: 'card-note' }, `${nf.format(shown.length - 300)} weitere Meldungen stehen in der Excel-Liste.`) : null]
      : h('div', { class: 'msg msg-ok' }, 'Keine Fehler und keine Warnungen.'),
    h('p', { class: 'card-note' }, 'Fehlerhafte Zeilen werden nicht übernommen. Zeilen mit Warnung werden übernommen. Eine Zeile mit einem Schlüssel, der schon im Cockpit ist, ersetzt den vorhandenen Datensatz.'),
    busy ? h('div', { class: 'bar bar-lg progress', id: `progress-${mod.id}` }, h('span', { style: `width:${Math.round((st.progress || 0) * 100)}%` })) : null,
    h('div', { class: 'actions' },
      h('button', { class: 'btn btn-primary', disabled: busy || !result.sum.ok, onclick: () => commit(mod) },
        busy ? 'Wird gespeichert …' : result.sum.ok ? `${nf.format(result.sum.ok)} fehlerfreie Zeilen übernehmen` : 'Keine fehlerfreie Zeile'),
      h('button', { class: 'btn', disabled: busy, onclick: () => { delete staging[mod.id]; render(); } }, 'Verwerfen')));
}

async function handleFile(mod, file) {
  staging[mod.id] = { phase: 'liest', file: file.name };
  render();
  await new Promise((r) => setTimeout(r, 30)); // Anzeige vor dem Rechnen aktualisieren
  try {
    if (!window.XLSX) throw new Error('lib');
    const { parsed, notes } = await readWorkbook(file, mod);
    if (!Object.keys(parsed).length) {
      staging[mod.id] = { phase: 'fehler', file: file.name, msg: `Kein Blatt passt zu diesem Modul. Erwartet werden die Blätter ${mod.upload.map((t) => '„' + t.sheet + '“').join(', ')} mit den Überschriften aus der Vorlage.` };
    } else {
      const result = validateUpload(mod, parsed, (t) => store.rows(t));
      staging[mod.id] = { phase: 'geprueft', file: file.name, notes, result, filter: 'alle' };
    }
  } catch (e) {
    staging[mod.id] = { phase: 'fehler', file: file.name, msg: e.message === 'lib' ? 'Die Excel-Bibliothek wurde nicht geladen. Seite neu öffnen.' : 'Ist es eine Excel-Datei (.xlsx)? Die Datei ließ sich nicht lesen.' };
  }
  if (ui.route === mod.id) render();
}

async function commit(mod) {
  const st = staging[mod.id];
  st.phase = 'speichert'; st.progress = 0; render();
  try {
    const rows = rowsToStore(st.result);
    await store.addImport({ module: mod.id, file: st.file, skipped: st.result.sum.err, warn: st.result.sum.warn }, rows, (p) => {
      st.progress = p; const el = $(`progress-${mod.id}`); if (el) el.firstChild.style.width = Math.round(p * 100) + '%';
    });
    staging[mod.id] = { phase: 'fertig', file: st.file, count: st.result.sum.ok, skipped: st.result.sum.err };
    toast('Import gespeichert.', 'ok');
  } catch (e) {
    st.phase = 'geprueft';
    toast(fehlertext(e), 'err');
  }
  render();
}

// ---- Excel-Struktur
function tabStruktur(mod) {
  const s = ms(mod.id);
  const table = mod.upload.find((t) => t.id === s.struct) || mod.tables[0];
  const tc = table.text ? table.columns.find((c) => c.key === table.text) : null;
  const txCols = txLangsFor(table, store.rows(table.id));
  const colLetter = (i) => { let n = i, out = ''; do { out = String.fromCharCode(65 + (n % 26)) + out; n = Math.floor(n / 26) - 1; } while (n >= 0); return out; };
  return h('div', {},
    table.agreed
      ? h('div', { class: 'msg msg-ok' }, h('strong', {}, `Blatt „${table.sheet}“ ist abgestimmt (${fmtDate(table.agreed)}). `), `So liest das Cockpit die Excel-Datei „${mod.fileTitle}“.`)
      : h('div', { class: 'msg msg-info' }, h('strong', {}, `Blatt „${table.sheet}“ ist ein Vorschlag. `), `So liest das Cockpit die Excel-Datei „${mod.fileTitle}“ heute. Spalten, Pflichtfelder und Längen dieses Blatts sind noch nicht abgestimmt.`),
    h('div', { class: 'toolbar' },
      h('div', { class: 'seg', role: 'tablist', 'aria-label': 'Blatt' }, mod.upload.map((t) => h('button', {
        class: 'seg-btn' + (t === table ? ' on' : ''), role: 'tab', 'aria-selected': t === table ? 'true' : 'false', onclick: () => { s.struct = t.id; render(); },
      }, t.sheet, h('span', { class: 'seg-n' }, t.columns.length + txLangsFor(t, store.rows(t.id)).length), t.agreed ? null : h('span', { class: 'seg-open', title: 'Noch nicht abgestimmt' }, 'offen')))),
      h('div', { class: 'toolbar-right' }, h('span', { class: 'muted' }, 'SAP-Tabellen '), h('span', { class: 'tx' }, table.sap))),
    h('div', { class: 'card card-flush' }, h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
      h('thead', {}, h('tr', {}, ['Spalte', 'Überschrift in Excel', 'SAP-Feld', 'Pflicht', 'Format', 'Erlaubte Werte', 'Erläuterung'].map((x) => h('th', {}, x)))),
      h('tbody', {}, table.columns.map((c, i) => h('tr', {},
        h('td', { class: 'mono is-key' }, colLetter(i)),
        h('td', {}, h('strong', {}, c.label), table.key.includes(c.key) ? [' ', chip('Schlüssel', 'info')] : null),
        h('td', { class: 'mono' }, c.sap),
        h('td', {}, c.req ? chip('Pflicht', 'err') : h('span', { class: 'muted' }, c.def != null ? `leer = ${c.def}` : 'optional')),
        h('td', {}, formatOf(c)),
        h('td', {}, c.values ? h('span', { class: 'vals' }, Object.entries(c.values).map(([k, v]) => h('span', {}, mono(k), ' ', v))) : c.type === 'flag' ? h('span', {}, mono('X'), ' oder leer') : ''),
        h('td', { class: 'desc' }, c.desc || ''))),
      txCols.map((l, i) => h('tr', { class: 'row-tx' },
        h('td', { class: 'mono is-key' }, colLetter(table.columns.length + i)),
        h('td', {}, h('strong', {}, txLabel(l)), ' ', chip('Übersetzung', 'mute')),
        h('td', { class: 'mono' }, `${tc.sap} (${l})`),
        h('td', {}, h('span', { class: 'muted' }, 'optional')),
        h('td', {}, formatOf(tc)),
        h('td', {}, ''),
        h('td', { class: 'desc' }, `Kurztext in ${LANGS[l] || l}. Für weitere Sprachen eine Spalte „Übersetzung XX“ anfügen, XX ist der Sprachschlüssel.`))))))));
}

// ---------------------------------------------------------------- Protokoll
function viewProtokoll() {
  const list = [...store.imports].reverse();
  const page = h('div', { class: 'page' }, h('header', { class: 'page-head' }, h('h1', {}, 'Importprotokoll'),
    h('p', {}, 'Jeder Upload mit Zeitpunkt und Umfang. Den Stand je Datensatz setzt die Ergebnisdatei aus SAP unter „Übergabe an SAP“. Hier kannst du einen ganzen Import von Hand als angelegt markieren oder zurücknehmen.')));
  if (!list.length) { page.append(h('div', { class: 'card' }, h('p', { class: 'empty' }, 'Noch kein Import.'))); return page; }
  page.append(h('div', { class: 'card card-flush' }, h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
    h('thead', {}, h('tr', {}, ['Zeitpunkt', 'Modul', 'Datei', 'Inhalt'].map((x) => h('th', {}, x)), h('th', { class: 'num' }, 'Warnungen'), h('th', { class: 'num' }, 'Nicht übernommen'), h('th', {}, 'SAP-Status'), h('th', {}, ''))),
    h('tbody', {}, list.map((i) => {
      const done = i.sap === 'uebertragen';
      return h('tr', {},
        h('td', { class: 'nowrap' }, fmtTs(i.ts)),
        h('td', {}, importLabel(i)),
        h('td', {}, i.file, i.demo ? [' ', chip('Beispiel', 'mute')] : null),
        h('td', { class: 'desc' }, Object.entries(i.tables || {}).map(([t, n]) => `${nf.format(n)} ${TABLES[t] ? TABLES[t].title : t}`).join(' · ')),
        h('td', { class: 'num' }, nf.format(i.warn || 0)), h('td', { class: 'num' }, nf.format(i.skipped || 0)),
        h('td', {}, done ? chip('In SAP angelegt', 'ok') : chip('Bereit', 'info')),
        h('td', { class: 'row-actions' },
          h('button', { class: 'btn btn-sm', onclick: () => store.setSap(i.id, done ? 'offen' : 'uebertragen').catch((e) => toast(fehlertext(e), 'err')) }, done ? 'Zurück auf Bereit' : 'Als angelegt markieren'),
          h('button', { class: 'btn btn-sm btn-ghost-danger', onclick: async () => {
            if (!await confirmDialog('Import löschen?', `Die Zeilen aus „${i.file}“ vom ${fmtTs(i.ts)} werden aus dem Cockpit entfernt. Datensätze, die ein früherer Import mit demselben Schlüssel geliefert hat, werden wieder sichtbar.`, 'Import löschen')) return;
            store.removeImport(i.id).then(() => toast('Import gelöscht.', 'ok'), (e) => toast(fehlertext(e), 'err'));
          } }, 'Löschen')));
    }))))));
  return page;
}

// ---------------------------------------------------------------- Start
function start(saved) {
  if (saved && saved.route) Object.assign(ui, saved);
  const fromHash = () => {
    const r = location.hash.slice(1);
    if (r === 'uebersicht' || r === 'protokoll' || r === 'uebergabe' || moduleById(r)) { ui.route = r; return true; }
    return false;
  };
  fromHash();
  addEventListener('hashchange', () => { if (fromHash()) render(); });
  store.subscribe(() => {
    // Liste neu zeichnen, ohne ein Eingabefeld zu verlieren, in dem gerade getippt wird
    const a = document.activeElement;
    if (a && a.tagName === 'INPUT' && a.type === 'search' && paintList) { renderNav(); renderTop(); paintList(); }
    // in der Übergabe keine Auswahl und kein Eingabefeld unter den Händen neu aufbauen
    else if (ui.route === 'uebergabe' && a && $('view').contains(a) && /^(INPUT|SELECT)$/.test(a.tagName)) { renderNav(); renderTop(); }
    else render();
  });
  render();
  store.init();
}

const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => ui);
if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
