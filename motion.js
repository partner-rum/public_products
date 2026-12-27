/* motion.js — движение на компьютере: плавная прокрутка и сцены.
   Самодостаточный модуль, подключается как motion.js?v=N (defer), свои стили вставляет сам.

   Что делает:
   • плавная прокрутка колесом (Lenis) — на всех страницах, где модуль подключён;
   • фон героя главной едет медленнее страницы;
   • Библиотека: иллюстрация в шапке статьи прорисовывается линиями (GSAP DrawSVG);
   • «На размещении»: блоки лендинга выпуска появляются по мере прокрутки, фон героя
     слегка приближается; то же появление — на «Сотрудничестве» и в путеводителе.

   Когда модуль молчит (страница остаётся ровно такой, как без него): телефон и планшет
   (нет мыши или окно уже 901 px), настройка «меньше движения», поисковые роботы, страница
   во фрейме. Проверить без движения: ?motion=0 (помнится до закрытия вкладки), вернуть —
   ?motion=1.

   Библиотеки лежат у нас в vendor/ — внешних адресов нет. Lenis грузится на каждой
   странице, GSAP — только там, где есть сцена. Версии — в VER: обновил файл в vendor/ —
   поменяй номер, иначе браузер неделю держит старый. */
(function () {
  "use strict";
  var W = window, D = document, H = D.documentElement;
  if (W.__rumMotion) return;
  W.__rumMotion = { on: false };

  var VER = { lenis: "1.3.32", gsap: "3.15.1" };
  var BASE = ((D.currentScript && D.currentScript.src) || "").replace(/[^\/]*$/, "");
  var BOT = /googlebot|google-inspectiontool|bingbot|yandex(?:bot|mobilebot|renderresourcesbot)|duckduckbot|applebot/i;

  // «mo-pre» ставит скрипт в <head> страниц Библиотеки: он придерживает иллюстрацию до
  // прорисовки. Если движения не будет — класс снимаем сразу, иллюстрация появляется как раньше.
  function quiet() { H.classList.remove("mo-pre"); }

  try {
    var sw = /[?&]motion=([01])/.exec(location.search);
    if (sw) sessionStorage.setItem("so_motion", sw[1]);
    if (sessionStorage.getItem("so_motion") === "0") return quiet();
  } catch (e) {}
  try { if (W.top !== W) return quiet(); } catch (e) { return quiet(); }
  if (BOT.test(navigator.userAgent || "")) return quiet();
  var mm = W.matchMedia;
  if (!mm || !mm("(min-width: 901px) and (hover: hover) and (pointer: fine)").matches) return quiet();
  if (mm("(prefers-reduced-motion: reduce)").matches) return quiet();
  if (!W.Promise || !W.MutationObserver) return quiet();

  W.__rumMotion.on = true;

  var st = D.createElement("style");
  st.textContent =
    // нужно Lenis: высоту документа он меряет сам
    "html.lenis,html.lenis body{height:auto}" +
    // фреймы не перехватывают колесо, пока страница доезжает
    ".lenis.lenis-smooth iframe{pointer-events:none}" +
    // Библиотека: прежнее проявление иллюстрации уступает прорисовке
    "html.mo-g .ph-art.swap svg{animation:none}";
  D.head.appendChild(st);

  /* ---------- загрузка библиотек ---------- */
  var jobs = {};
  function load(file, ver) {
    return jobs[file] || (jobs[file] = new Promise(function (ok, bad) {
      var s = D.createElement("script");
      s.src = BASE + "vendor/" + file + "?v=" + ver;
      s.async = true; s.onload = function () { ok(); }; s.onerror = bad;
      D.head.appendChild(s);
    }));
  }

  var lenis = null, gsapJob = null;
  function needGsap() {
    return gsapJob || (gsapJob = load("gsap.min.js", VER.gsap).then(function () {
      return Promise.all([load("ScrollTrigger.min.js", VER.gsap), load("DrawSVGPlugin.min.js", VER.gsap)]);
    }).then(function () {
      var g = W.gsap;
      g.registerPlugin(W.ScrollTrigger, W.DrawSVGPlugin);
      // кривая — та же, что у остального сайта: --ease: cubic-bezier(0.16, 1, 0.3, 1), в GSAP это expo.out
      g.defaults({ ease: "expo.out", duration: 0.55 });
      if (lenis) lenis.on("scroll", W.ScrollTrigger.update);
      H.classList.add("mo-g");
      watchLayout();
      return g;
    }));
  }

  /* ---------- плавная прокрутка ---------- */
  function ovHidden(el) {
    var o = el && getComputedStyle(el).overflowY;
    return o === "hidden" || o === "clip";
  }
  function startLenis() {
    if (!W.Lenis) return;
    lenis = new W.Lenis({
      autoRaf: true,
      lerp: 0.115,                 // чуть собраннее, чем 0.1 по умолчанию: витрина — рабочий инструмент
      anchors: true,               // ссылки-якоря едут плавно, отступ под шапку — из scroll-margin страницы
      allowNestedScroll: true,     // списки, паспорт, окно ассистента, меню прокручиваются сами
      stopInertiaOnNavigate: true
    });
    W.__rumMotion.lenis = lenis;
    if (W.ScrollTrigger) lenis.on("scroll", W.ScrollTrigger.update);

    // Страница заперта (вопрос о квалификации, входной экран, лист поверх страницы):
    // Lenis двигает страницу сам и без колеса не остановится — останавливаем.
    var locked = false;
    function sync() {
      var l = ovHidden(H) || ovHidden(D.body);
      if (l === locked) return;
      locked = l;
      if (l) lenis.stop(); else lenis.start();
    }
    var mo = new MutationObserver(sync), opt = { attributes: true, attributeFilter: ["class", "style"] };
    mo.observe(H, opt); mo.observe(D.body, opt);
    sync();

    // Клик, пока страница доезжает: доезд гасим, иначе он перебил бы прокрутку,
    // которую по клику запускает сама страница (оглавления, раскрытие по якорю).
    W.addEventListener("click", function () { if (lenis.isScrolling === "smooth") lenis.reset(); }, true);
    W.addEventListener("popstate", function () { lenis.reset(); });

    sceneHome();
  }

  /* ---------- главная: фон героя едет медленнее страницы ---------- */
  function sceneHome() {
    var bg = D.querySelector(".bg-market");
    if (!bg || !lenis) return;
    var last = -1;
    function put() {
      var y = Math.max(0, Math.min(700, lenis.scroll));
      var v = Math.round(y * 0.22);
      if (v === last) return;
      last = v;
      bg.style.transform = v ? "translate3d(0," + v + "px,0)" : "";
      bg.style.opacity = v ? String(Math.max(0, 1 - y / 620).toFixed(3)) : "";
    }
    lenis.on("scroll", put);
    put();
  }

  /* ---------- общие помощники сцен ---------- */
  // Высота страницы меняется (данные подъехали, раскрыли блок) — точки срабатывания пересчитываем.
  var watching = false;
  function watchLayout() {
    if (watching || !W.ResizeObserver) return;
    watching = true;
    var t = 0, h0 = D.body.offsetHeight;
    new ResizeObserver(function () {
      var h = D.body.offsetHeight;
      if (Math.abs(h - h0) < 4) return;
      h0 = h;
      clearTimeout(t);
      t = setTimeout(function () { if (W.ScrollTrigger) W.ScrollTrigger.refresh(); }, 180);
    }).observe(D.body);
  }

  // Появление по мере прокрутки. Правило безопасности: прячем только то, что на момент
  // вызова лежит НИЖЕ экрана, — видимое не трогаем и не мигаем. Возвращает функцию отмены.
  // Прячем ТОЛЬКО прозрачностью. visibility: hidden (autoAlpha у GSAP) убирает блок из поиска
  // по странице, из обхода клавишей Tab и из чтения экранным диктором — так было в первой
  // версии, и текст ниже экрана не находился по Ctrl+F.
  var pending = [], CLEAR = "opacity,transform";
  // Фокус пришёл в блок, который ещё ждёт своей очереди (Tab, переход по якорю): показываем
  // сразу и без движения — действие с клавиатуры не анимируем.
  D.addEventListener("focusin", function (e) {
    if (!pending.length || !W.gsap) return;
    var hit = pending.filter(function (el) { return el.contains(e.target); });
    if (!hit.length) return;
    W.ScrollTrigger.getAll().forEach(function (t) { if (hit.indexOf(t.trigger) >= 0) t.kill(); });
    W.gsap.killTweensOf(hit);
    W.gsap.set(hit, { clearProps: CLEAR });
    pending = pending.filter(function (el) { return hit.indexOf(el) < 0; });
  });
  function reveal(g, nodes) {
    var items = [];
    [].forEach.call(nodes, function (el) {
      if (!el.offsetParent && getComputedStyle(el).position !== "fixed") return;      // скрыт
      if (el.getBoundingClientRect().top < W.innerHeight * 0.97) return;               // уже на экране
      items.push(el);
    });
    if (!items.length) return function () {};
    g.set(items, { opacity: 0, y: 16 });
    pending = pending.concat(items);
    var trig = W.ScrollTrigger.batch(items, {
      start: "clamp(top 92%)", interval: 0.08,
      onEnter: function (els, trigs) {
        // сработавшие точки больше не нужны; при прыжке в конец страницы блоков сразу много —
        // общий разбег не длиннее 0,35 с, чтобы ничего не ждало своей очереди секундами
        trigs.forEach(function (t) { t.kill(); });
        g.to(els, {
          opacity: 1, y: 0, duration: 0.6, overwrite: true,
          stagger: { amount: Math.min(0.35, 0.07 * (els.length - 1)) },
          clearProps: CLEAR,
          onComplete: function () { pending = pending.filter(function (e) { return els.indexOf(e) < 0; }); }
        });
      }
    });
    return function () {
      trig.forEach(function (t) { t.kill(); });
      g.killTweensOf(items);
      g.set(items, { clearProps: CLEAR });
      pending = pending.filter(function (e) { return items.indexOf(e) < 0; });
    };
  }
  // Печать: всё, что ещё ждёт своей очереди, показываем.
  W.addEventListener("beforeprint", function () {
    if (!W.gsap || !pending.length) return;
    W.gsap.killTweensOf(pending);
    W.gsap.set(pending, { clearProps: CLEAR });
    pending = [];
  });

  /* ---------- Библиотека: иллюстрация прорисовывается ---------- */
  function sceneLibrary() {
    var pa = D.getElementById("ph-art");
    if (!pa) return quiet();
    var t0 = W.performance ? performance.now() : 0, first = true, tl = null;
    needGsap().then(function (g) {
      function draw() {
        var svg = pa.querySelector("svg");
        // Первый показ: если библиотека приехала поздно, иллюстрация уже на экране — не трогаем.
        var late = first && (W.performance ? performance.now() - t0 : 0) > 1000;
        first = false;
        H.classList.remove("mo-pre");
        if (!svg || late) return;
        if (tl) tl.kill();
        var lines = [], ticks = [], rest = [];
        [].forEach.call(svg.children, function (el, i) {
          var tag = el.tagName.toLowerCase();
          if (tag === "defs" || i === 0 && tag === "rect") return;          // сетка-фон стоит сразу
          var stroked = el.getAttribute("stroke") && !el.getAttribute("stroke-dasharray");
          if (stroked && (tag === "line" || tag === "polyline" || tag === "path")) {
            var len = 0;
            try { len = el.getTotalLength(); } catch (e) {}
            (len > 26 ? lines : ticks).push(el);
          } else rest.push(el);
        });
        tl = g.timeline();
        if (lines.length) {
          tl.from(lines, { drawSVG: "0%", duration: 0.85, ease: "expo.out", stagger: { amount: Math.min(0.5, lines.length * 0.08) } }, 0)
            .from(lines, { opacity: 0, duration: 0.12, ease: "none", stagger: { amount: Math.min(0.5, lines.length * 0.08) } }, 0);
        }
        if (ticks.length) tl.from(ticks, { opacity: 0, duration: 0.3, stagger: { amount: 0.45 } }, 0.1);
        if (rest.length) tl.from(rest, { opacity: 0, duration: 0.4, stagger: { amount: 0.4 } }, 0.42);
      }
      new MutationObserver(draw).observe(pa, { childList: true });
      draw();
    }, quiet);
  }

  /* ---------- лендинг выпуска ---------- */
  function sceneLanding() {
    var panel = D.getElementById("panel");
    if (!panel || !/(^|\/)offerings(\.html)?$/.test(location.pathname)) return;
    var undo = [], seen = null, t = 0;
    function clear() { undo.forEach(function (f) { f(); }); undo = []; }
    function build(g) {
      var lh = panel.querySelector(".lh");
      if (lh === seen) return;                       // тот же лендинг, перестраивать нечего
      clear(); seen = lh;
      if (!lh) return;
      var bg = lh.querySelector(".lh-bg");
      if (bg && getComputedStyle(bg).position === "absolute") {
        var tw = g.fromTo(bg, { scale: 1, yPercent: 0 }, {
          scale: 1.07, yPercent: 2.5, ease: "none",
          scrollTrigger: { trigger: lh, start: "top 80px", end: "bottom top", scrub: true }
        });
        undo.push(function () { if (tw.scrollTrigger) tw.scrollTrigger.kill(); tw.kill(); g.set(bg, { clearProps: "transform" }); });
      }
      undo.push(reveal(g, panel.querySelectorAll(
        ".ls > .ls-hd, .why > *, .anat, .lbars, .tdy, .facts > .fc, .ls > .src, .terms-cta, .ldet > .fd, .lend")));
    }
    function check() {
      if (!panel.querySelector(".lh")) { if (seen) { clear(); seen = null; } return; }
      needGsap().then(build, function () {});
    }
    new MutationObserver(function () { clearTimeout(t); t = setTimeout(check, 40); })
      .observe(panel, { childList: true, subtree: true });
    check();
  }

  /* ---------- страницы-рассказы: блоки появляются по мере прокрутки ---------- */
  var STORY = {
    partners: ".flow > .fs, .faq > details, .end",
    guide: "a.row, .wrap > .flow, .wrap > .note"
  };
  function sceneStory() {
    var key = (location.pathname.split("/").pop() || "index").replace(/\.html$/, "");
    var sel = STORY[key];
    if (!sel || !D.querySelector(sel)) return;
    needGsap().then(function (g) { reveal(g, D.querySelectorAll(sel)); }, function () {});
  }

  /* ---------- запуск ---------- */
  load("lenis.min.js", VER.lenis).then(startLenis, function () {});
  sceneLibrary();
  sceneLanding();
  sceneStory();
})();
