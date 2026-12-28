/* Поиск в шапке — один на все страницы витрины.

   Зачем. Замер 28.08.2026: самая частая работа сейлза — «клиент назвал бумагу,
   дай ссылку» — стоила 4 клика плюс набор (главная → доска → поиск → продукт →
   копировать), и кнопка копирования была только у пяти продуктов дня из 104.
   Поиска на главной не было вовсе, хотя это пятый гайдлайн NN/g по юзабилити
   главных страниц. Теперь: набрал «Сбер» → в выдаче сразу кнопка «Ссылка» →
   готово. Один клик после набора вместо четырёх.

   Устройство. Самодостаточный IIFE со своими стилями, монтируется в .nav-in
   (она есть на всех страницах). Данные подтягиваются ЛЕНИВО, по первому фокусу:
   иначе каждая страница витрины тащила бы data/instruments.js (75 КБ) и
   data/placements.js (51 КБ) ради поля, в которое обычно не пишут.

   ISIN (08.10.2026, Руслан: «не могу вбить в поиске ISIN и найти размещённый выпуск»):
   ищутся и выпуски «На размещении» (data/offerings.js), не только размещённые; ISIN
   с кириллическими буквами-двойниками латиницы приводится к латинице; Enter, когда
   нашлись одни выпуски, открывает первый из них, а не пустую доску.

   Подключение: <script src="search.js?v=1"></script> перед </body>.
   Демо: ?findemo=1 — открыть выдачу сразу, без набора. */
(function () {
  "use strict";

  var LIMIT = 8;                       // строк в выдаче; больше — уже список, а не подсказка
  var MINQ = 2;                        // короче двух знаков ищет всё подряд
  var loaded = false, loading = null;
  var ROOT = ((document.currentScript || {}).src || "").replace(/search\.js.*$/, "");   // 404 отдаётся на любом пути
  var last = null;                     // что показано сейчас: из него берётся вопрос ассистенту

  // ── Данные ────────────────────────────────────────────────────────────────
  function loadScript(src) {
    return new Promise(function (res) {
      var s = document.createElement("script");
      s.src = ROOT + src;
      s.onload = function () { res(true); };
      s.onerror = function () { res(false); };   // файл не доехал — ищем по тому, что есть
      document.head.appendChild(s);
    });
  }

  function ensureData() {
    if (loaded) return Promise.resolve();
    if (loading) return loading;
    var need = [];
    if (!window.SITE_DATA) need.push(loadScript("data/instruments.js"));
    if (!window.PLACEMENTS_DATA) need.push(loadScript("data/placements.js"));
    if (!window.OFFERINGS) need.push(loadScript("data/offerings.js"));
    if (!window.GONE_NICK) need.push(loadScript("data/gone.js"));   // имена выпусков, под которыми их знает клиент
    if (!window.Find) need.push(loadScript("find.js?v=4"));
    loading = Promise.all(need).then(function () {
      loaded = true;
    });
    return loading;
  }

  // ── Что нашлось. Разбор запроса, синонимы, опечатки и «ближе всего» — общий модуль find.js;
  //    здесь только раскладка восьми строк по группам ─────────────────────────
  function norm(s) { return String(s || "").toLowerCase().replace(/ё/g, "е"); }
  function find(q) {
    var none = { prod: [], iss: [], off: [], total: 0, prodTotal: 0, issTotal: 0, offTotal: 0, pages: [] };
    if (norm(q).trim().length < MINQ || !window.Find) return none;
    var f = Find.search(q), exact = f.kind === "exact" || f.kind === "fix", lim = exact ? LIMIT : 5;
    // Выпусков на размещении — единицы, и это то, что продаётся прямо сейчас: места им — в
    // первую очередь (не больше трёх). Остальные делим, а не отдаём первому: иначе продукты
    // забирали все восемь строк и размещённые выпуски не показывались вообще, хотя нашлись
    var oTake = Math.min(f.off.length, 3), room = lim - oTake;
    var pn = f.prod.length, inum = f.iss.length;
    var pTake = inum ? Math.min(pn, Math.max(room - Math.min(inum, 3), Math.min(5, room))) : Math.min(pn, room);
    var iTake = Math.min(inum, Math.max(0, room - pTake));
    return { prod: f.prod.slice(0, pTake), iss: f.iss.slice(0, iTake), off: f.off.slice(0, oTake),
             total: pn + inum + f.off.length, prodTotal: pn, issTotal: inum, offTotal: f.off.length,
             kind: f.kind, note: f.note, ask: f.ask, pages: f.pages.slice(0, exact ? 1 : 3), f: f };
  }

  // ── Персональная ссылка: та же механика, что в колонке «Актуальные продукты»
  //    на главной. Метку кладёт metrika.js, когда сейлз входит по своей ссылке ──
  function refTag() {
    try {
      var v = localStorage.getItem("so_ref");
      return v && /^[\w.-]{1,40}$/.test(v) ? v : "";
    } catch (e) { return ""; }
  }
  function linkFor(id) {
    var base = location.origin + location.pathname.replace(/[^/]*$/, "");
    var u = base + "p/" + encodeURIComponent(id) + ".html";
    var r = refTag();
    return r ? u + "?ref=" + encodeURIComponent(r) : u;
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }
  function toast(text, isLink) {
    var old = document.querySelector(".sf-said");
    if (old) old.remove();
    var el = document.createElement("div");
    el.className = "sf-said";
    el.setAttribute("role", "status");
    el.textContent = isLink ? "Скопировать не удалось, ссылка: " + text : text;
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, isLink ? 9000 : 1800);
  }
  // Отказ буфера обрабатываем тремя уровнями: clipboard отклоняет запись, если
  // вкладка не в фокусе, и молчащая кнопка заставила бы отправить клиенту пустоту
  function copyLink(id, btn) {
    var url = linkFor(id);
    function ok() {
      btn.classList.add("done");
      setTimeout(function () { btn.classList.remove("done"); }, 1500);
      toast("Ссылка скопирована", false);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(ok, function () {
        if (legacyCopy(url)) ok(); else toast(url, true);
      });
    } else if (legacyCopy(url)) { ok(); } else { toast(url, true); }
  }

  // ── Разметка выдачи ───────────────────────────────────────────────────────
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function money(v, cur) {
    if (v == null) return "";
    var s = (Math.round(v * 100) / 100).toString().replace(".", ",");
    return s + (cur === "%" ? "%" : "");
  }

  // Главная цифра — та же, что в списке и на карточке: у защиты капитала участие, а не «100%»
  // цены входа, у купонных — купон. Рядом подпись, иначе столбец читался как один показатель
  function fig(r) {
    if (r.quote == null) return null;
    if (r.type === "protection" && r.participation != null) return [r.participation * 100, "участие"];
    if (r.type === "booster") return [r.ku || r.quote, "коэфф."];
    if (r.type === "autocall" || r.type === "revconv") return [r.couponPa != null ? r.couponPa : r.quote, "купон"];
    if (r.type === "rcdigital") return [r.couponPct != null ? r.couponPct : r.quote, "купон"];
    return [r.quote, r.type === "discount" ? "цена" : "премия"];
  }
  function rowProduct(x) {
    var r = x.r, f = fig(r);
    return '<div class="sf-row" role="option" data-go="instrument.html?id=' + esc(encodeURIComponent(r.id)) + '">' +
      '<a class="sf-main" href="instrument.html?id=' + esc(encodeURIComponent(r.id)) + '" tabindex="-1">' +
        '<span class="sf-nm">' + esc(r.name).replace(/(\d) (год|лет|мес)/g, "$1&nbsp;$2") + '</span>' +
        '<span class="sf-sub">' + esc([r.underlying, r.cls].filter(Boolean).join(" · ")) + '</span>' +
      '</a>' +
      (f ? '<span class="sf-q">' + esc(money(f[0], "%")) + "<small>" + f[1] + '</small></span>' : '') +
      '<button class="sf-copy" type="button" data-copy="' + esc(r.id) + '" ' +
        'title="Скопировать ссылку для клиента" aria-label="Скопировать ссылку на продукт ' + esc(r.name) + '">Ссылка</button>' +
    '</div>';
  }

  function rowIssue(x) {
    var i = x.r;
    return '<div class="sf-row" role="option" data-go="placements.html#' + esc(i.isin) + '">' +
      '<a class="sf-main" href="placements.html#' + esc(i.isin) + '" tabindex="-1">' +
        '<span class="sf-nm">' + esc((window.GONE_NICK || {})[i.isin] || i.serial || i.name) + '</span>' +
        '<span class="sf-sub">' + esc(i.isin) + '</span>' +
      '</a>' +
      (i.bid != null ? '<span class="sf-q sf-bid">' + esc(money(i.bid, "%")) + '</span>' : '') +
    '</div>';
  }

  function rowOffer(x) {
    var o = x.r, href = "offerings.html#" + encodeURIComponent(o.id);
    return '<div class="sf-row" role="option" data-go="' + esc(href) + '">' +
      '<a class="sf-main" href="' + esc(href) + '" tabindex="-1">' +
        '<span class="sf-nm">' + esc(o.name) + '</span>' +
        '<span class="sf-sub">' + esc([o.isin, o.statusLabel].filter(Boolean).join(" · ")) + '</span>' +
      '</a>' +
      (o.price != null ? '<span class="sf-q">' + esc(money(o.price, "%")) + '</span>' : '') +
    '</div>';
  }

  function render(panel, q, res) {
    if (norm(q).trim().length < MINQ) {
      panel.innerHTML = '<div class="sf-hint">Название, тикер, базовый актив или ISIN — от двух знаков</div>';
      return;
    }
    if (!window.Find) { panel.innerHTML = '<div class="sf-hint">Поиск не загрузился. Обновите страницу или откройте <a href="board.html">все продукты</a>.</div>'; return; }
    last = res.f;
    // Человек задал вопрос, а не назвал бумагу («что купить, если рынок упадёт») — ассистент первым
    var first = res.ask && !res.total, ask = rowAsk(res), html = "";
    if (first) html += ask;
    if (res.note) html += '<div class="sf-note">' + esc(res.note) + "</div>";
    if (!res.total && !res.pages.length && res.kind !== "isin" && !first) html += rowPop();
    if (res.prod.length) {
      html += '<div class="sf-cap">Продукты доски</div>' + res.prod.map(rowProduct).join("");
    }
    if (res.off && res.off.length) {
      html += '<div class="sf-cap">На размещении</div>' + res.off.map(rowOffer).join("");
    }
    if (res.iss.length) {
      html += '<div class="sf-cap">Размещённые выпуски</div>' + res.iss.map(rowIssue).join("");
    }
    // Два счёта, а не один общий: доска знает только продукты, размещённые
    // выпуски живут на своей странице. Ссылка «показать все 34 на доске»
    // обещала бы 34 позиции, а отдавала 7 — ровно тот класс вранья,
    // из-за которого на главной переделывали счётчик «104 шт.»
    if (res.prodTotal > res.prod.length) {
      html += '<a class="sf-all" href="board.html?q=' + encodeURIComponent(q.trim()) + '">' +
        'Ещё ' + (res.prodTotal - res.prod.length) + ' на доске →</a>';
    }
    if (res.issTotal > res.iss.length) {
      html += '<a class="sf-all" href="placements.html?q=' + encodeURIComponent(q.trim()) + '">' +
        'Ещё ' + (res.issTotal - res.iss.length) + ' в размещённых выпусках →</a>';
    }
    if (res.off && res.offTotal > res.off.length) {
      html += '<a class="sf-all" href="offerings.html">Ещё ' + (res.offTotal - res.off.length) + ' на размещении →</a>';
    }
    if (res.pages.length) html += (res.total || first ? '<div class="sf-cap">На сайте</div>' : "") + res.pages.map(rowPage).join("");
    if (!first && (res.note || !res.pages.length) && res.kind !== "exact" && res.kind !== "fix" && res.kind !== "isin") html += ask;
    panel.innerHTML = html;
  }
  // Точного ответа нет — вопрос уходит ассистенту одним нажатием, набирать заново не нужно.
  // На страницах без чата (события, ставки) вместо него — вся доска
  function rowAsk(res) {
    if (!window.Chat || !Chat.ask) return '<a class="sf-all" href="board.html">Все продукты ↗</a>';
    return '<button class="sf-row sf-ask" type="button" role="option" data-ask><svg width="18" height="18" viewBox="0 0 26 26" fill="none" aria-hidden="true">' +
      '<path d="M13 1.5c1.1 6.8 4.7 10.4 11.5 11.5-6.8 1.1-10.4 4.7-11.5 11.5C11.9 17.7 8.3 14.1 1.5 13 8.3 11.9 11.9 8.3 13 1.5Z" fill="#F06E08"/></svg>' +
      '<span class="sf-main"><span class="sf-nm">Спросить AI-ассистента</span><span class="sf-sub">' + esc(Find.question(res.f)) + "</span></span></button>";
  }
  function rowPop() {
    return '<div class="sf-pop">' + ["Сбербанк", "ОФЗ", "Золото", "S&P 500", "Защита капитала"].map(function (t) {
      return '<button type="button" data-q="' + esc(t) + '">' + esc(t) + "</button>"; }).join("") + "</div>";
  }
  function rowPage(p) {
    return '<div class="sf-row" role="option" data-go="' + esc(p.href) + '"><a class="sf-main" href="' + esc(p.href) + '" tabindex="-1"><span class="sf-nm">' + esc(p.t) + "</span></a></div>";
  }

  // ── Сборка ────────────────────────────────────────────────────────────────
  function injectCSS() {
    if (document.getElementById("sf-css")) return;
    var s = document.createElement("style");
    s.id = "sf-css";
    s.textContent = [
      // Поле свёрнуто в кнопку-лупу на ВСЕХ ширинах и раскрывается по нажатию
      // (или по «/»). Повод — 06.10.2026: поле стояло в одном ряду с логотипом,
      // пилюлей «Сотрудничество» и шестью пунктами меню и на 1024–1440px
      // сжималось до «Прод» или до нуля, а соседние пункты наезжали на его рамку.
      // На десктопе раскрытое поле ложится поверх правой части шапки, на
      // телефоне — второй строкой под ней.
      ".sf{display:none;position:relative;min-width:0;}",
      ".nav-in.sf-open .sf{display:block;}",
      ".sf-btn{flex:none;display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;",
      "  box-sizing:border-box;padding:0;border-radius:2px;border:1px solid rgba(255,255,255,.13);",
      "  background:rgba(255,255,255,.05);color:#F2F3F7;cursor:pointer;transition:border-color .18s,background .18s;}",
      ".sf-btn:hover{border-color:rgba(255,255,255,.3);background:rgba(255,255,255,.08);}",
      ".sf-btn svg{display:block;}",
      ".nav-in.sf-open .sf-btn{border-color:rgba(240,110,8,.55);}",
      "@media (min-width:901px){",
      "  .nav-in{position:relative;}",
      "  .nav-in.sf-open .sf{position:absolute;top:50%;transform:translateY(-50%);right:var(--sf-r,44px);",
      "    width:min(520px,calc(100% - 2*var(--sf-r,44px)));z-index:60;}",
      "  .nav-in.sf-open .sf-in{background:#22243B;box-shadow:0 0 0 6px #191A2F,0 10px 30px rgba(0,0,0,.5);}",
      "}",
      ".sf-in{width:100%;height:36px;box-sizing:border-box;background:rgba(255,255,255,.05);",
      "  border:1px solid rgba(255,255,255,.13);border-radius:2px;color:#F2F3F7;",
      "  font-family:'Onest',system-ui,sans-serif;font-size:13.5px;padding:0 12px 0 34px;",
      "  transition:border-color .18s,background .18s;}",
      ".sf-in::placeholder{color:rgba(242,243,247,.45);}",
      ".sf-in:focus{outline:none;border-color:rgba(240,110,8,.55);background:rgba(255,255,255,.07);}",
      ".sf-ic{position:absolute;left:11px;top:50%;transform:translateY(-50%);pointer-events:none;opacity:.5;}",
      ".sf-panel{position:absolute;top:calc(100% + 7px);left:0;right:0;min-width:330px;z-index:90;",
      "  background:#22243B;border:1px solid rgba(255,255,255,.13);border-radius:2px;",
      "  box-shadow:0 18px 48px rgba(0,0,0,.55);overflow:hidden;display:none;",
      "  max-height:min(70vh,520px);overflow-y:auto;}",
      ".sf.open .sf-panel{display:block;}",
      ".sf-cap{font-family:Onest, system-ui, sans-serif;font-size:11px;letter-spacing:normal;",
      "  text-transform:none;color:rgba(242,243,247,.45);padding:11px 14px 6px;}",
      ".sf-row{display:flex;align-items:center;gap:10px;padding:7px 10px 7px 14px;",
      "  border-top:1px solid rgba(255,255,255,.05);}",
      ".sf-cap + .sf-row{border-top:0;}",
      ".sf-row:hover,.sf-row.on{background:rgba(255,255,255,.055);}",
      ".sf-main{flex:1 1 auto;min-width:0;display:block;text-decoration:none;color:inherit;padding:3px 0;}",
      ".sf-nm{display:block;font-size:13.5px;font-weight:500;color:#F2F3F7;line-height:1.3;",
      "  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}",
      ".sf-sub{display:block;font-family:'JetBrains Mono',monospace;font-size:11px;",
      "  color:rgba(242,243,247,.5);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}",
      ".sf-q{flex:none;font-family:'JetBrains Mono',monospace;font-size:12.5px;color:rgba(242,243,247,.8);text-align:right;}",
      ".sf-q small{display:block;margin-top:1px;font-family:'Onest',system-ui,sans-serif;font-size:11px;color:rgba(242,243,247,.56);}",
      ".sf-in::-webkit-search-cancel-button{-webkit-appearance:none;appearance:none;}",
      ".sf-bid{color:#55C08A;}",
      ".sf-copy{flex:none;background:rgba(255, 255, 255, 0.063);border:1px solid rgba(240,110,8,.34);",
      "  color:#F48834;border-radius:2px;font-family:'Onest',system-ui,sans-serif;font-size:12px;",
      "  padding:6px 10px;cursor:pointer;transition:background .15s,color .15s;}",
      ".sf-copy:hover{background:rgba(255, 255, 255, 0.108);}",
      ".sf-copy.done{background:#F06E08;color:#191A2F;border-color:#F06E08;}",
      ".sf-copy.done::after{content:' ✓';}",
      ".sf-all{display:block;padding:11px 14px;border-top:1px solid rgba(255,255,255,.09);",
      "  font-size:12.5px;color:#F48834;text-decoration:none;}",
      ".sf-all:hover{background:rgba(255,255,255,.05);}",
      ".sf-hint{padding:14px;font-size:12.5px;line-height:1.5;color:rgba(242,243,247,.55);}",
      ".sf-hint a{color:#F2F3F7;}",
      ".sf-note{padding:13px 14px 9px;font-size:13px;line-height:1.45;color:#F2F3F7;text-wrap:pretty;}",
      ".sf-note + .sf-cap{padding-top:3px;}",
      ".sf-ask{width:100%;box-sizing:border-box;border:0;border-top:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.045);",
      "  font-family:'Onest',system-ui,sans-serif;text-align:left;color:inherit;cursor:pointer;gap:12px;min-height:52px;}",
      ".sf-ask:hover,.sf-ask.on{background:rgba(255,255,255,.1);}",
      ".sf-ask svg{flex:none;}.sf-ask .sf-sub{font-family:'Onest',system-ui,sans-serif;font-size:12px;color:rgba(242,243,247,.64);white-space:normal;}",
      ".sf-pop{display:flex;flex-wrap:wrap;gap:8px;padding:2px 14px 14px;}",
      ".sf-pop button{border:1px solid rgba(255,255,255,.16);border-radius:2px;background:transparent;color:#F2F3F7;",
      "  font-family:'Onest',system-ui,sans-serif;font-size:13px;padding:7px 11px;cursor:pointer;}",
      ".sf-pop button:hover{background:rgba(255,255,255,.07);}",
      ".sf-said{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:100001;",
      "  background:#22243B;border:1px solid rgba(255,255,255,.16);border-radius:2px;",
      "  padding:11px 16px;font-family:'Onest',system-ui,sans-serif;font-size:13px;color:#F2F3F7;",
      "  box-shadow:0 12px 34px rgba(0,0,0,.5);max-width:min(92vw,560px);word-break:break-all;}",
      // Тач-цель ≥44px и панель во всю ширину экрана: на телефоне выпадашка
      // шириной с поле (220px) была бы нечитаемой, а имена продуктов длинные
      "@media (max-width:900px){",
      // Хлебные крошки «Главная / Раздел»: ссылка была 17px в высоту — не попасть пальцем
      "  .crumbs a{display:inline-flex;align-items:center;min-height:44px;}",
      // 16px — минимум: при шрифте поля меньше 16px iPhone увеличивает страницу при
      // фокусе, и её потом приходится уменьшать пальцами (было 15 — увеличивал)
      "  .sf-in{height:44px;font-size:16px;}",
      "  .sf-panel{min-width:0;}",
      "  .sf-copy{padding:11px 12px;}",
      "  .sf-pop button{min-height:44px;font-size:14px;}.sf-note{font-size:14px;}.sf-ask .sf-sub{font-size:13px;}",
      "  .sf-row{padding:9px 10px 9px 14px;}",
      // Срок и условие стоят в конце имени — обрезать их нельзя: две строки вместо многоточия
      "  .sf-nm{white-space:normal;overflow:visible;font-size:14.5px;}.sf-sub{font-family:'Onest',system-ui,sans-serif;font-size:12.5px;}.sf-q{font-size:14px;}",
      "}",
      // Нажатие на телефоне: вместо синей вспышки Android — лёгкое затемнение самого
      // элемента. Своей обратной связи на нажатие на страницах не было вовсе
      "@media (hover:none) and (pointer:coarse){",
      "  a,button,summary,label,[role=button],[role=tab]{-webkit-tap-highlight-color:transparent;}",
      "  a:active,button:active,summary:active,[role=button]:active,[role=tab]:active{opacity:.7;transition:none;}",
      "}",
      "@media (prefers-reduced-motion:reduce){.sf-in,.sf-copy{transition:none;}}"
    ].join("");
    document.head.appendChild(s);
  }

  function mount() {
    var navIn = document.querySelector(".nav-in");
    if (!navIn || navIn.querySelector(".sf")) return;
    injectCSS();

    var box = document.createElement("div");
    box.className = "sf";
    box.innerHTML =
      '<svg class="sf-ic" width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">' +
        '<circle cx="7" cy="7" r="5" stroke="#F2F3F7" stroke-width="1.6"/>' +
        '<path d="M11 11 L14.5 14.5" stroke="#F2F3F7" stroke-width="1.6" stroke-linecap="round"/></svg>' +
      '<input class="sf-in" type="search" autocomplete="off" role="combobox" aria-expanded="false" ' +
        'aria-controls="sf-panel" aria-label="Поиск продукта, выпуска или базового актива" ' +
        'placeholder="Продукт, тикер, ISIN…">' +
      '<div class="sf-panel" id="sf-panel" role="listbox" aria-label="Результаты поиска"></div>';

    // Поле — в конце строки: на десктопе оно раскрывается поверх шапки
    // (position:absolute), на телефоне уходит второй строкой (order:9).
    // Кнопка-лупа стоит в разметке шапки (make_header.py)
    navIn.appendChild(box);
    var sbtn = navIn.querySelector(".sf-btn");
    if (!sbtn) return;

    var input = box.querySelector(".sf-in");
    var panel = box.querySelector(".sf-panel");
    var cur = -1;

    function open() { box.classList.add("open"); input.setAttribute("aria-expanded", "true"); }
    function close() { box.classList.remove("open"); input.setAttribute("aria-expanded", "false"); cur = -1; }

    // Раскрыть/свернуть поле целиком (кнопка-лупа, «/», Escape, клик мимо)
    function reveal() {
      navIn.style.setProperty("--sf-r", getComputedStyle(navIn).paddingRight);
      navIn.classList.add("sf-open");
      sbtn.setAttribute("aria-expanded", "true");
      input.focus();
    }
    function hide() {
      close();
      navIn.classList.remove("sf-open");
      sbtn.setAttribute("aria-expanded", "false");
    }
    sbtn.addEventListener("click", function (e) {
      e.stopPropagation();
      if (navIn.classList.contains("sf-open")) hide(); else reveal();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      var t = e.target, tag = t && t.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (t && t.isContentEditable)) return;
      e.preventDefault();
      reveal();
    });
    window.SearchBox = { hide: hide };

    function refresh() {
      var q = input.value;
      render(panel, q, loaded ? find(q) : { prod: [], iss: [], off: [], total: 0 });
      cur = -1;
      open();
    }

    input.addEventListener("focus", function () {
      open();
      ensureData().then(function () { if (box.classList.contains("open")) refresh(); });
    });
    input.addEventListener("input", function () {
      if (!loaded) { ensureData().then(refresh); return; }
      refresh();
    });

    function pick(row) {
      if (!row.hasAttribute("data-ask")) { location.href = row.getAttribute("data-go"); return; }
      var t = Find.question(last);
      hide(); input.value = ""; Chat.ask(t);
    }
    input.addEventListener("keydown", function (e) {
      var rows = [].slice.call(panel.querySelectorAll(".sf-row"));
      if (e.key === "Escape") { hide(); input.blur(); sbtn.focus(); return; }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (!rows.length) return;
        e.preventDefault();
        rows.forEach(function (r) { r.classList.remove("on"); });
        cur = e.key === "ArrowDown"
          ? (cur + 1) % rows.length
          : (cur <= 0 ? rows.length - 1 : cur - 1);
        rows[cur].classList.add("on");
        rows[cur].scrollIntoView({ block: "nearest" });
        return;
      }
      if (e.key === "Enter") {
        // Выбранная строка — туда; ничего не выбрано — на доску с этим запросом,
        // чтобы Enter никогда не был «ничего не произошло». Нашлись одни выпуски
        // (набрали ISIN) — к первому из них: на доске выпусков нет, она была бы пустой
        if (cur >= 0 && rows[cur]) { pick(rows[cur]); return; }
        var q = input.value.trim();
        var res = loaded && q.length >= MINQ ? find(q) : null;
        if (res && !res.prodTotal && rows.length) { pick(rows[0]); return; }
        if (q.length >= MINQ) location.href = "board.html?q=" + encodeURIComponent(q);
      }
    });

    panel.addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest(".sf-copy") : null;
      if (btn) { e.preventDefault(); e.stopPropagation(); copyLink(btn.getAttribute("data-copy"), btn); return; }
      var pop = e.target.closest ? e.target.closest("[data-q]") : null;
      if (pop) { e.stopPropagation(); input.value = pop.getAttribute("data-q"); refresh(); input.focus(); return; }
      var row = e.target.closest ? e.target.closest(".sf-row") : null;
      if (row && row.hasAttribute("data-ask")) { e.stopPropagation(); pick(row); return; }
      if (row && !e.target.closest(".sf-main")) location.href = row.getAttribute("data-go");
    });

    // Клик мимо: пустое поле сворачивается обратно в лупу, с текстом —
    // только закрывается выдача (набранное не теряется)
    document.addEventListener("click", function (e) {
      if (box.contains(e.target) || sbtn.contains(e.target)) return;
      if (input.value.trim()) close(); else hide();
    });

    if (/[?&]findemo=1/.test(location.search)) {
      reveal();
      ensureData().then(function () { input.value = "Сбер"; refresh(); });
    }
  }

  // Safari на iOS включает :active только при наличии обработчика касаний —
  // пустой пассивный слушатель прокрутку не тормозит
  document.addEventListener("touchstart", function () {}, { passive: true });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
