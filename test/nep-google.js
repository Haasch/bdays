// Nagebootste Google-diensten, net genoeg om Code.gs lokaal te draaien.
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');

module.exports = function maak({ nu = '2026-12-30T12:00:00Z', agendas = {} } = {}) {
  const g = { nu: Date.parse(nu), mails: [], mailStuk: false, gebruiker: 'ik@example.com', cache: {}, weg: new Set() };
  // agendas: { id: { naam, rol, events: [], stuk } }
  g.agendas = { primary: { naam: 'Mijn agenda', rol: 'owner', events: [] }, ...agendas };
  class Datum extends Date { constructor(...a) { a.length ? super(...a) : super(g.nu); } static now() { return g.nu; } }

  const bladen = {};
  const blad = (naam) => {
    const d = [];
    const b = {
      d, setName(n) { delete bladen[naam]; bladen[n] = b; return b; }, setFrozenRows() {}, setColumnWidth() {},
      getLastRow: () => d.length,
      getRange: (r, k, h = 1, w = 1) => {
        const bereik = {
          setValues(v) {
            if (v.length !== h || v.some((x) => x.length !== w)) throw new Error('maat klopt niet');
            v.forEach((rij, i) => { d[r - 1 + i] = d[r - 1 + i] || []; rij.forEach((c, j) => {
              if (/^[=+]/.test(c)) throw new Error('formule in sheet'); d[r - 1 + i][k - 1 + j] = c; }); });
            return bereik;
          },
          getValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => d[r - 1 + i][k - 1 + j])),
          setFontWeight: () => bereik, setDataValidation: () => bereik
        };
        return bereik;
      }
    };
    bladen[naam] = b;
    return b;
  };
  const boek = { getId: () => 'S1', getUrl: () => 'https://sheet', getSheets: () => Object.values(bladen),
    getSheetByName: (n) => bladen[n] || null, insertSheet: blad };

  const kopie = (o) => JSON.parse(JSON.stringify(o));
  const vind = (cal, id) => {
    const e = g.agendas[cal].events.find((x) => x.id === id);
    if (!e) throw new Error('API call to calendar.events failed with error: Not Found');
    return e;
  };
  const instanties = (cal, m) => {
    const uit = [], [j, mnd, d] = m.start.date.split('-').map(Number), feb = /BYMONTHDAY=-1/.test(m.recurrence[0]);
    for (let y = j; y < j + 120; y++) {
      const dag = feb ? new Date(Date.UTC(y, 2, 0)).getUTCDate() : d;
      const datum = `${y}-${String(mnd).padStart(2, '0')}-${String(dag).padStart(2, '0')}`;
      const id = m.id + '_' + datum.replace(/-/g, '');
      uit.push(g.agendas[cal].events.find((x) => x.id === id) ||
        { ...kopie(m), recurrence: undefined, id, recurringEventId: m.id, start: { date: datum } });
    }
    return uit;
  };
  const Calendar = {
    Calendars: { insert: (c) => { g.agendas.test = { naam: c.summary, rol: 'owner', events: [] }; return { id: 'test' }; } },
    CalendarList: { list: () => ({ items: Object.entries(g.agendas).map(([id, a]) => ({ id, summary: a.naam, accessRole: a.rol })) }) },
    Events: {
      get: (c, i) => kopie(vind(c, i)),
      insert(e, c) {
        if (!/^[a-v0-9]{5,1024}$/.test(e.id)) throw new Error('Invalid resource id value.');
        if (g.agendas[c].events.some((x) => x.id === e.id) || g.weg.has(e.id)) throw new Error('The requested identifier already exists.');
        g.agendas[c].events.push(kopie(e)); return e;
      },
      patch(p, c, i) {
        let e = g.agendas[c].events.find((x) => x.id === i);
        if (!e) {
          const m = vind(c, i.split('_')[0]);
          e = instanties(c, m).find((x) => x.id === i); g.agendas[c].events.push(e);
        }
        return Object.assign(e, p);
      },
      // Net als bij Google blijft het id van een verwijderd event bezet.
      remove(c, i) {
        vind(c, i); g.weg.add(i);
        g.agendas[c].events = g.agendas[c].events.filter((x) => x.id !== i && x.recurringEventId !== i);
      },
      list(c) { if (g.agendas[c].stuk) throw new Error('stuk'); return { items: kopie(g.agendas[c].events) }; },
      instances(c, i, o) {
        return { items: instanties(c, vind(c, i)).filter((x) => x.start.date >= o.timeMin.slice(0, 10) &&
          x.start.date < o.timeMax.slice(0, 10)).slice(0, o.maxResults) };
      }
    }
  };
  const props = {}, triggers = [];
  const uitvoer = (inhoud) => ({ inhoud, setTitle() { return this; }, setFaviconUrl() { return this; }, addMetaTag() { return this; }, setMimeType() { return this; } });
  const ctx = vm.createContext({
    Date: Datum, console: { error: (...a) => (g.fouten = g.fouten || []).push(a.join(' ')) }, Calendar,
    Logger: { log() {} },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'ik@example.com' }), getActiveUser: () => ({ getEmail: () => g.gebruiker }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: (k) => g.cache[k], put: (k, v) => { g.cache[k] = v; } }) },
    LockService: { getScriptLock: () => ({ waitLock() { if (g.slot) throw new Error('dubbel slot'); g.slot = 1; }, releaseLock() { g.slot = 0; } }) },
    SpreadsheetApp: { create: () => { blad('Blad1'); return boek; }, openById: () => boek, flush() {},
      newDataValidation: () => ({ requireValueInList() { return this; }, build() {} }) },
    ScriptApp: { getProjectTriggers: () => triggers, getService: () => ({ getUrl: () => g.url || 'https://script/exec' }),
      newTrigger: (f) => { const t = { timeBased: () => t, everyDays: () => t, atHour: () => t, create: () => triggers.push(t), getHandlerFunction: () => f }; return t; } },
    MailApp: { sendEmail(m) { if (g.mailStuk) throw new Error('quota'); g.mails.push(m); } },
    Utilities: { getUuid: () => crypto.randomUUID(),
      formatDate: (d) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(d) },
    ContentService: { createTextOutput: uitvoer, MimeType: { JSON: 1 } },
    HtmlService: { createHtmlOutput: uitvoer,
      createHtmlOutputFromFile: (n) => uitvoer(fs.readFileSync(path.join(__dirname, '../apps-script', n + '.html'), 'utf8')) }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps-script/Code.gs'), 'utf8'), ctx);
  g.s = ctx; g.bladen = bladen; g.triggers = triggers;
  g.post = (d) => JSON.parse(ctx.doPost({ postData: { contents: typeof d === 'string' ? d : JSON.stringify(d) } }).inhoud);
  g.inzending = (vs, extra) => ({ id: crypto.randomUUID(), duur: 9000, website: '', verjaardagen: vs, ...extra });
  g.zet = (naam, waarde) => { bladen.Instellingen.d.find((r) => r[0] === naam)[1] = waarde; };
  g.rijen = () => ctx.rijen_();
  return g;
};
