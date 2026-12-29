*&---------------------------------------------------------------------*
*& Report           ZQM_MIG_KATALOGE
*&---------------------------------------------------------------------*
*& SAP QM Migrationscockpit: Codegruppen und Codes (QS41)
*& Eingabe: Ladedatei aus dem Web-Cockpit, Tabellen KAT_GRUPPEN, KAT_CODES
*& Baustein: BAPI_QPGR_SAVEREPLICA
*&
*& Stand der Zuordnung: Parameternamen belegt, Feldnamen sind Annahmen.
*& Im Testlauf nennt das Protokoll unter "Zuordnung offen" jeden Namen,
*& den es im System nicht gibt, mit der Liste der vorhandenen Felder.
*&---------------------------------------------------------------------*
REPORT zqm_mig_kataloge.

INCLUDE zqm_mig_common.
INCLUDE zqm_mig_selscr.

START-OF-SELECTION.
  DATA(go_run) = NEW lcl_run( iv_file = p_file iv_server = p_srv iv_test = p_test iv_skip = p_skip iv_info = p_info ).

  DATA(go_job) = go_run->job( iv_tab = 'KAT_GRUPPEN' iv_keys = 'KATALOGART,CODEGRUPPE' iv_title = 'Codegruppen mit Codes' ).
  go_job->exist( t = 'QPGR' w = 'KATALOGART=KATALOGART;CODEGRUPPE=CODEGRUPPE' ).
  go_job->step( fm = 'BAPI_QPGR_SAVEREPLICA' test = 'P' ).

  " Sichern nur im Echtlauf; das COMMIT setzt dieses Programm
  go_job->rule( p = 'I_SAVE' c = '@LIVE' o = abap_true ).
  go_job->rule( p = 'I_NO_COMMIT' x = 'X' o = abap_true ).

  " Codegruppe
  go_job->rule( p = 'I_CODE_GROUP/:BAPIQPGR_QPGR' f = 'FUNCTION' x = '009' o = abap_true ).
  go_job->rule( p = 'I_CODE_GROUP/:BAPIQPGR_QPGR' f = 'CAT_TYPE/CATALOG_TYPE/=QKATART' c = 'KATALOGART' ).
  go_job->rule( p = 'I_CODE_GROUP/:BAPIQPGR_QPGR' f = 'CODE_GROUP/CODEGROUP/=QCODEGRP' c = 'CODEGRUPPE' ).
  go_job->rule( p = 'I_CODE_GROUP/:BAPIQPGR_QPGR' f = 'STATUS/STATUS_OF_CODE_GROUP' c = 'STATUS' ).

  " Kurztext der Codegruppe, eine Zeile je Sprache
  go_job->rule( p = 'CODE_GRP_SHORTTEXTTAB' m = 'T' f = 'CAT_TYPE/CATALOG_TYPE/=QKATART' c = 'KATALOGART' o = abap_true ).
  go_job->rule( p = 'CODE_GRP_SHORTTEXTTAB' m = 'T' f = 'CODE_GROUP/CODEGROUP/=QCODEGRP' c = 'CODEGRUPPE' o = abap_true ).
  go_job->rule( p = 'CODE_GRP_SHORTTEXTTAB' m = 'T' f = 'LANGU/LANGUAGE/LANGU_ISO/=SPRAS' c = '@LANG' ).
  go_job->rule( p = 'CODE_GRP_SHORTTEXTTAB' m = 'T' f = 'SHORT_TEXT/SHORTTEXT/TEXT/=QKTEXTGR' c = '@TEXT' ).

  " Codes
  go_job->rule( p = 'CODES_OF_CODE_GRP' m = 'R' s = 'KAT_CODES' f = 'CAT_TYPE/CATALOG_TYPE/=QKATART' c = 'KATALOGART' o = abap_true ).
  go_job->rule( p = 'CODES_OF_CODE_GRP' m = 'R' s = 'KAT_CODES' f = 'CODE_GROUP/CODEGROUP/=QCODEGRP' c = 'CODEGRUPPE' o = abap_true ).
  go_job->rule( p = 'CODES_OF_CODE_GRP' m = 'R' s = 'KAT_CODES' f = 'CODE/=QCODE' c = 'CODE' ).

  " Kurztext der Codes, eine Zeile je Sprache
  go_job->rule( p = 'CODE_SHORTTEXTTAB' m = 'T' s = 'KAT_CODES' f = 'CAT_TYPE/CATALOG_TYPE/=QKATART' c = 'KATALOGART' o = abap_true ).
  go_job->rule( p = 'CODE_SHORTTEXTTAB' m = 'T' s = 'KAT_CODES' f = 'CODE_GROUP/CODEGROUP/=QCODEGRP' c = 'CODEGRUPPE' o = abap_true ).
  go_job->rule( p = 'CODE_SHORTTEXTTAB' m = 'T' s = 'KAT_CODES' f = 'CODE/=QCODE' c = 'CODE' ).
  go_job->rule( p = 'CODE_SHORTTEXTTAB' m = 'T' s = 'KAT_CODES' f = 'LANGU/LANGUAGE/LANGU_ISO/=SPRAS' c = '@LANG' ).
  go_job->rule( p = 'CODE_SHORTTEXTTAB' m = 'T' s = 'KAT_CODES' f = 'SHORT_TEXT/SHORTTEXT/TEXT/=QTXT_CODE' c = '@TEXT' ).

  " Langtext der Codes, eine Zeile je Textzeile
  go_job->rule( p = 'CODE_LONGTEXTTAB' m = 'L' s = 'KAT_CODES' f = 'CAT_TYPE/CATALOG_TYPE/=QKATART' c = 'KATALOGART' o = abap_true ).
  go_job->rule( p = 'CODE_LONGTEXTTAB' m = 'L' s = 'KAT_CODES' f = 'CODE_GROUP/CODEGROUP/=QCODEGRP' c = 'CODEGRUPPE' o = abap_true ).
  go_job->rule( p = 'CODE_LONGTEXTTAB' m = 'L' s = 'KAT_CODES' f = 'CODE/=QCODE' c = 'CODE' ).
  go_job->rule( p = 'CODE_LONGTEXTTAB' m = 'L' s = 'KAT_CODES' f = 'LANGU/LANGUAGE/LANGU_ISO/=SPRAS' c = '@LANG' ).
  go_job->rule( p = 'CODE_LONGTEXTTAB' m = 'L' s = 'KAT_CODES' f = 'TEXT_LINE/TDLINE/LINE/LONG_TEXT' c = '@LINE' ).
  go_job->rule( p = 'CODE_LONGTEXTTAB' m = 'L' s = 'KAT_CODES' f = 'FORMAT_COL/TDFORMAT/FORMAT' c = '@FORMAT' o = abap_true ).

  go_run->execute( ).
  go_run->finish( p_batch ).
