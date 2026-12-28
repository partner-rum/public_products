/* Новогодняя тема витрины: ёлка из свечей графика и снег (выбор Руслана 06.12.2026).
   Сезон — 1 декабря – 14 января по Москве; вне сезона модуль ничего не делает, тег можно не снимать.

   На всех страницах: снег лежит под шапкой (header.nav).
   На главной:
     • снег идёт в верхней полосе (на телефоне — только на вводной), при прокрутке гаснет;
     • свечи фонового графика стоят в снежных шапках;
     • ёлка из свечей: огней столько, сколько дней декабря прошло, звезда зажигается 31-го.
       Компьютер (от 1100px) — справа в герое на месте телефона «События»;
       телефон — кружок в историях, по тапу открытка во весь экран;
     • на панели вкладок телефона лежит снег.
   Проверка на localhost: ?nyday=12-31 (день, пусто — сброс), ?nycard=1 (сразу открыть открытку). */
(function () {
  "use strict";
  var w = window, d = document, de = d.documentElement;
  if (w.__soNy) return;
  w.__soNy = 1;

  var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  var q;
  try { q = new URLSearchParams(location.search); } catch (e) { q = { get: function () { return null; } }; }

  // ── Дата по Москве ─────────────────────────────────────────────────────────
  var now = new Date(Date.now() + 3 * 3600 * 1000);
  var M = now.getUTCMonth() + 1, D = now.getUTCDate();
  var NEXT = now.getUTCFullYear() + (M === 12 ? 1 : 0);     // год, который встречаем
  if (LOCAL) {
    try {
      var qd = q.get("nyday");
      if (qd !== null) { if (qd) sessionStorage.setItem("so_ny_day", qd); else sessionStorage.removeItem("so_ny_day"); }
      var sd = /^(\d\d)-(\d\d)$/.exec(sessionStorage.getItem("so_ny_day") || "");
      if (sd) { M = +sd[1]; D = +sd[2]; }
    } catch (e) {}
  }
  if (!(M === 12 || (M === 1 && D <= 14))) return;
  var LIT = M === 12 ? D : 31;                 // огней на ёлке — по одному за день декабря
  var STAR = M === 1 || D === 31;              // звезда зажигается 31 декабря
  var LEFT = M === 12 ? 32 - D : 0;            // дней до Нового года

  var REDUCE = w.matchMedia && w.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var HOME = !!d.getElementById("tg-app");     // главная: у неё есть телефонные вкладки
  function phone() { return de.classList.contains("tg-on"); }
  function homeView() {
    var v = d.querySelector("#tg-main > .tg-v");
    return !!v && v.getAttribute("data-v") === "home";
  }
  function pl(n, f) {
    var a = Math.abs(n) % 100, b = a % 10;
    return f[a > 10 && a < 20 ? 2 : b === 1 ? 0 : b > 1 && b < 5 ? 1 : 2];
  }

  var INK = "#F2F3F7", SAND = "#E9C49B", BLUE = "#7FA6EE";

  var css = d.createElement("style");
  css.textContent = [
    // снег
    ".ny-snow{position:fixed;left:0;right:0;top:0;width:100%;height:min(640px,82vh);z-index:0;pointer-events:none;",
    "-webkit-mask-image:linear-gradient(180deg,#000 52%,transparent);mask-image:linear-gradient(180deg,#000 52%,transparent);}",
    ".ny-eave{position:absolute;left:0;right:0;top:100%;height:9px;pointer-events:none;background-repeat:repeat-x;background-size:360px 9px;opacity:.92;}",
    ".ny-eave.up{top:auto;bottom:100%;height:7px;background-size:300px 7px;transform:scaleY(-1);}",
    // ёлка
    ".ny-tree{display:block;overflow:visible;}",
    ".ny-tree .cd,.ny-tree .lt,.ny-tree .sr{transform-box:fill-box;}",
    ".ny-tree .cd{transform-origin:50% 100%;}",
    ".ny-tree .lt,.ny-tree .sr{transform-origin:50% 50%;}",
    ".ny-tree.in .cd{animation:ny-grow .52s cubic-bezier(.16,1,.3,1) both;animation-delay:calc(var(--i)*24ms);}",
    ".ny-tree.in .dr{animation:ny-fade .5s ease-out both;animation-delay:.5s;}",
    ".ny-tree.in .lt{animation:ny-pop .42s cubic-bezier(.16,1,.3,1) both;animation-delay:calc(.6s + var(--j)*36ms);}",
    ".ny-tree.in .sr{animation:ny-pop .5s cubic-bezier(.16,1,.3,1) both;animation-delay:calc(.7s + var(--n)*36ms);}",
    ".ny-tree .tw{animation:ny-tw 3.4s ease-in-out infinite;animation-delay:calc(var(--j)*-.83s);}",
    "@keyframes ny-grow{from{transform:scaleY(.02);opacity:0}}",
    "@keyframes ny-pop{from{transform:scale(0);opacity:0}}",
    "@keyframes ny-fade{from{opacity:0}}",
    "@keyframes ny-tw{0%,100%{opacity:1}50%{opacity:.42}}",
    ".ny-hero{position:absolute;right:28px;bottom:6px;z-index:2;display:none;align-items:flex-end;gap:24px;pointer-events:none;}",
    ".ny-hero::before{content:'';position:absolute;inset:-34px -40px -22px -50px;z-index:-1;background:radial-gradient(closest-side,rgba(25,26,47,.95) 58%,rgba(25,26,47,0));}",
    ".ny-tb{position:relative;flex:none;width:246px;}",
    ".ny-tb .ny-tree{width:100%;height:auto;}",
    ".ny-fl{position:absolute;pointer-events:none;}",
    ".ny-tb .ny-fl{left:-44px;top:-30px;width:calc(100% + 84px);height:calc(100% + 38px);",
    "-webkit-mask-image:linear-gradient(180deg,transparent,#000 16%,#000 84%,transparent);mask-image:linear-gradient(180deg,transparent,#000 16%,#000 84%,transparent);}",
    ".ny-cap{width:214px;margin:0;padding-bottom:30px;text-align:right;font-family:Onest,system-ui,sans-serif;font-size:.8125rem;line-height:1.5;color:rgba(242,243,247,.66);}",
    ".ny-cap b{display:block;margin-bottom:6px;font-family:Montserrat,sans-serif;font-weight:500;font-size:1.25rem;line-height:1.2;letter-spacing:-.01em;color:#F2F3F7;}",
    ".ny-cap .m{display:block;margin-top:8px;color:#F2F3F7;}",
    ".ny-cap i{font-style:normal;font-family:'JetBrains Mono',monospace;color:#F2F3F7;}",
    "@media (min-width:1100px){html.ny-on:not(.tg-on) .ny-hero{display:flex;}html.ny-on:not(.tg-on) .hero .hev{display:none;}}",
    "@media (max-width:1279px){.ny-cap{display:none;}}",
    // кружок в историях и открытка на телефоне
    ".ny-st .st-ring{background:conic-gradient(from 200deg,#E9C49B,#F2F3F7,#6CCB98,#E9C49B,#F2F3F7,#E9C49B);}",
    ".ny-cin{display:flex;align-items:center;justify-content:center;width:100%;height:100%;border-radius:50%;background:#22243B;}",
    ".ny-cin svg{width:34px;height:auto;}",
    ".ny-card{position:fixed;inset:0;z-index:99000;display:flex;flex-direction:column;background:#191A2F;color:#F2F3F7;opacity:0;transition:opacity .2s;",
    "padding:calc(10px + env(safe-area-inset-top)) 22px calc(22px + env(safe-area-inset-bottom));font-family:Onest,system-ui,sans-serif;overflow-y:auto;}",
    ".ny-card.on{opacity:1;}",
    ".ny-card:focus{outline:none;}",
    ".ny-card>.ny-fl{left:0;top:0;width:100%;height:100%;z-index:0;}",
    ".ny-x{position:relative;z-index:1;align-self:flex-end;flex:none;width:44px;height:44px;margin-right:-10px;border:0;background:none;color:rgba(242,243,247,.7);cursor:pointer;display:flex;align-items:center;justify-content:center;-webkit-tap-highlight-color:transparent;}",
    ".ny-card-in{position:relative;z-index:1;flex:1;display:flex;flex-direction:column;justify-content:center;max-width:420px;width:100%;margin:0 auto;}",
    ".ny-card .ny-tree{width:min(64vw,250px);height:auto;margin:0 auto 26px;}",
    ".ny-card h2{margin:0;font-family:Montserrat,sans-serif;font-weight:500;font-size:30px;line-height:1.12;letter-spacing:-.01em;}",
    ".ny-card .l1{margin:10px 0 0;font-size:17px;line-height:1.45;color:#F2F3F7;}",
    ".ny-card .l2{margin:14px 0 0;font-size:14.5px;line-height:1.5;color:rgba(242,243,247,.66);}",
    ".ny-card .l2 i{font-style:normal;font-family:'JetBrains Mono',monospace;color:#F2F3F7;}",
    ".ny-cta{flex:none;display:flex;align-items:center;justify-content:center;gap:8px;height:52px;margin-top:26px;border-radius:2px;background:#F06E08;color:#191A2F !important;font-weight:600;font-size:15.5px;text-decoration:none;}",
    "@media (max-height:640px){.ny-card .ny-tree{width:min(46vw,170px);margin-bottom:14px;}.ny-card h2{font-size:25px;}.ny-card .l1{font-size:15.5px;margin-top:6px;}.ny-card .l2{font-size:13.5px;margin-top:8px;}.ny-card .ny-cta{margin-top:16px;}}",
    "@media (prefers-reduced-motion:reduce){.ny-tree .tw{animation:none;}.ny-tree.in .cd,.ny-tree.in .dr,.ny-tree.in .lt,.ny-tree.in .sr{animation:none;}.ny-card{transition:none;}}"
  ].join("");
  d.head.appendChild(css);
  de.classList.add("ny-on");

  // Телефонные вкладки пересобирают вид целиком — всё, что мы в него поставили, возвращаем
  var tabFns = [];
  function watchTabs(fn) {
    tabFns.push(fn);
    if (tabFns.length > 1) return;
    var app = d.getElementById("tg-app");
    if (!app || !w.MutationObserver) return;
    var t = 0;
    new MutationObserver(function () {
      if (t) return;
      t = requestAnimationFrame(function () { t = 0; for (var i = 0; i < tabFns.length; i++) tabFns[i](); });
    }).observe(app, { childList: true, subtree: true });
  }

  // ── Снег: слои на canvas, один цикл на все ───────────────────────────────
  // live() отвечает, надо ли слою идти сейчас; цикл стоит, когда идти некому или вкладка скрыта.
  var layers = [], raf = 0, prev = 0;
  function mk(L, fresh) {
    var r = Math.random, z = r();
    return { x: r() * L.W, y: fresh ? -6 - r() * 40 : r() * L.H, r: 0.7 + z * z * 2.1, v: 13 + z * 30 + r() * 6,
      a: 0.22 + z * 0.55, ph: r() * 6.283, f: 0.25 + r() * 0.5, sw: 5 + r() * 13 };
  }
  function paint(L, dt, t) {
    var c = L.ctx;
    c.clearRect(0, 0, L.W, L.H);
    c.fillStyle = INK;
    for (var i = 0; i < L.fl.length; i++) {
      var p = L.fl[i];
      p.y += p.v * dt;
      p.x += Math.cos(t * p.f + p.ph) * p.sw * dt;
      if (p.y > L.H + 6) L.fl[i] = p = mk(L, true);
      if (p.x < -6) p.x += L.W + 12; else if (p.x > L.W + 6) p.x -= L.W + 12;
      c.globalAlpha = p.a;
      c.beginPath();
      c.arc(p.x, p.y, p.r, 0, 6.2832);
      c.fill();
    }
    c.globalAlpha = 1;
  }
  function sizeLayer(L) {
    var nw = L.cv.clientWidth, nh = L.cv.clientHeight;
    if (!nw || !nh || (nw === L.W && nh === L.H)) return;
    var dpr = Math.min(2, w.devicePixelRatio || 1);
    L.W = nw; L.H = nh;
    L.cv.width = Math.round(nw * dpr);
    L.cv.height = Math.round(nh * dpr);
    L.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var n = Math.round(Math.max(L.min, Math.min(L.max, nw / L.per)));
    while (L.fl.length < n) L.fl.push(mk(L, false));
    L.fl.length = n;
    paint(L, 0, 0);
  }
  function frame(ts) {
    raf = 0;
    if (d.hidden) return;
    var dt = Math.min(0.05, (ts - prev) / 1000), any = false;
    prev = ts;
    for (var i = layers.length - 1; i >= 0; i--) {
      var L = layers[i];
      if (!L.cv.isConnected) { layers.splice(i, 1); continue; }
      if (!L.W) sizeLayer(L);
      if (L.W && L.live()) { paint(L, dt, ts / 1000); any = true; }
    }
    if (any) raf = requestAnimationFrame(frame);
  }
  function kick() {
    for (var i = 0; i < layers.length; i++) if (layers[i].sync) layers[i].sync();
    if (REDUCE || raf || d.hidden || !layers.length) return;
    prev = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function addLayer(cv, o) {
    var ctx = cv.getContext && cv.getContext("2d");
    if (!ctx) return null;
    var L = { cv: cv, ctx: ctx, W: 0, H: 0, fl: [], per: o.per, min: o.min, max: o.max, live: o.live, sync: o.sync };
    layers.push(L);
    sizeLayer(L);
    if (!addLayer.on) {
      addLayer.on = 1;
      w.addEventListener("resize", function () { for (var i = 0; i < layers.length; i++) sizeLayer(layers[i]); kick(); });
      w.addEventListener("scroll", kick, { passive: true });
      d.addEventListener("visibilitychange", kick);
    }
    kick();
    return L;
  }
  function flakes(cls) {
    var cv = d.createElement("canvas");
    cv.className = cls;
    cv.setAttribute("aria-hidden", "true");
    return cv;
  }

  // Снег над героем главной: на телефоне только на вводной, при прокрутке гаснет
  function snow() {
    var cv = flakes("ny-snow");
    var bg = d.querySelector(".bg-market");
    if (bg && bg.parentNode) bg.parentNode.insertBefore(cv, bg.nextSibling);
    else d.body.insertBefore(cv, d.body.firstChild);
    function shown() { return !phone() || homeView(); }
    addLayer(cv, { per: 17, min: 34, max: 84,
      live: function () { return w.scrollY < 360 && shown(); },
      sync: function () {
        cv.style.visibility = shown() ? "" : "hidden";
        cv.style.opacity = String(Math.max(0, 1 - w.scrollY / 340));
      } });
    watchTabs(kick);
  }

  // Свечи фонового графика в снегу: шапочка на теле и точка на верхней тени
  function caps() {
    var st = d.getElementById("mk-stream");
    if (!st || !w.MutationObserver) return;
    var NS = "http://www.w3.org/2000/svg";
    function cap(g) {
      if (g.__ny || g.nodeType !== 1) return;
      g.__ny = 1;
      var r = g.querySelector("rect");
      if (!r || r.hasAttribute("transform")) return;        // ромб границы биржи — мимо
      var x = +r.getAttribute("x"), y = +r.getAttribute("y"), wd = +r.getAttribute("width");
      var c = d.createElementNS(NS, "rect");
      c.setAttribute("x", (x - 1.3).toFixed(1));
      c.setAttribute("y", (y - 1.8).toFixed(1));
      c.setAttribute("width", (wd + 2.6).toFixed(1));
      c.setAttribute("height", "3.4");
      c.setAttribute("rx", "1.7");
      c.setAttribute("fill", INK);
      g.appendChild(c);
      var l = g.querySelector("line");
      if (l) {
        var o = d.createElementNS(NS, "circle");
        o.setAttribute("cx", l.getAttribute("x1"));
        o.setAttribute("cy", (Math.min(+l.getAttribute("y1"), +l.getAttribute("y2")) - 0.4).toFixed(1));
        o.setAttribute("r", "1.5");
        o.setAttribute("fill", INK);
        g.appendChild(o);
      }
    }
    Array.prototype.forEach.call(st.children, cap);
    new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) Array.prototype.forEach.call(ms[i].addedNodes, cap);
    }).observe(st, { childList: true });
  }

  // Снег под шапкой страницы и на верхней кромке панели вкладок
  function eave() {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="9" viewBox="0 0 360 9" preserveAspectRatio="none"><path fill="' + INK +
      '" d="M0 0H360V3C344 3 338 6.4 322 6.4 304 6.4 298 2.6 274 2.6 252 2.6 244 8 220 8 196 8 190 3.4 164 3.4 142 3.4 134 6.8 112 6.8 90 6.8 82 2.4 58 2.4 34 2.4 24 3 0 3Z"/></svg>';
    var img = 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
    function put(host, up) {
      if (!host || host.querySelector(":scope > .ny-eave")) return;
      if (getComputedStyle(host).position === "static") return;    // не к чему привязать — не ставим
      var e = d.createElement("i");
      e.className = "ny-eave" + (up ? " up" : "");
      e.setAttribute("aria-hidden", "true");
      e.style.backgroundImage = img;
      host.appendChild(e);
    }
    function ensure() {
      put(d.querySelector("header.nav"), false);
      put(d.getElementById("tg-tb") || d.querySelector("nav.tb"), true);
    }
    ensure();
    if (HOME) watchTabs(ensure);
  }

  // ── Ёлка из свечей ─────────────────────────────────────────────────────────
  // Свечи графика по силуэту ели в три яруса, на ветках снег. Огней столько, сколько дней
  // декабря прошло; остальные места намечены точками. Звезда зажигается 31 декабря.
  function treeSVG(o) {
    var STAR_D = "M13 1 L15.6 10.4 L25 13 L15.6 15.6 L13 25 L10.4 15.6 L1 13 L10.4 10.4 Z";
    var CX = 150, STEP = 17, BODY = 9, GAP = 5;
    var TIERS = [[52, 138, 3.5], [104, 236, 5.5], [182, 336, 7.6]];
    var GREEN = ["#2F8A5E", "#3BA070", "#359466"];
    var seed = 2027;
    function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
    var body = "", pts = [], col = 0;
    for (var i = -7; i <= 7; i++, col++) {
      var ax = Math.abs(i), x = CX + i * STEP, segs = [], prevIn = false;
      for (var k = 0; k < TIERS.length; k++) {
        var T = TIERS[k];
        if (ax > T[2]) { prevIn = false; continue; }
        var top = T[0] + (T[1] - T[0]) * ax / T[2], open = true;
        if (prevIn && top <= TIERS[k - 1][1] + GAP) { top = TIERS[k - 1][1] + GAP; open = false; }
        if (T[1] - top < 6) top = T[1] - 6;
        segs.push([top, T[1], open]);          // open — над свечой небо: на неё ложится снег
        prevIn = true;
      }
      if (!segs.length) continue;
      var g = GREEN[(col * 7 + 3) % 3];
      var up = 5 + Math.round(rnd() * 6), dn = 3 + Math.round(rnd() * 4);
      var first = segs[0], last = segs[segs.length - 1];
      body += '<g class="cd" style="--i:' + col + '">' +
        '<line x1="' + x + '" y1="' + (first[0] - up).toFixed(1) + '" x2="' + x + '" y2="' + (last[1] + (i === 0 ? 0 : dn)).toFixed(1) + '" stroke="' + g + '" stroke-width="1.3"/>';
      for (var s = 0; s < segs.length; s++) {
        var a = segs[s];
        body += '<rect x="' + (x - BODY / 2) + '" y="' + a[0].toFixed(1) + '" width="' + BODY + '" height="' + (a[1] - a[0]).toFixed(1) + '" rx="1.5" fill="' + g + '"/>';
        if (a[2]) body += '<rect x="' + (x - BODY / 2 - 1.3) + '" y="' + (a[0] - 1.9).toFixed(1) + '" width="' + (BODY + 2.6) + '" height="3.6" rx="1.8" fill="' + INK + '"/>';
        for (var yy = a[0] + 10; yy <= a[1] - 7; yy += 23) pts.push([x, yy + (rnd() - 0.5) * 8]);
      }
      body += "</g>";
    }
    // 31 место под огни: тасуем, чтобы первые дни разошлись по всей ёлке
    for (var p = pts.length - 1; p > 0; p--) { var r = Math.floor(rnd() * (p + 1)); var tmp = pts[p]; pts[p] = pts[r]; pts[r] = tmp; }
    pts = pts.slice(0, 31);
    var LC = [SAND, INK, BLUE];
    var lights = "", defs = LC.map(function (c, n) {
      return '<radialGradient id="' + o.id + n + '"><stop offset="0" stop-color="' + c + '" stop-opacity=".55"/><stop offset="1" stop-color="' + c + '" stop-opacity="0"/></radialGradient>';
    }).join("");
    for (var j = 0; j < pts.length; j++) {
      var px = pts[j][0].toFixed(1), py = pts[j][1].toFixed(1);
      if (j < o.lit) {
        lights += '<g class="lt" style="--j:' + j + '"><g class="tw" style="--j:' + j + '"><circle cx="' + px + '" cy="' + py + '" r="11" fill="url(#' + o.id + (j % 3) + ')"/>' +
          '<circle cx="' + px + '" cy="' + py + '" r="4.4" fill="' + LC[j % 3] + '"/></g></g>';
      } else {
        lights += '<circle cx="' + px + '" cy="' + py + '" r="1.7" fill="rgba(242,243,247,.3)"/>';
      }
    }
    // Сдвиг и масштаб — на внешней группе: CSS-анимация transform перекрыла бы атрибут
    var star = '<g transform="translate(130.5 2) scale(1.5)"><g class="sr" style="--n:' + Math.min(o.lit, 31) + '">' +
      (o.star ? '<path d="' + STAR_D + '" fill="' + SAND + '"/>' : '<path d="' + STAR_D + '" fill="none" stroke="' + SAND + '" stroke-width="1.1" stroke-linejoin="round"/>') + "</g></g>";
    return '<svg class="ny-tree' + (o.cls ? " " + o.cls : "") + '" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 378" width="300" height="378" aria-hidden="true" focusable="false"><defs>' + defs + "</defs>" +
      '<rect class="cd" style="--i:7" x="145.5" y="341" width="9" height="28" rx="1.5" fill="#9D5821"/>' +
      body + lights + star +
      '<path class="dr" d="M22 373C60 373 84 363.5 116 363.5 138 363.5 150 366.5 168 365.5 198 364 226 373 278 373Z" fill="' + INK + '" opacity=".94"/></svg>';
  }
  function miniTree() {
    var s = '<svg viewBox="0 0 34 40" width="34" height="40" aria-hidden="true">', H = [10, 17, 24, 31, 24, 17, 10];
    for (var i = 0; i < 7; i++) {
      var x = 3.5 + i * 4.5;
      s += '<rect x="' + (x - 1.4) + '" y="' + (34 - H[i]) + '" width="2.8" height="' + H[i] + '" rx=".8" fill="' + (i % 2 ? "#3BA070" : "#2F8A5E") + '"/>' +
        '<rect x="' + (x - 1.9) + '" y="' + (33.2 - H[i]) + '" width="3.8" height="1.7" rx=".85" fill="' + INK + '"/>';
    }
    return s + '<rect x="15.6" y="34.6" width="2.8" height="4" rx=".8" fill="#9D5821"/><circle cx="12.5" cy="22" r="1.5" fill="' + SAND + '"/><circle cx="21.5" cy="27" r="1.5" fill="' + INK + '"/><circle cx="17" cy="14" r="1.5" fill="' + BLUE + '"/></svg>';
  }
  function words() {
    var jan = M === 1;
    var lit = "<i>" + LIT + "</i> " + pl(LIT, ["огонь", "огня", "огней"]);
    return {
      h: jan ? "С Новым годом!" : "С наступающим!",
      l1: "Уверенности в каждой сделке и в новом году.",
      l2: jan ? "На ёлке все огни декабря, звезда горит."
        : D === 31 ? "Все огни горят, звезда зажглась."
        : "На ёлке " + lit + ": по одному за каждый день декабря. Звезда зажжётся 31-го.",
      m: jan ? "" : D === 31 ? "Новый год уже сегодня ночью" : "До Нового года <i>" + LEFT + "</i> " + pl(LEFT, ["день", "дня", "дней"])
    };
  }
  function tree() {
    var T = words();
    // Компьютер: справа в герое, на месте телефона «События»; перед ёлкой идёт снег
    var hero = d.querySelector(".wrap .hero");
    if (hero) {
      var box = d.createElement("div");
      box.className = "ny-hero";
      box.innerHTML = '<p class="ny-cap"><b>' + T.h + "</b>" + T.l2 + (T.m ? '<span class="m">' + T.m + "</span>" : "") + "</p>" +
        '<div class="ny-tb">' + treeSVG({ id: "nyt-h", lit: LIT, star: STAR, cls: "in" }) + "</div>";
      hero.appendChild(box);
      var tb = box.querySelector(".ny-tb"), hcv = flakes("ny-fl");
      tb.appendChild(hcv);
      addLayer(hcv, { per: 19, min: 10, max: 22, live: function () { return !phone() && w.innerWidth >= 1100 && w.scrollY < 420; } });
    }
    // Телефон: кружок в историях, по тапу — открытка во весь экран
    var circle = null, card = null, opener = null;
    function ensure() {
      if (!phone()) return;
      var row = d.querySelector("#tg-app .st-row");
      if (!row) return;
      if (!circle) {
        circle = d.createElement("button");
        circle.type = "button";
        circle.className = "st-c ny-st";
        circle.setAttribute("role", "listitem");
        circle.setAttribute("aria-label", "Новогодняя открытка");
        circle.innerHTML = '<span class="st-ring"><span class="st-in ny-cin">' + miniTree() + '</span></span><span class="t">' + NEXT + "</span>";
        circle.addEventListener("click", function () { open(circle); });
      }
      if (row.firstChild !== circle) row.insertBefore(circle, row.firstChild);
    }
    function close(viaBack) {
      if (!card) return;
      var c = card;
      card = null;
      c.classList.remove("on");
      setTimeout(function () { c.remove(); }, 220);
      d.removeEventListener("keydown", onKey);
      w.removeEventListener("popstate", onPop);
      if (!viaBack && history.state && history.state.ny) history.back();
      if (opener && opener.focus) opener.focus();
    }
    function onKey(e) {
      if (e.key === "Escape") { close(); return; }
      if (e.key !== "Tab" || !card) return;
      var f = card.querySelectorAll("button, a[href]");
      if (!f.length) return;
      var a = f[0], b = f[f.length - 1];
      if (e.shiftKey && (d.activeElement === a || d.activeElement === card)) { e.preventDefault(); b.focus(); }
      else if (!e.shiftKey && d.activeElement === b) { e.preventDefault(); a.focus(); }
    }
    function onPop() { close(true); }
    function open(from) {
      if (card) return;
      opener = from;
      card = d.createElement("div");
      card.className = "ny-card";
      card.setAttribute("role", "dialog");
      card.setAttribute("aria-modal", "true");
      card.setAttribute("aria-label", T.h);
      card.tabIndex = -1;
      card.innerHTML = '<button class="ny-x" type="button" aria-label="Закрыть"><svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true"><path d="M6 6 L16 16 M16 6 L6 16" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></button>' +
        '<div class="ny-card-in">' + treeSVG({ id: "nyt-c", lit: LIT, star: STAR, cls: "in" }) +
        "<h2>" + T.h + '</h2><p class="l1">' + T.l1 + '</p><p class="l2">' + T.l2 + (T.m ? " " + T.m + "." : "") + "</p>" +
        '<a class="ny-cta" href="board.html">Смотреть продукты<svg width="16" height="16" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3.46 10.54 L10.54 3.46 M4.88 3.46 H10.54 V9.12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></a></div>';
      var ccv = flakes("ny-fl");
      card.insertBefore(ccv, card.firstChild);
      d.body.appendChild(card);
      addLayer(ccv, { per: 11, min: 24, max: 46, live: function () { return !!card; } });
      card.querySelector(".ny-x").addEventListener("click", function () { close(); });
      card.querySelector(".ny-cta").addEventListener("click", function (e) {
        var tab = d.querySelector('#tg-tb [data-t="prod"]');
        if (!tab) return;                       // вкладок нет — обычный переход на доску
        e.preventDefault();
        close();
        setTimeout(function () { tab.click(); }, 60);
      });
      try { history.pushState({ ny: 1 }, ""); } catch (e) {}
      d.addEventListener("keydown", onKey);
      w.addEventListener("popstate", onPop);
      requestAnimationFrame(function () { if (card) { card.classList.add("on"); card.focus({ preventScroll: true }); } });
    }
    ensure();
    watchTabs(ensure);
    if (LOCAL && q.get("nycard") === "1") setTimeout(function () { if (phone()) open(circle); }, 400);
  }

  eave();
  if (HOME) { snow(); caps(); tree(); }
})();
