// Отрисовка дайджеста (DF): цвета секций, payoff-SVG и пр. Код отделён от данных,
// чтобы data/digest.js можно было обновлять автоматически. Подключать ПОСЛЕ data/digest.js.
window.DF = (function () {
  const A = window.DIGEST_ARCHIVE;
  const MONO = 'font-family="JetBrains Mono, monospace"';
  const FXT = (window.SITE && window.SITE.LEGAL && window.SITE.LEGAL.fx) ||
    "Базовый актив номинирован в иностранной валюте — выплата и пример расчёта приведены без учёта изменения валютного курса.";
  const colorMap = {};
  A.sections.forEach(s => colorMap[s.key] = s.color);
  const colorOf = fam => colorMap[fam] || "rgba(255,255,255,0.60)";
  const sectionOf = fam => A.sections.find(s => s.key === fam) || { label: fam, color: colorOf(fam) };

  // ── геометрия графиков выплаты ───────────────────────────────────────────────
  // Варрант и защита капитала считаются ИЗ ДАННЫХ и повторяют печатный дайджест
  // (_warrant_svg / _protected_svg в make_digest.py) один в один: ось X — уровень
  // базового актива в % от старта, ось Y — выплата в % номинала. Правишь одну —
  // правь вторую, иначе сайт и PDF покажут клиенту разные картинки одного продукта.
  const CW = 300, CH = 130;
  // Цвета — общие для всех графиков сайта (payoff-style.js, эталон — карточка продукта):
  // линия белая, цена входа песочная, доход зелёный, убыток штриховкой. Цвет раздела
  // дайджеста остаётся у подписи раздела, на графике его нет.
  const PFC = window.PF.C, Z = (d, y0) => window.PF.zones(d, y0, { step: 4.6 });
  const GRID = PFC.axis, LAB = PFC.lab, EM = PFC.lab2, GHOST = "rgba(255,255,255,0.32)",
        LINE = PFC.line, ENT = PFC.entry, DOT = PFC.entry;
  const gnum = v => {
    const n = Number(v);
    return isFinite(n) ? String(Math.round(n * 100) / 100).replace(".", ",") : String(v);
  };
  const sTxt = (x, y, s, anchor, fill, size) =>
    '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" text-anchor="' + (anchor || "start") +
    '" fill="' + (fill || LAB) + '" font-size="' + (size || 10.5) + '" ' + MONO + '>' + s + '</text>';
  const sLine = (x1, y1, x2, y2, stroke, w, dash) =>
    '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) +
    '" y2="' + y2.toFixed(1) + '" stroke="' + stroke + '" stroke-width="' + (w || 1) + '"' +
    (dash ? ' stroke-dasharray="' + dash + '"' : "") + '/>';
  const sPath = (d, stroke, w, dash) =>
    '<path d="' + d + '" fill="none" stroke="' + stroke + '" stroke-width="' + w +
    '" stroke-linejoin="round" stroke-linecap="round"' + (dash ? ' stroke-dasharray="' + dash + '"' : "") + '/>';
  const sDia = (x, y, fill) =>
    '<rect x="' + (x - 3.5).toFixed(1) + '" y="' + (y - 3.5).toFixed(1) + '" width="7" height="7" ' +
    'transform="rotate(45 ' + x.toFixed(1) + ' ' + y.toFixed(1) + ')" fill="' + fill + '"/>';

  // Премия рисуется ГОРИЗОНТАЛЬНЫМ уровнем: где линия выплаты его пересекает — безубыток.
  // До 31.08.2026 «премия N%» на сайте подписывала плоскую часть графика, где выплата
  // РАВНА НУЛЮ (читалось так, будто там что-то платят), а страйка и безубытка не было
  // вовсе — печатный выпуск это давно чинил, сайт остался со старой картинкой.
  function warrantSvg(p, cap) {
    const K = Number(p.strikePct) || 100, q = Number(p.premiumPct) || 0;
    const K2 = cap ? K + cap : null, sBe = K + q;
    const s0 = K * 0.8, s1 = K2 ? K2 * 1.18 : Math.max(K * 1.32, sBe * 1.15);
    const pay = s => { const v = Math.max(s - K, 0); return cap ? Math.min(v, cap) : v; };
    const ymax = Math.max(cap || pay(s1), q) * 1.14 + 4;
    const PADL = 8, PADR = 8, PADT = 15, PADB = 24;   // снизу — место под подпись страйка
    const X = s => PADL + (s - s0) / (s1 - s0) * (CW - PADL - PADR);
    const Y = v => CH - PADB - (v / ymax) * (CH - PADT - PADB);

    let d = "M" + X(s0).toFixed(1) + " " + Y(0).toFixed(1) + " L" + X(K).toFixed(1) + " " + Y(0).toFixed(1);
    d += K2 ? " L" + X(K2).toFixed(1) + " " + Y(cap).toFixed(1) + " L" + X(s1).toFixed(1) + " " + Y(cap).toFixed(1)
            : " L" + X(s1).toFixed(1) + " " + Y(pay(s1)).toFixed(1);

    let o = (q ? Z(d, Y(q)) : "") + sLine(PADL, Y(0), CW - PADR, Y(0), GRID, 1);
    if (q) {
      o += sLine(PADL, Y(q), CW - PADR, Y(q), ENT, 1, "3 3") +
           sTxt(PADL + 1, Y(q) - 5, "премия " + gnum(q) + "%", "start", ENT);
    }
    if (K2) o += sLine(PADL, Y(cap), CW - PADR, Y(cap), GRID, 1, "2 4");
    o += sPath(d, LINE, 2.5) + sDia(X(K), Y(0), LINE) + sTxt(X(K), Y(0) + 15, "K " + gnum(K), "middle");
    if (q && X(sBe) < CW - PADR - 6) {
      const end = X(sBe) > CW * 0.7;
      // Слева от безубытка кривая идёт НИЖЕ уровня премии — подпись под уровнем легла бы
      // прямо на неё (премия 86,5% у CALL 100 · NBIS). У правого края уводим её НАД уровень.
      o += '<circle cx="' + X(sBe).toFixed(1) + '" cy="' + Y(q).toFixed(1) + '" r="3.2" fill="' + DOT + '"/>' +
           sTxt(X(sBe) + (end ? -6 : 6), Y(q) + (end ? -5 : 14), "б/у " + gnum(sBe), end ? "end" : "start", ENT);
    }
    return o + sTxt(CW - PADR, PADT - 4, K2 ? "макс. +" + gnum(cap) + "% ном." : "рост без потолка", "end");
  }

  // НАКЛОН ЛИНИИ И ЕСТЬ КОЭФФИЦИЕНТ УЧАСТИЯ: до 31.08.2026 геометрия была фиксированной,
  // и участие 40% и 200% давали пиксель в пиксель одну картинку — цифра жила подписью,
  // а не рисунком. Бледная линия «актив» (рост один к одному) — опора: без неё «круче»
  // не с чем сравнивать, а на ней же читается и защита (слева актив уходит вниз,
  // выплата держит полку). Потолок рисуем ТОЛЬКО при заданном capPct — у обычной защиты
  // участие ничем не ограничено, и полка справа изображала бы call-spread.
  // capPct — потолок РОСТА АКТИВА в п.п. от старта (поле cap на доске), НЕ максимальная
  // выплата: при участии 90% и потолке +50% клиент получает не более +45%.
  function protectedSvg(p) {
    const floor = Number(p.floorPct) || 100, K = Number(p.strikePct) || 100;
    const part = p.partPct != null ? Number(p.partPct) / 100 : 1;
    let capLvl = p.capPct != null ? 100 + Number(p.capPct) : null;
    if (capLvl != null && capLvl <= K) capLvl = null;       // потолок ниже страйка — данные битые
    const pay = s => floor + part * Math.max((capLvl != null ? Math.min(s, capLvl) : s) - K, 0);

    // Окно начинаем ниже САМОГО НИЖНЕГО из уровней: при защите 80% линия актива
    // выходила из нижнего угла вплотную к полке и ложилась на подпись «защита 80%».
    const s0 = Math.min(K, 100, floor) - 25;
    const s1 = capLvl != null ? capLvl + (capLvl - s0) * 0.14 : Math.max(K, 100) + 40;
    const ymin = Math.min(floor, s0), ymax = pay(s1) + (pay(s1) - ymin) * 0.14 + 2;
    const PADL = 8, PADR = 8, PADT = 15, PADB = 22;
    const X = s => PADL + (s - s0) / (s1 - s0) * (CW - PADL - PADR);
    const Y = v => CH - PADB - (v - ymin) / (ymax - ymin) * (CH - PADT - PADB);

    let d = "M" + X(s0).toFixed(1) + " " + Y(floor).toFixed(1) + " L" + X(K).toFixed(1) + " " + Y(floor).toFixed(1);
    d += capLvl != null
      ? " L" + X(capLvl).toFixed(1) + " " + Y(pay(capLvl)).toFixed(1) + " L" + X(s1).toFixed(1) + " " + Y(pay(s1)).toFixed(1)
      : " L" + X(s1).toFixed(1) + " " + Y(pay(s1)).toFixed(1);

    // Подпись защиты — НАД полкой: под ней проходит линия актива, и подпись легла бы на неё.
    let o = Z(d, Y(100)) + sLine(PADL, Y(floor), CW - PADR, Y(floor), GRID, 1, "2 4") +
            sTxt(PADL, Y(floor) - 5, "защита " + gnum(p.floorPct != null ? p.floorPct : 100) + "%");
    const sG = Math.min(s1, ymax);                          // линия актива уходит за верх кадра
    if (sG > s0 + 1) {
      o += sPath("M" + X(s0).toFixed(1) + " " + Y(s0).toFixed(1) + " L" + X(sG).toFixed(1) + " " + Y(sG).toFixed(1),
                 GHOST, 1.2, "4 3");
      // Подпись — у НАЧАЛА линии, в нижнем поле кадра: вдоль наклонной любая подпись
      // ложится на саму линию (за свою ширину линия успевает уйти на её высоту).
      o += sTxt(X(s0) + 2, Math.min(Y(s0) + 12, CH - 5), "актив");
    }
    o += sPath(d, LINE, 2.5);
    if (capLvl != null) o += sDia(X(capLvl), Y(pay(capLvl)), LINE);
    if (Math.abs(K - 100) > 0.01) {                         // страйк выше старта — отметить и назвать
      o += sDia(X(K), Y(floor), LINE) + sTxt(X(K), Y(floor) + 13, "K " + gnum(K), "middle");
    }
    // Максимальную выплату называем ТОЛЬКО когда участие есть в данных: без него оно
    // принято за 100% ради геометрии, и «макс. +50%» было бы выводом из допущения.
    // Потолок роста актива при этом известен точно — его и печатаем.
    const lab = capLvl != null
      ? (p.partPct != null ? "участие " + gnum(p.partPct) + "% · макс. +" + gnum(pay(s1) - floor) + "%"
                           : "потолок +" + gnum(p.capPct) + "% роста")
      : (p.partPct != null ? "участие " + gnum(p.partPct) + "% · без потолка" : "участие в росте");
    return o + sTxt(CW - PADR, PADT - 4, lab, "end");
  }

  // Купонный варрант в ВАРРАНТНОЙ форме (на доске type digital, floorPct ≠ 100):
  // вход по премии, номинал НЕ возвращается. Отдельный тип кадра, а не ветка внутри
  // «digital»: тот рисует облигационную форму (линия идёт ОТ номинала вверх на купон),
  // и одна картинка на два разных продукта обещала бы возврат вложенного.
  // Ступенька намеренная: наклонная на страйке обещала бы участие в росте, которого
  // у пэйоффа нет — выплата не зависит от того, насколько актив перешагнул порог.
  // Безубыток — САМ СТРАЙК: выплата меняется скачком, и премия окупается сразу, как
  // только актив дошёл до K (ниже прибыли нет ни при каком росте).
  function callstepSvg(p) {
    const K = Number(p.strikePct) || 100, q = Number(p.premiumPct) || 0;
    const payHi = Number(p.payoutPct) || 0, floor = Number(p.floorPct) || 0;
    const s0 = K * 0.8, s1 = K * 1.25;
    const ymax = Math.max(payHi, q) * 1.14 + 4;
    const PADL = 8, PADR = 8, PADT = 15, PADB = 24;   // снизу — место под подпись страйка
    const X = s => PADL + (s - s0) / (s1 - s0) * (CW - PADL - PADR);
    const Y = v => CH - PADB - (v / ymax) * (CH - PADT - PADB);

    const d = "M" + X(s0).toFixed(1) + " " + Y(floor).toFixed(1) + " L" + X(K).toFixed(1) + " " + Y(floor).toFixed(1) +
              " L" + X(K).toFixed(1) + " " + Y(payHi).toFixed(1) + " L" + X(s1).toFixed(1) + " " + Y(payHi).toFixed(1);
    let o = (q ? Z(d, Y(q)) : "") + sLine(PADL, Y(0), CW - PADR, Y(0), GRID, 1);
    if (q) {
      o += sLine(PADL, Y(q), CW - PADR, Y(q), ENT, 1, "3 3") +
           sTxt(PADL + 1, Y(q) - 5, "премия " + gnum(q) + "%", "start", ENT);
    }
    o += sPath(d, LINE, 2.5) +
         sDia(X(K), Y(payHi), LINE) +
         sTxt(X(K), Y(0) + 15, "K " + gnum(K), "middle");
    // Точка безубытка лежит на самой вертикали: премия окупается ровно на страйке.
    if (q && q < payHi) {
      o += '<circle cx="' + X(K).toFixed(1) + '" cy="' + Y(q).toFixed(1) + '" r="3.2" fill="' + DOT + '"/>';
    }
    return o + sTxt(CW - PADR, PADT - 4, "выплата " + gnum(payHi) + "% ном.", "end", ENT);
  }

  // Реверс-конвертибл с УСЛОВНЫМ купоном (на доске type rcdigital): тело считается
  // от страйка, как у обычного реверс-конвертибла, но купон исчезает вместе с
  // просадкой — ниже страйка его нет ВОВСЕ. Поэтому здесь ступенька, а не сплошная
  // линия, и безубыток равен САМОМУ СТРАЙКУ, а не лежит ниже него: это и есть
  // разница с revconv, ради которой тип заведён отдельно.
  function rcdigitalSvg(p) {
    const K = Number(p.strikePct) || 100, cpn = Number(p.couponPct) || 0;
    const body = s => Math.min(100, s / K * 100);
    const s0 = Math.max(0, K - 60), s1 = K + 40;
    const ymin = body(s0), ymax = 100 + cpn + (100 + cpn - ymin) * 0.16 + 2;
    const PADL = 8, PADR = 8, PADT = 15, PADB = 22;
    const X = s => PADL + (s - s0) / (s1 - s0) * (CW - PADL - PADR);
    const Y = v => CH - PADB - (v - ymin) / (ymax - ymin) * (CH - PADT - PADB);

    const d = "M" + X(s0).toFixed(1) + " " + Y(body(s0)).toFixed(1) + " L" + X(K).toFixed(1) + " " + Y(100).toFixed(1) +
              " L" + X(K).toFixed(1) + " " + Y(100 + cpn).toFixed(1) + " L" + X(s1).toFixed(1) + " " + Y(100 + cpn).toFixed(1);
    let o = Z(d, Y(100)) + sLine(PADL, Y(100), CW - PADR, Y(100), GRID, 1, "2 4") +
            sTxt(CW - PADR, Y(100) + 14, "номинал 100%", "end");
    o += sPath(d, LINE, 2.5) + sDia(X(K), Y(100 + cpn), LINE);
    // Безубыток называем прямо: у этого типа он совпадает со страйком, и читатель,
    // знакомый с обычным реверс-конвертиблом, ждёт его НИЖЕ — разницу надо назвать.
    o += sLine(X(K), Y(100 + cpn) + 5, X(K), CH - PADB + 6, GHOST, 1, "3 3") +
         sTxt(X(K), CH - 6, "б/у = K " + gnum(K), "middle");
    return o + sTxt(CW - PADR, PADT - 4, "купон " + gnum(cpn) + "% за срок", "end", ENT);
  }

  // Реверс-конвертибл: вход по номиналу, купон БЕЗУСЛОВНЫЙ, а тело на погашении
  // считается от СТРАЙКА (S/K·100), а не от старта. Отсюда главное, ради чего
  // рисуется кадр: купон смягчает падение, и безубыток лежит НИЖЕ страйка — без
  // этой точки картинка читалась бы как «любое снижение сразу в убыток».
  // couponPct здесь — купон за ВЕСЬ СРОК в % номинала (его считает
  // admin-digest-derive.js из couponPa и срока): оси времени в кадре нет, и
  // годовая ставка дала бы и неверную высоту полки, и неверный безубыток.
  // Линию «актив 1:1» тут НЕ рисуем, в отличие от защиты капитала: полка справа
  // и так говорит, что рост держателю не достаётся, а наклонная опора прошла бы
  // ровно через подписи — кадр 300×130 их не разводит.
  function revconvSvg(p) {
    const K = Number(p.strikePct) || 100, cpn = Number(p.couponPct) || 0;
    const pay = s => Math.min(100, s / K * 100) + cpn;
    // Безубыток: S/K·100 + купон = 100. Купон ≥ 100% покрывает любое падение —
    // точки нет, и рисовать её было бы выдумкой.
    const be = cpn >= 100 ? null : K * (100 - cpn) / 100;
    // Окно захватывает безубыток даже при крупном купоне: иначе главная точка
    // кадра уезжала за левый край ровно у тех выпусков, где она интереснее всего.
    const s0 = Math.max(0, Math.min(K - 60, be != null ? be - 15 : K - 60)), s1 = K + 40;
    const ymin = pay(s0), ymax = pay(s1) + (pay(s1) - ymin) * 0.16 + 2;
    const PADL = 8, PADR = 8, PADT = 15, PADB = 22;
    const X = s => PADL + (s - s0) / (s1 - s0) * (CW - PADL - PADR);
    const Y = v => CH - PADB - (v - ymin) / (ymax - ymin) * (CH - PADT - PADB);

    // «номинал 100%» уводим ВПРАВО и ПОД линию: слева над ней стоит безубыток,
    // и две подписи на одной высоте наезжали друг на друга при крупном купоне.
    const d = "M" + X(s0).toFixed(1) + " " + Y(pay(s0)).toFixed(1) + " L" + X(K).toFixed(1) + " " + Y(pay(K)).toFixed(1) +
              " L" + X(s1).toFixed(1) + " " + Y(pay(s1)).toFixed(1);
    let o = Z(d, Y(100)) + sLine(PADL, Y(100), CW - PADR, Y(100), GRID, 1, "2 4") +
            sTxt(CW - PADR, Y(100) + 14, "номинал 100%", "end");
    o += sPath(d, LINE, 2.5) + sDia(X(K), Y(pay(K)), LINE);
    // Страйк называем только когда он отличается от старта — как у защиты капитала:
    // при K = 100 подпись «K 100» не добавляет ничего к «номиналу 100%».
    if (Math.abs(K - 100) > 0.01) {
      o += sLine(X(K), Y(pay(K)) + 5, X(K), CH - PADB + 6, GHOST, 1, "3 3") +
           sTxt(X(K), CH - 6, "K " + gnum(K), "middle");
    }
    if (be != null && be >= s0) {
      o += '<circle cx="' + X(be).toFixed(1) + '" cy="' + Y(100).toFixed(1) + '" r="3.2" fill="' + DOT + '"/>';
      if (X(be) > PADL + 46) o += sTxt(X(be) - 6, Y(100) - 5, "б/у " + gnum(be), "end", ENT);
    }
    return o + sTxt(CW - PADR, PADT - 4, "купон " + gnum(cpn) + "% за срок", "end", ENT);
  }

  // Автоколл: ось X — НАБЛЮДЕНИЯ (не уровень актива, как у остальных графиков),
  // потому что выплата зависит от времени. Подпись оси поэтому обязательна.
  // Геометрия дословно совпадает с _autocall_svg в make_digest.py.
  function autocallSvg(p) {
    const W = 300, H = 130, PAD = 16;
    const x = t => PAD + t * (W - PAD * 2), y = t => PAD + t * (H - PAD * 2);
    const BASE = 0.80, TOP = 0.20, X0 = 0.06, X1 = 0.94;
    const n = Math.max(2, Math.min(16, Number(p.obsTotal) || 8));
    const yb = y(BASE), yt = y(TOP);
    // лестница: на каждом наблюдении накопленный купон подрастает на равный шаг
    let d = "M" + x(X0) + " " + yb;
    for (let i = 1; i <= n; i++) {
      const xi = x(X0 + (X1 - X0) * i / n), yi = yb - (yb - yt) * i / n;
      d += " L" + x(X0 + (X1 - X0) * (i - 1) / n) + " " + yi + " L" + xi + " " + yi;
    }
    let el = Z(d, yb) +
      '<line x1="' + PAD + '" y1="' + yb + '" x2="' + (W - PAD) + '" y2="' + yb +
        '" stroke="rgba(255,255,255,0.17)" stroke-width="1" stroke-dasharray="2 4"/>' +
      '<text x="' + PAD + '" y="' + (yb + 14) + '" fill="rgba(255,255,255,0.46)" font-size="10.5" ' + MONO + '>номинал 100%</text>' +
      '<path d="' + d + '" fill="none" stroke="' + LINE + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' +
      '<text x="' + (W - PAD) + '" y="' + (yt - 8) + '" text-anchor="end" fill="' + ENT + '" font-size="10.5" ' + MONO +
        '>купон ' + gnum(p.couponPa) + '% годовых</text>';
    // Наблюдение, с которого возможен автоотзыв — условие выпуска, не сценарий.
    // Подпись уводим ПОД линию номинала: лестница проходит через эту зону.
    const nc = Number(p.nonCall);
    if (nc > 0 && nc < n) {
      const xc = x(X0 + (X1 - X0) * nc / n);
      el += '<line x1="' + xc + '" y1="' + (yt - 2) + '" x2="' + xc + '" y2="' + (yb + 4) +
              '" stroke="' + ENT + '" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.75"/>' +
            '<text x="' + xc + '" y="' + (yb + 29) + '" text-anchor="middle" fill="rgba(255,255,255,0.46)" font-size="10.5" ' + MONO +
              '>возможен отзыв</text>';
    }
    el += '<text x="' + (W - PAD) + '" y="' + (yb + 14) + '" text-anchor="end" fill="rgba(255,255,255,0.32)" font-size="10.5" ' + MONO + '>наблюдения →</text>';
    return el;
  }

  function payoffSvg(p) {
    // Идея БЕЗ payoff — реальный случай: воркер срезает объект, если тип выплаты
    // не в его белом списке. Без этой строки p.type бросал TypeError, отрисовка
    // выпуска обрывалась на этой идее и страница переставала отзываться на клики.
    // В печатной версии такая защита была (p = p or {}), в экранной — нет.
    p = p || {};
    const W = 300, H = 130, PAD = 16;
    const x = t => PAD + t * (W - PAD * 2), y = t => PAD + t * (H - PAD * 2);
    let el = "";
    if (p.type === "callcap") {
      el = warrantSvg(p, Number(p.capPct) || null);
    } else if (p.type === "call") {
      el = warrantSvg(p, null);
    } else if (p.type === "protected") {
      el = protectedSvg(p);
    } else if (p.type === "autocall") {
      el = autocallSvg(p);
    } else if (p.type === "revconv") {
      el = revconvSvg(p);
    } else if (p.type === "rcdigital") {
      el = rcdigitalSvg(p);
    } else if (p.type === "callstep") {
      el = callstepSvg(p);
    } else if (p.type === "digital") {
      const base = y(0.62), up = y(0.18), bx = x(0.56);
      const dd = 'M' + PAD + ' ' + base + ' L' + bx + ' ' + base + ' L' + bx + ' ' + up + ' L' + (W - PAD) + ' ' + up;
      el = Z(dd, base) + '<line x1="' + PAD + '" y1="' + base + '" x2="' + (W - PAD) + '" y2="' + base + '" stroke="rgba(255,255,255,0.17)" stroke-width="1" stroke-dasharray="2 4"/>' +
        '<text x="' + PAD + '" y="' + (base + 14) + '" fill="rgba(255,255,255,0.46)" font-size="10.5" ' + MONO + '>номинал 100%</text>' +
        '<path d="' + dd + '" fill="none" stroke="' + LINE + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' +
        '<rect x="' + (bx - 3.5) + '" y="' + (up - 3.5) + '" width="7" height="7" transform="rotate(45 ' + bx + ' ' + up + ')" fill="' + LINE + '"/>' +
        '<text x="' + (W - PAD) + '" y="' + (up - 8) + '" text-anchor="end" fill="' + ENT + '" font-size="10.5" ' + MONO + '>' + (p.barrierPct ? "барьер +" + gnum(p.barrierPct) + "% → " : "") + "купон " + gnum(p.couponPct) + '%</text>';
    } else if (p.type === "booster") {
      // Бустер: вниз — один к одному, вверх — усиленное участие внутри диапазона до потолка.
      const zero = y(0.58), cap = y(0.16), x0 = x(0.42), xc = x(0.7);
      const db = 'M' + PAD + ' ' + y(0.95) + ' L' + x0 + ' ' + zero + ' L' + xc + ' ' + cap + ' L' + (W - PAD) + ' ' + cap;
      el = Z(db, zero) + '<line x1="' + PAD + '" y1="' + zero + '" x2="' + (W - PAD) + '" y2="' + zero + '" stroke="rgba(255,255,255,0.17)" stroke-width="1" stroke-dasharray="2 4"/>' +
        '<text x="' + (W - PAD) + '" y="' + (zero + 14) + '" text-anchor="end" fill="rgba(255,255,255,0.46)" font-size="10.5" ' + MONO + '>номинал 100%</text>' +
        '<path d="' + db + '" fill="none" stroke="' + LINE + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' +
        '<rect x="' + (xc - 3.5) + '" y="' + (cap - 3.5) + '" width="7" height="7" transform="rotate(45 ' + xc + ' ' + cap + ')" fill="' + LINE + '"/>' +
        '<text x="' + (W - PAD) + '" y="' + (cap - 8) + '" text-anchor="end" fill="' + ENT + '" font-size="10.5" ' + MONO + '>макс. +' + gnum(p.capPct) + '%</text>' +
        // «номинал 100%» уведён ВПРАВО, коэффициент — правее излома: слева обе подписи
        // лежали прямо на ломаной (участок падения проходил сквозь «номинал 100%»).
        (p.kuPct ? '<text x="' + x(0.66) + '" y="' + y(0.52) + '" fill="' + ENT + '" font-size="10.5" ' + MONO + '>×' + gnum(p.kuPct) + '%</text>' : "") +
        '<text x="' + PAD + '" y="' + (y(0.95) + 13) + '" fill="rgba(255,255,255,0.46)" font-size="10.5" ' + MONO + '>падение 1:1</text>';
    } else if (p.type === "fixed") {
      // Дисконтная облигация: результат известен в день сделки — вход ниже номинала, погашение по 100%.
      const inY = y(0.72), outY = y(0.2), mid = x(0.52);
      el = Z('M' + PAD + ' ' + outY + ' L' + (W - PAD) + ' ' + outY, inY) + '<line x1="' + PAD + '" y1="' + inY + '" x2="' + (W - PAD) + '" y2="' + inY + '" stroke="' + ENT + '" stroke-width="1" stroke-dasharray="3 3"/>' +
        '<text x="' + PAD + '" y="' + (inY + 14) + '" fill="' + ENT + '" font-size="10.5" ' + MONO + '>вход ' + gnum(p.entryPct) + '%</text>' +
        '<line x1="' + PAD + '" y1="' + outY + '" x2="' + (W - PAD) + '" y2="' + outY + '" stroke="' + LINE + '" stroke-width="2.5" stroke-linecap="round"/>' +
        '<text x="' + (W - PAD) + '" y="' + (outY - 8) + '" text-anchor="end" fill="rgba(255,255,255,0.60)" font-size="10.5" ' + MONO + '>погашение 100%</text>' +
        '<line x1="' + mid + '" y1="' + (inY - 4) + '" x2="' + mid + '" y2="' + (outY + 6) + '" stroke="' + PFC.up + '" stroke-width="1.6" stroke-dasharray="3 3"/>' +
        '<path d="M' + (mid - 4.5) + ' ' + (outY + 11) + ' L' + mid + ' ' + (outY + 4) + ' L' + (mid + 4.5) + ' ' + (outY + 11) + '" fill="none" stroke="' + PFC.up + '" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>' +
        '<text x="' + (mid + 10) + '" y="' + ((inY + outY) / 2 + 4) + '" fill="' + PFC.up + '" font-size="11.5" ' + MONO + '>+' + gnum(p.gainPct) + '%</text>';
    } else {
      const line = "M" + x(0) + " " + y(0.8) + " C" + x(0.35) + " " + y(0.72) + " " + x(0.6) + " " + y(0.42) + " " + x(1) + " " + y(0.2);
      el = '<path d="' + line + '" fill="none" stroke="' + LINE + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' +
        '<text x="' + (W - PAD) + '" y="' + (y(0.2) - 8) + '" text-anchor="end" fill="rgba(255,255,255,0.60)" font-size="10.5" ' + MONO + '>стоимость портфеля</text>';
    }
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" style="display:block">' + el + '</svg>';
  }

  // Уровень защиты числом: в payoff он лежит как есть, в параметрах — строкой («80%»).
  // Нужен, чтобы тексты «кому» и «риск» не утверждали 100%, когда защита частичная.
  function floorOf(idea) {
    const pf = idea.payoff || {};
    if (typeof pf.floorPct === "number") return pf.floorPct;
    const m = String((idea.p && idea.p.protection) || "").match(/\d+([.,]\d+)?/);
    return m ? Number(m[0].replace(",", ".")) : null;
  }
  const numTxt = (n) => String(Math.round(n * 100) / 100).replace(".", ",");

  // Кому продавать — авто-шаблон по типу продукта (переопределяется полем idea.audience).
  function audienceOf(idea) {
    if (idea.audience) return idea.audience;
    const a = (idea.p && idea.p.asset) || idea.underlying;
    const prot = idea.p && /100/.test(idea.p.protection || "");
    // Ступенчатые пэйоффы — ДО семейств: у купонного варранта семейство «warrant»,
    // и общий варрантный текст обещал бы участие в росте, которого у него нет.
    if ((idea.payoff || {}).type === "callstep") {
      const pf = idea.payoff;
      return "Подходит, если вы ждёте, что «" + a + "» к дате оценки будет не ниже " +
        numTxt(pf.strikePct) + "%, и вам достаточно фиксированной выплаты " + numTxt(pf.payoutPct) +
        "% номинала: насколько актив уйдёт выше порога, значения не имеет. Риск ограничен премией.";
    }
    if ((idea.payoff || {}).type === "rcdigital") {
      const pf = idea.payoff;
      return "Подходит, если вы готовы держать «" + a + "» и рассчитываете, что к дате оценки бумага " +
        "будет не ниже " + numTxt(pf.strikePct) + "%: тогда возвращается номинал плюс купон " +
        numTxt(pf.couponPct) + "% за срок. Ниже этого уровня купона нет вовсе.";
    }
    if (idea.family === "warrant") return "Подходит, если вы ждёте рост «" + a + "» и хотите усиленную экспозицию при ограниченном риске: оплачивается только премия, без маржин-коллов.";
    if ((idea.payoff || {}).type === "autocall") {
      const pf = idea.payoff;
      const many = pf.basket && pf.basket.length > 1;
      return "Подходит, если вы допускаете умеренное снижение " +
        (many ? "бумаг корзины" : "«" + a + "»") + " и хотите условный купон" +
        (pf.couponBarrier != null ? " при цене выше " + numTxt(pf.couponBarrier) + "%" : "") +
        ". Учитывайте, что выпуск может закрыться досрочно — и деньги придётся размещать заново.";
    }
    // Реверс-конвертибл — отдельно от общего купонного текста: там падение считается
    // от СТАРТА, а здесь от страйка, и купон даёт подушку до безубытка. Общая фраза
    // «готовы к снижению номинала, если актив упадёт» была бы строже правды.
    if ((idea.payoff || {}).type === "revconv") {
      const pf = idea.payoff, K = pf.strikePct != null ? pf.strikePct : 100;
      const be = pf.couponPct != null && pf.couponPct < 100 ? K * (100 - pf.couponPct) / 100 : null;
      return "Подходит, если вы готовы держать «" + a + "» и хотите купон, который выплачивается " +
        "при любом сценарии: номинал возвращается полностью, пока актив не ниже " + numTxt(K) + "%" +
        (be != null ? ", а купон компенсирует падение вплоть до " + numTxt(be) + "% — ниже начинается убыток" : "") + ".";
    }
    if (idea.family === "coupon") return prot
      ? "Подходит, если вы хотите заранее известный купон по «" + a + "» с полной защитой капитала."
      : "Подходит, если вы хотите заранее известный купон по «" + a + "» и готовы к снижению номинала, если актив упадёт.";
    if (idea.family === "protection") {
      const f = floorOf(idea);
      return f != null && f < 100
        ? "Осторожным клиентам: возврат не менее " + numTxt(f) + "% номинала плюс участие в росте «" + a + "»."
        : "Осторожным клиентам: полная защита капитала плюс участие в росте «" + a + "».";
    }
    return "Подходит, если вы хотите диверсифицированную облигационную стратегию с прогнозируемым горизонтом.";
  }
  // Риск — авто-шаблон по типу продукта (переопределяется полем idea.risk).
  function riskOf(idea) {
    if (idea.risk) return idea.risk;
    const prot = idea.p && /100/.test(idea.p.protection || "");
    if ((idea.payoff || {}).type === "callstep") {
      const K = numTxt(idea.payoff.strikePct);
      return "Риск ограничен премией, но он «всё или ничего»: если на дату оценки актив хоть немного ниже " +
        K + "%, выплаты нет вовсе и премия теряется полностью. Промежуточные значения роли не играют — " +
        "важно только, перешагнул актив " + K + "% или нет.";
    }
    if ((idea.payoff || {}).type === "rcdigital") {
      const K = numTxt(idea.payoff.strikePct);
      return "Ниже " + K + "% купон не выплачивается вовсе, а номинал уменьшается пропорционально падению " +
        "от этого уровня: безубыток равен самому страйку, подушки из купона здесь нет. " +
        "Роста выше " + K + "% держатель не получает. Дополнительно — кредитный риск эмитента облигации.";
    }
    if (idea.family === "warrant") return "Риск ограничен премией: если базовый актив не вырос к погашению, премия теряется полностью, вложенные средства не возвращаются.";
    if ((idea.payoff || {}).type === "autocall") {
      const pf = idea.payoff;
      const wo = pf.basket && pf.basket.length > 1 ? "худшая бумага корзины" : "базовый актив";
      return "Риск считается по ХУДШЕЙ бумаге: одной просевшей достаточно, чтобы купон не начислился" +
        (pf.couponBarrier != null ? " (ниже " + numTxt(pf.couponBarrier) + "%)" : "") + "." +
        (pf.floorPct != null
          ? " Если на погашении " + wo + " ниже " + numTxt(pf.floorPct) +
            "%, выплата уменьшается пропорционально её падению — возможен убыток." : "") +
        " Досрочное погашение сокращает срок сделки, и купоны дальше не начисляются." +
        " Дополнительно — кредитный риск эмитента облигации.";
    }
    if ((idea.payoff || {}).type === "revconv") {
      const K = numTxt(idea.payoff.strikePct != null ? idea.payoff.strikePct : 100);
      return "Защиты капитала нет: если на погашении базовый актив ниже " + K +
        "%, номинал уменьшается пропорционально падению от этого уровня, и купон покрывает убыток лишь частично. " +
        "Роста выше " + K + "% держатель не получает. Дополнительно — кредитный риск эмитента облигации.";
    }
    if (idea.family === "coupon") return prot
      ? "Капитал защищён на 100%: на погашении возвращается номинал, как бы ни двигался актив. Основной риск — кредитное качество эмитента облигации."
      : "Если базовый актив снизится, выплата номинала уменьшается пропорционально падению. Дополнительно — кредитный риск эмитента облигации.";
    if (idea.family === "protection") {
      const f = floorOf(idea);
      return f != null && f < 100
        ? "Защита капитала " + numTxt(f) + "%: максимальный убыток — " + numTxt(100 - f) +
          "% от вложенной суммы, он реализуется, если базовый актив не вырастет. Дополнительно — кредитный риск эмитента облигации."
        : "Защита капитала 100%: при падении возвращается номинал. Основной риск — кредитное качество эмитента облигации.";
    }
    return "Стоимость портфеля колеблется вместе с рынком облигаций — итоговый доход не гарантирован.";
  }
  // Единый набор параметров: сейлзы заполняют одинаковые поля через idea.p.
  function paramRows(idea) {
    if (!idea.p) return idea.params || [];
    const p = idea.p;
    return [
      ["Базовый актив", p.asset || idea.underlying],
      ["Тип продукта", idea.kind || sectionOf(idea.family).label],
      ["Цена входа", p.price || "—"],
      ["Номинал", p.nominal || "1 000 ₽"],
      ["Срок", idea.tenor || "—"],
      ["Потенциал дохода", p.upside || "—"],
      ["Защита капитала", p.protection || "нет"]
    ];
  }

  function detailBody(idea) {
    const c = colorOf(idea.family);
    return '<div class="df-detail" style="--fc:' + c + '">' +
      '<div class="df-hypo"><span class="k">Гипотеза</span>' + idea.hypothesis + '</div>' +
      // График выплаты — главный объект идеи, как на карточке продукта (14.12.2026):
      // раньше он стоял в углу шириной 290 px под колонкой текста
      '<div class="df-top">' +
        '<div class="df-chart">' + payoffSvg(idea.payoff, c) + '<div class="cap">' + idea.payout + '</div></div>' +
        '<div class="df-side">' +
          '<div class="df-params">' + paramRows(idea).map(r => '<div class="df-param"><span class="k">' + r[0] + '</span><span class="v">' + r[1] + '</span></div>').join("") + '</div>' +
          (idea.fx ? '<div class="df-fx">' + FXT + '</div>' : "") +
        '</div>' +
      '</div>' +
      '<div class="df-main">' +
        '<div class="df-sell"><div class="k">Кому подходит</div><p>' + audienceOf(idea) + '</p></div>' +
        '<div class="df-block"><div class="k">Логика идеи</div>' +
          (idea.situation ? '<p>' + idea.situation + '</p>' : "") +
          // Факторы — поле НЕОБЯЗАТЕЛЬНОЕ: админка не кладёт его, если сейлз оставил
          // текстарею пустой. Без охраны idea.factors.map ронял отрисовку выпуска на
          // этой идее, и страница переставала отзываться на клики. В печатной версии
          // защита была (`idea.get("factors") or []`), в экранной — нет.
          ((idea.factors || []).length ? '<ul>' + idea.factors.map(f => '<li>' + f + '</li>').join("") + '</ul>' : "") +
          (idea.conclusion ? '<p class="concl">' + idea.conclusion + '</p>' : "") +
        '</div>' +
        '<div class="df-earn"><div class="k">Как заработать</div><p>' + idea.how + '</p></div>' +
        '<div class="df-risk"><div class="k">Риск</div><p>' + riskOf(idea) + '</p></div>' +
      '</div></div>';
  }

  const CSS = '.df-detail{}' +
    '.df-hypo{margin:0 0 22px;padding:16px 20px;background:rgba(255,255,255,0.05);border-radius:2px;font-size:16.5px;line-height:1.55;color:var(--ink);text-wrap:pretty}' +
    '.df-hypo .k{display:block;font-family:Onest, system-ui, sans-serif;font-size:11px;letter-spacing:normal;text-transform:none;color:rgba(255,255,255,0.60);margin-bottom:7px}' +
    '.df-top{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:24px;align-items:start;margin:0 0 28px}' +
    '.df-main{max-width:720px}' +
    '.df-block{margin-bottom:20px}' +
    '.df-block .k{font-family:Onest, system-ui, sans-serif;font-size:11px;letter-spacing:normal;text-transform:none;color:rgba(255,255,255,0.60);margin-bottom:9px}' +
    '.df-block p{margin:0;font-size:14.5px;line-height:1.65;color:var(--hushed);text-wrap:pretty}' +
    '.df-block ul{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:7px}' +
    '.df-block li{font-size:14px;line-height:1.55;color:var(--hushed)}' +
    '.df-block li::marker{color:var(--fc)}' +
    '.df-side{display:flex;flex-direction:column;gap:10px}' +
    '.df-chart{background:rgba(255,255,255,0.04);border-radius:2px;padding:16px 18px 12px}' +
    '.df-chart .cap{font-size:12.5px;color:var(--hushed);margin-top:10px;line-height:1.5}' +
    '.df-param{background:rgba(255,255,255,0.04);border-radius:2px;padding:11px 15px;display:flex;justify-content:space-between;align-items:center;gap:12px}' +
    '.df-param .k{font-size:13px;color:var(--hushed)}' +
    '.df-param .v{font-family:var(--f-mono);font-size:13.5px;text-align:right}' +
    '.df-fx{padding:9px 12px;border:1px solid rgba(242,243,247,0.14);background:rgba(255,255,255,0.03);border-radius:2px;font-size:11.5px;line-height:1.45;color:rgba(242,243,247,0.78)}' +
    '.df-sell{margin:0 0 22px;padding:0}' +
    '.df-sell .k{display:block;font-family:Onest, system-ui, sans-serif;font-size:11px;letter-spacing:normal;text-transform:none;color:rgba(255,255,255,0.60);margin-bottom:7px}' +
    '.df-sell p{margin:0;font-size:15.5px;line-height:1.55;color:var(--ink);text-wrap:pretty}' +
    '.df-earn{margin:0 0 14px;padding:14px 18px;background:rgba(85,192,138,0.10);border-radius:2px}' +
    '.df-earn .k{display:block;font-family:Onest, system-ui, sans-serif;font-size:11px;letter-spacing:normal;text-transform:none;color:var(--up);margin-bottom:6px}' +
    '.df-earn p{margin:0;font-size:14.5px;line-height:1.55;color:var(--ink);text-wrap:pretty}' +
    '.df-risk{margin-top:0;padding:14px 18px;background:rgba(224,112,90,0.12);border-radius:2px}' +
    '.df-risk .k{display:block;font-family:Onest, system-ui, sans-serif;font-size:11px;letter-spacing:normal;text-transform:none;color:#E0705A;margin-bottom:6px}' +
    '.df-risk p{margin:0;font-size:13.5px;line-height:1.5;color:rgba(242,243,247,0.82);text-wrap:pretty}' +
    '.df-params{display:flex;flex-direction:column;gap:8px}' +
    '.df-block p.concl{margin-top:12px;color:var(--ink)}' +
    '@media (max-width:820px){.df-top{grid-template-columns:1fr;gap:12px}}';
  const st = document.createElement("style");
  st.textContent = CSS;
  document.head.appendChild(st);

  return { colorOf, sectionOf, payoffSvg, detailBody, audienceOf, riskOf, paramRows };
})();
