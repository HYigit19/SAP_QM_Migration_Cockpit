*&---------------------------------------------------------------------*
*& Include          ZQM_MIG_COMMON
*&---------------------------------------------------------------------*
*& SAP QM Migrationscockpit: gemeinsamer Kern der Ladeprogramme
*&
*& - lcl_file  liest die Ladedatei des Web-Cockpits (Tabulator, UTF-8)
*& - lcl_fm    liest die Schnittstelle eines Funktionsbausteins zur
*&             Laufzeit und ruft ihn dynamisch auf
*& - lcl_job   Zuordnung "Spalte der Datei -> Parameter und Feld"
*& - lcl_run   Ablauf: prüfen, anlegen, Protokoll, Ergebnisdatei
*&
*& Die Zuordnungen in den Objektprogrammen nennen Parameter und Felder
*& als Text. Stimmt ein Name im System nicht, bricht nichts ab: Das
*& Protokoll nennt die vorhandenen Parameter und Felder, und betroffene
*& Datensätze werden nicht angelegt.
*&---------------------------------------------------------------------*

TYPES: BEGIN OF ty_col,
         name TYPE string,
         idx  TYPE i,
       END OF ty_col,
       ty_cols TYPE HASHED TABLE OF ty_col WITH UNIQUE KEY name,
       BEGIN OF ty_row,
         key  TYPE string,
         line TYPE i,
         vals TYPE string_table,
       END OF ty_row,
       ty_rows TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY,
       BEGIN OF ty_tab,
         name TYPE string,
         cols TYPE ty_cols,
         rows TYPE ty_rows,
       END OF ty_tab,
       ty_tabs TYPE HASHED TABLE OF ty_tab WITH UNIQUE KEY name,
       BEGIN OF ty_log,
         tab     TYPE c LENGTH 20,
         key     TYPE c LENGTH 80,
         status  TYPE c LENGTH 1,
         stext   TYPE c LENGTH 22,
         message TYPE c LENGTH 250,
       END OF ty_log,
       ty_logs TYPE STANDARD TABLE OF ty_log WITH EMPTY KEY,
       BEGIN OF ty_msg,
         type TYPE c LENGTH 1,
         text TYPE string,
       END OF ty_msg,
       ty_msgs TYPE STANDARD TABLE OF ty_msg WITH EMPTY KEY,
       BEGIN OF ty_rule,
         cno   TYPE i,
         src   TYPE string,
         param TYPE string,
         mode  TYPE c LENGTH 1,
         field TYPE string,
         col   TYPE string,
         fix   TYPE string,
         conv  TYPE string,
         cond  TYPE string,
         opt   TYPE abap_bool,
         err   TYPE string,
       END OF ty_rule,
       ty_rules TYPE STANDARD TABLE OF ty_rule WITH EMPTY KEY,
       BEGIN OF ty_call,
         fm      TYPE funcname,
         each    TYPE string,
         test    TYPE c LENGTH 1,
         testable TYPE abap_bool,
       END OF ty_call,
       ty_calls TYPE STANDARD TABLE OF ty_call WITH EMPTY KEY,
       BEGIN OF ty_exist,
         field TYPE string,
         col   TYPE string,
         fix   TYPE string,
       END OF ty_exist,
       ty_exists TYPE STANDARD TABLE OF ty_exist WITH EMPTY KEY,
       BEGIN OF ty_hint,
         src  TYPE string,
         col  TYPE string,
         text TYPE string,
       END OF ty_hint,
       ty_hints TYPE STANDARD TABLE OF ty_hint WITH EMPTY KEY,
       BEGIN OF ty_cidx,
         tab   TYPE string,
         pkey  TYPE string,
         tabix TYPE i,
       END OF ty_cidx,
       ty_cidxs TYPE SORTED TABLE OF ty_cidx WITH NON-UNIQUE KEY tab pkey,
       BEGIN OF ty_par,
         name     TYPE string,
         ptype    TYPE c LENGTH 1,
         typ      TYPE string,
         optional TYPE abap_bool,
         kind     TYPE c LENGTH 1,
         used     TYPE abap_bool,
         ref      TYPE REF TO data,
       END OF ty_par,
       ty_pars TYPE STANDARD TABLE OF ty_par WITH EMPTY KEY.

CONSTANTS gc_memory_id TYPE c LENGTH 20 VALUE 'ZQM_MIG_LOG'.

*----------------------------------------------------------------------*
* Ausnahme mit Klartext
*----------------------------------------------------------------------*
CLASS lcx_mig DEFINITION INHERITING FROM cx_static_check.
  PUBLIC SECTION.
    DATA text TYPE string READ-ONLY.
    METHODS constructor IMPORTING iv_text TYPE string.
ENDCLASS.

CLASS lcx_mig IMPLEMENTATION.
  METHOD constructor.
    super->constructor( ).
    text = iv_text.
  ENDMETHOD.
ENDCLASS.

*----------------------------------------------------------------------*
* Ladedatei lesen, Ergebnisdatei schreiben
*----------------------------------------------------------------------*
CLASS lcl_file DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS parse
      IMPORTING iv_path        TYPE string
                iv_server      TYPE abap_bool
      RETURNING VALUE(rt_tabs) TYPE ty_tabs
      RAISING   lcx_mig.
    CLASS-METHODS val
      IMPORTING is_tab        TYPE ty_tab
                is_row        TYPE ty_row
                iv_col        TYPE string
      RETURNING VALUE(rv_val) TYPE string.
    CLASS-METHODS save
      IMPORTING iv_path   TYPE string
                iv_server TYPE abap_bool
                it_lines  TYPE string_table
      RAISING   lcx_mig.
    CLASS-METHODS f4
      CHANGING cv_path TYPE string.
  PRIVATE SECTION.
    CLASS-METHODS load
      IMPORTING iv_path         TYPE string
                iv_server       TYPE abap_bool
      RETURNING VALUE(rt_lines) TYPE string_table
      RAISING   lcx_mig.
    CLASS-METHODS check_server_file
      IMPORTING iv_path     TYPE string
                iv_activity TYPE csequence
      RAISING   lcx_mig.
ENDCLASS.

CLASS lcl_file IMPLEMENTATION.
  METHOD check_server_file.
    " Berechtigung S_DATASET für die Datei auf dem Anwendungsserver
    DATA: lv_name TYPE authb-filename,
          lv_act  TYPE authb-actvt.
    DESCRIBE FIELD lv_name LENGTH DATA(lv_max) IN CHARACTER MODE.
    IF strlen( iv_path ) > lv_max.
      RAISE EXCEPTION NEW lcx_mig( |Der Dateiname { iv_path } ist zu lang (höchstens { lv_max } Zeichen).| ).
    ENDIF.
    lv_name = iv_path.
    lv_act = iv_activity.
    CALL FUNCTION 'AUTHORITY_CHECK_DATASET'
      EXPORTING
        activity = lv_act
        filename = lv_name
      EXCEPTIONS
        OTHERS   = 1.
    IF sy-subrc <> 0.
      RAISE EXCEPTION NEW lcx_mig( |Keine Berechtigung für die Datei { iv_path } auf dem Anwendungsserver.| ).
    ENDIF.
  ENDMETHOD.

  METHOD load.
    DATA lv_line TYPE string.
    IF iv_server = abap_false AND sy-batch = abap_true.
      RAISE EXCEPTION NEW lcx_mig( `Im Hintergrund muss die Ladedatei auf dem Anwendungsserver liegen.` ).
    ENDIF.
    IF iv_server = abap_true.
      check_server_file( iv_path = iv_path iv_activity = 'READ' ).
      TRY.
          OPEN DATASET iv_path FOR INPUT IN TEXT MODE ENCODING UTF-8 SKIPPING BYTE-ORDER MARK.
          IF sy-subrc <> 0.
            RAISE EXCEPTION NEW lcx_mig( |Die Datei { iv_path } lässt sich auf dem Server nicht öffnen.| ).
          ENDIF.
          DO.
            READ DATASET iv_path INTO lv_line.
            IF sy-subrc <> 0.
              IF lv_line IS NOT INITIAL.
                APPEND lv_line TO rt_lines.
              ENDIF.
              EXIT.
            ENDIF.
            APPEND lv_line TO rt_lines.
          ENDDO.
          CLOSE DATASET iv_path.
        CATCH cx_sy_file_access_error cx_sy_conversion_error INTO DATA(lx_file).
          RAISE EXCEPTION NEW lcx_mig( |Die Datei { iv_path } lässt sich nicht lesen: { lx_file->get_text( ) }| ).
      ENDTRY.
    ELSE.
      cl_gui_frontend_services=>gui_upload(
        EXPORTING
          filename = iv_path
          filetype = 'ASC'
          codepage = '4110'
        CHANGING
          data_tab = rt_lines
        EXCEPTIONS
          OTHERS   = 1 ).
      IF sy-subrc <> 0.
        RAISE EXCEPTION NEW lcx_mig( |Die Datei { iv_path } lässt sich nicht lesen.| ).
      ENDIF.
    ENDIF.
  ENDMETHOD.

  METHOD parse.
    DATA: ls_tab  TYPE ty_tab,
          lv_head TYPE abap_bool,
          lv_ok   TYPE abap_bool,
          lv_end  TYPE abap_bool,
          lt_f    TYPE string_table,
          lv_f1   TYPE string.

    DATA(lt_lines) = load( iv_path = iv_path iv_server = iv_server ).
    LOOP AT lt_lines INTO DATA(lv_line).
      DATA(lv_no) = sy-tabix.
      REPLACE ALL OCCURRENCES OF cl_abap_char_utilities=>cr_lf(1) IN lv_line WITH ``.
      IF lv_line IS INITIAL.
        CONTINUE.
      ENDIF.
      SPLIT lv_line AT cl_abap_char_utilities=>horizontal_tab INTO TABLE lt_f.
      READ TABLE lt_f INDEX 1 INTO lv_f1.
      IF lv_no = 1.
        IF lv_f1 CS '#QMMIG' AND lv_f1 NS 'RESULT'.
          lv_ok = abap_true.
        ENDIF.
        CONTINUE.
      ENDIF.
      CASE lv_f1.
        WHEN '#TABLE'.
          IF ls_tab-name IS NOT INITIAL.
            INSERT ls_tab INTO TABLE rt_tabs.
          ENDIF.
          CLEAR ls_tab.
          READ TABLE lt_f INDEX 2 INTO ls_tab-name.
          lv_head = abap_true.
        WHEN '#END'.
          lv_end = abap_true.
        WHEN OTHERS.
          IF ls_tab-name IS INITIAL.
            CONTINUE.
          ENDIF.
          IF lv_head = abap_true.
            LOOP AT lt_f INTO DATA(lv_c).
              INSERT VALUE #( name = lv_c idx = sy-tabix ) INTO TABLE ls_tab-cols.
            ENDLOOP.
            lv_head = abap_false.
          ELSE.
            APPEND VALUE #( key = lv_f1 line = lv_no vals = lt_f ) TO ls_tab-rows.
          ENDIF.
      ENDCASE.
    ENDLOOP.
    IF ls_tab-name IS NOT INITIAL.
      INSERT ls_tab INTO TABLE rt_tabs.
    ENDIF.
    IF lv_ok = abap_false.
      RAISE EXCEPTION NEW lcx_mig( |{ iv_path } ist keine Ladedatei des SAP QM Migrationscockpits (Kennung #QMMIG fehlt).| ).
    ENDIF.
    IF lv_end = abap_false.
      RAISE EXCEPTION NEW lcx_mig( |Die Ladedatei { iv_path } ist unvollständig (Endekennung #END fehlt).| ).
    ENDIF.
  ENDMETHOD.

  METHOD val.
    READ TABLE is_tab-cols INTO DATA(ls_col) WITH TABLE KEY name = iv_col.
    IF sy-subrc <> 0.
      RETURN.
    ENDIF.
    READ TABLE is_row-vals INDEX ls_col-idx INTO rv_val.
    IF sy-subrc <> 0.
      CLEAR rv_val.
      RETURN.
    ENDIF.
    " Im Web-Cockpit maskiert: \n = Zeilenumbruch, \\ = Rückstrich
    IF rv_val CA '\'.
      REPLACE ALL OCCURRENCES OF '\\' IN rv_val WITH cl_abap_char_utilities=>vertical_tab.
      REPLACE ALL OCCURRENCES OF '\n' IN rv_val WITH cl_abap_char_utilities=>newline.
      REPLACE ALL OCCURRENCES OF cl_abap_char_utilities=>vertical_tab IN rv_val WITH '\'.
    ENDIF.
  ENDMETHOD.

  METHOD save.
    DATA lt_lines TYPE string_table.
    lt_lines = it_lines.
    IF iv_server = abap_true.
      check_server_file( iv_path = iv_path iv_activity = 'WRITE' ).
      TRY.
          OPEN DATASET iv_path FOR OUTPUT IN TEXT MODE ENCODING UTF-8.
          IF sy-subrc <> 0.
            RAISE EXCEPTION NEW lcx_mig( |Die Ergebnisdatei { iv_path } lässt sich auf dem Server nicht anlegen.| ).
          ENDIF.
          LOOP AT lt_lines INTO DATA(lv_line).
            TRANSFER lv_line TO iv_path.
          ENDLOOP.
          CLOSE DATASET iv_path.
        CATCH cx_sy_file_access_error cx_sy_conversion_error INTO DATA(lx_file).
          RAISE EXCEPTION NEW lcx_mig( |Die Ergebnisdatei { iv_path } lässt sich nicht schreiben: { lx_file->get_text( ) }| ).
      ENDTRY.
    ELSE.
      cl_gui_frontend_services=>gui_download(
        EXPORTING
          filename = iv_path
          filetype = 'ASC'
          codepage = '4110'
        CHANGING
          data_tab = lt_lines
        EXCEPTIONS
          OTHERS   = 1 ).
      IF sy-subrc <> 0.
        RAISE EXCEPTION NEW lcx_mig( |Die Ergebnisdatei { iv_path } lässt sich nicht schreiben.| ).
      ENDIF.
    ENDIF.
  ENDMETHOD.

  METHOD f4.
    DATA: lt_files TYPE filetable,
          lv_rc    TYPE i.
    cl_gui_frontend_services=>file_open_dialog(
      EXPORTING
        window_title = 'Ladedatei wählen'
        file_filter  = 'Ladedatei (*.txt)|*.txt|Alle Dateien (*.*)|*.*'
      CHANGING
        file_table   = lt_files
        rc           = lv_rc
      EXCEPTIONS
        OTHERS       = 1 ).
    IF sy-subrc = 0 AND lv_rc > 0.
      READ TABLE lt_files INDEX 1 INTO DATA(ls_file).
      cv_path = ls_file-filename.
    ENDIF.
  ENDMETHOD.
ENDCLASS.

*----------------------------------------------------------------------*
* Wert in ein Feld beliebigen Typs schreiben
*----------------------------------------------------------------------*
CLASS lcl_fill DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS put
      IMPORTING iv_path  TYPE string
                iv_value TYPE string
      CHANGING  cs_data  TYPE any
      RAISING   lcx_mig.
    CLASS-METHODS map
      IMPORTING iv_conv       TYPE string
                iv_value      TYPE string
      RETURNING VALUE(rv_val) TYPE string.
ENDCLASS.

CLASS lcl_fill IMPLEMENTATION.
  METHOD map.
    " Umsetzung "QN=X;QL=;*=..." : erster Treffer gilt, * fängt den Rest
    DATA: lv_from TYPE string,
          lv_to   TYPE string,
          lv_rest TYPE string,
          lv_has  TYPE abap_bool.
    rv_val = iv_value.
    SPLIT iv_conv AT ';' INTO TABLE DATA(lt_pairs).
    LOOP AT lt_pairs INTO DATA(lv_pair).
      CLEAR: lv_from, lv_to.
      SPLIT lv_pair AT '=' INTO lv_from lv_to.
      IF lv_from = '*'.
        lv_rest = lv_to.
        lv_has = abap_true.
      ELSEIF lv_from = iv_value.
        rv_val = lv_to.
        RETURN.
      ENDIF.
    ENDLOOP.
    IF lv_has = abap_true.
      rv_val = lv_rest.
    ENDIF.
  ENDMETHOD.

  METHOD put.
    FIELD-SYMBOLS: <lv_cur> TYPE any,
                   <lv_nxt> TYPE any.
    DATA lv_exit TYPE string.
    DATA lv_fm TYPE funcname.
    DATA lv_off TYPE i VALUE -1.
    DATA lv_unit TYPE t006-msehi.
    FIELD-SYMBOLS <lv_chr> TYPE c.

    ASSIGN cs_data TO <lv_cur>.
    IF iv_path IS NOT INITIAL.
      SPLIT iv_path AT '-' INTO TABLE DATA(lt_path).
      LOOP AT lt_path INTO DATA(lv_part).
        " FELD+n: ein Zeichen an Stelle n einer Kennzeichenleiste (n ab 0)
        IF lv_part CS '+'.
          lv_off = substring_after( val = lv_part sub = '+' ).
          lv_part = substring_before( val = lv_part sub = '+' ).
        ENDIF.
        ASSIGN COMPONENT lv_part OF STRUCTURE <lv_cur> TO <lv_nxt>.
        IF sy-subrc <> 0.
          RAISE EXCEPTION NEW lcx_mig( |Feld { iv_path } gibt es nicht.| ).
        ENDIF.
        ASSIGN <lv_nxt> TO <lv_cur>.
      ENDLOOP.
    ENDIF.

    DATA(lo_type) = cl_abap_typedescr=>describe_by_data( <lv_cur> ).
    IF lo_type->kind <> cl_abap_typedescr=>kind_elem.
      RAISE EXCEPTION NEW lcx_mig( |{ iv_path } ist kein einzelnes Feld.| ).
    ENDIF.
    IF lv_off >= 0.
      IF lo_type->type_kind <> cl_abap_typedescr=>typekind_char
         OR lv_off >= lo_type->length / cl_abap_char_utilities=>charsize.
        RAISE EXCEPTION NEW lcx_mig( |Stelle { lv_off } gibt es in Feld { iv_path } nicht.| ).
      ENDIF.
      IF strlen( iv_value ) > 1.
        RAISE EXCEPTION NEW lcx_mig( |Wert "{ iv_value }" ist für { iv_path } zu lang (ein Zeichen).| ).
      ENDIF.
      ASSIGN <lv_cur> TO <lv_chr>.
      IF iv_value IS INITIAL.
        <lv_chr>+lv_off(1) = space.
      ELSE.
        <lv_chr>+lv_off(1) = iv_value.
      ENDIF.
      RETURN.
    ENDIF.
    IF iv_value IS INITIAL.
      CLEAR <lv_cur>.
      RETURN.
    ENDIF.
    DATA(lo_elem) = CAST cl_abap_elemdescr( lo_type ).

    CASE lo_type->type_kind.
      WHEN cl_abap_typedescr=>typekind_char.
        " Konvertierungsexit des Feldes (führende Nullen, Material, Einheit, Sprache)
        lv_exit = lo_elem->edit_mask.
        REPLACE ALL OCCURRENCES OF '=' IN lv_exit WITH ``.
        " Einheit: interner Schlüssel (ST, MM) gilt in jeder Anmeldesprache
        IF lv_exit = 'CUNIT' AND strlen( iv_value ) <= 3.
          lv_unit = iv_value.
          SELECT SINGLE msehi FROM t006 WHERE msehi = @lv_unit INTO @lv_unit.
          IF sy-subrc = 0.
            <lv_cur> = lv_unit.
            RETURN.
          ENDIF.
        ENDIF.
        IF lv_exit = 'ALPHA' OR lv_exit = 'MATN1' OR lv_exit = 'CUNIT' OR lv_exit = 'ISOLA' OR lv_exit = 'NUMCV'.
          lv_fm = |CONVERSION_EXIT_{ lv_exit }_INPUT|.
          TRY.
              CALL FUNCTION lv_fm
                EXPORTING
                  input  = iv_value
                IMPORTING
                  output        = <lv_cur>
                EXCEPTIONS
                  error_message = 1
                  OTHERS        = 2.
              IF sy-subrc <> 0.
                RAISE EXCEPTION NEW lcx_mig( |Wert "{ iv_value }" wird für Feld { iv_path } nicht angenommen (Konvertierung { lv_exit }).| ).
              ENDIF.
              RETURN.
            CATCH cx_sy_dyn_call_error.
              " Exit nicht aufrufbar: Wert unverändert übernehmen
          ENDTRY.
        ENDIF.
        DATA(lv_len) = lo_type->length / cl_abap_char_utilities=>charsize.
        IF strlen( iv_value ) > lv_len.
          RAISE EXCEPTION NEW lcx_mig( |Wert "{ iv_value }" ist für Feld { iv_path } zu lang (höchstens { lv_len } Zeichen).| ).
        ENDIF.
        <lv_cur> = iv_value.
      WHEN cl_abap_typedescr=>typekind_date.
        IF strlen( iv_value ) <> 8 OR iv_value CN '0123456789'.
          RAISE EXCEPTION NEW lcx_mig( |Wert "{ iv_value }" ist kein Datum der Form JJJJMMTT (Feld { iv_path }).| ).
        ENDIF.
        <lv_cur> = iv_value.
      WHEN OTHERS.
        TRY.
            <lv_cur> = iv_value.
          CATCH cx_sy_conversion_error.
            RAISE EXCEPTION NEW lcx_mig( |Wert "{ iv_value }" passt nicht zum Typ von Feld { iv_path }.| ).
        ENDTRY.
    ENDCASE.
  ENDMETHOD.
ENDCLASS.

*----------------------------------------------------------------------*
* Funktionsbaustein: Schnittstelle lesen, füllen, aufrufen
*----------------------------------------------------------------------*
CLASS lcl_fm DEFINITION.
  PUBLIC SECTION.
    DATA mv_name TYPE funcname READ-ONLY.
    METHODS constructor
      IMPORTING iv_name TYPE funcname
      RAISING   lcx_mig.
    METHODS reset.
    METHODS param
      IMPORTING iv_name       TYPE string
      RETURNING VALUE(rr_par) TYPE REF TO ty_par.
    " Parameter und Feld einer Regel bestimmen. Mehrere Namen mit / trennen;
    " :TYP wählt den Parameter über seinen Typ, =DATENELEMENT das Feld über sein Datenelement.
    METHODS resolve
      CHANGING cs_rule TYPE ty_rule.
    METHODS invoke
      EXPORTING ev_error TYPE abap_bool
                et_msg   TYPE ty_msgs.
    METHODS interface_lines
      RETURNING VALUE(rt_lines) TYPE string_table.
  PRIVATE SECTION.
    DATA mt_par TYPE ty_pars.
    METHODS struct_of
      IMPORTING is_par           TYPE ty_par
      RETURNING VALUE(ro_struct) TYPE REF TO cl_abap_structdescr.
    METHODS fields_of
      IMPORTING is_par         TYPE ty_par
      RETURNING VALUE(rv_list) TYPE string.
    METHODS take_message
      IMPORTING is_line  TYPE any
      CHANGING  cv_error TYPE abap_bool
                ct_msg   TYPE ty_msgs.
ENDCLASS.

CLASS lcl_fm IMPLEMENTATION.
  METHOD constructor.
    DATA ls_par TYPE ty_par.
    mv_name = iv_name.
    SELECT p~parameter, p~paramtype, p~structure, p~optional
      FROM fupararef AS p
      WHERE p~funcname = @iv_name AND p~r3state = 'A'
      ORDER BY p~paramtype, p~pposition
      INTO TABLE @DATA(lt_ref).
    IF sy-subrc <> 0.
      RAISE EXCEPTION NEW lcx_mig( |Funktionsbaustein { iv_name } gibt es in diesem System nicht oder er hat keine Parameter.| ).
    ENDIF.
    LOOP AT lt_ref INTO DATA(ls_ref) WHERE paramtype <> 'X'.
      CLEAR ls_par.
      ls_par-name = ls_ref-parameter.
      ls_par-ptype = ls_ref-paramtype.
      ls_par-typ = ls_ref-structure.
      ls_par-optional = ls_ref-optional.
      IF ls_par-ptype = 'E'.
        ls_par-optional = abap_true.
      ENDIF.
      TRY.
          IF ls_par-ptype = 'T'.
            CREATE DATA ls_par-ref TYPE STANDARD TABLE OF (ls_par-typ).
          ELSE.
            CREATE DATA ls_par-ref TYPE (ls_par-typ).
          ENDIF.
          DATA(lo_type) = cl_abap_typedescr=>describe_by_data_ref( ls_par-ref ).
          CASE lo_type->kind.
            WHEN cl_abap_typedescr=>kind_table.
              ls_par-kind = 'T'.
            WHEN cl_abap_typedescr=>kind_struct.
              ls_par-kind = 'S'.
            WHEN OTHERS.
              ls_par-kind = 'E'.
          ENDCASE.
        CATCH cx_sy_create_data_error.
          CLEAR ls_par-ref.
      ENDTRY.
      APPEND ls_par TO mt_par.
    ENDLOOP.
  ENDMETHOD.

  METHOD reset.
    FIELD-SYMBOLS <lv_any> TYPE any.
    LOOP AT mt_par ASSIGNING FIELD-SYMBOL(<ls_par>).
      <ls_par>-used = abap_false.
      IF <ls_par>-ref IS BOUND.
        ASSIGN <ls_par>-ref->* TO <lv_any>.
        CLEAR <lv_any>.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD param.
    READ TABLE mt_par REFERENCE INTO rr_par WITH KEY name = iv_name.
  ENDMETHOD.

  METHOD struct_of.
    IF is_par-ref IS NOT BOUND.
      RETURN.
    ENDIF.
    DATA(lo_type) = cl_abap_typedescr=>describe_by_data_ref( is_par-ref ).
    IF lo_type->kind = cl_abap_typedescr=>kind_table.
      lo_type = CAST cl_abap_tabledescr( lo_type )->get_table_line_type( ).
    ENDIF.
    IF lo_type->kind = cl_abap_typedescr=>kind_struct.
      ro_struct = CAST cl_abap_structdescr( lo_type ).
    ENDIF.
  ENDMETHOD.

  METHOD fields_of.
    DATA(lo_struct) = struct_of( is_par ).
    IF lo_struct IS NOT BOUND.
      RETURN.
    ENDIF.
    LOOP AT lo_struct->components INTO DATA(ls_comp).
      rv_list = |{ rv_list } { ls_comp-name }|.
    ENDLOOP.
    CONDENSE rv_list.
  ENDMETHOD.

  METHOD resolve.
    DATA: lr_par   TYPE REF TO ty_par,
          lr_line  TYPE REF TO data,
          lv_names TYPE string,
          lv_found TYPE string,
          lt_ddic  TYPE ddfields.
    FIELD-SYMBOLS: <ls_line> TYPE any,
                   <lv_comp> TYPE any.

    CLEAR cs_rule-err.
    " 1. Parameter
    SPLIT cs_rule-param AT '/' INTO TABLE DATA(lt_alt).
    LOOP AT lt_alt INTO DATA(lv_alt).
      IF lv_alt IS INITIAL.
        CONTINUE.
      ENDIF.
      IF lv_alt(1) = ':'.
        DATA(lv_typ) = substring( val = lv_alt off = 1 ).
        READ TABLE mt_par REFERENCE INTO lr_par WITH KEY typ = lv_typ.
      ELSE.
        READ TABLE mt_par REFERENCE INTO lr_par WITH KEY name = lv_alt.
      ENDIF.
      IF sy-subrc = 0.
        EXIT.
      ENDIF.
      CLEAR lr_par.
    ENDLOOP.
    IF lr_par IS NOT BOUND.
      LOOP AT mt_par INTO DATA(ls_any).
        lv_names = |{ lv_names } { ls_any-name }({ ls_any-typ })|.
      ENDLOOP.
      cs_rule-err = |{ mv_name }: Parameter { cs_rule-param } gibt es nicht. Vorhanden:{ lv_names }|.
      RETURN.
    ENDIF.
    IF lr_par->ref IS NOT BOUND.
      cs_rule-err = |{ mv_name }: Parameter { lr_par->name } hat keinen festen Typ und lässt sich nicht füllen.|.
      RETURN.
    ENDIF.
    cs_rule-param = lr_par->name.

    " 2. Feld
    IF cs_rule-field IS INITIAL.
      RETURN.
    ENDIF.
    DATA(lo_struct) = struct_of( lr_par->* ).
    IF lo_struct IS NOT BOUND.
      cs_rule-err = |{ mv_name }: Parameter { lr_par->name } ist keine Struktur, Feld { cs_rule-field } gibt es dort nicht.|.
      RETURN.
    ENDIF.
    CREATE DATA lr_line TYPE HANDLE lo_struct.
    ASSIGN lr_line->* TO <ls_line>.
    SPLIT cs_rule-field AT '/' INTO TABLE lt_alt.
    LOOP AT lt_alt INTO lv_alt.
      IF lv_alt IS INITIAL.
        CONTINUE.
      ENDIF.
      IF lv_alt(1) = '='.
        " über das Datenelement
        DATA(lv_roll) = substring( val = lv_alt off = 1 ).
        CLEAR lt_ddic.
        lo_struct->get_ddic_field_list(
          RECEIVING
            p_field_list = lt_ddic
          EXCEPTIONS
            OTHERS       = 1 ).
        IF sy-subrc = 0.
          READ TABLE lt_ddic INTO DATA(ls_ddic) WITH KEY rollname = lv_roll.
          IF sy-subrc = 0.
            lv_found = ls_ddic-fieldname.
            EXIT.
          ENDIF.
        ENDIF.
      ELSE.
        " Name, auch geschachtelt A-B
        DATA(lv_ok) = abap_true.
        SPLIT lv_alt AT '-' INTO TABLE DATA(lt_path).
        ASSIGN <ls_line> TO <lv_comp>.
        LOOP AT lt_path INTO DATA(lv_part).
          IF lv_part CS '+'.
            lv_part = substring_before( val = lv_part sub = '+' ).
          ENDIF.
          ASSIGN COMPONENT lv_part OF STRUCTURE <lv_comp> TO <lv_comp>.
          IF sy-subrc <> 0.
            lv_ok = abap_false.
            EXIT.
          ENDIF.
        ENDLOOP.
        IF lv_ok = abap_true.
          lv_found = lv_alt.
          EXIT.
        ENDIF.
      ENDIF.
    ENDLOOP.
    IF lv_found IS INITIAL.
      cs_rule-err = |{ mv_name }: Feld { cs_rule-field } gibt es in { lr_par->name } ({ lr_par->typ }) nicht. Vorhanden: { fields_of( lr_par->* ) }|.
      RETURN.
    ENDIF.
    cs_rule-field = lv_found.
  ENDMETHOD.

  METHOD take_message.
    DATA ls_msg TYPE ty_msg.
    FIELD-SYMBOLS: <lv_type> TYPE any,
                   <lv_text> TYPE any.
    ASSIGN COMPONENT 'TYPE' OF STRUCTURE is_line TO <lv_type>.
    IF sy-subrc <> 0.
      RETURN.
    ENDIF.
    ASSIGN COMPONENT 'MESSAGE' OF STRUCTURE is_line TO <lv_text>.
    IF sy-subrc <> 0.
      RETURN.
    ENDIF.
    IF <lv_type> IS INITIAL AND <lv_text> IS INITIAL.
      RETURN.
    ENDIF.
    ls_msg-type = <lv_type>.
    ls_msg-text = <lv_text>.
    IF ls_msg-type CA 'EAX'.
      cv_error = abap_true.
    ENDIF.
    APPEND ls_msg TO ct_msg.
  ENDMETHOD.

  METHOD invoke.
    DATA: lt_par TYPE abap_func_parmbind_tab,
          ls_bind TYPE abap_func_parmbind,
          lt_exc TYPE abap_func_excpbind_tab,
          lv_rc  TYPE sy-subrc,
          lv_txt TYPE string.
    FIELD-SYMBOLS: <lt_ret> TYPE ANY TABLE,
                   <ls_ret> TYPE any.

    CLEAR: ev_error, et_msg.
    LOOP AT mt_par ASSIGNING FIELD-SYMBOL(<ls_par>) WHERE ref IS BOUND.
      IF <ls_par>-used = abap_false AND <ls_par>-optional = abap_true AND <ls_par>-ptype <> 'E' AND <ls_par>-name <> 'RETURN'.
        CONTINUE.
      ENDIF.
      CLEAR ls_bind.
      ls_bind-name = <ls_par>-name.
      ls_bind-value = <ls_par>-ref.
      CASE <ls_par>-ptype.
        WHEN 'I'.
          ls_bind-kind = abap_func_exporting.
        WHEN 'E'.
          ls_bind-kind = abap_func_importing.
        WHEN 'T'.
          ls_bind-kind = abap_func_tables.
        WHEN OTHERS.
          ls_bind-kind = abap_func_changing.
      ENDCASE.
      INSERT ls_bind INTO TABLE lt_par.
    ENDLOOP.
    INSERT VALUE #( name = 'ERROR_MESSAGE' value = 98 ) INTO TABLE lt_exc.
    INSERT VALUE #( name = 'OTHERS' value = 99 ) INTO TABLE lt_exc.

    TRY.
        CALL FUNCTION mv_name
          PARAMETER-TABLE lt_par
          EXCEPTION-TABLE lt_exc.
        lv_rc = sy-subrc.
      CATCH cx_sy_dyn_call_error INTO DATA(lx_call).
        ev_error = abap_true.
        APPEND VALUE #( type = 'E' text = |{ mv_name }: { lx_call->get_text( ) }| ) TO et_msg.
        RETURN.
    ENDTRY.
    IF lv_rc <> 0.
      ev_error = abap_true.
      IF sy-msgid IS NOT INITIAL.
        MESSAGE ID sy-msgid TYPE 'S' NUMBER sy-msgno WITH sy-msgv1 sy-msgv2 sy-msgv3 sy-msgv4 INTO lv_txt.
      ELSE.
        lv_txt = |{ mv_name } hat mit einer Ausnahme abgebrochen.|.
      ENDIF.
      APPEND VALUE #( type = 'E' text = lv_txt ) TO et_msg.
    ENDIF.

    " Meldungen der Rückgabeparameter
    LOOP AT mt_par ASSIGNING <ls_par> WHERE ref IS BOUND.
      IF <ls_par>-name <> 'RETURN' AND <ls_par>-typ NP 'BAPIRET*'.
        CONTINUE.
      ENDIF.
      IF <ls_par>-kind = 'T'.
        ASSIGN <ls_par>-ref->* TO <lt_ret>.
        LOOP AT <lt_ret> ASSIGNING <ls_ret>.
          take_message( EXPORTING is_line = <ls_ret> CHANGING cv_error = ev_error ct_msg = et_msg ).
        ENDLOOP.
      ELSEIF <ls_par>-kind = 'S'.
        ASSIGN <ls_par>-ref->* TO <ls_ret>.
        take_message( EXPORTING is_line = <ls_ret> CHANGING cv_error = ev_error ct_msg = et_msg ).
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD interface_lines.
    LOOP AT mt_par INTO DATA(ls_par).
      DATA(lv_art) = SWITCH string( ls_par-ptype WHEN 'I' THEN `Import` WHEN 'E' THEN `Export` WHEN 'T' THEN `Tabelle` ELSE `Changing` ).
      DATA(lv_text) = |{ mv_name } { lv_art } { ls_par-name } ({ ls_par-typ })|.
      IF ls_par-optional = abap_false.
        lv_text = |{ lv_text } Pflicht|.
      ENDIF.
      DATA(lv_fields) = fields_of( ls_par ).
      IF lv_fields IS INITIAL.
        APPEND lv_text TO rt_lines.
        CONTINUE.
      ENDIF.
      " lange Feldlisten auf mehrere Zeilen verteilen
      SPLIT lv_fields AT space INTO TABLE DATA(lt_names).
      DATA(lv_line) = |{ lv_text }:|.
      LOOP AT lt_names INTO DATA(lv_name).
        IF strlen( lv_line ) + strlen( lv_name ) > 240.
          APPEND lv_line TO rt_lines.
          lv_line = |{ mv_name } { ls_par-name } weiter:|.
        ENDIF.
        lv_line = |{ lv_line } { lv_name }|.
      ENDLOOP.
      APPEND lv_line TO rt_lines.
    ENDLOOP.
  ENDMETHOD.
ENDCLASS.

*----------------------------------------------------------------------*
* Ein Ladeschritt: Tabelle der Datei, Bausteine, Zuordnung
*----------------------------------------------------------------------*
CLASS lcl_job DEFINITION.
  PUBLIC SECTION.
    DATA: mv_tab   TYPE string READ-ONLY,
          mv_title TYPE string READ-ONLY,
          mt_keys  TYPE string_table READ-ONLY,
          mt_calls TYPE ty_calls,
          mt_rules TYPE ty_rules,
          mv_extab TYPE string READ-ONLY,
          mt_exist TYPE ty_exists READ-ONLY,
          mt_hints TYPE ty_hints READ-ONLY.
    METHODS constructor
      IMPORTING iv_tab   TYPE csequence
                iv_keys  TYPE csequence
                iv_title TYPE csequence.
    " Baustein. each: Tabelle der Datei, für deren Zeilen er je einmal läuft (leer = einmal je Kopfsatz).
    " test: P = hat einen Testschalter und läuft auch im Testlauf, N = läuft im Testlauf nicht.
    METHODS step
      IMPORTING fm   TYPE csequence
                each TYPE csequence DEFAULT ''
                test TYPE csequence DEFAULT 'N'.
    " Zuordnung für den zuletzt genannten Baustein.
    "   p Parameter  m Art (S Struktur/Wert, R Zeile je Satz, T Zeile je Sprache, U wie T ohne Grundsprache, L Zeile je Langtextzeile)
    "   f Feld       c Spalte der Datei (^SPALTE = aus dem Kopfsatz; @LANG @TEXT @LINE @FORMAT @TEST @LIVE @TODAY)
    "   x fester Wert, bei c: Vorgabe für leere Zellen     v Umsetzung "A=1;B=2;*=3"
    "   w nur wenn diese Spalte gefüllt ist (oder SPALTE=WERT, SPALTE= für leer; mehrere mit &)   s Tabelle der Datei für die Zeilen (leer = Kopfsatz)
    "   o Regel darf entfallen, wenn es Parameter oder Feld nicht gibt
    METHODS rule
      IMPORTING p TYPE csequence
                m TYPE csequence DEFAULT 'S'
                f TYPE csequence DEFAULT ''
                c TYPE csequence DEFAULT ''
                x TYPE csequence DEFAULT ''
                v TYPE csequence DEFAULT ''
                w TYPE csequence DEFAULT ''
                s TYPE csequence DEFAULT ''
                o TYPE abap_bool DEFAULT abap_false.
    " Vorhandensein in SAP: t Datenbanktabelle, w "DBFELD=SPALTE;DBFELD='fest'"
    METHODS exist
      IMPORTING t TYPE csequence
                w TYPE csequence.
    " Spalte, die dieses Programm nicht überträgt: Hinweis je Datensatz, wenn sie gefüllt ist. c darf auf * enden.
    METHODS hint
      IMPORTING s    TYPE csequence DEFAULT ''
                c    TYPE csequence
                text TYPE csequence.
ENDCLASS.

CLASS lcl_job IMPLEMENTATION.
  METHOD constructor.
    mv_tab = iv_tab.
    mv_title = iv_title.
    SPLIT iv_keys AT ',' INTO TABLE mt_keys.
  ENDMETHOD.

  METHOD step.
    APPEND VALUE #( fm = fm each = each test = test ) TO mt_calls.
  ENDMETHOD.

  METHOD rule.
    APPEND VALUE #( cno = lines( mt_calls ) src = s param = p mode = m field = f col = c fix = x conv = v cond = w opt = o ) TO mt_rules.
  ENDMETHOD.

  METHOD exist.
    DATA: lv_field TYPE string,
          lv_right TYPE string.
    mv_extab = t.
    SPLIT w AT ';' INTO TABLE DATA(lt_parts).
    LOOP AT lt_parts INTO DATA(lv_part).
      SPLIT lv_part AT '=' INTO lv_field lv_right.
      IF lv_right CP `'*'`.
        REPLACE ALL OCCURRENCES OF `'` IN lv_right WITH ``.
        APPEND VALUE #( field = lv_field fix = lv_right ) TO mt_exist.
      ELSE.
        APPEND VALUE #( field = lv_field col = lv_right ) TO mt_exist.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD hint.
    APPEND VALUE #( src = s col = c text = text ) TO mt_hints.
  ENDMETHOD.
ENDCLASS.

*----------------------------------------------------------------------*
* Ablauf
*----------------------------------------------------------------------*
CLASS lcl_run DEFINITION.
  PUBLIC SECTION.
    DATA mt_log TYPE ty_logs READ-ONLY.
    METHODS constructor
      IMPORTING iv_file   TYPE string
                iv_server TYPE abap_bool
                iv_test   TYPE abap_bool
                iv_skip   TYPE abap_bool
                iv_info   TYPE abap_bool DEFAULT abap_false.
    METHODS job
      IMPORTING iv_tab        TYPE csequence
                iv_keys       TYPE csequence
                iv_title      TYPE csequence
      RETURNING VALUE(ro_job) TYPE REF TO lcl_job.
    METHODS execute.
    " Protokoll zeigen oder, im Aufruf aus dem Cockpit, an das Cockpit übergeben
    METHODS finish
      IMPORTING iv_batch TYPE abap_bool.
    CLASS-METHODS show
      IMPORTING it_log   TYPE ty_logs
                iv_title TYPE csequence.
    CLASS-METHODS result_lines
      IMPORTING it_log          TYPE ty_logs
                iv_test         TYPE abap_bool
      RETURNING VALUE(rt_lines) TYPE string_table.
    CLASS-METHODS status_text
      IMPORTING iv_status      TYPE csequence
      RETURNING VALUE(rv_text) TYPE string.
  PRIVATE SECTION.
    TYPES ty_fms TYPE STANDARD TABLE OF REF TO lcl_fm WITH EMPTY KEY.
    TYPES ty_rowrefs TYPE STANDARD TABLE OF REF TO ty_row WITH EMPTY KEY.
    DATA: mv_file   TYPE string,
          mv_server TYPE abap_bool,
          mv_test   TYPE abap_bool,
          mv_skip   TYPE abap_bool,
          mv_info   TYPE abap_bool,
          mt_tabs   TYPE ty_tabs,
          mt_jobs   TYPE STANDARD TABLE OF REF TO lcl_job WITH EMPTY KEY,
          mt_cidx   TYPE ty_cidxs,
          mv_exwarn TYPE abap_bool.
    METHODS add_log
      IMPORTING iv_tab    TYPE csequence
                iv_key    TYPE csequence
                iv_status TYPE csequence
                iv_msg    TYPE csequence.
    METHODS run_job
      IMPORTING io_job TYPE REF TO lcl_job.
    METHODS pkey
      IMPORTING io_job        TYPE REF TO lcl_job
                is_tab        TYPE ty_tab
                is_row        TYPE ty_row
      RETURNING VALUE(rv_key) TYPE string.
    METHODS index_children
      IMPORTING io_job TYPE REF TO lcl_job.
    METHODS children
      IMPORTING iv_tab         TYPE string
                iv_pkey        TYPE string
      EXPORTING er_tab         TYPE REF TO ty_tab
                et_rows        TYPE ty_rowrefs.
    METHODS exists
      IMPORTING io_job       TYPE REF TO lcl_job
                is_tab       TYPE ty_tab
                is_row       TYPE ty_row
      RETURNING VALUE(rv_is) TYPE abap_bool.
    METHODS build
      IMPORTING io_job  TYPE REF TO lcl_job
                iv_call TYPE i
                io_fm   TYPE REF TO lcl_fm
                is_root TYPE ty_tab
                is_row  TYPE ty_row
                iv_each TYPE string OPTIONAL
                ir_ctab TYPE REF TO ty_tab OPTIONAL
                ir_crow TYPE REF TO ty_row OPTIONAL
      RAISING   lcx_mig.
    METHODS eval
      IMPORTING is_rule       TYPE ty_rule
                is_root       TYPE ty_tab
                is_row        TYPE ty_row
                is_stab       TYPE ty_tab
                is_srow       TYPE ty_row
                iv_lang       TYPE string OPTIONAL
                iv_text       TYPE string OPTIONAL
                iv_fmt        TYPE string OPTIONAL
      EXPORTING ev_skip       TYPE abap_bool
      RETURNING VALUE(rv_val) TYPE string.
    METHODS hints
      IMPORTING io_job  TYPE REF TO lcl_job
                is_root TYPE ty_tab
                is_row  TYPE ty_row
                iv_pkey TYPE string
      CHANGING  ct_msg  TYPE ty_msgs.
ENDCLASS.

CLASS lcl_run IMPLEMENTATION.
  METHOD constructor.
    mv_file = iv_file.
    mv_server = iv_server.
    mv_test = iv_test.
    mv_skip = iv_skip.
    mv_info = iv_info.
  ENDMETHOD.

  METHOD job.
    ro_job = NEW lcl_job( iv_tab = iv_tab iv_keys = iv_keys iv_title = iv_title ).
    APPEND ro_job TO mt_jobs.
  ENDMETHOD.

  METHOD status_text.
    rv_text = SWITCH #( iv_status
      WHEN 'S' THEN `In SAP angelegt`
      WHEN 'T' THEN `Testlauf fehlerfrei`
      WHEN 'V' THEN `In SAP vorhanden`
      WHEN 'E' THEN `Fehler`
      WHEN 'W' THEN `Hinweis`
      ELSE `Information` ).
  ENDMETHOD.

  METHOD add_log.
    DATA ls_log TYPE ty_log.
    ls_log-tab = iv_tab.
    ls_log-key = iv_key.
    ls_log-status = iv_status.
    ls_log-stext = status_text( iv_status ).
    ls_log-message = iv_msg.
    APPEND ls_log TO mt_log.
  ENDMETHOD.

  METHOD execute.
    " Berechtigung: wer die Transaktion nicht starten darf, darf auch die Programme nicht nutzen
    AUTHORITY-CHECK OBJECT 'S_TCODE' ID 'TCD' FIELD 'ZQM_DATA_MIGRATION'.
    IF sy-subrc <> 0.
      add_log( iv_tab = '' iv_key = '*' iv_status = 'E' iv_msg = 'Keine Berechtigung für Transaktion ZQM_DATA_MIGRATION.' ).
      RETURN.
    ENDIF.
    IF mv_info = abap_false.
      TRY.
          mt_tabs = lcl_file=>parse( iv_path = mv_file iv_server = mv_server ).
        CATCH lcx_mig INTO DATA(lx_file).
          add_log( iv_tab = '' iv_key = '*' iv_status = 'E' iv_msg = lx_file->text ).
          RETURN.
      ENDTRY.
    ENDIF.
    LOOP AT mt_jobs INTO DATA(lo_job).
      run_job( lo_job ).
    ENDLOOP.
  ENDMETHOD.

  METHOD pkey.
    LOOP AT io_job->mt_keys INTO DATA(lv_col).
      DATA(lv_first) = xsdbool( sy-tabix = 1 ).
      DATA(lv_val) = lcl_file=>val( is_tab = is_tab is_row = is_row iv_col = lv_col ).
      IF lv_first = abap_true.
        rv_key = lv_val.
      ELSE.
        rv_key = |{ rv_key }\|{ lv_val }|.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD index_children.
    DATA lt_names TYPE SORTED TABLE OF string WITH UNIQUE KEY table_line.
    CLEAR mt_cidx.
    LOOP AT io_job->mt_calls INTO DATA(ls_call) WHERE each IS NOT INITIAL.
      INSERT ls_call-each INTO TABLE lt_names.
    ENDLOOP.
    LOOP AT io_job->mt_rules INTO DATA(ls_rule) WHERE src IS NOT INITIAL.
      INSERT ls_rule-src INTO TABLE lt_names.
    ENDLOOP.
    LOOP AT io_job->mt_hints INTO DATA(ls_hint) WHERE src IS NOT INITIAL.
      INSERT ls_hint-src INTO TABLE lt_names.
    ENDLOOP.
    LOOP AT lt_names INTO DATA(lv_name).
      READ TABLE mt_tabs ASSIGNING FIELD-SYMBOL(<ls_tab>) WITH TABLE KEY name = lv_name.
      IF sy-subrc <> 0.
        CONTINUE.
      ENDIF.
      LOOP AT <ls_tab>-rows ASSIGNING FIELD-SYMBOL(<ls_row>).
        DATA(lv_tabix) = sy-tabix.
        INSERT VALUE #( tab = lv_name pkey = pkey( io_job = io_job is_tab = <ls_tab> is_row = <ls_row> ) tabix = lv_tabix ) INTO TABLE mt_cidx.
      ENDLOOP.
    ENDLOOP.
  ENDMETHOD.

  METHOD children.
    CLEAR: er_tab, et_rows.
    READ TABLE mt_tabs REFERENCE INTO er_tab WITH TABLE KEY name = iv_tab.
    IF sy-subrc <> 0.
      RETURN.
    ENDIF.
    LOOP AT mt_cidx INTO DATA(ls_idx) WHERE tab = iv_tab AND pkey = iv_pkey.
      READ TABLE er_tab->rows REFERENCE INTO DATA(lr_row) INDEX ls_idx-tabix.
      APPEND lr_row TO et_rows.
    ENDLOOP.
  ENDMETHOD.

  METHOD exists.
    DATA: lt_where TYPE string_table,
          lv_n     TYPE i,
          lr_db    TYPE REF TO data.
    FIELD-SYMBOLS <lv_db> TYPE any.
    LOOP AT io_job->mt_exist INTO DATA(ls_ex).
      DATA(lv_val) = ls_ex-fix.
      IF ls_ex-col IS NOT INITIAL.
        lv_val = lcl_file=>val( is_tab = is_tab is_row = is_row iv_col = ls_ex-col ).
        " Wert so aufbereiten, wie er in der Datenbank steht (führende Nullen)
        DATA(lv_dbtype) = |{ io_job->mv_extab }-{ ls_ex-field }|.
        TRY.
            CREATE DATA lr_db TYPE (lv_dbtype).
            ASSIGN lr_db->* TO <lv_db>.
            lcl_fill=>put( EXPORTING iv_path = `` iv_value = lv_val CHANGING cs_data = <lv_db> ).
            lv_val = <lv_db>.
          CATCH cx_sy_create_data_error lcx_mig.
            " dann mit dem Wert der Datei vergleichen
        ENDTRY.
      ENDIF.
      DATA(lv_cond) = |{ ls_ex-field } = { cl_abap_dyn_prg=>quote( lv_val ) }|.
      IF lt_where IS NOT INITIAL.
        lv_cond = |AND { lv_cond }|.
      ENDIF.
      APPEND lv_cond TO lt_where.
    ENDLOOP.
    TRY.
        SELECT COUNT(*) FROM (io_job->mv_extab) WHERE (lt_where) INTO @lv_n.
        rv_is = xsdbool( lv_n > 0 ).
      CATCH cx_sy_dynamic_osql_error cx_sy_open_sql_db INTO DATA(lx_sql).
        IF mv_exwarn = abap_false.
          mv_exwarn = abap_true.
          add_log( iv_tab = io_job->mv_tab iv_key = '*' iv_status = 'W'
               iv_msg = |Ob Datensätze schon vorhanden sind, lässt sich nicht prüfen ({ io_job->mv_extab }): { lx_sql->get_text( ) }| ).
        ENDIF.
    ENDTRY.
  ENDMETHOD.

  METHOD eval.
    DATA: lv_col TYPE string,
          lv_cc  TYPE string,
          lv_cv  TYPE string.
    CLEAR ev_skip.
    " Bedingung: Spalte gefüllt oder SPALTE=WERT
    " mehrere Bedingungen mit & verbinden, "SPALTE=" heißt: Spalte ist leer
    IF is_rule-cond IS NOT INITIAL.
      SPLIT is_rule-cond AT '&' INTO TABLE DATA(lt_cond).
      LOOP AT lt_cond INTO DATA(lv_one).
        CLEAR: lv_cc, lv_cv.
        SPLIT lv_one AT '=' INTO lv_cc lv_cv.
        DATA(lv_have) = COND string(
          WHEN lv_cc(1) = '^' THEN lcl_file=>val( is_tab = is_root is_row = is_row iv_col = substring( val = lv_cc off = 1 ) )
          ELSE lcl_file=>val( is_tab = is_stab is_row = is_srow iv_col = lv_cc ) ).
        IF ( lv_one CS '=' AND lv_have <> lv_cv ) OR ( lv_one NS '=' AND lv_have IS INITIAL ).
          ev_skip = abap_true.
          RETURN.
        ENDIF.
      ENDLOOP.
    ENDIF.
    lv_col = is_rule-col.
    IF lv_col IS INITIAL.
      rv_val = is_rule-fix.
    ELSE.
      CASE lv_col.
        WHEN '@LANG'.
          rv_val = iv_lang.
        WHEN '@TEXT' OR '@LINE'.
          rv_val = iv_text.
        WHEN '@FORMAT'.
          rv_val = iv_fmt.
        WHEN '@TEST'.
          rv_val = COND #( WHEN mv_test = abap_true THEN `X` ).
        WHEN '@LIVE'.
          rv_val = COND #( WHEN mv_test = abap_false THEN `X` ).
        WHEN '@TODAY'.
          rv_val = sy-datum.
        WHEN OTHERS.
          IF lv_col(1) = '^'.
            rv_val = lcl_file=>val( is_tab = is_root is_row = is_row iv_col = substring( val = lv_col off = 1 ) ).
          ELSE.
            rv_val = lcl_file=>val( is_tab = is_stab is_row = is_srow iv_col = lv_col ).
          ENDIF.
          IF rv_val IS INITIAL.
            rv_val = is_rule-fix.
          ENDIF.
      ENDCASE.
    ENDIF.
    IF is_rule-conv IS NOT INITIAL.
      rv_val = lcl_fill=>map( iv_conv = is_rule-conv iv_value = rv_val ).
    ENDIF.
  ENDMETHOD.

  METHOD build.
    TYPES: BEGIN OF ty_txt,
             lang TYPE string,
             text TYPE string,
             fmt  TYPE string,
           END OF ty_txt.
    DATA: lt_done  TYPE HASHED TABLE OF string WITH UNIQUE KEY table_line,
          lt_group TYPE ty_rules,
          lr_stab  TYPE REF TO ty_tab,
          lt_srows TYPE ty_rowrefs,
          lt_txt   TYPE STANDARD TABLE OF ty_txt WITH EMPTY KEY,
          lv_skip  TYPE abap_bool,
          lv_drop  TYPE abap_bool,
          lv_val   TYPE string,
          lv_rest  TYPE string.
    FIELD-SYMBOLS: <ls_data> TYPE any,
                   <lt_data> TYPE STANDARD TABLE,
                   <ls_line> TYPE any.

    io_fm->reset( ).
    DATA(lv_pkey) = pkey( io_job = io_job is_tab = is_root is_row = is_row ).

    LOOP AT io_job->mt_rules INTO DATA(ls_first) WHERE cno = iv_call.
      DATA(lv_grp) = |{ ls_first-param }#{ ls_first-mode }#{ ls_first-src }|.
      IF line_exists( lt_done[ table_line = lv_grp ] ).
        CONTINUE.
      ENDIF.
      INSERT lv_grp INTO TABLE lt_done.
      CLEAR lt_group.
      LOOP AT io_job->mt_rules INTO DATA(ls_rule) WHERE cno = iv_call AND param = ls_first-param AND mode = ls_first-mode AND src = ls_first-src.
        APPEND ls_rule TO lt_group.
      ENDLOOP.

      " Quellzeilen der Gruppe
      CLEAR: lt_srows, lr_stab.
      IF ls_first-src IS INITIAL.
        lr_stab = REF #( is_root ).
        APPEND REF #( is_row ) TO lt_srows.
      ELSEIF ls_first-src = iv_each AND ir_crow IS BOUND.
        lr_stab = ir_ctab.
        APPEND ir_crow TO lt_srows.
      ELSE.
        children( EXPORTING iv_tab = ls_first-src iv_pkey = lv_pkey IMPORTING er_tab = lr_stab et_rows = lt_srows ).
      ENDIF.
      IF lr_stab IS NOT BOUND OR lt_srows IS INITIAL.
        CONTINUE.
      ENDIF.

      DATA(lr_par) = io_fm->param( ls_first-param ).

      LOOP AT lt_srows INTO DATA(lr_srow).
        " Zeilenfilter: Regel ohne Feld mit Bedingung
        lv_drop = abap_false.
        LOOP AT lt_group INTO ls_rule WHERE field IS INITIAL AND cond IS NOT INITIAL AND mode <> 'S'.
          eval( EXPORTING is_rule = ls_rule is_root = is_root is_row = is_row is_stab = lr_stab->* is_srow = lr_srow->* IMPORTING ev_skip = lv_skip ).
          IF lv_skip = abap_true.
            lv_drop = abap_true.
          ENDIF.
        ENDLOOP.
        IF lv_drop = abap_true.
          CONTINUE.
        ENDIF.

        " Texte dieser Quellzeile: eine Zeile für R und S, je Sprache für T und U, je Textzeile für L
        CLEAR lt_txt.
        DATA(lv_base) = lcl_file=>val( is_tab = lr_stab->* is_row = lr_srow->* iv_col = `SPRACHE` ).
        IF lv_base IS INITIAL.
          lv_base = lcl_file=>val( is_tab = is_root is_row = is_row iv_col = `SPRACHE` ).
        ENDIF.
        IF lv_base IS INITIAL.
          lv_base = `DE`.
        ENDIF.
        CASE ls_first-mode.
          WHEN 'T' OR 'U'.
            lv_val = lcl_file=>val( is_tab = lr_stab->* is_row = lr_srow->* iv_col = `KURZTEXT` ).
            IF ls_first-mode = 'T' AND lv_val IS NOT INITIAL.
              APPEND VALUE #( lang = lv_base text = lv_val ) TO lt_txt.
            ENDIF.
            LOOP AT lr_stab->cols INTO DATA(ls_col) WHERE name CP 'TX_*'.
              lv_val = lcl_file=>val( is_tab = lr_stab->* is_row = lr_srow->* iv_col = ls_col-name ).
              IF lv_val IS NOT INITIAL.
                APPEND VALUE #( lang = substring( val = ls_col-name off = 3 ) text = lv_val ) TO lt_txt.
              ENDIF.
            ENDLOOP.
          WHEN 'L'.
            lv_val = lcl_file=>val( is_tab = lr_stab->* is_row = lr_srow->* iv_col = `LANGTEXT` ).
            IF lv_val IS NOT INITIAL.
              SPLIT lv_val AT cl_abap_char_utilities=>newline INTO TABLE DATA(lt_lines).
              LOOP AT lt_lines INTO DATA(lv_line).
                DATA(lv_fmt) = `*`.
                IF lv_line IS INITIAL.
                  APPEND VALUE #( lang = lv_base fmt = lv_fmt ) TO lt_txt.
                ENDIF.
                WHILE lv_line IS NOT INITIAL.
                  IF strlen( lv_line ) > 132.
                    lv_rest = substring( val = lv_line off = 132 ).
                    lv_line = substring( val = lv_line len = 132 ).
                  ELSE.
                    CLEAR lv_rest.
                  ENDIF.
                  APPEND VALUE #( lang = lv_base text = lv_line fmt = lv_fmt ) TO lt_txt.
                  lv_line = lv_rest.
                  lv_fmt = `=`.
                ENDWHILE.
              ENDLOOP.
            ENDIF.
          WHEN OTHERS.
            APPEND VALUE #( lang = lv_base ) TO lt_txt.
        ENDCASE.

        LOOP AT lt_txt INTO DATA(ls_txt).
          " Ziel: Struktur, Einzelwert oder neue Tabellenzeile
          UNASSIGN <ls_line>.
          LOOP AT lt_group INTO ls_rule.
            IF ls_rule-field IS INITIAL AND ls_rule-mode <> 'S'.
              CONTINUE.
            ENDIF.
            lv_val = eval( EXPORTING is_rule = ls_rule is_root = is_root is_row = is_row is_stab = lr_stab->* is_srow = lr_srow->*
                                     iv_lang = ls_txt-lang iv_text = ls_txt-text iv_fmt = ls_txt-fmt
                           IMPORTING ev_skip = lv_skip ).
            IF lv_skip = abap_true.
              CONTINUE.
            ENDIF.
            " Zuordnung offen: nur ein Fehler, wenn wirklich ein Wert zu übertragen wäre
            IF ls_rule-err IS NOT INITIAL.
              IF ls_rule-opt = abap_true OR lv_val IS INITIAL.
                CONTINUE.
              ENDIF.
              RAISE EXCEPTION NEW lcx_mig( |Zuordnung offen, Wert "{ lv_val }" nicht übertragbar. { ls_rule-err }| ).
            ENDIF.
            IF lr_par IS NOT BOUND OR lr_par->ref IS NOT BOUND.
              CONTINUE.
            ENDIF.
            lr_par->used = abap_true.
            IF lr_par->kind = 'T'.
              IF <ls_line> IS NOT ASSIGNED.
                ASSIGN lr_par->ref->* TO <lt_data>.
                APPEND INITIAL LINE TO <lt_data> ASSIGNING <ls_line>.
              ENDIF.
              lcl_fill=>put( EXPORTING iv_path = ls_rule-field iv_value = lv_val CHANGING cs_data = <ls_line> ).
            ELSE.
              ASSIGN lr_par->ref->* TO <ls_data>.
              lcl_fill=>put( EXPORTING iv_path = ls_rule-field iv_value = lv_val CHANGING cs_data = <ls_data> ).
            ENDIF.
          ENDLOOP.
        ENDLOOP.
      ENDLOOP.
    ENDLOOP.
  ENDMETHOD.

  METHOD hints.
    DATA: lr_tab  TYPE REF TO ty_tab,
          lt_rows TYPE ty_rowrefs,
          lv_hit  TYPE abap_bool.
    LOOP AT io_job->mt_hints INTO DATA(ls_hint).
      CLEAR: lt_rows, lr_tab.
      IF ls_hint-src IS INITIAL.
        lr_tab = REF #( is_root ).
        APPEND REF #( is_row ) TO lt_rows.
      ELSE.
        children( EXPORTING iv_tab = ls_hint-src iv_pkey = iv_pkey IMPORTING er_tab = lr_tab et_rows = lt_rows ).
      ENDIF.
      IF lr_tab IS NOT BOUND.
        CONTINUE.
      ENDIF.
      lv_hit = abap_false.
      LOOP AT lt_rows INTO DATA(lr_row).
        LOOP AT lr_tab->cols INTO DATA(ls_col) WHERE name CP ls_hint-col.
          IF lcl_file=>val( is_tab = lr_tab->* is_row = lr_row->* iv_col = ls_col-name ) IS NOT INITIAL.
            lv_hit = abap_true.
          ENDIF.
        ENDLOOP.
      ENDLOOP.
      IF lv_hit = abap_true.
        APPEND VALUE #( type = 'W' text = ls_hint-text ) TO ct_msg.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD run_job.
    DATA: lt_fm    TYPE ty_fms,
          lo_fm    TYPE REF TO lcl_fm,
          lt_msg   TYPE ty_msgs,
          lt_one   TYPE ty_msgs,
          lv_err   TYPE abap_bool,
          lv_one   TYPE abap_bool,
          lv_stop  TYPE abap_bool,
          lv_calls TYPE i,
          lr_ctab  TYPE REF TO ty_tab,
          lt_crows TYPE ty_rowrefs,
          lv_text  TYPE string.

    " 1. Bausteine lesen, Zuordnung gegen die Schnittstellen prüfen
    LOOP AT io_job->mt_calls ASSIGNING FIELD-SYMBOL(<ls_call>).
      DATA(lv_idx) = sy-tabix.
      CLEAR lo_fm.
      TRY.
          lo_fm = NEW lcl_fm( <ls_call>-fm ).
        CATCH lcx_mig INTO DATA(lx_fm).
          add_log( iv_tab = io_job->mv_tab iv_key = '*' iv_status = 'E' iv_msg = lx_fm->text ).
          lv_stop = abap_true.
      ENDTRY.
      APPEND lo_fm TO lt_fm.
      IF lo_fm IS NOT BOUND.
        CONTINUE.
      ENDIF.
      IF mv_info = abap_true.
        LOOP AT lo_fm->interface_lines( ) INTO DATA(lv_info).
          add_log( iv_tab = io_job->mv_tab iv_key = '*' iv_status = 'I' iv_msg = lv_info ).
        ENDLOOP.
      ENDIF.
      LOOP AT io_job->mt_rules ASSIGNING FIELD-SYMBOL(<ls_rule>) WHERE cno = lv_idx.
        lo_fm->resolve( CHANGING cs_rule = <ls_rule> ).
        IF <ls_rule>-err IS NOT INITIAL.
          add_log( iv_tab = io_job->mv_tab iv_key = '*' iv_status = 'W'
               iv_msg = |Zuordnung offen{ COND string( WHEN <ls_rule>-opt = abap_true THEN ` (Regel entfällt)` ) }: { <ls_rule>-err }| ).
        ELSEIF <ls_rule>-col = '@TEST' OR <ls_rule>-col = '@LIVE'.
          <ls_call>-testable = abap_true.
        ENDIF.
      ENDLOOP.
    ENDLOOP.
    IF mv_info = abap_true OR lv_stop = abap_true.
      RETURN.
    ENDIF.

    READ TABLE mt_tabs ASSIGNING FIELD-SYMBOL(<ls_root>) WITH TABLE KEY name = io_job->mv_tab.
    IF sy-subrc <> 0 OR <ls_root>-rows IS INITIAL.
      add_log( iv_tab = io_job->mv_tab iv_key = '*' iv_status = 'I' iv_msg = |{ io_job->mv_title }: keine Zeilen in der Datei.| ).
      RETURN.
    ENDIF.
    index_children( io_job ).
    mv_exwarn = abap_false.

    " 2. Je Kopfsatz: vorhanden? füllen, aufrufen, sichern
    LOOP AT <ls_root>-rows ASSIGNING FIELD-SYMBOL(<ls_row>).
      DATA(lv_pkey) = pkey( io_job = io_job is_tab = <ls_root> is_row = <ls_row> ).
      IF io_job->mv_extab IS NOT INITIAL AND mv_skip = abap_true.
        IF exists( io_job = io_job is_tab = <ls_root> is_row = <ls_row> ) = abap_true.
          add_log( iv_tab = io_job->mv_tab iv_key = <ls_row>-key iv_status = 'V' iv_msg = 'In SAP bereits vorhanden, nicht verändert.' ).
          CONTINUE.
        ENDIF.
      ENDIF.

      CLEAR: lt_msg, lv_err, lv_calls.
      LOOP AT io_job->mt_calls ASSIGNING <ls_call>.
        lv_idx = sy-tabix.
        lo_fm = lt_fm[ lv_idx ].
        DATA(lv_exec) = xsdbool( mv_test = abap_false OR ( <ls_call>-test = 'P' AND <ls_call>-testable = abap_true ) ).
        CLEAR lt_crows.
        IF <ls_call>-each IS INITIAL.
          APPEND INITIAL LINE TO lt_crows.
        ELSE.
          children( EXPORTING iv_tab = <ls_call>-each iv_pkey = lv_pkey IMPORTING er_tab = lr_ctab et_rows = lt_crows ).
        ENDIF.
        LOOP AT lt_crows INTO DATA(lr_crow).
          TRY.
              IF <ls_call>-each IS INITIAL.
                build( io_job = io_job iv_call = lv_idx io_fm = lo_fm is_root = <ls_root> is_row = <ls_row> ).
              ELSE.
                build( io_job = io_job iv_call = lv_idx io_fm = lo_fm is_root = <ls_root> is_row = <ls_row>
                       iv_each = <ls_call>-each ir_ctab = lr_ctab ir_crow = lr_crow ).
              ENDIF.
            CATCH lcx_mig INTO DATA(lx_build).
              lv_err = abap_true.
              lv_text = lx_build->text.
              IF lr_crow IS BOUND.
                lv_text = |{ <ls_call>-each } { lr_crow->key }: { lv_text }|.
              ENDIF.
              APPEND VALUE #( type = 'E' text = lv_text ) TO lt_msg.
              EXIT.
          ENDTRY.
          IF lv_exec = abap_true.
            lo_fm->invoke( IMPORTING ev_error = lv_one et_msg = lt_one ).
            lv_calls = lv_calls + 1.
            APPEND LINES OF lt_one TO lt_msg.
            IF lv_one = abap_true.
              lv_err = abap_true.
              EXIT.
            ENDIF.
          ENDIF.
        ENDLOOP.
        IF lv_err = abap_true.
          EXIT.
        ENDIF.
      ENDLOOP.
      IF lv_err = abap_false.
        hints( EXPORTING io_job = io_job is_root = <ls_root> is_row = <ls_row> iv_pkey = lv_pkey CHANGING ct_msg = lt_msg ).
      ENDIF.

      " 3. Sichern oder zurücknehmen
      IF mv_test = abap_true OR lv_err = abap_true.
        CALL FUNCTION 'BAPI_TRANSACTION_ROLLBACK'.
      ELSE.
        CALL FUNCTION 'BAPI_TRANSACTION_COMMIT'
          EXPORTING
            wait = abap_true.
      ENDIF.

      " Nach dem Sichern nachsehen: manche Bausteine (Arbeitsplatz) melden Fehler nur im Anwendungsprotokoll
      IF mv_test = abap_false AND lv_err = abap_false AND io_job->mv_extab IS NOT INITIAL AND mv_exwarn = abap_false.
        " Bausteine, die selbst ohne Warten sichern, verbuchen im Hintergrund: einige Sekunden nachfragen
        DATA(lv_found) = abap_false.
        DO 15 TIMES.
          IF exists( io_job = io_job is_tab = <ls_root> is_row = <ls_row> ) = abap_true OR mv_exwarn = abap_true.
            lv_found = abap_true.
            EXIT.
          ENDIF.
          WAIT UP TO 1 SECONDS.
        ENDDO.
        IF lv_found = abap_false.
          lv_err = abap_true.
          APPEND VALUE #( type = 'E' text = |Der Baustein hat keinen Fehler gemeldet, der Datensatz steht aber nicht in { io_job->mv_extab }. Anwendungsprotokoll prüfen (SLG1).| ) TO lt_msg.
        ENDIF.
      ENDIF.

      " 4. Protokoll: eine Zeile je Fehler, sonst eine Zeile mit den Meldungen
      IF lv_err = abap_true.
        LOOP AT lt_msg INTO DATA(ls_msg) WHERE type CA 'EAX'.
          add_log( iv_tab = io_job->mv_tab iv_key = <ls_row>-key iv_status = 'E' iv_msg = ls_msg-text ).
        ENDLOOP.
      ELSE.
        CLEAR lv_text.
        LOOP AT lt_msg INTO ls_msg WHERE type = 'W'.
          lv_text = |{ lv_text } Hinweis: { ls_msg-text }|.
        ENDLOOP.
        LOOP AT lt_msg INTO ls_msg WHERE type <> 'W'.
          lv_text = |{ lv_text } { ls_msg-text }|.
        ENDLOOP.
        IF mv_test = abap_true AND lv_calls = 0.
          lv_text = |Daten und Zuordnung geprüft, Baustein im Testlauf nicht aufgerufen.{ lv_text }|.
        ENDIF.
        CONDENSE lv_text.
        add_log( iv_tab = io_job->mv_tab iv_key = <ls_row>-key
             iv_status = COND string( WHEN mv_test = abap_true THEN `T` ELSE `S` ) iv_msg = lv_text ).
      ENDIF.
    ENDLOOP.
  ENDMETHOD.

  METHOD result_lines.
    DATA(lv_tab) = cl_abap_char_utilities=>horizontal_tab.
    GET TIME STAMP FIELD DATA(lv_ts).
    APPEND |#QMMIGRESULT{ lv_tab }1{ lv_tab }{ lv_ts TIMESTAMP = ISO }{ lv_tab }{ sy-sysid }{ lv_tab }{ sy-mandt }{ lv_tab }{ COND string( WHEN iv_test = abap_true THEN `TEST` ELSE `LIVE` ) }| TO rt_lines.
    APPEND |TABLE{ lv_tab }KEY{ lv_tab }STATUS{ lv_tab }MESSAGE| TO rt_lines.
    LOOP AT it_log INTO DATA(ls_log).
      DATA(lv_msg) = CONV string( ls_log-message ).
      REPLACE ALL OCCURRENCES OF lv_tab IN lv_msg WITH ` `.
      APPEND |{ ls_log-tab }{ lv_tab }{ ls_log-key }{ lv_tab }{ ls_log-status }{ lv_tab }{ lv_msg }| TO rt_lines.
    ENDLOOP.
    APPEND `#END` TO rt_lines.
  ENDMETHOD.

  METHOD show.
    DATA lt_log TYPE ty_logs.
    lt_log = it_log.
    IF sy-batch = abap_true.
      LOOP AT lt_log INTO DATA(ls_log).
        WRITE: / ls_log-tab, ls_log-key(40), ls_log-stext, ls_log-message(150).
      ENDLOOP.
      RETURN.
    ENDIF.
    TRY.
        cl_salv_table=>factory(
          IMPORTING r_salv_table = DATA(lo_alv)
          CHANGING  t_table      = lt_log ).
        lo_alv->get_functions( )->set_all( abap_true ).
        DATA(lo_cols) = lo_alv->get_columns( ).
        lo_cols->set_optimize( abap_true ).
        lo_cols->get_column( 'TAB' )->set_long_text( 'Tabelle der Ladedatei' ).
        lo_cols->get_column( 'TAB' )->set_medium_text( 'Tabelle' ).
        lo_cols->get_column( 'TAB' )->set_short_text( 'Tabelle' ).
        lo_cols->get_column( 'KEY' )->set_long_text( 'Schlüssel des Datensatzes' ).
        lo_cols->get_column( 'KEY' )->set_medium_text( 'Schlüssel' ).
        lo_cols->get_column( 'KEY' )->set_short_text( 'Schlüssel' ).
        lo_cols->get_column( 'STATUS' )->set_visible( abap_false ).
        lo_cols->get_column( 'STEXT' )->set_long_text( 'Ergebnis' ).
        lo_cols->get_column( 'STEXT' )->set_medium_text( 'Ergebnis' ).
        lo_cols->get_column( 'STEXT' )->set_short_text( 'Ergebnis' ).
        lo_cols->get_column( 'MESSAGE' )->set_long_text( 'Meldung' ).
        lo_cols->get_column( 'MESSAGE' )->set_medium_text( 'Meldung' ).
        lo_cols->get_column( 'MESSAGE' )->set_short_text( 'Meldung' ).
        lo_alv->get_display_settings( )->set_list_header( CONV lvc_title( iv_title ) ).
        lo_alv->get_display_settings( )->set_striped_pattern( abap_true ).
        lo_alv->display( ).
      CATCH cx_salv_error INTO DATA(lx_alv).
        MESSAGE lx_alv->get_text( ) TYPE 'I'.
    ENDTRY.
  ENDMETHOD.

  METHOD finish.
    IF iv_batch = abap_true.
      EXPORT log = mt_log TO MEMORY ID gc_memory_id.
      RETURN.
    ENDIF.
    show( it_log = mt_log iv_title = COND string( WHEN mv_info = abap_true THEN `Schnittstellen der Bausteine`
                                                  WHEN mv_test = abap_true THEN `Testlauf: es wurde nichts angelegt`
                                                  ELSE `Echtlauf` ) ).
  ENDMETHOD.
ENDCLASS.
