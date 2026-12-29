*&---------------------------------------------------------------------*
*& Report           ZQM_DATA_MIGRATION
*&---------------------------------------------------------------------*
*& SAP QM Migrationscockpit: Laden der Stammdaten nach SAP
*&
*& Transaktion ZQM_DATA_MIGRATION (SE93, Reporttransaktion auf dieses
*& Programm). Liest die Ladedatei aus dem Web-Cockpit und startet die
*& Objektprogramme in Ladereihenfolge:
*&   1 Kataloge          ZQM_MIG_KATALOGE
*&   2 Auswahlmengen     ZQM_MIG_AUSWAHLMENGEN
*&   3 Prüfmethoden      ZQM_MIG_METHODEN
*&   4 Stammprüfmerkmale ZQM_MIG_MERKMALE
*&   5 Arbeitsplätze     ZQM_MIG_ARBEITSPLAETZE
*&   6 Prüfpläne         ZQM_MIG_PRUEFPLAENE
*& Ergebnis: Protokoll am Bildschirm und Ergebnisdatei für das Web-Cockpit.
*& Bleibt das Feld Ergebnisdatei leer, heißt sie <Ladedatei>.ergebnis.txt.
*&
*& Hintergrundjob: Datei auf dem Anwendungsserver, Variante mit
*& "Datei liegt auf dem Anwendungsserver"; es laufen die angekreuzten Objekte.
*&---------------------------------------------------------------------*
REPORT zqm_data_migration.

INCLUDE zqm_mig_common.

TYPES: BEGIN OF ty_obj,
         prog  TYPE progname,
         title TYPE string,
         tabs  TYPE string,
         sel   TYPE abap_bool,
       END OF ty_obj,
       ty_objs TYPE STANDARD TABLE OF ty_obj WITH EMPTY KEY.

SELECTION-SCREEN BEGIN OF BLOCK b1 WITH FRAME TITLE t_b1.
SELECTION-SCREEN BEGIN OF LINE.
SELECTION-SCREEN COMMENT 1(20) c_file FOR FIELD p_file.
PARAMETERS p_file TYPE string LOWER CASE VISIBLE LENGTH 55.
SELECTION-SCREEN END OF LINE.
SELECTION-SCREEN BEGIN OF LINE.
PARAMETERS p_srv AS CHECKBOX.
SELECTION-SCREEN COMMENT 3(70) c_srv FOR FIELD p_srv.
SELECTION-SCREEN END OF LINE.
SELECTION-SCREEN BEGIN OF LINE.
SELECTION-SCREEN COMMENT 1(20) c_res FOR FIELD p_res.
PARAMETERS p_res TYPE string LOWER CASE VISIBLE LENGTH 55.
SELECTION-SCREEN END OF LINE.
SELECTION-SCREEN END OF BLOCK b1.

SELECTION-SCREEN BEGIN OF BLOCK b2 WITH FRAME TITLE t_b2.
SELECTION-SCREEN BEGIN OF LINE.
PARAMETERS p_test AS CHECKBOX DEFAULT 'X'.
SELECTION-SCREEN COMMENT 3(70) c_test FOR FIELD p_test.
SELECTION-SCREEN END OF LINE.
SELECTION-SCREEN BEGIN OF LINE.
PARAMETERS p_skip AS CHECKBOX DEFAULT 'X'.
SELECTION-SCREEN COMMENT 3(70) c_skip FOR FIELD p_skip.
SELECTION-SCREEN END OF LINE.
SELECTION-SCREEN BEGIN OF LINE.
PARAMETERS p_info AS CHECKBOX.
SELECTION-SCREEN COMMENT 3(70) c_info FOR FIELD p_info.
SELECTION-SCREEN END OF LINE.
SELECTION-SCREEN END OF BLOCK b2.

SELECTION-SCREEN BEGIN OF BLOCK b3 WITH FRAME TITLE t_b3.
SELECTION-SCREEN BEGIN OF LINE.
PARAMETERS p_o1 AS CHECKBOX DEFAULT 'X'.
SELECTION-SCREEN COMMENT 3(70) c_o1 FOR FIELD p_o1.
SELECTION-SCREEN END OF LINE.
SELECTION-SCREEN BEGIN OF LINE.
PARAMETERS p_o2 AS CHECKBOX DEFAULT 'X'.
SELECTION-SCREEN COMMENT 3(70) c_o2 FOR FIELD p_o2.
SELECTION-SCREEN END OF LINE.
SELECTION-SCREEN BEGIN OF LINE.
PARAMETERS p_o3 AS CHECKBOX DEFAULT 'X'.
SELECTION-SCREEN COMMENT 3(70) c_o3 FOR FIELD p_o3.
SELECTION-SCREEN END OF LINE.
SELECTION-SCREEN BEGIN OF LINE.
PARAMETERS p_o4 AS CHECKBOX DEFAULT 'X'.
SELECTION-SCREEN COMMENT 3(70) c_o4 FOR FIELD p_o4.
SELECTION-SCREEN END OF LINE.
SELECTION-SCREEN BEGIN OF LINE.
PARAMETERS p_o5 AS CHECKBOX DEFAULT 'X'.
SELECTION-SCREEN COMMENT 3(70) c_o5 FOR FIELD p_o5.
SELECTION-SCREEN END OF LINE.
SELECTION-SCREEN BEGIN OF LINE.
PARAMETERS p_o6 AS CHECKBOX DEFAULT 'X'.
SELECTION-SCREEN COMMENT 3(70) c_o6 FOR FIELD p_o6.
SELECTION-SCREEN END OF LINE.
SELECTION-SCREEN END OF BLOCK b3.

CLASS lcl_cockpit DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS objects
      RETURNING VALUE(rt_obj) TYPE ty_objs.
    CLASS-METHODS run.
ENDCLASS.

CLASS lcl_cockpit IMPLEMENTATION.
  METHOD objects.
    rt_obj = VALUE #(
      ( prog = 'ZQM_MIG_KATALOGE'       title = `1 Kataloge: Codegruppen und Codes`  tabs = `KAT_GRUPPEN` sel = p_o1 )
      ( prog = 'ZQM_MIG_AUSWAHLMENGEN'  title = `2 Auswahlmengen und ihre Codes`     tabs = `AM_MENGEN`   sel = p_o2 )
      ( prog = 'ZQM_MIG_METHODEN'       title = `3 Prüfmethoden`                     tabs = `ME_METHODEN` sel = p_o3 )
      ( prog = 'ZQM_MIG_MERKMALE'       title = `4 Stammprüfmerkmale`                tabs = `MK_MERKMALE` sel = p_o4 )
      ( prog = 'ZQM_MIG_ARBEITSPLAETZE' title = `5 Arbeitsplätze`                    tabs = `AP_PLAETZE`  sel = p_o5 )
      ( prog = 'ZQM_MIG_PRUEFPLAENE'    title = `6 Prüfpläne`                        tabs = `PP_KOPF`     sel = p_o6 ) ).
  ENDMETHOD.

  METHOD run.
    TYPES: BEGIN OF ty_sum,
             tab TYPE ty_log-tab,
             s   TYPE i,
             t   TYPE i,
             v   TYPE i,
             e   TYPE i,
           END OF ty_sum.
    DATA: lt_all  TYPE ty_logs,
          lt_log  TYPE ty_logs,
          lt_tabs TYPE ty_tabs,
          lv_res  TYPE string,
          lt_sum  TYPE STANDARD TABLE OF ty_sum WITH EMPTY KEY,
          lv_prev TYPE string.

    AUTHORITY-CHECK OBJECT 'S_TCODE' ID 'TCD' FIELD 'ZQM_DATA_MIGRATION'.
    IF sy-subrc <> 0.
      MESSAGE 'Keine Berechtigung für Transaktion ZQM_DATA_MIGRATION.' TYPE 'S' DISPLAY LIKE 'E'.
      RETURN.
    ENDIF.

    IF p_info = abap_false.
      IF p_file IS INITIAL.
        MESSAGE 'Bitte die Ladedatei aus dem SAP QM Migrationscockpit angeben.' TYPE 'S' DISPLAY LIKE 'E'.
        RETURN.
      ENDIF.
      " Datei einmal lesen: Fehler früh melden, leere Objekte überspringen
      TRY.
          lt_tabs = lcl_file=>parse( iv_path = p_file iv_server = p_srv ).
        CATCH lcx_mig INTO DATA(lx_file).
          MESSAGE lx_file->text TYPE 'S' DISPLAY LIKE 'E'.
          RETURN.
      ENDTRY.
    ENDIF.

    LOOP AT objects( ) INTO DATA(ls_obj) WHERE sel = abap_true.
      IF p_info = abap_false.
        READ TABLE lt_tabs INTO DATA(ls_tab) WITH TABLE KEY name = ls_obj-tabs.
        IF sy-subrc <> 0 OR ls_tab-rows IS INITIAL.
          APPEND VALUE #( tab = ls_obj-tabs key = '*' status = 'I' stext = lcl_run=>status_text( 'I' )
                          message = |{ ls_obj-title }: keine Zeilen in der Datei.| ) TO lt_all.
          CONTINUE.
        ENDIF.
      ENDIF.
      SELECT COUNT(*) FROM trdir WHERE name = @ls_obj-prog INTO @DATA(lv_found).
      IF lv_found = 0.
        APPEND VALUE #( tab = ls_obj-tabs key = '*' status = 'E' stext = lcl_run=>status_text( 'E' )
                        message = |Programm { ls_obj-prog } fehlt in diesem System.| ) TO lt_all.
        CONTINUE.
      ENDIF.
      CLEAR lt_log.
      FREE MEMORY ID gc_memory_id.
      SUBMIT (ls_obj-prog)
        WITH p_file = p_file
        WITH p_srv = p_srv
        WITH p_test = p_test
        WITH p_skip = p_skip
        WITH p_info = p_info
        WITH p_batch = abap_true
        AND RETURN.
      IMPORT log = lt_log FROM MEMORY ID gc_memory_id.
      IF sy-subrc <> 0.
        APPEND VALUE #( tab = ls_obj-tabs key = '*' status = 'E' stext = lcl_run=>status_text( 'E' )
                        message = |Programm { ls_obj-prog } hat kein Protokoll geliefert.| ) TO lt_all.
        CONTINUE.
      ENDIF.
      APPEND LINES OF lt_log TO lt_all.
    ENDLOOP.

    " Summe je Tabelle: Kopfsätze nach Ergebnis (ein Kopfsatz mit mehreren Fehlerzeilen zählt einmal)
    LOOP AT lt_all INTO DATA(ls_cnt) WHERE key <> '*'.
      READ TABLE lt_sum ASSIGNING FIELD-SYMBOL(<ls_sum>) WITH KEY tab = ls_cnt-tab.
      IF sy-subrc <> 0.
        APPEND VALUE #( tab = ls_cnt-tab ) TO lt_sum ASSIGNING <ls_sum>.
      ENDIF.
      DATA(lv_this) = |{ ls_cnt-tab }#{ ls_cnt-key }#{ ls_cnt-status }|.
      IF lv_this = lv_prev.
        CONTINUE.
      ENDIF.
      lv_prev = lv_this.
      CASE ls_cnt-status.
        WHEN 'S'.
          <ls_sum>-s = <ls_sum>-s + 1.
        WHEN 'T'.
          <ls_sum>-t = <ls_sum>-t + 1.
        WHEN 'V'.
          <ls_sum>-v = <ls_sum>-v + 1.
        WHEN 'E'.
          <ls_sum>-e = <ls_sum>-e + 1.
      ENDCASE.
    ENDLOOP.
    LOOP AT lt_sum INTO DATA(ls_sum).
      APPEND VALUE #( tab = ls_sum-tab key = '*' status = 'I' stext = lcl_run=>status_text( 'I' )
                      message = |Summe { ls_sum-tab }: { ls_sum-s } angelegt, { ls_sum-t } im Test fehlerfrei, { ls_sum-v } vorhanden, { ls_sum-e } mit Fehler| ) TO lt_all.
    ENDLOOP.

    " Ergebnisdatei für das Web-Cockpit
    lv_res = p_res.
    IF lv_res IS INITIAL AND p_file IS NOT INITIAL.
      lv_res = |{ p_file }.ergebnis.txt|.
    ENDIF.
    IF lv_res IS NOT INITIAL.
      TRY.
          lcl_file=>save( iv_path = lv_res iv_server = p_srv
                          it_lines = lcl_run=>result_lines( it_log = lt_all iv_test = xsdbool( p_test = abap_true OR p_info = abap_true ) ) ).
          APPEND VALUE #( key = '*' status = 'I' stext = lcl_run=>status_text( 'I' )
                          message = |Ergebnisdatei für das Web-Cockpit: { lv_res }| ) TO lt_all.
        CATCH lcx_mig INTO DATA(lx_save).
          APPEND VALUE #( key = '*' status = 'W' stext = lcl_run=>status_text( 'W' ) message = lx_save->text ) TO lt_all.
      ENDTRY.
    ENDIF.

    lcl_run=>show( it_log = lt_all
                   iv_title = COND string( WHEN p_info = abap_true THEN `Schnittstellen der Bausteine`
                                           WHEN p_test = abap_true THEN `Testlauf: es wurde nichts angelegt`
                                           ELSE `Echtlauf` ) ).
  ENDMETHOD.
ENDCLASS.

INITIALIZATION.
  t_b1 = 'Dateien'.
  c_file = 'Ladedatei'.
  c_srv = 'Dateien liegen auf dem Anwendungsserver (für Hintergrundjobs)'.
  c_res = 'Ergebnisdatei'.
  t_b2 = 'Ablauf'.
  c_test = 'Testlauf: prüfen, nichts anlegen'.
  c_skip = 'Vorhandene Datensätze nicht verändern'.
  c_info = 'Nur Schnittstellen der Bausteine ausgeben (ohne Datei)'.
  t_b3 = 'Objekte in Ladereihenfolge'.
  c_o1 = '1 Kataloge: Codegruppen und Codes'.
  c_o2 = '2 Auswahlmengen und ihre Codes'.
  c_o3 = '3 Prüfmethoden'.
  c_o4 = '4 Stammprüfmerkmale'.
  c_o5 = '5 Arbeitsplätze'.
  c_o6 = '6 Prüfpläne'.

AT SELECTION-SCREEN ON VALUE-REQUEST FOR p_file.
  lcl_file=>f4( CHANGING cv_path = p_file ).

START-OF-SELECTION.
  lcl_cockpit=>run( ).
