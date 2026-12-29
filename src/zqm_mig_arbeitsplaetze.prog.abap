*&---------------------------------------------------------------------*
*& Report           ZQM_MIG_ARBEITSPLAETZE
*&---------------------------------------------------------------------*
*& SAP QM Migrationscockpit: Arbeitsplätze (CR01)
*& Eingabe: Ladedatei aus dem Web-Cockpit, Tabellen AP_PLAETZE
*& Baustein: CRAP_WORKCENTER_CREATE
*&
*& Stand der Zuordnung: Baustein ist nicht freigegeben; Parameter- und Feldnamen sind Annahmen.
*& Im Testlauf nennt das Protokoll unter "Zuordnung offen" jeden Namen,
*& den es im System nicht gibt, mit der Liste der vorhandenen Felder.
*&---------------------------------------------------------------------*
REPORT zqm_mig_arbeitsplaetze.

INCLUDE zqm_mig_common.
INCLUDE zqm_mig_selscr.

START-OF-SELECTION.
  DATA(go_run) = NEW lcl_run( iv_file = p_file iv_server = p_srv iv_test = p_test iv_skip = p_skip iv_info = p_info ).

  DATA(go_job) = go_run->job( iv_tab = 'AP_PLAETZE' iv_keys = 'WERK,ARBEITSPLATZ' iv_title = 'Arbeitsplätze' ).
  go_job->exist( t = 'CRHD' w = `OBJTY='A';WERKS=WERK;ARBPL=ARBEITSPLATZ` ).
  go_job->step( fm = 'CRAP_WORKCENTER_CREATE' test = 'P' ).
  go_job->rule( p = 'TEST' c = '@TEST' ).
  " IV_NO_COMMIT bleibt leer: der Baustein sichert selbst und räumt seine Puffer auf. Mit IV_NO_COMMIT bricht
  " die Verbuchung ab dem zweiten Arbeitsplatz desselben Laufs ab.
  go_job->rule( p = 'IV_LANGU' c = 'SPRACHE' x = 'DE' o = abap_true ).

  " Kopf
  go_job->rule( p = ':CRHD_API01/IN_CRHD_API01' f = 'ARBPL' c = 'ARBEITSPLATZ' ).
  go_job->rule( p = ':CRHD_API01/IN_CRHD_API01' f = 'WERKS' c = 'WERK' ).
  go_job->rule( p = ':CRHD_API01/IN_CRHD_API01' f = 'VERWE' c = 'ART' ).
  go_job->rule( p = ':CRHD_API01/IN_CRHD_API01' f = 'KTEXT' c = 'KURZTEXT' ).
  go_job->rule( p = ':CRHD_API01/IN_CRHD_API01' f = 'BEGDA' c = 'GUELTIGAB' o = abap_true ).
  go_job->rule( p = ':CRHD_API01/IN_CRHD_API01' f = 'SPRAS/KTEXT_SPRAS' c = 'SPRACHE' o = abap_true ).

  " Grunddaten
  go_job->rule( p = ':CRHD_API02/IN_CRHD_API02' f = 'VERAN' c = 'VERANTWORTLICHER' ).
  go_job->rule( p = ':CRHD_API02/IN_CRHD_API02' f = 'PLANV' c = 'PLANVERWENDUNG' ).
  " Vorgabewertschlüssel ist in CR01 Pflicht; die Ladedatei hat dafür keine Spalte: SAP0 = ohne Vorgabewerte
  go_job->rule( p = ':CRHD_API02/IN_CRHD_API02' f = 'VGWTS' c = 'VORGABEWERTSCHLUESSEL' x = 'SAP0' ).

  " Vorschlagswerte
  go_job->rule( p = ':CRHD_API03/IN_CRHD_API03' f = 'STEUS' c = 'STEUERSCHLUESSEL' ).

  " Kostenstelle
  go_job->rule( p = ':CRCO_API01/IN_CRCO_API01/IN_COSTCENTER' m = 'R' w = 'KOSTENSTELLE' ).
  go_job->rule( p = ':CRCO_API01/IN_CRCO_API01/IN_COSTCENTER' m = 'R' f = 'KOSTL' c = 'KOSTENSTELLE' ).
  go_job->rule( p = ':CRCO_API01/IN_CRCO_API01/IN_COSTCENTER' m = 'R' f = 'BEGDA' c = 'GUELTIGAB' o = abap_true ).

  go_job->hint( c = 'TX_*' text = 'Übersetzungen des Arbeitsplatzes überträgt dieses Programm noch nicht.' ).

  go_run->execute( ).
  go_run->finish( p_batch ).
