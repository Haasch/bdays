/**
 * Verjaardagverzamelaar, serverkant (Google Apps Script).
 *
 * Let op: elke functie zonder _ aan het eind is via google.script.run aan te
 * roepen door iedereen die de web-app kan openen. Houd die lijst dus kort en
 * controleer daar altijd de gebruiker met vanMij_.
 *
 * Er zijn twee implementaties van dit script: een openbare voor het formulier
 * (Iedereen) en een privé voor het goedkeuren (Alleen ikzelf). Google vraagt bij
 * de tweede om in te loggen. vanMij_ controleert het nog eens, want de code is
 * ook via de openbare link bereikbaar.
 */

var TZ = 'Europe/Amsterdam';
var MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli',
  'augustus', 'september', 'oktober', 'november', 'december'];
var MAX_PER_INZENDING = 15;
var MAX_INZENDINGEN_PER_UUR = 40;
var MAX_INZENDINGEN_PER_DAG = 80; // elke inzending is één mail, Gmail staat er 100 per dag toe
var HERINNER_DAGEN = 30; // wacht een verjaardag zo lang, dan krijg je er nog een mail over
var JAREN_VOORUIT = 3; // zoveel komende verjaardagen krijgen een leeftijd in de titel
var KOLOMMEN = ['Id', 'Inzending', 'Ontvangen', 'Naam', 'Dag', 'Maand', 'Jaar',
  'Status', 'Gemaild', 'Token' /* niet meer in gebruik */, 'Agenda', 'Event', 'Leeftijd t/m'];
var STATUS = { NIEUW: 'Nieuw', TOEGEVOEGD: 'Toegevoegd', SAMENGEVOEGD: 'Samengevoegd',
  OVERGESLAGEN: 'Overgeslagen', WEG: 'Niet meer in agenda' };

// ---------------------------------------------------------------- Installeren

/** Eén keer uitvoeren vanuit de editor. Nog een keer uitvoeren kan geen kwaad. */
function installeren() {
  if (!vanMij_()) return;
  var ik = Session.getEffectiveUser().getEmail();

  var props = PropertiesService.getScriptProperties();
  var boek;
  if (props.getProperty('SHEET_ID')) {
    boek = SpreadsheetApp.openById(props.getProperty('SHEET_ID'));
  } else {
    boek = SpreadsheetApp.create('Verjaardagverzamelaar');
    var blad = boek.getSheets()[0].setName('Inzendingen');
    blad.getRange(1, 1, 1, KOLOMMEN.length).setValues([KOLOMMEN]).setFontWeight('bold');
    blad.setFrozenRows(1);
    props.setProperty('SHEET_ID', boek.getId());
  }

  var inst = boek.getSheetByName('Instellingen');
  if (!inst) {
    var test = Calendar.Calendars.insert({ summary: 'Verjaardagen (test)', timeZone: TZ });
    inst = boek.insertSheet('Instellingen');
    inst.getRange(1, 1, 4, 2).setValues([
      ['Instelling', 'Waarde'],
      ['Agenda', 'Verjaardagen (test) [' + test.id + ']'],
      ['Meldingen naar', ik],
      ['Linkcode', ''] // leeg is uit, zie README
    ]);
    inst.getRange(1, 1, 1, 2).setFontWeight('bold');
    inst.setColumnWidth(1, 160);
    inst.setColumnWidth(2, 520);
  }
  if (!inst.getRange(1, 1, inst.getLastRow(), 1).getValues().some(function (r) { return r[0] === 'Goedkeurlink'; })) {
    inst.getRange(inst.getLastRow() + 1, 1, 1, 2).setValues([['Goedkeurlink', '']]);
  }
  // Keuzelijst met alle agenda's waarin je mag schrijven.
  var keuzes = agendas_().filter(function (a) { return a.schrijfbaar; })
    .map(function (a) { return a.naam + ' [' + a.id + ']'; });
  inst.getRange(2, 2).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(keuzes, true).build());

  var heeftTrigger = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'dagelijks';
  });
  if (!heeftTrigger) ScriptApp.newTrigger('dagelijks').timeBased().everyDays(1).atHour(6).create();

  Logger.log('Klaar. Je spreadsheet: ' + boek.getUrl());
  Logger.log('Gevonden agenda\'s:\n' + keuzes.join('\n'));
}

// ------------------------------------------------------------------- Web-app

/** Ontvangt een inzending van het formulier. */
function doPost(e) {
  try {
    var ruw = e && e.postData && e.postData.contents;
    if (!ruw || ruw.length > 20000) throw fout_('Ongeldige inzending.');
    var data;
    try { data = JSON.parse(ruw); } catch (x) { throw fout_('Ongeldige inzending.'); }
    if (!data || typeof data !== 'object') throw fout_('Ongeldige inzending.');
    // Staat er een linkcode in de sheet, dan komt er zonder die code niets binnen.
    var code = kaal_(instelling_('Linkcode'));
    if (code && kaal_(data.code) !== code) throw fout_('Deze link werkt niet meer. Vraag mij om de nieuwe link.');
    // Verborgen veld en invultijd: bots krijgen een nette ok, maar er gebeurt niets.
    if (data.website || !(Number(data.duur) >= 2000)) return json_({ ok: true });
    ontvang_(controleer_(data));
    return json_({ ok: true });
  } catch (err) {
    if (!err.voorGebruiker) console.error(err);
    return json_({ ok: false, fout: err.voorGebruiker ? err.message
      : 'Er ging iets mis. Probeer het later nog eens.' });
  }
}

/** Toont het dashboard. Openen verandert niets, alleen de knoppen doen iets. */
function doGet() {
  if (!vanMij_()) return melding_('Deze pagina werkt alleen als je bent ingelogd met het juiste Google-account.');
  return pagina_(DASHBOARD_HTML);
}

/** Alles voor het dashboard: wat op goedkeuring wacht en alle verjaardagen in je agenda's. */
function overzicht() {
  eis_();
  var rijen = rijen_(), best = bestaande_();
  var nieuw = rijen.filter(function (r) { return r.Status === STATUS.NIEUW; });
  return {
    mislukt: best.mislukt.map(function (a) { return a.naam; }),
    agenda: inAgenda_(rijen, best),
    nieuw: nieuw.map(function (r) {
      return {
        id: r.Id, naam: r.Naam, dag: r.Dag, maand: r.Maand, jaar: r.Jaar,
        dubbelen: zoekDubbelen_(r, best.items),
        ookIngestuurd: nieuw.filter(function (a) {
          return a.Id !== r.Id && a.Dag === r.Dag && a.Maand === r.Maand && vergelijkNamen_(a.Naam, r.Naam);
        }).map(function (a) { return a.Naam; })
      };
    })
  };
}

/**
 * Verwerkt een keuze op het dashboard.
 * actie: 'toevoegen', 'samenvoegen' of 'overslaan'
 */
function beslis(id, actie, opties) {
  eis_();
  opties = opties || {};
  return metSlot_(function () {
    var rij = rij_(id), nu = rij.Status === STATUS.NIEUW, tekst = false;
    if (nu) {
      if (actie !== 'overslaan' && opties.naam !== undefined) rij.Naam = naam_(opties.naam, 'de naam');
      if (actie === 'toevoegen') voegToe_(rij);
      else if (actie === 'samenvoegen') tekst = voegSamen_(rij, String(opties.agenda), String(opties.event));
      else if (actie === 'overslaan') rij.Status = STATUS.OVERGESLAGEN;
      else throw new Error('Onbekende keuze.');
      bewaar_(rij);
      // De verjaardag staat nu in de agenda. Lukt de leeftijd niet, dan probeert
      // de dagelijkse taak het opnieuw.
      try { zetLeeftijden_(rij); bewaar_(rij); } catch (err) { console.error(err); }
    }
    return { id: rij.Id, naam: rij.Naam, status: rij.Status, nu: nu, tekst: tekst };
  });
}

/** Draait een keuze terug. tekst: of samenvoegen de omschrijving heeft aangevuld. */
function ongedaan(id, tekst) {
  eis_();
  return metSlot_(function () {
    var rij = rij_(id);
    if (rij.Status === STATUS.NIEUW) return;
    try {
      if (rij.Status === STATUS.TOEGEVOEGD) Calendar.Events.remove(rij.Agenda, rij.Event);
      if (rij.Status === STATUS.SAMENGEVOEGD) haalLos_(rij, tekst === true);
    } catch (err) {
      if (!isWeg_(err)) throw err;
    }
    // Google geeft het id van een verwijderd event niet opnieuw uit.
    if (rij.Status === STATUS.TOEGEVOEGD) rij.Id = eventId_();
    rij.Status = STATUS.NIEUW;
    rij.Agenda = rij.Event = rij['Leeftijd t/m'] = '';
    bewaar_(rij);
  });
}

/** Dagelijkse taak: gemiste mails alsnog sturen, herinneren en nieuwe leeftijden zetten. */
function dagelijks() {
  var cache = CacheService.getScriptCache();
  if (cache.get('dagelijks')) return;
  cache.put('dagelijks', '1', 6 * 3600);
  metSlot_(function () {
    var rijen = rijen_();
    var ongemeld = {};
    rijen.forEach(function (r) {
      if (r.Status !== STATUS.NIEUW) return;
      var lang = r.Gemaild && Date.now() - new Date(r.Gemaild).getTime() > HERINNER_DAGEN * 864e5;
      if (!r.Gemaild || lang) (ongemeld[r.Inzending] = ongemeld[r.Inzending] || []).push(r);
    });
    Object.keys(ongemeld).forEach(function (k) { probeerMail_(ongemeld[k]); });
    rijen.forEach(function (r) {
      try { zetLeeftijden_(r); bewaar_(r); } catch (err) { console.error(r.Id + ': ' + err); }
    });
  });
}

// ----------------------------------------------------------------- Inzending

function controleer_(data) {
  if (!/^[0-9a-f-]{36}$/.test(String(data.id))) throw fout_('Ongeldige inzending.');
  var lijst = data.verjaardagen;
  if (!Array.isArray(lijst) || !lijst.length) throw fout_('Vul minstens één verjaardag in.');
  if (lijst.length > MAX_PER_INZENDING) {
    throw fout_('Je kunt maximaal ' + MAX_PER_INZENDING + ' verjaardagen tegelijk versturen.');
  }
  return {
    id: String(data.id),
    verjaardagen: lijst.map(function (v) {
      v = v || {};
      var naam = naam_(v.naam, 'de naam');
      var dag = Number(v.dag), maand = Number(v.maand);
      var jaar = v.jaar === '' || v.jaar == null ? '' : Number(v.jaar);
      if (!bestaat_(jaar === '' ? 2000 : jaar, maand, dag)) throw fout_('De datum van ' + naam + ' bestaat niet.');
      if (jaar !== '' && (jaar < 1900 || iso_(jaar, maand, dag) > vandaag_())) {
        throw fout_('Het geboortejaar van ' + naam + ' klopt niet.');
      }
      return { naam: naam, dag: dag, maand: maand, jaar: jaar };
    })
  };
}

function naam_(waarde, wat) {
  var n = String(waarde == null ? '' : waarde).normalize('NFC')
    // Een spatie na elke punt: "evil.nl" wordt dan in je mail of agenda geen link.
    .replace(/\.(?=\p{L}{2})/gu, '. ').replace(/\s+/g, ' ').trim();
  if (!n) throw fout_('Vul ' + wat + ' in.');
  // Begint altijd met een letter: zo kan een naam nooit een formule in de Sheet worden.
  if (n.length > 60 || !/^['’]?\p{L}[\p{L}\p{M} .,'’()&-]*$/u.test(n)) {
    throw fout_('Gebruik voor ' + wat + ' alleen letters, maximaal 60.');
  }
  return n.replace(/^['’](?=\p{L})/u, '’');
}

function ontvang_(inz) {
  metSlot_(function () {
    // Zelfde inzending nog een keer, bijvoorbeeld na een haperende verbinding.
    var bestaande = rijen_();
    if (bestaande.some(function (r) { return r.Inzending === inz.id; })) return;

    var uurGeleden = Date.now() - 3600 * 1000, dagGeleden = Date.now() - 24 * 3600 * 1000, recent = {}, vandaag = {};
    bestaande.forEach(function (r) {
      var toen = new Date(r.Ontvangen).getTime();
      if (toen > uurGeleden) recent[r.Inzending] = 1;
      if (toen > dagGeleden) vandaag[r.Inzending] = 1;
    });
    if (Object.keys(recent).length >= MAX_INZENDINGEN_PER_UUR) {
      throw fout_('Het is even druk. Probeer het over een uur nog eens.');
    }
    if (Object.keys(vandaag).length >= MAX_INZENDINGEN_PER_DAG) {
      throw fout_('Het is vandaag erg druk. Probeer het morgen nog eens.');
    }

    var nu = new Date().toISOString();
    var waarden = inz.verjaardagen.map(function (v) {
      return [eventId_(), inz.id, nu, v.naam, v.dag, v.maand, v.jaar,
        STATUS.NIEUW, '', '', '', '', ''];
    });
    var blad = blad_();
    blad.getRange(blad.getLastRow() + 1, 1, waarden.length, KOLOMMEN.length).setValues(waarden);
    SpreadsheetApp.flush();
    probeerMail_(rijen_().filter(function (r) { return r.Inzending === inz.id; }));
  });
}

/** De link van de privé-implementatie. Alleen een echte Apps Script-link telt. */
function goedkeurlink_() {
  var link = String(instelling_('Goedkeurlink') || '').trim();
  return /^https:\/\/script\.google\.com\/(a\/)?macros\/([\w.-]+\/)?s\/[\w-]+\/exec$/.test(link) ? link : '';
}

/** Mislukt de mail, dan blijft Gemaild leeg en probeert de dagelijkse taak het opnieuw. */
function probeerMail_(rijen) {
  try {
    var kop = rijen.length === 1 ? 'Er is een nieuwe verjaardag ingevuld:'
      : 'Er zijn ' + rijen.length + ' nieuwe verjaardagen ingevuld:';
    var link = goedkeurlink_();
    var uitleg = 'Goedkeuren kan nog niet. Vul in je spreadsheet, tabblad Instellingen, de Goedkeurlink in. ' +
      'Je krijgt dan de volgende ochtend een mail met de link.';
    var regels = rijen.map(function (r) { return r.Naam + ', ' + datumTekst_(r); });
    var onderwerp = rijen.length === 1 ? 'Nieuwe verjaardag: ' + rijen[0].Naam
      : rijen.length + ' nieuwe verjaardagen';
    MailApp.sendEmail({
      to: instelling_('Meldingen naar'),
      subject: onderwerp,
      name: 'Verjaardagverzamelaar',
      body: kop + '\n\n' + regels.join('\n') + '\n\n' + (link ? 'Bekijken en goedkeuren:\n' + link : uitleg),
      htmlBody: '<div style="font:16px/1.5 Inter,-apple-system,Helvetica,Arial,sans-serif;color:#1d1d21">' +
        '<p>' + kop + '</p><p>' +
        regels.map(function (r) { return '<b>' + esc_(r) + '</b>'; }).join('<br>') + '</p>' +
        (link ? '<p><a href="' + esc_(link) + '" style="display:inline-block;background:#bba6ff;color:#0e0e11;font-weight:500;' +
        'padding:12px 20px;border-radius:8px;text-decoration:none">Bekijken en goedkeuren</a></p>'
          : '<p>' + esc_(uitleg) + '</p>') + '</div>'
    });
    // Zonder link blijft Gemaild leeg, dan probeert de dagelijkse taak het opnieuw.
    if (link) rijen.forEach(function (r) { r.Gemaild = new Date().toISOString(); bewaar_(r); });
  } catch (err) { console.error(err); }
}

// -------------------------------------------------------------------- Agenda

function agendas_() {
  var uit = [], pagina;
  do {
    var antw = Calendar.CalendarList.list({ showHidden: true, maxResults: 250, pageToken: pagina });
    (antw.items || []).forEach(function (a) {
      if (/#holiday@|#weeknum@/.test(a.id) || a.accessRole === 'freeBusyReader') return;
      uit.push({ id: a.id, naam: a.summaryOverride || a.summary,
        schrijfbaar: a.accessRole === 'owner' || a.accessRole === 'writer' });
    });
    pagina = antw.nextPageToken;
  } while (pagina);
  return uit;
}

function doelAgenda_() {
  var m = String(instelling_('Agenda')).match(/\[([^\[\]]+)\]\s*$/);
  if (!m) throw new Error('Kies een agenda in het tabblad Instellingen.');
  return m[1];
}

function voegToe_(rij) {
  var agenda = doelAgenda_();
  var start = volgende_(rij.Maand, rij.Dag);
  var event = {
    id: rij.Id, // vast id: twee keer klikken kan nooit twee events geven
    summary: rij.Naam + ' is jarig',
    description: omschrijving_(rij),
    start: { date: start },
    end: { date: dagErna_(start) },
    // 29 februari: de laatste dag van februari, dus de 28e in gewone jaren.
    recurrence: [rij.Maand === 2 && rij.Dag === 29
      ? 'RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1' : 'RRULE:FREQ=YEARLY'],
    transparency: 'transparent'
  };
  try {
    Calendar.Events.insert(event, agenda);
  } catch (err) {
    if (!/already exists|duplicate|409/i.test(String(err))) throw err;
  }
  rij.Agenda = agenda;
  rij.Event = rij.Id;
  rij.Status = STATUS.TOEGEVOEGD;
}

/** Vult een bestaand event aan. Titel, datum en eigen tekst blijven staan. Geeft terug of er tekst bij kwam. */
function voegSamen_(rij, agenda, eventId) {
  var kandidaat = bestaande_().items.filter(function (b) { return b.agenda === agenda && b.event === eventId; })[0];
  if (!kandidaat || !kandidaat.aanpasbaar || !zelfdeDag_(kandidaat, rij)) {
    throw new Error('Met dit event kun je niet samenvoegen.');
  }
  var event = Calendar.Events.get(agenda, eventId);
  var oud = event.description || '', extra = omschrijving_(rij);
  var aangevuld = oud.indexOf(extra) < 0;
  if (aangevuld) Calendar.Events.patch({ description: (oud ? oud + '\n\n' : '') + extra }, agenda, eventId);
  rij.Agenda = agenda;
  rij.Event = eventId;
  rij.Status = STATUS.SAMENGEVOEGD;
  return aangevuld;
}

/** Haalt weg wat voegSamen_ en zetLeeftijden_ aan een bestaand event hebben toegevoegd. */
function haalLos_(rij, tekst) {
  var event = Calendar.Events.get(rij.Agenda, rij.Event);
  var nu = event.description || '', extra = omschrijving_(rij);
  if (tekst && nu.slice(-extra.length) === extra) {
    Calendar.Events.patch({ description: nu.slice(0, -extra.length).replace(/\n\n$/, '') }, rij.Agenda, rij.Event);
  }
  komende_(rij, Number(vandaag_().slice(0, 4)) + JAREN_VOORUIT - 1).forEach(function (k) {
    if (k.summary === leeftijdTitel_(rij, k)) Calendar.Events.patch({ summary: event.summary }, rij.Agenda, k.id);
  });
}

function omschrijving_(rij) {
  return (rij.Jaar ? 'Geboren op ' : 'Jarig op ') + datumTekst_(rij);
}

/**
 * Zet de leeftijd in de titel van de komende verjaardagen, per jaar apart.
 * Zo klopt volgend jaar ook als je nu vooruit bladert.
 */
function zetLeeftijden_(rij) {
  if (!rij.Jaar || (rij.Status !== STATUS.TOEGEVOEGD && rij.Status !== STATUS.SAMENGEVOEGD)) return;
  var ditJaar = Number(vandaag_().slice(0, 4)), tot = ditJaar + JAREN_VOORUIT - 1;
  if (Number(rij['Leeftijd t/m']) >= tot) return;
  var reeks;
  try {
    reeks = Calendar.Events.get(rij.Agenda, rij.Event);
  } catch (err) {
    if (!isWeg_(err)) throw err;
  }
  if (!reeks || reeks.status === 'cancelled') { rij.Status = STATUS.WEG; return; }
  komende_(rij, tot).forEach(function (k) {
    // Een titel die je zelf hebt aangepast, blijft staan.
    if (k.status === 'cancelled' || k.summary !== reeks.summary) return;
    var jaar = Number(startDag_(k).slice(0, 4));
    if (jaar > tot || jaar <= rij.Jaar) return;
    Calendar.Events.patch({ summary: leeftijdTitel_(rij, k) }, rij.Agenda, k.id);
  });
  rij['Leeftijd t/m'] = tot;
}

/** De verjaardagen vanaf vandaag tot en met een jaar. */
function komende_(rij, tot) {
  return Calendar.Events.instances(rij.Agenda, rij.Event, {
    timeMin: vandaag_() + 'T00:00:00Z', timeMax: (tot + 1) + '-01-01T00:00:00Z', maxResults: 10
  }).items || [];
}
function leeftijdTitel_(rij, k) { return rij.Naam + ' wordt ' + (Number(startDag_(k).slice(0, 4)) - rij.Jaar); }
function isWeg_(err) { return /not found|deleted|404|410/i.test(String(err)); }

// ------------------------------------------------------------------- Dubbelen

/** Alles in je agenda's dat op een verjaardag lijkt, ook die uit Google Contacten. */
function bestaande_() {
  var items = [], mislukt = [], nu = new Date();
  agendas_().forEach(function (a) {
    try {
      var pagina;
      do {
        var antw = Calendar.Events.list(a.id, {
          timeMin: nu.toISOString(), timeMax: new Date(nu.getTime() + 367 * 864e5).toISOString(),
          singleEvents: false, maxResults: 2500, pageToken: pagina
        });
        (antw.items || []).forEach(function (ev) {
          if (ev.status === 'cancelled' || ev.recurringEventId || !ev.start) return;
          var jaarlijks = (ev.recurrence || []).some(function (r) {
            return /FREQ=YEARLY/.test(r) || /FREQ=MONTHLY.*INTERVAL=12\b/.test(r);
          });
          var woord = /verjaardag|jarig|birthday|b-?day|\bwordt \d+|🎂|🎈/iu.test(ev.summary || '');
          var soort = ev.eventType === 'birthday' || /#contacts@/.test(a.id);
          if (!jaarlijks && !woord && !soort) return;
          var d = startDag_(ev).split('-').map(Number);
          items.push({ agenda: a.id, agendaNaam: a.naam, event: ev.id, titel: ev.summary || '(geen titel)',
            maand: d[1], dag: d[2], feest: woord || soort, jaarlijks: jaarlijks || soort, heleDag: !!ev.start.date,
            aanpasbaar: a.schrijfbaar && jaarlijks && !soort && (!ev.eventType || ev.eventType === 'default') });
        });
        pagina = antw.nextPageToken;
      } while (pagina);
    } catch (err) {
      console.error(a.naam + ': ' + err);
      mislukt.push(a);
    }
  });
  return { items: items, mislukt: mislukt };
}

/**
 * Alle verjaardagen in je agenda's, elk één keer. Van wat via het formulier kwam zijn
 * naam en jaar bekend. De rest komt uit de titel, zoals "Verjaardag Jan".
 */
function inAgenda_(rijen, best) {
  var uit = [], gebruikt = {};
  var sleutel = function (agenda, event) { return agenda + ' ' + event; };
  best.items.forEach(function (b) { gebruikt[sleutel(b.agenda, b.event)] = false; });
  rijen.forEach(function (r) {
    if (r.Status !== STATUS.TOEGEVOEGD && r.Status !== STATUS.SAMENGEVOEGD) return;
    var s = sleutel(r.Agenda, r.Event);
    // Niet gevonden: je hebt hem zelf verwijderd, of die agenda was even niet te lezen.
    if (!(s in gebruikt) && !best.mislukt.some(function (a) { return a.id === r.Agenda; })) return;
    if (gebruikt[s]) return;
    gebruikt[s] = true;
    uit.push({ naam: r.Naam, dag: r.Dag, maand: r.Maand, jaar: r.Jaar, event: r.Event });
  });
  best.items.forEach(function (b) {
    if (!b.feest || !b.jaarlijks || gebruikt[sleutel(b.agenda, b.event)]) return;
    var naam = naamUitTitel_(b.titel);
    if (uit.some(function (u) { return u.dag === b.dag && u.maand === b.maand && vergelijkNamen_(u.naam, naam); })) return;
    uit.push({ naam: naam, dag: b.dag, maand: b.maand, jaar: '', event: b.event });
  });
  return uit;
}

function naamUitTitel_(titel) {
  var n = titel.replace(/\p{Extended_Pictographic}|\uFE0F/gu, ' ')
    .replace(/\b(de )?verjaardag( van)?\b|\bis jarig\b|\bjarig\b|\bwordt \d+( jaar)?\b|\b(happy )?birthday\b|\bb-?day\b/gi, ' ')
    .replace(/\s+/g, ' ').replace(/^[\s:,.!()-]+|[\s:,.!(-]+$/g, '').replace(/['’]s$/, '');
  return n || titel;
}

function zoekDubbelen_(rij, bestaande) {
  var rang = { dubbel: 0, datum: 1, dag: 2 };
  return bestaande.map(function (b) {
    var naam = vergelijkNamen_(rij.Naam, b.titel), soort = null;
    if (zelfdeDag_(b, rij)) {
      if (naam) soort = 'dubbel';
      else if (b.feest || b.heleDag) soort = 'dag';
    } else if (naam === 'zeker' || (naam === 'deels' && bijnaZelfdeDag_(b, rij))) {
      soort = 'datum';
    }
    return soort && { soort: soort, titel: b.titel, datum: b.dag + ' ' + MAANDEN[b.maand - 1],
      agendaNaam: b.agendaNaam, agenda: b.agenda, event: b.event,
      samenvoegen: b.aanpasbaar && zelfdeDag_(b, rij) };
  }).filter(Boolean).sort(function (a, b) { return rang[a.soort] - rang[b.soort]; });
}

function zelfdeDag_(b, rij) { return b.maand === rij.Maand && b.dag === rij.Dag; }

/** Eén dag verschil (ook 28 en 29 februari) of dag en maand omgedraaid. */
function bijnaZelfdeDag_(b, rij) {
  if (b.dag === rij.Maand && b.maand === rij.Dag) return true;
  var v = Math.abs(Date.UTC(2000, b.maand - 1, b.dag) - Date.UTC(2000, rij.Maand - 1, rij.Dag)) / 864e5;
  return v <= 1 || v >= 365;
}

function woorden_(tekst) {
  var weg = ' verjaardag verjaardagen jarig is wordt jaar birthday bday day happy van de der den het ten ter een the of s t ';
  return String(tekst).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .split(/[^\p{L}]+/u).filter(function (w) { return w && weg.indexOf(' ' + w + ' ') < 0; });
}

/** 'zeker': zelfde volledige naam. 'deels': de ene naam zit in de andere (Jan en Jan de Vries). */
function vergelijkNamen_(a, b) {
  var x = woorden_(a), y = woorden_(b);
  if (!x.length || !y.length) return null;
  var kort = x.length <= y.length ? x : y, lang = (kort === x ? y : x).slice();
  var raak = kort.every(function (w) {
    for (var i = 0; i < lang.length; i++) {
      if (lijktOp_(w, lang[i])) { lang.splice(i, 1); return true; }
    }
    return false;
  });
  if (!raak) return null;
  return !lang.length || kort.length > 1 ? 'zeker' : 'deels';
}

function lijktOp_(a, b) {
  if (a === b || a + 's' === b || b + 's' === a) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  // Eén typefout verschil: gelijk begin plus gelijk einde dekt alles op één letter na.
  var i = 0, j = 0, lang = Math.max(a.length, b.length);
  while (i < a.length && a[i] === b[i]) i++;
  while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return i + j >= lang - 1;
}

// ------------------------------------------------------------------ Dashboard

// Tussen de backticks: geen backslash, geen backtick en geen ${.
var DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="nl"><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400..700&display=swap">
<style>
:root{color-scheme:light;--pagina:#f5f5f5;--kaart:#fff;--kop:#0e0e11;--tekst:#1d1d21;--stil:#5c5c65;--lijn:#0e0e1133;--ring:#6d47e0;--fout:#c42870}
@media (prefers-color-scheme:dark){:root{color-scheme:dark;--pagina:#0e0e11;--kaart:#1d1d21;--kop:#fff;--tekst:#f5f5f5;--stil:#b0b0b8;--lijn:#ffffff47;--ring:#bba6ff;--fout:#ffa3cf}}
*{box-sizing:border-box;margin:0}
body{background:var(--pagina);color:var(--tekst);font:16px/1.4 Inter,system-ui,-apple-system,sans-serif;-webkit-text-size-adjust:100%}
.pagina{max-width:1200px;margin:0 auto;padding:20px 16px 96px}
h1,h2,b{color:var(--kop)}
h1{font-size:32px;line-height:1.15;font-weight:600;letter-spacing:-.02em;margin:16px 0}
h2{font-size:20px;line-height:1.25;font-weight:600;letter-spacing:-.01em;outline:0}
b{font-weight:500;overflow-wrap:anywhere}
.stil{color:var(--stil)}
.top{display:flex;align-items:center;gap:10px;font-weight:500;color:var(--kop)}
.logo{display:grid;place-items:center;width:36px;height:36px;border-radius:9px;background:#bba6ff;color:#2c1175}
svg{width:20px;height:20px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.kaart{background:var(--kaart);border:1px solid var(--lijn);border-radius:20px;padding:20px}
.getallen{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px}
.getallen .kaart{padding:16px}
.getallen b{display:block;font-size:24px;line-height:1.25;font-weight:600;letter-spacing:-.01em;margin-top:4px;font-variant-numeric:tabular-nums}
.vakken{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-items:start}
ul{list-style:none;padding:0}
.nieuw{margin-top:16px}
.nieuw li{display:flex;flex-wrap:wrap;align-items:center;gap:12px;border-top:1px solid var(--lijn);padding:16px 0}
.nieuw li:last-child{padding-bottom:0}
.nieuw li>.knop{width:100%}
.agenda{margin-top:8px}
.agenda li{position:relative;display:flex;align-items:center;gap:12px;padding:8px 0}
.wie{flex:1;min-width:0}
.wie b,.wie span{display:block}
.over{white-space:nowrap}
.lang{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.rondje{display:grid;place-items:center;flex:none;width:44px;height:44px;border-radius:50%;font-weight:500}
.k0{background:#bba6ff;color:#2c1175}.k1{background:#ffd54a;color:#4a3600}.k2{background:#8ee2b3;color:#083f24}
button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;touch-action:manipulation}
.open{display:flex;align-items:center;gap:12px;flex:1;min-width:0;padding:0;text-align:left;border-radius:8px}
.open svg{color:var(--stil)}
.open:hover b{text-decoration:underline;text-underline-offset:3px}
.knop{min-height:48px;padding:10px 20px;border-radius:8px;font-weight:500;color:var(--kop)}
.hoofd{background:#bba6ff;color:#0e0e11}.hoofd:hover{background:#ad94ff}
.rand{border:1px solid var(--lijn)}.rand:hover,.kaal:hover{background:var(--pagina)}
button:disabled{opacity:.6;pointer-events:none}
:focus-visible{outline:3px solid var(--ring);outline-offset:2px}
.meer{width:100%;margin-top:8px}
.leeg{text-align:center;padding:48px 20px}
.leeg .vink{display:grid;place-items:center;width:64px;height:64px;border-radius:50%;margin:0 auto 12px;background:#8ee2b3;color:#083f24}
.leeg .vink svg{width:28px;height:28px}
.leeg p{margin-top:8px}
.let{display:flex;gap:12px;background:var(--pagina);border-radius:12px;padding:14px 16px;color:var(--tekst)}
.let>div{flex:1;min-width:0;overflow-wrap:anywhere}
.let .knop{padding:0;min-height:44px;color:var(--ring);text-decoration:underline;text-underline-offset:3px}
.boven{background:var(--kaart);border:1px solid var(--lijn);margin-bottom:16px}
dialog{width:100%;max-width:none;max-height:92vh;max-height:92dvh;margin:auto 0 0;padding:24px 20px calc(20px + env(safe-area-inset-bottom));overflow:auto;border:1px solid var(--lijn);border-width:1px 0 0;border-radius:20px 20px 0 0;background:var(--kaart);color:var(--tekst)}
dialog::backdrop{background:#0e0e1199}
dialog[open]{animation:op .2s ease-out}
@keyframes op{from{transform:translateY(24px);opacity:0}}
.kop{display:flex;gap:12px;align-items:flex-start;margin-bottom:20px}
.kop div{flex:1;min-width:0}
.kop h2{font-size:24px;overflow-wrap:anywhere}
.sluit{display:grid;place-items:center;width:44px;height:44px;margin:-8px -8px 0 0;border-radius:8px;color:var(--stil)}
dl{display:grid;grid-template-columns:auto 1fr;gap:12px 24px}
dt{color:var(--stil)}dd{text-align:right;font-weight:500;color:var(--kop)}
label{display:block;margin:20px 0 6px;font-weight:500;color:var(--kop)}
input{width:100%;height:48px;padding:0 15px;font:inherit;color:inherit;background:var(--kaart);border:1px solid var(--lijn);border-radius:8px}
input:focus{outline:2px solid var(--ring);outline-offset:-2px}
dialog .let{margin-top:12px}
dialog label+input{margin-bottom:8px}
.knoppen{display:grid;gap:12px;margin-top:20px}
.fout{color:var(--fout);margin-top:12px}
.fout:empty{display:none}
#melding{position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;align-items:center;gap:8px;width:max-content;max-width:calc(100% - 32px);min-height:52px;padding:4px 16px;border-radius:10px;background:var(--kop);color:var(--pagina)}
#melding:empty{display:none}
#melding span{overflow-wrap:anywhere;min-width:0}
#melding button{min-height:44px;padding:0 4px 0 12px;font-weight:600;white-space:nowrap;text-decoration:underline;text-underline-offset:3px}
#melding :focus-visible{outline-color:currentColor}
.laden .kaart{min-height:84px;animation:puls 1.4s ease-in-out infinite}
.laden .vakken .kaart{min-height:260px}
@keyframes puls{50%{opacity:.5}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
@media (min-width:600px){
.getallen{grid-template-columns:repeat(4,1fr)}
.lang{position:static;width:auto;height:auto;clip-path:none}.kort{display:none}
.nieuw li>.knop{width:auto}
dialog{width:440px;margin:auto;padding:24px;border-width:1px;border-radius:20px}
}
@media (min-width:900px){
.pagina{padding:32px 32px 96px}
h1{font-size:44px;margin:20px 0 24px}
.getallen{gap:20px;margin-bottom:20px}
.getallen .kaart{padding:20px 24px}
.getallen b{font-size:28px}
.vakken{grid-template-columns:minmax(0,11fr) minmax(0,7fr);gap:20px}
.vakken .kaart{padding:28px}
}
</style></head><body>
<div class="pagina">
<header class="top"><span class="logo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1M2 21h20M7 8v3M12 8v3M17 8v3M7 4h.01M12 4h.01M17 4h.01"/></svg></span>Verjaardagen</header>
<main><h1>Overzicht</h1><div id="app"></div></main>
</div>
<dialog id="detail" aria-labelledby="wie"></dialog>
<div id="melding" role="status"></div>
<script>
var MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
var ICOON = { vink: 'M20 6 9 17l-5-5', info: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M12 16v-4M12 8h.01', pijl: 'm9 18 6-6-6-6', kruis: 'M18 6 6 18M6 6l12 12' };
var KOP = { dubbel: 'Staat waarschijnlijk al in je agenda', datum: 'Zelfde naam, andere datum', dag: 'Ook op deze dag in je agenda' };
var GEDAAN = { 'Toegevoegd': ' staat in je agenda.', 'Samengevoegd': ' is samengevoegd.', 'Overgeslagen': ' is geweigerd.' };
var app = document.getElementById('app'), dialoog = document.getElementById('detail'), melding = document.getElementById('melding');
var D, alles = false, klok;

/** Maakt een element. Tekst gaat altijd als tekst naar binnen, nooit als HTML. */
function el(soort, klas) {
  var n = document.createElement(soort);
  if (klas) n.className = klas;
  for (var i = 2; i < arguments.length; i++) if (arguments[i] != null) n.append(arguments[i]);
  return n;
}
function icoon(naam) {
  var ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', ICOON[naam]); s.append(p);
  return s;
}
function knop(tekst, klas, doe) {
  var b = el('button', klas, tekst);
  b.type = 'button'; b.onclick = doe;
  return b;
}
function roep(functie, argumenten, goed, mis) {
  var r = google.script.run.withSuccessHandler(goed).withFailureHandler(function (e) {
    mis('Dat lukte niet. ' + ((e && e.message) || 'Controleer je internet en probeer het opnieuw.'));
  });
  r[functie].apply(r, argumenten);
}

/** De eerstvolgende verjaardag. 29 februari valt in gewone jaren op de 28e. */
function keer(p) {
  var nu = new Date(), vandaag = new Date(nu.getFullYear(), nu.getMonth(), nu.getDate());
  for (var j = nu.getFullYear(); ; j++) {
    var d = new Date(j, p.maand - 1, p.dag);
    if (d.getMonth() !== p.maand - 1) d = new Date(j, p.maand, 0);
    if (d >= vandaag) return { jaar: j, dagen: Math.round((d - vandaag) / 864e5) };
  }
}
function over(n) { return n === 0 ? 'vandaag' : n === 1 ? 'morgen' : 'over ' + n + ' dagen'; }
function groot(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
function datum(p) { return p.dag + ' ' + MAANDEN[p.maand - 1] + (p.jaar ? ' ' + p.jaar : ''); }
function leeftijd(p) { return p.jaar ? keer(p).jaar - p.jaar : 0; }
function regel(p, kort) {
  return (kort ? p.dag + ' ' + MAANDEN[p.maand - 1] : datum(p)) + (leeftijd(p) ? ', wordt ' + leeftijd(p) : '');
}
function rondje(p, nummer) {
  var n = el('span', 'rondje k' + nummer % 3, (p.naam.match(/[A-Za-zÀ-ž]/) || ['?'])[0].toUpperCase());
  n.setAttribute('aria-hidden', 'true');
  return n;
}
function twijfel(p) {
  return p.ookIngestuurd.length || p.dubbelen.some(function (d) { return d.soort !== 'dag'; });
}

function laad(daarna) {
  roep('overzicht', [], function (d) { D = d; teken(); if (daarna) daarna(); }, function (tekst) {
    if (D) { teken(); return meld(tekst); }
    app.className = '';
    app.replaceChildren(el('div', 'kaart leeg', el('p', '', tekst), el('p', '', knop('Opnieuw proberen', 'knop hoofd', function () { wacht(); laad(); }))));
  });
}
function wacht() {
  var getallen = el('div', 'getallen');
  for (var i = 0; i < 4; i++) getallen.append(el('div', 'kaart'));
  app.className = 'laden';
  app.replaceChildren(getallen, el('div', 'vakken', el('div', 'kaart'), el('div', 'kaart')));
  app.setAttribute('aria-busy', 'true');
}

function teken() {
  app.className = ''; app.removeAttribute('aria-busy');
  D.agenda.sort(function (a, b) { return keer(a).dagen - keer(b).dagen || a.naam.localeCompare(b.naam); });
  var eerst = D.agenda[0] && keer(D.agenda[0]).dagen;
  var getallen = el('div', 'getallen');
  [['Te beoordelen', D.nieuw.length],
    ['Eerste verjaardag', eerst === undefined ? 'Geen' : eerst < 2 ? groot(over(eerst)) : eerst + ' dagen'],
    ['Komende 30 dagen', D.agenda.filter(function (p) { return keer(p).dagen <= 30; }).length],
    ['In je agenda', D.agenda.length]
  ].forEach(function (g) { getallen.append(el('div', 'kaart', el('span', 'stil', g[0]), el('b', '', String(g[1])))); });

  var links = el('section', 'kaart');
  if (D.nieuw.length) {
    var lijst = el('ul', 'nieuw');
    D.nieuw.forEach(function (p, nummer) {
      var open = el('button', 'open', rondje(p, nummer), el('span', 'wie', el('b', '', p.naam), el('span', 'stil', regel(p))), icoon('pijl'));
      open.type = 'button'; open.onclick = function () { toon(p); };
      var actie = twijfel(p) ? knop('Mogelijk dubbel', 'knop rand', function () { toon(p); })
        : knop('Toevoegen', 'knop hoofd', function () { kies(p, 'toevoegen', {}, [actie, open], meld); });
      actie.setAttribute('aria-label', actie.textContent + ', ' + p.naam);
      lijst.append(el('li', '', open, actie));
    });
    links.append(el('h2', '', 'Te beoordelen'), lijst);
  } else {
    links.classList.add('leeg');
    links.append(el('span', 'vink', icoon('vink')), el('h2', '', 'Je bent helemaal bij'), el('p', 'stil', 'Nieuwe verjaardagen verschijnen hier.'));
  }
  links.querySelector('h2').tabIndex = -1;

  var vakken = el('div', 'vakken', links);
  if (D.agenda.length) {
    var straks = el('ul', 'agenda');
    (alles ? D.agenda : D.agenda.slice(0, 5)).forEach(function (p, nummer) {
      var n = keer(p).dagen, lang = el('span', 'lang', over(n)), kort = el('span', 'kort', n < 2 ? over(n) : n + ' d');
      kort.setAttribute('aria-hidden', 'true');
      straks.append(el('li', '', rondje(p, nummer), el('span', 'wie', el('b', '', p.naam), el('span', 'stil', regel(p, true))), el('span', 'stil over', lang, kort)));
    });
    var rechts = el('section', 'kaart', el('h2', '', 'Binnenkort jarig'), straks);
    if (D.agenda.length > 5) {
      rechts.append(knop(alles ? 'Toon minder' : 'Toon alle ' + D.agenda.length, 'knop rand meer', function () {
        alles = !alles; teken(); app.querySelector('.meer').focus();
      }));
    }
    vakken.append(rechts);
  }
  app.replaceChildren(getallen, vakken);
  if (D.mislukt.length) app.prepend(el('p', 'let boven', icoon('info'), el('div', '', 'Deze agenda kon ik niet controleren: ' + D.mislukt.join(', ') + '.')));
}

function toon(p) {
  var naam = el('input'), fout = el('p', 'fout'), knoppen = el('div', 'knoppen');
  naam.id = 'naam'; naam.value = p.naam; naam.maxLength = 60; naam.autocomplete = 'off';
  fout.setAttribute('role', 'alert');
  var lab = el('label', '', 'Naam in je agenda'); lab.htmlFor = 'naam';
  var titel = el('h2', '', p.naam); titel.id = 'wie'; titel.tabIndex = -1;
  var sluit = knop(icoon('kruis'), 'sluit', function () { dialoog.close(); });
  sluit.setAttribute('aria-label', 'Sluiten');
  var doe = function (actie, opties) {
    return function () {
      fout.textContent = '';
      opties.naam = naam.value;
      kies(p, actie, opties, dialoog.querySelectorAll('button,input'), function (t) { fout.textContent = t; });
    };
  };
  dialoog.replaceChildren(
    el('div', 'kop', el('div', '', titel, el('p', 'stil', groot(over(keer(p).dagen)) + ' jarig')), sluit),
    el('dl', '', el('dt', '', 'Geboren'), el('dd', '', datum(p)), el('dt', '', 'Leeftijd'), el('dd', '', leeftijd(p) ? 'Wordt ' + leeftijd(p) : 'Onbekend')),
    lab, naam);
  p.ookIngestuurd.forEach(function (n) {
    dialoog.append(el('div', 'let', icoon('info'), el('div', '', el('b', '', 'Ook ingestuurd'), el('p', '', n))));
  });
  var samen = p.dubbelen.filter(function (d) { return d.soort === 'dubbel' && d.samenvoegen; })[0];
  p.dubbelen.forEach(function (d) {
    var vak = el('div', '', el('b', '', KOP[d.soort]), el('p', '', d.titel + ', ' + d.datum), el('p', 'stil', 'Agenda: ' + d.agendaNaam));
    if (d.samenvoegen && d !== samen) vak.append(knop('Hiermee samenvoegen', 'knop', doe('samenvoegen', { agenda: d.agenda, event: d.event })));
    dialoog.append(el('div', 'let', icoon('info'), vak));
  });
  if (samen) knoppen.append(knop('Samenvoegen', 'knop hoofd', doe('samenvoegen', { agenda: samen.agenda, event: samen.event })));
  knoppen.append(knop(twijfel(p) ? 'Toch toevoegen' : 'Toevoegen', samen ? 'knop rand' : 'knop hoofd', doe('toevoegen', {})),
    knop('Weigeren', 'knop kaal', doe('overslaan', {})));
  dialoog.append(fout, knoppen);
  dialoog.showModal(); dialoog.scrollTop = 0; titel.focus();
}
// Naast het venster tikken sluit het ook.
dialoog.onclick = function (e) {
  var r = dialoog.getBoundingClientRect();
  if (e.target === dialoog && (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right)) dialoog.close();
};

function kies(p, actie, opties, velden, mis) {
  var zet = function (uit) { velden.forEach(function (v) { v.disabled = uit; }); };
  zet(true); meld('');
  roep('beslis', [p.id, actie, opties], function (r) {
    dialoog.close();
    D.nieuw = D.nieuw.filter(function (x) { return x !== p; });
    D.nieuw.forEach(function (x) { x.ookIngestuurd = x.ookIngestuurd.filter(function (n) { return n !== p.naam; }); });
    if (r.status === 'Samengevoegd') D.agenda = D.agenda.filter(function (x) { return x.event !== opties.event; });
    if (r.status === 'Toegevoegd' || r.status === 'Samengevoegd') {
      D.agenda.push({ naam: r.naam, dag: p.dag, maand: p.maand, jaar: p.jaar });
    }
    teken(); app.querySelector('h2').focus({ preventScroll: true });
    if (!r.nu) return meld(r.naam + ' was al verwerkt.');
    meld(r.naam + GEDAAN[r.status], function () {
      meld('Even geduld...', null, true);
      roep('ongedaan', [p.id, r.tekst], function () { laad(function () { meld(''); app.querySelector('h2').focus({ preventScroll: true }); }); }, meld);
    });
  }, function (tekst) { zet(false); mis(tekst); });
}

function meld(tekst, terug, blijf) {
  clearTimeout(klok);
  melding.replaceChildren();
  if (!tekst) return;
  melding.append(el('span', '', tekst));
  if (terug) melding.append(knop('Ongedaan maken', '', terug));
  if (!blijf) klok = setTimeout(function () { melding.replaceChildren(); }, 10000);
}

wacht(); laad();
</script></body></html>`;

// --------------------------------------------------------------- Hulpfuncties

/** Alleen waar als de bezoeker zelf de eigenaar van het script is. */
function vanMij_() {
  var ik = Session.getEffectiveUser().getEmail();
  return !!ik && Session.getActiveUser().getEmail() === ik;
}

function eis_() { if (!vanMij_()) throw new Error('Log in met het juiste Google-account.'); }

function melding_(tekst) {
  return pagina_('<p style="font:17px/1.45 -apple-system,sans-serif;padding:16px">' + esc_(tekst) + '</p>');
}
function pagina_(html) {
  return HtmlService.createHtmlOutput(html).setTitle('Verjaardagen')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Ook het id van het event in de agenda: twee keer klikken kan zo nooit twee events geven. */
function eventId_() { return 'v' + Utilities.getUuid().replace(/-/g, ''); }

function blad_() {
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('Voer eerst installeren uit.');
  return SpreadsheetApp.openById(id).getSheetByName('Inzendingen');
}

function rijen_() {
  var blad = blad_(), n = blad.getLastRow() - 1;
  if (n < 1) return [];
  return blad.getRange(2, 1, n, KOLOMMEN.length).getValues().map(function (w, i) {
    var r = { _rij: i + 2 };
    KOLOMMEN.forEach(function (k, j) { r[k] = w[j]; });
    return r;
  });
}

function rij_(id) {
  var rij = rijen_().filter(function (r) { return r.Id === id; })[0];
  if (!id || !rij) throw new Error('Deze verjaardag bestaat niet meer. Ververs de pagina.');
  return rij;
}

function bewaar_(r) {
  blad_().getRange(r._rij, 1, 1, KOLOMMEN.length)
    .setValues([KOLOMMEN.map(function (k) { return r[k]; })]);
}

function kaal_(code) { return String(code == null ? '' : code).trim().toLowerCase(); }

function instelling_(naam) {
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  var blad = SpreadsheetApp.openById(id).getSheetByName('Instellingen');
  var rij = blad.getRange(1, 1, blad.getLastRow(), 2).getValues().filter(function (r) { return r[0] === naam; })[0];
  return rij ? rij[1] : '';
}

function metSlot_(werk) {
  var slot = LockService.getScriptLock();
  slot.waitLock(25000);
  try { return werk(); } finally { SpreadsheetApp.flush(); slot.releaseLock(); }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function fout_(tekst) { var e = new Error(tekst); e.voorGebruiker = true; return e; }
function esc_(t) {
  return String(t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; });
}
function vandaag_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function iso_(j, m, d) {
  return ('000' + j).slice(-4) + '-' + ('0' + m).slice(-2) + '-' + ('0' + d).slice(-2);
}
function bestaat_(j, m, d) {
  if (![j, m, d].every(function (x) { return Math.floor(x) === x; })) return false;
  var t = new Date(Date.UTC(j, m - 1, d));
  return t.getUTCFullYear() === j && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}
function startDag_(ev) { return (ev.start.date || ev.start.dateTime).slice(0, 10); }
function dagErna_(iso) { return new Date(Date.parse(iso + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10); }
function volgende_(m, d) {
  var nu = vandaag_();
  for (var j = Number(nu.slice(0, 4)); ; j++) {
    var dag = m === 2 && d === 29 && !bestaat_(j, 2, 29) ? 28 : d;
    if (iso_(j, m, dag) >= nu) return iso_(j, m, dag);
  }
}
function datumTekst_(r) { return r.Dag + ' ' + MAANDEN[r.Maand - 1] + (r.Jaar ? ' ' + r.Jaar : ''); }
