*&---------------------------------------------------------------------*
*& Report           ZQM_MIG_MERKMALE
*&---------------------------------------------------------------------*
*& SAP QM Migrationscockpit: Stammprüfmerkmale (QS21)
*& Eingabe: Ladedatei aus dem Web-Cockpit, Tabellen MK_MERKMALE, MK_METHODEN
*& Baustein: BAPI_QPMK_SAVEREPLICA
*&
*& Stand der Zuordnung: Parameter, Schlüssel, Steuerkennzeichen und Kurztext sind belegt; Werte, Katalog, Methode und Langtext sind Annahmen.
*& Im Testlauf nennt das Protokoll unter "Zuordnung offen" jeden Namen,
*& den es im System nicht gibt, mit der Liste der vorhandenen Felder.
*&---------------------------------------------------------------------*
REPORT zqm_mig_merkmale.

INCLUDE zqm_mig_common.
INCLUDE zqm_mig_selscr.

START-OF-SELECTION.
  DATA(go_run) = NEW lcl_run( iv_file = p_file iv_server = p_srv iv_test = p_test iv_skip = p_skip iv_info = p_info ).

  DATA(go_job) = go_run->job( iv_tab = 'MK_MERKMALE' iv_keys = 'WERK,MERKMAL,VERSION' iv_title = 'Stammprüfmerkmale' ).
  go_job->exist( t = 'QPMK' w = 'ZAEHLER=WERK;MKMNR=MERKMAL;VERSION=VERSION' ).
  go_job->step( fm = 'BAPI_QPMK_SAVEREPLICA' test = 'P' ).

  " Sichern nur im Echtlauf; das COMMIT setzt dieses Programm
  go_job->rule( p = 'I_SAVE' c = '@LIVE' ).
  go_job->rule( p = 'I_NO_COMMIT' x = 'X' ).

  " Stammprüfmerkmal
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'FUNCTION' x = '009' ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'PLANT_QPMK' c = 'WERK' ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'MSTR_CHAR' c = 'MERKMAL' ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'VMSTR_CHAR' c = 'VERSION' ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'VALID_FROM' c = 'GUELTIGAB' ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'SORT_FIELD' c = 'SUCHFELD' ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'STATUS' c = 'STATUS' ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'IND_COMPLETE' x = 'X' ).

  " Steuerkennzeichen (Struktur QMKST)
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'IND_CONTROL-QUANTITAT/IND_CONTROL+0' c = 'ART' v = 'QN=X;*=' ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'IND_CONTROL-RZWANG/IND_CONTROL+10' c = 'PFLICHT' ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'IND_CONTROL-ESTUKZ/IND_CONTROL+8' c = 'ERFASSUNG' v = 'S=;E=+;K=*;N=-' ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'IND_CONTROL-STICHPR/IND_CONTROL+15' c = 'STICHPROBE' ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'IND_CONTROL-PRUEFKAT/IND_CONTROL+2' x = 'X' w = 'AUSWAHLMENGE' ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'IND_CONTROL-MESSWERTE/IND_CONTROL+1' x = 'X' w = 'ART=QN' ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'IND_CONTROL-SOLLPRUEF/IND_CONTROL+5' x = 'X' w = 'SOLLWERT' ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'IND_CONTROL-TOLERUNTEN/IND_CONTROL+4' x = 'X' w = 'UNTERGRENZE' ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'IND_CONTROL-TOLEROBEN/IND_CONTROL+3' x = 'X' w = 'OBERGRENZE' ).

  " Quantitative Daten
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'DEC_PLACES/ACCURACY/DECIMALS' c = 'NACHKOMMASTELLEN' ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'MEAS_UNIT/MESURE_UNIT_QUANT/UNIT_OF_MEAS/UNIT' c = 'MASSEINHEIT' ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'TARGET_VAL/TARGET_VALUE' c = 'SOLLWERT' ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'LW_TOL_LMT/LOWER_LIMIT/LW_LMT' c = 'UNTERGRENZE' ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'UP_TOL_LMT/UPPER_LIMIT/UP_LMT' c = 'OBERGRENZE' ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'IND_TARG_VALUE' x = 'X' w = 'SOLLWERT' o = abap_true ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'IND_LOWER_LIMIT' x = 'X' w = 'UNTERGRENZE' o = abap_true ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'IND_UPPER_LIMIT' x = 'X' w = 'OBERGRENZE' o = abap_true ).

  " Infofelder
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'INFO_FIELD1/INFOFIELD1/INFO1/DUMMY10' c = 'INFOFELD1' ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'INFO_FIELD2/INFOFIELD2/INFO2/DUMMY20' c = 'INFOFELD2' ).
  go_job->rule( p = 'MSTCHA' m = 'R' f = 'INFO_FIELD3/INFOFIELD3/INFO3/DUMMY40' c = 'INFOFELD3' ).

  " Katalog und Auswahlmenge: laut öffentlichem Beispiel in MSTCHA_INSP_METH
  go_job->rule( p = 'MSTCHA_INSP_METH' m = 'R' w = 'AUSWAHLMENGE' ).
  go_job->rule( p = 'MSTCHA_INSP_METH' m = 'R' f = 'PLANT_QPMK' c = 'WERK' ).
  go_job->rule( p = 'MSTCHA_INSP_METH' m = 'R' f = 'MST_INSP_CHA/MSTR_CHAR' c = 'MERKMAL' ).
  go_job->rule( p = 'MSTCHA_INSP_METH' m = 'R' f = 'VMSTR_CHAR' c = 'VERSION' ).
  go_job->rule( p = 'MSTCHA_INSP_METH' m = 'R' f = 'IND_SELSET_OR_CODEGRP1' x = 'X' ).
  go_job->rule( p = 'MSTCHA_INSP_METH' m = 'R' f = 'CAT_TYPE1' c = 'KATALOGART' ).
  go_job->rule( p = 'MSTCHA_INSP_METH' m = 'R' f = 'SEL_SET1' c = 'AUSWAHLMENGE' ).
  go_job->rule( p = 'MSTCHA_INSP_METH' m = 'R' f = 'PSEL_SET1' c = 'AUSWAHLMENGE_WERK' ).

  " Zugeordnete Prüfmethoden, eine Zeile je Zuordnung
  go_job->rule( p = 'MSTCHA_INSP_METH' m = 'R' s = 'MK_METHODEN' f = 'PLANT_QPMK' c = 'WERK' ).
  go_job->rule( p = 'MSTCHA_INSP_METH' m = 'R' s = 'MK_METHODEN' f = 'MST_INSP_CHA/MSTR_CHAR' c = 'MERKMAL' ).
  go_job->rule( p = 'MSTCHA_INSP_METH' m = 'R' s = 'MK_METHODEN' f = 'VMSTR_CHAR' c = 'VERSION' ).
  go_job->rule( p = 'MSTCHA_INSP_METH' m = 'R' s = 'MK_METHODEN' f = 'INSPMETHOD/INSP_METHOD/METHOD' c = 'METHODE' ).
  go_job->rule( p = 'MSTCHA_INSP_METH' m = 'R' s = 'MK_METHODEN' f = 'PMETHOD/PLANT_QMTB/PINSPMETHOD' c = 'METHODE_WERK' ).
  go_job->rule( p = 'MSTCHA_INSP_METH' m = 'R' s = 'MK_METHODEN' f = 'VMETHOD/VINSPMETHOD/VINSP_METHOD' c = 'METHODE_VERSION' ).

  " Kurztext, eine Zeile je Sprache
  go_job->rule( p = 'MSTCHA_TEXT' m = 'T' f = 'PLANT_QPMK' c = 'WERK' ).
  go_job->rule( p = 'MSTCHA_TEXT' m = 'T' f = 'MSTR_CHAR' c = 'MERKMAL' ).
  go_job->rule( p = 'MSTCHA_TEXT' m = 'T' f = 'VMSTR_CHAR' c = 'VERSION' ).
  go_job->rule( p = 'MSTCHA_TEXT' m = 'T' f = 'VALID_FROM' c = 'GUELTIGAB' ).
  go_job->rule( p = 'MSTCHA_TEXT' m = 'T' f = 'LANGU' c = '@LANG' ).
  go_job->rule( p = 'MSTCHA_TEXT' m = 'T' f = 'CHAR_DESCR' c = '@TEXT' ).

  " Langtext, eine Zeile je Textzeile
  go_job->rule( p = 'MSTCHA_LONGTEXT' m = 'L' f = 'PLANT_QPMK' c = 'WERK' ).
  go_job->rule( p = 'MSTCHA_LONGTEXT' m = 'L' f = 'MSTR_CHAR' c = 'MERKMAL' ).
  go_job->rule( p = 'MSTCHA_LONGTEXT' m = 'L' f = 'VMSTR_CHAR' c = 'VERSION' ).
  go_job->rule( p = 'MSTCHA_LONGTEXT' m = 'L' f = 'LANGU/LANGUAGE/LANGU_ISO/=SPRAS' c = '@LANG' ).
  go_job->rule( p = 'MSTCHA_LONGTEXT' m = 'L' f = 'TEXT_LINE/TDLINE/LINE/LONG_TEXT' c = '@LINE' ).
  go_job->rule( p = 'MSTCHA_LONGTEXT' m = 'L' f = 'FORMAT_COL/TDFORMAT/FORMAT' c = '@FORMAT' o = abap_true ).

  go_run->execute( ).
  go_run->finish( p_batch ).
