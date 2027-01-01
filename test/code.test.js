const test = require('node:test'), assert = require('node:assert/strict');
const nep = require('./nep-google');
const LINK = 'https://script.google.com/macros/s/AKprive_1-x/exec';
const start = (o) => { const g = nep(o); g.s.installeren(); g.zet('Goedkeurlink', LINK); return g; };
const jaarlijks = (id, summary, date, extra) => ({ id, summary, start: { date }, recurrence: ['RRULE:FREQ=YEARLY'], ...extra });
const jan = { naam: 'Jan de Vries', dag: '14', maand: '3', jaar: '1985' };
const een = (g, v) => { assert.deepEqual(g.post(g.inzending([v])), { ok: true }); return g.rijen().at(-1); };
const kies = (g, r, actie, o) => g.s.beslis(r.Id, actie, o);
const titels = (g, a = 'test') => Object.fromEntries(g.agendas[a].events.map((e) => [e.start.date, e.summary]));

test('installeren kan twee keer en niet door een vreemde', () => {
  const g = start(); g.s.installeren();
  assert.equal(g.triggers.length, 1);
  const h = nep(); h.gebruiker = ''; h.s.installeren();
  assert.equal(Object.keys(h.bladen).length, 0);
});

test('inzending komt in de sheet en geeft één mail', () => {
  const g = start();
  assert.equal(g.post(g.inzending([jan, { naam: 'Mia', dag: 1, maand: 5, jaar: '' }])).ok, true);
  assert.equal(g.mails.length, 1);
  assert.match(g.mails[0].body, /Jan de Vries, 14 maart 1985\nMia, 1 mei\n/);
  assert.match(g.mails[0].body, /\/s\/AKprive_1-x\/exec$/);
  assert.equal(g.agendas.test.events.length, 0);
});

test('opnieuw versturen geeft geen dubbele', () => {
  const g = start(), i = g.inzending([jan]);
  g.post(i); g.post(i);
  assert.equal(g.rijen().length, 1); assert.equal(g.mails.length, 1);
});

test('bots en ongeldige invoer worden niet bewaard', () => {
  const g = start();
  assert.equal(g.post(g.inzending([jan], { website: 'x' })).ok, true);
  assert.equal(g.post(g.inzending([jan], { duur: 10 })).ok, true);
  for (const v of [{ dag: 31, maand: 2 }, { naam: '' }, { naam: '=HYPERLINK("x")' }, { naam: 'http://x.nl' }, { naam: '<b>x' },
    { jaar: 2027 }, { jaar: 1800 }, { dag: 29, maand: 2, jaar: 2023 }, { dag: 1.5 }, { naam: 'a'.repeat(61) }]) {
    assert.equal(g.post(g.inzending([{ ...jan, ...v }])).ok, false, JSON.stringify(v));
  }
  for (const d of ['', 'x', 'null', '5']) assert.equal(g.post(d).ok, false);
  assert.equal(g.rijen().length, 0);
});

test('er zit een grens op het aantal inzendingen per uur', () => {
  const g = start();
  for (let i = 0; i < 40; i++) een(g, jan);
  assert.equal(g.post(g.inzending([jan])).ok, false);
  g.nu += 3700e3; een(g, jan);
});

test('linkcode staat uit en is aan te zetten in de sheet', () => {
  const g = start(), rij = g.bladen.Instellingen.d.find((r) => r[0] === 'Linkcode');
  assert.equal(g.post(g.inzending([jan])).ok, true);
  rij[1] = 'Slinger';
  for (const c of [undefined, '', null, 0, true, 'gok', 'slinge']) {
    assert.match(g.post(g.inzending([jan], { code: c })).fout, /Vraag mij om de nieuwe link/);
  }
  assert.equal(g.rijen().length, 1); assert.equal(g.mails.length, 1);
  g.s.installeren(); assert.equal(rij[1], 'Slinger');
  assert.equal(g.post(g.inzending([jan], { code: ' slinger' })).ok, true);
});

test('spam geeft hooguit 80 mails per dag en niets in de agenda', () => {
  const g = start();
  for (let uur = 0; uur < 5; uur++) { for (let i = 0; i < 45; i++) g.post(g.inzending([jan])); g.nu += 3700e3; }
  assert.equal(g.mails.length, 80);
  assert.equal(g.agendas.test.events.length, 0);
  g.nu += 24 * 3600e3; een(g, jan);
});

test('toevoegen: elk jaar, met de juiste leeftijd per jaar', () => {
  const g = start(), r = een(g, jan);
  assert.equal(kies(g, r, 'toevoegen', {}).status, 'Toegevoegd');
  const reeks = g.agendas.test.events[0];
  assert.deepEqual(reeks.recurrence, ['RRULE:FREQ=YEARLY']);
  assert.equal(reeks.start.date, '2027-03-14'); assert.equal(reeks.end.date, '2027-03-15');
  assert.match(reeks.description, /Geboren op 14 maart 1985/);
  assert.equal(reeks.summary, 'Jan de Vries is jarig');
  g.nu = Date.parse('2028-01-02T06:00:00Z'); g.cache = {}; g.s.dagelijks();
  const t = g.agendas.test.events.slice(1).map((e) => e.start.date.slice(0, 4) + ' ' + e.summary);
  assert.deepEqual(t, ['2027 Jan de Vries wordt 42', '2028 Jan de Vries wordt 43',
    '2029 Jan de Vries wordt 44', '2030 Jan de Vries wordt 45']);
  kies(g, r, 'toevoegen', {});
  assert.equal(g.agendas.test.events.filter((e) => e.recurrence).length, 1);
});

test('zonder jaar geen leeftijd, naam aanpasbaar', () => {
  const g = start(), r = een(g, { ...jan, jaar: '' });
  kies(g, r, 'toevoegen', { naam: 'Jantje' });
  assert.deepEqual(titels(g), { '2027-03-14': 'Jantje is jarig' });
});

test('29 februari valt in gewone jaren op de 28e', () => {
  const g = start(), r = een(g, { naam: 'Lea', dag: 29, maand: 2, jaar: 2000 });
  kies(g, r, 'toevoegen', {});
  assert.match(g.agendas.test.events[0].recurrence[0], /BYMONTH=2;BYMONTHDAY=-1/);
  assert.deepEqual(g.agendas.test.events.slice(1).map((e) => e.start.date + e.summary),
    ['2027-02-28Lea wordt 27', '2028-02-29Lea wordt 28']);
});

test('dubbelen: naam en datum, ook uit Contacten, zonder ruis', () => {
  const g = start({ agendas: {
    primary: { naam: 'Mijn agenda', rol: 'owner', events: [
      jaarlijks('a', 'Verjaardag Jan', '2015-03-14'),
      jaarlijks('b', 'Jan de Vries jarig', '2015-03-15'),
      jaarlijks('c', 'Belasting', '2015-03-14', { start: { dateTime: '2015-03-14T09:00:00+01:00' } }),
      jaarlijks('d', 'Jan Jansen', '2015-07-02'),
      jaarlijks('e', 'Mama', '2015-03-14'),
      { id: 'f', summary: 'Lunch met Jan de Vries', start: { date: '2027-03-14' } }] },
    contacten: { naam: 'Verjaardagen', rol: 'reader', events: [jaarlijks('z', 'Jan de Vries', '1985-03-14', { eventType: 'birthday' })] },
    kapot: { naam: 'Werk', rol: 'reader', stuk: true, events: [] } } });
  const r = een(g, jan), o = g.s.overzicht();
  assert.deepEqual([...o.mislukt], ['Werk']);
  assert.deepEqual(Array.from(o.nieuw[0].dubbelen, (d) => [d.event, d.soort, d.samenvoegen]),
    [['a', 'dubbel', true], ['z', 'dubbel', false], ['b', 'datum', false], ['e', 'dag', true]]);
  assert.throws(() => kies(g, r, 'samenvoegen', { agenda: 'primary', event: 'b' }));
  assert.throws(() => kies(g, r, 'samenvoegen', { agenda: 'contacten', event: 'z' }));
  assert.equal(kies(g, r, 'samenvoegen', { agenda: 'primary', event: 'a' }).status, 'Samengevoegd');
  const a = g.agendas.primary.events[0];
  assert.equal(a.summary, 'Verjaardag Jan'); assert.match(a.description, /14 maart 1985/);
  assert.equal(titels(g, 'primary')['2027-03-14'], 'Jan de Vries wordt 42');
  assert.equal(g.agendas.test.events.length, 0);
});

test('namen vergelijken', () => {
  const v = nep().s.vergelijkNamen_;
  for (const [a, b, uit] of [['Zoë Bakker', 'verjaardag zoe bakker', 'zeker'], ['Jan', "Jan's verjaardag", 'zeker'],
    ['Marieke Smit', 'Marijke Smit', 'zeker'], ['Jan', 'Jan Smit', 'deels'], ['Jan', 'Jaap', null],
    ['Jan Smit', 'Els Smit', null], ['Els', '🎂', null], ['Sophie', 'Sofie wordt 8', null]]) assert.equal(v(a, b), uit, a + ' / ' + b);
});

test('zelfde persoon via twee mensen', () => {
  const g = start(); een(g, jan); een(g, { ...jan, naam: 'Jan' });
  assert.deepEqual(Array.from(g.s.overzicht().nieuw, (v) => [...v.ookIngestuurd]), [['Jan'], ['Jan de Vries']]);
});

test('overslaan zet niets in de agenda, onbekend id doet niets', () => {
  const g = start(), r = een(g, jan);
  for (const id of ['', undefined, 'x']) assert.throws(() => g.s.beslis(id, 'toevoegen'), /bestaat niet meer/);
  kies(g, r, 'overslaan'); const nog = kies(g, r, 'toevoegen');
  assert.equal(nog.status, 'Overgeslagen'); assert.equal(nog.nu, false);
  assert.equal(g.agendas.test.events.length, 0);
});

test('dashboard: alles wat wacht en alle verjaardagen in de agenda, elk één keer', () => {
  const g = start({ agendas: {
    primary: { naam: 'Mijn agenda', rol: 'owner', events: [
      jaarlijks('a', '🎂 Verjaardag van Oma Riet', '2015-02-02'), jaarlijks('b', "Lea's birthday!", '2015-07-02'),
      jaarlijks('c', 'Belasting', '2015-03-14'), jaarlijks('d', 'Mama', '2015-05-05'),
      { id: 'e', summary: 'Cadeau verjaardag Jan', start: { date: '2027-03-01' } }] },
    contacten: { naam: 'Verjaardagen', rol: 'reader', events: [
      jaarlijks('y', 'Riet', '1940-02-02', { eventType: 'birthday' }), jaarlijks('z', 'Jan de Vries', '1985-03-14', { eventType: 'birthday' })] } } });
  const lijst = () => Array.from(g.s.overzicht().agenda, (p) => [p.naam, p.dag, p.maand, p.jaar].join(' ')).sort();
  assert.deepEqual(lijst(), ['Jan de Vries 14 3 ', 'Lea 2 7 ', 'Oma Riet 2 2 ']);
  const r = een(g, jan), m = een(g, { naam: 'Els de Vries', dag: 5, maand: 5, jaar: 1950 }); een(g, { ...jan, naam: 'Mia' });
  kies(g, r, 'toevoegen'); kies(g, m, 'samenvoegen', { agenda: 'primary', event: 'd' });
  assert.deepEqual(lijst(), ['Els de Vries 5 5 1950', 'Jan de Vries 14 3 1985', 'Lea 2 7 ', 'Oma Riet 2 2 ']);
  assert.deepEqual(Array.from(g.s.overzicht().nieuw, (v) => v.naam), ['Mia']);
  g.agendas.test.events = []; g.agendas.contacten.events = [];
  assert.ok(!lijst().some((n) => /Jan/.test(n))); // zelf uit de agenda verwijderd
  g.agendas.test.stuk = true; assert.ok(lijst().some((n) => /Jan/.test(n)));
});

test('ongedaan maken: toevoegen, weigeren en samenvoegen', () => {
  const g = start(), id = () => g.rijen()[0], open = () => g.s.overzicht().nieuw.length;
  een(g, jan); kies(g, id(), 'overslaan'); g.s.ongedaan(id().Id); assert.equal(open(), 1);
  kies(g, id(), 'toevoegen'); assert.equal(open(), 0);
  g.s.ongedaan(id().Id); assert.equal(open(), 1); assert.equal(g.agendas.test.events.length, 0);
  g.s.ongedaan(id().Id); // nog een keer kan geen kwaad
  assert.equal(kies(g, id(), 'toevoegen').status, 'Toegevoegd');
  assert.equal(g.agendas.test.events.filter((e) => e.recurrence).length, 1);
  g.agendas.test.events = []; g.s.ongedaan(id().Id); assert.equal(open(), 1); // al zelf verwijderd
  for (const oud of [undefined, 'Houdt van taart', 'Geboren op 14 maart 1985']) {
    const event = jaarlijks('m' + (oud || '').length, 'Jan', '2015-03-14', oud && { description: oud });
    g.agendas.primary.events = [event];
    const uit = kies(g, id(), 'samenvoegen', { agenda: 'primary', event: event.id });
    assert.equal(titels(g, 'primary')['2027-03-14'], 'Jan de Vries wordt 42');
    g.s.ongedaan(id().Id, uit.tekst);
    assert.equal(event.description || '', oud || ''); assert.equal(titels(g, 'primary')['2027-03-14'], 'Jan');
    assert.equal(open(), 1); assert.equal(g.agendas.primary.events.filter((e) => e.recurrence).length, 1);
  }
});

test('het dashboard werkt alleen ingelogd als eigenaar', () => {
  const g = start(), r = een(g, jan), pagina = () => g.s.doGet().inhoud;
  for (const wie of ['', 'ander@example.com']) {
    g.gebruiker = wie;
    assert.match(pagina(), /juiste Google-account/); assert.doesNotMatch(pagina(), /Jan|script/);
    assert.throws(() => g.s.overzicht(), /Log in/); assert.throws(() => g.s.ongedaan(r.Id), /Log in/);
    for (const actie of ['toevoegen', 'overslaan', 'samenvoegen']) assert.throws(() => kies(g, r, actie, {}), /Log in/);
    assert.equal(g.post(g.inzending([jan])).ok, true); // insturen blijft open
  }
  assert.ok(g.rijen().every((x) => x.Status === 'Nieuw')); assert.equal(g.agendas.test.events.length, 0);
  g.gebruiker = 'ik@example.com';
  assert.match(pagina(), /Te beoordelen/); assert.equal(kies(g, r, 'toevoegen', {}).status, 'Toegevoegd');
});

test('elke openbare functie is bekend en controleert de gebruiker', () => {
  const code = require('fs').readFileSync(require('path').join(__dirname, '../apps-script/Code.gs'), 'utf8');
  assert.deepEqual([...code.split('var DASHBOARD_HTML')[0].matchAll(/^function (\w*[^_\W])\(/gm)].map((m) => m[1]),
    ['installeren', 'doPost', 'doGet', 'overzicht', 'beslis', 'ongedaan', 'dagelijks']);
});

test('wacht iets 30 dagen, dan komt er één herinnering', () => {
  const g = start(); g.post(g.inzending([jan, { ...jan, naam: 'Mia' }]));
  g.nu += 29 * 864e5; g.s.dagelijks(); assert.equal(g.mails.length, 1);
  g.nu += 2 * 864e5; g.cache = {}; g.s.dagelijks(); g.cache = {}; g.s.dagelijks();
  assert.equal(g.mails.length, 2); assert.match(g.mails[1].body, /Mia/);
});

test('zonder goede goedkeurlink komt er uitleg, later alsnog de link', () => {
  const g = start();
  for (const fout of ['', 'https://evil.example/macros/s/x/exec', LINK + '?x=1', 'javascript:alert(1)']) {
    g.zet('Goedkeurlink', fout); een(g, jan);
    assert.match(g.mails.at(-1).body, /Vul in je spreadsheet/); assert.doesNotMatch(g.mails.at(-1).htmlBody, /href/);
  }
  g.zet('Goedkeurlink', ' ' + LINK + ' '); const n = g.mails.length; g.s.dagelijks();
  assert.equal(g.mails.length, n + 4); assert.match(g.mails.at(-1).body, /\/exec$/);
});

test('installeren vult een oudere spreadsheet aan', () => {
  const g = start(), d = g.bladen.Instellingen.d; d.pop(); g.s.installeren(); g.s.installeren();
  assert.equal(d.filter((r) => r[0] === 'Goedkeurlink').length, 1); assert.equal(d[1][0], 'Agenda');
});

test('mislukte mail gaat de volgende dag alsnog', () => {
  const g = start(); g.mailStuk = true; een(g, jan);
  g.mailStuk = false; g.s.dagelijks(); g.s.dagelijks();
  assert.equal(g.mails.length, 1);
});

test('eigen titel en verwijderd event worden gerespecteerd', () => {
  const g = start(), r = een(g, jan); kies(g, r, 'toevoegen', {});
  g.agendas.test.events = []; g.nu = Date.parse('2028-01-02T06:00:00Z'); g.cache = {}; g.s.dagelijks();
  assert.equal(g.rijen()[0].Status, 'Niet meer in agenda');
  assert.equal(g.agendas.test.events.length, 0);
});

test('een webadres als naam wordt geen link', () => {
  const g = start();
  for (const [van, naar] of [['Klik op www.evil.com', 'Klik op www. evil. com'], ['t.co', 't. co'], ['J.P. de Vries', 'J.P. de Vries'], ['Th.de Vries', 'Th. de Vries']]) {
    assert.equal(een(g, { ...jan, naam: van }).Naam, naar);
  }
});
