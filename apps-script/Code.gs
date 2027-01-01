/**
 * Verjaardagverzamelaar, serverkant (Google Apps Script).
 *
 * Let op: elke functie zonder _ aan het eind is via google.script.run aan te
 * roepen door iedereen die de web-app kan openen. Houd die lijst dus kort en
 * controleer daar altijd de token of de gebruiker.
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
var LINK_DAGEN = 30; // zo lang werkt de link in een goedkeurmail
var JAREN_VOORUIT = 3; // zoveel komende verjaardagen krijgen een leeftijd in de titel
var KOLOMMEN = ['Id', 'Inzending', 'Ontvangen', 'Naam', 'Dag', 'Maand', 'Jaar',
  'Status', 'Gemaild', 'Token', 'Agenda', 'Event', 'Leeftijd t/m'];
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

/** Toont de goedkeurpagina. Openen verandert niets, alleen de knoppen doen iets. */
function doGet(e) {
  if (!vanMij_()) return melding_('Deze pagina werkt alleen als je bent ingelogd met het juiste Google-account.');
  var token = String((e && e.parameter && e.parameter.t) || '');
  var inhoud = overzicht_(token);
  if (typeof inhoud === 'string') return melding_(inhoud);
  return HtmlService.createHtmlOutput(reviewHtml_(token, inhoud))
    .setTitle('Verjaardagen goedkeuren')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Verwerkt een keuze op de goedkeurpagina.
 * actie: 'toevoegen', 'samenvoegen' of 'overslaan'
 */
function beslis(token, id, actie, opties) {
  if (!vanMij_()) throw new Error('Log in met het juiste Google-account.');
  opties = opties || {};
  return metSlot_(function () {
    var rij = rijen_().filter(function (r) { return r.Token === token && r.Id === id; })[0];
    if (!token || !rij) throw new Error('Deze link klopt niet.');
    if (rij.Status === STATUS.NIEUW) {
      if (verlopen_(rij)) throw new Error(VERLOPEN);
      if (actie !== 'overslaan' && opties.naam !== undefined) rij.Naam = naam_(opties.naam, 'de naam');
      if (actie === 'toevoegen') voegToe_(rij);
      else if (actie === 'samenvoegen') voegSamen_(rij, String(opties.agenda), String(opties.event));
      else if (actie === 'overslaan') rij.Status = STATUS.OVERGESLAGEN;
      else throw new Error('Onbekende keuze.');
      bewaar_(rij);
      // De verjaardag staat nu in de agenda. Lukt de leeftijd niet, dan probeert
      // de dagelijkse taak het opnieuw.
      try { zetLeeftijden_(rij); bewaar_(rij); } catch (err) { console.error(err); }
    }
    return { id: rij.Id, naam: rij.Naam, status: rij.Status };
  });
}

/** Dagelijkse taak: gemiste mails alsnog sturen en nieuwe leeftijden zetten. */
function dagelijks() {
  var cache = CacheService.getScriptCache();
  if (cache.get('dagelijks')) return;
  cache.put('dagelijks', '1', 6 * 3600);
  metSlot_(function () {
    var rijen = rijen_();
    var ongemeld = {}, nieuweTokens = {};
    rijen.forEach(function (r) {
      // Nog niet gekozen en de link is verlopen: nieuwe link, nieuwe mail.
      if (r.Status === STATUS.NIEUW && r.Gemaild && verlopen_(r)) {
        r.Token = nieuweTokens[r.Inzending] = nieuweTokens[r.Inzending] || token_();
        r.Gemaild = '';
        bewaar_(r);
      }
      if (r.Status === STATUS.NIEUW && !r.Gemaild) (ongemeld[r.Inzending] = ongemeld[r.Inzending] || []).push(r);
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

    var token = token_();
    var nu = new Date().toISOString();
    var waarden = inz.verjaardagen.map(function (v) {
      return ['v' + Utilities.getUuid().replace(/-/g, ''), inz.id, nu, v.naam, v.dag, v.maand, v.jaar,
        STATUS.NIEUW, '', token, '', '', ''];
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
    var basis = goedkeurlink_(), link = basis && basis + '?t=' + rijen[0].Token;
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
      htmlBody: '<div style="font:16px/1.5 -apple-system,Helvetica,Arial,sans-serif;color:#222">' +
        '<p>' + kop + '</p><p>' +
        regels.map(function (r) { return '<b>' + esc_(r) + '</b>'; }).join('<br>') + '</p>' +
        (link ? '<p><a href="' + esc_(link) + '" style="display:inline-block;background:#1f4d3a;color:#fff;' +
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

/** Vult een bestaand event aan. Titel, datum en eigen tekst blijven staan. */
function voegSamen_(rij, agenda, eventId) {
  var kandidaat = bestaande_().items.filter(function (b) { return b.agenda === agenda && b.event === eventId; })[0];
  if (!kandidaat || !kandidaat.aanpasbaar || !zelfdeDag_(kandidaat, rij)) {
    throw new Error('Met dit event kun je niet samenvoegen.');
  }
  var event = Calendar.Events.get(agenda, eventId);
  var oud = event.description || '', extra = omschrijving_(rij);
  if (oud.indexOf(extra) < 0) {
    Calendar.Events.patch({ description: (oud ? oud + '\n\n' : '') + extra }, agenda, eventId);
  }
  rij.Agenda = agenda;
  rij.Event = eventId;
  rij.Status = STATUS.SAMENGEVOEGD;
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
    if (!/not found|deleted|404|410/i.test(String(err))) throw err;
  }
  if (!reeks || reeks.status === 'cancelled') { rij.Status = STATUS.WEG; return; }
  var keren = Calendar.Events.instances(rij.Agenda, rij.Event, {
    timeMin: vandaag_() + 'T00:00:00Z', timeMax: (tot + 1) + '-01-01T00:00:00Z', maxResults: 10
  }).items || [];
  keren.forEach(function (k) {
    // Een titel die je zelf hebt aangepast, blijft staan.
    if (k.status === 'cancelled' || k.summary !== reeks.summary) return;
    var jaar = Number(startDag_(k).slice(0, 4));
    if (jaar > tot || jaar <= rij.Jaar) return;
    Calendar.Events.patch({ summary: rij.Naam + ' wordt ' + (jaar - rij.Jaar) }, rij.Agenda, k.id);
  });
  rij['Leeftijd t/m'] = tot;
}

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
            maand: d[1], dag: d[2], feest: woord || soort, heleDag: !!ev.start.date,
            aanpasbaar: a.schrijfbaar && jaarlijks && !soort && (!ev.eventType || ev.eventType === 'default') });
        });
        pagina = antw.nextPageToken;
      } while (pagina);
    } catch (err) {
      console.error(a.naam + ': ' + err);
      mislukt.push(a.naam);
    }
  });
  return { items: items, mislukt: mislukt };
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

// -------------------------------------------------------------- Goedkeurpagina

/** Geeft de inhoud van de pagina, of een tekst als de link niet (meer) werkt. */
function overzicht_(token) {
  if (!/^[0-9a-f]{64}$/.test(token)) return 'Deze link klopt niet.';
  var alle = rijen_(), rijen = alle.filter(function (r) { return r.Token === token; });
  if (!rijen.length) return 'Deze link klopt niet.';
  var open = rijen.filter(function (r) { return r.Status === STATUS.NIEUW; });
  if (!open.length) return 'Je hebt deze verjaardagen al verwerkt.';
  if (verlopen_(open[0])) return VERLOPEN;
  var best = bestaande_();
  return {
    mislukt: best.mislukt,
    verjaardagen: rijen.map(function (r) {
      var nieuw = r.Status === STATUS.NIEUW;
      return {
        id: r.Id, naam: r.Naam, datum: datumTekst_(r), status: r.Status,
        dubbelen: nieuw ? zoekDubbelen_(r, best.items) : [],
        ookIngestuurd: nieuw ? alle.filter(function (a) {
          return a.Id !== r.Id && a.Status === STATUS.NIEUW && a.Dag === r.Dag && a.Maand === r.Maand &&
            vergelijkNamen_(a.Naam, r.Naam);
        }).map(function (a) { return a.Naam; }) : []
      };
    })
  };
}

function reviewHtml_(token, inhoud) {
  var data = JSON.stringify({ token: token, inhoud: inhoud }).replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return REVIEW_HTML.split('/*DATA*/null').join(data);
}

var REVIEW_HTML = `<!DOCTYPE html>
<html lang="nl"><head><meta charset="utf-8"><style>
:root{color-scheme:light}
*{box-sizing:border-box}
body{margin:0;background:#f4f6f3;color:#1c2420;font:17px/1.45 -apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:560px;margin:0 auto;padding:24px 16px 48px}
h1{font-size:26px;line-height:1.2;margin:0 0 4px}
h2{font-size:15px;margin:20px 0 6px}
p{margin:0 0 12px}
.stil{color:#56625b}
.kaart{background:#fff;border:1px solid #d9dfda;border-radius:14px;padding:18px;margin-top:16px}
label{display:block;font-size:15px;color:#56625b;margin-bottom:4px}
input{width:100%;font:inherit;padding:11px 12px;border:1px solid #8b978f;border-radius:9px;background:#fff;color:inherit}
.datum{margin:10px 0 0;font-weight:600}
.match{border-top:1px solid #e4e9e5;padding:10px 0}
.match b{display:block}
button{font:inherit;font-weight:600;min-height:46px;padding:10px 16px;border-radius:9px;border:1px solid #1f4d3a;background:#fff;color:#1f4d3a;cursor:pointer}
button.hoofd{background:#1f4d3a;color:#fff}
button:disabled{opacity:.5}
button:focus-visible,input:focus-visible{outline:3px solid #e2a33b;outline-offset:2px}
.knoppen{display:flex;gap:10px;margin-top:18px;flex-wrap:wrap}
.knoppen button{flex:1 1 130px}
.match button{margin-top:8px}
.let{background:#fdf3dd;border-radius:9px;padding:10px 12px;margin-top:14px}
.fout{color:#a3261b;margin:12px 0 0}
</style></head><body><main id="app"></main><script>
var D = /*DATA*/null;
var app = document.getElementById('app');
function el(tag, klas, tekst) {
  var n = document.createElement(tag);
  if (klas) n.className = klas;
  if (tekst !== undefined) n.textContent = tekst;
  return n;
}
var KOP = { dubbel: 'Staat waarschijnlijk al in je agenda', datum: 'Zelfde naam, andere datum', dag: 'Ook jarig of gepland op deze dag' };
var KLAAR = { 'Toegevoegd': 'staat in je agenda.', 'Samengevoegd': 'is samengevoegd met je bestaande event.',
  'Overgeslagen': 'is overgeslagen.', 'Niet meer in agenda': 'is uit je agenda verwijderd.' };

app.appendChild(el('h1', '', 'Verjaardagen goedkeuren'));
if (D.inhoud.mislukt.length) {
  app.appendChild(el('p', 'let', 'Deze agenda kon ik niet controleren op dubbelen: ' + D.inhoud.mislukt.join(', ')));
}
D.inhoud.verjaardagen.forEach(function (v) {
  var k = el('section', 'kaart');
  app.appendChild(k);
  if (v.status !== 'Nieuw') return klaar(k, v);
  var id = 'n' + v.id, lab = el('label', '', 'Naam in je agenda'), inp = el('input');
  lab.htmlFor = id; inp.id = id; inp.value = v.naam; inp.maxLength = 60; inp.autocomplete = 'off';
  k.appendChild(lab); k.appendChild(inp);
  k.appendChild(el('p', 'datum', v.datum));
  v.ookIngestuurd.forEach(function (t) { k.appendChild(el('p', 'let', 'Ook ingestuurd: ' + t)); });
  var vorige;
  v.dubbelen.forEach(function (d) {
    if (d.soort !== vorige) k.appendChild(el('h2', '', KOP[vorige = d.soort]));
    var m = el('div', 'match');
    m.appendChild(el('b', '', d.titel));
    m.appendChild(el('span', 'stil', d.datum + ', in ' + d.agendaNaam));
    if (d.samenvoegen) {
      m.appendChild(el('br'));
      m.appendChild(knop('Samenvoegen', '', 'samenvoegen', { agenda: d.agenda, event: d.event }));
    }
    k.appendChild(m);
  });
  var rij = el('div', 'knoppen');
  rij.appendChild(knop('Toevoegen', 'hoofd', 'toevoegen', {}));
  rij.appendChild(knop('Overslaan', '', 'overslaan', {}));
  k.appendChild(rij);
  var fout = el('p', 'fout'); fout.setAttribute('role', 'alert'); k.appendChild(fout);

  function knop(tekst, klas, actie, opties) {
    var b = el('button', klas, tekst);
    b.type = 'button';
    b.onclick = function () {
      zet(true); fout.textContent = '';
      opties.naam = inp.value;
      google.script.run
        .withSuccessHandler(function (r) { klaar(k, r); })
        .withFailureHandler(function (e) { zet(false); fout.textContent = 'Dat lukte niet. ' + (e.message || ''); })
        .beslis(D.token, v.id, actie, opties);
    };
    return b;
  }
  function zet(uit) { k.querySelectorAll('button,input').forEach(function (n) { n.disabled = uit; }); }
});
function klaar(k, v) {
  k.textContent = '';
  var p = el('p', '', ''); p.style.margin = 0; p.setAttribute('role', 'status');
  p.appendChild(el('b', '', v.naam)); p.appendChild(document.createTextNode(' ' + KLAAR[v.status]));
  k.appendChild(p);
}
</script></body></html>`;

// --------------------------------------------------------------- Hulpfuncties

/** Alleen waar als de bezoeker zelf de eigenaar van het script is. */
function vanMij_() {
  var ik = Session.getEffectiveUser().getEmail();
  return !!ik && Session.getActiveUser().getEmail() === ik;
}

var VERLOPEN = 'Deze link is verlopen. Je krijgt binnen een dag een mail met een nieuwe.';
function verlopen_(r) {
  return Date.now() - new Date(r.Gemaild || r.Ontvangen).getTime() > LINK_DAGEN * 864e5;
}
function token_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }
function melding_(tekst) {
  return HtmlService.createHtmlOutput('<p style="font:17px/1.45 -apple-system,sans-serif;padding:16px">' + esc_(tekst) + '</p>')
    .setTitle('Verjaardagen goedkeuren')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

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
