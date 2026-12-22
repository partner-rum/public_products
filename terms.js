/* Подсказки к обозначениям, которые витрина печатает без расшифровки: «CS 100–150»,
   «CALL 100», «PUT 90» в названиях продуктов, «мин. Bid» у выпусков, расчётный индекс
   в размещениях, «б/у» на графиках. Самодостаточный модуль: стили вставляет сам.

   Термин — <span class="trm" data-tip="текст">. Мышь — по наведению, клавиатура —
   по фокусу (если у термина есть tabindex), палец — по тапу. Внутри ссылки или кнопки
   тап принадлежит строке, поэтому там подсказка только по наведению.

   Terms.name(html, r)  — название продукта с размеченными обозначениями (html уже экранирован);
   Terms.tip(html, text, focus) — произвольный термин с подсказкой.                       */
(function () {
  "use strict";
  if (window.Terms) return;

  var css =
    ".trm{text-decoration:underline dotted;text-decoration-thickness:1px;text-underline-offset:.22em;text-decoration-color:rgba(242,243,247,.5);cursor:help;}" +
    // В строках-ссылках и строках-кнопках подчёркивание снимаем: десятки пунктиров в списке — шум,
    // а подсказка по наведению там остаётся. Подчёркнут термин в заголовке, куда строка ведёт.
    "a .trm,button .trm{text-decoration:none;cursor:inherit;}" +
    ".trm:focus-visible{outline:2px solid #F2F3F7;outline-offset:2px;border-radius:2px;}" +
    ".trm-pop{position:fixed;left:0;top:0;z-index:9000;box-sizing:border-box;max-width:min(300px,calc(100vw - 24px));padding:9px 12px;border-radius:2px;" +
    "background:#F2F3F7;color:#191A2F;font:400 12.5px/1.45 Onest,system-ui,sans-serif;letter-spacing:0;text-transform:none;text-align:left;" +
    "white-space:normal;pointer-events:none;opacity:0;visibility:hidden;transition:opacity .12s;}" +
    ".trm-pop.on{opacity:1;visibility:visible;}" +
    "@media (prefers-reduced-motion:reduce){.trm-pop{transition:none;}}" +
    "@media print{.trm{text-decoration:none;}.trm-pop{display:none;}}";
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function num(s) { return String(s).replace(".", ","); }

  var BE = "Безубыток: уровень базового актива, при котором выплата равна вложенной сумме.";

  // Что значит обозначение в названии — зависит от типа продукта: у купонного варранта
  // «CALL 105» — это порог фиксированной выплаты, а не участие в росте.
  function nameTip(r, kind, a, b) {
    var t = r && r.type;
    if (t === "digital") return "CALL " + a + " — порог. Фиксированная выплата положена, если базовый актив на дату оценки не ниже " + a + "% стартовой цены. Насколько выше — на выплату не влияет.";
    if (t !== "warrant") return "";
    if (kind === "cs") return "CS " + a + "–" + b + " — колл-спред. Выплата растёт вместе с базовым активом от " + a + "% до " + b + "% стартовой цены, выше " + b + "% не увеличивается. Не вырос — теряется уплаченная премия.";
    if (kind === "call") return "CALL " + a + " — варрант на рост. Выплата равна росту базового актива выше " + a + "% стартовой цены. Не вырос — теряется уплаченная премия.";
    if (kind === "put") return "PUT " + a + " — варрант на снижение. Выплата равна падению базового актива ниже " + a + "% стартовой цены. Не упал — теряется уплаченная премия.";
    return "";
  }

  function span(html, text, focus) {
    if (!text) return html;
    return '<span class="trm"' + (focus ? ' tabindex="0"' : "") + ' data-tip="' + esc(text) + '" aria-description="' + esc(text) + '">' + html + "</span>";
  }

  var RE_CS = /\bCS\s+(\d+(?:[.,]\d+)?)\s*[–-]\s*(\d+(?:[.,]\d+)?)/, RE_CP = /\b(CALL|PUT)\s+(\d+(?:[.,]\d+)?)/;
  function name(html, r, focus) {
    var s = String(html == null ? "" : html), m = RE_CS.exec(s), tip;
    if (m) { tip = nameTip(r, "cs", num(m[1]), num(m[2])); return tip ? s.slice(0, m.index) + span(m[0], tip, focus) + s.slice(m.index + m[0].length) : s; }
    m = RE_CP.exec(s);
    if (m) { tip = nameTip(r, m[1] === "PUT" ? "put" : "call", num(m[2])); return tip ? s.slice(0, m.index) + span(m[0], tip, focus) + s.slice(m.index + m[0].length) : s; }
    return s;
  }

  // ---- показ ----
  var pop = null, cur = null, timer = 0;
  function ensure() {
    if (pop) return pop;
    pop = document.createElement("div"); pop.className = "trm-pop"; pop.setAttribute("role", "tooltip"); pop.id = "trm-pop";
    document.body.appendChild(pop); return pop;
  }
  function place(el) {
    var r = el.getBoundingClientRect(), p = ensure(), w = p.offsetWidth, h = p.offsetHeight, vw = document.documentElement.clientWidth, vh = window.innerHeight;
    var x = Math.max(12, Math.min(vw - w - 12, r.left + r.width / 2 - w / 2));
    var y = r.top - h - 8; if (y < 8) y = Math.min(vh - h - 8, r.bottom + 8);
    p.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px)";
  }
  function show(el, text) {
    clearTimeout(timer); cur = el;
    var p = ensure(); p.textContent = text; place(el); p.classList.add("on");
  }
  function hide() { clearTimeout(timer); cur = null; if (pop) pop.classList.remove("on"); }

  // «б/у» на графиках — подпись внутри SVG: размечать её негде, узнаём по тексту
  function svgBe(t) {
    if (!t || !t.closest) return null;
    var x = t.closest("text");
    return x && /^б\/у(\s|$)/.test((x.textContent || "").trim()) ? x : null;
  }
  function termOf(t) {
    if (!t || !t.closest) return null;
    var el = t.closest(".trm");
    if (el) return { el: el, text: el.getAttribute("data-tip") };
    el = svgBe(t);
    return el ? { el: el, text: BE } : null;
  }

  document.addEventListener("mouseover", function (e) {
    var t = termOf(e.target); if (!t || t.el === cur) return;
    clearTimeout(timer); timer = setTimeout(function () { show(t.el, t.text); }, 90);
  });
  document.addEventListener("mouseout", function (e) {
    var t = termOf(e.target); if (!t) return;
    if (e.relatedTarget && t.el.contains(e.relatedTarget)) return;
    hide();
  });
  document.addEventListener("focusin", function (e) { var t = termOf(e.target); if (t) show(t.el, t.text); });
  document.addEventListener("focusout", function (e) { if (termOf(e.target)) hide(); });
  // Палец: тап по термину вне ссылок и кнопок показывает подсказку, второй тап или тап мимо — убирает
  document.addEventListener("click", function (e) {
    var t = termOf(e.target);
    if (!t) { if (cur) hide(); return; }
    if (t.el.closest("a,button")) return;
    if (cur === t.el && pop && pop.classList.contains("on")) hide(); else show(t.el, t.text);
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && cur) hide(); });
  window.addEventListener("scroll", function () { if (cur) hide(); }, { passive: true, capture: true });
  window.addEventListener("resize", function () { if (cur) hide(); });

  window.Terms = { name: name, tip: span, BE: BE, esc: esc };
})();
