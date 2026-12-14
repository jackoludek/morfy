/* Morfy: rysunek z ibis Paint zamienia się w koszulę i spodnie do Robloxa. Wszystko dzieje się na urządzeniu, bez sieci. */
(function () {
  'use strict';
  const S = window.Szablon;
  const J = () => window.JezykWygladu || {};
  const $ = (id) => document.getElementById(id);
  const W = S.RAMA_SZER, H = S.RAMA_WYS;
  const KRATKI = Object.values(S.PRZOD);

  const stan = { strona: 'przod', przod: null, tyl: null }; // strona: { obraz: canvas, blob, u: { x, y, s } }
  const historia = [], ponowienia = [];
  const plotno = $('plotno'), ramaEl = $('rama'), scena = $('scena'), postac = $('postac');
  const koszula = nowePlotno(S.SZER, S.WYS), spodnie = nowePlotno(S.SZER, S.WYS), robocze = nowePlotno(W, H);
  let obrot = -28, uklad = { k: 1, ox: 0, oy: 0 }, gest = null, pliki = null;

  function nowePlotno(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function kontekst(c) { return c.getContext('2d', { willReadFrequently: true }); }
  function barwa(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#8e8e93'; }
  function ogloszenie(t) { const o = $('ogloszenia'); o.textContent = ''; setTimeout(() => { o.textContent = t; }, 60); }
  function blobZ(c) { return new Promise((ok) => c.toBlob(ok, 'image/png')); }

  // ---------- Ctrl+Z i Ctrl+Y: każda operacja wie, jak się cofnąć i ponowić ----------
  function zrzut() {
    const k = (st) => st && { obraz: st.obraz, blob: st.blob, u: { ...st.u } };
    return { strona: stan.strona, przod: k(stan.przod), tyl: k(stan.tyl) };
  }
  function przywroc(z) {
    const k = (st) => st && { obraz: st.obraz, blob: st.blob, u: { ...st.u } };
    stan.strona = z.strona; stan.przod = k(z.przod); stan.tyl = k(z.tyl);
    poZmianie();
  }
  function operacja(przed, po) {
    const o = { przed, po, cofnij() { przywroc(this.przed); }, ponow() { przywroc(this.po); } };
    historia.push(o); if (historia.length > 100) historia.shift();
    ponowienia.length = 0;
    return o;
  }
  function dodajOperacje(o) { historia.push(o); if (historia.length > 100) historia.shift(); ponowienia.length = 0; }
  function cofnij() { const o = historia.pop(); if (!o) return false; o.cofnij(); ponowienia.push(o); return true; }
  function ponow() { const o = ponowienia.pop(); if (!o) return false; o.ponow(); historia.push(o); return true; }

  // ---------- rysunek z pliku ----------
  async function zPliku(blob) {
    let zrodlo;
    try { zrodlo = await createImageBitmap(blob); }
    catch (_) {
      zrodlo = await new Promise((ok, zle) => { const i = new Image(); i.onload = () => ok(i); i.onerror = zle; i.src = URL.createObjectURL(blob); });
    }
    const k = Math.min(1, 1600 / Math.max(zrodlo.width, zrodlo.height));
    const c = nowePlotno(Math.max(1, Math.round(zrodlo.width * k)), Math.max(1, Math.round(zrodlo.height * k)));
    const g = kontekst(c);
    g.drawImage(zrodlo, 0, 0, c.width, c.height);
    if (zrodlo.close) zrodlo.close();
    const bez = S.usunBialeTlo(g.getImageData(0, 0, c.width, c.height));
    g.putImageData(new ImageData(bez.data, c.width, c.height), 0, 0);
    return c;
  }
  // Rysunek na kartce do rysowania (proporcje 4:5) wypełnia ramę dokładnie. Inny: od czubka głowy do stóp, na środku.
  function dopasowanie(c) {
    if (Math.abs(c.width / c.height - W / H) < 0.03) { const s = H / c.height; return { x: (W - c.width * s) / 2, y: 0, s }; }
    return S.dopasuj(kontekst(c).getImageData(0, 0, c.width, c.height));
  }
  function ogranicz(s, obraz) { const s0 = H / obraz.height; return Math.min(s0 * 8, Math.max(s0 * 0.2, s)); }

  async function nowyRysunek(blob) {
    let obraz;
    try { obraz = await zPliku(blob); }
    catch (_) { blad('Tego pliku nie da się otworzyć. Wybierz obrazek z Galerii.'); return; }
    const przed = zrzut(), byl = !!stan[stan.strona];
    stan[stan.strona] = { obraz, blob: null, u: dopasowanie(obraz) };
    operacja(przed, zrzut());
    poZmianie();
    ogloszenie(stan.strona === 'przod' ? 'Rysunek z przodu jest w ramie, postać obok.' : 'Rysunek z tyłu jest w ramie.');
    if (byl && J().cofnij) J().cofnij(() => cofnij());
  }

  // ---------- rama: rysunek i kratki części ciała ----------
  function rysujRame() {
    const r = ramaEl.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = window.devicePixelRatio || 1, cw = Math.round(r.width * dpr), ch = Math.round(r.height * dpr);
    if (plotno.width !== cw || plotno.height !== ch) { plotno.width = cw; plotno.height = ch; }
    const k = Math.min(r.width / W, r.height / H) * 0.94;
    uklad = { k, ox: (r.width - W * k) / 2, oy: (r.height - H * k) / 2 };
    const g = plotno.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cw, ch);
    g.setTransform(dpr * k, 0, 0, dpr * k, dpr * uklad.ox, dpr * uklad.oy);
    g.fillStyle = barwa('--wz-tlo-drugie');
    for (const [x, y, w, h] of KRATKI) g.fillRect(x, y, w, h);
    const st = stan[stan.strona];
    if (st) {
      const { obraz, u } = st, dw = obraz.width * u.s, dh = obraz.height * u.s;
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.globalAlpha = 0.3; g.drawImage(obraz, u.x, u.y, dw, dh); g.globalAlpha = 1;
      g.save(); g.beginPath(); for (const [x, y, w, h] of KRATKI) g.rect(x, y, w, h); g.clip();
      g.drawImage(obraz, u.x, u.y, dw, dh); g.restore();
    }
    g.lineWidth = 1.5 / k; g.strokeStyle = barwa('--wz-obwodka-pola');
    for (const [x, y, w, h] of KRATKI) g.strokeRect(x, y, w, h);
    const [hx, hy, hw, hh] = S.GLOWA;
    g.globalAlpha = 0.85; g.fillStyle = barwa('--wz-tlo-drugie'); g.fillRect(hx, hy, hw, hh); g.globalAlpha = 1;
    g.setLineDash([4 / k, 4 / k]); g.strokeRect(hx, hy, hw, hh); g.setLineDash([]);
    g.fillStyle = barwa('--wz-tekst-drugi'); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `600 ${13 / k}px -apple-system, "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif`;
    g.fillText('głowa', hx + hw / 2, hy + hh / 2 - 9 / k);
    g.font = `400 ${13 / k}px -apple-system, "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif`;
    g.fillText('z Robloxa', hx + hw / 2, hy + hh / 2 + 9 / k);
  }

  // ---------- szablony koszuli i spodni ----------
  function ramaObrazu(st) {
    const g = kontekst(robocze);
    g.clearRect(0, 0, W, H); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(st.obraz, st.u.x, st.u.y, st.obraz.width * st.u.s, st.obraz.height * st.u.s);
    return g.getImageData(0, 0, W, H);
  }
  function przeliczTeraz() {
    for (const c of [koszula, spodnie]) kontekst(c).clearRect(0, 0, c.width, c.height);
    if (stan.przod) {
      const p = ramaObrazu(stan.przod), t = stan.tyl ? ramaObrazu(stan.tyl) : null;
      const z = S.zrobSzablony(p, t);
      kontekst(koszula).putImageData(new ImageData(z.koszula.data, S.SZER, S.WYS), 0, 0);
      kontekst(spodnie).putImageData(new ImageData(z.spodnie.data, S.SZER, S.WYS), 0, 0);
    }
    rysujPostac();
  }
  let czeka = 0, ostatnio = 0;
  function przelicz() {
    if (czeka) return;
    const za = gest ? Math.max(0, ostatnio + 120 - performance.now()) : 0;
    czeka = setTimeout(() => requestAnimationFrame(() => { czeka = 0; ostatnio = performance.now(); przeliczTeraz(); }), za);
  }
  // ---------- postać 3D: rzut prostokątny na jednym płótnie (1 kloc = u px) ----------
  // Ściana bryły w rzucie prostokątnym to równoległobok, więc jej obrazek kładzie się dokładnie przez setTransform.
  // Widać tylko ściany zwrócone do patrzącego, bryły maluje się od najdalszej. Wynik nie zależy od 3D przeglądarki.
  // Z przodu prawa ręka i noga postaci stoją po lewej stronie ekranu, jak u człowieka, który na nas patrzy.
  const CZESCI = [
    { w: 1.2, h: 1.2, d: 1.2, x: 0, y: -2.1, pola: null },
    { w: 2, h: 2, d: 1, x: 0, y: -0.5, z: 'koszula', pola: S.POLA.tulow },
    { w: 1, h: 2, d: 1, x: -1.5, y: -0.5, z: 'koszula', pola: S.POLA.prawa },
    { w: 1, h: 2, d: 1, x: 1.5, y: -0.5, z: 'koszula', pola: S.POLA.lewa },
    { w: 1, h: 2, d: 1, x: -0.5, y: 1.5, z: 'spodnie', pola: S.POLA.prawa },
    { w: 1, h: 2, d: 1, x: 0.5, y: 1.5, z: 'spodnie', pola: S.POLA.lewa }
  ];
  const SCIANY = ['F', 'B', 'L', 'R', 'U', 'D'];
  const SWIATLO = { F: 1, B: 0.9, L: 0.82, R: 0.82, U: 1.06, D: 0.7 };
  const NACHYLENIE = -12 * Math.PI / 180;
  const twarz = nowePlotno(64, 64);
  let rzut = { u: 1, sx: 0, sy: 0 }, animacja = 0, rysuje = 0;
  function rysujTwarz() {
    const g = twarz.getContext('2d');
    g.clearRect(0, 0, 64, 64); g.fillStyle = barwa('--twarz'); g.strokeStyle = g.fillStyle;
    g.beginPath(); g.ellipse(22, 26, 3.5, 5, 0, 0, Math.PI * 2); g.ellipse(42, 26, 3.5, 5, 0, 0, Math.PI * 2); g.fill();
    g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.arc(32, 36, 11, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
    rysujPostac();
  }
  // Rogi ścian: lewy górny, prawy górny i lewy dolny, tak jak ścianę widać z zewnątrz (te same strony co w szablonie Robloxa).
  function rogi(w, h, d) {
    const a = w / 2, b = h / 2, c = d / 2;
    return {
      F: [[-a, -b, c], [a, -b, c], [-a, b, c]], B: [[a, -b, -c], [-a, -b, -c], [a, b, -c]],
      R: [[-a, -b, -c], [-a, -b, c], [-a, b, -c]], L: [[a, -b, c], [a, -b, -c], [a, b, c]],
      U: [[-a, -b, -c], [a, -b, -c], [-a, -b, c]], D: [[-a, b, c], [a, b, c], [-a, b, -c]]
    };
  }
  function obracaj(x, y, z) {
    const t = obrot * Math.PI / 180, ct = Math.cos(t), st = Math.sin(t), cn = Math.cos(NACHYLENIE), sn = Math.sin(NACHYLENIE);
    const x1 = x * ct + z * st, z1 = -x * st + z * ct;
    return [x1, y * cn - z1 * sn, y * sn + z1 * cn];
  }
  function rysujPostac() {
    const r = postac.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = window.devicePixelRatio || 1, cw = Math.round(r.width * dpr), ch = Math.round(r.height * dpr);
    if (postac.width !== cw || postac.height !== ch) { postac.width = cw; postac.height = ch; }
    const g = postac.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cw, ch);
    const u = Math.max(8, Math.min(r.width / 4.8, r.height / 6));
    rzut = { u, sx: r.width / 2, sy: r.height / 2 + 0.1 * u };
    const cialo = barwa('--cialo');
    const bryly = CZESCI.map((c) => ({ c, z: obracaj(c.x * u, c.y * u, 0)[2] })).sort((p, q) => p.z - q.z);
    g.imageSmoothingEnabled = true;
    for (const { c } of bryly) {
      const r3 = rogi(c.w * u, c.h * u, c.d * u);
      for (const s of SCIANY) {
        const [p0, p1, p2] = r3[s].map(([x, y, z]) => obracaj(x + c.x * u, y + c.y * u, z));
        const e1 = [p1[0] - p0[0], p1[1] - p0[1]], e2 = [p2[0] - p0[0], p2[1] - p0[1]];
        if (e1[0] * e2[1] - e1[1] * e2[0] <= 0) continue; // ściana zwrócona tyłem
        const pole = c.pola && c.pola[s], tw = pole ? pole[2] : 64, th = pole ? pole[3] : 64;
        g.setTransform(dpr * e1[0] / tw, dpr * e1[1] / tw, dpr * e2[0] / th, dpr * e2[1] / th, dpr * (rzut.sx + p0[0]), dpr * (rzut.sy + p0[1]));
        // Pół piksela obrazka zapasu na brzegach, żeby między ścianami nie prześwitywało tło.
        g.fillStyle = cialo; g.fillRect(-0.5, -0.5, tw + 1, th + 1);
        if (pole && stan.przod) g.drawImage(c.z === 'koszula' ? koszula : spodnie, pole[0], pole[1], tw, th, -0.5, -0.5, tw + 1, th + 1);
        if (!pole && s === 'F') g.drawImage(twarz, 0, 0);
        const k = SWIATLO[s];
        if (k !== 1) { g.fillStyle = k < 1 ? `rgba(0, 0, 0, ${1 - k})` : `rgba(255, 255, 255, ${(k - 1) * 2})`; g.fillRect(-0.5, -0.5, tw + 1, th + 1); }
      }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  function rysujPozniej() { if (!rysuje) rysuje = requestAnimationFrame(() => { rysuje = 0; rysujPostac(); }); }
  // Obrót o pół koła w 450 ms; krzywa zbliżona do cubic-bezier(0.2, 0, 0, 1) z Wzornika.
  function obrocDo(cel) {
    cancelAnimationFrame(animacja);
    const od = obrot, t0 = performance.now();
    const krok = (t) => { const x = Math.min(1, (t - t0) / 450); obrot = od + (cel - od) * (1 - Math.pow(1 - x, 4)); rysujPostac(); if (x < 1) animacja = requestAnimationFrame(krok); };
    animacja = requestAnimationFrame(krok);
  }
  // ---------- gesty w ramie: jeden palec przesuwa, dwa powiększają ----------
  const palce = new Map();
  function punkt(x, y) { const r = ramaEl.getBoundingClientRect(); return { x: (x - r.left - uklad.ox) / uklad.k, y: (y - r.top - uklad.oy) / uklad.k }; }
  function poczatekGestu() { gest.u0 = { ...stan[stan.strona].u }; gest.p0 = [...palce.values()].map((q) => punkt(q.x, q.y)); }
  ramaEl.addEventListener('pointerdown', (e) => {
    if (!stan[stan.strona] || e.target.closest('button')) return;
    ramaEl.setPointerCapture(e.pointerId);
    palce.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!gest) gest = { przed: zrzut() };
    poczatekGestu();
  });
  ramaEl.addEventListener('pointermove', (e) => {
    if (!gest || !palce.has(e.pointerId)) return;
    palce.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const st = stan[stan.strona], p = [...palce.values()].slice(0, 2).map((q) => punkt(q.x, q.y)), u0 = gest.u0, p0 = gest.p0;
    if (p.length === 1 || p0.length < 2) {
      st.u = { x: u0.x + p[0].x - p0[0].x, y: u0.y + p[0].y - p0[0].y, s: u0.s };
    } else {
      const sr = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), odl = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
      const c0 = sr(p0[0], p0[1]), c1 = sr(p[0], p[1]);
      const s = ogranicz(u0.s * odl(p[0], p[1]) / (odl(p0[0], p0[1]) || 1), st.obraz);
      const ix = (c0.x - u0.x) / u0.s, iy = (c0.y - u0.y) / u0.s;
      st.u = { x: c1.x - ix * s, y: c1.y - iy * s, s };
    }
    rysujRame(); przelicz();
  });
  function koniecPalca(e) {
    if (!palce.delete(e.pointerId)) return;
    if (palce.size) { poczatekGestu(); return; }
    const przed = gest.przed; gest = null;
    const a = przed[stan.strona], b = stan[stan.strona];
    if (!a || !b || a.u.x !== b.u.x || a.u.y !== b.u.y || a.u.s !== b.u.s) operacja(przed, zrzut());
    poZmianie();
  }
  ramaEl.addEventListener('pointerup', koniecPalca);
  ramaEl.addEventListener('pointercancel', koniecPalca);
  let kolo = null, koloCzas = 0;
  ramaEl.addEventListener('wheel', (e) => {
    const st = stan[stan.strona]; if (!st) return;
    e.preventDefault();
    const przed = zrzut(), c = punkt(e.clientX, e.clientY), s = ogranicz(st.u.s * Math.exp(-e.deltaY * 0.0015), st.obraz);
    const ix = (c.x - st.u.x) / st.u.s, iy = (c.y - st.u.y) / st.u.s;
    st.u = { x: c.x - ix * s, y: c.y - iy * s, s };
    const teraz = performance.now();
    if (kolo && historia[historia.length - 1] === kolo && teraz - koloCzas < 700) kolo.po = zrzut(); else kolo = operacja(przed, zrzut());
    koloCzas = teraz; poZmianie();
  }, { passive: false });
  ramaEl.addEventListener('dblclick', () => { const st = stan[stan.strona]; if (!st) return; const przed = zrzut(); st.u = dopasowanie(st.obraz); operacja(przed, zrzut()); poZmianie(); });
  ramaEl.addEventListener('keydown', (e) => {
    const st = stan[stan.strona];
    if (!st || e.altKey || e.ctrlKey || e.metaKey) return;
    const krok = e.shiftKey ? 16 : 4; let u = { ...st.u };
    const skala = (m) => { const s = ogranicz(u.s * m, st.obraz), cx = W / 2, cy = H / 2; return { x: cx - (cx - u.x) / u.s * s, y: cy - (cy - u.y) / u.s * s, s }; };
    switch (e.key) {
      case 'ArrowLeft': u.x -= krok; break; case 'ArrowRight': u.x += krok; break;
      case 'ArrowUp': u.y -= krok; break; case 'ArrowDown': u.y += krok; break;
      case '+': case '=': u = skala(1.1); break; case '-': u = skala(1 / 1.1); break;
      case '0': u = dopasowanie(st.obraz); break;
      default: return;
    }
    e.preventDefault();
    const przed = zrzut(); st.u = u; operacja(przed, zrzut()); poZmianie();
  });

  // ---------- obrót postaci palcem albo kółkiem ----------
  scena.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    cancelAnimationFrame(animacja);
    const x0 = e.clientX, o0 = obrot; scena.setPointerCapture(e.pointerId);
    const ruch = (ev) => { if (ev.pointerId === e.pointerId) { obrot = o0 + (ev.clientX - x0) * 0.6; rysujPozniej(); } };
    const kon = (ev) => { if (ev.pointerId !== e.pointerId) return; scena.removeEventListener('pointermove', ruch); scena.removeEventListener('pointerup', kon); scena.removeEventListener('pointercancel', kon); };
    scena.addEventListener('pointermove', ruch); scena.addEventListener('pointerup', kon); scena.addEventListener('pointercancel', kon);
  });
  $('obroc').addEventListener('click', () => obrocDo(obrot + 180));
  // ---------- przyciski i podpowiedź ----------
  let bladDo = 0;
  function blad(t) { const p = $('podpowiedz'); clearTimeout(bladDo); p.textContent = t; p.classList.add('blad'); bladDo = setTimeout(() => { p.classList.remove('blad'); odswiez(); }, 6000); }
  function odswiez() {
    const st = stan[stan.strona], tyl = stan.strona === 'tyl';
    $('wybierz').querySelector('.t').textContent = st ? 'Inny rysunek' : (tyl ? 'Dodaj tył' : 'Wybierz rysunek');
    $('wybierz').classList.toggle('wz-pelny', !stan.przod);
    $('do-robloxa').classList.toggle('wz-pelny', !!stan.przod);
    $('do-robloxa').setAttribute('aria-disabled', String(!stan.przod));
    $('strona-przod').setAttribute('aria-pressed', String(!tyl));
    $('strona-tyl').setAttribute('aria-pressed', String(tyl));
    $('strona-tyl').setAttribute('aria-disabled', String(!stan.przod));
    $('usun-tyl').hidden = !(tyl && stan.tyl);
    const p = $('podpowiedz');
    if (p.classList.contains('blad')) return;
    p.textContent = !stan.przod ? 'Narysuj postać od głowy do stóp, z przodu. Najłatwiej na kartce do rysowania.'
      : tyl && !stan.tyl ? 'Tył nie jest konieczny. Bez niego plecy mają kolory przodu.'
      : 'Przesuń rysunek palcem. Dwoma palcami powiększysz go albo zmniejszysz.';
  }
  function poZmianie(zapis) { odswiez(); rysujRame(); przelicz(); if (zapis !== false) zapiszPozniej(); }
  function zmienStrone(n) {
    if (n === stan.strona || (n === 'tyl' && !stan.przod)) return;
    const przed = zrzut(); stan.strona = n; operacja(przed, zrzut()); poZmianie();
  }
  $('strona-przod').addEventListener('click', () => zmienStrone('przod'));
  $('strona-tyl').addEventListener('click', () => zmienStrone('tyl'));
  $('usun-tyl').addEventListener('click', () => {
    if (!stan.tyl) return;
    const przed = zrzut(); stan.tyl = null; operacja(przed, zrzut()); poZmianie();
    ogloszenie('Rysunek z tyłu usunięty.');
    if (J().cofnij) J().cofnij(() => cofnij());
  });
  $('wybierz').addEventListener('click', () => $('plik').click());
  $('plik').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) nowyRysunek(f); });
  $('do-robloxa').addEventListener('click', () => doRobloxa());
  $('kartka').addEventListener('click', () => kartka());
  $('zapisz').addEventListener('click', () => { if (pliki) udostepnij(pliki); });
  $('strona-tworcow').addEventListener('click', () => window.open('https://create.roblox.com/dashboard/creations', '_blank', 'noopener'));
  $('arkusz').addEventListener('wz-zamknij', () => { const m = document.querySelector('main'); m.inert = false; delete m.dataset.miernikWyjatek; odswiez(); });
  // ---------- Do Robloxa: dwa obrazki 585 × 559 px i trzy kroki ----------
  async function doRobloxa() {
    if (!stan.przod) { blad('Najpierw wybierz rysunek.'); return; }
    przeliczTeraz();
    const [k, s] = await Promise.all([blobZ(koszula), blobZ(spodnie)]);
    pliki = [new File([k], 'koszula.png', { type: 'image/png' }), new File([s], 'spodnie.png', { type: 'image/png' })];
    for (const [id, b] of [['podglad-koszula', k], ['podglad-spodnie', s]]) {
      const img = $(id); if (img.dataset.url) URL.revokeObjectURL(img.dataset.url);
      img.dataset.url = URL.createObjectURL(b); img.src = img.dataset.url;
    }
    await Promise.all(['podglad-koszula', 'podglad-spodnie'].map((id) => $(id).decode().catch(() => {})));
    const a = $('arkusz'); a._wroc = $('do-robloxa'); a.hidden = false;
    // Okno dialogowe: strona pod nim nieaktywna (także dla Miernika, bo jest zasłonięta), okno w całych pikselach.
    const m = document.querySelector('main'); m.inert = true; m.dataset.miernikWyjatek = 'zasłonięte oknem Do Robloxa';
    wyrownajArkusz();
    $('do-robloxa').classList.remove('wz-pelny'); // jeden niebieski przycisk na ekranie: teraz Zapisz w Zdjęciach
    $('zapisz').focus();
  }
  // Okno stoi na środku siatki, a przy szerokości 1133 px kolumny i wysokość treści są ułamkowe. Krawędzie zaokrąglone do pikseli
  // (najwyżej 0,5 px od linii siatki) dają krzyżyk i napisy w całych pikselach. Bez przejścia, żeby okno nie płynęło na miejsce.
  function wyrownajArkusz() {
    const a = $('arkusz'); if (a.hidden) return;
    a.style.transition = 'none';
    for (const w of ['inset', 'margin', 'left', 'top', 'width', 'height', 'translate']) a.style[w] = '';
    delete a.dataset.dx; delete a.dataset.dy;
    const r = a.getBoundingClientRect(), L = Math.round(r.left), R = Math.round(r.right), H = Math.ceil(r.height);
    Object.assign(a.style, { inset: 'auto', margin: '0', left: L + 'px', width: (R - L) + 'px', height: H + 'px', top: Math.round((innerHeight - H) / 2) + 'px' });
    void a.offsetWidth; a.style.transition = '';
  }  addEventListener('resize', () => requestAnimationFrame(wyrownajArkusz));
  async function udostepnij(lista) {    if (navigator.canShare && navigator.canShare({ files: lista })) {
      try { await navigator.share({ files: lista }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    for (const f of lista) {
      const a = document.createElement('a'), url = URL.createObjectURL(f);
      a.href = url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
  }
  // Kartka do rysowania: białe pola części ciała na jasnoszarym tle, 1024 × 1280 px. Obie barwy apka uznaje za tło,
  // więc niezamalowane miejsca znikają same, a w Robloxie widać tam kolor skóry.
  // Plik kartki powstaje przy starcie: Safari otwiera okno udostępniania tylko zaraz po stuknięciu, bez czekania na obrazek.
  let plikKartki = null;
  async function przygotujKartke() {
    const K = 4, c = nowePlotno(W * K, H * K), g = c.getContext('2d');
    g.fillStyle = '#e8e8ed'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#ffffff';
    for (const [x, y, w, h] of [...KRATKI, S.GLOWA]) g.fillRect(x * K + 3, y * K + 3, w * K - 6, h * K - 6);
    plikKartki = new File([await blobZ(c)], 'kartka do rysowania.png', { type: 'image/png' });
  }
  async function kartka() {
    if (!plikKartki) await przygotujKartke();
    udostepnij([plikKartki]);
  }

  // ---------- pamięć: rysunki zostają po zamknięciu apki ----------
  const BAZA = 'morfy', MAGAZYN = 'stan';
  function baza() {
    return new Promise((ok, zle) => {
      const r = indexedDB.open(BAZA, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(MAGAZYN);
      r.onsuccess = () => ok(r.result); r.onerror = () => zle(r.error);
    });
  }
  let zapisDo = 0;
  function zapiszPozniej() { clearTimeout(zapisDo); zapisDo = setTimeout(zapisz, 400); }
  async function zapisz() {
    try {
      for (const n of ['przod', 'tyl']) { const st = stan[n]; if (st && !st.blob) st.blob = await blobZ(st.obraz); }
      const wpis = { strona: stan.strona };
      // Same bajty, nie Blob: WebKit w sesji bez dysku (jak tryb prywatny Safari) odmawia zapisu Blob do IndexedDB.
      for (const n of ['przod', 'tyl']) wpis[n] = stan[n] && { bajty: await stan[n].blob.arrayBuffer(), u: stan[n].u };
      const db = await baza();
      await new Promise((ok, zle) => { const t = db.transaction(MAGAZYN, 'readwrite'); t.objectStore(MAGAZYN).put(wpis, 'teraz'); t.oncomplete = ok; t.onerror = () => zle(t.error); });
      db.close();
    } catch (_) { /* bez pamięci przeglądarki apka działa dalej, tylko nie pamięta */ }
  }
  async function wczytajZapisane() {
    try {
      const db = await baza();
      const wpis = await new Promise((ok) => { const r = db.transaction(MAGAZYN).objectStore(MAGAZYN).get('teraz'); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); });
      db.close();
      if (!wpis) return;
      for (const n of ['przod', 'tyl']) {
        const w = wpis[n]; if (!w || !(w.bajty || w.blob)) continue;
        const blob = w.blob || new Blob([w.bajty], { type: 'image/png' });
        stan[n] = { obraz: await zPliku(blob), blob, u: w.u };
      }
      stan.strona = wpis.strona === 'tyl' && stan.przod ? 'tyl' : 'przod';
    } catch (_) { /* pusta apka */ }
  }

  // ---------- klawiatura i przestawianie ----------
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { if (cofnij()) e.preventDefault(); }
    else if (k === 'y' || (k === 'z' && e.shiftKey)) { if (ponow()) e.preventDefault(); }
  });
  // Przestawienie przycisków też da się cofnąć: kolejność przed i po, zapisana tak samo jak w klockach Wzornika.
  const kolejnosc = (p) => [...p.children].map((c) => c.dataset.id);
  function ustawKolejnosc(p, ids) {
    for (const id of ids) { const c = [...p.children].find((x) => x.dataset.id === id); if (c) p.appendChild(c); }
    try { localStorage.setItem('wz-przestaw:' + p.getAttribute('data-przestaw'), JSON.stringify(ids)); } catch (_) {}
  }
  for (const p of [$('przyciski')]) {
    p._kolejnosc = kolejnosc(p);
    p.addEventListener('wz-przestaw', () => {
      const przed = p._kolejnosc, po = kolejnosc(p); p._kolejnosc = po;
      if (przed.join() === po.join()) return;
      dodajOperacje({ cofnij() { ustawKolejnosc(p, przed); p._kolejnosc = przed; }, ponow() { ustawKolejnosc(p, po); p._kolejnosc = po; } });
    });
  }

  // ---------- start ----------
  async function proba(q) {
    for (const [klucz, n] of [['proba', 'przod'], ['proba-tyl', 'tyl']]) {
      const p = q.get(klucz); if (!p) continue;
      const adres = new URL(p, location.href); if (adres.origin !== location.origin) continue;
      stan.strona = n; await nowyRysunek(await (await fetch(adres)).blob());
    }
    stan.strona = q.get('strona') === 'tyl' && stan.tyl ? 'tyl' : 'przod';
    poZmianie(false); przeliczTeraz();
    if (q.has('arkusz')) await doRobloxa();
  }
  async function start() {
    const q = new URLSearchParams(location.search);
    rysujTwarz();
    przygotujKartke();
    for (const p of [$('przyciski')]) { if (J().przywrocKolejnosc) J().przywrocKolejnosc(p); p._kolejnosc = kolejnosc(p); }
    if (q.has('proba')) await proba(q); else { await wczytajZapisane(); poZmianie(false); }
    new ResizeObserver(() => rysujRame()).observe(ramaEl);
    new ResizeObserver(() => rysujPostac()).observe(scena);
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { rysujRame(); rysujTwarz(); });
    if ('serviceWorker' in navigator && !q.has('proba') && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
    window.__morfy = { stan, koszula, spodnie, cofnij, ponow, przelicz: przeliczTeraz,
      obroc: (st) => { cancelAnimationFrame(animacja); obrot = st; rysujPostac(); },
      rzut: (x, y, z) => { const p = obracaj(x * rzut.u, y * rzut.u, z * rzut.u); return [rzut.sx + p[0], rzut.sy + p[1]]; } };
    document.documentElement.dataset.gotowe = '1';
  }
  start();
})();