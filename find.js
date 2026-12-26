// Поиск по витрине — один на шапку (search.js), «Продукты» на телефоне (tabs.js) и доску (board.html).
//
// Зачем. Шапка искала фразу целиком: «сбер 2 года» и «защита сбер» не находили ничего при живых
// продуктах, а на опечатку, чужую раскладку или бумагу, которой у нас нет, отвечала «Ничего не
// нашлось». Теперь запрос разбирается на слова и срок, и если точного совпадения нет — по очереди:
//   раскладка («c,th») → опечатка («яндкес») → без одного из условий → похожие активы («Apple» →
//   корзины бигтеха) → вопрос ассистенту. Поле note говорит человеку, что именно показано вместо
//   точного ответа: молча подменять запрос нельзя.
//
// Новый актив на доске или синоним — строка в ACT. Новая страница — строка в PAGES.
// Данные берёт из window.SITE_DATA / PLACEMENTS_DATA / OFFERINGS: чего нет, по тому не ищет.
(function () {
  "use strict";

  function norm(s) {
    return String(s == null ? "" : s).toLowerCase().replace(/ё/g, "е").replace(/&amp;/g, "&").replace(/s\s*&\s*p/g, "sp").replace(/[\u00a0\u2009]/g, " ");
  }
  function words(s) { return norm(s).split(/[^a-zа-я0-9]+/).filter(Boolean); }

  // ── Активы: [как назвать во фразе, класс, синонимы, по чему узнать в данных, близкие (для тех, кого нет)]
  var RU = "Акции РФ", US = "Акции США";
  var ACT = [
    ["Сбербанк", RU, "сбер сбербанк сбербанка sber sberbank sberp", "SBER|Сбербанк"],
    ["Газпром", RU, "газпром газпрома газик gazp gazprom", "GAZP|Газпром(?! ?нефть)"],
    ["Газпром нефть", RU, "газпромнефть сибнефть sibn", "Газпром нефть"],
    ["Лукойл", RU, "лукойл лукоил лук lkoh lukoil", "LKOH|Лукойл"],
    ["Полюс", RU, "полюс plzl polyus", "PLZL|Полюс"],
    ["Яндекс", RU, "яндекс yandex ydex yndx", "YDEX|Яндекс"],
    ["Т-Банк", RU, "тбанк тинькофф тинькоф тиньков тинек тинь tcs tcsg tbank", "Т-Банк|Т-Технологии"],
    ["ДОМ.РФ", RU, "домрф домрф domrf", "DOMRF|ДОМ\\.РФ"],
    ["Новатэк", RU, "новатэк новатек nvtk novatek", "NVTK|Новатэк"],
    ["Озон", RU, "озон ozon", "OZON|Озон"],
    ["Мечел", RU, "мечел mtlr mechel", "MTLR|Мечел"],
    ["ВК", RU, "вк vkco vk вконтакте", "VKCO|ВК(?![а-я])"],
    ["Магнит", RU, "магнит mgnt magnit", "Магнит"],
    ["Ростелеком", RU, "ростелеком rtkm rostelecom", "Ростелеком"],
    ["Северсталь", RU, "северсталь chmf severstal", "Северсталь"],
    ["ВЭБ.РФ", RU, "вэб вэбрф веб вебрф veb внешэкономбанк", "ВЭБ"],
    ["Хэдхантер", RU, "хэдхантер хедхантер headhunter hh head", "Хэдхантер", "Яндекс|Т-Банк"],
    ["Мосбиржу", RU, "мосбиржа moex ммвб", "^МосБиржа", "Сбербанк|Т-Банк"],
    ["Татнефть", RU, "татнефть tatn tatneft", "Татнефть", "Лукойл|Газпром"],
    ["X5", RU, "икс5 x5 пятерочка перекресток", "ИКС 5|X5", "Магнит|Сбербанк"],
    ["ВТБ", RU, "втб vtb vtbr", "ВТБ|VTBR", "Сбербанк|Т-Банк"],
    ["Роснефть", RU, "роснефть rosn rosneft", "Роснефть", "Лукойл|Газпром"],
    ["Норникель", RU, "норникель норильский никель gmkn nornickel", "Норникель", "Полюс|Северсталь"],
    ["Сургутнефтегаз", RU, "сургутнефтегаз сургут sngs sngsp", "Сургут", "Лукойл|Газпром"],
    ["НЛМК", RU, "нлмк nlmk", "НЛМК", "Северсталь|Полюс"],
    ["ММК", RU, "ммк magn", "ММК", "Северсталь|Полюс"],
    ["МТС", RU, "мтс mtss mts", "МТС", "Ростелеком|Яндекс"],
    ["Алросу", RU, "алроса alrs", "Алроса", "Полюс|Золото"],
    ["Аэрофлот", RU, "аэрофлот aflt", "Аэрофлот", "Сбербанк|Яндекс"],
    ["Совкомбанк", RU, "совкомбанк svcb", "Совкомбанк", "Сбербанк|Т-Банк"],
    ["ПИК", RU, "пик pikk", "ПИК(?![а-я])", "ДОМ.РФ|Сбербанк"],
    ["ФосАгро", RU, "фосагро phor", "ФосАгро", "Полюс|Новатэк"],
    ["Русал", RU, "русал rual", "Русал", "Северсталь|Полюс"],
    ["Интер РАО", RU, "интеррао irao", "Интер РАО", "Газпром|Новатэк"],

    ["Nvidia", US, "нвидиа нвидия энвидиа энвидия nvidia nvda", "NVDA|NVIDIA"],
    ["Micron", US, "микрон micron mu", "\\(MU\\)|Micron"],
    ["Dell", US, "делл дэлл dell", "DELL|Dell"],
    ["Oracle", US, "оракл oracle orcl", "ORCL|Oracle"],
    ["Qualcomm", US, "квалком qualcomm qcom", "QCOM|Qualcomm"],
    ["Super Micro", US, "супермикро super micro smci supermicro", "SMCI|Super Micro"],
    ["Nebius", US, "небиус nebius nbis", "NBIS|Nebius"],
    ["Anthropic", US, "антропик anthropic claude", "Anthropic"],
    ["AMD", US, "амд amd", "AMD"],
    ["Intel", US, "интел intel intc", "INTC|Intel"],
    ["Tesla", US, "тесла tesla tsla маск", "TSLA|Tesla"],
    ["Amazon", US, "амазон amazon amzn", "AMZN|Amazon"],
    ["Alphabet", US, "гугл гугол google googl goog alphabet алфавит", "GOOGL|Alphabet"],
    ["Meta", US, "мета meta facebook фейсбук фейс инстаграм", "Meta"],
    ["Microsoft", US, "майкрософт микрософт microsoft msft", "Microsoft"],
    ["CoreWeave", US, "coreweave crwv корвив", "CoreWeave"],
    ["IREN", US, "iren", "IREN"],
    ["Applied Digital", US, "apld", "Applied Digital"],
    ["Moonshot", US, "moonshot мооншот kimi", "Moonshot"],
    ["Crusoe", US, "crusoe крузо", "Crusoe"],
    ["Apple", US, "эпл эппл эпл айфон apple aapl", "AAPL|Apple", "Microsoft|Tesla|NVIDIA"],
    ["Netflix", US, "нетфликс netflix nflx", "Netflix", "Microsoft|Tesla"],
    ["Broadcom", US, "бродком broadcom avgo", "Broadcom", "NVIDIA|Qualcomm|AMD"],
    ["TSMC", US, "тсмс tsmc tsm", "TSMC", "NVIDIA|Micron|Qualcomm"],
    ["Palantir", US, "палантир palantir pltr", "Palantir", "Oracle|NVIDIA"],
    ["Coinbase", US, "коинбейс coinbase coin", "Coinbase", "Bitcoin"],
    ["Alibaba", US, "алибаба alibaba baba", "Alibaba", "Hang Seng|CSI 300"],
    ["OpenAI", US, "openai опенаи chatgpt чатгпт", "OpenAI", "Anthropic|Moonshot|NVIDIA"],
    ["SpaceX", US, "spacex спейсикс спейс спэйсикс", "SpaceX", "Anthropic|Crusoe"],

    ["S&P 500", "Индекс", "sp500 snp snp500 spx spy сипи сп500 сэндпи эсэндпи", "SPY|S&P|SP 500"],
    ["CSI 300", "Индекс", "csi300 китай китайский китайские", "CSI 300"],
    ["Hang Seng", "Индекс", "hsi хансенг хангсенг гонконг китай китайский", "Hang Seng"],
    ["индекс Nasdaq", "Индекс", "nasdaq насдак ndx qqq насдаг", "Nasdaq", "S&P 500|Amazon / Alphabet|NVIDIA"],
    ["индекс МосБиржи", "Индекс", "imoex имоекс имоэкс", "IMOEX|Широкий Рынок", "Сбербанк|Лукойл|Полюс / Сбербанк"],
    ["индекс РТС", "Индекс", "ртс rts", "РТС", "Сбербанк|Лукойл"],

    ["золото", "Товары", "золото золота золоте gold gld xau драгметалл драгметаллы", "GLD|Gold|Золото"],
    ["уран", "Товары", "уран ura uranium", "Uranium", "Золото"],
    ["газ", "Товары", "газ natgas ng", "Natural Gas", "Газпром|Новатэк"],
    ["нефть", "Товары", "нефть нефти нефтью brent брент брэнт wti oil", "Brent", "Лукойл|Газпром нефть|Золото"],
    ["серебро", "Товары", "серебро серебра silver slv xag", "Silver", "Золото|Полюс"],
    ["медь", "Товары", "медь меди copper", "Copper", "Золото|Полюс"],
    ["платину", "Товары", "платина платину палладий platinum", "Platinum", "Золото|Полюс"],

    ["биткоин", "Крипто", "биткоин биткойн битка биток bitcoin btc ibit крипта криптовалюта крипто", "IBIT|Bitcoin"],
    ["эфир", "Крипто", "эфир эфириум ethereum eth etha", "Ethereum", "Bitcoin"],
    ["Solana", "Крипто", "солана solana sol", "Solana", "Bitcoin"],

    ["доллар", "Валюта", "доллар доллара доллары бакс баксы usd usdrub", "USDRUB|USD/RUB"],
    ["юань", "Валюта", "юань юаня юани cny cnyrub", "CNYRUB|CNY/RUB"],
    ["евро", "Валюта", "евро eur eurrub", "EUR", "USDRUB|CNYRUB"],
    ["ОФЗ", "Облигации", "офз ofz гособлигации госбумаги", "ОФЗ"],

    // Темы: «ИИ», «чипы», «банки» — не бумага, а набор бумаг
    ["ИИ", US, "ии ai нейросети нейросеть искусственный интеллект", "NVDA|NVIDIA|Nebius|Anthropic|CoreWeave|Moonshot|Crusoe"],
    ["чипы", US, "чипы чип полупроводники полупроводник semiconductor", "NVDA|NVIDIA|AMD|\\(MU\\)|Qualcomm|Super Micro"],
    ["бигтех", US, "бигтех bigtech big tech технологии технологические", "Amazon|Microsoft|GOOGL"],
    ["банки", RU, "банки банков банковский", "SBER|Сбербанк|Т-Банк"],
    ["нефтяников", RU, "нефтянка нефтяники нефтяные нефтегаз", "Лукойл|Газпром нефть|Новатэк"],
    ["космос", US, "космос космические космических space спутники", "Space", "Anthropic|Crusoe|Nebius"]
  ].map(function (a) {
    return { n: a[0], cls: a[1], w: a[2].split(" "), re: new RegExp(a[3], a[3].length < 4 ? "" : "i"), near: a[4] ? new RegExp(a[4].replace(/[.]/g, "\\."), "i") : null };
  });

  // Слова, которыми люди называют форму продукта
  var TYPE = {
    warrant: "варрант варранты опцион опционы плечо", booster: "бустер бустеры ускоренный усиленный",
    protection: "защита капитала защитная защитный гарантия сохранить возврат номинал падения риска", discount: "дисконт дисконтная дисконтные облигация бескупонная cln",
    autocall: "автоколл автокол автоколлы autocall купон купонный купоны", revconv: "реверс конвертибл обратный rc купон купонный купоны",
    rcdigital: "реверс конвертибл условный купон купонный rc dc диджитал", digital: "купонный варрант купон диджитал digital бинарный фиксированная выплата"
  };
  function shape(r) {
    if (r.type !== "warrant") return "";
    return r.structure === "cs" ? " колл спред call cs spread рост потолок" : r.structure === "put" ? " пут put падение шорт хедж" : " колл call рост";
  }
  var CCY = { USD: " usd доллар доллары долларах валюта валюте", CNY: " cny юань юанях", RUB: " rub рубль рубли рублях" };

  // ── Страницы: их ищут теми же словами («ставки», «контакты», «что такое автоколл»)
  var PAGES = [
    ["Лучшие ставки до года", "screener.html", "ставки ставка вклад вклады депозит депозиты накопительный накопительные ликвидность rusfar ruonia ключевая проценты фонды"],
    ["Сводка рынка", "svodka.html", "сводка рынок новости настроение индекс дивиденды дивиденд"],
    ["Утро на рынках", "research.html", "утро обзор утренний новости рынок"],
    ["Дайджест: идеи недели", "digest.html", "дайджест идея идеи недели"],
    ["Разборы", "ideas.html", "разбор разборы вебинар аналитика исследование"],
    ["События и записи встреч", "events.html", "событие события вебинар вебинары встреча эфир запись записи"],
    ["Карта риска: сколько можно потерять", "risk.html", "риск риски потеря потери потерять потеряю убыток карта падение упадет безопасно"],
    ["Прогноз: все продукты под ваш сценарий", "forecast.html", "прогноз сценарий сравнить сравнение калькулятор рассчитать расчет"],
    ["Календарь погашений", "calendar.html", "календарь погашение погашения погашается выплаты даты фиксинг"],
    ["На размещении", "offerings.html", "размещение размещении размещения первичка новые заявки preipo ipo стартап стартапы"],
    ["Размещённые выпуски", "placements.html", "выпуск выпуски размещенные bid бид кув кид документы котировка котировки isin"],
    ["Как пользоваться сайтом", "guide.html", "помощь инструкция начать пользоваться работает"],
    ["Как купить или продать", "trade.html", "купить покупка покупать куплю продать продажа сделка брокер брокера заявка поручение трейдер отс цк стакан"],
    ["Сотрудничество", "partners.html", "сотрудничество партнер партнеры партнерство агент агенты агентам комиссия вознаграждение фининститут банкам брокерам"],
    ["Кабинет партнёра", "me.html", "кабинет вход войти ключ логин личный"],
    ["О компании и контакты", "company.html", "компания компании контакты контакт телефон почта email адрес реквизиты огрн инн офис румберг rumberg лицензия эмитент"],
    ["Карта структурных продуктов", "map.html", "карта классификация типы виды eusipa"],
    ["Рынок структурных облигаций в цифрах", "lib-market.html", "объем статистика эмитенты рейтинг"],
    ["Библиотека: как устроены продукты", "about.html", "библиотека обучение словарь термины глоссарий"],
    ["Как устроен варрант", "lib-warrants.html", "варрант варранты опцион опционы премия", 1],
    ["Как устроен CALL", "lib-call.html", "колл call", 1], ["Как устроен PUT", "lib-put.html", "пут put", 1],
    ["Как устроен колл-спред", "lib-callspread.html", "спред cs", 1],
    ["Как устроена защита капитала", "lib-protection.html", "защита капитала участие", 1],
    ["Как устроен автоколл", "lib-autocall.html", "автоколл автокол autocall барьер", 1],
    ["Как устроен реверс-конвертибл", "lib-revconv.html", "реверс конвертибл", 1],
    ["Реверс-конвертибл с условным купоном", "lib-rcdigital.html", "условный", 1],
    ["Как устроен купонный варрант", "lib-digital.html", "диджитал digital", 1],
    ["Как устроен бустер", "lib-booster.html", "бустер бустеры", 1],
    ["Как устроена дисконтная облигация", "lib-discount.html", "дисконт дисконтная бескупонная cln", 1],
    ["Что такое структурная облигация", "lib-bond.html", "облигация облигации купон номинал нкд оферта", 1],
    ["ЦФА и структурные облигации", "lib-cfa.html", "цфа", 1], ["Чем это отличается от фьючерса", "lib-futures.html", "фьючерс фьючерсы го", 1],
    ["Pre-IPO через облигацию", "lib-preipo.html", "preipo ipo", 1]
  ].map(function (p) { return { t: p[0], href: p[1], w: p[2].split(" "), lib: !!p[3] }; });

  // ── Совпадение слова запроса со словом данных
  function stem(w) { return /^[а-я]{5,}$/.test(w) ? w.slice(0, Math.max(4, w.length - 2)) : ""; }
  // sub — искать и внутри слова: только в названиях, иначе «валюта» находила бы «криптовалюту»
  function lv(arr, w, st, sub) {
    var b = 0;
    for (var i = 0; i < arr.length && b < 3; i++) {
      var x = arr[i], v = 0;
      if (x === w) v = 3;
      else if (w.length > 1 && x.indexOf(w) === 0) v = 2;
      else if (st && x.indexOf(st) === 0) v = 1.5;
      else if (sub && w.length > 3 && x.indexOf(w) > 0) v = 1;
      if (v > b) b = v;
    }
    return b;
  }
  function aliases(raw) {
    var o = "";
    ACT.forEach(function (a) { if (a.re.test(raw)) o += " " + a.w.join(" "); });
    return o;
  }
  var HAY = {};
  function hayProduct(r) {
    var k = "p:" + r.id;
    if (HAY[k]) return HAY[k];
    var raw = [r.name, r.underlying].join(" "), ac = ACT.filter(function (a) { return a.re.test(raw); }), bk = Array.isArray(r.basket) && r.basket.length > 1, avg = r.basketMode === "avg" || /средн/i.test(r.name || "");
    return (HAY[k] = { bk: bk, ac: ac, nm: words(r.name), un: words(r.underlying + aliases(raw) + " " + (r.basket || []).join(" ")),
      cl: words(r.cls), rest: words([r.cls === "Товары" ? "сырье" : "", TYPE[r.type] || "", shape(r), CCY[r.currency || "RUB"] || "", r.fxGrowth ? "курс переоценка доллар" : "", r.id,
        r.cls === US ? "америка сша американские" : r.cls === RU ? "россия российские русские" : "", bk ? "корзина " + (avg ? "среднее средняя average" : "worst of худшая") : "", r.tenor].join(" ")) });
  }
  function hayIssue(i) {
    var k = "i:" + i.isin; if (HAY[k]) return HAY[k];
    var un = (i.basket || []).map(function (b) { return b.n; }).join(" ");
    return (HAY[k] = { nm: words([(window.GONE_NICK || {})[i.isin], i.serial, i.name].join(" ")), un: words(un + aliases(un)), rest: [] });
  }
  function hayOffer(o) {
    var k = "o:" + o.id; if (HAY[k]) return HAY[k];
    var un = [o.reference].concat((o.basket || []).map(function (b) { return [b.name, b.full, b.ticker].join(" "); })).join(" ");
    return (HAY[k] = { nm: words([o.serial, o.name].join(" ")), un: words(un + aliases(un + " " + o.name)), rest: words([o.kind, /pre-?ipo/i.test(o.name) ? "preipo ipo стартап" : ""].join(" ")) });
  }
  function score(h, toks) {
    var s = 0;
    for (var i = 0; i < toks.length; i++) {
      var w = toks[i], st = stem(w), a = lv(h.nm, w, st, 1) * 10, b = lv(h.un, w, st) * (h.bk ? 1 : 4), c = lv(h.rest, w, st) + (h.cl ? lv(h.cl, w, st) * 2 : 0);
      if (h.bk && a) a *= 0.4;                    // корзина — не «про эту бумагу»
      if (!(a + b + c)) return 0;
      if (h.ac && h.ac.some(function (x) { return x.w.indexOf(w) >= 0; })) a += h.bk ? 2 : 9;
      s += a + b + c;
    }
    return s;
  }

  // ── ISIN: в документах латиница бывает набрана русскими двойниками («RU000А10ВZ51»)
  var LAT = { "а": "a", "в": "b", "е": "e", "к": "k", "м": "m", "н": "h", "о": "o", "р": "p", "с": "c", "т": "t", "у": "y", "х": "x" };
  function isinKey(s) { return norm(s).replace(/\s+/g, "").replace(/[авекмнорстух]/g, function (c) { return LAT[c]; }); }
  function isIsin(q) { var k = isinKey(q); return k.length >= 4 && /^[a-z0-9]+$/.test(k) && /\d/.test(k) && /[a-z]/.test(k) ? k : ""; }

  // ── Раскладка: «c,th» → «сбер», «тмвф» → «nvda»
  var EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`", KR = "йцукенгшщзхъфывапролджэячсмитьбюе";
  function swap(s) {
    var lat = /[a-z]/i.test(s) && !/[а-яё]/i.test(s), from = lat ? EN : KR, to = lat ? KR : EN;
    return String(s).toLowerCase().replace(/ё/g, "е").split("").map(function (c) { var i = from.indexOf(c); return i < 0 ? c : to.charAt(i); }).join("");
  }

  // ── Разбор запроса: срок отдельно, служебные слова в сторону
  var STOP = {};
  ("на в и с со по для под от до из или не у о об что чем как где кто есть ли мне нам я мы вы хочу хотим хотел бы нужен нужна нужно нужны можно купить продать найти найди покажи посоветуй подскажи " +
   "продукт продукты продукта продуктов инструмент инструменты структурный структурные структурная структурка структурки инвестиции инвестировать вложить вложиться деньги все всё такое это какой какая какие " +
   "без если когда сколько стоит почему зачем лучше самый самые а но же то the for on").split(" ").forEach(function (w) { STOP[w] = 1; });
  var NUMW = { "полтора": 1.5, "два": 2, "две": 2, "три": 3, "четыре": 4, "пять": 5, "один": 1 };
  function parse(text) {
    var t = " " + norm(text).replace(/(\d),(\d)/g, "$1.$2").replace(/индекс[а-я]*\s+(мос\s?бирж|ммвб|мб)[а-я]*/g, "imoex").replace(/pre\s*-?\s*ipo|пре\s*-?\s*айпио/g, "preipo") + " ", y = null, lab = "";
    var m = /[^\d.а-яa-z](\d+(?:\.\d+)?)\s*[- ]?(года|годов|годика|год|го|г|лет|ле|years|year|yrs|yr|y|месяцев|месяца|месяц|мес|ме|м|m)(?![а-яa-z0-9])/.exec(t);
    if (m) { y = /^(м|m$)/.test(m[2]) ? +m[1] / 12 : +m[1]; }
    else if ((m = /[^а-я](полтора|две|два|три|четыре|пять|один)\s+(года|год|лет)(?![а-я])/.exec(t))) y = NUMW[m[1]];
    else if ((m = /[^а-я](полгода|полугодие)(?![а-я])/.exec(t))) y = 0.5;
    else if ((m = /[^а-я](год|годик|годовой|годовая)(?![а-я])/.exec(t))) y = 1;
    if (m) { t = t.replace(m[0].slice(1), " "); lab = m[0].trim().replace(/^[^\dа-я]+/, "").replace(".", ","); }
    var all = words(t), toks = all.filter(function (w) { return !STOP[w]; });
    var ask = /\?/.test(text) || /^\s*(как|что|почему|зачем|какой|какая|какие|сколько|когда|можно|чем|кто|посоветуй|подскажи|куда)(?=\s|$)/i.test(text);
    return { text: String(text), y: y, yLab: lab, toks: toks, all: all, ask: ask };
  }
  function years(r) {
    var t = String(r.tenor || ""), m = /(\d+(?:[.,]\d+)?)\s*мес/i.exec(t);
    if (m) return parseFloat(m[1].replace(",", ".")) / 12;
    m = /(\d+(?:[.,]\d+)?)/.exec(t);
    return m ? parseFloat(m[1].replace(",", ".")) : 0;
  }

  function D() {
    return { p: ((window.SITE_DATA || {}).instruments) || [], i: ((window.PLACEMENTS_DATA || {}).issues) || [],
      o: (((window.OFFERINGS || {}).items) || []).filter(function (o) { return !o.hidden; }) };
  }
  // Точный прогон: все слова и срок
  function run(q, d) {
    var pr = [], is = [], of = [], none = !q.toks.length;
    if (!(none && q.y == null)) d.p.forEach(function (r) {
      if (q.y != null && Math.abs(years(r) - q.y) > 0.05) return;
      var s = none ? 1 : score(hayProduct(r), q.toks);
      if (s > 0) pr.push({ r: r, s: s });
    });
    // Срок назван — человек ищет, что купить, а не старые выпуски
    if (!none && q.y == null) {
      d.i.forEach(function (i) { var s = score(hayIssue(i), q.toks); if (s > 0) is.push({ r: i, s: s }); });
      d.o.forEach(function (o) { var s = score(hayOffer(o), q.toks); if (s > 0) of.push({ r: o, s: s }); });
    }
    var by = function (a, b) { return b.s - a.s; };
    pr.sort(by); is.sort(by); of.sort(by);
    return { prod: pr, iss: is, off: of, n: pr.length + is.length + of.length };
  }
  function runIsin(k, d) {
    var is = [], of = [];
    d.i.forEach(function (i) { var at = isinKey(i.isin).indexOf(k); if (at >= 0) is.push({ r: i, s: at ? 1 : 3 }); });
    d.o.forEach(function (o) { var at = isinKey(o.isin).indexOf(k); if (at >= 0) of.push({ r: o, s: at ? 1 : 3 }); });
    return { prod: [], iss: is, off: of, n: is.length + of.length };
  }

  // ── Опечатки: ближайшее слово из каталога, синонимов и форм (расстояние с перестановкой букв)
  function dist(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return 99;
    var p2 = null, p = [], i, j;
    for (j = 0; j <= b.length; j++) p[j] = j;
    for (i = 1; i <= a.length; i++) {
      var c = [i], lo = i;
      for (j = 1; j <= b.length; j++) {
        c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
        if (p2 && i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) c[j] = Math.min(c[j], p2[j - 2] + 1);
        if (c[j] < lo) lo = c[j];
      }
      if (lo > max) return 99;
      p2 = p; p = c;
    }
    return p[b.length];
  }
  var VOC = null, VN = -1;
  function vocab(d) {
    var n = d.p.length + d.i.length + d.o.length;
    if (VOC && VN === n) return VOC;
    var m = {}; VN = n;
    function add(w, k) { if (w.length > 3 && !/\d/.test(w)) m[w] = Math.max(m[w] || 0, k); }
    d.p.forEach(function (r) { var h = hayProduct(r); h.nm.concat(h.un).forEach(function (w) { add(w, 3); }); h.rest.concat(h.cl).forEach(function (w) { add(w, 2); }); });
    d.i.forEach(function (i) { hayIssue(i).un.forEach(function (w) { add(w, 1); }); });
    d.o.forEach(function (o) { var h = hayOffer(o); h.nm.concat(h.un).forEach(function (w) { add(w, 1); }); });
    ACT.forEach(function (a) { a.w.forEach(function (w) { add(w, 3); }); });
    PAGES.forEach(function (p) { p.w.forEach(function (w) { add(w, 1); }); });
    return (VOC = m);
  }
  function fixWord(w, voc) {
    if (w.length < 4 || /\d/.test(w)) return "";
    var max = w.length < 6 ? 1 : 2, best = "", bd = 99, bk = 0;
    for (var x in voc) {
      if (x.charAt(0) !== w.charAt(0) && x.charAt(1) !== w.charAt(1) && x.charAt(0) !== w.charAt(1)) continue;
      var e = dist(w, x, max);
      if (e > max && x.length > w.length && w.length > 5) { e = dist(w, x.slice(0, w.length), 1); if (e <= 1) e += 0.5; }   // слово ещё не дописали
      if (e <= max && (e < bd || (e === bd && voc[x] > bk))) { best = x; bd = e; bk = voc[x]; }
    }
    return best;
  }
  function known(w, d) {
    var st = stem(w), t = function (h) { return lv(h.nm, w, st, 1) || lv(h.un, w, st) || lv(h.rest, w, st); };
    return d.p.some(function (r) { return t(hayProduct(r)) || lv(hayProduct(r).cl, w, st); }) || d.i.some(function (i) { return t(hayIssue(i)); }) || d.o.some(function (o) { return t(hayOffer(o)); });
  }
  function assetOf(w) {
    var st = stem(w), i;
    for (i = 0; i < ACT.length; i++) if (ACT[i].w.indexOf(w) >= 0) return ACT[i];
    if (st) for (i = 0; i < ACT.length; i++) if (ACT[i].w.some(function (x) { return x.length > 4 && x.indexOf(st) === 0; })) return ACT[i];
    return null;
  }
  function pages(q) {
    var out = [], ts = q.toks.length ? q.toks : q.all;
    PAGES.forEach(function (p) {
      var hit = 0, s = 0;
      // «купить» и «продать» выброшены из слов запроса как служебные — странице о сделке они и нужны
      (p.href === "trade.html" ? q.all : ts).forEach(function (w) { var v = lv(p.w, w, stem(w)); if (v >= 1.5) { hit++; s += v; } });
      if (hit && (hit >= ts.length / 2 || p.href === "trade.html")) out.push({ p: p, s: s + (p.lib && q.ask ? 2 : 0) });
    });
    return out.sort(function (a, b) { return b.s - a.s; }).map(function (x) { return x.p; });
  }
  // По одному продукту на актив: сначала защита капитала, потом варрант — чтобы «похожее» было разным
  function oneEach(list, max) {
    var seen = {}, ord = { protection: 0, warrant: 1, booster: 2 }, out = [];
    var o = function (r) { return (ord[r.type] == null ? 3 : ord[r.type]) + (r.basket && r.basket.length > 1 ? 10 : 0); };
    list.slice().sort(function (a, b) { return o(a) - o(b); })
      .forEach(function (r) { if (!seen[r.underlying] && out.length < max) { seen[r.underlying] = 1; out.push({ r: r, s: 1 }); } });
    return out;
  }

  function search(text) {
    var d = D(), q = parse(text), k = isIsin(text), res, i, w;
    var pack = function (r, kind, note, extra) {
      return Object.assign({ prod: r.prod, iss: r.iss, off: r.off, n: r.n, kind: kind, note: note || "", q: q, pages: pages(q), ask: q.ask }, extra || {});
    };
    if (k) {
      res = runIsin(k, d);
      if (res.n) return pack(res, "exact");
      if (/^ru000[a-z0-9]{5,8}$/.test(k)) return pack(res, "isin", "Выпуска с таким ISIN на сайте нет. Сверьте номер: в нём 12 знаков, первые — RU000.");
    }

    if (/без\s*-?риск|гарантир/.test(norm(text))) {
      res = run({ toks: ["защита"], y: q.y }, d);
      if (res.n) return pack({ prod: res.prod, iss: [], off: [], n: 0 }, "relax", "Без риска продуктов не бывает: остаётся кредитный риск эмитента. Ближе всего защита капитала:");
    }

    // Страницу назвали по имени («карта риска», «календарь погашений») — показываем её, а не
    // продукты, у которых случайно совпало одно из слов
    if (q.toks.length > 1 && PAGES.some(function (p) { if (p.lib) return false; var tw = norm(p.t).split(/[^a-zа-я0-9]+/); return q.toks.every(function (w) { return tw.indexOf(w) >= 0; }); }))
      return pack({ prod: [], iss: [], off: [], n: 0 }, "none", "");

    // Бумага, которой у нас нет: «нефть» не должна молча отдавать облигацию «Газпром нефть»
    var gone = null;
    q.toks.forEach(function (w) {
      var a = assetOf(w);
      if (a && a.near && !d.p.some(function (r) { return a.re.test(r.name + " " + r.underlying); })) gone = gone || a;
    });
    if (gone && q.toks.indexOf("газпром") >= 0) gone = null;

    res = run(q, d);
    if (res.n && !gone) return pack(res, "exact");
    if (gone) {
      // Остальные слова и срок сохраняем: «защита втб» → защита капитала на Сбербанк, а не всё подряд
      var pr = gone.near, l = d.p.filter(function (r) { return pr.test(r.underlying) || pr.test(hayProduct(r).un.join(" ")); });
      var rest = q.toks.filter(function (w) { return assetOf(w) !== gone; });
      if (rest.length || q.y != null) {
        var byW = function (r) { return !rest.length || score(hayProduct(r), rest) > 0; }, byY = function (r) { return q.y == null || Math.abs(years(r) - q.y) < 0.05; };
        [function (r) { return byW(r) && byY(r); }, rest.length ? byW : byY, byY].some(function (f) { var x = l.filter(f); if (x.length) l = x; return x.length; });
      }
      var own = run({ toks: gone.w.slice(0, 1), y: null }, { p: [], i: d.i.filter(function (x) { return (x.basket || []).some(function (b) { return gone.re.test(b.n); }); }), o: d.o });
      return pack({ prod: oneEach(l, 4), iss: own.iss, off: own.off, n: 0 }, "near", "Продуктов на " + gone.n + " сейчас нет. Ближе всего:", { asset: gone.n, cls: gone.cls });
    }

    // «офз26238», «call100» — слово и число слиплись
    var cut = String(text).replace(/([а-яёa-z])(\d)/gi, "$1 $2");
    if (cut !== String(text)) { res = search(cut); if (res.n) return res; }

    // Чужая раскладка — вся фраза разом: «c,th» при разбивке на слова теряет запятую-букву
    var sw = swap(text), qs = parse(sw);
    if (sw !== norm(text)) {
      res = run(qs, d);
      if (res.n && qs.toks.every(function (w) { return w.length > 2 || known(w, d); })) return Object.assign(search(sw), { kind: "fix", note: "Показано по запросу «" + sw.trim() + "»" });
    }

    // Опечатки
    var voc = vocab(d), fixed = q.toks.map(function (w) { return known(w, d) || assetOf(w) || lv([].concat.apply([], PAGES.map(function (p) { return p.w; })), w, "") > 1.5 ? w : fixWord(w, voc) || w; });
    if (fixed.join(" ") !== q.toks.join(" ")) {
      var again = search(fixed.join(" ") + (q.yLab ? " " + q.yLab : ""));
      if (again.n || again.kind === "near") return Object.assign(again, { kind: again.kind === "exact" ? "fix" : again.kind, note: again.kind === "exact" ? "Показано по запросу «" + fixed.join(" ") + (q.yLab ? " " + q.yLab : "") + "»" : again.note });
    }

    // Без одного из условий: сначала срок, затем слово, без которого находится больше похожего.
    // Название актива бросаем последним
    if (q.y != null && q.toks.length) {
      res = run({ toks: q.toks, y: null }, d);
      if (res.prod.length) {
        res.prod.sort(function (a, b) { return Math.abs(years(a.r) - q.y) - Math.abs(years(b.r) - q.y) || b.s - a.s; });
        return pack({ prod: res.prod, iss: [], off: [], n: 0 }, "relax", "На срок «" + q.yLab + "» такого нет. Ближайшие сроки:");
      }
    }
    if (q.y != null && !q.toks.length && d.p.length) {
      var near = d.p.slice().sort(function (a, b) { return Math.abs(years(a) - q.y) - Math.abs(years(b) - q.y); });
      var y0 = years(near[0]);
      return pack({ prod: oneEach(near.filter(function (r) { return years(r) === y0; }), 6), iss: [], off: [], n: 0 }, "relax", "На срок «" + q.yLab + "» продуктов нет. Ближайший срок:");
    }
    if (q.toks.length > 1 && !q.ask) {
      var cand = [];
      for (i = 0; i < q.toks.length; i++) {
        w = q.toks[i];
        res = run({ toks: q.toks.filter(function (_, j) { return j !== i; }), y: q.y }, d);
        if (res.n) cand.push({ w: w, res: res, a: assetOf(w) ? 1 : 0, u: known(w, d) ? 1 : 0 });
      }
      cand.sort(function (a, b) { return a.u - b.u || a.a - b.a || b.res.n - a.res.n; });
      if (cand[0]) return pack({ prod: cand[0].res.prod, iss: cand[0].res.iss, off: cand[0].res.off, n: 0 }, "relax", "Всё вместе не нашлось. Без слова «" + cand[0].w + "»:");
    }
    return pack({ prod: [], iss: [], off: [], n: 0 }, "none", pages(q).length ? "" : "Среди продуктов и выпусков такого нет.");
  }

  // Что спросить у ассистента вместо человека, который упёрся в пустой поиск
  function question(res) {
    var t = String(res.q.text).trim();
    if (res.ask) return t;
    if (res.kind === "near") return "Можно ли сделать продукт на " + res.asset + "?";
    return "Ищу «" + t + "». Что у вас есть или что ближе?";
  }

  window.Find = { search: search, question: question, years: years };
})();
