# SAP QM Migrationscockpit – ABAP

ABAP-Teil des SAP QM Migrationscockpits für SAP S/4HANA: Die Transaktion `ZQM_DATA_MIGRATION` liest die Ladedatei aus dem Web-Cockpit, legt die QM-Stammdaten über SAP-Funktionsbausteine an und schreibt eine Ergebnisdatei, die das Web-Cockpit wieder einliest.

**Stand:** Am 29.12.2026 in einem S/4HANA-2023-System getestet: Alle fünf Objekte wurden mit den Massendaten aus `testdaten/` im Echtlauf ohne Fehler angelegt, die Zeilenzahlen in den SAP-Tabellen stimmen mit der Ladedatei überein.

## Inhalt

Das Repository ist im abapGit-Format aufgebaut (Ordner `src`).

| Objekt | Art | Zweck | Baustein |
|---|---|---|---|
| `ZQM_DATA_MIGRATION` | Transaktion und Programm | Startet die Objektprogramme in Ladereihenfolge, schreibt die Ergebnisdatei | |
| `ZQM_MIG_COMMON` | Include | Gemeinsamer Kern: Ladedatei lesen, Baustein dynamisch aufrufen, Protokoll | |
| `ZQM_MIG_SELSCR` | Include | Selektionsbild der Objektprogramme | |
| `ZQM_MIG_KATALOGE` | Programm | Codegruppen und Codes | `BAPI_QPGR_SAVEREPLICA` |
| `ZQM_MIG_AUSWAHLMENGEN` | Programm | Auswahlmengen und ihre Codes | `QPAM_SELECTED_SET_CREATE`, `QPAM_SELSET_CODE_CREATE` |
| `ZQM_MIG_METHODEN` | Programm | Prüfmethoden | `BAPI_QMTB_SAVEREPLICA` |
| `ZQM_MIG_MERKMALE` | Programm | Stammprüfmerkmale | `BAPI_QPMK_SAVEREPLICA` |
| `ZQM_MIG_PRUEFPLAENE` | Programm | Prüfpläne | `BAPI_INSPECTIONPLAN_CREATE` |

## Ins System holen

1. abapGit im Entwicklungssystem starten (Transaktion `ZABAPGIT` oder das Eclipse-Plugin).
2. Neues Online-Repository mit der Adresse dieses Repositorys anlegen, Paket zum Beispiel `ZQM_MIG` (oder `$ZQM_MIG` zum Ausprobieren ohne Transport).
3. Pull ausführen und alle Objekte aktivieren.

Die Originalsprache ist Deutsch. Meldet abapGit, dass die Anmeldesprache nicht passt, in Deutsch anmelden.

Kommt die Transaktion nicht mit, in SE93 `ZQM_DATA_MIGRATION` als Reporttransaktion zum Programm `ZQM_DATA_MIGRATION` anlegen.

## Erster Lauf

1. `ZQM_DATA_MIGRATION` starten.
2. „Nur Schnittstellen der Bausteine ausgeben“ ankreuzen, eine Ergebnisdatei angeben, ausführen.
3. Die Ergebnisdatei zeigt Parameter und Felder der Bausteine in diesem System. Damit wird die Zuordnung in den Objektprogrammen nachgezogen.

Danach: Ladedatei aus dem Web-Cockpit wählen, zuerst Testlauf, dann Echtlauf.

## Zuordnung der Felder

Jedes Objektprogramm nennt in `go_job->rule( … )`, welche Spalte der Ladedatei in welchen Parameter und welches Feld des Bausteins geht. Die Namen werden zur Laufzeit gegen die Schnittstelle geprüft. Gibt es einen Namen nicht, meldet das Protokoll „Zuordnung offen“ mit den vorhandenen Feldern, und betroffene Datensätze werden nicht angelegt.

Die Zuordnungen aller fünf Objektprogramme sind im Test gegen die Schnittstellen eines S/4HANA-2023-Systems abgeglichen. In anderen Releases können Felder fehlen; der Lauf „Nur Schnittstellen der Bausteine ausgeben“ zeigt das.

## Hinweise

- Hintergrundjob: Ladedatei auf den Anwendungsserver legen und „Dateien liegen auf dem Anwendungsserver“ ankreuzen.
- Prüfpläne brauchen einen Nummernkreis mit externer Vergabe.
- Arbeitsplätze legt das Cockpit nicht an. Die Arbeitsplätze, auf die Vorgänge der Prüfpläne verweisen, müssen in SAP schon bestehen.
- Bei Planmerkmalen mit Stammprüfmerkmal übernimmt SAP den Kurztext des Stammprüfmerkmals in der Anmeldesprache des Laufs. Deshalb in der Sprache der Ladedatei anmelden.
- Codes der Katalogart 9 verlangen eine Fehlerklasse; die Ladedatei hat dafür noch keine Spalte.
- Noch nicht übertragen: Langtexte und Übersetzungen der Prüfpläne, Übersetzungen von Auswahlmengen.
- Berechtigung: Transaktionscode `ZQM_DATA_MIGRATION` (S_TCODE), für Serverdateien S_DATASET.
