# Verjaardagverzamelaar

Vrienden en familie vullen een verjaardag in. Jij krijgt een mail, keurt die goed en de verjaardag staat elk jaar in de agenda.

- `formulier/` is het formulier: React met shadcn/ui.
- `docs/` is het gebouwde formulier (GitHub Pages). Wijzig hier niets, het wordt steeds overschreven.
- `formulier/src/dashboard/` is het dashboard om goed te keuren, met dezelfde onderdelen van shadcn/ui.
- `apps-script/Code.gs` bewaart, mailt en vult de agenda (Google Apps Script).
- `apps-script/Dashboard.html` is het gebouwde dashboard. Wijzig hier niets, het wordt steeds overschreven.
- `test/` bootst Google na. Uitproberen: `node test/server.js`. Het dashboard staat dan op `/exec`.

Bouwen en testen, in de map `formulier/`: `npm ci`, `npx playwright install chromium`, `npm run build` en `npm test`.

Alle teksten staan in `formulier/src/teksten.ts`, in het Nederlands en Engels. Het formulier volgt de taal van het apparaat. Een link met `?lang=en` of `?lang=nl` opent het meteen in die taal.

Zet nooit verjaardagen in deze repository. Ze staan alleen in de privé Google Sheet.

## Installeren

Doe dit op een computer. Het duurt ongeveer tien minuten.

### 1. Controleer je agenda

Open calendar.google.com met je Gmail-account. Zie je daar je gewone afspraken? Dan klopt het. Is hij leeg, dan staan je afspraken bij Outlook of iCloud. Stop dan en laat het weten.

### 2. Zet het script klaar

1. Open script.google.com met hetzelfde account en klik op Nieuw project.
2. Noem het project Verjaardagverzamelaar.
3. Verwijder de code die er staat en plak alles uit `Code.gs`. Klik dan naast Bestanden op de plus, kies HTML en noem het bestand Dashboard. Vervang de inhoud door alles uit `Dashboard.html`.
4. Klik links naast Services op de plus. Kies Google Calendar API en klik op Toevoegen. De naam moet Calendar blijven.
5. Klik op Opslaan.
6. Kies bovenaan de functie installeren en klik op Uitvoeren.
7. Google vraagt om toestemming en meldt dat de app niet is geverifieerd. Dat klopt, het is je eigen script. Klik op Geavanceerd en ga door.

In het logboek onderaan staat de link naar je spreadsheet en een lijst van je agenda's. Er is ook een nieuwe agenda, Verjaardagen (test). Daar komt eerst alles in, zodat je echte agenda schoon blijft.

### 3. Zet het script online

Je maakt twee implementaties van hetzelfde script. De openbare ontvangt het formulier. De privé is je dashboard, dat alleen opent als jij bent ingelogd bij Google.

De openbare, voor het formulier:

1. Klik op Implementeren en dan op Nieuwe implementatie.
2. Kies bij het tandwiel Web-app. Beschrijving: Formulier.
3. Uitvoeren als: Ik.
4. Wie heeft toegang: Iedereen. Zo kunnen vrienden zonder Google-account ook insturen.
5. Klik op Implementeren en kopieer de link die eindigt op /exec. Die link komt in `formulier/public/config.js`. Daarna opnieuw bouwen.

De privé, om goed te keuren:

6. Klik weer op Implementeren en Nieuwe implementatie. Kies Web-app. Beschrijving: Goedkeuren.
7. Uitvoeren als: Ik.
8. Wie heeft toegang: Alleen ikzelf.
9. Klik op Implementeren en kopieer ook deze link.
10. Plak hem in je spreadsheet, tabblad Instellingen, achter Goedkeurlink. Zet hem niet in deze repository.

Zonder Goedkeurlink krijg je wel een mail, maar kun je niet goedkeuren.

### 4. Zet het formulier online

1. Zet deze map in een openbare GitHub-repository. Een privé-repository werkt met Pages alleen met een betaald account.
2. Kies in de repository Settings, Pages. Publiceer vanaf branch main, map /docs.
3. Vul bij Custom domain in: het adres dat je wilt gebruiken
4. Maak bij de beheerder van je domein dit DNS-record aan: type CNAME, naam het eerste deel van dat adres, waarde jouwnaam.github.io (je GitHub-gebruikersnaam).
5. Zet Enforce HTTPS aan zodra dat kan. Dat kan tot 24 uur duren.

### 5. Test en ga over naar je echte agenda

Stuur zelf een verjaardag in, open de mail en keur goed op je dashboard. Kijk of hij ook in Outlook en Apple Agenda verschijnt. Kies daarna in de spreadsheet, tabblad Instellingen, je echte agenda. Wat al in de testagenda staat, verhuist niet mee.

## Code wijzigen

Plak de nieuwe code in Code.gs of Dashboard.html, sla op en kies Implementeren, Implementaties beheren, potlood, Nieuwe versie. Doe dat voor Formulier en voor Goedkeuren. Maak geen nieuwe implementatie, want dan verandert de link.

## Het dashboard

Open je Goedkeurlink en bewaar hem als bladwijzer, of zet hem op je beginscherm. De link blijft altijd hetzelfde. De knop in de mail opent dezelfde pagina.

- Te beoordelen: alles wat op je goedkeuring wacht, uit alle inzendingen samen. Tik op een naam om die aan te passen of te weigeren.
- Binnenkort jarig: alle jaarlijkse verjaardagen uit je agenda's, ook die niet via het formulier kwamen. Een leeftijd staat er alleen bij als het formulier het geboortejaar kent.
- Na elke keuze kun je tien seconden op Ongedaan maken tikken.

## De link delen en spam

- Eenvoudige bots worden herkend en genegeerd.
- Er kunnen hooguit 40 inzendingen per uur en 80 per dag binnenkomen.
- Er komt nooit iets in je agenda zonder jouw goedkeuring.
- Het formulier vraagt zoekmachines om het niet te tonen. Zet geen robots.txt met een verbod neer, want dan lezen ze dat verzoek niet.

Komt er toch spam? Typ dan in de spreadsheet, tabblad Instellingen, een woord achter Linkcode. Vanaf dat moment werkt alleen de link met dat woord erachter: `https://jouwadres/#woord`. Hoofdletters maken niet uit. Maak het vak leeg om het weer uit te zetten. Zet het woord nooit in deze repository.

## Automatisch bijwerken

Op de eerste dag van de maand werkt GitHub de pakketten van het formulier en het dashboard bij (`.github/workflows/bijwerken.yml`). Slagen alle tests, dan gaat de nieuwe versie live. Mislukt er iets, dan blijft de oude staan. Nieuwe hoofdversies gaan niet vanzelf, die staan in het logboek van de run. Het dashboard wordt ook bijgewerkt, maar komt pas in Google als je `Dashboard.html` opnieuw plakt (zie Code wijzigen). Zo kan een wijziging op GitHub nooit vanzelf bij je gegevens. Zelf starten kan bij Actions, Pakketten bijwerken, Run workflow.

De favicon is de emoji 🎉 uit Noto Emoji van Google (SIL Open Font License), opgeslagen als plaatje.

De onderdelen in `formulier/src/components/ui/` zijn kopieën van shadcn/ui. Die horen bij dit project en veranderen niet vanzelf.

## Goed om te weten

- De titel is "Jan wordt 42" voor de komende drie jaar. Het script vult dat elk jaar aan. Verder vooruit staat er "Jan is jarig".
- 29 februari staat in gewone jaren op 28 februari.
- Het dashboard werkt alleen als je bent ingelogd met het Google-account van het script. Wacht een verjaardag langer dan 30 dagen, dan krijg je nog een mail.
- Je blijft ingelogd in de browser waarin je inlogt. Een mail-app met een eigen browser vraagt het misschien opnieuw. Kies in die app dan je vaste browser.
- Meldt Google dat je geen toegang hebt, dan is er een ander Google-account actief in die browser.
- Per uur komen maximaal 40 inzendingen binnen en per dag 80, met maximaal 15 verjaardagen per keer.
