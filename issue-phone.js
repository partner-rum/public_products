// Открытый выпуск на телефоне (offerings.html и placements.html) — экран приложения, как карточка
// продукта: сверху «‹ назад · название · ISIN», снизу панель «цифра · поделиться · обсудить».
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
    ".ip-top,.ip-bar{display:none}" +
    "@media (max-width:920px){" +
    ".ip-top{display:flex;position:sticky;top:0;z-index:12;align-items:center;gap:6px;height:calc(52px + env(safe-area-inset-top,0px));padding:env(safe-area-inset-top,0px) 12px 0 10px;background:#191A2F;border-bottom:1px solid rgba(255,255,255,.09)}" +
    ".ip-top .panel-close{position:static!important;flex:none;max-width:46%;margin:0;padding:0 8px 0 4px;min-height:44px;border:0;background:none!important;color:#F06E08;font-size:16px;font-weight:500;gap:7px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
    ".ip-top .panel-close::before{content:'';flex:none;width:9px;height:9px;margin:0 1px 0 4px;border-left:2.2px solid currentColor;border-bottom:2.2px solid currentColor;transform:rotate(45deg)}" +
    ".ip-top b{flex:1;min-width:0;font-family:'Montserrat','Onest',sans-serif;font-size:14.1px;font-weight:500;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#F2F3F7;opacity:0;transition:opacity .18s}" +
    ".ip-top.sc b{opacity:1}" +
    ".ip-ai{flex:none;width:40px;height:44px;display:grid;place-items:center;padding:0;background:none;border:0;cursor:pointer}" +
    ".ip-bar .ip-ai{width:46px;height:46px;border:1px solid rgba(255,255,255,.14)}" +
    ".ip-top .isin-c{flex:none;min-height:36px;padding:0 10px;border:1px solid rgba(255,255,255,.18);border-radius:2px;font-family:'Onest',system-ui,sans-serif;font-size:13.5px;font-weight:500;color:#F2F3F7}" +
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
    "@media print{.ip-top,.ip-bar,.ip-toast{display:none!important}}";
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

  // Ассистент: пилюлю чата нижняя панель закрывает, поэтому «спросить» — звездой в шапке выпуска
  function aiBtn() {
    var b = document.createElement("button"); b.type = "button"; b.className = "ip-ai"; b.setAttribute("aria-label", "Спросить AI об этом выпуске");
    b.innerHTML = '<svg width="21" height="21" viewBox="0 0 26 26" aria-hidden="true"><path d="M13 1 L15.6 10.4 L25 13 L15.6 15.6 L13 25 L10.4 15.6 L1 13 L10.4 10.4 Z" fill="#F06E08"/></svg>';
    b.addEventListener("click", function () { if (window.Chat && Chat.ask) Chat.ask("Объясните простыми словами, как работает этот выпуск и в чём его риск"); });
    return b;
  }
  var bar = null, top = null, cur = null, pushed = false, closedAt = 0;
  function push(id) {
    try { history.pushState({ iss: 1 }, "", "#" + encodeURIComponent(id)); pushed = true; } catch (e) {}
  }
  function show(o) {
    cur = o;
    if (!bar) { bar = document.createElement("div"); bar.className = "ip-bar"; bar.innerHTML = '<span class="ip-fig"><b></b><small></small></span><span class="ip-sh"></span><span class="ip-ct"></span>'; bar.insertBefore(aiBtn(), bar.children[1]); document.body.appendChild(bar); }
    bar.querySelector(".ip-ai").style.display = o.over ? "none" : "";
    var f = bar.querySelector(".ip-fig");
    f.className = "ip-fig" + (o.fig && o.fig[2] ? " " + o.fig[2] : "");
    f.querySelector("b").textContent = (o.fig || [])[0] || ""; f.querySelector("small").textContent = (o.fig || [])[1] || "";
    if (window.Share && o.share) Share.attach(bar.querySelector(".ip-sh"), o.share);
    if (window.Contact && o.contact) Contact.attach(bar.querySelector(".ip-ct"), o.contact);
    bar.hidden = false;
    // Шапка — только когда выпуск открыт поверх страницы; единственный выпуск стоит в странице сам
    if (o.over) {
      if (!top) { top = document.createElement("div"); top.className = "ip-top"; top.appendChild(o.close); top.insertAdjacentHTML("beforeend", "<b></b>"); top.appendChild(aiBtn()); top.appendChild(document.createElement("span"));
        // Название в шапке — когда заголовок страницы ушёл под неё, иначе они стоят друг над другом
        o.over.addEventListener("scroll", function () { top.classList.toggle("sc", o.over.scrollTop > (o.from || 150)); }, { passive: true }); }
      if (top.parentNode !== o.over) o.over.insertBefore(top, o.over.firstChild);
      top.querySelector("b").textContent = o.title || "";
      top.lastChild.innerHTML = o.isin ? isin(o.isin, "ISIN") : "";
      o.over.scrollTop = 0; top.classList.remove("sc");
    }
    document.documentElement.classList.add("ip-on", "has-mbar");
  }
  function hide() {
    if (bar) bar.hidden = true;
    document.documentElement.classList.remove("ip-on", "has-mbar");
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
