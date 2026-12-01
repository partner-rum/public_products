// hero-fun.js — блок справа в герое главной на компьютере (стенд 01.12.2026).
// Руслан: «давай уберём это [продукт дня], хотел бы там что-нибудь весёлое видеть».
// Три варианта на выбор, переключатель ?fun=a|b|c (на localhost — ещё пилюли внизу слева):
//   a — «Лови купоны»: мини-игра прямо в герое, звезда идёт за мышью;
//   b — «Бык против медведя»: перетягивание каната по живому настроению рынка (live/svodka.json);
//   c — «Угадай продукт»: викторина по графику выплаты настоящих продуктов доски.
// Только компьютер (≥1100 px, не вкладки телефона). Свои стили вставляет сам.
(function () {
  "use strict";
  var host = document.getElementById("hday"), root = document.documentElement;
  if (!host || root.classList.contains("tg-on") || !window.matchMedia("(min-width: 1100px)").matches) return;
  var S = window.SITE || null;
  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var RM = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  var q = /[?&]fun=([abc])/.exec(location.search);
  var mode = q ? q[1] : (LOCAL && ls("so_fun_stand")) || "a";
  var AR = '<svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3.46 10.54 L10.54 3.46 M4.88 3.46 H10.54 V9.12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  var css =
    ".fn-top{display:flex;align-items:flex-end;justify-content:space-between;gap:20px}" +
    ".fn-n{min-width:0}" +
    ".fn-n b{display:block;font-family:var(--display);font-size:1.25rem;font-weight:500;line-height:1.25;letter-spacing:-0.01em;color:var(--tx)}" +
    ".fn-m{display:block;margin-top:6px;font-size:.78125rem;line-height:1.4;color:var(--mut)}" +
    ".fn-f{flex:none;text-align:right;font-family:var(--m);font-size:2.75rem;font-weight:500;line-height:.9;letter-spacing:-0.04em;white-space:nowrap}" +
    ".fn-f i{display:block;margin-top:8px;font-family:var(--f);font-style:normal;font-size:.75rem;line-height:1.35;letter-spacing:0;color:var(--mut);white-space:nowrap}" +
    ".fn-stage{position:relative;margin-top:14px;border:1px solid var(--rule-soft);border-radius:2px;overflow:hidden;background:#1D1F36}" +
    ".fn-stage canvas{display:block;width:100%;height:240px;cursor:none;outline:none}" +
    ".fn-stage canvas:focus-visible{outline:2px solid #F2F3F7;outline-offset:-2px}" +
    ".fn-ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center;background:rgba(25,26,47,.78);padding:16px}" +
    ".fn-ov[hidden]{display:none}" +
    ".fn-ov b{font-family:var(--display);font-size:1.25rem;font-weight:500;color:var(--tx)}" +
    ".fn-ov span{font-size:.8125rem;color:var(--mut)}" +
    ".fn-tag{position:absolute;left:10px;bottom:9px;font-size:.6875rem;color:var(--mut);background:rgba(25,26,47,.72);padding:3px 8px;border-radius:2px;pointer-events:none}" +
    ".fn-tag[hidden]{display:none}" +
    ".fn-ft{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:12px}" +
    ".fn-note{font-size:.75rem;line-height:1.4;color:var(--mut)}" +
    ".fn-btn,.fn-go{display:inline-flex;align-items:center;gap:6px;font:500 .8125rem var(--f);color:var(--tx);border:1px solid rgba(242,243,247,.26);border-radius:2px;padding:8px 13px;background:none;cursor:pointer;white-space:nowrap}" +
    ".fn-btn:hover,.fn-go:hover{background:rgba(255,255,255,.06)}" +
    ".fn-btn:focus-visible,.fn-go:focus-visible{outline:2px solid #F2F3F7;outline-offset:2px}" +
    ".fn-row{display:flex;gap:8px;flex-wrap:wrap}" +
    // канат
    ".fn-tugw{margin-top:8px}.fn-tugw svg{display:block;width:100%;height:auto;overflow:visible}" +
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
    ".fn-res{min-height:56px;margin-top:12px;font-size:.8125rem;line-height:1.45;color:var(--mut)}" +
    ".fn-res b{color:var(--tx);font-weight:500}.fn-res a{color:var(--tx);text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgba(242,243,247,.35)}" +
    // переключатель стенда
    ".fn-sw{position:fixed;left:14px;bottom:14px;z-index:9000;display:flex;gap:4px;align-items:center;background:#22243B;border:1px solid rgba(242,243,247,.2);border-radius:2px;padding:5px 6px;font:500 12px var(--f);color:rgba(242,243,247,.64)}" +
    ".fn-sw a{color:#F2F3F7;padding:5px 9px;border-radius:2px}.fn-sw a.on{background:#F2F3F7;color:#191A2F}" +
    "@media (prefers-reduced-motion:reduce){.fn-tug,.fn-beast{animation:none}.fn-shift{transition:none}}";
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  // ══ A. «Лови купоны» — мини-игра в герое ══════════════════════════════════
  function game() {
    var STAR = [[0, -12], [2.6, -2.6], [12, 0], [2.6, 2.6], [0, 12], [-2.6, 2.6], [-12, 0], [-2.6, -2.6]];
    var best = +(ls("so_hero_best") || 0) || 0;
    host.innerHTML =
      '<div class="fn-top"><div class="fn-n"><b>Лови купоны</b>' +
        '<span class="fn-m">Ведите звезду мышью: зелёные купоны — ловить, красные свечи — обходить</span></div>' +
        '<div class="fn-f"><span id="fn-sc">0</span><i id="fn-bs"></i></div></div>' +
      '<div class="fn-stage"><canvas tabindex="0" aria-label="Мини-игра «Лови купоны». Мышь или стрелки двигают звезду"></canvas>' +
        '<span class="fn-tag" id="fn-tag">демо · наведите мышь, чтобы играть</span>' +
        '<div class="fn-ov" id="fn-ov" hidden><b id="fn-ovt"></b><span id="fn-ovs"></span>' +
          '<div class="fn-row"><button type="button" class="fn-btn" id="fn-again">Ещё раз</button></div></div></div>' +
      '<div class="fn-ft"><span class="fn-note">Купоны в игре понарошку. Настоящие условия выплат — в карточке продукта</span>' +
        '<a class="fn-go" href="game.html?from=desk">Полная игра' + AR + '</a></div>';
    var cv = host.querySelector("canvas"), ctx = cv.getContext("2d");
    var scEl = document.getElementById("fn-sc"), bsEl = document.getElementById("fn-bs"), tag = document.getElementById("fn-tag");
    var ov = document.getElementById("fn-ov"), ovt = document.getElementById("fn-ovt"), ovs = document.getElementById("fn-ovs");
    var DPR = Math.min(window.devicePixelRatio || 1, 2), W = 0, H = 0;
    var state = "demo", items = [], pops = [], star = { x: 0 }, aim = null, spawnIn = 0.3, t = 0, score = 0, lives = 3, safe = 0, shake = 0, keys = 0;
    var last = 0, raf = 0, vis = true;
    function bestTxt() { bsEl.textContent = "купонов · рекорд " + best; }
    bestTxt();
    function size() { var r = cv.getBoundingClientRect(); W = r.width; H = r.height; cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); if (!star.x) star.x = W / 2; }
    function Y() { return H - 34; }
    function fallT() { return state === "play" ? Math.max(0.95, 2.3 / (1 + t / 40)) : 2.1; }
    function spawn() {
      var pc = state === "play" ? Math.min(0.5, 0.24 + t * 0.004) : 0.28;
      items.push({ c: Math.random() < pc, x: 18 + Math.random() * (W - 36), y: -14, v: (H + 28) / (fallT() * (0.9 + Math.random() * 0.2)), ph: Math.random() * 6 });
    }
    function auto() {
      var b = null, bd = 1e9, i, y = Y();
      for (i = 0; i < items.length; i++) { var it = items[i]; if (it.c || it.y > y) continue; if (y - it.y < bd) { bd = y - it.y; b = it; } }
      var x = b ? b.x : W / 2;
      for (i = 0; i < items.length; i++) { var c = items[i]; if (c.c && Math.abs(y - c.y) < 70 && Math.abs(c.x - x) < 28) x = c.x + (c.x > W / 2 ? -1 : 1) * 46; }
      return Math.max(20, Math.min(W - 20, x));
    }
    function reset() { items = []; pops = []; t = 0; score = 0; lives = 3; safe = 0; spawnIn = 0.4; scEl.textContent = "0"; }
    function start() { reset(); state = "play"; ov.hidden = true; tag.hidden = true; }
    function over() {
      state = "over";
      if (score > best) { best = score; ls("so_hero_best", String(best)); bestTxt(); ovs.textContent = "Новый рекорд"; }
      else ovs.textContent = "Рекорд — " + best;
      ovt.textContent = "Поймано купонов: " + score;
      ov.hidden = false;
    }
    function step(dt) {
      t += dt; safe = Math.max(0, safe - dt); shake = Math.max(0, shake - dt);
      spawnIn -= dt;
      if (spawnIn <= 0) { spawn(); spawnIn = (state === "play" ? Math.max(0.3, 0.62 / (1 + t / 60)) : 0.55) * (0.75 + Math.random() * 0.5); }
      if (state === "play") {
        if (keys) aim = Math.max(20, Math.min(W - 20, (aim == null ? star.x : aim) + keys * 420 * dt));
        if (aim != null) star.x += (aim - star.x) * (1 - Math.exp(-dt * 22));
      } else star.x += (auto() - star.x) * (1 - Math.exp(-dt * 7));
      var y = Y();
      for (var i = items.length - 1; i >= 0; i--) {
        var it = items[i]; it.y += it.v * dt; it.ph += dt * 4;
        var hit = Math.abs(it.y - y) < 17 && Math.abs(it.x - star.x) < 20;
        if (hit && !it.c) { items.splice(i, 1); pops.push({ x: it.x, y: y, life: 0.6 }); if (state === "play") { score++; scEl.textContent = String(score); } continue; }
        if (hit && it.c && state === "play" && !safe) { items.splice(i, 1); lives--; safe = 0.9; shake = 0.3; if (lives <= 0) { over(); return; } continue; }
        if (it.y > H + 20) items.splice(i, 1);
      }
      for (var p = pops.length - 1; p >= 0; p--) { pops[p].life -= dt; if (pops[p].life <= 0) pops.splice(p, 1); }
    }
    function draw() {
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
      if (shake) ctx.translate((Math.random() - 0.5) * 8 * shake / 0.3, (Math.random() - 0.5) * 5 * shake / 0.3);
      ctx.strokeStyle = "rgba(255,255,255,.05)"; ctx.lineWidth = 1; ctx.beginPath();
      var off = (t * 26) % 30, y, i;
      for (y = off - 30; y < H; y += 30) { ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(W, Math.round(y) + 0.5); }
      ctx.stroke();
      for (i = 0; i < items.length; i++) {
        var it = items[i];
        if (it.c) {
          ctx.strokeStyle = "#E0705A"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(it.x, it.y - 17); ctx.lineTo(it.x, it.y + 17); ctx.stroke();
          ctx.fillStyle = "#E0705A"; ctx.fillRect(it.x - 5, it.y - 11, 10, 22);
        } else {
          var sx = 0.55 + 0.45 * Math.abs(Math.cos(it.ph));
          ctx.save(); ctx.translate(it.x, it.y); ctx.scale(sx, 1);
          ctx.beginPath(); ctx.arc(0, 0, 11, 0, 6.283); ctx.fillStyle = "#55C08A"; ctx.fill();
          ctx.beginPath(); ctx.arc(0, 0, 7, 0, 6.283); ctx.strokeStyle = "rgba(25,26,47,.32)"; ctx.lineWidth = 1.6; ctx.stroke(); ctx.restore();
        }
      }
      ctx.save(); ctx.setLineDash([4, 8]); ctx.strokeStyle = "rgba(242,243,247,.16)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, Math.round(Y()) + 0.5); ctx.lineTo(W, Math.round(Y()) + 0.5); ctx.stroke(); ctx.restore();
      ctx.save(); ctx.translate(star.x, Y()); ctx.globalAlpha = safe && Math.floor(safe * 12) % 2 ? 0.35 : 1; ctx.beginPath();
      for (i = 0; i < STAR.length; i++) { var px = STAR[i][0] * 1.5, py = STAR[i][1] * 1.5; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
      ctx.closePath(); ctx.fillStyle = "#F06E08"; ctx.fill(); ctx.restore();
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = "600 15px Montserrat, sans-serif";
      for (i = 0; i < pops.length; i++) { var p = pops[i]; ctx.globalAlpha = Math.min(1, p.life / 0.3); ctx.fillStyle = "#74D0A2"; ctx.fillText("+1", p.x, p.y - (0.6 - p.life) * 44 - 22); }
      ctx.globalAlpha = 1;
      if (state === "play") for (i = 0; i < 3; i++) {        // щиты — как в полной игре, синие
        ctx.fillStyle = i < lives ? "#4F86E6" : "rgba(242,243,247,.14)"; ctx.fillRect(12 + i * 16, 12, 10, 10);
      }
    }
    function frame(ts) {
      raf = 0;
      if (!cv.isConnected) return;
      var dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
      if (state === "play" || state === "demo") step(dt);
      draw();
      if (vis && !document.hidden) raf = requestAnimationFrame(frame);
    }
    function play() { if (!raf && (!RM || state === "play")) { last = 0; raf = requestAnimationFrame(frame); } }
    function px(e) { var r = cv.getBoundingClientRect(); return Math.max(20, Math.min(W - 20, e.clientX - r.left)); }
    cv.addEventListener("pointerenter", function (e) {
      if (e.pointerType !== "mouse") return;
      if (state === "demo") { aim = px(e); start(); play(); }
      else if (state === "pause") { aim = px(e); state = "play"; tag.hidden = true; play(); }
    });
    // Мышь ушла с поля — пауза: без неё щиты терялись бы, пока человек читает страницу
    cv.addEventListener("pointerleave", function (e) {
      if (e.pointerType === "mouse" && state === "play" && document.activeElement !== cv) { state = "pause"; tag.textContent = "пауза · верните мышь на поле"; tag.hidden = false; }
    });
    cv.addEventListener("pointermove", function (e) { if (state === "play") aim = px(e); });
    cv.addEventListener("pointerdown", function (e) { aim = px(e); if (state === "demo") { start(); play(); } });
    cv.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); keys = e.key === "ArrowLeft" ? -1 : 1; if (state === "demo") { aim = star.x; start(); play(); } }
      else if ((e.key === "Enter" || e.key === " ") && state !== "play") { e.preventDefault(); aim = star.x; start(); play(); }
    });
    cv.addEventListener("keyup", function (e) { if (e.key === "ArrowLeft" || e.key === "ArrowRight") keys = 0; });
    document.getElementById("fn-again").addEventListener("click", function () { aim = star.x; start(); play(); cv.focus({ preventScroll: true }); });
    size();
    for (var w = 0; w < 40; w++) step(0.05);
    draw();
    if (window.ResizeObserver) new ResizeObserver(function () { size(); draw(); }).observe(cv);
    if (window.IntersectionObserver) new IntersectionObserver(function (es) { vis = es[es.length - 1].isIntersecting; if (vis) play(); }).observe(cv);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) play(); });
    if (RM) tag.textContent = "наведите мышь, чтобы играть";
    play();
  }

  // ══ B. «Бык против медведя» — канат по настроению рынка ════════════════════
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
  function tug() {
    host.innerHTML =
      '<div class="fn-top"><div class="fn-n"><b id="fn-lab">Рынок сегодня</b>' +
        '<span class="fn-m" id="fn-upd">Медведи тянут к страху, быки — к жадности</span></div>' +
        '<div class="fn-f"><span id="fn-sc">—</span><i>из 100 · настроение рынка</i></div></div>' +
      '<div class="fn-tugw"><svg viewBox="0 0 520 232" role="img" aria-labelledby="fn-tt"><title id="fn-tt">Перетягивание каната: медведь против быка</title>' +
        '<path d="M0 200.5 H520" stroke="rgba(242,243,247,.17)"/>' +
        '<path d="M260 44 V200" stroke="rgba(242,243,247,.28)" stroke-dasharray="3 5"/>' +
        '<text x="260" y="34" text-anchor="middle" font-family="Onest, sans-serif" font-size="11" fill="rgba(242,243,247,.5)">середина · 50</text>' +
        '<text x="6" y="222" font-family="Onest, sans-serif" font-size="12" fill="rgba(242,243,247,.64)">← страх</text>' +
        '<text x="514" y="222" text-anchor="end" font-family="Onest, sans-serif" font-size="12" fill="rgba(242,243,247,.64)">жадность →</text>' +
        '<g class="fn-shift" id="fn-shift"><g class="fn-tug" id="fn-tug">' +
          '<path d="M96 121 Q130 126 166 118 L354 118 Q390 126 424 121" stroke="#D9CDB8" stroke-width="4" fill="none" stroke-linecap="round"/>' +
          '<path d="M260 118 v26 l12 -7 l-12 -7" fill="#F2F3F7" stroke="#F2F3F7" stroke-width="1.5" stroke-linejoin="round"/>' +
          '<g transform="translate(118 0)"><g class="fn-beast" data-side="l">' + beast("bear") + '</g></g>' +
          '<g transform="translate(402 0) scale(-1 1)"><g class="fn-beast r" data-side="r">' + beast("bull") + '</g></g>' +
        '</g></g></svg></div>' +
      '<div class="fn-ft"><span class="fn-row"><button type="button" class="fn-btn" data-side="l">Болею за медведя</button>' +
        '<button type="button" class="fn-btn" data-side="r">Болею за быка</button></span>' +
        '<a class="fn-go" href="svodka.html">Сводка рынка' + AR + '</a></div>';
    var tugEl = document.getElementById("fn-tug"), shift = document.getElementById("fn-shift");
    function yank(side) {
      tugEl.classList.remove("yl", "yr"); void tugEl.getBoundingClientRect();
      tugEl.classList.add(side === "l" ? "yl" : "yr");
      setTimeout(function () { tugEl.classList.remove("yl", "yr"); }, 780);
    }
    host.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-side]") : null;
      if (b) yank(b.getAttribute("data-side"));
    });
    fetch("live/svodka.json", { cache: "no-cache" }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
      var m = d && d.mood; if (!m || typeof m.score !== "number") return;
      var sc = Math.max(0, Math.min(100, Math.round(m.score)));
      document.getElementById("fn-sc").textContent = String(sc);
      document.getElementById("fn-lab").textContent = "Рынок сегодня: " + String(m.label || "").toLowerCase();
      var u = String(d.updated || ""), tm = u.slice(11, 16), dm = u.slice(8, 10) + "." + u.slice(5, 7);
      var now = new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10);
      document.getElementById("fn-upd").textContent = "Медведи тянут к страху, быки — к жадности · " +
        (u.slice(0, 10) === now ? "обновлено в " + tm : "данные от " + dm);
      shift.style.transform = "translateX(" + ((sc - 50) / 50 * 78).toFixed(1) + "px)";
    }).catch(function () {});
  }

  // ══ C. «Угадай продукт по графику» ════════════════════════════════════════
  function quiz() {
    var PU = window.PayoffUI;
    if (!S || !PU || !S.INSTRUMENTS) { host.hidden = true; root.classList.remove("hd-on"); return; }
    var KINDS = {
      call: ["Варрант CALL", "Убыток ограничен премией, рост актива — без потолка."],
      cs: ["Колл-спред", "Как CALL, но дешевле: выше потолка рост уже не платит."],
      put: ["Варрант PUT", "Зарабатывает на падении актива; риск — премия."],
      protection: ["Защита капитала", "Ниже старта возвращается номинал, выше — доля роста актива."],
      autocall: ["Автоколл", "Купоны по датам наблюдения; ниже барьера тело идёт за худшей бумагой."],
      booster: ["Бустер", "Рост умножается на коэффициент до потолка, падение — один к одному."],
      revconv: ["Реверс-конвертибл", "Купон платится в любом случае, но ниже страйка тело идёт за активом."],
      digital: ["Купонный варрант", "Всё или ничего: фиксированная выплата, если актив не ниже страйка."]
    };
    function kindOf(r) { return r.type === "warrant" ? (r.structure === "cs" ? "cs" : r.structure === "put" ? "put" : "call") : r.type; }
    var pool = {};
    S.INSTRUMENTS.forEach(function (r) {
      var k = kindOf(r);
      if (!KINDS[k] || r.quote == null || !S.calc.move(r) || S.basketOf(r).on && k !== "autocall") return;
      (pool[k] = pool[k] || []).push(r);
    });
    var keys = Object.keys(pool);
    if (keys.length < 4) { host.hidden = true; root.classList.remove("hd-on"); return; }
    var C = { line: "#F2F3F7", gold: "#E9C49B", grid: "rgba(255,255,255,0.07)", axis: "rgba(255,255,255,0.17)", lab: "rgba(242,243,247,0.5)", lab2: "rgba(242,243,247,0.8)" };
    var O = { W: 560, H: 190, colors: C, padL: 50, padR: 14, padT: 22, padB: 40, font: 12, xCount: 5, yCount: 4 };
    var streak = 0, prev = "", cur = null, curK = "";
    function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
    host.innerHTML =
      '<div class="fn-top"><div class="fn-n"><b>Угадайте продукт по графику</b>' +
        '<span class="fn-m">Линия — выплата на погашении в зависимости от того, куда ушёл актив</span></div>' +
        '<div class="fn-f"><span id="fn-sc">0</span><i>верно подряд</i></div></div>' +
      '<div class="fn-q hide" id="fn-q"></div>' +
      '<div class="fn-ax"><span>← актив упал</span><span>актив вырос →</span></div>' +
      '<div class="fn-opts" id="fn-opts"></div>' +
      '<div class="fn-res" id="fn-res" aria-live="polite"></div>';
    var qEl = document.getElementById("fn-q"), opts = document.getElementById("fn-opts"), res = document.getElementById("fn-res"), sc = document.getElementById("fn-sc");
    function next() {
      do { curK = pick(keys); } while (curK === prev && keys.length > 1);
      prev = curK; cur = pick(pool[curK]);
      qEl.className = "fn-q hide";
      qEl.innerHTML = PU.zones(S.payoffChart(cur, O), cur, O);
      var o = [curK];
      while (o.length < 3) { var k = pick(Object.keys(KINDS)); if (o.indexOf(k) < 0) o.push(k); }
      o.sort(function () { return Math.random() - 0.5; });
      opts.innerHTML = o.map(function (k) { return '<button type="button" class="fn-opt" data-k="' + k + '">' + KINDS[k][0] + '</button>'; }).join("");
      res.innerHTML = "Какой продукт так платит?";
    }
    opts.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest(".fn-opt") : null;
      if (!b || b.disabled) return;
      var ok = b.getAttribute("data-k") === curK;
      [].forEach.call(opts.children, function (x) { x.disabled = true; if (x.getAttribute("data-k") === curK) x.classList.add("ok"); });
      if (!ok) b.classList.add("no");
      streak = ok ? streak + 1 : 0; sc.textContent = String(streak);
      qEl.className = "fn-q";
      res.innerHTML = '<b>' + (ok ? "Верно: " : "Нет, это ") + KINDS[curK][0].toLowerCase().replace("call", "CALL").replace("put", "PUT") + '.</b> ' + KINDS[curK][1] +
        ' На графике — <a href="instrument.html?id=' + encodeURIComponent(cur.id) + '">' + esc(S.displayName ? S.displayName(cur) : cur.name) + '</a>. ' +
        '<button type="button" class="fn-btn" id="fn-next" style="margin-left:6px;padding:5px 11px">Дальше</button>';
      var nb = document.getElementById("fn-next"); nb.addEventListener("click", next); nb.focus({ preventScroll: true });
    });
    next();
  }

  host.hidden = false;
  root.classList.add("hd-on");
  (mode === "b" ? tug : mode === "c" ? quiz : game)();

  // Переключатель вариантов — только на стенде
  if (LOCAL) {
    var sw = document.createElement("div"); sw.className = "fn-sw";
    sw.innerHTML = "Герой:" + [["a", "А · игра"], ["b", "Б · канат"], ["c", "В · угадай"]].map(function (v) {
      return '<a href="?fun=' + v[0] + '" data-v="' + v[0] + '"' + (v[0] === mode ? ' class="on"' : "") + ">" + v[1] + "</a>"; }).join("");
    sw.addEventListener("click", function (e) { var a = e.target.closest ? e.target.closest("a") : null; if (a) ls("so_fun_stand", a.getAttribute("data-v")); });
    document.body.appendChild(sw);
  }
})();
