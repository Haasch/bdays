const test = require('node:test'), assert = require('node:assert/strict');
const nep = require('./nep-google');
const LINK = 'https://script.google.com/macros/s/AKprive_1-x/exec';
const start = (o) => { const g = nep(o); g.s.installeren(); g.zet('Goedkeurlink', LINK); return g; };
const jaarlijks = (id, summary, date, extra) => ({ id, summary, start: { date }, recurrence: ['RRULE:FREQ=YEARLY'], ...extra });
const jan = { naam: 'Jan de Vries', dag: '14', maand: '3', jaar: '1985' };
const een = (g, v) => { assert.deepEqual(g.post(g.inzending([v])), { ok: true }); return g.rijen().at(-1); };
const kies = (g, r, actie, o) => g.s.beslis(r.Token, r.Id, actie, o);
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
  assert.match(g.mails[0].body, /\/s\/AKprive_1-x\/exec\?t=[0-9a-f]{64}$/);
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
  const r = een(g, jan), o = g.s.overzicht_(r.Token);
  assert.deepEqual([...o.mislukt], ['Werk']);
  assert.deepEqual(Array.from(o.verjaardagen[0].dubbelen, (d) => [d.event, d.soort, d.samenvoegen]),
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
  const g = start(); een(g, jan);
  const r = een(g, { ...jan, naam: 'Jan' });
  assert.deepEqual([...g.s.overzicht_(r.Token).verjaardagen[0].ookIngestuurd], ['Jan de Vries']);
});

test('overslaan zet niets in de agenda, foute link doet niets', () => {
  const g = start(), r = een(g, jan);
  assert.throws(() => g.s.beslis('', r.Id, 'toevoegen'));
  assert.throws(() => g.s.beslis('f'.repeat(64), r.Id, 'toevoegen'));
  kies(g, r, 'overslaan'); kies(g, r, 'toevoegen');
  assert.equal(g.agendas.test.events.length, 0);
  assert.match(g.s.doGet({ parameter: {} }).inhoud, /klopt niet/);
});

test('goedkeuren kan alleen ingelogd als eigenaar, ook met de juiste sleutel', () => {
  const g = start(), r = een(g, jan), pagina = () => g.s.doGet({ parameter: { t: r.Token } }).inhoud;
  for (const wie of ['', 'ander@example.com']) {
    g.gebruiker = wie;
    assert.match(pagina(), /juiste Google-account/); assert.doesNotMatch(pagina(), /Jan/);
    for (const actie of ['toevoegen', 'overslaan', 'samenvoegen']) assert.throws(() => kies(g, r, actie, {}), /Log in/);
    assert.equal(g.post(g.inzending([jan])).ok, true); // insturen blijft open
  }
  assert.ok(g.rijen().every((x) => x.Status === 'Nieuw')); assert.equal(g.agendas.test.events.length, 0);
  g.gebruiker = 'ik@example.com';
  assert.match(pagina(), /Jan de Vries/); assert.equal(kies(g, r, 'toevoegen', {}).status, 'Toegevoegd');
});

test('link stopt als alles is verwerkt', () => {
  const g = start(); g.post(g.inzending([jan, { ...jan, naam: 'Mia' }]));
  const [a, b] = g.rijen(), pagina = () => g.s.doGet({ parameter: { t: a.Token } }).inhoud;
  kies(g, a, 'overslaan'); assert.match(pagina(), /Mia/);
  kies(g, b, 'overslaan'); assert.match(pagina(), /al verwerkt/); assert.doesNotMatch(pagina(), /Mia/);
});

test('link verloopt na 30 dagen, daarna komt er één mail met een nieuwe', () => {
  const g = start(); g.post(g.inzending([jan, { ...jan, naam: 'Mia' }]));
  const [a] = g.rijen();
  g.nu += 29 * 864e5; g.s.dagelijks(); assert.equal(g.mails.length, 1);
  assert.match(g.s.doGet({ parameter: { t: a.Token } }).inhoud, /Mia/);
  g.nu += 2 * 864e5; g.cache = {};
  assert.match(g.s.doGet({ parameter: { t: a.Token } }).inhoud, /verlopen/);
  assert.throws(() => kies(g, a, 'toevoegen', {}), /verlopen/);
  g.s.dagelijks(); g.cache = {}; g.s.dagelijks();
  assert.equal(g.mails.length, 2);
  assert.match(g.s.doGet({ parameter: { t: a.Token } }).inhoud, /klopt niet/);
  const [n, m] = g.rijen(); assert.equal(n.Token, m.Token);
  assert.ok(g.mails[1].body.endsWith(n.Token)); assert.equal(kies(g, n, 'toevoegen', {}).status, 'Toegevoegd');
});

test('zonder goede goedkeurlink komt er uitleg, later alsnog de link', () => {
  const g = start();
  for (const fout of ['', 'https://evil.example/macros/s/x/exec', LINK + '?x=1', 'javascript:alert(1)']) {
    g.zet('Goedkeurlink', fout); een(g, jan);
    assert.match(g.mails.at(-1).body, /Vul in je spreadsheet/); assert.doesNotMatch(g.mails.at(-1).htmlBody, /href/);
  }
  g.zet('Goedkeurlink', ' ' + LINK + ' '); const n = g.mails.length; g.s.dagelijks();
  assert.equal(g.mails.length, n + 4); assert.match(g.mails.at(-1).body, /\/exec\?t=/);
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

test('goedkeurpagina kan geen script uit een naam uitvoeren', () => {
  const g = start(), r = een(g, jan);
  g.agendas.primary.events.push(jaarlijks('x', 'Jan</script><script>alert(1)</script>$&', '2015-03-14'));
  const h = g.s.doGet({ parameter: { t: r.Token } }).inhoud;
  assert.equal(h.match(/<\/script>/g).length, 1);
});
