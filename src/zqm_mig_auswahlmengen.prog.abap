*&---------------------------------------------------------------------*
*& Report           ZQM_MIG_AUSWAHLMENGEN
*&---------------------------------------------------------------------*
*& SAP QM Migrationscockpit: Auswahlmengen und ihre Codes (QS51)
*& Eingabe: Ladedatei aus dem Web-Cockpit, Tabellen AM_MENGEN, AM_CODES
*& Baustein: QPAM_SELECTED_SET_CREATE, QPAM_SELSET_CODE_CREATE
*&
*& Stand der Zuordnung: Bausteine sind nicht freigegeben; Parameter- und Feldnamen sind Annahmen.
*& Im Testlauf nennt das Protokoll unter "Zuordnung offen" jeden Namen,
*& den es im System nicht gibt, mit der Liste der vorhandenen Felder.
*&---------------------------------------------------------------------*
REPORT zqm_mig_auswahlmengen.

INCLUDE zqm_mig_common.
INCLUDE zqm_mig_selscr.

START-OF-SELECTION.
  DATA(go_run) = NEW lcl_run( iv_file = p_file iv_server = p_srv iv_test = p_test iv_skip = p_skip iv_info = p_info ).

  DATA(go_job) = go_run->job( iv_tab = 'AM_MENGEN' iv_keys = 'KATALOGART,WERK,AUSWAHLMENGE' iv_title = 'Auswahlmengen mit Codes' ).
  go_job->exist( t = 'QPAM' w = 'KATALOGART=KATALOGART;WERKS=WERK;AUSWAHLMGE=AUSWAHLMENGE' ).

  " Auswahlmenge
  go_job->step( fm = 'QPAM_SELECTED_SET_CREATE' ).
  go_job->rule( p = ':QPAM/I_QPAM/IS_QPAM/QPAM' f = 'KATALOGART' c = 'KATALOGART' ).
  go_job->rule( p = ':QPAM/I_QPAM/IS_QPAM/QPAM' f = 'WERKS' c = 'WERK' ).
  go_job->rule( p = ':QPAM/I_QPAM/IS_QPAM/QPAM' f = 'AUSWAHLMGE' c = 'AUSWAHLMENGE' ).
  go_job->rule( p = ':QPAM/I_QPAM/IS_QPAM/QPAM' f = 'KTX01/KURZTEXT' c = 'KURZTEXT' ).
  go_job->rule( p = ':QPAM/I_QPAM/IS_QPAM/QPAM' f = 'STATUS' c = 'STATUS' ).
  go_job->rule( p = ':QPAM/I_QPAM/IS_QPAM/QPAM' f = 'SPRACHE/KSP01' c = 'SPRACHE' x = 'DE' o = abap_true ).
  go_job->rule( p = 'I_SAVE' x = 'X' o = abap_true ).

  " Codes der Auswahlmenge, ein Aufruf je Code
  go_job->step( fm = 'QPAM_SELSET_CODE_CREATE' each = 'AM_CODES' ).
  go_job->rule( p = ':QPAC/I_QPAC/IS_QPAC/QPAC' s = 'AM_CODES' f = 'KATALOGART' c = 'KATALOGART' ).
  go_job->rule( p = ':QPAC/I_QPAC/IS_QPAC/QPAC' s = 'AM_CODES' f = 'WERKS' c = 'WERK' ).
  go_job->rule( p = ':QPAC/I_QPAC/IS_QPAC/QPAC' s = 'AM_CODES' f = 'AUSWAHLMGE' c = 'AUSWAHLMENGE' ).
  go_job->rule( p = ':QPAC/I_QPAC/IS_QPAC/QPAC' s = 'AM_CODES' f = 'CODEGRUPPE' c = 'CODEGRUPPE' ).
  go_job->rule( p = ':QPAC/I_QPAC/IS_QPAC/QPAC' s = 'AM_CODES' f = 'CODE' c = 'CODE' ).
  go_job->rule( p = ':QPAC/I_QPAC/IS_QPAC/QPAC' s = 'AM_CODES' f = 'BEWERTUNG' c = 'BEWERTUNG' ).
  go_job->rule( p = ':QPAC/I_QPAC/IS_QPAC/QPAC' s = 'AM_CODES' f = 'FEHLKLASSE' c = 'FEHLERKLASSE' ).
  go_job->rule( p = 'I_SAVE' x = 'X' o = abap_true ).

  go_job->hint( c = 'TX_*' text = 'Übersetzungen der Auswahlmenge überträgt dieses Programm noch nicht.' ).

  go_run->execute( ).
  go_run->finish( p_batch ).
