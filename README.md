# Verjaardagverzamelaar

Vrienden en familie vullen een verjaardag in. Jij krijgt een mail, keurt die goed en de verjaardag staat elk jaar in de agenda.

- `docs/` is het formulier (GitHub Pages).
- `apps-script/Code.gs` bewaart, mailt en vult de agenda (Google Apps Script).
- `test/` bootst Google na. Testen: `node --test test/code.test.js`. Uitproberen: `node test/server.js`.

Zet nooit verjaardagen in deze repository. Ze staan alleen in de privé Google Sheet.

## Installeren

Doe dit op een computer. Het duurt ongeveer tien minuten.

### 1. Controleer je agenda

Open calendar.google.com met je Gmail-account. Zie je daar je gewone afspraken? Dan klopt het. Is hij leeg, dan staan je afspraken bij Outlook of iCloud. Stop dan en laat het weten.

### 2. Zet het script klaar

1. Open script.google.com met hetzelfde account en klik op Nieuw project.
2. Noem het project Verjaardagverzamelaar.
3. Verwijder de code die er staat en plak alles uit `Code.gs`.
4. Klik links naast Services op de plus. Kies Google Calendar API en klik op Toevoegen. De naam moet Calendar blijven.
5. Klik op Opslaan.
6. Kies bovenaan de functie installeren en klik op Uitvoeren.
7. Google vraagt om toestemming en meldt dat de app niet is geverifieerd. Dat klopt, het is je eigen script. Klik op Geavanceerd en ga door.

In het logboek onderaan staat de link naar je spreadsheet en een lijst van je agenda's. Er is ook een nieuwe agenda, Verjaardagen (test). Daar komt eerst alles in, zodat je echte agenda schoon blijft.

### 3. Zet het script online

1. Klik op Implementeren en dan op Nieuwe implementatie.
2. Kies bij het tandwiel Web-app.
3. Uitvoeren als: Ik.
4. Wie heeft toegang: Iedereen. Zo kunnen vrienden zonder Google-account ook insturen.
5. Klik op Implementeren en kopieer de link die eindigt op /exec.

Die link komt in `docs/config.js`.

### 4. Zet het formulier online

1. Zet deze map in een openbare GitHub-repository. Een privé-repository werkt met Pages alleen met een betaald account.
2. Kies in de repository Settings, Pages. Publiceer vanaf branch main, map /docs.
3. Vul bij Custom domain in: bdays.studiohazenberg.nl
4. Maak bij de beheerder van je domein dit DNS-record aan: type CNAME, naam bdays, waarde jouwnaam.github.io (je GitHub-gebruikersnaam).
5. Zet Enforce HTTPS aan zodra dat kan. Dat kan tot 24 uur duren.

### 5. Test en ga over naar je echte agenda

Stuur zelf een verjaardag in, open de mail en keur goed. Kijk of hij ook in Outlook en Apple Agenda verschijnt. Kies daarna in de spreadsheet, tabblad Instellingen, je echte agenda. Wat al in de testagenda staat, verhuist niet mee.

## Code wijzigen

Plak de nieuwe code en kies Implementeren, Implementaties beheren, potlood, Nieuwe versie. Maak geen nieuwe implementatie, want dan verandert de link.

## Goed om te weten

- De titel is "Jan wordt 42" voor de komende drie jaar. Het script vult dat elk jaar aan. Verder vooruit staat er "Jan is jarig".
- 29 februari staat in gewone jaren op 28 februari.
- Wie de link uit de goedkeurmail heeft, kan goedkeuren. Stuur die mail dus niet door.
- Per uur komen maximaal 40 inzendingen binnen, met maximaal 15 verjaardagen per keer.
