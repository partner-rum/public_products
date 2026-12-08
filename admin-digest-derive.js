/* Вывод идеи дайджеста из готового продукта доски/размещения.
   Общий код для админки (admin.html) и интеграционного теста — чтобы цифры в дайджесте
   не расходились с витриной и сейлз НЕ вводил их руками. Работает и в браузере, и в Node. */
(function (g) {
  "use strict";
  function num(v) { var n = Number(v); return isFinite(n) ? n : null; }
  function comma(v) { return String(v).replace(".", ","); }
  function rub(pct) { return Math.round(pct * 10).toLocaleString("ru-RU").replace(/ /g, " ") + " ₽ · " + comma(pct) + "% ном."; }
  function isFx(cur) { return /usd|eur|\$|€/i.test(String(cur || "")); }
  // Склонение: «1 наблюдение», «3 наблюдения», «5 наблюдений» — иначе в тексте
  // получалось «Первые 1 наблюдения».
  function plu(n, one, few, many) {
    var a = n % 10, b = n % 100;
    return (a === 1 && b !== 11) ? one : (a >= 2 && a <= 4 && (b < 12 || b > 14)) ? few : many;
  }
  // Срок в годах из строки («6 месяцев» → 0,5, «3 года» → 3). Дословно как
  // tenorYears в data/lib.js. Наивное «первое число строки» здесь не годится:
  // у полугодового выпуска оно давало бы шесть ЛЕТ, то есть купон за срок и число
  // наблюдений раздувались бы в двенадцать раз — и уехали бы клиенту в дайджест.
  function tenorYears(t) {
    var s = String(t || "");
    var m = /(\d+(?:[.,]\d+)?)\s*мес/i.exec(s);
    if (m) return parseFloat(m[1].replace(",", ".")) / 12;
    var y = /(\d+(?:[.,]\d+)?)/.exec(s);
    return y ? parseFloat(y[1].replace(",", ".")) : 0;
  }

  // Продукт доски (instruments.js) → идея. Возвращает {supported:false,reason} для неподдержанных.
  function fromBoard(p) {
    var t = p.type, strike = num(p.strike), strike2 = num(p.strike2), ku = num(p.ku), quote = num(p.quote);
    var base = { underlying: p.underlying || p.name, name: p.name, tenor: p.tenor || "",
                 fx: isFx(p.currency), p: { asset: p.underlying || p.name } };

    if (t === "warrant") {
      var structure = p.structure || "call";
      var isSpread = structure === "cs" || structure === "callspread";
      if (structure !== "call" && !isSpread) {
        return { supported: false, reason: "Тип варранта «" + structure + "» пока не поддержан в дайджесте (нет графика выплаты). Поддержаны call и call-spread (cs)." };
      }
      if (quote == null) return { supported: false, reason: "У продукта нет котировки (премии)." };
      base.family = "warrant"; base.kind = "Варрант";
      base.p.price = rub(quote); base.p.protection = "нет";
      if (isSpread && strike != null && strike2 != null) {
        var cap = strike2 - strike;
        base.metric = { v: "+" + comma(cap) + "%", k: "потолок роста" };
        base.p.upside = "рост актива до +" + comma(cap) + "%";
        base.payoff = { type: "callcap", premiumPct: quote, capPct: cap, strikePct: strike };
      } else {
        base.metric = { v: comma(quote) + "%", k: "премия от номинала" };
        base.p.upside = "рост актива, без потолка";
        base.payoff = { type: "call", premiumPct: quote };
        if (strike != null) base.payoff.strikePct = strike;
      }
      return base;
    }

    if (t === "booster") {
      if (strike == null || strike2 == null || ku == null) return { supported: false, reason: "У бустера не заданы strike/strike2/ku." };
      var bcap = Math.round((strike2 - strike) * ku / 100 * 100) / 100;
      base.family = "booster"; base.kind = "Бустер";
      base.metric = { v: "+" + comma(bcap) + "%", k: "максимум" };
      base.p.price = "100% номинала";
      base.p.upside = "×" + ku + "% в диапазоне " + strike + "–" + strike2 + "%, максимум +" + comma(bcap) + "%";
      base.p.protection = "нет";
      base.payoff = { type: "booster", kuPct: ku, capPct: bcap };
      return base;
    }

    if (t === "discount") {
      if (quote == null) return { supported: false, reason: "У дисконтной облигации нет цены (quote)." };
      var gain = Math.round((100 / quote - 1) * 100);
      base.family = "discount"; base.kind = "Дисконтная облигация";
      base.metric = { v: "+" + gain + "%", k: "доход к погашению" };
      base.p.price = rub(quote);
      base.p.upside = "+" + gain + "% к погашению по 100%";
      base.p.protection = "погашение по 100% номинала";
      base.payoff = { type: "fixed", entryPct: quote, gainPct: gain };
      return base;
    }

    if (t === "protection") {
      var floor = num(p.protectionPct); if (floor == null) floor = 100;
      var part = num(p.participation); if (part == null) part = 1;
      // participation в instruments.js — доля (1.2), на витрине показывается процентами
      var partPct = Math.round(part * 100);
      var K = strike != null ? strike : 100;
      // cap — потолок РОСТА БАЗОВОГО АКТИВА в п.п. от старта (так же читает его витрина,
      // calc.pct в data/lib.js). Максимальная выплата из него считается, а не равна ему:
      // при участии 90% и потолке +50% клиент получает не более +45%.
      var pcap = num(p.cap);
      if (pcap != null && 100 + pcap <= K) pcap = null;      // потолок ниже страйка — данные битые
      var maxGain = pcap != null ? Math.round(partPct / 100 * (100 + pcap - K) * 100) / 100 : null;
      base.family = "protection"; base.kind = "Структурная облигация · защита капитала";
      base.metric = { v: floor + "%", k: "защита капитала" };
      base.p.price = "100% номинала";
      base.p.upside = partPct + "% роста базового актива" + (K > 100 ? " выше +" + comma(K - 100) + "%" : "") +
                      (pcap != null ? " до +" + comma(pcap) + "%, максимум +" + comma(maxGain) + "%" : "");
      base.p.protection = floor + "%";
      base.payoff = { type: "protected", floorPct: floor, partPct: partPct, strikePct: K };
      if (pcap != null) base.payoff.capPct = pcap;
      return base;
    }

    if (t === "autocall") {
      // Купон и барьеры — обязательные параметры: без них продукт не описать,
      // а выдумывать их нельзя. Остальное (nonCall, наблюдения) необязательно.
      var cpn = num(p.couponPa), cb = num(p.couponBarrier), callB = num(p.callBarrier);
      var floorAC = num(p.protectionPct);
      if (cpn == null) return { supported: false, reason: "У автоколла не задан купон (couponPa)." };
      if (cb == null) return { supported: false, reason: "У автоколла не задан барьер купона (couponBarrier)." };
      var obsY = num(p.obsPerYear), nc = num(p.nonCall);
      // Число наблюдений за срок: из срока в годах и частоты. Срок в данных —
      // строка («3 года», «18 месяцев»), разбирает её tenorYears.
      var yrs = tenorYears(p.tenor);
      var obsTotal = (obsY != null && yrs > 0) ? Math.round(obsY * yrs) : null;
      var basket = Array.isArray(p.basket) ? p.basket : null;

      base.family = "coupon"; base.kind = "Автоколл";
      base.metric = { v: comma(cpn) + "% годовых", k: "условный купон" };
      base.p.price = "100% номинала";
      base.p.upside = "условный купон " + comma(cpn) + "% годовых, пока" +
                      (basket ? " худшая бумага корзины" : " базовый актив") +
                      " держится выше " + comma(cb) + "%";
      base.p.protection = floorAC != null ? "барьер " + comma(floorAC) + "% на погашении" : "барьерная";
      base.payoff = { type: "autocall", couponPa: cpn, couponBarrier: cb };
      if (callB != null) base.payoff.callBarrier = callB;
      if (floorAC != null) base.payoff.floorPct = floorAC;
      if (nc != null) base.payoff.nonCall = nc;
      if (obsTotal != null) base.payoff.obsTotal = obsTotal;
      if (obsY != null) base.payoff.obsPerYear = obsY;
      if (basket) base.payoff.basket = basket;
      return base;
    }

    if (t === "revconv") {
      // Купон реверс-конвертибла БЕЗУСЛОВНЫЙ и задан в % годовых (couponPa; на доске
      // котировка quote — он же). Дайджесту нужен купон ЗА СРОК: у его графика нет
      // оси времени, и годовая ставка дала бы и неверную высоту полки, и неверный
      // безубыток — у полугодового выпуска ровно вдвое.
      var rcPa = num(p.couponPa); if (!(rcPa > 0)) rcPa = quote;
      // Страйк нулём — деление на ноль в графике; купон нулём — «продукт», у которого
      // нет купона. Проверяем строго на ПОЛОЖИТЕЛЬНОЕ: num(null) отдаёт 0, а не null
      // (Number(null) === 0), поэтому сравнение с null пропускало бы пустое поле.
      var rcK = strike > 0 ? strike : 100;
      var rcYrs = tenorYears(p.tenor);
      if (!(rcPa > 0)) return { supported: false, reason: "У реверс-конвертибла не задан купон (couponPa)." };
      if (!(rcYrs > 0)) {
        return { supported: false, reason: "У реверс-конвертибла не распознан срок («" + (p.tenor || "") +
                 "») — без него не посчитать купон за срок и точку безубытка." };
      }
      var rcTotal = Math.round(rcPa * rcYrs * 100) / 100;
      base.family = "coupon"; base.kind = "Реверс-конвертибл";
      base.metric = { v: comma(rcPa) + "% годовых", k: "безусловный купон" };
      base.p.price = "100% номинала";
      base.p.upside = "купон " + comma(rcPa) + "% годовых (" + comma(rcTotal) +
                      "% за срок), выплачивается при любом сценарии";
      // «нет» дословно, БЕЗ числа: audienceOf/riskOf в data/digest-lib.js отличают
      // купон с защитой капитала от купона без неё по наличию «100» в этой строке,
      // и фраза вида «ниже 100% номинал уменьшается» перевернула бы смысл на
      // «капитал защищён на 100%».
      base.p.protection = "нет";
      base.payoff = { type: "revconv", couponPa: rcPa, couponPct: rcTotal, strikePct: rcK };
      return base;
    }

    if (t === "rcdigital") {
      // Купон здесь ОДИН и платится на дату оценки, поэтому основное поле — couponPct
      // (за срок). couponPa (годовой) и quote понимаются как запас совместимости:
      // у этого типа котировка на витрине и есть купон.
      var rdK = strike > 0 ? strike : 100;
      var rdCpn = num(p.couponPct);
      if (!(rdCpn > 0)) {
        var rdPa = num(p.couponPa), rdY = tenorYears(p.tenor);
        rdCpn = (rdPa > 0 && rdY > 0) ? Math.round(rdPa * rdY * 100) / 100 : quote;
      }
      if (!(rdCpn > 0)) {
        return { supported: false, reason: "У реверс-конвертибла с условным купоном не задан купон (couponPct)." };
      }
      base.family = "coupon"; base.kind = "Реверс-конвертибл с условным купоном";
      base.metric = { v: comma(rdCpn) + "%", k: "купон за срок" };
      base.p.price = "100% номинала";
      base.p.upside = "купон " + comma(rdCpn) + "% за срок, если актив не ниже " + comma(rdK) + "%";
      // «нет» дословно, без числа — см. пояснение у реверс-конвертибла выше.
      base.p.protection = "нет";
      base.payoff = { type: "rcdigital", couponPct: rdCpn, strikePct: rdK };
      return base;
    }

    if (t === "digital") {
      // У купонного варранта ДВЕ формы, и путать их нельзя: floorPct = 100 —
      // облигационная (вход по номиналу, он и возвращается), иначе — варрантная
      // (вход по премии, номинал НЕ возвращается). Один и тот же кадр на оба
      // обещал бы клиенту возврат вложенного, поэтому и пэйоффы в дайджесте разные.
      var dgK = strike > 0 ? strike : 100;
      var dgPay = num(p.digitalPct);
      var dgFloor = num(p.floorPct);
      if (!(dgPay > 0)) {
        return { supported: false, reason: "У купонного варранта не задан размер выплаты (digitalPct)." };
      }
      if (dgFloor === 100) {
        base.family = "coupon"; base.kind = "Купонный варрант · облигационная форма";
        base.metric = { v: comma(dgPay) + "%", k: "купон при активе ≥ " + comma(dgK) + "%" };
        base.p.price = "100% номинала";
        base.p.upside = "купон " + comma(dgPay) + "% номинала, если актив не ниже " + comma(dgK) + "%";
        base.p.protection = "100% номинала на погашении";
        base.payoff = { type: "digital", couponPct: dgPay, barrierPct: Math.round((dgK - 100) * 100) / 100 };
        return base;
      }
      if (!(quote > 0)) return { supported: false, reason: "У купонного варранта нет котировки (премии)." };
      base.family = "warrant"; base.kind = "Купонный варрант";
      base.metric = { v: comma(dgPay) + "%", k: "выплата при активе ≥ " + comma(dgK) + "%" };
      base.p.price = rub(quote);
      base.p.upside = "фиксированная выплата " + comma(dgPay) + "% номинала, если актив не ниже " +
                      comma(dgK) + "%; насколько выше — не важно";
      base.p.protection = "нет";
      base.payoff = { type: "callstep", strikePct: dgK, payoutPct: dgPay,
                      premiumPct: quote, floorPct: dgFloor > 0 ? dgFloor : 0 };
      return base;
    }

    return { supported: false, reason: "Тип продукта «" + t + "» не поддержан в дайджесте." };
  }

  // У размещений срок лежит числом-строкой («1.5»), у доски — уже словами («1,5 года»).
  // В дайджест он идёт как есть и печатается клиенту, поэтому голое число доводим
  // до человеческого вида, а готовую строку не трогаем.
  function tenorText(t) {
    var s = String(t == null ? "" : t).trim();
    if (!s || !/^\d+([.,]\d+)?$/.test(s)) return s;
    var n = parseFloat(s.replace(",", "."));
    var whole = Math.abs(n - Math.round(n)) < 1e-9 ? Math.round(n) : null;
    return comma(s) + " " + (whole == null ? "года" : plu(whole, "год", "года", "лет"));
  }

  // Срок из дат размещения и погашения: «10.12.2026» → «21.06.2027» = «6 месяцев».
  // Нужен, когда подпись «Срок» у выпуска пустая: без неё идея дайджеста печатала
  // клиенту «Срок —» (08.12.2026, варрант на ВТБ). Месяцы — до целого; ровные годы
  // и полугодия после года — годами («2 года», «1,5 года»), как подписаны продукты
  // на доске. Тот же расчёт подставляет срок в форму выпуска в админке.
  function dateOf(s) {
    var t = String(s || "").trim(), m, d, y, mo;
    if ((m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(t))) { d = +m[1]; mo = +m[2]; y = +m[3]; }
    else if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else return null;
    var x = new Date(Date.UTC(y, mo - 1, d));
    return (x.getUTCDate() === d && x.getUTCMonth() === mo - 1) ? x : null;
  }
  function termFromDates(from, to) {
    var a = dateOf(from), b = dateOf(to);
    if (!a || !b || b <= a) return "";
    var mo = Math.round((b - a) / 86400000 / 30.4375);
    if (mo < 1 || mo > 600) return "";
    if (mo % 12 === 0) return (mo / 12) + " " + plu(mo / 12, "год", "года", "лет");
    if (mo > 12 && mo % 6 === 0) return comma(mo / 12) + " года";
    return mo + " " + plu(mo, "месяц", "месяца", "месяцев");
  }

  // Страйк выпуска живёт ТОЛЬКО в названии («CALL 105») — отдельного поля у
  // размещения нет. Шаблон дословно тот же, что digitalStrike на offerings.html и
  // bdOffStrike в админке: разойдись они, карточка выпуска и дайджест напечатали
  // бы клиенту разные пороги одной бумаги.
  function offStrike(o) {
    var m = String(o.name || "").match(/CALL\s+(\d{2,3})(?:[.,](\d+))?/i);
    if (!m) return null;
    var v = Number(m[1] + (m[2] ? "." + m[2] : ""));
    return (isFinite(v) && v >= 50 && v <= 300) ? v : null;
  }

  // Уровни колл-спреда. Сначала поля записи (strike / capLevel / capPay — они есть
  // у свежих выпусков), иначе пара чисел из названия («CS 100-200», «колл-спред
  // 100–200%»): у старых записей этих полей не было вовсе, а название несёт уровни
  // всегда. capPay — максимальная ВЫПЛАТА в % номинала, она же (capLevel − strike).
  function csLevels(o, txt) {
    var K = num(o.strike), top = num(o.capLevel), pay = num(o.capPay);
    if (K == null || top == null) {
      var m = txt.match(/(\d{2,3})\s*[-–—]\s*(\d{2,3})/);
      if (m) {
        if (K == null) K = Number(m[1]);
        if (top == null) top = Number(m[2]);
      }
    }
    if (pay == null && K != null && top != null && top > K) pay = top - K;
    return { K: K, cap: pay };
  }

  // Выпуск «На размещении» (offerings.js) → идея дайджеста. Поддержано всё, что
  // ОДНОЗНАЧНО описывается цифрами самой записи: защита капитала, дисконтная (CLN),
  // купонный варрант, колл-спред и обычный CALL-варрант. Отказ остаётся там, где
  // параметров выплаты в записи нет вовсе (автоколл, реверс-конвертибл, Pre-IPO без
  // цены): выдумать их нельзя — они уедут клиенту в карточку и в PDF.
  //
  // ПОРЯДОК ПРОВЕРОК МЕНЯТЬ НЕЛЬЗЯ. Сначала семейства protection и discount (вход по
  // номиналу, двусмысленности нет), затем купонный варрант — в его названии стоит
  // «CALL 105», и проверка обычного варранта перехватила бы его, — затем колл-спред
  // (в названии тоже CALL и «CS 100-200»), обычный варрант последним. Та же грабля
  // с порядком уже стоила двух правок в risk_of печатного дайджеста.
  function fromOffering(o) {
    var txt = String((o.kind || "") + " " + (o.name || ""));
    var prem = num(o.price);
    var base = {
      underlying: o.reference || o.name, name: o.name,
      tenor: tenorText(o.tenor) || termFromDates(o.placement, o.maturity),
      fx: isFx(o.currency) || !!o.fx,
      p: { asset: o.reference || o.name },
    };
    // Рублёвые суммы карточка считает от номинала 1 000 ₽ — строку «Номинал» она
    // печатает сама, а поле p.nominal воркер в файл не пропускает. При другом
    // номинале цена входа в дайджесте разошлась бы с выпуском.
    var nom = num(o.nominal);
    if (nom != null && Math.abs(nom - 1000) > 0.5) {
      return { supported: false, reason: "У выпуска номинал " + comma(nom) +
        " ₽, а карточка дайджеста считает суммы от 1 000 ₽ — цифры разошлись бы." };
    }

    // ── Защита капитала ──
    if (o.family === "protection") {
      var floor = num(String(o.protection || "").replace("%", ""));
      // participation в offerings.js — строка («100%»), в отличие от доли на доске
      var partPct = num(String(o.participation == null ? "" : o.participation).replace("%", ""));
      var pf = { type: "protected", floorPct: floor != null ? floor : 100 };
      if (partPct != null) pf.partPct = partPct;
      base.family = "protection";
      base.kind = o.kind || "Структурная облигация · защита капитала";
      base.metric = { v: o.protection || (floor != null ? floor + "%" : ""), k: "защита капитала" };
      base.p.price = "100% номинала";
      base.p.upside = (o.participation || "100%") + " роста базового актива";
      base.p.protection = o.protection || (floor != null ? floor + "%" : "есть");
      base.payoff = pf;
      return base;
    }

    // ── Дисконтная облигация (CLN) ──
    if (o.family === "discount") {
      if (!(prem > 0)) {
        return { supported: false, reason: "У дисконтной облигации не задана цена входа (price)." };
      }
      var red = num(o.redeem); if (red == null) red = 100;
      // Кадр дайджеста подписан «погашение 100%» — при другом погашении он соврал бы.
      if (Math.abs(red - 100) > 0.01) {
        return { supported: false, reason: "Погашение выпуска — " + comma(red) +
          "% номинала, а кадр дайджеста рисует погашение по 100%." };
      }
      var gain = Math.round((100 / prem - 1) * 100);
      base.family = "discount";
      base.kind = o.kind || "Дисконтная облигация";
      base.metric = { v: "+" + gain + "%", k: "доход к погашению" };
      base.p.price = rub(prem);
      base.p.upside = "+" + gain + "% к погашению по 100%";
      base.p.protection = "погашение по 100% номинала";
      base.payoff = { type: "fixed", entryPct: prem, gainPct: gain };
      return base;
    }

    // ── Купонный варрант ──
    // Кириллицу только ЯВНЫМ классом: в JS `\w` — латиница, и шаблон вида
    // /купонн\w*\s+варрант/ не совпадёт. На этой грабле уже теряли развилку
    // исходов на карточке размещения.
    if (/купонн[а-яё]*\s+варрант|диджитал|digital/i.test(txt)) {
      var oPay = num(o.redeem), oK = offStrike(o);
      if (!(prem > 0)) {
        return { supported: false, reason: "У размещения не задана цена входа (price) — без премии купонный варрант не описать." };
      }
      if (!(oPay > 0)) {
        return { supported: false, reason: "У размещения не задан размер выплаты (redeem)." };
      }
      if (!(oK > 0)) {
        return { supported: false, reason: "В названии размещения не найден страйк («CALL 105»), а без него график выплаты не построить." };
      }
      // Выплата ≤ премии — почти всегда опечатка в разряде: такой выпуск не может
      // выйти в плюс ни при каком росте. Та же проверка стоит в форме доски.
      if (oPay <= prem) {
        return { supported: false, reason: "Выплата (" + comma(oPay) + "%) не больше премии (" +
          comma(prem) + "%) — продукт не может выйти в плюс. Проверьте цифры выпуска." };
      }
      base.family = "warrant"; base.kind = o.kind || "Купонный варрант";
      base.metric = { v: comma(oPay) + "%", k: "выплата при активе ≥ " + comma(oK) + "%" };
      base.p.price = rub(prem);
      base.p.upside = "фиксированная выплата " + comma(oPay) + "% номинала, если актив не ниже " +
                      comma(oK) + "%; насколько выше — не важно";
      base.p.protection = "нет";
      base.payoff = { type: "callstep", strikePct: oK, payoutPct: oPay, premiumPct: prem, floorPct: 0 };
      return base;
    }

    // ── Колл-спред: вход по премии, выплата растёт от страйка и упирается в потолок ──
    var cs = csLevels(o, txt);
    if (/колл-спред|call\s*-?\s*spread|\bcs\s*\d{2,3}\s*[-–—]\s*\d{2,3}/i.test(txt) || num(o.capLevel) != null) {
      if (!(prem > 0)) {
        return { supported: false, reason: "У колл-спреда не задана цена входа (price) — без премии график не построить." };
      }
      if (cs.K == null || !(cs.cap > 0)) {
        return { supported: false, reason: "У колл-спреда не видно уровней: нужны поля strike и capLevel (или capPay) либо пара уровней в названии — «CS 100–200»." };
      }
      if (cs.cap <= prem) {
        return { supported: false, reason: "Потолок выплаты (" + comma(cs.cap) + "% номинала) не больше премии (" +
          comma(prem) + "%) — продукт не может выйти в плюс. Проверьте цифры выпуска." };
      }
      base.family = "warrant"; base.kind = o.kind || "Варрант · колл-спред";
      base.metric = { v: "+" + comma(cs.cap) + "%", k: "потолок роста" };
      base.p.price = rub(prem);
      base.p.upside = "рост актива выше " + comma(cs.K) + "% — до +" + comma(cs.cap) + "% номинала";
      base.p.protection = "нет";
      base.payoff = { type: "callcap", premiumPct: prem, capPct: cs.cap, strikePct: cs.K };
      return base;
    }

    // ── Обычный CALL-варрант ──
    if (o.family === "warrant" || /варрант|warrant|\bcall\b/i.test(txt)) {
      if (!(prem > 0)) {
        return { supported: false, reason: "У варранта не задана цена входа (price) — без премии описать его нечем." };
      }
      var wK = offStrike(o);
      base.family = "warrant"; base.kind = o.kind || "Варрант";
      base.metric = { v: comma(prem) + "%", k: "премия от номинала" };
      base.p.price = rub(prem);
      base.p.upside = "рост актива" + (wK ? " выше " + comma(wK) + "%" : "") + ", без потолка";
      base.p.protection = "нет";
      base.payoff = { type: "call", premiumPct: prem };
      if (wK) base.payoff.strikePct = wK;
      return base;
    }

    // Список поддержанных типов живёт в подсказке формы: в строке списка он не
    // помещается, а причина по этому выпуску важнее перечисления.
    return { supported: false, reason: "Размещение «" + (o.kind || o.family || "—") +
      "» не выводится: в записи нет параметров выплаты, из которых строится график." };
  }

  // Авто-тексты «как заработать» и «структура выплаты» по типу продукта — чтобы сейлз
  // не описывал механику руками (она и так однозначно следует из типа и цифр).
  function attachHowPayout(r) {
    var pf = r.payoff || {}, cap = pf.capPct, ku = pf.kuPct, gain = pf.gainPct, entry = pf.entryPct, floor = pf.floorPct;
    // Ступенчатые пэйоффы проверяем ДО семейств: у купонного варранта семейство
    // «warrant», и общий варрантный текст обещал бы участие в росте, которого нет.
    if (pf.type === "callstep") {
      var cK = pf.strikePct, cPay = pf.payoutPct, cQ = pf.premiumPct;
      r.how = "Купонный варрант: инвестор оплачивает только премию (" + comma(cQ) +
              "% номинала) и получает фиксированную выплату " + comma(cPay) +
              "% номинала, если на дату оценки актив не ниже " + comma(cK) +
              "%. Насколько выше — не важно: выплата не растёт вместе с активом.";
      r.payout = "Актив на дату оценки не ниже " + comma(cK) + "% — выплата " + comma(cPay) +
                 "% номинала; ниже — выплаты нет, премия теряется полностью. Безубыток — сам страйк: " +
                 "результат меняется скачком, и премия окупается сразу, как только актив дошёл до " +
                 comma(cK) + "%.";
    } else if (pf.type === "rcdigital") {
      var dK = pf.strikePct, dC = pf.couponPct;
      r.how = "Реверс-конвертибл с условным купоном: покупка по номиналу. Актив на дату оценки не ниже " +
              comma(dK) + "% — возвращается номинал плюс купон " + comma(dC) +
              "% за срок; ниже — купона нет вовсе, а номинал уменьшается пропорционально падению от " +
              comma(dK) + "%.";
      // Отличие от обычного реверс-конвертибла называем БЕЗ отсылки к нему: решение
      // Руслана 08.09.2026 — клиенту продукт объясняем сам по себе.
      r.payout = "Выплата = номинал плюс купон " + comma(dC) + "% при активе не ниже " + comma(dK) +
                 "%; ниже — тело по перформансу от " + comma(dK) + "% и без купона. Безубыток — сам страйк.";
    } else if (r.family === "warrant") {
      r.how = "Варрант: инвестор оплачивает только премию и получает участие в росте базового актива на весь номинал, без маржин-коллов.";
      r.payout = pf.type === "callcap"
        ? "Выплата равна росту актива выше страйка (максимум +" + comma(cap) + "%), рассчитанному от номинала; премия не возвращается."
        : "Выплата равна росту актива выше страйка, рассчитанному от номинала; премия не возвращается.";
    } else if (r.family === "booster") {
      r.how = "Бустер: рост внутри диапазона засчитывается с коэффициентом " + ku + "% (максимум +" + comma(cap) + "%); при падении — участие один к одному, как в самой бумаге.";
      r.payout = "При росте — усиленное участие в динамике, максимум +" + comma(cap) + "%. При снижении выплата номинала уменьшается пропорционально падению актива.";
    } else if (r.family === "discount") {
      r.how = "Дисконтная облигация: покупка ниже номинала (" + entry + "%), погашение по 100%. Доход +" + gain + "% зафиксирован в день сделки и не требует роста рынка.";
      r.payout = "В дату погашения выплачивается 100% номинала. Промежуточных купонов нет.";
    } else if (pf.type === "autocall") {
      // Механика автоколла: наблюдения, память купона, досрочный отзыв, worst-of.
      // Тексты обычного купона здесь были бы неверны — там одна выплата и один барьер.
      var wo = pf.basket && pf.basket.length ? "худшая бумага корзины (" + pf.basket.join(", ") + ")" : "базовый актив";
      var per = pf.obsPerYear ? (pf.obsPerYear === 4 ? "ежеквартально" : pf.obsPerYear === 12 ? "ежемесячно" :
                pf.obsPerYear === 2 ? "раз в полгода" : pf.obsPerYear + " раза в год") : "на каждом наблюдении";
      var ncTxt = pf.nonCall
        ? (pf.nonCall === 1
            ? " На первом наблюдении выпуск не отзывается."
            : " Первые " + pf.nonCall + " " + plu(pf.nonCall, "наблюдение", "наблюдения", "наблюдений") +
              " выпуск не отзывается.")
        : "";
      // Полный состав корзины называем ОДИН раз, дальше короткая форма: иначе
      // список бумаг повторялся трижды в двух абзацах и забивал текст.
      var woShort = pf.basket && pf.basket.length ? "худшая бумага корзины" : "базовый актив";
      var callTxt = pf.callBarrier != null
        ? " Если на дату наблюдения " + woShort + " выше " + comma(pf.callBarrier) +
          "%, выпуск гасится досрочно с номиналом и купоном." : "";
      r.how = "Автоколл: условный купон " + comma(pf.couponPa) + "% годовых начисляется " + per +
              ", пока " + wo + " держится выше " + comma(pf.couponBarrier) +
              "%. Пропущенные купоны копятся и выплачиваются позже — это память купона." +
              ncTxt + callTxt;
      r.payout = "Купон выплачивается, когда " + woShort + " на дату наблюдения выше " +
                 comma(pf.couponBarrier) + "%; иначе купон не теряется, а переносится." +
                 (pf.floorPct != null
                   ? " На погашении номинал возвращается полностью, пока " + woShort + " выше " +
                     comma(pf.floorPct) + "%; ниже — выплата уменьшается пропорционально падению."
                   : " Условия погашения — в спецификации выпуска.");
    } else if (pf.type === "revconv") {
      // Ключ продукта — что падение считается ОТ СТРАЙКА, а купон безусловный и даёт
      // подушку. Без обеих оговорок тексты купонного семейства были бы строже правды.
      var rK = pf.strikePct != null ? pf.strikePct : 100;
      var rTot = pf.couponPct != null ? pf.couponPct : 0;
      var rBe = (rTot > 0 && rTot < 100) ? Math.round(rK * (100 - rTot) / 100 * 100) / 100 : null;
      r.how = "Реверс-конвертибл: покупка по номиналу, купон " + comma(pf.couponPa) +
              "% годовых начисляется независимо от того, куда пошёл базовый актив. Пока на дату оценки " +
              "актив не ниже " + comma(rK) + "%, возвращается полный номинал; ниже — номинал уменьшается " +
              "пропорционально падению от этого уровня." +
              (rBe != null ? " Купон за срок (" + comma(rTot) + "%) окупает снижение актива до " +
                             comma(rBe) + "%." : "");
      r.payout = "Выплата = купон " + comma(rTot) + "% за срок плюс номинал, если актив не ниже " +
                 comma(rK) + "%; если ниже — плюс тело по перформансу от " + comma(rK) +
                 "%. Роста выше " + comma(rK) + "% держатель не получает.";
    } else if (r.family === "protection") {
      // участие и страйк знаем не всегда (у первички в данных может не быть) — текст
      // подстраиваем, а не подставляем «100%» по умолчанию: это была бы выдуманная цифра
      var part = pf.partPct, K = pf.strikePct, pcap = pf.capPct;
      var above = K != null && K > 100 ? " выше +" + comma(K - 100) + "%" : "";
      var grow = (part != null ? part + "% роста базового актива" : "участие в росте базового актива") + above;
      // потолок называем максимальной ВЫПЛАТОЙ: клиенту важен его результат, а не уровень актива
      var maxGain = pcap != null && part != null
        ? Math.round(part / 100 * (100 + pcap - (K != null ? K : 100)) * 100) / 100 : null;
      var capTxt = maxGain != null ? " (максимум +" + comma(maxGain) + "%)"
                 : pcap != null ? " (рост актива засчитывается до +" + comma(pcap) + "%)" : "";
      r.how = "Защита капитала " + floor + "%: при погашении возвращается не менее " + floor +
              "% номинала плюс " + grow + capTxt + ".";
      r.payout = "Выплата = " + floor + "% номинала плюс " + grow + capTxt +
                 ". Если актив не вырос — возврат " + floor + "% номинала.";
    } else {
      r.how = "Диверсифицированная облигационная стратегия."; r.payout = "Выплата равна стоимости портфеля на дату погашения.";
    }
    return r;
  }

  // Корзина продукта доски: worst-of или по средней. Правило то же, что S.basketOf
  // в data/lib.js: поле basketMode, без него — слово «среднее» в названии; автоколл
  // описан по худшей бумаге своей веткой и сюда не попадает.
  var BK_AVG_RE = /(^|[^а-яё])средн(ее|яя|ей|ему|юю|ий|его|ем)([^а-яё]|$)/i;
  function basketInfo(p) {
    if (!p || p.type === "autocall" || !Array.isArray(p.basket) || p.basket.length < 2) return null;
    var avg = p.basketMode === "avg" || (p.basketMode == null && BK_AVG_RE.test(String(p.name || "")));
    var w = Array.isArray(p.basketW) && p.basketW.length === p.basket.length ? p.basketW : null;
    var eq = !w || w.every(function (x) { return x === w[0]; });
    var wt = eq ? "равные веса" : p.basket.map(function (t, i) { return t + " " + comma(w[i]) + "%"; }).join(", ");
    return avg ? {
      avg: true, gen: "корзины", nom: "корзина в среднем", Nom: "Корзина в среднем",
      lvl: "средний уровень корзины", with: "корзиной", noGrow: "корзина в среднем не выросла",
      reached: "корзина в среднем дошла до", went: "куда пошла корзина",
      how: "Уровень корзины — среднее изменение бумаг (" + wt + "), а не худшая из них: рост одних бумаг компенсирует падение других.",
      upside: "; уровень корзины — среднее изменение бумаг (" + wt + ")",
      fit: " в целом: результат считается по среднему изменению бумаг, а не по худшей",
      prot: " (по среднему изменению бумаг)"
    } : {
      avg: false, gen: "худшей бумаги корзины", nom: "худшая бумага корзины", Nom: "Худшая бумага корзины",
      lvl: "уровень худшей бумаги корзины", with: "худшей бумагой", noGrow: "худшая бумага корзины не выросла",
      reached: "худшая бумага корзины дошла до", went: "куда пошли бумаги корзины",
      how: "Все условия считаются по худшей бумаге корзины, а не по средней.",
      upside: "",
      fit: " — всех бумаг сразу: результат считается по худшей из них",
      prot: " (по худшей бумаге)"
    };
  }
  // Тексты идеи написаны про один актив («рост актива», «актив не ниже»). У корзины
  // подставляем её подлежащее — шаблоны выше живут в этом же файле, поэтому замены
  // точные, а не угадывание. Порядок важен: длинные обороты раньше коротких.
  function basketWords(s, b) {
    if (!s) return s;
    return String(s)
      .replace(/при активе не ниже/g, "при уровне " + b.gen + " не ниже")
      .replace(/Актив на дату оценки/g, b.Nom + " на дату оценки")
      .replace(/актив не ниже/g, b.nom + " не ниже")
      .replace(/актив не вырос/g, b.noGrow)
      .replace(/актив дошёл до/g, b.reached)
      .replace(/куда пошёл базовый актив/g, b.went)
      .replace(/снижение актива/g, "снижение " + b.gen)
      .replace(/вместе с активом/g, "вместе с " + b.with)
      .replace(/базового актива/g, b.gen)
      .replace(/(рост[ауе]?) актива/g, "$1 " + b.gen);
  }
  function applyBasket(r, product) {
    var b = basketInfo(product);
    if (!b) return r;
    var U = r.underlying, pf = r.payoff || {};
    r.how = basketWords(r.how, b) + " " + b.how;
    r.payout = basketWords(r.payout, b);
    if (r.p && r.p.upside) r.p.upside = basketWords(r.p.upside, b) + b.upside;
    // «Кому подходит» (экран) и «Риск» (экран и печать) дайджест пишет сам по семейству —
    // про корзину он не знает, поэтому для ходовых форм отдаём готовый текст
    // (поля idea.audience / idea.risk оба рендера понимают как переопределение).
    if (pf.type === "callstep") {
      r.audience = "Подходит, если вы ждёте, что " + b.lvl + " «" + U + "» к дате оценки будет не ниже " +
        comma(pf.strikePct) + "%, и вам достаточно фиксированной выплаты " + comma(pf.payoutPct) +
        "% номинала: насколько выше порога, значения не имеет. Риск ограничен премией.";
      r.risk = "Риск ограничен премией, но он «всё или ничего»: если на дату оценки " + b.lvl +
        " хоть немного ниже " + comma(pf.strikePct) + "%, выплаты нет вовсе и премия теряется полностью.";
    } else if (r.family === "warrant") {
      r.audience = "Подходит, если вы ждёте рост корзины «" + U + "»" + b.fit +
        ". Экспозиция усиленная, риск ограничен: оплачивается только премия, без маржин-коллов.";
      r.risk = "Риск ограничен премией: если " + b.noGrow + " к погашению, премия теряется полностью, " +
        "вложенные средства не возвращаются.";
    } else if (r.family === "protection") {
      var f = pf.floorPct != null ? pf.floorPct : 100;
      r.audience = (f < 100
        ? "Осторожным клиентам: возврат не менее " + comma(f) + "% номинала плюс участие в росте корзины «"
        : "Осторожным клиентам: полная защита капитала плюс участие в росте корзины «") + U + "»" + b.prot + ".";
    }
    return r;
  }

  g.digestTermFromDates = termFromDates;

  g.deriveDigestIdea = function (product, source) {
    if (!product) return { supported: false, reason: "Продукт не выбран." };
    var r = source === "offering" ? fromOffering(product) : fromBoard(product);
    if (r && r.supported === false) return r;
    r.supported = true;
    r = attachHowPayout(r);
    return source === "offering" ? r : applyBasket(r, product);
  };
})(typeof window !== "undefined" ? window : globalThis);
