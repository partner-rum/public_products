/* Поведение общей шапки. Разметку вписывает в страницы make_header.py, стили — brand/brand.css.
   Компьютер: имя раздела — ссылка, под ним список страниц раздела (наведение, стрелка или клавиатура).
   Телефон (до 900px): одна строка на всех экранах —
     слева  «‹ откуда пришли» или логотип, если пришли извне (клиент из мессенджера видит, чей это сайт);
     центр  имя страницы, когда заголовок ушёл под шапку;
     справа действие страницы (☆ у карточки, ✦ в открытом выпуске), поиск, меню.
   Внизу экрана телефона — вкладки (nav.tb), те же пять, что на главной.
   Страницы управляют ею через window.Hd:
     Hd.title(текст)                         — имя страницы (карточка продукта, статья)
     Hd.state({title, back, warm})           — вкладки главной: back = {label, fn} или null
     Hd.scrolled(да/нет)                     — вкладки сами следят за своим заголовком
     Hd.push({title, back, over, from})      — открыли экран поверх страницы (выпуск, статья)
     Hd.pop()                                — закрыли его
     Hd.action(узел)                         — действие страницы вместо ✦
   Подключение: <script src="header.js?v=1"></script> перед search.js. */
(function () {
  "use strict";
  // prefers-reduced-motion — для всех страниц: модуль стоит на каждой, а свои правила есть не у всех.
  // У animation-* !important нет намеренно: страницы с осмысленной заменой движения выигрывают сами.
  var rm = document.createElement("style");
  rm.textContent = "@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation-duration:.001ms;animation-iteration-count:1;transition-duration:.001ms !important;scroll-behavior:auto !important;}}";
  document.head.appendChild(rm);

  var H = document.querySelector("header.hd");
  if (!H) return;
  var D = document, R = D.documentElement;
  var mq = function (q) { return !!(window.matchMedia && matchMedia(q).matches); };
  var phone = function () { return mq("(max-width: 900px)"); };
  var tabsOn = function () { return mq("(max-width: 860px)"); };            // вкладки главной живут до 860px
  var $ = function (s) { return H.querySelector(s); };
  var nav = $(".hd-nav"), backEl = $(".hd-back"), tEl = $(".hd-t"), burger = $(".hd-m"), aiBtn = $(".hd-ai"), right = $(".hd-r");
  var onIndex = /^\/?(index\.html)?$/.test(location.pathname.split("/").pop());

  // ── Откуда пришли ─────────────────────────────────────────────────────────
  var NAMES = { "": "Главная", "index.html": "Главная", "board.html": "Продукты", "offerings.html": "На размещении",
    "placements.html": "Размещённые", "research.html": "Утро", "screener.html": "Ставки", "about.html": "Библиотека",
    "digest.html": "Дайджест", "ideas.html": "Разборы", "events.html": "События", "partners.html": "Сотрудничество",
    "company.html": "О компании", "guide.html": "Путеводитель", "map.html": "Карта", "market.html": "Рынок",
    "forecast.html": "Прогноз", "risk.html": "Карта риска", "calendar.html": "Календарь", "trade.html": "Как купить",
    "svodka.html": "Сводка", "me.html": "Кабинет" };
  var TAB_NAMES = { home: "Главная", prod: "Продукты", mkt: "Рынок", iss: "Выпуски" };
  function cameFrom() {
    try {
      if (!D.referrer || history.length < 2) return null;
      var u = new URL(D.referrer);
      if (u.origin !== location.origin || u.pathname + u.search === location.pathname + location.search) return null;
      // /p/<id>.html — переадресация из ссылки клиенту: он пришёл из мессенджера, «назад» закрыло бы сайт
      if (/^\/p\//.test(u.pathname)) return null;
      var page = u.pathname.split("/").pop(), name = NAMES[page] || (/^lib-/.test(page) ? "Библиотека" : "Назад");
      // С телефона доска сама пересылает в карточку: человек её не видел
      if (page === "board.html" && !/[?&](full|cmp)=/.test(u.search) && tabsOn()) name = "Назад";
      if (page === "" || page === "index.html") {
        try { var t = (JSON.parse(sessionStorage.getItem("so_tabs_v1") || "null") || {}).cur; if (TAB_NAMES[t]) name = TAB_NAMES[t]; } catch (e) {}
      }
      return name;
    } catch (e) { return null; }
  }
  function goBack(fallback) {
    // Страховка: история назад не увела — идём по обычной ссылке
    var moved = false;
    function m() { moved = true; }
    window.addEventListener("pagehide", m, { once: true });
    window.addEventListener("popstate", m, { once: true });
    history.back();
    setTimeout(function () { if (!moved && !D.hidden) location.href = fallback || "index.html"; }, 800);
  }

  // ── Состояние строки на телефоне ──────────────────────────────────────────
  // back: {label, fn | href}; warm — подписывать, куда вернёт, вместо логотипа
  var from = onIndex ? null : cameFrom();
  var parent = backEl.hidden ? null : { label: backEl.querySelector("span").textContent, href: tabHref(backEl) };
  var base = { title: H.getAttribute("data-t") || "", back: from ? { label: from, fn: function () { goBack(parent ? parent.href : "index.html"); } } : parent, warm: !!from };
  var over = null, sc = false;
  function tabHref(a) {
    var t = a.getAttribute("data-tab");
    return t && tabsOn() ? "index.html#" + t : a.getAttribute("href");
  }
  function draw() {
    var s = over ? { title: over.title, back: over.back || base.back, warm: over.back ? over.warm !== false : base.warm } : base;
    backEl.hidden = !s.back;
    if (s.back) {
      backEl.querySelector("span").textContent = s.back.label;
      backEl.setAttribute("aria-label", s.back.label === "Назад" ? "Назад" : "Назад: " + s.back.label);
      backEl.setAttribute("href", s.back.href || "index.html");
    }
    tEl.textContent = s.title || "";
    H.classList.toggle("warm", !!(s.back && s.warm));
    H.classList.toggle("sc", sc && !!s.title);
  }
  function scrolled(v) { v = !!v; if (v !== sc) { sc = v; H.classList.toggle("sc", sc && !!(over ? over.title : base.title)); } }
  backEl.addEventListener("click", function (e) {
    var b = (over && over.back) || base.back;
    if (b && b.fn) { e.preventDefault(); b.fn(); }
  });

  // Заголовок страницы ушёл под шапку — показываем её имя в строке. Экран поверх страницы
  // прокручивается сам: за ним следим отдельно
  var obs = null, ovEl = null;
  function onOver() { scrolled(ovEl.scrollTop > (over && over.from || 90)); }
  function watch() {
    if (obs) { obs.disconnect(); obs = null; }
    if (onIndex || ovEl || !("IntersectionObserver" in window)) return;
    // .art-title — заголовок статьи, открытой внутри Библиотеки: h1 там у самого раздела
    var h = [].filter.call(D.querySelectorAll("h1, .art-title"), function (x) { return x.getClientRects().length; })[0];
    if (!h) { scrolled(false); return; }
    obs = new IntersectionObserver(function (es) {
      var r = es[es.length - 1]; scrolled(!r.isIntersecting && r.boundingClientRect.height > 0 && r.boundingClientRect.top < 60);
    }, { rootMargin: "-58px 0px 0px 0px" });
    obs.observe(h);
  }

  window.Hd = {
    title: function (t) { base.title = t || ""; draw(); },
    state: function (o) { base = { title: o.title || "", back: o.back || null, warm: o.warm !== false }; sc = false; draw(); },
    scrolled: scrolled,
    push: function (o) {
      over = o; sc = false;
      if (ovEl) ovEl.removeEventListener("scroll", onOver);
      ovEl = o.over || null;
      if (ovEl) ovEl.addEventListener("scroll", onOver, { passive: true });
      draw();
      watch();
    },
    pop: function () { if (!over) return; over = null; sc = false; if (ovEl) ovEl.removeEventListener("scroll", onOver); ovEl = null; draw(); watch(); },
    warm: function () { return !!from; },
    action: function (el) { if (aiBtn) aiBtn.remove(); aiBtn = null; right.insertBefore(el, right.firstChild); R.classList.remove("hd-ai-on"); },
    phone: phone
  };
  draw();
  // Страницы зовут шапку через очередь: (window.HdQ = window.HdQ || []).push(function (Hd) { … })
  var q = window.HdQ || [];
  window.HdQ = { push: function (f) { f(window.Hd); } };
  [].forEach.call(q, function (f) { f(window.Hd); });
  if (D.readyState === "complete") watch(); else window.addEventListener("load", watch);

  // ── Вкладки внизу экрана (телефон) ─────────────────────────────────────────
  // Обычные ссылки на вкладки главной. Два отличия: AI открывает ассистента здесь же, если он есть
  // на странице; вкладка, из которой пришли, возвращает назад по истории — тот же список на том же месте
  var tb = D.querySelector("nav.tb");
  if (tb) {
    R.classList.add("tb-on");
    var len0 = history.length, own = tb.querySelector("[aria-current]"), aiTab = tb.querySelector("[data-tb=ai]"), chatOn = false;
    tb.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a"); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
      if (a === aiTab) {
        if (window.Chat && Chat.open) { e.preventDefault(); if (chatOn) Chat.close(); else Chat.open(); }
        return;
      }
      // Из открытого чата: его запись в истории заменяем, иначе «назад» снова открывал бы чат
      if (chatOn) { e.preventDefault(); location.replace(a.href); return; }
      if (from && from === TAB_NAMES[a.getAttribute("data-tb")] && /\/(index\.html)?$/.test(D.referrer.split(/[?#]/)[0]) && history.length === len0 && !over) { e.preventDefault(); goBack(a.href); }
    });
    var watchChat = function () {
      var p = D.querySelector(".ca-panel"); if (!p || !window.MutationObserver) return;
      new MutationObserver(function () {
        var on = p.classList.contains("on"); if (on === chatOn) return;
        chatOn = on;
        if (on) aiTab.setAttribute("aria-current", "true"); else aiTab.removeAttribute("aria-current");
        if (own) { if (on) own.removeAttribute("aria-current"); else own.setAttribute("aria-current", "true"); }
      }).observe(p, { attributes: true, attributeFilter: ["class"] });
    };
    if (D.readyState === "complete") watchChat(); else window.addEventListener("load", watchChat);
  }

  // ── ✦ ассистент ───────────────────────────────────────────────────────────
  // На телефоне он живёт в шапке: плавающая кнопка закрывала цены и кнопки под собой
  if (aiBtn) {
    R.classList.add("hd-ai-on");
    aiBtn.addEventListener("click", function () {
      if (over && over.ask && window.Chat && Chat.ask) { Chat.ask(over.ask); return; }
      if (window.Chat && Chat.open) Chat.open();
    });
  }

  // ── Компьютер: списки страниц раздела ─────────────────────────────────────
  var secs = [].slice.call(nav.querySelectorAll(".hd-s"));
  function shut(except) {
    secs.forEach(function (s) { if (s !== except) { s.classList.remove("open"); s.querySelector(".hd-x").setAttribute("aria-expanded", "false"); } });
  }
  secs.forEach(function (s) {
    var x = s.querySelector(".hd-x"), links = [].slice.call(s.querySelectorAll(".hd-d a")).filter(function (a) { return !a.classList.contains("p"); });
    function show(on) { shut(on ? s : null); s.classList.toggle("open", on); x.setAttribute("aria-expanded", String(on)); s.classList.remove("esc"); }
    x.addEventListener("click", function (e) { e.preventDefault(); show(!s.classList.contains("open")); });
    s.addEventListener("keydown", function (e) {
      if (phone()) return;
      var i = links.indexOf(D.activeElement);
      if (e.key === "ArrowDown") { e.preventDefault(); if (!s.classList.contains("open")) show(true); links[Math.min(links.length - 1, i + 1)].focus(); }
      else if (e.key === "ArrowUp" && i >= 0) { e.preventDefault(); if (i === 0) x.focus(); else links[i - 1].focus(); }
      else if (e.key === "Escape" && s.classList.contains("open")) { e.preventDefault(); show(false); x.focus(); }
    });
    // Escape убирает и список, открытый наведением; появится снова, когда мышь уйдёт и вернётся
    s.addEventListener("mouseleave", function () { s.classList.remove("esc"); });
    s.addEventListener("focusout", function (e) { if (s.classList.contains("open") && !s.contains(e.relatedTarget) && e.relatedTarget) show(false); });
  });
  D.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (R.classList.contains("hd-open")) { closeMenu(); return; }
    secs.forEach(function (s) { if (s.matches(":hover")) s.classList.add("esc"); });
    shut(null);
  });
  D.addEventListener("click", function (e) { if (!nav.contains(e.target)) shut(null); });

  // ── Телефон: меню — те же разделы на весь экран ───────────────────────────
  var pushed = false;
  function tabLinks() {
    // Разделы с вкладками на главной: на телефоне имя раздела открывает вкладку
    [].forEach.call(nav.querySelectorAll(".hd-l[data-tab]"), function (a) {
      if (!a.__h) a.__h = a.getAttribute("href");
      a.setAttribute("href", tabsOn() ? "index.html#" + a.getAttribute("data-tab") : a.__h);
    });
  }
  function openMenu() {
    tabLinks();
    if (window.SearchBox && SearchBox.hide) SearchBox.hide();
    nav.scrollTop = 0;
    R.classList.add("hd-open");
    burger.setAttribute("aria-expanded", "true"); burger.setAttribute("aria-label", "Закрыть меню");
    // «Назад» закрывает меню, а не уводит со страницы
    try { history.pushState(Object.assign({}, history.state || {}, { nav: 1 }), ""); pushed = true; } catch (e) {}
  }
  function hideMenu() {
    R.classList.remove("hd-open");
    burger.setAttribute("aria-expanded", "false"); burger.setAttribute("aria-label", "Меню");
  }
  function closeMenu() {
    if (!R.classList.contains("hd-open")) return;
    hideMenu();
    if (pushed) { pushed = false; if ((history.state || {}).nav) history.back(); }
  }
  burger.addEventListener("click", function (e) { e.stopPropagation(); if (R.classList.contains("hd-open")) closeMenu(); else openMenu(); });
  window.addEventListener("popstate", function (e) {
    if (!pushed || !R.classList.contains("hd-open")) return;
    pushed = false; e.stopImmediatePropagation(); hideMenu();
  }, true);
  H.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a"); if (!a || a === backEl) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || a.target === "_blank") return;
    // На главной с вкладками разделы и логотип переключают вкладку на месте
    var t = window.soTabs && tabsOn() && (a.classList.contains("brand") || a.classList.contains("hd-home") ? "home" : a.classList.contains("hd-l") ? a.getAttribute("data-tab") : "");
    var open = R.classList.contains("hd-open");
    if (t) {
      e.preventDefault();
      if (open && pushed) { pushed = false; hideMenu(); window.addEventListener("popstate", function () { soTabs.go(t); }, { once: true }); history.back(); }
      else { hideMenu(); soTabs.go(t); }
      return;
    }
    // Переход ЗАМЕНЯЕТ запись меню: иначе «назад» с новой страницы возвращал бы на эту дважды
    if (open && pushed) { e.preventDefault(); pushed = false; hideMenu(); location.replace(a.href); }
  });
  window.addEventListener("resize", function () { if (!phone() && R.classList.contains("hd-open")) closeMenu(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted) { hideMenu(); shut(null); } });
})();
