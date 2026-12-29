*&---------------------------------------------------------------------*
*& Report           ZQM_MIG_METHODEN
*&---------------------------------------------------------------------*
*& SAP QM Migrationscockpit: Prüfmethoden (QS31)
*& Eingabe: Ladedatei aus dem Web-Cockpit, Tabellen ME_METHODEN
*& Baustein: BAPI_QMTB_SAVEREPLICA
*&
*& Stand der Zuordnung: Parameter- und Feldnamen sind Annahmen nach dem Muster von BAPI_QPMK_SAVEREPLICA.
*& Im Testlauf nennt das Protokoll unter "Zuordnung offen" jeden Namen,
*& den es im System nicht gibt, mit der Liste der vorhandenen Felder.
*&---------------------------------------------------------------------*
REPORT zqm_mig_methoden.

INCLUDE zqm_mig_common.
INCLUDE zqm_mig_selscr.

START-OF-SELECTION.
  DATA(go_run) = NEW lcl_run( iv_file = p_file iv_server = p_srv iv_test = p_test iv_skip = p_skip iv_info = p_info ).

  DATA(go_job) = go_run->job( iv_tab = 'ME_METHODEN' iv_keys = 'WERK,METHODE,VERSION' iv_title = 'Prüfmethoden' ).
  go_job->exist( t = 'QMTB' w = 'WERKS=WERK;PMTNR=METHODE;VERSION=VERSION' ).
  go_job->step( fm = 'BAPI_QMTB_SAVEREPLICA' test = 'P' ).

  " Sichern nur im Echtlauf; das COMMIT setzt dieses Programm
  go_job->rule( p = 'I_SAVE' c = '@LIVE' o = abap_true ).
  go_job->rule( p = 'I_NO_COMMIT' x = 'X' o = abap_true ).

  " Prüfmethode
  go_job->rule( p = ':BAPIQMTB_QMTB/INSPMETHOD/INSP_METHOD/METHOD' m = 'R' f = 'FUNCTION' x = '009' o = abap_true ).
  go_job->rule( p = ':BAPIQMTB_QMTB/INSPMETHOD/INSP_METHOD/METHOD' m = 'R' f = 'PLANT_QMTB/PLANT/=QWERKPM' c = 'WERK' ).
  go_job->rule( p = ':BAPIQMTB_QMTB/INSPMETHOD/INSP_METHOD/METHOD' m = 'R' f = 'INSPMETHOD/INSP_METHOD/METHOD/=QPMETHODE' c = 'METHODE' ).
  go_job->rule( p = ':BAPIQMTB_QMTB/INSPMETHOD/INSP_METHOD/METHOD' m = 'R' f = 'VINSPMETHOD/VINSP_METHOD/VERSION/=QVERSNRPM' c = 'VERSION' ).
  go_job->rule( p = ':BAPIQMTB_QMTB/INSPMETHOD/INSP_METHOD/METHOD' m = 'R' f = 'VALID_FROM/=QDATUMPM' c = 'GUELTIGAB' ).
  go_job->rule( p = ':BAPIQMTB_QMTB/INSPMETHOD/INSP_METHOD/METHOD' m = 'R' f = 'SORT_FIELD/SEARCH_FIELD/SORTFIELD' c = 'SUCHFELD' ).
  go_job->rule( p = ':BAPIQMTB_QMTB/INSPMETHOD/INSP_METHOD/METHOD' m = 'R' f = 'STATUS' c = 'STATUS' ).
  go_job->rule( p = ':BAPIQMTB_QMTB/INSPMETHOD/INSP_METHOD/METHOD' m = 'R' f = 'INFO_FIELD1/INFOFIELD1/INFO1/DUMMY10/TEXT10' c = 'INFOFELD1' ).
  go_job->rule( p = ':BAPIQMTB_QMTB/INSPMETHOD/INSP_METHOD/METHOD' m = 'R' f = 'INFO_FIELD2/INFOFIELD2/INFO2/DUMMY20/TEXT20' c = 'INFOFELD2' ).
  go_job->rule( p = ':BAPIQMTB_QMTB/INSPMETHOD/INSP_METHOD/METHOD' m = 'R' f = 'INFO_FIELD3/INFOFIELD3/INFO3/DUMMY40/TEXT40' c = 'INFOFELD3' ).

  " Kurztext, eine Zeile je Sprache
  go_job->rule( p = ':BAPIQMTB_QMTT/INSPMETHOD_TEXT/INSP_METHOD_TEXT/METHOD_TEXT' m = 'T' f = 'PLANT_QMTB/PLANT/=QWERKPM' c = 'WERK' ).
  go_job->rule( p = ':BAPIQMTB_QMTT/INSPMETHOD_TEXT/INSP_METHOD_TEXT/METHOD_TEXT' m = 'T' f = 'INSPMETHOD/INSP_METHOD/METHOD/=QPMETHODE' c = 'METHODE' ).
  go_job->rule( p = ':BAPIQMTB_QMTT/INSPMETHOD_TEXT/INSP_METHOD_TEXT/METHOD_TEXT' m = 'T' f = 'VINSPMETHOD/VINSP_METHOD/VERSION/VMETHODTXT/=QVERSNRPM' c = 'VERSION' ).
  go_job->rule( p = ':BAPIQMTB_QMTT/INSPMETHOD_TEXT/INSP_METHOD_TEXT/METHOD_TEXT' m = 'T' f = 'VALID_FROM' c = 'GUELTIGAB' o = abap_true ).
  go_job->rule( p = ':BAPIQMTB_QMTT/INSPMETHOD_TEXT/INSP_METHOD_TEXT/METHOD_TEXT' m = 'T' f = 'LANGU/LANGUAGE/LANGU_ISO/=SPRAS' c = '@LANG' ).
  go_job->rule( p = ':BAPIQMTB_QMTT/INSPMETHOD_TEXT/INSP_METHOD_TEXT/METHOD_TEXT' m = 'T' f = 'METHOD_DESCR/SHORT_TEXT/DESCRIPTION/TEXT' c = '@TEXT' ).

  " Langtext, eine Zeile je Textzeile
  go_job->rule( p = ':BAPIQMTB_LONGTEXT/INSPMETHOD_LONGTEXT/INSP_METHOD_LONGTEXT/METHOD_LONGTEXT' m = 'L' f = 'PLANT_QMTB/PLANT/=QWERKPM' c = 'WERK' ).
  go_job->rule( p = ':BAPIQMTB_LONGTEXT/INSPMETHOD_LONGTEXT/INSP_METHOD_LONGTEXT/METHOD_LONGTEXT' m = 'L' f = 'INSPMETHOD/INSP_METHOD/METHOD/=QPMETHODE' c = 'METHODE' ).
  go_job->rule( p = ':BAPIQMTB_LONGTEXT/INSPMETHOD_LONGTEXT/INSP_METHOD_LONGTEXT/METHOD_LONGTEXT' m = 'L' f = 'VINSPMETHOD/VINSP_METHOD/VERSION/VMETHODTXT/=QVERSNRPM' c = 'VERSION' ).
  go_job->rule( p = ':BAPIQMTB_LONGTEXT/INSPMETHOD_LONGTEXT/INSP_METHOD_LONGTEXT/METHOD_LONGTEXT' m = 'L' f = 'VALID_FROM' c = 'GUELTIGAB' o = abap_true ).
  go_job->rule( p = ':BAPIQMTB_LONGTEXT/INSPMETHOD_LONGTEXT/INSP_METHOD_LONGTEXT/METHOD_LONGTEXT' m = 'L' f = 'LANGU/LANGUAGE/LANGU_ISO/=SPRAS' c = '@LANG' ).
  go_job->rule( p = ':BAPIQMTB_LONGTEXT/INSPMETHOD_LONGTEXT/INSP_METHOD_LONGTEXT/METHOD_LONGTEXT' m = 'L' f = 'TEXT_LINE/TDLINE/LINE/LONG_TEXT' c = '@LINE' ).
  go_job->rule( p = ':BAPIQMTB_LONGTEXT/INSPMETHOD_LONGTEXT/INSP_METHOD_LONGTEXT/METHOD_LONGTEXT' m = 'L' f = 'FORMAT_COL/TDFORMAT/FORMAT' c = '@FORMAT' o = abap_true ).

  go_run->execute( ).
  go_run->finish( p_batch ).
