// Beispieldaten: ein kleiner, in sich stimmiger Datenbestand zum Ausprobieren.
// Dieselben Zeilen stehen in den "Vorlagen mit Beispielen". Im Cockpit sind sie
// als Beispiel gekennzeichnet und lassen sich mit einem Klick entfernen.
//
// Bewusst unvollständig an drei Stellen, damit die Übersicht etwas zeigt:
// Französisch ist nur teilweise übersetzt, Plan 50000003 hat noch keine
// Merkmale, und ein Planmerkmal verweist auf ein Stammprüfmerkmal, das fehlt.

const W = '1000';
const rows = (cols, data) => data.map((d) => Object.fromEntries(cols.map((c, i) => [c, d[i]])));

export const DEMO = {
  kataloge: {
    kat_gruppen: rows(['katalogart', 'codegruppe', 'kurztext', 'sprache', 'status'], [
      ['1', 'OBERFL', 'Oberflächenbeurteilung', 'DE', '2'],
      ['1', 'SICHT', 'Sichtprüfung allgemein', 'DE', '2'],
      ['1', 'LEHRE', 'Lehrenprüfung', 'DE', '2'],
      ['9', 'MASS', 'Maßfehler', 'DE', '2'],
      ['9', 'OBFL', 'Oberflächenfehler', 'DE', '2'],
      ['3', 'VE', 'Verwendungsentscheid', 'DE', '2'],
    ]),
    kat_codes: rows(['katalogart', 'codegruppe', 'code', 'kurztext', 'sprache'], [
      ['1', 'OBERFL', '0010', 'Oberfläche in Ordnung', 'DE'],
      ['1', 'OBERFL', '0020', 'Kratzer', 'DE'],
      ['1', 'OBERFL', '0030', 'Lunker', 'DE'],
      ['1', 'OBERFL', '0040', 'Verfärbung', 'DE'],
      ['1', 'SICHT', '0010', 'In Ordnung', 'DE'],
      ['1', 'SICHT', '0020', 'Nicht in Ordnung', 'DE'],
      ['1', 'LEHRE', '0010', 'Lehrenhaltig', 'DE'],
      ['1', 'LEHRE', '0020', 'Nicht lehrenhaltig', 'DE'],
      ['9', 'MASS', '0010', 'Maß unterschritten', 'DE'],
      ['9', 'MASS', '0020', 'Maß überschritten', 'DE'],
      ['9', 'OBFL', '0010', 'Kratzer', 'DE'],
      ['9', 'OBFL', '0020', 'Korrosion', 'DE'],
      ['9', 'OBFL', '0030', 'Grat', 'DE'],
      ['3', 'VE', 'A', 'Annahme', 'DE'],
      ['3', 'VE', 'AB', 'Annahme mit Auflage', 'DE'],
      ['3', 'VE', 'R', 'Rückweisung', 'DE'],
    ]),
    kat_txt: rows(['katalogart', 'codegruppe', 'code', 'sprache', 'kurztext'], [
      ['1', 'OBERFL', '', 'EN', 'Surface assessment'],
      ['1', 'SICHT', '', 'EN', 'General visual inspection'],
      ['1', 'LEHRE', '', 'EN', 'Gauge inspection'],
      ['9', 'MASS', '', 'EN', 'Dimensional defect'],
      ['9', 'OBFL', '', 'EN', 'Surface defect'],
      ['3', 'VE', '', 'EN', 'Usage decision'],
      ['1', 'OBERFL', '0010', 'EN', 'Surface OK'],
      ['1', 'OBERFL', '0020', 'EN', 'Scratch'],
      ['1', 'OBERFL', '0030', 'EN', 'Blowhole'],
      ['1', 'OBERFL', '0040', 'EN', 'Discoloration'],
      ['1', 'SICHT', '0010', 'EN', 'OK'],
      ['1', 'SICHT', '0020', 'EN', 'Not OK'],
      ['1', 'LEHRE', '0010', 'EN', 'Within gauge'],
      ['1', 'LEHRE', '0020', 'EN', 'Out of gauge'],
      ['9', 'MASS', '0010', 'EN', 'Below dimension'],
      ['9', 'MASS', '0020', 'EN', 'Above dimension'],
      ['9', 'OBFL', '0010', 'EN', 'Scratch'],
      ['9', 'OBFL', '0020', 'EN', 'Corrosion'],
      ['9', 'OBFL', '0030', 'EN', 'Burr'],
      ['3', 'VE', 'A', 'EN', 'Acceptance'],
      ['3', 'VE', 'AB', 'EN', 'Conditional acceptance'],
      ['3', 'VE', 'R', 'EN', 'Rejection'],
      ['1', 'OBERFL', '', 'FR', 'Évaluation de surface'],
      ['1', 'OBERFL', '0010', 'FR', 'Surface conforme'],
      ['1', 'OBERFL', '0020', 'FR', 'Rayure'],
      ['1', 'SICHT', '0010', 'FR', 'Conforme'],
      ['1', 'SICHT', '0020', 'FR', 'Non conforme'],
      ['3', 'VE', 'A', 'FR', 'Acceptation'],
      ['3', 'VE', 'R', 'FR', 'Refus'],
    ]),
  },

  auswahlmengen: {
    am_mengen: rows(['katalogart', 'werk', 'auswahlmenge', 'kurztext', 'sprache', 'status'], [
      ['1', W, 'OBERFL01', 'Oberfläche i.O. / n.i.O.', 'DE', '2'],
      ['1', W, 'SICHT01', 'Sichtprüfung i.O. / n.i.O.', 'DE', '2'],
      ['1', W, 'LEHRE01', 'Lehrenprüfung', 'DE', '2'],
      ['3', W, 'VE01', 'Verwendungsentscheid Wareneingang', 'DE', '2'],
    ]),
    am_codes: rows(['katalogart', 'werk', 'auswahlmenge', 'codegruppe', 'code', 'bewertung', 'fehlerklasse'], [
      ['1', W, 'OBERFL01', 'OBERFL', '0010', 'A', ''],
      ['1', W, 'OBERFL01', 'OBERFL', '0020', 'R', '02'],
      ['1', W, 'OBERFL01', 'OBERFL', '0030', 'R', '01'],
      ['1', W, 'OBERFL01', 'OBERFL', '0040', 'R', '03'],
      ['1', W, 'SICHT01', 'SICHT', '0010', 'A', ''],
      ['1', W, 'SICHT01', 'SICHT', '0020', 'R', '02'],
      ['1', W, 'LEHRE01', 'LEHRE', '0010', 'A', ''],
      ['1', W, 'LEHRE01', 'LEHRE', '0020', 'R', '02'],
      ['3', W, 'VE01', 'VE', 'A', 'A', ''],
      ['3', W, 'VE01', 'VE', 'AB', 'A', ''],
      ['3', W, 'VE01', 'VE', 'R', 'R', ''],
    ]),
    am_txt: rows(['katalogart', 'werk', 'auswahlmenge', 'sprache', 'kurztext'], [
      ['1', W, 'OBERFL01', 'EN', 'Surface OK / not OK'],
      ['1', W, 'SICHT01', 'EN', 'Visual inspection OK / not OK'],
      ['1', W, 'LEHRE01', 'EN', 'Gauge inspection'],
      ['3', W, 'VE01', 'EN', 'Usage decision goods receipt'],
      ['1', W, 'OBERFL01', 'FR', 'Surface conforme / non conforme'],
    ]),
  },

  methoden: {
    me_methoden: rows(['werk', 'methode', 'version', 'gueltigab', 'kurztext', 'sprache', 'suchfeld', 'status'], [
      [W, 'MESS-001', '1', '01.01.2026', 'Längenmessung mit Messschieber', 'DE', 'LAENGE', '2'],
      [W, 'MIKR-001', '1', '01.01.2026', 'Messung mit Bügelmessschraube', 'DE', 'DURCHMESSER', '2'],
      [W, 'SICH-001', '1', '01.01.2026', 'Sichtprüfung nach Grenzmuster', 'DE', 'SICHT', '2'],
      [W, 'HRC-001', '1', '01.01.2026', 'Härteprüfung nach Rockwell (HRC)', 'DE', 'HAERTE', '2'],
      [W, 'RAUH-001', '1', '01.01.2026', 'Rauheitsmessung im Tastschnitt', 'DE', 'RAUHEIT', '2'],
      [W, 'LEHR-001', '1', '01.01.2026', 'Gewindeprüfung mit Grenzlehrdorn', 'DE', 'GEWINDE', '2'],
    ]),
    me_txt: rows(['werk', 'methode', 'version', 'sprache', 'kurztext'], [
      [W, 'MESS-001', '1', 'EN', 'Length measurement with caliper'],
      [W, 'MIKR-001', '1', 'EN', 'Measurement with micrometer'],
      [W, 'SICH-001', '1', 'EN', 'Visual inspection against limit sample'],
      [W, 'HRC-001', '1', 'EN', 'Rockwell hardness test (HRC)'],
      [W, 'RAUH-001', '1', 'EN', 'Roughness measurement, stylus method'],
      [W, 'LEHR-001', '1', 'EN', 'Thread check with plug gauge'],
      [W, 'MESS-001', '1', 'FR', 'Mesure de longueur au pied à coulisse'],
      [W, 'SICH-001', '1', 'FR', 'Contrôle visuel selon échantillon limite'],
    ]),
  },

  merkmale: {
    mk_merkmale: rows(['werk', 'merkmal', 'version', 'gueltigab', 'kurztext', 'sprache', 'art', 'status', 'suchfeld', 'pflicht', 'erfassung', 'stichprobe',
      'nachkommastellen', 'masseinheit', 'sollwert', 'untergrenze', 'obergrenze', 'katalogart', 'auswahlmenge', 'auswahlmenge_werk'], [
      [W, 'LAENGE01', '1', '01.01.2026', 'Länge', 'DE', 'QN', '2', 'LAENGE', 'X', 'E', 'X', 2, 'mm', '', '', '', '', '', ''],
      [W, 'DURCHM01', '1', '01.01.2026', 'Außendurchmesser', 'DE', 'QN', '2', 'DURCHMESSER', 'X', 'E', 'X', 3, 'mm', '', '', '', '', '', ''],
      [W, 'HAERTE01', '1', '01.01.2026', 'Härte HRC', 'DE', 'QN', '2', 'HAERTE', 'X', 'E', 'X', 1, 'HRC', 60, 58, 62, '', '', ''],
      [W, 'RAUH0001', '1', '01.01.2026', 'Rauheit Rz', 'DE', 'QN', '2', 'RAUHEIT', '', 'S', 'X', 1, 'µm', '', '', 6.3, '', '', ''],
      [W, 'OBERFL01', '1', '01.01.2026', 'Oberflächenbeschaffenheit', 'DE', 'QL', '2', 'OBERFLAECHE', 'X', 'S', 'X', '', '', '', '', '', '1', 'OBERFL01', W],
      [W, 'SICHT001', '1', '01.01.2026', 'Sichtprüfung Verpackung, Kennzeichnung', 'DE', 'QL', '2', 'SICHT', 'X', 'S', 'X', '', '', '', '', '', '1', 'SICHT01', W],
      [W, 'GEWINDE1', '1', '01.01.2026', 'Gewinde lehrenhaltig', 'DE', 'QL', '2', 'GEWINDE', 'X', 'S', 'X', '', '', '', '', '', '1', 'LEHRE01', W],
    ]),
    mk_methoden: rows(['werk', 'merkmal', 'version', 'methode_werk', 'methode', 'methode_version'], [
      [W, 'LAENGE01', '1', W, 'MESS-001', '1'],
      [W, 'DURCHM01', '1', W, 'MIKR-001', '1'],
      [W, 'DURCHM01', '1', W, 'MESS-001', '1'],
      [W, 'HAERTE01', '1', W, 'HRC-001', '1'],
      [W, 'RAUH0001', '1', W, 'RAUH-001', '1'],
      [W, 'OBERFL01', '1', W, 'SICH-001', '1'],
      [W, 'SICHT001', '1', W, 'SICH-001', '1'],
      [W, 'GEWINDE1', '1', W, 'LEHR-001', '1'],
    ]),
    mk_txt: rows(['werk', 'merkmal', 'version', 'sprache', 'kurztext'], [
      [W, 'LAENGE01', '1', 'EN', 'Length'],
      [W, 'DURCHM01', '1', 'EN', 'Outer diameter'],
      [W, 'HAERTE01', '1', 'EN', 'Hardness HRC'],
      [W, 'RAUH0001', '1', 'EN', 'Roughness Rz'],
      [W, 'OBERFL01', '1', 'EN', 'Surface condition'],
      [W, 'SICHT001', '1', 'EN', 'Visual check of packaging and labelling'],
      [W, 'GEWINDE1', '1', 'EN', 'Thread within gauge'],
      [W, 'LAENGE01', '1', 'FR', 'Longueur'],
      [W, 'DURCHM01', '1', 'FR', 'Diamètre extérieur'],
      [W, 'HAERTE01', '1', 'FR', 'Dureté HRC'],
    ]),
  },


  pruefplaene: {
    pp_kopf: rows(['plangruppe', 'zaehler', 'kurztext', 'sprache', 'werk', 'verwendung', 'status', 'gueltigab', 'planergruppe', 'losvon', 'losbis', 'mengeneinheit'], [
      ['50000001', '01', 'Wareneingangsprüfung Welle Ø25', 'DE', W, '5', '4', '01.01.2026', 'Q01', 1, 99999999, 'ST'],
      ['50000002', '01', 'Endprüfung Gehäuse G-200', 'DE', W, '6', '4', '01.01.2026', 'Q01', 1, 99999999, 'ST'],
      ['50000003', '01', 'Wareneingangsprüfung Schrauben M8', 'DE', W, '5', '2', '01.01.2026', 'Q01', 1, 99999999, 'ST'],
      ['50000004', '01', 'Wareneingangsprüfung Dichtringe', 'DE', W, '5', '1', '01.01.2026', 'Q01', 1, 99999999, 'ST'],
    ]),
    pp_vorgaenge: rows(['plangruppe', 'zaehler', 'vorgang', 'kurztext', 'arbeitsplatz', 'werk', 'steuerschluessel', 'basismenge', 'mengeneinheit'], [
      ['50000001', '01', '0010', 'Sichtprüfung', 'QP-WE', W, 'QM01', 1, 'ST'],
      ['50000001', '01', '0020', 'Maßprüfung', 'QP-MESS', W, 'QM01', 1, 'ST'],
      ['50000001', '01', '0030', 'Werkstoffprüfung', 'QP-LAB', W, 'QM01', 1, 'ST'],
      ['50000002', '01', '0010', 'Maßprüfung Gehäuse', 'QP-MESS', W, 'QM01', 1, 'ST'],
      ['50000002', '01', '0020', 'Endkontrolle', 'QP-END', W, 'QM01', 1, 'ST'],
      ['50000003', '01', '0010', 'Sichtprüfung', 'QP-WE', W, 'QM01', 1, 'ST'],
      ['50000003', '01', '0020', 'Gewindeprüfung', 'QP-MESS', W, 'QM01', 1, 'ST'],
    ]),
    pp_merkmale: rows(['plangruppe', 'zaehler', 'vorgang', 'merkmalnr', 'mic', 'mic_werk', 'mic_version', 'kurztext', 'art', 'methode', 'methode_werk',
      'stichprobenverfahren', 'probemengeneinheit', 'basisprobemenge', 'nachkommastellen', 'masseinheit', 'sollwert', 'untergrenze', 'obergrenze',
      'katalogart', 'auswahlmenge', 'auswahlmenge_werk'], [
      ['50000001', '01', '0010', '0010', 'SICHT001', W, '1', 'Sichtprüfung Verpackung, Kennzeichnung', 'QL', 'SICH-001', W, 'FIX-01', 'ST', 1, '', '', '', '', '', '1', 'SICHT01', W],
      ['50000001', '01', '0010', '0020', 'OBERFL01', W, '1', 'Oberflächenbeschaffenheit', 'QL', 'SICH-001', W, 'SKIP-S1', 'ST', 1, '', '', '', '', '', '1', 'OBERFL01', W],
      ['50000001', '01', '0020', '0010', 'DURCHM01', W, '1', 'Außendurchmesser Ø25 h6', 'QN', 'MIKR-001', W, 'SKIP-S1', 'ST', 1, 3, 'mm', 25, 24.987, 25, '', '', ''],
      ['50000001', '01', '0020', '0020', 'LAENGE01', W, '1', 'Gesamtlänge', 'QN', 'MESS-001', W, 'SKIP-S1', 'ST', 1, 2, 'mm', 100, 99.9, 100.1, '', '', ''],
      ['50000001', '01', '0020', '0030', 'RAUH0001', W, '1', 'Rauheit Rz Lagersitz', 'QN', 'RAUH-001', W, 'FIX-03', 'ST', 1, 1, 'µm', '', '', 6.3, '', '', ''],
      ['50000001', '01', '0030', '0010', 'HAERTE01', W, '1', 'Härte HRC', 'QN', 'HRC-001', W, 'FIX-03', 'ST', 1, 1, 'HRC', 60, 58, 62, '', '', ''],
      ['50000002', '01', '0010', '0010', 'LAENGE01', W, '1', 'Gehäuselänge', 'QN', 'MESS-001', W, 'SKIP-S1', 'ST', 1, 2, 'mm', 200, 199.8, 200.2, '', '', ''],
      ['50000002', '01', '0010', '0020', 'DURCHM01', W, '1', 'Bohrung Ø40 H7', 'QN', 'MIKR-001', W, 'SKIP-S1', 'ST', 1, 3, 'mm', 40, 40, 40.025, '', '', ''],
      ['50000002', '01', '0020', '0010', 'OBERFL01', W, '1', 'Oberflächenbeschaffenheit', 'QL', 'SICH-001', W, 'FIX-01', 'ST', 1, '', '', '', '', '', '1', 'OBERFL01', W],
      ['50000002', '01', '0020', '0020', 'DREHMOM1', W, '1', 'Anzugsdrehmoment Deckelschrauben', 'QN', '', '', 'FIX-03', 'ST', 1, 1, 'Nm', 25, 23, 27, '', '', ''],
    ]),
    pp_material: rows(['plangruppe', 'zaehler', 'material', 'werk', 'lieferant', 'kunde'], [
      ['50000001', '01', 'WELLE-25-100', W, '', ''],
      ['50000001', '01', 'WELLE-25-150', W, '', ''],
      ['50000002', '01', 'GEH-G200', W, '', ''],
      ['50000002', '01', 'GEH-G200-L', W, '', ''],
    ]),
    pp_txt: rows(['plangruppe', 'zaehler', 'vorgang', 'merkmalnr', 'sprache', 'kurztext'], [
      ['50000001', '01', '', '', 'EN', 'Goods receipt inspection shaft Ø25'],
      ['50000001', '01', '0010', '', 'EN', 'Visual inspection'],
      ['50000001', '01', '0020', '', 'EN', 'Dimensional inspection'],
      ['50000001', '01', '0030', '', 'EN', 'Material testing'],
      ['50000001', '01', '0010', '0010', 'EN', 'Visual check of packaging and labelling'],
      ['50000001', '01', '0010', '0020', 'EN', 'Surface condition'],
      ['50000001', '01', '0020', '0010', 'EN', 'Outer diameter Ø25 h6'],
      ['50000001', '01', '0020', '0020', 'EN', 'Overall length'],
      ['50000001', '01', '0020', '0030', 'EN', 'Roughness Rz bearing seat'],
      ['50000001', '01', '0030', '0010', 'EN', 'Hardness HRC'],
      ['50000002', '01', '', '', 'EN', 'Final inspection housing G-200'],
      ['50000002', '01', '0010', '', 'EN', 'Dimensional inspection housing'],
      ['50000002', '01', '0020', '', 'EN', 'Final check'],
    ]),
  },
};

// Die Übersetzungslisten oben sind nur eine kompakte Schreibweise. In Excel und im
// Cockpit stehen Übersetzungen als Spalten am Datensatz: hier werden sie als
// tx = {EN: '…', FR: '…'} an die passende Zeile gehängt und die Listen entfernt.
const ZIEL = {
  kat_txt: [['kat_codes', ['katalogart', 'codegruppe', 'code']], ['kat_gruppen', ['katalogart', 'codegruppe']]],
  am_txt: [['am_mengen', ['katalogart', 'werk', 'auswahlmenge']]],
  me_txt: [['me_methoden', ['werk', 'methode', 'version']]],
  mk_txt: [['mk_merkmale', ['werk', 'merkmal', 'version']]],
  pp_txt: [['pp_merkmale', ['plangruppe', 'zaehler', 'vorgang', 'merkmalnr']], ['pp_vorgaenge', ['plangruppe', 'zaehler', 'vorgang']], ['pp_kopf', ['plangruppe', 'zaehler']]],
};
const LANGTEXTE = {
  '1|OBERFL|0030': 'Offene Hohlstelle im Gussgefüge, an der bearbeiteten Fläche sichtbar. Ab einem Durchmesser von 0,5 mm als Lunker bewerten.',
  '9|OBFL|0030': 'Scharfkantiger Materialüberstand an Schnitt- oder Bohrkanten. Verletzungsgefahr und Montageproblem, deshalb immer als Fehler erfassen.',
};
for (const r of DEMO.kataloge.kat_codes) {
  const t = LANGTEXTE[[r.katalogart, r.codegruppe, r.code].join('|')];
  if (t) r.langtext = t;
}

// Prüfpläne: Langtexte, Stichprobenverfahren am Vorgang, Steuerkennzeichen und Infofelder am Planmerkmal
{
  const P = DEMO.pruefplaene;
  const kopf = (g) => P.pp_kopf.find((r) => r.plangruppe === g);
  const vg = (g, v) => P.pp_vorgaenge.find((r) => r.plangruppe === g && r.vorgang === v);
  const mk = (g, v, n) => P.pp_merkmale.find((r) => r.plangruppe === g && r.vorgang === v && r.merkmalnr === n);
  kopf('50000001').langtext = 'Wareneingangsprüfung für geschliffene Wellen Ø25 mm. Gilt für alle Lieferanten; Lieferungen ohne Werkszeugnis werden gesperrt.';
  vg('50000001', '0020').langtext = 'Teile vor der Messung mindestens zwei Stunden im Messraum temperieren. Messmittel vor Beginn mit dem Einstellnormal prüfen.';
  // Vorgang 0020 gibt das Stichprobenverfahren vor; zwei seiner Merkmale übernehmen es
  vg('50000001', '0020').stichprobenverfahren = 'SKIP-S1';
  mk('50000001', '0020', '0010').stichprobenverfahren = '';
  mk('50000001', '0020', '0020').stichprobenverfahren = '';
  for (const m of P.pp_merkmale) { m.pflicht = 'X'; m.erfassung = m.art === 'QN' ? 'E' : 'S'; }
  Object.assign(mk('50000001', '0020', '0030'), { pflicht: '', erfassung: 'S' });
  Object.assign(mk('50000001', '0020', '0010'), {
    langtext: 'Durchmesser am Lagersitz in zwei Ebenen messen, jeweils um 90° versetzt. Der größte Wert wird erfasst.',
    infofeld1: 'h6', infofeld2: 'Zeichnung W-25-01', infofeld3: 'Funktionsmaß Lagersitz',
  });
}

// Langtext und Infofelder an zwei Beispielmerkmalen
Object.assign(DEMO.merkmale.mk_merkmale.find((r) => r.merkmal === 'HAERTE01'), {
  langtext: 'Härte der Funktionsfläche nach dem Vergüten. Messstelle laut Zeichnung, drei Eindrücke, der Mittelwert wird erfasst.',
  infofeld1: 'ISO 6508', infofeld2: 'Härteprüfgerät', infofeld3: 'Funktionsmerkmal',
});
Object.assign(DEMO.merkmale.mk_merkmale.find((r) => r.merkmal === 'OBERFL01'), {
  langtext: 'Sichtprüfung der bearbeiteten Flächen bei Tageslicht oder gleichwertiger Beleuchtung, ohne Vergrößerung.',
  infofeld1: 'SICHT',
});

// Langtext und Infofelder an zwei Beispielmethoden
Object.assign(DEMO.methoden.me_methoden.find((r) => r.methode === 'MESS-001'), {
  langtext: 'Messung mit digitalem Messschieber, Ablesung 0,01 mm. Messflächen vor der Messung reinigen, Werkstück bei 20 °C temperieren.',
  infofeld1: 'DIN 862', infofeld2: 'Messschieber 150 mm', infofeld3: 'Prüfmittelgruppe Längenmessung',
});
Object.assign(DEMO.methoden.me_methoden.find((r) => r.methode === 'HRC-001'), {
  langtext: 'Härteprüfung nach Rockwell, Verfahren C. Drei Eindrücke je Probe, Mittelwert als Ergebnis.',
  infofeld1: 'ISO 6508', infofeld2: 'Härteprüfgerät',
});

for (const mod of Object.values(DEMO)) {
  for (const [txt, ziele] of Object.entries(ZIEL)) {
    if (!mod[txt]) continue;
    for (const t of mod[txt]) {
      const [table, key] = ziele.find(([, k]) => k.every((f) => t[f] !== ''));
      const row = mod[table].find((r) => key.every((f) => r[f] === t[f]));
      (row.tx ||= {})[t.sprache] = t.kurztext;
    }
    delete mod[txt];
  }
}

// Als Rohzeilen, wie sie aus einer Excel-Datei kämen (mit Zeilennummer).
export function demoParsed(moduleId) {
  const out = {};
  for (const [t, list] of Object.entries(DEMO[moduleId] || {})) {
    out[t] = { rows: list.map(({ tx, ...r }, i) => ({ _row: i + 2, ...r, _tx: tx || {} })), missing: [] };
  }
  return out;
}
