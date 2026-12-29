// payoff-ui.js — «язык формы выплаты», общий для доски (board.html) и карточки
// продукта (instrument.html). Стенд 01.12.2026, пункты 1–6 разбора дизайна.
//
// Что здесь: значок формы выплаты (тот же, что в «Продуктах» на телефоне, tabs.js),
// сумма входа «от N ₽», главная цифра продукта, зоны дохода и убытка на большом
// графике, ведение точки мышью / пальцем / клавиатурой и сцена входа графика.
// Своей математики нет: выплата — SITE.calc.pct, границы — SITE.calc.move,
// кадр — тот же, что строит SITE.payoffChart (data/lib.js). Разойтись они не могут.
(function () {
  "use strict";
  var S = window.SITE;
  if (!S || !S.calc) return;

  // Цвет семейства — как в Библиотеке (FAM в about.html) и в tabs.js
  var FAMC = { warrant: "#E0A24A", digital: "#E0A24A", protection: "#4F86E6", discount: "#5E9B82",
    autocall: "#46A9A0", revconv: "#C77FA1", rcdigital: "#C77FA1", booster: "#E0705A" };
  function rgba(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return "rgba(" + (n >> 16) + "," + (n >> 8 & 255) + "," + (n & 255) + "," + a + ")";
  }

  // ── Значок формы выплаты ────────────────────────────────────────────────────
  // Линия строится той же calc.pct, что большие графики: «клюшка» у CALL, полка у
  // колл-спреда, ступенька у купонного варранта, пол у защиты. Пунктир — цена
  // входа: что под ним, то убыток.
  // Линия по функции выплаты f на отрезке [a, b]; cost — пунктир цены входа (необязателен),
  // dot — точка на линии («где актив сейчас», необязательна)
  function shapePaths(f, a, b, cost, dot) {
    var n = 40, v = [];
    for (var i = 0; i <= n; i++) v.push(f(a + (b - a) * i / n));
    var ext = cost != null ? v.concat([cost]) : v;
    var lo = Math.min.apply(null, ext), hi = Math.max.apply(null, ext), sp = hi - lo;
    function yy(val) { return (sp ? 30 - 17 * (val - lo) / sp : 21.5).toFixed(1); }
    var s = cost != null ? '<path d="M7 ' + yy(cost) + 'H35" stroke="currentColor" stroke-opacity=".38" stroke-width="1.4" stroke-dasharray="2 3"/>' : "";
    s += '<path d="' + v.map(function (y, i) { return (i ? "L" : "M") + (8 + 26 * i / n).toFixed(1) + " " + yy(y); }).join("") +
      '" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>';
    if (dot != null && dot >= a && dot <= b)
      s += '<circle cx="' + (8 + 26 * (dot - a) / (b - a)).toFixed(1) + '" cy="' + yy(f(dot)) + '" r="3.6" fill="#F2F3F7" stroke="#191A2F" stroke-width="1.8"/>';
    return s;
  }
  function glyphPaths(r) {
    var rg = S.calc.move(r);
    if (!rg) return '<path d="M8 29.5C16 28.5 25 22 34 13" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>' +
      '<path d="M7 13H35" stroke="currentColor" stroke-opacity=".38" stroke-width="1.4" stroke-dasharray="2 3"/>';
    return shapePaths(function (m) { return S.calc.pct(r, m); }, rg.min, rg.max, S.entryPct(r), null);
  }
  // Значок по своей функции выплаты (выпуски на placements.html: у них другая схема данных).
  // o: { f, lo, hi, cost?, dot?, type — семейство для цвета, title? }
  function glyphFn(o) {
    var c = FAMC[o.type] || "#8A93A6";
    return '<span class="pu-gl" aria-hidden="true" style="color:' + c + ";background:" + rgba(c, 0.13) +
      '"><svg viewBox="0 0 42 42" fill="none">' + (o.icon === "coupon" ? COUPON_ICON : shapePaths(o.f, o.lo, o.hi, o.cost, o.dot)) + "</svg></span>";
  }
  // Форма выплаты неизвестна (в данных нет барьера) — нейтральный значок «купоны»:
  // столбики выплат по датам, без линии выплаты и без точки — ничего не обещает
  var COUPON_ICON = '<path d="M7 31H35" stroke="currentColor" stroke-opacity=".38" stroke-width="1.4"/>' +
    [11, 18, 25].map(function (x) { return '<path d="M' + x + ' 30V24" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'; }).join("") +
    '<path d="M32 30V12" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>';
  var GLC = {};
  function glyph(r) {
    var key = r.id || JSON.stringify(r);
    if (!GLC[key]) {
      var c = FAMC[r.type] || "#8A93A6";
      GLC[key] = '<span class="pu-gl" aria-hidden="true" style="color:' + c + ";background:" + rgba(c, 0.13) +
        '"><svg viewBox="0 0 42 42" fill="none">' + glyphPaths(r) + "</svg></span>";
    }
    return GLC[key];
  }
  // Значок ТИПА (для фильтра) — форма первого продукта этого типа на доске;
  // у варрантов — обычного CALL, а не колл-спреда или пута
  function typeGlyph(t) {
    var all = S.INSTRUMENTS || [], r = null;
    if (t === "warrant") r = all.filter(function (x) { return x.type === "warrant" && x.structure !== "cs" && x.structure !== "put" && !S.basketOf(x).on; })[0];
    if (!r) r = all.filter(function (x) { return x.type === t && !S.basketOf(x).on; })[0] || all.filter(function (x) { return x.type === t; })[0];
    if (!r) return "";
    var c = FAMC[t] || "#8A93A6";
    return '<svg class="pu-tg" viewBox="5 9 32 24" fill="none" aria-hidden="true" style="color:' + c + '">' + glyphPaths(r) + "</svg>";
  }

  // ── Сумма входа ─────────────────────────────────────────────────────────────
  // Сколько денег нужно на минимальный номинал. У варранта и купонного варранта
  // платится премия, у дисконтной — цена; остальные покупаются по номиналу.
  // Округляем ВВЕРХ: «от» не должно занижать. Расчёты на витрине — в рублях.
  function entry(r) {
    var nom = Number(r.minNom);
    if (!(nom > 0)) return 0;
    var pct = r.type === "warrant" || r.type === "digital" || r.type === "discount" ? Number(r.quote) : Number(r.price) > 0 ? Number(r.price) : 100;
    return pct > 0 ? nom * pct / 100 : 0;
  }
  function fromRub(v) {
    if (!(v > 0)) return "";
    if (v >= 1e6) return "от " + String(Math.ceil(v / 1e5) / 10).replace(".", ",") + " млн ₽";
    return "от " + Math.ceil(v / 1000) + " тыс ₽";
  }

  // ── Главная цифра продукта ──────────────────────────────────────────────────
  // Та, за которой продукт покупают: участие · коэффициент · купон · цена · премия.
  // kind — чтобы страница убрала её дубль из своих параметров.
  function hero(r) {
    var q = r.quote, r2 = function (n) { return Math.round(n * 100) / 100; };
    if (r.type === "protection" && r.participation != null) return { v: r2(r.participation * 100), label: "участие в росте", kind: "part" };
    if (r.type === "protection") return { v: r.protectionPct != null ? r.protectionPct : 100, label: "защита капитала", kind: "prot" };
    if (r.type === "booster") return { v: r.ku || q, label: "коэффициент участия", kind: "ku" };
    if (r.type === "autocall") return { v: r.couponPa != null ? r.couponPa : q, label: "условный купон · % годовых", kind: "cpn" };
    if (r.type === "revconv") return { v: r.couponPa != null ? r.couponPa : q, label: "купон · % годовых", kind: "cpn" };
    if (r.type === "rcdigital") return { v: S.rcdCoupon(r), label: "купон за срок · % номинала", kind: "cpn" };
    if (r.type === "discount") return { v: q, label: "цена · % номинала", kind: "price" };
    return { v: q, label: "премия · % номинала", kind: "prem" };
  }

  // ── Геометрия графика ───────────────────────────────────────────────────────
  // Повторяет кадр SITE.payoffChart: те же границы хода, тот же запас по Y
  function geo(r, o) {
    var rg = S.calc.move(r);
    if (!rg || r.type === "discount") return null;
    var base = r.type === "warrant" ? 0 : r.type === "digital" ? (r.floorPct || 0) : 100;
    var lo = Infinity, hi = -Infinity;
    for (var i = 0; i <= 240; i++) { var v = S.calc.pct(r, rg.min + (rg.max - rg.min) * i / 240); if (v < lo) lo = v; if (v > hi) hi = v; }
    if (r.type === "revconv") lo = Math.min(lo, S.PAYOFF.revconv(100 + rg.min, r.strike || 100));   // как в payoffChart
    var pad = Math.max(6, (hi - lo) * 0.14);
    var yMin = Math.max(0, Math.min(lo, base) - pad), yMax = hi + pad * (o.headroom || 1.6);
    var L = o.padL != null ? o.padL : 58, R = o.padR != null ? o.padR : 26, T = o.padT != null ? o.padT : 20, B = o.padB != null ? o.padB : 48;
    var W = o.W, H = o.H;
    return { W: W, H: H, T: T, B: B, L: L, R: R, rg: rg,
      x: function (lvl) { return L + ((lvl - (100 + rg.min)) / (rg.max - rg.min)) * (W - L - R); },
      move: function (px) { return rg.min + ((px - L) / (W - L - R)) * (rg.max - rg.min); },
      y: function (v) { return H - B - ((v - yMin) / (yMax - yMin)) * (H - T - B); } };
  }
  function entryPct(r) { return S.entryPct(r); }

  // ── Зоны дохода и убытка ───────────────────────────────────────────────────
  // Между линией выплаты и ценой входа: выше — доход (зелёная заливка), ниже —
  // убыток (диагональная штриховка). Вставляются под кадр; линию выплаты
  // помечаем классом pf-line для сцены входа. Рисует их payoff-style.js — общий для всех графиков сайта.
  function zones(svg, r, o) {
    // Дисконтная: линия идёт от цены покупки к погашению, цена входа — её первая точка
    if (r.type === "discount" && window.PF) {
      var ps = svg.match(/<path d="(M[^"]+)"[^>]*fill="none"/g), dd = ps && /d="([^"]+)"/.exec(ps[ps.length - 1])[1], m0 = dd && /^M\s*[-\d.]+[ ,]+([-\d.]+)/.exec(dd), k0 = svg.indexOf(">") + 1;
      return m0 ? svg.slice(0, k0) + PF.zones(dd, +m0[1], {}) + svg.slice(k0) : svg;
    }
    var g = geo(r, o);
    if (!g) return svg;
    var rg = g.rg, pts = [];
    for (var i = 0; i <= 240; i++) { var m = rg.min + (rg.max - rg.min) * i / 240; pts.push([g.x(100 + m), g.y(S.calc.pct(r, m))]); }
    var yE = Math.max(g.T, Math.min(g.H - g.B, g.y(entryPct(r))));
    var zone = window.PF ? PF.zones("M" + pts.map(function (p) { return p[0].toFixed(1) + " " + p[1].toFixed(1); }).join(" L"), yE, { top: g.T }) : "";
    var open = svg.indexOf(">") + 1;
    var out = svg.slice(0, open) + zone + svg.slice(open);
    var k = out.lastIndexOf("<path ");                          // линия выплаты рисуется последней
    out = out.slice(0, k) + '<path class="pf-line" pathLength="1" ' + out.slice(k + 6);
    return out.replace('stroke-width="2.5" stroke-linejoin', 'stroke-width="2.8" stroke-linejoin');
  }

  // ── Автоколл: возврат номинала и купон — две разные величины ───────────────
  // Раньше расчёт показывал только тело, и при купоне 20% в строке «результат» стоял
  // «0 ₽». Купон платится по датам наблюдения, номинал — один раз на погашении, поэтому
  // одной цифрой «результат» здесь быть не может: сколько будет купонов, заранее
  // неизвестно. Показываем обе величины на выбранном уровне и условие каждой.
  var AC_PER = { 12: "за месяц", 4: "за квартал", 2: "за полгода", 1: "за год" };
  var AC_EACH = { 12: "каждый месяц", 4: "каждый квартал", 2: "раз в полгода", 1: "раз в год" };
  function times(n) { var a = n % 10, b = n % 100; return a >= 2 && a <= 4 && (b < 12 || b > 14) ? "раза" : "раз"; }
  function acTerms(r) {
    var pr = r.protectionPct || 65, pa = r.couponPa != null ? r.couponPa : (r.quote || 0), per = r.obsPerYear || 4;
    return { prot: pr, cb: r.couponBarrier || pr, call: r.callBarrier || 120, pa: pa, per: per,
      n: Math.max(1, Math.round(per * (S.tenorYears(r) || 3))), nc: r.nonCall || 0, word: AC_PER[per] || "за период" };
  }
  function autocall(r, nominal, amount, m) {
    var A = acTerms(r), L = 100 + m, wo = S.basketOf(r).on, f = S.fmtSmart;
    var W = wo ? "худшая бумага" : S.esc(String(r.underlying || "актив").replace(/\s*\([^)]*\)\s*$/, ""));
    var rub = function (v) { return S.fmtInt(Math.round(Math.abs(v))) + " ₽"; };
    var one = nominal * A.pa / A.per / 100;
    var at = function (mv) { return { back: nominal * S.calc.pct(r, mv) / 100, cpn: 100 + mv >= A.cb ? one : 0 }; };
    var now = at(m), full = L >= A.prot, line;
    if (L >= A.call) line = "От " + f(A.call) + "% " + (wo ? "по всем бумагам " : "") + "выпуск гасится досрочно: номинал и купон " + A.word + "." +
      (A.nc ? " Это возможно " + (A.nc === 1 ? "со " : "с ") + (A.nc + 1) + "-й даты наблюдения." : "");
    else if (now.cpn && full) line = "Купон платится " + (AC_EACH[A.per] || "на датах наблюдения") + ", если " + W + " не ниже " + f(A.cb) + "% от старта: до " + A.n + " " + times(A.n) + " за " + S.esc(r.tenor || "срок") +
      ", всего не больше <b>" + rub(one * A.n) + "</b>. Погасят досрочно — меньше.";
    else if (full) line = "Ниже " + f(A.cb) + "% купон " + A.word + " не платится" + (r.memory === true ? " и ждёт даты, где условие выполнено" : "") +
      ". Номинал вернётся, если на погашении " + W + " не ниже " + f(A.prot) + "%.";
    else line = "Ниже " + f(A.prot) + "% на погашении возвращается " + f(L) + "% номинала — столько осталось от цены " + (wo ? "худшей бумаги" : "актива") + ". Это <b class=\"alt-dn\">−" + rub(amount - now.back) +
      "</b> к вложенному. Купоны, выплаченные раньше, остаются у вас.";
    // Второй сценарий — по другую сторону защиты
    var m2 = full ? Math.max(A.prot - 110, S.calc.move(r).min) : Math.max(0, A.cb - 100), b = at(m2);
    var alt = "А если " + W + " " + (m2 === 0 ? "на уровне старта" : (m2 < 0 ? "−" : "+") + Math.abs(m2) + "%") + ": вернётся <b" + (b.back < amount - 1 ? " class=\"alt-dn\"" : "") + ">" + rub(b.back) + "</b>, " +
      (b.cpn ? "купон " + A.word + " <b class=\"alt-up\">+" + rub(b.cpn) + "</b>" : "купон не платится");
    var d = amount - nominal;
    var note = Math.abs(d) < 1 ? "Вложение = номинал " + rub(nominal) + "."
      : "Номинал " + rub(nominal) + " по цене " + S.fmt2(entryPct(r)) + "%: на погашении он на " + rub(d) + (d > 0 ? " меньше" : " больше") + " вложенного.";
    return { back: now.back, cpn: now.cpn, loss: !full, word: A.word, alt: "<div>" + line + "</div><div>" + alt + "</div>",
      note: note + " Купон проверяют на каждую дату наблюдения, возврат номинала — один раз, на погашении." };
  }

  // ── Ведение точки по графику ───────────────────────────────────────────────
  // opt.input — ползунок калькулятора (#calc-move): точка и расчёт под графиком
  // двигаются вместе, источник один. opt.desk — компьютер: точка идёт за мышью
  // без нажатия, график — ползунок для клавиатуры. opt.intro — сцена входа.
  // opt.active() — false, если на графике сейчас не выплата (вкладка актива).
  function scrub(el, r, o, opt) {
    opt = opt || {};
    var g = geo(r, o);
    if (!g || r.quote == null) return null;
    var desk = !!opt.desk, input = opt.input || null, active = opt.active || function () { return true; };
    var E = entryPct(r);
    el.classList.add("pu-scr");
    var ov = document.createElement("div");
    ov.className = "pu-scrub"; ov.setAttribute("aria-hidden", "true");
    ov.innerHTML = '<i class="l"></i><i class="d"></i><span></span>';
    el.appendChild(ov);
    var line = ov.children[0], dot = ov.children[1], tip = ov.children[2];
    // Подписи графика: под подсказкой гаснут, чтобы два текста не лежали друг на друге
    // (у бустера у излома сходятся «потолок», «рост ×КУ» и «номинал»); «б/у» гаснет и рядом с точкой
    var labels = [].slice.call(el.querySelectorAll("svg text"));
    var cur = 0, run = null, drag = false;
    function set(m) {
      cur = m;
      var k = el.clientWidth / g.W, v = S.calc.pct(r, m), px = g.x(100 + m) * k, py = g.y(v) * k;
      line.style.left = px + "px"; line.style.top = g.T * k + "px"; line.style.height = (g.H - g.T - g.B) * k + "px";
      dot.style.left = px + "px"; dot.style.top = py + "px";
      // Автоколл: на графике только номинал, а купон — вторая часть выплаты; без слова
      // «купон» подсказка «100% ном.» читалась как «дохода нет»
      var ac = r.type === "autocall" ? acTerms(r) : null, cp = ac && 100 + m >= ac.cb;
      tip.textContent = (m >= 0 ? "+" : "−") + Math.abs(m) + "% → " + S.fmtSmart(Math.round(v * 10) / 10) + "%" + (cp ? " + купон" : ac && 100 + m >= ac.prot ? ", без купона" : " ном.");
      var w = tip.offsetWidth, cw = el.clientWidth;
      tip.style.left = Math.max(w / 2 + 2, Math.min(cw - w / 2 - 2, px)) + "px";
      // подпись над точкой, пока есть место до opt.tipTop (в единицах кадра; по умолчанию чуть ниже верха поля)
      tip.style.top = (py - 40 > (opt.tipTop != null ? opt.tipTop : g.T + 4) * k ? py - 40 : py + 14) + "px";
      var er = el.getBoundingClientRect(), tr = tip.getBoundingClientRect();
      labels.forEach(function (t) {
        var b = t.getBoundingClientRect();
        if (!b.width) return;
        var under = b.right > tr.left - 5 && b.left < tr.right + 5 && b.bottom > tr.top - 3 && b.top < tr.bottom + 3;
        var cx = b.left + b.width / 2 - er.left, cy = b.top + b.height / 2 - er.top;
        var near = /^б\/у/.test(t.textContent) && Math.abs(cx - px) < 44 && Math.abs(cy - py) < 28;
        t.style.opacity = under ? ".1" : near ? ".22" : "";
      });
      ov.dataset.st = v > E + 0.005 || (cp && v > E - 0.005) ? "up" : v < E - 0.005 ? "dn" : "";
      if (desk) {
        el.setAttribute("aria-valuenow", String(m));
        el.setAttribute("aria-valuetext", "Ход актива " + tip.textContent);
      }
    }
    function setMove(m) {
      m = Math.max(g.rg.min, Math.min(g.rg.max, Math.round(m)));
      if (input) { input.value = m; input.dispatchEvent(new Event("input")); } else set(m);
    }
    // один слушатель на ползунок: при повторном монтировании прежний снимаем
    if (input) {
      if (input.__puIn) input.removeEventListener("input", input.__puIn);
      input.__puIn = function () { if (active()) set(+input.value); };
      input.addEventListener("input", input.__puIn);
    }
    function at(e) {
      var rc = el.getBoundingClientRect(), k = rc.width / g.W;
      setMove(g.move((e.clientX - rc.left) / k));
    }
    function took() { if (run) run.stop(); if (opt.onUser) opt.onUser(); }
    // Палец: прокрутка страницы, начатая на графике, сценарий не трогает. Точка идёт за пальцем
    // после явного движения вбок, короткий тап — ставит её под палец
    var tp = null;
    el.onpointerdown = function (e) {
      if (!active()) return;
      if (e.pointerType === "touch") { tp = { x: e.clientX, y: e.clientY }; return; }
      took(); drag = true;
      try { el.setPointerCapture(e.pointerId); } catch (x) {}
      at(e);
    };
    el.onpointermove = function (e) {
      if (!active()) return;
      if (tp && !drag) {
        var dx = Math.abs(e.clientX - tp.x), dy = Math.abs(e.clientY - tp.y);
        if (dx < 6 || dx <= dy) return;
        drag = true; try { el.setPointerCapture(e.pointerId); } catch (x) {}
      }
      if (drag || (desk && e.pointerType === "mouse")) { took(); at(e); }
    };
    el.onpointerup = function (e) {
      if (tp && !drag && active() && Math.abs(e.clientX - tp.x) < 6 && Math.abs(e.clientY - tp.y) < 6) { took(); at(e); }
      drag = false; tp = null;
    };
    el.onpointercancel = function () { drag = false; tp = null; };
    if (desk) {
      el.tabIndex = 0;
      el.setAttribute("role", "slider");
      el.setAttribute("aria-valuemin", String(g.rg.min));
      el.setAttribute("aria-valuemax", String(g.rg.max));
      el.onkeydown = function (e) {
        if (!active()) return;
        var st = e.shiftKey ? 5 : 1;
        var m = e.key === "ArrowRight" || e.key === "ArrowUp" ? cur + st
          : e.key === "ArrowLeft" || e.key === "ArrowDown" ? cur - st
          : e.key === "Home" ? g.rg.min : e.key === "End" ? g.rg.max : null;
        if (m == null) return;
        e.preventDefault(); took(); setMove(m);
      };
    }
    set(input ? +input.value : g.rg.val);
    // Позиция точки считается от ширины графика. Паспорт рисуется и в скрытой
    // панели (телефон: полноэкранный паспорт открывается после отрисовки), и окно
    // меняет размер — пересчитываем, когда график получил или сменил размер.
    if (el.__puRO) el.__puRO.disconnect();
    if (window.ResizeObserver) { el.__puRO = new ResizeObserver(function () { if (el.clientWidth) set(cur); }); el.__puRO.observe(el); }
    if (opt.intro) run = intro(el, g, setMove, function () { run = null; });
    return { set: set, setMove: setMove, geo: g, stop: function () { if (run) run.stop(); } };
  }
  // Снять ведение с контейнера (переключили график на актив)
  function unscrub(el) {
    if (el.__puRO) { el.__puRO.disconnect(); el.__puRO = null; }
    el.classList.remove("pu-scr", "pu-wait", "pu-draw");
    el.onpointerdown = el.onpointermove = el.onpointerup = el.onpointercancel = el.onkeydown = null;
    el.removeAttribute("tabindex");
    ["aria-valuemin", "aria-valuemax", "aria-valuenow", "aria-valuetext"].forEach(function (a) { el.removeAttribute(a); });
  }

  // ── Сцена входа графика ────────────────────────────────────────────────────
  // Линия дорисовывается, зоны и подписи проявляются, точка едет от старта (S₀)
  // к рабочему сценарию. Запускается, когда график попал в кадр. Любое движение
  // мыши, нажатие или клавиша её прерывают. По умолчанию всё видно: класс
  // ожидания ставит скрипт, при reduced-motion и без IntersectionObserver сцены нет.
  function intro(el, g, setMove, onEnd) {
    var svg = el.querySelector("svg");
    if (!svg || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !window.IntersectionObserver) return null;
    var kids = [].slice.call(svg.children);
    var ax = -1;
    kids.forEach(function (n, i) { if (/rotate\(-90\)/.test(n.getAttribute("transform") || "")) ax = i; });
    kids.forEach(function (n, i) {
      if (i > ax && n.tagName.toLowerCase() !== "defs" && !n.classList.contains("pf-line") && !n.classList.contains("pf-zone")) n.classList.add("pf-ann");
    });
    el.classList.add("pu-wait");
    var target = g.rg.val, from = Math.max(g.rg.min, Math.min(g.rg.max, 0));
    var raf = 0, timer = 0, t0 = 0, done = false, io = null;
    function end() {
      done = true; clearTimeout(timer); cancelAnimationFrame(raf); if (io) io.disconnect();
      el.classList.remove("pu-wait", "pu-draw");
      if (onEnd) onEnd();
    }
    io = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting || done) return;
      io.disconnect();
      setMove(from);
      el.classList.remove("pu-wait"); el.classList.add("pu-draw");
      timer = setTimeout(function () {
        function step(t) {
          if (done) return;
          if (!t0) t0 = t;
          var p = Math.min(1, (t - t0) / 900), e = 1 - Math.pow(1 - p, 3);
          setMove(from + (target - from) * e);
          if (p < 1) raf = requestAnimationFrame(step); else end();
        }
        raf = requestAnimationFrame(step);
      }, 900);
    }, { threshold: 0.35 });
    io.observe(el);
    return { stop: end };
  }

  // ── «Прогноз» (forecast.html): ключ актива в адресе и список продуктов на него ──
  // Автоколл и дисконтная не участвуют: calc.pct у первого отдаёт тело без купонов,
  // а вторая от хода актива не зависит
  var FC = ["protection", "revconv", "rcdigital", "booster", "digital", "warrant"];
  function assetKey(r) {
    var b = S.basketOf(r);
    if (b.on) return b.tickers.join("-") + (b.avg ? "-avg" : "");
    var t = /\(([A-Z0-9.]+)\)\s*$/.exec(r.underlying || "");
    return t ? t[1] : String(r.underlying || "").replace(/ОФЗ[\s-]*/, "OFZ").replace(/[^A-Za-z0-9]/g, "") || r.id;
  }
  function peers(key) {
    return (S.INSTRUMENTS || []).filter(function (x) { return FC.indexOf(x.type) >= 0 && x.quote != null && assetKey(x) === key; });
  }
  // Адрес сравнения для продукта r при ходе актива m; "" — сравнивать не с чем
  function forecastUrl(r, m) {
    if (FC.indexOf(r.type) < 0) return "";
    var k = assetKey(r);
    return peers(k).length > 1 ? "forecast.html?u=" + encodeURIComponent(k) + (m != null ? "&m=" + Math.round(m) : "") : "";
  }

  // ── Стили модуля ───────────────────────────────────────────────────────────
  var css =
    ".pu-gl{display:inline-flex;align-items:center;justify-content:center;flex:none;width:36px;height:36px;border-radius:2px}" +
    ".pu-gl svg{width:100%;height:100%;display:block}" +
    ".pu-tg{width:24px;height:18px;flex:none;display:block}" +
    ".pu-scr{position:relative;touch-action:pan-y;-webkit-user-select:none;user-select:none;cursor:crosshair}" +
    ".pu-scr:focus-visible{outline:2px solid #F2F3F7;outline-offset:6px}" +
    ".pu-scrub{position:absolute;inset:0;pointer-events:none}" +
    ".pu-scrub .l{position:absolute;width:0;border-left:1px dashed rgba(242,243,247,.42)}" +
    ".pu-scrub .d{position:absolute;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;background:#F2F3F7;" +
      "box-shadow:0 0 0 4px #191A2F,0 0 0 5px rgba(242,243,247,.32)}" +
    ".pu-scrub[data-st=up] .d{background:#55C08A}.pu-scrub[data-st=dn] .d{background:#E0705A}" +
    ".pu-scrub span{position:absolute;transform:translateX(-50%);white-space:nowrap;padding:5px 10px;border-radius:2px;" +
      "background:#F2F3F7;color:#191A2F;font:600 13px 'JetBrains Mono',Consolas,monospace;box-shadow:0 8px 22px rgba(0,0,0,.38)}" +
    ".pu-wait .pf-line{stroke-dasharray:1 1.01;stroke-dashoffset:1}" +
    ".pu-wait .pf-zone,.pu-wait .pf-ann,.pu-wait .pu-scrub{opacity:0}" +
    ".pu-draw .pf-line{stroke-dasharray:1 1.01;animation:puDraw 1.1s cubic-bezier(.16,1,.3,1) both}" +
    ".pu-draw .pf-zone{animation:puIn .8s .35s cubic-bezier(.16,1,.3,1) both}" +
    ".pu-draw .pf-ann{animation:puIn .5s .7s ease-out both}" +
    ".pu-draw .pu-scrub{animation:puIn .35s .8s ease-out both}" +
    "@keyframes puDraw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}" +
    "@keyframes puIn{from{opacity:0}to{opacity:1}}" +
    "@media (prefers-reduced-motion:reduce){.pu-draw .pf-line,.pu-draw .pf-zone,.pu-draw .pf-ann,.pu-draw .pu-scrub{animation:none}}" +
    "@media print{.pu-wait .pf-line{stroke-dashoffset:0}.pu-wait .pf-zone,.pu-wait .pf-ann,.pu-wait .pu-scrub{opacity:1}}";
  var st = document.createElement("style");
  st.textContent = css;
  document.head.appendChild(st);

  window.PayoffUI = { FAMC: FAMC, glyph: glyph, glyphFn: glyphFn, typeGlyph: typeGlyph, entry: entry, fromRub: fromRub,
    hero: hero, autocall: autocall, geo: geo, zones: zones, scrub: scrub, unscrub: unscrub, FC: FC, assetKey: assetKey, peers: peers, forecastUrl: forecastUrl };
})();
