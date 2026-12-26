/* Шапка: пилюля «Сотрудничество» рядом с логотипом (десктоп) + бургер-меню на мобильном.
   Пилюля вела на company.html и называлась «О компании» до 22.09.2026. Поменяли,
   потому что холодный посетитель (финансовый институт или агент) не догадывается,
   что условия работы с нами спрятаны за ярлыком «О компании»: слов «сотрудничество»,
   «агент» и «финансовые институты» на главной не было ни разу. «О компании» никуда
   не делась — она осталась в списке разделов на главной, в бургер-меню и в подвалах.
   На десктопе — как раньше: звезда + «О компании» + пункты меню + «Доска».
   На узком экране (≤900px) длинные пункты прячутся, вместо них — кнопка ☰, по тапу
   выпадает панель со всеми разделами (Дайджест / Размещения / Выпуски / Библиотека /
   О компании / Доска). Бургер появляется только там, где есть .topnav (внутренние страницы).
   Подключение: <script src="nav-about.js?v=3"></script> перед </body>. Без зависимостей. */
(function () {
  "use strict";
  var onCompany  = /company\.html$/.test(location.pathname);
  var onPartners = /partners\.html$/.test(location.pathname);

  function init() {
    var navIn = document.querySelector(".nav-in");
    if (!navIn || navIn.querySelector(".nav-burger")) return;
    var brand = navIn.querySelector(".brand") || navIn.querySelector(".name");
    // На страницах без обёртки .brand имя и подпись-дескриптор лежат двумя
    // соседними спанами: «О компании» должно встать ПОСЛЕ подписи, иначе
    // кнопка разрезает вордмарк надвое.
    var tag = brand && brand.nextElementSibling;
    if (tag && tag.classList && tag.classList.contains("brand-tag")) brand = tag;

    injectCSS();

    // «Сотрудничество» рядом с логотипом (десктоп); на самой странице не нужно
    if (brand && !onPartners && !navIn.querySelector(".nav-about")) {
      var a = document.createElement("a");
      a.className = "nav-about";
      a.href = "partners.html";
      a.textContent = "Сотрудничество";
      brand.insertAdjacentElement("afterend", a);
    }

    var topnav = navIn.querySelector(".topnav");
    if (!topnav) return; // главная: разделы и так на странице — бургер не нужен

    // Меню телефона (23.12.2026): раньше это был список ссылок шапки — без «Главной», без ассистента
    // и в порядке, который ничего не значил. Теперь — те же разделы, что в нижней панели главной,
    // и под ними материалы и Rumberg; всё помещается на один экран
    var TABS = [["Главная", "home", "index.html"], ["Продукты", "prod", "board.html"], ["Рынок", "mkt", "screener.html"], ["Выпуски", "iss", "offerings.html"]];
    var READ = [["Прогноз", "forecast.html"], ["Карта риска", "risk.html"], ["Календарь выпусков", "calendar.html"], ["Библиотека", "about.html"], ["Дайджест", "digest.html"], ["Разборы", "ideas.html"], ["Лучшие ставки", "screener.html"], ["Сводка рынка", "svodka.html"], ["Карта продуктов", "map.html"]];
    var US = [["Как купить", "trade.html"], ["Сотрудничество", "partners.html"], ["О компании", "company.html"], ["Кабинет партнёра", "me.html"], ["Telegram-группа", TG_URL]];
    // Где мы сейчас: карточка — это «Продукты», размещение и паспорт — «Выпуски»
    var HERE_TAB = { "forecast.html": "prod", "risk.html": "prod", "calendar.html": "iss", "instrument.html": "prod", "board.html": "prod", "offerings.html": "iss", "trade.html": "iss", "placements.html": "iss", "research.html": "mkt" };

    var here = location.pathname.split("/").pop() || "index.html";

    // Кнопка-бургер (в topnav, слева от «Доски»; на десктопе скрыта)
    var burger = document.createElement("button");
    burger.className = "nav-burger";
    burger.type = "button";
    burger.setAttribute("aria-label", "Меню");
    burger.setAttribute("aria-expanded", "false");
    burger.innerHTML = ICON_MENU;
    topnav.insertBefore(burger, topnav.firstChild);

    // Панель + затемнение
    var backdrop = document.createElement("div");
    backdrop.className = "nav-backdrop";
    var menu = document.createElement("nav");
    menu.className = "nav-menu";
    menu.setAttribute("aria-label", "Разделы сайта");
    function link(t, href, cls, cur) {
      return '<a href="' + href + '"' + (cls ? ' class="' + cls + '"' : "") + (cur ? ' aria-current="page"' : "") + (/^https?:/.test(href) ? ' target="_blank" rel="noopener"' : "") + ">" + t + "</a>";
    }
    function build() {
      // Вкладки живут на главной до 860 px; на планшете шире — прежние страницы разделов
      var app = window.matchMedia && matchMedia("(max-width: 860px)").matches;
      menu.innerHTML = '<div class="nm-tabs">' + TABS.map(function (x) {
          return link(ICONS[x[1]] + "<span>" + x[0] + "</span>", app ? "index.html" + (x[1] === "home" ? "" : "#" + x[1]) : x[2], "nm-t", HERE_TAB[here] === x[1]);
        }).join("") + "</div>" +
        '<button type="button" class="nm-ai">' + ICONS.ai + "<span>Спросить AI-ассистента</span></button>" +
        '<p>Материалы</p><div class="nm-g">' + READ.map(function (x) { return link(x[0], x[1], "", x[1] === here); }).join("") + "</div>" +
        '<p>Rumberg</p><div class="nm-g">' + US.map(function (x) { return link(x[0], x[1], "", x[1] === here); }).join("") + "</div>";
    }
    build();
    document.body.appendChild(backdrop);
    document.body.appendChild(menu);

    var nav = navIn.closest(".nav") || navIn.parentElement;
    var pushed = false;
    function open() {
      build();
      menu.style.top = backdrop.style.top = (nav ? Math.max(0, nav.getBoundingClientRect().bottom) : 60) + "px";
      menu.scrollTop = 0;
      menu.classList.add("open"); backdrop.classList.add("open");
      document.documentElement.classList.add("nav-lock");
      burger.setAttribute("aria-expanded", "true"); burger.setAttribute("aria-label", "Закрыть меню"); burger.innerHTML = ICON_CLOSE;
      // «Назад» закрывает меню, а не уводит со страницы
      try { history.pushState(Object.assign({}, history.state || {}, { nav: 1 }), ""); pushed = true; } catch (e) {}
    }
    function shut() {
      menu.classList.remove("open"); backdrop.classList.remove("open");
      document.documentElement.classList.remove("nav-lock");
      burger.setAttribute("aria-expanded", "false"); burger.setAttribute("aria-label", "Меню"); burger.innerHTML = ICON_MENU;
    }
    function close() {
      if (!menu.classList.contains("open")) return;
      shut();
      if (pushed) { pushed = false; if ((history.state || {}).nav) history.back(); }
    }
    window.addEventListener("popstate", function (e) {
      if (!pushed || !menu.classList.contains("open")) return;
      pushed = false; e.stopImmediatePropagation(); shut();
    }, true);
    function toggle() { menu.classList.contains("open") ? close() : open(); }

    burger.addEventListener("click", function (e) { e.stopPropagation(); toggle(); });
    backdrop.addEventListener("click", close);
    menu.addEventListener("click", function (e) {
      if (e.target.closest(".nm-ai")) { close(); setTimeout(function () { if (window.Chat && Chat.open) Chat.open(); }, 140); return; }
      var a = e.target.closest("a"); if (!a) return;
      if (a.target === "_blank") { close(); return; }
      // Переход ЗАМЕНЯЕТ запись меню: иначе «назад» с новой страницы возвращал бы на эту дважды
      if (pushed && !e.metaKey && !e.ctrlKey) { e.preventDefault(); pushed = false; shut(); location.replace(a.href); }
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
    window.addEventListener("resize", function () { if (window.innerWidth > 900) close(); });
  }

  var TG_URL = "https://t.me/+NHbVOoUI5IBkN2Uy";
  function ic(p) { return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + "</svg>"; }
  // Те же значки, что в нижней панели главной (tabs.js, IC)
  var ICONS = {
    home: ic('<path d="M4 11 12 4.5l8 6.5"/><path d="M6.5 9.5v10h11v-10"/><path d="M10 19.5v-5h4v5"/>'),
    prod: ic('<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M4 9.5h16M9.5 9.5V20"/>'),
    mkt: ic('<path d="M3.5 12.5h4l2.5-6 4 11 2.5-5h4"/>'),
    iss: ic('<path d="M12 3c3 2 4.5 5.5 4.5 9.5L12 17l-4.5-4.5C7.5 8.5 9 5 12 3z"/><path d="M7.5 12.5 5 15l2 2M16.5 12.5 19 15l-2 2M10 20h4"/>'),
    ai: '<svg width="20" height="20" viewBox="0 0 26 26" aria-hidden="true"><path d="M13 1 L15.6 10.4 L25 13 L15.6 15.6 L13 25 L10.4 15.6 L1 13 L10.4 10.4 Z" fill="#F06E08"/></svg>'
  };
  var ICON_MENU = '<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="#F2F3F7" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2 5h14M2 9h14M2 13h14"/></svg>';
  var ICON_CLOSE = '<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="#F2F3F7" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 4l10 10M14 4L4 14"/></svg>';

  function injectCSS() {
    if (document.getElementById("nav-about-css")) return;
    var s = document.createElement("style");
    s.id = "nav-about-css";
    s.textContent =
      // Пилюля с оранжевым контуром: заметнее серых пунктов, но тише сплошной «Доски»
      ".nav-about{display:inline-flex;align-items:center;font-size:13px;font-weight:500;color:#F5A76A;white-space:nowrap;border:1px solid rgba(240,110,8,0.45);border-radius:2px;padding:5px 12px;transition:color .2s,border-color .2s,background .2s;}" +
      ".nav-about:hover{color:#191A2F;background:#F06E08;border-color:#F06E08;}" +
      ".nav-burger{display:none;align-items:center;justify-content:center;width:38px;height:38px;border:1px solid rgba(255,255,255,0.14);border-radius:2px;background:transparent;cursor:pointer;padding:0;}" +
      ".nav-burger:hover{border-color:rgba(255,255,255,0.30);}" +
      ".nav-backdrop{position:fixed;inset:0;z-index:96000;background:rgba(10,10,22,.62);opacity:0;pointer-events:none;transition:opacity .18s;}" +
      ".nav-backdrop.open{opacity:1;pointer-events:auto;}" +
      ".nav-menu{position:fixed;left:0;right:0;bottom:auto;z-index:96001;max-height:calc(100dvh - 57px);overflow-y:auto;overscroll-behavior:contain;background:#191A2F;border-bottom:1px solid rgba(255,255,255,.14);padding:14px 20px calc(20px + env(safe-area-inset-bottom,0px));opacity:0;visibility:hidden;transform:translateY(-8px);pointer-events:none;transition:opacity .18s,transform .18s,visibility 0s linear .18s;}" +
      ".nav-menu.open{opacity:1;visibility:visible;transform:none;pointer-events:auto;transition:opacity .18s,transform .18s,visibility 0s;}" +
      "html.nav-lock{overflow:hidden;}" +
      ".nm-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;}" +
      ".nav-menu a.nm-t{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;height:72px;background:#22243B;border:1px solid rgba(255,255,255,.09);border-radius:2px;font-size:12.5px;font-weight:500;color:#F2F3F7;}" +
      ".nav-menu a.nm-t svg{color:rgba(242,243,247,.8);}" +
      ".nav-menu a.nm-t[aria-current]{border-color:rgba(242,243,247,.5);}" +
      ".nm-ai{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;height:50px;margin-top:8px;background:#22243B;border:1px solid rgba(255,255,255,.09);border-radius:2px;color:#F2F3F7;font-family:inherit;font-size:15px;font-weight:500;cursor:pointer;}" +
      ".nav-menu p{margin:20px 0 2px;font-size:13px;color:rgba(242,243,247,.56);}" +
      ".nm-g{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 20px;}" +
      ".nm-g a{display:flex;align-items:center;min-height:48px;border-bottom:1px solid rgba(255,255,255,.09);font-size:15.5px;color:#F2F3F7;}" +
      '.nm-g a[aria-current="page"]{color:#F06E08;}' +
      // Порог 900, а не 640: с шестым пунктом («Ставки») ряд перестал влезать уже
      // на 760–900px и давал горизонтальный скролл. Ширина ряда ~890px.
      ".nav-in .brand-tag{font-size:13px;font-weight:400;color:rgba(242,243,247,0.55);padding-left:9px;margin-left:9px;border-left:1px solid rgba(255,255,255,0.14);white-space:nowrap;}" +
      // Имя компании видно и на телефоне: без него холодный посетитель не понимает,
      // чей это сайт. Прячется только подпись-дескриптор — длинная как раз она,
      // из-за неё ряд и не влезал на 760–900px.
      "@media(max-width:1100px){.nav-in .brand-tag{display:none;}}" +
      "@media(max-width:900px){" +
      ".nav-in .topnav a:not(.btn-solar){display:none;}.nav-about{display:none;}" +
      ".nav-burger{display:inline-flex;}}" +
      "@media(min-width:901px){.nav-menu,.nav-backdrop{display:none !important;}}" +
      // Тач-таргет логотипа ≥24px (WCAG 2.5.8); на мобиле, где подпись скрыта, лого
      // остаётся один — добавляем небольшой паддинг, чтобы область нажатия не была 22px.
      ".nav-in .brand{min-height:24px;}" +
      "@media(max-width:900px){.nav-in .brand{padding:3px;margin-left:-3px;}}" +
      // Уважение prefers-reduced-motion за все страницы: модуль подключён на девяти,
      // а свои блоки есть не у всех, и у qualgate/contact/intro/share обработки нет вовсе.
      // ВАЖНО: у animation-* !important СНЯТ намеренно. С ним правило на «*» перебивало
      // страничные блоки, написанные с осмысленными альтернативами, и вместо «движение
      // тише» получалось «обратной связи нет». Специфичность «*» нулевая, поэтому любой
      // страничный селектор теперь выигрывает сам, а страницы без своих правил всё равно
      // прикрыты. У transition-duration и scroll-behavior !important оставлен: их никто
      // из модулей не переопределяет, и снятие только вернуло бы им движение.
      "@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation-duration:.001ms;animation-iteration-count:1;transition-duration:.001ms !important;scroll-behavior:auto !important;}}";
    document.head.appendChild(s);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
