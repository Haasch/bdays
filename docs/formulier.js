(function () {
  'use strict';
  var MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli',
    'augustus', 'september', 'oktober', 'november', 'december'];
  var URL_ = window.VERJAARDAGEN_URL || '';
  var MAX = 15;
  var $ = function (id) { return document.getElementById(id); };
  var begin = Date.now(), lijst = [], meldtijd = 0, vorige = { inhoud: '', id: '' };

  MAANDEN.forEach(function (m, n) { $('maand').add(new Option(m, n + 1)); });
  $('proef').hidden = !!URL_;

  function schoon(id) { return $(id).value.replace(/\s+/g, ' ').trim(); }
  function invoer() {
    var voor = schoon('voor'), achter = schoon('achter');
    return { voor: voor, achter: achter, naam: (voor + ' ' + achter).trim(), dag: $('dag').value.trim(),
      maand: $('maand').value, jaar: $('jaar').value.trim() };
  }
  function leeg(v) { return !v.naam && !v.dag && !v.maand && !v.jaar; }
  function bestaat(j, m, d) {
    var t = new Date(j, m - 1, d);
    return t.getFullYear() === j && t.getMonth() === m - 1 && t.getDate() === d;
  }
  var NAAM = /^['’]?\p{L}[\p{L}\p{M} .,'’()&-]*$/u;

  /** Een voorletter telt niet als achternaam. */
  function heeftAchternaam(achter) { return (achter.match(/\p{L}/gu) || []).length > 1; }

  function bekend() { return lijst.map(function (p) { return p.achter; }).reverse(); }

  // Keuzelijst met achternamen die al zijn ingevuld, zoals zoeksuggesties. Handig voor een gezin.
  function keuzelijst(id, bronnen) {
    var veld = $(id), tips = $('tip-' + id), actief = -1;
    function dicht() {
      tips.hidden = true; actief = -1;
      veld.setAttribute('aria-expanded', 'false');
      veld.removeAttribute('aria-activedescendant');
    }
    function kies(a) { veld.value = a; fout(null); teken(); dicht(); }
    function markeer(n) {
      actief = n;
      [].forEach.call(tips.children, function (o, k) { o.setAttribute('aria-selected', k === n); });
      if (n < 0) veld.removeAttribute('aria-activedescendant');
      else veld.setAttribute('aria-activedescendant', tips.children[n].id);
    }
    function open() {
      var nu = schoon(id).toLowerCase(), gezien = {};
      // Zoekt aan het begin van elk woord: "vr" vindt ook "de Vries".
      var namen = bronnen().filter(function (a) {
        var klein = a.toLowerCase(), nieuw = heeftAchternaam(a) && NAAM.test(a) && !gezien[klein] && klein !== nu && (' ' + klein).indexOf(' ' + nu) >= 0;
        gezien[klein] = true;
        return nieuw;
      }).slice(0, 4);
      dicht();
      tips.textContent = '';
      namen.forEach(function (a, n) {
        var o = maak('div', '', a);
        o.id = 'tip-' + id + '-' + n;
        o.setAttribute('role', 'option');
        o.setAttribute('aria-selected', 'false');
        o.onclick = function () { kies(a); };
        o.onpointermove = function (e) { if (e.pointerType === 'mouse' && actief !== n) markeer(n); };
        tips.append(o);
      });
      tips.hidden = !namen.length;
      veld.setAttribute('aria-expanded', String(!!namen.length));
    }
    tips.onmousedown = function (e) { e.preventDefault(); }; // het veld houdt de focus
    veld.addEventListener('input', open);
    // Bij een fout blijft de lijst dicht, anders valt hij over de melding.
    veld.addEventListener('focus', function () { if (!veld.hasAttribute('aria-invalid')) open(); });
    veld.addEventListener('click', function () { if (tips.hidden) open(); });
    veld.addEventListener('blur', dicht);
    document.addEventListener('pointerdown', function (e) { if (!veld.parentNode.contains(e.target)) dicht(); });
    veld.addEventListener('keydown', function (e) {
      var n = tips.children.length;
      if (e.isComposing) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (tips.hidden) { open(); n = tips.children.length; }
        if (tips.hidden) return;
        e.preventDefault();
        markeer(e.key === 'ArrowDown' ? (actief + 1) % n : (actief < 1 ? n : actief) - 1);
      } else if (e.key === 'Enter' && !tips.hidden && actief >= 0) {
        e.preventDefault(); kies(tips.children[actief].textContent);
      } else if (e.key === 'Escape' && !tips.hidden) { e.preventDefault(); dicht(); }
    });
  }

  /** Geeft null als het klopt, anders [veld, melding]. */
  function controleer(v) {
    if (!v.voor) return ['voor', 'Vul in wie er jarig is.'];
    if (!NAAM.test(v.voor)) return ['voor', 'Gebruik voor de naam alleen letters.'];
    if (v.achter && !NAAM.test(v.achter)) return ['achter', 'Gebruik voor de naam alleen letters.'];
    if (!heeftAchternaam(v.achter)) return ['achter', 'Vul ook de achternaam in, dan weet ik wie het is.'];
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

  function hoofdletter(t) { return t[0].toUpperCase() + t.slice(1); }

  /** Het kalenderblad naast het formulier, alleen zichtbaar op een breed scherm. */
  function kalender(v) {
    var nu = new Date();
    $('k-maand').textContent = hoofdletter(MAANDEN[(v.maand || nu.getMonth() + 1) - 1]);
    $('k-dag').textContent = /^\d{1,2}$/.test(v.dag) ? +v.dag : nu.getDate();
    $('k-naam').textContent = v.naam || 'Wie is er jarig?';
    $('k-leeftijd').textContent = leeftijd(v);
  }

  function teken() {
    var v = invoer(), l = leeftijd(v);
    // Met eigen suggesties laten we die van de browser weg, anders staan er twee lijsten.
    $('doorachter').autocomplete = v.achter || lijst.length ? 'off' : 'family-name';
    kalender(v);
    $('jaarhint').textContent = l ? v.naam + ' ' + l + '.' : 'Weet je het jaar niet of zeg je het liever niet? Laat het dan leeg.';
    bewaar();
  }

  function maak(soort, klas, tekst) {
    var n = document.createElement(soort);
    if (klas) n.className = klas;
    if (tekst) n.textContent = tekst;
    return n;
  }

  function tekenLijst() {
    $('lijst').textContent = '';
    $('lijst').hidden = !lijst.length;
    lijst.forEach(function (v, n) {
      var li = maak('li'), t = maak('div'), k = maak('button', 'weg'), l = leeftijd(v);
      t.append(maak('b', '', v.naam), maak('small', '', +v.dag + ' ' + MAANDEN[v.maand - 1] + (v.jaar ? ' ' + v.jaar : '') + (l ? ', ' + l : '')));
      k.type = 'button';
      k.setAttribute('aria-label', v.naam + ' weghalen');
      k.innerHTML = '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg>';
      k.onclick = function () { haalWeg(n); };
      var r = maak('span', 'rondje', v.naam.replace(/^['’]/, '')[0].toUpperCase());
      r.setAttribute('aria-hidden', 'true');
      li.append(r, t, k);
      $('lijst').append(li);
    });
  }

  function haalWeg(n) {
    var oud = lijst.slice(), weg = lijst[n];
    lijst.splice(n, 1); tekenLijst(); teken(); $('voor').focus({ preventScroll: true });
    var d = maak('div', '', ''), k = maak('button', '', 'Zet terug');
    k.type = 'button';
    k.onclick = function () { lijst = oud; tekenLijst(); teken(); meld(); };
    d.append(maak('span', '', weg.naam + ' is weggehaald.'), k);
    meld(d);
  }
  function meld(d) {
    clearTimeout(meldtijd);
    $('melding').textContent = '';
    if (d) { $('melding').append(d); meldtijd = setTimeout(meld, 8000); }
  }

  var PLEK = { voor: 'fout-naam', achter: 'fout-naam', dag: 'fout-datum', maand: 'fout-datum', jaar: 'fout-datum', doorvoor: 'fout-door', doorachter: 'fout-door', '': 'fout-algemeen' };
  function fout(f) {
    document.querySelectorAll('[aria-invalid]').forEach(function (n) { n.removeAttribute('aria-invalid'); });
    document.querySelectorAll('.fout').forEach(function (n) { n.textContent = ''; });
    if (f) $(PLEK[f[0]]).textContent = f[1];
    if (f && f[0]) { $(f[0]).setAttribute('aria-invalid', 'true'); $(f[0]).focus(); }
    return !!f;
  }
  function wis() { ['voor', 'achter', 'dag', 'maand', 'jaar'].forEach(function (id) { $(id).value = ''; }); }

  // Concept bewaren, zodat een herlaadde pagina niets kwijtraakt.
  function bewaar() {
    try { sessionStorage.setItem('concept2', JSON.stringify({ l: lijst, v: invoer(), d: [$('doorvoor').value, $('doorachter').value] })); } catch (e) {}
  }
  try {
    var c = JSON.parse(sessionStorage.getItem('concept2'));
    if (c) {
      lijst = c.l;
      ['voor', 'achter', 'dag', 'maand', 'jaar'].forEach(function (id) { $(id).value = c.v[id]; });
      $('doorvoor').value = c.d[0]; $('doorachter').value = c.d[1];
    }
  } catch (e) {}

  $('form').addEventListener('input', function () { fout(null); teken(); });

  $('nog').onclick = function () {
    var v = invoer();
    if (fout(controleer(v))) return;
    if (lijst.length >= MAX - 1) return fout(['', 'Verstuur deze eerst. Daarna kun je er meer invullen.']);
    meld();
    lijst.push(v);
    wis(); tekenLijst(); teken();
    $('voor').focus();
  };

  $('form').onsubmit = function (e) {
    e.preventDefault();
    var v = invoer(), alles = lijst.slice();
    if (!leeg(v) || !alles.length) {
      if (fout(controleer(v))) return;
      alles.push(v);
    }
    var voor = schoon('doorvoor'), achter = schoon('doorachter'), door = voor + ' ' + achter;
    if (!voor) return void fout(['doorvoor', 'Vul je eigen naam in.']);
    if (!NAAM.test(voor)) return void fout(['doorvoor', 'Gebruik voor je naam alleen letters.']);
    if (achter && !NAAM.test(achter)) return void fout(['doorachter', 'Gebruik voor je naam alleen letters.']);
    if (!heeftAchternaam(achter)) return void fout(['doorachter', 'Vul ook je achternaam in, dan weet ik wie je bent.']);
    fout(null);

    // Zelfde inhoud houdt hetzelfde id: opnieuw versturen geeft dan geen dubbele.
    var inhoud = JSON.stringify([door, alles]);
    if (inhoud !== vorige.inhoud) vorige = { inhoud: inhoud, id: crypto.randomUUID() };

    bezig(true);
    // De server weigert alles onder 2 seconden als bot. Een snelle bezoeker wacht dus even.
    new Promise(function (ok) { setTimeout(ok, Math.max(0, begin + 2100 - Date.now())); })
      .then(function () {
        return verstuur({ id: vorige.id, door: door,
          verjaardagen: alles.map(function (p) { return { naam: p.naam, dag: p.dag, maand: p.maand, jaar: p.jaar }; }), website: $('controle').value,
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
    if (ja) meld();
    $('stuur').textContent = ja ? 'Versturen...' : 'Versturen';
  }
  function klaar(alles) {
    $('klaartekst').textContent = 'Dank je wel, ' + (alles.length === 1 ? 'de verjaardag van ' + alles[0].naam + ' staat genoteerd!'
      : 'de ' + alles.length + ' verjaardagen staan genoteerd!');
    lijst = []; vorige = { inhoud: '', id: '' };
    wis(); tekenLijst(); teken();
    kalender(alles[alles.length - 1]);
    $('form').hidden = true;
    $('klaar').hidden = false;
    scrollTo(0, 0);
    $('klaartitel').focus({ preventScroll: true });
    Feest.vier();
  }
  $('opnieuw').onclick = function () {
    begin = Date.now();
    Feest.stop();
    $('klaar').hidden = true;
    $('form').hidden = false;
    teken();
    scrollTo(0, 0);
    $('voor').focus();
  };

  keuzelijst('achter', function () { return bekend().concat(schoon('doorachter')); });
  keuzelijst('doorachter', function () { return [schoon('achter')].concat(bekend()); });
  tekenLijst();
  teken();
})();
