// hero-fun.js — блок справа в герое главной на компьютере (01.12.2026).
// Руслан: «давай уберём это [продукт дня], хотел бы там что-нибудь весёлое видеть» →
// из трёх показанных вариантов выбрал два, «чтобы чередовались»:
//   b — «Рынок сегодня»: бык и медведь тянут канат, флажок стоит по живому настроению
//       рынка из сводки (live/svodka.json, mood.score 0–100);
//   c — «Угадай продукт»: викторина по графику выплаты настоящих продуктов доски.
// Чередование — по заходам: каждый новый заход показывает не то, что в прошлый раз
// (localStorage.so_hero_fun); вкладки в карточке переключают вручную. ?fun=b|c — показать нужный.
// Мини-игру «Лови купоны» в герое (вариант a) не взяли — не предлагать заново.
// Только компьютер (≥1100 px, не вкладки телефона). Свои стили вставляет сам.
(function () {
  "use strict";
  var host = document.getElementById("hday"), root = document.documentElement;
  if (!host || root.classList.contains("tg-on") || !window.matchMedia("(min-width: 1100px)").matches) return;
  var S = window.SITE || null, PU = window.PayoffUI || null;
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  var AR = '<svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3.46 10.54 L10.54 3.46 M4.88 3.46 H10.54 V9.12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  var css =
    ".fn-tabs{display:flex;gap:18px;margin:-4px 0 14px;border-bottom:1px solid var(--rule-soft)}" +
    ".fn-tabs[hidden]{display:none}" +
    ".fn-tab{font:500 .78125rem var(--f);color:var(--mut);background:none;border:0;border-bottom:1px solid transparent;margin-bottom:-1px;padding:6px 0 9px;cursor:pointer}" +
    ".fn-tab:hover{color:var(--tx)}.fn-tab[aria-selected=true]{color:var(--tx);border-bottom-color:var(--tx)}" +
    ".fn-tab:focus-visible{outline:2px solid #F2F3F7;outline-offset:2px}" +
    ".fn-body{display:flex;flex-direction:column;min-height:385px}" +
    ".fn-top{display:flex;align-items:flex-end;justify-content:space-between;gap:20px}" +
    ".fn-n{min-width:0}" +
    ".fn-n b{display:block;font-family:var(--display);font-size:1.25rem;font-weight:500;line-height:1.25;letter-spacing:-0.01em;color:var(--tx)}" +
    ".fn-m{display:block;margin-top:6px;font-size:.78125rem;line-height:1.4;color:var(--mut)}" +
    ".fn-f{flex:none;text-align:right;font-family:var(--m);font-size:2.75rem;font-weight:500;line-height:.9;letter-spacing:-0.04em;white-space:nowrap}" +
    ".fn-f i{display:block;margin-top:8px;font-family:var(--f);font-style:normal;font-size:.75rem;line-height:1.35;letter-spacing:0;color:var(--mut);white-space:nowrap}" +
    ".fn-ft{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:12px}" +
    ".fn-btn,.fn-go{display:inline-flex;align-items:center;gap:6px;font:500 .8125rem var(--f);color:var(--tx);border:1px solid rgba(242,243,247,.26);border-radius:2px;padding:8px 13px;background:none;cursor:pointer;white-space:nowrap}" +
    ".fn-btn:hover,.fn-go:hover{background:rgba(255,255,255,.06)}" +
    ".fn-btn:focus-visible,.fn-go:focus-visible{outline:2px solid #F2F3F7;outline-offset:2px}" +
    ".fn-row{display:flex;gap:8px;flex-wrap:wrap}" +
    // канат
    ".fn-tugw{flex:1;display:flex;align-items:center;margin-top:8px}.fn-tugw svg{display:block;width:100%;height:auto;overflow:visible}" +
    ".fn-shift{transition:transform 1.4s cubic-bezier(.16,1,.3,1)}" +
    ".fn-tug{animation:fnTug 1.9s ease-in-out infinite}" +
    ".fn-beast{transform-box:fill-box;transform-origin:50% 100%;animation:fnLean 1.9s ease-in-out infinite;cursor:pointer}" +
    ".fn-beast.r{animation-delay:-.95s}" +
    ".fn-tug.yl{animation:fnYankL .75s cubic-bezier(.3,1.5,.5,1)}.fn-tug.yr{animation:fnYankR .75s cubic-bezier(.3,1.5,.5,1)}" +
    "@keyframes fnTug{0%,100%{transform:translateX(-3px)}50%{transform:translateX(3px)}}" +
    "@keyframes fnLean{0%,100%{transform:rotate(-3.5deg)}50%{transform:rotate(2deg)}}" +
    "@keyframes fnYankL{0%{transform:translateX(0)}35%{transform:translateX(-26px)}100%{transform:translateX(-3px)}}" +
    "@keyframes fnYankR{0%{transform:translateX(0)}35%{transform:translateX(26px)}100%{transform:translateX(3px)}}" +
    // викторина
    ".fn-q{margin-top:10px}.fn-q svg{display:block;width:100%;height:auto}" +
    ".fn-q svg text{transition:opacity .45s}.fn-q.hide svg text{opacity:0}" +
    ".fn-ax{display:flex;justify-content:space-between;font-size:.6875rem;color:var(--mut);margin-top:-2px}" +
    ".fn-opts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:12px}" +
    ".fn-opt{font:500 .8125rem var(--f);color:var(--tx);border:1px solid rgba(242,243,247,.26);border-radius:2px;padding:10px 8px;background:none;cursor:pointer;line-height:1.25}" +
    ".fn-opt:hover:not(:disabled){background:rgba(255,255,255,.06)}" +
    ".fn-opt:focus-visible{outline:2px solid #F2F3F7;outline-offset:2px}" +
    ".fn-opt:disabled{cursor:default;opacity:.5}" +
    ".fn-opt.ok{opacity:1;border-color:#55C08A;color:#9ADDBB;background:rgba(85,192,138,.1)}" +
    ".fn-opt.no{opacity:1;border-color:#E0705A;color:#F2A896;background:rgba(224,112,90,.1)}" +
    ".fn-res{flex:1;min-height:58px;margin-top:12px;font-size:.8125rem;line-height:1.5;color:var(--mut)}" +
    ".fn-res b{color:var(--tx);font-weight:500}.fn-res a{color:var(--tx);text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgba(242,243,247,.35)}" +
    ".fn-next{margin-left:6px;padding:5px 11px}" +
    "@media (max-width:1279px){.fn-body{min-height:404px}}" +
    "@media (prefers-reduced-motion:reduce){.fn-tug,.fn-beast{animation:none}.fn-shift{transition:none}}";
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  // ══ «Рынок сегодня» — бык и медведь тянут канат ═══════════════════════════
  // Фигура смотрит вправо и откинута назад; бык — та же, отражённая. Ноги на y = 200.
  function beast(kind) {
    var bear = kind === "bear", body = bear ? "#C0735F" : "#4FA57C", dark = bear ? "#8E4A3B" : "#2F7556", light = "#F2E9DA", ink = "#191A2F";
    var hx = -10, hy = 78;
    var s = '<path d="M-8 150 L2 196" stroke="' + dark + '" stroke-width="16" stroke-linecap="round"/>' +      // дальняя нога
      (bear ? '<circle cx="-34" cy="152" r="8" fill="' + dark + '"/>'
            : '<path d="M-30 146 q-20 4 -22 26" stroke="' + dark + '" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="-52" cy="175" r="5" fill="' + dark + '"/>') +
      '<path d="M-8 150 L-22 106" stroke="' + body + '" stroke-width="46" stroke-linecap="round"/>' +           // туловище
      '<path d="M-8 150 L30 196" stroke="' + body + '" stroke-width="16" stroke-linecap="round"/>' +            // ближняя нога
      '<path d="M26 198 h14" stroke="' + dark + '" stroke-width="8" stroke-linecap="round"/><path d="M-2 198 h12" stroke="' + dark + '" stroke-width="8" stroke-linecap="round"/>';
    if (bear) s += '<circle cx="' + (hx - 14) + '" cy="' + (hy - 17) + '" r="9" fill="' + dark + '"/><circle cx="' + (hx + 9) + '" cy="' + (hy - 21) + '" r="9" fill="' + dark + '"/>';
    else s += '<path d="M' + (hx - 8) + ' ' + (hy - 17) + ' q-14 -6 -12 -24" stroke="' + light + '" stroke-width="6" fill="none" stroke-linecap="round"/>' +
      '<path d="M' + (hx + 12) + ' ' + (hy - 18) + ' q14 -4 14 -24" stroke="' + light + '" stroke-width="6" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="' + (hx - 21) + '" cy="' + (hy - 4) + '" rx="7" ry="4.5" fill="' + dark + '" transform="rotate(-20 ' + (hx - 21) + ' ' + (hy - 4) + ')"/>';
    s += '<circle cx="' + hx + '" cy="' + hy + '" r="23" fill="' + body + '"/>' +
      '<ellipse cx="' + (hx + 17) + '" cy="' + (hy + 7) + '" rx="' + (bear ? 11 : 13) + '" ry="' + (bear ? 8.5 : 10) + '" fill="' + light + '"/>' +
      (bear ? '<circle cx="' + (hx + 26) + '" cy="' + (hy + 3) + '" r="3.4" fill="' + ink + '"/>'
            : '<circle cx="' + (hx + 21) + '" cy="' + (hy + 5) + '" r="1.8" fill="' + ink + '"/><circle cx="' + (hx + 26) + '" cy="' + (hy + 7) + '" r="1.8" fill="' + ink + '"/>' +
              '<circle cx="' + (hx + 24) + '" cy="' + (hy + 16) + '" r="4.5" fill="none" stroke="#E9C49B" stroke-width="2"/>') +
      '<circle cx="' + (hx + 6) + '" cy="' + (hy - 5) + '" r="2.8" fill="' + ink + '"/>' +
      '<path d="M' + (hx + 1) + ' ' + (hy - 12) + ' l10 3" stroke="' + ink + '" stroke-width="2.4" stroke-linecap="round"/>' +                 // бровь: старается
      '<path d="M' + (hx + 10) + ' ' + (hy + 13) + ' h9" stroke="' + ink + '" stroke-width="2" stroke-linecap="round"/>' +                   // стиснутые зубы
      '<path d="M-20 110 L46 118" stroke="' + body + '" stroke-width="13" stroke-linecap="round"/>' +                                           // рука
      '<circle cx="48" cy="118" r="8.5" fill="' + dark + '"/>';
    return s;
  }
  // Сводка: один запрос на заход, результат делят показ и проверка «есть ли что показать»
  var moodP = null;
  function mood() {
    if (!moodP) moodP = fetch("live/svodka.json", { cache: "no-cache" }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
      var m = d && d.mood, u = String(d && d.updated || "");
      if (!m || typeof m.score !== "number" || !u) throw 0;
      if (Date.now() - Date.parse(u) > 36 * 36e5) throw 0;          // сводка старше полутора суток — не «сегодня»
      return { score: Math.max(0, Math.min(100, Math.round(m.score))), label: String(m.label || ""), updated: u };
    });
    return moodP;
  }
  function tug(el) {
    el.innerHTML =
      '<div class="fn-top"><div class="fn-n"><b class="fn-lab">Быки против медведей</b>' +
        '<span class="fn-m">Настроение рынка: медведи тянут к страху, быки — к жадности</span></div>' +
        '<div class="fn-f"><span class="fn-sc">—</span><i>из 100 · настроение рынка</i></div></div>' +
      '<div class="fn-tugw"><svg viewBox="0 0 520 232" role="img" aria-label="Перетягивание каната: медведь против быка, флажок показывает настроение рынка">' +
        '<path d="M0 200.5 H520" stroke="rgba(242,243,247,.17)"/>' +
        '<path d="M260 44 V200" stroke="rgba(242,243,247,.28)" stroke-dasharray="3 5"/>' +
        '<text x="260" y="34" text-anchor="middle" font-family="Onest, sans-serif" font-size="11" fill="rgba(242,243,247,.5)">середина · 50</text>' +
        '<text x="6" y="222" font-family="Onest, sans-serif" font-size="12" fill="rgba(242,243,247,.64)">← страх</text>' +
        '<text x="514" y="222" text-anchor="end" font-family="Onest, sans-serif" font-size="12" fill="rgba(242,243,247,.64)">жадность →</text>' +
        '<g class="fn-shift"><g class="fn-tug">' +
          '<path d="M96 121 Q130 126 166 118 L354 118 Q390 126 424 121" stroke="#D9CDB8" stroke-width="4" fill="none" stroke-linecap="round"/>' +
          '<path d="M260 118 v26 l12 -7 l-12 -7" fill="#F2F3F7" stroke="#F2F3F7" stroke-width="1.5" stroke-linejoin="round"/>' +
          '<g transform="translate(118 0)"><g class="fn-beast" data-side="l">' + beast("bear") + '</g></g>' +
          '<g transform="translate(402 0) scale(-1 1)"><g class="fn-beast r" data-side="r">' + beast("bull") + '</g></g>' +
        '</g></g></svg></div>' +
      '<div class="fn-ft"><span class="fn-row"><button type="button" class="fn-btn" data-side="l">Болею за медведя</button>' +
        '<button type="button" class="fn-btn" data-side="r">Болею за быка</button></span>' +
        '<a class="fn-go" href="svodka.html">Сводка рынка' + AR + '</a></div>';
    var tugEl = el.querySelector(".fn-tug"), shift = el.querySelector(".fn-shift"), timer = 0;
    el.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-side]") : null;
      if (!b) return;
      tugEl.classList.remove("yl", "yr"); void tugEl.getBoundingClientRect();
      tugEl.classList.add(b.getAttribute("data-side") === "l" ? "yl" : "yr");
      clearTimeout(timer); timer = setTimeout(function () { tugEl.classList.remove("yl", "yr"); }, 780);
    });
    mood().then(function (m) {
      if (!el.isConnected) return;
      el.querySelector(".fn-sc").textContent = String(m.score);
      var lab = m.label ? m.label.charAt(0).toUpperCase() + m.label.slice(1) : "Быки против медведей";
      el.querySelector(".fn-lab").textContent = lab;
      var u = m.updated, now = new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10);
      el.querySelector(".fn-m").textContent = "Настроение рынка: медведи тянут к страху, быки — к жадности · " +
        (u.slice(0, 10) === now ? "обновлено в " + u.slice(11, 16) : "данные от " + u.slice(8, 10) + "." + u.slice(5, 7));
      shift.style.transform = "translateX(" + ((m.score - 50) / 50 * 78).toFixed(1) + "px)";
    }).catch(function () {});
  }

  // ══ «Угадай продукт» — викторина по графику выплаты ═══════════════════════
  var KINDS = {
    call: ["Варрант CALL", "варрант CALL", "Убыток ограничен премией, рост актива — без потолка."],
    cs: ["Колл-спред", "колл-спред", "Как CALL, но дешевле: выше потолка рост уже не платит."],
    put: ["Варрант PUT", "варрант PUT", "Зарабатывает на падении актива; риск — премия."],
    protection: ["Защита капитала", "защита капитала", "Ниже старта возвращается номинал, выше — доля роста актива."],
    autocall: ["Автоколл", "автоколл", "Купоны по датам наблюдения; ниже барьера тело идёт за худшей бумагой."],
    booster: ["Бустер", "бустер", "Рост умножается на коэффициент до потолка, падение — один к одному."],
    revconv: ["Реверс-конвертибл", "реверс-конвертибл", "Купон платится в любом случае, но ниже страйка тело идёт за активом."],
    digital: ["Купонный варрант", "купонный варрант", "Всё или ничего: фиксированная выплата, если актив не ниже страйка."]
  };
  function kindOf(r) { return r.type === "warrant" ? (r.structure === "cs" ? "cs" : r.structure === "put" ? "put" : "call") : r.type; }
  var pool = {}, keys = [];
  if (S && PU && S.INSTRUMENTS && S.calc && S.payoffChart) {
    S.INSTRUMENTS.forEach(function (r) {
      var k = kindOf(r);
      if (!KINDS[k] || r.quote == null || !S.calc.move(r) || (S.basketOf(r).on && k !== "autocall")) return;
      (pool[k] = pool[k] || []).push(r);
    });
    keys = Object.keys(pool);
  }
  var quizOk = keys.length >= 4, streak = 0, prev = "";
  function quiz(el) {
    var C = { line: "#F2F3F7", gold: "#E9C49B", grid: "rgba(255,255,255,0.07)", axis: "rgba(255,255,255,0.17)", lab: "rgba(242,243,247,0.5)", lab2: "rgba(242,243,247,0.8)" };
    var O = { W: 560, H: 190, colors: C, padL: 50, padR: 14, padT: 22, padB: 40, font: 12, xCount: 5, yCount: 4 };
    var cur = null, curK = "";
    function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
    el.innerHTML =
      '<div class="fn-top"><div class="fn-n"><b>Угадайте продукт по графику</b>' +
        '<span class="fn-m">Линия — выплата на погашении в зависимости от того, куда ушёл актив</span></div>' +
        '<div class="fn-f"><span class="fn-sc">' + streak + '</span><i>верно подряд</i></div></div>' +
      '<div class="fn-q hide"></div>' +
      '<div class="fn-ax"><span>← актив упал</span><span>актив вырос →</span></div>' +
      '<div class="fn-opts"></div>' +
      '<div class="fn-res" aria-live="polite"></div>';
    var qEl = el.querySelector(".fn-q"), opts = el.querySelector(".fn-opts"), res = el.querySelector(".fn-res"), sc = el.querySelector(".fn-sc");
    function next(focus) {
      do { curK = pick(keys); } while (curK === prev && keys.length > 1);
      prev = curK; cur = pick(pool[curK]);
      qEl.className = "fn-q hide";
      qEl.innerHTML = PU.zones(S.payoffChart(cur, O), cur, O);
      var o = [curK];
      while (o.length < 3) { var k = pick(Object.keys(KINDS)); if (o.indexOf(k) < 0) o.push(k); }
      o.sort(function () { return Math.random() - 0.5; });
      opts.innerHTML = o.map(function (k) { return '<button type="button" class="fn-opt" data-k="' + k + '">' + KINDS[k][0] + '</button>'; }).join("");
      res.textContent = "Какой продукт так платит?";
      if (focus && opts.firstChild) opts.firstChild.focus({ preventScroll: true });
    }
    opts.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest(".fn-opt") : null;
      if (!b || b.disabled) return;
      var ok = b.getAttribute("data-k") === curK;
      [].forEach.call(opts.children, function (x) { x.disabled = true; if (x.getAttribute("data-k") === curK) x.classList.add("ok"); });
      if (!ok) b.classList.add("no");
      streak = ok ? streak + 1 : 0; sc.textContent = String(streak);
      qEl.className = "fn-q";
      res.innerHTML = '<b>' + (ok ? "Верно: " : "Нет, это ") + KINDS[curK][1] + '.</b> ' + KINDS[curK][2] +
        ' На графике — <a href="instrument.html?id=' + encodeURIComponent(cur.id) + '">' + esc(S.displayName ? S.displayName(cur) : cur.name) + '</a>.' +
        '<button type="button" class="fn-btn fn-next">Дальше</button>';
      var nb = res.querySelector(".fn-next");
      nb.addEventListener("click", function () { next(true); });
      nb.focus({ preventScroll: true });
    });
    next(false);
  }

  // ══ Карточка: вкладки и чередование ═══════════════════════════════════════
  var TABS = [["b", "Рынок сегодня"], ["c", "Угадай продукт"]];
  host.innerHTML = '<div class="fn-tabs" role="tablist" aria-label="Что показать">' + TABS.map(function (t) {
    return '<button type="button" class="fn-tab" role="tab" id="fn-tab-' + t[0] + '" data-m="' + t[0] + '" aria-selected="false">' + t[1] + '</button>'; }).join("") + '</div>';
  var tabs = host.firstChild, body = null, cur = "";
  function show(m) {
    cur = m; ls("so_hero_fun", m);
    [].forEach.call(tabs.children, function (b) { b.setAttribute("aria-selected", b.getAttribute("data-m") === m ? "true" : "false"); });
    var nb = document.createElement("div");
    nb.className = "fn-body"; nb.setAttribute("role", "tabpanel"); nb.setAttribute("aria-labelledby", "fn-tab-" + m);
    if (body) host.replaceChild(nb, body); else host.appendChild(nb);
    body = nb;
    (m === "c" ? quiz : tug)(nb);
  }
  tabs.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest(".fn-tab") : null;
    if (b && b.getAttribute("data-m") !== cur) show(b.getAttribute("data-m"));
  });
  function off() { host.hidden = true; root.classList.remove("hd-on"); }

  var q = /[?&]fun=([bc])/.exec(location.search);
  var first = q ? q[1] : ls("so_hero_fun") === "b" ? "c" : "b";      // каждый заход — не то, что в прошлый раз
  if (!quizOk) { tabs.hidden = true; first = "b"; }
  host.hidden = false;
  root.classList.add("hd-on");
  show(first);
  // Сводка не пришла или устарела — каната без цифры не показываем: остаётся викторина
  mood().catch(function () {
    if (!quizOk) { off(); return; }
    tabs.hidden = true;
    if (cur !== "c") show("c");
  });
})();
