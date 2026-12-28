// Открытый выпуск на телефоне (offerings.html и placements.html) — экран приложения, как карточка
// продукта: сверху общая шапка сайта (header.js), снизу панель «цифра · поделиться · обсудить».
// До него кнопка «← К списку» висела поверх текста, «Обсудить» пряталась под сгибом, кнопка AI
// закрывала документы, а системный «назад» из выпуска, открытого из списка, уводил с сайта.
//   IssuePhone.isin(v)      — ISIN кнопкой: касание копирует (клиент вставляет его в приложение брокера)
//   IssuePhone.push(id)     — перед открытием из списка: своя запись истории, «назад» закроет выпуск
//   IssuePhone.show({over, close, title, isin, fig:[цифра, подпись], contact, share, onBack})
//   IssuePhone.hide()
//   IssuePhone.justClosed() — только что закрыли «назадом» (страница не открывает выпуск заново)
window.IssuePhone = (function () {
  "use strict";
  var CSS =
    ".isin-c{display:inline-flex;align-items:center;gap:.45em;max-width:100%;padding:0;margin:0;background:none;border:0;color:inherit;font:inherit;letter-spacing:inherit;cursor:copy;text-align:left;position:relative}" +
    ".isin-c::after{content:'';position:absolute;inset:-12px -8px}" +
    ".isin-c svg{flex:none;width:.82em;height:.82em;min-width:13px;min-height:13px;opacity:.62}" +
    ".isin-c:hover svg{opacity:1}" +
    ".ip-toast{position:fixed;left:50%;bottom:calc(92px + env(safe-area-inset-bottom,0px));z-index:98500;transform:translate(-50%,8px);width:max-content;max-width:calc(100vw - 32px);padding:11px 16px;background:#F2F3F7;color:#191A2F;border-radius:2px;font-family:'Onest',system-ui,sans-serif;font-size:14px;font-weight:500;line-height:1.35;text-align:center;opacity:0;pointer-events:none;transition:opacity .2s,transform .2s}" +
    ".ip-toast.on{opacity:1;transform:translate(-50%,0)}" +
    ".ip-bar{display:none}" +
    "@media (max-width:920px){" +
    ".ip-bar{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:250;align-items:center;gap:10px;padding:10px 16px calc(10px + env(safe-area-inset-bottom,0px));background:#191A2F;border-top:1px solid rgba(255,255,255,.13)}" +
    ".ip-bar[hidden]{display:none}" +
    ".ip-fig{flex:1 1 auto;min-width:0;display:flex;flex-direction:column}" +
    ".ip-fig b{font-family:'JetBrains Mono',monospace;font-size:18px;font-weight:500;line-height:1.2;white-space:nowrap}.ip-fig.g b{color:#55C08A}" +
    ".ip-fig small{margin-top:1px;font-size:12px;color:rgba(242,243,247,.6);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
    ".ip-bar>.ip-sh,.ip-bar>.ip-ct{flex:none}" +
    ".ip-bar .ct-btn{min-height:46px;padding:0 18px}" +
    ".ip-bar .sh-btn{width:46px;min-height:46px;padding:0;justify-content:center;gap:0;font-size:0}.ip-bar .sh-btn svg{width:20px;height:20px}" +
    "html.ip-on .ip-dup{display:none!important}" +
    "}" +
    // На телефоне закрывает «‹» общей шапки, своя кнопка «К списку» нужна только на планшете
    "@media (max-width:900px){#panel .panel-close,.panel-wrap>.panel-close{display:none!important}}" +
    "@media print{.ip-bar,.ip-toast{display:none!important}}";
  var COPY = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 5.5h8v8h-8z"/><path d="M10.5 3v-.5h-8v8H3"/></svg>';
  var st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function isin(v, label) {
    if (!v) return "";
    return '<button type="button" class="isin-c" data-isin="' + esc(v) + '" aria-label="Скопировать ISIN ' + esc(v) + '" title="Скопировать ISIN">' + esc(label || v) + COPY + "</button>";
  }

  var toast = null, tt = null;
  function say(t) {
    if (!toast) { toast = document.createElement("div"); toast.className = "ip-toast"; toast.setAttribute("role", "status"); document.body.appendChild(toast); void toast.offsetWidth; }
    toast.textContent = t; toast.classList.add("on");
    clearTimeout(tt); tt = setTimeout(function () { toast.classList.remove("on"); }, 2600);
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-isin].isin-c"); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var v = b.getAttribute("data-isin");
    var p = window.RumSheet ? RumSheet.copy(v) : navigator.clipboard ? navigator.clipboard.writeText(v).then(function () { return true; }, function () { return false; }) : Promise.resolve(false);
    p.then(function (ok) { say(ok ? "ISIN " + v + " скопирован" : "Не удалось скопировать: " + v); });
  }, true);

  var ASK = "Объясните простыми словами, как работает этот выпуск и в чём его риск";
  var bar = null, cur = null, pushed = false, closedAt = 0;
  function push(id) {
    try { history.pushState({ iss: 1 }, "", "#" + encodeURIComponent(id)); pushed = true; } catch (e) {}
  }
  function show(o) {
    cur = o;
    if (!bar) { bar = document.createElement("div"); bar.className = "ip-bar"; bar.innerHTML = '<span class="ip-fig"><b></b><small></small></span><span class="ip-sh"></span><span class="ip-ct"></span>'; document.body.appendChild(bar); }
    var f = bar.querySelector(".ip-fig");
    f.className = "ip-fig" + (o.fig && o.fig[2] ? " " + o.fig[2] : "");
    f.querySelector("b").textContent = (o.fig || [])[0] || ""; f.querySelector("small").textContent = (o.fig || [])[1] || "";
    if (window.Share && o.share) Share.attach(bar.querySelector(".ip-sh"), o.share);
    if (window.Contact && o.contact) Contact.attach(bar.querySelector(".ip-ct"), o.contact);
    bar.hidden = false;
    // Шапка сайта остаётся на месте: «‹» закрывает выпуск, название появляется, когда заголовок ушёл под неё.
    // Открыли из списка — «‹ На размещении»; пришли на выпуск со страницы сайта — туда и вернёт; пришли
    // по ссылке извне — «‹» и логотип, чтобы было видно, чей это выпуск
    var shut = function () { o.close.click(); };
    (window.HdQ = window.HdQ || []).push(function (Hd) {
      if (cur !== o) return;
      if (!o.over) { Hd.title(o.title || ""); return; }
      Hd.push({ title: o.title || "", over: o.over, from: o.from || 150, ask: ASK,
        back: pushed ? { label: o.list || "К списку", fn: shut } : Hd.warm() ? null : { label: o.list || "К списку", fn: shut }, warm: pushed });
    });
    if (o.over) o.over.scrollTop = 0;
    document.documentElement.classList.add("ip-on", "has-mbar");
  }
  function hide() {
    if (bar) bar.hidden = true;
    document.documentElement.classList.remove("ip-on", "has-mbar");
    if (window.Hd) Hd.pop();
    cur = null;
  }
  // Кнопка «К списку»: открывали из списка — это шаг назад по истории, иначе просто закрыть
  function close() {
    if (pushed) { pushed = false; closedAt = Date.now(); history.back(); }
    // Пришли сразу на выпуск по ссылке: список закрыл его — убираем и якорь, иначе обновление откроет снова
    else try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) {}
    if (cur && cur.onBack) cur.onBack();
    hide();
  }
  window.addEventListener("popstate", function () {
    if (!cur || !cur.over || !pushed) return;
    pushed = false; closedAt = Date.now();
    if (cur.onBack) cur.onBack();
    hide();
  });
  return { isin: isin, push: push, show: show, hide: hide, close: close, justClosed: function () { return Date.now() - closedAt < 700; } };
})();
