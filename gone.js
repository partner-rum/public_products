// Старая ссылка на продукт, которого на витрине больше нет.
//
// Сейлз отправил клиенту /p/<id>.html, потом продукт сняли. Раньше клиент видел «ошибка 404»
// или список чужих выпусков. Теперь — что это было, когда сняли и что похожего есть сейчас.
// Зовёт instrument.html, когда id нет в каталоге; туда же ведут 404.html (адреса /p/…),
// board.html и offerings.html. Данные — data/gone.js, собирает make_gone.py.
//
// Выпуск уже размещён (есть в data/placements.js) — сразу открываем его паспорт: там Bid и документы.
(function () {
  var S = window.SITE, PU = window.PayoffUI;
  var MON = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  var NB = "\u00a0";
  var esc = function (s) { return S.esc(String(s == null ? "" : s)); };
  var glue = function (t) { return String(t).replace(/(\d) (год|лет|мес)/g, "$1" + NB + "$2").replace(/(CALL|PUT|ОФЗ|CS|CSI|S&P|Call) (\d)/g, "$1" + NB + "$2").replace(/ · /g, NB + "· "); };

  function load(src) {
    return new Promise(function (res) {
      var s = document.createElement("script");
      s.src = src; s.onload = function () { res(true); }; s.onerror = function () { res(false); };
      document.head.appendChild(s);
    });
  }
  function find(id) {
    var all = (window.GONE_DATA || {}).items || [], r = null;
    for (var i = 0; i < all.length; i++) if (all[i].id === id) r = all[i];
    return r;
  }
  function day(d) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || "");
    return m ? Number(m[3]) + NB + MON[Number(m[2]) - 1] + " " + m[1] : "";
  }

  // ── Похожие ────────────────────────────────────────────────────────────────
  // «S&P 500» и «S&P 500 (SPY)», «Курс CNY/RUB» и «CNYRUB» — один актив
  function asset(u) {
    u = String(u || "");
    var m = /ОФЗ[\s-]*(\d{5})/.exec(u);
    if (m) return "ofz" + m[1];
    if (/CNY/i.test(u)) return "cny";
    if (/USD\/?RUB/i.test(u)) return "usdrub";
    return u.replace(/\s*\([^)]*\)\s*$/, "").trim().toLowerCase();
  }
  // Страйк снятого выпуска стоит только в названии: «Варрант Call 107 на ВТБ», «страйк 105%»
  var strike = function (r) { var m = /(?:call|put|страйк)\s*(\d{2,3})(?!\d)/i.exec(r.name || ""); return Number(r.strike) || (m ? Number(m[1]) : 0); };
  var years = function (r) { var y = S.tenorYears(r); return y > 0 ? y : 0; };
  function similar(g, max) {
    var a = asset(g.underlying), y = years(g), bask = /корзин|^индекс rum/i.test(g.underlying || "") || !!g.basket;
    var cls = String(g.cls || "").replace(/^Индекс$/, "Индексы");
    var list = (S.INSTRUMENTS || []).filter(function (r) { return r.quote != null; }).map(function (r) {
      var sa = !!a && asset(r.underlying) === a, st = r.type === g.type, sc = !!cls && String(r.cls || "").replace(/^Индекс$/, "Индексы") === cls;
      var dy = y && years(r) ? Math.abs(years(r) - y) : 1, k0 = strike(g), k1 = strike(r), sk = !k0 || !k1 || k0 === k1;
      // Пут вместо колла — ставка в другую сторону: предлагаем, только если это тот же актив
      if (!sa && (r.structure === "put") !== (g.structure === "put")) st = false;
      return { r: r, asset: sa, type: st, same: st && (r.structure === "cs") === (g.structure === "cs") && (r.structure === "put") === (g.structure === "put") && !!r.fxGrowth === !!g.fxGrowth, term: !!y && dy < 0.05,
        strike: sk,
        ok: sa || (st && sc) ? 2 : st || sc ? 1 : 0,
        w: (sa ? 100 : 0) + (st ? 40 : 0) + (sc ? 20 : 0) + (g.structure && r.structure === g.structure ? 8 : 0) +
          (!sa && S.basketOf(r).on === bask ? 10 : 0) + (sk ? 4 : 0) - Math.min(18, dy * 6) };
    });
    var best = list.filter(function (x) { return x.ok === 2; });
    if (!best.length) best = list.filter(function (x) { return x.ok === 1 && x.type; });
    best.sort(function (p, q) { return q.w - p.w; });
    // Тот же актив нашёлся — чужими активами список не разбавляем
    if (best.length && best[0].asset) best = best.filter(function (x) { return x.asset; });
    return { top: best.slice(0, max), total: best.length, asset: !!(best[0] && best[0].asset) };
  }
  // Чем строка отличается от снятого продукта — одной фразой
  function diff(x) {
    if (!x.type) return "другая выплата";
    if (!x.same) return "похожая выплата";          // CALL и колл-спред — разная формула
    if (!x.strike) return x.term ? "тот же срок, другой страйк" : "другие страйк и срок";
    return x.term ? "те же выплата и срок" : x.asset ? "та же выплата, другой срок" : "та же выплата";
  }
  function rowHTML(x) {
    var r = x.r, h = PU.hero(r), sum = PU.fromRub(PU.entry(r)), bk = S.basketOf(r), name = S.displayName(r);
    // Актив уже назван в заголовке списка — в строках не повторяем
    if (x.asset) name = name.split(" · ").filter(function (p) { return r.underlying.indexOf(p) < 0; }).join(" · ") || name;
    return '<a class="gn-r" href="instrument.html?id=' + encodeURIComponent(r.id) + '">' + PU.glyph(r) +
      '<span class="gn-t"><b>' + esc(glue(name)) + "</b>" +
        (bk.on && S.displayName(r).indexOf(r.underlying) < 0 ? "<small>" + esc(r.underlying.split(/\s*\/\s*/).join(", ")) + "</small>" : "") +
        "<small>" + (sum ? sum.replace(/ /g, NB) + " · " : "") + diff(x) + "</small></span>" +
      '<span class="gn-v"><b>' + S.fmtSmart(h.v) + "%</b><small>" + h.label.split(" · ")[0].replace(/ (участия|в росте|капитала)$/, "") + "</small></span></a>";
  }
  function offRow(o) {
    var px = o.today && o.today.price != null ? o.today.price : o.price, img = o.hero && (o.hero.cover || o.hero.poster);
    return '<a class="gn-r gn-o" href="offerings.html#' + encodeURIComponent(o.id) + '">' +
      (img ? '<img src="' + esc(img) + '" alt="" loading="lazy">' : "") +
      '<span class="gn-t"><b>' + esc(o.name) + "</b><small>" + esc([o.reference, o.tenor].filter(Boolean).join(" · ")) + "</small></span>" +
      (px != null ? '<span class="gn-v"><b>' + S.fmtSmart(Number(px)) + "%</b><small>цена</small></span>" : "") + "</a>";
  }

  // ── Экран ──────────────────────────────────────────────────────────────────
  function html(g) {
    var off = g.from === "offering", sim = similar(g, off ? 3 : 4);
    var live = off ? ((window.OFFERINGS || {}).items || []).filter(function (o) { return o.status === "live" && !o.hidden; }).slice(0, 3) : [];
    var liveHTML = live.length ? "<h2>Сейчас на&nbsp;размещении</h2><div class=\"gn-l\">" + live.map(offRow).join("") + "</div>" : "";
    var short = String(g.underlying || "").replace(/\s*\([^)]*\)\s*$/, "");
    var has = (g.docs && g.docs.length) || g.isin, now = sim.asset ? "Вот что есть на&nbsp;тот&nbsp;же актив сейчас." : "Вот самое близкое из&nbsp;того, что есть сейчас.";
    var lead = off
      ? !has ? "На размещении этого выпуска больше нет. " + now : "На размещении этого выпуска больше нет. Если бумага уже у&nbsp;вас, её документы&nbsp;— здесь, а&nbsp;текущую котировку подскажет менеджер."
      : "Цена и&nbsp;условия из&nbsp;старой ссылки больше не&nbsp;действуют. " + now;
    var facts = off ? [["ISIN", g.isin], ["Серия", g.serial], ["Базовый актив", g.underlying], ["Срок", g.tenor]].filter(function (f) { return f[1]; }) : [];
    return '<div class="gn">' +
      '<div class="gn-a">' +
        '<p class="gn-k">' + (off ? "Снят с&nbsp;размещения " : "Снят с&nbsp;витрины ") + day(g.off) + "</p>" +
        "<h1>" + esc(glue(g.name)) + "</h1>" +
        '<p class="gn-p">' + lead + "</p>" +
        (facts.length ? '<dl class="gn-f">' + facts.map(function (f) { return "<div><dt>" + f[0] + "</dt><dd" + (f[0] === "ISIN" ? ' class="m"' : "") + ">" + esc(f[1]) + "</dd></div>"; }).join("") + "</dl>" : "") +
        (g.docs && g.docs.length ? '<ul class="gn-d">' + g.docs.map(function (d) { return '<li><a href="' + esc(d.file) + '" target="_blank" rel="noopener">' + esc(d.name) + "<span>PDF</span></a></li>"; }).join("") + "</ul>" : "") +
        '<div class="gn-act"><span id="gn-ct"></span></div>' +
      "</div>" +
      '<div class="gn-b">' +
        // Тот же актив важнее новых размещений на другую тему
        (sim.asset ? "" : liveHTML) +
        (sim.top.length ? "<h2>" + (sim.asset ? "Сейчас на " + esc(glue(short)) : "Похожие продукты сейчас") + '</h2><div class="gn-l">' + sim.top.map(rowHTML).join("") + "</div>" +
          '<p class="gn-n">Цены индикативные.</p>' : "") + (sim.asset ? liveHTML : "") +
        '<a class="gn-all" href="' + (sim.asset && sim.total > sim.top.length ? "board.html?q=" + encodeURIComponent(short) + '">Все на ' + esc(glue(short)) + " · " + sim.total
          : 'board.html">Все продукты · ' + (S.INSTRUMENTS || []).length) + "</a>" +
      "</div></div>";
  }

  var css =
    "@media (max-width:760px){html.gn-on header.nav{display:block}}" +
    ".gn{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:0 72px;align-items:start;margin:44px 0 24px}" +
    ".gn-k{margin:0;font-size:14px;color:#E9C49B}" +
    ".gn h1{margin:12px 0 0;font-family:Montserrat,Onest,system-ui,sans-serif;font-size:36px;font-weight:500;line-height:1.15;letter-spacing:-.01em;text-wrap:balance}" +
    ".gn-p{margin:16px 0 0;font-size:16px;line-height:1.6;color:rgba(242,243,247,.78);max-width:34em;text-wrap:pretty}" +
    ".gn-f{margin:26px 0 0;border-top:1px solid rgba(255,255,255,.11)}" +
    ".gn-f div{display:grid;grid-template-columns:130px minmax(0,1fr);gap:16px;padding:11px 0;border-bottom:1px solid rgba(255,255,255,.07);font-size:14.5px;line-height:1.45}" +
    ".gn-f dt{color:rgba(242,243,247,.64)}.gn-f dd{margin:0}.gn-f .m{font-family:'JetBrains Mono',Consolas,monospace;user-select:all}" +
    ".gn-d{list-style:none;margin:0;padding:0}.gn-d a{display:flex;align-items:baseline;justify-content:space-between;gap:16px;min-height:44px;padding:11px 0;border-bottom:1px solid rgba(255,255,255,.07);color:inherit;text-decoration:none;font-size:14.5px;line-height:1.45}" +
    ".gn-d span{flex:none;font-size:12.5px;color:rgba(242,243,247,.64)}" +
    ".gn-act{margin-top:28px}" +
    ".gn-b h2{margin:0 0 6px;font-family:Montserrat,Onest,system-ui,sans-serif;font-size:19px;font-weight:500;line-height:1.3}" +
    ".gn-l+h2,.gn-n+h2{margin-top:34px}" +
    ".gn-r{display:flex;align-items:center;gap:16px;min-height:72px;padding:12px 0;border-top:1px solid rgba(255,255,255,.07);color:inherit;text-decoration:none}" +
    ".gn-r:first-child{border-top:0}.gn-r .pu-gl{width:44px;height:44px}" +
    ".gn-o img{flex:none;width:84px;height:48px;object-fit:cover;border-radius:2px}" +
    ".gn-t{flex:1;min-width:0}.gn-t b{display:block;font-size:16px;font-weight:600;line-height:1.35;text-wrap:pretty}" +
    ".gn-r small{display:block;margin-top:3px;font-size:13px;line-height:1.4;color:rgba(242,243,247,.64)}" +
    ".gn-v{flex:none;text-align:right}.gn-v b{font-family:'JetBrains Mono',Consolas,monospace;font-size:17px;font-weight:500}" +
    ".gn-n{margin:10px 0 0;font-size:13px;color:rgba(242,243,247,.64)}" +
    ".gn-all{display:inline-flex;align-items:center;justify-content:center;min-height:46px;margin-top:18px;padding:0 20px;border:1px solid rgba(255,255,255,.2);border-radius:2px;color:inherit;text-decoration:none;font-size:14.5px;font-weight:500}" +
    "@media (hover:hover){.gn-r:hover .gn-t b,.gn-d a:hover{color:#F48834}.gn-all:hover{border-color:rgba(255,255,255,.45)}}" +
    ".gn a:focus-visible{outline:2px solid #F06E08;outline-offset:3px}" +
    "@media (max-width:1000px){.gn{grid-template-columns:minmax(0,1fr);gap:40px 0;margin-top:28px}}" +
    "@media (max-width:760px){.gn{margin-top:22px;gap:34px 0}.gn h1{font-size:27px;margin-top:8px}.gn-p{font-size:15.5px;margin-top:12px}.gn-act{margin-top:20px}" +
      ".gn-act .ct,.gn-act .ct-btn{width:100%}.gn-act .ct-btn{justify-content:center;min-height:48px}.gn-f{margin-top:20px}.gn-f div{grid-template-columns:112px minmax(0,1fr);gap:12px}" +
      ".gn-r{gap:12px;min-height:64px;padding:10px 0}.gn-r .pu-gl{width:40px;height:40px}.gn-o img{width:64px;height:40px}.gn-t b{font-size:15px}.gn-v b{font-size:15.5px}.gn-all{display:flex}}";

  // host — контейнер страницы; miss() — продукта нет и в архиве: страница показывает свой экран
  function show(id, host, miss) {
    var q = new URLSearchParams(location.search), ref = q.get("ref") ? "?ref=" + encodeURIComponent(q.get("ref")) : "";
    // Экран без карточки: на телефоне у неё своя шапка, поэтому возвращаем общую (и для битой ссылки)
    var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    document.documentElement.classList.add("gn-on");
    if (!id) { miss(); return; }
    Promise.all([load("data/gone.js?v=1"), load("data/offerings.js")]).then(function () {
      // Ссылка на карточку, а это выпуск на размещении — он открывается на своей странице
      var liveOff = ((window.OFFERINGS || {}).items || []).filter(function (o) { return o.id === id || (o.aliases || []).indexOf(id) >= 0; })[0];
      if (liveOff) { location.replace("offerings.html" + ref + "#" + encodeURIComponent(liveOff.id)); return; }
      var g = find(id);
      if (g && g.to) g = find(g.to) || g;
      if (!g) { miss(); return; }
      return (g.isin ? load("data/placements.js") : Promise.resolve()).then(function () {
        var pl = window.PLACEMENTS_DATA || {}, list = pl.issues || pl.items || [];
        if (g.isin && list.some(function (i) { return i.isin === g.isin; })) { location.replace("placements.html" + ref + "#" + encodeURIComponent(g.isin)); return; }
        document.title = g.name + " — снят с витрины · Rumberg";
        host.innerHTML = html(g);
        var ct = document.getElementById("gn-ct");
        if (ct && window.Contact) Contact.attach(ct, { title: g.name + " (снят с витрины)", short: g.name, url: location.href, id: g.id,
          label: g.from === "offering" ? "Спросить о выпуске" : "Попросить такой же", head: g.from === "offering" ? "Спросить о выпуске" : "Попросить такой же" });
        // Какие старые ссылки ещё открывают — видно в Метрике в параметрах визитов
        try { if (window.ym) ym(110759242, "params", { gone: g.id }); } catch (e) {}
      });
    }).catch(function () { miss(); });
  }
  window.Gone = { show: show, similar: similar, find: find };
})();
