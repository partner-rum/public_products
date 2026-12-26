// «Кому подойдёт» — на карточке продукта: три условия «за», три «против», и у каждого
// «против» ссылка на то, что ближе (сначала продукт на тот же актив, нет его — раздел доски).
// Тексты собираются из параметров продукта: поменялась цена или участие — поменялась и фраза.
// Нужны data/lib.js (SITE) и payoff-ui.js (PayoffUI). Новый тип продукта — новая ветка в of().
(function () {
  "use strict";
  var S = window.SITE, PU = window.PayoffUI;
  if (!S || !PU) return;
  var NB = String.fromCharCode(160);

  function num(v, d) { return Number(v).toLocaleString("ru-RU", { maximumFractionDigits: d == null ? 2 : d }).replace(/\s/g, NB); }
  function pc(v) { return num(Math.abs(v)) + "%"; }
  function rub(v) {
    return v >= 999500 ? num(v / 1e6) + NB + "млн" + NB + "₽" : num(v / 1000, 1) + NB + "тыс" + NB + "₽";
  }
  // «за год», «за 2 года», «раньше чем через год»
  function term(r) { var t = String(r.tenor || "").trim(); return t === "1 год" ? "год" : t.replace(" ", NB); }

  // Как называть актив во фразе: будущее время («вырастет», «упадёт») не зависит от рода
  var NM = { USDRUB: "доллар", CNYRUB: "юань" };
  function who(r) {
    var b = S.basketOf(r), k = PU.assetKey(r);
    var nm = NM[k] || S.esc(String(r.underlying || "").replace(/\s*\([^)]*\)\s*$/, "")).replace(/ОФЗ[\s-]/, "ОФЗ" + NB);
    if (r.type === "autocall" && b.on) return { one: false, wo: true, up: "бумаги корзины вырастут", down: "бумаги корзины упадут", nm: "корзина" };
    if (!b.on) return { one: true, up: nm + " вырастет", down: nm + " упадёт", nm: nm };
    if (b.avg) return { one: false, up: "корзина в среднем вырастет", down: "корзина в среднем упадёт", nm: "корзина" };
    return { one: false, wo: true, up: "каждая бумага корзины вырастет", down: "хотя бы одна бумага корзины упадёт", nm: "корзина" };
  }

  // ── Что ближе: продукт на тот же актив с самым похожим сроком, иначе раздел доски
  var KIND = {
    prot: { is: function (x) { return x.type === "protection"; }, type: "protection", all: "Защита капитала на другие активы" },
    call: { is: function (x) { return x.type === "warrant" && x.structure !== "cs" && x.structure !== "put"; }, type: "warrant", all: "Варранты на рост" },
    put: { is: function (x) { return x.type === "warrant" && x.structure === "put"; }, type: "warrant", all: "Варранты на падение" },
    cpn: { is: function (x) { return x.type === "revconv" || x.type === "autocall"; }, type: "autocall", all: "Автоколлы с купоном" },
    flat: { is: function (x) { return x.type === "revconv" || x.type === "rcdigital"; }, type: "revconv", all: "Реверс-конвертиблы" },
    rc: { is: function (x) { return x.type === "revconv"; }, type: "revconv", all: "Реверс-конвертиблы" }
  };
  function same(r, kind) {
    var y = S.tenorYears(r), l = PU.peers(PU.assetKey(r)).filter(function (x) { return x.id !== r.id && KIND[kind].is(x); });
    l.sort(function (a, b) { return Math.abs(S.tenorYears(a) - y) - Math.abs(S.tenorYears(b) - y) || (a.cap != null) - (b.cap != null) || (a.strike || 100) - (b.strike || 100); });
    return l[0] || null;
  }
  function shortName(x) {
    var n = String(x.name).split(" · ")[0];
    if (x.type === "protection") n = "Защита капитала";
    if (x.type === "booster") n = "Бустер";
    if (x.type === "revconv") n = "Реверс-конвертибл";
    return S.esc(n.replace(/(CALL|PUT|CS) (\d)/, "$1" + NB + "$2") + " · " + String(x.tenor || "").replace(" ", NB));
  }
  function near(r, kind) {
    var x = same(r, kind);
    return x ? { href: "instrument.html?id=" + encodeURIComponent(x.id), text: shortName(x) }
      : { href: "board.html?type=" + KIND[kind].type, text: KIND[kind].all };
  }
  var RATES = { href: "screener.html", text: "Ставки на срок до года" };

  function of(r) {
    if (!r || !r.type) return null;
    if (/^(warrant|digital|discount)$/.test(r.type) && !(Number(r.quote) > 0)) return null;   // превью без цены
    var w = who(r), T = term(r), K = (r.strike || 100) - 100, q = Number(r.quote) || 0;
    var nom = Number(r.minNom) > 0 ? Number(r.minNom) : 1e6, inp = rub(PU.entry(r) || nom * q / 100);
    var yes = [], no = [], be;
    var back = { t: "хотите вернуть вложенное, даже если рынок упадёт", a: near(r, "prot") };
    var early = { t: "деньги понадобятся раньше чем через " + T, a: RATES };

    if (r.type === "warrant" && r.structure === "put") {
      be = S.calc.breakeven(r);
      yes = ["ждёте, что " + w.down + " больше чем на " + pc(be) + " за " + T,
        w.one ? "держите сами бумаги и хотите застраховать их на " + T : "держите эти бумаги и хотите застраховать их на " + T,
        "готовы потерять " + inp + " целиком, если падения не будет"];
      no = [{ t: "ждёте роста", a: near(r, "call") }, back, early];

    } else if (r.type === "warrant" && r.structure === "cs") {
      be = S.calc.breakeven(r); var top = (r.strike2 || 150) - 100;
      yes = ["ждёте, что " + w.up + " на " + num(be) + "–" + pc(top) + " за " + T,
        "согласны отдать рост выше +" + pc(top) + ": за это вход дешевле, чем без потолка",
        "готовы потерять " + inp + " целиком, если роста не будет"];
      no = [{ t: "ждёте роста намного больше " + pc(top), a: near(r, "call") }, back, early];

    } else if (r.type === "warrant") {
      be = S.calc.breakeven(r);
      yes = ["ждёте, что " + w.up + " больше чем на " + pc(be) + " за " + T,
        "хотите получить рост с суммы " + rub(nom) + ", заплатив " + inp,
        "готовы потерять " + inp + " целиком, если роста не будет"];
      no = [same(r, "flat") || !same(r, "put")
        ? { t: "ждёте, что цена почти не изменится", a: near(r, "flat") }
        : { t: "ждёте падения", a: near(r, "put") }, back, early];

    } else if (r.type === "digital") {
      yes = ["ждёте, что " + (K > 0 ? w.up + " хотя бы на " + pc(K) + " за " + T : w.nm + " через " + T + " будет не ниже " + (K < 0 ? num(100 + K) + "% от старта" : "старта")),
        "вас устроит фиксированная выплата " + rub(nom * (r.digitalPct || 0) / 100) + ", даже если рост окажется больше",
        r.floorPct ? "готовы получить на погашении только " + num(r.floorPct) + "% номинала, если порог не взят"
          : "готовы потерять " + inp + " целиком, даже если до порога не хватит чуть-чуть"];
      no = [{ t: "ждёте сильного роста и хотите получить его весь", a: near(r, "call") }, back, early];

    } else if (r.type === "protection") {
      var f = r.protectionPct != null ? r.protectionPct : 100, p = (r.participation || 0) * 100, fx = S.fxGrowth(r);
      var part = p > 100.01 ? "ждёте роста и хотите получить его с коэффициентом " + pc(p)
        : p < 99.99 && p > 0 ? "ждёте роста и согласны на " + pc(p) + " от него: это цена защиты" : p > 0 ? "ждёте роста и хотите получить его целиком" : "ждёте роста и хотите в нём участвовать";
      if (K > 0) part = "ждёте роста больше чем на " + pc(K) + ": засчитывается всё, что выше, с коэффициентом " + pc(p);
      if (r.cap != null) part = "ждёте роста до +" + pc(r.cap) + ": он засчитается с коэффициентом " + pc(p) + ", дальше потолок";
      if (w.wo) part = "ждёте роста каждой бумаги: результат считается по худшей, с коэффициентом " + pc(p);
      if (fx) part = "ждёте роста и " + w.nm + ", и доллара: доход пересчитывается по курсу на погашении";
      yes = ["хотите через " + T + " получить не меньше " + (f >= 100 ? "номинала" : num(f) + "% номинала") + ", даже если " + (w.one ? w.down : "корзина упадёт"),
        part, "готовы принять кредитный риск эмитента: защита его не покрывает"];
      no = [{ t: "уверены в росте и готовы рискнуть вложенным", a: near(r, "call") },
        { t: "хотите получать доход до погашения: купонов здесь нет", a: near(r, "cpn") },
        { t: "деньги понадобятся раньше чем через " + T + ": защита действует только на погашении", a: RATES }];

    } else if (r.type === "autocall") {
      var cb = r.couponBarrier != null ? r.couponBarrier : r.protectionPct;
      yes = ["ждёте, что " + (w.one ? w.nm + " не упадёт" : "ни одна бумага корзины не упадёт") + " больше чем на " + pc(100 - cb),
        "хотите условный купон " + num(r.couponPa != null ? r.couponPa : q) + "% годовых и готовы отказаться от участия в росте",
        "готовы, что выпуск погасят раньше срока и деньги придётся размещать заново"];
      no = [{ t: w.one ? "ждёте сильного роста: участия в нём нет" : "ждёте сильного роста этих бумаг", a: near(r, "call") }, back, early];

    } else if (r.type === "revconv") {
      be = S.revconvBreakeven(r);
      yes = ["ждёте, что " + w.nm + " за " + T + " вырастет немного или упадёт не больше чем на " + pc(100 - (be || 100)),
        "хотите купон " + num(r.couponPa != null ? r.couponPa : q) + "% годовых, который платится при любой цене актива" + (r.cpnAtEnd ? ": одной суммой, в конце срока" : ""),
        "готовы терять вместе с активом, если он упадёт сильнее"];
      no = [{ t: "ждёте сильного роста: выплата ограничена купоном", a: near(r, "call") }, back, early];

    } else if (r.type === "rcdigital") {
      yes = ["ждёте, что " + w.nm + " через " + T + " будет не ниже " + (K ? num(100 + K) + "% от старта" : "старта"),
        "хотите один крупный купон в конце срока: " + rub(nom * S.rcdCoupon(r) / 100) + " на " + rub(nom) + " номинала",
        "готовы остаться без купона и терять вместе с активом, если он окажется ниже"];
      no = [{ t: "хотите получить купон при любой цене актива", a: near(r, "rc") }, back, early];

    } else if (r.type === "booster") {
      var up = (r.strike2 || 110) - (r.strike || 100), ku = (r.ku || q) / 100;
      yes = ["ждёте, что " + w.nm + " вырастет примерно на " + pc(up) + " за " + T,
        "хотите усилить этот рост: +" + pc(up) + " у актива дают вам +" + pc(up * ku),
        "готовы терять вместе с активом, если он упадёт"];
      no = [{ t: "ждёте роста намного больше " + pc(up) + ": дальше потолок", a: near(r, "call") }, back, early];

    } else if (r.type === "discount") {
      yes = ["уверены, что " + w.nm + " будет платить по своим долгам все " + T.replace(/^год$/, "12 месяцев"),
        "хотите знать результат в день покупки: платите " + inp + ", на погашении получаете " + rub(nom),
        "готовы ждать до погашения: купонов по дороге нет"];
      no = [{ t: "хотите заработать на росте рынка", a: near(r, "prot") }, { t: "хотите получать доход до погашения", a: near(r, "cpn") }, early];
    } else return null;
    return { yes: yes, no: no };
  }

  // Метки колонок — те же заливки, что у зон дохода и убытка на графике выше
  var SW = '<svg class="ft-sw" width="34" height="12" viewBox="0 0 34 12" aria-hidden="true">';
  var OK = SW + '<rect width="34" height="12" fill="#55C08A" fill-opacity=".34"/><path d="M0 .75h34" stroke="#55C08A" stroke-width="1.5"/></svg>';
  var NO = SW + '<defs><pattern id="ft-h" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0v6" stroke="#E0705A" stroke-width="1.6"/></pattern></defs>' +
    '<rect width="34" height="12" fill="url(#ft-h)"/><path d="M0 11.25h34" stroke="#E0705A" stroke-width="1.5"/></svg>';

  function html(r) {
    var f = of(r);
    if (!f) return "";
    return '<div class="ft"><div><h2>' + OK + "Подойдёт, если</h2><ul>" + f.yes.map(function (t) { return "<li>" + t + "</li>"; }).join("") +
      "</ul></div><div><h2>" + NO + "Не подойдёт, если</h2><ul>" + f.no.map(function (n) {
        return "<li>" + n.t + '<br><a href="' + n.a.href + '">Тогда: <span>' + n.a.text + "</span>" + NB + "↗</a></li>";
      }).join("") + "</ul></div></div>";
  }

  // Строки двух колонок стоят на общих линиях (subgrid); нет поддержки — просто две колонки
  var css = ".ft{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0 72px}" +
    ".section .ft h2{display:flex;align-items:center;gap:14px;margin:0 0 8px}" +
    ".ft-sw{flex:none;display:block}" +
    ".ft ul{list-style:none;margin:0;padding:0}" +
    ".ft li{padding:15px 0 17px;border-top:1px solid rgba(255,255,255,.09);font-size:15.5px;line-height:1.5;color:rgba(242,243,247,.9);text-wrap:pretty}" +
    ".ft li:first-child{border-top:0}" +
    ".ft li a{display:inline-block;margin-top:4px;font-size:14px;color:rgba(242,243,247,.66);text-decoration:none}" +
    ".ft li a span{color:#F2F3F7;text-decoration:underline;text-decoration-color:rgba(242,243,247,.35);text-underline-offset:4px}" +
    ".ft li a:hover span{text-decoration-color:currentColor}" +
    "@supports (grid-template-rows:subgrid){@media (min-width:761px){.ft{grid-template-rows:auto repeat(3,auto)}" +
    ".ft>div{display:grid;grid-row:span 4;grid-template-rows:subgrid}.ft ul{display:grid;grid-row:span 3;grid-template-rows:subgrid}}}" +
    "@media (max-width:760px){.ft{grid-template-columns:minmax(0,1fr);gap:26px}" +
    ".section .ft h2{margin:0 0 2px;font-family:var(--display,Montserrat,sans-serif);font-size:17px;color:#F2F3F7}" +
    ".ft li{padding:12px 0;font-size:15px}.ft li:last-child{padding-bottom:0}.ft li a{margin:0;padding:11px 0;margin-bottom:-6px}}";
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  window.Fit = { of: of, html: html };
})();
