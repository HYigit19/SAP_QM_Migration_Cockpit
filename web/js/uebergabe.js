// Ansicht „Übergabe an SAP“: SAP-Vorlage wählen, Felder zuordnen, gefüllte Datei erzeugen.
// Die Bausteine der Oberfläche (h, chip, toast …) kommen aus app.js als ctx.

import { MODULES } from './schema.js';
import { viewZ } from './zladen.js';
import { parseTemplate, suggest, suggestFields, sources, sourceById, sourceColumns, sourceRows, sheetMap, fieldMap, cellFor, buildRows, fillTemplate } from './sap.js';

const LEER = { phase: 'leer', file: '', xml: '', tpl: null, mapping: null, save: '', herkunft: '', msg: '', done: null };
let U = { ...LEER };
let onlyOpen = true;      // nur Datensätze, die noch nicht in SAP angelegt sind
let timer = null;
let paintState = () => {}, paintOut = () => {};

const dataOf = (ctx) => ({
  rowsOf: (t) => ctx.store.rows(t),
  textsOf: (t, r) => ctx.store.textsOf(t, r),
  filter: onlyOpen ? (r) => !ctx.inSap(r) : () => true,
});

const typText = (f) => (f.kind === 'C' ? `Text ${f.len}` : f.kind === 'D' ? 'Datum' : f.kind === 'N' ? `Ziffern ${f.len}`
  : 'PIF'.includes(f.kind) ? `Zahl ${f.len}${f.dec ? ',' + f.dec : ''}` : `${f.kind} ${f.len}`);

function zeige(c) { return c.v === '' ? '' : c.type === 'DateTime' ? `${c.v.slice(8, 10)}.${c.v.slice(5, 7)}.${c.v.slice(0, 4)}` : String(c.v); }

// Gespeicherte Zuordnung an die gewählte Vorlage anpassen; neue Blätter bekommen den Vorschlag.
function abgleichen(saved, tpl, vorschlag) {
  return {
    sheets: tpl.sheets.map((sh) => {
      const alt = saved.sheets.find((s) => s.name === sh.name);
      if (!alt) return vorschlag.sheets.find((s) => s.name === sh.name);
      const namen = new Set(sh.fields.map((f) => f.name));
      return { name: sh.name, source: sourceById(alt.source) ? alt.source : '', fields: (alt.fields || []).filter((x) => namen.has(x.f)).map((x) => ({ f: x.f, col: x.col || '', fix: x.fix || '', map: x.map || '' })) };
    }),
  };
}

async function handle(ctx, file) {
  clearTimeout(timer);
  U = { ...LEER, phase: 'liest', file: file.name };
  ctx.render();
  try {
    if (/\.(zip|csv)$/i.test(file.name)) throw new Error('CSV-Vorlagen kann das Cockpit noch nicht füllen. Bitte in „Daten migrieren“ die Vorlage im Format XML herunterladen.');
    const xml = await file.text();
    const tpl = parseTemplate(xml);
    const saved = await ctx.store.loadSapMap(tpl.key);
    if (saved === undefined) throw new Error('Der Speicher ist gerade nicht erreichbar, darum lässt sich nicht prüfen, ob es für diese Vorlage schon eine Zuordnung gibt. Bitte die Vorlage in einem Moment erneut wählen.');
    const vorschlag = suggest(tpl);
    const mapping = saved && saved.sheets.length ? abgleichen(saved, tpl, vorschlag) : vorschlag;
    U = { ...LEER, phase: 'bereit', file: file.name, xml, tpl, mapping, herkunft: saved && saved.sheets.length ? 'gespeichert' : 'vorschlag', gespeichertAm: saved && saved.ts,
      save: saved && saved.sheets.length ? 'gespeichert' : 'neu' };
  } catch (e) {
    U = { ...LEER, phase: 'fehler', file: file.name, msg: e && e.message ? e.message : 'Die Datei konnte nicht gelesen werden.' };
  }
  ctx.render();
}

function changed(ctx) {
  U.done = null;
  U.save = 'offen';
  clearTimeout(timer);
  const ziel = U;
  timer = setTimeout(async () => {
    try {
      await ctx.store.saveSapMap(ziel.tpl.key, { title: ziel.tpl.title, version: ziel.tpl.version }, ziel.mapping);
      ziel.save = ctx.store.mode === 'lokal' ? 'lokal' : 'gespeichert';
    } catch (e) { ziel.save = 'fehler'; ctx.toast(ctx.fehlertext(e), 'err'); }
    if (ziel === U) paintState();
  }, 700);
  paintState(); paintOut();
}

// ---------------------------------------------------------------- Karten

function cardAblauf({ h }) {
  const schritt = (n, titel, text) => h('li', {}, h('span', { class: 'stufe-nr' }, n), h('div', {}, h('strong', {}, titel), h('div', { class: 'muted small' }, text)));
  return h('section', { class: 'card' },
    h('header', { class: 'card-head' }, h('h2', {}, 'So läuft die Übergabe')),
    h('ol', { class: 'stages' },
      schritt(1, 'Vorlage in SAP herunterladen', 'In „Daten migrieren“ das Migrationsobjekt wählen und die Vorlage im Format XML herunterladen.'),
      schritt(2, 'Vorlage hier wählen', 'Das Cockpit liest Blätter, Felder, Pflichtfelder und Längen aus der Vorlage.'),
      schritt(3, 'Felder zuordnen', 'Je Blatt die Quelle wählen, je Feld die Spalte. Die Zuordnung wird je Migrationsobjekt gespeichert und beim nächsten Mal wieder geladen.'),
      schritt(4, 'Datei erzeugen und in SAP hochladen', 'In „Daten migrieren“ hochladen, dort simulieren und migrieren.'),
      schritt(5, 'Im Importprotokoll abschließen', 'Nach der Migration den Import als angelegt markieren.')));
}

function cardBestand(ctx) {
  const { h, nf, store, go } = ctx;
  const zeilen = MODULES.map((m) => {
    const rows = store.rows(m.main);
    const offen = rows.filter((r) => !ctx.inSap(r)).length;
    return h('tr', {},
      h('td', {}, h('a', { href: '#' + m.id, class: 'link', onclick: (e) => { e.preventDefault(); go(m.id); } }, m.title)),
      h('td', { class: 'num' }, nf.format(rows.length)),
      h('td', { class: 'num' }, nf.format(offen)),
      h('td', {}, !rows.length ? ctx.chip('Keine Daten', 'mute') : offen ? ctx.chip('Zu übergeben', 'info') : ctx.chip('In SAP angelegt', 'ok')));
  });
  return h('section', { class: 'card card-flush' },
    h('header', { class: 'card-head card-head-pad' }, h('h2', {}, 'Bestand für die Übergabe'), h('span', { class: 'card-sub' }, 'in Ladereihenfolge')),
    h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Objekt'), h('th', { class: 'num' }, 'Datensätze'), h('th', { class: 'num' }, 'Noch nicht in SAP'), h('th', {}, 'Stand'))),
      h('tbody', {}, zeilen))));
}

function cardVorlage(ctx) {
  const { h } = ctx;
  const input = h('input', { type: 'file', id: 'file-sap', class: 'sr', accept: '.xml,text/xml,application/xml', onchange: (e) => { if (e.target.files[0]) handle(ctx, e.target.files[0]); e.target.value = ''; } });
  const drop = h('label', { class: 'drop', for: 'file-sap', tabindex: '0',
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } },
    ondragover: (e) => { e.preventDefault(); drop.classList.add('over'); },
    ondragleave: () => drop.classList.remove('over'),
    ondrop: (e) => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) handle(ctx, e.dataTransfer.files[0]); },
  }, h('strong', {}, U.phase === 'bereit' ? 'Andere SAP-Vorlage hierher ziehen' : 'SAP-Vorlage hierher ziehen'), h('span', {}, 'oder klicken und Datei wählen (.xml)'));
  const el = h('section', { class: 'card' },
    h('header', { class: 'card-head' }, h('h2', {}, 'SAP-Vorlage wählen')),
    input, drop,
    U.phase === 'liest' ? h('p', { class: 'card-text' }, `„${U.file}“ wird gelesen …`) : null,
    U.phase === 'fehler' ? h('div', { class: 'msg msg-err' }, h('strong', {}, `„${U.file}“ konnte nicht verwendet werden. `), U.msg) : null);
  if (U.phase !== 'bereit') return el;

  const t = U.tpl;
  const felder = t.sheets.reduce((n, s) => n + s.fields.length, 0);
  const zugeordnet = U.mapping.sheets.reduce((n, s) => n + s.fields.filter((x) => x.col).length, 0);
  const state = h('span', {});
  paintState = () => state.replaceChildren(
    U.save === 'gespeichert' ? ctx.chip('Zuordnung gespeichert', 'ok')
      : U.save === 'offen' ? ctx.chip('Zuordnung wird gespeichert …', 'mute')
        : U.save === 'lokal' ? ctx.chip('Vorschau: Zuordnung wird nicht gespeichert', 'warn')
          : U.save === 'fehler' ? ctx.chip('Zuordnung nicht gespeichert', 'err')
            : ctx.chip('Vorschlag, noch nicht gespeichert', 'mute'));
  paintState();
  el.append(
    h('div', { class: 'tpl-info' },
      h('div', {}, h('strong', {}, t.title), ' ', ctx.mono(t.id)),
      h('div', { class: 'muted small' }, [t.version, `${t.sheets.length} ${t.sheets.length === 1 ? 'Datenblatt' : 'Datenblätter'}`, `${felder} Felder`].filter(Boolean).join(' · ')),
      state),
    h('p', { class: 'card-note' }, U.herkunft === 'gespeichert'
      ? `Die gespeicherte Zuordnung für dieses Migrationsobjekt wurde geladen${U.gespeichertAm ? ` (Stand ${ctx.fmtTs(U.gespeichertAm)})` : ''}.`
      : `${zugeordnet} von ${felder} Feldern hat das Cockpit über den technischen Feldnamen oder die Bezeichnung selbst zugeordnet. Bitte prüfen und ergänzen.`),
    h('label', { class: 'check' },
      h('input', { type: 'checkbox', id: 'sap-only-open', checked: onlyOpen, onchange: (e) => { onlyOpen = e.target.checked; ctx.render(); } }),
      h('span', {}, 'Nur Datensätze übergeben, die noch nicht in SAP angelegt sind')));
  return el;
}

function sheetCard(ctx, sh, nr) {
  const { h } = ctx;
  let sm = sheetMap(U.mapping, sh.name);
  if (!sm) { sm = { name: sh.name, source: '', fields: [] }; U.mapping.sheets.push(sm); }
  const src = sm.source ? sourceById(sm.source) : null;
  const cols = src ? sourceColumns(src) : [];
  const rows = src ? sourceRows(src, dataOf(ctx)) : [];
  const el = h('section', { class: 'card card-flush' });
  const neu = (focusId) => { const n = sheetCard(ctx, sh, nr); el.replaceWith(n); if (focusId) { const f = document.getElementById(focusId); if (f) f.focus(); } };

  const gruppen = [...new Set(sources().map((s) => s.group))];
  const quelle = h('select', { class: 'input', id: `sap-src-${nr}`, 'aria-label': `Quelle für Blatt ${sh.name}`, onchange: (e) => {
    sm.source = e.target.value;
    sm.fields = sm.source ? suggestFields(sh, sourceById(sm.source)) : [];
    changed(ctx); neu(`sap-src-${nr}`);
  } },
    h('option', { value: '', selected: !sm.source }, 'Blatt nicht füllen'),
    gruppen.map((g) => h('optgroup', { label: g }, sources().filter((s) => s.group === g).map((s) => h('option', { value: s.id, selected: s.id === sm.source }, s.label)))));

  el.append(h('header', { class: 'card-head card-head-pad' },
    h('h2', {}, 'Blatt ', sh.name, sh.structure ? h('span', { class: 'mono struct' }, sh.structure) : null),
    h('div', { class: 'src' }, h('label', { for: `sap-src-${nr}`, class: 'muted small' }, 'Quelle im Cockpit'), quelle,
      src ? h('span', { class: 'muted small' }, `${ctx.nf.format(rows.length)} ${rows.length === 1 ? 'Zeile' : 'Zeilen'}`) : null)));
  if (!src) { el.append(h('p', { class: 'empty' }, `${sh.fields.length} Felder. Ohne Quelle bleibt das Blatt leer.`)); return el; }

  const colGruppen = [...new Set(cols.map((c) => c.group))];
  const body = h('tbody', {});
  let gruppe = null;
  sh.fields.forEach((f, i) => {
    if (f.group && f.group !== gruppe) { gruppe = f.group; body.append(h('tr', { class: 'row-group' }, h('td', { colspan: '4' }, f.group))); }
    const fm = () => fieldMap(sm, f.name);
    const bsp = h('td', { class: 'desc bsp' });
    const malBsp = () => { bsp.textContent = rows.length ? zeige(cellFor(f, fm(), rows[0])) : ''; };
    const wert = h('input', { class: 'input', type: 'text', id: `sap-val-${nr}-${i}`, autocomplete: 'off', oninput: (e) => {
      const m = fm(); if (!m) return;
      if (m.col === '@fix') m.fix = e.target.value; else m.map = e.target.value;
      malBsp(); changed(ctx);
    } });
    const malWert = () => {
      const m = fm();
      wert.disabled = !m || !m.col;
      wert.value = !m ? '' : m.col === '@fix' ? m.fix : m.map;
      wert.placeholder = !m || !m.col ? '' : m.col === '@fix' ? 'Wert für alle Zeilen' : 'Umsetzung, z. B. QN=X; QL=';
      wert.setAttribute('aria-label', m && m.col === '@fix' ? `Fester Wert für ${f.label}` : `Umsetzung für ${f.label}`);
    };
    const cur = fm();
    const wahl = h('select', { class: 'input', id: `sap-col-${nr}-${i}`, 'aria-label': `Spalte für ${f.label}`, onchange: (e) => {
      const v = e.target.value;
      let m = fm();
      if (!v) { sm.fields = sm.fields.filter((x) => x.f !== f.name); } else if (m) { m.col = v; } else { sm.fields.push({ f: f.name, col: v, fix: '', map: '' }); }
      zeile.classList.toggle('row-open', f.req && !v);
      malWert(); malBsp(); changed(ctx);
    } },
      h('option', { value: '', selected: !cur || !cur.col }, 'nicht füllen'),
      h('option', { value: '@fix', selected: !!cur && cur.col === '@fix' }, 'Fester Wert'),
      colGruppen.map((g) => h('optgroup', { label: g }, cols.filter((c) => c.group === g).map((c) => h('option', { value: c.id, selected: !!cur && cur.col === c.id }, c.label)))));
    const zeile = h('tr', { class: f.req && (!cur || !cur.col) ? 'row-open' : '' },
      h('td', { class: 'td-feld' }, h('div', {}, h('strong', {}, f.label), f.req ? [' ', ctx.chip('Pflicht', 'warn')] : null),
        h('div', { class: 'muted small' }, h('span', { class: 'mono' }, f.name), ' · ', typText(f))),
      h('td', {}, wahl), h('td', {}, wert), bsp);
    malWert(); malBsp();
    body.append(zeile);
  });
  el.append(h('div', { class: 'scroll' }, h('table', { class: 'tbl map-tbl' },
    h('thead', {}, h('tr', {}, h('th', {}, 'Feld der SAP-Vorlage'), h('th', {}, 'Spalte im Cockpit'), h('th', {}, 'Fester Wert oder Umsetzung'), h('th', {}, 'Beispiel aus der ersten Zeile'))),
    body)));
  return el;
}

function cardErzeugen(ctx) {
  const { h, nf } = ctx;
  const el = h('section', { class: 'card' });
  paintOut = () => {
    const built = buildRows(U.tpl, U.mapping, dataOf(ctx));
    const summe = built.sheets.reduce((n, s) => n + s.rows.length, 0);
    const text = (i) => {
      const feld = `„${i.field.label}“ (${i.field.name}) im Blatt ${i.sheet}`;
      return i.kind === 'offen' ? `Pflichtfeld ${feld} ist keiner Spalte zugeordnet.`
        : i.kind === 'leer' ? `Pflichtfeld ${feld} ist in ${nf.format(i.n)} ${i.n === 1 ? 'Zeile' : 'Zeilen'} leer.`
          : `${feld}: ${nf.format(i.n)} ${i.n === 1 ? 'Wert ist' : 'Werte sind'} länger als ${i.field.len} Zeichen.`;
    };
    const relevant = built.issues.filter((i) => i.n > 0);
    el.replaceChildren(...[
      h('header', { class: 'card-head' }, h('h2', {}, 'Datei für SAP erzeugen'), h('span', { class: 'card-sub' }, `${nf.format(summe)} ${summe === 1 ? 'Zeile' : 'Zeilen'} insgesamt`)),
      h('ul', { class: 'sheetlist' }, built.sheets.map((s) => h('li', {}, h('strong', {}, 'Blatt ', s.name),
        h('span', { class: 'muted' }, s.source ? ` · aus ${s.source.label}` : ' · bleibt leer, keine Quelle gewählt'),
        h('span', { class: 'muted small right' }, `${nf.format(s.rows.length)} ${s.rows.length === 1 ? 'Zeile' : 'Zeilen'}`)))),
      relevant.length
        ? h('div', { class: 'msg msg-warn' }, h('strong', {}, `${relevant.length} ${relevant.length === 1 ? 'Hinweis' : 'Hinweise'} vor dem Erzeugen`),
          h('ul', { class: 'notes' }, relevant.slice(0, 40).map((i) => h('li', {}, text(i))), relevant.length > 40 ? h('li', {}, `und ${relevant.length - 40} weitere`) : null))
        : summe ? h('div', { class: 'msg msg-ok' }, 'Alle Pflichtfelder der Vorlage sind gefüllt, kein Wert ist zu lang.') : null,
      !summe ? h('p', { class: 'card-text' }, onlyOpen
        ? 'Es gibt keine Zeilen zu übergeben: Entweder ist keine Quelle gewählt, oder alle Datensätze sind schon als in SAP angelegt markiert.'
        : 'Es gibt keine Zeilen zu übergeben. Wähle für mindestens ein Blatt eine Quelle mit Daten.') : null,
      U.done ? h('div', { class: 'msg msg-ok' }, h('strong', {}, `„${U.done.file}“ erzeugt. `), `${nf.format(U.done.count)} Zeilen. In „Daten migrieren“ hochladen und dort simulieren.`) : null,
      h('p', { class: 'card-note' }, 'Die Vorlage bleibt unverändert, das Cockpit hängt nur die Datenzeilen an. SAP prüft die Datei beim Hochladen und in der Simulation erneut.'),
      h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', disabled: !summe, onclick: async () => {
        try {
          const xml = fillTemplate(U.xml, U.tpl, built);
          const name = U.file.replace(/\.xml$/i, '') + '_Cockpit.xml';
          const r = await ctx.saveFile(name, xml);
          if (r === 'saved') { U.done = { file: name, count: summe }; paintOut(); }
          else if (r === 'unavailable') ctx.toast('Herunterladen ist in dieser Ansicht nicht möglich. Das Cockpit direkt in Claude öffnen.', 'err');
        } catch (e) { ctx.toast(e && e.message ? e.message : 'Die Datei konnte nicht erzeugt werden.', 'err'); }
      } }, 'Datei für SAP erzeugen'))].filter(Boolean));
  };
  paintOut();
  return el;
}

export function viewUebergabe(ctx) {
  const { h } = ctx;
  paintState = () => {}; paintOut = () => {};
  const ui = ctx.ui();
  const aktiv = ui.uetab === 'vorlage' ? 'vorlage' : 'z';
  const tab = (id, label) => h('button', { class: 'tab' + (aktiv === id ? ' on' : ''), role: 'tab', 'aria-selected': aktiv === id ? 'true' : 'false', id: 'tab-ue-' + id,
    onclick: () => { ui.uetab = id; ctx.render(); } }, label);
  const page = h('div', { class: 'page' },
    h('header', { class: 'page-head' }, h('h1', {}, 'Übergabe an SAP'),
      h('p', {}, aktiv === 'z'
        ? 'Das Cockpit erzeugt eine Ladedatei für alle Objekte. In SAP legt die eigene Transaktion ZQM_DATA_MIGRATION die Stammdaten an und schreibt eine Ergebnisdatei, die das Cockpit wieder einliest.'
        : 'Ersatzweg über den SAP-Standard: Das Cockpit schreibt die geprüften Daten in die Vorlage eines Migrationsobjekts; geladen wird mit der App „Daten migrieren“.')),
    h('div', { class: 'tabs', role: 'tablist' }, tab('z', 'Transaktion ZQM_DATA_MIGRATION'), tab('vorlage', 'SAP-Vorlage füllen')));
  if (aktiv === 'z') { page.append(...viewZ(ctx)); return page; }
  page.append(cardVorlage(ctx));
  if (U.phase === 'bereit') {
    U.tpl.sheets.forEach((sh, i) => page.append(sheetCard(ctx, sh, i)));
    page.append(cardErzeugen(ctx));
  } else {
    page.append(cardAblauf(ctx), cardBestand(ctx));
  }
  return page;
}
