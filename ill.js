// ill.js — серия иллюстраций «конструкции выплаты» (стенд 01.12.2026, пункт 7 разбора
// дизайна: иллюстрации серией в стиле лендингов, излом графика выплаты — фирменная
// диагональ). Стиль — как у обложек лендингов (media/crusoe-cover.svg и др.): тонкие
// светлые линии на тёмно-синем, сетка, земля со штриховкой, узлы-квадраты.
//
// Правило серии: линия — настоящая форма выплаты этого типа (схематичные параметры),
// оранжевым — только та её часть, где продукт зарабатывает; излом, с которого она
// начинается, отмечен оранжевым узлом. «Пол» защиты нарисован перекрытием на опорах,
// потолок — балкой со штриховкой, барьер — ограждением. У базовых бумаг (облигация,
// акция, индекс, сырьё, фьючерс, ЦФА) оранжевого нет: это не наши продукты.
// RumIll.svg(id) → строка SVG (viewBox 720×400), id — как у статей Библиотеки.
(function () {
  "use strict";
  var W = 720, H = 400, GY = 322, TOP = 70, XL = 70, XR = 650;
  var OR = "#F06E08", P = "rgba(242,243,247,", MONO = "font-family=\"JetBrains Mono, Consolas, monospace\"";
  var uid = 0;

  function f1(n) { return Math.round(n * 10) / 10; }
  function line(x1, y1, x2, y2, st, w, dash) {
    return '<line x1="' + f1(x1) + '" y1="' + f1(y1) + '" x2="' + f1(x2) + '" y2="' + f1(y2) + '" stroke="' + st + '" stroke-width="' + (w || 1) + '"' +
      (dash ? ' stroke-dasharray="' + dash + '"' : "") + ' stroke-linecap="square"/>';
  }
  function poly(pts, st, w, dash) {
    return '<path d="' + pts.map(function (p, i) { return (i ? "L" : "M") + f1(p[0]) + " " + f1(p[1]); }).join("") +
      '" fill="none" stroke="' + st + '" stroke-width="' + w + '" stroke-linejoin="round" stroke-linecap="round"' + (dash ? ' stroke-dasharray="' + dash + '"' : "") + "/>";
  }
  function txt(x, y, s, anchor, op, size) {
    return '<text x="' + f1(x) + '" y="' + f1(y) + '" fill="' + P + (op || 0.46) + ')" font-size="' + (size || 13) + '" ' + MONO +
      (anchor ? ' text-anchor="' + anchor + '"' : "") + ">" + s + "</text>";
  }
  // Узел: квадрат в квадрате, как на обложках лендингов
  function node(x, y, hot) {
    return '<rect x="' + f1(x - 7) + '" y="' + f1(y - 7) + '" width="14" height="14" fill="none" stroke="' + (hot ? OR : P + "0.5)") + '" stroke-width="1.2"/>' +
      '<rect x="' + f1(x - 3.5) + '" y="' + f1(y - 3.5) + '" width="7" height="7" fill="' + (hot ? OR : P + "0.7)") + '"/>';
  }
  // Земля: линия и штриховка под ней
  function ground() {
    var s = line(28, GY, 692, GY, P + "0.26)", 1.4);
    for (var x = 40; x < 692; x += 22) s += line(x, GY + 1, x - 10, GY + 11, P + "0.10)", 1);
    return s;
  }
  // Перекрытие на опорах — «пол» (защита капитала, тело автоколла)
  function slab(xa, xb, y, label) {
    var s = '<rect x="' + f1(xa) + '" y="' + f1(y) + '" width="' + f1(xb - xa) + '" height="9" fill="#191C3E" stroke="' + P + '0.34)" stroke-width="1.1"/>';
    for (var x = xa + 26; x < xb - 6; x += 52) {
      s += line(x, y + 9, x, GY, P + "0.18)", 1.1) + line(x - 9, GY, x + 9, GY, P + "0.26)", 1.1);
      s += line(x, y + 9, x + 26, (y + 9 + GY) / 2, P + "0.08)", 1) + line(x + 26, (y + 9 + GY) / 2, x + 52, y + 9, P + "0.08)", 1);
    }
    return s + (label ? txt(xa + 4, y - 10, label, "", 0.5) : "");
  }
  // Балка потолка со штриховкой сверху
  function ceil(xa, xb, y, label) {
    var s = line(xa, y - 2, xb, y - 2, P + "0.4)", 1.3);
    for (var x = xa + 8; x < xb; x += 12) s += line(x, y - 3, x + 8, y - 13, P + "0.16)", 1);
    return s + (label ? txt(xb - 4, y - 20, label, "end", 0.5) : "");
  }
  // Ограждение — барьер
  function fence(x, y, label, anchor) {
    var s = line(x, TOP - 18, x, GY, P + "0.42)", 1.2, "6 6");
    for (var yy = TOP; yy < GY; yy += 34) s += line(x - 5, yy, x + 5, yy, P + "0.3)", 1);
    return s + (label ? txt(anchor === "end" ? x - 10 : x + 10, y, label, anchor || "", 0.55) : "");
  }
  // Размерная линия по вертикали — «на сколько»
  function dimV(x, ya, yb, label, side) {
    var s = line(x, ya, x, yb, P + "0.32)", 1) + line(x - 5, ya, x + 5, ya, P + "0.32)", 1) + line(x - 5, yb, x + 5, yb, P + "0.32)", 1);
    return s + txt(side === "l" ? x - 10 : x + 10, (ya + yb) / 2 + 4, label, side === "l" ? "end" : "", 0.5, 12);
  }
  // Подпись деления под землёй
  function tick(x, label) { return line(x, GY, x, GY + 7, P + "0.4)", 1.2) + txt(x, GY + 26, label, "middle", 0.5, 12); }

  // Кадр: сетка с мягкими краями. Фон прозрачный — иллюстрация стоит на фоне страницы
  function frame(body, extraDefs) {
    var id = "ri" + (++uid);
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + " " + H + '" fill="none" role="img">' +
      "<defs>" +
        '<pattern id="' + id + 'g" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0H0V30" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="1"/></pattern>' +
        '<radialGradient id="' + id + 'f" cx="0.55" cy="0.5" r="0.62"><stop offset="0.55" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
        '<mask id="' + id + 'm"><rect width="' + W + '" height="' + H + '" fill="url(#' + id + 'f)"/></mask>' +
        '<pattern id="' + id + 'h" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke="rgba(242,243,247,0.16)" stroke-width="1.2"/></pattern>' +
        (extraDefs || "") +
      "</defs>" +
      '<rect width="' + W + '" height="' + H + '" fill="url(#' + id + 'g)" mask="url(#' + id + 'm)"/>' +
      body.replace(/HATCH/g, "url(#" + id + "h)") + "</svg>";
  }

  // Формы выплаты: x — уровень базового актива, % от старта; y — выплата, % номинала
  function scale(L0, L1, V0, V1) {
    return { x: function (l) { return XL + (l - L0) / (L1 - L0) * (XR - XL); },
             y: function (v) { return GY - (v - V0) / (V1 - V0) * (GY - TOP); } };
  }
  function curve(sc, f, a, b, n) {
    var pts = [];
    for (var i = 0; i <= (n || 80); i++) { var l = a + (b - a) * i / (n || 80); pts.push([sc.x(l), sc.y(f(l))]); }
    return pts;
  }
  // Убыток — штриховка между линией и ценой входа (там, где линия ниже входа)
  function lossArea(sc, f, a, b, entry) {
    var top = sc.y(entry), pts = curve(sc, f, a, b, 60);
    return '<path d="M' + f1(sc.x(a)) + " " + f1(top) + pts.map(function (p) { return "L" + f1(p[0]) + " " + f1(Math.max(p[1], top)); }).join("") +
      "L" + f1(sc.x(b)) + " " + f1(top) + 'Z" fill="HATCH"/>';
  }

  var D = {
    // ── Наши продукты ──
    protection: function () {
      var sc = scale(60, 175, 60, 165), f = function (l) { return 100 + Math.max(l - 100, 0) * 0.9; };
      return slab(28, 692, sc.y(100), "защита · 100% номинала") +
        poly(curve(sc, f, 60, 100, 2), P + "0.75)", 2.2) + poly(curve(sc, f, 100, 182, 2), OR, 2.8) +
        node(sc.x(100), sc.y(100), true) + txt(sc.x(152), sc.y(f(152)) - 18, "участие 90%", "end", 0.62) + tick(sc.x(100), "S₀");
    },
    discount: function () {
      // x — время от покупки до погашения: цена тянется к номиналу
      var sc = { x: function (t) { return XL + 70 + t * (XR - XL - 110); }, y: scale(0, 1, 40, 112).y };
      var pts = []; for (var i = 0; i <= 60; i++) { var t = i / 60; pts.push([sc.x(t), sc.y(100 / Math.pow(1.13, 3 * (1 - t)))]); }
      var xm = sc.x(1), y100 = sc.y(100);
      return line(28, y100, 692, y100, P + "0.3)", 1.1, "5 6") + txt(692, y100 - 10, "номинал 100%", "end", 0.5) +
        poly(pts, OR, 2.8) + node(pts[0][0], pts[0][1], false) + node(xm, y100, true) +
        line(xm, y100, xm, y100 - 74, P + "0.5)", 1.3) + '<path d="M' + f1(xm) + " " + f1(y100 - 74) + "L" + f1(xm + 34) + " " + f1(y100 - 64) + "L" + f1(xm) + " " + f1(y100 - 54) + 'Z" fill="' + OR + '" fill-opacity="0.85"/>' +
        dimV(pts[0][0] - 22, pts[0][1], y100, "дисконт", "l") + tick(pts[0][0], "покупка") + tick(xm, "погашение");
    },
    autocall: function () {
      var sc = scale(30, 150, 0, 140), B = 65, f = function (l) { return l >= B ? 100 : l; };
      var yC = sc.y(112);
      return lossArea(sc, f, 30, B, 100) + slab(sc.x(B), 692, sc.y(100), "") + fence(sc.x(B), sc.y(40), "барьер 65%") +
        poly(curve(sc, f, 30, B - 0.01, 2), P + "0.75)", 2.2) + line(sc.x(B), sc.y(B), sc.x(B), sc.y(100), P + "0.4)", 1.2, "3 4") +
        poly([[sc.x(B), sc.y(100)], [692, sc.y(100)]], OR, 2.8) +
        poly([[sc.x(B), yC], [sc.x(90), yC], [sc.x(90), yC - 14], [sc.x(115), yC - 14], [sc.x(115), yC - 28], [692, yC - 28]], OR, 1.6, "2 5") +
        txt(692, yC - 40, "купоны по датам наблюдений", "end", 0.55) + node(sc.x(B), sc.y(100), true) + tick(sc.x(100), "S₀");
    },
    revconv: function () {
      var sc = scale(40, 150, 30, 135), K = 100, C = 14, f = function (l) { return (l >= K ? 100 : l) + C; };
      return lossArea(sc, f, 40, K, 100) + line(28, sc.y(100), 692, sc.y(100), P + "0.3)", 1.1, "5 6") + txt(40, sc.y(100) + 22, "номинал 100%", "", 0.45) +
        poly(curve(sc, f, 40, K, 2), P + "0.75)", 2.2) + poly(curve(sc, f, K, 158, 2), OR, 2.8) +
        dimV(sc.x(132), sc.y(100), sc.y(100 + C), "купон", "r") + node(sc.x(K), sc.y(100 + C), true) + tick(sc.x(K), "K 100");
    },
    rcdigital: function () {
      var sc = scale(40, 150, 30, 140), K = 100, C = 28, f = function (l) { return l >= K ? 100 + C : l; };
      return lossArea(sc, f, 40, K, 100) + line(28, sc.y(100), 692, sc.y(100), P + "0.3)", 1.1, "5 6") +
        poly(curve(sc, f, 40, K - 0.01, 2), P + "0.75)", 2.2) + line(sc.x(K), sc.y(K), sc.x(K), sc.y(100 + C), OR, 2.8) +
        poly([[sc.x(K), sc.y(100 + C)], [692, sc.y(100 + C)]], OR, 2.8) +
        dimV(sc.x(132), sc.y(100), sc.y(100 + C), "купон за срок", "r") + node(sc.x(K), sc.y(100 + C), true) + tick(sc.x(K), "K 100");
    },
    booster: function () {
      var sc = scale(60, 150, 55, 135), K2 = 110, cap = 100 + 1.75 * (K2 - 100),
        f = function (l) { return l < 100 ? l : Math.min(100 + 1.75 * (l - 100), cap); };
      return lossArea(sc, f, 60, 100, 100) + ceil(sc.x(K2), 692, sc.y(cap), "потолок") +
        poly(curve(sc, f, 60, 100, 2), P + "0.75)", 2.2) + poly(curve(sc, f, 100, K2, 2), OR, 2.8) +
        poly([[sc.x(K2), sc.y(cap)], [692, sc.y(cap)]], P + "0.75)", 2.2) +
        poly([[sc.x(100), sc.y(100)], [sc.x(124), sc.y(124)]], P + "0.28)", 1.2, "4 5") + txt(sc.x(124) + 6, sc.y(124) + 4, "1:1", "", 0.45) +
        txt(sc.x(104), sc.y(118), "×1,75", "end", 0.62) + node(sc.x(100), sc.y(100), true) + tick(sc.x(100), "S₀") + tick(sc.x(K2), "110");
    },
    digital: function () {
      var sc = scale(60, 160, -8, 62), K = 105, PAY = 40, PR = 14, f = function (l) { return l >= K ? PAY : 0; };
      return lossArea(sc, f, 60, K, PR) + line(28, sc.y(PR), 692, sc.y(PR), P + "0.3)", 1.1, "5 6") + txt(40, sc.y(PR) - 10, "премия", "", 0.45) +
        poly([[28, sc.y(0)], [sc.x(K), sc.y(0)]], P + "0.75)", 2.2) + line(sc.x(K), sc.y(0), sc.x(K), sc.y(PAY), OR, 2.8) +
        poly([[sc.x(K), sc.y(PAY)], [692, sc.y(PAY)]], OR, 2.8) + dimV(sc.x(148), sc.y(0), sc.y(PAY), "выплата", "r") +
        node(sc.x(K), sc.y(PAY), true) + tick(sc.x(K), "K 105");
    },
    preipo: function () {
      // Выплата идёт за стоимостью акций компании — прямая; узлы — раунды и IPO
      var sc = scale(40, 200, 0, 190), f = function (l) { return l * 0.95; };
      var s = poly(curve(sc, f, 20, 230, 2), OR, 2.8);
      [[70, "раунд"], [120, "раунд"], [170, "IPO"]].forEach(function (r, i) {
        var x = sc.x(r[0]), y = sc.y(f(r[0]));
        s += line(x, y + 12, x, GY, P + "0.18)", 1, "3 5") + node(x, y, i === 2) + txt(x, GY + 26, r[1], "middle", 0.5, 12);
      });
      return s + txt(sc.x(64), sc.y(f(64)) - 24, "участие в стоимости акций", "", 0.55);
    },
    // ── Варранты: вход по премии, ниже премии — убыток ──
    call: function () { return warrant(function (l) { return Math.max(l - 100, 0); }, 14, { k: 100 }); },
    warrants: function () { return warrant(function (l) { return Math.max(l - 100, 0); }, 14, { k: 100 }); },
    callspread: function () { return warrant(function (l) { return Math.min(Math.max(l - 100, 0), 50); }, 18, { k: 100, k2: 150 }); },
    callko: function () { return warrant(function (l) { return l >= 135 ? 0 : Math.max(l - 100, 0); }, 9, { k: 100, ko: 135 }); },
    put: function () { return warrant(function (l) { return Math.max(100 - l, 0); }, 14, { k: 100, put: 1 }); },
    putspread: function () { return warrant(function (l) { return Math.min(Math.max(100 - l, 0), 30); }, 12, { k: 100, k2: 70, put: 1 }); },
    putko: function () { return warrant(function (l) { return l <= 65 ? 0 : Math.max(100 - l, 0); }, 8, { k: 100, ko: 65, put: 1 }); },

    // ── Базовые бумаги: без оранжевого ──
    bond: function () {
      var y0 = GY, s = "", n = 8, step = (XR - XL - 30) / n;
      for (var i = 1; i <= n; i++) {
        var x = XL + i * step, h = i === n ? 210 : 34;
        s += '<rect x="' + f1(x - 9) + '" y="' + f1(y0 - h) + '" width="18" height="' + h + '" fill="#191C3E" stroke="' + P + (i === n ? "0.6)" : "0.4)") + '" stroke-width="1.2"/>';
      }
      return s + txt(XL + step, y0 - 48, "купоны", "middle", 0.5) + txt(XL + n * step, y0 - 222, "номинал", "middle", 0.55) +
        line(XL - 20, y0 - 34, XL + n * step - 20, y0 - 34, P + "0.2)", 1, "3 5") + tick(XL + 4, "покупка") + tick(XL + n * step, "погашение");
    },
    equity: function () {
      var sc = scale(40, 170, 40, 170), f = function (l) { return l; };
      return poly(curve(sc, f, 30, 180, 2), P + "0.78)", 2.4) + node(sc.x(100), sc.y(100), false) +
        txt(sc.x(132), sc.y(132) + 30, "1 : 1", "", 0.55, 15) + tick(sc.x(100), "S₀");
    },
    index: function () {
      var sc = scale(0, 1, 30, 170), s = "", seeds = [[0.9, 1.7], [1.4, -1.1], [0.4, 0.6]], avg = [];
      seeds.forEach(function (k, j) {
        var pts = [];
        for (var i = 0; i <= 60; i++) {
          var t = i / 60, v = 100 + 55 * t * k[0] + 26 * Math.sin(t * 7 + k[1]) * t;
          pts.push([sc.x(t), sc.y(v)]); avg[i] = (avg[i] || 0) + v / 3;
        }
        s += poly(pts, P + "0.22)", 1.2);
      });
      return s + poly(avg.map(function (v, i) { return [sc.x(i / 60), sc.y(v)]; }), P + "0.8)", 2.4) +
        txt(XR, sc.y(avg[60]) - 16, "индекс — среднее корзины", "end", 0.55);
    },
    commodity: function () {
      var sc = scale(0, 1, 40, 170), y = sc.y(100), xe = sc.x(1);
      return line(XL, y, xe, y, P + "0.7)", 2.2) + node(XL, y, false) +
        '<rect x="' + f1(xe - 10) + '" y="' + f1(sc.y(150)) + '" width="20" height="' + f1(sc.y(60) - sc.y(150)) + '" fill="HATCH" stroke="' + P + '0.4)" stroke-width="1.1" stroke-dasharray="4 4"/>' +
        txt(sc.x(0.5), y - 14, "ни купона, ни дивиденда", "middle", 0.5) + txt(xe - 18, sc.y(150) - 10, "весь результат — в цене", "end", 0.55) +
        tick(XL, "покупка") + tick(xe, "срок");
    },
    futures: function () {
      var s = "", n = 34, step = (XR - XL) / n, mid = (GY + TOP) / 2 + 20;
      s += line(XL - 10, mid, XR + 10, mid, P + "0.3)", 1.1);
      for (var i = 0; i < n; i++) {
        var h = 46 * Math.sin(i * 1.7) * Math.cos(i * 0.45), x = XL + i * step;
        s += '<rect x="' + f1(x) + '" y="' + f1(h > 0 ? mid - h : mid) + '" width="' + f1(step - 5) + '" height="' + f1(Math.abs(h)) + '" fill="#191C3E" stroke="' + P + '0.38)" stroke-width="1"/>';
      }
      return s + txt(XL, TOP - 6, "вариационная маржа — каждый день", "", 0.55);
    },
    cfa: function () {
      var s = "", n = 12, step = (XR - XL) / n;
      for (var i = 0; i < n; i++) {
        var x = XL + i * step, w = step * (i % 3 === 0 ? 1.8 : 0.9);
        s += '<rect x="' + f1(x) + '" y="' + f1(GY - 40 - (i % 4) * 34) + '" width="' + f1(w) + '" height="18" fill="#191C3E" stroke="' + P + '0.4)" stroke-width="1.1"/>';
      }
      return s + txt(XL, TOP + 10, "короткие выпуски на платформах", "", 0.55);
    },
    market: function () {
      var s = "", v = [12, 18, 34, 61, 88, 124, 150], n = v.length, step = (XR - XL) / n;
      for (var i = 0; i < n; i++) {
        var x = XL + i * step + 10, h = v[i] * 1.6;
        s += '<rect x="' + f1(x) + '" y="' + f1(GY - h) + '" width="' + f1(step - 26) + '" height="' + f1(h) + '" fill="#191C3E" stroke="' + P + '0.45)" stroke-width="1.2"/>' +
          txt(x + (step - 26) / 2, GY + 26, String(2020 + i), "middle", 0.5, 12);
      }
      return s;
    }
  };

  function warrant(f, prem, o) {
    var put = !!o.put, sc = put ? scale(30, 140, -10, 68) : scale(60, 170, -10, 68);
    var L0 = put ? 30 : 60, L1 = put ? 140 : 170, K = o.k;
    var s = lossArea(sc, f, L0, L1, prem) + line(28, sc.y(prem), 692, sc.y(prem), P + "0.3)", 1.1, "5 6") +
      txt(put ? 692 : 40, sc.y(prem) - 10, "премия", put ? "end" : "", 0.45);
    if (o.k2) s += put ? ceil(28, sc.x(o.k2), sc.y(f(o.k2 - 1)) - 1, "потолок") : ceil(sc.x(o.k2), 692, sc.y(f(o.k2 + 1)) - 1, "потолок");
    if (o.ko) s += fence(sc.x(o.ko), sc.y(56), "барьер KO", put ? "" : "end");
    // Плоская часть — светлая, наклон от страйка — оранжевый, до барьера или потолка
    var a = put ? (o.k2 || o.ko || L0 - 12) : K, b = put ? K : (o.k2 || o.ko || L1 + 30);
    var flat1 = put ? curve(sc, f, K, L1 + 20, 2) : curve(sc, f, L0 - 20, K, 2);
    s += poly(flat1, P + "0.75)", 2.2) + poly(curve(sc, f, a, b, 40), OR, 2.8);
    if (o.k2) s += poly(put ? curve(sc, f, L0 - 20, o.k2, 2) : curve(sc, f, o.k2, L1 + 20, 2), P + "0.75)", 2.2);
    if (o.ko) {
      s += line(sc.x(o.ko), sc.y(f(put ? o.ko + 0.01 : o.ko - 0.01)), sc.x(o.ko), sc.y(0), P + "0.4)", 1.2, "3 4") +
        poly(put ? curve(sc, f, L0 - 20, o.ko, 2) : curve(sc, f, o.ko, L1 + 20, 2), P + "0.75)", 2.2);
    }
    return s + node(sc.x(K), sc.y(0), true) + tick(sc.x(K), "K " + K);
  }

  function svg(id) {
    var d = D[id];
    if (!d) return "";
    var body = d();
    var grounded = ["discount", "bond", "futures", "cfa", "market", "index"].indexOf(id) < 0 || id === "bond" || id === "market" || id === "cfa";
    return frame((grounded ? ground() : "") + body);
  }
  window.RumIll = { svg: svg, ids: Object.keys(D) };
})();
