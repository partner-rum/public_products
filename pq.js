// pq.js — расчёт AI-ассистента по ссылке ?pq=<id>: читает запись у воркера и превращает её в
// продукт витрины. Общий для карточки (instrument.html?pq=) и печатного листа (onepager.html?pq=):
// раньше разбор жил только в листе, и клиент по ссылке из чата видел лист для печати.
// Цифры берутся ТОЛЬКО из записи, а не из адреса: параметры в адресе позволили бы показать
// официальную карточку Rumberg с любой ценой. Нужен data/lib.js (каталог — для имени актива).
// Новый тип расчёта в чате — новая ветка в item() и фраза в ask().
(function () {
  "use strict";
  var RAW = new URLSearchParams(location.search).get("pq") || "";
  var OK = /^[a-z0-9]{16}$/.test(RAW);
  var API = (location.hostname === "invest.rumberg.ru" ? "/api" : "https://so-leads.ruslan-sabirov.workers.dev") + "/pq";
  var NB = String.fromCharCode(160);

  function clean(v, max) { return String(v == null ? "" : v).replace(/[<>&"']/g, "").slice(0, max || 120); }
  function num(v) { return v == null || v === "" ? NaN : Number(v); }
  function tickers(r) {
    return Array.isArray(r.basket) ? r.basket.map(clean).filter(function (t) { return /^[A-Z0-9._-]{1,12}$/.test(t); }) : [];
  }
  function catalog() { return (window.SITE_DATA && (SITE_DATA.instruments || SITE_DATA.items)) || []; }

  // Актив — по названию из каталога витрины, если тикер там есть: у прайсера свои имена
  // («ЛУКОЙЛ»), а описания и соседние продукты ищутся по имени витрины («Лукойл (LKOH)»).
  function named(r) {
    var und = clean(r.underlying), name = clean(r.name, 240), tk = clean(r.ticker);
    if (tk && !r.isBond && tk.indexOf("/") < 0) {
      var hit = catalog().filter(function (x) {
        return x && typeof x.underlying === "string" && x.underlying.indexOf("/") < 0 && x.underlying.slice(-(tk.length + 2)) === "(" + tk + ")";
      })[0];
      if (hit) {
        und = hit.underlying;
        var parts = name.split(" · ");
        if (r.type === "warrant" && parts.length === 3) { parts[1] = und.replace(/\s*\([^)]*\)\s*$/, ""); name = parts.join(" · "); }
      }
    }
    return { und: und, name: name };
  }
  function base(r, extra) {
    var n = named(r);
    var o = { id: "chat-" + RAW, name: n.name, underlying: n.und, currency: clean(r.currency) || "RUB", tenor: clean(r.tenor),
      spot: 100, chg: 0, minNom: 1000000, chat: true, at: Number(r.at) || 0, code: clean(r.code), ticker: clean(r.ticker), isBond: r.isBond === true };
    for (var k in extra) o[k] = extra[k];
    return o;
  }

  // CALL, PUT, колл-спред и колл на корзину
  function warrant(r) {
    var q = num(r.quote), k = num(r.strike);
    if (["call", "put", "cs"].indexOf(r.structure) < 0) return null;
    if (!(q > 0 && q < 100) || !(k >= 20 && k <= 300)) return null;
    // Колл-спред (30.11.2026): потолок K₂ выше страйка, котировка меньше наибольшей выплаты K₂ − K
    var k2 = r.structure === "cs" ? num(r.strike2) : null;
    if (r.structure === "cs" && !(k2 >= k + 5 && k2 <= 400 && q < k2 - k)) return null;
    var bk = tickers(r);
    if (bk.length > 1) {   // корзина: режим и веса — в те же поля, что у корзин доски (S.basketOf)
      if (bk.length > 5 || r.structure !== "call") return null;   // колл-спреда на корзину чат не считает
      var avg = r.basketMode === "avg", bw = null;
      if (avg && Array.isArray(r.basketW) && r.basketW.length === bk.length) {
        var ws = r.basketW.map(Number), sum = ws.reduce(function (x, y) { return x + y; }, 0);
        if (ws.every(function (x) { return isFinite(x) && x >= 0; }) && Math.abs(sum - 100) < 0.6) bw = ws;
      }
      return base(r, { type: "warrant", structure: "call", basket: bk, basketMode: avg ? "avg" : "wo", basketW: bw, strike: k, strike2: null, quote: q });
    }
    return base(r, { type: "warrant", structure: r.structure, strike: k, strike2: k2, quote: q });
  }
  // Защита капитала: цена, участие, защита, страйк и потолок
  function protection(r) {
    var part = num(r.participation), floor = num(r.protectionPct), k = num(r.strike), cap = r.cap == null ? null : num(r.cap), q = num(r.quote);
    if (!(part > 0 && part <= 10) || !(floor >= 70 && floor <= 100) || !(k >= 80 && k <= 150) || !(q > 0 && q <= 200)) return null;
    if (cap != null && !(cap > 0 && cap <= 200)) return null;
    return base(r, { type: "protection", strike: k, participation: part, protectionPct: floor, cap: cap, quote: q });
  }
  // Дисконтная облигация: описание компании — у такой же бумаги доски
  function discount(r) {
    var q = num(r.quote), und = clean(r.underlying);
    if (!(q > 0 && q < 100)) return null;
    var hit = catalog().filter(function (x) { return x && x.type === "discount" && x.underlying === und && x.about; })[0];
    return base(r, { type: "discount", underlying: und, currency: "RUB", about: hit ? hit.about : "", quote: q });
  }
  // Реверс-конвертибл: купон платится один раз, на погашении (cpnAtEnd); years — срок числом,
  // подпись tenor — месяцами или годами; price — цена входа, % номинала (режим «купон → цена»)
  function revconv(r) {
    var cpn = num(r.couponPa), K = num(r.strike), yrs = num(r.years), price = r.price == null ? 100 : num(r.price);
    if (!(cpn > 0 && cpn <= 60) || !(K >= 50 && K <= 110) || !(yrs > 0 && yrs <= 6) || !(price >= 70 && price <= 110)) return null;
    return base(r, { type: "revconv", currency: "RUB", strike: K, couponPa: cpn, price: price, cpnAtEnd: r.cpnAtEnd === true, years: yrs, quote: cpn });
  }
  // Автоколл: одна бумага — basket не передаём, она описывается как базовый актив, а не как корзина
  function autocall(r) {
    var cpn = num(r.couponPa), B = num(r.protectionPct), CB = num(r.couponBarrier), AC = num(r.callBarrier);
    var per = num(r.obsPerYear), nc = Number(r.nonCall) || 0, yrs = Number(r.years) || 0, bk = tickers(r), price = r.price == null ? 100 : num(r.price);
    if (!(cpn > 0 && cpn <= 60) || !(B >= 40 && B <= 100) || !(CB >= 40 && CB <= 100) || !(AC >= 80 && AC <= 130)) return null;
    if ([1, 2, 4, 12].indexOf(per) < 0 || !(nc >= 0 && nc <= 60) || !(yrs >= 0 && yrs <= 6) || !(price >= 70 && price <= 110)) return null;
    if (!bk.length || bk.length > 5) return null;
    // Условия у автоколла перечислены в названии («барьер 60% · купон ежемесячно · без памяти · …») —
    // длинный ряд заголовком не читается: остаются актив, барьер и срок, прочее — в параметрах
    var np = clean(r.name, 240).split(" · "), name = np.length > 4
      ? np.slice(0, 2).concat(np.slice(2, -1).filter(function (t) { return /^барьер /.test(t); }), np.slice(-1)).join(" · ") : np.join(" · ");
    return base(r, { type: "autocall", name: name, price: price, basket: bk.length > 1 ? bk : null, couponPa: cpn, couponBarrier: CB, callBarrier: AC, protectionPct: B,
      nonCall: Math.round(nc), obsPerYear: per, memory: r.memory === true ? true : r.memory === false ? false : null, years: yrs || null, quote: cpn });
  }
  var KIND = { warrant: warrant, protection: protection, discount: discount, revconv: revconv, autocall: autocall };
  function item(r) { return r && KIND[r.type] ? KIND[r.type](r) : null; }

  // Ответ — всегда объект: { item } или { why: "bad" | "gone" | "net" }. Нет связи и «записи нет»
  // различаем: в первом случае поможет повтор, во втором — только новый расчёт.
  function load() {
    if (!OK) return Promise.resolve({ item: null, why: "bad" });
    var ctl = window.AbortController ? new AbortController() : null, t = ctl && setTimeout(function () { ctl.abort(); }, 12000);
    return fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: RAW }), signal: ctl ? ctl.signal : undefined })
      .then(function (r) {
        if (r.status === 404 || r.status === 422) return { item: null, why: "gone" };
        if (!r.ok) return { item: null, why: "net" };
        return r.json().then(function (d) { var it = d && d.ok ? item(d.item) : null; return it ? { item: it } : { item: null, why: "gone" }; });
      })
      .catch(function () { return { item: null, why: "net" }; })
      .then(function (x) { clearTimeout(t); return x; });
  }

  // ── День расчёта. Считаем по Москве: котировка живёт московский день ──
  var MON = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  function msk(ms) { return new Date(ms + 3 * 3600000).toISOString().slice(0, 10); }
  function day(it) {
    if (!(it.at > 0)) return null;
    var d = msk(it.at).split("-");
    return { today: msk(it.at) === msk(Date.now()), text: Number(d[2]) + NB + MON[Number(d[1]) - 1] };
  }
  function code(it) { return /^[A-Z2-9]{8}$/.test(it.code || "") ? it.code.slice(0, 4) + "-" + it.code.slice(4) : ""; }

  // ── Вопрос ассистенту «посчитай то же самое»: словами клиента, те же обороты, что у кнопок
  // пересчёта под ответом (askText и askAuto в chat.js) — воркер их точно понимает ──
  function n(v) { return String(Math.round(v * 100) / 100).replace(".", ","); }
  function asset(it) { return it.isBond || !it.ticker || it.ticker.indexOf("/") >= 0 ? it.underlying : it.ticker; }
  function ask(it) {
    var S = window.SITE, bk = S.basketOf(it), on = " на " + it.tenor;
    if (it.type === "warrant") {
      if (bk.on) return "Посчитай колл со страйком " + n(it.strike) + "% на " + (bk.avg ? "среднее по корзине: " : "худшую из корзины: ") +
        (bk.weights ? it.basket.map(function (t, i) { return t + " " + n(bk.weights[i]) + "%"; }).join(", ") : it.basket.join(", ")) + on;
      if (it.structure === "cs") return "Посчитай колл-спред со страйком " + n(it.strike) + "% и потолком " + n(it.strike2) + "% на " + asset(it) + on;
      return "Посчитай " + (it.structure === "put" ? "пут" : "колл") + " со страйком " + n(it.strike) + "% на " + asset(it) + on;
    }
    if (it.type === "protection") return "Посчитай защиту капитала на " + asset(it) + on + (it.protectionPct !== 100 ? ", защита " + n(it.protectionPct) + "%" : "") +
      (it.strike !== 100 ? ", рост считается от " + (it.strike > 100 ? "+" : "−") + n(Math.abs(it.strike - 100)) + "%" : "") + (it.cap != null ? ", потолок роста до +" + n(it.cap) + "%" : "");
    if (it.type === "discount") return "Посчитай дисконтную облигацию на " + it.underlying + on;
    if (it.type === "revconv") return "Посчитай реверс-конвертибл на " + asset(it) + on + ", страйк " + n(it.strike) + "%" + (it.price !== 100 ? ", по цене " + n(it.price) + "% номинала" : "");
    if (it.type === "autocall") {
      var ncm = Math.round(it.nonCall * 12 / it.obsPerYear);
      return "Посчитай автоколл на " + (it.basket ? it.basket.join(", ") : asset(it)) + on + (it.price !== 100 ? ", по цене " + n(it.price) + "% номинала" : "") +
        ", барьер " + n(it.protectionPct) + "%" + (it.couponBarrier !== it.protectionPct ? ", купонный барьер " + n(it.couponBarrier) + "%" : "") +
        (it.callBarrier !== 100 ? ", отзыв от " + n(it.callBarrier) + "%" : "") + ({ 12: ", купон ежемесячно", 2: ", купон раз в полгода", 1: ", купон раз в год" }[it.obsPerYear] || "") +
        (ncm ? ", первые " + ncm + " " + (ncm === 1 ? "месяц" : ncm < 5 ? "месяца" : "месяцев") + " без отзыва" : "") + (it.memory === false ? ", без памяти" : "");
    }
    return "";
  }

  window.PQ = { on: !!RAW, id: RAW, load: load, item: item, day: day, code: code, ask: ask,
    card: function () { return "instrument.html?pq=" + RAW; }, sheet: function () { return "onepager.html?pq=" + RAW + "&print=1"; } };
})();
