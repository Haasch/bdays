(function () {
  'use strict';
  var MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli',
    'augustus', 'september', 'oktober', 'november', 'december'];
  var URL_ = window.VERJAARDAGEN_URL || '';
  var MAX = 15;
  var $ = function (id) { return document.getElementById(id); };
  var begin = Date.now(), lijst = [], vorige = { inhoud: '', id: '' };

  // Slinger
  var kleuren = ['#d62839', '#fff', '#1f5fbf'], vlaggen = '';
  for (var i = 0; i < 16; i++) {
    var y = function (x) { return 6 + 30 * Math.sin(Math.PI * ((x % 400) / 400)); };
    var x1 = i * 50 + 5, x2 = i * 50 + 45, y1 = y(x1), y2 = y(x2);
    vlaggen += '<path fill="' + kleuren[i % 3] + '" d="M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2 +
      'L' + (i * 50 + 25) + ' ' + ((y1 + y2) / 2 + 46) + 'z"/>';
  }
  document.querySelector('.slinger').innerHTML = vlaggen;

  MAANDEN.forEach(function (m, n) { $('maand').add(new Option(m, n + 1)); });
  $('proef').hidden = !!URL_;

  function invoer() {
    return { naam: $('naam').value.replace(/\s+/g, ' ').trim(), dag: $('dag').value.trim(),
      maand: $('maand').value, jaar: $('jaar').value.trim() };
  }
  function leeg(v) { return !v.naam && !v.dag && !v.maand && !v.jaar; }
  function bestaat(j, m, d) {
    var t = new Date(j, m - 1, d);
    return t.getFullYear() === j && t.getMonth() === m - 1 && t.getDate() === d;
  }
  var NAAM = /^['’]?\p{L}[\p{L}\p{M} .,'’()&-]*$/u;

  /** Geeft null als het klopt, anders [veld, melding]. */
  function controleer(v) {
    if (!v.naam) return ['naam', 'Vul in wie er jarig is.'];
    if (!NAAM.test(v.naam)) return ['naam', 'Gebruik voor de naam alleen letters.'];
    if (!/^\d{1,2}$/.test(v.dag)) return ['dag', 'Vul de dag in, bijvoorbeeld 14.'];
    if (!v.maand) return ['maand', 'Kies een maand.'];
    if (v.jaar && !/^\d{4}$/.test(v.jaar)) return ['jaar', 'Schrijf het jaar met vier cijfers, bijvoorbeeld 1985.'];
    if (!bestaat(v.jaar ? +v.jaar : 2000, +v.maand, +v.dag)) return ['dag', 'Deze datum bestaat niet. Klopt de dag?'];
    if (v.jaar && (+v.jaar < 1900 || new Date(+v.jaar, v.maand - 1, +v.dag) > new Date())) {
      return ['jaar', 'Dit geboortejaar klopt niet.'];
    }
    return null;
  }

  function leeftijd(v) {
    if (controleer(v) || !v.jaar) return '';
    var nu = new Date(), j = nu.getFullYear();
    if (new Date(j, v.maand - 1, +v.dag) < new Date(j, nu.getMonth(), nu.getDate())) j++;
    return j > +v.jaar ? 'wordt ' + (j - v.jaar) : '';
  }

  function teken() {
    var v = invoer(), m = MAANDEN[(v.maand || new Date().getMonth() + 1) - 1];
    $('maandkop').textContent = m[0].toUpperCase() + m.slice(1);
    $('r-dag').textContent = /^\d{1,2}$/.test(v.dag) ? +v.dag : '?';
    $('r-naam').textContent = v.naam || 'Wie is er jarig?';
    $('r-naam').className = v.naam ? '' : 'leeg';
    $('r-leeftijd').textContent = leeftijd(v);
    bewaar();
  }

  function tekenLijst() {
    $('lijst').textContent = '';
    lijst.forEach(function (v, n) {
      var li = document.createElement('li'), b = document.createElement('b'),
        s = document.createElement('span'), k = document.createElement('button');
      b.textContent = +v.dag + ' ' + MAANDEN[v.maand - 1].slice(0, 3);
      s.textContent = v.naam;
      k.type = 'button';
      k.textContent = 'Weghalen';
      k.setAttribute('aria-label', v.naam + ' weghalen');
      k.onclick = function () { lijst.splice(n, 1); tekenLijst(); teken(); $('naam').focus(); };
      li.append(b, s, k);
      $('lijst').append(li);
    });
  }

  function fout(f) {
    document.querySelectorAll('[aria-invalid]').forEach(function (n) { n.removeAttribute('aria-invalid'); });
    $('fout').textContent = f ? f[1] : '';
    if (f && f[0]) { $(f[0]).setAttribute('aria-invalid', 'true'); $(f[0]).focus(); }
    return !!f;
  }
  function wis() { ['naam', 'dag', 'maand', 'jaar'].forEach(function (id) { $(id).value = ''; }); }

  // Concept bewaren, zodat een herlaadde pagina niets kwijtraakt.
  function bewaar() {
    try { sessionStorage.setItem('concept', JSON.stringify({ l: lijst, v: invoer(), d: $('door').value })); } catch (e) {}
  }
  try {
    var c = JSON.parse(sessionStorage.getItem('concept'));
    if (c) {
      lijst = c.l;
      ['naam', 'dag', 'maand', 'jaar'].forEach(function (id) { $(id).value = c.v[id]; });
      $('door').value = c.d;
    }
  } catch (e) {}

  $('form').addEventListener('input', function () { if ($('fout').textContent) fout(null); teken(); });

  $('nog').onclick = function () {
    var v = invoer();
    if (fout(controleer(v))) return;
    if (lijst.length >= MAX - 1) return fout(['', 'Verstuur deze eerst. Daarna kun je er meer invullen.']);
    lijst.push(v);
    wis(); tekenLijst(); teken();
    $('naam').focus();
  };

  $('form').onsubmit = function (e) {
    e.preventDefault();
    var v = invoer(), alles = lijst.slice();
    if (!leeg(v) || !alles.length) {
      if (fout(controleer(v))) return;
      alles.push(v);
    }
    var door = $('door').value.replace(/\s+/g, ' ').trim();
    if (!door) return void fout(['door', 'Vul je eigen naam in.']);
    if (!NAAM.test(door)) return void fout(['door', 'Gebruik voor je naam alleen letters.']);
    fout(null);

    // Zelfde inhoud houdt hetzelfde id: opnieuw versturen geeft dan geen dubbele.
    var inhoud = JSON.stringify([door, alles]);
    if (inhoud !== vorige.inhoud) vorige = { inhoud: inhoud, id: crypto.randomUUID() };

    bezig(true);
    // De server weigert alles onder 2 seconden als bot. Een snelle bezoeker wacht dus even.
    new Promise(function (ok) { setTimeout(ok, Math.max(0, begin + 2100 - Date.now())); })
      .then(function () {
        return verstuur({ id: vorige.id, door: door, verjaardagen: alles, website: $('controle').value,
          duur: Date.now() - begin });
      })
      .then(function (r) {
        if (!r.ok) return fout(['', r.fout || 'Er ging iets mis. Probeer het later nog eens.']);
        klaar(alles);
      })
      .catch(function () { fout(['', 'Versturen lukte niet. Controleer je internet en probeer het opnieuw.']); })
      .then(function () { bezig(false); });
  };

  function verstuur(data) {
    if (!URL_) return new Promise(function (ok) { setTimeout(ok, 500, { ok: true }); });
    // text/plain voorkomt een CORS-preflight, die Apps Script niet beantwoordt.
    return fetch(URL_, { method: 'POST', credentials: 'omit', body: JSON.stringify(data),
      headers: { 'Content-Type': 'text/plain;charset=utf-8' } }).then(function (r) { return r.json(); });
  }
  function bezig(ja) {
    $('stuur').disabled = $('nog').disabled = ja;
    $('stuur').textContent = ja ? 'Versturen...' : 'Versturen';
  }
  function klaar(alles) {
    $('klaartekst').textContent = !URL_ ? 'Dit was een voorbeeld. Er is niets verstuurd.'
      : alles.length === 1 ? 'De verjaardag van ' + alles[0].naam + ' is binnen.'
        : 'De ' + alles.length + ' verjaardagen zijn binnen.';
    lijst = []; vorige = { inhoud: '', id: '' };
    wis(); tekenLijst(); teken();
    $('form').hidden = true;
    $('klaar').hidden = false;
    $('klaar').focus();
  }
  $('opnieuw').onclick = function () {
    begin = Date.now();
    $('klaar').hidden = true;
    $('form').hidden = false;
    $('naam').focus();
  };

  tekenLijst();
  teken();
})();
