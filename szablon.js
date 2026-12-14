/* Szablon ubrań Robloxa (koszula i spodnie, 585 × 559 px) z rysunku postaci z przodu i, gdy jest, z tyłu.
 * Bez DOM: działa w przeglądarce i w node (testy). Obraz to { width, height, data: Uint8ClampedArray RGBA }. */
(function (glob) {
  'use strict';
  const SZER = 585, WYS = 559;
  // Pola zmierzone skryptem z oficjalnego szablonu (Template-Shirts-R15.png i Template-Pants-R15.png, 19.11.2026): [x, y, szer, wys].
  // Spodnie mają ten sam układ: pola rąk to nogi.
  const POLA = {
    tulow: { U: [231, 8, 128, 64], R: [165, 74, 64, 128], F: [231, 74, 128, 128], L: [361, 74, 64, 128], B: [427, 74, 128, 128], D: [231, 204, 128, 64] },
    prawa: { U: [217, 289, 64, 64], L: [19, 355, 64, 128], B: [85, 355, 64, 128], R: [151, 355, 64, 128], F: [217, 355, 64, 128], D: [217, 485, 64, 64] },
    lewa: { U: [308, 289, 64, 64], F: [308, 355, 64, 128], L: [374, 355, 64, 128], B: [440, 355, 64, 128], R: [506, 355, 64, 128], D: [308, 485, 64, 64] }
  };
  // Rama postaci: 4 × 5 kratek po 64 px (głowa 1, tułów 2, nogi 2), jak klockowy awatar Robloxa.
  // Z przodu prawa ręka postaci stoi po lewej stronie obrazka, z tyłu po prawej.
  const KRATKA = 64, RAMA_SZER = 4 * KRATKA, RAMA_WYS = 5 * KRATKA;
  const PRZOD = { tulow: [64, 64, 128, 128], prawaReka: [0, 64, 64, 128], lewaReka: [192, 64, 64, 128], prawaNoga: [64, 192, 64, 128], lewaNoga: [128, 192, 64, 128] };
  const TYL = { tulow: [64, 64, 128, 128], prawaReka: [192, 64, 64, 128], lewaReka: [0, 64, 64, 128], prawaNoga: [128, 192, 64, 128], lewaNoga: [64, 192, 64, 128] };
  const GLOWA = [88, 0, 80, 64]; // tylko podpowiedź na ekranie: głowę daje awatar, nie ubranie
  const PAS = [3, 16]; // kolor krawędzi brany kilka pikseli w głąb, żeby czarny kontur nie robił czarnych boków

  function obraz(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }

  function wytnij(o, [x, y, w, h]) {
    const z = obraz(w, h);
    for (let r = 0; r < h; r++) {
      const zr = y + r;
      for (let c = 0; c < w; c++) {
        const zc = x + c;
        if (zr < 0 || zc < 0 || zr >= o.height || zc >= o.width) continue;
        const i = (zr * o.width + zc) * 4, j = (r * w + c) * 4;
        z.data[j] = o.data[i]; z.data[j + 1] = o.data[i + 1]; z.data[j + 2] = o.data[i + 2]; z.data[j + 3] = o.data[i + 3];
      }
    }
    return z;
  }

  function wklej(cel, o, x, y) {
    for (let r = 0; r < o.height; r++) {
      const i = ((y + r) * cel.width + x) * 4;
      cel.data.set(o.data.subarray(r * o.width * 4, (r + 1) * o.width * 4), i);
    }
  }

  function mediana(lista) {
    // lista kolorów [r, g, b, a]; liczą się tylko kryjące piksele, a gdy jest ich mniej niż połowa, wynik jest przezroczysty
    const kryjace = lista.filter(p => p[3] >= 128);
    if (kryjace.length * 2 < lista.length || !kryjace.length) return [0, 0, 0, 0];
    const k = n => kryjace.map(p => p[n]).sort((a, b) => a - b)[kryjace.length >> 1];
    return [k(0), k(1), k(2), 255];
  }

  function piksel(o, c, r) { const i = (r * o.width + c) * 4; return [o.data[i], o.data[i + 1], o.data[i + 2], o.data[i + 3]]; }

  function kolorGlowny(o) {
    const lista = [];
    for (let r = 0; r < o.height; r += 2) for (let c = 0; c < o.width; c += 2) lista.push(piksel(o, c, r));
    return mediana(lista);
  }

  function jednolity(w, h, k) {
    const z = obraz(w, h);
    for (let i = 0; i < w * h; i++) z.data.set(k, i * 4);
    return z;
  }

  // Kolory wzdłuż krawędzi ściany: 'lewa' i 'prawa' dają kolor na każdy wiersz, 'gora' i 'dol' na każdą kolumnę.
  function krawedz(o, bok) {
    const wynik = [];
    const pion = bok === 'lewa' || bok === 'prawa';
    const dl = pion ? o.height : o.width, gl = pion ? o.width : o.height;
    const od = Math.min(PAS[0], gl - 1), doo = Math.min(PAS[1], gl - 1);
    for (let n = 0; n < dl; n++) {
      const lista = [];
      for (let g = od; g <= doo; g++) {
        const c = pion ? (bok === 'lewa' ? g : o.width - 1 - g) : n;
        const r = pion ? n : (bok === 'gora' ? g : o.height - 1 - g);
        lista.push(piksel(o, c, r));
      }
      wynik.push(mediana(lista));
    }
    return wynik;
  }

  function miesz(a, b, t) {
    const aa = a[3] * (1 - t), bb = b[3] * t, al = aa + bb;
    if (al <= 0) return [0, 0, 0, 0];
    return [(a[0] * aa + b[0] * bb) / al, (a[1] * aa + b[1] * bb) / al, (a[2] * aa + b[2] * bb) / al, al];
  }

  // Bok bryły: lewa krawędź ma kolory „lewe”, prawa „prawe”, w środku przejście.
  function bokBryly(lewe, prawe, w, h) {
    const z = obraz(w, h);
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) z.data.set(miesz(lewe[r], prawe[r], (c + 0.5) / w).map(Math.round), (r * w + c) * 4);
    return z;
  }

  // Wieko bryły (góra albo dół): górna krawędź ma kolory „gorne”, dolna „dolne”.
  function wieko(gorne, dolne, w, h) {
    const z = obraz(w, h);
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) z.data.set(miesz(gorne[c], dolne[c], (r + 0.5) / h).map(Math.round), (r * w + c) * 4);
    return z;
  }

  // Sześć ścian jednej części ciała. Kolejność pól w szablonie: dla każdej części bok R styka się z tyłem po lewej
  // i z przodem po prawej, bok L z przodem po lewej i z tyłem po prawej. Wieko U styka się dołem z przodem, D górą.
  function sciany(F, B) {
    const d = KRATKA, w = F.width, h = F.height;
    return {
      F, B,
      R: bokBryly(krawedz(B, 'prawa'), krawedz(F, 'lewa'), d, h),
      L: bokBryly(krawedz(F, 'prawa'), krawedz(B, 'lewa'), d, h),
      U: wieko(krawedz(B, 'gora').reverse(), krawedz(F, 'gora'), w, d),
      D: wieko(krawedz(F, 'dol'), krawedz(B, 'dol').reverse(), w, d)
    };
  }

  function czesc(przod, tyl, nazwa) {
    const F = wytnij(przod, PRZOD[nazwa]);
    const B = tyl ? wytnij(tyl, TYL[nazwa]) : jednolity(F.width, F.height, kolorGlowny(F));
    return sciany(F, B);
  }

  function zapiszCzesc(szablon, pola, s) { for (const k of Object.keys(pola)) wklej(szablon, s[k], pola[k][0], pola[k][1]); }

  // Główna funkcja: rama z przodu (256 × 320) i rama z tyłu albo null.
  function zrobSzablony(przod, tyl) {
    const czesci = {};
    for (const n of Object.keys(PRZOD)) czesci[n] = czesc(przod, tyl, n);
    const koszula = obraz(SZER, WYS), spodnie = obraz(SZER, WYS);
    zapiszCzesc(koszula, POLA.tulow, czesci.tulow);
    zapiszCzesc(koszula, POLA.prawa, czesci.prawaReka);
    zapiszCzesc(koszula, POLA.lewa, czesci.lewaReka);
    zapiszCzesc(spodnie, POLA.tulow, czesci.tulow);
    zapiszCzesc(spodnie, POLA.prawa, czesci.prawaNoga);
    zapiszCzesc(spodnie, POLA.lewa, czesci.lewaNoga);
    return { koszula, spodnie };
  }

  // Białe tło, które dotyka brzegu obrazka, robi się przezroczyste. Biel w środku postaci (otoczona konturem) zostaje.
  function usunBialeTlo(o) {
    const w = o.width, h = o.height, d = new Uint8ClampedArray(o.data);
    const bialy = i => d[i + 3] < 16 || (d[i] >= 228 && d[i + 1] >= 228 && d[i + 2] >= 228 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) <= 24);
    const byl = new Uint8Array(w * h), kolejka = new Int32Array(w * h);
    let pocz = 0, kon = 0;
    const dodaj = (c, r) => { const n = r * w + c; if (!byl[n] && bialy(n * 4)) { byl[n] = 1; kolejka[kon++] = n; } };
    for (let c = 0; c < w; c++) { dodaj(c, 0); dodaj(c, h - 1); }
    for (let r = 0; r < h; r++) { dodaj(0, r); dodaj(w - 1, r); }
    while (pocz < kon) {
      const n = kolejka[pocz++], c = n % w, r = (n - c) / w;
      d[n * 4 + 3] = 0;
      if (c > 0) dodaj(c - 1, r); if (c < w - 1) dodaj(c + 1, r);
      if (r > 0) dodaj(c, r - 1); if (r < h - 1) dodaj(c, r + 1);
    }
    return { width: w, height: h, data: d };
  }

  // Prostokąt kryjących pikseli: do ustawienia rysunku w ramie przy pierwszym otwarciu.
  function obrys(o) {
    let x0 = o.width, y0 = o.height, x1 = -1, y1 = -1;
    for (let r = 0; r < o.height; r++) for (let c = 0; c < o.width; c++) {
      if (o.data[(r * o.width + c) * 4 + 3] >= 128) { if (c < x0) x0 = c; if (c > x1) x1 = c; if (r < y0) y0 = r; if (r > y1) y1 = r; }
    }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  // Rysunek dopasowany do ramy: od czubka głowy do stóp, na środku.
  function dopasuj(o) {
    const b = obrys(o) || { x: 0, y: 0, w: o.width, h: o.height };
    const s = RAMA_WYS / b.h;
    return { x: RAMA_SZER / 2 - (b.x + b.w / 2) * s, y: -b.y * s, s };
  }

  // Rama bez przeglądarki (testy): piksel ramy bierze najbliższy piksel rysunku. W aplikacji robi to canvas.
  function naRame(o, u) {
    const z = obraz(RAMA_SZER, RAMA_WYS);
    for (let r = 0; r < RAMA_WYS; r++) for (let c = 0; c < RAMA_SZER; c++) {
      const ix = Math.floor((c + 0.5 - u.x) / u.s), iy = Math.floor((r + 0.5 - u.y) / u.s);
      if (ix < 0 || iy < 0 || ix >= o.width || iy >= o.height) continue;
      z.data.set(piksel(o, ix, iy), (r * RAMA_SZER + c) * 4);
    }
    return z;
  }

  const Szablon = { SZER, WYS, KRATKA, RAMA_SZER, RAMA_WYS, POLA, PRZOD, TYL, GLOWA, zrobSzablony, usunBialeTlo, obrys, dopasuj, naRame, wytnij };
  if (typeof module === 'object' && module.exports) module.exports = Szablon;
  else glob.Szablon = Szablon;
})(typeof globalThis !== 'undefined' ? globalThis : this);