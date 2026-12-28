// payoff-style.js — ОДИН вид графика выплаты на весь сайт (window.PF).
//
// Язык графика, эталон — карточка продукта:
//   белая линия — что выплатит бумага;
//   песочный пунктир — цена входа (премия), песочная точка — безубыток;
//   зелёная заливка — доход, красная штриховка — убыток: всё между линией и ценой входа;
//   белый ромб — страйк и потолок. Оранжевого и цвета семейства на графике нет:
//   оранжевый на странице — это кнопка, а семейство подписано словом рядом.
// Геометрию считает каждая страница сама (у неё свой кадр), отсюда берёт цвета и зоны.
// Подключать ДО payoff-ui.js, library.js и data/digest-lib.js.
(function () {
  "use strict";
  var C = {
    line: "#F2F3F7", entry: "#E9C49B", up: "#55C08A", dn: "#E0705A",
    lab: "rgba(242,243,247,0.62)", lab2: "rgba(242,243,247,0.84)", dim: "rgba(242,243,247,0.42)",
    grid: "rgba(255,255,255,0.07)", axis: "rgba(255,255,255,0.17)", bg: "#22243B", w: 2.6
  };
  // Белый лист (one-pager): те же роли, цвета под бумагу
  var P = {
    dark: { up: C.up, dn: C.dn, g0: 0.32, g1: 0.05, h0: 0.08, h1: 0.6 },
    light: { up: "#2E9E68", dn: "#C4472F", g0: 0.3, g1: 0.07, h0: 0.05, h1: 0.42 }
  };
  var n = 0;

  // Зоны дохода и убытка между линией выплаты d («M x y L x y …», слева направо) и ценой
  // входа на высоте y0. o.top — откуда начинать градиент (по умолчанию верх линии),
  // o.step — шаг штриховки в единицах кадра (маленький кадр растягивается, и 7 выходят крупными),
  // o.pal — "light" для белого листа, o.id — постоянный id для графика, который перерисовывается.
  function zones(d, y0, o) {
    o = o || {};
    var num = String(d).match(/-?\d+(?:\.\d+)?/g);
    if (!num || num.length < 4 || !isFinite(y0)) return "";
    var pts = [], top = Infinity, bot = -Infinity, i;
    for (i = 0; i + 1 < num.length; i += 2) {
      var y = +num[i + 1];
      pts.push([+num[i], y]);
      if (y < top) top = y;
      if (y > bot) bot = y;
    }
    var p = P[o.pal || "dark"], id = o.id || "pf" + (++n), f = function (v) { return (+v).toFixed(1); };
    var s = o.step || 7, a = pts[0][0], b = pts[pts.length - 1][0], x = Math.min(a, b) - 1, w = Math.abs(b - a) + 2;
    var area = "M" + f(a) + " " + f(y0) + pts.map(function (q) { return " L" + f(q[0]) + " " + f(q[1]); }).join("") + " L" + f(b) + " " + f(y0) + " Z";
    var t = o.top != null ? o.top : top, up = top < y0 - 0.5, dn = bot > y0 + 0.5;
    if (!up && !dn) return "";
    return "<defs>" +
      (up ? '<linearGradient id="' + id + 'g" gradientUnits="userSpaceOnUse" x1="0" y1="' + f(t) + '" x2="0" y2="' + f(y0) + '">' +
        '<stop offset="0" stop-color="' + p.up + '" stop-opacity="' + p.g0 + '"/><stop offset="1" stop-color="' + p.up + '" stop-opacity="' + p.g1 + '"/></linearGradient>' +
        '<clipPath id="' + id + 'u"><rect x="' + f(x) + '" y="' + f(top - 2) + '" width="' + f(w) + '" height="' + f(y0 - top + 2) + '"/></clipPath>' : "") +
      (dn ? '<pattern id="' + id + 'h" width="' + s + '" height="' + s + '" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
        '<rect width="' + s + '" height="' + s + '" fill="' + p.dn + '" fill-opacity="' + p.h0 + '"/><line x1="0" y1="0" x2="0" y2="' + s + '" stroke="' + p.dn + '" stroke-opacity="' + p.h1 + '" stroke-width="' + (s * 0.186).toFixed(2) + '"/></pattern>' +
        '<clipPath id="' + id + 'd"><rect x="' + f(x) + '" y="' + f(y0) + '" width="' + f(w) + '" height="' + f(bot - y0 + 2) + '"/></clipPath>' : "") +
      '</defs><g class="pf-zone">' +
      (up ? '<path d="' + area + '" fill="url(#' + id + 'g)" clip-path="url(#' + id + 'u)"/>' : "") +
      (dn ? '<path d="' + area + '" fill="url(#' + id + 'h)" clip-path="url(#' + id + 'd)"/>' : "") + "</g>";
  }
  window.PF = { C: C, zones: zones };
})();
