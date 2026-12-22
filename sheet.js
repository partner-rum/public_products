// Лист снизу для телефона: заявка, «Поделиться» и любые короткие действия.
// До него contact.js и share.js и на телефоне открывались десктопной всплывашкой у кнопки:
// кнопка отправки уходила под сгиб, а меню ехало вместе со страницей.
//   RumSheet.phone()                      — телефон ли сейчас (≤860 px)
//   RumSheet.open(node, {title, sub, onClose}) — показать готовый узел в листе; узел переезжает
//                                            в лист и возвращается на место при закрытии
//   RumSheet.close()
// Закрывается: крестик, фон, Escape, свайп вниз за шапку, системный «назад» (своя запись истории).
// Над клавиатурой поднимается по visualViewport: на iPhone fixed-блок сам этого не делает.
window.RumSheet = (function () {
  "use strict";
  var mq = window.matchMedia ? matchMedia("(max-width: 860px)") : { matches: false };
  var cur = null;

  var CSS =
    ".rs{position:fixed;inset:0;z-index:98000;font-family:var(--body,'Onest',system-ui,sans-serif);color:#F2F3F7}" +
    ".rs-bg{position:absolute;inset:0;background:rgba(10,10,22,.62);opacity:0;transition:opacity .22s ease;touch-action:none}" +
    ".rs-p{position:absolute;left:0;right:0;bottom:0;max-height:calc(100% - 28px);display:flex;flex-direction:column;background:#22243B;border-top:1px solid rgba(255,255,255,.14);transform:translateY(102%);transition:transform .3s cubic-bezier(.32,.72,0,1);will-change:transform;outline:none}" +
    ".rs.on .rs-bg{opacity:1}.rs.on .rs-p{transform:none}" +
    ".rs-h{flex:none;display:flex;align-items:flex-start;gap:12px;padding:20px 8px 10px 20px;position:relative;touch-action:none}" +
    ".rs-h::before{content:'';position:absolute;top:8px;left:50%;width:38px;height:4px;margin-left:-19px;border-radius:2px;background:rgba(242,243,247,.26)}" +
    ".rs-t{flex:1;min-width:0;padding-top:4px}" +
    ".rs-t b{display:block;font-family:'Montserrat','Onest',sans-serif;font-weight:500;font-size:20px;line-height:1.25}" +
    ".rs-t small{display:block;margin-top:4px;font-size:13.5px;line-height:1.4;color:rgba(242,243,247,.66)}" +
    ".rs-x{flex:none;width:44px;height:44px;display:grid;place-items:center;background:none;border:0;color:rgba(242,243,247,.8);cursor:pointer;padding:0}" +
    ".rs-b{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:4px 20px calc(20px + env(safe-area-inset-bottom,0px))}" +
    "html.rs-lock{overflow:hidden}" +
    "@media (prefers-reduced-motion:reduce){.rs-bg,.rs-p{transition:none}}" +
    "@media print{.rs{display:none!important}}";

  function css() {
    if (document.getElementById("rs-css")) return;
    var st = document.createElement("style"); st.id = "rs-css"; st.textContent = CSS; document.head.appendChild(st);
  }

  // Клавиатура: видимая часть окна меньше самого окна — поднимаем лист на разницу
  function place() {
    if (!cur) return;
    var vv = window.visualViewport;
    if (!vv) return;
    var gap = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    cur.panel.style.bottom = gap + "px";
    cur.panel.style.maxHeight = Math.round(vv.height - 20) + "px";
  }

  function open(node, o) {
    if (cur) finish(true);
    css(); o = o || {};
    var root = document.createElement("div"); root.className = "rs";
    root.innerHTML = '<div class="rs-bg"></div><div class="rs-p" role="dialog" aria-modal="true" tabindex="-1">' +
      '<div class="rs-h"><div class="rs-t"><b></b><small></small></div><button class="rs-x" type="button" aria-label="Закрыть">' +
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg></button></div>' +
      '<div class="rs-b"></div></div>';
    var panel = root.querySelector(".rs-p"), head = root.querySelector(".rs-h");
    root.querySelector(".rs-t b").textContent = o.title || "";
    var sm = root.querySelector(".rs-t small"); if (o.sub) sm.textContent = o.sub; else sm.remove();
    if (o.title) panel.setAttribute("aria-label", o.title);
    var mark = document.createComment("rs"); // место, куда узел вернётся
    if (node.parentNode) node.parentNode.insertBefore(mark, node);
    root.querySelector(".rs-b").appendChild(node);
    document.body.appendChild(root);
    cur = { root: root, panel: panel, node: node, mark: mark, o: o, from: document.activeElement, pushed: false };
    document.documentElement.classList.add("rs-lock");
    try { history.pushState(Object.assign({}, history.state || {}, { rs: 1 }), ""); cur.pushed = true; } catch (e) {}
    place();
    void panel.offsetWidth;                       // первый кадр — внизу, иначе выезд не анимируется
    root.classList.add("on");
    try { panel.focus({ preventScroll: true }); } catch (e) { panel.focus(); }

    root.querySelector(".rs-bg").addEventListener("click", close);
    root.querySelector(".rs-x").addEventListener("click", close);
    root.addEventListener("click", function (e) { e.stopPropagation(); }); // страничные «клик мимо» нас не касаются
    drag(head, panel);
  }

  // Свайп вниз за шапку: панель идёт за пальцем, дальше 90 px или быстрый взмах — закрыть
  function drag(head, panel) {
    var y0 = 0, t0 = 0, dy = 0, on = false;
    head.addEventListener("touchstart", function (e) {
      if (e.touches.length !== 1 || e.target.closest(".rs-x")) return;
      on = true; y0 = e.touches[0].clientY; t0 = Date.now(); dy = 0; panel.style.transition = "none";
    }, { passive: true });
    head.addEventListener("touchmove", function (e) {
      if (!on) return;
      dy = Math.max(0, e.touches[0].clientY - y0);
      panel.style.transform = "translateY(" + dy + "px)";
    }, { passive: true });
    function end() {
      if (!on) return; on = false; panel.style.transition = "";
      if (dy > 90 || (dy > 24 && dy / Math.max(1, Date.now() - t0) > .5)) close();
      else panel.style.transform = "";
    }
    head.addEventListener("touchend", end); head.addEventListener("touchcancel", end);
  }

  function close() {
    if (!cur) return;
    // Снимаем свою запись истории; сам лист закроет popstate
    if (cur.pushed && history.state && history.state.rs) { history.back(); setTimeout(function () { finish(); }, 260); }
    else finish();
  }

  function finish(now) {
    if (!cur) return;
    var c = cur; cur = null;
    document.documentElement.classList.remove("rs-lock");
    c.root.classList.remove("on"); c.panel.style.transform = "";
    function away() {
      if (c.mark.parentNode) { c.mark.parentNode.insertBefore(c.node, c.mark); c.mark.remove(); }
      c.root.remove();
    }
    if (now) away(); else setTimeout(away, 300);
    if (c.o.onClose) c.o.onClose();
    if (c.from && c.from.focus && document.contains(c.from)) { try { c.from.focus({ preventScroll: true, focusVisible: false }); } catch (e) {} }
  }

  // Захват: страничные обработчики popstate не должны принять закрытие листа за свой переход
  window.addEventListener("popstate", function (e) { if (cur) { e.stopImmediatePropagation(); finish(); } }, true);
  window.addEventListener("keydown", function (e) {
    if (!cur) return;
    if (e.key === "Escape") { e.stopPropagation(); close(); return; }
    if (e.key !== "Tab") return;                  // фокус остаётся внутри листа
    var f = [].filter.call(cur.root.querySelectorAll("a[href],button,input,select,textarea"), function (x) { return x.offsetParent && !x.disabled; });
    if (!f.length) return;
    var a = document.activeElement, first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (a === first || a === cur.panel)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
  }, true);
  if (window.visualViewport) { visualViewport.addEventListener("resize", place); visualViewport.addEventListener("scroll", place); }

  // Копирование с честным ответом: удалось — true, нет — false (в скрытых вкладках и старых webview)
  function copy(text) {
    function old() {
      var t = document.createElement("textarea"); t.value = text; t.setAttribute("readonly", "");
      t.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px"; document.body.appendChild(t);
      t.select(); try { t.setSelectionRange(0, text.length); } catch (e) {}
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) {}
      t.remove(); return ok;
    }
    if (navigator.clipboard && navigator.clipboard.writeText)
      return navigator.clipboard.writeText(text).then(function () { return true; }, old);
    return Promise.resolve(old());
  }

  return { open: open, close: close, phone: function () { return mq.matches; }, copy: copy };
})();
