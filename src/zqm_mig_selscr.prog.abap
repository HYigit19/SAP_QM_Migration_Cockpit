*&---------------------------------------------------------------------*
*& Include          ZQM_MIG_SELSCR
*&---------------------------------------------------------------------*
*& SAP QM Migrationscockpit: Selektionsbild der Objektprogramme.
*& Die Programme laufen einzeln (SE38) oder aus ZQM_DATA_MIGRATION.
*&---------------------------------------------------------------------*

SELECTION-SCREEN BEGIN OF BLOCK b1 WITH FRAME TITLE t_b1.
SELECTION-SCREEN BEGIN OF LINE.
SELECTION-SCREEN COMMENT 1(20) c_file FOR FIELD p_file.
PARAMETERS p_file TYPE string LOWER CASE VISIBLE LENGTH 55.
SELECTION-SCREEN END OF LINE.
SELECTION-SCREEN BEGIN OF LINE.
PARAMETERS p_srv AS CHECKBOX.
SELECTION-SCREEN COMMENT 3(70) c_srv FOR FIELD p_srv.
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

" gesetzt beim Aufruf aus ZQM_DATA_MIGRATION: Protokoll geht an das Cockpit
PARAMETERS p_batch TYPE abap_bool NO-DISPLAY.

INITIALIZATION.
  t_b1 = 'Ladedatei aus dem SAP QM Migrationscockpit'.
  c_file = 'Ladedatei'.
  c_srv = 'Datei liegt auf dem Anwendungsserver (für Hintergrundjobs)'.
  t_b2 = 'Ablauf'.
  c_test = 'Testlauf: prüfen, nichts anlegen'.
  c_skip = 'Vorhandene Datensätze nicht verändern'.
  c_info = 'Nur Schnittstellen der Bausteine ausgeben (ohne Datei)'.

AT SELECTION-SCREEN ON VALUE-REQUEST FOR p_file.
  lcl_file=>f4( CHANGING cv_path = p_file ).
