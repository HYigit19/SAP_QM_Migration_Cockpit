// Reiter „Z-Transaktion“ der Ansicht „Übergabe an SAP“:
// Ladedatei erzeugen, Ergebnisdatei aus SAP einlesen, ABAP-Quelltexte ausliefern.

import { TABLES } from './schema.js';
import { OBJEKTE, buildLoadFile, parseResult } from './ladedatei.js';
import { ABAP } from './abap-sources.js';

let onlyOpen = true;       // nur Kopfsätze, die laut SAP noch nicht angelegt sind
let made = null;           // zuletzt erzeugte Ladedatei {file, total}
let R = { phase: 'leer', file: '', msg: '', last: null };   // Einlesen der Ergebnisdatei

const pad = (n) => String(n).padStart(2, '0');
const stempel = () => { const d = new Date(); return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`; };
const mz = (n, ein, mehr) => (n === 1 ? ein : mehr);

function cardAblauf({ h }) {
  const schritt = (n, titel, text) => h('li', {}, h('span', { class: 'stufe-nr' }, n), h('div', {}, h('strong', {}, titel), h('div', { class: 'muted small' }, text)));
  return h('section', { class: 'card' },
    h('header', { class: 'card-head' }, h('h2', {}, 'So läuft das Laden')),
    h('ol', { class: 'stages' },
      schritt(1, 'Ladedatei erzeugen', 'Eine Datei für alle Objekte, mit den Datensätzen, die noch nicht in SAP angelegt sind.'),
      schritt(2, 'In SAP: Transaktion ZQM_DATA_MIGRATION, Testlauf', 'Ladedatei wählen und ausführen. Der Testlauf prüft Daten und Zuordnung und legt nichts an.'),
      schritt(3, 'In SAP: Echtlauf', 'Haken „Testlauf“ entfernen. Die Objekte werden in Ladereihenfolge angelegt, jeder Datensatz für sich.'),
      schritt(4, 'Ergebnisdatei hier einlesen', 'SAP schreibt sie neben die Ladedatei. Das Cockpit setzt damit je Datensatz „In SAP angelegt“ oder „Fehler“ mit der Meldung aus SAP.')));
}

function cardLadedatei(ctx) {
  const { h, nf, store, chip } = ctx;
  const data = { rowsOf: (t) => store.rows(t), isOpen: onlyOpen ? (r) => !ctx.inSap(r) : () => true };
  const built = buildLoadFile(data);
  const zeilen = OBJEKTE.map((o) => {
    const rows = store.rows(o.root);
    const offen = rows.filter((r) => !ctx.inSap(r)).length;
    const fehler = rows.filter((r) => { const s = store.sapStateOf(r); return s && s.s === 'E' && !ctx.inSap(r); }).length;
    const inDatei = o.tables.reduce((n, t) => n + (built.counts[t] || 0), 0);
    return h('tr', {},
      h('td', {}, h('span', { class: 'obj' }, h('span', { class: 'mod-nr' }, o.nr), h('a', { href: '#' + o.mod, class: 'link', onclick: (e) => { e.preventDefault(); ctx.go(o.mod); } }, o.title))),
      h('td', { class: 'num' }, nf.format(rows.length)),
      h('td', { class: 'num' }, nf.format(offen)),
      h('td', { class: 'num' }, nf.format(inDatei)),
      h('td', {}, !rows.length ? chip('Keine Daten', 'mute') : fehler ? chip(`${nf.format(fehler)} mit Fehler aus SAP`, 'err') : offen ? chip('Zu laden', 'info') : chip('In SAP angelegt', 'ok')));
  });
  return h('section', { class: 'card card-flush', id: 'z-ladedatei' },
    h('header', { class: 'card-head card-head-pad' }, h('h2', {}, 'Ladedatei erzeugen'), h('span', { class: 'card-sub' }, 'Objekte in Ladereihenfolge')),
    h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Objekt'), h('th', { class: 'num' }, 'Kopfsätze'), h('th', { class: 'num' }, 'Noch nicht in SAP'), h('th', { class: 'num' }, 'Zeilen in der Datei'), h('th', {}, 'Stand'))),
      h('tbody', {}, zeilen))),
    h('div', { class: 'card-foot' },
      h('label', { class: 'check' },
        h('input', { type: 'checkbox', id: 'z-only-open', checked: onlyOpen, onchange: (e) => { onlyOpen = e.target.checked; made = null; ctx.render(); } }),
        h('span', {}, 'Nur Datensätze, die noch nicht in SAP angelegt sind')),
      !built.total ? h('p', { class: 'card-text' }, onlyOpen && OBJEKTE.some((o) => store.count(o.root))
        ? 'Alle Datensätze sind schon in SAP angelegt. Es gibt nichts zu laden.'
        : 'Noch keine Daten. Lade zuerst in den Modulen die Excel-Dateien hoch.') : null,
      made ? h('div', { class: 'msg msg-ok' }, h('strong', {}, `„${made.file}“ erzeugt. `), `${nf.format(made.total)} Zeilen. In SAP die Transaktion ZQM_DATA_MIGRATION starten und diese Datei wählen.`) : null,
      h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', id: 'z-make', disabled: !built.total, onclick: async () => {
        const name = `QM_Ladedatei_${stempel()}.txt`;
        const r = await ctx.saveFile(name, built.text);
        if (r === 'saved') { made = { file: name, total: built.total }; ctx.render(); }
        else if (r === 'unavailable') ctx.toast('Herunterladen ist in dieser Ansicht nicht möglich. Das Cockpit direkt in Claude öffnen.', 'err');
      } }, 'Ladedatei erzeugen'), h('span', { class: 'muted small' }, `${nf.format(built.total)} ${mz(built.total, 'Zeile', 'Zeilen')} in ${Object.keys(built.counts).length} ${mz(Object.keys(built.counts).length, 'Tabelle', 'Tabellen')}`)),
      h('p', { class: 'card-note' }, 'Übersetzungen stehen als Spalten in der Datei, Werte sind schon aufbereitet: Datum als JJJJMMTT, Versionen sechsstellig, das Stichprobenverfahren des Vorgangs an seinen Merkmalen eingetragen.')));
}

async function lesen(ctx, file) {
  R = { phase: 'liest', file: file.name, msg: '', last: null };
  made = null;
  ctx.render();
  try {
    const res = parseResult(await file.text());
    const unbekannt = res.records.filter((r) => !(ctx.store.tables[r.t] && ctx.store.tables[r.t].has(r.k))).length;
    await ctx.store.addResult(file.name, res);
    R = { phase: 'fertig', file: file.name, msg: '', last: { ...res, unbekannt } };
  } catch (e) {
    R = { phase: 'fehler', file: file.name, msg: e && e.code ? ctx.fehlertext(e) : e && e.message ? e.message : 'Die Datei konnte nicht gelesen werden.', last: null };
  }
  ctx.render();
}

const STATUS = { S: ['In SAP angelegt', 'ok'], V: ['In SAP vorhanden', 'ok'], E: ['Fehler', 'err'], T: ['Testlauf fehlerfrei', 'info'] };

function cardErgebnis(ctx) {
  const { h, nf, chip, store } = ctx;
  const input = h('input', { type: 'file', id: 'file-res', class: 'sr', accept: '.txt,text/plain', onchange: (e) => { if (e.target.files[0]) lesen(ctx, e.target.files[0]); e.target.value = ''; } });
  const drop = h('label', { class: 'drop', for: 'file-res', tabindex: '0',
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } },
    ondragover: (e) => { e.preventDefault(); drop.classList.add('over'); },
    ondragleave: () => drop.classList.remove('over'),
    ondrop: (e) => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) lesen(ctx, e.dataTransfer.files[0]); },
  }, h('strong', {}, 'Ergebnisdatei aus SAP hierher ziehen'), h('span', {}, 'oder klicken und Datei wählen (…ergebnis.txt)'));
  const el = h('section', { class: 'card', id: 'z-ergebnis' },
    h('header', { class: 'card-head' }, h('h2', {}, 'Ergebnisdatei einlesen')),
    input, drop,
    R.phase === 'liest' ? h('p', { class: 'card-text' }, `„${R.file}“ wird gelesen …`) : null,
    R.phase === 'fehler' ? h('div', { class: 'msg msg-err' }, h('strong', {}, `„${R.file}“ konnte nicht verwendet werden. `), R.msg) : null);

  if (R.phase === 'fertig') {
    const l = R.last, c = l.counts;
    const teile = [c.S ? `${nf.format(c.S)} angelegt` : '', c.V ? `${nf.format(c.V)} schon vorhanden` : '', c.T ? `${nf.format(c.T)} im Testlauf fehlerfrei` : '', c.E ? `${nf.format(c.E)} mit Fehler` : ''].filter(Boolean);
    el.append(h('div', { class: 'msg ' + (c.E ? 'msg-warn' : 'msg-ok') },
      h('strong', {}, `${l.mode === 'TEST' ? 'Testlauf' : 'Echtlauf'} in ${l.system || 'SAP'}${l.client ? ' / ' + l.client : ''} eingelesen. `),
      teile.length ? teile.join(', ') + '.' : 'Die Datei enthält keine Datensätze.',
      l.mode === 'TEST' ? ' Im Testlauf wurde nichts angelegt.' : '',
      l.unbekannt ? ` ${nf.format(l.unbekannt)} ${mz(l.unbekannt, 'Datensatz der Datei gibt', 'Datensätze der Datei gibt')} es im Cockpit nicht (mehr).` : ''));
    const fehler = l.records.filter((r) => r.s === 'E');
    if (fehler.length) {
      el.append(h('div', { class: 'scroll scroll-box' }, h('table', { class: 'tbl' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Tabelle'), h('th', {}, 'Datensatz'), h('th', {}, 'Meldung aus SAP'))),
        h('tbody', {}, fehler.slice(0, 200).map((r) => h('tr', {},
          h('td', { class: 'nowrap' }, TABLES[r.t] ? TABLES[r.t].title : r.t),
          h('td', { class: 'nowrap' }, ctx.mono(r.k.replace(/\|/g, ' · '))),
          h('td', { class: 'desc' }, r.m)))))));
      if (fehler.length > 200) el.append(h('p', { class: 'card-note' }, `Gezeigt sind die ersten 200 von ${nf.format(fehler.length)} Fehlern. Alle stehen in den Listen der Module am Datensatz.`));
    }
    if (l.notes.length) {
      el.append(h('details', { class: 'more' }, h('summary', {}, `${nf.format(l.notes.length)} ${mz(l.notes.length, 'Meldung', 'Meldungen')} zum Lauf`),
        h('ul', { class: 'notes mono-notes' }, l.notes.slice(0, 80).map((n) => h('li', {}, n.m)), l.notes.length > 80 ? h('li', {}, `und ${l.notes.length - 80} weitere in der Datei`) : null)));
    }
  }

  const liste = [...store.results].reverse();
  if (liste.length) {
    el.append(h('div', { class: 'scroll scroll-box' }, h('table', { class: 'tbl' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Eingelesen'), h('th', {}, 'Datei'), h('th', {}, 'System'), h('th', {}, 'Lauf'), h('th', {}, 'Ergebnis'), h('th', {}, ''))),
      h('tbody', {}, liste.map((r) => h('tr', {},
        h('td', { class: 'nowrap' }, ctx.fmtTs(r.ts)),
        h('td', {}, r.file),
        h('td', { class: 'nowrap' }, [r.system, r.client].filter(Boolean).join(' / ')),
        h('td', {}, r.mode === 'TEST' ? chip('Testlauf', 'mute') : chip('Echtlauf', 'info')),
        h('td', {}, h('div', { class: 'chips' }, ['S', 'V', 'T', 'E'].filter((s) => r.counts && r.counts[s]).map((s) => chip(`${nf.format(r.counts[s])} ${STATUS[s][0]}`, STATUS[s][1])))),
        h('td', { class: 'row-actions' }, h('button', { class: 'btn btn-sm btn-ghost-danger', onclick: async () => {
          if (!await ctx.confirmDialog('Ergebnis entfernen?', `Der Stand aus „${r.file}“ vom ${ctx.fmtTs(r.ts)} wird im Cockpit zurückgenommen. In SAP ändert sich dadurch nichts.`, 'Ergebnis entfernen')) return;
          ctx.store.removeResult(r.id).then(() => ctx.toast('Ergebnis entfernt.', 'ok'), (e) => ctx.toast(ctx.fehlertext(e), 'err'));
        } }, 'Entfernen'))))))));
  }
  el.append(h('p', { class: 'card-note' }, 'Der Stand steht danach in den Listen der Module an jedem Datensatz. Lädst du eine Zeile später neu hoch, gilt ihr alter Stand nicht mehr.'));
  return el;
}

function cardAbap(ctx) {
  const { h, nf, chip } = ctx;
  const kopieren = (src, btn) => {
    const fertig = (ok) => { btn.textContent = ok ? 'Kopiert' : 'Nicht kopiert'; setTimeout(() => { btn.textContent = 'Kopieren'; }, 1800); };
    try { navigator.clipboard.writeText(src.text).then(() => fertig(true), () => fertig(false)); } catch { fertig(false); }
  };
  const laden = async (src) => {
    const r = await ctx.saveFile(src.file, src.text);
    if (r === 'unavailable') ctx.toast('Herunterladen ist in dieser Ansicht nicht möglich. Das Cockpit direkt in Claude öffnen.', 'err');
  };
  const schritt = (n, titel, text) => h('li', {}, h('span', { class: 'stufe-nr' }, n), h('div', {}, h('strong', {}, titel), h('div', { class: 'muted small' }, text)));
  return h('section', { class: 'card card-flush', id: 'z-abap' },
    h('header', { class: 'card-head card-head-pad' }, h('h2', {}, 'ABAP-Programme für SAP S/4HANA'), h('span', { class: 'card-sub' }, `${ABAP.length} Quelltexte, einmal einrichten`)),
    h('div', { class: 'card-foot' },
      h('div', { class: 'msg msg-ok' }, h('strong', {}, 'In S/4HANA 2023 getestet (29.12.2026). '),
        'Alle fünf Objekte wurden mit Massendaten im Echtlauf ohne Fehler angelegt, die Zeilenzahlen in den SAP-Tabellen stimmen mit der Ladedatei überein. In anderen Releases können einzelne Felder der Bausteine fehlen: Das meldet der Testlauf unter „Zuordnung offen“ mit den vorhandenen Feldern; betroffene Datensätze werden nicht angelegt.'),
      h('ol', { class: 'stages' },
        schritt(1, 'In Eclipse zwei Includes anlegen', 'New › ABAP Include: ZQM_MIG_COMMON und ZQM_MIG_SELSCR. Quelltext einfügen und speichern, noch nicht aktivieren.'),
        schritt(2, 'Sechs Programme anlegen', 'New › ABAP Program, ausführbares Programm, mit den Namen aus der Tabelle. Quelltext einfügen und speichern.'),
        schritt(3, 'Alles zusammen aktivieren', 'Activate Inactive ABAP Development Objects (Strg+Umschalt+F3), alle acht Objekte auswählen.'),
        schritt(4, 'Transaktion anlegen', 'In SE93 die Transaktion ZQM_DATA_MIGRATION als Reporttransaktion zum Programm ZQM_DATA_MIGRATION anlegen.'),
        schritt(5, 'Schnittstellen ausgeben', 'Transaktion starten, „Nur Schnittstellen der Bausteine ausgeben“ ankreuzen, eine Ergebnisdatei angeben und ausführen. Diese Datei zeigt, welche Felder die Bausteine in eurem System haben.'))),
    h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Name'), h('th', {}, 'Art'), h('th', {}, 'Zweck'), h('th', {}, 'Zuordnung der Felder'), h('th', { class: 'num' }, 'Zeilen'), h('th', {}, ''))),
      h('tbody', {}, ABAP.map((src) => {
        const btn = h('button', { class: 'btn btn-sm', onclick: () => kopieren(src, btn) }, 'Kopieren');
        return h('tr', {},
          h('td', { class: 'nowrap' }, ctx.mono(src.name)),
          h('td', {}, src.art),
          h('td', { class: 'desc' }, src.zweck),
          h('td', {}, !src.stand ? h('span', { class: 'muted' }, '–') : chip(src.stand, src.stand.startsWith('im Test') ? 'ok' : src.stand.startsWith('überwiegend') ? 'info' : 'warn')),
          h('td', { class: 'num' }, nf.format(src.zeilen)),
          h('td', { class: 'row-actions' }, btn, h('button', { class: 'btn btn-sm', onclick: () => laden(src) }, 'Herunterladen')));
      })))),
    h('div', { class: 'card-foot' },
      h('p', { class: 'card-note' }, 'Hintergrundjob: Ladedatei auf den Anwendungsserver legen, „Dateien liegen auf dem Anwendungsserver“ ankreuzen und die Transaktion als Variante einplanen. Prüfpläne brauchen einen Nummernkreis mit externer Vergabe, sonst vergibt SAP eigene Plangruppen. Maßeinheiten erwartet SAP so, wie sie in der Anmeldesprache des Laufs heißen, zum Beispiel ST bei Deutsch.'),
      h('p', { class: 'card-note' }, 'Arbeitsplätze legt das Cockpit nicht an: Die Arbeitsplätze der Vorgänge müssen in SAP schon bestehen. Bei Planmerkmalen mit Stammprüfmerkmal übernimmt SAP dessen Kurztext in der Anmeldesprache des Laufs, deshalb in der Sprache der Ladedatei anmelden.'),
      h('p', { class: 'card-note' }, 'Noch nicht übertragen werden: Langtexte und Übersetzungen der Prüfpläne sowie Übersetzungen von Auswahlmengen. Das Protokoll weist am Datensatz darauf hin.')));
}

export function viewZ(ctx) {
  return [cardAblauf(ctx), cardLadedatei(ctx), cardErgebnis(ctx), cardAbap(ctx)];
}
