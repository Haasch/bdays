// Slinger, taart en confetti. vierFeest() hoort bij het bedankscherm.
var KLEUR = ['#bba6ff', '#ffd54a', '#ffa3cf', '#8ee2b3', '#93d1ff'];
var VEER = 'cubic-bezier(.3,1.6,.5,1)';
var rust = matchMedia('(prefers-reduced-motion: reduce)');
var $ = function (id: string) { return document.getElementById(id)!; };
type Stuk = { x: number; y: number; vx: number; vy: number; wacht: number; t: number; leven: number; maat: number; vorm: number; kleur: string; hoek: number; draai: number; kantel: number; tempo: number };
var taart: HTMLElement, doek = $('confetti') as HTMLCanvasElement, g = doek.getContext('2d')!, stuks: Stuk[] = [], loop = 0, vorig = 0, timer = 0;

function slinger() {
  var w = document.documentElement.clientWidth, breed = w >= 760, bogen = breed ? 3 : 2, n = breed ? 9 : 5, b = w / bogen;
  var diep = breed ? 27 : 18, hoog = breed ? 38 : 28, half = Math.min(16, b / n * .34), vlag = '', lijn = 'M0 7';
  function y(x: number) { var t = (x % b) / b; return 7 + 4 * diep * t * (1 - t); }
  for (var i = 0; i < bogen * n; i++) {
    var x = (i + .5) * b / n;
    vlag += '<path fill="' + KLEUR[i % 5] + '" d="M' + (x - half) + ' ' + y(x - half) + 'L' + (x + half) + ' ' + y(x + half) + 'L' + x + ' ' + (y(x) + hoog) + 'z"/>';
  }
  for (var k = 0; k < bogen; k++) lijn += 'Q' + (k + .5) * b + ' ' + (7 + 2 * diep) + ' ' + (k + 1) * b + ' 7';
  $('slinger').innerHTML = vlag + '<path d="' + lijn + '" fill="none" stroke="#85858f" stroke-width="1.5"/>';
}

// De tekening is het stille eindbeeld. De beweging loopt daar alleen naartoe.
var TAART = '<svg viewBox="0 0 120 120"><rect x="12" y="102" width="96" height="6" rx="3" fill="#93d1ff"/>' +
  '<g class="laag"><path d="M22 102V80q0-6 6-6h64q6 0 6 6v22z" fill="#ffd54a"/><path d="M22 86V80q0-6 6-6h64q6 0 6 6v6q-6 7-12.7 0-6.3 7-12.7 0-6.3 7-12.6 0-6.3 7-12.7 0-6.3 7-12.6 0-6.4 7-12.7 0z" fill="#ffa3cf"/></g>' +
  '<g class="laag"><path d="M34 74V56q0-6 6-6h40q6 0 6 6v18z" fill="#bba6ff"/><path d="M34 61v-5q0-6 6-6h40q6 0 6 6v5q-6.5 6-13 0-6.5 6-13 0-6.5 6-13 0-6.5 6-13 0z" fill="#fff" stroke="#d5d5da" stroke-width=".75"/></g>' +
  ([[46, '#8ee2b3'], [60, '#ffa3cf'], [74, '#93d1ff']] as [number, string][]).map(function (k) {
    var x = k[0];
    return '<g class="kaars"><path d="M' + x + ' 32v-5" stroke="#85858f" stroke-width="1.8" stroke-linecap="round"/><rect x="' + (x - 2.5) + '" y="31" width="5" height="19" rx="1.5" fill="' + k[1] + '"/></g>' +
      '<path class="rook" opacity="0" d="M' + x + ' 24q-5-5 0-10t0-10" fill="none" stroke="#a5a5ae" stroke-width="2.6" stroke-linecap="round"/>' +
      '<path class="vlam" opacity="0" d="M' + x + ' 12q7 8 5 12a5 5 0 0 1-10 0q-2-4 5-12z" fill="#ffa62b"/>';
  }).join('') +
  '<g fill="none" stroke="#93d1ff" stroke-width="3" stroke-linecap="round">' + ['M-6 14h26q8 0 8-6t-6-5', 'M-14 23h40', 'M-4 32h20q7 0 7 5t-5 4'].map(function (d) {
    return '<path class="wind" opacity="0" d="' + d + '"/>'; }).join('') + '</g></svg>';

function alle(s: string) { return Array.from(taart.querySelectorAll<SVGElement>(s)); }
function beweeg(el: SVGElement, frames: Keyframe[], wacht: number, duur: number, soepel?: string) {
  el.animate(frames, { delay: wacht, duration: duur, fill: 'backwards', easing: soepel || 'ease-out' });
}

function blaasUit() {
  alle('.laag').forEach(function (l, i) {
    l.style.transformOrigin = '50% 100%';
    beweeg(l, [{ transform: 'translateY(-60px)', opacity: 0, easing: 'ease-in' }, { transform: 'none', opacity: 1, offset: .5 },
      { transform: 'scale(1.08,.82)', offset: .68 }, { transform: 'none' }], 50 + i * 200, 420);
  });
  alle('.kaars').forEach(function (k, i) {
    beweeg(k, [{ transform: 'translateY(-26px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 520 + i * 70, 220, VEER);
  });
  // Aansteken, buigen in de wind en van links naar rechts uitgaan.
  alle('.vlam').forEach(function (v, i) {
    var aan = 760 + i * 90, uit = 1830 + i * 150, duur = uit - aan + 160;
    function f(ms: number, t: string) { return { offset: ms / duur, transform: t, opacity: 1 }; }
    v.style.transformOrigin = '50% 100%';
    beweeg(v, [{ transform: 'scale(0)', opacity: 1 }, f(180, 'scale(1.15)'), f(300, 'scale(.92,1.1) rotate(-4deg)'), f(480, 'scale(1.05,.94) rotate(4deg)'),
      f(uit - aan - 260, 'scale(1)'), f(uit - aan, 'rotate(52deg) scale(1.05,1.15)'), { transform: 'rotate(74deg) scale(0)', opacity: 1 }], aan, duur, 'linear');
  });
  alle('.wind').forEach(function (w, i) {
    beweeg(w, [{ transform: 'translateX(-22px)', opacity: 0 }, { opacity: 1, offset: .3 }, { opacity: 1, offset: .6 }, { transform: 'translateX(62px)', opacity: 0 }], 1560 + i * 80, 640, 'ease-in-out');
  });
  alle('.rook').forEach(function (w, i) {
    beweeg(w, [{ transform: 'translateY(6px) scale(.5)', opacity: 0 }, { opacity: .9, offset: .25 }, { transform: 'translate(5px,-14px) scale(1.25)', opacity: 0 }], 1990 + i * 150, 1100);
  });
  timer = setTimeout(confetti, 2300);
}

function r(a: number, b: number) { return a + Math.random() * (b - a); }
function confetti() {
  for (var i = innerWidth > 760 ? 130 : 80; i > 0; i--) {
    stuks.push({ x: r(0, innerWidth), y: r(10, 40), vx: r(-40, 40), vy: r(20, 120), wacht: r(0, 1.1), t: 0, leven: r(2.2, 3.4), maat: r(5, 9),
      vorm: Math.random() * 3 | 0, kleur: KLEUR[Math.random() * 5 | 0], hoek: r(0, 6.3), draai: r(-7, 7), kantel: r(0, 6.3), tempo: r(6, 13) });
  }
  if (!loop) { vorig = performance.now(); loop = requestAnimationFrame(teken); }
}
function teken(tijd: number) {
  var dt = Math.max(0, Math.min(.034, (tijd - vorig) / 1000)), rem = Math.exp(-2.6 * dt);
  vorig = tijd;
  g.clearRect(0, 0, innerWidth, innerHeight);
  stuks = stuks.filter(function (p) { return p.t < p.leven && p.y < innerHeight + 30; });
  stuks.forEach(function (p) {
    if ((p.wacht -= dt) > 0) return;
    p.t += dt; p.vx *= rem; p.vy = p.vy * rem + 620 * dt;
    p.x += (p.vx + Math.sin(p.t * 4 + p.kantel) * 28) * dt; p.y += p.vy * dt; p.hoek += p.draai * dt;
    var m = p.maat;
    g.save(); g.translate(p.x, p.y); g.rotate(p.hoek); g.scale(1, Math.cos(p.kantel + p.t * p.tempo));
    g.globalAlpha = Math.max(0, Math.min(1, (p.leven - p.t) * 2.5)); g.fillStyle = p.kleur; g.beginPath();
    if (p.vorm === 0) { g.moveTo(-m, -m * .8); g.lineTo(m, -m * .8); g.lineTo(0, m * 1.1); }
    else if (p.vorm === 1) g.rect(-m * .45, -m, m * .9, m * 2);
    else g.arc(0, 0, m * .6, 0, 7);
    g.fill(); g.restore();
  });
  loop = stuks.length ? requestAnimationFrame(teken) : 0;
}

function maat() {
  var d = Math.min(2, devicePixelRatio || 1);
  doek.width = innerWidth * d; doek.height = innerHeight * d;
  g.setTransform(d, 0, 0, d, 0, 0);
  slinger();
}
export function startFeest() { addEventListener('resize', maat); maat(); }
export function stopFeest() { clearTimeout(timer); stuks = []; }
export function vierFeest(el: HTMLElement) {
  stopFeest();
  taart = el;
  taart.innerHTML = TAART;
  if (rust.matches) alle('.vlam').forEach(function (v) { v.setAttribute('opacity', '1'); });
  else blaasUit();
}
