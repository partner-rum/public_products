/* AI-ассистент (консьерж по сайту). Строка-вопрос внизу по центру экрана + панель, тёмная тема.
   Дизайн-язык ИИ: фирменная 4-лучевая звезда, бейдж AI; в поле строки по буквам печатаются
   примеры вопросов — три умения ассистента в одном порядке (объяснить продукт, посчитать цену
   опциона, подсказать, где что на сайте); пометка «может ошибаться» (не колл-центр: без зелёной
   точки «онлайн»). Строка СВЕТЛАЯ на тёмном сайте — единственный светлый предмет на экране,
   чтобы ассистента было видно сразу (слово Руслана). На телефоне строка — пилюля «Спросить AI»
   без поля. Оговорка «считаю только CALL и PUT» — внутри открытого чата, не на заставке.
   Бэкенд: Cloudflare Worker /chat → DeepSeek (ключи — секреты Cloudflare, не в репо).
   Подключение: <script src="chat.js?v=25"></script> перед </body>. Без зависимостей.
   Приёмы с Dribbble (09.10.2026): на телефоне пустой чат — вопрос «Чем помочь?» и три умения
   карточками у поля ввода; под ответом с ценой — чипы условий, тап пересчитывает. */
(function () {
  "use strict";

  var CFG = {
    endpoint: (location.hostname === "invest.rumberg.ru" ? "/api" : "https://so-leads.ruslan-sabirov.workers.dev") + "/chat",
    botUser: "Rumberb_Sales_Team_bot",
    metrikaId: 110759242,
    msgLimit: 10,   // максимум вопросов за сессию, дальше — кнопка «Написать в Telegram»
    // Стриминг ответа ВЫКЛЮЧЕН: в бою поток DeepSeek через Cloudflare Workers обрывался
    // на середине ответа (клиент видел обрезанный текст) — воспроизводилось и при
    // трансформации потока в воркере, и при прямом пробросе, и в браузере, и вне него.
    // Причина в связке провайдер↔Workers, не во фронте. Код чтения потока ниже рабочий
    // и протестирован — когда причина будет устранена, достаточно вернуть true.
    stream: false,
    dockAll: false,   // широкая строка внизу на всех страницах компьютера (false — только на главной)
    greeting: "Здравствуйте! Я AI-ассистент Rumberg: объясню, как устроены структурные продукты, и подскажу, где что на сайте.",
    suggestions: [
      "Чем автоколл отличается от облигации с защитой капитала?",
      "Где посмотреть уже размещённые выпуски?",
      "Как читать доску прайсинга?"
    ]
  };

  // Настройка со страницы: window.CHAT_SETUP задаётся ДО подключения chat.js.
  // partner:true — прикладывать к /chat пару ID+ключ рабочего стола партнёра
  // (localStorage so_me/so_me_key): воркер по ней добавит в промпт его выпуски.
  // Пара уходит только нашему воркеру — тому же, куда стол шлёт /stats.
  // Поле partner читается при КАЖДОЙ отправке (страница может выключить его позже,
  // например в демо-режиме стола). greeting/suggestions — свои тексты страницы.
  // desk:true — статичная метка рабочего стола: у диалога СВОЙ ключ истории
  // (иначе партнёрский разговор переезжал бы через sessionStorage на витринные
  // страницы, где воркер уже считает собеседника клиентом, и ассистент менял бы
  // персону посреди диалога) и НЕТ кнопки-заявки «Обсудить с Румбергом» (партнёр
  // и так на связи с менеджером, а заявка ушла бы сейлзам с подписью «Клиент:»).
  // greeting читается ЛЕНИВО при открытии панели — страница может поменять его
  // после загрузки chat.js (демо-режим стола, протухший ключ).
  var SETUP = window.CHAT_SETUP || {};
  var OWN_SUG = Array.isArray(SETUP.suggestions) && SETUP.suggestions.length;
  if (OWN_SUG) CFG.suggestions = SETUP.suggestions.slice(0, 4);

  // Гейт квалинвестора пройден СЕГОДНЯ — та же проверка, что у seen() в qualgate.js
  // (там хранится дата подтверждения по Москве; правишь одну — правь вторую). Расчёт цены
  // опциона в чате работает только после гейта (воркер смотрит на qual), поэтому и
  // обещание «посчитаю» показываем только тогда — иначе оно было бы неправдой.
  function qualOk() {
    var t = new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
    if (document.cookie.indexOf("so_qual_v1=" + t) !== -1) return true;
    try { if (localStorage.getItem("so_qual_v1") === t) return true; } catch (e) {}
    try { if (sessionStorage.getItem("so_qual_v1") === t) return true; } catch (e) {}
    return false;
  }

  // Что умеет ассистент — ТРИ вещи, везде в одном порядке: объяснить продукт, посчитать цену
  // опциона, подсказать, где что на сайте. На заставке (строка, её подпись, вход в шапке)
  // ассистент НЕ сужается до CALL/PUT — оговорка «считаю только CALL и PUT на один актив»
  // появляется уже внутри открытого чата, второй репликой после приветствия (решение Руслана
  // 05.10.2026: «пусть этот дисклеймер будет, когда его уже откроет клиент»).
  var PRICE_GREETING = "Здравствуйте! Я AI-ассистент Rumberg. Объясню, как устроены структурные продукты, " +
    "подскажу, где что на сайте, и посчитаю индикативную цену опциона, облигации с защитой капитала, автоколла, реверс-конвертибла или дисконтной облигации на ваш срок.";
  var PRICE_NOTE = "Считаю CALL и PUT, колл-спред (CALL с потолком) и облигацию с защитой капитала на один актив — акцию, индекс или фонд, " +
    "колл на корзину до 5 бумаг — по среднему или по худшей бумаге, " +
    "автоколл на российские акции — одну бумагу или корзину — и реверс-конвертибл на одну российскую бумагу: купон по цене или цену по купону, " +
    "а ещё дисконтную облигацию на ВЭБ.РФ, «Газпром нефть», «Магнит», «Ростелеком» и «Северсталь» — от 1 года до 5 лет. " +
    "Остальные структуры посчитает менеджер: кнопка «Обсудить с Румбергом» внизу.";
  var EXAMPLES = [
    "Чем автоколл отличается от облигации с защитой капитала?",
    "Посчитай колл на Сбербанк на 2 года",
    "Где посмотреть уже размещённые выпуски?"
  ];
  var CAN_LIST = "о продуктах, ценах и сайте";   // подпись под «Спросить AI» на телефоне
  function greeting() {
    if (typeof SETUP.greeting === "string" && SETUP.greeting) return SETUP.greeting;
    return qualOk() ? PRICE_GREETING : CFG.greeting;
  }
  // Оговорка про CALL/PUT: только когда расчёт действительно доступен (гейт пройден) и
  // приветствие не задано страницей (рабочий стол партнёра говорит своё).
  function priceNote() {
    return (qualOk() && !(typeof SETUP.greeting === "string" && SETUP.greeting)) ? PRICE_NOTE : "";
  }
  function suggestions() {
    if (OWN_SUG || !qualOk()) return CFG.suggestions;
    // Карточка продукта — вопросы о нём: воркер получает адрес страницы и видит условия
    var p = location.pathname;
    if (/\/instrument\.html$/.test(p)) return ["Что будет, если актив упадёт на 30%?", "Какие риски у этого продукта?", "Чем он отличается от покупки самого актива?"];
    return EXAMPLES;
  }
  var STORE = SETUP.desk ? "so_chat_desk" : "so_chat";

  var css = "" +
    /* — строка-вопрос внизу по центру (на телефоне — пилюля без поля) — */
        // Светлая на тёмном, но приглушённая (Руслан: «чуть более спокойный контраст»): фон — серо-
    // голубой #D3D7DF вместо белого #F2F3F7, текст — карточный #22243B. Рамка не нужна, предмет и так отделён; фокус/наведение — оранжевое кольцо.
    ".ca-dock{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:300;display:flex;align-items:center;gap:10px;width:600px;max-width:calc(100vw - 32px);height:56px;margin:0;padding:0 8px 0 18px;box-sizing:border-box;border-radius:2px;background:#D3D7DF;border:0;box-shadow:0 12px 32px rgba(0,0,0,.5),0 0 0 2px rgba(240,110,8,0);font-family:'Onest',system-ui,sans-serif;color:#22243B;transition:box-shadow .2s;}" +
    ".ca-dock:hover,.ca-dock:focus-within{box-shadow:0 12px 32px rgba(0,0,0,.5),0 0 0 2px rgba(240,110,8,.7);}" +
    ".ca-dock.hide{display:none;}" +
    ".ca-dock>svg{flex:none;}" +
    ".ca-dock-tag{flex:none;font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:600;letter-spacing:.08em;color:#2A56B0;border:1px solid rgba(42,86,176,.45);border-radius:2px;padding:2px 5px;}" +
    ".ca-dock-in{flex:1;min-width:0;background:none;border:0;outline:none;color:#22243B;font-family:inherit;font-size:15px;line-height:1.3;padding:0;}" +
    ".ca-dock-in::placeholder{color:rgba(34,36,59,.8);}" +
    ".ca-dock-go{flex:none;display:inline-flex;align-items:center;gap:7px;height:40px;padding:0 16px;border:0;border-radius:2px;background:#22243B;color:#F2F3F7;font-family:inherit;font-size:13.5px;font-weight:600;cursor:pointer;transition:background .15s;}" +
    ".ca-dock-go:hover{background:#2E3150;}.ca-dock-go svg{width:14px;height:14px;}" +
    ".ca-dock-lbl{display:none;}" +
    // Строка закрывает низ страницы — отодвигаем подвал, чтобы последние строки читались.
    "@media(min-width:861px){html.ca-dock-pad body{padding-bottom:88px;}}" +
    // Строку на компьютере можно свернуть в кружок-звезду в углу (13.10.2026, просьба Руслана:
    // «жутко бесит»). Выбор помнится в localStorage so_ai_dock; на телефоне строка как была.
    ".ca-dock-x{flex:none;display:none;align-items:center;justify-content:center;width:32px;height:32px;margin-left:-2px;padding:0;border:0;border-radius:50%;background:none;color:rgba(34,36,59,.78);font-family:inherit;font-size:22px;line-height:1;cursor:pointer;transition:background .15s,color .15s;}" +
    ".ca-dock-x:hover{background:rgba(34,36,59,.09);color:#22243B;}" +
    ".ca-mini{position:fixed;right:24px;bottom:24px;z-index:300;display:none;align-items:center;justify-content:center;width:52px;height:52px;padding:0;border:0;border-radius:50%;background:#D3D7DF;box-shadow:0 10px 28px rgba(0,0,0,.5),0 0 0 2px rgba(240,110,8,0);cursor:pointer;transition:box-shadow .2s;}" +
    ".ca-mini:hover,.ca-mini:focus-visible{outline:none;box-shadow:0 10px 28px rgba(0,0,0,.5),0 0 0 2px rgba(240,110,8,.7);}" +
    "@media(min-width:861px){.ca-dock-x{display:inline-flex;}" +
    "html.ca-min .ca-dock{display:none;}html.ca-min .ca-mini{display:inline-flex;}html.ca-min .ca-mini.hide{display:none;}" +
    "html.ca-min body{padding-bottom:0;}}" +
    // Строка лежала на содержимом страницы (кнопки «Запросить прайсинг», расчёт под
    // графиком, параметры карточки). После первой прокрутки она сама сворачивается в тот
    // же кружок в углу, что и по крестику, и возвращается у верха страницы (14.12.2026).
    "@media(min-width:861px){html.ca-auto .ca-dock{display:none;}html.ca-auto .ca-mini{display:inline-flex;}html.ca-auto .ca-mini.hide{display:none;}}" +
    // На внутренних страницах строка на первом экране ложилась на то, ради чего пришли:
    // «Запросить прайсинг», результат расчёта на доске, ISIN выпуска (22.12.2026). Там вход —
    // кнопка со звездой и подписью в углу. Широкая строка осталась на главной. Вернуть её везде — CFG.dockAll = true.
    ".ca-mini-l{display:none;font-family:inherit;font-size:14px;font-weight:600;line-height:1;color:#22243B;white-space:nowrap;}" +
    "@media(min-width:861px){html.ca-corner .ca-dock{display:none;}html.ca-corner .ca-mini{display:inline-flex;}html.ca-corner .ca-mini.hide{display:none;}" +
    // Подпись короткая: с «Спросить AI» кнопка на 1440 px заезжала на колонку страницы
    // (результат расчёта на доске). Полная — только когда поля шире 170 px.
    "html.ca-corner .ca-mini{width:auto;height:46px;gap:7px;padding:0 14px 0 12px;border-radius:2px;}html.ca-corner .ca-mini-l{display:block;}" +
    "html.ca-corner.ca-dock-pad body{padding-bottom:0;}}" +
    "@media(max-width:1639px){.ca-mini-l i{display:none;}}.ca-mini-l i{font-style:normal;}" +
    "@media(max-width:860px){.ca-dock{width:auto;max-width:none;height:44px;padding:0 16px 0 13px;gap:8px;cursor:pointer;}" +
    ".ca-dock-in,.ca-dock-go,.ca-dock-tag{display:none;}" +
    ".ca-dock-lbl{display:block;font-size:14.5px;font-weight:600;line-height:1.15;white-space:nowrap;text-align:left;}" +
    ".ca-dock-lbl small{display:none;}" +
    // Телефон, внутренние страницы: пилюля «Спросить AI» (142 px) на первом экране ложилась на
    // строки списков — название выпуска, идею дайджеста, ссылку подвала. Там она короче: звезда
    // и «AI», как кнопка в углу на компьютере (22.12.2026). На главной ассистент — вкладка.
    ".ca-dock-lbl i{font-style:normal;}html.ca-corner .ca-dock-lbl i{display:none;}" +
    "html.ca-corner .ca-dock{padding:0 14px 0 12px;gap:7px;}" +
    // Телефон: пилюля перекрывала последнюю видимую строку на каждой странице
    // (на доске — котировку, в выпусках — название). Теперь она уходит вниз при
    // прокрутке вниз и возвращается при прокрутке вверх; внизу страницы — запас,
    // чтобы последняя строка не пряталась под ней. Пока на экране нижняя панель
    // карточки продукта (html.has-mbar), пилюля убрана: поднятая, она ложилась
    // поверх меню «Поделиться»/«Обсудить». Главную (.mx-snap — экраны
    // с прилипанием) запасом не трогаем: он сдвинул бы последний экран
    ".ca-dock{transition:box-shadow .2s,transform .25s cubic-bezier(.16,1,.3,1);}" +
    ".ca-dock{left:auto;right:16px;transform:none;}" +
    ".ca-dock.away{transform:translateY(calc(100% + 40px));}" +
    "html.has-mbar .ca-dock{transform:translateY(calc(100% + 40px));pointer-events:none;}" +
    "html.ca-dock-pad:not(.mx-snap) body{padding-bottom:84px;}}" +
    "@media(max-width:860px) and (prefers-reduced-motion:reduce){.ca-dock{transition:none;}}" +
    /* — панель: СВЕТЛАЯ, в тон строке («почему он чёрный открывается?»), и СБОКУ — небольшое
         окно справа внизу, не по центру («пусть открывается сбоку, иначе мешает смотреть»). — */
    // visibility:hidden в закрытом состоянии убирает содержимое панели из табуляции
    // и из дерева скринридера (opacity+pointer-events этого не делали — A.6).
    // Небольшое окно в правом нижнем углу (Руслан: «сделай маленькую, она всё мешает смотреть»):
    // 360×480, страница видна почти целиком.
    ".ca-panel{position:fixed;right:20px;bottom:20px;z-index:301;width:360px;max-width:calc(100vw - 32px);height:480px;max-height:calc(100dvh - 40px);background:#ECEEF2;color:#22243B;color-scheme:light;border:1px solid rgba(34,36,59,.12);border-radius:2px;box-shadow:0 20px 50px rgba(0,0,0,.5);display:flex;flex-direction:column;overflow:hidden;font-family:'Onest',system-ui,sans-serif;opacity:0;visibility:hidden;transform:translateY(14px) scale(.98);transform-origin:bottom right;transition:opacity .2s,transform .22s cubic-bezier(.16,1,.3,1),visibility 0s linear .22s;pointer-events:none;}" +
    ".ca-panel.on{opacity:1;visibility:visible;transform:none;pointer-events:auto;transition:opacity .2s,transform .22s cubic-bezier(.16,1,.3,1),visibility 0s;}" +
    ".ca-head{display:flex;align-items:center;gap:10px;padding:9px 10px 9px 14px;border-bottom:1px solid rgba(34,36,59,.1);flex:none;background:#E3E6EC;}" +
    ".ca-ava{width:32px;height:32px;border-radius:2px;background:#22243B;display:flex;align-items:center;justify-content:center;flex:none;}" +
    ".ca-ttl-row{display:flex;align-items:center;gap:7px;}" +
    ".ca-ttl{font-family:Montserrat,'Onest',sans-serif;font-weight:500;font-size:13.6px;color:#22243B;}" +
    ".ca-sub{font-size:12px;color:rgba(34,36,59,.74);margin-top:1px;}" +
    ".ca-x{margin-left:auto;width:44px;height:44px;border:0;background:none;color:rgba(34,36,59,.74);font-size:20px;line-height:1;cursor:pointer;border-radius:2px;flex:none;}" +
    ".ca-x:hover{color:#22243B;background:rgba(34,36,59,.07);}" +
    /* — размер окна: «Развернуть» и уголок слева сверху (окно прижато к правому нижнему углу,
         поэтому тянуть его можно только за левый верхний) — */
    ".ca-sz{margin-left:auto;width:44px;height:44px;border:0;background:none;color:rgba(34,36,59,.74);cursor:pointer;border-radius:2px;flex:none;display:grid;place-items:center;}" +
    ".ca-sz+.ca-x{margin-left:0;}" +
    ".ca-sz:hover{color:#22243B;background:rgba(34,36,59,.07);}" +
    ".ca-sz:focus-visible{outline:2px solid #F06E08;outline-offset:3px;}" +
    ".ca-grip{position:absolute;left:0;top:0;width:18px;height:18px;z-index:2;cursor:nwse-resize;touch-action:none;}" +
    ".ca-grip::before{content:\"\";position:absolute;left:3px;top:3px;width:9px;height:9px;border-left:2px solid rgba(34,36,59,.28);border-top:2px solid rgba(34,36,59,.28);}" +
    ".ca-grip:hover::before,.ca-panel.sizing .ca-grip::before{border-color:#F06E08;}" +
    ".ca-panel.sizing{transition:none;user-select:none;}" +
    "@media(max-width:480px){.ca-sz,.ca-grip{display:none;}.ca-sz+.ca-x{margin-left:auto;}.ca-panel{width:auto!important;height:min(560px,calc(100dvh - 16px))!important;}}" +
    "html.tg-on .ca-sz,html.tg-on .ca-grip{display:none;}html.tg-on .ca-sz+.ca-x{margin-left:auto;}" +
    /* Клавиатурный фокус: у кнопок виджета его не было вовсе (outline:none на
       полях, ни одного правила :focus-visible), а страницы объявляют рамку
       только на <a> — виджет выпадал из обхода незаметно для глаза. */
    ".ca-dock-go:focus-visible,.ca-x:focus-visible,.ca-send:focus-visible,.ca-discuss:focus-visible,.ca-sug button:focus-visible{outline:2px solid #F06E08;outline-offset:3px;}" +
    ".ca-in:focus-visible,.ca-lead input:focus-visible{outline:2px solid #F06E08;outline-offset:1px;}" +
    /* — лента сообщений — */
    ".ca-log{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:10px;}" +
    ".ca-msg{max-width:88%;font-size:13px;line-height:1.55;padding:9px 13px;border-radius:2px;white-space:pre-wrap;word-wrap:break-word;}" +
    ".ca-msg.u{align-self:flex-end;background:#F06E08;color:#191A2F;border-bottom-right-radius:2px;}" +
    ".ca-msg.a{align-self:flex-start;background:#F8F9FB;color:#22243B;border:1px solid rgba(34,36,59,.08);border-bottom-left-radius:2px;}" +
    // оранжевый витрины на светлом не держит контраст для текста — ссылки темнее (4,6:1)
    ".ca-msg.a a{color:#B95404;}" +
    ".ca-msg.a b{color:#22243B;font-weight:600;}" +
    // кнопка one-pager под расчётом цены
    ".ca-msg.a a.ca-op{display:inline-flex;align-items:center;gap:7px;min-height:40px;padding:0 14px;border-radius:2px;border:1px solid rgba(240,110,8,.6);background:#FFF1E5;color:#B95404;font-weight:600;font-size:13px;text-decoration:none;white-space:nowrap;transition:background .15s,border-color .15s;}" +
    ".ca-msg.a a.ca-op:hover{background:#FFE4CF;border-color:#F06E08;}" +
    ".ca-msg.a a.ca-op:focus-visible{outline:2px solid #F06E08;outline-offset:2px;}" +
    ".ca-msg.a a.ca-op svg{width:15px;height:15px;flex:none;}" +
    ".ca-msg.a .ca-ops{display:flex;flex-wrap:wrap;gap:8px;}" +
    ".ca-msg.a a.ca-op2{background:transparent;border-color:rgba(20,22,28,.28);color:#14161C;}" +
    ".ca-msg.a a.ca-op2:hover{background:rgba(20,22,28,.06);border-color:rgba(20,22,28,.5);}" +
    /* — подсказки-вопросы — */
    ".ca-sug{display:flex;flex-direction:column;gap:8px;align-items:flex-start;}" +
    ".ca-sug button{border:1px solid rgba(34,36,59,.14);background:#F8F9FB;color:rgba(34,36,59,.86);border-radius:2px;padding:10px 12px;min-height:44px;font-family:inherit;font-size:12.5px;line-height:1.4;cursor:pointer;text-align:left;transition:border-color .15s,color .15s,background .15s;}" +
    ".ca-sug button:hover{border-color:rgba(240,110,8,.7);color:#22243B;background:#FFF3E9;}" +
    ".ca-sug button svg{flex:none;margin-right:8px;vertical-align:-1px;}" +
    /* — «думает»: мигающий блок-курсор терминала + бегущая полоса; фразы меняются
         по мере ожидания (ответ провайдера может идти до ~15 c) — */
    ".ca-typing{align-self:flex-start;display:flex;flex-direction:column;align-items:flex-start;gap:7px;min-width:168px;padding:10px 14px;background:#F8F9FB;border:1px solid rgba(34,36,59,.08);border-radius:2px;border-bottom-left-radius:2px;font-size:12px;color:rgba(34,36,59,.58);font-family:'JetBrains Mono',monospace;}" +
    ".ca-typing .tl{display:flex;align-items:center;gap:2px;}" +
    ".ca-typing .tx{transition:opacity .16s ease;}" +
    ".ca-typing .cur{color:#F06E08;animation:caCaret 1s steps(1) infinite;}" +
    ".ca-typing .tb{position:relative;width:100%;height:2px;border-radius:2px;background:rgba(34,36,59,.1);overflow:hidden;}" +
    ".ca-typing .tb::after{content:'';position:absolute;top:0;bottom:0;left:0;width:38%;border-radius:2px;background:linear-gradient(90deg,transparent,#F06E08,transparent);animation:caScan 1.5s ease-in-out infinite;}" +
    "@keyframes caCaret{50%{opacity:0;}}" +
    "@keyframes caScan{0%{transform:translateX(-100%);}100%{transform:translateX(265%);}}" +
    "@media(prefers-reduced-motion:reduce){.ca-typing .cur,.ca-typing .tb::after{animation:none;}.ca-typing .tb::after{width:100%;opacity:.5;}}" +
    /* — низ — */
    ".ca-foot{flex:none;border-top:1px solid rgba(34,36,59,.1);padding:8px 10px;background:#E3E6EC;}" +
    ".ca-row{display:flex;gap:8px;align-items:flex-end;}" +
    ".ca-in{flex:1;resize:none;max-height:96px;background:#F8F9FB;border:1px solid rgba(34,36,59,.16);border-radius:2px;color:#22243B;font-family:inherit;font-size:16px;line-height:1.4;padding:9px 12px;outline:none;}" +
    ".ca-in::placeholder{color:rgba(34,36,59,.52);}" +
    ".ca-in:focus{border-color:rgba(240,110,8,.7);}" +
    ".ca-in:disabled{opacity:.6;}" +
    ".ca-send{flex:none;width:44px;height:44px;border:0;border-radius:2px;background:#F06E08;color:#191A2F;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:background .15s;}" +
    ".ca-send:hover{background:#F48834;}.ca-send:disabled{opacity:.4;cursor:default;}" +
    ".ca-send svg{width:17px;height:17px;}" +
    ".ca-note{margin:6px 2px 0;font-size:11px;line-height:1.45;color:rgba(34,36,59,.76);text-align:center;}" +
    /* — кнопка и форма «Обсудить с Румбергом» — */
    ".ca-discuss{width:100%;margin-bottom:8px;background:none;border:1px solid rgba(240,110,8,.6);color:#B95404;border-radius:2px;padding:0 14px;min-height:44px;font-family:inherit;font-size:13px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:7px;transition:background .15s,border-color .15s;}" +
    ".ca-discuss:hover{background:#FFEDDF;border-color:#F06E08;}" +
    ".ca-discuss svg{width:15px;height:15px;}" +
    ".ca-lead{align-self:stretch;background:#FFF1E5;border:1px solid rgba(240,110,8,.4);border-radius:2px;padding:13px 14px;display:flex;flex-direction:column;gap:8px;}" +
    ".ca-lead-t{font-size:13px;line-height:1.5;color:#22243B;}" +
    ".ca-lead input{background:#FFFFFF;border:1px solid rgba(34,36,59,.18);border-radius:2px;color:#22243B;font-family:inherit;font-size:16px;padding:9px 11px;outline:none;}" +
    ".ca-lead input::placeholder{color:rgba(34,36,59,.5);}" +
    ".ca-lead input:focus{border-color:rgba(240,110,8,.7);}" +
    ".ca-lead-send{background:#F06E08;color:#191A2F;border:0;border-radius:2px;padding:9px;font-family:inherit;font-size:13px;font-weight:600;cursor:pointer;}" +
    ".ca-lead-send:hover{background:#F48834;}.ca-lead-send:disabled{opacity:.5;cursor:default;}" +
    ".ca-lead-ok{font-size:13px;line-height:1.55;color:#22243B;}.ca-lead-ok a{color:#B95404;}" +
    "@media(max-width:480px){.ca-panel{right:8px;left:8px;bottom:8px;width:auto;max-width:none;height:min(560px,calc(100dvh - 16px));}}" +
    /* — оговорка про CALL/PUT внутри чата — тише обычной реплики: пунктирная рамка без заливки — */
    ".ca-msg.a.n{max-width:92%;background:none;border:1px dashed rgba(34,36,59,.24);color:rgba(34,36,59,.68);font-size:12.5px;line-height:1.5;}" +
    /* — телефон, пустой чат: вопрос и три умения у большого пальца (Dribbble: Document Scanner
         и AI Assistant от Nixtio). Вместо приветствия в пять строк и пунктирной оговорки — */
    ".ca-hero{flex:1;display:flex;flex-direction:column;justify-content:space-between;gap:16px;min-height:100%;}" +
    ".ca-hero-top{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:18px 8px 4px;}" +
    ".ca-hero-star{width:58px;height:58px;border-radius:2px;background:#22243B;display:grid;place-items:center;box-shadow:none;}" +
    ".ca-hero-q{margin:16px 0 0;font-family:Montserrat,'Onest',sans-serif;font-size:28.2px;font-weight:500;line-height:1.15;letter-spacing:-0.01em;color:#22243B;}" +
    ".ca-hero-ty{margin:10px 0 0;min-height:1.5em;font-size:14.5px;line-height:1.5;color:rgba(34,36,59,.74);}" +
    ".ca-hero-ty i{font-style:normal;color:#F06E08;animation:caCaret 1s steps(1) infinite;}" +
    ".ca-cards{display:flex;flex-direction:column;gap:8px;}" +
    ".ca-card{display:flex;align-items:center;gap:12px;width:100%;min-height:66px;padding:10px 14px 10px 10px;border:1px solid rgba(34,36,59,.1);border-radius:2px;background:#F8F9FB;color:#22243B;text-align:left;font-family:inherit;cursor:pointer;transition:border-color .15s,background .15s;}" +
    ".ca-card:hover,.ca-card:active{border-color:rgba(240,110,8,.7);background:#FFF3E9;}" +
    ".ca-card:focus-visible{outline:2px solid #F06E08;outline-offset:2px;}" +
    ".ca-card-ic{flex:none;width:42px;height:42px;border-radius:2px;background:#22243B;color:#F06E08;display:grid;place-items:center;}" +
    ".ca-card-t{flex:1;min-width:0;}" +
    ".ca-card-t b{display:block;font-size:15px;font-weight:600;line-height:1.25;}" +
    ".ca-card-t small{display:block;margin-top:2px;font-size:12.5px;line-height:1.35;color:rgba(34,36,59,.74);}" +
    "@media(prefers-reduced-motion:reduce){.ca-hero-ty i{animation:none;}}" +
    ".ca-panel.kb .ca-discuss,.ca-panel.kb .ca-note,.ca-panel.kb .ca-hero-top{display:none;}.ca-panel.kb{border-radius:0;left:0!important;right:0!important;width:auto!important;}" +
    /* Экран телефона за вычетом панелей браузера — около 660–700px, а не 844: третья карточка
         уезжала под форму. Плитка-звезда убирается, вопрос мельче — все три умения видны сразу */
    "@media(max-height:760px){.ca-hero{gap:10px;}.ca-hero-top{padding:6px 8px 0;}.ca-hero-star{display:none;}.ca-hero-q{margin:0;font-size:24px;}.ca-hero-ty{margin:4px 0 0;}.ca-card{min-height:62px;padding:8px 12px 8px 8px;}}" +
    /* — условия расчёта чипами под ответом с ценой (Dribbble: PowerPeak, «AI Workout Builder» —
         из свободного текста AI выделяет параметры чипами) — */
    ".ca-pp{align-self:flex-start;max-width:96%;margin-top:-2px;}" +
    ".ca-pp-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;}" +
    ".ca-pp-k{font-size:12px;color:rgba(34,36,59,.55);margin-right:2px;}" +
    ".ca-chip{display:inline-flex;align-items:center;gap:5px;min-height:40px;padding:0 12px;border-radius:2px;border:1px solid rgba(34,36,59,.16);background:#F8F9FB;color:#22243B;font-family:inherit;font-size:13px;font-weight:500;cursor:pointer;transition:border-color .15s,background .15s;}" +
    ".ca-chip:hover{border-color:rgba(240,110,8,.7);}" +
    ".ca-chip[aria-expanded=true]{border-color:#F06E08;background:#FFEDDF;}" +
    ".ca-chip svg{flex:none;opacity:.6;}" +
    ".ca-pp-opts{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;}" +
    ".ca-pp-opts[hidden]{display:none;}" +
    ".ca-pp-opts button{min-height:40px;padding:0 14px;border-radius:2px;border:1px solid rgba(240,110,8,.55);background:#FFF1E5;color:#B95404;font-family:inherit;font-size:13px;font-weight:600;cursor:pointer;}" +
    ".ca-pp-opts button[aria-current]{border-color:rgba(34,36,59,.14);background:#F8F9FB;color:rgba(34,36,59,.45);cursor:default;}" +
    ".ca-chip:focus-visible,.ca-pp-opts button:focus-visible{outline:2px solid #F06E08;outline-offset:2px;}" +
    "@media(prefers-reduced-motion:reduce){.ca-panel{transition:none;}}";

  function inject() {
    if (document.getElementById("ca-css")) return;
    var s = document.createElement("style"); s.id = "ca-css"; s.textContent = css;
    document.head.appendChild(s);
  }

  /* фирменная 4-лучевая звезда (одна, без «искр-компаньонов» — это знак дома, не спарклы) */
  var ICON_STAR_SM =
    '<svg width="18" height="18" viewBox="0 0 26 26" fill="none" aria-hidden="true">' +
    '<path d="M13 1 L15.6 10.4 L25 13 L15.6 15.6 L13 25 L10.4 15.6 L1 13 L10.4 10.4 Z" fill="#F06E08"/></svg>';
  var ICON_STAR_XS =
    '<svg width="9" height="9" viewBox="0 0 26 26" fill="none" aria-hidden="true">' +
    '<path d="M13 1 L15.6 10.4 L25 13 L15.6 15.6 L13 25 L10.4 15.6 L1 13 L10.4 10.4 Z" fill="#F06E08"/></svg>';
  var ICON_SEND = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>';
  var ICON_CHAT = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-8.5 8.5 8.5 8.5 0 0 1-3.9-.9L3 21l1.9-5.6A8.5 8.5 0 0 1 12.5 3 8.38 8.38 0 0 1 21 11.5z"/></svg>';

  var msgs = [];         // {role, content}; живёт в sessionStorage — диалог не теряется при переходах
  try {
    var saved = JSON.parse(sessionStorage.getItem(STORE) || "[]");
    if (Array.isArray(saved)) msgs = saved.filter(function (m) { return m && m.content && (m.role === "user" || m.role === "assistant"); });
  } catch (e) {}
  function saveChat() { try { sessionStorage.setItem(STORE, JSON.stringify(msgs.slice(-30))); } catch (e) {} }
  var busy = false;
  var locked = false;    // достигнут лимит вопросов
  var els = {};

  function goal(name) {
    if (typeof window.ym === "function") { try { window.ym(CFG.metrikaId, "reachGoal", name); } catch (e) {} }
  }

  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  /* ИИ любит markdown-жирный — рендерим **…** как <b>, остальное экранируем */
  // Ссылка на one-pager под расчётом цены — единственная ссылка, которую ответ может
  // превратить в кнопки: адрес строго onepager.html?pq=<id расчёта>, иначе текст как есть.
  // Кнопок две: карточка расчёта (график, своя сумма, «Обсудить») и тот же расчёт листом PDF.
  var ICON_DOC = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h6"/></svg>';
  var ICON_CARD = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20h18M4 15h6l9-10M14 5h5v5"/></svg>';
  function fmt(s) {
    return esc(s).replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>")
      .replace(/\[([^\]\n]{1,60})\]\(onepager\.html\?pq=([a-z0-9]{16})\)/g,
        '<span class="ca-ops"><a class="ca-op" href="instrument.html?pq=$2" target="_blank" rel="noopener">' + ICON_CARD + 'Открыть карточку</a>' +
        '<a class="ca-op ca-op2" data-pdf href="onepager.html?pq=$2&print=1" target="_blank" rel="noopener" aria-label="One-pager для клиента, PDF">' + ICON_DOC + 'PDF</a></span>');
  }

  // ── Телефон, пустой чат (Dribbble: Document Scanner и AI Assistant от Nixtio) ─────────
  // Крупно «Чем помочь?», под ним по буквам печатается, что ассистент умеет, а три умения —
  // карточками у поля ввода, под большим пальцем. Тап по карточке задаёт её пример сразу.
  // Только телефон и только пустой диалог: на компьютере окно маленькое, там прежний вид;
  // начатый на другой странице диалог показывается как был. Стол партнёра — со своими текстами
  function heroMode() {
    return !SETUP.desk && !OWN_SUG && !(typeof SETUP.greeting === "string" && SETUP.greeting) &&
      !!(window.matchMedia && window.matchMedia("(max-width: 860px)").matches);
  }
  var IC_BOOK = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4.5h5.5a2 2 0 0 1 2 2V20a1.5 1.5 0 0 0-1.5-1.5H5zM19 4.5h-5.5a2 2 0 0 0-2 2V20a1.5 1.5 0 0 1 1.5-1.5H19z"/></svg>';
  var IC_PAY = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 18H10L19.5 6"/><path d="M3.5 13.5H20.5" stroke-dasharray="2 3" opacity=".55"/></svg>';
  var IC_FIND = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.5-4.5"/></svg>';
  var IC_STAR_HERO = '<svg width="28" height="28" viewBox="0 0 26 26" aria-hidden="true"><path d="M13 1 L15.6 10.4 L25 13 L15.6 15.6 L13 25 L10.4 15.6 L1 13 L10.4 10.4 Z" fill="#F06E08"/></svg>';
  var CARDS = [
    { t: "Объяснить продукт", s: "«Чем автоколл отличается от защиты капитала?»", q: EXAMPLES[0], ic: IC_BOOK },
    { t: "Посчитать цену", s: "Опционы и корзины, защита капитала, автоколл, реверс-конвертибл, дисконтная облигация", q: EXAMPLES[1], ic: IC_PAY, qual: true },
    { t: "Найти на сайте", s: "«Где посмотреть размещённые выпуски?»", q: EXAMPLES[2], ic: IC_FIND }
  ];
  var TYPED = ["Объясню, как устроен автоколл", "Посчитаю колл на Сбербанк на 2 года", "Подскажу, где размещённые выпуски"];
  function escA(t) { return esc(t).replace(/"/g, "&quot;"); }
  function typeLoop(el) {
    if (!el) return;
    var list = TYPED.filter(function (t, i) { return i !== 1 || qualOk(); }), idx = 0;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = list[0]; return; }
    (function word() {
      if (!el.isConnected) return;
      var t = list[idx], i = 0;
      (function step() {
        if (!el.isConnected) return;
        el.textContent = t.slice(0, ++i);
        if (i < t.length) setTimeout(step, 36 + Math.random() * 30);
        else setTimeout(function () { idx = (idx + 1) % list.length; word(); }, 1900);
      })();
    })();
  }
  function showHero() {
    var box = document.createElement("div");
    box.className = "ca-hero";
    box.innerHTML = '<div class="ca-hero-top"><span class="ca-hero-star" aria-hidden="true">' + IC_STAR_HERO + '</span><h2 class="ca-hero-q">Чем помочь?</h2>' +
      '<p class="ca-hero-ty" aria-hidden="true"><span></span><i>▍</i></p></div>' +
      '<div class="ca-cards">' + CARDS.filter(function (c) { return !c.qual || qualOk(); }).map(function (c) {
        return '<button type="button" class="ca-card" data-q="' + escA(c.q) + '"><span class="ca-card-ic" aria-hidden="true">' + c.ic +
          '</span><span class="ca-card-t"><b>' + c.t + "</b><small>" + esc(c.s) + "</small></span></button>";
      }).join("") + "</div>";
    els.log.appendChild(box);
    els.hero = box;
    box.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest(".ca-card");
      if (!b || busy || locked) return;
      goal("chat_card");
      els.input.value = b.getAttribute("data-q");
      send();
    });
    typeLoop(box.querySelector(".ca-hero-ty span"));
  }

  // ── Условия расчёта чипами (Dribbble: PowerPeak, «AI Workout Builder») ───────────
  // Под ответом с ценой — что можно поменять: срок, страйк (или уровень защиты), колл ⇄ пут.
  // Тап — пересчёт без набора текста: уходит обычным сообщением, тем же путём, что вопрос
  // клиента (воркер видит в нём и срок, и страйк — его проверки срока и страйка не обходятся).
  // Разбираем строку-заголовок ответа: её собирает код воркера (priceWarrant / priceProtection),
  // а не модель, поэтому формат стабилен. Меняется заголовок там — правь шаблоны здесь
  var RE_W = /^\*\*(CALL|PUT) ([\d,]+) · (.+?) · ([^·*\n]+)\*\*$/m;
  // Колл-спред (priceWarrant с потолком): «**Колл-спред 100–150 · актив · срок**»
  var RE_S = /^\*\*Колл-спред ([\d,]+)–([\d,]+) · (.+?) · ([^·*\n]+)\*\*$/m;
  var CAP_S = ["130", "150", "200"];
  var RE_P = /^\*\*Защита капитала · ([^*\n]+)\*\*$/m;
  // Автоколл (priceAutocall): «**Автоколл · актив или корзина · теги условий · срок**»; бумаги корзины —
  // тикерами из строки «• Корзина: …»
  var RE_A = /^\*\*Автоколл · ([^*\n]+)\*\*$/m, RE_A_BK = /^• Корзина: (.+?) — /m;
  var TEN_W = ["6 месяцев", "1 год", "2 года", "3 года"], TEN_P = ["1 год", "2 года", "3 года", "5 лет"];
  var TEN_A = ["1 год", "2 года", "3 года"], BAR_A = ["60", "70", "80"];
  // Дисконтная облигация (priceDiscount): «**Дисконтная облигация · компания · срок**»
  var RE_D = /^\*\*Дисконтная облигация · ([^·*\n]+) · ([^·*\n]+)\*\*$/m;
  var TEN_D = ["1 год", "2 года", "3 года", "4 года", "5 лет"], ISS_D = ["ВЭБ.РФ", "Газпром нефть", "Магнит", "Ростелеком", "Северсталь"];
  var STR_W = ["90", "100", "110", "120"], FLR_P = ["100", "90", "80"];
  // Реверс-конвертибл (priceRevconv): «**Реверс-конвертибл · актив · теги (страйк, цена, купон) · срок**»
  var RE_R = /^\*\*Реверс-конвертибл · ([^*\n]+)\*\*$/m;
  var TEN_R = ["6 месяцев", "1 год", "2 года"], STR_R = ["80", "90", "100"];
  function rcParams(s) {
    var parts = s.split(" · "), p = { kind: "r", asset: tick(parts[0]), tenor: parts[parts.length - 1].trim(), strike: "100", price: "", coupon: "" };
    parts.slice(1, -1).forEach(function (t) {
      var x;
      if ((x = /^страйк ([\d,]+)%$/.exec(t))) p.strike = x[1].replace(",", ".");
      else if ((x = /^цена ([\d,]+)%$/.exec(t))) p.price = x[1];
      else if ((x = /^купон ([\d,]+)%$/.exec(t))) p.coupon = x[1];
    });
    return p;
  }
  function tick(s) { var m = /\(([A-Z0-9.-]{1,12})\)\s*$/.exec(s); return m ? m[1] : s.trim(); }
  function autoParams(text) {
    var m = RE_A.exec(text || "");
    if (!m) return null;
    var parts = m[1].split(" · "), bk = RE_A_BK.exec(text);
    var p = { kind: "a", assets: bk ? bk[1].split(", ").map(tick) : [tick(parts[0])], tenor: parts[parts.length - 1].trim(),
      barrier: "70", cb: "", call: "", price: "", coupon: "", freq: "", per: 4, nc: 0, mem: true };
    parts.slice(1, -1).forEach(function (t) {
      var x;
      if ((x = /^цена ([\d,]+)%$/.exec(t))) p.price = x[1];
      else if ((x = /^купон ([\d,]+)%$/.exec(t))) p.coupon = x[1];
      else if ((x = /^барьер ([\d,]+)%$/.exec(t))) p.barrier = x[1].replace(",", ".");
      else if ((x = /^купонный барьер ([\d,]+)%$/.exec(t))) p.cb = x[1];
      else if ((x = /^отзыв от ([\d,]+)%$/.exec(t))) p.call = x[1];
      else if (t === "купон ежемесячно") { p.freq = t; p.per = 12; }
      else if (t === "купон раз в полгода") { p.freq = t; p.per = 2; }
      else if (t === "купон раз в год") { p.freq = t; p.per = 1; }
      else if ((x = /^без отзыва (\d+) период/.exec(t))) p.nc = +x[1];
      else if (t === "без памяти") p.mem = false;
    });
    return p;
  }
  function askAuto(p) {
    var ncm = Math.round(p.nc * 12 / p.per);
    return "Посчитай автоколл на " + p.assets.join(", ") + " на " + p.tenor +
      (p.coupon ? ", купон " + p.coupon + "% годовых — посчитай цену" : p.price ? ", по цене " + p.price + "% номинала" : "") +
      ", барьер " + pctS(p.barrier) + "%" + (p.cb ? ", купонный барьер " + p.cb + "%" : "") + (p.call ? ", отзыв от " + p.call + "%" : "") +
      (p.freq ? ", " + p.freq : "") + (ncm ? ", первые " + ncm + " " + (ncm === 1 ? "месяц" : ncm < 5 ? "месяца" : "месяцев") + " без отзыва" : "") + (p.mem ? "" : ", без памяти");
  }
  var CHEV_D = '<svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true"><path d="M2 3.5 5 6.5l3-3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function pctS(v) { return String(v).replace(".", ","); }
  function priceParams(text) {
    var m = RE_S.exec(text || "");
    if (m) return { kind: "s", type: "CALL", strike: m[1].replace(",", "."), cap: m[2].replace(",", "."), asset: m[3], tenor: m[4].trim() };
    m = RE_W.exec(text || "");
    if (m) return { kind: "w", type: m[1], strike: m[2].replace(",", "."), asset: m[3], tenor: m[4].trim(), cap: "" };
    m = RE_D.exec(text || "");
    if (m) return { kind: "d", asset: m[1].trim(), tenor: m[2].trim() };
    m = RE_R.exec(text || "");
    if (m) return rcParams(m[1]);
    m = RE_P.exec(text || "");
    if (!m) return autoParams(text);
    var parts = m[1].split(" · "), p = { kind: "p", asset: parts[0], tenor: parts[parts.length - 1].trim(), floor: "100", from: "", cap: "" };
    parts.slice(1, -1).forEach(function (t) {
      var x;
      if ((x = /^защита ([\d,]+)%$/.exec(t))) p.floor = x[1].replace(",", ".");
      else if ((x = /^рост от ([+−-][\d,]+)%$/.exec(t))) p.from = x[1];
      else if ((x = /^до \+([\d,]+)%$/.exec(t))) p.cap = x[1].replace(",", ".");
    });
    return p;
  }
  function askText(p) {
    // Колл-спред — и из ответа с колл-спредом, и из обычного колла, если выбран потолок
    if ((p.kind === "s" || p.kind === "w") && p.cap && !p.nocap) {
      return "Посчитай колл-спред со страйком " + pctS(p.strike) + "% и потолком " + pctS(p.cap) + "% на " + p.asset + " на " + p.tenor;
    }
    if (p.kind === "w" || p.kind === "s") return "Посчитай " + (p.type === "PUT" ? "пут" : "колл") + " со страйком " + pctS(p.strike) + "% на " + p.asset + " на " + p.tenor + (p.nocap ? ", без потолка" : "");
    if (p.kind === "a") return askAuto(p);
    if (p.kind === "d") return "Посчитай дисконтную облигацию на " + p.asset + " на " + p.tenor;
    if (p.kind === "r") return "Посчитай реверс-конвертибл на " + p.asset + " на " + p.tenor + ", страйк " + pctS(p.strike) + "%" +
      (p.coupon ? ", купон " + p.coupon + "% годовых — посчитай цену" : p.price ? ", по цене " + p.price + "% номинала" : "");
    return "Посчитай защиту капитала на " + p.asset + " на " + p.tenor + (p.floor !== "100" ? ", защита " + pctS(p.floor) + "%" : "") +
      (p.from ? ", рост считается от " + p.from + "%" : "") + (p.cap ? ", потолок роста до +" + pctS(p.cap) + "%" : "");
  }
  function paramChips(text) {
    var p = priceParams(text);
    if (!p) return;
    var row = '<span class="ca-pp-k">Пересчитать:</span>';
    // Колл на корзину («… · среднее по корзине: … · …», «… · худшая из корзины: … · …») — без «пут вместо колла»:
    // пута на корзину чат не считает
    var bk = /корзин/.test(p.asset);
    if (p.kind === "w") row += (bk ? "" : '<button type="button" class="ca-chip" data-pp="type">' + (p.type === "PUT" ? "колл вместо пута" : "пут вместо колла") + "</button>") +
      '<button type="button" class="ca-chip" data-pp="strike" aria-expanded="false">страйк ' + pctS(p.strike) + "%" + CHEV_D + "</button>" +
      // Колл на один актив можно пересчитать колл-спредом (пут-спреда и колл-спреда на корзину чат не считает)
      (bk || p.type === "PUT" || +p.strike + 5 > +CAP_S[CAP_S.length - 1] ? "" : '<button type="button" class="ca-chip" data-pp="cap" aria-expanded="false">с потолком' + CHEV_D + "</button>");
    else if (p.kind === "s") row += '<button type="button" class="ca-chip" data-pp="strike" aria-expanded="false">страйк ' + pctS(p.strike) + "%" + CHEV_D + "</button>" +
      '<button type="button" class="ca-chip" data-pp="cap" aria-expanded="false">потолок ' + pctS(p.cap) + "%" + CHEV_D + "</button>" +
      '<button type="button" class="ca-chip" data-pp="nocap">без потолка</button>';
    else if (p.kind === "a") row += '<button type="button" class="ca-chip" data-pp="barrier" aria-expanded="false">барьер ' + pctS(p.barrier) + "%" + CHEV_D + "</button>";
    else if (p.kind === "r") row += '<button type="button" class="ca-chip" data-pp="strike" aria-expanded="false">страйк ' + pctS(p.strike) + "%" + CHEV_D + "</button>";
    else if (p.kind === "d") row += '<button type="button" class="ca-chip" data-pp="asset" aria-expanded="false">' + esc(p.asset) + CHEV_D + "</button>";
    else row += '<button type="button" class="ca-chip" data-pp="floor" aria-expanded="false">защита ' + pctS(p.floor) + "%" + CHEV_D + "</button>";
    row += '<button type="button" class="ca-chip" data-pp="tenor" aria-expanded="false">' + esc(p.tenor) + CHEV_D + "</button>";
    var box = document.createElement("div");
    box.className = "ca-pp";
    box.innerHTML = '<div class="ca-pp-row" role="group" aria-label="Пересчитать с другими условиями">' + row + '</div><div class="ca-pp-opts" hidden></div>';
    box._p = p;
    els.log.appendChild(box);
  }
  function ppAsk(p) {
    if (busy || locked) return;
    goal("chat_chip");
    els.input.value = askText(p);
    send();
  }
  function ppClick(c) {
    var box = c.closest(".ca-pp"), p = box && box._p, k = c.getAttribute("data-pp");
    if (!p || busy || locked) return;
    if (k === "type") { ppAsk(Object.assign({}, p, { type: p.type === "PUT" ? "CALL" : "PUT" })); return; }
    if (k === "nocap") { ppAsk(Object.assign({}, p, { kind: "w", cap: "", nocap: true })); return; }
    var opts = box.querySelector(".ca-pp-opts"), was = c.getAttribute("aria-expanded") === "true";
    [].forEach.call(box.querySelectorAll("[aria-expanded]"), function (x) { x.setAttribute("aria-expanded", "false"); });
    if (was) { opts.hidden = true; return; }
    var list = k === "tenor" ? (p.kind === "w" || p.kind === "s" ? TEN_W : p.kind === "a" ? TEN_A : p.kind === "d" ? TEN_D : p.kind === "r" ? TEN_R : TEN_P) : k === "asset" ? ISS_D : k === "strike" ? (p.kind === "r" ? STR_R : STR_W) : k === "barrier" ? BAR_A : k === "cap" ? CAP_S : FLR_P;
    // У колл-спреда страйк ниже потолка, а потолок выше страйка — хотя бы на 5 п.
    if (p.kind === "s" && k === "strike") list = list.filter(function (v) { return +v <= +p.cap - 5; });
    if (k === "cap") list = list.filter(function (v) { return +v >= +p.strike + 5; });
    var cur = k === "tenor" ? p.tenor : k === "asset" ? p.asset : k === "strike" ? p.strike : k === "barrier" ? p.barrier : k === "cap" ? p.cap : p.floor;
    opts.innerHTML = list.map(function (v) {
      var lbl = k === "tenor" || k === "asset" ? v : (k === "strike" ? "страйк " : k === "barrier" ? "барьер " : k === "cap" ? "потолок " : "защита ") + v + "%";
      return '<button type="button" data-ppv="' + k + ":" + escA(v) + '"' + (v === cur ? ' aria-current="true" disabled' : "") + ">" + esc(lbl) + "</button>";
    }).join("");
    opts.hidden = false;
    c.setAttribute("aria-expanded", "true");
    els.log.scrollTop = els.log.scrollHeight;
  }
  function ppPick(o) {
    var box = o.closest(".ca-pp"), p = box && box._p, v = o.getAttribute("data-ppv"), i = v.indexOf(":");
    if (!p) return;
    var k = v.slice(0, i), val = v.slice(i + 1), q = Object.assign({}, p);
    q[k] = val;
    box.querySelector(".ca-pp-opts").hidden = true;
    ppAsk(q);
  }

  function addMsg(role, text) {
    var d = document.createElement("div");
    d.className = "ca-msg " + (role === "user" ? "u" : "a");
    d.innerHTML = role === "user" ? esc(text) : fmt(text);
    els.log.appendChild(d);
    if (role !== "user" && text) paramChips(text);
    els.log.scrollTop = els.log.scrollHeight;
    return d;
  }

  function showSuggestions() {
    var box = document.createElement("div");
    box.className = "ca-sug";
    suggestions().forEach(function (q) {
      var b = document.createElement("button");
      b.type = "button";
      b.innerHTML = ICON_STAR_XS + esc(q);
      b.addEventListener("click", function () { els.input.value = q; send(); });
      box.appendChild(b);
    });
    els.log.appendChild(box);
    els.sug = box;
    els.log.scrollTop = els.log.scrollHeight;
  }

  // Фразы ожидания: ответ провайдера идёт от ~2 до ~15 c, и статичное «думаю» на такой
  // паузе читается как «зависло». Тексты честные — агент действительно получает каталог
  // продуктов в промпте и отвечает по нему.
  var TYPING_PHASES = [
    { at: 0, text: "думаю" },
    { at: 1800, text: "читаю каталог продуктов" },
    { at: 4500, text: "сверяю параметры выпусков" },
    { at: 8000, text: "формулирую ответ" },
    { at: 12000, text: "почти готово" }
  ];

  function showTyping() {
    var t = document.createElement("div");
    t.className = "ca-typing";
    t.innerHTML = '<span class="tl"><span class="tx">' + TYPING_PHASES[0].text +
                  '</span><span class="cur">▍</span></span><span class="tb"></span>';
    els.log.appendChild(t); els.log.scrollTop = els.log.scrollHeight;

    var tx = t.querySelector(".tx"), t0 = Date.now(), i = 0;
    var timer = setInterval(function () {
      // индикатор убрали (пришёл ответ/ошибка) — сами гасим таймер, без правок в вызовах
      if (!t.parentNode) { clearInterval(timer); return; }
      var next = i + 1;
      if (next >= TYPING_PHASES.length) return;
      if (Date.now() - t0 < TYPING_PHASES[next].at) return;
      i = next;
      tx.style.opacity = "0";
      setTimeout(function () {
        if (!t.parentNode) return;
        tx.textContent = TYPING_PHASES[i].text;
        tx.style.opacity = "1";
      }, 160);
    }, 400);
    return t;
  }

  function fallbackReply() {
    return 'Извините, ассистент сейчас недоступен. Напишите нам в Telegram: ' +
      '<a href="https://t.me/' + CFG.botUser + '" target="_blank" rel="noopener">@' + CFG.botUser + '</a> — менеджер ответит.';
  }

  function regionReply() {
    return 'Чат-ассистент пока доступен не во всех регионах. Но я подключу вас к менеджеру — ' +
      'напишите в Telegram: <a href="https://t.me/' + CFG.botUser + '" target="_blank" rel="noopener">@' + CFG.botUser +
      '</a>, ответим на любой вопрос по продуктам.';
  }

  function showLeadForm() {
    var existing = els.log.querySelector(".ca-lead-contact");
    if (existing) { existing.focus(); els.log.scrollTop = els.log.scrollHeight; return; }
    var box = document.createElement("div");
    box.className = "ca-lead";
    box.innerHTML =
      '<div class="ca-lead-t">Оставьте контакт — менеджер Rumberg свяжется и ответит детально. Диалог с ассистентом приложим.</div>' +
      '<input class="ca-lead-name" placeholder="Имя (необязательно)" aria-label="Имя">' +
      '<input class="ca-lead-contact" placeholder="Telegram, телефон или email" aria-label="Контакт">' +
      '<button class="ca-lead-send" type="button">Отправить заявку</button>';
    els.log.appendChild(box);
    els.log.scrollTop = els.log.scrollHeight;
    var contactEl = box.querySelector(".ca-lead-contact");
    var nameEl = box.querySelector(".ca-lead-name");
    var btn = box.querySelector(".ca-lead-send");
    contactEl.focus();
    btn.addEventListener("click", function () {
      var contact = contactEl.value.trim();
      if (!contact) { contactEl.focus(); return; }
      btn.disabled = true; btn.textContent = "Отправляем…";
      var transcript = msgs.slice(-8).map(function (m) {
        return (m.role === "user" ? "Клиент" : "Ассистент") + ": " + m.content;
      }).join("\n");
      var ref = ""; try { ref = localStorage.getItem("so_ref") || ""; } catch (e) {}
      fetch(CFG.endpoint.replace(/\/chat$/, "/lead"), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: nameEl.value.trim(), contact: contact, product: "Вопрос из AI-чата", url: location.href, chat: transcript, ref: ref })
      })
        .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
        .then(function (d) {
          if (!d || !d.ok) throw 0;
          box.innerHTML = '<div class="ca-lead-ok">Готово! Менеджер Rumberg свяжется с вами. Можно и сразу написать: <a href="https://t.me/' + CFG.botUser + '" target="_blank" rel="noopener">@' + CFG.botUser + '</a></div>';
          goal("chat_lead");
        })
        .catch(function () {
          box.innerHTML = '<div class="ca-lead-ok">Не получилось отправить. Напишите напрямую: <a href="https://t.me/' + CFG.botUser + '" target="_blank" rel="noopener">@' + CFG.botUser + '</a></div>';
        });
    });
  }

  function lockChat() {
    if (locked) return;
    locked = true;
    els.input.disabled = true;
    els.input.placeholder = "Лимит вопросов достигнут";
    els.send.disabled = true;
    var box = document.createElement("div");
    box.className = "ca-lead";
    box.innerHTML =
      '<div class="ca-lead-t">Вы задали максимум вопросов в этом чате. Чтобы продолжить и обсудить детали — свяжитесь с менеджером Rumberg в Telegram.</div>' +
      '<a class="ca-lead-send" style="text-decoration:none;text-align:center;display:block" href="https://t.me/' + CFG.botUser + '" target="_blank" rel="noopener">Написать в Telegram</a>';
    els.log.appendChild(box);
    els.log.scrollTop = els.log.scrollHeight;
    goal("chat_limit");
  }

  function send() {
    if (busy || locked) return;
    var text = els.input.value.trim();
    if (!text) return;
    els.input.value = ""; els.input.style.height = "auto";
    if (els.sug) { els.sug.remove(); els.sug = null; }
    if (els.hero) { els.hero.remove(); els.hero = null; }
    [].forEach.call(els.log.querySelectorAll(".ca-pp-opts"), function (o) { o.hidden = true; });
    [].forEach.call(els.log.querySelectorAll(".ca-chip[aria-expanded]"), function (c) { c.setAttribute("aria-expanded", "false"); });
    msgs.push({ role: "user", content: text });
    saveChat();
    addMsg("user", text);
    goal("chat_send");
    var qCount = msgs.filter(function (m) { return m.role === "user"; }).length;
    busy = true; els.send.disabled = true;
    var typing = showTyping();

    // Демо-режим (только локально): ?chatdemo=blocked — вид для заблокированного региона;
    // ?chatdemo=ok — обычный ответ. Реального обращения к бэкенду не делает.
    var demo = (location.search.match(/[?&]chatdemo=(\w+)/) || [])[1];
    if (demo) {
      setTimeout(function () {
        typing.remove();
        if (demo === "blocked") {
          addMsg("assistant", "").innerHTML = regionReply();
        } else {
          var r = "Кратко: **облигация с защитой капитала** гарантирует возврат не менее заданной доли номинала на погашении и добавляет участие в росте базового актива — риск ограничен. **Автоколл** платит повышенный купон и может досрочно погаситься при росте актива, но защиты номинала обычно нет — риск выше. (демо-ответ)";
          msgs.push({ role: "assistant", content: r }); saveChat(); addMsg("assistant", r);
        }
        busy = false; els.send.disabled = false; if (!window.matchMedia || !matchMedia("(max-width: 860px)").matches) els.input.focus();
        if (qCount >= CFG.msgLimit) lockChat();
      }, 700);
      return;
    }

    // stream — печатать ответ по мере генерации (см. CFG.stream; сейчас выключено).
    // Воркер при stream:false отвечает обычным JSON; различаем ниже по Content-Type.
    var payload = { messages: msgs.slice(-20), stream: !!CFG.stream, page: { title: document.title, url: location.href } };
    // Рабочий стол партнёра (CHAT_SETUP.partner): прикладываем пару входа — воркер
    // проверит её и покажет ассистенту выпуски партнёра. Без пары чат работает как
    // обычно, поэтому отказ localStorage молча игнорируем.
    if (SETUP.partner) {
      try {
        var pid = localStorage.getItem("so_me"), pkey = localStorage.getItem("so_me_key");
        if (pid && pkey) payload.partner = { id: pid, key: pkey };
      } catch (e) {}
    }
    // Гейт квалинвестора пройден — воркер разрешит расчёт CALL/PUT в чате (см. qualOk).
    if (qualOk()) payload.qual = true;
    fetch(CFG.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    })
      .then(function (r) {
        if (!r.ok) return Promise.reject(r.status);
        var ct = r.headers.get("content-type") || "";
        var canStream = r.body && typeof r.body.getReader === "function" && typeof window.TextDecoder === "function";
        if (ct.indexOf("text/event-stream") >= 0 && canStream) return readStream(r, typing);
        return r.json().then(function (data) { handleReply(data, typing); });
      })
      .catch(function () {
        if (typing.parentNode) typing.remove();
        var d = addMsg("assistant", ""); d.innerHTML = fallbackReply();
      })
      .finally(function () { busy = false; els.send.disabled = false; if (!window.matchMedia || !matchMedia("(max-width: 860px)").matches) els.input.focus(); if (qCount >= CFG.msgLimit) lockChat(); });
  }

  /* Обычный (нестримовый) ответ — как было */
  function handleReply(data, typing) {
    if (typing.parentNode) typing.remove();
    var reply = (data && data.reply) ? data.reply : "";
    if (reply) { msgs.push({ role: "assistant", content: reply }); saveChat(); addMsg("assistant", reply); }
    else if (data && data.error === "region_unavailable") { addMsg("assistant", "").innerHTML = regionReply(); }
    else { addMsg("assistant", "").innerHTML = fallbackReply(); }
  }

  /* Достаём кусок текста из события SSE. Воркер пробрасывает поток провайдера как есть
     (без своего JS в петле — так надёжнее), поэтому формат зависит от провайдера:
     deepseek (OpenAI-совместимый) → choices[0].delta.content, Anthropic → delta.text.
     Плюс поддерживаем прежний протокол воркера {"t":…} — на случай другой версии. */
  function sseText(j) {
    if (typeof j.t === "string") return j.t;                                  // прежний протокол
    if (j.delta && typeof j.delta.text === "string") return j.delta.text;     // anthropic
    var c = j.choices && j.choices[0];                                        // openai-совместимый
    if (c && c.delta && typeof c.delta.content === "string") return c.delta.content;
    return "";
  }

  /* Стрим: текст дописываем в пузырь по мере поступления. **жирный** может прийти
     разорванным по кускам, поэтому каждый раз перерисовываем весь накопленный текст. */
  function readStream(r, typing) {
    var reader = r.body.getReader(), dec = new TextDecoder();
    var buf = "", acc = "", bubble = null, errCode = "";

    function handleLine(raw) {
      var line = raw.trim();
      if (line.indexOf("data:") !== 0) return;
      var payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") return;   // конец потока у OpenAI-совместимых
      var j;
      try { j = JSON.parse(payload); } catch (e) { return; }
      if (j.error) { errCode = typeof j.error === "string" ? j.error : "upstream"; return; }
      var piece = sseText(j);
      if (piece) {
        if (!bubble) { if (typing.parentNode) typing.remove(); bubble = addMsg("assistant", ""); }
        acc += piece;
        bubble.innerHTML = fmt(acc);
        els.log.scrollTop = els.log.scrollHeight;
      }
    }

    function finish() {
      if (typing.parentNode) typing.remove();
      if (acc) { msgs.push({ role: "assistant", content: acc }); saveChat(); }
      else if (errCode === "region_unavailable") { addMsg("assistant", "").innerHTML = regionReply(); }
      else { addMsg("assistant", "").innerHTML = fallbackReply(); }
    }

    function pump() {
      return reader.read().then(function (res) {
        if (res.done) { if (buf) handleLine(buf); finish(); return; }
        buf += dec.decode(res.value, { stream: true });
        var lines = buf.split("\n");
        buf = lines.pop();
        lines.forEach(handleLine);
        return pump();
      });
    }
    return pump();
  }

  function build() {
    inject();
    var limOv = parseInt(((location.search.match(/[?&]chatlimit=(\d+)/) || [])[1]) || "0", 10);
    if (limOv > 0) CFG.msgLimit = limOv;  // локальное демо: ?chatlimit=2

    var ICON_STAR_20 = '<svg width="20" height="20" viewBox="0 0 26 26" aria-hidden="true">' +
      '<path d="M13 1 L15.6 10.4 L25 13 L15.6 15.6 L13 25 L10.4 15.6 L1 13 L10.4 10.4 Z" fill="#F06E08"/></svg>';
    var ICON_ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
    var REDUCED = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Вход — строка-вопрос внизу по центру: на десктопе поле с бегущими примерами и кнопка,
    // на телефоне пилюля «Спросить AI» (поле скрыто CSS). Пока панель открыта, строка спрятана.
    var dock = document.createElement("form");
    dock.className = "ca-dock";
    dock.setAttribute("aria-label", "Вопрос AI-ассистенту");
    dock.innerHTML = ICON_STAR_20 + '<span class="ca-dock-tag">AI</span>' +
      '<input class="ca-dock-in" type="text" autocomplete="off" aria-label="Вопрос AI-ассистенту" placeholder="Спросите о продукте, цене или сайте…">' +
      '<span class="ca-dock-lbl"><i>Спросить </i>AI<small>' + CAN_LIST + '</small></span>' +
      '<button class="ca-dock-go" type="submit">Спросить' + ICON_ARROW + '</button>' +
      '<button class="ca-dock-x" type="button" aria-label="Скрыть строку AI" title="Скрыть строку">&times;</button>';
    var dockIn = dock.querySelector(".ca-dock-in");
    document.documentElement.classList.add("ca-dock-pad");

    // Свёрнутая строка (только компьютер): кружок со звездой в правом нижнем углу открывает чат.
    var mini = document.createElement("button");
    mini.type = "button"; mini.className = "ca-mini";
    mini.setAttribute("aria-label", "Открыть AI-ассистента"); mini.title = "AI-ассистент";
    mini.innerHTML = ICON_STAR_20 + '<span class="ca-mini-l" aria-hidden="true"><i>Спросить </i>AI</span>';
    if (!CFG.dockAll && !/^\/(index\.html)?$/.test(location.pathname)) document.documentElement.classList.add("ca-corner");
    function setMin(on) {
      document.documentElement.classList.toggle("ca-min", on);
      try { if (on) localStorage.setItem("so_ai_dock", "min"); else localStorage.removeItem("so_ai_dock"); } catch (e) {}
    }
    try { if (localStorage.getItem("so_ai_dock") === "min") document.documentElement.classList.add("ca-min"); } catch (e) {}

    // Телефон: прятать пилюлю при прокрутке вниз, показывать при прокрутке вверх
    // и у самого низа страницы (там её ничто не перекрывает)
    (function () {
      var mq = window.matchMedia("(max-width: 860px)");
      var lastY = window.scrollY || 0, ticking = false;
      function upd() {
        ticking = false;
        var y = window.scrollY || 0, dy = y - lastY;
        if (!mq.matches) {
          dock.classList.remove("away"); lastY = y;
          // сворачивается после первой прокрутки, раскрывается у самого верха страницы
          var html = document.documentElement, on = html.classList.contains("ca-auto");
          if (!on && y > 120 && document.activeElement !== dockIn) html.classList.add("ca-auto");
          else if (on && y < 24) html.classList.remove("ca-auto");
          return;
        }
        var nearEnd = y + window.innerHeight >= document.documentElement.scrollHeight - 80;
        if (y < 120 || nearEnd || dy < -6) dock.classList.remove("away");
        else if (dy > 6) dock.classList.add("away");
        if (Math.abs(dy) > 6) lastY = y;
      }
      window.addEventListener("scroll", function () {
        if (!ticking) { ticking = true; requestAnimationFrame(upd); }
      }, { passive: true });
    })();

    // Размер окна. Обычный — 360×480 (CSS), развёрнутый — почти весь экран, между ними — как
    // растянули за уголок. Ширина и высота ставятся инлайном и только там, где окно не на весь
    // экран (шире 480 px и не вкладка AI главной), иначе снимаются.
    function sizing(panel) {
      var KEY = "so_chat_sz", W0 = 360, H0 = 480, WMIN = 320, HMIN = 380, GAP = 40;
      var btn = panel.querySelector(".ca-sz"), grip = panel.querySelector(".ca-grip");
      var IC_UP = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M9.5 2.5h4v4M13.5 2.5 9 7M6.5 13.5h-4v-4M2.5 13.5 7 9"/></svg>';
      var IC_DN = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M13 7H9V3M9 7l4.5-4.5M3 9h4v4M7 9l-4.5 4.5"/></svg>';
      var sz = null;
      try { sz = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { sz = null; }
      function allowed() {
        return window.innerWidth > 480 && !document.documentElement.classList.contains("tg-on");
      }
      function maxW() { return Math.max(WMIN, window.innerWidth - GAP); }
      function maxH() { return Math.max(HMIN, window.innerHeight - GAP); }
      function bigW() { return Math.min(760, maxW()); }
      function isBig() { return !!sz && (sz.w > W0 + 8 || sz.h > H0 + 8); }
      function apply() {
        if (!allowed() || !sz) { panel.style.width = ""; panel.style.height = ""; }
        else {
          panel.style.width = Math.max(WMIN, Math.min(sz.w, maxW())) + "px";
          panel.style.height = Math.max(HMIN, Math.min(sz.h, maxH())) + "px";
        }
        var big = isBig();
        btn.innerHTML = big ? IC_DN : IC_UP;
        btn.setAttribute("aria-label", big ? "Вернуть обычный размер окна" : "Развернуть окно");
        btn.title = big ? "Обычный размер" : "Развернуть";
      }
      function save() {
        try { if (sz) localStorage.setItem(KEY, JSON.stringify(sz)); else localStorage.removeItem(KEY); } catch (e) {}
      }
      btn.addEventListener("click", function () {
        if (isBig()) { sz = null; goal("chat_size_small"); }
        else { sz = { w: bigW(), h: maxH() }; goal("chat_size_big"); }
        save(); apply();
      });
      // Уголок: окно прижато справа и снизу, поэтому тянем влево-вверх — ширина и высота растут.
      grip.addEventListener("pointerdown", function (e) {
        if (!allowed() || e.button > 0) return;
        e.preventDefault();
        var r = panel.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
        panel.classList.add("sizing");
        try { grip.setPointerCapture(e.pointerId); } catch (er) {}
        function mv(ev) {
          sz = {
            w: Math.round(Math.max(WMIN, Math.min(maxW(), r.width + (x0 - ev.clientX)))),
            h: Math.round(Math.max(HMIN, Math.min(maxH(), r.height + (y0 - ev.clientY))))
          };
          apply();
        }
        function up() {
          grip.removeEventListener("pointermove", mv);
          grip.removeEventListener("pointerup", up);
          grip.removeEventListener("pointercancel", up);
          panel.classList.remove("sizing");
          if (sz && sz.w <= W0 + 8 && sz.h <= H0 + 8) sz = null;   // дотянули до исходного — это и есть обычный
          save(); apply(); goal("chat_size_drag");
        }
        grip.addEventListener("pointermove", mv);
        grip.addEventListener("pointerup", up);
        grip.addEventListener("pointercancel", up);
      });
      // Двойной щелчок по уголку — вернуть обычный размер.
      grip.addEventListener("dblclick", function () { sz = null; save(); apply(); });
      var t = 0;
      window.addEventListener("resize", function () { clearTimeout(t); t = setTimeout(apply, 120); });
      apply();
      return apply;
    }
    var szApply = null;

    var panel = document.createElement("div");
    panel.className = "ca-panel"; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "AI-ассистент");
    panel.innerHTML =
      '<div class="ca-head">' +
        '<span class="ca-ava">' + ICON_STAR_SM + '</span>' +
        '<div><div class="ca-ttl-row"><span class="ca-ttl">AI-ассистент</span></div>' +
        '<div class="ca-sub">Rumberg · структурные продукты</div></div>' +
        '<button class="ca-sz" type="button" aria-label="Развернуть окно" title="Развернуть"></button>' +
        '<button class="ca-x" aria-label="Закрыть">&times;</button></div>' +
      '<div class="ca-grip" aria-hidden="true" title="Потяните, чтобы изменить размер"></div>' +
      '<div class="ca-log" role="log" aria-live="polite" aria-label="Диалог с ассистентом"></div>' +
      '<div class="ca-foot">' +
        (SETUP.desk ? "" : '<button class="ca-discuss" type="button">' + ICON_CHAT + 'Обсудить с Румбергом</button>') +
        '<div class="ca-row">' +
        '<textarea class="ca-in" rows="1" placeholder="Спросите про продукт…" aria-label="Сообщение"></textarea>' +
        '<button class="ca-send" aria-label="Отправить">' + ICON_SEND + '</button>' +
      '</div><div class="ca-note">Отвечает ИИ — может ошибаться · Не является индивидуальной инвестиционной рекомендацией</div></div>';

    document.body.appendChild(dock);
    document.body.appendChild(mini);
    document.body.appendChild(panel);

    els.log = panel.querySelector(".ca-log");
    els.input = panel.querySelector(".ca-in");
    els.send = panel.querySelector(".ca-send");

    var opened = false, PH = window.matchMedia ? matchMedia("(max-width: 860px)") : { matches: false };
    function open() {
      if (szApply) szApply();
      panel.classList.add("on"); dock.classList.add("hide"); mini.classList.add("hide");
      if (qualOk()) els.input.placeholder = "Ваш вопрос…";   // длинная подсказка на телефоне рвалась в две строки
      if (!opened && !msgs.length && heroMode()) {
        opened = true;
        showHero();
        goal("chat_open");
      }
      if (!opened) {
        opened = true;
        addMsg("assistant", greeting());
        // Оговорка про CALL/PUT — ЗДЕСЬ, а не на заставке: второй репликой, тише первой.
        var note = priceNote();
        if (note) addMsg("assistant", note).classList.add("n");
        if (msgs.length) {
          // Восстанавливаем диалог, начатый на другой странице (sessionStorage)
          msgs.forEach(function (m) { addMsg(m.role, m.content); });
          if (msgs.filter(function (m) { return m.role === "user"; }).length >= CFG.msgLimit) lockChat();
        } else {
          showSuggestions();
        }
        goal("chat_open");
      }
      // На телефоне курсор в поле не ставим: клавиатура выезжала сама и закрывала ответ
      if (!PH.matches) setTimeout(function () { if (!els.hero) els.input.focus(); }, 150);
      // Телефон: системный «назад» закрывает чат, а не уводит со страницы. На главной с вкладками
      // это делает tabs.js своей записью истории
      if (PH.matches && !document.documentElement.classList.contains("tg-on") && !(history.state || {}).chat) {
        try { history.pushState(Object.assign({}, history.state || {}, { chat: 1 }), ""); } catch (e) {}
      }
      kb();
    }
    function shut() { panel.classList.remove("on"); dock.classList.remove("hide"); mini.classList.remove("hide"); kb(); }
    function close() {
      var was = panel.classList.contains("on"); shut();
      if (was && (history.state || {}).chat) history.back();
    }
    window.addEventListener("popstate", function (e) {
      if (panel.classList.contains("on") && !document.documentElement.classList.contains("tg-on") && !(e.state || {}).chat) { shut(); e.stopImmediatePropagation(); }
    }, true);

    // Клавиатура телефона. Окно чата прикреплено к нижнему краю страницы, а клавиатура ложится
    // поверх него: поле ввода уходило под неё, и браузер сдвигал весь экран. Пока она открыта,
    // окно занимает ровно видимую часть экрана; «Обсудить» и оговорка на это время убраны —
    // место отдано переписке
    function kb() {
      var vv = window.visualViewport; if (!vv) return;
      var on = PH.matches && panel.classList.contains("on") && vv.scale < 1.1 && window.innerHeight - vv.height > 140;
      panel.classList.toggle("kb", on);
      ["top", "bottom", "height", "max-height"].forEach(function (k) { panel.style.removeProperty(k); });
      if (!on) { if (szApply) szApply(); return; }
      panel.style.setProperty("top", Math.round(vv.offsetTop) + "px", "important");
      panel.style.setProperty("bottom", "auto", "important");
      panel.style.setProperty("height", Math.round(vv.height) + "px", "important");
      panel.style.setProperty("max-height", "none", "important");
      els.log.scrollTop = els.log.scrollHeight;
    }
    if (window.visualViewport) { visualViewport.addEventListener("resize", kb); visualViewport.addEventListener("scroll", kb); }

    // Открыть чат и сразу задать вопрос (Enter в строке, кнопки-примеры): работа делом, не обещанием.
    function ask(text) {
      open();
      if (busy || locked) return;
      els.input.value = text;
      send();
    }

    dock.addEventListener("submit", function (e) {
      e.preventDefault();
      var t = dockIn.value.trim();
      dockIn.value = "";
      goal(t ? "chat_dock_ask" : "chat_dock_open");
      if (t) ask(t); else open();
    });
    // На телефоне строка — пилюля без поля: тап по ней открывает чат; на десктопе клик по
    // пустому месту строки ставит курсор в поле.
    dock.querySelector(".ca-dock-x").addEventListener("click", function (e) {
      e.stopPropagation();
      setMin(true); goal("chat_dock_hide");
      mini.focus();
    });
    mini.addEventListener("click", function () { goal("chat_mini_open"); open(); });
    dock.addEventListener("click", function (e) {
      if (e.target === dockIn || (e.target.closest && e.target.closest(".ca-dock-go"))) return;
      if (getComputedStyle(dockIn).display === "none") { goal("chat_dock_open"); open(); }
      else dockIn.focus();
    });
    panel.querySelector(".ca-x").addEventListener("click", close);
    szApply = sizing(panel);
    var disc = panel.querySelector(".ca-discuss");
    if (disc) disc.addEventListener("click", showLeadForm);
    els.send.addEventListener("click", send);
    els.log.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a.ca-op");
      if (a) goal(a.hasAttribute("data-pdf") ? "chat_onepager" : "chat_card");
      var c = e.target.closest && e.target.closest("[data-pp]");
      if (c) ppClick(c);
      var o = e.target.closest && e.target.closest("[data-ppv]");
      if (o) ppPick(o);
    });
    els.input.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
    });
    els.input.addEventListener("input", function () {
      els.input.style.height = "auto";
      els.input.style.height = Math.min(els.input.scrollHeight, 96) + "px";
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && panel.classList.contains("on")) close(); });

    window.Chat = { open: open, close: close, ask: ask };

    // Примеры вопросов «печатаются» в подсказке поля — три умения подряд, два круга, потом
    // поле успокаивается. Пока поле в фокусе или в нём текст — не трогаем. При reduced-motion
    // и на телефоне (поле скрыто) — ничего не печатаем.
    function runDockPrompts() {
      if (REDUCED) return;
      var list = suggestions(), round = 0, idx = 0;
      var STATIC = dockIn.placeholder;
      function idle() { return document.activeElement === dockIn || dockIn.value; }
      function next() {
        if (!dockIn.isConnected) return;
        if (getComputedStyle(dockIn).display === "none") { setTimeout(next, 1500); return; }
        if (idle()) { setTimeout(next, 1200); return; }
        if (round >= 2) { dockIn.placeholder = STATIC; return; }
        var text = list[idx], i = 0;
        (function step() {
          if (!dockIn.isConnected) return;
          if (idle()) { dockIn.placeholder = STATIC; setTimeout(next, 1200); return; }
          dockIn.placeholder = text.slice(0, ++i);
          if (i < text.length) setTimeout(step, 34 + Math.random() * 30);
          else setTimeout(function () {
            idx = (idx + 1) % list.length; if (idx === 0) round++;
            next();
          }, 2300);
        })();
      }
      setTimeout(next, 1400);
    }

    runDockPrompts();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
  else build();
})();
