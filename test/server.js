// Lokaal uitproberen: node test/server.js, open dan http://localhost:8123
// Formulier, mail en agenda draaien hier volledig nagebootst. Het dashboard staat op /exec.
const http = require('http'), fs = require('fs'), path = require('path');
const POORT = process.env.POORT || 8123;
const g = require('./nep-google')({ agendas: {} });
const LINK = 'https://script.google.com/macros/s/lokaal/exec';
g.agendas.primary.events.push(
  { id: 'a', summary: 'Verjaardag Jan', start: { date: '2015-03-14' }, recurrence: ['RRULE:FREQ=YEARLY'] },
  { id: 'e', summary: 'Mama jarig', start: { date: '2015-03-14' }, recurrence: ['RRULE:FREQ=YEARLY'] });
g.s.installeren();
g.zet('Goedkeurlink', LINK);
const PUBLIEK = ['overzicht', 'beslis', 'ongedaan'];
const run = `<script>window.google={script:{get run(){let o,f;const r={withSuccessHandler(x){o=x;return r},withFailureHandler(x){f=x;return r}};
for(const n of ${JSON.stringify(PUBLIEK)})r[n]=(...a)=>{fetch('/roep/'+n,{method:'POST',body:JSON.stringify(a)}).then(x=>x.json()).then(x=>x.fout?f({message:x.fout}):o(x.uit),()=>f({}))};return r}}}</script>`;
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.woff2': 'font/woff2' };
http.createServer(async (q, a) => {
  const u = new URL(q.url, 'http://localhost'); let body = '';
  for await (const c of q) body += c;
  const stuur = (t, d) => { a.setHeader('Content-Type', t + ';charset=utf-8'); a.end(d); };
  if (u.pathname === '/exec' && q.method === 'POST') return stuur('application/json', JSON.stringify(g.post(body)));
  if (u.pathname === '/exec') return stuur('text/html', g.s.doGet().inhoud.replace('<head>', () => '<head><meta name="viewport" content="width=device-width, initial-scale=1">' + run));
  const roep = PUBLIEK.find((n) => u.pathname === '/roep/' + n);
  if (roep) { let r; try { r = { uit: g.s[roep](...JSON.parse(body)) }; } catch (e) { r = { fout: e.message }; } return stuur('application/json', JSON.stringify(r)); }
  if (u.pathname === '/zetcode') { g.bladen.Instellingen.d.find((r) => r[0] === 'Linkcode')[1] = u.search.slice(1); return stuur('text/plain', 'ok'); }
  if (u.pathname === '/mails') return stuur('application/json', JSON.stringify(g.mails).replaceAll(LINK, 'http://localhost:' + POORT + '/exec'));
  if (u.pathname === '/agenda') return stuur('application/json', JSON.stringify(g.agendas));
  if (u.pathname === '/config.js') return stuur('text/javascript', "window.VERJAARDAGEN_URL='/exec'");
  const p = path.join(__dirname, '../docs', path.normalize(u.pathname === '/' ? '/index.html' : u.pathname));
  if (!fs.existsSync(p)) { a.statusCode = 404; return a.end(); }
  stuur(types[path.extname(p)] || 'text/plain', fs.readFileSync(p));
}).listen(POORT, () => console.log('http://localhost:' + POORT));
