*&---------------------------------------------------------------------*
*& Report           ZQM_MIG_PRUEFPLAENE
*&---------------------------------------------------------------------*
*& SAP QM Migrationscockpit: Prüfpläne (QP01)
*& Eingabe: Ladedatei aus dem Web-Cockpit, Tabellen PP_KOPF, PP_VORGAENGE, PP_MERKMALE, PP_MATERIAL
*& Baustein: BAPI_INSPECTIONPLAN_CREATE
*&
*& Stand der Zuordnung: Parameter, Plankopf, Vorgänge und Schlüsselfelder der Merkmale sind belegt; die übrigen Merkmalfelder sind Annahmen.
*& Im Testlauf nennt das Protokoll unter "Zuordnung offen" jeden Namen,
*& den es im System nicht gibt, mit der Liste der vorhandenen Felder.
*&---------------------------------------------------------------------*
REPORT zqm_mig_pruefplaene.

INCLUDE zqm_mig_common.
INCLUDE zqm_mig_selscr.

START-OF-SELECTION.
  DATA(go_run) = NEW lcl_run( iv_file = p_file iv_server = p_srv iv_test = p_test iv_skip = p_skip iv_info = p_info ).

  " Voraussetzung: Nummernkreis der Prüfpläne mit externer Vergabe, sonst vergibt SAP eigene Plangruppen.
  DATA(go_job) = go_run->job( iv_tab = 'PP_KOPF' iv_keys = 'PLANGRUPPE,ZAEHLER' iv_title = 'Prüfpläne' ).
  go_job->exist( t = 'PLKO' w = `PLNTY='Q';PLNNR=PLANGRUPPE;PLNAL=ZAEHLER` ).
  go_job->step( fm = 'BAPI_INSPECTIONPLAN_CREATE' test = 'P' ).
  go_job->rule( p = 'TESTRUN' f = 'BAPIFLAG' c = '@TEST' ).

  " 1. Plankopf
  go_job->rule( p = 'TASK' m = 'R' f = 'TASK_LIST_GROUP' c = 'PLANGRUPPE' ).
  go_job->rule( p = 'TASK' m = 'R' f = 'GROUP_COUNTER' c = 'ZAEHLER' ).
  go_job->rule( p = 'TASK' m = 'R' f = 'VALID_FROM' c = 'GUELTIGAB' ).
  go_job->rule( p = 'TASK' m = 'R' f = 'TASK_LIST_USAGE' c = 'VERWENDUNG' ).
  go_job->rule( p = 'TASK' m = 'R' f = 'PLANT' c = 'WERK' ).
  go_job->rule( p = 'TASK' m = 'R' f = 'TASK_LIST_STATUS' c = 'STATUS' ).
  go_job->rule( p = 'TASK' m = 'R' f = 'DESCRIPTION' c = 'KURZTEXT' ).
  go_job->rule( p = 'TASK' m = 'R' f = 'RESP_PLANNER_GROUP' c = 'PLANERGRUPPE' ).
  go_job->rule( p = 'TASK' m = 'R' f = 'LOT_SIZE_FROM' c = 'LOSVON' ).
  go_job->rule( p = 'TASK' m = 'R' f = 'LOT_SIZE_TO' c = 'LOSBIS' ).
  go_job->rule( p = 'TASK' m = 'R' f = 'TASK_MEASURE_UNIT' c = 'MENGENEINHEIT' ).
  go_job->rule( p = 'TASK' m = 'R' f = 'IDENT_KEY' c = 'PRUEFPUNKTE' ).
  go_job->rule( p = 'TASK' m = 'R' f = 'DYN_MODIF_LEVEL' c = 'DYNEBENE' ).
  go_job->rule( p = 'TASK' m = 'R' f = 'MODIF_RULE/DYN_MODIF_RULE' c = 'DYNREGEL' ).

  " 2. Vorgänge
  go_job->rule( p = 'OPERATION' m = 'R' s = 'PP_VORGAENGE' f = 'TASK_LIST_GROUP' c = 'PLANGRUPPE' ).
  go_job->rule( p = 'OPERATION' m = 'R' s = 'PP_VORGAENGE' f = 'GROUP_COUNTER' c = 'ZAEHLER' ).
  go_job->rule( p = 'OPERATION' m = 'R' s = 'PP_VORGAENGE' f = 'VALID_FROM' c = '^GUELTIGAB' ).
  go_job->rule( p = 'OPERATION' m = 'R' s = 'PP_VORGAENGE' f = 'ACTIVITY' c = 'VORGANG' ).
  go_job->rule( p = 'OPERATION' m = 'R' s = 'PP_VORGAENGE' f = 'DESCRIPTION' c = 'KURZTEXT' ).
  go_job->rule( p = 'OPERATION' m = 'R' s = 'PP_VORGAENGE' f = 'WORK_CNTR' c = 'ARBEITSPLATZ' ).
  go_job->rule( p = 'OPERATION' m = 'R' s = 'PP_VORGAENGE' f = 'PLANT' c = 'WERK' ).
  go_job->rule( p = 'OPERATION' m = 'R' s = 'PP_VORGAENGE' f = 'CONTROL_KEY' c = 'STEUERSCHLUESSEL' ).
  go_job->rule( p = 'OPERATION' m = 'R' s = 'PP_VORGAENGE' f = 'BASE_QUANTITY' c = 'BASISMENGE' x = '1' ).
  go_job->rule( p = 'OPERATION' m = 'R' s = 'PP_VORGAENGE' f = 'OPERATION_MEASURE_UNIT' c = 'MENGENEINHEIT' ).
  go_job->rule( p = 'OPERATION' m = 'R' s = 'PP_VORGAENGE' f = 'DENOMINATOR' x = '1' ).
  go_job->rule( p = 'OPERATION' m = 'R' s = 'PP_VORGAENGE' f = 'NOMINATOR' x = '1' ).
  go_job->rule( p = 'OPERATION' m = 'R' s = 'PP_VORGAENGE' f = 'RECORDING_VIEW' c = 'ERFASSUNGSSICHT' ).

  " 3. Prüfmerkmale. Das Stichprobenverfahren ist in der Ladedatei schon vom Vorgang übernommen.
  " Mit Stammprüfmerkmal (Übernahme C) kommen die Steuerkennzeichen aus dem Stammprüfmerkmal; SAP lehnt eigene dann ab.
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'TASK_LIST_GROUP' c = 'PLANGRUPPE' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'GROUP_COUNTER' c = 'ZAEHLER' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'VALID_FROM' c = '^GUELTIGAB' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'ACTIVITY' c = 'VORGANG' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'INSPCHAR' c = 'MERKMALNR' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'MSTR_CHAR' c = 'MIC' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'PMSTR_CHAR' c = 'MIC_WERK' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'VMSTR_CHAR/VERSION' c = 'MIC_VERSION' o = abap_true ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'CHA_MASTER_IMPORT_MODUS' x = 'C' w = 'MIC' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'CHAR_DESCR' c = 'KURZTEXT' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'QUANTITATIVE_IND' c = 'ART' v = 'QN=X;*=' w = 'MIC=' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'MEAS_VALUE_CONFIRM_IND' x = 'X' w = 'MIC=&ART=QN' o = abap_true ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'ATTRIBUTE_REQUIRED_IND' x = 'X' w = 'MIC=&AUSWAHLMENGE' o = abap_true ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'SAMPLING_PROCEDURE_IND' x = 'X' w = 'MIC=&STICHPROBENVERFAHREN' o = abap_true ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'SMPL_PROCEDURE' c = 'STICHPROBENVERFAHREN' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'SMPL_UNIT' c = 'PROBEMENGENEINHEIT' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'SMPL_QUANT' c = 'BASISPROBEMENGE' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'MEAS_UNIT' c = 'MASSEINHEIT' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'UP_TOL_LMT_IND' x = 'X' w = 'MIC=&OBERGRENZE' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'LW_TOL_LMT_IND' x = 'X' w = 'MIC=&UNTERGRENZE' ).
  " ab hier Annahmen
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'UP_TOL_LMT/UPPER_LIMIT' c = 'OBERGRENZE' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'LW_TOL_LMT/LOWER_LIMIT' c = 'UNTERGRENZE' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'TARGET_VAL/TARGET_VALUE' c = 'SOLLWERT' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'TARGET_VAL_CHECK_IND' x = 'X' w = 'MIC=&SOLLWERT' o = abap_true ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'DEC_PLACES/ACCURACY/DECIMALS' c = 'NACHKOMMASTELLEN' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'CONFIRMATION_CATEGORY/OBLIGATORY_IND/REQUIRED_IND' c = 'PFLICHT' w = 'MIC=' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'RESULT_RECORDING_TYPE/RECORDING_TYPE' c = 'ERFASSUNG' v = 'S=;E=+;K=*;N=-' w = 'MIC=' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'INSPMETHOD/INSP_METHOD/METHOD' c = 'METHODE' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'PMETHOD/PINSPMETHOD/PINSP_METHOD' c = 'METHODE_WERK' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'CAT_TYPE1' c = 'KATALOGART' o = abap_true ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'SEL_SET1' c = 'AUSWAHLMENGE' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'PSEL_SET1' c = 'AUSWAHLMENGE_WERK' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'DYN_MODIF_RULE/MODIF_RULE' c = 'DYNREGEL' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'INFO_FIELD1/INFOFIELD1/INFO1' c = 'INFOFELD1' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'INFO_FIELD2/INFOFIELD2/INFO2' c = 'INFOFELD2' ).
  go_job->rule( p = 'INSPCHARACTERISTIC' m = 'R' s = 'PP_MERKMALE' f = 'INFO_FIELD3/INFOFIELD3/INFO3' c = 'INFOFELD3' ).

  " 4. Materialzuordnung
  go_job->rule( p = 'MATERIALTASKALLOCATION' m = 'R' s = 'PP_MATERIAL' f = 'TASK_LIST_GROUP' c = 'PLANGRUPPE' ).
  go_job->rule( p = 'MATERIALTASKALLOCATION' m = 'R' s = 'PP_MATERIAL' f = 'GROUP_COUNTER' c = 'ZAEHLER' ).
  go_job->rule( p = 'MATERIALTASKALLOCATION' m = 'R' s = 'PP_MATERIAL' f = 'MATERIAL_LONG/MATERIAL' c = 'MATERIAL' ).
  go_job->rule( p = 'MATERIALTASKALLOCATION' m = 'R' s = 'PP_MATERIAL' f = 'PLANT' c = 'WERK' ).
  go_job->rule( p = 'MATERIALTASKALLOCATION' m = 'R' s = 'PP_MATERIAL' f = 'VALID_FROM' c = '^GUELTIGAB' ).
  go_job->rule( p = 'MATERIALTASKALLOCATION' m = 'R' s = 'PP_MATERIAL' f = 'VENDOR/SUPPLIER' c = 'LIEFERANT' ).
  go_job->rule( p = 'MATERIALTASKALLOCATION' m = 'R' s = 'PP_MATERIAL' f = 'CUSTOMER/CUST' c = 'KUNDE' ).

  " Noch nicht übertragen: Langtexte und Übersetzungen der Pläne
  go_job->hint( c = 'LANGTEXT' text = 'Langtext des Plankopfs überträgt dieses Programm noch nicht.' ).
  go_job->hint( c = 'TX_*' text = 'Übersetzungen des Plankopfs überträgt dieses Programm noch nicht.' ).
  go_job->hint( s = 'PP_VORGAENGE' c = 'LANGTEXT' text = 'Langtexte der Vorgänge überträgt dieses Programm noch nicht.' ).
  go_job->hint( s = 'PP_VORGAENGE' c = 'TX_*' text = 'Übersetzungen der Vorgänge überträgt dieses Programm noch nicht.' ).
  go_job->hint( s = 'PP_MERKMALE' c = 'LANGTEXT' text = 'Langtexte der Prüfmerkmale überträgt dieses Programm noch nicht.' ).
  go_job->hint( s = 'PP_MERKMALE' c = 'TX_*' text = 'Übersetzungen der Prüfmerkmale überträgt dieses Programm noch nicht.' ).

  go_run->execute( ).
  go_run->finish( p_batch ).
