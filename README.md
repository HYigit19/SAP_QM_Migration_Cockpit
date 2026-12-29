# SAP QM Migrationscockpit

Migration von SAP-QM-Stammdaten (Kataloge, Auswahlmengen, Prüfmethoden, Stammprüfmerkmale, Prüfpläne) aus Excel nach SAP S/4HANA. Das Repository hat zwei Teile:

| Ordner | Inhalt |
|---|---|
| [`web/`](web) | Webanwendung: Excel-Vorlagen, Import mit Prüfung, Ladedatei für SAP erzeugen, Ergebnisdatei aus SAP einlesen |
| [`abap/`](abap) | ABAP-Programme der Transaktion `ZQM_DATA_MIGRATION` (abapGit-Format in `abap/src`) und Testdaten in `abap/testdaten` |

Der Ablauf: In der Webanwendung Excel-Dateien hochladen und prüfen, dann „Ladedatei erzeugen“. In SAP liest die Transaktion `ZQM_DATA_MIGRATION` die Ladedatei, legt die Stammdaten über SAP-Funktionsbausteine an und schreibt eine Ergebnisdatei, die die Webanwendung wieder einliest. Eine direkte Verbindung zwischen Webanwendung und SAP gibt es nicht.

**Stand:** Am 29.12.2026 in einem S/4HANA-2023-System getestet: Alle fünf Objekte wurden mit den Massendaten aus `abap/testdaten/` im Echtlauf ohne Fehler angelegt, die Zeilenzahlen in den SAP-Tabellen stimmen mit der Ladedatei überein.

## Webanwendung (`web/`)

Reines HTML, CSS und JavaScript ohne Build-Schritt. Die Seite lädt ihre Skripte als Module, deshalb über einen Webserver öffnen, nicht per Doppelklick:

```
cd web
python3 -m http.server 8080
```

Dann `http://localhost:8080` aufrufen. Ohne angebundene Datenbank läuft die Seite im Vorschaumodus: Importe bleiben nur bis zum Schließen der Seite erhalten.

Werkzeuge in `web/werkzeuge` (Node.js, Aufruf im Ordner `web`):

- `node werkzeuge/abap-quellen-erzeugen.mjs` erzeugt `web/js/abap-sources.js` aus `abap/src`. Nach jeder Änderung am ABAP ausführen, damit die Webanwendung dieselben Quelltexte anzeigt.
- `node werkzeuge/massendaten-erzeugen.mjs` erzeugt die Test-Ladedatei `abap/testdaten/qm_massendaten.txt` mit den Modulen der Webanwendung.

## ABAP (`abap/`)

### Inhalt

Der Ordner `abap/src` ist im abapGit-Format aufgebaut; die Datei `.abapgit.xml` im Hauptverzeichnis verweist darauf.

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

### Ins System holen

1. abapGit im Entwicklungssystem starten (Transaktion `ZABAPGIT` oder das Eclipse-Plugin).
2. Neues Online-Repository mit der Adresse dieses Repositorys anlegen, Paket zum Beispiel `ZQM_MIG` (oder `$ZQM_MIG` zum Ausprobieren ohne Transport).
3. Pull ausführen und alle Objekte aktivieren.

Die Originalsprache ist Deutsch. Meldet abapGit, dass die Anmeldesprache nicht passt, in Deutsch anmelden.

Kommt die Transaktion nicht mit, in SE93 `ZQM_DATA_MIGRATION` als Reporttransaktion zum Programm `ZQM_DATA_MIGRATION` anlegen.

### Erster Lauf

1. `ZQM_DATA_MIGRATION` starten.
2. „Nur Schnittstellen der Bausteine ausgeben“ ankreuzen, eine Ergebnisdatei angeben, ausführen.
3. Die Ergebnisdatei zeigt Parameter und Felder der Bausteine in diesem System. Damit wird die Zuordnung in den Objektprogrammen nachgezogen.

Danach: Ladedatei aus dem Web-Cockpit wählen, zuerst Testlauf, dann Echtlauf.

### Zuordnung der Felder

Jedes Objektprogramm nennt in `go_job->rule( … )`, welche Spalte der Ladedatei in welchen Parameter und welches Feld des Bausteins geht. Die Namen werden zur Laufzeit gegen die Schnittstelle geprüft. Gibt es einen Namen nicht, meldet das Protokoll „Zuordnung offen“ mit den vorhandenen Feldern, und betroffene Datensätze werden nicht angelegt.

Die Zuordnungen aller fünf Objektprogramme sind im Test gegen die Schnittstellen eines S/4HANA-2023-Systems abgeglichen. In anderen Releases können Felder fehlen; der Lauf „Nur Schnittstellen der Bausteine ausgeben“ zeigt das.

### Hinweise

- Hintergrundjob: Ladedatei auf den Anwendungsserver legen und „Dateien liegen auf dem Anwendungsserver“ ankreuzen.
- Prüfpläne brauchen einen Nummernkreis mit externer Vergabe.
- Arbeitsplätze legt das Cockpit nicht an. Die Arbeitsplätze, auf die Vorgänge der Prüfpläne verweisen, müssen in SAP schon bestehen.
- Bei Planmerkmalen mit Stammprüfmerkmal übernimmt SAP den Kurztext des Stammprüfmerkmals in der Anmeldesprache des Laufs. Deshalb in der Sprache der Ladedatei anmelden.
- Codes der Katalogart 9 verlangen eine Fehlerklasse; die Ladedatei hat dafür noch keine Spalte.
- Noch nicht übertragen: Langtexte und Übersetzungen der Prüfpläne, Übersetzungen von Auswahlmengen.
- Berechtigung: Transaktionscode `ZQM_DATA_MIGRATION` (S_TCODE), für Serverdateien S_DATASET.
