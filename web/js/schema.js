// SAP QM Migrationscockpit – Strukturdefinition
// ------------------------------------------------------------------
// Diese Datei ist die einzige Stelle, an der die Excel-Strukturen stehen:
// welches Blatt, welche Spalte, welches SAP-Feld, Pflicht, Format, Länge.
// Vorlagen, Import, Prüfung, Listen und die Ansicht "Excel-Struktur"
// lesen alle von hier. Eine Spalte ändern heißt: hier eine Zeile ändern.
//
// Spaltenoptionen:
//   type   text | key (Großschrift) | num | int | date | lang | flag
//   len    maximale Länge          req   Pflichtfeld
//   def    Vorgabewert, wenn leer  pad   mit führenden Nullen auffüllen
//   values erlaubte Werte {Wert: Bedeutung}
//   desc   Erläuterung für die Vorlage
//
// Blattoption:
//   agreed Datum, an dem der Aufbau des Blatts abgestimmt wurde. Ohne agreed gilt
//          das Blatt als Vorschlag und wird in der Ansicht Excel-Struktur so gezeigt.
//
// Übersetzungen stehen im selben Blatt wie der Datensatz, je Sprache eine
// Spalte "Übersetzung XX" (XX = Sprachschlüssel) rechts neben den übrigen
// Spalten. Das gilt für jedes Blatt mit einem Kurztext. Beim Lesen wird jede
// Spalte mit dieser Überschrift erkannt, auch für Sprachen, die nicht in der
// Vorlage stehen.

export const LANGS = {
  DE: 'Deutsch', EN: 'Englisch', FR: 'Französisch', ES: 'Spanisch', IT: 'Italienisch',
  PT: 'Portugiesisch', NL: 'Niederländisch', PL: 'Polnisch', CS: 'Tschechisch', SK: 'Slowakisch',
  HU: 'Ungarisch', RO: 'Rumänisch', TR: 'Türkisch', SV: 'Schwedisch', DA: 'Dänisch',
  FI: 'Finnisch', NO: 'Norwegisch', RU: 'Russisch', ZH: 'Chinesisch', JA: 'Japanisch', KO: 'Koreanisch',
};

// Sprachen, für die die Vorlage Übersetzungsspalten enthält
export const TEMPLATE_LANGS = ['EN', 'FR'];
export const txLabel = (lang) => `Übersetzung ${lang}`;
// Überschrift "Übersetzung EN" / "Uebersetzung_fr" / "Übersetzung Englisch" -> Sprachschlüssel oder null
export function txLangOf(header) {
  const m = String(header == null ? '' : header).trim().match(/^(?:Ü|Ue|U)bersetzung(?:en)?[\s_:-]*(.+)$/i);
  if (!m) return null;
  const v = m[1].trim();
  if (/^[A-Za-z]{2}$/.test(v)) return v.toUpperCase();
  const hit = Object.entries(LANGS).find(([, name]) => name.toLowerCase() === v.toLowerCase());
  return hit ? hit[0] : null;
}

const STAMM_STATUS = { 1: 'In Erstellung', 2: 'Freigegeben', 3: 'Nicht mehr verwendbar', 4: 'Löschvormerkung' };
const PLAN_STATUS = { 1: 'Erstellphase', 2: 'Freigegeben für Auftrag', 3: 'Freigegeben für Kalkulation', 4: 'Freigegeben allgemein' };
const ERFASSUNG = { S: 'Summarische Erfassung', E: 'Einzelergebnisse', K: 'Klassierte Erfassung', N: 'Keine Erfassung' };
const MERKMALSART = { QN: 'Quantitativ (Messwert)', QL: 'Qualitativ (Code / attributiv)' };

const col = (key, label, sap, o = {}) => ({ key, label, sap, type: 'text', ...o });

// Wiederkehrende Spalten
const kurztext = (sap, o = {}) => col('kurztext', 'Kurztext', sap, { len: 40, req: true, desc: 'Bezeichnung in der angegebenen Sprache', ...o });
const sprache = (sap, o = {}) => col('sprache', 'Sprache', sap, { type: 'lang', len: 2, def: 'DE', desc: 'Sprache des Kurztextes, zweistellig (DE, EN, FR …). Leer = DE. Weitere Sprachen in den Spalten „Übersetzung XX“', ...o });
const werk = (sap, o = {}) => col('werk', 'Werk', sap, { type: 'key', len: 4, req: true, desc: 'Werk des Stammsatzes', ...o });
const katalogart = (sap, o = {}) => col('katalogart', 'Katalogart', sap, {
  type: 'key', len: 1, req: true,
  desc: 'Standard: 1 Merkmalsausprägungen, 2 Maßnahmen, 3 Verwendungsentscheide, 5 Ursachen, 8 Aktivitäten, 9 Fehlerarten, B Objektteile, C Schadensbilder, D Codierung, E Fehlerorte', ...o,
});
const status = (sap, o = {}) => col('status', 'Status', sap, { type: 'key', len: 1, def: '2', values: STAMM_STATUS, desc: 'Leer = 2 (Freigegeben)', ...o });
const plangruppe = (sap) => col('plangruppe', 'Plangruppe', sap, { type: 'key', len: 8, req: true, desc: 'Schlüssel der Plangruppe' });
const zaehler = (sap) => col('zaehler', 'Plangruppenzähler', sap, { type: 'key', len: 2, pad: 2, def: '01', desc: 'Zähler innerhalb der Plangruppe. Leer = 01' });
const vorgang = (sap, o = {}) => col('vorgang', 'Vorgang', sap, { type: 'key', len: 4, pad: 4, req: true, desc: 'Vorgangsnummer, zum Beispiel 0010', ...o });

// Regeln, die mehrere Felder einer Zeile gemeinsam prüfen
function toleranzRegeln(r, grenzePflicht = true) {
  const out = [];
  const hat = (v) => v !== '' && v != null;
  if (r.art === 'QN') {
    if (!hat(r.masseinheit)) out.push({ level: 'warn', field: 'masseinheit', msg: 'Quantitatives Merkmal ohne Maßeinheit' });
    if (grenzePflicht && !hat(r.untergrenze) && !hat(r.obergrenze)) out.push({ level: 'warn', field: 'untergrenze', msg: 'Quantitatives Merkmal ohne Toleranzgrenze' });
    if (hat(r.untergrenze) && hat(r.obergrenze) && r.untergrenze > r.obergrenze)
      out.push({ level: 'error', field: 'untergrenze', msg: 'Untere Toleranzgrenze liegt über der oberen' });
    if (hat(r.sollwert) && ((hat(r.untergrenze) && r.sollwert < r.untergrenze) || (hat(r.obergrenze) && r.sollwert > r.obergrenze)))
      out.push({ level: 'warn', field: 'sollwert', msg: 'Sollwert liegt außerhalb der Toleranz' });
  }
  if (r.art === 'QL') {
    if (!hat(r.auswahlmenge)) out.push({ level: 'warn', field: 'auswahlmenge', msg: 'Qualitatives Merkmal ohne Auswahlmenge' });
    if (hat(r.untergrenze) || hat(r.obergrenze) || hat(r.sollwert))
      out.push({ level: 'warn', field: 'sollwert', msg: 'Sollwert und Toleranzen werden bei qualitativen Merkmalen nicht verwendet' });
  }
  return out;
}

const quantFelder = (p) => [
  col('nachkommastellen', 'Nachkommastellen', p + '-STELLEN', { type: 'int', desc: 'Nur quantitativ: Anzahl Nachkommastellen' }),
  col('masseinheit', 'Maßeinheit', p + '-MASSEINHSW', { len: 6, desc: 'Nur quantitativ: Einheit des Messwerts, zum Beispiel mm' }),
  col('sollwert', 'Sollwert', p + '-SOLLWERT', { type: 'num', desc: 'Nur quantitativ' }),
  col('untergrenze', 'Untere Toleranzgrenze', p + '-TOLERANZUN', { type: 'num', desc: 'Nur quantitativ' }),
  col('obergrenze', 'Obere Toleranzgrenze', p + '-TOLERANZOB', { type: 'num', desc: 'Nur quantitativ' }),
  col('katalogart', 'Katalogart', p + '-KATALGART1', { type: 'key', len: 1, desc: 'Nur qualitativ: Katalogart der Auswahlmenge, in der Regel 1' }),
  col('auswahlmenge', 'Auswahlmenge', p + '-AUSWMENGE1', { type: 'key', len: 8, desc: 'Nur qualitativ: Auswahlmenge der zulässigen Codes' }),
  col('auswahlmenge_werk', 'Werk der Auswahlmenge', p + '-AUSWMGWRK1', { type: 'key', len: 4, desc: 'Nur qualitativ' }),
];

const refAuswahlmenge = {
  table: 'am_mengen', label: 'Auswahlmenge', when: (r) => r.auswahlmenge,
  map: { katalogart: 'katalogart', auswahlmenge_werk: 'werk', auswahlmenge: 'auswahlmenge' }, optional: ['katalogart', 'auswahlmenge_werk'],
};

export const MODULES = [
  // ------------------------------------------------------------ 1
  {
    id: 'kataloge', nr: 1, title: 'Kataloge', tx: 'QS41',
    desc: 'Codegruppen und Codes je Katalogart.',
    main: 'kat_codes',
    tables: [
      {
        id: 'kat_gruppen', sheet: 'Codegruppen', title: 'Codegruppen', one: 'Codegruppe', sap: 'QPGR · QPGT', agreed: '2026-12-29',
        key: ['katalogart', 'codegruppe'], text: 'kurztext',
        columns: [
          katalogart('QPGR-KATALOGART'),
          col('codegruppe', 'Codegruppe', 'QPGR-CODEGRUPPE', { type: 'key', len: 8, req: true, desc: 'Schlüssel der Codegruppe' }),
          kurztext('QPGT-KURZTEXT'),
          sprache('QPGT-SPRACHE'),
          status('QPGR-STATUS'),
        ],
      },
      {
        id: 'kat_codes', sheet: 'Codes', title: 'Codes', one: 'Code', sap: 'QPCD · QPCT', agreed: '2026-12-29',
        key: ['katalogart', 'codegruppe', 'code'], text: 'kurztext',
        parent: { table: 'kat_gruppen', map: { katalogart: 'katalogart', codegruppe: 'codegruppe' } },
        columns: [
          katalogart('QPCD-KATALOGART'),
          col('codegruppe', 'Codegruppe', 'QPCD-CODEGRUPPE', { type: 'key', len: 8, req: true, desc: 'Codegruppe, zu der der Code gehört' }),
          col('code', 'Code', 'QPCD-CODE', { type: 'key', len: 4, req: true, desc: 'Schlüssel des Codes, zum Beispiel 0010' }),
          kurztext('QPCT-KURZTEXT'),
          col('langtext', 'Langtext', 'QPCT-LTEXTV', { long: true, desc: 'Ausführlicher Text zum Code in der Sprache des Kurztextes, ohne Längengrenze' }),
          sprache('QPCT-SPRACHE'),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 2
  {
    id: 'auswahlmengen', nr: 2, title: 'Auswahlmengen', tx: 'QS51',
    desc: 'Auswahlmengen je Werk mit ihren Codes und der Bewertung.',
    main: 'am_mengen',
    tables: [
      {
        id: 'am_mengen', sheet: 'Auswahlmengen', title: 'Auswahlmengen', one: 'Auswahlmenge', sap: 'QPAM', agreed: '2026-12-29',
        key: ['katalogart', 'werk', 'auswahlmenge'], text: 'kurztext',
        columns: [
          katalogart('QPAM-KATALOGART'),
          werk('QPAM-WERKS'),
          col('auswahlmenge', 'Auswahlmenge', 'QPAM-AUSWAHLMGE', { type: 'key', len: 8, req: true, desc: 'Schlüssel der Auswahlmenge' }),
          kurztext('QPAM-KTX01'),
          sprache('QPAM-SPRACHE'),
          status('QPAM-STATUS'),
        ],
      },
      {
        id: 'am_codes', sheet: 'Codes der Auswahlmenge', title: 'Codes der Auswahlmenge', one: 'Code', sap: 'QPAC', agreed: '2026-12-29',
        key: ['katalogart', 'werk', 'auswahlmenge', 'codegruppe', 'code'],
        parent: { table: 'am_mengen', map: { katalogart: 'katalogart', werk: 'werk', auswahlmenge: 'auswahlmenge' } },
        refs: [{ table: 'kat_codes', label: 'Code im Katalog', map: { katalogart: 'katalogart', codegruppe: 'codegruppe', code: 'code' } }],
        rules: [(r) => (['1', '3'].includes(r.katalogart) && !r.bewertung
          ? [{ level: 'warn', field: 'bewertung', msg: 'Bewertung fehlt (A = Annahme, R = Rückweisung)' }] : [])],
        columns: [
          katalogart('QPAC-KATALOGART'),
          werk('QPAC-WERKS'),
          col('auswahlmenge', 'Auswahlmenge', 'QPAC-AUSWAHLMGE', { type: 'key', len: 8, req: true }),
          col('codegruppe', 'Codegruppe', 'QPAC-CODEGRUPPE', { type: 'key', len: 8, req: true }),
          col('code', 'Code', 'QPAC-CODE', { type: 'key', len: 4, req: true }),
          col('bewertung', 'Bewertung', 'QPAC-BEWERTUNG', { type: 'key', len: 1, values: { A: 'Annahme', R: 'Rückweisung' }, desc: 'Bei Katalogart 1 und 3 nötig' }),
          col('fehlerklasse', 'Fehlerklasse', 'QPAC-FEHLKLASSE', { type: 'key', len: 2, desc: 'Fehlerklasse bei Rückweisung, zum Beispiel 01 kritisch, 02 Hauptfehler' }),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 3
  {
    id: 'methoden', nr: 3, title: 'Prüfmethoden', tx: 'QS31',
    desc: 'Prüfmethoden je Werk mit Version.',
    main: 'me_methoden',
    tables: [
      {
        id: 'me_methoden', sheet: 'Prüfmethoden', title: 'Prüfmethoden', one: 'Prüfmethode', sap: 'QMTB · QMTT', agreed: '2026-12-29',
        key: ['werk', 'methode', 'version'], text: 'kurztext',
        columns: [
          werk('QMTB-WERKS'),
          col('methode', 'Prüfmethode', 'QMTB-PMTNR', { type: 'key', len: 8, req: true, desc: 'Schlüssel der Prüfmethode' }),
          col('version', 'Version', 'QMTB-VERSION', { type: 'key', len: 6, def: '1', desc: 'Leer = 1' }),
          col('gueltigab', 'Gültig ab', 'QMTB-GUELTIGAB', { type: 'date', desc: 'Datum, TT.MM.JJJJ' }),
          kurztext('QMTT-KURZTEXT'),
          col('langtext', 'Langtext', 'QMTT (Langtext)', { long: true, desc: 'Ausführliche Beschreibung der Methode in der Sprache des Kurztextes, ohne Längengrenze' }),
          sprache('QMTT-SPRACHE'),
          col('suchfeld', 'Suchfeld', 'QMTB-SORTFELD', { len: 40, desc: 'Freier Suchbegriff' }),
          col('infofeld1', 'Infofeld 1', 'QMTB-DUMMY10', { len: 10, desc: 'Freies Informationsfeld' }),
          col('infofeld2', 'Infofeld 2', 'QMTB-DUMMY20', { len: 20, desc: 'Freies Informationsfeld' }),
          col('infofeld3', 'Infofeld 3', 'QMTB-DUMMY40', { len: 40, desc: 'Freies Informationsfeld' }),
          status('QMTB-LOEKZ'),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 4
  {
    id: 'merkmale', nr: 4, title: 'Stammprüfmerkmale', short: 'MICs', tx: 'QS21',
    desc: 'Stammprüfmerkmale (MICs) mit Steuerung, Toleranzen und Methodenzuordnung.',
    main: 'mk_merkmale',
    tables: [
      {
        id: 'mk_merkmale', sheet: 'Stammprüfmerkmale', title: 'Stammprüfmerkmale', one: 'Stammprüfmerkmal', sap: 'QPMK · QPMT', agreed: '2026-12-29',
        key: ['werk', 'merkmal', 'version'], text: 'kurztext',
        refs: [refAuswahlmenge],
        rules: [(r) => toleranzRegeln(r, false)], // Stammprüfmerkmale dürfen ohne Grenzen sein, der Plan setzt sie
        columns: [
          werk('QPMK-ZAEHLER'),
          col('merkmal', 'Stammprüfmerkmal', 'QPMK-MKMNR', { type: 'key', len: 8, req: true, desc: 'Schlüssel des Stammprüfmerkmals' }),
          col('version', 'Version', 'QPMK-VERSION', { type: 'key', len: 6, def: '1', desc: 'Leer = 1' }),
          col('gueltigab', 'Gültig ab', 'QPMK-GUELTIGAB', { type: 'date', desc: 'Datum, TT.MM.JJJJ' }),
          kurztext('QPMT-KURZTEXT'),
          col('langtext', 'Langtext', 'QPMT (Langtext)', { long: true, desc: 'Ausführlicher Text zum Merkmal in der Sprache des Kurztextes, ohne Längengrenze' }),
          sprache('QPMT-SPRACHE'),
          col('art', 'Merkmalsart', 'QPMK-STEUERKZ', { type: 'key', len: 2, req: true, values: MERKMALSART, desc: 'QN = quantitativ, QL = qualitativ' }),
          status('QPMK-LOEKZ'),
          col('suchfeld', 'Suchfeld', 'QPMK-SORTFELD', { len: 40 }),
          col('infofeld1', 'Infofeld 1', 'QPMK-DUMMY10', { len: 10, desc: 'Freies Informationsfeld' }),
          col('infofeld2', 'Infofeld 2', 'QPMK-DUMMY20', { len: 20, desc: 'Freies Informationsfeld' }),
          col('infofeld3', 'Infofeld 3', 'QPMK-DUMMY40', { len: 40, desc: 'Freies Informationsfeld' }),
          col('pflicht', 'Pflichtmerkmal', 'QPMK-STEUERKZ', { type: 'flag', desc: 'X = Pflichtmerkmal, leer = Kannmerkmal' }),
          col('erfassung', 'Ergebniserfassung', 'QPMK-STEUERKZ', { type: 'key', len: 1, values: ERFASSUNG }),
          col('stichprobe', 'Stichprobenverfahren', 'QPMK-STEUERKZ', { type: 'flag', desc: 'X = Stichprobenverfahren im Plan erforderlich' }),
          ...quantFelder('QPMK'),
        ],
      },
      {
        id: 'mk_methoden', sheet: 'Methodenzuordnung', title: 'Methodenzuordnung', one: 'Methodenzuordnung', sap: 'QPMZ', agreed: '2026-12-29',
        key: ['werk', 'merkmal', 'version', 'methode_werk', 'methode'],
        parent: { table: 'mk_merkmale', map: { werk: 'werk', merkmal: 'merkmal', version: 'version' } },
        refs: [{ table: 'me_methoden', label: 'Prüfmethode', map: { methode_werk: 'werk', methode: 'methode', methode_version: 'version' }, optional: ['methode_version'] }],
        columns: [
          werk('QPMZ-ZAEHLER'),
          col('merkmal', 'Stammprüfmerkmal', 'QPMZ-MKMNR', { type: 'key', len: 8, req: true }),
          col('version', 'Version', 'QPMZ-VERSION', { type: 'key', len: 6, def: '1' }),
          col('methode_werk', 'Werk der Methode', 'QPMZ-WERKS', { type: 'key', len: 4, req: true }),
          col('methode', 'Prüfmethode', 'QPMZ-PMTNR', { type: 'key', len: 8, req: true }),
          col('methode_version', 'Version der Methode', 'QPMZ-PMTVERSION', { type: 'key', len: 6, desc: 'Leer = jede Version' }),
        ],
      },
    ],
  },
  // ------------------------------------------------------------ 5
  {
    id: 'pruefplaene', nr: 5, title: 'Prüfpläne', tx: 'QP01',
    desc: 'Prüfpläne in vier Stufen: Plankopf, Vorgänge, Prüfmerkmale, Materialzuordnung.',
    main: 'pp_kopf',
    stages: ['pp_kopf', 'pp_vorgaenge', 'pp_merkmale', 'pp_material'],
    tables: [
      {
        id: 'pp_kopf', sheet: 'Plankopf', title: 'Plankopf', one: 'Prüfplan', sap: 'PLKO', agreed: '2026-12-29',
        key: ['plangruppe', 'zaehler'], text: 'kurztext',
        rules: [(r) => (r.losvon !== '' && r.losbis !== '' && r.losvon != null && r.losbis != null && r.losvon > r.losbis
          ? [{ level: 'error', field: 'losvon', msg: 'Losgröße von liegt über Losgröße bis' }] : [])],
        columns: [
          plangruppe('PLKO-PLNNR'),
          zaehler('PLKO-PLNAL'),
          kurztext('PLKO-KTEXT'),
          col('langtext', 'Langtext', 'PLKO (Langtext)', { long: true, desc: 'Ausführlicher Text zum Plan in der Sprache des Kurztextes, ohne Längengrenze' }),
          sprache('PLKO-SPRAS'),
          werk('PLKO-WERKS'),
          col('verwendung', 'Verwendung', 'PLKO-VERWE', { type: 'key', len: 3, req: true, desc: 'Zum Beispiel 5 Wareneingang, 6 Warenausgang, 3 Universal' }),
          col('status', 'Status', 'PLKO-STATU', { type: 'key', len: 3, def: '4', values: PLAN_STATUS, desc: 'Leer = 4 (Freigegeben allgemein)' }),
          col('gueltigab', 'Gültig ab', 'PLKO-DATUV', { type: 'date', req: true, desc: 'Stichtag, TT.MM.JJJJ' }),
          col('planergruppe', 'Planergruppe', 'PLKO-VAGRP', { type: 'key', len: 3 }),
          col('losvon', 'Losgröße von', 'PLKO-LOSVN', { type: 'num' }),
          col('losbis', 'Losgröße bis', 'PLKO-LOSBS', { type: 'num', desc: 'Leer = 99.999.999' }),
          col('mengeneinheit', 'Mengeneinheit', 'PLKO-PLNME', { len: 3, desc: 'Mengeneinheit des Plans, zum Beispiel ST' }),
          col('pruefpunkte', 'Prüfpunkte', 'PLKO-SLWBEZ', { type: 'key', len: 3, desc: 'Nur bei Prüfpunkten' }),
          col('dynebene', 'Dynamisierungsebene', 'PLKO-QDYNHEAD', { type: 'key', len: 1, desc: 'Leer = keine Dynamisierung' }),
          col('dynregel', 'Dynamisierungsregel', 'PLKO-QDYNREGEL', { type: 'key', len: 3 }),
        ],
      },
      {
        id: 'pp_vorgaenge', sheet: 'Vorgänge', title: 'Vorgänge', one: 'Vorgang', sap: 'PLPO', agreed: '2026-12-29',
        key: ['plangruppe', 'zaehler', 'vorgang'], text: 'kurztext',
        parent: { table: 'pp_kopf', map: { plangruppe: 'plangruppe', zaehler: 'zaehler' } },
        columns: [
          plangruppe('PLPO-PLNNR'),
          zaehler('PLPO-PLNAL'),
          vorgang('PLPO-VORNR'),
          kurztext('PLPO-LTXA1'),
          col('langtext', 'Langtext', 'PLPO (Langtext)', { long: true, desc: 'Ausführlicher Text zum Vorgang, zum Beispiel eine Prüfanweisung in der Sprache des Kurztextes, ohne Längengrenze' }),
          col('arbeitsplatz', 'Arbeitsplatz', 'PLPO-ARBPL', { type: 'key', len: 8, desc: 'Muss in SAP schon bestehen; das Cockpit legt keine Arbeitsplätze an' }),
          werk('PLPO-WERKS'),
          col('steuerschluessel', 'Steuerschlüssel', 'PLPO-STEUS', { type: 'key', len: 4, req: true, desc: 'Zum Beispiel QM01' }),
          col('basismenge', 'Basismenge', 'PLPO-BMSCH', { type: 'num' }),
          col('mengeneinheit', 'Mengeneinheit', 'PLPO-MEINH', { len: 3 }),
          col('erfassungssicht', 'Erfassungssicht', 'PLPO-ERFSICHT', { type: 'key', len: 2 }),
          col('stichprobenverfahren', 'Stichprobenverfahren', 'PLMK-STICHPRVER', { type: 'key', len: 8, desc: 'Gilt für alle Prüfmerkmale des Vorgangs, bei denen die Spalte Stichprobenverfahren leer ist. SAP führt das Feld am Merkmal, nicht am Vorgang' }),
        ],
      },
      {
        id: 'pp_merkmale', sheet: 'Prüfmerkmale', title: 'Prüfmerkmale', one: 'Prüfmerkmal', sap: 'PLMK', agreed: '2026-12-29',
        key: ['plangruppe', 'zaehler', 'vorgang', 'merkmalnr'], text: 'kurztext',
        parent: { table: 'pp_vorgaenge', map: { plangruppe: 'plangruppe', zaehler: 'zaehler', vorgang: 'vorgang' } },
        refs: [
          { table: 'mk_merkmale', label: 'Stammprüfmerkmal', when: (r) => r.mic, map: { mic_werk: 'werk', mic: 'merkmal', mic_version: 'version' }, optional: ['mic_werk', 'mic_version'] },
          { table: 'me_methoden', label: 'Prüfmethode', when: (r) => r.methode, map: { methode_werk: 'werk', methode: 'methode' }, optional: ['methode_werk'] },
          refAuswahlmenge,
        ],
        rules: [
          (r) => toleranzRegeln(r),
          (r) => (!r.mic && !r.kurztext ? [{ level: 'error', field: 'kurztext', msg: 'Ohne Stammprüfmerkmal ist ein Kurztext nötig' }] : []),
        ],
        columns: [
          plangruppe('PLMK-PLNNR'),
          zaehler('PLMK-PLNAL'),
          vorgang('PLPO-VORNR', { desc: 'Vorgang, zu dem das Merkmal gehört' }),
          col('merkmalnr', 'Merkmalsnummer', 'PLMK-MERKNR', { type: 'key', len: 4, pad: 4, req: true, desc: 'Laufende Nummer im Vorgang, zum Beispiel 0010' }),
          col('mic', 'Stammprüfmerkmal', 'PLMK-VERWMERKM', { type: 'key', len: 8, desc: 'Leer = Merkmal ohne Stammprüfmerkmal' }),
          col('mic_werk', 'Werk des Stammprüfmerkmals', 'PLMK-QPMK_WERKS', { type: 'key', len: 4 }),
          col('mic_version', 'Version des Stammprüfmerkmals', 'PLMK-MKVERSION', { type: 'key', len: 6 }),
          kurztext('PLMK-KURZTEXT', { req: false, desc: 'Leer = Text des Stammprüfmerkmals' }),
          col('langtext', 'Langtext', 'PLMK (Langtext)', { long: true, desc: 'Ausführlicher Text zum Merkmal in der Sprache des Kurztextes, ohne Längengrenze' }),
          col('art', 'Merkmalsart', 'PLMK-STEUERKZ', { type: 'key', len: 2, req: true, values: MERKMALSART, desc: 'QN = quantitativ, QL = qualitativ' }),
          col('pflicht', 'Pflichtmerkmal', 'PLMK-STEUERKZ', { type: 'flag', desc: 'X = Pflichtmerkmal, leer = Kannmerkmal' }),
          col('erfassung', 'Ergebniserfassung', 'PLMK-STEUERKZ', { type: 'key', len: 1, values: ERFASSUNG }),
          col('methode', 'Prüfmethode', 'PLMK-PMETHODE', { type: 'key', len: 8 }),
          col('methode_werk', 'Werk der Methode', 'PLMK-QMTB_WERKS', { type: 'key', len: 4 }),
          col('stichprobenverfahren', 'Stichprobenverfahren', 'PLMK-STICHPRVER', { type: 'key', len: 8, desc: 'Leer = Stichprobenverfahren des Vorgangs' }),
          col('probemengeneinheit', 'Probemengeneinheit', 'PLMK-PROBEMGEH', { len: 3 }),
          col('basisprobemenge', 'Basisprobemenge', 'PLMK-PRUEFEINH', { type: 'num' }),
          ...quantFelder('PLMK'),
          col('dynregel', 'Dynamisierungsregel', 'PLMK-QDYNREGEL', { type: 'key', len: 3 }),
          col('infofeld1', 'Infofeld 1', 'PLMK-DUMMY10', { len: 10, desc: 'Freies Informationsfeld' }),
          col('infofeld2', 'Infofeld 2', 'PLMK-DUMMY20', { len: 20, desc: 'Freies Informationsfeld' }),
          col('infofeld3', 'Infofeld 3', 'PLMK-DUMMY40', { len: 40, desc: 'Freies Informationsfeld' }),
        ],
      },
      {
        id: 'pp_material', sheet: 'Materialzuordnung', title: 'Materialzuordnung', one: 'Materialzuordnung', sap: 'MAPL', agreed: '2026-12-29',
        key: ['plangruppe', 'zaehler', 'material', 'werk'],
        parent: { table: 'pp_kopf', map: { plangruppe: 'plangruppe', zaehler: 'zaehler' } },
        columns: [
          plangruppe('MAPL-PLNNR'),
          zaehler('MAPL-PLNAL'),
          col('material', 'Material', 'MAPL-MATNR', { type: 'key', len: 40, req: true, desc: 'Materialnummer' }),
          werk('MAPL-WERKS'),
          col('lieferant', 'Lieferant', 'MAPL-LIFNR', { type: 'key', len: 10, desc: 'Nur bei lieferantenbezogener Zuordnung' }),
          col('kunde', 'Kunde', 'MAPL-KUNR', { type: 'key', len: 10, desc: 'Nur bei kundenbezogener Zuordnung' }),
        ],
      },
    ],
  },
];

export const TABLES = {};
for (const m of MODULES) for (const t of m.tables) { t.module = m.id; TABLES[t.id] = t; }

// Module, die sich eine Excel-Datei teilen. Eine Datei enthält dann die Blätter
// aller beteiligten Module, und sie lässt sich in jedem davon hochladen.
// mod.upload = die Blätter der Datei, mod.fileTitle = ihr Name in Vorlage und Export.
const GEMEINSAME_DATEIEN = [
  { title: 'Kataloge und Auswahlmengen', modules: ['kataloge', 'auswahlmengen'] },
];
for (const m of MODULES) { m.upload = m.tables; m.fileTitle = m.title; }
for (const g of GEMEINSAME_DATEIEN) {
  const mods = MODULES.filter((m) => g.modules.includes(m.id));
  const alle = mods.flatMap((m) => m.tables);
  for (const m of mods) { m.upload = alle; m.fileTitle = g.title; m.partner = mods.filter((x) => x !== m).map((x) => x.title); }
}

export const moduleById = (id) => MODULES.find((m) => m.id === id);
export const colOf = (table, key) => table.columns.find((c) => c.key === key);
export const keyOf = (table, row) => table.key.map((k) => (row[k] == null ? '' : row[k])).join('|');
