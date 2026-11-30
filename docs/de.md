# FamilyWall

Der Familienkalender und die Listen (Einkauf, Aufgaben) von [FamilyWall](https://www.familywall.com), dem Familienorganizer, in Gladys Assistant: Termine des Tages zählen, vor einem Termin gewarnt werden, „Milch“ per Szene auf die Einkaufsliste setzen.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store der externen Integrationen.
2. Suchen Sie **FamilyWall** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Reiter **Konfiguration** der Integration:

- **E-Mail** und **Passwort**: die Ihres FamilyWall-Kontos (Gladys speichert das Passwort als Geheimnis).
- **Aktualisierungsintervall**: Sekunden zwischen zwei Abrufen von FamilyWall (standardmäßig 5 Minuten).
- **Kalenderhorizont**: Anzahl der Tage für die „anstehenden Termine“ (standardmäßig 7, höchstens 30).
- **Erinnerung**: Minuten vor einem Termin mit Uhrzeit, zu denen der Auslöser „Termin steht bevor“ auslöst (standardmäßig 15).
- **Sprache der Gerätetexte**: Sprache der Gerätenamen und der veröffentlichten Texte.

Speichern Sie und klicken Sie auf **Verbindung testen**: Die Meldung nennt die gefundene Familie, die Anzahl der Listen und der anstehenden Termine. Der Verbindungsstatus bleibt oben im Bildschirm sichtbar.

FamilyWall hat keine offizielle API: Die Integration nutzt die der Website, wie die Web-App. Ändert FamilyWall sie, kann die Integration bis zu ihrer Aktualisierung ausfallen. Gehört Ihr Konto mehreren Familien an, wird die erste gelesen.

## Geräte

Fügen Sie im Reiter **Erkennung** die gewünschten Geräte hinzu:

- **Kalender** _(Familienname)_: Anzahl der heutigen Termine, Anzahl der anstehenden Termine und der nächste Termin als Text („Di. 1 14:30 · Zahnarzt“).
- **FamilyWall** _(Listenname)_, eines pro Liste: offene Einträge, Einträge gesamt und was noch zu tun ist („Milch, Eier (12)“).

Eine in FamilyWall angelegte Liste erscheint bei der nächsten Aktualisierung in der Erkennung (oder mit **Verbindung testen**).

## Szenen und Dashboards

**Szenenauslöser**

- **Eintrag zu einer FamilyWall-Liste hinzugefügt**: Jemand hat einen Eintrag hinzugefügt, per App, Website oder Sprachassistent. Filter: die Liste. Variablen: der Eintrag, der Listenname, die Anzahl der offenen Einträge.
- **Eintrag einer FamilyWall-Liste abgehakt**: Ein Eintrag wurde gekauft oder erledigt. Gleicher Filter, gleiche Variablen.
- **FamilyWall-Termin steht bevor**: Ein Termin beginnt in _Erinnerung_ Minuten (ganztägige Termine lösen um Mitternacht aus). Filter: mit Uhrzeit oder ganztägig. Variablen: der Termin, der Ort, die Startzeit, die verbleibenden Minuten.

Änderungen werden bei jeder Aktualisierung erkannt: Ein Auslöser kann bis zu einem Aktualisierungsintervall nach der Änderung kommen. Änderungen, die Gladys selbst vornimmt (Aktionen unten), lösen nichts aus, um Schleifen zu vermeiden.

**Szenenaktionen**

- **Eintrag zu einer FamilyWall-Liste hinzufügen**: die Liste und der Eintrag („Milch“). Ergebnisse: die Eintrags-ID und die Anzahl der offenen Einträge.
- **Eintrag einer FamilyWall-Liste abhaken**: die Liste und der Eintrag, ohne Groß-/Kleinschreibung und Akzente. Ergebnisse: abgehakt oder nicht, der Eintrag, die Anzahl der offenen Einträge.
- **FamilyWall aktualisieren**: liest FamilyWall sofort. Ergebnisse: Termine heute, anstehende Termine, nächster Termin — praktisch für eine Morgenansage.

**Dashboard-Widget**

**FamilyWall-Übersicht**: Termine heute und demnächst, die nächsten Termine, eine Liste (die Einkaufsliste oder die in den Widget-Einstellungen gewählte) mit einem Knopf **Hinzufügen** zum Eintippen eines Eintrags, und ein Knopf **Aktualisieren**.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Forum der Gladys-Community](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-familywall/issues).
