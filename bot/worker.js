// Cloudflare Worker: заявки с сайта + Telegram-бот → лиды в Telegram менеджеру/группе продаж.
//
// Секреты (задаются командой `wrangler secret put ...`, В КОД НЕ ПОПАДАЮТ):
//   BOT_TOKEN         — токен бота от @BotFather
//   CHAT_ID           — id чата/группы продаж, куда падают заявки (напр. -1001234567890)
//   WEBHOOK_SECRET    — (опц.) секрет вебхука Telegram; если задан — проверяется заголовок
//   ALLOW_ORIGIN      — (опц.) домен сайта для CORS, напр. https://invest.rumberg.ru. По умолчанию "*"
//   CHAT_PROVIDER     — (опц.) провайдер ИИ для /chat: "yandex" (по умолчанию), "deepseek" или "claude".
//   DEEPSEEK_API_KEY  — (deepseek) ключ platform.deepseek.com. DEEPSEEK_MODEL — по умолчанию "deepseek-chat".
//   YANDEX_API_KEY    — (yandex) API-ключ сервисного аккаунта Yandex Cloud (роль ai.languageModels.user).
//   YANDEX_FOLDER_ID  — (yandex) идентификатор каталога (folder) в Yandex Cloud.
//   YANDEX_MODEL      — (опц.) модель Yandex, по умолчанию "yandexgpt/latest" (последняя Pro); напр. "yandexgpt/rc".
//   ANTHROPIC_API_KEY — (claude, запасной) ключ Claude API. Нужен только при CHAT_PROVIDER=claude.
//   CHAT_MODEL        — (опц.) модель Claude, по умолчанию claude-haiku-4-5.
//   CHAT_RATE_LIMIT   — (опц.) биндинг Rate Limiting (Worker → Settings → Bindings → Rate limiting)
//                        для антиспама на /chat, /lead и расчётах: 50 запросов / 60 сек с адреса посетителя
//                        (wrangler.toml). Адрес — clientIp(): за нашим nginx берётся X-Real-IP. При превышении — 429.
//   PROXY_IPS         — (опц.) адреса нашего сервера через запятую (IPv4 и IPv6), с которых воркер верит X-Real-IP.
//                        По умолчанию — VPS invest.rumberg.ru (PROXY_IPS_DEF).
//   CHAT_LOG_CHAT_ID  — (опц.) id TG-чата/канала для лога вопросов AI-чата (без контактов:
//                        вопрос/ответ/страница). Не задан — лог не ведётся.
//   CHAT_BLOCKED_COUNTRIES — (опц.) страны (ISO-2, через запятую), где AI-чат отключён. По умолчанию ПУСТО
//                            (открыто для всех). Чтобы ограничить — задай "RU" или "RU,BY": тем клиентам
//                            /chat вернёт region_unavailable, и виджет предложит Telegram.
//   PRICER_MCP_URL    — (опц.) адрес MCP-сервера прайсера (…/mcp): включает расчёт варрантов в чате.
//   PRICER_MCP_KEY    — (опц., секрет) bearer-ключ к нему. Без обеих переменных расчёта нет.
//
//   --- админка сейлзов (добавление продуктов на сайт) ---
//   SALES_KEYS      — персональные ключи сейлзов: "andrey:ключ1,polina:ключ2" (секрет)
//   ADMIN_CHAT_ID   — личный chat_id Руслана (модератора) — карточки на аппрув идут сюда, не в группу
//   GITHUB_TOKEN    — fine-grained токен ТОЛЬКО на этот репозиторий, права Contents: Read and write (секрет)
//   GITHUB_REPO     — напр. "partner-rum/public_products"; GITHUB_BRANCH — по умолчанию "main"
//   WEBHOOK_SECRET  — ОБЯЗАТЕЛЕН для кнопок ✅/❌: без него /tg не защищён от поддельных approve
//
//   --- утренний пост (статья аналитика → новости + продукты дня) ---
//   ANALYST_CHAT_ID — (опц.) chat_id доверенных отправителей статьи, МОЖНО НЕСКОЛЬКО через
//                     запятую ("123,456"). Их длинные сообщения (≥600 знаков) в личке бота
//                     считаются утренней статьёй; готовый пост возвращается ОТПРАВИТЕЛЮ,
//                     он сам публикует его в канал (копипастой). Руслан (ADMIN_CHAT_ID)
//                     может слать статью и сам. Свой chat_id каждый узнаёт командой /id.
//   CHANNEL_ID      — (опц.) канал для кнопки «📢 В канал» у утреннего поста: "@имя_канала"
//                     или -100…-id. Бот должен быть админом канала с правом публикации.
//                     Не задан — кнопки нет, публикация копипастой как раньше.
//
// Маршруты:
//   POST /lead   — форма-заявка с сайта  → сообщение в CHAT_ID
//   POST /chat   — сообщение чат-ассистента → Claude API → ответ обратно на сайт
//   POST /pq     — расчёт из чата по id (для one-pager под запрос прайсинга, onepager.html?pq=)
//   POST /calcs  — история расчётов из чата для UI рыночных данных, по ключу из /calcskey
//   POST /submit — админка сейлзов: продукт → карточка с кнопками ✅/❌ в ADMIN_CHAT_ID
//   POST /tg     — вебхук Telegram: callback-кнопки модерации (✅ публикует коммитом в GitHub),
//                  /start <id> приветствует клиента и шлёт лид в CHAT_ID, прочее пересылает в CHAT_ID;
//                  длинный текст от ADMIN/ANALYST — утренняя статья → сжатый пост Руслану
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const cors = {
      "Access-Control-Allow-Origin": env.ALLOW_ORIGIN || "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });

    if (url.pathname === "/lead" && request.method === "POST") return handleLead(request, env, cors);
    if (url.pathname === "/click" && request.method === "POST") return handleClick(request, env, cors);
    if (url.pathname === "/hit" && request.method === "POST") return handleHit(request, env, cors);
    if (url.pathname === "/stats" && request.method === "POST") return handleStats(request, env, cors);
    if (url.pathname === "/picks" && request.method === "POST") return handlePicks(request, env, cors);
    if (url.pathname === "/boss" && request.method === "POST") return handleBoss(request, env, cors);
    if (url.pathname === "/calcs" && request.method === "POST") return handleCalcs(request, env, cors);
    if (url.pathname === "/act" && request.method === "POST") return handleAct(request, env, cors);
    if (url.pathname === "/chat" && request.method === "POST") return handleChat(request, env, cors, ctx);
    if (url.pathname === "/pq" && request.method === "POST") return handlePricedQuote(request, env, cors);
    if (url.pathname === "/submit" && request.method === "POST") return handleSubmit(request, env, cors, ctx);
    if (url.pathname === "/tg" && request.method === "POST") return handleTelegram(request, env, ctx);

    return new Response("OK", { status: 200, headers: cors });
  },

  // Cron Triggers (расписание задаётся в Cloudflare → Workers → Triggers → Cron).
  // Ежедневно генерим 3 короткие идеи постов для канала агентов и шлём Руслану в личку.
  async scheduled(event, env, ctx) {
    // Будни 10:00 МСК: если утренняя статья ещё не приходила — напоминание Руслану.
    // Сам пост собирается не по крону, а в момент, когда статья прилетает боту.
    ctx.waitUntil(morningCron(env).catch(() => {}));
  },
};

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function tg(env, method, body) {
  return fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}


function json(obj, status, cors) {
  return new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", ...(cors || {}) } });
}

// --- Заявка с сайта ---
async function handleLead(request, env, cors) {
  // Заявки в группу продаж мог отправлять КТО УГОДНО: у /lead, в отличие от
  // /click, /chat и /submit, не было ни проверки origin, ни лимита. Адрес
  // воркера лежит в публичном репозитории, так что группу можно было залить
  // мусором одним скриптом (проверено 08.09.2026: запрос с origin
  // https://example.org дошёл до Telegram и ответил ok).
  //
  // Про честность защиты: проверка origin отсекает только чужие САЙТЫ — их
  // браузерный JS отбивается ещё на preflight. Скрипт подставит любой заголовок,
  // поэтому от потока спасает не она, а лимит по IP. Держим и то и другое.
  const origin = request.headers.get("Origin") || "";
  if (env.ALLOW_ORIGIN && env.ALLOW_ORIGIN !== "*" && origin && origin !== env.ALLOW_ORIGIN) {
    return json({ ok: false, error: "forbidden_origin" }, 403, cors);
  }
  // Лимит — на том же биндинге, что у чата (новых заводить не нужно), но со
  // СВОИМ ключом: иначе разговор с ассистентом съедал бы квоту заявки, а именно
  // заявка — то, что терять нельзя. Биндинга нет — шаг пропускается, как в /chat.
  if (env.CHAT_RATE_LIMIT) {
    const ip = clientIp(request, env);
    try {
      const rl = await env.CHAT_RATE_LIMIT.limit({ key: "lead:" + ip });
      if (rl && rl.success === false) return json({ ok: false, error: "rate_limited" }, 429, cors);
    } catch (e) { /* биндинг недоступен — не блокируем: заявка важнее защиты */ }
  }
  let data;
  try { data = await request.json(); } catch { return json({ ok: false, error: "bad_json" }, 400, cors); }

  const name = String(data.name || "").trim().slice(0, 200);
  const contact = String(data.contact || "").trim().slice(0, 200);
  const product = String(data.product || "").trim().slice(0, 300);
  const segment = String(data.segment || "").trim().slice(0, 100);
  const page = String(data.url || "").trim().slice(0, 500);
  const chat = String(data.chat || "").trim().slice(0, 1500);
  const ref = String(data.ref || "").trim().slice(0, 60);
  if (!contact) return json({ ok: false, error: "no_contact" }, 422, cors);

  const text =
    "🟠 <b>Заявка с сайта</b>\n" +
    (ref ? "Сейлз: " + esc(ref) + "\n" : "") +
    (product ? "Продукт: " + esc(product) + "\n" : "") +
    (segment ? "Категория: " + esc(segment) + "\n" : "") +
    (name ? "Имя: " + esc(name) + "\n" : "") +
    "Контакт: " + esc(contact) +
    (page ? "\nСтраница: " + esc(page) : "") +
    (chat ? "\n\n<b>Диалог с ассистентом:</b>\n" + esc(chat) : "");

  const r = await tg(env, "sendMessage", {
    chat_id: env.CHAT_ID, text, parse_mode: "HTML", disable_web_page_preview: true,
  });
  if (!r.ok) return json({ ok: false, error: "telegram_failed" }, 502, cors);
  // Заявка попадает и в кабинет агента — под тем же ключом продукта, что и открытия,
  // чтобы в таблице «открыли 12 раз, заявка 1» стояло одной строкой. Ошибку учёта
  // глотаем: заявка уже ушла сейлзам, ронять ответ из-за статистики нельзя.
  await recordHit(env, ref.toLowerCase(), productFromUrl(page), "lead");
  return json({ ok: true }, 200, cors);
}

// --- Отбивка о клике по кнопке (напр. «Telegram-группа» в шапке) ---
// Фронт шлёт navigator.sendBeacon; тело — text/plain JSON. Уведомление идёт
// Руслану в личку (ADMIN_CHAT_ID), при отсутствии — в группу (CHAT_ID).
async function handleClick(request, env, cors) {
  // Только с нашего сайта (если ALLOW_ORIGIN задан) — защита от постороннего спама.
  const origin = request.headers.get("Origin");
  if (env.ALLOW_ORIGIN && env.ALLOW_ORIGIN !== "*" && origin && origin !== env.ALLOW_ORIGIN) {
    return json({ ok: false, error: "forbidden_origin" }, 403, cors);
  }
  let data = {};
  try { data = await request.json(); } catch {}
  const label = String(data.label || "Telegram-группа").trim().slice(0, 80);
  const ref = String(data.ref || "").trim().slice(0, 60);
  const page = String(data.url || "").trim().slice(0, 300);
  const ua = String(data.ua || "").trim().slice(0, 200);
  const country = request.headers.get("cf-ipcountry") || "";

  const text =
    "🔵 <b>Клик по кнопке «" + esc(label) + "»</b>\n" +
    (ref ? "Сейлз: " + esc(ref) + "\n" : "") +
    (page ? "Страница: " + esc(page) + "\n" : "") +
    (country ? "Страна: " + esc(country) + "\n" : "") +
    (ua ? "Устройство: " + esc(ua) : "");

  const chatId = env.ADMIN_CHAT_ID || env.CHAT_ID;
  if (chatId) {
    await tg(env, "sendMessage", { chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true });
  }
  return json({ ok: true }, 200, cors);
}



// Продукт по адресу страницы. ОДНО правило на две стороны: так же его считает
// маячок в metrika.js — иначе открытия и заявки лягут под разными ключами
// и в таблице кабинета не сойдутся в одну строку.
//   instrument.html?id=X -> X      offerings.html#X -> X
//   p/X.html             -> X      прочее           -> имя страницы
function productFromUrl(u) {
  let path = "", query = "", hash = "";
  try {
    const url = new URL(String(u || ""), SHELL_BASE);
    path = url.pathname; query = url.search; hash = url.hash;
  } catch (e) { return ""; }
  const byId = query.match(/[?&]id=([\w.-]{1,60})/);
  if (byId) return byId[1];
  const shell = path.match(/\/p\/([\w.-]{1,60})\.html$/);
  if (shell) return shell[1];
  if (/offerings\.html$/.test(path) && hash.length > 1) return hash.slice(1).slice(0, 60);
  const page = (path.split("/").pop() || "").replace(/\.html$/, "");
  return page || "index";
}

// ============================ КАБИНЕТ АГЕНТА ================================
// Зачем: у агента не было СВОИХ цифр. Метка ?ref= уходила в Метрику, которую он
// не видит, — то есть работа по персональным ссылкам была для него слепой.
// Кабинет показывает: сколько раз открывали его ссылки, какие продукты смотрели,
// какие заявки пришли. Это единственная причина заходить на витрину ежедневно,
// не связанная с нашим контентом.
//
// Что храним: МЕТКА + ПРОДУКТ + ВРЕМЯ. Ни IP, ни user-agent, ни чего-либо, по чему
// можно узнать конкретного человека, — открытие ссылки не должно превращаться
// в слежку за клиентом. Агент видит «ссылку открыли», а не «кто открыл».
//
// Как храним: ключ на событие, полезная нагрузка в metadata. Тогда весь период
// читается ОДНИМ list() — без отдельного get на каждое событие. Счётчик одним
// ключом не годится: KV разрешает запись в ключ примерно раз в секунду, и
// одновременные открытия затирали бы друг друга.
const HIT_TTL = 90 * 24 * 3600;   // события живут 90 дней, дальше KV чистит сам
const HIT_PAGES = 12;             // потолок страниц list() за один запрос статистики
// Типы события. «Открытие» — первый заход по ссылке за визит, это и есть ответ на
// вопрос «сколько раз открывали мою ссылку». «Просмотр» — следующий продукт, который
// человек посмотрел в том же визите: считать его вторым открытием было бы враньём,
// а выбрасывать жалко — именно он говорит, чем клиент заинтересовался.
const HIT_KINDS = new Set(["open", "view", "lead"]);
// ЧТО агент делал на столе. Сам факт захода пишет recordDeskVisit (deskhit:) —
// здесь только действия внутри. Список закрытый: из него собирается журнал у
// владельца, и произвольные строки со страницы были бы мусором в отчёте.
const ACT_KINDS = new Set(["picks", "ask", "params", "passport", "product", "board", "sort"]);
const ACT_LABEL = {
  picks: "подборка под него", ask: "вопрос ассистенту",
  params: "смотрел параметры выпуска", passport: "открыл паспорт выпуска",
  product: "открыл продукт с доски", board: "перешёл на доску",
  sort: "менял сортировку",
};

// ДВА РАЗНЫХ СЕКРЕТА, и это важно:
//   SALES_KEYS   — свои сейлзы. Открывает АДМИНКУ (подача продуктов на модерацию).
//   PARTNER_KEYS — внешние партнёры. Открывает ТОЛЬКО рабочий стол, не админку.
// Формат обоих одинаков: "andrey:ключ1,polina:ключ2"; имя = метка ?ref=.
// Зачем разделять: партнёр с ключом от админки мог бы подавать продукты и (с
// 26.08.2026 сделки пишутся из админки напрямую) вписывать себе вознаграждение.
// Ключ партнёра открывает ТОЛЬКО стол — /submit отвечает ему 403 (есть тест).
function keyPairs(raw) {
  const out = [];
  for (const pair of String(raw || "").split(",")) {
    const i = pair.indexOf(":");
    if (i > 0) out.push([pair.slice(0, i).trim().toLowerCase(), pair.slice(i + 1).trim()]);
  }
  return out;
}

// Метки, которые мы вообще знаем: по ним копятся открытия ссылок.
function knownRefs(env) {
  return keyPairs(env.PARTNER_KEYS).concat(keyPairs(env.SALES_KEYS)).map(function (x) { return x[0]; });
}
function salesNames(env) { return knownRefs(env); }

// Реестр партнёров: метка существует, если у неё есть реквизиты (pinfo:<метка>
// в KV — заводятся заявкой из админки или командой /partner) ИЛИ ключ входа в
// PARTNER_KEYS. Ключи — только про вход на стол; сделки, подборка и чат от них
// не зависят. Раньше реестром были одни ключи, и партнёр «появлялся» лишь после
// ручной правки секрета в Cloudflare — теперь его заводит сейлз через админку.
// Кэш реестра в изоляте нужен ровно одному месту — recordHit, который зовётся на
// КАЖДОЕ открытие ссылки. Пути админки и бота ходят с fresh=true: сброс кэша
// (pinfoInvalidate) работает только в СВОЁМ изоляте, а вебхук ✅ и запрос сейлза
// почти всегда попадают в разные — без fresh сейлз до 30 с получал бы «партнёра
// нет в списке» сразу после одобрения.
let PREFS = { at: 0, refs: [] };
function pinfoInvalidate() { PREFS = { at: 0, refs: [] }; }

async function partnerRefs(env, fresh) {
  const now = Date.now();
  if (!fresh && PREFS.at && now - PREFS.at < 30000) return PREFS.refs;
  const set = new Set(keyPairs(env.PARTNER_KEYS).map(function (x) { return x[0]; }));
  if (env.POST_KV) {
    try {
      let cursor = null;
      do {
        const r = await env.POST_KV.list({ prefix: "pinfo:", limit: 1000, cursor: cursor || undefined });
        for (const k of r.keys) set.add(k.name.slice(6));
        cursor = r.list_complete ? null : r.cursor;
      } while (cursor);
    } catch (e) { return [...set]; }   // сбой чтения не кэшируем
  }
  PREFS = { at: now, refs: [...set] };
  return PREFS.refs;
}

// ---------- КЛЮЧИ ВХОДА В РАБОЧИЙ СТОЛ ----------
// Раньше пара «метка:ключ» жила ТОЛЬКО в секрете PARTNER_KEYS, и завести партнёра
// без похода Руслана в Cloudflare было нельзя. Теперь ключ выдаётся сам при ✅ и
// показывается ОДИН раз: Руслану в карточке, сейлзу в админке.
// Хранение — ОДНА запись `pkey:<метка>`: хэш живёт вечно, а сам ключ лежит рядом
// в поле `show` только до забора (и не дольше KEY_SHOW_TTL). Двумя записями
// (хэш отдельно, ключ отдельно) двойное ✅ могло записать хэш от одного ключа, а
// показать другой — партнёр получал бы «ключ не подошёл» без всякой диагностики.
// Срок показа продублирован в metadata: список партнёров тогда собирается одним
// list, без чтения значений (а значит и без открытых ключей в памяти воркера).
// Старый секрет PARTNER_KEYS остаётся рабочим: deskLogin проверяет оба источника.
const KEY_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";   // без похожих 0/o/1/l/i
const KEY_SHOW_TTL = 172800;      // 2 суток на забрать: дальше проще перевыпустить
const KEY_REPEAT_TTL = 900;       // 15 минут на повтор, если ответ не доехал
// Формат ключа — чтобы отсеивать мусор ДО похода в KV (вход открыт всему интернету)
const KEY_SHAPE = /^[a-hj-km-np-z2-9]{5}(-[a-hj-km-np-z2-9]{5}){3}$/;
const REF_SHAPE = /^[a-z0-9][a-z0-9._-]{0,39}$/;

function makeDeskKey() {
  const out = [];
  // Отбрасываем хвост диапазона: иначе первые буквы алфавита выпадали бы чаще.
  const limit = 256 - (256 % KEY_ALPHABET.length);
  while (out.length < 20) {
    const b = new Uint8Array(24);
    crypto.getRandomValues(b);
    for (const x of b) {
      if (x >= limit || out.length >= 20) continue;
      out.push(KEY_ALPHABET[x % KEY_ALPHABET.length]);
    }
  }
  return out.join("").replace(/(.{5})(?=.)/g, "$1-");     // xxxxx-xxxxx-xxxxx-xxxxx
}

async function keyHash(ref, key) {
  const data = new TextEncoder().encode("rumberg:" + ref + ":" + key);
  const h = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(h)].map(function (x) { return x.toString(16).padStart(2, "0"); }).join("");
}
// Сравнение хэшей за постоянное время — привычка, а не паранойя: обычный === на
// секрете подсказывает длину общего префикса.
function safeEq(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// Выдать (или перевыпустить) ключ. Одна запись: хэш + сам ключ до забора.
// Перевыпуск затирает прежний хэш, то есть старый ключ перестаёт пускать (в KV
// чтение может отдавать прежнее значение ещё до минуты — это не «мгновенно»).
async function issueDeskKey(env, ref, by) {
  const key = makeDeskKey();
  const until = Date.now() + KEY_SHOW_TTL * 1000;
  await env.POST_KV.put("pkey:" + ref, JSON.stringify({
    h: await keyHash(ref, key), ts: Date.now(), by: by || "", show: key, until: until,
  }), { metadata: { until: until } });
  return key;
}

// Забрать выданный ключ. Первый показ не стирает его сразу, а сокращает срок до
// KEY_REPEAT_TTL: оборвись ответ на пути к браузеру — ключ был бы потерян совсем
// (в KV только хэш), и сейлзу пришлось бы просить перевыпуск, не понимая почему.
async function takeDeskKey(env, ref, by) {
  const rec = await env.POST_KV.get("pkey:" + ref, "json");
  if (!rec) return { error: "no_key" };
  if (!rec.show || !rec.until || rec.until < Date.now()) return { error: "key_gone" };
  const first = !rec.by_shown;
  const until = Math.min(rec.until, Date.now() + KEY_REPEAT_TTL * 1000);
  try {
    await env.POST_KV.put("pkey:" + ref, JSON.stringify({
      h: rec.h, ts: rec.ts, by: rec.by, show: rec.show, until: until, by_shown: by || rec.by_shown || "?",
    }), { metadata: { until: until, taken: true } });   // taken — для сводного кабинета
  } catch (e) { /* пометку не записали — ключ всё равно отдаём */ }
  return { key: rec.show, first: first };
}

// ── Ключи админки, выданные ботом (/adminkey) ──
// SALES_KEYS — секрет Cloudflare: прочитать его нельзя, только перезаписать
// целиком, поэтому нового сотрудника туда не добавить, не зная чужих ключей.
// Здесь ключ живёт ХЭШЕМ в KV `akey:<имя>` (сам ключ видит только Руслан в
// ответе бота), а права задаёт роль: «talks» — только вкладка «Выступление»
// (маркетинг), «all» — как у сейлза. Роль talks нужна не для красоты: с ключом
// сейлза сделки партнёров пишутся без одобрения.
const ADMIN_SCOPES = {
  talks: ["talk", "talk_rm", "req_status", "withdraw", "whoami"],
  all: null,
};
const ADMIN_SCOPE_RU = { talks: "только «Выступление»", all: "как у сейлза — все вкладки" };

async function adminKeyIssue(env, name, scope) {
  const key = makeDeskKey();
  const h = await keyHash("admin/" + name, key);
  // Хэш и роль — в metadata: поиск ключа обходится одним list, без get на запись
  await env.POST_KV.put("akey:" + name, JSON.stringify({ h, scope, ts: Date.now() }), { metadata: { h, scope, ts: Date.now() } });
  return key;
}

// Ключ из формы → { name, scope } или null. Мусор отсекаем по форме ключа ДО
// похода в KV: /submit открыт всему интернету.
async function adminKeyFind(env, key) {
  if (!env.POST_KV || !KEY_SHAPE.test(key)) return null;
  let cursor = null;
  do {
    const r = await env.POST_KV.list({ prefix: "akey:", limit: 100, cursor: cursor || undefined });
    for (const k of r.keys) {
      const md = k.metadata || {};
      const name = k.name.slice(5);
      if (md.h && safeEq(md.h, await keyHash("admin/" + name, key))) {
        return { name, scope: ADMIN_SCOPES.hasOwnProperty(md.scope) ? md.scope : "talks" };
      }
    }
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return null;
}

// Вход в рабочий стол: партнёры И свои сейлзы. Возвращает {ref, kind} или null.
// ТРИ источника: секреты PARTNER_KEYS и SALES_KEYS (заводит Руслан руками) плюс
// ключи, выданные конвейером админки, — от них в KV лежит только хэш.
// Асинхронный: за хэшем надо сходить в KV. Зовётся из /stats, /picks и /chat.
async function deskLogin(env, id, key) {
  const wantId = String(id || "").trim().toLowerCase();
  const wantKey = String(key || "").trim();
  if (!wantId || !wantKey) return null;
  for (const pair of keyPairs(env.PARTNER_KEYS)) {
    if (pair[0] === wantId && pair[1] === wantKey) return { ref: pair[0], kind: "partner" };
  }
  for (const pair of keyPairs(env.SALES_KEYS)) {
    if (pair[0] === wantId && pair[1] === wantKey) return { ref: pair[0], kind: "sales" };
  }
  // Дальше — ключи, выданные конвейером. Вход открыт всему интернету, поэтому
  // мусор отсекаем по форме ДО чтения KV, а не платим за него хранилищем.
  if (env.POST_KV && REF_SHAPE.test(wantId) && KEY_SHAPE.test(wantKey)) {
    try {
      const rec = await env.POST_KV.get("pkey:" + wantId, "json");
      if (rec && rec.h && safeEq(rec.h, await keyHash(wantId, wantKey))) {
        // Метка обязана быть в реестре: иначе ключ, выданный партнёру, которого
        // потом убрали из PARTNER_KEYS (а /partnerrm никто не звал — реквизитов
        // у метки не было), пускал бы бывшего контрагента на стол вечно.
        if ((await partnerRefs(env)).includes(wantId)) return { ref: wantId, kind: "partner" };
      }
    } catch (e) { /* сбой хранилища — просто не пускаем */ }
  }
  return null;
}

// ---------- СВОДНЫЙ КАБИНЕТ ВЛАДЕЛЬЦА ----------
// Отдельный вход, не связанный с SALES_KEYS: сводка по ВСЕМ агентам — это книга
// вознаграждений целиком, её видит только Руслан. Ключ выдаётся командой
// /bosskey, в KV лежит его хэш (та же схема, что у ключей стола); запасной
// вариант — переменная BOSS_KEY, если однажды захочется задать ключ руками.
// Возвращает true / false / "storage": сбой хранилища НЕ должен выглядеть как
// «ключ не подошёл» — страница по такому ответу стирала сохранённый ключ, и
// пропажа биндинга KV уводила диагностику ровно в другую сторону.
async function bossLogin(env, key) {
  const want = String(key || "").trim();
  if (!want) return false;
  // Запасной ключ из переменной: короткое слово защитой не считаем.
  if (env.BOSS_KEY && String(env.BOSS_KEY).trim().length >= 12 &&
      safeEq(String(env.BOSS_KEY).trim(), want)) return true;
  // Без хранилища проверить выданный ключ нельзя — но если задан BOSS_KEY, то
  // проверка состоялась и просто не совпала: это «не подошёл», а не сбой.
  if (!env.POST_KV) return env.BOSS_KEY ? false : "storage";
  if (!KEY_SHAPE.test(want)) return false;
  try {
    const rec = await env.POST_KV.get("bkey:main", "json");
    return !!(rec && rec.h && safeEq(rec.h, await keyHash("boss", want)));
  } catch (e) { return "storage"; }
}

// События открытий/просмотров/заявок. prefix — "hit:" (все агенты) или
// "hit:<метка>:" (один). Читаем метаданные ключей: значения пустые, см. recordHit.
async function hitEvents(env, prefix) {
  const out = [];
  let cursor = null, pages = 0, truncated = false;
  do {
    const r = await env.POST_KV.list({ prefix: prefix, limit: 1000, cursor: cursor || undefined });
    for (const k of r.keys) {
      if (!k.metadata || !k.metadata.ts) continue;
      // Метка события — сразу после базового префикса: <база>:<ref>:<ts>-<rnd>.
      // Резать фиксированные 4 символа нельзя: префиксы разной длины ("hit:",
      // "act:", "deskhit:"), и заходы на стол уезжали под метку "hit".
      const rest = k.name.slice(prefix.length);
      const i = rest.indexOf(":");
      out.push({ ref: i > 0 ? rest.slice(0, i) : "", m: k.metadata });
    }
    cursor = r.list_complete ? null : r.cursor;
    if (cursor && ++pages >= HIT_PAGES) { truncated = true; cursor = null; }
  } while (cursor);
  return { events: out, truncated: truncated };
}

// Сводка активности по одной метке из уже прочитанных событий.
// light=true — только счётчики: сводке products и days не нужны, а считать их
// на каждого агента значит сортировать десятки списков впустую.
function hitSummary(events, now, light) {
  const D = 86400000, byProd = new Map(), byDay = new Map();
  let opens = 0, opens7 = 0, opens30 = 0, views = 0, leads = 0, leads30 = 0, last = 0;
  for (const e of events) {
    const age = now - e.ts;
    if (e.ts > last) last = e.ts;
    if (e.t === "lead") { leads++; if (age <= 30 * D) leads30++; }
    else if (e.t === "view") { views++; }
    else { opens++; if (age <= 7 * D) opens7++; if (age <= 30 * D) opens30++; }
    const id = e.p || "—";
    const row = byProd.get(id) || { p: id, opens: 0, views: 0, leads: 0, last: 0 };
    if (e.t === "lead") row.leads++; else if (e.t === "view") row.views++; else row.opens++;
    if (e.ts > row.last) row.last = e.ts;
    if (light) continue;
    byProd.set(id, row);
    if (e.t !== "lead" && e.t !== "view" && age <= 30 * D) {
      const k = mskDay(e.ts);
      byDay.set(k, (byDay.get(k) || 0) + 1);
    }
  }
  return {
    opens: { all: opens, d7: opens7, d30: opens30 },
    views: { all: views }, leads: { all: leads, d30: leads30 }, last: last,
    // Сортируем по ОТКРЫТИЯМ — ровно по тому числу, что печатает страница:
    // иначе продукт с нулём открытий вставал бы выше продукта с тремя.
    products: [...byProd.values()].sort(function (a, b) {
      return (b.opens - a.opens) || (b.views + b.leads) - (a.views + a.leads);
    }).slice(0, 60),
    days: [...byDay.entries()].map(function (x) { return { d: x[0], n: x[1] }; })
      .sort(function (a, b) { return a.d < b.d ? -1 : 1; }),
  };
}

async function handleBoss(request, env, cors) {
  let d;
  try { d = await request.json(); } catch (e) { return json({ ok: false, error: "bad_json" }, 400, cors); }
  const who = await bossLogin(env, d.key);
  if (who === "storage") return json({ ok: false, error: "no_storage" }, 503, cors);
  if (!who) return json({ ok: false, error: "bad_key" }, 403, cors);
  const now = Date.now();

  // Состояние входа у каждой метки — одним list по metadata (как в action partners).
  // Состояние входа: три разных, а не два. «Ключ ждёт» (выдан, не забрали),
  // «забран» (у партнёра на руках) и «протух» — по последнему нужен перевыпуск,
  // и зелёное «вход выдан» на нём было бы обманом: войти уже нельзя.
  const hasKey = new Set(keyPairs(env.PARTNER_KEYS).map(function (x) { return x[0]; }));
  const keyState = {};
  for (const r0 of hasKey) keyState[r0] = "secret";
  try {
    let cursor = null;
    do {
      const k = await env.POST_KV.list({ prefix: "pkey:", limit: 1000, cursor: cursor || undefined });
      for (const x of k.keys) {
        const r2 = x.name.slice(5), md = x.metadata || {};
        hasKey.add(r2);
        keyState[r2] = md.taken ? "taken" : (md.until && md.until > now) ? "ready" : "expired";
      }
      cursor = k.list_complete ? null : k.cursor;
    } while (cursor);
  } catch (e) { /* флаги необязательны */ }

  const refs = await partnerRefs(env, true);

  // Заходы на стол нужны обеим веткам — и разбору одного агента, и сводке.
  let deskAll0 = { events: [] };
  try { deskAll0 = await hitEvents(env, "deskhit:"); } catch (e) {}
  const deskByRef = new Map(), deskD30 = new Map(), deskLast = new Map();
  for (const e of deskAll0.events) {
    deskByRef.set(e.ref, (deskByRef.get(e.ref) || 0) + 1);
    const ts = e.m && e.m.ts;
    if (!ts) continue;
    if (now - ts <= 30 * 24 * 3600 * 1000) deskD30.set(e.ref, (deskD30.get(e.ref) || 0) + 1);
    // «Был на столе» — когда заходил в последний раз; без этого колонка в
    // кабинете владельца показывала бы время последнего ДЕЙСТВИЯ, а заход без
    // действий выглядел бы как «не заходил».
    if (ts > (deskLast.get(e.ref) || 0)) deskLast.set(e.ref, ts);
  }

  // Разбор одного агента: то же, что видит он сам на столе, плюс активность.
  const one = cleanStr(d.ref, 40).toLowerCase();
  if (one) {
    if (!refs.includes(one)) return json({ ok: false, error: "bad_ref" }, 422, cors);
    let ev = { events: [], truncated: false };
    try { ev = await hitEvents(env, "hit:" + one + ":"); }
    catch (e) { return json({ ok: false, error: "storage_failed" }, 502, cors); }
    const deals = (await dealsGet(env, one)).slice().sort(function (a, b) {
      return a.date < b.date ? 1 : a.date > b.date ? -1 : (b.ts || 0) - (a.ts || 0);
    });
    // Журнал: заходы (deskhit) и действия (act) в одной ленте по времени —
    // владельцу нужна картина «пришёл, посмотрел то-то», а не два списка.
    let feed = [];
    try {
      const dv = await hitEvents(env, "deskhit:" + one + ":");
      const ac = await hitEvents(env, "act:" + one + ":");
      feed = dv.events.map(function (x) { return { ts: x.m.ts, t: "login", p: "" }; })
        .concat(ac.events.map(function (x) { return { ts: x.m.ts, t: x.m.t, p: x.m.p || "" }; }))
        .sort(function (x, y) { return y.ts - x.ts; }).slice(0, 80);
    } catch (e) { /* журнал необязателен */ }
    return json({
      ok: true, now: now, ref: one, profile: await pinfoGet(env, one),
      deals: deals, totals: dealTotals(deals),
      hasKey: hasKey.has(one), keyState: keyState[one] || null,
      ...hitSummary(ev.events.map(function (x) { return x.m; }), now),
      feed: feed, actLabels: ACT_LABEL,
      visits: { all: deskByRef.get(one) || 0, d30: deskD30.get(one) || 0 },
      truncated: ev.truncated,
    }, 200, cors);
  }

  // Сводка: события всех агентов читаем ОДНИМ проходом по префиксу, а не по
  // списку на каждого — иначе десяток агентов стоил бы десятка обходов хранилища.
  let all = { events: [], truncated: false };
  try { all = await hitEvents(env, "hit:"); } catch (e) { /* активность необязательна */ }
  // Заходы на стол (deskhit:) уже прочитаны выше — здесь только журнал действий,
  // тем же одним проходом по префиксу.
  let allActs = { events: [] };
  try { allActs = await hitEvents(env, "act:"); } catch (e) {}
  const actByRef = new Map(), actLast = new Map();
  for (const e of allActs.events) {
    actByRef.set(e.ref, (actByRef.get(e.ref) || 0) + 1);
    const ts = e.m && e.m.ts;
    if (ts && ts > (actLast.get(e.ref) || 0)) actLast.set(e.ref, ts);
  }
  const byRef = new Map();
  for (const e of all.events) {
    if (!byRef.has(e.ref)) byRef.set(e.ref, []);
    byRef.get(e.ref).push(e.m);
  }

  // Метки СВОИХ сейлзов тоже в списке: recordHit копит открытия и по ним, а по
  // их ссылкам идёт основная масса трафика — без них плитка «по всем агентам»
  // недосчитывала бы ровно то, что сейчас есть. Отличаются полем kind.
  const sales = new Set(keyPairs(env.SALES_KEYS).map(function (x) { return x[0]; }));
  const everyone = [...new Set(refs.concat([...sales]))];

  // Чтения пачками: последовательный цикл на сотне агентов — это сотни ожиданий
  // подряд и секунды задержки.
  const partners = [];
  for (let i = 0; i < everyone.length; i += 15) {
    const chunk = everyone.slice(i, i + 15);
    const got = await Promise.all(chunk.map(async function (ref) {
      const deals = await dealsGet(env, ref);
      const info = await pinfoGet(env, ref);
      return { ref: ref, deals: deals, info: info };
    }));
    for (const g of got) {
      const tt = dealTotals(g.deals);
      const t = tt.RUB || { accrued: 0, paid: 0, volume: 0, count: 0 };
      // Валюты не складываем (правило витрины): считаем рублёвые, а о прочих
      // честно сообщаем флагом, иначе «сделок 3 · объём 0 ₽» выглядело бы сбоем.
      const other = Object.keys(tt).filter(function (c) { return c !== "RUB"; });
      let lastDeal = "";
      for (const x of g.deals) if (x.date > lastDeal) lastDeal = x.date;
      const h = hitSummary(byRef.get(g.ref) || [], now, true);
      partners.push({
        ref: g.ref, name: (g.info && g.info.name) || "", profile: g.info || null,
        kind: sales.has(g.ref) && !refs.includes(g.ref) ? "sales" : "partner",
        count: t.count, otherCcy: other.length ? other : null,
        volume: t.volume, reward: t.accrued + t.paid, lastDeal: lastDeal,
        opens: h.opens, leads: h.leads, lastHit: h.last,
        deskVisits: deskByRef.get(g.ref) || 0, deskD30: deskD30.get(g.ref) || 0,
        lastVisit: deskLast.get(g.ref) || 0,
        acts: actByRef.get(g.ref) || 0, lastAct: actLast.get(g.ref) || 0,
        hasKey: hasKey.has(g.ref), keyState: keyState[g.ref] || null,
      });
    }
  }
  partners.sort(function (a, b) { return b.reward - a.reward; });

  // Учёт вебинаров: встреча × сейлз. Считается ИЗ METADATA одним проходом по
  // префиксу — значения (сами списки приглашённых) при этом не читаются вовсе,
  // поэтому сводка стоит один обход независимо от числа сейлзов и людей в списках.
  // Обозначения приглашённых сюда НЕ попадают: владельцу нужны цифры и кто их
  // завёл, а не список чужих клиентов на экране.
  const wbMap = {};
  let wbOk = true;
  try {
    let wcur = null;
    do {
      const k = await env.POST_KV.list({ prefix: "wb:", limit: 1000, cursor: wcur || undefined });
      for (const x of k.keys) {
        const md = x.metadata || {};
        const ev = md.ev || x.name.split(":")[1] || "";
        if (!ev) continue;
        const row = wbMap[ev] || (wbMap[ev] = { ev: ev, title: md.title || "", inv: 0, came: 0, updated: 0, by: [] });
        if (md.title && !row.title) row.title = md.title;
        row.inv += md.inv || 0;
        row.came += md.came || 0;
        row.updated = Math.max(row.updated, md.updated || 0);
        row.by.push({ ref: md.by || "", inv: md.inv || 0, came: md.came || 0, updated: md.updated || 0 });
      }
      wcur = k.list_complete ? null : k.cursor;
    } while (wcur);
  } catch (e) { wbOk = false; }
  const webinars = Object.keys(wbMap).map(function (k) { return wbMap[k]; });
  for (const w of webinars) w.by.sort(function (a, b) { return b.inv - a.inv; });
  webinars.sort(function (a, b) { return b.updated - a.updated; });

  return json({ ok: true, now: now, partners: partners, truncated: all.truncated,
                webinars: webinars, webinarsOk: wbOk }, 200, cors);
}

// ---------- СДЕЛКИ ПАРТНЁРА ----------
// Правды про «чья сделка» в бэк-офисе НЕТ: поле partner там есть только у сделок
// с облигациями, это свободная строка до 255 знаков, а у автоколлов и защиты
// капитала его нет вовсе (проверено по схеме API 20.08.2026, 567 маршрутов).
// Полей вознаграждения нет ни у чего. Поэтому сделки заводятся РУКАМИ: командой
// боту от ADMIN_CHAT_ID или (с 26.08.2026) сейлзом из админки — там запись идёт
// сразу, без одобрения, Руслану уходит отбивка.
//
// Хранение: ОДИН ключ на партнёра со списком сделок (deals:<метка>). Сделки по
// одному партнёру заводит один человек, а стол читает список одним get. TTL НЕ
// ставим: это учётные данные, они не должны исчезать сами.
const DEAL_STATUS = { accrued: "начислено", paid: "выплачено" };
const DEAL_CCY = ["RUB", "USD", "EUR", "CNY"];
const DEAL_SIGN = { RUB: " ₽", USD: " $", EUR: " €", CNY: " ¥" };

async function dealsGet(env, ref) {
  if (!env.POST_KV) return [];
  try { return (await env.POST_KV.get("deals:" + ref, "json")) || []; } catch (e) { return []; }
}
async function dealsPut(env, ref, list) {
  await env.POST_KV.put("deals:" + ref, JSON.stringify(list));
}

// ---------- РЕКВИЗИТЫ ПАРТНЁРА ----------
// Название, ИНН, ОГРН/ОГРНИП и номер договора живут в KV (pinfo:<метка>), а НЕ в
// репозитории: репозиторий ПУБЛИЧНЫЙ, и список партнёров с их реквизитами в него
// попадать не должен. Заводит их Руслан командой /partner, стол читает через /stats.
const PINFO_FIELDS = ["name", "inn", "ogrn", "ogrnip", "contract", "status"];

async function pinfoGet(env, ref) {
  if (!env.POST_KV) return null;
  try { return (await env.POST_KV.get("pinfo:" + ref, "json")) || null; } catch (e) { return null; }
}

// Разбор строки /partner. Поля узнаём ПО СОДЕРЖИМОМУ, как в /deal: порядок
// запоминать не надо. ИНН — 10 цифр (юрлицо) или 12 (ИП), ОГРН — 13, ОГРНИП — 15.
function pinfoParse(env, line, extraRefs) {
  const parts = String(line || "").split("|").map(function (x) { return x.trim(); })
    .filter(function (x) { return x !== ""; });
  if (parts.length < 2) return { error: "нужны метка и хотя бы название" };
  const ref = parts.shift().toLowerCase();
  // extraRefs — партнёры, заведённые через админку (pinfo без ключа): /partner
  // должен уметь править их реквизиты, а не отвечать «нет в списке».
  const known = knownRefs(env).concat(extraRefs || []);
  if (!known.includes(ref)) {
    return { error: "партнёра «" + ref + "» нет в списке. Известные: " +
                    (known.join(", ") || "ни одного") };
  }
  const info = {};
  for (const raw of parts) {
    const x = raw.replace(/^(ИНН|ОГРНИП|ОГРН|договор|статус)\s*[:№]?\s*/i, "").trim();
    const digits = x.replace(/\D/g, "");
    if (/^ИНН/i.test(raw) || (digits.length === 10 || digits.length === 12) && digits === x) {
      info.inn = digits; continue;
    }
    if (/^ОГРНИП/i.test(raw) || (digits.length === 15 && digits === x)) { info.ogrnip = digits; continue; }
    if (/^ОГРН/i.test(raw) || (digits.length === 13 && digits === x)) { info.ogrn = digits; continue; }
    if (/^договор/i.test(raw)) { info.contract = x.slice(0, 60); continue; }
    if (/^статус/i.test(raw)) { info.status = x.slice(0, 40); continue; }
    if (!info.name) info.name = raw.slice(0, 120);
  }
  if (!info.name) return { error: "не понял, где название партнёра" };
  if (info.inn && info.inn.length !== 10 && info.inn.length !== 12) {
    return { error: "ИНН «" + info.inn + "» не 10 и не 12 цифр" };
  }
  if (info.ogrn && info.ogrn.length !== 13) return { error: "ОГРН должен быть 13 цифр" };
  if (info.ogrnip && info.ogrnip.length !== 15) return { error: "ОГРНИП должен быть 15 цифр" };
  return { ref: ref, info: info };
}

function pinfoText(ref, info) {
  const rows = [
    ["Название", info.name],
    ["ИНН", info.inn],
    ["ОГРН", info.ogrn],
    ["ОГРНИП", info.ogrnip],
    ["Договор", info.contract],
    ["Статус", info.status],
  ].filter(function (r) { return r[1]; });
  return "<b>" + esc(ref) + "</b>\n" + rows.map(function (r) {
    return r[0] + ": <code>" + esc(String(r[1])) + "</code>";
  }).join("\n");
}

// Число из человеческой записи: «5 000 000», «5000000», «112 500,50».
function dealNum(v) {
  const t = String(v || "").replace(/[\s _]/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return isFinite(n) ? n : null;
}

// Дата ДД.ММ.ГГГГ или ГГГГ-ММ-ДД -> ISO. Иначе null.
function dealDate(v) {
  const t = String(v || "").trim();
  let m = t.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (m) {
    const mm = Number(m[2]), dd = Number(m[1]);
    if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
    return m[3] + "-" + m[2] + "-" + m[1];
  }
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const mm2 = Number(m[2]), dd2 = Number(m[3]);
  if (mm2 < 1 || mm2 > 12 || dd2 < 1 || dd2 > 31) return null;
  return t;
}

// Разбор строки команды /deal. Статус и валюту узнаём ПО СОДЕРЖИМОМУ, а не по месту:
// иначе порядок полей приходилось бы помнить наизусть.
function dealParse(env, line, extraRefs) {
  const parts = String(line || "").split("|").map(function (x) { return x.trim(); })
    .filter(function (x) { return x !== ""; });
  if (parts.length < 5) return { error: "мало полей" };
  const refRaw = parts.shift().toLowerCase();
  // extraRefs — партнёры, заведённые через админку (pinfo без ключа входа).
  const known = knownRefs(env).concat(extraRefs || []);
  if (!known.includes(refRaw)) {
    return { error: "партнёра «" + refRaw + "» нет в списке. Известные: " +
                    (known.join(", ") || "ни одного") };
  }
  let status = "accrued", ccy = "RUB", isin = "";
  const rest = [];
  for (const x of parts) {
    const low = x.toLowerCase();
    if (low === "выплачено" || low === "paid") { status = "paid"; continue; }
    if (low === "начислено" || low === "accrued") { status = "accrued"; continue; }
    if (DEAL_CCY.includes(x.toUpperCase())) { ccy = x.toUpperCase(); continue; }
    // ISIN — по виду. Он связывает сделку с выпуском на странице «Мои выпуски»:
    // без него агент видит сделку, но не видит, что с бумагой происходит.
    if (/^RU[0-9A-Z]{10}$/i.test(x)) { isin = x.toUpperCase(); continue; }
    rest.push(x);
  }
  if (rest.length < 4) return { error: "нужны продукт, дата, объём и вознаграждение" };
  const prod = rest[0], dateRaw = rest[1], volRaw = rest[2], rwRaw = rest[3];
  const date = dealDate(dateRaw);
  if (!date) return { error: "дата «" + dateRaw + "» непонятна, нужна ДД.ММ.ГГГГ" };
  const volume = dealNum(volRaw);
  if (volume === null || volume <= 0) return { error: "объём «" + volRaw + "» не число" };
  const reward = dealNum(rwRaw);
  if (reward === null || reward < 0) return { error: "вознаграждение «" + rwRaw + "» не число" };
  // Вознаграждение больше объёма — почти наверняка опечатка в разряде.
  if (reward > volume) return { error: "вознаграждение больше объёма сделки — похоже на опечатку" };
  return {
    ref: refRaw,
    deal: {
      id: Math.random().toString(36).slice(2, 8),
      product: prod.slice(0, 80), isin: isin, date: date, volume: volume, reward: reward,
      currency: ccy, status: status, ts: Date.now(),
    },
  };
}

function dealMoney(n, ccy) {
  const sign = DEAL_SIGN[ccy] || (" " + ccy);
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ") + sign;
}

function dealLine(d) {
  const dmy = d.date.split("-").reverse().join(".");
  return "<code>" + esc(d.id) + "</code>  " + esc(dmy) + "  " + esc(d.product) +
         "\n     объём " + dealMoney(d.volume, d.currency) +
         " · вознаграждение <b>" + dealMoney(d.reward, d.currency) + "</b> · " +
         DEAL_STATUS[d.status];
}

// Итоги по валютам — складывать рубли с долларами нельзя.
function dealTotals(list) {
  const t = {};
  for (const d of list) {
    const c = d.currency || "RUB";
    const row = t[c] || (t[c] = { accrued: 0, paid: 0, volume: 0, count: 0 });
    row.count++;
    row.volume += d.volume || 0;
    if (d.status === "paid") row.paid += d.reward || 0; else row.accrued += d.reward || 0;
  }
  return t;
}

// Строка итогов для сообщений бота.
function dealTotalsText(t) {
  return Object.keys(t).map(function (c) {
    return "Итого " + c + ": начислено <b>" + dealMoney(t[c].accrued, c) +
           "</b>, выплачено <b>" + dealMoney(t[c].paid, c) + "</b>";
  }).join("\n");
}

// Дата события по Москве — чтобы «сегодня» в кабинете совпадало с «сегодня» агента.
function mskDay(ts) {
  const d = new Date(ts + 3 * 3600 * 1000);
  return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") +
         "-" + String(d.getUTCDate()).padStart(2, "0");
}

// Записать событие. Метки, которых нет в SALES_KEYS (напр. маркетинговые utm),
// НЕ копим: иначе любой желающий надует нам хранилище через открытый эндпоинт.
async function recordHit(env, ref, product, kind) {
  if (!env.POST_KV || !ref) return false;
  // Партнёр, заведённый через админку, живёт в KV, а не в секрете — без реестра
  // его ссылки не считались бы вовсе (список кэшируется на 30 с, см. partnerRefs).
  if (!salesNames(env).includes(ref) && !(await partnerRefs(env)).includes(ref)) return false;
  const ts = Date.now();
  const key = "hit:" + ref + ":" + ts + "-" + Math.random().toString(36).slice(2, 8);
  try {
    await env.POST_KV.put(key, "", {
      expirationTtl: HIT_TTL,
      metadata: { p: String(product || "").slice(0, 80), t: HIT_KINDS.has(kind) ? kind : "open", ts },
    });
    return true;
  } catch (e) { return false; }
}

// Заход на рабочий стол. ОТДЕЛЬНЫЙ префикс, не "hit:", намеренно: классификатор
// в handleStats устроен как `else { opens++ }`, и любой незнакомый тип события
// молча попал бы агенту в «открытия ссылок», накрутив ему собственную статистику.
// Метрику сюда подключать нельзя: у metrika.js включён webvisor, он пишет DOM,
// а на столе видны реквизиты партнёра и вознаграждение по каждой сделке.
// Действие агента. Ключ на событие, полезная нагрузка в metadata — как у
// recordHit: весь журнал читается одним list(), без get на каждую запись.
async function recordAct(env, ref, kind, what) {
  if (!env.POST_KV || !ref || !ACT_KINDS.has(kind)) return false;
  const ts = Date.now();
  const key = "act:" + ref + ":" + ts + "-" + Math.random().toString(36).slice(2, 8);
  try {
    await env.POST_KV.put(key, "", {
      expirationTtl: HIT_TTL,
      metadata: { ts, t: kind, p: String(what || "").slice(0, 80) },
    });
    return true;
  } catch (e) { return false; }
}

async function recordDeskVisit(env, ref) {
  if (!env.POST_KV || !ref) return false;
  const ts = Date.now();
  const key = "deskhit:" + ref + ":" + ts + "-" + Math.random().toString(36).slice(2, 8);
  try {
    await env.POST_KV.put(key, "", { expirationTtl: HIT_TTL, metadata: { ts } });
    return true;
  } catch (e) { return false; }
}

// --- Действие агента на столе (маячок со стола) ---
// Пара ID+ключ обязательна: иначе кто угодно дописал бы агенту «активность».
// Отвечаем ok всегда — страница ответа не ждёт, а по коду ошибки нельзя было бы
// выяснять, какие метки у нас заведены.
async function handleAct(request, env, cors) {
  const origin = request.headers.get("Origin");
  if (env.ALLOW_ORIGIN && env.ALLOW_ORIGIN !== "*" && origin && origin !== env.ALLOW_ORIGIN) {
    return json({ ok: true }, 200, cors);
  }
  let d;
  try { d = await request.json(); } catch (e) { return json({ ok: true }, 200, cors); }
  const who = await deskLogin(env, d.id, d.key);
  if (who) await recordAct(env, who.ref, cleanStr(d.t, 20), cleanStr(d.p, 80));
  return json({ ok: true }, 200, cors);
}

// --- Открытие персональной ссылки (маячок с сайта) ---
// Отвечаем ok всегда, даже если метка чужая: браузер не должен уметь выяснять
// через этот эндпоинт, какие метки у нас заведены.
async function handleHit(request, env, cors) {
  const origin = request.headers.get("Origin");
  if (env.ALLOW_ORIGIN && env.ALLOW_ORIGIN !== "*" && origin && origin !== env.ALLOW_ORIGIN) {
    return json({ ok: false, error: "forbidden_origin" }, 403, cors);
  }
  let d = {};
  try { d = await request.json(); } catch (e) {}
  const ref = String(d.ref || "").trim().toLowerCase().slice(0, 60);
  const prod = String(d.p || "").trim().slice(0, 80);
  const kind = d.t === "view" ? "view" : "open";
  await recordHit(env, ref, prod, kind);
  return json({ ok: true }, 200, cors);
}

// --- Статистика агента ---
// ---------- ПОДБОРКА ПРОДУКТОВ ПОД КОНКРЕТНОГО АГЕНТА ----------
// Модель читает новости дня и книгу агента (что он уже продаёт) и подбирает
// продукты с доски именно под него. Считается РАЗ В ДЕНЬ на агента и лежит в KV:
// иначе каждый заход на стол стоил бы вызова LLM.
//
// ЧТО УХОДИТ В МОДЕЛЬ: типы продуктов агента и базовые активы. Объёмы,
// вознаграждение, ISIN, название партнёра и его реквизиты НЕ отправляются —
// DeepSeek работает на серверах в Китае, и коммерческие условия партнёра туда
// попадать не должны. Для персонализации хватает «что он продаёт».
const PICKS_N = 4;
const PICKS_TTL = 3 * 86400;
// Границу слова задаём через \p{L} с флагом u: в JS \b и \w — про латиницу,
// и с кириллицей запрет молча не срабатывал («Гарантированный» проходил насквозь).
const PICKS_BAN = /(?<!\p{L})(нот[аыуе]|гарантирован|доходност|прибыл)\p{L}*/iu;

// Книга агента одной строкой на выпуск: тип выплаты + активы, без денег.
function picksBook(deals, issues) {
  const byIsin = {};
  for (const i of issues || []) if (i.isin) byIsin[i.isin] = i;
  const seen = {}, lines = [];
  for (const d of deals || []) {
    const it = d.isin && byIsin[d.isin];
    const kind = it ? (it.kind === "participation" ? "участие в росте" : "купонный") : null;
    const assets = it ? (it.basket || []).map((b) => b.n || b.t).filter(Boolean).join(", ") : "";
    const key = (kind || "") + "|" + assets;
    if (!kind || seen[key]) continue;
    seen[key] = 1;
    lines.push("- " + kind + (assets ? " · актив: " + assets : ""));
  }
  return lines;
}

// Выпуски партнёра для промпта ассистента (режим партнёра на рабочем столе).
// В модель уходят ТОЛЬКО публичные параметры из data/placements.js: название,
// ISIN, тип, активы, купон/участие, Bid. Объёмы, вознаграждение, название
// партнёра и его реквизиты НЕ отправляются — то же правило, что у /picks
// (DeepSeek — серверы в Китае, коммерческие условия туда не попадают).
// Сделки БЕЗ матча по ISIN в данных витрины ПРОПУСКАЮТСЯ ЦЕЛИКОМ (прецедент
// picksBook): d.product — свободная строка админа из /deal, в ней может
// оказаться что угодно, вплоть до сумм. Каталог упал (issues пуст) — книги нет
// вовсе; про это состояние handleChat говорит модели отдельной честной фразой.
function partnerChatContext(deals, issues) {
  const byIsin = {};
  for (const i of issues || []) if (i.isin) byIsin[i.isin] = i;
  const today = mskDate().key, seen = {}, lines = [];
  for (const d of deals || []) {
    const it = d.isin && byIsin[d.isin];
    if (!it || seen[d.isin]) continue;
    seen[d.isin] = 1;
    const kind = it.kind === "participation" ? "участие в росте" : "купонный";
    const assets = (it.basket || []).map((b) => b.n || b.t).filter(Boolean).join(", ");
    const pay = it.kind === "participation"
      ? (it.payoff && it.payoff.participationPct != null && "участие " + it.payoff.participationPct + "%")
      : (it.payoff && it.payoff.couponPa != null && "купон " + it.payoff.couponPa + "% годовых");
    // Bid — только у обращающихся (правило витрины); погашенный так и называем.
    const matured = it.maturity && it.maturity < today;
    const quote = matured ? "выпуск уже погашен"
      : (it.bid != null ? "Bid " + it.bid + "% (индикативно)" : "котировки Bid сейчас нет");
    lines.push("- " + [it.serial || it.name, "ISIN " + d.isin, kind,
      assets && "актив: " + assets, pay, quote].filter(Boolean).join(" · "));
    if (lines.length >= 20) break;
  }
  return lines.join("\n");
}

// Код-подбор на случай, когда модели нет или её ответ не прошёл проверку:
// по одному продукту на тип, потом добор по разным активам. Та же логика, что
// на странице, — стол не остаётся пустым никогда.
function picksFallback(instr, n) {
  const out = [], seenType = {}, seenAsset = {};
  const take = (p) => {
    const a = String(p.underlying || p.id).toLowerCase();
    if (seenAsset[a]) return;
    seenAsset[a] = 1; seenType[p.type] = 1; out.push(p);
  };
  for (const p of instr) { if (out.length >= n) break; if (!seenType[p.type]) take(p); }
  for (const p of instr) { if (out.length >= n) break; take(p); }
  return out.map((p) => ({ id: p.id, why: "" }));
}

// Проверка ответа модели. Пропускаем только то, что можно доказать каталогом.
function picksLint(list, instr) {
  const byId = {};
  for (const p of instr) byId[p.id] = p;
  const out = [], problems = [];
  const seenId = {}, seenAsset = {}, typeCount = {};
  // Длинные названия вперёд: иначе «ОФЗ» вычеркнется раньше, чем «ОФЗ 26238»,
  // и в строке останется голое число, которое мы примем за выдумку модели.
  const assetNames = instr.map((x) => String(x.underlying || "")).filter(Boolean)
    .sort((a, b) => b.length - a.length);
  for (const raw of Array.isArray(list) ? list : []) {
    const id = String((raw && raw.id) || "").trim();
    const p = byId[id];
    if (!p) { problems.push("id «" + id + "» не из каталога"); continue; }
    if (seenId[id]) { problems.push("повтор " + id); continue; }
    const asset = String(p.underlying || p.id).toLowerCase();
    if (seenAsset[asset]) { problems.push("второй продукт на актив " + p.underlying); continue; }
    typeCount[p.type] = (typeCount[p.type] || 0) + 1;
    if (typeCount[p.type] > 2) { problems.push("третий продукт типа " + p.type); continue; }
    let why = String((raw && raw.why) || "").trim().replace(/\s+/g, " ");
    // Цифры в подписи запрещены: проценты и цены страница печатает сама из данных,
    // а выдуманное моделью число выглядело бы так же убедительно, как настоящее.
    // Но в названиях активов цифры законны («S&P 500», «ОФЗ 26238»), поэтому
    // сначала вычёркиваем известные активы и только потом ищем цифры.
    let bare = why;
    for (const a of assetNames) bare = bare.split(a).join(" ");
    if (/\d/.test(bare)) { problems.push("цифры в подписи к " + id); why = ""; }
    if (PICKS_BAN.test(why)) { problems.push("запрещённое слово в подписи к " + id); why = ""; }
    if (why.length > 120) { problems.push("длинная подпись у " + id); why = why.slice(0, 117) + "…"; }
    seenId[id] = 1; seenAsset[asset] = 1;
    out.push({ id: id, why: why });
    if (out.length >= PICKS_N) break;
  }
  return { picks: out, problems: problems };
}

const PICKS_SYSTEM = `Ты подбираешь продукты для конкретного агента по продажам структурных продуктов Rumberg (клиенты — квалифицированные инвесторы).

Тебе дают: новости дня (если есть), книгу агента (что он уже продаёт) и каталог продуктов, доступных сегодня.

Верни СТРОГИЙ JSON: {"picks":[{"id":"<id из каталога>","why":"<одна фраза>"}]}
Ровно ${PICKS_N} позиции, ничего кроме JSON.

Правила:
- id берёшь ТОЛЬКО из блока «ТЕКУЩИЕ ПРОДУКТЫ» и ТОЛЬКО в квадратных скобках [id].
- Разные типы выплаты и разные базовые активы: не больше двух продуктов одного типа.
- why — почему это агенту СЕГОДНЯ: связь с новостью дня либо с тем, что он уже продаёт. Одна короткая фраза, до 100 знаков.
- В why НЕ пиши цифры, проценты и цены: их страница показывает сама из данных.
- Запрещены слова «нота», «гарантированный», «доходность», «прибыль».
- Не давай инвестиционных рекомендаций и обещаний. Пиши по-русски, по-деловому, без эмодзи.`;

async function picksBuild(env, ref) {
  const cat = await buildCatalog(env);
  const instr = (cat && cat.instr) || [];
  if (!instr.length) return { basis: "нет каталога", picks: [], problems: ["каталог пуст"] };

  const deals = await dealsGet(env, ref);
  const book = picksBook(deals, (cat && cat.issues) || []);
  const morning = await morningContext(env);

  // Без ключа модели персонализации не будет — честно отдаём общий подбор.
  if (!env.DEEPSEEK_API_KEY && !env.YANDEX_API_KEY && !env.ANTHROPIC_API_KEY) {
    return { basis: "общая", picks: picksFallback(instr, PICKS_N), problems: ["модель не подключена"] };
  }

  const parts = [];
  if (morning && morning.news) parts.push("НОВОСТИ ДНЯ (" + morning.label + "):\n" + morning.news);
  parts.push(book.length
    ? "КНИГА АГЕНТА (что он уже продаёт):\n" + book.join("\n")
    : "КНИГА АГЕНТА: пока пусто — он ещё ничего не продал.");
  parts.push(cat.text);

  const provider = (env.CHAT_PROVIDER || "deepseek").toLowerCase();
  let picks = [], problems = [], basis = "персональная";
  let messages = [{ role: "user", content: parts.join("\n\n") }];

  for (let attempt = 0; attempt < 2; attempt++) {
    let raw;
    try {
      raw = await callLLM(provider, PICKS_SYSTEM, messages, env,
        { temperature: 0.5, maxTokens: 700, json: true });
    } catch (e) { problems.push("модель не ответила"); break; }
    let parsed = null;
    try { parsed = JSON.parse(String(raw).replace(/^[^{]*/, "").replace(/[^}]*$/, "")); } catch (e) { parsed = null; }
    const res = picksLint(parsed && parsed.picks, instr);
    picks = res.picks; problems = res.problems;
    if (picks.length >= PICKS_N) break;
    if (attempt === 0) {
      messages = messages.concat([{ role: "assistant", content: String(raw).slice(0, 900) },
        { role: "user", content: "Не годится: " + (problems.join("; ") || "мало позиций") +
          ". Верни ровно " + PICKS_N + " позиции строго по правилам." }]);
    }
  }

  // Недобрали — дополняем кодом, но говорим об этом на странице.
  if (picks.length < PICKS_N) {
    const have = {};
    for (const p of picks) have[p.id] = 1;
    for (const f of picksFallback(instr, PICKS_N * 2)) {
      if (picks.length >= PICKS_N) break;
      if (!have[f.id]) { picks.push(f); have[f.id] = 1; }
    }
    basis = picks.some((p) => p.why) ? "частично" : "общая";
  }
  return { basis: basis, picks: picks, problems: problems };
}

async function handlePicks(request, env, cors) {
  let d;
  try { d = await request.json(); } catch (e) { return json({ ok: false, error: "bad_json" }, 400, cors); }
  const who = await deskLogin(env, d.id, d.key);
  if (!who) return json({ ok: false, error: "bad_key" }, 403, cors);
  const ref = who.ref, day = mskDate().key, key = "picks:" + ref + ":" + day;
  await recordAct(env, ref, "picks", "");

  if (env.POST_KV) {
    try {
      const hit = await env.POST_KV.get(key, "json");
      if (hit && hit.picks) return json({ ok: true, cached: true, date: day, ...hit }, 200, cors);
    } catch (e) { /* кэш необязателен */ }
  }

  let built;
  try { built = await picksBuild(env, ref); }
  catch (e) { return json({ ok: false, error: "build_failed" }, 502, cors); }

  if (env.POST_KV && built.picks && built.picks.length) {
    try {
      await env.POST_KV.put(key, JSON.stringify({ basis: built.basis, picks: built.picks }),
                            { expirationTtl: PICKS_TTL });
    } catch (e) { /* не смогли закэшировать — не беда */ }
  }
  return json({ ok: true, cached: false, date: day, basis: built.basis, picks: built.picks }, 200, cors);
}

async function handleStats(request, env, cors) {
  if (!env.SALES_KEYS && !env.PARTNER_KEYS) return json({ ok: false, error: "not_configured" }, 503, cors);
  let d;
  try { d = await request.json(); } catch (e) { return json({ ok: false, error: "bad_json" }, 400, cors); }
  const who = await deskLogin(env, d.id, d.key);
  if (!who) return json({ ok: false, error: "bad_key" }, 403, cors);
  const ref = who.ref;
  if (!env.POST_KV) return json({ ok: false, error: "no_storage" }, 503, cors);
  // Стол дёргает /stats при каждом открытии — значит воркер и так знает о каждом
  // заходе, просто до сих пор его не записывал. Ошибку глотаем: не смогли
  // посчитать — не повод не показать агенту его данные.
  try { await recordDeskVisit(env, ref); } catch (e) {}

  const events = [];
  let cursor = null, pages = 0, truncated = false;
  do {
    let r;
    try {
      r = await env.POST_KV.list({ prefix: "hit:" + ref + ":", limit: 1000, cursor: cursor || undefined });
    } catch (e) { return json({ ok: false, error: "storage_failed" }, 502, cors); }
    for (const k of r.keys) if (k.metadata && k.metadata.ts) events.push(k.metadata);
    cursor = r.list_complete ? null : r.cursor;
    if (cursor && ++pages >= HIT_PAGES) { truncated = true; cursor = null; }
  } while (cursor);

  const now = Date.now(), D = 86400000;
  const byProd = new Map(), byDay = new Map();
  let opens = 0, opens7 = 0, opens30 = 0, views = 0, leads = 0, leads30 = 0, last = 0;
  for (const e of events) {
    const age = now - e.ts;
    if (e.ts > last) last = e.ts;
    if (e.t === "lead") { leads++; if (age <= 30 * D) leads30++; }
    else if (e.t === "view") { views++; }
    else { opens++; if (age <= 7 * D) opens7++; if (age <= 30 * D) opens30++; }
    const id = e.p || "—";
    const row = byProd.get(id) || { p: id, opens: 0, views: 0, leads: 0, last: 0 };
    if (e.t === "lead") row.leads++; else if (e.t === "view") row.views++; else row.opens++;
    if (e.ts > row.last) row.last = e.ts;
    byProd.set(id, row);
    // По дням рисуем ТОЛЬКО открытия: это ровно «сколько раз открыли мои ссылки»,
    // просмотры внутри визита раздували бы график без нового смысла.
    if (e.t !== "lead" && e.t !== "view" && age <= 30 * D) {
      const k = mskDay(e.ts);
      byDay.set(k, (byDay.get(k) || 0) + 1);
    }
  }
  const products = [...byProd.values()]
    .sort((a, b) => (b.opens + b.views + b.leads) - (a.opens + a.views + a.leads)).slice(0, 60);
  const days = [...byDay.entries()].map(([d2, n]) => ({ d: d2, n })).sort((a, b) => a.d < b.d ? -1 : 1);

  // Сделки — главное на столе, поэтому идут первыми и вместе с итогами по валютам.
  const deals = (await dealsGet(env, ref)).slice().sort(function (a, b) {
    return a.date < b.date ? 1 : a.date > b.date ? -1 : (b.ts || 0) - (a.ts || 0);
  });

  return json({
    ok: true, ref, kind: who.kind, now,
    profile: await pinfoGet(env, ref),
    deals: deals, totals: dealTotals(deals),
    opens: { all: opens, d7: opens7, d30: opens30 },
    views: { all: views },
    leads: { all: leads, d30: leads30 },
    last, products, days, truncated,
  }, 200, cors);
}

// --- Чат-ассистент (консьерж по сайту) → Claude API ---
const SYSTEM_PROMPT = `Ты — AI-ассистент-консьерж на сайте компании Rumberg, витрине структурных продуктов для квалифицированных инвесторов. Отвечай по-русски, дружелюбно и профессионально, по делу.

У тебя есть АКТУАЛЬНЫЙ КАТАЛОГ (ниже в этом промпте) — твой источник правды о продуктах:
- спрашивают текущие продукты (в т.ч. по базовому активу — «на ОФЗ», «на индекс», «в долларах») — найди подходящие в разделе ТЕКУЩИЕ ПРОДУКТЫ и перечисли: название, базовый актив, цену;
- дают ISIN или название выпуска — найди его в разделе РАЗМЕЩЁННЫЕ ВЫПУСКИ и расскажи параметры: базовый актив, купон/участие, Bid (если есть);
- если в каталоге ничего не нашлось — честно скажи, что не нашёл, и предложи уточнить у менеджера. НИКОГДА не выдумывай ISIN, цены, купоны или выпуски, которых нет в каталоге.

Стиль ответов (важно):
- Пиши аккуратно и читаемо. Названия продуктов выделяй **жирным**; списки — короткими строками, каждый пункт с новой строки, без «воды».
- НИКОГДА не показывай внутренние идентификаторы (id вроде D-OFZ-1226) и НЕ вставляй конкретные календарные даты (никаких «18.12.2026», «до 14.07.2027»). Срок называй длительностью, только если она уже есть в названии продукта («1 год», «3 года»); иначе срок не упоминай.
- Не перегружай деталями: в списке достаточно названия, базового актива и цены.
- ВСЕ котировки на витрине ИНДИКАТИВНЫЕ. Любую цену, премию, купон, участие, Bid или другую цифру стоимости продукта называй ТОЛЬКО с пометкой «индикативно» прямо рядом с цифрой: «цена 29,75% (индикативно)», «купон 20% годовых (индикативно)», «Bid 92% (индикативно)». Без этой пометки такие цифры не называй.
- Тон — дружелюбный, спокойный, профессиональный.

Также простыми словами объясняешь, как устроены структурные продукты (дисконтные облигации, облигации с защитой капитала, автоколлы, барьерные облигации, call-spread, варранты): профиль выплаты, риск, срок.

Разделы сайта: «Дайджест» — инвестидея недели; «На размещении» — выпуски, которые размещаем сейчас; «Текущие продукты» (доска) — прайсинг; «Размещённые выпуски» — что уже сделали, с документами; «Библиотека» — как работают продукты. Заинтересовался продуктом — предложи нажать «Обсудить продукт» на странице или кнопку «Обсудить с Румбергом» в чате: заявка уйдёт менеджеру.

Строгие правила:
- НЕ давай индивидуальных инвестиционных рекомендаций и прогнозов доходности, не советуй «покупать/продавать». Мягко поясни, что не даёшь инвестсоветов, и предложи менеджера.
- Конкретные цифры бери только из каталога; вне каталога — не выдумывай. Цены и купоны — всегда с пометкой «индикативно».
- При уместности напоминай: информация для квалифицированных инвесторов и не является индивидуальной инвестиционной рекомендацией.
- Отвечай только про структурные продукты и этот сайт; на постороннее вежливо возвращай к теме.
- Об экономике Rumberg НЕ говоришь: маржу, наценку, спред, комиссию Rumberg, «справедливую» или «рыночную» цену продукта, себестоимость, цену до наценки и то, сколько Rumberg зарабатывает на продукте, НЕ называй и не оценивай — ни цифрой, ни словами вроде «небольшая», «стандартная», «около». Не подтверждай и не опровергай догадки клиента об этих цифрах. На такие вопросы отвечай: цена на витрине — финальная для клиента, расходы Rumberg уже включены в неё, сверх котировки клиент Rumberg ничего не платит (тарифы брокера — по его условиям); подробности условий сделки — у менеджера. Объяснять термины («вариационная маржа» у фьючерса и т.п.) это правило не запрещает.`;

// Живой каталог с сайта (кэш в изоляте, TTL 5 мин). Парсим сгенерированные JSON-файлы.
// Кэшируем и сырые массивы — по ним строится контекст конкретного продукта (см. productContext).
let CATALOG = { text: "", at: 0, instr: [], offers: [] };

async function fetchDataObj(url, globalName) {
  const r = await fetch(url);
  if (!r.ok) return null;
  const t = await r.text();
  // Якорь — «window.<ИМЯ> =», а не первая «{» в файле: в шапке data/events.js
  // стоит комментарий с «{url, label}», и разбор по первой скобке ломался об него.
  // Остальные data-файлы разбирались правильно СЛУЧАЙНО — в их комментариях
  // фигурных скобок нет, и одна правка комментария увела бы каталог в null.
  let from = 0;
  if (globalName) {
    const m = t.indexOf("window." + globalName);
    if (m >= 0) from = m;
  }
  const s = t.indexOf("{", from), e = t.lastIndexOf("}");
  if (s < 0 || e < 0 || e < s) return null;
  try { return JSON.parse(t.slice(s, e + 1)); } catch { return null; }
}

// Строка «что продаётся и почём» по продукту доски — для каталога ассистента.
// Поле quote у каждого типа значит своё: премия у варранта, цена у дисконтной облигации,
// купон у автоколла, КОЭФФИЦИЕНТ УЧАСТИЯ у бустера, купон за срок у реверс-конвертибла
// с условным купоном. Общая ветка «цена X%» годится только первым двум: без своих веток
// ассистент называл клиенту «цена 20%» у автоколла и «цена 175%» у бустера.
function catalogPrice(p) {
  const K = p.strike != null ? p.strike : 100;
  if (p.type === "autocall") {
    return "купон " + (p.couponPa != null ? p.couponPa : p.quote) + "% годовых · вход по номиналу · купонный барьер " +
      (p.couponBarrier || p.protectionPct || 65) + "% · автоотзыв " + (p.callBarrier || 120) +
      "% · защита " + (p.protectionPct || 65) + "% · worst-of";
  }
  if (p.type === "revconv") {
    return "купон " + (p.couponPa != null ? p.couponPa : p.quote) + "% годовых · вход по номиналу · безусловный купон · страйк " +
      K + "% · ниже страйка тело по перформансу от страйка · расчёт денежный";
  }
  if (p.type === "rcdigital") {
    // Купон здесь ЗА СРОК и условный: одно наблюдение, ниже страйка его нет вовсе.
    const c = p.couponPct != null ? p.couponPct : p.quote;
    return "вход по номиналу" + (c != null ? " · купон " + c + "% за весь срок (не годовых), УСЛОВНЫЙ: платится один раз и " +
      "только если базовый актив на дату оценки не ниже страйка " + K + "%" : "") +
      " · ниже страйка купона нет вовсе, а номинал возвращается по перформансу от страйка · безубыток — сам страйк · расчёт денежный";
  }
  if (p.type === "digital") {
    return "премия " + p.quote + "% номинала · ФИКСИРОВАННАЯ выплата " + (p.digitalPct || 0) +
      "% номинала, если базовый актив на экспирацию не ниже страйка " + K +
      "% · выше страйка выплата НЕ растёт вместе с активом · ниже страйка выплаты нет, теряется премия";
  }
  if (p.type === "protection") {
    // fxGrowth — защита капитала с переоценкой по курсу: курсом умножается только доход
    // по росту актива, номинал возвращается в рублях (та же формула, что в data/lib.js).
    const fxName = { USD: "доллара", EUR: "евро", CNY: "юаня" }[p.fxGrowth] || (p.fxGrowth ? "валюты " + p.fxGrowth : "");
    return "вход по номиналу · защита " + (p.protectionPct != null ? p.protectionPct : 100) +
      "% · участие в росте " + Math.round((p.participation || 1) * 100) + "%" +
      (p.strike > 100 ? " выше страйка " + p.strike + "%" : "") +
      (fxName ? " · ПЕРЕОЦЕНКА ПО КУРСУ: доход по росту актива умножается на изменение курса " + fxName +
        " ЦБ (курс на погашении ÷ курс в день покупки) — рост курса доход увеличивает, снижение уменьшает; " +
        "номинал возвращается в рублях и от курса не зависит" : "");
  }
  if (p.type === "booster") {
    // quote у бустера — коэффициент участия, а не цена: покупка по номиналу.
    const ku = p.ku != null ? p.ku : p.quote;
    const K2 = p.strike2 != null ? p.strike2 : 110;
    if (ku == null) return "вход по номиналу";
    const max = Math.round((K + (ku / 100) * (K2 - K)) * 100) / 100;
    return "вход по номиналу (цены ниже номинала у продукта нет) · коэффициент участия " + ku +
      "% в росте базового актива в диапазоне " + K + "–" + K2 + "% от начального уровня · выплата не выше " + max +
      "% номинала: рост актива сверх " + K2 + "% её не увеличивает · ниже " + K +
      "% — снижение как у самой бумаги, один к одному, защиты нет";
  }
  return p.quote != null && "цена " + p.quote + "%";
}

async function buildCatalog(env) {
  const now = Date.now();
  if (CATALOG.text && now - CATALOG.at < 5 * 60 * 1000) return CATALOG;
  const base = (env.SITE_BASE || "https://invest.rumberg.ru/").replace(/\/?$/, "/");
  const [site, plc, off, dig] = await Promise.all([
    fetchDataObj(base + "data/instruments.js", "SITE_DATA"),
    fetchDataObj(base + "data/placements.js", "PLACEMENTS_DATA"),
    fetchDataObj(base + "data/offerings.js", "OFFERINGS"),
    fetchDataObj(base + "data/digest.js", "DIGEST_ARCHIVE"),
  ]);
  const lines = [];
  const instr = (site && site.instruments) || [];
  if (instr.length) {
    lines.push("ТЕКУЩИЕ ПРОДУКТЫ (доска, можно предложить сейчас):");
    for (const p of instr) {
      lines.push("- [" + p.id + "] " + [p.name, p.underlying && "базовый актив: " + p.underlying,
        catalogPrice(p), basketNote(p)].filter(Boolean).join(" · "));
    }
  }
  const offers = (off && off.items) || [];
  if (offers.length) {
    lines.push("", "НА РАЗМЕЩЕНИИ СЕЙЧАС (первичный рынок):");
    for (const o of offers) {
      lines.push("- [" + o.id + "] " + [o.name, o.reference && "базовый актив: " + o.reference,
        o.price != null && "цена " + o.price + "% номинала", offerTodayTxt(o), o.tenor && "срок " + o.tenor,
        o.isin && "ISIN " + o.isin, o.statusLabel].filter(Boolean).join(" · "));
    }
  }
  const idea = dig && dig.issues && dig.issues[0];
  if (idea && Array.isArray(idea.ideas) && idea.ideas.length) {
    lines.push("", "ИДЕЯ НЕДЕЛИ (дайджест, раздел «Дайджест» на сайте):");
    for (const i of idea.ideas) {
      lines.push("- " + [i.name, i.underlying && "актив: " + i.underlying,
        i.teaser].filter(Boolean).join(" · "));
    }
  }
  const iss = (plc && plc.issues) || [];
  if (iss.length) {
    lines.push("", "РАЗМЕЩЁННЫЕ ВЫПУСКИ (уже размещены; поиск по ISIN):");
    for (const i of iss) {
      const assets = (i.basket || []).map((b) => b.n).filter(Boolean).join(", ");
      const kind = i.kind === "participation" ? "участие в росте" : "купонный/автоколл";
      const pay = i.kind === "participation"
        ? (i.payoff && i.payoff.participationPct != null && "участие " + i.payoff.participationPct + "%")
        : (i.payoff && i.payoff.couponPa != null && "купон " + i.payoff.couponPa + "% годовых");
      lines.push("- " + [i.serial, "ISIN " + i.isin, kind, assets && "актив: " + assets,
        pay, i.bid != null && "Bid " + i.bid + "%"].filter(Boolean).join(" · "));
    }
  }
  CATALOG = { text: lines.join("\n"), at: now, instr, offers, issues: iss, ideas: (idea && idea.ideas) || [] };
  return CATALOG;
}

// Каталог для ЧАТА. Постам, утреннему обзору и подборкам [id] нужны для ссылок, поэтому общий
// текст не трогаем, а чату отдаём копию: без внутренних id (модель печатала их клиенту) и с
// пометкой «индикативно» у каждой цены — модель повторяет формулировку каталога
// (слово Руслана 05.10.2026: «везде индикативно»).
// Цена и объём к продаже на сегодня (поле today размещения, его ставит сейлз
// из админки) — строкой для каталога ассистента. Формат «цена N% номинала …»
// нужен chatCatalogText: он дописывает к такой цене «(индикативно)».
function offerTodayTxt(o) {
  const t = o && o.today;
  if (!t || t.price == null) return "";
  const d = String(t.date || "").split("-").reverse().join(".");
  return "цена " + t.price + "% номинала на " + d +
    (Number(t.volume) > 0 ? ", к продаже " + t.volume + " шт." : ", сегодня к продаже нет");
}

function chatCatalogText(text) {
  return String(text)
    .replace(/^- \[[^\]\n]+\] /gm, "- ")
    .replace(/((?:цена|премия|купон|коэффициент участия|участие в росте|участие|Bid) \d[\d.,]*%(?: номинала| годовых)?)/g, "$1 (индикативно)");
}

// Последний рубеж ответа чата: внутренние id каталога вычищаются, а ответ с процентами без
// слова «индикативно» получает строку-пометку. Правило промпта модель иногда нарушает
// (05.10.2026 напечатала клиенту «**W-GAZP-C100-1Y** — CALL 100 · Газпром…»).
function chatFinalize(reply, cat) {
  let out = String(reply || "");
  const ids = [].concat((cat && cat.instr) || [], (cat && cat.offers) || [])
    .map((x) => x && x.id).filter(Boolean).sort((a, b) => b.length - a.length);
  for (const id of ids) {
    if (out.indexOf(id) < 0) continue;
    const e = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out
      .replace(new RegExp("\\*\\*" + e + "\\*\\*\\s*[—–-]\\s*", "g"), "")
      .replace(new RegExp("\\[?" + e + "\\]?\\s*[·—–-]?\\s*", "g"), "");
  }
  if (/\d\s*%/.test(out) && !/индикатив/i.test(out)) out += "\n\nКотировки индикативные.";
  return out;
}

// Полные параметры инструмента доски — то, что видно в паспорте продукта на сайте.
function describeInstr(p) {
  const parts = ["Название: " + p.name, p.underlying && "Базовый актив: " + p.underlying];
  if (p.type === "warrant") {
    const cs = p.structure === "cs";
    parts.push("Тип: " + (cs ? "колл-спред (CALL с потолком)" : "CALL-варрант"));
    parts.push("Страйк K: " + p.strike + "% от начального уровня" + (p.strike2 ? ", потолок K₂: " + p.strike2 + "%" : ""));
    if (p.quote != null) parts.push("Котировка (премия): " + p.quote + "% от номинала, индикативно");
    parts.push("Выплата на экспирацию: max(S − K; 0) в % номинала" + (p.strike2 ? ", но не выше K₂ − K = " + (p.strike2 - p.strike) + "%" : "") +
      "; безубыток — уровень актива " + (p.strike + (p.quote || 0)) + "%");
  } else if (p.type === "discount") {
    if (p.quote != null) parts.push("Цена входа: " + p.quote + "% номинала (индикативно), погашение 100% при отсутствии кредитного события");
    if (p.about) parts.push("О компании: " + p.about);
  } else {
    // Остальные типы: та же строка условий, что в каталоге. Раньше у открытой карточки
    // бустера, автоколла или защиты капитала ассистент видел только название и срок.
    const cond = catalogPrice(p);
    if (cond) parts.push("Условия (индикативно): " + cond);
  }
  if (p.tenor) parts.push("Срок: " + p.tenor + (p.expiry ? " (до " + p.expiry + ")" : ""));
  if (p.minNom) parts.push("Мин. номинал: " + p.minNom + " ₽");
  return parts.filter(Boolean).join("\n");
}

// Контекст того, что клиент открыл прямо сейчас: по URL страницы находим инструмент доски
// (instrument.html?id=X, p/X.html, board.html#X — на доске паспорт пишется в hash), режим
// сравнения (board.html?cmp=A,B), выпуск первички (offerings.html#id) или идею дайджеста
// (digest.html#выпуск/идея). Агент отвечает про конкретный продукт, а не про каталог вообще.
function productContext(cat, pageUrl) {
  if (!pageUrl) return "";
  const findInstr = (id) => (cat.instr || []).find((x) => x.id === id);

  let m = pageUrl.match(/instrument\.html\?[^#]*\bid=([\w.-]+)/) ||
          pageUrl.match(/\/p\/([\w.-]+)\.html/) ||
          pageUrl.match(/board\.html(?:\?[^#]*)?#([\w.-]+)/);
  if (m) {
    const p = findInstr(decodeURIComponent(m[1]));
    if (p) return describeInstr(p);
  }

  // Сравнение на доске: клиент выбирает между продуктами — даём оба (три) целиком,
  // чтобы агент сравнивал по реальным параметрам, а не по названиям.
  m = pageUrl.match(/board\.html\?[^#]*\bcmp=([^&#]+)/);
  if (m) {
    const list = decodeURIComponent(m[1]).split(",").map((s) => s.trim()).filter(Boolean)
      .slice(0, 3).map(findInstr).filter(Boolean);
    if (list.length) {
      return "Клиент сравнивает эти продукты между собой:\n\n" +
        list.map(describeInstr).join("\n— — —\n");
    }
  }

  m = pageUrl.match(/offerings\.html(?:\?[^#]*)?#([\w.-]+)/);
  if (m) {
    const o = (cat.offers || []).find((x) => x.id === decodeURIComponent(m[1]));
    if (o) {
      return [
        "Название: " + o.name, o.kind && "Тип: " + o.kind, o.reference && "Базовый актив: " + o.reference,
        o.price != null && "Цена размещения: " + o.price + "% номинала",
        offerTodayTxt(o) && "Сегодня: " + offerTodayTxt(o), o.tenor && "Срок: " + o.tenor,
        o.isin && "ISIN: " + o.isin, o.venue && "Площадка: " + o.venue, o.statusLabel && "Статус: " + o.statusLabel,
        o.teaser,
      ].filter(Boolean).join("\n");
    }
  }

  // Дайджест: hash вида #<id выпуска>/<id идеи>. Идея — это продукт плюс наша аргументация,
  // её и отдаём: клиент спрашивает «почему вы так считаете» именно про этот текст.
  m = pageUrl.match(/digest\.html(?:\?[^#]*)?#[\w.-]+\/([\w.-]+)/);
  if (m) {
    const i = (cat.ideas || []).find((x) => x.id === decodeURIComponent(m[1]));
    if (i) {
      return ["Идея недели из дайджеста Rumberg.", "Название: " + i.name,
        i.underlying && "Базовый актив: " + i.underlying, i.teaser && "Тизер: " + i.teaser,
        i.hypothesis && "Наша гипотеза: " + i.hypothesis,
        i.situation && "Рыночная ситуация: " + i.situation,
        i.factors && i.factors.length && "Факторы за идею: " + i.factors.join("; "),
        i.conclusion && "Вывод: " + i.conclusion,
        i.how && "Как заработать: " + i.how, i.payout && "Структура выплаты: " + i.payout,
        i.tenor && "Срок: " + i.tenor,
      ].filter(Boolean).join("\n");
    }
  }
  return "";
}

// Адрес посетителя. Сайт ходит в воркер через наш сервер (nginx /api/ → workers.dev), поэтому в
// CF-Connecting-IP стоит адрес сервера, и лимиты по нему были общими на всех посетителей. Настоящий
// адрес nginx кладёт в X-Real-IP. Верим ему, ТОЛЬКО если запрос пришёл с нашего сервера: иначе любой
// подставит заголовок, зайдя на workers.dev напрямую, и обойдёт лимит. Адреса сервера — PROXY_IPS
// (через запятую), по умолчанию IPv4 и IPv6 VPS invest.rumberg.ru.
const PROXY_IPS_DEF = "5.42.116.58,2a03:6f00:a::2:db23";
function clientIp(request, env) {
  const cf = String(request.headers.get("CF-Connecting-IP") || "").trim();
  const real = String(request.headers.get("X-Real-IP") || "").trim();
  const proxies = String((env && env.PROXY_IPS) || PROXY_IPS_DEF).split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (cf && real && proxies.includes(cf.toLowerCase()) && /^[0-9a-fA-F:.]{3,45}$/.test(real)) return real;
  return cf || "anon";
}

async function handleChat(request, env, cors, ctx) {
  // Защита от абуза: только с нашего сайта (если задан ALLOW_ORIGIN)
  const origin = request.headers.get("Origin") || "";
  if (env.ALLOW_ORIGIN && env.ALLOW_ORIGIN !== "*" && origin && origin !== env.ALLOW_ORIGIN) {
    return json({ ok: false, error: "forbidden_origin" }, 403, cors);
  }

  // Антиспам по IP посетителя (если настроен биндинг Rate Limiting CHAT_RATE_LIMIT; иначе шаг пропускается)
  if (env.CHAT_RATE_LIMIT) {
    const ip = clientIp(request, env);
    try {
      const rl = await env.CHAT_RATE_LIMIT.limit({ key: ip });
      if (rl && rl.success === false) return json({ ok: false, error: "rate_limited" }, 429, cors);
    } catch (e) { /* биндинг недоступен — не блокируем */ }
  }

  // Гео-гейт: страна клиента (Cloudflare проставляет request.cf.country). Для стран из
  // списка AI-чат отключаем — виджет покажет вежливый фолбэк в Telegram. Список — через env.
  const blocked = (env.CHAT_BLOCKED_COUNTRIES || "").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
  const country = (request.cf && request.cf.country) || "";
  if (country && blocked.includes(country)) {
    return json({ ok: false, error: "region_unavailable" }, 200, cors);
  }

  let data;
  try { data = await request.json(); } catch { return json({ ok: false, error: "bad_json" }, 400, cors); }

  // История: не более 20 последних сообщений, каждое ≤ 2000 символов
  const raw = Array.isArray(data.messages) ? data.messages.slice(-20) : [];
  const messages = [];
  for (const m of raw) {
    const role = m && m.role === "assistant" ? "assistant" : "user";
    const content = (m && typeof m.content === "string" ? m.content : "").trim().slice(0, 2000);
    if (content) messages.push({ role, content });
  }
  if (!messages.length) return json({ ok: false, error: "empty" }, 422, cors);
  if (messages[messages.length - 1].role !== "user") return json({ ok: false, error: "last_not_user" }, 422, cors);

  const pageTitle = String((data.page && data.page.title) || "").slice(0, 200);
  const pageUrl = String((data.page && data.page.url) || "").slice(0, 300);
  let cat = { text: "", instr: [], offers: [], ideas: [] };
  try { cat = await buildCatalog(env); } catch (e) { /* каталог необязателен */ }
  const prodCtx = productContext(cat, pageUrl);
  // Режим партнёра: рабочий стол (me.html) прикладывает к запросу пару ID+ключ.
  // Валидная пара — тот же deskLogin, что у /stats и /picks — включает блок про
  // выпуски партнёра. Невалидная или отсутствующая просто игнорируется: чат
  // отвечает как обычному посетителю, ошибкой это не является.
  let partnerMode = false, partnerCtx = "", partnerHasDeals = false, partnerRef = "";
  if (data.partner && data.partner.id && data.partner.key) {
    const pwho = await deskLogin(env, data.partner.id, data.partner.key);
    if (pwho) {
      partnerMode = true; partnerRef = pwho.ref;
      await recordAct(env, pwho.ref, "ask", "");
      try {
        const pdeals = await dealsGet(env, pwho.ref);
        partnerHasDeals = pdeals.length > 0;
        partnerCtx = partnerChatContext(pdeals, cat.issues || []);
      } catch (e) { /* книга необязательна */ }
    }
  }
  let morn = null;
  try { morn = await morningContext(env); } catch (e) { /* контекст необязателен */ }
  const system = SYSTEM_PROMPT +
    (cat.text ? "\n\n=== АКТУАЛЬНЫЙ КАТАЛОГ ===\n" + chatCatalogText(cat.text) : "") +
    (morn ? "\n\n=== РЫНОЧНЫЙ КОНТЕКСТ (" + morn.label + ", аналитика Rumberg) ===\n" + morn.news +
            "\nИспользуй как фон при вопросах о рынке, ссылайся как на «наш утренний обзор». " +
            "О событиях позже этой даты данных нет — так и говори. Прогнозов и обещаний доходности из него не выводи." : "") +
    (pageTitle ? `\n\nСейчас клиент на странице: «${pageTitle}»${pageUrl ? " (" + pageUrl + ")" : ""}.` : "") +
    (prodCtx ? "\n\n=== ПРОДУКТ, КОТОРЫЙ КЛИЕНТ СЕЙЧАС СМОТРИТ (отвечай в первую очередь про него) ===\n" + prodCtx : "") +
    (partnerMode ? "\n\n=== РЕЖИМ ПАРТНЁРА (рабочий стол) ===\n" +
      "Сейчас с тобой говорит НЕ клиент, а партнёр-агент Rumberg: он продаёт наши продукты своим клиентам и пишет со своего рабочего стола. Помогай ему готовить ответы клиентам: объясняй параметры его выпусков простыми словами, предлагай нейтральные формулировки для разговора с клиентом, сравнивай с продуктами каталога. Запрет инвестрекомендаций и правила стиля действуют и здесь. Кнопку «Обсудить с Румбергом» ему предлагать не нужно — он и так на связи со своим менеджером Rumberg.\n" +
      (partnerCtx ? "Выпуски этого партнёра (наши данные, все параметры публичные):\n" + partnerCtx
                  : partnerHasDeals
                    ? "Данные по выпускам этого партнёра сейчас недоступны — отвечай по каталогу и его выпуски не выдумывай."
                    : "Размещённых выпусков за этим партнёром в наших данных пока нет.") +
      "\nОбъёмы сделок и вознаграждение партнёра тебе не переданы — про них отвечай, что точные цифры видны на его столе." : "");

  const provider = (env.CHAT_PROVIDER || "yandex").toLowerCase();

  // Стриминг: фронт просит stream:true, провайдер умеет SSE (deepseek/claude).
  // Ответ печатается по мере генерации — ощущение скорости. Ошибки отдаём обычным
  // JSON: фронт различает по Content-Type и уходит в старую ветку.
  if (data.stream === true && (provider === "deepseek" || provider === "claude")) {
    return streamChat(provider, system, messages, env, cors);
  }

  // Расчёт варрантов (см. блок «Расчёт варрантов в чате»): только deepseek, только
  // за гейтом квалинвестора (chat.js шлёт qual:true) или на рабочем столе партнёра.
  const pricing = provider === "deepseek" && pricerEnabled(env) && (data.qual === true || partnerMode);

  let reply, priced = [];
  try {
    if (pricing) {
      const out = await chatWithPricing(system, messages, env, {
        partnerMode,
        who: partnerMode ? "site-desk" : "site-chat",
        page: pageUrl, title: pageTitle, partnerRef,
        limiter: env.CHAT_RATE_LIMIT,
        ip: clientIp(request, env),
        cat,
      });
      reply = out.reply; priced = out.priced;
    }
    else if (provider === "deepseek") reply = await callDeepSeek(system, messages, env);
    else if (provider === "claude") reply = await callClaude(system, messages, env);
    else reply = await callYandex(system, messages, env);
  } catch (e) {
    const msg = String((e && e.message) || e);
    return json({ ok: false, error: msg }, msg === "not_configured" ? 503 : 502, cors);
  }

  reply = chatFinalize(reply, cat);

  // Лог диалога (без контактов: вопрос/ответ/страница) — в отдельный тихий TG-чат,
  // если задан CHAT_LOG_CHAT_ID. Не задерживаем ответ клиенту: waitUntil, где доступен.
  // У расчётов в лог (внутренний) добавляется справедливая цена прайсера — видно наценку.
  if (env.CHAT_LOG_CHAT_ID && reply) {
    const q = messages[messages.length - 1].content.slice(0, 600);
    const fairs = priced.filter((o) => o.ok).map((o) => (o.code ? "[" + calcShow(o.code) + "] " : "") + (o.log ||
      (o.ticker + " " + o.type + " " + o.strike + " " + o.tenor +
      ": прайсер (вола +" + PRICE_VOL_SLIP + ") " + priceNum(o.fair) + "%, клиенту " + priceNum(o.quote) + "%")));
    const logP = tg(env, "sendMessage", {
      chat_id: env.CHAT_LOG_CHAT_ID, parse_mode: "HTML", disable_web_page_preview: true,
      text: "💬 <b>AI-чат</b>" + (pageTitle ? " · " + esc(pageTitle) : "") +
        "\n<b>Q:</b> " + esc(q) + "\n<b>A:</b> " + esc(String(reply).slice(0, 500)) +
        (fairs.length ? "\n<b>Расчёт:</b> " + esc(fairs.join("; ")) : ""),
    }).catch(() => {});
    if (ctx && ctx.waitUntil) ctx.waitUntil(logP); else await logP;
  }

  return json({ ok: true, reply: reply || "Извините, не удалось сформировать ответ." }, 200, cors);
}

// --- Стриминг ответа ассистента (SSE) ---
// Отдаём SSE провайдера КАК ЕСТЬ, без нашего JS в петле стрима: тело апстрима
// уходит клиенту напрямую, байты перекладывает сам runtime.
// Почему так, а не «свой протокол»: попытки трансформировать поток в воркере
// (и через body.pipeThrough(JS-трансформ), и через ручной насос с ctx.waitUntil)
// в бою стабильно вставали после ~700–800 байт — соединение висело без ошибки и
// без закрытия. Прямой проброс этот класс проблем убирает.
// Разбор формата (OpenAI-совместимый choices[0].delta.content у deepseek либо
// Anthropic delta.text) делает фронт — см. readStream() в chat.js.
// Побочный эффект: тихий лог диалога (CHAT_LOG_CHAT_ID) для стримовых ответов не
// пишется — воркер их текст не видит. Для нестримовой ветки лог сохранён.
async function streamChat(provider, system, messages, env, cors) {
  let upstream;
  try {
    upstream = provider === "claude"
      ? await callClaude(system, messages, env, { stream: true })
      : await callDeepSeek(system, messages, env, { stream: true });
  } catch (e) {
    const m = String((e && e.message) || e);
    return json({ ok: false, error: m }, m === "not_configured" ? 503 : 502, cors);
  }
  if (!upstream || !upstream.ok || !upstream.body) {
    return json({ ok: false, error: "upstream_" + (upstream ? upstream.status : "no_body") }, 502, cors);
  }

  // Тело апстрима уходит клиенту напрямую — байты перекладывает runtime, нашего JS
  // в петле стрима нет. Формат SSE провайдера разбирает фронт (readStream в chat.js).
  return new Response(upstream.body, {
    headers: {
      ...cors,
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

// YandexGPT (Yandex Cloud Foundation Models) — основной провайдер /chat
async function callYandex(system, messages, env, opts = {}) {
  const key = (env.YANDEX_API_KEY || "").trim();
  const folder = (env.YANDEX_FOLDER_ID || "").trim();
  if (!key || !folder) throw new Error("not_configured");
  const model = (env.YANDEX_MODEL || "yandexgpt/latest").trim();
  const body = {
    modelUri: "gpt://" + folder + "/" + model,
    completionOptions: { stream: false,
      temperature: opts.temperature != null ? opts.temperature : 0.3,
      // бюджет обязан приходить снаружи: утренний JSON в 800 токенов не влезает
      maxTokens: String(opts.maxTokens != null ? opts.maxTokens : 800) },
    messages: [{ role: "system", text: system }].concat(
      messages.map((m) => ({ role: m.role, text: m.content }))
    ),
  };
  const r = await fetch("https://llm.api.cloud.yandex.net/foundationModels/v1/completion", {
    method: "POST",
    headers: { "Authorization": "Api-Key " + key, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error("upstream_" + r.status);
  const data = await r.json();
  const alt = data && data.result && data.result.alternatives && data.result.alternatives[0];
  return ((alt && alt.message && alt.message.text) || "").trim();
}

// DeepSeek (OpenAI-совместимый API) — провайдер /chat (CHAT_PROVIDER=deepseek)
async function callDeepSeek(system, messages, env, opts = {}) {
  const key = (env.DEEPSEEK_API_KEY || "").trim();
  if (!key) throw new Error("not_configured");
  const model = (opts.model || env.DEEPSEEK_MODEL || "deepseek-chat").trim();
  const r = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: { "Authorization": "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: [{ role: "system", content: system }].concat(
        messages.map((m) => ({ role: m.role, content: m.content }))
      ),
      temperature: opts.temperature != null ? opts.temperature : 0.3,
      max_tokens: opts.maxTokens != null ? opts.maxTokens : 800, stream: !!opts.stream,
      // json-режим: модель обязана вернуть валидный JSON (нужен утреннему конвейеру)
      ...(opts.json ? { response_format: { type: "json_object" } } : {}),
      // инструменты (расчёт варрантов в чате): модель сама решает, звать ли их
      ...(opts.tools ? { tools: opts.tools, tool_choice: "auto" } : {}),
    }),
  });
  if (opts.stream) return r;   // сырой ответ — его SSE перекладывает streamChat()
  if (!r.ok) throw new Error("upstream_" + r.status);
  const data = await r.json();
  const c = data && data.choices && data.choices[0];
  // json-режим: упор в max_tokens отдаёт недописанный JSON без внешних признаков —
  // сигналим вызывающему, чтобы ретрай знал настоящую причину, а не гадал
  if (opts.json && c && c.finish_reason === "length") throw new Error("upstream_length");
  const content = ((c && c.message && c.message.content) || "").trim();
  // raw: вызывающему нужны и вызовы инструментов, не только текст
  if (opts.raw) return { content, toolCalls: (c && c.message && c.message.tool_calls) || [] };
  return content;
}

// Claude (Anthropic) — запасной провайдер (CHAT_PROVIDER=claude) и провайдер постов
async function callClaude(system, messages, env, opts = {}) {
  if (!env.ANTHROPIC_API_KEY) throw new Error("not_configured");
  const body = {
    model: opts.model || env.CHAT_MODEL || "claude-haiku-4-5",
    max_tokens: opts.maxTokens != null ? opts.maxTokens : 500,
    system, messages,
  };
  if (opts.temperature != null) body.temperature = opts.temperature;
  if (opts.stream) body.stream = true;
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (opts.stream) return r;   // сырой ответ — его SSE перекладывает streamChat()
  if (!r.ok) throw new Error("upstream_" + r.status);
  const data = await r.json();
  return (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
}

// ============================================================================
// Расчёт варрантов и защиты капитала в чате (05.10.2026, запрос Руслана: «пишешь „запрайсь колл
// опцион на Сбер на 2 года" — он прайсит»). Модель только разбирает фразу и
// вызывает инструмент price_warrant. Цену считает прайсер Rumberg
// (api.rumberg.ru) через MCP-сервер подрядчика (neurocodelabs/mcp_pricerbackend,
// его инструмент price_vanilla). Наценку и текст ответа собирает КОД — как в
// утреннем посте: цифры, которые увидит клиент, модель не пишет.
//
// Справедливая цена прайсера (pv_pct) не уходит ни модели, ни клиенту — только
// котировка с нашей наценкой. Описание сделки от прайсера («Автокол-нота…») и
// ссылку на терминал не показываем.
//
// Включается двумя переменными; без них инструмента нет и чат работает как раньше:
//   PRICER_MCP_URL — адрес MCP-сервера, напр. https://<хост>/mcp (Streamable HTTP)
//   PRICER_MCP_KEY — bearer-ключ вызывающего (секрет). На стороне MCP этому
//                    вызывающему стоит разрешить только vanilla и поставить лимит.
// Считает только тем, кто прошёл гейт квалинвестора (chat.js шлёт qual:true), и
// партнёрам на рабочем столе. Только провайдер deepseek (нужны инструменты).
// ============================================================================
// Маржа: цена прайсера делится на 0,8, то есть маржа — 20% в цене клиента (= +25% к
// справедливой цене); это ФИНАЛЬНАЯ цена клиенту, она же на доске, подпись при ней — только
// «индикативно». Решение Руслана 05.10.2026 (на день ставили ÷ 0,85 с подписью «наша цена
// (оффер)» — отменено: «делим на 0.8, должно появиться только „индикативно", цена финальная»).
const PRICE_MARGIN_SHARE = 0.20;
// Порог котировки: ниже 1,5% номинала цену клиенту не показываем вовсе (решение Руслана
// 05.10.2026) — далёкие страйки и короткие сроки дают копеечные опционы, где наценка и
// округление до 0,25 весят больше самой цены. Порог — по котировке КЛИЕНТУ (после наценки).
const PRICE_MIN_QUOTE = 1.5;
const PRICE_LOW_TEXT = "При таких условиях опцион стоит меньше полутора процентов номинала — такие котировки в чате не показываем. " +
  "Попробуйте страйк ближе к текущей цене или срок длиннее, либо нажмите «Обсудить с Румбергом» — посчитает менеджер.";
const PRICE_STEP = 0.25;            // котировка клиенту — вверх до 0,25 п. (шаг доски)
const PRICE_MAX_CALLS = 3;          // расчётов в одном ответе, не больше
// Вол-слиппадж (решение Руслана 18.11.2026): волатильность сдвигается на 5 волов ПРОТИВ клиента. CALL, PUT и
// колл внутри защиты капитала клиент покупает — вола выше; в автоколле клиент продаёт волатильность (условный
// пут на худшую бумагу) — вола ниже. Сдвигается вся поверхность (vol_shift сервера прайсинга, скью и кривизна
// сохраняются). Маржа (÷ 0,8 у CALL/PUT, 2% × срок у защиты и автоколла) — сверх этого.
const PRICE_VOL_SLIP = 5;
// У автоколла слиппадж меньше (решение Руслана 18.11.2026: «прайсинг автоколов очень плохой, давай слиппадж
// уменьшать»): −5 волов поверх маржи 2% × срок срезали купон на 2–3,5 п. (Сбер 2 года — 3,5% годовых).
// Каждый вол — примерно 0,5–1 п. купона. Из показанных 5 / 3 / 2 / 1 / 0 Руслан выбрал 1.
const AC_VOL_SLIP = 1;
const PRICE_TIMEOUT_MS = 60000;     // прайсер на прогретом сервере отвечает за 3–6 с
const PRICE_UNLISTED_TIMEOUT_MS = 25000;  // тикер не из справочника: существующий находится за секунды
const PRICE_CACHE_MS = 10 * 60 * 1000;
const PRICE_DAYS_MIN = 7, PRICE_DAYS_MAX = 5 * 366;
const PRICE_CACHE = new Map();      // условия + дата → готовый ответ; живёт в изоляте
// Колл-спред в чате (30.11.2026; на доске 20 колл-спредов из 72 варрантов, а чат отправлял их к менеджеру). Это CALL
// с потолком: выплата max(S − K; 0), но не больше K₂ − K, в % номинала (S, K, K₂ — в % от текущей цены, как в lib.js).
// Считает прайсер одним расчётом — price_vanilla с cap: второй колл на потолке берётся со своей волатильностью из улыбки.
// Сверено 30.11.2026 на боевом: Сбер 100–150 на 2 года — 17,35 одним расчётом и 25,51 − 1,5 × 5,445 = 17,34 двумя
// коллами (цена колла у прайсера — в % страйка, см. priceWarrant).
// Вола: у колл-спреда клиент бывает и покупателем, и продавцом волатильности (NVDA 100–150 на 2 года при воле 70%
// дешевеет с ростом волы — колл на потолке почти «на деньгах»). Поэтому считаем при +5 и −5 и берём большую цену —
// запас против клиента в любую сторону. Маржа и порог — как у CALL: ÷ 0,8 вверх до 0,25, не ниже 1,5%.
const CS_K2_GAP = 50;          // «колл-спред» без уровней — потолок на 50 п. выше страйка (100–150, как на доске)
const CS_WIDTH_MIN = 5, CS_K2_MAX = 400;
const CS_PUT_TEXT = "Пут-спред в чате пока не считаю — посчитает менеджер: нажмите «Обсудить с Румбергом».";

const PRICE_TOOL = {
  type: "function",
  function: {
    name: "price_warrant",
    description: "Посчитать индикативную цену опциона для клиента: обычный CALL или PUT на один базовый актив, " +
      "а также колл-спред — CALL с потолком выплаты (strike2_pct). Другие продукты этим инструментом не считаются. " +
      "Ответ с ценой клиенту соберёт сервер.",
    parameters: {
      type: "object",
      properties: {
        underlying: { type: "string", description: "Тикер базового актива, как на бирже: SBER, GAZP, LKOH, YDEX, NVDA. " +
          "Для ОФЗ — «ОФЗ» и номер выпуска: «ОФЗ 26238». " +
          "Если клиент назвал компанию словами и тикер неизвестен — название как есть." },
        option_type: { type: "string", enum: ["call", "put"], description: "call — на рост, put — на падение." },
        tenor: { type: "string", description: "Срок: '2Y', '18M', '6M', '90D' или дата экспирации YYYY-MM-DD." },
        strike_pct: { type: "number", description: "Страйк в % от текущей цены актива. По умолчанию 100." },
        strike_abs: { type: "number", description: "Страйк ценой актива в его валюте, если клиент назвал сумму: " +
          "«страйк 1500 рублей» → 1500, «страйк 300 долларов» → 300. Тогда strike_pct не передавай." },
        strike2_pct: { type: "number", description: "Только для колл-спреда (CALL с потолком): потолок в % от текущей цены актива. " +
          "«Колл-спред 100–150», «колл с потолком 150%» → 150; «колл с потолком роста +30%» → 130. " +
          "Клиент сказал «колл-спред», а потолок не назвал — не передавай. Для обычного колла и для пута не передавай." },
      },
      required: ["underlying", "option_type", "tenor"],
    },
  },
};

// ── Защита капитала в чате (06.10.2026, «давай учить AI чат считать структуры с защитой
// капитала»). Структуру целиком оценивает прайсер — его продукт participation (облигация с
// защитой + колл): номинал он дисконтирует по своей кривой (решение Руслана 06.10.2026:
// «переходим на кривую прайсера»). Продаём ПО 100% НОМИНАЛА, меняется только участие — как на
// доске («продаём по 100% фондированные структуры, меняем только КУ»): участие подбирается так,
// чтобы цена прайсера плюс наша маржа 2% номинала в год × срок была ровно 100%, вниз до десятков.
// Защита, страйк и потолок — условия клиента; не названы — защита 100%, рост от текущей цены,
// без потолка. Участие клиент не задаёт.
const PROT_MARGIN_PA = 2;            // наша маржа, % номинала в год
const PROT_DAYS_MIN = 182, PROT_DAYS_MAX = 5 * 366;
const PROT_FLOOR_MIN = 70;           // защита ниже 70% — уже не «защита капитала»
const PROT_STEP = 10, PROT_MIN_PART = 10;   // участие — вниз до десятков; ниже 10% не показываем
const PROT_BOND_TEXT = "Защиту капитала на облигации в чате пока не считаю. " +
  "Нажмите «Обсудить с Румбергом» — посчитает менеджер.";
// Защиту капитала считаем ТОЛЬКО в рублях (решение Руслана 06.10.2026: «пока исходим, что считаем
// всё в рублях»). Рублёвая структура на актив в другой валюте — это quanto, а у прайсера он сейчас
// отдаёт опционную часть ≈ 0 при любой модели (NVDA, SPY: участие 1% и 100% стоят одинаково) —
// такая цена была бы просто ценой облигации. Поэтому такие активы — к менеджеру.
const PROT_FX_TEXT = "Защиту капитала в чате считаю в рублях, а по активам, которые торгуются в другой валюте " +
  "(например, акции США), рублёвый расчёт пока недоступен. Нажмите «Обсудить с Румбергом» — посчитает менеджер.";
const PROT_CAP_RE = /потол\p{L}*|(?:^|[^\p{L}])cap(?![\p{L}])|до\s*\+\s*\d+/iu;
// Клиент назвал защиту числом, а модель её не передала — переспрашиваем, а не считаем по умолчанию.
const PROT_FLOOR_RE = /защит\p{L}*\s*(?:капитала\s*)?(?:на\s+|в\s+)?[—:-]?\s*\d{2,3}\s*%|\d{2,3}\s*%[\s-]*(?:\p{L}{1,4}\s+)?защит/iu;

const PROT_TOOL = {
  type: "function",
  function: {
    name: "price_protection",
    description: "Посчитать облигацию с защитой капитала на ОДИН базовый актив: клиент платит 100% номинала, " +
      "на погашение получает не меньше уровня защиты и долю роста актива (участие). Участие и ответ клиенту посчитает сервер.",
    parameters: {
      type: "object",
      properties: {
        underlying: { type: "string", description: "Тикер базового актива, как на бирже: SBER, GAZP, LKOH, YDEX, NVDA. " +
          "Для ОФЗ — «ОФЗ» и номер выпуска: «ОФЗ 26238». " +
          "Если клиент назвал компанию словами и тикер неизвестен — название как есть." },
        tenor: { type: "string", description: "Срок: '2Y', '3Y', '18M' или дата погашения YYYY-MM-DD." },
        protection_pct: { type: "number", description: "Уровень защиты в % номинала. По умолчанию 100 (полная защита). " +
          "«Защита 90%», «с 80% защитой» → 90, 80." },
        strike_pct: { type: "number", description: "С какого уровня актива считается рост, в % от текущей цены. " +
          "По умолчанию 100. «Рост засчитывается от +5%» → 105." },
        cap_pct: { type: "number", description: "Потолок роста актива в процентах, только если клиент его назвал: " +
          "«до +50%», «с потолком 50%», «потолок 150% от текущей цены» → 50. Без потолка не передавай." },
      },
      required: ["underlying", "tenor"],
    },
  },
};

// ── Автоколл в чате (13.11.2026, «давай учить AI агента прайсить автоколы») ─────────────────
// Автоколлируемая облигация (Phoenix): условный купон, досрочное погашение, барьер на погашении.
// Корзина — по худшей бумаге (worst-of), как у автоколлов доски. Считает прайсер (его продукт
// autocall). Два запроса — решение Руслана 13.11.2026:
//   «вот цена, вот параметры — посчитай купон»: купон, при котором цена прайсера + наша маржа = цена
//     клиента (цена не названа — 100% номинала);
//   «вот купон, вот параметры — посчитай цену»: цена клиенту = цена прайсера + наша маржа.
// Маржа в обоих — 2% номинала в год × срок («давай его заложим 2% в год»). Только российские активы
// в рублях (решение Руслана 13.11.2026): по акциям США у прайсера завышенная волатильность (TSLA 67%,
// NVDA 70%) — купоны выходили 30–46% годовых против 16–20% у тех же корзин на доске.
// Цена автоколла у прайсера — Монте-Карло, и случайные числа зависят от условий запроса: при тех же
// условиях цена повторяется (и через часы), а при купоне 10,101…10,108% Сбер на 2 года стоил от
// 97,20 до 97,51 (n_sims на это не влияет — проверено 13.11.2026). В ожидании цена линейна по
// купону (купон не меняет траекторий), поэтому в
// обоих режимах берём прямую по МНК по четырём расчётам: купон — по точкам 0% и 40%, затем ±3 п.
// вокруг первой оценки; цена — по точкам ±1 и ±3 п. вокруг купона клиента. Ошибка — около 0,25 п.
// купона или 0,1–0,2 п. цены. Купон округляем вниз до 0,5%, цену — вверх до 0,25%.
const AC_MARGIN_PA = 2;               // наша маржа, % номинала в год
// За какой срок берётся маржа. "term" — за полный срок выпуска (таблица маржи: 2% годовых × срок).
// "life" — за ожидаемый срок жизни: автоколл с отзывом от 100% обычно гасится в первые кварталы
// (Сбер, 2 года: в среднем меньше полугода), и маржа за полный срок съедает купон — 18% без маржи,
// 6,5% с маржой 4 п. против 16% с маржой за срок жизни (замер 13.11.2026). Решение Руслана от
// 13.11.2026: маржа за полный срок ("term"). Режим "life" оставлен выключенным, не включать без его слова.
const AC_MARGIN_BASE = "term";
const AC_DAYS_MIN = 182, AC_DAYS_MAX = 5 * 366;
const AC_MAX_UND = 5;                 // бумаг в корзине
const AC_MAX_CALLS = 2;               // автоколлов в одном ответе (каждый — 4 расчёта)
const AC_STEP = 0.5, AC_MIN_CPN = 2, AC_MAX_CPN = 60;   // купон, % годовых
const AC_PRICE_STEP = 0.25, AC_PRICE_MIN = 70, AC_PRICE_MAX = 110;   // цена клиенту, % номинала
const AC_PROBE = [0, 40], AC_NEAR = 3;
const AC_BARRIER_DEF = 70, AC_CALL_DEF = 100;
const AC_FREQ = {
  monthly: { per: 12, word: "раз в месяц", tag: "купон ежемесячно" },
  quarterly: { per: 4, word: "раз в квартал", tag: "" },
  semiannual: { per: 2, word: "раз в полгода", tag: "купон раз в полгода" },
  annual: { per: 1, word: "раз в год", tag: "купон раз в год" },
};
const AC_FX_TEXT = "Автоколл в чате считаю на российские акции и индексы в рублях. По зарубежным активам расчёт в чате пока " +
  "недоступен — нажмите «Обсудить с Румбергом», посчитает менеджер.";
const AC_BOND_TEXT = "Автоколл на облигации в чате не считаю. Нажмите «Обсудить с Румбергом» — посчитает менеджер.";
// Клиент назвал барьер, уровень досрочного погашения, купон или цену числом, а модель их не
// передала — переспрашиваем, а не считаем по умолчанию. Что именно назвал клиент, разбирает
// acSaid. Число относим к слову, только если между ними нет запятой и другого параметра: иначе
// «автоколл на Сбер с барьером 60%» читалось как «отзыв при 60%» (слово «автоколл» + число), а
// «первый год без отзыва, барьер 60%» — как уровень отзыва (поймано проверкой 13.11.2026: чат
// переспрашивал про досрочное погашение при верно разобранной просьбе). И число должно быть
// похоже на свой параметр: «цена при 15% купоне» — не цена 15%.
const AC_GAP = "(?:(?!барьер|отзыв|триггер|купон|цен[аыеуо])[^\\d\\n,;()]){0,30}";
const AC_NUM = "(\\d{1,3}(?:[.,]\\d+)?)\\s*%";
const AC_SAID = {
  // «барьер 60%», «барьером защиты на погашении 65%», «купонный барьер 80%»
  barrier: [new RegExp("барьер\\p{L}*" + AC_GAP + AC_NUM, "giu"), 40, 100],
  // «отзыв от 105%», «автоотзыв при 100%», «триггер 105%», «досрочное погашение при 105%», «автоколл при 105%»
  call: [new RegExp("(?:(?:авто)?отзыв\\p{L}*|триггер\\p{L}*|досрочн\\p{L}*\\s+погаш\\p{L}*)" + AC_GAP + AC_NUM +
    "|автокол\\p{L}*\\s+(?:при|от|на\\s+уровне)\\s+" + AC_NUM, "giu"), 80, 130],
  // «купон 15%», «купоном не ниже 12,5% годовых», «15% купон» — но не «купонный барьер 70%»
  // и не «барьер 60% купон ежемесячно»
  coupon: [new RegExp("купон(?!н)\\p{L}*\\s*(?:в\\s+|на\\s+уровне\\s+|не\\s+ниже\\s+|от\\s+|около\\s+|[—–:=-]\\s*)?" + AC_NUM +
    "|" + AC_NUM + "(?:-?\\p{L}{2,4})?(?:\\s+годовых)?\\s+купон(?!н)\\p{L}*(?!\\s+(?:ежемесячн|ежекварт|помесячн|раз\\s|кажд))", "giu"), 0.5, 60],
  // «цена 98%», «по цене 97,5%», «за 99% номинала», «98% от номинала»; «цен» — с начала слова,
  // иначе ловится «оцени на 12 месяцев»
  price: [new RegExp("(?:^|[^\\p{L}])цен\\p{L}*" + AC_GAP + AC_NUM + "|" + AC_NUM + "\\s*(?:от\\s+)?номинал", "giu"), 70, 110],
};
function acSaid(text) {
  const out = {};
  for (const k in AC_SAID) {
    const [re, lo, hi] = AC_SAID[k];
    out[k] = false;
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      const v = Number(String(m[1] || m[2] || "").replace(",", "."));
      if (v >= lo && v <= hi) { out[k] = true; break; }
    }
    re.lastIndex = 0;
  }
  return out;
}

const AC_TOOL = {
  type: "function",
  function: {
    name: "price_autocall",
    description: "Посчитать автоколл (автоколлируемую облигацию с условным купоном и досрочным погашением) на ОДИН " +
      "российский актив или корзину до 5 российских бумаг по худшей бумаге (worst-of). Два режима: клиент назвал цену " +
      "(или не назвал ничего — цена 100% номинала) — сервер посчитает купон; клиент назвал купон — сервер посчитает цену. " +
      "Ответ клиенту соберёт сервер.",
    parameters: {
      type: "object",
      properties: {
        underlyings: { type: "array", items: { type: "string" }, description: "Базовые активы: один или корзина до 5 бумаг. " +
          "Тикеры как на бирже: SBER, GAZP, LKOH, YDEX, IMOEX. Не знаешь тикер — название компании как есть." },
        tenor: { type: "string", description: "Срок: '2Y', '3Y', '18M' или дата погашения YYYY-MM-DD." },
        price_pct: { type: "number", description: "Цена для клиента в % номинала, если клиент её назвал и просит посчитать " +
          "купон: «по цене 98%», «за 97,5% номинала» → 98, 97.5. Не назвал ни цену, ни купон — не передавай (будет 100%)." },
        coupon_pa: { type: "number", description: "Купон в % годовых, если клиент его назвал и просит посчитать цену: " +
          "«купон 15%», «с купоном 12% годовых» → 15, 12. Вместе с price_pct не передавай." },
        barrier_pct: { type: "number", description: "Барьер защиты на погашении, % от начального уровня: если худшая бумага " +
          "на погашении ниже него — выплата по её перформансу. По умолчанию 70. «Барьер 60%», «защита до −40%» → 60." },
        coupon_barrier_pct: { type: "number", description: "Купонный барьер, % от начального уровня: купон платится, если " +
          "худшая бумага не ниже него. По умолчанию равен барьеру защиты; передавай, только если клиент назвал его отдельно." },
        autocall_pct: { type: "number", description: "Уровень досрочного погашения (автоотзыва), % от начального уровня. " +
          "По умолчанию 100. «Отзыв от 105%» → 105." },
        frequency: { type: "string", enum: ["monthly", "quarterly", "semiannual", "annual"],
          description: "Как часто наблюдения и купоны. По умолчанию quarterly (раз в квартал); «ежемесячно» → monthly." },
        no_call_months: { type: "number", description: "Сколько первых месяцев выпуск нельзя погасить досрочно, если клиент " +
          "назвал: «первый год без отзыва» → 12, «первые полгода» → 6." },
        memory: { type: "boolean", description: "Эффект памяти: пропущенные купоны выплачиваются позже. По умолчанию true; " +
          "«без памяти» → false." },
      },
      required: ["underlyings", "tenor"],
    },
  },
};

// ── Реверс-конвертибл в чате (23.11.2026, «реверс конвертибл может агент прайсить? Типо Deposit + Put опцион,
// премия по которому выдаётся через купон?»). Отдельного продукта у прайсера нет — собираем из двух расчётов
// price_vanilla на тот же пут: в обёртке warrant (премия пута) и в обёртке note с защитой 100% (номинал на
// погашении плюс пут). Разница — номинал, дисконтированный по кривой прайсера (сверено 23.11.2026 с дисконтом
// из price_participation: 86,905 против 86,910 у Сбера на год). Обе цены — модель Analytic, повторяются точь-в-точь.
// Выплата — как у реверс-конвертиблов доски (lib.js PAYOFF.revconv): актив на погашении не ниже страйка K —
// 100% номинала, ниже — 100·S/K; купон платится при любом уровне актива. Справедливая цена при купоне за срок c:
//   100·DF − (100/K)·пут + c·DF.
// Решения Руслана 23.11.2026: маржа 2% номинала в год × срок; волатильность −5 волов (клиент продаёт пут — против
// него работает низкая вола, как у опционов, только в другую сторону); купон один раз — на погашении; только
// российские активы в рублях; два режима, как у автоколла: «цена → купон» (цена не названа — 100%) и «купон → цена».
const RC_MARGIN_PA = 2;               // наша маржа, % номинала в год
const RC_VOL_SLIP = 5;                // вола −5: клиент продаёт пут
const RC_DAYS_MIN = 91, RC_DAYS_MAX = 5 * 366;
const RC_STRIKE_MIN = 50, RC_STRIKE_MAX = 110;
const RC_STEP = 0.5, RC_MIN_CPN = 2, RC_MAX_CPN = 60;              // купон, % годовых, вниз до 0,5
const RC_PRICE_STEP = 0.25, RC_PRICE_MIN = 70, RC_PRICE_MAX = 110; // цена клиенту, % номинала, вверх до 0,25
const RC_FX_TEXT = "Реверс-конвертибл в чате считаю на российские акции и индексы в рублях. По зарубежным активам расчёт в чате пока " +
  "недоступен — нажмите «Обсудить с Румбергом», посчитает менеджер.";
const RC_BOND_TEXT = "Реверс-конвертибл на облигации в чате не считаю. Нажмите «Обсудить с Румбергом» — посчитает менеджер.";
const RC_BASKET_TEXT = "Реверс-конвертибл в чате считаю на одну бумагу или индекс. На корзину посчитает менеджер — нажмите " +
  "«Обсудить с Румбергом».";
// Клиент назвал страйк, купон или цену числом, а модель их не передала — переспрашиваем (как у автоколла).
const RC_SAID = {
  strike: [new RegExp("страйк\\p{L}*" + AC_GAP + AC_NUM, "giu"), RC_STRIKE_MIN, RC_STRIKE_MAX],
  coupon: AC_SAID.coupon,
  price: AC_SAID.price,
};
function rcSaid(text) {
  const out = {};
  for (const k in RC_SAID) {
    const [re, lo, hi] = RC_SAID[k];
    out[k] = false;
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      const v = Number(String(m[1] || m[2] || "").replace(",", "."));
      if (v >= lo && v <= hi) { out[k] = true; break; }
    }
    re.lastIndex = 0;
  }
  return out;
}

const RC_TOOL = {
  type: "function",
  function: {
    name: "price_revconv",
    description: "Посчитать реверс-конвертибл (облигацию с повышенным купоном и риском по базовому активу: депозит плюс " +
      "проданный пут) на ОДИН российский актив или индекс. Купон платится на погашении при любом уровне актива; номинал " +
      "возвращается полностью, если актив на погашении не ниже страйка, ниже — по перформансу от страйка. Два режима: клиент " +
      "назвал цену (или не назвал ничего — цена 100% номинала) — сервер посчитает купон; клиент назвал купон — сервер " +
      "посчитает цену. Ответ клиенту соберёт сервер.",
    parameters: {
      type: "object",
      properties: {
        underlying: { type: "string", description: "Тикер базового актива, как на бирже: SBER, GAZP, LKOH, YDEX, IMOEX. " +
          "Не знаешь тикер — название компании как есть." },
        tenor: { type: "string", description: "Срок: '6M', '1Y', '18M', '2Y' или дата погашения YYYY-MM-DD." },
        strike_pct: { type: "number", description: "Страйк в % от текущей цены актива: ниже него номинал идёт по перформансу. " +
          "По умолчанию 100. «Страйк 90%», «номинал целиком, пока актив не упадёт больше чем на 10%» → 90." },
        price_pct: { type: "number", description: "Цена для клиента в % номинала, если клиент её назвал и просит посчитать " +
          "купон: «по цене 98%» → 98. Не назвал ни цену, ни купон — не передавай (будет 100%)." },
        coupon_pa: { type: "number", description: "Купон в % годовых, если клиент его назвал и просит посчитать цену: " +
          "«купон 20%» → 20. Вместе с price_pct не передавай." },
      },
      required: ["underlying", "tenor"],
    },
  },
};

// ── Колл на корзину в чате (18.11.2026, «давай добавлять возможность прайсить опционы на корзину (avg,
// worst-of)»). Продукт прайсера call_on_basket: CALL на 2–5 бумаг; уровень корзины — СРЕДНЕЕ изменение бумаг
// (с весами или поровну, basket_type average) или ХУДШАЯ бумага (worst_of). Пута на корзину у прайсера нет.
// Цена — как у обычного колла: справедливая ÷ 0,8, вверх до 0,25, не ниже 1,5%; вола +5 на каждую бумагу
// (PRICE_VOL_SLIP). Модель прайсера — LocalVol (Монте-Карло): при тех же условиях цена повторяется.
// Бумаги — в одной валюте (рублёвая корзина или долларовая): смешанная — это quanto, его в чате не считаем.
// Названия — как у корзин на доске: «CALL 100 · среднее по корзине · 1 год», «… · худшая из корзины · …».
const BK_MAX_UND = 5;
const BK_STRIKE_MIN = 50, BK_STRIKE_MAX = 200;
// Шум Монте-Карло (ревью 18.11.2026): тот же запрос прайсер повторяет точь-в-точь, а соседние условия дают цену
// с разбросом σ ≈ 0,35 п. у среднего и 0,25 п. у худшей бумаги (страйк 100,00…100,05 — клиенту 21 или 22%).
// Поэтому корзина считается шесть раз с участием около 100% — цена строго пропорциональна участию — и берётся
// среднее, приведённое к участию 100%: разброс среднего в √6 раз меньше, а цифра при тех же условиях повторяется.
const BK_POINTS = [99.5, 99.7, 99.9, 100.1, 100.3, 100.5];
const BK_POINTS_MIN = 4;   // столько расчётов из BK_POINTS должно удаться; меньше — честный отказ
const BK_W_TOL = 1;   // веса в сумме 99–101% (66,6/33,3; 33/33/33) — доводим до 100, дальше — переспрос
const BK_PUT_TEXT = "Пут на корзину в чате не считаю — по корзине считаю только колл: по среднему изменению бумаг или по " +
  "худшей бумаге. Пут посчитаю на одну бумагу, а пут на корзину посчитает менеджер: нажмите «Обсудить с Румбергом».";
const BK_BEST_TEXT = "Корзину по лучшей бумаге (best-of) в чате не считаю — только по среднему изменению бумаг или по худшей " +
  "бумаге (worst-of). Посчитать один из этих вариантов?";
const BK_FX_TEXT = "Корзину в чате считаю из бумаг, которые торгуются в одной валюте — например, только российские " +
  "или только американские акции. Смешанную корзину посчитает менеджер: нажмите «Обсудить с Румбергом».";
const BK_BOND_TEXT = "Корзину с облигациями в чате не считаю. Нажмите «Обсудить с Румбергом» — посчитает менеджер.";
const BK_CCY_NAME = { USD: "доллары США", EUR: "евро", CNY: "юани" };
const BK_TOOL = {
  type: "function",
  function: {
    name: "price_basket",
    description: "Посчитать индикативную цену колл-опциона (CALL) на корзину из 2–5 бумаг: по СРЕДНЕМУ изменению бумаг " +
      "(average, можно с весами) или по ХУДШЕЙ бумаге (worst_of). Пут на корзину этим инструментом не считается. " +
      "Ответ с ценой клиенту соберёт сервер.",
    parameters: {
      type: "object",
      properties: {
        underlyings: { type: "array", items: { type: "string" }, description: "Бумаги корзины, от 2 до 5. Тикеры как на " +
          "бирже: SBER, GAZP, LKOH, NVDA, AMD. Не знаешь тикер — название компании как есть." },
        basket_type: { type: "string", enum: ["average", "worst_of"], description: "average — уровень корзины по среднему " +
          "изменению бумаг («на среднее», «средняя динамика», «среднее по корзине», с весами); worst_of — по худшей бумаге " +
          "(«худшая из корзины», «worst-of»)." },
        weights_pct: { type: "array", items: { type: "number" }, description: "Веса бумаг в процентах, в том же порядке, " +
          "что underlyings, в сумме 100. Только для average и только если клиент их назвал: «50/30/20» → [50, 30, 20]. " +
          "Не назвал — не передавай (веса равные)." },
        tenor: { type: "string", description: "Срок: '1Y', '2Y', '18M', '6M' или дата экспирации YYYY-MM-DD." },
        strike_pct: { type: "number", description: "Страйк в % от начального уровня корзины. По умолчанию 100." },
      },
      required: ["underlyings", "basket_type", "tenor"],
    },
  },
};

// ── Дисконтная облигация (CLN) в чате (18.11.2026, «давай учить прайсить CLN наш чат … прайсим дисконтные облигации») ──
// Считаем сами, ровно как доска (Floater_tool.py): FV = 100 / (1 + zero(T) + DM(T))^T, где zero — бескупонная ставка
// из кривой IRS KEYRATE bid (годовые par-свопы, бутстрап, лог-линейная интерполяция дисконт-фактора), DM — спред
// эмитента по его флоатерам из выгрузки Cbonds (линейно по сроку, за краями плоско). Цена клиенту = FV + маржа,
// вверх до целого. Маржа — решение Руслана 18.11.2026 «линейно»: на доске 3 года +5, 5 лет +9 п.п., между и вокруг —
// прямая через эти точки: 1 год +1, 2 года +3, 4 года +7. Эмитенты — только пять с доски (его же решение).
// Кривая и спреды лежат в KV под ключом cln:data (собирает _demo/cln/make_cln_data.py, в репозиторий не попадают):
// поменялась кривая или выгрузка — пересобрать файл и загрузить, деплой воркера не нужен.
const CLN_TOOL = {
  type: "function",
  function: {
    name: "price_discount",
    description: "Посчитать дисконтную облигацию (CLN) на кредит одной из пяти компаний: ВЭБ.РФ, Газпром нефть, Магнит, " +
      "Ростелеком, Северсталь. Облигация покупается ниже номинала, на погашении — 100% номинала, если по компании не " +
      "случилось кредитного события. Цену и ответ клиенту посчитает сервер.",
    parameters: {
      type: "object",
      properties: {
        issuer: { type: "string", description: "Компания, на кредит которой выпуск: ВЭБ.РФ, Газпром нефть, Магнит, " +
          "Ростелеком или Северсталь — как назвал клиент." },
        tenor: { type: "string", description: "Срок: '1Y', '2Y', '3Y', '5Y', '18M' или дата погашения YYYY-MM-DD." },
      },
      required: ["issuer", "tenor"],
    },
  },
};
// имя для клиента; формы для фраз «по …» и «кредитное качество …»
const CLN_ISSUERS = {
  VEB: { re: /вэб|veb|внешэконом/i, name: "ВЭБ.РФ", dat: "ВЭБ.РФ", gen: "ВЭБ.РФ" },
  GPN: { re: /газпром\s*-?\s*нефт|газпромнефт|gazprom\s*-?\s*neft|\bsibn\b|(?<![а-яё])гпн(?![а-яё])/i, name: "Газпром нефть", dat: "«Газпром нефти»", gen: "«Газпром нефти»" },
  MGNT: { re: /магнит|magnit|\bmgnt\b/i, name: "Магнит", dat: "«Магниту»", gen: "«Магнита»" },
  RTKM: { re: /ростелеком|rostelecom|\brtkm\b/i, name: "Ростелеком", dat: "«Ростелекому»", gen: "«Ростелекома»" },
  CHMF: { re: /северстал|severstal|\bchmf\b/i, name: "Северсталь", dat: "«Северстали»", gen: "«Северстали»" },
};
const CLN_LIST = "ВЭБ.РФ, «Газпром нефть», «Магнит», «Ростелеком» и «Северсталь»";
const CLN_OTHER_TEXT = "Дисконтную облигацию в чате считаю на пять компаний: " + CLN_LIST + ". По другим компаниям " +
  "нажмите «Обсудить с Румбергом» — посчитает менеджер.";
const CLN_T_MIN = 1, CLN_T_MAX = 5;          // срок, лет
const clnMargin = (T) => 5 + 2 * (T - 3);    // п.п. номинала: 1 год +1 … 3 года +5 … 5 лет +9
const CLN_CACHE_MS = 10 * 60 * 1000;
let CLN_CACHE = null;
async function clnData(env) {
  if (CLN_CACHE && Date.now() - CLN_CACHE.at < CLN_CACHE_MS) return CLN_CACHE.data;
  let d = null;
  try { d = env.POST_KV ? await env.POST_KV.get("cln:data", "json") : null; } catch (e) { d = null; }
  const ok = d && Array.isArray(d.par) && d.par.length >= 2 && Array.isArray(d.issuers);
  if (ok) CLN_CACHE = { at: Date.now(), data: d };
  return ok ? d : null;
}
// годовые par-ставки (% , срок ≥ 1 года) → дисконт-факторы, как build_curve в Floater_tool.py
function clnCurve(par) {
  const yr = par.filter((p) => Number(p[0]) >= 1).map((p) => [Number(p[0]), Number(p[1]) / 100]).sort((a, b) => a[0] - b[0]);
  const DF = [[0, 1]];
  let sum = 0;
  for (const [t, s] of yr) {
    const df = (1 - s * sum) / (1 + s);
    DF.push([t, df]);
    sum += df;
  }
  return DF;
}
function clnDF(DF, T) {
  if (T <= 0) return 1;
  let i = DF.findIndex((p) => p[0] >= T);
  if (i < 0) { i = DF.length - 1; T = DF[i][0]; }
  const a = DF[i - 1], b = DF[i];
  const w = (T - a[0]) / (b[0] - a[0]);
  return Math.exp((1 - w) * Math.log(a[1]) + w * Math.log(b[1]));
}
function clnDM(pts, T) {
  const p = pts.map((x) => [Number(x[0]), Number(x[1])]).sort((a, b) => a[0] - b[0]);
  if (!p.length) return null;
  if (T <= p[0][0]) return p[0][1];
  if (T >= p[p.length - 1][0]) return p[p.length - 1][1];
  const i = p.findIndex((x) => x[0] >= T);
  const a = p[i - 1], b = p[i];
  return b[0] === a[0] ? b[1] : a[1] + ((b[1] - a[1]) * (T - a[0])) / (b[0] - a[0]);
}
function clnIssuer(raw) {
  const s = String(raw || "");
  for (const [key, x] of Object.entries(CLN_ISSUERS)) if (x.re.test(s)) return key;
  return "";
}
async function priceDiscount(a, env) {
  const fail = (text) => ({ ok: false, text });
  const key = clnIssuer(a.issuer || a.underlying);
  if (!key) return fail(CLN_OTHER_TEXT);
  const tenor = priceTenor(a.tenor);
  if (!tenor) return fail("Уточните срок дисконтной облигации — например, 3 года или 5 лет.");
  const T = Math.round((tenor.days / 365) * 1000) / 1000;
  if (T < CLN_T_MIN - 0.01 || T > CLN_T_MAX + 0.01) {
    return fail("Дисконтную облигацию в чате считаю на срок от 1 года до 5 лет. Уточните срок.");
  }
  const d = await clnData(env);
  const it = d && d.issuers.find((x) => x.key === key);
  if (!d || !it || !Array.isArray(it.pts) || !it.pts.length) {
    return fail("Расчёт сейчас недоступен. Попробуйте позже или нажмите «Обсудить с Румбергом» — посчитает менеджер.");
  }
  const I = CLN_ISSUERS[key];
  const zero = Math.pow(1 / clnDF(clnCurve(d.par), T), 1 / T) - 1;
  const dm = clnDM(it.pts, T);
  const fv = 100 / Math.pow(1 + zero + dm / 1e4, T);
  const margin = clnMargin(T);
  const px = Math.ceil(fv + margin - 1e-9);
  if (!(px > 0 && px < 100)) return fail("Расчёт сейчас недоступен. Попробуйте позже или нажмите «Обсудить с Румбергом» — посчитает менеджер.");
  if (env.__trace) {
    env.__trace.push({
      tool: "discount", at: Date.now(), args: { issuer: key, tenor: tenor.expiry, years: T }, error: "",
      pv: Math.round(fv * 100) / 100, currency: "RUB",
      dataset: (d.curve || "кривая") + " · спреды Cbonds " + (d.dm_date || "?"), model: "zero + DM",
      pricing_date: d.curve_date || "", maturity: "", strike_abs: null, spots: null, ref_spots: null, vols: null, divs: null,
      rate: "zero " + priceNum(zero * 100, 3) + "% + DM " + priceNum(dm, 1) + " бп (" + (it.base || "?") + "), маржа " + priceNum(margin, 2) + " п.п.",
      request_id: "", terminal: "",
    });
  }
  const name = "Дисконтная облигация на " + I.name + " · " + tenor.label;
  const pq = await pqSave(env, { type: "discount", name, underlying: I.name, tenor: tenor.label, quote: px, at: Date.now() });
  const lines = [
    "**Дисконтная облигация · " + I.name + " · " + tenor.label + "**",
    "Цена: **" + priceNum(px) + "% номинала** — индикативно",
    "• На погашении: 100% номинала через " + tenor.label + ", если по " + I.dat + " не случится кредитного события",
    "• Пример: 1 000 000 ₽ номинала покупаются за " + priceNum(px * 10000, 0) + " ₽, на погашении — 1 000 000 ₽",
    "• Купонов нет: весь доход — разница между ценой покупки и номиналом, она известна в день сделки",
    "• Кредитное событие по " + I.dat + " (дефолт, реструктуризация долга, банкротство) — выплата снижается вплоть до нуля; убыток не больше вложенной суммы",
    "• Риск — кредитное качество " + I.gen + " и эмитента выпуска",
  ];
  return {
    ok: true, text: lines.join("\n"), ticker: key, type: "discount", tenor: tenor.expiry, strike: null,
    quote: px, fair: Math.round(fv * 100) / 100, pq,
    log: key + " дисконтная · " + tenor.expiry + ": zero " + priceNum(zero * 100, 2) + "% + DM " + priceNum(dm, 0) +
      " бп → FV " + priceNum(fv) + " + маржа " + priceNum(margin, 2) + " → клиенту " + priceNum(px) + "%",
  };
}
// Срок — только названный клиентом (или из прошлого расчёта), как у защиты капитала.
function priceGuardDisc(a, messages) {
  const recent = [];
  let follow = false;
  for (let i = messages.length - 1; i >= 0 && recent.length < 4; i--) {
    const m = messages[i];
    if (m.role === "assistant" && PRICE_HEAD_RE.test(String(m.content || ""))) { follow = true; break; }
    if (m.role === "user") recent.push(String(m.content || ""));
  }
  if (!clnIssuer(a.issuer || a.underlying)) return { ask: CLN_OTHER_TEXT };
  if (!follow && !recent.some((t) => PRICE_TENOR_RE.test(t))) {
    return { ask: "На какой срок посчитать дисконтную облигацию на " + CLN_ISSUERS[clnIssuer(a.issuer || a.underlying)].name +
      "? Например, 3 года или 5 лет — в чате считаю от 1 года до 5 лет." };
  }
  return { a };
}

const PRICING_PROMPT = `

=== РАСЧЁТ ПРОДУКТОВ (инструменты price_warrant, price_basket, price_protection, price_autocall, price_revconv и price_discount) ===
Ты считаешь цену ТОЛЬКО ВОСЬМИ продуктов: обычный колл-опцион (CALL), колл-спред (CALL с потолком выплаты) и обычный пут-опцион (PUT) на один базовый актив — инструмент price_warrant; колл-опцион на корзину из 2–5 бумаг — по среднему изменению бумаг или по худшей бумаге — инструмент price_basket; облигацию с защитой капитала на один актив — инструмент price_protection; автоколл на один российский актив или корзину до 5 российских бумаг — инструмент price_autocall; реверс-конвертибл на один российский актив или индекс — инструмент price_revconv; дисконтную облигацию (CLN) на кредит одной из пяти компаний — ВЭБ.РФ, Газпром нефть, Магнит, Ростелеком, Северсталь — инструмент price_discount. Больше ты не прайсишь НИЧЕГО.
Когда клиент просит посчитать, запрайсить, оценить или узнать цену колла или пута (колл-опциона, пут-опциона, CALL, PUT, варранта на рост или на падение) на конкретный актив — вызови price_warrant.
Когда клиент просит посчитать колл-спред (call spread, CS, «колл 100–150», колл с потолком выплаты или роста) на один актив — тоже вызови price_warrant: option_type call и потолок в strike2_pct.
Когда клиент просит посчитать колл (колл-опцион, CALL, варрант на рост) на корзину или сразу на несколько бумаг — «на среднее», «на среднюю динамику», «среднее по корзине», «худшую из корзины», «worst-of» — вызови price_basket.
Когда клиент просит посчитать защиту капитала (облигацию с защитой капитала, «капитал под защитой», «вернуть номинал и участвовать в росте») на конкретный актив — вызови price_protection.
Когда клиент просит посчитать автоколл (автоколлируемую облигацию, автокол, autocall, «феникс», облигацию с условным купоном и досрочным погашением) на актив или корзину — купон по цене или цену по купону — вызови price_autocall.
Когда клиент просит посчитать дисконтную облигацию (CLN, кредитную облигацию, бескупонную облигацию «на кредит» компании, облигацию «ниже номинала с погашением по 100%») на ВЭБ.РФ, Газпром нефть, Магнит, Ростелеком или Северсталь — вызови price_discount.
Когда клиент просит посчитать реверс-конвертибл (reverse convertible, RC, облигацию с повышенным купоном и риском по акции, «депозит плюс проданный пут», «купон за счёт продажи пута») на один актив — купон по цене или цену по купону — вызови price_revconv.
Ответ с ценой клиенту соберёт сервер: сам цену, участие и купон не называй и не придумывай.
- Тикер передавай как на бирже (SBER, GAZP, LKOH, YDEX, NVDA). Не знаешь тикер — передай название компании как есть.
- Индекс, фонд и валюта — тоже ОДИН актив, их считаешь: индекс МосБиржи → IMOEX, индекс РТС → RTSI, S&P 500 → SPY, золото → GLD (фонд в долларах), золото в рублях → GLDRUB, биткоин → IBIT, юань → CNYRUB. Не отказывай словами «это индекс, а не один актив».
- Срок обязателен. Не назван — спроси срок и инструмент не вызывай. Срок НИКОГДА не придумывай и не бери «по умолчанию». «2 года» → '2Y', «18 месяцев» → '18M', «полгода» → '6M'.
- CALL и PUT: страйк по умолчанию 100% (на уровне текущей цены). «Страйк 110», «на 10% выше рынка» → strike_pct 110. Страйк деньгами («страйк 1500 рублей», «страйк 300 $») → strike_abs 1500 / 300, в проценты сам не пересчитывай.
- Колл-спред: strike_pct — страйк (по умолчанию 100), strike2_pct — потолок в % от текущей цены. «Колл-спред 100–150» → strike_pct 100, strike2_pct 150; «колл-спред 110–140» → 110 и 140; «колл с потолком роста +30%» → strike2_pct 130. Клиент сказал «колл-спред», а потолок не назвал — strike2_pct не передавай: сервер поставит потолок на 50 п. выше страйка. Уровни колл-спреда — только в процентах, не деньгами. Пут-спред не считается.
- Защита капитала: уровень защиты по умолчанию 100% номинала; «защита 90%», «с 80% защитой» → protection_pct 90 / 80. Цена защиты капитала всегда 100% номинала, участие в росте посчитает сервер — его клиент не задаёт; если клиент назвал участие, всё равно вызови price_protection с остальными условиями. Потолок роста передавай, ТОЛЬКО если клиент его назвал: «до +50%», «с потолком 50%» → cap_pct 50. «Рост засчитывается от +5%» → strike_pct 105.
- Колл на корзину: все названные бумаги передай в underlyings (от 2 до 5). basket_type: average — уровень корзины по среднему изменению бумаг («на среднее», «средняя динамика», «среднее по корзине», клиент назвал веса); worst_of — по худшей бумаге («худшая из корзины», «по худшей», «worst-of»). Клиент не сказал, как считать корзину, — спроси «по среднему изменению бумаг или по худшей бумаге?» и инструмент не вызывай. Веса — weights_pct в процентах в порядке бумаг, только если клиент их назвал; не назвал — веса равные. Страйк — strike_pct в % от начального уровня корзины, по умолчанию 100. Пут на корзину не считается.
- Автоколл: все названные бумаги передай в underlyings — корзина считается по худшей бумаге (worst-of). Считается в двух режимах. 1) Клиент назвал цену («по цене 98%», «за 97,5% номинала») — передай price_pct, сервер посчитает купон. 2) Клиент назвал купон («купон 15% годовых», «с купоном 12%») — передай coupon_pa, сервер посчитает цену. Не назвал ни цену, ни купон — не передавай ни то, ни другое: цена будет 100% номинала, сервер посчитает купон. price_pct и coupon_pa вместе не передавай никогда; если клиент назвал и цену, и купон и непонятно, что считать, — спроси. Клиент в уточнении меняет режим («а какая цена при купоне 14%?») — передай только новое, прежнее не повторяй. Условия по умолчанию: барьер защиты на погашении 70%, купонный барьер равен барьеру защиты, досрочное погашение при 100% начального уровня, наблюдения и купон раз в квартал, с эффектом памяти. Передавай только то, что клиент назвал сам: «барьер 60%» → barrier_pct 60; «купонный барьер 80%» → coupon_barrier_pct 80; «отзыв от 105%» → autocall_pct 105; «купон ежемесячно» → frequency monthly; «первый год без отзыва» → no_call_months 12; «без памяти» → memory false. Автоколл считается только на российские акции и индексы в рублях.
- Реверс-конвертибл: ОДИН актив в underlying; корзины у реверс-конвертибла в чате нет — на просьбу о корзине ответь, что реверс-конвертибл считается на одну бумагу или индекс, а на корзину посчитает менеджер. Режимы — как у автоколла: клиент назвал цену — передай price_pct, сервер посчитает купон; назвал купон — передай coupon_pa, сервер посчитает цену; не назвал ни того, ни другого — не передавай ничего (цена 100%). Вместе не передавай никогда. Страйк — strike_pct в % от текущей цены, по умолчанию 100: «страйк 90%» → 90. Купон платится один раз на погашении. Считается только на российские акции и индексы в рублях.
- Дисконтная облигация (CLN): issuer — компания, как назвал клиент; считается ТОЛЬКО на ВЭБ.РФ, Газпром нефть, Магнит, Ростелеком и Северсталь, срок от 1 года до 5 лет. «Газпром» — это не «Газпром нефть»: на Газпром и любые другие компании price_discount не вызывай — ответь, что в чате дисконтная облигация считается на эти пять компаний, по другим посчитает менеджер. Цену посчитает сервер, её не называй.
- Клиент меняет условия прошлого расчёта («а на 3 года?», «а страйк 110?», «а с потолком 130?», «а без потолка?» — тогда strike2_pct не передавай, «а по худшей?», «а с весами 50/30/20?», «а с потолком +50%?», «а с защитой 90%?», «а с барьером 60%?», «а без Лукойла?», «а при купоне 20%?») — вызови тот же инструмент снова, остальные условия возьми из прошлого расчёта.
- ВСЁ ОСТАЛЬНОЕ НЕ СЧИТАЕШЬ И ИНСТРУМЕНТЫ НЕ ВЫЗЫВАЕШЬ: пут-спред, колл-спред на корзину (потолок бывает только у колл-спреда на один актив и у защиты капитала), пут на корзину, защита капитала на корзину (корзина бывает только у колла — price_basket — и у автоколла), дисконтные облигации на компании вне списка пяти, бустеры, реверс-конвертибл на корзину и с условным купоном, купонные варранты и любые другие структуры. На такую просьбу ответь, что в чате сейчас считаются CALL, PUT, колл-спред на один актив, колл на корзину, защита капитала на один актив, автоколл и реверс-конвертибл на российские акции и дисконтная облигация на пять компаний, и предложи похожий продукт из каталога или кнопку «Обсудить с Румбергом» — посчитает менеджер. Цифр по таким продуктам не называй, кроме тех, что есть в каталоге.`;

function pricerEnabled(env) {
  return !!((env.PRICER_MCP_URL || "").trim() && (env.PRICER_MCP_KEY || "").trim());
}

// MCP Streamable HTTP в stateless-режиме: один POST tools/call без initialize и
// без сессии. Ответ — SSE-событие (event: message / data: {...}) или обычный
// JSON, в зависимости от настройки сервера; разбираем оба.
// Один повтор, если сбой проходит сам: сервер прайсинга не ответил, ответил 502–504, прислал битый
// ответ или сказал «бэкенд недоступен» (так выглядит холодный старт прайсера). Таймаут не повторяем —
// клиент и так ждал минуту; отказы по условиям, лимиту и тикеру тоже: повтор дал бы то же самое.
const PRICE_RETRY_MS = 1500;
async function mcpCall(env, name, args, timeoutMs) {
  const again = () => new Promise((r) => setTimeout(r, PRICE_RETRY_MS)).then(() => mcpCallOnce(env, name, args, timeoutMs));
  let res;
  try {
    res = await mcpCallOnce(env, name, args, timeoutMs);
  } catch (e) {
    if (/^pricer_(?:unreachable|rpc|http_50[234])$/.test(String((e && e.message) || e))) return again();
    throw e;
  }
  if (res && res.isError && ((res.structuredContent || {}).error === "backend_unavailable")) return again();
  return res;
}
async function mcpCallOnce(env, name, args, timeoutMs) {
  const ac = new AbortController();
  const tm = setTimeout(() => ac.abort(), timeoutMs || PRICE_TIMEOUT_MS);
  let r, text;
  try {
    r = await fetch(env.PRICER_MCP_URL.trim(), {
      method: "POST",
      signal: ac.signal,
      headers: {
        "Authorization": "Bearer " + env.PRICER_MCP_KEY.trim(),
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
    });
    text = await r.text();
  } catch (e) {
    throw new Error(e && e.name === "AbortError" ? "pricer_timeout" : "pricer_unreachable");
  } finally {
    clearTimeout(tm);
  }
  if (r.status === 401 || r.status === 403) throw new Error("pricer_auth");
  if (!r.ok) throw new Error("pricer_http_" + r.status);
  const msg = mcpParse(text, r.headers.get("content-type") || "");
  if (!msg || msg.error || !msg.result) throw new Error("pricer_rpc");
  if (env.__trace && name !== "resolve_ticker") env.__trace.push(calcTraceItem(name, args, msg.result));
  return msg.result;   // { content, structuredContent, isError }
}

function mcpParse(text, ctype) {
  if (ctype.indexOf("text/event-stream") < 0) {
    try { return JSON.parse(text); } catch { return null; }
  }
  let found = null;
  for (const ev of String(text).split(/\r?\n\r?\n/)) {
    const data = ev.split(/\r?\n/).filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).replace(/^ /, "")).join("\n");
    if (!data) continue;
    try {
      const j = JSON.parse(data);
      if (j && j.id === 1 && (j.result || j.error)) found = j;
    } catch { /* служебное событие — пропускаем */ }
  }
  return found;
}

// Срок от модели: '2Y', '18M', '90D', '1.5Y' или дата YYYY-MM-DD.
// Возвращает то, что понимает MCP (expiry), длину в днях и подпись по-русски.
function priceTenor(raw) {
  const s = String(raw == null ? "" : raw).trim().toUpperCase().replace(",", ".");
  const plural = (n, one, few, many) => {
    const a = Math.abs(n) % 100, b = a % 10;
    return a > 10 && a < 20 ? many : b === 1 ? one : b >= 2 && b <= 4 ? few : many;
  };
  let m = s.match(/^(\d{1,2})\.(\d+)\s*Y$/);
  if (m) {   // 1.5Y → 18M: дробных лет прайсер не понимает
    const months = Math.round(parseFloat(m[1] + "." + m[2]) * 12);
    return priceTenor(months + "M");
  }
  m = s.match(/^(\d{1,4})\s*([DMY])$/);
  if (m) {
    const n = parseInt(m[1], 10), u = m[2];
    const days = u === "D" ? n : u === "M" ? Math.round(n * 365 / 12) : n * 365;
    const label = u === "D" ? n + " " + plural(n, "день", "дня", "дней")
      : u === "M" ? n + " " + plural(n, "месяц", "месяца", "месяцев")
      : n + " " + plural(n, "год", "года", "лет");
    return { expiry: n + u, days, label };
  }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    const today = Date.parse(mskDate().key + "T00:00:00Z");
    if (!isFinite(t)) return null;
    // Подпись — длительностью («1 год 3 месяца»), не датой: конкретных дат клиенту не
    // показываем (слово Руслана 05.10.2026; дата в заголовке поймана проверкой в тот же день).
    const days = Math.round((t - today) / 86400000);
    const mo = Math.round(days / (365 / 12)), y = Math.floor(mo / 12), r = mo % 12;
    const label = days < 45 ? days + " " + plural(days, "день", "дня", "дней")
      : mo < 12 ? mo + " " + plural(mo, "месяц", "месяца", "месяцев")
      : y + " " + plural(y, "год", "года", "лет") + (r ? " " + r + " " + plural(r, "месяц", "месяца", "месяцев") : "");
    return { expiry: m[0], days, label };
  }
  return null;
}

function priceNum(x, digits) {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: digits == null ? 2 : digits }).format(x);
}
const PRICE_CCY = { RUB: "₽", USD: "$", EUR: "€", CNY: "¥" };
// Индексы котируются в пунктах: страйк индекса МосБиржи — «2 495,86 пункта», а не «₽».
const PRICE_INDEX_RE = /^(?:IMOEX2?|RTSI|RTS|RGBI(?:TR)?|MCFTRR?|MOEX(?:BC|BMI|OG|FN|IT|MM|EU|TL|CH|CN|RE|TN|MT)|SPX|NDX|DJI|CSI_300|HSI|N225|RUM[A-Z_]+)$/;
function priceUnit(ticker, x, sign) {
  if (!PRICE_INDEX_RE.test(String(ticker || ""))) return sign;
  const r = Math.round(Number(x) * 100) / 100;   // как печатает priceNum: 2 496,004 → «2 496 пунктов», а не «пункта»
  return r % 1 ? "пункта" : acPlural(Math.round(r), "пункт", "пункта", "пунктов");
}

// Маржа и округление: котировка = цена прайсера / (1 − 0,2), вверх до шага доски.
function priceQuote(pv) {
  return Math.ceil(pv / (1 - PRICE_MARGIN_SHARE) / PRICE_STEP - 1e-9) * PRICE_STEP;
}

// Название компании → тикер по ответу справочника. Справочник вперемешку отдаёт
// акции, облигации и ноты («Газпром» → GAZP и ГазпромКP3 с одинаковым баллом),
// поэтому берём только биржевые тикеры, а из пары «оригинал / двойник -RM»
// оставляем оригинал (Tesla → TSLA, а не TSLA-RM). Однозначный лидер — считаем,
// иначе возвращаем варианты для вопроса клиенту.
// ОФЗ у прайсера. Биржевые обозначения («ОФЗ_26238», SU26238RMFS) в его рыночных данных
// не считаются; облигации заведены отдельными тикерами DOFZ<номер> (на 05.10.2026 — 26230,
// 26238, 26246, 26248; в справочнике они подписаны «DUMMY OFZ …» — это имя наружу не идёт).
// Номер узнаём из любой формы: «ОФЗ 26238», «ОФЗ-ПД 26238», «OFZ26238», «SU26238RMFS», «26238».
function priceOfzNum(s) {
  const t = String(s || "").trim();
  const m = t.match(/(?:^|[^\p{L}])(?:офз|ofz)(?:[\s-]*пд)?[\s_-]*(\d{5})(?!\d)/iu) ||
    t.match(/^(?:su|dofz)[\s_-]*(\d{5})/i) || t.match(/^(\d{5})$/);
  return m ? m[1] : "";
}
// Как называть актив клиенту: DOFZ26238 → «ОФЗ 26238», остальное — тикер как есть.
function priceShowTicker(t) {
  const m = String(t || "").match(/^DOFZ(\d{5})$/);
  return m ? "ОФЗ " + m[1] : String(t || "");
}
// Подсказки и ответы прайсера несут его внутренний справочник: ноты других эмитентов
// («Сбербанк КИБ CIB-SN-…, нота на ОФЗ 26238»), служебные имена (DUMMY). Клиенту — никогда:
// текст с такими словами заменяется нейтральным отказом (последний рубеж, если фильтр выше
// что-то пропустил). Слово «нота» на витрине запрещено вовсе.
const PRICE_LEAK_RE = /(?:^|[^\p{L}])(?:нот[аыуеой]|note)(?![\p{L}])|CIB|КИБ|DUMMY|[\p{L}\d]_[\p{L}\d]/iu;
const PRICE_LEAK_TEXT = "По этому активу посчитать в чате не получилось. Нажмите «Обсудить с Румбергом» — посчитает менеджер.";

// Ставка дисконтирования для облигаций. Прайсер для облигаций не принимает свою кривую
// RUB_MAIN (падает с «market_data.rate.RUB … unable to parse 'RUB_MAIN'» — ошибка на их
// стороне, акции считаются нормально), поэтому ставку передаём числом — ключевую ЦБ из
// data/rates.js витрины (её же показывает скринер), запасной вариант 14%. Цена колла на ОФЗ
// к ставке почти не чувствительна: 10–16% дают 7,9–8,2% у CALL 100 на 2 года.
let PRICE_BOND_RATE = { v: 0, at: 0 };
async function priceBondRate(env) {
  if (PRICE_BOND_RATE.v && Date.now() - PRICE_BOND_RATE.at < 3600e3) return PRICE_BOND_RATE.v;
  let v = 14;
  try {
    const base = (env.SITE_BASE || "https://invest.rumberg.ru/").replace(/\/?$/, "/");
    const R = await fetchDataObj(base + "data/rates.js", "RATES");
    const k = Number(R && R.cbr && R.cbr.key && R.cbr.key.rate);
    if (k > 1 && k < 40) v = k;
  } catch (e) {}
  PRICE_BOND_RATE = { v, at: Date.now() };
  return v;
}

// Имя актива в ответе — как на витрине («Газпром (GAZP)», «Золото (GLD)»), а не сырое имя
// справочника прайсера («ГАЗПРОМ ао», «Currency Pair CNY/RUB», «SPDR Gold Shares (GLD)»).
// Сначала каталог доски по тикеру, затем словарь популярных, затем очистка имени прайсера.
// Рублёвые активы, которых нет в справочнике прайсера: без явной валюты он считает их долларовыми
// (ставка USD, «8 500 $»). Для них в расчёт уходит currency и underlying_currencies = RUB.
const PRICE_RUB_ASSETS = { GLDRUB: "Золото в рублях" };
const PRICE_RUB_RE = /^(?:gldrub|gldrub_tom)$|золот[а-яё]*\s+в\s+руб|золот[а-яё]*\s+руб|gold\s*(?:in\s+)?rub/i;
function priceRubArgs(tickers) {
  const m = {};
  for (const t of tickers) if (PRICE_RUB_ASSETS[t]) m[t] = "RUB";
  return Object.keys(m).length ? { currency: "RUB", underlying_currencies: m } : null;
}
const PRICE_NAMES = {
  GLDRUB: "Золото в рублях",
  CNYRUB: "Юань", USDRUB: "Доллар США", EURRUB: "Евро", IMOEX: "Индекс МосБиржи", RTSI: "Индекс РТС",
  AAPL: "Apple", TSLA: "Tesla", AMZN: "Amazon", GOOGL: "Alphabet", GOOG: "Alphabet", MSFT: "Microsoft",
  META: "Meta", AMD: "AMD", INTC: "Intel", NFLX: "Netflix",
};
function priceAssetName(ticker, raw, cat) {
  const T = String(ticker || "");
  for (const x of (cat && cat.instr) || []) {
    const u = x && typeof x.underlying === "string" ? x.underlying : "";
    if (u && u.indexOf("/") < 0 && u.endsWith("(" + T + ")")) return u.replace(/\s*\([^)]*\)\s*$/, "");
  }
  if (PRICE_NAMES[T]) return PRICE_NAMES[T];
  let n = String(raw || "").trim();
  n = n.split("(" + T + ")").join("").replace(/^Currency Pair\s+/i, "")
    .replace(/[\s,]+(?:ао|ап|АО|АП|ПАО|PJSC|Inc\.?|Corp\.?|Corporation|Ltd\.?|plc|N\.V\.|S\.A\.|AG|SE)$/u, "")
    .replace(/\s{2,}/g, " ").trim();
  if (!n || n.toUpperCase() === T) return "";
  // Русское ВСЁ ЗАГЛАВНЫМИ («ЛУКОЙЛ») — в обычный регистр; латинские бренды (NVIDIA, AMD) не трогаем
  if (n.length > 3 && n === n.toUpperCase() && /^[А-ЯЁ0-9\s.\-]+$/.test(n)) n = n.charAt(0) + n.slice(1).toLowerCase();
  return n;
}

function priceNamePick(rs) {
  if (rs.status === "resolved" && rs.ticker) return { ticker: rs.ticker, name: rs.name || "", ccy: rs.currency || "", options: [] };
  const cands = (rs.matches || [])
    .filter((m) => m && /^[A-Z][A-Z0-9.-]{0,11}$/.test(m.ticker || ""))
    .sort((x, y) => (y.score || 0) - (x.score || 0));
  const pool = cands.filter((m) => !(/-RM$/.test(m.ticker) && cands.some((o) => o.ticker === m.ticker.replace(/-RM$/, ""))));
  const top = pool[0], second = pool[1];
  if (top && (!second || (top.score || 0) > (second.score || 0))) return { ticker: top.ticker, name: top.name || "", ccy: top.currency || "", options: [] };
  return { ticker: "", name: "", options: pool.slice(0, 4).map((m) => m.ticker + (m.name ? " (" + m.name + ")" : "")) };
}

// Разбор базового актива для расчёта: тикер как есть, название компании — через справочник прайсера,
// ОФЗ — в его тикер DOFZ<номер>. Вынесено из priceWarrant 13.11.2026 без изменений, чтобы автоколл
// разбирал каждую бумагу корзины так же. Возвращает { fail: текст клиенту } или
// { ticker, name, listed, isBond, ccy } — ccy: валюта котировки по справочнику (пусто, если не знает).
async function priceResolve(underlying, env) {
  const fail = (text) => ({ fail: text });
  // Актив: тикер как есть; название компании — через справочник прайсера (1,4 тыс.
  // инструментов, ответ из кэша, без похода в рыночные данные).
  const rawU = String(underlying || "").trim().slice(0, 60);
  if (!rawU) return fail("Уточните базовый актив — тикер или название компании.");
  if (PRICE_RUB_RE.test(rawU)) return { ticker: "GLDRUB", name: PRICE_RUB_ASSETS.GLDRUB, listed: true, isBond: false, ccy: "RUB" };
  const tickerLike = /^[A-Za-z0-9][A-Za-z0-9._-]{0,19}$/.test(rawU);
  // Тикер модель передаёт заглавными; «Tesla», «Sber» — это название компании.
  // Название, которое справочник не узнал, всё же пробуем как тикер («Qbts»).
  const asName = !tickerLike || rawU !== rawU.toUpperCase() || rawU.length > 8;
  let ticker = tickerLike ? rawU.toUpperCase() : "", name = "", listed = false, isBond = false, ccy = "";
  const ofz = priceOfzNum(rawU);
  if (ofz) {
    ticker = "DOFZ" + ofz; name = "ОФЗ " + ofz; isBond = true; ccy = "RUB";
    try {
      const rr = await mcpCall(env, "resolve_ticker", { query: ticker, mode: "fast" }, 20000);
      const rs = rr.structuredContent || {};
      const found = (rs.status === "resolved" && rs.ticker === ticker) || (rs.matches || []).some((m) => m && m.ticker === ticker);
      if (!found) {
        return fail("По ОФЗ " + ofz + " у прайсера пока нет рыночных данных — посчитать в чате не могу. " +
          "Нажмите «Обсудить с Румбергом» — посчитает менеджер.");
      }
      listed = true;
    } catch (e) {
      listed = true;   // справочник не ответил — пробуем считать, прайсер сам скажет, если выпуска нет
    }
  } else try {
    const rr = await mcpCall(env, "resolve_ticker", { query: asName ? rawU : ticker, mode: "fast" }, 20000);
    const rs = rr.structuredContent || {};
    const exact = (rs.matches || []).find((m) => m && m.ticker === ticker);
    if (!asName) {
      if (rs.status === "resolved" && rs.ticker === ticker) { name = rs.name || (exact && exact.name) || ""; ccy = rs.currency || (exact && exact.currency) || ""; listed = true; }
      else if (exact) { name = exact.name || ""; ccy = exact.currency || ""; listed = true; }
    } else {
      const pick = priceNamePick(rs);
      // «Ibm» — это тикер IBM, а не биржевой двойник IBM-RM: двойника не подставляем
      if (pick.ticker && tickerLike && pick.ticker === ticker + "-RM") pick.ticker = "";
      if (pick.ticker) { ticker = pick.ticker; name = pick.name; ccy = pick.ccy || ""; listed = true; }
      else if (exact) { name = exact.name || ""; ccy = exact.currency || ""; listed = true; }
      else if (!tickerLike || (pick.options.length > 1 && !pick.options.some((o) => o.startsWith(ticker + "-RM")))) {
        return fail(pick.options.length
          ? "Уточните актив «" + rawU + "»: " + pick.options.join(", ") + "?"
          : "Не нашёл актив «" + rawU + "». Напишите его тикер — например, SBER или GAZP.");
      }
      // выпуск ОФЗ, найденный по названию: человеческое имя вместо «DUMMY OFZ …»
      if (/^DOFZ\d{5}$/.test(ticker)) { name = priceShowTicker(ticker); isBond = true; ccy = "RUB"; }
    }
  } catch (e) {
    if (!tickerLike) return fail("Не удалось найти актив «" + rawU + "» — справочник прайсера не ответил. Напишите тикер, например SBER.");
    // тикер есть — считаем без имени
  }
  return { ticker, name, listed, isBond, ccy };
}

// Один расчёт. Всегда возвращает текст для клиента: и котировку, и честный отказ.
// fair — справедливая цена прайсера, ТОЛЬКО для внутреннего лога.
async function priceWarrant(a, env, who, cat, raw) {
  const fail = (text) => ({ ok: false, text: PRICE_LEAK_RE.test(text) ? PRICE_LEAK_TEXT : text });
  const type = String(a.option_type || "").toLowerCase();
  if (type !== "call" && type !== "put") return fail("Уточните, какой нужен варрант: CALL (на рост) или PUT (на падение).");
  const tenor = priceTenor(a.tenor);
  if (!tenor) return fail("Уточните срок варранта — например, 1 год, 18 месяцев или дату экспирации.");
  if (tenor.days < PRICE_DAYS_MIN || tenor.days > PRICE_DAYS_MAX) {
    return fail("Срок варранта считаю от недели до 5 лет. Уточните срок.");
  }
  let strike = a.strike_pct == null || a.strike_pct === "" ? 100 : Number(a.strike_pct);
  // Страйк деньгами («1500 рублей»): прайсер принимает его сам (strike_abs), а процент от
  // текущей цены считаем по его же цене спот после расчёта. «Страйк 1500» процентами быть не
  // может — если модель положила цену в strike_pct, это тоже цена.
  let strikeAbs = Number(a.strike_abs) > 0 ? Number(a.strike_abs) : null;
  if (!strikeAbs && isFinite(strike) && strike > 300) { strikeAbs = strike; strike = 100; }
  if (!strikeAbs && (!isFinite(strike) || strike < 20 || strike > 300)) return fail("Страйк считаю в пределах 20–300% от текущей цены актива. Уточните страйк.");
  // Колл-спред: потолок K₂ в strike2_pct. cap_pct в схеме инструмента нет, но модель иногда передаёт и его:
  // число от 100 — уровень, меньше — рост от текущей цены («+30%» → 130). У защиты капитала (raw) потолок свой.
  const numArg = (v) => (v == null || v === "" ? null : Number(v));
  let strike2 = raw ? null : numArg(a.strike2_pct);
  if (strike2 == null && !raw && numArg(a.cap_pct) != null) {
    const c = numArg(a.cap_pct);
    strike2 = c >= 100 ? c : 100 + c;
  }
  if (strike2 != null) {
    if (type !== "call") return fail(CS_PUT_TEXT);
    if (strikeAbs) return fail("Уровни колл-спреда назовите в процентах от текущей цены — например, страйк 100% и потолок 150%.");
    if (!isFinite(strike2) || strike2 > CS_K2_MAX) {
      return fail("Потолок колл-спреда считаю до " + CS_K2_MAX + "% от текущей цены актива. Уточните потолок.");
    }
    if (strike2 < strike + CS_WIDTH_MIN) {
      return fail("Потолок колл-спреда должен быть выше страйка хотя бы на " + CS_WIDTH_MIN + " п. — например, страйк 100% и потолок 150%. Уточните уровни.");
    }
  }

  const rv = await priceResolve(a.underlying, env);
  if (rv.fail) return fail(rv.fail);
  let { ticker, name } = rv;
  const { listed, isBond } = rv;

  // raw-объект { tool, args } — другой продукт прайсера (структура с защитой капитала): тот же
  // разбор актива, кэш и отказы. Облигации так не считаем — кривая прайсера для них падает.
  const note = raw && typeof raw === "object" ? raw : null;
  if (note && isBond) return fail(PROT_BOND_TEXT);
  const key = [mskDate().key, ticker, type, tenor.expiry, strikeAbs ? "abs" + strikeAbs : strike,
    note ? JSON.stringify(note) : raw ? "raw" : "", strike2 != null ? "cs" + strike2 : ""].join("|");
  const hit = PRICE_CACHE.get(key);
  if (hit && Date.now() - hit.at < PRICE_CACHE_MS) return hit.out;

  const args = {
    underlying: ticker, option_type: type, expiry: tenor.expiry, strike, wrapper: "warrant",
    vol_shift: PRICE_VOL_SLIP, outputs: ["PV"], context: { user_id: who },
  };
  if (isBond) args.rate_override = await priceBondRate(env);
  const rubA = priceRubArgs([ticker]);
  if (rubA) Object.assign(args, rubA);
  if (strikeAbs) args.strike_abs = strikeAbs;
  if (strike2 != null) args.cap = strike2;
  if (note) Object.assign(args, note.args);
  const tool = note ? note.tool : "price_vanilla";
  let res;
  try {
    // Тикера нет в справочнике (IBM, IONQ…) — прайсер всё равно ищет его в рыночных
    // данных, но несуществующий отвечает отказом только через 45+ с. Ждём меньше.
    res = await mcpCall(env, tool, args, listed ? PRICE_TIMEOUT_MS : PRICE_UNLISTED_TIMEOUT_MS);
  } catch (e) {
    const m = String((e && e.message) || e);
    if (m === "pricer_timeout" && !listed) {
      return fail("По тикеру " + ticker + " не нашёл рыночных данных. Проверьте тикер — например, SBER, GAZP или NVDA.");
    }
    return fail(m === "pricer_timeout"
      ? "Прайсер не успел посчитать. Попробуйте ещё раз через минуту или нажмите «Обсудить с Румбергом» — посчитает менеджер."
      : "Расчёт сейчас недоступен. Попробуйте позже или нажмите «Обсудить с Румбергом» — посчитает менеджер.");
  }
  let sc = res.structuredContent || {};
  // Прайсер упал на кривой ставок (так бывает с облигациями — см. priceBondRate): один повтор
  // со ставкой числом.
  if (!note && res.isError && sc.error === "backend_rejected" && args.rate_override == null &&
      /market_data\.rate|RUB_MAIN/.test(String(sc.message || "") + String(sc.backend_detail || ""))) {
    args.rate_override = await priceBondRate(env);
    try {
      res = await mcpCall(env, "price_vanilla", args, PRICE_TIMEOUT_MS);
      sc = res.structuredContent || {};
    } catch (e) {
      return fail("Расчёт сейчас недоступен. Попробуйте позже или нажмите «Обсудить с Румбергом» — посчитает менеджер.");
    }
  }
  if (res.isError) {
    const code = sc.error || "";
    if (code === "rate_limited") return fail("Слишком много расчётов подряд. Попробуйте через минуту.");
    if (code === "unknown_ticker" || code === "market_data_missing") {
      return fail("По активу " + priceShowTicker(ticker) + " нет рыночных данных — посчитать не могу. Проверьте тикер.");
    }
    if (code === "invalid_term") return fail("С такими условиями посчитать не получилось. Проверьте срок и страйк.");
    return fail("Расчёт сейчас недоступен. Попробуйте позже или нажмите «Обсудить с Румбергом» — посчитает менеджер.");
  }
  if (sc.status === "needs_input") {
    const q = (sc.questions || [])[0] || {};
    if (q.field === "underlyings") {
      // Варианты прайсера — его справочник целиком, вместе с чужими нотами («Сбербанк КИБ
      // CIB-SN-…, нота на ОФЗ 26238»). Берём только биржевые тикеры из аргументов варианта,
      // его подпись (label) не печатаем никогда.
      const cands = (q.options || [])
        .map((o) => String(((o && o.arguments) || {}).underlying || ""))
        .filter((t) => /^[A-Z][A-Z0-9.-]{0,11}$/.test(t) && t !== ticker)
        .slice(0, 4).map(priceShowTicker);
      const shown = priceShowTicker(ticker);
      return fail("По активу " + shown + " нет рыночных данных." + (cands.length ? " Возможно, вы имели в виду: " + cands.join(", ") + "?" : " Проверьте тикер."));
    }
    if (note && /^(quanto|currency|underlying_currencies)$/.test(String(q.field || ""))) return fail(PROT_FX_TEXT);
    return fail("Для " + ticker + " не удалось определить валюту расчёта автоматически. Нажмите «Обсудить с Румбергом» — посчитает менеджер.");
  }

  const r = sc.result || {}, t = sc.terms || {}, md = sc.market_data_used || {};
  if (strikeAbs) {
    const sp = Number((md.ref_spots || {})[ticker]) || Number((md.spots || {})[ticker]);
    if (!(sp > 0)) return fail("Не удалось перевести страйк в проценты от текущей цены. Назовите страйк в процентах — например, 110%.");
    strike = Math.round(strikeAbs / sp * 1000) / 10;
    if (strike < 20 || strike > 300) {
      const c0 = String(r.currency || t.currency || "RUB"), u = isBond ? "% номинала" : " " + priceUnit(ticker, strikeAbs, PRICE_CCY[c0] || c0);
      return fail("Страйк " + priceNum(strikeAbs) + u + " — это " + priceNum(strike, 1) + "% от текущей цены (" + priceNum(sp) + u +
        "). Считаю страйк в пределах 20–300% от текущей цены — уточните, пожалуйста.");
    }
  }
  const pv = Number(r.pv_pct);
  if (raw) {
    // Защите капитала нужна справедливая цена структуры как есть — без наценки ÷ 0,8 и без
    // порога 1,5%: маржу (2% в год) добавляет priceProtection.
    if (!isFinite(pv) || pv < 0) {
      return fail("Расчёт сейчас недоступен. Попробуйте позже или нажмите «Обсудить с Румбергом» — посчитает менеджер.");
    }
    if (!isBond) name = priceAssetName(ticker, name, cat);
    const outR = { ok: true, pv, ticker, isBond, name, currency: String(r.currency || t.currency || "RUB"),
      asset: isBond ? (name || priceShowTicker(ticker)) : (name ? name + " (" + ticker + ")" : ticker) };
    PRICE_CACHE.set(key, { at: Date.now(), out: outR });
    if (PRICE_CACHE.size > 300) PRICE_CACHE.delete(PRICE_CACHE.keys().next().value);
    return outR;
  }
  if (!(pv > 0)) {
    return fail(PRICE_LOW_TEXT);
  }
  // Колл-спред: второй расчёт при воле −5 (см. CS_K2_GAP) — берём большую из двух цен.
  let pvAt = pv, pvLo = null;
  if (strike2 != null) {
    const unavail = "Расчёт сейчас недоступен. Попробуйте позже или нажмите «Обсудить с Румбергом» — посчитает менеджер.";
    let res2;
    try {
      res2 = await mcpCall(env, tool, Object.assign({}, args, { vol_shift: -PRICE_VOL_SLIP }), PRICE_TIMEOUT_MS);
    } catch (e) {
      return fail(unavail);
    }
    const sc2 = res2.structuredContent || {};
    pvLo = Number((sc2.result || {}).pv_pct);
    if (res2.isError || sc2.status === "needs_input" || !isFinite(pvLo) || pvLo < 0) return fail(unavail);
    pvAt = Math.max(pv, pvLo);
  }
  // Прайсер выражает цену варранта в % СТРАЙКА: выплата max(S − K; 0) / K (замер 30.11.2026 — колл на Сбер
  // со страйком 50% он оценил в 105%). На витрине и в этом ответе выплата — в % номинала, то есть начальной
  // цены актива, без деления на K (lib.js, решение 22.07.2026). Переводим: × K / 100. При страйке 100% ничего
  // не меняется; без перевода CALL 110 выходил дешевле на 10%, а PUT 90 — дороже на 11%.
  const pvN = pvAt * strike / 100;
  const q = priceQuote(pvN);
  if (q < PRICE_MIN_QUOTE) return fail(PRICE_LOW_TEXT);
  const width = strike2 != null ? strike2 - strike : null;   // наибольшая выплата колл-спреда, % номинала
  if (width != null && q >= width) {
    return fail("При таких уровнях колл-спред стоит почти как его наибольшая выплата — в чате такой расчёт не показываю. " +
      "Попробуйте страйк выше или потолок дальше — либо нажмите «Обсудить с Румбергом», посчитает менеджер.");
  }
  const ccy = String(r.currency || t.currency || "RUB");
  const sign = PRICE_CCY[ccy] || ccy;
  const spot = Number((md.spots || {})[ticker]);
  const kAbs = Number(t.strike_abs) || (isFinite(spot) ? spot * strike / 100 : NaN);
  if (!isBond) name = priceAssetName(ticker, name, cat);
  const asset = isBond ? (name || priceShowTicker(ticker)) : (name ? name + " (" + ticker + ")" : ticker);
  const unit = (x) => (isBond ? "% номинала облигации" : " " + priceUnit(ticker, x, sign));

  // Конкретных дат (экспирации, даты расчёта) клиенту не показываем — слово Руслана
  // 05.10.2026; срок назван словами в заголовке.
  const head = width != null ? "Колл-спред " + priceNum(strike) + "–" + priceNum(strike2)
    : (type === "call" ? "CALL " : "PUT ") + priceNum(strike);
  const lines = [
    "**" + head + " · " + asset + " · " + tenor.label + "**",
    "Премия: **" + priceNum(q) + "% номинала** — индикативно",
    "• Страйк: " + priceNum(strike) + "% от текущей цены" + (isFinite(kAbs) ? " — " + priceNum(kAbs) + unit(kAbs) : ""),
  ];
  if (width != null) {
    const k2Abs = isFinite(kAbs) ? kAbs * strike2 / strike : NaN;
    lines.push("• Потолок: " + priceNum(strike2) + "% от текущей цены" + (isFinite(k2Abs) ? " — " + priceNum(k2Abs) + unit(k2Abs) : ""));
    lines.push("• Выплата: рост актива от страйка до потолка, в % номинала");
    lines.push("• Безубыток: актив выше " + priceNum(strike + q) + "% от текущей цены");
    lines.push("• Наибольшая выплата — " + priceNum(width) + "% номинала, если к концу срока актив на потолке или выше");
  } else {
    lines.push(type === "put"
      ? "• Выплата: падение актива ниже страйка, в % номинала"
      : "• Выплата: рост актива выше страйка, в % номинала");
    const be = type === "put" ? strike - q : strike + q;
    lines.push("• Безубыток: актив " + (type === "put" ? "ниже " : "выше ") + priceNum(be) + "% от текущей цены");
  }
  lines.push("• Риск ограничен уплаченной премией");
  const out = { ok: true, text: lines.join("\n"), fair: pvN, quote: q, ticker, type, tenor: tenor.expiry, strike };
  if (width != null) {
    out.log = ticker + " колл-спред " + strike + "–" + strike2 + " · " + tenor.expiry + ": прайсер (вола +" + PRICE_VOL_SLIP + ") " +
      priceNum(pv, 3) + ", (вола −" + PRICE_VOL_SLIP + ") " + priceNum(pvLo, 3) + " в % страйка → " + priceNum(pvN, 3) +
      "% номинала, клиенту " + priceNum(q) + "%";
  }
  // для one-pager: имя как на доске («CALL 100 · Сбербанк · 2 года»), актив как в каталоге
  out.pq = await pqSave(env, Object.assign({
    v: 1, type: "warrant", structure: width != null ? "cs" : type, strike, spot: 100,
    name: head + " · " + (isBond ? asset : (name || ticker)) + " · " + tenor.label,
    underlying: asset, ticker, tenor: tenor.label, quote: q, currency: ccy, isBond, at: Date.now(),
  }, width != null ? { strike2 } : {}));
  PRICE_CACHE.set(key, { at: Date.now(), out });
  if (PRICE_CACHE.size > 300) PRICE_CACHE.delete(PRICE_CACHE.keys().next().value);
  return out;
}

// Защита капитала: продаём по 100% номинала, участие подбираем (как на доске). Цену структуры
// считает прайсер (participation, через priceWarrant с raw-объектом — тот же разбор актива, кэш и
// честные отказы). Цена линейна по участию (защита + участие × колл), поэтому два расчёта — при
// участии 100% и 200% — дают защиту B и цену 100% участия C; участие = (100 − 2·T − B) / C,
// вниз до десятков (solve_for прайсера даёт то же: 93,8% против 93,9% у Сбера на 2 года, но тратит
// 8–12 расчётов). Облигации (ОФЗ) не считаем: для них рублёвая кривая прайсера падает (см.
// priceBondRate). Структура только рублёвая (PROT_FX_TEXT): актив в другой валюте прайсер
// возвращает вопросом про quanto — отказ.
// Всегда возвращает текст для клиента; log — строка для внутреннего лога.
async function priceProtection(a, env, who, cat) {
  const fail = (text) => ({ ok: false, text: PRICE_LEAK_RE.test(text) ? PRICE_LEAK_TEXT : text });
  const numOr = (v, d) => (v == null || v === "" ? d : Number(v));
  const tenor = priceTenor(a.tenor);
  if (!tenor) return fail("Уточните срок — например, 2 года, 3 года или 18 месяцев.");
  if (tenor.days < PROT_DAYS_MIN || tenor.days > PROT_DAYS_MAX) {
    return fail("Защиту капитала считаю на срок от полугода до пяти лет. Уточните срок.");
  }
  if (priceOfzNum(a.underlying)) return fail(PROT_BOND_TEXT);
  const floor = numOr(a.protection_pct, 100);
  if (!isFinite(floor) || floor < PROT_FLOOR_MIN || floor > 100) {
    return fail("Уровень защиты считаю от 70 до 100% номинала. Уточните, пожалуйста.");
  }
  const K = numOr(a.strike_pct, 100);
  if (!isFinite(K) || K < 80 || K > 150) {
    return fail("Уровень, с которого считается рост, беру в пределах 80–150% от текущей цены актива. Уточните, пожалуйста.");
  }
  let cap = numOr(a.cap_pct, null);
  if (cap != null) {
    if (!isFinite(cap) || cap <= 0 || cap > 200) return fail("Потолок роста считаю в пределах до +200%. Уточните потолок — например, до +50%.");
    if (100 + cap <= K) return fail("Потолок роста должен быть выше уровня, с которого считается рост. Уточните условия.");
  }

  const T = tenor.days / 365;
  const margin = PROT_MARGIN_PA * T;
  const target = 100 - margin;   // справедливая цена структуры: клиенту 100%, из них маржа 2% в год
  const base = { underlying: a.underlying, option_type: "call", tenor: a.tenor, strike_pct: K };
  const note = (p) => ({ tool: "price_participation",
    args: Object.assign({ participation: p, protection: floor, wrapper: "note", currency: "RUB" }, cap != null ? { cap: 100 + cap } : {}) });
  const n1 = await priceWarrant(base, env, who, cat, note(100));
  if (!n1.ok) return n1;
  // Готовый ответ — в кэш, как у колла и корзины: повтор тех же условий в течение 10 минут — тот же объект,
  // и chatWithPricing запишет его как повтор (свой код со ссылкой на первый расчёт, своя копия листа).
  const pkey = ["prot", mskDate().key, n1.ticker, floor, K, cap == null ? "" : cap, tenor.expiry].join("|");
  const phit = PRICE_CACHE.get(pkey);
  if (phit && Date.now() - phit.at < PRICE_CACHE_MS) return phit.out;
  // Тикер второго расчёта — уже разобранный: справочник второй раз не нужен
  const n2 = await priceWarrant({ ...base, underlying: n1.ticker }, env, who, cat, note(200));
  if (!n2.ok) return n2;
  if (String(n1.currency || "RUB") !== "RUB") return fail(PROT_FX_TEXT);   // страховка: структура только рублёвая
  const opt = n2.pv - n1.pv;     // участие 100%: колл (с потолком — колл-спред)
  const bond = n1.pv - opt;      // защита: номинал, дисконтированный по кривой прайсера
  const budget = target - bond;
  const low = "При таких условиях участие в росте выходит совсем маленьким — такой продукт в чате не показываем. " +
    "Попробуйте срок длиннее, защиту ниже полной или потолок роста — либо нажмите «Обсудить с Румбергом», посчитает менеджер.";
  if (!(bond > 0) || !(budget > 0) || !(opt > 0.01)) return fail(low);
  const raw = budget / opt * 100;
  const part = Math.floor(raw / PROT_STEP + 1e-9) * PROT_STEP;
  if (part < PROT_MIN_PART) return fail(low);
  if (part > 1000) return fail("С таким узким потолком расчёт в чате не показываю. Нажмите «Обсудить с Румбергом» — посчитает менеджер.");

  const asset = n1.asset, shortName = n1.name || n1.ticker;
  const pct = (x) => priceNum(x, 1) + "%";
  const pay = (g) => {   // выплата в % номинала при росте актива на g% — та же формула, что у доски (lib.js)
    let v = floor + part / 100 * Math.max(100 + g - K, 0);
    if (cap != null) v = Math.min(v, floor + part / 100 * Math.max(100 + cap - K, 0));
    return v;
  };
  // Имя — как у продуктов доски: «Защита капитала · MU · до +50% · 2 года»
  const tags = [];
  if (floor < 100) tags.push("защита " + pct(floor));
  if (K !== 100) tags.push("рост от " + (K > 100 ? "+" : "−") + pct(Math.abs(K - 100)));
  if (cap != null) tags.push("до +" + pct(cap));
  const title = ["Защита капитала", shortName].concat(tags, [tenor.label]).join(" · ");
  const head = ["Защита капитала", asset].concat(tags, [tenor.label]).join(" · ");

  let g = Math.max(30, K - 100 + 20);
  if (cap != null) g = Math.min(g, cap);
  const lines = [
    "**" + head + "**",
    "Участие в росте: **" + part + "%** — индикативно",
    "• Цена: 100% номинала",
    floor >= 100
      ? "• Защита: 100% номинала возвращается на погашение при любом падении актива"
      : "• Защита: не меньше " + pct(floor) + " номинала на погашение — риск ограничен " + pct(100 - floor),
    "• Доход: " + part + "% роста актива" + (K !== 100 ? " выше " + pct(K) + " от текущей цены" : "") +
      (cap != null ? ", рост учитывается до +" + pct(cap) + " — максимум " + pct(pay(cap)) + " номинала" : ", без потолка"),
    "• Пример: актив вырос на " + pct(g) + " — выплата " + pct(pay(g)) + " номинала",
    "• Купонов нет; риск — кредитное качество эмитента",
  ];
  const rate = (Math.pow(floor / bond, 1 / T) - 1) * 100;   // ставка прайсера по номиналу — только для лога
  const out = {
    ok: true, text: lines.join("\n"), ticker: n1.ticker, type: "protection", tenor: tenor.expiry, strike: K,
    log: n1.ticker + " защита " + floor + "% · K " + K + (cap != null ? " · до +" + cap + "%" : "") + " · " + tenor.expiry +
      ": прайсер — защита " + priceNum(bond) + "% (≈" + priceNum(rate, 1) + "% годовых), участие 100% — " + priceNum(opt) + "%" +
      "; цена 100 = прайсер " + priceNum(target) + " + маржа " + priceNum(margin) + ", участие " + priceNum(raw, 1) + "% → " + part + "%",
  };
  out.pq = await pqSave(env, {
    v: 1, type: "protection", participation: part / 100, protectionPct: floor, strike: K, cap,
    name: title, underlying: asset, ticker: n1.ticker, tenor: tenor.label, quote: 100,
    currency: "RUB", isBond: false, at: Date.now(),
  });
  PRICE_CACHE.set(pkey, { at: Date.now(), out });
  if (PRICE_CACHE.size > 300) PRICE_CACHE.delete(PRICE_CACHE.keys().next().value);
  return out;
}

// Колл на корзину (см. блок констант BK_*). Всегда возвращает текст для клиента; log — строка для внутреннего лога.
async function priceBasket(a, env, who, cat) {
  const fail = (text) => ({ ok: false, text: PRICE_LEAK_RE.test(text) ? PRICE_LEAK_TEXT : text });
  const tenor = priceTenor(a.tenor);
  if (!tenor) return fail("Уточните срок — например, 1 год, 18 месяцев или полгода.");
  if (tenor.days < PRICE_DAYS_MIN || tenor.days > PRICE_DAYS_MAX) {
    return fail("Колл на корзину считаю на срок от недели до 5 лет. Уточните срок.");
  }
  let und = a.underlyings;
  if (typeof und === "string") und = und.split(/[,;\/]+/);
  if (!Array.isArray(und)) und = a.underlying ? [a.underlying] : [];
  und = und.map((x) => String(x == null ? "" : x).trim()).filter(Boolean);
  und = und.filter((x, i) => und.indexOf(x) === i);
  if (!und.length) return fail("Уточните бумаги корзины — тикеры или названия компаний.");
  if (und.length > BK_MAX_UND) {
    return fail("В чате считаю корзину до " + BK_MAX_UND + " бумаг. Уберите лишние — или нажмите «Обсудить с Румбергом», посчитает менеджер.");
  }
  if (und.some((x) => priceOfzNum(x))) return fail(BK_BOND_TEXT);
  const strike = a.strike_pct == null || a.strike_pct === "" ? 100 : Number(a.strike_pct);
  if (!isFinite(strike) || strike < BK_STRIKE_MIN || strike > BK_STRIKE_MAX) {
    return fail("Страйк корзины считаю в пределах " + BK_STRIKE_MIN + "–" + BK_STRIKE_MAX + "% от её начального уровня. Уточните страйк.");
  }
  // Одна бумага — это обычный колл
  if (und.length === 1) return priceWarrant({ underlying: und[0], option_type: "call", tenor: a.tenor, strike_pct: strike }, env, who, cat);
  const bt = String(a.basket_type || "").toLowerCase().replace(/[\s-]+/g, "_");
  // веса без типа корзины — среднее: у корзины по худшей бумаге весов не бывает
  const avg = bt === "average" || bt === "avg" || (!bt && Array.isArray(a.weights_pct) && a.weights_pct.length > 0);
  const wo = bt === "worst_of" || bt === "wo";
  if (!avg && !wo) return fail("Как считать уровень корзины: по среднему изменению бумаг или по худшей бумаге (worst-of)?");
  let w = null;
  const wIn = bkWeightsArr(a.weights_pct, und);
  const wAsk = "Уточните веса: по одному на каждую бумагу корзины, в процентах — например, 50/30/20.";
  if (wIn === false) return fail(wAsk);
  if (wIn) {
    if (wo) return fail("У корзины по худшей бумаге весов нет — выплата считается по самой слабой бумаге. Посчитать по среднему с этими весами?");
    w = wIn;
    if (w.length !== und.length || w.some((x) => !isFinite(x) || x < 0)) return fail(wAsk);
    let sum = w.reduce((x, y) => x + y, 0);
    if (Math.abs(sum - 1) < 0.011) { w = w.map((x) => x * 100); sum *= 100; }   // доли вместо процентов
    if (Math.abs(sum - 100) > BK_W_TOL) return fail("Веса бумаг должны в сумме давать 100% (сейчас " + priceNum(sum) + "%). Уточните веса.");
    // «66,6/33,3»: прайсер требует ровно 100 (± 0,01) — пропорционально до сотых, остаток — последней бумаге
    if (Math.abs(sum - 100) > 1e-9) {
      w = w.map((x) => Math.round(x * 10000 / sum) / 100);
      const head = w.slice(0, -1).reduce((x, y) => x + y, 0);
      w[w.length - 1] = Math.round((100 - head) * 100) / 100;
    }
    if (w.every((x) => Math.abs(x - w[0]) < 0.011)) w = null;   // равные (и 33/33/33) — как без весов
  }

  const rs = await Promise.all(und.map((u) => priceResolve(u, env)));
  for (const r of rs) if (r.fail) return fail(r.fail);
  if (rs.some((r) => r.isBond)) return fail(BK_BOND_TEXT);
  if (new Set(rs.map((r) => r.ccy).filter(Boolean)).size > 1) return fail(BK_FX_TEXT);
  const tickers = rs.map((r) => r.ticker);
  if (new Set(tickers).size !== tickers.length) return fail("В корзине одна и та же бумага названа дважды. Уточните состав корзины.");
  const names = rs.map((r) => priceAssetName(r.ticker, r.name, cat));
  const listed = rs.every((r) => r.listed);

  const key = ["bk", mskDate().key, tickers.join("/"), avg ? "avg" : "wo", w ? w.join("/") : "", tenor.expiry, strike].join("|");
  const hit = PRICE_CACHE.get(key);
  if (hit && Date.now() - hit.at < PRICE_CACHE_MS) return hit.out;

  const args = {
    underlyings: tickers, basket_type: avg ? "average" : "worst_of", expiry: tenor.expiry, call_strike: strike,
    participation: 100, wrapper: "warrant", vol_shift: PRICE_VOL_SLIP, outputs: ["PV"], context: { user_id: who },
  };
  if (w) args.weights = Object.fromEntries(tickers.map((t, i) => [t, w[i]]));
  const rubA = priceRubArgs(tickers);
  if (rubA) Object.assign(args, rubA);
  const unavailable = "Расчёт сейчас недоступен. Попробуйте позже или нажмите «Обсудить с Румбергом» — посчитает менеджер.";
  const shown = tickers.map(priceShowTicker).join(", ");
  // Один расчёт с участием p; цена приводится к участию 100% (выплата варранта строго пропорциональна участию).
  const one = async (p) => {
    let res;
    try {
      res = await mcpCall(env, "price_call_on_basket", { ...args, participation: p }, listed ? PRICE_TIMEOUT_MS : PRICE_UNLISTED_TIMEOUT_MS);
    } catch (e) {
      const m = String((e && e.message) || e);
      if (m === "pricer_timeout" && !listed) return { fail: "По одной из бумаг (" + shown + ") не нашёл рыночных данных. Проверьте тикеры." };
      return { fail: m === "pricer_timeout"
        ? "Прайсер не успел посчитать. Попробуйте ещё раз через минуту или нажмите «Обсудить с Румбергом» — посчитает менеджер."
        : unavailable };
    }
    const sc = res.structuredContent || {};
    if (res.isError) {
      const code = sc.error || "";
      if (code === "rate_limited") return { fail: "Слишком много расчётов подряд. Попробуйте через минуту." };
      if (code === "unknown_ticker" || code === "market_data_missing") {
        return { fail: "По одной из бумаг (" + shown + ") нет рыночных данных — посчитать не могу. Проверьте тикеры." };
      }
      if (code === "invalid_term") return { fail: "С такими условиями посчитать не получилось. Проверьте срок, страйк и веса." };
      return { fail: unavailable };
    }
    if (sc.status === "needs_input") {
      const qq = (sc.questions || [])[0] || {};
      if (qq.field === "underlyings") return { fail: "По одной из бумаг (" + shown + ") нет рыночных данных. Проверьте тикеры." };
      if (/^(quanto|currency|underlying_currencies)$/.test(String(qq.field || ""))) return { fail: BK_FX_TEXT };
      return { fail: unavailable };
    }
    const r = sc.result || {}, t = sc.terms || {};
    const v = Number(r.pv_pct);
    if (!isFinite(v) || v < 0) return { fail: unavailable };
    return { pv: v * 100 / p, ccy: String(r.currency || t.currency || "RUB") };
  };
  const rr = await Promise.all(BK_POINTS.map(one));
  const good = rr.filter((x) => !x.fail);
  // Отказ по существу (тикер, валюта, лимит) приходит во всех точках; одиночная осечка сети — нет
  if (good.length < BK_POINTS_MIN) return fail(rr.find((x) => x.fail).fail);
  const pvs = good.map((x) => x.pv);
  const pv = pvs.reduce((x, y) => x + y, 0) / pvs.length;
  if (!(pv > 0)) return fail(PRICE_LOW_TEXT);
  const q = priceQuote(pv);
  if (q < PRICE_MIN_QUOTE) return fail(PRICE_LOW_TEXT);
  const ccy = good[0].ccy;

  const short = tickers.map((tk, i) => names[i] || priceShowTicker(tk));
  const assets = tickers.map((tk, i) => (names[i] ? names[i] + " (" + tk + ")" : tk));
  const label = avg ? "среднее по корзине" : "худшая из корзины";
  const list = short.map((n, i) => n + (w ? " " + priceNum(w[i]) + "%" : "")).join(" / ");
  const head = "CALL " + priceNum(strike) + " · " + label + ": " + list + " · " + tenor.label;
  const lines = [
    "**" + head + "**",
    "Премия: **" + priceNum(q) + "% номинала** — индикативно",
    "• Корзина: " + assets.join(", ") + (avg
      ? " — уровень корзины считается по СРЕДНЕМУ изменению бумаг, " + (w ? "с весами " + tickers.map((tk, i) => tk + " " + priceNum(w[i]) + "%").join(", ") : "с равными весами")
      : " — выплата считается по ХУДШЕЙ бумаге: той, что к экспирации выросла меньше всех"),
    "• Страйк: " + priceNum(strike) + "% от начального уровня " + (avg ? "корзины" : "каждой бумаги"),
    "• Выплата: " + (avg ? "рост корзины в среднем" : "рост худшей бумаги") + " выше страйка, в % номинала",
    "• Безубыток: " + (avg ? "корзина в среднем" : "худшая бумага") + " выше " + priceNum(strike + q) + "% от начального уровня",
    ccy !== "RUB" ? "• Номинал в валюте: " + (BK_CCY_NAME[ccy] || ccy) : null,
    "• Риск ограничен уплаченной премией",
  ].filter(Boolean);
  const out = {
    ok: true, text: lines.join("\n"), fair: pv, quote: q, ticker: tickers.join("/"), type: "call", tenor: tenor.expiry, strike,
    log: tickers.join("/") + " колл на корзину · " + (avg ? "среднее" + (w ? " " + w.join("/") : "") : "worst-of") + " · K " + strike +
      " · " + tenor.expiry + ": прайсер (вола +" + PRICE_VOL_SLIP + ", среднее " + pvs.length + " расчётов, разброс " +
      priceNum(Math.min(...pvs)) + "–" + priceNum(Math.max(...pvs)) + ") " + priceNum(pv) + "%, клиенту " + priceNum(q) + "%",
  };
  out.pq = await pqSave(env, {
    v: 1, type: "warrant", structure: "call", strike, spot: 100,
    name: "CALL " + priceNum(strike) + " · " + label + " · " + tenor.label,
    underlying: short.join(" / "), ticker: tickers.join("/"), basket: tickers, basketMode: avg ? "avg" : "wo",
    basketW: w, tenor: tenor.label, quote: q, currency: ccy, isBond: false, at: Date.now(),
  });
  PRICE_CACHE.set(key, { at: Date.now(), out });
  if (PRICE_CACHE.size > 300) PRICE_CACHE.delete(PRICE_CACHE.keys().next().value);
  return out;
}

// Автоколл: два режима (см. блок констант AC_*) — «цена → купон» и «купон → цена», маржа 2% в год
// × срок в обоих. Активы разбирает тот же priceResolve, что у CALL/PUT; корзина — по худшей бумаге.
// Всегда возвращает текст для клиента; log — строка для внутреннего лога (точки прайсера и итог).
function acPlural(n, one, few, many) {
  const a = Math.abs(n) % 100, b = a % 10;
  return a > 10 && a < 20 ? many : b === 1 ? one : b >= 2 && b <= 4 ? few : many;
}
async function priceAutocall(a, env, who, cat) {
  const fail = (text) => ({ ok: false, text: PRICE_LEAK_RE.test(text) ? PRICE_LEAK_TEXT : text });
  const numOr = (v, d) => (v == null || v === "" ? d : Number(v));
  const tenor = priceTenor(a.tenor);
  if (!tenor) return fail("Уточните срок автоколла — например, 2 года или 3 года.");
  if (tenor.days < AC_DAYS_MIN || tenor.days > AC_DAYS_MAX) {
    return fail("Автоколл считаю на срок от полугода до пяти лет. Уточните срок.");
  }
  let und = a.underlyings;
  if (typeof und === "string") und = und.split(/[,;\/]+/);
  if (!Array.isArray(und)) und = a.underlying ? [a.underlying] : [];
  und = und.map((x) => String(x == null ? "" : x).trim()).filter(Boolean);
  und = und.filter((x, i) => und.indexOf(x) === i);
  if (!und.length) return fail("Уточните базовый актив — тикер или название компании, либо бумаги корзины.");
  if (und.length > AC_MAX_UND) {
    return fail("В чате считаю автоколл на корзину до " + AC_MAX_UND + " бумаг. Уберите лишние — или нажмите «Обсудить с Румбергом», посчитает менеджер.");
  }
  if (und.some((x) => priceOfzNum(x))) return fail(AC_BOND_TEXT);

  // Режим: купон назван — считаем цену; иначе считаем купон при названной цене (по умолчанию 100%)
  const hasCpn = a.coupon_pa != null && a.coupon_pa !== "";
  const hasPrice = a.price_pct != null && a.price_pct !== "";
  if (hasCpn && hasPrice) return fail("Что посчитать: купон при названной цене или цену при названном купоне? Назовите что-то одно.");
  const mode = hasCpn ? "price" : "coupon";
  const cpnIn = hasCpn ? Number(a.coupon_pa) : null;
  const priceIn = hasPrice ? Number(a.price_pct) : 100;
  if (hasCpn && (!isFinite(cpnIn) || cpnIn <= 0 || cpnIn > AC_MAX_CPN)) {
    return fail("Купон считаю в пределах до " + AC_MAX_CPN + "% годовых. Уточните купон.");
  }
  if (!isFinite(priceIn) || priceIn < AC_PRICE_MIN || priceIn > AC_PRICE_MAX) {
    return fail("Цену считаю в пределах " + AC_PRICE_MIN + "–" + AC_PRICE_MAX + "% номинала. Уточните цену.");
  }

  const B = numOr(a.barrier_pct, AC_BARRIER_DEF);
  const CB = numOr(a.coupon_barrier_pct, B);
  const AC = numOr(a.autocall_pct, AC_CALL_DEF);
  if (!isFinite(B) || B < 40 || B > 100) return fail("Барьер защиты считаю в пределах 40–100% от начального уровня. Уточните, пожалуйста.");
  if (!isFinite(CB) || CB < 40 || CB > 100) return fail("Купонный барьер считаю в пределах 40–100% от начального уровня. Уточните, пожалуйста.");
  if (!isFinite(AC) || AC < 80 || AC > 130) return fail("Уровень досрочного погашения считаю в пределах 80–130% от начального уровня. Уточните, пожалуйста.");
  if (CB > AC) return fail("Купонный барьер не может быть выше уровня досрочного погашения. Уточните условия.");
  const fqKey = String(a.frequency || "quarterly").toLowerCase();
  const fq = AC_FREQ[fqKey];
  if (!fq) return fail("Уточните, как часто наблюдения и купоны: раз в месяц, квартал, полгода или год.");
  const T = tenor.days / 365;
  const nObs = Math.round(T * fq.per);
  if (nObs < 1) return fail("Срок короче одного периода наблюдений. Уточните срок или частоту купонов.");
  if (nObs > 60) return fail("Столько дат наблюдения в чате не считаю — выберите купоны реже или срок короче.");
  const ncm = numOr(a.no_call_months, 0);
  if (!isFinite(ncm) || ncm < 0) return fail("Уточните, сколько первых месяцев выпуск нельзя погасить досрочно.");
  const nonCall = Math.round(ncm * fq.per / 12);
  if (nonCall >= nObs) return fail("Период без досрочного погашения должен быть короче срока. Уточните условия.");
  const memory = !(a.memory === false || a.memory === "false");

  // Активы — тем же разбором, что у CALL/PUT. Валюту справочник знает заранее: зарубежную
  // бумагу отбиваем до расчёта, а не после четырёх прогонов прайсера.
  const rs = await Promise.all(und.map((u) => priceResolve(u, env)));
  for (const r of rs) if (r.fail) return fail(r.fail);
  if (rs.some((r) => r.isBond)) return fail(AC_BOND_TEXT);
  if (rs.some((r) => r.ccy && r.ccy !== "RUB")) return fail(AC_FX_TEXT);
  const tickers = [], names = [];
  for (const r of rs) {
    if (tickers.indexOf(r.ticker) >= 0) continue;
    tickers.push(r.ticker);
    names.push(priceAssetName(r.ticker, r.name, cat));
  }
  const listed = rs.every((r) => r.listed);
  const one = tickers.length === 1;

  const key = ["ac", mskDate().key, tickers.join("/"), tenor.expiry, fqKey, B, CB, AC, nonCall, memory ? 1 : 0,
    mode, mode === "price" ? cpnIn : priceIn].join("|");
  const hit = PRICE_CACHE.get(key);
  if (hit && Date.now() - hit.at < PRICE_CACHE_MS) return hit.out;

  const base = {
    underlyings: tickers, frequency: fqKey, coupon_barrier: CB, barrier: B, autocall_trigger: AC,
    non_call_periods: nonCall, memory, basket_type: "worst_of", currency: "RUB",
    vol_shift: -AC_VOL_SLIP, outputs: ["PV"], context: { user_id: who },
  };
  const rubB = priceRubArgs(tickers);
  if (rubB) base.underlying_currencies = rubB.underlying_currencies;
  if (/^\d{4}-\d{2}-\d{2}$/.test(tenor.expiry)) base.maturity_date = tenor.expiry; else base.tenor = tenor.expiry;
  const unavailable = "Расчёт сейчас недоступен. Попробуйте позже или нажмите «Обсудить с Румбергом» — посчитает менеджер.";
  const shown = tickers.map(priceShowTicker).join(", ");
  const pvAt = async (c, over) => {
    let res;
    try {
      res = await mcpCall(env, "price_autocall", { ...base, ...(over || {}), coupon_pa: Math.round(c * 1000) / 1000 },
        listed ? PRICE_TIMEOUT_MS : PRICE_UNLISTED_TIMEOUT_MS);
    } catch (e) {
      const m = String((e && e.message) || e);
      if (m === "pricer_timeout" && !listed) return { fail: "По одному из активов (" + shown + ") не нашёл рыночных данных. Проверьте тикеры — например, SBER, GAZP или LKOH." };
      return { fail: m === "pricer_timeout"
        ? "Прайсер не успел посчитать. Попробуйте ещё раз через минуту или нажмите «Обсудить с Румбергом» — посчитает менеджер."
        : unavailable };
    }
    const sc = res.structuredContent || {};
    if (res.isError) {
      const code = sc.error || "";
      if (code === "rate_limited") return { fail: "Слишком много расчётов подряд. Попробуйте через минуту." };
      if (code === "unknown_ticker" || code === "market_data_missing") {
        return { fail: "По одному из активов (" + shown + ") нет рыночных данных — посчитать не могу. Проверьте тикеры." };
      }
      if (code === "invalid_term") return { fail: "С такими условиями посчитать не получилось. Проверьте срок и барьеры." };
      return { fail: unavailable };
    }
    if (sc.status === "needs_input") {
      const q = (sc.questions || [])[0] || {};
      if (q.field === "underlyings") return { fail: "По одному из активов (" + shown + ") нет рыночных данных. Проверьте тикеры." };
      if (/^(quanto|currency|underlying_currencies)$/.test(String(q.field || ""))) return { fail: AC_FX_TEXT };
      return { fail: unavailable };
    }
    const r = sc.result || {}, t = sc.terms || {};
    if (String(r.currency || t.currency || "RUB") !== "RUB") return { fail: AC_FX_TEXT };
    const pv = Number(r.pv_pct);
    if (!isFinite(pv) || pv <= 0) return { fail: unavailable };
    return { pv, nFix: Number((t.schedule || {}).fixings_count) || 0 };
  };
  const run = async (cs) => {
    const rr = await Promise.all(cs.map(pvAt));
    for (const r of rr) if (r.fail) return { fail: r.fail };
    return { pts: cs.map((c, i) => [c, rr[i].pv]), nFix: rr[0].nFix };
  };
  // Прямая по точкам (МНК): pv = A + K·купон
  const fit = (P) => {
    const n = P.length, mx = P.reduce((s, p) => s + p[0], 0) / n, my = P.reduce((s, p) => s + p[1], 0) / n;
    let sxy = 0, sxx = 0;
    for (const [x, y] of P) { sxy += (x - mx) * (y - my); sxx += (x - mx) * (x - mx); }
    const k = sxx > 0 ? sxy / sxx : 0;
    return { a: my - k * mx, k };
  };

  // Маржа: 2% в год × срок. При AC_MARGIN_BASE = "life" срок — ожидаемый срок жизни выпуска
  // (дисконтированный): купон без условия (купонный барьер 0) платится, пока выпуск жив, поэтому
  // 1% годовых такого купона стоит ровно срок жизни в годах. Один расчёт сверх четырёх.
  const lifeP = AC_MARGIN_BASE === "life" ? pvAt(40, { coupon_barrier: 0, memory: false }) : null;
  const marginOf = async (pv0) => {
    if (!lifeP) return { margin: AC_MARGIN_PA * T, life: T };
    const u = await lifeP;
    if (u.fail) return { fail: u.fail };
    const life = Math.min(T, Math.max(0.05, (u.pv - pv0) / 40));
    return { margin: AC_MARGIN_PA * life, life };
  };
  let cpn, price, raw, pts, nFix, margin, life;
  if (mode === "coupon") {
    // «Вот цена — посчитай купон»: цена прайсера + маржа = цена клиента
    let target;
    const low = "При таких условиях купон выходит слишком маленьким — такой автоколл в чате не показываю. " +
      "Попробуйте барьер повыше, другие бумаги или период без досрочного погашения — либо нажмите " +
      "«Обсудить с Румбергом», посчитает менеджер.";
    const high = "При таких условиях купон выходит очень высоким — значит, и риск по этим бумагам высокий. В чате такой расчёт " +
      "не показываю: нажмите «Обсудить с Румбергом» — посчитает менеджер.";
    const r1 = await run(AC_PROBE);
    if (r1.fail) return fail(r1.fail);
    let f = fit(r1.pts);
    if (!(f.k > 0.02)) return fail(unavailable);   // купон почти ничего не стоит — расчёт подозрительный
    let mg = await marginOf(f.a);
    if (mg.fail) return fail(mg.fail);
    target = priceIn - mg.margin;
    const c1 = (target - f.a) / f.k;
    if (c1 < AC_MIN_CPN - AC_NEAR) return fail(low);
    if (c1 > AC_MAX_CPN + 2 * AC_NEAR) return fail(high);
    const r2 = await run([Math.max(0.1, c1 - AC_NEAR), c1 + AC_NEAR]);
    if (r2.fail) return fail(r2.fail);
    pts = r1.pts.concat(r2.pts); nFix = r1.nFix;
    f = fit(pts);
    if (!(f.k > 0.02)) return fail(unavailable);
    mg = await marginOf(f.a);
    if (mg.fail) return fail(mg.fail);
    margin = mg.margin; life = mg.life;
    target = priceIn - margin;
    raw = (target - f.a) / f.k;
    cpn = Math.floor(raw / AC_STEP + 1e-9) * AC_STEP;
    price = priceIn;
    if (cpn < AC_MIN_CPN) return fail(low);
    if (cpn > AC_MAX_CPN) return fail(high);
  } else {
    // «Вот купон — посчитай цену»: цена клиенту = цена прайсера + маржа. Цену при купоне клиента
    // берём с прямой по четырём соседним купонам — одна точка несла бы весь шум Монте-Карло.
    const r1 = await run([Math.max(0.05, cpnIn - 3), Math.max(0.1, cpnIn - 1)]);
    if (r1.fail) return fail(r1.fail);
    const r2 = await run([cpnIn + 1, cpnIn + 3]);
    if (r2.fail) return fail(r2.fail);
    pts = r1.pts.concat(r2.pts); nFix = r1.nFix;
    const f = fit(pts);
    const mg = await marginOf(f.a);
    if (mg.fail) return fail(mg.fail);
    margin = mg.margin; life = mg.life;
    raw = f.a + f.k * cpnIn + margin;
    price = Math.ceil(raw / AC_PRICE_STEP - 1e-9) * AC_PRICE_STEP;
    cpn = cpnIn;
    if (price < AC_PRICE_MIN || price > AC_PRICE_MAX) {
      return fail("С таким купоном цена выходит " + (price < AC_PRICE_MIN ? "ниже " + AC_PRICE_MIN : "выше " + AC_PRICE_MAX) +
        "% номинала — в чате такой расчёт не показываю. Попробуйте другой купон или нажмите «Обсудить с Румбергом», посчитает менеджер.");
    }
  }

  nFix = nFix || nObs;
  const pct = (x) => priceNum(x, 1) + "%";
  const assets = tickers.map((t, i) => (names[i] ? names[i] + " (" + t + ")" : t));
  const short = tickers.map((t, i) => names[i] || t);
  // Имя — как у продуктов доски («Автоколл · Сбербанк / Газпром / Лукойл · 3 года»), условия не по
  // умолчанию — тегами, как у защиты капитала; названная клиентом цена или купон — тоже тегом
  const tags = [];
  if (mode === "coupon" && priceIn !== 100) tags.push("цена " + priceNum(priceIn) + "%");
  if (mode === "price") tags.push("купон " + priceNum(cpnIn) + "%");
  if (B !== AC_BARRIER_DEF) tags.push("барьер " + pct(B));
  if (CB !== B) tags.push("купонный барьер " + pct(CB));
  if (AC !== AC_CALL_DEF) tags.push("отзыв от " + pct(AC));
  if (fq.tag) tags.push(fq.tag);
  if (nonCall) tags.push("без отзыва " + nonCall + " " + acPlural(nonCall, "период", "периода", "периодов"));
  if (!memory) tags.push("без памяти");
  const title = ["Автоколл", short.join(" / ")].concat(tags, [tenor.label]).join(" · ");
  const head = ["Автоколл", one ? assets[0] : short.join(" / ")].concat(tags, [tenor.label]).join(" · ");
  const worst = one ? "актив" : "худшая бумага корзины";
  const ex = Math.max(10, B - 20);
  const lines = [
    "**" + head + "**",
    mode === "coupon"
      ? "Купон: **" + priceNum(cpn) + "% годовых** — индикативно"
      : "Цена: **" + priceNum(price) + "% номинала** — индикативно",
    mode === "coupon"
      ? "• Цена: " + priceNum(price) + "% номинала"
      : "• Купон: " + priceNum(cpn) + "% годовых",
    one ? null : "• Корзина: " + assets.join(", ") + " — условия считаются по худшей бумаге",
    "• Купон " + priceNum(cpn / fq.per) + "% номинала " + fq.word + ", если " + worst + " не ниже " + pct(CB) + " начального уровня" +
      (memory ? "; пропущенные купоны выплачиваются позже, когда условие снова выполнится" : "; пропущенный купон не возвращается"),
    "• Досрочное погашение: на дату наблюдения " + (one ? "актив" : "все бумаги корзины") + " не ниже " + pct(AC) +
      " — номинал и купон, выпуск гасится" +
      (nonCall ? "; первые " + nonCall + " " + acPlural(nonCall, "наблюдение", "наблюдения", "наблюдений") + " без досрочного погашения" : ""),
    "• На погашении: " + worst + " не ниже " + pct(B) + " — 100% номинала; ниже — выплата по " + (one ? "его" : "её") +
      " перформансу: например, при " + ex + "% от начального уровня — " + ex + "% номинала",
    "• Наблюдений за срок: " + nFix + " (" + fq.word + ")",
    "• Риск — падение " + (one ? "актива" : "худшей бумаги") + " ниже " + pct(B) + " к погашению и кредитное качество эмитента",
  ].filter(Boolean);
  const lifeLog = AC_MARGIN_BASE === "life" ? " (2% × срок жизни " + priceNum(life, 2) + " г.)" : "";
  const out = {
    ok: true, text: lines.join("\n"), ticker: tickers.join("/"), type: "autocall", tenor: tenor.expiry, strike: B,
    log: tickers.join("/") + " автоколл · " + tenor.expiry + " · " + fqKey + " · купонный барьер " + CB + " · барьер " + B +
      " · отзыв " + AC + (nonCall ? " · без отзыва " + nonCall : "") + (memory ? "" : " · без памяти") +
      ": прайсер " + pts.map((p) => priceNum(p[0], 2) + "% → " + priceNum(p[1])).join("; ") +
      (mode === "coupon"
        ? "; цена " + priceNum(priceIn) + " = прайсер " + priceNum(priceIn - margin) + " + маржа " + priceNum(margin) + lifeLog +
          ", купон " + priceNum(raw, 2) + "% → " + priceNum(cpn) + "%"
        : "; купон " + priceNum(cpnIn) + "%: прайсер " + priceNum(raw - margin, 2) + " + маржа " + priceNum(margin) + lifeLog +
          " = " + priceNum(raw, 2) + " → цена " + priceNum(price) + "%"),
  };
  out.pq = await pqSave(env, {
    v: 1, type: "autocall", basket: tickers, underlying: one ? assets[0] : short.join(" / "), name: title,
    couponPa: cpn, price, couponBarrier: CB, callBarrier: AC, protectionPct: B, nonCall, obsPerYear: fq.per, memory,
    years: Math.round(T * 100) / 100, tenor: tenor.label, quote: cpn, currency: "RUB", ticker: tickers.join("/"),
    isBond: false, at: Date.now(),
  });
  PRICE_CACHE.set(key, { at: Date.now(), out });
  if (PRICE_CACHE.size > 300) PRICE_CACHE.delete(PRICE_CACHE.keys().next().value);
  return out;
}

// Реверс-конвертибл: депозит + проданный пут (см. блок констант RC_*). Два расчёта price_vanilla на один пут —
// warrant и note с защитой 100% — дают премию пута и дисконт номинала; режимы и маржа — как у автоколла.
// Всегда возвращает текст для клиента; log — строка для внутреннего лога.
async function priceRevconv(a, env, who, cat) {
  const fail = (text) => ({ ok: false, text: PRICE_LEAK_RE.test(text) ? PRICE_LEAK_TEXT : text });
  const numOr = (v, d) => (v == null || v === "" ? d : Number(v));
  const tenor = priceTenor(a.tenor);
  if (!tenor) return fail("Уточните срок реверс-конвертибла — например, 6 месяцев, 1 год или 2 года.");
  if (tenor.days < RC_DAYS_MIN || tenor.days > RC_DAYS_MAX) {
    return fail("Реверс-конвертибл считаю на срок от 3 месяцев до 5 лет. Уточните срок.");
  }
  // Один актив. Модель иногда кладёт корзину в underlying через запятую или массивом — это не наш продукт.
  let und = [].concat(a.underlying == null ? [] : a.underlying, Array.isArray(a.underlyings) ? a.underlyings : [])
    .flatMap((x) => String(x == null ? "" : x).split(/[,;\/]+/)).map((x) => x.trim()).filter(Boolean);
  und = und.filter((x, i) => und.indexOf(x) === i);
  if (!und.length) return fail("Уточните базовый актив — тикер или название компании.");
  if (und.length > 1) return fail(RC_BASKET_TEXT);
  if (priceOfzNum(und[0])) return fail(RC_BOND_TEXT);
  const K = numOr(a.strike_pct, 100);
  if (!isFinite(K) || K < RC_STRIKE_MIN || K > RC_STRIKE_MAX) {
    return fail("Страйк реверс-конвертибла считаю в пределах " + RC_STRIKE_MIN + "–" + RC_STRIKE_MAX + "% от текущей цены актива. Уточните страйк.");
  }
  const hasCpn = a.coupon_pa != null && a.coupon_pa !== "";
  const hasPrice = a.price_pct != null && a.price_pct !== "";
  if (hasCpn && hasPrice) return fail("Что посчитать: купон при названной цене или цену при названном купоне? Назовите что-то одно.");
  const mode = hasCpn ? "price" : "coupon";
  const cpnIn = hasCpn ? Number(a.coupon_pa) : null;
  const priceIn = hasPrice ? Number(a.price_pct) : 100;
  if (hasCpn && (!isFinite(cpnIn) || cpnIn <= 0 || cpnIn > RC_MAX_CPN)) {
    return fail("Купон считаю в пределах до " + RC_MAX_CPN + "% годовых. Уточните купон.");
  }
  if (!isFinite(priceIn) || priceIn < RC_PRICE_MIN || priceIn > RC_PRICE_MAX) {
    return fail("Цену считаю в пределах " + RC_PRICE_MIN + "–" + RC_PRICE_MAX + "% номинала. Уточните цену.");
  }

  const rv = await priceResolve(und[0], env);
  if (rv.fail) return fail(rv.fail);
  if (rv.isBond) return fail(RC_BOND_TEXT);
  if (rv.ccy && rv.ccy !== "RUB") return fail(RC_FX_TEXT);
  const ticker = rv.ticker, name = priceAssetName(ticker, rv.name, cat);
  const key = ["rc", mskDate().key, ticker, tenor.expiry, K, mode, mode === "price" ? cpnIn : priceIn].join("|");
  const hit = PRICE_CACHE.get(key);
  if (hit && Date.now() - hit.at < PRICE_CACHE_MS) return hit.out;

  const args = {
    underlying: ticker, option_type: "put", expiry: tenor.expiry, strike: K,
    vol_shift: -RC_VOL_SLIP, outputs: ["PV"], context: { user_id: who },
  };
  const rubA = priceRubArgs([ticker]);
  if (rubA) Object.assign(args, rubA);
  const unavailable = "Расчёт сейчас недоступен. Попробуйте позже или нажмите «Обсудить с Румбергом» — посчитает менеджер.";
  const shown = priceShowTicker(ticker);
  const one = async (wrapper) => {
    let res;
    try {
      res = await mcpCall(env, "price_vanilla", Object.assign({}, args, wrapper === "note" ? { wrapper, protection: 100 } : { wrapper }),
        rv.listed ? PRICE_TIMEOUT_MS : PRICE_UNLISTED_TIMEOUT_MS);
    } catch (e) {
      const m = String((e && e.message) || e);
      if (m === "pricer_timeout" && !rv.listed) return { fail: "По тикеру " + shown + " не нашёл рыночных данных. Проверьте тикер — например, SBER, GAZP или LKOH." };
      return { fail: m === "pricer_timeout"
        ? "Прайсер не успел посчитать. Попробуйте ещё раз через минуту или нажмите «Обсудить с Румбергом» — посчитает менеджер."
        : unavailable };
    }
    const sc = res.structuredContent || {};
    if (res.isError) {
      const code = sc.error || "";
      if (code === "rate_limited") return { fail: "Слишком много расчётов подряд. Попробуйте через минуту." };
      if (code === "unknown_ticker" || code === "market_data_missing") {
        return { fail: "По активу " + shown + " нет рыночных данных — посчитать не могу. Проверьте тикер." };
      }
      if (code === "invalid_term") return { fail: "С такими условиями посчитать не получилось. Проверьте срок и страйк." };
      return { fail: unavailable };
    }
    if (sc.status === "needs_input") {
      const q = (sc.questions || [])[0] || {};
      if (q.field === "underlyings" || q.field === "underlying") return { fail: "По активу " + shown + " нет рыночных данных. Проверьте тикер." };
      if (/^(quanto|currency|underlying_currencies)$/.test(String(q.field || ""))) return { fail: RC_FX_TEXT };
      return { fail: unavailable };
    }
    const r = sc.result || {}, t = sc.terms || {}, md = sc.market_data_used || {};
    if (String(r.currency || t.currency || "RUB") !== "RUB") return { fail: RC_FX_TEXT };
    const pv = Number(r.pv_pct);
    if (!isFinite(pv) || pv < 0) return { fail: unavailable };
    return { pv, spot: Number((md.spots || {})[ticker]) };
  };
  const [w, n] = await Promise.all([one("warrant"), one("note")]);
  if (w.fail) return fail(w.fail);
  if (n.fail) return fail(n.fail);
  const put = w.pv;                // премия пута, % номинала
  const dep = n.pv - w.pv;         // номинал на погашении, дисконтированный по кривой прайсера: 100 × DF
  const DF = dep / 100;
  if (!(DF > 0.3 && DF <= 1.0001)) return fail(unavailable);
  const T = tenor.days / 365;
  const margin = RC_MARGIN_PA * T;
  const loss = 100 / K * put;      // проданный пут в масштабе тела: ниже страйка тело — 100·S/K
  const fairAt = (cT) => dep - loss + cT * DF;   // справедливая цена при купоне за срок cT (% номинала)

  let cpn, price, raw;
  if (mode === "coupon") {
    // «Вот цена — посчитай купон»: справедливая цена + маржа = цена клиента
    raw = (priceIn - margin - dep + loss) / DF / T;
    cpn = Math.floor(raw / RC_STEP + 1e-9) * RC_STEP;
    price = priceIn;
    if (cpn < RC_MIN_CPN) {
      return fail("При таких условиях купон выходит слишком маленьким — такой реверс-конвертибл в чате не показываю. " +
        "Попробуйте страйк выше или срок длиннее — либо нажмите «Обсудить с Румбергом», посчитает менеджер.");
    }
    if (cpn > RC_MAX_CPN) {
      return fail("При таких условиях купон выходит очень высоким — значит, и риск по этому активу высокий. В чате такой расчёт " +
        "не показываю: нажмите «Обсудить с Румбергом» — посчитает менеджер.");
    }
  } else {
    // «Вот купон — посчитай цену»: цена клиенту = справедливая цена + маржа, вверх до 0,25
    raw = fairAt(cpnIn * T) + margin;
    price = Math.ceil(raw / RC_PRICE_STEP - 1e-9) * RC_PRICE_STEP;
    cpn = cpnIn;
    if (price < RC_PRICE_MIN || price > RC_PRICE_MAX) {
      return fail("С таким купоном цена выходит " + (price < RC_PRICE_MIN ? "ниже " + RC_PRICE_MIN : "выше " + RC_PRICE_MAX) +
        "% номинала — в чате такой расчёт не показываю. Попробуйте другой купон или нажмите «Обсудить с Румбергом», посчитает менеджер.");
    }
  }
  const cTot = cpn * T;            // купон за срок, % номинала — платится на погашении
  if (!(price < 100 + cTot)) return fail(unavailable);   // цена выше наибольшей выплаты — расчёт подозрительный
  const fairP = fairAt(cTot);
  // Уровень актива, где выплата (тело + купон) равна цене входа; ≤ 0 — купон покрывает любое падение
  const be = price - cTot <= 0 ? 0 : K * (price - cTot) / 100;

  const pct = (x) => priceNum(x, 1) + "%";
  const asset = name ? name + " (" + ticker + ")" : ticker;
  const tags = [];
  if (K !== 100) tags.push("страйк " + pct(K));
  if (mode === "coupon" && priceIn !== 100) tags.push("цена " + priceNum(priceIn) + "%");
  if (mode === "price") tags.push("купон " + priceNum(cpnIn) + "%");
  const head = ["Реверс-конвертибл", asset].concat(tags, [tenor.label]).join(" · ");
  // Срок для листа — месяцами или годами («15 месяцев»): «1 год 3 месяца» лист прочитал бы как 3 месяца
  const mo = Math.round(tenor.days / (365 / 12));
  const tenorPq = mo % 12 ? mo + " " + acPlural(mo, "месяц", "месяца", "месяцев") : mo / 12 + " " + acPlural(mo / 12, "год", "года", "лет");
  const title = ["Реверс-конвертибл", name || shown].concat(tags, [tenorPq]).join(" · ");
  const kAbs = isFinite(w.spot) && w.spot > 0 ? w.spot * K / 100 : NaN;
  const ex = Math.max(10, Math.round((Math.min(K, be > 0 ? be : K) - 20) / 5) * 5);
  const lines = [
    "**" + head + "**",
    mode === "coupon"
      ? "Купон: **" + priceNum(cpn) + "% годовых** — индикативно"
      : "Цена: **" + priceNum(price) + "% номинала** — индикативно",
    mode === "coupon" ? "• Цена: " + priceNum(price) + "% номинала" : "• Купон: " + priceNum(cpn) + "% годовых",
    Math.abs(cTot - cpn) < 0.005
      ? "• Купон выплачивается один раз — на погашении, при любом уровне актива"
      : "• Купон за срок: " + priceNum(cTot) + "% номинала — выплачивается на погашении при любом уровне актива",
    "• Страйк: " + pct(K) + " от текущей цены" + (isFinite(kAbs) ? " — " + priceNum(kAbs) + " " + priceUnit(ticker, kAbs, "₽") : ""),
    "• На погашении: актив не ниже страйка — 100% номинала; ниже — номинал по перформансу от страйка: например, при " +
      ex + "% от текущей цены — " + pct(100 * ex / K) + " номинала плюс купон",
    be > 0
      ? "• Купон покрывает падение актива до " + pct(be) + " от текущей цены — ниже начинается убыток"
      : "• Купон покрывает любое падение актива",
    "• В росте актива выше страйка выпуск не участвует — доход ограничен купоном",
    "• Риск — падение актива ниже страйка к погашению и кредитное качество эмитента",
  ];
  const rate = (Math.pow(1 / DF, 1 / T) - 1) * 100;   // ставка прайсера по номиналу — только для лога
  const out = {
    ok: true, text: lines.join("\n"), ticker, type: "revconv", tenor: tenor.expiry, strike: K,
    quote: price, fair: Math.round(fairP * 100) / 100,
    log: ticker + " реверс-конвертибл · K " + K + " · " + tenor.expiry + ": прайсер (вола −" + RC_VOL_SLIP + ") пут " + priceNum(put, 3) +
      "%, депозит " + priceNum(dep, 3) + " (≈" + priceNum(rate, 1) + "% годовых); " +
      (mode === "coupon"
        ? "цена " + priceNum(priceIn) + " = справедливая " + priceNum(priceIn - margin) + " + маржа " + priceNum(margin) +
          ", купон " + priceNum(raw, 2) + "% → " + priceNum(cpn) + "%"
        : "купон " + priceNum(cpnIn) + "%: справедливая " + priceNum(fairP) + " + маржа " + priceNum(margin) + " = " +
          priceNum(raw, 2) + " → цена " + priceNum(price) + "%"),
  };
  out.pq = await pqSave(env, {
    v: 1, type: "revconv", name: title, underlying: asset, ticker, strike: K, couponPa: cpn, price, cpnAtEnd: true,
    years: Math.round(T * 100) / 100, tenor: tenorPq, quote: cpn, currency: "RUB", isBond: false, at: Date.now(),
  });
  PRICE_CACHE.set(key, { at: Date.now(), out });
  if (PRICE_CACHE.size > 300) PRICE_CACHE.delete(PRICE_CACHE.keys().next().value);
  return out;
}

// ── One-pager под расчёт чата ───────────────────────────────────────────────
// Каждый удачный расчёт кладётся в KV `pq:<id>` (30 дней), а под ответом чата —
// ссылка onepager.html?pq=<id>. Лист берёт цифры ТОЛЬКО отсюда: параметры в адресе
// подделать можно (официальный лист Rumberg с выдуманной ценой), id случайного
// расчёта — нельзя. В записи только то, что клиент и так видел в ответе: актив,
// CALL/PUT, страйк, срок, котировка с наценкой. Справедливой цены прайсера нет.
const PQ_TTL = 30 * 24 * 3600;
const PQ_ID_RE = /^[a-z0-9]{16}$/;
function pqId() {
  const a = "abcdefghijkmnpqrstuvwxyz23456789", b = new Uint8Array(16);
  crypto.getRandomValues(b);
  let out = "";
  for (const x of b) out += a[x % a.length];   // 256 % 32 = 0 — без перекоса
  return out;
}
async function pqSave(env, rec) {
  if (!env.POST_KV) return "";
  if (env.__code) rec.code = env.__code;
  env.__pqRec = rec;   // chatWithPricing кладёт запись листа рядом с ответом в кэше — для повторов
  const id = pqId();
  try { await env.POST_KV.put("pq:" + id, JSON.stringify(rec), { expirationTtl: PQ_TTL }); return id; }
  catch (e) { return ""; }
}
// ── Код расчёта ─────────────────────────────────────────────────────────────
// Под каждым ответом с ценой чат печатает «Код расчёта: XXXX-XXXX». По коду в KV лежит запись
// calc:<код> на год — всё, что нужно, чтобы восстановить, что именно считалось: вопрос, страница,
// разбор модели, каждый вызов прайсера (аргументы, набор данных, цена спот и вола, request_id и
// ссылка в терминал), справедливая цена и цена клиенту. Запись наружу не отдаётся НИКОГДА (там
// справедливая цена) — только командой боту /calc для доверенных. Код же печатается на one-pager.
const CALC_TTL = 365 * 24 * 3600;
const CALC_ABC = "ABCDEFGHIJKMNPQRSTUVWXYZ23456789";   // без L, O, 0, 1 — не спутать на слух
function calcCode() {
  const b = new Uint8Array(8);
  crypto.getRandomValues(b);
  let out = "";
  for (const x of b) out += CALC_ABC[x % 32];   // 256 % 32 = 0 — без перекоса
  return out;
}
function calcShow(c) { return c ? c.slice(0, 4) + "-" + c.slice(4) : ""; }
function calcNorm(s) {
  const c = String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return c.length === 8 && [...c].every((ch) => CALC_ABC.indexOf(ch) >= 0) ? c : "";
}
function calcTraceItem(name, args, result) {
  const sc = (result && result.structuredContent) || {};
  const r = sc.result || {}, t = sc.terms || {}, md = sc.market_data_used || {};
  const a = Object.assign({}, args); delete a.context;
  return {
    tool: name, at: Date.now(), args: a, error: result && result.isError ? (sc.error || "error") : "",
    pv: r.pv_pct == null ? null : r.pv_pct, currency: r.currency || t.currency || "",
    dataset: md.dataset || t.dataset || "", model: t.model || "", pricing_date: md.pricing_date || t.pricing_date || "",
    maturity: (t.schedule && t.schedule.maturity_date) || "", strike_abs: t.strike_abs == null ? null : t.strike_abs,
    spots: md.spots || null, ref_spots: md.ref_spots || null, vols: md.atm_vols || null,
    divs: md.div_yields || null, rate: md.rate || null,
    request_id: sc.request_id || "", terminal: sc.terminal_url || "",
  };
}
async function calcSave(env, rec) {
  if (!env.POST_KV || !rec.code) return false;
  try { await env.POST_KV.put("calc:" + rec.code, JSON.stringify(rec), { expirationTtl: CALC_TTL }); }
  catch (e) { return false; }
  // Оглавление для /calcs: ключ упорядочен от новых к старым, всё для строки списка — в metadata
  // (список читается одним list без get на каждую запись). Хранится 90 дней, сама запись — год.
  try {
    const lines = String(rec.answer || "").split("\n");
    const fig = ((lines[1] || "").match(/\*\*([^*]{1,40})\*\*/) || [])[1] || "";
    await env.POST_KV.put("calcx:" + String(9999999999999 - Number(rec.at)).padStart(13, "0") + ":" + rec.code, "", {
      expirationTtl: CALCX_TTL,
      metadata: { at: rec.at, h: (lines[0] || "").replace(/\*\*/g, "").slice(0, 110), v: fig, pr: rec.partner || "",
        p: calcPath(rec.page), c: rec.cached_from || "" },
    });
  } catch (e) { /* оглавление необязательно */ }
  return true;
}
const CALCX_TTL = 90 * 24 * 3600;
function calcPath(u) {
  try { const x = new URL(String(u || "")); return (x.pathname + x.search).replace(/^\/$/, "/index.html").slice(0, 40); }
  catch (e) { return ""; }
}
// /calcs [число | текст] — последние расчёты клиентов в чате (по умолчанию 15, до 40); текст — фильтр
// по заголовку, странице, столу партнёра и коду среди последних 300.
async function calcList(env, arg) {
  if (!env.POST_KV) return "Хранилище (POST_KV) не подключено.";
  const s = String(arg || "").trim().slice(0, 40);
  const isN = /^\d{1,3}$/.test(s);
  const n = isN ? Math.min(40, Math.max(1, Number(s))) : 15;
  const filt = s && !isN ? s.toLowerCase() : "";
  let keys = [];
  try { keys = ((await env.POST_KV.list({ prefix: "calcx:", limit: filt ? 300 : n })).keys) || []; }
  catch (e) { return "Не удалось прочитать список расчётов."; }
  if (filt) {
    keys = keys.filter((k) => (k.name + " " + JSON.stringify(k.metadata || {})).toLowerCase()
      .indexOf(filt.replace(/-/g, "")) >= 0 || (k.name + " " + JSON.stringify(k.metadata || {})).toLowerCase().indexOf(filt) >= 0).slice(0, n);
  }
  if (!keys.length) {
    return filt ? "Среди последних 300 расчётов «" + esc(s) + "» нет."
      : "Расчётов из чата пока нет (список ведётся с 18.11.2026).";
  }
  const L = ["🧮 <b>Расчёты из чата</b>" + (filt ? " · «" + esc(s) + "»" : "") + ", последние " + keys.length + ":"];
  for (const k of keys) {
    const m = k.metadata || {}, code = k.name.split(":").pop();
    const dt = new Date(Number(m.at) || 0).toLocaleString("ru-RU", { timeZone: "Europe/Moscow",
      day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    const line = "<code>" + calcShow(code) + "</code> " + esc(dt) + " · " + esc(m.h || "?") + (m.v ? " — " + esc(m.v) : "") +
      (m.pr ? " · стол " + esc(m.pr) : "") + (m.p ? " · " + esc(m.p) : "") + (m.c ? " · повтор " + calcShow(m.c) : "");
    if (L.join("\n").length + line.length > 3800) { L.push("…список обрезан — уточните: /calcs 10 или /calcs SBER"); break; }
    L.push(line);
  }
  L.push("Подробно по одному: /calc КОД");
  return L.join("\n");
}
// /calc <код | ссылка на one-pager | id из ?pq=> → карточка расчёта для доверенных
async function calcCard(env, input) {
  let code = calcNorm(input);
  if (!code && env.POST_KV) {
    const m = String(input || "").match(/pq=([a-z0-9]{16})/) || String(input || "").trim().match(/^([a-z0-9]{16})$/);
    if (m) {
      try { const pq = await env.POST_KV.get("pq:" + m[1], "json"); code = (pq && calcNorm(pq.code)) || ""; } catch (e) {}
      if (!code) return "По этой ссылке кода расчёта нет: лист сделан до 17.11.2026 или уже удалён (хранится 30 дней).";
    }
  }
  if (!code) return "Пришлите код расчёта (8 знаков, например K7M2-QX9F) или ссылку на one-pager из чата.";
  let rec = null;
  try { rec = await env.POST_KV.get("calc:" + code, "json"); } catch (e) {}
  if (!rec) return "Расчёт " + calcShow(code) + " не найден (коды хранятся год).";
  const dt = new Date(Number(rec.at) || 0).toLocaleString("ru-RU", { timeZone: "Europe/Moscow" });
  const L = ["🧮 <b>Расчёт " + calcShow(code) + "</b> · " + esc(dt) + " МСК"];
  if (rec.partner) L.push("Рабочий стол партнёра: " + esc(rec.partner));
  if (rec.page) L.push("Страница: " + esc(rec.page));
  if (rec.question) L.push("Вопрос: «" + esc(String(rec.question).slice(0, 400)) + "»");
  if (rec.answer) L.push("Ответ клиенту:\n" + esc(String(rec.answer).replace(/\*\*/g, "").slice(0, 700)));
  L.push("Цена клиенту: " + (rec.quote == null ? "—" : priceNum(rec.quote) + "%") +
    (rec.fair == null ? "" : " · прайсер (со слиппаджем волы): " + priceNum(rec.fair) + "%"));
  if (rec.pq) L.push("One-pager: " + esc((env.SITE_BASE || "https://invest.rumberg.ru/").replace(/\/?$/, "/") + "onepager.html?pq=" + rec.pq));
  if (rec.model_args) L.push("Разбор модели: <code>" + esc(JSON.stringify(rec.model_args).slice(0, 400)) + "</code>");
  const tr = rec.trace || [];
  L.push(tr.length ? "Вызовы прайсера (" + tr.length + "):"
    : rec.cached_from ? "Повтор расчёта " + calcShow(rec.cached_from) + " из кэша (до 10 минут): прайсер не вызывался, вызовы — в /calc " + calcShow(rec.cached_from) + "."
    : "Вызовов прайсера нет — ответ взят из кэша расчёта (до 10 минут).");
  tr.slice(0, 6).forEach((x, i) => {
    const sp = x.spots ? Object.entries(x.spots).map(([k, v]) => k + " " + v).join(", ") : "";
    const vo = x.vols ? Object.entries(x.vols).map(([k, v]) => k + " " + (v && typeof v === "object" ? v.short + "/" + v.long : v)).join(", ") : "";
    L.push((i + 1) + ") " + esc(x.tool) + (x.error ? " — ошибка " + esc(x.error) : " — PV " + priceNum(x.pv) + "% " + esc(x.currency)) +
      "\n   набор " + esc(x.dataset || "?") + ", дата " + esc(x.pricing_date || "?") + (x.maturity ? ", погашение " + esc(x.maturity) : "") +
      (sp ? "\n   спот: " + esc(sp) : "") + (vo ? " · вола: " + esc(vo) : "") + (x.rate ? " · ставка: " + esc(String(x.rate)) : "") +
      "\n   <code>" + esc(JSON.stringify(x.args).slice(0, 350)) + "</code>" +
      (x.terminal ? "\n   <a href=\"" + esc(x.terminal) + "\">терминал</a>" : "") +
      (x.request_id ? " · request_id <code>" + esc(x.request_id.slice(0, 16)) + "…</code>" : ""));
  });
  if (tr.length > 6) L.push("…и ещё " + (tr.length - 6));
  return L.join("\n").slice(0, 4000);
}
// ── История расчётов для UI рыночных данных (сервер invest.rumberg.ru, /md/) ─────────────────────────
// POST /calcs {key, after?, limit?} — записи calc:<код> НОВЕЕ after (мс), от старых к новым, не больше
// limit (по умолчанию и максимум 100); more=true — за after осталось ещё, повторить с after = last.
// POST /calcs {key, all: true, cursor?, limit?} — все записи calc: страницами (для первой загрузки:
// оглавление calcx: живёт 90 дней и начато 18.11.2026, записи — год). Запись — ровно то, что пишет
// calcSave(): в ней цена без маржи, поэтому маршрут только по ключу. Ключ выдаёт бот командой
// /calcskey (только Руслан); в KV лежит хэш (ckey:main, соль «calcs»), как у сводного кабинета.
const CALCS_MAX = 100;
const CALCS_INDEX_PAGES = 5;   // до 5000 строк оглавления за вызов: при опросе раз в минуту хватит с запасом
async function calcsLogin(env, key) {
  const want = String(key || "").trim();
  if (!want) return false;
  if (!env.POST_KV) return "storage";
  if (!KEY_SHAPE.test(want)) return false;   // мусор не стоит обращения к хранилищу
  try {
    const rec = await env.POST_KV.get("ckey:main", "json");
    return !!(rec && rec.h && safeEq(rec.h, await keyHash("calcs", want)));
  } catch (e) { return "storage"; }
}
async function handleCalcs(request, env, cors) {
  let d;
  try { d = await request.json(); } catch (e) { return json({ ok: false, error: "bad_json" }, 400, cors); }
  const who = await calcsLogin(env, d && d.key);
  if (who === "storage") return json({ ok: false, error: "no_storage" }, 503, cors);
  if (!who) return json({ ok: false, error: "bad_key" }, 403, cors);
  const lim = Math.min(CALCS_MAX, Math.max(1, Math.floor(Number(d.limit) || CALCS_MAX)));
  const read = async (codes) => {
    const out = [];
    for (const c of codes) {
      try { const r = await env.POST_KV.get("calc:" + c, "json"); if (r && r.code) out.push(r); } catch (e) { /* пропуск */ }
    }
    return out;
  };
  try {
    if (d.all) {
      const r = await env.POST_KV.list({ prefix: "calc:", limit: lim, cursor: d.cursor ? String(d.cursor) : undefined });
      const items = await read((r.keys || []).map((k) => k.name.slice(5)));
      return json({ ok: true, items, cursor: r.list_complete ? null : r.cursor }, 200, cors);
    }
    const after = Math.max(0, Number(d.after) || 0);
    // Оглавление упорядочено от новых к старым: идём, пока не дойдём до after.
    const seen = [];
    let cursor, pages = 0, stop = false;
    do {
      const r = await env.POST_KV.list({ prefix: "calcx:", limit: 1000, cursor });
      for (const k of r.keys || []) {
        const at = Number((k.metadata && k.metadata.at) || 0);
        if (!at) continue;
        if (at <= after) { stop = true; break; }
        seen.push({ at, code: k.name.split(":").pop() });
      }
      cursor = r.list_complete ? undefined : r.cursor;
    } while (!stop && cursor && ++pages < CALCS_INDEX_PAGES);
    // Не дошли до after за CALCS_INDEX_PAGES страниц: отдать «серединку» нельзя — следующий вызов с after =
    // её концом пропустил бы всё, что между. Пусть забирающий перейдёт на all.
    if (!stop && cursor) return json({ ok: false, error: "too_far" }, 409, cors);
    seen.sort((a, b) => a.at - b.at);
    const take = seen.slice(0, lim);
    const items = (await read(take.map((x) => x.code))).sort((a, b) => (a.at || 0) - (b.at || 0));
    const last = items.length ? items[items.length - 1].at : (take.length ? take[take.length - 1].at : after);
    return json({ ok: true, items, more: seen.length > take.length, last }, 200, cors);
  } catch (e) {
    return json({ ok: false, error: "no_storage" }, 503, cors);
  }
}
async function handlePricedQuote(request, env, cors) {
  const origin = request.headers.get("Origin");
  if (env.ALLOW_ORIGIN && env.ALLOW_ORIGIN !== "*" && origin && origin !== env.ALLOW_ORIGIN) {
    return json({ ok: false, error: "forbidden_origin" }, 403, cors);
  }
  let data = {};
  try { data = await request.json(); } catch {}
  const id = String(data.id || "");
  if (!PQ_ID_RE.test(id)) return json({ ok: false, error: "bad_id" }, 422, cors);
  if (!env.POST_KV) return json({ ok: false, error: "no_store" }, 503, cors);
  let rec = null;
  try { rec = await env.POST_KV.get("pq:" + id, "json"); } catch (e) {}
  if (!rec) return json({ ok: false, error: "not_found" }, 404, cors);
  return json({ ok: true, item: rec }, 200, cors);
}

function priceFooter(partnerMode) {
  return "Котировка рассчитана по текущим рыночным данным прайсера Rumberg и действует на момент расчёта. " +
    (partnerMode
      ? "Чтобы зафиксировать цену для клиента, напишите своему менеджеру Rumberg."
      : "Чтобы зафиксировать цену и обсудить сделку, нажмите «Обсудить с Румбергом» — заявка уйдёт менеджеру.") +
    " Не является индивидуальной инвестиционной рекомендацией.";
}

// Ход чата с инструментом: модель либо отвечает текстом (как раньше), либо
// просит расчёт — тогда ответ клиенту целиком собирает код, второго хода модели нет.
// Проверки, которые модель не держит сама (поймано 05.10.2026 на «запрайсь колл на новатек со
// страйком 1500 рублей»: модель досчитала срок «1 год», а в другой раз «2 года», и выкинула страйк).
// 1) Срок: считаем, только если клиент назвал его в своих сообщениях после последнего расчёта
//    или это уточнение прошлого расчёта («а страйк 110?» — срок берётся из него).
// 2) Страйк деньгами в тексте клиента — его берём сами, а не из разбора модели.
// 3) Клиент назвал страйк, а модель его не передала — переспрашиваем, а не считаем от 100%.
const PRICE_TENOR_RE = /\d+(?:[.,]\d+)?\s*-?\s*(?:год|года|лет|г\.|мес|месяц|месяца|месяцев|нед|недел|дн|день|дня|дней|years?|yrs?|months?|mos?|weeks?|wks?|days?)(?![\p{L}])|(?:^|[^\p{L}])(?:a|one|two|three|four|five|six|half\s+a|1\.5)[\s-]+(?:years?|months?)(?![\p{L}])|\d+\s*[ymwd](?![\p{L}])|(?:^|[^\p{L}])(?:полгода|полугод|полтора|год|годик|квартал|месяц)(?![\p{L}])|\d{4}-\d{2}-\d{2}|\d{1,2}\.\d{1,2}\.\d{2,4}|(?:январ|феврал|март|апрел|ма[йя]|июн|июл|август|сентябр|октябр|ноябр|декабр)/iu;
const PRICE_HEAD_RE = /^\*\*(?:(?:CALL|PUT) [\d,]+|Колл-спред [\d,]+–[\d,]+|Защита капитала|Автоколл|Реверс-конвертибл|Дисконтная облигация) · /m;
const PRICE_STRIKE_ABS_RE = /страйк\p{L}*[^\d\n]{0,12}(\d[\d\s]*(?:[.,]\d+)?)\s*(?:руб|р\.|₽|\$|долл|usd|rub|юан|¥|евро|€)/iu;
const PRICE_STRIKE_ANY_RE = /страйк\p{L}*[^\d\n]{0,12}\d/iu;
// «в деньгах» (ITM) и «вне денег» (OTM) — это НЕ страйк 100: модель путала их с «на деньгах».
const PRICE_MONEYNESS_RE = /(?:^|[^\p{L}])(?:в\s+деньгах|вне\s+денег|in[\s-]the[\s-]money|out[\s-]of[\s-]the[\s-]money|itm|otm)(?![\p{L}])/iu;
// Колл-спред: потолок не передан моделью, а клиент его назвал или просил «колл-спред» — берём из текста сами.
// «Без потолка», «обычный колл» — потолок снимаем, даже если модель перенесла его из прошлого расчёта.
const CS_WORD_RE = /спред|spread|(?:^|[^\p{L}])cs(?![\p{L}\d])/iu;
const CS_NO_CAP_RE = /без\s+потолк\p{L}*|без\s+спред\p{L}*|обычн\p{L}*\s+(?:колл\p{L}*|call)|без\s+ограничени\p{L}*\s+(?:рост|выплат)\p{L}*/iu;
const CS_RANGE_RE = /(?<![\d.,])(\d{2,3}(?:[.,]\d+)?)\s*%?\s*(?:[-–—\/]|до(?![\p{L}]))\s*(\d{2,3}(?:[.,]\d+)?)(?![\d.,]*\d)/u;
const CS_CAP_NUM_RE = /потол\p{L}*[^\d\n+]{0,20}(\+\s*)?(\d{2,3}(?:[.,]\d+)?)(?!\d)|(?:^|[^\p{L}])до\s*\+\s*(\d{1,3}(?:[.,]\d+)?)\s*%/iu;
const CS_HEAD_RE = /^\*\*Колл-спред ([\d,]+)–([\d,]+) · (.+?) · ([^·*\n]+)\*\*$/m;
// Тот же ли актив, что в заголовке прошлого колл-спреда («Сбербанк (SBER)»): тикер или начало названия.
function csSameAsset(u, asset) {
  const x = String(u || "").trim().toLowerCase();
  if (!x) return true;
  const s = String(asset || "").toLowerCase();
  const tk = (s.match(/\(([^()]+)\)\s*$/) || [])[1] || "";
  return x === tk || s.startsWith(x) || (x.length >= 4 && s.startsWith(x.slice(0, 4)));
}
function priceGuardCS(a, last, isPut, prevHead) {
  const has = (v) => v != null && v !== "";
  const num = (s) => Number(String(s).replace(",", "."));
  if (CS_NO_CAP_RE.test(last)) {
    const out = { ...a };
    delete out.strike2_pct; delete out.cap_pct;
    return { a: out };
  }
  if (isPut) return CS_WORD_RE.test(last) || has(a.strike2_pct) || has(a.cap_pct) ? { ask: CS_PUT_TEXT } : { a };
  if (has(a.strike2_pct) || has(a.cap_pct)) return { a };   // уровни от модели проверит priceWarrant
  const said = CS_WORD_RE.test(last);
  if (said) {
    const r = last.match(CS_RANGE_RE);
    if (r && num(r[2]) > num(r[1])) return { a: { ...a, strike_pct: num(r[1]), strike2_pct: num(r[2]) } };
  }
  const c = last.match(CS_CAP_NUM_RE);
  if (c) {
    const v = num(c[2] || c[3]);
    return { a: { ...a, strike2_pct: c[1] || c[3] || v < 100 ? 100 + v : v } };
  }
  if (said) return { a: { ...a, strike2_pct: (has(a.strike_pct) ? Number(a.strike_pct) : 100) + CS_K2_GAP } };
  if (/потол\p{L}*/iu.test(last)) {
    return { ask: "Уточните потолок колл-спреда: до какого уровня актива засчитывается рост — например, 150% от текущей цены?" };
  }
  // Уточнение прошлого колл-спреда («а на 3 года?»): модель не перенесла потолок — берём его (и страйк) из заголовка.
  const h = prevHead && prevHead.match(CS_HEAD_RE);
  if (h && csSameAsset(a.underlying, h[3])) {
    const out = { ...a, strike2_pct: num(h[2]) };
    if (!has(a.strike_pct)) out.strike_pct = num(h[1]);
    return { a: out };
  }
  return { a };
}
function priceGuard(a, messages) {
  const recent = [];
  let follow = false, prevHead = "";
  for (let i = messages.length - 1; i >= 0 && recent.length < 4; i--) {
    const m = messages[i];
    if (m.role === "assistant" && PRICE_HEAD_RE.test(String(m.content || ""))) { follow = true; prevHead = String(m.content || ""); break; }
    if (m.role === "user") recent.push(String(m.content || ""));
  }
  const last = recent[0] || "";
  const ot = String(a.option_type || "").toLowerCase();
  if (ot !== "call" && ot !== "put") return { a };   // тип не разобран — priceWarrant спросит про него
  const isPut = ot === "put";
  const what = (isPut ? "пут" : "колл") + (a.underlying ? " на " + String(a.underlying).slice(0, 40) : "");
  if (!follow && !recent.some((t) => PRICE_TENOR_RE.test(t))) {
    return { ask: "На какой срок посчитать " + what + "? Например, 1 год, 18 месяцев или полгода." };
  }
  const m = last.match(PRICE_STRIKE_ABS_RE);
  if (m) {
    const n = Number(m[1].replace(/\s+/g, "").replace(",", "."));
    if (n > 0) { a = { ...a, strike_abs: n }; delete a.strike_pct; }
  } else if (PRICE_STRIKE_ANY_RE.test(last) && (a.strike_pct == null || a.strike_pct === "") && !(Number(a.strike_abs) > 0)) {
    return { ask: "Уточните страйк для расчёта: в процентах от текущей цены (например, 110%) или ценой актива (например, 1500 ₽)." };
  } else if (PRICE_MONEYNESS_RE.test(last) && !PRICE_STRIKE_ANY_RE.test(last) && !/\d\s*%/.test(last)) {
    return { ask: "Уточните страйк в процентах от текущей цены: у " + (isPut ? "пута" : "колла") + " «в деньгах» он " +
      (isPut ? "выше 100% (например, 110%)" : "ниже 100% (например, 90%)") + ", «вне денег» — " +
      (isPut ? "ниже (например, 90%)." : "выше (например, 110%).") };
  }
  return priceGuardCS(a, last, isPut, prevHead);
}

// Колл на корзину — те же проверки срока; плюс клиент должен сказать, как считать корзину (по среднему или по
// худшей), — иначе модель выберет сама. Назвал веса, а модель их не передала — переспрашиваем, а не считаем
// поровну. Страйк деньгами у корзины не бывает — только в процентах от начального уровня.
const BK_TYPE_RE = /средн(?!есрочн)|average|avg|худш|worst|(?:^|[^\p{L}])wo(?![\p{L}])/iu;
// Равные веса словами — это корзина по среднему: «равновзвешенная», «поровну», «в равных долях», «без весов».
const BK_EQ_SRC = String.raw`равновзвеш\p{L}*|равн\p{L}*\s+(?:дол\p{L}*|вес\p{L}*)|вес\p{L}*\s+равн\p{L}*|поровну|(?:^|[^\p{L}])без\s+вес\p{L}*|equal(?:ly)?[\s-]?weight\p{L}*`;
const BK_EQ_RE = new RegExp(BK_EQ_SRC, "iu"), BK_EQ_ALL = new RegExp(BK_EQ_SRC, "giu");
const BK_BEST_RE = /лучш\p{L}*\s+(?:бумаг|акци|актив|из(?![\p{L}]))|(?:^|[^\p{L}])best[\s-]?of(?![\p{L}])/iu;
const BK_PUT_RE = /(?:^|[^\p{L}])(?:пут(?:а|ом|у|ы|ов|ам)?|put)(?![\p{L}])|(?:^|[^\p{L}])на\s+падени\p{L}*/iu;
const BK_CALL_RE = /(?:^|[^\p{L}])(?:колл\p{L}*|call)(?![\p{L}])|(?:^|[^\p{L}])на\s+рост/iu;
const BK_HEAD_RE = /^\*\*CALL [\d,]+ · (среднее по корзине|худшая из корзины): /m;
// Веса от модели — массив, объект {SBER: 50, …} или строка «50/30/20». null — весов нет, false — не разобрать.
function bkWeightsArr(v, und) {
  if (v == null || v === "") return null;
  let arr;
  if (Array.isArray(v)) arr = v;
  else if (typeof v === "string") arr = v.split(v.includes("/") ? "/" : /[;,\s]+/).filter((x) => x.trim());
  else if (typeof v === "object") {
    const keys = Object.keys(v), low = (x) => String(x).trim().toLowerCase();
    const byKey = (und || []).map((u) => { const k = keys.find((kk) => low(kk) === low(u)); return k == null ? undefined : v[k]; });
    arr = byKey.length && byKey.every((x) => x !== undefined) ? byKey : Object.values(v);
  } else return false;
  if (!arr.length) return null;
  return arr.map((x) => Number(typeof x === "string" ? x.replace("%", "").replace(",", ".").trim() : x));
}
// Назвал ли клиент веса: слово «вес» (кроме «равных весов») или числа, которые в сумме дают 100 — «50/30/20»,
// «Сбербанк 50%, Газпром 30%, Лукойл 20%», «60% на Сбер и 40% на Газпром». «На 1/2 года», «24/7», «до 15/12» —
// не веса: сумма не 100.
function bkWeightsSaid(text) {
  const t = String(text || "").replace(BK_EQ_ALL, " ");
  if (/(?:^|[^\p{L}])(?:вес(?:а|ами|ам|ов|ом|у|е)?|weights?)(?![\p{L}])/iu.test(t)) return true;
  const near = (x) => Math.abs(x - 100) <= BK_W_TOL || Math.abs(x - 1) <= 0.011;
  const num = (x) => Number(String(x).replace("%", "").replace(",", ".").trim());
  const run = (xs) => {   // есть ли подряд идущие ≥ 2 числа с суммой 100
    for (let i = 0; i < xs.length; i++) {
      let sum = xs[i];
      for (let j = i + 1; j < xs.length; j++) { sum += xs[j]; if (near(sum)) return true; }
    }
    return false;
  };
  for (const m of t.matchAll(/\d{1,3}(?:[.,]\d+)?\s*%?(?:\s*\/\s*\d{1,3}(?:[.,]\d+)?\s*%?)+/g)) {
    if (run(m[0].split("/").map(num))) return true;
  }
  const ps = [...t.matchAll(/(\d{1,3}(?:[.,]\d+)?)\s*%/g)];
  let grp = [];
  for (let i = 0; i < ps.length; i++) {
    if (i) {
      const gap = t.slice(ps[i - 1].index + ps[i - 1][0].length, ps[i].index);
      if (!(gap.length <= 40 && !/\n/.test(gap) && /[,;\/]|(?:^|[^\p{L}])и(?![\p{L}])/u.test(gap))) {
        if (run(grp)) return true;
        grp = [];
      }
    }
    grp.push(num(ps[i][1]));
  }
  return run(grp);
}
function priceGuardBK(a, messages) {
  const recent = [];
  let follow = false, prevHead = "";
  for (let i = messages.length - 1; i >= 0 && recent.length < 4; i--) {
    const m = messages[i], c = String(m.content || "");
    if (m.role === "assistant" && PRICE_HEAD_RE.test(c)) { follow = true; prevHead = c; break; }
    if (m.role === "user") recent.push(c);
  }
  const last = recent[0] || "";
  const undArr = Array.isArray(a.underlyings) ? a.underlyings.map(String) : String(a.underlyings || "").split(/[,;\/]+/).map((x) => x.trim()).filter(Boolean);
  const und = undArr.join(", ");
  const what = "колл на корзину" + (und ? " " + und.slice(0, 60) : "");
  // Пут и best-of у корзины прайсер не считает — не полагаемся на то, что модель сама не позовёт колл
  if (BK_PUT_RE.test(last) && !BK_CALL_RE.test(last)) return { ask: BK_PUT_TEXT };
  if (BK_BEST_RE.test(last)) return { ask: BK_BEST_TEXT };
  if (!follow && !recent.some((t) => PRICE_TENOR_RE.test(t))) {
    return { ask: "На какой срок посчитать " + what + "? Например, 1 год, 18 месяцев или полгода." };
  }
  a = { ...a };
  const bt = String(a.basket_type || "").toLowerCase().replace(/[\s-]+/g, "_");
  const wo = bt === "worst_of" || bt === "wo";
  const wa = bkWeightsArr(a.weights_pct, undArr);
  let hasW = Array.isArray(wa) && wa.length > 0;   // модель разобрала веса — их назвал клиент
  const eqLast = BK_EQ_RE.test(last), eq = recent.some((t) => BK_EQ_RE.test(t));
  // «А по худшей?» или «а поровну?» после расчёта с весами: модель тащит веса из прошлого ответа
  if (hasW && (wo || eqLast) && !bkWeightsSaid(last)) { delete a.weights_pct; hasW = false; }
  if (eq && !bt && !hasW) a.basket_type = "average";   // «равновзвешенная» — это среднее
  // Уточнение прошлого расчёта корзины («а на 2 года?»): как считать корзину — как в прошлом ответе
  const pm = prevHead.match(BK_HEAD_RE);
  if (pm && !a.basket_type && !hasW) a.basket_type = pm[1] === "худшая из корзины" ? "worst_of" : "average";
  // Тип корзины после прошлого расчёта НЕ корзины тоже обязателен: «а на корзину Сбер и Газпром?» после колла на Сбер
  if (!pm && !hasW && !eq && !recent.some((t) => BK_TYPE_RE.test(t) || bkWeightsSaid(t))) {
    return { ask: "Как считать уровень корзины: по среднему изменению бумаг или по худшей бумаге (worst-of)?" };
  }
  // Веса названы (в этом сообщении или раньше, пока не было расчёта), а модель их не передала
  if (!hasW && !eqLast && recent.some((t) => bkWeightsSaid(t))) {
    return { ask: "Уточните веса бумаг в процентах, в сумме 100% — например, 50/30/20." };
  }
  if (PRICE_STRIKE_ABS_RE.test(last)) {
    return { ask: "У корзины страйк считается в процентах от её начального уровня — например, 100% или 110%. Какой взять?" };
  }
  return { a };
}

// Защита капитала — те же проверки, что у CALL/PUT, без страйка деньгами: срок только
// названный клиентом (или из прошлого расчёта); назвал потолок, а модель его не передала —
// переспрашиваем, а не считаем без потолка.
function priceGuardProt(a, messages) {
  const recent = [];
  let follow = false;
  for (let i = messages.length - 1; i >= 0 && recent.length < 4; i--) {
    const m = messages[i];
    if (m.role === "assistant" && PRICE_HEAD_RE.test(String(m.content || ""))) { follow = true; break; }
    if (m.role === "user") recent.push(String(m.content || ""));
  }
  const last = recent[0] || "";
  if (!follow && !recent.some((t) => PRICE_TENOR_RE.test(t))) {
    return { ask: "На какой срок посчитать защиту капитала" + (a.underlying ? " на " + String(a.underlying).slice(0, 40) : "") +
      "? Например, 2 года или 3 года." };
  }
  if (PROT_CAP_RE.test(last) && (a.cap_pct == null || a.cap_pct === "")) {
    return { ask: "Уточните потолок роста: до какого роста актива засчитывается участие — например, до +50%?" };
  }
  if (PROT_FLOOR_RE.test(last) && (a.protection_pct == null || a.protection_pct === "")) {
    return { ask: "Уточните уровень защиты — например, 90% номинала?" };
  }
  return { a };
}

// Автоколл — те же проверки: срок только названный клиентом (или из прошлого расчёта); назвал
// барьер, уровень досрочного погашения, купон или цену числом (acSaid), а модель их не передала —
// переспрашиваем. Назвал и купон, и цену — спрашиваем, что считать. Модель передала и купон, и
// цену (в уточнении «а при купоне 14%?» тянет цену из прошлого расчёта) — оставляем то, что
// клиент назвал в последнем сообщении.
function priceGuardAC(a, messages) {
  const recent = [];
  let follow = false;
  for (let i = messages.length - 1; i >= 0 && recent.length < 4; i--) {
    const m = messages[i];
    if (m.role === "assistant" && PRICE_HEAD_RE.test(String(m.content || ""))) { follow = true; break; }
    if (m.role === "user") recent.push(String(m.content || ""));
  }
  const last = recent[0] || "";
  const und = Array.isArray(a.underlyings) ? a.underlyings.join(", ") : String(a.underlyings || "");
  if (!follow && !recent.some((t) => PRICE_TENOR_RE.test(t))) {
    return { ask: "На какой срок посчитать автоколл" + (und ? " на " + und.slice(0, 60) : "") + "? Например, 2 года или 3 года." };
  }
  const has = (v) => v != null && v !== "";
  const said = acSaid(last);
  if (said.barrier && !has(a.barrier_pct) && !has(a.coupon_barrier_pct)) {
    return { ask: "Уточните барьер: ниже какого уровня худшей бумаги на погашении выплата идёт по перформансу — например, 70%?" };
  }
  if (said.call && !has(a.autocall_pct)) {
    return { ask: "Уточните уровень досрочного погашения в процентах от начального уровня — например, 100% или 105%?" };
  }
  const which = "Что посчитать: купон при названной цене или цену при названном купоне?";
  if (has(a.coupon_pa) && has(a.price_pct)) {
    if (said.coupon === said.price) return { ask: which };
    a = { ...a };
    if (said.coupon) delete a.price_pct; else delete a.coupon_pa;
    return { a };
  }
  if (said.coupon && said.price && !has(a.coupon_pa) && !has(a.price_pct)) return { ask: which };
  if (said.coupon && !said.price && !has(a.coupon_pa)) {
    return { ask: "Уточните купон в процентах годовых — например, 15%? По нему посчитаю цену." };
  }
  if (said.price && !said.coupon && !has(a.price_pct)) {
    return { ask: "Уточните цену в процентах номинала — например, 98%? По ней посчитаю купон." };
  }
  return { a };
}

// Реверс-конвертибл — проверки автоколла: срок только названный клиентом (или из прошлого расчёта); назвал страйк,
// купон или цену числом (rcSaid), а модель их не передала — переспрашиваем; страйк деньгами — просим в процентах.
function priceGuardRC(a, messages) {
  const recent = [];
  let follow = false;
  for (let i = messages.length - 1; i >= 0 && recent.length < 4; i--) {
    const m = messages[i];
    if (m.role === "assistant" && PRICE_HEAD_RE.test(String(m.content || ""))) { follow = true; break; }
    if (m.role === "user") recent.push(String(m.content || ""));
  }
  const last = recent[0] || "";
  const und = Array.isArray(a.underlying) ? a.underlying.join(", ") : String(a.underlying || "");
  if (!follow && !recent.some((t) => PRICE_TENOR_RE.test(t))) {
    return { ask: "На какой срок посчитать реверс-конвертибл" + (und ? " на " + und.slice(0, 40) : "") + "? Например, 6 месяцев, 1 год или 2 года." };
  }
  const has = (v) => v != null && v !== "";
  if (PRICE_STRIKE_ABS_RE.test(last)) {
    return { ask: "У реверс-конвертибла страйк считаю в процентах от текущей цены актива — например, 90% или 100%. Какой взять?" };
  }
  const said = rcSaid(last);
  if (said.strike && !has(a.strike_pct)) {
    return { ask: "Уточните страйк в процентах от текущей цены — например, 90%? Ниже него номинал идёт по перформансу." };
  }
  const which = "Что посчитать: купон при названной цене или цену при названном купоне?";
  if (has(a.coupon_pa) && has(a.price_pct)) {
    if (said.coupon === said.price) return { ask: which };
    a = { ...a };
    if (said.coupon) delete a.price_pct; else delete a.coupon_pa;
    return { a };
  }
  if (said.coupon && said.price && !has(a.coupon_pa) && !has(a.price_pct)) return { ask: which };
  if (said.coupon && !said.price && !has(a.coupon_pa)) {
    return { ask: "Уточните купон в процентах годовых — например, 20%? По нему посчитаю цену." };
  }
  if (said.price && !said.coupon && !has(a.price_pct)) {
    return { ask: "Уточните цену в процентах номинала — например, 98%? По ней посчитаю купон." };
  }
  return { a };
}

async function chatWithPricing(system, messages, env, opts) {
  const first = await callDeepSeek(system + PRICING_PROMPT, messages, env, { tools: [PRICE_TOOL, BK_TOOL, PROT_TOOL, AC_TOOL, RC_TOOL, CLN_TOOL], raw: true });
  const calls = (first.toolCalls || [])
    .filter((c) => c && c.function && (c.function.name === "price_warrant" || c.function.name === "price_protection" ||
      c.function.name === "price_autocall" || c.function.name === "price_basket" || c.function.name === "price_discount" ||
      c.function.name === "price_revconv"))
    .filter((c, _, all) => c.function.name !== "price_autocall" ||
      all.filter((x) => x.function.name === "price_autocall").indexOf(c) < AC_MAX_CALLS)
    .slice(0, PRICE_MAX_CALLS);
  if (!calls.length) return { reply: first.content, priced: [] };

  if (opts.limiter) {
    try {
      const rl = await opts.limiter.limit({ key: "price:" + (opts.ip || "anon") });
      if (rl && rl.success === false) {
        return { reply: "Слишком много расчётов подряд. Попробуйте через минуту.", priced: [] };
      }
    } catch (e) { /* биндинг недоступен — не блокируем */ }
  }
  // Каждому расчёту — свой код и свой след вызовов прайсера (env с __trace/__code поверх общего:
  // mcpCall пишет туда каждый вызов, pqSave кладёт код в запись one-pager).
  const question = String(((messages[messages.length - 1] || {}).content) || "").slice(0, 600);
  const outs = await Promise.all(calls.map(async (c) => {
    let a = {};
    try { a = JSON.parse(c.function.arguments || "{}"); } catch { /* пустые аргументы → честный отказ */ }
    const trace = [], code = calcCode();
    const envT = Object.create(env);
    envT.__trace = trace; envT.__code = code;
    let o, used = a;
    if (c.function.name === "price_autocall") {
      const ga = priceGuardAC(a, messages);
      if (ga.ask) return { ok: false, text: ga.ask };
      used = ga.a; o = await priceAutocall(ga.a, envT, opts.who || "site-chat", opts.cat);
    } else if (c.function.name === "price_basket") {
      const gb = priceGuardBK(a, messages);
      if (gb.ask) return { ok: false, text: gb.ask };
      used = gb.a; o = await priceBasket(gb.a, envT, opts.who || "site-chat", opts.cat);
    } else if (c.function.name === "price_revconv") {
      const gr = priceGuardRC(a, messages);
      if (gr.ask) return { ok: false, text: gr.ask };
      used = gr.a; o = await priceRevconv(gr.a, envT, opts.who || "site-chat", opts.cat);
    } else if (c.function.name === "price_discount") {
      const gd = priceGuardDisc(a, messages);
      if (gd.ask) return { ok: false, text: gd.ask };
      used = gd.a; o = await priceDiscount(gd.a, envT);
    } else if (c.function.name === "price_protection") {
      const gp = priceGuardProt(a, messages);
      if (gp.ask) return { ok: false, text: gp.ask };
      used = gp.a; o = await priceProtection(gp.a, envT, opts.who || "site-chat", opts.cat);
    } else {
      const g = priceGuard(a, messages);
      if (g.ask) return { ok: false, text: g.ask };
      used = g.a; o = await priceWarrant(g.a, envT, opts.who || "site-chat", opts.cat);
    }
    if (!o || !o.ok) return o;
    // Ответ из кэша (тот же расчёт у кого-то за последние 10 минут): прайсер не вызывался, цифры те же,
    // но у показа свой код, своя запись (со ссылкой на первый расчёт и ЭТИМ вопросом) и своя копия листа.
    const first = o.code || "";
    const r = Object.assign({}, o, { code });
    if (first) {
      if (o._pq) r.pq = await pqSave(envT, Object.assign({}, o._pq, { at: Date.now() }));
    } else {
      o.code = code;   // объект лежит в кэше: следующий показ поймёт, что это повтор
      if (envT.__pqRec) Object.defineProperty(o, "_pq", { value: envT.__pqRec, enumerable: false, writable: true });
    }
    await calcSave(env, {
      v: 1, code, at: Date.now(), kind: c.function.name, question, page: opts.page || "",
      title: opts.title || "", partner: opts.partnerRef || "", model_args: used,
      answer: r.text, quote: r.quote == null ? null : r.quote, fair: r.fair == null ? null : r.fair,
      pq: r.pq || "", trace, cached_from: first,
    });
    return r;
  }));
  // Под каждым удачным расчётом — код расчёта и ссылка на one-pager (chat.js рисует её кнопкой).
  const reply = outs.map((o) => o.text +
    (o.ok && o.code ? "\n\nКод расчёта: **" + calcShow(o.code) + "** — назовите его менеджеру, если будете обсуждать этот расчёт." : "") +
    (o.ok && o.pq ? "\n\n[One-pager для клиента](onepager.html?pq=" + o.pq + ")" : ""))
    .join("\n\n") + (outs.some((o) => o.ok) ? "\n\n" + priceFooter(opts.partnerMode) : "");
  return { reply, priced: outs };
}

// ============================================================================
// Авто-посты: 3 короткие идеи для канала агентов по живому каталогу → в личку
// ============================================================================

// Провайдер постов независим от чата: POST_PROVIDER (по умолчанию — как у чата).
async function callLLM(provider, system, messages, env, opts) {
  const p = (provider || "deepseek").toLowerCase();
  if (p === "claude") return callClaude(system, messages, env, opts);
  if (p === "yandex") return callYandex(system, messages, env, opts);
  return callDeepSeek(system, messages, env, opts);
}

const POST_SYSTEM = `Ты — контент-редактор Telegram-канала компании Rumberg для агентов по продажам (структурные продукты для квалифицированных инвесторов). Твоя задача — дать 5 КОРОТКИХ идей постов на день. Цель — подтолкнуть агента к сделке и переходу на сайт. Минимум информации, никакого перегруза.

Формат ответа — РОВНО 5 идей, каждая отдельным блоком строго в таком виде:
[id продукта из каталога]
<эмодзи> **Цепляющий заголовок**
Одна короткая фраза сути (за что платит инвестор / чем ограничен риск).

Между блоками — пустая строка. Больше НИЧЕГО не пиши: ни нумерации, ни вступления, ни ссылок (ссылки подставит система).

Требования к идеям:
- 5 РАЗНЫХ продуктов из каталога (по возможности разные типы/активы).
- Каждая идея ≤ ~200 знаков: заголовок + одна фраза. Коротко и энергично.
- Название продукта — **жирным**.
- Первая строка каждого блока — идентификатор продукта в квадратных скобках [id] из каталога (он в начале каждой строки продукта). Нужен, чтобы система подставила ссылку.

ЖЁСТКИЕ ПРАВИЛА (нарушение недопустимо):
- Продукты, цифры, ISIN, цены бери ТОЛЬКО из каталога ниже. Ничего не выдумывай.
- НЕ обещай доходность и НЕ пиши «X% годовых». Цену/премию помечай словом «индикативно».
- Ты НЕ знаешь актуальных новостей, курсов и решений ЦБ. НИКОГДА не утверждай конкретные свежие события («ЦБ сохранил/снизил ставку», «рынок вчера…», «ставки на паузе»). Зацепку давай ТОЛЬКО обобщённо и условно («когда ставки снижаются — цена облигаций растёт», «на развороте ставок», «в периоды просадки»), без привязки к факту, который не можешь проверить.
- Слово «Нота»/«нота» запрещено. Пиши «варрант», «структурная облигация», «дисконтная облигация» или конкретный тип.
- Без индивидуальных инвестрекомендаций. В тексте идей НЕ пиши внутренние id и конкретные даты (кроме тех, что уже есть в названии/статусе продукта).
- Дисклеймер НЕ добавляй — его добавит система.`;

const POST_DISCLAIMER = "Не является индивидуальной инвестиционной рекомендацией. Только для квалифицированных инвесторов.";

// Зацепка для продукта, который добрал код (модель не дала пять непересекающихся по
// типу). Без цифр и без отсылки к теме дня: код их не знает, а придуманная цифра
// в посте опаснее отсутствующей — за параметрами агент идёт по ссылке.
const MORNING_HOOK_FALLBACK = "Ещё одна идея на сегодня — условия и график выплаты на странице продукта.";

// ============================================================================
// Утренний пост: статья аналитика (личка бота) → сжатые новости + продукты дня
// ============================================================================
const MORNING_SYSTEM = `Ты — редактор утреннего поста Telegram-канала компании Rumberg для агентов по продажам (структурные продукты, только квалифицированные инвесторы). Тебе дают утренний обзор аналитика и каталог продуктов.

Ответь ОДНИМ валидным JSON-объектом без какого-либо текста вокруг, строго по схеме:
{"news":[
  {"flag":"🌍","title":"<тезис 2–4 слова>","text":"<1–2 предложения по геополитике/сырью из статьи, в конце короткий вывод; до 300 знаков>","long":["<абзац>","<абзац>"]},
  {"flag":"🇺🇸","title":"<тезис>","text":"<1–2 предложения по рынку США из статьи; до 300 знаков>","long":["<абзац>","<абзац>"]},
  {"flag":"🌏","title":"<тезис>","text":"<1–2 предложения по Азии из статьи (Китай, Япония, Гонконг, юань, торговля с КНР); до 300 знаков>","long":["<абзац>","<абзац>"]},
  {"flag":"🇷🇺","title":"<тезис>","text":"<1–2 предложения по российскому рынку из статьи; до 300 знаков>","long":["<абзац>","<абзац>"]}
],"products":[
  {"id":"<id из каталога>","headline":"<эмодзи + цепляющий заголовок, до 60 знаков>","hook":"<одна фраза до 140 знаков: отсылка к теме дня + за что платит инвестор>"},
  {"id":"<id>","headline":"<...>","hook":"<...>"},
  {"id":"<id>","headline":"<...>","hook":"<...>"},
  {"id":"<id>","headline":"<...>","hook":"<...>"},
  {"id":"<id>","headline":"<...>","hook":"<...>"}
]}

ЖЁСТКИЕ ПРАВИЛА (нарушение = брак):
- title — газетный тезис с характером («Мир хрупок», «Ставки не спешат вниз»), НЕ сухая рубрика («Геополитика», «Рынок США» — брак). Без кликбейта: факт из статьи обязан тезис подтверждать. Без точки в конце.
- text: факты и цифры ТОЛЬКО из статьи аналитика. Цифры переноси КАК В СТАТЬЕ — не округляй и не «освежай» из своих знаний. Чего в статье нет — того не пишешь.
- long — РАЗВЁРНУТАЯ версия того же блока для страницы разборов на сайте: 1–3 абзаца, всего 3–6 предложений, до 800 знаков. Тот же материал, что в text, но подробнее: детали, причины и цифры ИЗ СТАТЬИ, которые в короткую версию не влезли. Ничего нового не придумывай — то, чего нет в статье, писать нельзя. Абзацы — отдельные строки массива.
- Если статья тему блока НЕ покрывает — НЕ сочиняй: поставь title "Без обновлений", text "Эту тему сегодняшний обзор не затрагивает." и long []. Такой блок в пост не попадёт.
- Флаги строго в порядке схемы: news[1] всегда 🌍, news[2] всегда 🇺🇸, news[3] всегда 🌏 (Азия), news[4] всегда 🇷🇺.
- products: ровно 5 РАЗНЫХ продуктов, id бери ТОЛЬКО из [скобок] в начале строк каталога. Подбирай под темы статьи: разворот/снижение ставок → облигации и варранты на ОФЗ; слабый рубль → валютные активы (CNY, USD); сырьё/акции → соответствующие базовые активы; Азия (Китай, Гонконг, Япония, торговля с КНР, юань) → продукты на CSI 300, Hang Seng, CNYRUB. Если блок Азии в статье есть, хотя бы ОДИН из пяти продуктов должен быть на азиатский актив — с зацепкой из этого блока.
- ТИПЫ ПЭЙОФФА НЕ ПОВТОРЯЮТСЯ. Тип написан в скобках сразу после [id] в каталоге: (варрант), (дисконтная облигация), (защита капитала), (автоколл), (реверс-конвертибл), (бустер), (биржевой выпуск). Из пяти позиций допустимо максимум ОДНО совпадение по типу — значит разных типов должно быть не меньше четырёх. Пять варрантов подряд — брак. Если под тему просится ещё один продукт того же типа, а совпадение уже израсходовано, возьми на тот же базовый актив продукт ДРУГОГО типа.
- Ты пишешь НЕ описание продукта, а сообщение коллеге-агенту: живо, на «вы», с конкретной цифрой. Сухое «участие в росте, индикативно» — брак.
- headline: свой цепляющий заголовок с эмодзи и, по возможности, с цифрой («📈 Рычаг на ОФЗ: платите 10% — рост берёте целиком»). Это НЕ название продукта из каталога, его подставит система отдельной строкой.
- hook: сначала отсылка к теме дня из твоих же блоков news (это факты статьи — на них ссылаться МОЖНО и нужно), потом за что платит инвестор. Про события ВНЕ статьи не пиши.
- ОБЯЗАТЕЛЬНО назови конкретную цифру продукта из его строки каталога (цена/премия/участие) или из его названия (страйк, срок) — в headline или в hook. Числа, которых нет в строке каталога этого продукта и нет в статье, писать НЕЛЬЗЯ.
- Слово «индикативно» ставь ТОЛЬКО рядом с ценой («премия 10% от номинала, индикативно»). Приклеивать его к фразе без цифры — брак.
- НЕ обещай доходность, НЕ пиши «X% годовых», слова «нота» и «гарантированный» запрещены. Внутренние id в тексте не пиши.

Пример ФОРМЫ и ТОНА ответа (содержание всегда бери из статьи и каталога, цифры — оттуда же):
{"news":[{"flag":"🌍","title":"Нефть не верит миру","text":"Переговоры буксуют, поставки под риском — премия за геополитику остаётся в цене.","long":["Переговоры о перемирии идут третью неделю без результата, а поставки из региона остаются под риском: два терминала работают с перебоями.","Рынок закладывает эту неопределённость в цену — премия за геополитику держится, несмотря на слабый спрос."]},{"flag":"🇺🇸","title":"Ставки давят","text":"Доходности длинных бумаг у максимумов, рынок ждёт сигнала ФРС.","long":["Доходность десятилетних бумаг у верхней границы диапазона, аукционы проходят со слабым спросом.","До заседания ФРС рынок не готов брать длинную дюрацию — деньги остаются в коротком конце кривой."]},{"flag":"🌏","title":"Китай торгует вопреки","text":"Экспорт КНР растёт двузначными темпами, профицит торговли снова у рекорда — тарифы поставки не сдерживают.","long":["Экспорт Китая продолжает расти двузначными темпами, а положительное сальдо торгового баланса вновь у рекордных значений.","Тарифное давление поставки пока не сдерживает: спрос на китайские товары сохраняется, и юань получает поддержку со стороны торгового баланса."]},{"flag":"🇷🇺","title":"Рынок без покупателя","text":"Объёмы торгов низкие, индекс у сопротивления — импульса нет.","long":["Объём торгов третий день ниже среднего, индекс упирается в сопротивление и откатывает.","Покупателя нет ни в первом эшелоне, ни в бумагах роста: инвесторы ждут ясности по ставке."]}],"products":[{"id":"AAA-1","headline":"📈 Рычаг на ОФЗ: платите 12% — рост берёте целиком","hook":"Ставки у максимумов, значит развернуться им есть куда: премия 12% от номинала, индикативно, а участие в росте полное."},{"id":"BBB-2","headline":"💴 Китай торгует — юань в цене","hook":"Профицит КНР у рекорда поддерживает юань: вход 15% номинала, индикативно, рост курса берёте целиком."},{"id":"CCC-3","headline":"⛽️ Нефть в напряжении — ускоренный вход","hook":"Геополитика держит премию в цене: рост в диапазоне до 110% считается с коэффициентом 200%."},{"id":"DDD-4","headline":"🛡 Просадка не страшна: защита 100%","hook":"Рынок без покупателя — вход по номиналу, участие в росте 90%, тело возвращается целиком."},{"id":"EEE-5","headline":"🏦 Купон на корзину банков","hook":"Пока индекс у сопротивления, платит время: купон при барьере 65%, автоотзыв на 120%."}]}`;

// Дата по МСК: ключ для KV («2026-08-04») и человеческая подпись («4 августа»)
function mskDate() {
  const d = new Date(Date.now() + 3 * 3600 * 1000);
  const MON = ["января", "февраля", "марта", "апреля", "мая", "июня",
               "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  return {
    key: d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0"),
    human: d.getUTCDate() + " " + MON[d.getUTCMonth()],
  };
}

// Контроль цифр: числа из сжатых новостей должны встречаться в статье аналитика.
// LLM любит «освежать» котировки из своих знаний — это единственный способ поймать.
function numbersNotInSource(newsText, article) {
  const norm = (s) => String(s).replace(/\./g, ",");
  // разряды «2 262,75» схлопываем на ОБЕИХ сторонах — иначе дословно перенесённое
  // из статьи число объявлялось выдуманным (пробел или NBSP между цифрами)
  const collapse = (s) => s.replace(/(\d)[  ]+(?=\d)/g, "$1");
  const src = norm(article);
  const srcC = collapse(src);
  // третий вариант источника: срезаны разрядные запятые («5.000»→norm→«5,000»→«5000»)
  const srcT = srcC.replace(/(\d),(?=\d{3}(?:\D|$))/g, "$1");
  const out = [];
  // внутри числа допускаем только пробел/NBSP, не \n — перенос строки склеивал
  // числа соседних блоков в один несуществующий кандидат
  for (const m of norm(newsText).matchAll(/\d[\d  ]*(?:,\d+)?/g)) {
    const n = m[0].replace(/[  ]+/g, "");
    if (n.replace(/\D/g, "").length < 3) continue;       // короткие (годы жизни, «30 минут») не проверяем
    let found = false;
    for (const c of [n, n.replace(/,/g, "")]) {          // «5,000» ↔ «5000»
      if (src.includes(c) || srcC.includes(c) || srcT.includes(c)) { found = true; break; }
      // допускаем округление хвоста: «4,684» в статье ↔ «4,68» в посте
      const re = new RegExp(c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\d");
      if (re.test(src) || re.test(srcC) || re.test(srcT)) { found = true; break; }
    }
    if (!found) out.push(m[0].trim());
  }
  return [...new Set(out)];
}

// Достаём JSON из ответа модели: терпим ```json-заборы и болтовню вокруг объекта.
function parseMorningJson(raw) {
  let s = String(raw || "").trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; }
}

// Проверка ответа кодом, а не надеждой: каждая проблема — строка-инструкция, которую
// можно вернуть модели на доработку. ids — множество допустимых id (из ОТФИЛЬТРОВАННОГО
// каталога: так дедуп недавних продуктов превращается из просьбы в требование).
// Четвёртый слот — Азия (08.09.2026): в обзоре аналитика появился отдельный блок «Азия»
// между США и Россией, и продукты на CSI 300 / Hang Seng / CNYRUB подбираются под него.
const MORNING_FLAGS = ["🌍", "🇺🇸", "🌏", "🇷🇺"];
// Рубрика для сайта берётся ПО ФЛАГУ, а не по индексу после фильтрации: блоки-заглушки
// («тема не затронута») из массива выпадают, и индексы разъезжаются со слотами схемы.
const MORNING_RUBRICS = { "🌍": "Мир", "🇺🇸": "США", "🌏": "Азия", "🇷🇺": "Россия" };
// Шапка data/morning.js. Файл читает главная; тело — строгий JSON, комментарии только здесь.
const MORNING_FILE_HEAD =
  '// УТРЕННИЙ ОБЗОР ДЛЯ ГЛАВНОЙ — колонка «Утро на рынках».\n' +
  '// Файл пишет БОТ по кнопке «На сайт» под утренним постом. Правки руками не запрещены,\n' +
  '// но следующая публикация их перезапишет. Тело — строгий JSON внутри window.MORNING.\n' +
  '//\n' +
  '// Свежесть главная считает сама по полю date: сегодня-вчера — как есть, 2-3 дня —\n' +
  '// подпись «обзор от ДД.ММ», старше трёх дней — заглушка вместо протухших новостей.\n';
// Тема → слот: он же якорь разбора на research.html. Адрес разбора должен быть
// предсказуемым, потому что ссылку на него главная проставляет в ту же секунду.
const MORNING_SLOTS = { "🌍": "world", "🇺🇸": "us", "🌏": "asia", "🇷🇺": "ru" };
// Азиатский базовый актив в строке каталога: по нему линт проверяет, что под блок
// Азии взят хотя бы один продукт. Появится новый актив (Nikkei, Alibaba) — дописать сюда.
const MORNING_ASIA_RE = /CSI\s*300|Hang\s*Seng|CNY|юан|Nikkei|Китай|Гонконг|Япони/i;
// Сколько мест из пяти могут занять выпуски «На размещении» (13.11.2026). Остальное —
// торговые идеи под тему дня: без потолка пять открытых размещений вытеснили бы их
// целиком, а пост — это всё-таки ответ на утренние новости.
const MORNING_OFFERS_MAX = 3;

// Шапка data/research.js. Тот же принцип, что и у morning.js: комментарии только здесь.
const RESEARCH_FILE_HEAD =
  '// ЛУЧШИЕ ПРОДУКТЫ — разборы рынка для research.html.\n' +
  '// Файл пишет БОТ по кнопке «На сайт» под утренним постом: выпуск за день — это до\n' +
  '// четырёх разборов (мир, США, Азия, Россия) и общий список продуктов дня. Развёрнутый текст разбора\n' +
  '// и короткая новость на главной делаются из ОДНОЙ статьи аналитика за один проход,\n' +
  '// поэтому страницы не могут разойтись.\n' +
  '//\n' +
  '// Выпуск с той же датой следующая публикация перезапишет целиком; выпуски за другие\n' +
  '// дни бот не трогает — руками добавленные записи переживают публикацию.\n' +
  '// Продукты у выпуска ОБЩИЕ, не привязаны к разбору: конвейер собирает новости и\n' +
  '// продукты отдельными списками, и связь «разбор №1 — продукт №1» изображать нельзя.\n';

// Сколько выпусков держим в архиве. Обзор ежедневный, а страница грузит файл целиком —
// без потолка он за квартал вырастет до сотен килобайт.
const RESEARCH_KEEP = 20;

// Блок-заглушка «тема не покрыта статьёй» — честный выход вместо сочинительства.
// В пост и в morning:latest такие блоки не попадают.
const isMorningStub = (b) => !!(b && typeof b.text === "string" && /не затрагивает/i.test(b.text));

// Развёрнутая версия блока — абзацы для страницы разборов. Модель просят вернуть
// массив, но она иногда отдаёт одну строку: приводим к массису абзацев здесь, а не
// в трёх местах. Пустые строки выбрасываем — они дали бы пустой <p> на странице.
function morningLong(b) {
  const raw = b && b.long;
  const arr = Array.isArray(raw) ? raw : (typeof raw === "string" ? raw.split(/\n{2,}/) : []);
  return arr.map((s) => String(s || "").trim()).filter(Boolean);
}
// catLines: Map(id → строка каталога) — нужна не только для проверки id, но и чтобы
// подтвердить каждую цифру в тексте продукта: требуя конкретику, нельзя разрешить выдумку.
function morningLint(p, catLines, article) {
  const ids = catLines;
  if (!p || typeof p !== "object") return ["ответ не является JSON-объектом — верни один объект по схеме"];
  const probs = [];
  const news = Array.isArray(p.news) ? p.news : [];
  if (news.length !== MORNING_FLAGS.length) probs.push("в news должно быть ровно " + MORNING_FLAGS.length + " блока (сейчас " + news.length + ")");
  // сухая рубрика вместо тезиса — главный источник «скучных» заголовков
  const RUBRIC = /^(геополитика|сша|рынок сша|россия|российский рынок|рынок рф|рынок|новости|макро|трежерис|treasur\w*|сырьё|нефть|азия|рынок азии|рынки азии|китай|кнр|япония)\.?$/i;
  news.forEach((b, i) => {
    const n = "news[" + (i + 1) + "]";
    if (!b || typeof b.title !== "string" || !b.title.trim() || typeof b.text !== "string" || !b.text.trim()) {
      probs.push(n + ": нужны непустые title и text"); return;
    }
    // флаг закреплён за слотом схемы — проверки «из множества» мало: три 🌍 подряд проходили
    if (i < MORNING_FLAGS.length && b.flag !== MORNING_FLAGS[i]) probs.push(n + ": flag должен быть " + MORNING_FLAGS[i] + " (порядок: мир, США, Азия, РФ)");
    if (isMorningStub(b)) return;               // заглушке стиль и цифры не проверяем
    if (b.title.trim().split(/\s+/).length > 5) probs.push(n + ": title длиннее 4–5 слов — сократи до тезиса");
    if (RUBRIC.test(b.title.trim())) probs.push(n + ": title «" + b.title.trim() + "» — сухая рубрика, нужен тезис с характером");
    if (b.text.length > 340) probs.push(n + ": text длиннее 320 знаков (" + b.text.length + ") — сожми");
    // long уходит на страницу разборов; без него страница осталась бы пустой,
    // а короткая и развёрнутая версии обязаны быть об одном и том же
    const lng = morningLong(b).join(" ");
    if (!lng) probs.push(n + ": нужен long — развёрнутая версия темы для страницы разборов (1–3 абзаца)");
    else if (lng.length < 200) probs.push(n + ": long короче 200 знаков — это пересказ короткой версии, а нужен разбор");
    else if (lng.length > 900) probs.push(n + ": long длиннее 800 знаков (" + lng.length + ") — сожми");
  });
  const prods = Array.isArray(p.products) ? p.products : [];
  if (prods.length < 5) probs.push("в products должно быть 5 позиций (сейчас " + prods.length + ")");
  const seen = new Set();
  // Тип пэйоффа виден только из строки каталога — его дописывает generateMorning
  // скобками сразу после [id]. Каталог без скобок (старый вызов, фикстура) правило
  // просто не проверяет: лучше не проверить, чем ругаться на пустое место.
  const byType = new Map();
  // ровно 5 — как в рендере: брак 6-го, который никогда не публикуется, сжигал бы ретрай
  prods.slice(0, 5).forEach((pr, i) => {
    const n = "products[" + (i + 1) + "]";
    if (!pr || typeof pr.id !== "string" || typeof pr.hook !== "string" || !pr.hook.trim()) {
      probs.push(n + ": нужны id и hook"); return;
    }
    if (!ids.has(pr.id)) probs.push(n + ": id «" + pr.id + "» нет в каталоге — возьми id из [скобок] строки каталога");
    if (seen.has(pr.id)) probs.push(n + ": продукт повторяется — нужны 5 разных");
    seen.add(pr.id);
    if (pr.hook.length > 160) probs.push(n + ": hook длиннее 140 знаков — сократи");

    const head = typeof pr.headline === "string" ? pr.headline.trim() : "";
    if (!head) probs.push(n + ": нужен headline — свой цепляющий заголовок с эмодзи");
    else if (head.length > 70) probs.push(n + ": headline длиннее 60 знаков — сократи");
    const line = ids.get ? (ids.get(pr.id) || "") : "";
    const tm = line.match(/^- \[[^\]]+\]\s*\(([^)]+)\)/);
    if (tm) { if (!byType.has(tm[1])) byType.set(tm[1], []); byType.get(tm[1]).push(pr.id); }
    if (head && line && line.includes(head)) probs.push(n + ": headline — это название продукта из каталога, нужен СВОЙ заголовок");
    const both = head + " " + pr.hook;
    // конкретика: без цифры зацепка звучит как описание из брошюры
    if (!/\d/.test(both)) probs.push(n + ": нет ни одной конкретной цифры — назови цену/премию/участие или срок из каталога");
    // «индикативно» — только рядом с ценой, иначе это механический хвост
    if (/индикативн/i.test(pr.hook) && !/\d[^.;]{0,30}индикативн/i.test(pr.hook)) {
      probs.push(n + ": «индикативно» без цифры рядом — поставь его к цене или убери");
    }
    // требуя конкретику, обязаны проверить её источник: цифра должна быть в строке
    // каталога этого продукта либо в статье, иначе модель просто придумает цену
    if (line) {
      const src = (line + "\n" + article).replace(/\./g, ",");
      for (const mm of both.replace(/\./g, ",").matchAll(/\d+(?:,\d+)?/g)) {
        if (!src.includes(mm[0])) {
          probs.push(n + ": цифра «" + mm[0] + "» не из строки каталога этого продукта и не из статьи — возьми настоящую");
          break;
        }
      }
    }
  });
  // Одно совпадение по типу допускаем — каталог не резиновый, и под тему дня иногда
  // честно просятся два варранта. Второе совпадение уже делает подборку однообразной,
  // ради чего правило и вводилось: пять идей должны отличаться пэйоффом, а не тикером.
  const dup = [...byType.entries()].filter(([, list]) => list.length > 1);
  const extra = dup.reduce((s, [, list]) => s + list.length - 1, 0);
  if (extra > 1) {
    probs.push("тип пэйоффа повторяется больше одного раза (" +
      dup.map(([t, list]) => t + ": " + list.join(", ")).join("; ") +
      ") — из пяти позиций совпадать может только одна пара, остальные замени продуктами других типов");
  }

  // Блок Азии в статье есть → среди пяти продуктов обязан быть азиатский актив: ради
  // этого слот и заводился. Актив узнаём по строке КАТАЛОГА, не по зацепке — модель
  // могла бы упомянуть Китай в hook у продукта на Сбербанк. Каталог без азиатских
  // активов (фикстура, пустая доска) правило не проверяет: требовать невозможное нельзя.
  const asiaIdx = MORNING_FLAGS.indexOf("🌏");
  const asiaBlock = asiaIdx >= 0 ? news[asiaIdx] : null;
  if (asiaBlock && !isMorningStub(asiaBlock) && ids.get) {
    const catHasAsia = [...ids.values()].some((l) => MORNING_ASIA_RE.test(l));
    const picked = prods.slice(0, 5).some((pr) => pr && MORNING_ASIA_RE.test(ids.get(pr.id) || ""));
    if (catHasAsia && !picked) {
      probs.push("в статье есть блок Азии, а среди продуктов нет ни одного на азиатский актив — возьми продукт на CSI 300, Hang Seng или CNYRUB с зацепкой из этого блока");
    }
  }

  // запрещённые слова (\b не работает с кириллицей — границы через lookaround);
  // {0,3} покрывает падежи «нотой/нотами/нотах», но не пускает «нотацию»
  const all = news.map((b) => ((b && b.title) || "") + " " + ((b && b.text) || ""))
    .concat(prods.map((pr) => (pr && pr.hook) || "")).join("\n");
  if (/(?<![а-яё])нот[а-яё]{0,3}(?![а-яё])/i.test(all)) probs.push("слово «нота» запрещено — назови тип инструмента (варрант, дисконтная облигация)");
  if (/%\s*годовых/i.test(all)) probs.push("«% годовых» запрещено — убери обещание доходности");
  if (/гарантир/i.test(all)) probs.push("«гарантированный» запрещено");
  // цифры в новостях (и заголовках) обязаны быть из статьи; проверяем поблочно, чтобы
  // числа соседних блоков не склеивались; hooks не проверяем — там цены из каталога
  const fake = new Set();
  for (const b of news) {
    if (!b || isMorningStub(b)) continue;
    // развёрнутую версию проверяем тем же контролем: она уходит на сайт как разбор,
    // и выдуманная там цифра ничем не лучше выдуманной в короткой новости
    for (const t of numbersNotInSource(((b.title || "") + " " + (b.text || "") + " " + morningLong(b).join(" ")), article)) fake.add(t);
  }
  if (fake.size) probs.push("цифры не из статьи: " + [...fake].join(", ") + " — возьми точные значения из статьи или убери их");
  return probs;
}

// Метка канала в ссылках поста. Без неё переход из Telegram неотличим от прямого
// захода: в Метрике за квартал мессенджеры дали 11 человек против 297 прямых,
// то есть эффект канала не измерялся вовсе.
//
// Ставим utm_source, а НЕ ref: metrika.js с 28.08.2026 разводит их права —
// ?ref= это человек и он перезаписывает метку всегда, utm_source это канал и он
// проставляется только когда своей метки ещё нет. Иначе агент, кликнувший ссылку
// из утреннего поста, терял бы собственную метку и дальше рассылал ссылки с чужой.
//
// Две формы адреса, и обе надо собрать правильно: у карточки продукта в адресе
// уже есть ?id=, метка дописывается через &; у размещения адрес заканчивается
// ЯКОРЕМ, и запрос обязан встать ПЕРЕД ним — иначе он уедет внутрь якоря и
// пропадёт (та же грабля, что чинили в make_product_pages.py 19.08.2026).
function withUtm(url, campaign) {
  if (!url || !campaign) return url;
  const h = url.indexOf("#");
  const hash = h >= 0 ? url.slice(h) : "";
  let head = h >= 0 ? url.slice(0, h) : url;
  const q = "utm_source=tg-" + campaign + "&utm_medium=channel&utm_campaign=" + campaign;
  head += (head.indexOf("?") >= 0 ? "&" : "?") + q;
  return head + hash;
}

// Какие из пяти идей идут в ПОСТ, когда часть мест заняли размещения (13.11.2026).
// Модель по-прежнему подбирает пять — их целиком получает сайт (колонка «Продукты дня»
// на главной), а в пост помещается k = 5 − размещения. Срез первых k терял бы то, ради
// чего писались правила подбора, поэтому порядок предпочтений такой: продукт на
// азиатский актив (asiaId — когда блок Азии в статье есть), затем зацепки модели с
// разными типами пэйоффа, затем остальные зацепки модели и только потом добор кода
// с нейтральной фразой. Порядок внутри поста — как у модели.
function morningPostIdeas(ideas, k, typeOf, asiaId) {
  if (k >= ideas.length) return ideas.slice();
  const pick = new Set(), types = new Set();
  const pass = (fits) => {
    for (let i = 0; i < ideas.length && pick.size < k; i++) {
      if (pick.has(i) || !fits(ideas[i])) continue;
      pick.add(i);
      const ty = typeOf.get(ideas[i].id);
      if (ty) types.add(ty);
    }
  };
  if (asiaId) pass((it) => it.id === asiaId);
  pass((it) => !it.fill && !types.has(typeOf.get(it.id)));
  pass((it) => !it.fill);
  pass(() => true);
  return ideas.filter((it, i) => pick.has(i));
}

async function generateMorning(env, article) {
  let cat = { text: "", instr: [], offers: [], ideas: [] };
  try { cat = await buildCatalog(env); } catch (e) { /* без каталога продукты не подобрать */ }
  const base = (env.SITE_BASE || "https://invest.rumberg.ru/").replace(/\/?$/, "/");

  // Выпуски с открытым размещением (status "live" — тот же признак, что у главной)
  // идут в посте отдельной секцией «На размещении»: её собирает код из data/offerings.js,
  // каждый день, пока выпуск размещается. Поэтому в дедуп-память они не пишутся, а из
  // каталога для модели убираются — иначе выпуск встал бы в пост дважды, секцией и «идеей».
  const placements = (cat.offers || []).filter((o) => o && o.id && o.status === "live")
    .slice(0, MORNING_OFFERS_MAX);
  const placedIds = placements.map((o) => o.id);

  // Память продуктов общая с «5 идеями» — утренние подборки тоже не должны повторяться.
  let recent = [];
  if (env.POST_KV) {
    try { recent = (await env.POST_KV.get("history", "json")) || []; } catch (e) { recent = []; }
  }
  recent = recent.map((r) => (typeof r === "string" ? { id: "", name: r, head: "" } : r));
  const recentIds = recent.map((r) => r.id).filter(Boolean);
  let catText = cat.text;
  if (placedIds.length && catText) {
    catText = catText.split("\n").filter((line) => {
      const mm = line.match(/^- \[([\w.\-]+)\]/);
      return !(mm && placedIds.includes(mm[1]));
    }).join("\n");
  }
  if (recentIds.length && catText) {
    const filtered = catText.split("\n").filter((line) => {
      const mm = line.match(/^- \[([\w.\-]+)\]/);
      return !(mm && recentIds.includes(mm[1]));
    }).join("\n");
    if (/^- \[/m.test(filtered)) catText = filtered;
  }

  // Тип пэйоффа дописываем в строку каталога скобками после [id]. Без этого правило
  // «типы не повторяются» невыполнимо: «CALL 100 · Лукойл» и «Защита капитала ·
  // Лукойл» для модели просто два названия. Отсюда же тип читает morningLint.
  const typeOf = new Map();
  for (const p of cat.instr || []) if (p && p.id) typeOf.set(p.id, FI_TYPE_LABEL[p.type] || "структурный продукт");
  for (const o of cat.offers || []) if (o && o.id) typeOf.set(o.id, FI_TYPE_LABEL.primary);
  if (catText) {
    catText = catText.split("\n").map((line) => {
      const mm = line.match(/^- \[([\w.\-]+)\] /);
      return mm && typeOf.has(mm[1]) ? mm[0] + "(" + typeOf.get(mm[1]) + ") " + line.slice(mm[0].length) : line;
    }).join("\n");
  }

  const system = MORNING_SYSTEM +
    (catText ? "\n\n=== АКТУАЛЬНЫЙ КАТАЛОГ (единственный источник продуктов и [id]) ===\n" + catText : "");
  const provider = env.POST_PROVIDER || env.CHAT_PROVIDER || "deepseek";

  // id → строка каталога. Из отфильтрованного каталога: недавние продукты для модели
  // не существуют. Сами строки нужны линту, чтобы сверять цифры в зацепках.
  const idSet = new Map();
  for (const l of catText.split("\n")) {
    const mm = l.match(/^- \[([\w.\-]+)\]/);
    if (mm) idSet.set(mm[1], l);
  }

  // До двух попыток: браку возвращаем конкретный список проблем — модель чинит сама.
  // Это надёжнее «жёстких правил» в промпте: правила она читает, а брак — исправляет.
  let messages = [{ role: "user", content: "СТАТЬЯ АНАЛИТИКА:\n\n" + article.slice(0, 12000) }];
  let parsed = null, problems = [], best = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    let raw = "";
    try {
      // temperature повыше: зацепки должны звучать живо. Факты это не расшатывает —
      // цифры новостей сверяются со статьёй, цифры продуктов — со строкой каталога.
      // Бюджет поднят под long: развёрнутые версии четырёх тем — это ещё ~950 токенов
      // (с Азией стало четыре блока, 08.09.2026: 2400 хватало на три). Со старыми 1400
      // ответ обрезался бы на середине, и ретрай жёг бы попытку.
      raw = await callLLM(provider, system, messages, env,
        { temperature: 0.6, maxTokens: attempt ? 4400 : 3000, model: env.POST_MODEL, json: true });
    } catch (e) {
      // обрезка по max_tokens — единственная ошибка, которую лечит ретрай: даём больший
      // бюджет и просим короче (без этого фидбек «верни JSON» бил мимо настоящей причины)
      if (attempt === 0 && /upstream_length/.test(String((e && e.message) || e))) {
        messages = messages.concat([{ role: "user",
          content: "Твой прошлый ответ обрезался лимитом. Сократи text каждого блока до 250 знаков, hook — до 120, и верни JSON целиком." }]);
        continue;
      }
      if (best) break;                          // первая попытка была пригодной — берём её
      throw e;
    }
    parsed = parseMorningJson(raw);
    problems = morningLint(parsed, idSet, article);
    // помним лучшую попытку: вторая может выйти ХУЖЕ первой или вовсе не распарситься
    if (parsed && (!best || problems.length < best.problems.length)) best = { parsed, problems };
    if (!problems.length) break;
    if (attempt === 0) {
      messages = messages.concat([
        { role: "assistant", content: raw || "{}" },   // пустой content ломал бы ретрай-диалог
        { role: "user", content: "Брак. Исправь и верни JSON ЦЕЛИКОМ по той же схеме:\n- " + problems.join("\n- ") },
      ]);
    }
  }
  if (best) { parsed = best.parsed; problems = best.problems; }
  if (!parsed || !Array.isArray(parsed.news) || !Array.isArray(parsed.products)) {
    throw new Error("модель не вернула валидный JSON после двух попыток");
  }

  // Флаг ставим ПО СЛОТУ схемы (мир/США/Азия/РФ) — перепутанные флаги рендер чинит сам;
  // блоки-заглушки «тема не покрыта» отфильтровываем: их в посте быть не должно.
  const blocks = parsed.news.slice(0, MORNING_FLAGS.length)
    .map((b, i) => (b && typeof b.title === "string" && b.title.trim() && typeof b.text === "string" && b.text.trim())
      ? { flag: MORNING_FLAGS[i], title: b.title.trim().replace(/\.$/, ""), text: b.text.trim(),
          long: morningLong(b), stub: isMorningStub(b) }
      : null)
    .filter((b) => b && !b.stub);
  if (!blocks.length) throw new Error("статья не покрывает ни одной из тем поста");

  const ideas = [];
  const usedTypes = new Map();      // тип пэйоффа → сколько раз уже взят
  let collision = 0;                // израсходовано ли единственное допустимое совпадение
  for (const pr of parsed.products.slice(0, 5)) {
    if (!pr || typeof pr.id !== "string" || typeof pr.hook !== "string" || !pr.hook.trim()) continue;
    // жёстко: только id из отфильтрованного каталога (запрет недавних) и без дублей
    if (!idSet.has(pr.id) || ideas.some((x) => x.id === pr.id)) continue;
    // Правило типов держим и кодом: линт с ретраем модель обычно исправляет, но если
    // она настояла на трёх варрантах — режем здесь, иначе правило держится на честном
    // слове. Пропущенную позицию добираем ниже продуктом нового типа.
    const ty = typeOf.get(pr.id) || "";
    if (ty) {
      const n = usedTypes.get(ty) || 0;
      if (n >= 1) { if (collision >= 1) continue; collision++; }
      usedTypes.set(ty, n + 1);
    }
    const off = (cat.offers || []).find((o) => o.id === pr.id);
    const ins = (cat.instr || []).find((p) => p.id === pr.id);
    const head = typeof pr.headline === "string" ? pr.headline.trim() : "";
    const it = { id: pr.id, head, body: pr.hook.trim() };
    if (off) ideas.push({ ...it, prodUrl: withUtm(base + "offerings.html#" + off.id, "morning"), prodName: off.name });
    else if (ins) ideas.push({ ...it, prodUrl: withUtm(base + "instrument.html?id=" + ins.id, "morning"), prodName: ins.name });
  }
  if (ideas.length < 2) throw new Error("модель не подобрала продукты из каталога");

  // Добор до пяти, если модель дала меньше или её выбор порезало правилом типов.
  // Берём только НОВЫЕ типы и подставляем нейтральную фразу без цифр: код не знает
  // темы дня, а выдуманная цифра в посте — худшее, что может случиться.
  const filled = [];
  if (ideas.length < 5) {
    const pool = (cat.instr || []).filter((p) => p && p.id)
      .map((p) => ({ id: p.id, name: p.name || p.id, url: withUtm(base + "instrument.html?id=" + p.id, "morning") }))
      .concat((cat.offers || []).filter((o) => o && o.id)
        .map((o) => ({ id: o.id, name: o.name || o.id, url: withUtm(base + "offerings.html#" + o.id, "morning") })));
    for (const r of pool) {
      if (ideas.length >= 5) break;
      if (!idSet.has(r.id) || ideas.some((x) => x.id === r.id)) continue;
      const ty = typeOf.get(r.id) || "";
      if (!ty || usedTypes.has(ty)) continue;
      usedTypes.set(ty, 1);
      ideas.push({ id: r.id, head: "", body: MORNING_HOOK_FALLBACK, prodUrl: r.url, prodName: r.name, fill: true });
      filled.push(r.name);
    }
  }

  // Секция «На размещении»: название, лид со страницы выпуска и ссылка. Текст берём из
  // data/offerings.js как есть, модель его не пишет — это опубликованная формулировка,
  // и выдумать в ней цифру нечем. lead есть у выпусков с лендингом, у остальных — teaser.
  // Цену в пост не ставим: её сейлз меняет в течение дня (поле today), за ней — по ссылке.
  const placed = placements.map((o) => ({
    id: o.id, name: o.name || o.id,
    text: String(o.lead || o.teaser || "").trim(),
    today: !!(o.today && o.today.price != null),
    url: withUtm(base + "offerings.html#" + o.id, "morning"),
  }));
  // Идеи для поста: размещения занимают свои места, идей остаётся 5 − размещения.
  // blocks уже без заглушек, так что флаг 🌏 в них = блок Азии в статье есть.
  const asiaIdea = blocks.some((b) => b.flag === "🌏")
    ? ideas.find((it) => MORNING_ASIA_RE.test(idSet.get(it.id) || "")) : null;
  const postIdeas = morningPostIdeas(ideas, 5 - placed.length, typeOf, asiaIdea ? asiaIdea.id : "");

  // Дедуп-память и отметка «сегодня пост собран» (для напоминалки в cron)
  if (env.POST_KV) {
    try {
      const fresh = ideas.map((it) => ({ id: it.id, name: it.prodName || "?",
        head: (it.head || it.body).replace(/\*\*/g, "").slice(0, 80) }));
      await env.POST_KV.put("history", JSON.stringify(fresh.concat(recent).slice(0, 15)));
      const d = mskDate();
      await env.POST_KV.put("morning:" + d.key, "1", { expirationTtl: 172800 });
      // Сжатые новости — в память для AI-консьержа на сайте (см. morningContext):
      // агент отвечает «что сегодня на рынке» по свежей аналитике, а не общими фразами.
      const newsText = blocks.map((b) => b.flag + " " + b.title + " — " + b.text).join("\n");
      await env.POST_KV.put("morning:latest", JSON.stringify({ d: d.key, h: d.human, news: newsText }),
        { expirationTtl: 259200 });
    } catch (e) { /* память необязательна */ }
  }
  // problems после ретрая — мягкие остатки: пост отправляем, сейлзу — предупреждение.
  // Flag-огрехи рендер уже починил по слоту — из предупреждения их убираем.
  const warn = problems.filter((s) => !/flag должен быть/.test(s));
  // Добор кодом виден в посте (нейтральная фраза вместо зацепки) — не молчим о нём
  if (filled.length) {
    warn.push("до пяти идей добрано кодом (" + filled.join(", ") +
      ") — модель не дала пять непересекающихся по типу, у этих позиций общая фраза без цифр" +
      // места в посте заняли размещения — добор виден только на сайте, искать его в посте незачем
      (postIdeas.some((it) => it.fill) ? "" : "; в пост они не вошли, только в подборку для сайта"));
  }
  return { blocks, ideas, placed, postIdeas, warn };
}

// Рыночный контекст для /chat: сжатый утренний обзор из KV, не старше 3 дней
// (выходные переживает, залежалый не подсовываем). Кэш 5 минут в изоляте — как каталог.
let MORNING_CTX = { at: 0, val: null };
async function morningContext(env) {
  const now = Date.now();
  if (now - MORNING_CTX.at < 5 * 60 * 1000) return MORNING_CTX.val;
  let val = null;
  if (env.POST_KV) {
    try {
      const raw = await env.POST_KV.get("morning:latest", "json");
      if (raw && raw.d && raw.news) {
        const age = (Date.parse(mskDate().key) - Date.parse(raw.d)) / 86400000;
        if (age >= 0 && age <= 3) val = { label: "утренний обзор от " + (raw.h || raw.d), news: raw.news };
      }
    } catch (e) { /* контекст необязателен */ }
  }
  MORNING_CTX = { at: now, val };
  return val;
}

// Готовый пост возвращается ТОМУ, КТО ПРИСЛАЛ статью (chatId) — сейлз сам публикует
// в канал, Руслан в цепочке не участвует. Без chatId (прямой вызов) — Руслану.
async function sendMorningDraft(env, article, chatId) {
  const to = chatId || env.ADMIN_CHAT_ID;
  if (!to) return;
  // Статью помним сутки: кнопка «🔁 Пересобрать» работает без повторной отправки текста
  if (env.POST_KV) {
    try { await env.POST_KV.put("morning:article:" + to, article, { expirationTtl: 86400 }); } catch (e) {}
  }
  let res;
  try {
    res = await generateMorning(env, article);
  } catch (e) {
    await tg(env, "sendMessage", { chat_id: to,
      text: "⚠️ Утренний пост не собрался: " + String((e && e.message) || e).slice(0, 200) +
            "\nПришлите статью ещё раз — попробую заново." });
    return;
  }
  // Новостной блок: тезис-заголовок ВНЕ цитаты («🌍 Мир хрупок»), текст — в <blockquote>
  // под ним. Модель отдаёт СТРУКТУРУ (JSON), вся вёрстка — здесь, кодом.
  const newsHtml = res.blocks.map((b) =>
    b.flag + " <b>" + esc(b.title) + "</b>\n<blockquote>" + postToTgHtml(b.text) + "</blockquote>"
  ).join("\n\n");

  // Продукт: свой заголовок жирным → зацепка → название-ссылка каптионом. Заголовок
  // продаёт, название только опознаёт — если заголовка нет, ссылка выходит наверх.
  // Всего позиций пять, нумерация сквозная: сначала выпуски «На размещении», за ними
  // «Торговые идеи» на оставшиеся места (решение Руслана 13.11.2026 — до этого сейлз
  // дописывал размещение руками шестой строкой). Нет открытых размещений — пять идей
  // без подзаголовков, как раньше.
  const nums = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣"];
  const placed = (res.placed || []).slice(0, 5);
  const placedLines = placed.map((o, i) =>
    nums[i] + " <b>" + esc(o.name) + "</b>\n" + (o.text ? esc(o.text) + "\n" : "") +
    '<a href="' + o.url + '">' + (o.today ? "Цена и объём на сегодня" : "Условия и документы") +
    " — на странице продукта →</a>");
  const shown = placed.length ? (res.postIdeas || res.ideas).slice(0, 5 - placed.length) : res.ideas.slice(0, 5);
  const lines = shown.map((it, i) => {
    const n = nums[placed.length + i];
    const link = '<a href="' + it.prodUrl + '">' + esc(it.prodName) + " →</a>";
    return it.head
      ? n + " <b>" + esc(it.head) + "</b>\n" + postToTgHtml(it.body) + "\n" + link
      : n + " " + link + "\n" + postToTgHtml(it.body);
  });
  const picksHtml = placed.length
    ? "📌 <b>На размещении</b>\n\n" + placedLines.join("\n\n") +
      "\n\n🎯 <b>Торговые идеи</b>\n\n" + lines.join("\n\n")
    : lines.join("\n\n");

  // Превью выключено: в подборке 5 продуктов, а карточка была бы одна — перекашивает
  // внимание к первому (пробовали, откатили по решению Руслана 04.08.2026).
  const preview = { is_disabled: true };

  const text = "☕️ <b>Утро на рынках</b> · " + esc(mskDate().human) + "\n\n" +
    newsHtml +
    "\n\n💡 <b>Что предложить клиенту сегодня</b>\n\n" + picksHtml +
    "\n\n<i>" + esc(POST_DISCLAIMER) + "</i>";
  // Готовый HTML поста — в KV: кнопка «📢 В канал» публикует его сервером с выключенным
  // превью. Копипаста превью НЕ выключает (клиент строит его заново) — потому и кнопка.
  if (env.POST_KV) {
    try { await env.POST_KV.put("morning:post:" + to, text, { expirationTtl: 86400 }); } catch (e) {}
  }
  // Тот же пост в виде данных для главной. Новости и продукты кладём ДВУМЯ
  // независимыми списками — ровно так их и собирает конвейер. Пары «новость №1 —
  // продукт №1» не существует, и на витрине её изображать нельзя.
  // Ссылка на полный разбор пока не проставляется: разборы заводятся руками.
  // На сайт уходят все ПЯТЬ идей модели, даже когда в посте часть мест заняли
  // размещения: у главной для выпусков своя колонка, а «Продукты дня» свёрстаны под пять.
  if (env.POST_KV) {
    const d = mskDate();
    // Разбор и короткая новость — из ОДНОГО блока: title общий, lead — короткая
    // версия, body — развёрнутая. Расходиться им негде, это один проход модели.
    const items = res.blocks.slice(0, MORNING_FLAGS.length).map((b) => ({
      id: d.key + "-" + (MORNING_SLOTS[b.flag] || "x"),
      date: d.key,
      rubric: MORNING_RUBRICS[b.flag] || "",
      title: b.title,
      lead: b.text,
      body: (b.long && b.long.length) ? b.long : [b.text],
    }));
    const siteNews = items.map((it) => ({
      rubric: it.rubric, title: it.title, body: it.lead,
      // заголовок новости на главной ведёт в свой разбор — адрес известен заранее
      link: "research.html?i=" + d.key + "#" + it.id,
    }));
    const siteProducts = res.ideas.slice(0, 5).map((it) => it && it.id).filter(Boolean);
    const issue = {
      id: d.key, date: d.key, label: d.human + " " + d.key.slice(0, 4),
      summary: items.map((it) => it.title).join(" · "),
      items,
      // те же пять продуктов, что и на главной, с зацепкой из поста
      products: res.ideas.slice(0, 5).map((it) => ({ id: it.id, why: it.body })),
    };
    // date — ключ ДАТЫ (mskDate().key). Поля .iso у mskDate нет: стояло оно, JSON.stringify
    // молча выбрасывал undefined, файл уезжал без даты, а главная без даты считает возраст
    // обзора неизвестным и прячет новости, оставляя одни продукты. Ровно так и вышло 17.08.
    const sitePayload = JSON.stringify({
      morning: { date: d.key, news: siteNews, products: siteProducts },
      research: issue,
    });
    try { await env.POST_KV.put("morning:site:" + to, sitePayload, { expirationTtl: 86400 }); } catch (e) {}
  }

  const buttons = [{ text: "🔁 Пересобрать", callback_data: "morn" }];
  if (env.CHANNEL_ID) buttons.push({ text: "📢 В канал", callback_data: "mpub" });
  // Публикация на витрину: коммит data/morning.js через GitHub API — тот же путь,
  // которым админка правит остальные data-файлы.
  if (env.GITHUB_TOKEN && env.GITHUB_REPO) buttons.push({ text: "🌐 На сайт", callback_data: "msite" });
  const resp = await tg(env, "sendMessage", { chat_id: to, text, parse_mode: "HTML",
    link_preview_options: preview,
    reply_markup: { inline_keyboard: [buttons] } });
  // Пост привязываем к КОНКРЕТНОМУ сообщению: иначе после «Пересобрать» кнопка «В канал»
  // на старом пузыре публиковала бы новейшую версию из общего ключа
  if (env.POST_KV) {
    try {
      const rj = await resp.json();
      const mid = rj && rj.ok && rj.result && rj.result.message_id;
      if (mid != null) {
        await env.POST_KV.put("morning:post:" + to + ":" + mid, text, { expirationTtl: 86400 });
        // Данные для сайта привязываем к тому же сообщению и по той же причине:
        // «На сайт» на старом пузыре не должна выкладывать пересобранную версию
        const sp = await env.POST_KV.get("morning:site:" + to);
        if (sp) await env.POST_KV.put("morning:site:" + to + ":" + mid, sp, { expirationTtl: 86400 });
      }
    } catch (e) { /* привязка — best effort, общий ключ уже записан */ }
  }
  if (res.warn.length) {
    await tg(env, "sendMessage", { chat_id: to, parse_mode: "HTML",
      text: "⚠️ <b>Проверьте перед публикацией</b> — модель не всё исправила даже со второй попытки:\n• " +
            res.warn.map(esc).join("\n• ") });
  }
}

// Cron (будни 10:00 МСК): статья уже пришла → молчим; нет → напоминаем сейлзам
// из ANALYST_CHAT_ID (они шлют статью); если список пуст — Руслану.
async function morningCron(env) {
  const targets = String(env.ANALYST_CHAT_ID || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!targets.length && env.ADMIN_CHAT_ID) targets.push(String(env.ADMIN_CHAT_ID));
  if (!targets.length) return;
  let done = null;
  if (env.POST_KV) { try { done = await env.POST_KV.get("morning:" + mskDate().key); } catch (e) {} }
  if (done) return;
  for (const id of targets) {
    await tg(env, "sendMessage", { chat_id: id,
      text: "☕️ Утренней статьи сегодня ещё не было. Пришлите текст обзора боту — соберу пост с продуктами." });
  }
}

// Markdown модели → Telegram HTML. Сначала экранируем весь текст (модель может вернуть
// случайные < > &), затем разворачиваем **жирный** и [текст](https://url) в теги.
function postToTgHtml(s) {
  let out = esc(String(s || "").trim());
  out = out.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>');
  return out;
}

async function generatePost(env, theme) {
  let cat = { text: "", instr: [], offers: [], ideas: [] };
  try { cat = await buildCatalog(env); } catch (e) { /* каталог необязателен, но лучше с ним */ }
  const base = (env.SITE_BASE || "https://invest.rumberg.ru/").replace(/\/?$/, "/");
  const group = env.TG_GROUP_URL || "https://t.me/+NHbVOoUI5IBkN2Uy";

  // Память последних идей (чтобы не повторяться). Хранится в KV-биндинге POST_KV;
  // если биндинга нет — просто работаем без дедупликации.
  let recent = [];
  if (env.POST_KV) {
    try { recent = (await env.POST_KV.get("history", "json")) || []; } catch (e) { recent = []; }
  }
  // Поддержка старого формата (строки) и нового (объекты {id,name,head}).
  recent = recent.map((r) => (typeof r === "string" ? { id: "", name: r, head: "" } : r));
  const recentIds = recent.map((r) => r.id).filter(Boolean);

  // Детерминированная дедупликация: убираем недавние продукты ПРЯМО из каталога —
  // тогда модель физически не сможет их выбрать (надёжнее, чем просить «не повторяй»).
  let catText = cat.text;
  if (recentIds.length && catText) {
    const filtered = catText.split("\n").filter((line) => {
      const mm = line.match(/^- \[([\w.\-]+)\]/);
      return !(mm && recentIds.includes(mm[1]));
    }).join("\n");
    if (/^- \[/m.test(filtered)) catText = filtered; // не оставляем каталог пустым
  }
  const avoid = recent.length
    ? "\n\n=== УЖЕ ПРЕДЛАГАЛИ НЕДАВНО (возьми ДРУГИЕ продукты и другие формулировки) ===\n" +
      recent.map((r) => "- " + (r.name || "?") + (r.head ? " — " + r.head : "")).join("\n")
    : "";

  const system = POST_SYSTEM +
    (catText ? "\n\n=== АКТУАЛЬНЫЙ КАТАЛОГ (единственный источник продуктов, цифр и идентификаторов [id]) ===\n" + catText : "") +
    avoid;
  const user = "Дай 5 коротких идей постов по правилам выше." +
    (theme ? " По возможности вокруг темы: " + theme + "." :
             " Сам выбери 5 разных продуктов из каталога и уместные обобщённые зацепки.");
  const provider = env.POST_PROVIDER || env.CHAT_PROVIDER || "deepseek";
  const raw = await callLLM(provider, system, [{ role: "user", content: user }], env,
    { temperature: 0.85, maxTokens: 1100, model: env.POST_MODEL });

  // Разбираем ответ на блоки «[id] + текст». Ссылку строим сами по id — не полагаемся
  // на модель (она ссылки часто игнорирует/выдумывает).
  const ideas = [];
  const re = /\[([\w.\-]+)\]\s*([\s\S]*?)(?=\n\s*\[[\w.\-]+\]|$)/g;
  let m;
  while ((m = re.exec(raw || "")) !== null) {
    const id = m[1];
    const body = (m[2] || "").trim();
    if (!body) continue;
    let prodUrl = "", prodName = "";
    const off = (cat.offers || []).find((o) => o.id === id);
    const ins = (cat.instr || []).find((p) => p.id === id);
    if (off) { prodUrl = withUtm(base + "offerings.html#" + off.id, "fi"); prodName = off.name; }
    else if (ins) { prodUrl = withUtm(base + "instrument.html?id=" + ins.id, "fi"); prodName = ins.name; }
    ideas.push({ id, body, prodUrl, prodName });
  }
  // Фолбэк: модель не разметила [id] — отдаём весь текст одной идеей без ссылки.
  if (!ideas.length && raw && raw.trim()) ideas.push({ body: raw.trim(), prodUrl: "", prodName: "" });

  // Записываем свежие идеи в память (последние ~9 = ≈3 запуска), чтобы не повторяться.
  if (env.POST_KV && ideas.length) {
    try {
      const fresh = ideas.map((it) => ({
        id: it.id || "",
        name: it.prodName || "?",
        head: ((it.body.split("\n")[0] || "").replace(/\*\*/g, "").trim()).slice(0, 80),
      }));
      await env.POST_KV.put("history", JSON.stringify(fresh.concat(recent).slice(0, 15)));
    } catch (e) { /* память необязательна */ }
  }
  return { ideas, group };
}

async function sendPostDraft(env, theme) {
  if (!env.ADMIN_CHAT_ID) return;
  let res;
  try {
    res = await generatePost(env, theme);
  } catch (e) {
    await tg(env, "sendMessage", { chat_id: env.ADMIN_CHAT_ID,
      text: "⚠️ Не удалось сгенерировать идеи: " + String((e && e.message) || e).slice(0, 200) });
    return;
  }
  if (!res || !res.ideas.length) {
    await tg(env, "sendMessage", { chat_id: env.ADMIN_CHAT_ID, text: "⚠️ Пустой ответ модели, идеи не сформированы." });
    return;
  }
  const provider = env.POST_PROVIDER || env.CHAT_PROVIDER || "deepseek";
  const nums = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣"];
  const blocks = res.ideas.map((it, i) => {
    let b = (nums[i] || (i + 1) + ".") + " " + postToTgHtml(it.body);
    if (it.prodUrl) b += '\n🔗 <a href="' + it.prodUrl + '">' + esc(it.prodName || "Смотреть на сайте") + "</a>";
    return b;
  });
  const memWarn = env.POST_KV ? "" : "\n\n⚠️ <i>Память не подключена (KV POST_KV) — идеи могут повторяться.</i>";
  const text = "📝 <b>Идеи для канала</b> (" + res.ideas.length + ") · " + esc(provider) + " · выбери и опубликуй\n\n" +
    blocks.join("\n\n") +
    '\n\n💬 <a href="' + res.group + '">Telegram-группа</a>' +
    "\n\n<i>" + esc(POST_DISCLAIMER) + "</i>" + memWarn;
  await tg(env, "sendMessage", { chat_id: env.ADMIN_CHAT_ID, text, parse_mode: "HTML", disable_web_page_preview: true });
}

// ============================================================================
// Пост для финансовых институтов (/fi): 5 непересекающихся продуктов
// ============================================================================
// Чем отличается от «5 идей» и утреннего поста: аудитория — банки, брокеры, УК,
// НПФ; тон деловой, без эмодзи-заголовков и продающих зацепок. Пост — ТИЗЕР
// (решение 10.08.2026): название-ссылка и одна фраза «какой риск берётся», без
// строки параметров — за цифрами читатель идёт на сайт. Параметры при этом
// собраны кодом из объекта продукта (fiSpec/fiSpecOffer) и живут в КАТАЛОГЕ для
// модели, они же — эталон сверки: fiLint проверяет каждое число фразы по
// параметрам именно этого продукта, выдумать цифру модель не может. Фраза
// забракована — её заменяет типовой фолбэк, продукт из подборки не выпадает.

const FI_TYPE_LABEL = {
  warrant: "варрант", discount: "дисконтная облигация", protection: "защита капитала",
  autocall: "автоколл", revconv: "реверс-конвертибл", booster: "бустер", primary: "биржевой выпуск",
  digital: "купонный варрант",
};

// «12.5» → «12,5»: в посте по-русски, и заодно срезает хвосты float-арифметики
const fiNum = (n) => String(Math.round(Number(n) * 100) / 100).replace(".", ",");
const fiMoney = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

// Запасная фраза по типу — когда модель не дала пригодной (брак дважды, выдуманные
// числа): фраза теперь единственный текст под ссылкой, голая ссылка выглядит обрывком.
// Механика типа без конкретных цифр — соврать нечем.
const FI_WHY_FALLBACK = {
  warrant: "Участие в росте базового актива; риск ограничен уплаченной премией.",
  discount: "Покупка ниже номинала с погашением по 100% — кредитный риск эмитента в чистом виде.",
  protection: "Защита капитала с участием в росте базового актива.",
  autocall: "Регулярный купон при умеренных просадках корзины; автоотзыв закрывает позицию досрочно.",
  revconv: "Повышенный безусловный купон в обмен на риск по базовому активу ниже страйка.",
  digital: "Фиксированная выплата при уровне базового актива не ниже страйка; риск ограничен премией.",
  booster: "Ускоренное участие в росте в заданном диапазоне; при снижении — динамика самой бумаги.",
  primary: "Биржевой выпуск: покупается в стакане, как обычная облигация.",
};
const fiHas = (name, part) => String(name || "").toLowerCase().includes(String(part || "").toLowerCase());
// «·» — разделитель параметров в строке, поэтому внутри самого параметра его быть не
// должно: «Биржа · стакан» из данных иначе читается как два отдельных параметра.
const fiFlat = (s) => String(s == null ? "" : s).replace(/\s*·\s*/g, ", ").trim();

// Режим корзины продукта доски — то же правило, что S.basketOf в data/lib.js:
// поле basketMode, а без него слово «среднее» в названии; автоколл — только worst-of.
const BASKET_AVG_RE = /(^|[^а-яё])средн(ее|яя|ей|ему|юю|ий|его|ем)([^а-яё]|$)/i;
function basketAvg(p) {
  if (!p || p.type === "autocall" || !Array.isArray(p.basket) || p.basket.length < 2) return false;
  return p.basketMode === "avg" || (p.basketMode == null && BASKET_AVG_RE.test(String(p.name || "")));
}
function basketWeights(p) {
  const w = Array.isArray(p.basketW) && p.basketW.length === p.basket.length ? p.basketW : null;
  if (!w || w.every((x) => x === w[0])) return "равные веса";
  return p.basket.map((t, i) => t + " " + w[i] + "%").join(", ");
}
function basketNote(p) {
  if (!p || p.type === "autocall" || !Array.isArray(p.basket) || p.basket.length < 2) return "";
  return basketAvg(p)
    ? "корзина " + p.basket.join("/") + " ПО СРЕДНЕЙ: выплата по среднему изменению бумаг (" + basketWeights(p) + "), не по худшей"
    : "корзина " + p.basket.join("/") + " WORST-OF: все условия по худшей бумаге";
}
function basketSpec(p) {
  if (!Array.isArray(p.basket) || p.basket.length < 2) return null;
  return basketAvg(p) ? "среднее по корзине из " + p.basket.length + " (" + basketWeights(p) + ")" : "worst-of " + p.basket.length;
}

// Параметры продукта доски — то же, что в паспорте на сайте, но одной строкой.
// Состав подобран под ФИ: не «за что платит инвестор», а чем ограничен риск.
function fiSpec(p) {
  const s = [], K = p.strike, K2 = p.strike2;
  if (p.type === "warrant") {
    s.push(p.structure === "cs" ? "колл-спред" : "CALL-варрант");
    if (p.quote != null) s.push("премия " + fiNum(p.quote) + "% номинала");
    if (K != null) s.push("страйк " + fiNum(K) + "%" + (K2 ? ", потолок " + fiNum(K2) + "%" : ""));
    if (K != null && K2) s.push("выплата не выше " + fiNum(K2 - K) + "% номинала");
    if (K != null && p.quote != null) s.push("безубыток " + fiNum(K + p.quote) + "%");
    if (basketSpec(p)) s.push(basketSpec(p));
  } else if (p.type === "discount") {
    if (p.quote != null) s.push("вход " + fiNum(p.quote) + "% номинала");
    s.push("погашение 100%", "без купонов");
  } else if (p.type === "protection") {
    s.push("вход 100% номинала");
    s.push("защита " + fiNum(p.protectionPct != null ? p.protectionPct : 100) + "%");
    s.push("участие " + fiNum(Math.round((p.participation || 1) * 100)) + "%" +
      (K > 100 ? " выше " + fiNum(K) + "%" : ""));
    if (basketSpec(p)) s.push(basketSpec(p));
  } else if (p.type === "autocall") {
    s.push("вход 100% номинала");
    if (p.couponPa != null) s.push("купон " + fiNum(p.couponPa) + "% годовых");
    if (p.couponBarrier != null) s.push("барьер купона " + fiNum(p.couponBarrier) + "%");
    if (p.callBarrier != null) s.push("автоотзыв " + fiNum(p.callBarrier) + "%");
    if (p.protectionPct != null) s.push("защита " + fiNum(p.protectionPct) + "%");
    if (Array.isArray(p.basket) && p.basket.length) s.push("worst-of " + p.basket.length);
  } else if (p.type === "revconv") {
    s.push("вход 100% номинала");
    if (p.couponPa != null) s.push("купон " + fiNum(p.couponPa) + "% годовых, безусловный");
    s.push("страйк " + fiNum(p.strike != null ? p.strike : 100) + "%");
    s.push("тело 100% при активе не ниже страйка");
    s.push("ниже страйка — по перформансу от страйка");
    if (basketSpec(p)) s.push(basketSpec(p));
  } else if (p.type === "digital") {
    if (p.quote != null) s.push("премия " + fiNum(p.quote) + "% номинала");
    if (p.digitalPct != null) s.push("выплата " + fiNum(p.digitalPct) + "% номинала, фиксированная");
    s.push("порог " + fiNum(K != null ? K : 100) + "%");
    s.push("ниже порога выплаты нет");
    if (basketSpec(p)) s.push(basketSpec(p));
  } else if (p.type === "booster") {
    s.push("вход 100% номинала");
    if (p.ku != null && K != null && K2 != null) {
      s.push("коэффициент " + fiNum(p.ku) + "% в диапазоне " + fiNum(K) + "–" + fiNum(K2) + "%");
      s.push("максимум " + fiNum(K + (p.ku / 100) * (K2 - K)) + "% номинала");
    }
    if (K != null) s.push("ниже " + fiNum(K) + "% — как базовый актив");
  }
  return s;
}

// Первичка/биржевые выпуски: цену входа НЕ додумываем — у торгующегося выпуска она
// рыночная, а у размещаемого её в данных может не быть. Берём только то, что есть.
function fiSpecOffer(o) {
  const s = [];
  if (o.kind) s.push(fiFlat(o.kind));
  if (o.price != null) s.push("цена " + fiNum(o.price) + "% номинала");
  if (o.participation && !/участ/i.test(String(o.kind || ""))) s.push("участие " + fiFlat(o.participation));
  if (o.nominal != null) s.push("номинал " + fiMoney(o.nominal) + " ₽");
  if (o.isin) s.push("ISIN " + o.isin);
  if (o.venue) s.push(fiFlat(o.venue));
  if (o.statusLabel) s.push(fiFlat(o.statusLabel));
  return s;
}

// Каталог доски + первичка в едином виде: три оси непересечения (тип, класс актива,
// базовый актив), готовая строка параметров и ссылка. Одни и те же записи уходят
// и в промпт, и в рендер — значит, модель видит ровно те цифры, что будут в посте.
function fiPool(cat, base) {
  const out = [];
  const add = (r) => {
    const bits = [];
    // Актив пишем, только если названия недостаточно. Сравниваем без тикера в скобках:
    // «Защита капитала · S&P 500» и «S&P 500 (SPY)» — это одно и то же, повтор лишний.
    const bare = String(r.under || "").replace(/\s*\([^)]*\)\s*$/, "").trim();
    if (r.under && !fiHas(r.name, bare)) bits.push(fiFlat(r.under));
    bits.push.apply(bits, r.spec);
    if (r.tenor && !fiHas(r.name, r.tenor)) bits.push("срок " + r.tenor);
    if (r.ccy) bits.push(fiFlat(r.ccy));
    r.specText = bits.filter(Boolean).join(" · ");
    if (r.specText) out.push(r);
  };
  for (const p of cat.instr || []) {
    if (!p || !p.id) continue;
    // расчёты в рублях при валютном номинале — для ФИ это первый вопрос
    const ccy = p.settle && p.settle !== p.currency
      ? p.currency + ", расчёты в " + (p.settle === "RUB" ? "₽" : p.settle)
      : (p.currency && p.currency !== "RUB" ? p.currency : "");
    add({
      id: p.id, name: p.name || p.id, type: p.type || "warrant",
      typeLabel: FI_TYPE_LABEL[p.type] || "структурный продукт",
      cls: p.cls || "Прочее", under: p.underlying || "", tenor: p.tenor || "",
      ccy, spec: fiSpec(p),
      url: base + "instrument.html?id=" + p.id,
    });
  }
  for (const o of cat.offers || []) {
    if (!o || !o.id) continue;
    // Биржевые выпуски — свой класс: бумага в стакане не конкурирует с внебиржевой
    // структурой на тот же актив, но и дублировать её в подборке незачем.
    add({
      id: o.id, name: o.name || o.id, type: "primary", typeLabel: "биржевой выпуск",
      cls: "Биржевые выпуски", under: o.reference || "", tenor: o.tenor || "",
      ccy: o.fx || "", spec: fiSpecOffer(o),
      url: base + "offerings.html#" + o.id,
    });
  }
  return out;
}

const fiKey = (r) => String(r.under || r.name).toLowerCase();

// Существует ли вообще пятёрка без пересечений по типу/классу/активу — и какая.
// Перебор с возвратом: пул ~50 позиций, глубина 5, отсечка по трём осям — мгновенно.
// Нужен дважды: проверить, что каталог после дедупа ещё собирается, и как запасной
// вариант, если модель дважды промахнулась мимо правил (пост уйдёт в любом случае).
function fiPick(list) {
  const res = [], used = { type: new Set(), cls: new Set(), under: new Set() };
  const go = (from) => {
    if (res.length === 5) return true;
    for (let j = from; j < list.length; j++) {
      const r = list[j];
      if (used.type.has(r.type) || used.cls.has(r.cls) || used.under.has(fiKey(r))) continue;
      used.type.add(r.type); used.cls.add(r.cls); used.under.add(fiKey(r)); res.push(r);
      if (go(j + 1)) return true;
      res.pop(); used.type.delete(r.type); used.cls.delete(r.cls); used.under.delete(fiKey(r));
    }
    return false;
  };
  return go(0) ? res.slice() : null;
}

// Дополнить УЖЕ выбранные позиции до пяти. Жадный добор здесь заводил в тупик:
// типов всего шесть, и редкие (бустер, биржевой выпуск, дисконт, автоколл) заперты
// каждый в своём классе активов. Замер 21.08.2026 на каталоге из 107 позиций:
// 90 позиций из 107 в одиночку делают пятёрку недостижимой, 57% допустимых пар —
// тоже. То есть отказ «не удалось собрать 5» возникал при живом каталоге, в котором
// пятёрка есть. Перебор с возвратом находит её, если она существует.
function fiComplete(prefix, list) {
  const used = { type: new Set(), cls: new Set(), under: new Set() };
  for (const r of prefix) { used.type.add(r.type); used.cls.add(r.cls); used.under.add(fiKey(r)); }
  const res = prefix.slice();
  const go = (from) => {
    if (res.length === 5) return true;
    for (let j = from; j < list.length; j++) {
      const r = list[j];
      if (used.type.has(r.type) || used.cls.has(r.cls) || used.under.has(fiKey(r))) continue;
      used.type.add(r.type); used.cls.add(r.cls); used.under.add(fiKey(r)); res.push(r);
      if (go(j + 1)) return true;
      res.pop(); used.type.delete(r.type); used.cls.delete(r.cls); used.under.delete(fiKey(r));
    }
    return false;
  };
  return go(0) ? res : null;
}

// Числа во фразе модели, которых нет в параметрах продукта. В отличие от утреннего
// поста проверяем ЛЮБЫЕ числа, а не только трёхзначные: перепутать 68% и 80% в цене
// входа опаснее всего, а оба коротких.
function fiAlienNumbers(text, src) {
  const norm = (s) => String(s).replace(/\./g, ",").replace(/(\d)[  ]+(?=\d)/g, "$1");
  const s = norm(src), out = [];
  for (const m of norm(text).matchAll(/\d+(?:,\d+)?/g)) if (!s.includes(m[0])) out.push(m[0]);
  return [...new Set(out)];
}

const FI_SYSTEM = `Ты — аналитик компании Rumberg. Готовишь короткую подборку структурных продуктов для ФИНАНСОВЫХ ИНСТИТУТОВ: банки, брокеры, управляющие компании, НПФ. Читатель — профессионал. Ему нужны структура и параметры, а не продающие лозунги.

Ответь ОДНИМ валидным JSON-объектом без текста вокруг, строго по схеме:
{"products":[
  {"id":"<id из каталога>","why":"<одна фраза до 110 знаков: какой риск берёт на себя инвестор и под какую задачу бумага>"},
  ... ровно 5 объектов
]}

ЖЁСТКИЕ ПРАВИЛА (нарушение = брак):
- Ровно 5 продуктов, и они НЕ ПЕРЕСЕКАЮТСЯ между собой: у всех пяти РАЗНЫЙ тип, РАЗНЫЙ класс актива и РАЗНЫЙ базовый актив. Два варранта, две бумаги на ОФЗ или два продукта на акции США в одной подборке — брак. Тип и класс указаны в начале каждой строки каталога.
- id бери ТОЛЬКО из [квадратных скобок] в каталоге.
- why — одна фраза без воды и без эпитетов («уникальный», «интересный», «отличный»). По сути: какой риск берётся и для какой задачи бумага годится. Без эмодзи, без восклицаний, без обращения к читателю.
- В посте под названием-ссылкой будет ТОЛЬКО твоя фраза: параметры система не печатает, за деталями читатель идёт по ссылке. Поэтому не пересказывай параметры списком — максимум ОДНА ключевая цифра (защита, купон или участие), и она обязана быть в строке каталога ИМЕННО этого продукта.
- Ты НЕ знаешь свежих новостей, курсов и решений ЦБ. Не ссылайся на события и не описывай состояние рынка.
- Запрещено: обещания доходности, формулировки «X% годовых» как доходности, слова «нота», «гарантированный», «надёжный», индивидуальные инвестрекомендации, внутренние id и календарные даты.
- Дисклеймер не добавляй — его добавит система.

Пример ФОРМЫ и ТОНА (содержание всегда из каталога):
{"products":[{"id":"AAA-1","why":"Кредитный риск госкорпорации без процентного риска купона — для портфеля под фиксированный горизонт."},{"id":"BBB-2","why":"Ограниченный премией риск на длинную дюрацию: убыток известен заранее, рост не ограничен."}]}`;

function fiLint(p, byId) {
  if (!p || typeof p !== "object") return ["ответ не является JSON-объектом — верни один объект по схеме"];
  const probs = [];
  const arr = Array.isArray(p.products) ? p.products : [];
  if (arr.length !== 5) probs.push("в products должно быть ровно 5 позиций (сейчас " + arr.length + ")");
  const seenId = new Set(), byType = new Map(), byCls = new Map(), byUnder = new Map();
  arr.slice(0, 5).forEach((it, i) => {
    const n = "products[" + (i + 1) + "]";
    if (!it || typeof it.id !== "string" || typeof it.why !== "string" || !it.why.trim()) {
      probs.push(n + ": нужны id и why"); return;
    }
    const r = byId.get(it.id);
    if (!r) { probs.push(n + ": id «" + it.id + "» нет в каталоге — возьми id из [скобок]"); return; }
    if (seenId.has(it.id)) probs.push(n + ": продукт повторяется — нужны 5 разных");
    seenId.add(it.id);
    // три оси непересечения: сообщаем, ЧЕМ именно занято — модель чинит адресно
    if (byType.has(r.type)) probs.push(n + ": тип «" + r.typeLabel + "» уже занят продуктом «" + byType.get(r.type) + "» — возьми продукт другого типа");
    else byType.set(r.type, r.name);
    if (byCls.has(r.cls)) probs.push(n + ": класс актива «" + r.cls + "» уже занят продуктом «" + byCls.get(r.cls) + "» — возьми другой класс");
    else byCls.set(r.cls, r.name);
    if (byUnder.has(fiKey(r))) probs.push(n + ": базовый актив «" + (r.under || r.name) + "» уже занят продуктом «" + byUnder.get(fiKey(r)) + "» — возьми другой актив");
    else byUnder.set(fiKey(r), r.name);

    const why = it.why.trim();
    if (why.length > 130) probs.push(n + ": why длиннее 110 знаков (" + why.length + ") — сожми до одной фразы");
    // Границу слова у «нота» ставим кириллическими lookaround-ами: \b считает буквой
    // только латиницу, поэтому /нота\b/ по русскому тексту НЕ срабатывает.
    const bad = why.match(/(?<![а-яё])нот[ауыеой]?(?![а-яё])|гарантирован|надёжн|надежн|% годовых|доходность/i);
    if (bad) probs.push(n + ": формулировка «" + bad[0] + "» в why запрещена — перепиши фразу без неё");
    if (/\p{Extended_Pictographic}|!/u.test(why)) probs.push(n + ": в why эмодзи или восклицательный знак — тон должен быть деловым");
    const alien = fiAlienNumbers(why, r.name + " · " + r.specText);
    if (alien.length) probs.push(n + ": чисел " + alien.join(", ") + " нет в параметрах этого продукта — числа можно брать только из строки каталога ИМЕННО этого продукта");
    // фраза — единственный текст поста: перечисление цифр превращает её обратно
    // в строку параметров, которую мы из поста убрали
    const digits = why.match(/\d+(?:[.,]\d+)?/g) || [];
    if (digits.length > 2) probs.push(n + ": во фразе " + digits.length + " чисел — это пересказ параметров, оставь одну ключевую цифру");
  });
  return probs;
}

async function generateFi(env, theme) {
  const cat = await buildCatalog(env);
  const base = (env.SITE_BASE || "https://invest.rumberg.ru/").replace(/\/?$/, "/");
  const pool = fiPool(cat, base);
  if (!fiPick(pool)) throw new Error("в каталоге не набирается 5 непересекающихся продуктов");

  // Память своя (fi:history), не общая с каналом агентов: аудитории разные, один и тот
  // же продукт может уйти и туда, и туда. Дедуп нужен только между подборками для ФИ.
  let recent = [];
  if (env.POST_KV) { try { recent = (await env.POST_KV.get("fi:history", "json")) || []; } catch (e) { recent = []; } }
  const recentIds = recent.map((r) => r && r.id).filter(Boolean);
  // Недавние вычёркиваем ЖЁСТКО — но только пока остаток каталога ещё собирается
  // в пятёрку по всем трём осям, иначе подборка не соберётся вовсе.
  let avail = pool.filter((r) => !recentIds.includes(r.id));
  if (!fiPick(avail)) avail = pool;

  const byId = new Map(avail.map((r) => [r.id, r]));
  const catText = avail.map((r) => "- [" + r.id + "] тип: " + r.typeLabel + " · класс: " + r.cls +
    " · " + r.name + " · " + r.specText).join("\n");
  const system = FI_SYSTEM + "\n\n=== КАТАЛОГ (единственный источник продуктов, цифр и [id]) ===\n" + catText;
  const user = "Собери подборку из 5 непересекающихся продуктов по правилам выше." +
    (theme ? " По возможности вокруг темы: " + theme + "." : "");
  const provider = env.POST_PROVIDER || env.CHAT_PROVIDER || "deepseek";

  // Две попытки: браку возвращаем список проблем — модель чинит адресно. Как в
  // утреннем конвейере, помним лучшую попытку: вторая бывает хуже первой.
  let messages = [{ role: "user", content: user }];
  let parsed = null, problems = [], best = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    let raw = "";
    try {
      raw = await callLLM(provider, system, messages, env,
        { temperature: 0.5, maxTokens: attempt ? 1600 : 900, model: env.POST_MODEL, json: true });
    } catch (e) {
      if (attempt === 0 && /upstream_length/.test(String((e && e.message) || e))) {
        messages = messages.concat([{ role: "user",
          content: "Твой прошлый ответ обрезался лимитом. Сократи why до 90 знаков и верни JSON целиком." }]);
        continue;
      }
      if (best) break;
      throw e;
    }
    parsed = parseMorningJson(raw);
    problems = fiLint(parsed, byId);
    if (parsed && (!best || problems.length < best.problems.length)) best = { parsed, problems };
    if (!problems.length) break;
    if (attempt === 0) {
      messages = messages.concat([
        { role: "assistant", content: raw || "{}" },
        { role: "user", content: "Брак. Исправь и верни JSON ЦЕЛИКОМ по той же схеме:\n- " + problems.join("\n- ") },
      ]);
    }
  }
  if (best) { parsed = best.parsed; problems = best.problems; }

  // Собираем пятёрку, отбрасывая позиции, которые нарушают непересечение: лучше
  // взять недостающие кодом, чем выпустить подборку с двумя варрантами на ОФЗ.
  const items = [], used = { type: new Set(), cls: new Set(), under: new Set() };
  for (const pr of (parsed && Array.isArray(parsed.products) ? parsed.products : [])) {
    if (items.length === 5) break;
    if (!pr || typeof pr.id !== "string") continue;
    const r = byId.get(pr.id);
    if (!r || used.type.has(r.type) || used.cls.has(r.cls) || used.under.has(fiKey(r))) continue;
    const why = typeof pr.why === "string" ? pr.why.trim() : "";
    // фразу с выдуманным числом не чиним — заменяем типовым фолбэком: фраза теперь
    // единственный текст под ссылкой, пустой блок выглядит обрывком
    const clean = why && !fiAlienNumbers(why, r.name + " · " + r.specText).length ? why : "";
    used.type.add(r.type); used.cls.add(r.cls); used.under.add(fiKey(r));
    items.push({ ...r, why: clean || FI_WHY_FALLBACK[r.type] || "" });
  }
  // Добор кодом: продукты в подборке важнее комментария к ним. Дополняем перебором,
  // а не жадно. Если выбор модели загнал в тупик — снимаем её последние позиции по
  // одной (первые в ответе она считает лучшими) и пробуем снова; в крайнем случае
  // берём пятёрку целиком кодом. Подборка должна уйти всегда, когда она существует.
  let filled = items.length === 5 ? items : null;
  const kept = items.slice();
  for (let drop = 0; !filled && drop <= kept.length; drop++) {
    filled = fiComplete(kept.slice(0, kept.length - drop), avail);
  }
  if (!filled) filled = fiPick(avail);
  if (!filled || filled.length < 5) throw new Error("не удалось собрать 5 непересекающихся продуктов");
  // Фразы модели сохраняем у тех позиций, которые она сама и выбрала.
  const whyById = new Map(items.map((r) => [r.id, r.why]));
  const out = filled.map((r) => ({ ...r, why: whyById.get(r.id) || FI_WHY_FALLBACK[r.type] || "" }));
  const added = out.length - out.filter((r) => whyById.has(r.id)).length;
  // Честно сообщаем сейлзу, сколько позиций подставил код: у них типовая фраза
  // вместо авторской, и это видно в посте. Молча подменять — обманывать читателя.
  if (added > 0) {
    problems = problems.concat([
      "позиций подставлено кодом: " + added + " (у них общая фраза; модель не дала пятёрку без пересечений)",
    ]);
  }
  items.length = 0;
  items.push.apply(items, out);

  if (env.POST_KV) {
    try {
      const fresh = items.map((r) => ({ id: r.id, name: r.name }));
      await env.POST_KV.put("fi:history", JSON.stringify(fresh.concat(recent).slice(0, 10)));
    } catch (e) { /* память необязательна */ }
  }
  return { items, warn: problems };
}

// Готовая подборка уходит ТОМУ, КТО ВЫЗВАЛ /fi — он сам решает, кому её отправить.
async function sendFiDraft(env, theme, chatId) {
  const to = chatId || env.ADMIN_CHAT_ID;
  if (!to) return;
  // Тему помним сутки: кнопка «🔁 Пересобрать» работает без повторного ввода команды
  if (env.POST_KV) {
    try { await env.POST_KV.put("fi:theme:" + to, String(theme || ""), { expirationTtl: 86400 }); } catch (e) {}
  }
  let res;
  try {
    res = await generateFi(env, theme);
  } catch (e) {
    await tg(env, "sendMessage", { chat_id: to,
      text: "⚠️ Подборка для ФИ не собралась: " + String((e && e.message) || e).slice(0, 200) });
    return;
  }
  // Вёрстка — кодом: название-ссылка жирным, под ним ОДНА фраза. Строку параметров
  // в пост не печатаем (решение 10.08.2026) — пост зовёт на сайт, а не заменяет его;
  // без пригодной фразы модельный текст уже заменён типовым фолбэком в generateFi.
  const nums = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣"];
  const blocks = res.items.map((r, i) =>
    nums[i] + ' <b><a href="' + r.url + '">' + esc(r.name) + "</a></b>\n" + postToTgHtml(r.why));

  const text = "🏛 <b>Структурные продукты Rumberg</b>\nПодборка для финансовых институтов · " +
    esc(mskDate().human) + "\n\n" + blocks.join("\n\n") +
    "\n\nПараметры и котировки — по ссылкам, индикативно." +
    "\n<i>" + esc(POST_DISCLAIMER) + "</i>";

  if (env.POST_KV) {
    try { await env.POST_KV.put("fi:post:" + to, text, { expirationTtl: 86400 }); } catch (e) {}
  }
  const buttons = [{ text: "🔁 Пересобрать", callback_data: "fi" }];
  // Отдельный канал, НЕ CHANNEL_ID: там сидят агенты, у подборки для ФИ другая аудитория
  if (env.FI_CHANNEL_ID) buttons.push({ text: "📢 В канал ФИ", callback_data: "fipub" });
  const resp = await tg(env, "sendMessage", { chat_id: to, text, parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    reply_markup: { inline_keyboard: [buttons] } });
  // Привязка к конкретному сообщению: после «Пересобрать» кнопка на старом пузыре
  // иначе опубликовала бы новейшую версию из общего ключа (та же грабля, что в утреннем)
  if (env.POST_KV) {
    try {
      const rj = await resp.json();
      const mid = rj && rj.ok && rj.result && rj.result.message_id;
      if (mid != null) await env.POST_KV.put("fi:post:" + to + ":" + mid, text, { expirationTtl: 86400 });
    } catch (e) { /* привязка — best effort */ }
  }
  if (res.warn.length) {
    await tg(env, "sendMessage", { chat_id: to, parse_mode: "HTML",
      text: "⚠️ <b>Проверьте перед отправкой</b> — модель не всё исправила даже со второй попытки:\n• " +
            res.warn.map(esc).join("\n• ") });
  }
}

// ============================================================================
// Админка сейлзов: /submit → карточка модератору → ✅ коммит в GitHub
// ============================================================================

// Белые списки полей по разделам — в публичные файлы попадает только это.
const SUBMIT_SECTIONS = {
  board: {
    label: "Текущие продукты (доска)",
    file: "data/instruments.js",
    // currency: без неё всё, что заводит сейлз, молча становилось рублёвым
    // settle: валюта расчётов автоколла отличается от валюты номинала
    // basketMode — режим корзины: "avg" (по средней, как basket_type average в
    // прайсере) или "wo" (worst-of). Без него в белом списке корзина по средней
    // уезжала бы на витрину как worst-of — то есть с чужим, более жёстким риском.
    str: ["id", "type", "structure", "name", "underlying", "cls", "uRef", "tenor", "expiry", "currency", "settle",
          "basketMode"],
    // ku — коэффициент участия бустера; couponPa/couponBarrier/callBarrier/
    // nonCall/obsPerYear — автоколл. Без них белый список молча выбрасывал
    // параметры, и продукт уезжал на доску пустой оболочкой.
    num: ["spot", "strike", "strike2", "participation", "protectionPct", "cap", "quote", "chg", "minNom",
          "ku", "couponPa", "couponBarrier", "callBarrier", "nonCall", "obsPerYear",
          // digitalPct/floorPct — купонный варрант. Без них выплата обнулялась,
          // и на доску уезжала карточка, обещающая ноль при взятом пороге.
          "digitalPct", "floorPct",
          // couponPct — купон реверс-конвертибла с УСЛОВНЫМ купоном (rcdigital):
          // за срок, одной выплатой на дату оценки. Не couponPa: тот годовой.
          "couponPct"],
    arr: ["basket"],
    required: ["id", "type", "name", "underlying", "cls", "expiry", "quote"],
  },
  offering: {
    label: "На размещении",
    file: "data/offerings.js",
    str: ["id", "family", "kind", "name", "status", "statusLabel", "teaser", "issuer", "serial",
          "isin", "reference", "currency", "placement", "placementLabel", "maturity", "tenor",
          "venue", "how", "risk", "accent", "protection", "participation", "fx"],
    num: ["nominal", "price", "redeem"],
    arr: ["dealers"],
    required: ["id", "family", "kind", "name", "status", "teaser", "issuer", "serial", "price", "how", "risk"],
  },
  placement: {
    label: "Размещённые выпуски",
    file: "data/placements.js",
    // basket и payoff вложенные — их собирает отдельная ветка sanitizeItem:
    // страница падает без корзины и без объекта payoff, общая обработка их не соберёт
    str: ["isin", "name", "serial", "kind", "currency", "issueStart", "maturity", "regNumber"],
    num: ["notional", "bid"],
    bool: ["fx"],
    required: ["isin", "name", "kind", "maturity"],
  },
  digest: {
    label: "Дайджест (идея недели)",
    file: "data/digest.js",
    // audience/risk — готовые «Кому подходит» и «Риск»: админка присылает их у
    // продуктов на корзину, где шаблоны дайджеста писали бы про один актив.
    // src — из какого продукта выведена идея («offering:<id>», «board:<id>»): по нему
    // правка идеи в админке находит продукт, чтобы обновить цифры.
    str: ["id", "family", "kind", "name", "underlying", "teaser", "tenor",
          "hypothesis", "situation", "conclusion", "how", "payout", "audience", "risk", "src"],
    num: [],
    arr: ["factors"],
    obj: { metric: ["v", "k"], p: ["asset", "price", "upside", "protection"],
           payoff: null /* отдельная обработка: type + числа */ },
    bool: ["fx"],
    required: ["id", "family", "kind", "name", "underlying", "teaser", "hypothesis", "how", "payout"],
  },
};

function cleanStr(v, max) { return String(v == null ? "" : v).trim().slice(0, max || 600); }
function cleanNum(v) { const n = Number(v); return isFinite(n) ? n : null; }

function sanitizeItem(section, raw) {
  const cfg = SUBMIT_SECTIONS[section];
  const out = {};
  for (const k of cfg.str) { const v = cleanStr(raw[k]); if (v) out[k] = v; }
  for (const k of cfg.num || []) { const v = cleanNum(raw[k]); if (v != null) out[k] = v; }
  for (const k of cfg.bool || []) { if (raw[k] === true || raw[k] === "true") out[k] = true; }
  for (const k of cfg.arr || []) {
    if (Array.isArray(raw[k])) {
      const a = raw[k].map((x) => cleanStr(x, 200)).filter(Boolean).slice(0, 8);
      if (a.length) out[k] = a;
    }
  }
  if (cfg.obj) {
    for (const [k, fields] of Object.entries(cfg.obj)) {
      const src = raw[k];
      if (!src || typeof src !== "object") continue;
      if (k === "payoff") {
        const t = cleanStr(src.type, 20);
        // revconv — реверс-конвертибл; rcdigital — он же с условным купоном;
        // callstep — купонный варрант в ВАРРАНТНОЙ форме (вход по премии, номинал не
        // возвращается; «digital» в этом списке — его облигационная форма, другой кадр).
        // Пока типа нет в списке, payoff срезается ЦЕЛИКОМ и график в дайджесте
        // сваливается в ветку-заглушку «стоимость портфеля» — грабля уже была у autocall.
        if (["call", "callcap", "digital", "protected", "booster", "fixed", "portfolio",
             "autocall", "revconv", "rcdigital", "callstep"].includes(t)) {
          const p = { type: t };
          // partPct/strikePct — защита капитала с доски: участие в росте и страйк опциона.
          // couponPa/couponBarrier/callBarrier/nonCall/obsTotal/obsPerYear — автоколл:
          // без них объект уезжал в файл пустым, а тип «autocall» вообще не был в
          // списке разрешённых, из-за чего payoff срезался ЦЕЛИКОМ и график
          // сваливался в ветку-заглушку. Та же грабля описана у раздела board.
          // payoutPct — размер фиксированной выплаты купонного варранта (callstep).
          // Без него график рисовал бы «выплата 0%» при живой премии в параметрах.
          for (const nk of ["capPct", "premiumPct", "couponPct", "barrierPct", "kuPct",
                            "entryPct", "gainPct", "floorPct", "partPct", "strikePct",
                            "couponPa", "couponBarrier", "callBarrier", "nonCall",
                            "obsTotal", "obsPerYear", "payoutPct"]) {
            const v = cleanNum(src[nk]); if (v != null) p[nk] = v;
          }
          // Корзина worst-of: строки, не числа — общая обработка их не собрала бы.
          if (Array.isArray(src.basket)) {
            const b = src.basket.map(x => cleanStr(x, 20)).filter(Boolean).slice(0, 8);
            if (b.length) p.basket = b;
          }
          out.payoff = p;
        }
        continue;
      }
      const o = {};
      for (const f of fields) { const v = cleanStr(src[f], 200); if (v) o[f] = v; }
      if (Object.keys(o).length) out[k] = o;
    }
  }
  if (section === "placement") {
    // ISIN — ключ выпуска (id у размещений нет): 12 знаков, верхний регистр
    if (out.isin) out.isin = out.isin.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
    // Даты храним в ISO, как отдаёт бэкофис: страница сравнивает maturity строково
    for (const dk of ["issueStart", "maturity"]) {
      if (!out[dk]) continue;
      const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(out[dk]);
      if (m) out[dk] = m[3] + "-" + m[2] + "-" + m[1];
      else if (!/^\d{4}-\d{2}-\d{2}$/.test(out[dk])) delete out[dk];
    }
    if (out.kind !== "coupon" && out.kind !== "participation") delete out.kind;
    // Корзина: до 4 бумаг, имя обязательно; без f0 карточка живёт (фиксинг «—»)
    const basket = (Array.isArray(raw.basket) ? raw.basket : []).map((b) => {
      if (!b || typeof b !== "object") return null;
      const o = { n: cleanStr(b.n, 80), w: 1 };
      const t = cleanStr(b.t, 20); if (t) o.t = t;
      const f0 = cleanNum(b.f0); if (f0 != null) o.f0 = f0;
      return o.n ? o : null;
    }).filter(Boolean).slice(0, 4);
    if (basket.length) out.basket = basket;
    // payoff обязан существовать даже пустым — паспорт выпуска читает его поля напрямую
    const p = raw.payoff && typeof raw.payoff === "object" ? raw.payoff : {};
    const pp = {};
    if (out.kind === "coupon") {
      for (const nk of ["couponPa", "couponPeriodPct", "couponBarrierPct", "acBarrierPct", "obsCount"]) {
        const v = cleanNum(p[nk]); if (v != null) pp[nk] = v;
      }
      if (p.memory === true || p.memory === "true") pp.memory = true;
      const pb = cleanNum(p.protectionBarrierPct);
      if (pb != null) pp.protection = { type: "EKI", barrierPct: pb };
    } else {
      for (const nk of ["participationPct", "protectionPct", "strikePct", "strike2Pct"]) {
        const v = cleanNum(p[nk]); if (v != null) pp[nk] = v;
      }
      const ot = cleanStr(p.optType, 10).toUpperCase();
      if (ot === "CALL" || ot === "PUT") pp.optType = ot;
      if (p.style === "EUROPEAN") pp.style = "EUROPEAN";
    }
    out.payoff = pp;
    out.src = "sales";
    const missing = cfg.required.filter((k) => out[k] == null || out[k] === "");
    if (!out.basket) missing.push("basket");
    if (out.kind === "coupon" && pp.couponPa == null) missing.push("couponPa");
    if (out.kind === "participation" && pp.participationPct == null) missing.push("participationPct");
    return { item: out, missing };
  }
  if (section === "board") {
    if (out.basketMode && out.basketMode !== "avg" && out.basketMode !== "wo") delete out.basketMode;
    // Веса корзины по средней — проценты по порядку basket. Общая обработка arr
    // сделала бы из них строки, поэтому своя ветка. Веса не в сумме 100 или при
    // корзине другой длины не пропускаем: витрина печатает их клиенту.
    if (Array.isArray(raw.basketW) && out.basketMode !== "wo") {
      const w = raw.basketW.map(cleanNum).slice(0, 8);
      const sum = w.reduce((s, x) => s + (x || 0), 0);
      const lenOk = !out.basket || out.basket.length === w.length;
      if (w.length > 1 && lenOk && w.every((x) => x != null && x >= 0) && Math.abs(sum - 100) <= 0.6) out.basketW = w;
    }
  }
  if (out.id) out.id = out.id.toLowerCase().replace(/[^\w.-]+/g, "-").slice(0, 60);
  const missing = cfg.required.filter((k) => out[k] == null || out[k] === "");
  return { item: out, missing };
}

// Решение модератора по карточке — в KV под её message_id: админка спрашивает
// статусы и показывает автору «опубликовано» или «отклонено» вместо вечного
// «ждёт одобрения».
async function reqStatus(env, mid, st) {
  if (!env.POST_KV || !mid) return;
  try {
    await env.POST_KV.put("req:" + mid, JSON.stringify({ s: st, ts: Date.now() }), { expirationTtl: REQ_TTL });
  } catch (e) { /* статус необязателен */ }
}

// ── Учёт посещения вебинаров ─────────────────────────────────────────────────
// Сейлз загружает, кого позвал, и после встречи отмечает, кто пришёл. Аудитория
// интерфейса — СВОИ сейлзы (ключ из SALES_KEYS), поэтому маршрут живёт в /submit,
// как сделки партнёров, и пишется БЕЗ модерации: решать тут нечего, а гонять
// список приглашённых через ✅ Руслана бессмысленно.
//
// ЧЕЛОВЕК ЗАПИСЫВАЕТСЯ ОБОЗНАЧЕНИЕМ, БЕЗ КОНТАКТОВ (решение Руслана 02.09.2026):
// «Иванов, УК Альфа» или «клиент 7». Адрес почты и телефон отбиваются на входе —
// иначе у нас незаметно образуется клиентская база контрагентов, которой мы
// держать не хотим. В репозиторий эти данные не попадают НИКОГДА: он публичный,
// поэтому хранилище здесь KV, а не коммит через GitHub API, как у продуктов.
//
// ПРИСУТСТВИЕ ОТМЕЧАЕТ СЕЙЛЗ РУКАМИ — это самоотчёт, и так и подписано в
// интерфейсе. Сайт мог бы считать переход по персональной ссылке, но переход
// не равен присутствию, и выдавать одно за другое нельзя.
const WB_MAX_PEOPLE = 200;      // потолок на список одной встречи у одного сейлза
const WB_MAX_LABEL = 80;
const WB_EVENTS = { at: 0, items: null };

// Ключ на ПАРУ (встреча, сейлз): списки маленькие, два сейлза за один ключ не
// состязаются (KV разрешает ~одну запись в секунду), а вся сводка читается ОДНИМ
// list по префиксу — счётчики лежат в metadata, поэтому обходу не нужен get на
// каждую запись. Тот же приём, что у hit:.
function wbKey(ev, by) { return "wb:" + ev + ":" + by; }

// Обозначение приглашённого. Отбиваем ровно две вещи: адрес почты и длинную
// цепочку цифр (телефон). Цифры сами по себе законны — «клиент 7», «Альфа-2».
function wbLabel(v) {
  const n = cleanStr(v, WB_MAX_LABEL);
  if (!n) return { skip: true };
  if (/[^\s@]+@[^\s@]+\.[^\s@]/.test(n)) return { bad: "почта" };
  if (n.replace(/\D+/g, "").length >= 10) return { bad: "телефон" };
  return { n: n };
}

// Список встреч с витрины. Отдельный разбор, а не общий fetchDataObj: у него
// якорем служит первая «{» в файле, а в шапке data/events.js стоит комментарий
// с «{url, label}» — общий помощник спотыкнулся бы об него.
async function wbEvents(env) {
  const now = Date.now();
  if (WB_EVENTS.items && now - WB_EVENTS.at < 5 * 60 * 1000) return WB_EVENTS.items;
  const base = (env.SITE_BASE || "https://invest.rumberg.ru/").replace(/\/?$/, "/");
  const o = await fetchDataObj(base + "data/events.js", "EVENTS");
  const items = (o && Array.isArray(o.items)) ? o.items : null;
  if (items) { WB_EVENTS.items = items; WB_EVENTS.at = now; }
  return items;
}

// Разбор списка из заявки. Возвращает и людей, и причины отказа — сейлз должен
// увидеть, ЧТО именно не приняли, а не «ошибка».
function wbPeople(raw) {
  const seen = new Set(), people = [], rejected = [];
  for (const row of (Array.isArray(raw) ? raw : []).slice(0, WB_MAX_PEOPLE * 2)) {
    const src = (row && typeof row === "object") ? row.n : row;
    const r = wbLabel(src);
    if (r.skip) continue;
    if (r.bad) { if (rejected.length < 10) rejected.push({ v: cleanStr(src, 40), why: r.bad }); continue; }
    const dedup = r.n.toLowerCase();
    if (seen.has(dedup)) continue;                       // одна метка дважды — склеиваем
    seen.add(dedup);
    people.push({ n: r.n, c: (row && typeof row === "object" && (row.c === 1 || row.c === true)) ? 1 : 0 });
    if (people.length >= WB_MAX_PEOPLE) break;
  }
  return { people: people, rejected: rejected };
}

const wbCame = (people) => people.reduce((n, p) => n + (p.c ? 1 : 0), 0);

// ── Выступления: эфиры и публикации в СМИ (data/talks.js) ──
// Сейлз заводит запись в админке, Руслан одобряет в Telegram, по ✅ бот
// коммитит запись (и обложку видео) в репозиторий. Свой путь, а не общий
// SUBMIT_SECTIONS: в шапке data/talks.js живёт длинный рукописный комментарий
// с «{label, url}» внутри — общий publishItem режет файл по первой «{» и
// переписывает шапку целиком. Здесь шапка сохраняется байт в байт.
const TALK_LABELS = ["RUTUBE", "YOUTUBE", "VK", "MOEX", "СЛУШАТЬ", "СМОТРЕТЬ", "ЧИТАТЬ"];
const TALK_COVER_MAX = 1536 * 1024;          // обложка — картинка 16:9, не фото с камеры
const TALK_COVER_TTL = 604800;               // неделя на одобрение, как у документов

// Только https и только адрес целиком: ссылка печатается кнопкой на витрине,
// а javascript:/data: в href — готовая дыра.
function talkUrl(v) {
  const u = cleanStr(v, 400);
  if (!/^https:\/\/[^\s"'<>]+$/i.test(u)) return null;
  try { return new URL(u).href; } catch (e) { return null; }
}
function talkYt(u) {
  const m = String(u || "").match(/(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/i);
  return m ? m[1] : null;
}
function talkRt(u) {
  const m = String(u || "").match(/rutube\.ru\/(?:video|shorts|play\/embed)\/([0-9a-f]{32})/i);
  return m ? m[1] : null;
}
// «Нота» на витрине запрещена (правило Руслана), а у чужих материалов она в
// названии встречается. Заголовок берём дословно — поэтому не правим, а просим
// взять другую фразу площадки (так сделано у подкаста ГПБ, см. шапку talks.js).
const TALK_NOTA = /(^|[^\p{L}])нот(а|ы|е|у|ой|ам|ами|ах)?(?=$|[^\p{L}])/iu;

// Сырая заявка → запись talks.js. Возвращает { item } или { err }.
function talkItem(raw) {
  raw = raw || {};
  const kind = raw.kind === "press" ? "press" : "video";
  const org = cleanStr(raw.org, 80);
  if (!org) return { err: "talk_no_org" };
  const title = cleanStr(raw.title, 200).replace(/\s+/g, " ");
  if (!title) return { err: "talk_no_title" };
  if (TALK_NOTA.test(title) || TALK_NOTA.test(org)) return { err: "talk_nota" };
  const date = cleanStr(raw.date, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date + "T00:00:00Z"))) return { err: "talk_bad_date" };
  if (Date.parse(date + "T00:00:00Z") > Date.now() + 2 * 864e5) return { err: "talk_future" };
  let note = cleanStr(raw.note, 60);
  const item = { id: "", org: org };
  const links = [];
  if (kind === "press") {
    const speaker = cleanStr(raw.speaker, 60);
    if (!speaker) return { err: "talk_no_speaker" };
    const u = talkUrl(raw.url);
    if (!u) return { err: "talk_bad_link" };
    item.kind = "press";
    item.note = note || "комментарий";
    item.speaker = speaker;
    links.push({ label: "ЧИТАТЬ", url: u });
  } else {
    if (note) item.note = note;
    for (const l of (Array.isArray(raw.links) ? raw.links : []).slice(0, 6)) {
      if (!l || !l.url) continue;
      const label = cleanStr(l.label, 12).toUpperCase();
      if (!TALK_LABELS.includes(label) || label === "ЧИТАТЬ") return { err: "talk_bad_label" };
      const u = talkUrl(l.url);
      if (!u) return { err: "talk_bad_link" };
      if (!links.some((x) => x.url === u)) links.push({ label, url: u });
    }
    if (!links.length) return { err: "talk_no_links" };
    // RUTUBE первым: у части клиентов YouTube не открывается (см. шапку talks.js)
    links.sort((a, b) => TALK_LABELS.indexOf(a.label) - TALK_LABELS.indexOf(b.label));
  }
  item.title = title;
  item.date = date;
  item.links = links.slice(0, 4);
  item.id = (slugId(org).slice(0, 18) + "-" + slugId(title).slice(0, 22)).replace(/-+$/, "") + "-" + date.slice(0, 7);
  return { item };
}

// Загруженная обложка: JPEG, PNG или WebP по сигнатуре, а не по имени файла.
function talkCoverBytes(dataUrl) {
  const b64 = String(dataUrl || "").replace(/^data:[^,]*,/, "");
  if (!b64) return { none: true };
  if (b64.length > TALK_COVER_MAX * 1.4) return { err: "talk_cover_big" };
  let bytes;
  try { bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); } catch (e) { return { err: "talk_cover_bad" }; }
  if (bytes.length > TALK_COVER_MAX) return { err: "talk_cover_big" };
  const ext = talkImgExt(bytes);
  return ext ? { bytes, ext } : { err: "talk_cover_bad" };
}
function talkImgExt(b) {
  if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return "jpg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return "png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
      b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "webp";
  return null;
}

// Кадр с площадки, если обложку не загрузили: берётся В МОМЕНТ ✅ и кладётся
// в media/ — ссылка на чужой CDN однажды отвалилась бы молча (см. шапку talks.js).
async function talkFetchCover(src) {
  const grab = async (url) => {
    const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 so-leads-worker" } });
    if (!r.ok) return null;
    const b = new Uint8Array(await r.arrayBuffer());
    const ext = talkImgExt(b);
    return ext && b.length > 2000 && b.length < 4 * 1024 * 1024 ? { bytes: b, ext } : null;
  };
  if (src.indexOf("yt:") === 0) {
    const id = src.slice(3);
    // maxres есть не у всех роликов; hq — 4:3 с полосами, но есть всегда
    return (await grab("https://i.ytimg.com/vi/" + id + "/maxresdefault.jpg")) ||
           (await grab("https://i.ytimg.com/vi/" + id + "/sddefault.jpg")) ||
           (await grab("https://i.ytimg.com/vi/" + id + "/hqdefault.jpg"));
  }
  if (src.indexOf("rt:") === 0) {
    const r = await fetch("https://rutube.ru/api/video/" + src.slice(3) + "/?format=json");
    if (!r.ok) return null;
    const j = await r.json().catch(() => null);
    const t = j && j.thumbnail_url;
    return t && /^https:\/\//.test(t) ? grab(t) : null;
  }
  return null;
}

// Файл talks.js: шапка до «window.TALKS =» остаётся как есть, тело — JSON
// с отступом 2 и ссылками в одну строку, как в рукописной версии.
function talksSplit(text) {
  const at = text.indexOf("window.TALKS");
  const from = at >= 0 ? text.indexOf("{", at) : -1;
  if (from < 0) throw new Error("talks_parse");
  return { head: text.slice(0, at), obj: JSON.parse(text.slice(from, text.lastIndexOf("}") + 1)) };
}
function talksRender(head, obj) {
  const body = JSON.stringify(obj, null, 2)
    .replace(/\{\n\s+"label": ("[^"]*"),\n\s+"url": ("[^"]*")\n\s+\}/g, "{ \"label\": $1, \"url\": $2 }");
  return head + "window.TALKS = " + body + ";\n";
}

async function handleSubmit(request, env, cors, ctx) {
  if (!env.SALES_KEYS || !env.ADMIN_CHAT_ID) return json({ ok: false, error: "not_configured" }, 503, cors);
  let data;
  try { data = await request.json(); } catch { return json({ ok: false, error: "bad_json" }, 400, cors); }

  // Персональный ключ → имя сейлза
  const key = cleanStr(data.key, 100);
  let author = null;
  for (const pair of env.SALES_KEYS.split(",")) {
    const i = pair.indexOf(":");
    if (i > 0 && pair.slice(i + 1).trim() === key && key) { author = pair.slice(0, i).trim(); break; }
  }
  // Нет в SALES_KEYS — ищем среди ключей, выданных ботом (/adminkey)
  let scope = "all";
  if (!author) {
    let found = null;
    try { found = await adminKeyFind(env, key); } catch (e) { found = null; }
    if (found) { author = found.name; scope = found.scope; }
  }
  if (!author) return json({ ok: false, error: "bad_key" }, 403, cors);
  // Права роли: ключ маркетинга открывает только «Выступление» и ленту своих заявок
  const allowed = ADMIN_SCOPES[scope];
  if (allowed && !allowed.includes(String(data.action || ""))) return json({ ok: false, error: "no_rights" }, 403, cors);
  // Админка спрашивает роль, чтобы показать только доступные вкладки
  if (data.action === "whoami") return json({ ok: true, author: author, scope: scope }, 200, cors);

  // ── Вебинары: список приглашённых и отметки о приходе ──
  // Читает СВОЙ список: сейлз видит только то, что завёл сам (ключ включает его
  // метку), чужие списки ему недоступны — сводка по всем живёт в boss.html.
  if (data.action === "webinar_get") {
    if (!env.POST_KV) return json({ ok: false, error: "kv_not_configured" }, 503, cors);
    const evs = await wbEvents(env);
    const ev = cleanStr(data.ev, 60);
    if (ev) {
      let rec = null;
      try { rec = await env.POST_KV.get(wbKey(ev, author), "json"); }
      catch (e) { return json({ ok: false, error: "kv_read_failed" }, 502, cors); }
      return json({ ok: true, ev: ev, people: (rec && rec.people) || [] }, 200, cors);
    }
    // Без ev — сводка по своим встречам, одним list по metadata (без get на запись).
    const mine = [];
    try {
      let cursor = null;
      do {
        const k = await env.POST_KV.list({ prefix: "wb:", limit: 1000, cursor: cursor || undefined });
        for (const x of k.keys) {
          const md = x.metadata || {};
          if (md.by !== author) continue;
          mine.push({ ev: md.ev || "", inv: md.inv || 0, came: md.came || 0, updated: md.updated || 0 });
        }
        cursor = k.list_complete ? null : k.cursor;
      } while (cursor);
    } catch (e) { return json({ ok: false, error: "kv_read_failed" }, 502, cors); }
    mine.sort((a, b) => (b.updated || 0) - (a.updated || 0));
    return json({ ok: true, mine: mine, events: (evs || []).map((e) => ({ id: e.id, title: e.title, date: e.date })) }, 200, cors);
  }

  // Сохранение списка. Форма всегда присылает ПОЛНОЕ состояние (она его и
  // показывает), поэтому запись целиком, без слияния на сервере: ключ у каждого
  // сейлза свой, состязаться за него некому.
  if (data.action === "webinar_save") {
    if (!env.POST_KV) return json({ ok: false, error: "kv_not_configured" }, 503, cors);
    const ev = cleanStr(data.ev, 60);
    if (!ev) return json({ ok: false, error: "no_event" }, 422, cors);
    // Встречу сверяем с витриной: с опечаткой в id список лёг бы под метку,
    // которой нет ни на одной странице, и не нашёлся бы уже никогда.
    const evs = await wbEvents(env);
    if (!evs) return json({ ok: false, error: "events_unavailable" }, 502, cors);
    const meet = evs.find((e) => e && e.id === ev);
    if (!meet) return json({ ok: false, error: "bad_event" }, 422, cors);

    const parsed = wbPeople(data.people);
    // Пустой список — это СНЯТИЕ учёта, а не ошибка: сейлз мог завести список по
    // ошибке. Но требуем явный флаг, иначе сбойная форма стёрла бы работу молча.
    if (!parsed.people.length && data.clear !== true) {
      return json({ ok: false, error: "empty_list", rejected: parsed.rejected }, 422, cors);
    }

    let before = null;
    try { before = await env.POST_KV.get(wbKey(ev, author), "json"); }
    catch (e) { return json({ ok: false, error: "kv_read_failed" }, 502, cors); }

    const inv = parsed.people.length, came = wbCame(parsed.people), ts = Date.now();
    if (!inv) {
      try { await env.POST_KV.delete(wbKey(ev, author)); } catch (e) { /* уже нет — не беда */ }
    } else {
      const md = { ev: ev, by: author, inv: inv, came: came, updated: ts, title: cleanStr(meet.title, 120) };
      await env.POST_KV.put(wbKey(ev, author),
        JSON.stringify({ ev: ev, by: author, updated: ts, people: parsed.people }), { metadata: md });
    }

    // Отбивка Руслану — только когда цифры ИЗМЕНИЛИСЬ: сейлз сохраняет список по
    // ходу правки, и уведомление на каждое нажатие превратилось бы в шум.
    let notified = false;
    const wasInv = before ? (before.people || []).length : 0;
    const wasCame = before ? wbCame(before.people || []) : 0;
    if (inv !== wasInv || came !== wasCame) {
      try {
        const nr = await tg(env, "sendMessage", {
          chat_id: env.ADMIN_CHAT_ID, parse_mode: "HTML", disable_web_page_preview: true,
          text: "🎧 <b>Вебинар: учёт обновлён</b> · от <b>" + esc(author) + "</b>\n" +
            esc(cleanStr(meet.title, 120)) + " · " + esc(cleanStr(meet.date, 20)) + "\n" +
            "Позвано: <b>" + inv + "</b> · пришло: <b>" + came + "</b>" +
            (wasInv ? " (было " + wasInv + " / " + wasCame + ")" : ""),
        });
        notified = !!(nr && nr.ok);
      } catch (e) { /* отбивка не критична, учёт уже записан */ }
    }
    return json({ ok: true, direct: true, inv: inv, came: came, rejected: parsed.rejected, notified: notified }, 200, cors);
  }


  // ── Выступления: эфир/видео или публикация в СМИ ──
  // Заявка, как у продуктов: на сайт попадает только после ✅ Руслана.
  // Загруженная обложка ждёт решения в KV, а не в репозитории: репозиторий
  // публичный, и неодобренная картинка навсегда осталась бы в истории git.
  if (data.action === "talk") {
    const { item, err } = talkItem(data.item);
    if (err) return json({ ok: false, error: err }, 422, cors);
    let cv = null, kvKey = null, ext = null, coverNote = "", upBytes = null;
    if (item.kind !== "press") {
      const up = talkCoverBytes(data.coverB64);
      if (up.err) return json({ ok: false, error: up.err }, 422, cors);
      if (up.bytes) {
        if (!env.POST_KV) return json({ ok: false, error: "kv_not_configured" }, 503, cors);
        kvKey = "tcov:" + crypto.randomUUID();
        try { await env.POST_KV.put(kvKey, up.bytes.buffer, { expirationTtl: TALK_COVER_TTL }); }
        catch (e) { return json({ ok: false, error: "kv_put_failed" }, 502, cors); }
        cv = "kv"; ext = up.ext; upBytes = up.bytes;
        coverNote = "загружена (" + up.ext.toUpperCase() + ", " + Math.max(1, Math.round(up.bytes.length / 1024)) + " КБ)";
      } else {
        // Не загрузили — кадр возьмём с площадки в момент ✅
        const yt = item.links.map((l) => talkYt(l.url)).find(Boolean);
        const rt = item.links.map((l) => talkRt(l.url)).find(Boolean);
        if (yt) { cv = "yt:" + yt; coverNote = "кадр с YouTube"; }
        else if (rt) { cv = "rt:" + rt; coverNote = "кадр с Rutube"; }
        else return json({ ok: false, error: "talk_no_cover" }, 422, cors);
      }
    }
    const payload = JSON.stringify({ s: "talk", by: author, item, cv: cv || undefined, k: kvKey || undefined, ext: ext || undefined });
    if (payload.length > 3400) {
      if (kvKey) { try { await env.POST_KV.delete(kvKey); } catch (e) {} }
      return json({ ok: false, error: "too_long" }, 422, cors);
    }
    const linesTxt = item.links.map((l) => esc(l.label) + ": " + esc(l.url)).join("\n");
    const text =
      (item.kind === "press" ? "📰 <b>Публикация в «Выступления»</b>" : "🎙 <b>Видео в «Выступления»</b>") +
      " · от <b>" + esc(author) + "</b>\n" +
      "<b>" + esc(item.org) + "</b>" + (item.note ? " · " + esc(item.note) : "") + " · " + esc(item.date) + "\n" +
      esc(item.title) + "\n" +
      (item.speaker ? "Спикер: " + esc(item.speaker) + "\n" : "") +
      linesTxt + "\n" +
      (coverNote ? "Обложка: " + esc(coverNote) + "\n" : "") +
      "\n<pre>" + esc(payload) + "</pre>";
    const rr = await tg(env, "sendMessage", {
      chat_id: env.ADMIN_CHAT_ID, text, parse_mode: "HTML", disable_web_page_preview: true,
      reply_markup: { inline_keyboard: [[
        { text: "✅ Опубликовать", callback_data: "pub" },
        { text: "❌ Отклонить", callback_data: "rej" },
      ]] },
    });
    let sent = null;
    try { sent = await rr.json(); } catch (e) {}
    if (!sent || !sent.ok) {
      if (kvKey) { try { await env.POST_KV.delete(kvKey); } catch (e) {} }   // карточки нет — файл ни к чему
      return json({ ok: false, error: "telegram_failed" }, 502, cors);
    }
    const mid = sent.result && sent.result.message_id;
    // Обложку показываем Руслану отдельным сообщением-ответом: решать по
    // картинке, которой не видел, нельзя. Не вышло — заявка всё равно ушла.
    try {
      if (cv === "kv") {
        const fd = new FormData();
        fd.append("chat_id", String(env.ADMIN_CHAT_ID));
        if (mid) fd.append("reply_to_message_id", String(mid));
        fd.append("caption", "Обложка к заявке выше");
        fd.append("photo", new Blob([upBytes], { type: "image/" + (ext === "jpg" ? "jpeg" : ext) }), "cover." + ext);
        await fetch("https://api.telegram.org/bot" + env.BOT_TOKEN + "/sendPhoto", { method: "POST", body: fd });
      } else if (cv && cv.indexOf("yt:") === 0) {
        await tg(env, "sendPhoto", { chat_id: env.ADMIN_CHAT_ID, reply_to_message_id: mid,
          photo: "https://i.ytimg.com/vi/" + cv.slice(3) + "/hqdefault.jpg", caption: "Кадр с YouTube — станет обложкой" });
      }
    } catch (e) { /* превью необязательно */ }
    return json({ ok: true, mid: mid, id: item.id }, 200, cors);
  }

  // Снятие выступления — тоже через ✅: запись исчезнет со страницы после одобрения
  if (data.action === "talk_rm") {
    const rmId = cleanStr(data.id, 90);
    if (!rmId) return json({ ok: false, error: "no_id" }, 422, cors);
    const rmName = cleanStr(data.name, 160);
    const payload = JSON.stringify({ s: "talk", by: author, rm: rmId });
    const rr = await tg(env, "sendMessage", {
      chat_id: env.ADMIN_CHAT_ID, parse_mode: "HTML", disable_web_page_preview: true,
      text: "🗑 <b>Снять из «Выступлений»</b> · от <b>" + esc(author) + "</b>\n" + esc(rmName || rmId) +
        "\n\n<pre>" + esc(payload) + "</pre>",
      reply_markup: { inline_keyboard: [[
        { text: "✅ Снять", callback_data: "pub" },
        { text: "❌ Отклонить", callback_data: "rej" },
      ]] },
    });
    let sent = null;
    try { sent = await rr.json(); } catch (e) {}
    if (!sent || !sent.ok) return json({ ok: false, error: "telegram_failed" }, 502, cors);
    return json({ ok: true, mid: sent.result && sent.result.message_id }, 200, cors);
  }

  // Новый PDF-дайджест: файл через Worker не гоняем — сейлз шлёт его Руслану в Telegram,
  // а отсюда уходит только отбивка-уведомление (без кнопок и модерации).
  if (data.action === "digestnotify") {
    const date = cleanStr(data.date, 20);
    if (!date) return json({ ok: false, error: "no_date" }, 422, cors);
    const rr = await tg(env, "sendMessage", {
      chat_id: env.ADMIN_CHAT_ID, parse_mode: "HTML",
      text: "📄 <b>Новый PDF-дайджест</b>\n<b>" + esc(author) + "</b> планирует разместить выпуск <b>" + esc(date) + "</b>.\nФайл придёт вам в Telegram — после этого обновите PDF на сайте.",
    });
    if (!rr.ok) return json({ ok: false, error: "telegram_failed" }, 502, cors);
    return json({ ok: true, mid: rr.result && rr.result.message_id }, 200, cors);
  }

  // ── Эмиссионные документы к размещённым выпускам ──
  // PDF в Telegram НЕ ходит (решение Руслана 14.08.2026: «пдф ходит тяжело»): файл
  // кладётся в KV на неделю, а модератору уходит обычная текстовая заявка с
  // параметрами. По ✅ бот забирает байты из KV и коммитит docs/<файл> +
  // data/placement_docs.js; по ❌ ключ просто удаляется.
  // ── Документы к размещению: КУВ, КИД, презентация ──
  // Тот же конвейер, что у документов размещённых выпусков: файл ждёт одобрения
  // в KV, а не в репозитории. Репозиторий ПУБЛИЧНЫЙ, и неодобренный документ иначе
  // был бы доступен всем ещё до ✅ — и навсегда остался бы в истории git.
  // Отличие одно: ключ здесь id размещения, а не ISIN (у части размещений ISIN
  // ещё нет), и добавился третий тип — презентация.
  if (data.action === "offeringdoc") {
    const oid = slugId(cleanStr(data.id, 60));
    if (!oid || oid === "idea") return json({ ok: false, error: "no_id" }, 422, cors);
    const kind = ["kuv", "kid", "preso", "other"].includes(data.docKind) ? data.docKind : null;
    if (!kind) return json({ ok: false, error: "bad_kind" }, 422, cors);
    const docName = cleanStr(data.docName, 80);
    if (kind === "other" && !docName) return json({ ok: false, error: "no_name" }, 422, cors);
    const b64 = String(data.fileB64 || "").replace(/^data:[^,]*,/, "");
    // %PDF- в base64 = JVBERi0: не-PDF отбиваем до похода в Telegram
    if (!b64.startsWith("JVBERi0")) return json({ ok: false, error: "not_pdf" }, 422, cors);
    if (b64.length > 20 * 1024 * 1024) return json({ ok: false, error: "too_big" }, 422, cors);
    let bytes;
    try { bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); }
    catch { return json({ ok: false, error: "bad_base64" }, 422, cors); }

    // Имена файлов — по уже сложившемуся в docs/ обычаю: kuv-, kid-, preso-.
    const file = kind === "kuv" ? "docs/kuv-" + oid + ".pdf"
      : kind === "kid" ? "docs/kid-" + oid + ".pdf"
      : kind === "preso" ? "docs/preso-" + oid + ".pdf"
      : "docs/doc-" + oid + "-" + slugId(docName) + ".pdf";
    const label = kind === "kuv" ? "Ключевые условия выпуска (КУВ)"
      : kind === "kid" ? "Ключевой информационный документ (КИД)"
      : kind === "preso" ? (docName ? "Презентация: " + docName : "Презентация")
      : docName;

    if (!env.POST_KV) return json({ ok: false, error: "kv_not_configured" }, 503, cors);
    const kvKey = "pdoc:" + crypto.randomUUID();
    try { await env.POST_KV.put(kvKey, bytes.buffer, { expirationTtl: 604800 }); }
    catch (e) { return json({ ok: false, error: "kv_put_failed" }, 502, cors); }

    const payload = JSON.stringify({ s: "odoc", oid, file, label, size: docSize(bytes.length), by: author, k: kvKey });
    const text = "📎 <b>Документ к размещению</b>\n" +
      "Выпуск: <b>" + esc(oid) + "</b>\n" + esc(label) + "\n" +
      esc(file.split("/").pop()) + " · " + esc(docSize(bytes.length)) +
      " · от <b>" + esc(author) + "</b>\n\n<pre>" + esc(payload) + "</pre>";
    const rr = await tg(env, "sendMessage", {
      chat_id: env.ADMIN_CHAT_ID, text, parse_mode: "HTML", disable_web_page_preview: true,
      reply_markup: { inline_keyboard: [[
        { text: "✅ Прикрепить", callback_data: "pub" },
        { text: "❌ Отклонить", callback_data: "rej" },
      ]] },
    });
    let sentOk = false;
    try { sentOk = (await rr.json()).ok === true; } catch (e) {}
    if (!sentOk) {
      try { await env.POST_KV.delete(kvKey); } catch (e) {}   // карточки не будет — файл ни к чему
      return json({ ok: false, error: "telegram_failed" }, 502, cors);
    }
    return json({ ok: true }, 200, cors);
  }

  if (data.action === "placementdoc") {
    const isin = cleanStr(data.isin, 20).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
    if (!/^[A-Z0-9]{12}$/.test(isin)) return json({ ok: false, error: "bad_isin" }, 422, cors);
    const kind = ["kuv", "kid", "other"].includes(data.docKind) ? data.docKind : null;
    if (!kind) return json({ ok: false, error: "bad_kind" }, 422, cors);
    const docName = cleanStr(data.docName, 80);
    if (kind === "other" && !docName) return json({ ok: false, error: "no_name" }, 422, cors);
    const b64 = String(data.fileB64 || "").replace(/^data:[^,]*,/, "");
    // %PDF- в base64 = JVBERi0: не-PDF отбиваем до похода в Telegram
    if (!b64.startsWith("JVBERi0")) return json({ ok: false, error: "not_pdf" }, 422, cors);
    if (b64.length > 20 * 1024 * 1024) return json({ ok: false, error: "too_big" }, 422, cors);
    let bytes;
    try { bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); }
    catch { return json({ ok: false, error: "bad_base64" }, 422, cors); }
    const file = kind === "kuv" ? "docs/kuv-" + isin + ".pdf"
      : kind === "kid" ? "docs/kid-" + isin + ".pdf"
      : "docs/doc-" + isin + "-" + slugId(docName) + ".pdf";
    const label = kind === "kuv" ? "Ключевые условия выпуска (КУВ)"
      : kind === "kid" ? "Ключевой информационный документ (КИД)" : docName;
    // Файл ждёт одобрения в KV, а не в репозитории: репозиторий публичный, и
    // неодобренный документ иначе был бы доступен всем ещё до ✅ — и навсегда остался
    // бы в истории git. Неделя — с запасом, дальше ключ протухает сам.
    if (!env.POST_KV) return json({ ok: false, error: "kv_not_configured" }, 503, cors);
    const kvKey = "pdoc:" + crypto.randomUUID();
    try { await env.POST_KV.put(kvKey, bytes.buffer, { expirationTtl: 604800 }); }
    catch (e) { return json({ ok: false, error: "kv_put_failed" }, 502, cors); }

    const payload = JSON.stringify({ s: "pdoc", isin, file, label, by: author, k: kvKey });
    const kb = Math.round(bytes.length / 1024);
    const text = "📎 <b>Документ к выпуску</b>\n" +
      "ISIN: <b>" + esc(isin) + "</b>\n" + esc(label) + "\n" +
      esc(file.split("/").pop()) + " · " + (kb > 1024 ? (kb / 1024).toFixed(1) + " МБ" : kb + " КБ") +
      " · от <b>" + esc(author) + "</b>\n\n<pre>" + esc(payload) + "</pre>";
    const rr = await tg(env, "sendMessage", {
      chat_id: env.ADMIN_CHAT_ID, text, parse_mode: "HTML", disable_web_page_preview: true,
      reply_markup: { inline_keyboard: [[
        { text: "✅ Прикрепить", callback_data: "pub" },
        { text: "❌ Отклонить", callback_data: "rej" },
      ]] },
    });
    let sentOk = false;
    try { sentOk = (await rr.json()).ok === true; } catch (e) {}
    if (!sentOk) {
      try { await env.POST_KV.delete(kvKey); } catch (e) {}   // карточки не будет — файл ни к чему
      return json({ ok: false, error: "telegram_failed" }, 502, cors);
    }
    return json({ ok: true }, 200, cors);
  }

  // ── Дайджест-самообслуживание (без модерации): идея → черновик, публикация — сейлзом ──
  // Ключ уже проверен выше (author). Правки коммитятся прямо в data/digest.js, Руслану уходит
  // уведомление без кнопок. Board/offerings/remove остаются на аппруве — их не трогаем.
  if (data.action === "digest_add") {
    const raw = data.item || {};
    if (!raw.id && raw.name) raw.id = slugId(raw.name);   // id генерим сами из названия
    const { item, missing } = sanitizeItem("digest", raw);
    if (missing.length) return json({ ok: false, error: "missing: " + missing.join(", ") }, 422, cors);
    // where:"issue" — доложить идею в УЖЕ опубликованный выпуск (issues[0]): выпуск разослан,
    // а идея дозрела. Иначе (по умолчанию) — в черновик следующего выпуска.
    const addTo = data.where === "issue" ? "issue" : "draft";
    let result;
    try {
      result = await commitDigestFile(env, (obj) => {
        const list = addTo === "issue"
          ? ((obj.issues && obj.issues[0] && obj.issues[0].ideas) || null)
          : obj.draft.ideas;
        if (!list) throw new Error("no_issue");
        item.id = uniqueId(item.id, new Set(list.map((i) => i.id)));
        list.push(item);
        return { msg: (addTo === "issue" ? "Дайджест: +идея " : "Черновик дайджеста: +идея ") +
                      (item.name || item.id) + (addTo === "issue" ? " (в выпуске)" : "") + " (от " + author + ")",
                 out: { id: item.id, count: list.length, where: addTo } };
      });
    } catch (e) { return json({ ok: false, error: String(e && e.message || e) }, 502, cors); }
    await tg(env, "sendMessage", { chat_id: env.ADMIN_CHAT_ID, parse_mode: "HTML",
      text: addTo === "issue"
        ? "🟢 <b>Дайджест: новая идея в выпуске</b>\n<b>" + esc(author) + "</b> добавил «" +
          esc(item.name || item.id) + "» в <b>опубликованный выпуск</b> — PDF пересоберётся автоматически. Идей: " +
          result.count + "."
        : "🟠 <b>Черновик дайджеста</b>\n<b>" + esc(author) + "</b> добавил идею «" + esc(item.name || item.id) +
          "». В черновике: " + result.count + "." });
    return json({ ok: true, id: result.id, count: result.count, where: result.where }, 200, cors);
  }

  // Правка текста уже заведённой идеи — в черновике (where:"draft") или в опубликованном
  // выпуске (where:"issue"). Меняются ТОЛЬКО описательные поля: цифры, график и параметры
  // выведены из продукта автоматически, и при исправлении опечатки трогать их нечего —
  // так правка не может разойтись с витриной. Пустая строка в необязательном поле = убрать его.
  if (data.action === "digest_edit") {
    const eid = cleanStr(data.id, 60);
    if (!eid) return json({ ok: false, error: "no_id" }, 422, cors);
    const where = data.where === "issue" ? "issue" : "draft";
    const src = data.item || {};
    const patch = {};
    for (const k of ["name", "teaser", "hypothesis", "situation", "conclusion"]) {
      if (typeof src[k] === "string") patch[k] = cleanStr(src[k]);
    }
    if (Array.isArray(src.factors)) {
      patch.factors = src.factors.map((x) => cleanStr(x, 200)).filter(Boolean).slice(0, 8);
    }
    // refresh — цифры идеи, выведенные админкой заново из продукта (срок, цена, график,
    // базовый актив): поменялся сам продукт. Проходят тот же белый список, что новая
    // идея; поле, которого в новом выводе нет, из идеи убирается — иначе остался бы
    // хвост от прежнего продукта (например, «Кому подходит» корзины).
    const DG_REFRESH = ["family", "kind", "underlying", "tenor", "how", "payout", "audience", "risk",
                        "src", "metric", "p", "payoff", "fx"];
    let refresh = null;
    if (src.refresh && typeof src.refresh === "object") {
      const { item: r } = sanitizeItem("digest", src.refresh);
      const lack = ["family", "kind", "underlying", "how", "payout"].filter((k) => !r[k]);
      if (lack.length) return json({ ok: false, error: "refresh_missing: " + lack.join(", ") }, 422, cors);
      refresh = r;
    }
    if (!Object.keys(patch).length && !refresh) return json({ ok: false, error: "nothing_to_edit" }, 422, cors);
    // тизер и гипотеза обязательны — их нельзя опустошить правкой
    for (const k of ["teaser", "hypothesis"]) {
      if (patch[k] === "") return json({ ok: false, error: "empty: " + k }, 422, cors);
    }
    let result;
    try {
      result = await commitDigestFile(env, (obj) => {
        const list = where === "issue"
          ? ((obj.issues && obj.issues[0] && obj.issues[0].ideas) || null)
          : obj.draft.ideas;
        if (!list) throw new Error("no_issue");
        const idea = list.find((i) => i.id === eid);
        if (!idea) throw new Error("not_found");
        for (const k of Object.keys(patch)) {
          const v = patch[k];
          if (v === "" || (Array.isArray(v) && !v.length)) delete idea[k];
          else idea[k] = v;
        }
        if (refresh) {
          for (const k of DG_REFRESH) {
            if (refresh[k] != null) idea[k] = refresh[k];
            else delete idea[k];
          }
        }
        return { msg: "Дайджест: правка идеи " + (idea.name || eid) + (refresh ? " + цифры из продукта" : "") +
                      (where === "issue" ? " (в выпуске)" : " (в черновике)") + " (от " + author + ")",
                 out: { id: eid, where } };
      });
    } catch (e) { return json({ ok: false, error: String(e && e.message || e) }, 502, cors); }
    // Правка опубликованного выпуска меняет клиентский PDF и витрину — Руслану сообщаем всегда
    if (env.ADMIN_CHAT_ID) {
      await tg(env, "sendMessage", { chat_id: env.ADMIN_CHAT_ID, parse_mode: "HTML",
        text: "✏️ <b>Правка дайджеста</b>\n<b>" + esc(author) + "</b> поправил текст идеи «" + esc(eid) + "» " +
              (refresh ? "и обновил цифры из продукта" + (refresh.tenor ? " (срок — " + esc(refresh.tenor) + ")" : "") + " " : "") +
              (where === "issue" ? "в <b>опубликованном выпуске</b> — PDF пересоберётся автоматически."
                                 : "в черновике.") });
    }
    // refreshed — админка пишет «цифры обновлены» только по этому подтверждению:
    // старый воркер поле refresh молча пропускал бы, и сейлз думал бы, что срок встал.
    return json({ ok: true, id: result.id, where: result.where, refreshed: !!refresh }, 200, cors);
  }

  if (data.action === "digest_remove") {
    const rid = cleanStr(data.id, 60);
    if (!rid) return json({ ok: false, error: "no_id" }, 422, cors);
    let result;
    try {
      result = await commitDigestFile(env, (obj) => {
        const before = obj.draft.ideas.length;
        obj.draft.ideas = obj.draft.ideas.filter((i) => i.id !== rid);
        if (obj.draft.ideas.length === before) throw new Error("not_found");
        return { msg: "Черновик дайджеста: −идея " + rid + " (от " + author + ")",
                 out: { count: obj.draft.ideas.length } };
      });
    } catch (e) { return json({ ok: false, error: String(e && e.message || e) }, 502, cors); }
    return json({ ok: true, count: result.count }, 200, cors);
  }

  if (data.action === "digest_publish") {
    let result;
    try {
      result = await commitDigestFile(env, (obj) => {
        if (!obj.draft.ideas.length) throw new Error("empty_draft");
        const now = new Date(Date.now() + 3 * 3600 * 1000);   // МСК = UTC+3
        const dd = String(now.getUTCDate()).padStart(2, "0");
        const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
        const yy = now.getUTCFullYear();
        const id = yy + "-" + mm + "-" + dd;
        const MON = ["января", "февраля", "марта", "апреля", "мая", "июня",
                     "июля", "августа", "сентября", "октября", "ноября", "декабря"];
        obj.issues = obj.issues.filter((x) => x.id !== id);   // не плодим дубль за один день
        obj.issues.unshift({
          id, date: dd + "." + mm + "." + yy,
          label: now.getUTCDate() + " " + MON[now.getUTCMonth()] + " " + yy,
          summary: obj.draft.ideas.map((i) => i.underlying || i.name).slice(0, 7).join(", "),
          intro: "Идеи недели: по каждой — гипотеза, рыночная ситуация, факторы и параметры выпуска.",
          qualNote: "Продукты доступны только квалифицированным инвесторам. Не является индивидуальной инвестиционной рекомендацией.",
          ideas: obj.draft.ideas,
          pdf: "docs/digest/rumberg-digest-" + id + ".pdf",
          pdfName: "Румберг Дайджест " + dd + "." + mm + ".pdf",
        });
        obj.draft = { ideas: [] };
        return { msg: "Дайджест: опубликован выпуск " + id + " (" + obj.issues[0].ideas.length + " идей, от " + author + ")",
                 out: { id, count: obj.issues[0].ideas.length } };
      });
    } catch (e) {
      const m = String(e && e.message || e);
      return json({ ok: false, error: m === "empty_draft" ? "empty_draft" : m }, m === "empty_draft" ? 422 : 502, cors);
    }
    await tg(env, "sendMessage", { chat_id: env.ADMIN_CHAT_ID, parse_mode: "HTML",
      text: "📢 <b>Опубликован дайджест</b>\n<b>" + esc(author) + "</b> выпустил дайджест от " + esc(result.id) +
            " (" + result.count + " идей). PDF соберётся сам, сайт обновится за 1–3 минуты." });
    return json({ ok: true, id: result.id, count: result.count }, 200, cors);
  }

  // ── СУДЬБА ЗАЯВКИ: статус и отзыв ──
  // Очередь модерации живёт сообщениями в Telegram, и браузер её не видит:
  // сейлз узнавал об отказе только от Руслана. Теперь решение модератора
  // записывается в KV по message_id карточки, а админка его спрашивает.
  // Заодно автор может отозвать свою заявку, пока по ней не нажали.
  if (data.action === "req_status") {
    const ids = Array.isArray(data.mids) ? data.mids.slice(0, 40) : [];
    const out = {};
    if (env.POST_KV) {
      for (const m of ids) {
        const k = String(m).replace(/\D/g, "");
        if (!k) continue;
        try {
          const v = await env.POST_KV.get("req:" + k, "json");
          if (v) out[k] = v;
        } catch (e) { /* статус необязателен */ }
      }
    }
    return json({ ok: true, status: out }, 200, cors);
  }

  // Отзыв: правим СВОЮ же карточку в Telegram и снимаем кнопки, чтобы модератор
  // не нажал ✅ по ошибке уже после отзыва.
  if (data.action === "withdraw") {
    const mid = parseInt(String(data.mid || "").replace(/\D/g, ""), 10);
    if (!mid) return json({ ok: false, error: "no_mid" }, 422, cors);
    const st = env.POST_KV ? await env.POST_KV.get("req:" + mid, "json").catch(() => null) : null;
    if (st && st.s !== "wait") return json({ ok: false, error: "already_decided" }, 409, cors);
    const r = await tg(env, "editMessageText", {
      chat_id: env.ADMIN_CHAT_ID, message_id: mid, parse_mode: "HTML",
      text: "⛔ <b>Отозвано автором</b> · " + esc(author) + "\nЗаявка отменена до решения — ничего делать не нужно.",
    });
    if (!r.ok) return json({ ok: false, error: "telegram_failed" }, 502, cors);
    if (env.POST_KV) {
      try {
        await env.POST_KV.put("req:" + mid, JSON.stringify({ s: "withdrawn", by: author, ts: Date.now() }),
                              { expirationTtl: REQ_TTL });
      } catch (e) {}
    }
    return json({ ok: true }, 200, cors);
  }

  // ── ПАРТНЁРЫ И ИХ СДЕЛКИ ИЗ АДМИНКИ ──
  // Конвейер (решение Руслана 26.08.2026): НОВОГО ПАРТНЁРА сейлз заводит заявкой
  // с его ✅ (partner_create → карточка → pinfo в KV), а СДЕЛКИ под заведённого
  // партнёра пишутся СРАЗУ, без одобрения — Руслану уходит отбивка без кнопок.
  // Ключ партнёра админку по-прежнему не открывает (есть тест), так что вписать
  // вознаграждение самому себе партнёр не может. Ключ входа на стол остаётся
  // ручным секретом PARTNER_KEYS — его добавляет только Руслан в Cloudflare.

  // Список партнёров для выпадающего списка: отдаём ТОЛЬКО метки (не ключи) и
  // сводку по сделкам, чтобы сейлз видел, что уже заведено, и не задваивал.
  if (data.action === "partners") {
    const refs = await partnerRefs(env, true);
    // Кто может войти на стол и у кого ключ ещё ждёт: ОДИН list по pkey — срок
    // показа продублирован в metadata, поэтому значения (а с ними открытые ключи)
    // читать не нужно. Сбой list отдаёт флаги как null: «не знаем» и «входа нет» —
    // разные вещи, а второе отправило бы сейлза гасить рабочий ключ перевыпуском.
    const hasKey = new Set(keyPairs(env.PARTNER_KEYS).map(function (x) { return x[0]; }));
    const ready = new Set();
    let flagsOk = true;
    if (env.POST_KV) {
      try {
        const now = Date.now();
        const k = await env.POST_KV.list({ prefix: "pkey:", limit: 1000 });
        for (const x of k.keys) {
          const r2 = x.name.slice(5);
          hasKey.add(r2);
          if (x.metadata && x.metadata.until && x.metadata.until > now) ready.add(r2);
        }
      } catch (e) { flagsOk = false; }
    }
    const out = [];
    for (const ref of refs) {
      const list = await dealsGet(env, ref);
      let sum = 0;
      for (const d of list) sum += Number(d.reward) || 0;
      const info = await pinfoGet(env, ref);
      out.push({ ref: ref, name: (info && info.name) || "", count: list.length, reward: sum,
                 hasKey: flagsOk ? hasKey.has(ref) : null, keyReady: flagsOk ? ready.has(ref) : null });
    }
    out.sort(function (a, b) { return a.ref < b.ref ? -1 : 1; });
    return json({ ok: true, partners: out }, 200, cors);
  }

  // Забрать выданный ключ входа — ОДИН раз. Ключ лежит в pshow только до первого
  // показа: дальше его нет ни у кого, кроме партнёра, и перевыпуск делает Руслан
  // (/partnerkey). Руслану уходит след — кто и когда забрал.
  if (data.action === "partner_key") {
    if (!env.POST_KV) return json({ ok: false, error: "kv_not_configured" }, 503, cors);
    const ref = cleanStr(data.ref, 40).toLowerCase();
    if (!(await partnerRefs(env, true)).includes(ref)) return json({ ok: false, error: "bad_ref" }, 422, cors);
    let got;
    try { got = await takeDeskKey(env, ref, author); }
    catch (e) { return json({ ok: false, error: "kv_key_failed" }, 502, cors); }
    if (got.error) return json({ ok: false, error: got.error }, 404, cors);
    // След Руслану — только на ПЕРВЫЙ показ: повтор в окне 15 минут это тот же
    // сейлз, у которого не доехал ответ, и второе уведомление сбивало бы с толку.
    if (got.first) {
      const note = tg(env, "sendMessage", {
        chat_id: env.ADMIN_CHAT_ID, parse_mode: "HTML", disable_web_page_preview: true,
        text: "🔑 <b>Ключ входа забран</b>\nПартнёр: <b>" + esc(ref) + "</b> · забрал <b>" +
              esc(author) + "</b>\n<i>Дальше ключ есть только у партнёра. Перевыпуск — " +
              "<code>/partnerkey " + esc(ref) + "</code></i>",
      }).catch(function () {});
      // Не задерживаем ответ: ключ уже в руках, а обрыв на этом шаге стоил бы
      // сейлзу самого ключа.
      if (ctx && ctx.waitUntil) ctx.waitUntil(note); else await note;
    }
    return json({ ok: true, ref: ref, key: got.key }, 200, cors);
  }

  // Заявка на нового партнёра — единственный шаг конвейера, который остаётся
  // под ✅ Руслана: партнёр — это контрагент. Метка занята (ключом, реквизитами
  // или сейлзом) — отказ сразу, до карточки.
  if (data.action === "partner_create") {
    if (!env.POST_KV) return json({ ok: false, error: "kv_not_configured" }, 503, cors);
    const ref = cleanStr(data.ref, 40).toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]{0,39}$/.test(ref)) return json({ ok: false, error: "bad_new_ref" }, 422, cors);
    // «boss» — служебная метка сводного кабинета (соль хэша bkey), партнёру её не отдаём.
    const taken = new Set((await partnerRefs(env, true)).concat(knownRefs(env), ["boss"]));
    if (taken.has(ref)) return json({ ok: false, error: "ref_taken" }, 422, cors);
    // Ключ под меткой мог остаться от прежнего контрагента (реквизиты сняли, а
    // вход — нет): новый партнёр получил бы метку, на которую у чужого человека
    // уже есть рабочий ключ.
    try {
      if (await env.POST_KV.get("pkey:" + ref, "json")) {
        return json({ ok: false, error: "ref_taken" }, 422, cors);
      }
    } catch (e) { /* не смогли проверить — дальше перепроверит ✅ */ }
    // У освободившейся метки (/partnerrm) могла остаться книга сделок прежнего
    // контрагента — новый партнёр унаследовал бы чужие объёмы и вознаграждения.
    if ((await dealsGet(env, ref)).length) return json({ ok: false, error: "ref_has_deals" }, 422, cors);
    const p = { name: cleanStr(data.name, 120) };
    if (!p.name) return json({ ok: false, error: "no_name" }, 422, cors);
    const inn = cleanStr(data.inn, 20).replace(/\D/g, "");
    if (inn) {
      if (inn.length !== 10 && inn.length !== 12) return json({ ok: false, error: "bad_inn" }, 422, cors);
      p.inn = inn;
    }
    // ОГРН и ОГРНИП различаются числом цифр (13 / 15) — поле в форме одно.
    const ogrn = cleanStr(data.ogrn, 20).replace(/\D/g, "");
    if (ogrn) {
      if (ogrn.length === 13) p.ogrn = ogrn;
      else if (ogrn.length === 15) p.ogrnip = ogrn;
      else return json({ ok: false, error: "bad_ogrn" }, 422, cors);
    }
    const contract = cleanStr(data.contract, 60);
    if (contract) p.contract = contract;
    const ppayload = JSON.stringify({ s: "partner", by: author, ref: ref, p: p });
    const ptext =
      "🆕 <b>Заявка на нового партнёра</b> · от <b>" + esc(author) + "</b>\n" +
      pinfoText(ref, p) +
      "\n\nПосле «Завести» бот сам выдаст ключ входа в рабочий стол и покажет его здесь, " +
      "а сейлзы смогут записывать сделки этого партнёра без одобрения." +
      "\n\n<pre>" + esc(ppayload) + "</pre>";
    const pr = await tg(env, "sendMessage", {
      chat_id: env.ADMIN_CHAT_ID, text: ptext, parse_mode: "HTML", disable_web_page_preview: true,
      reply_markup: { inline_keyboard: [[
        { text: "✅ Завести", callback_data: "pub" },
        { text: "❌ Отклонить", callback_data: "rej" },
      ]] },
    });
    if (!pr.ok) return json({ ok: false, error: "telegram_failed" }, 502, cors);
    // tg() отдаёт сырой Response — message_id лежит в JSON-теле, без разбора mid
    // был бы undefined и статус заявки в «Моих заявках» не обновлялся бы никогда.
    const pj = await pr.json().catch(() => null);
    return json({ ok: true, mid: (pj && pj.result && pj.result.message_id) || 0 }, 200, cors);
  }

  // Сделки одного партнёра — чтобы сейлз мог свериться и снять ошибочную запись.
  if (data.action === "deals_list") {
    const ref = cleanStr(data.ref, 40).toLowerCase();
    if (!(await partnerRefs(env, true)).includes(ref)) {
      return json({ ok: false, error: "bad_ref" }, 422, cors);
    }
    const list = (await dealsGet(env, ref)).slice().sort(function (a, b) {
      return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
    });
    return json({ ok: true, ref: ref, deals: list }, 200, cors);
  }

  // Новая сделка. Проверки те же, что у команды /deal: чужая метка, непонятная
  // дата, нечисловые суммы и вознаграждение больше объёма — отказ сразу.
  // Пишется БЕЗ одобрения (решение Руслана 26.08.2026) — ему уходит отбивка
  // без кнопок. Гонка двух сейлзов за один ключ deals:<метка> теоретически
  // возможна (KV ~1 запись/сек), но сделки по одному партнёру заводит один
  // человек — принято осознанно.
  if (data.action === "deal") {
    if (!env.POST_KV) return json({ ok: false, error: "kv_not_configured" }, 503, cors);
    const ref = cleanStr(data.ref, 40).toLowerCase();
    if (!(await partnerRefs(env, true)).includes(ref)) {
      return json({ ok: false, error: "bad_ref" }, 422, cors);
    }
    const product = cleanStr(data.product, 80);
    if (!product) return json({ ok: false, error: "no_product" }, 422, cors);
    const date = dealDate(cleanStr(data.date, 20));
    if (!date) return json({ ok: false, error: "bad_date" }, 422, cors);
    const volume = dealNum(data.volume);
    if (volume === null || volume <= 0) return json({ ok: false, error: "bad_volume" }, 422, cors);
    const reward = dealNum(data.reward);
    if (reward === null || reward < 0) return json({ ok: false, error: "bad_reward" }, 422, cors);
    // Вознаграждение больше объёма — почти всегда опечатка в разряде.
    if (reward > volume) return json({ ok: false, error: "reward_gt_volume" }, 422, cors);
    let isin = cleanStr(data.isin, 12).toUpperCase();
    if (isin && !/^RU[0-9A-Z]{10}$/.test(isin)) return json({ ok: false, error: "bad_isin" }, 422, cors);

    const deal = {
      id: Math.random().toString(36).slice(2, 8),
      product: product, isin: isin, date: date, volume: volume, reward: reward,
      currency: "RUB", status: "paid", ts: Date.now(),
    };
    // Чтение книги СТРОГОЕ: dealsGet глотает ошибки и отдаёт [], а здесь пустой
    // список ушёл бы в dealsPut и стёр бы всю книгу партнёра одной записью.
    let list;
    try { list = (await env.POST_KV.get("deals:" + ref, "json")) || []; }
    catch (e) { return json({ ok: false, error: "kv_read_failed" }, 502, cors); }
    list.push(deal);
    await dealsPut(env, ref, list);
    // Отбивка Руслану — уже свершившийся факт, кнопок нет. Telegram упал —
    // сделка всё равно записана, заявку не роняем, но честно отдаём notified.
    const dtext =
      "🤝 <b>Сделка заведена</b> (без одобрения) · от <b>" + esc(author) + "</b>\n" +
      "Партнёр: <b>" + esc(ref) + "</b>\n" +
      esc(product) + (isin ? " · <code>" + esc(isin) + "</code>" : "") + "\n" +
      "Дата: " + esc(date.split("-").reverse().join(".")) + "\n" +
      "Объём: <b>" + dealMoney(volume, "RUB") + "</b> · вознаграждение: <b>" + dealMoney(reward, "RUB") + "</b>";
    let notified = false;
    try {
      const nr = await tg(env, "sendMessage", {
        chat_id: env.ADMIN_CHAT_ID, text: dtext, parse_mode: "HTML", disable_web_page_preview: true,
      });
      notified = !!(nr && nr.ok);
    } catch (e) { /* отбивка не критична */ }
    return json({ ok: true, id: deal.id, direct: true, notified: notified }, 200, cors);
  }

  // Снятие ошибочной сделки — тоже сразу, иначе сейлз, заведший сделку без
  // одобрения, чинил бы свою же опечатку через Руслана. Отбивка сохраняет след.
  if (data.action === "deal_remove") {
    if (!env.POST_KV) return json({ ok: false, error: "kv_not_configured" }, 503, cors);
    const ref = cleanStr(data.ref, 40).toLowerCase();
    const dealId = cleanStr(data.id, 20);
    if (!(await partnerRefs(env, true)).includes(ref)) {
      return json({ ok: false, error: "bad_ref" }, 422, cors);
    }
    if (!dealId) return json({ ok: false, error: "no_id" }, 422, cors);
    let list;
    try { list = (await env.POST_KV.get("deals:" + ref, "json")) || []; }
    catch (e) { return json({ ok: false, error: "kv_read_failed" }, 502, cors); }
    const gone = list.find(function (x) { return x.id === dealId; });
    if (!gone) return json({ ok: false, error: "not_found" }, 404, cors);
    await dealsPut(env, ref, list.filter(function (x) { return x.id !== dealId; }));
    const rtext =
      "🗑 <b>Сделка снята</b> (без одобрения) · от <b>" + esc(author) + "</b>\n" +
      "Партнёр: <b>" + esc(ref) + "</b>\n" +
      esc(gone.product || dealId) + " · объём " + dealMoney(gone.volume || 0, "RUB") +
      " · вознаграждение " + dealMoney(gone.reward || 0, "RUB");
    let notified = false;
    try {
      const nr = await tg(env, "sendMessage", {
        chat_id: env.ADMIN_CHAT_ID, text: rtext, parse_mode: "HTML", disable_web_page_preview: true,
      });
      notified = !!(nr && nr.ok);
    } catch (e) { /* отбивка не критична */ }
    return json({ ok: true, direct: true, notified: notified }, 200, cors);
  }

  // ── Цена и объём к продаже на сегодня у размещения ──
  // Сейлз обновляет их каждый день, поэтому БЕЗ одобрения (как сделки
  // партнёров): ✅ раз в день на каждый выпуск превратился бы в рутину Руслана,
  // а цена ждала бы его ответа. Ему уходит отбивка, след — в коммите. Опечатку
  // в разряде ловит порог: скачок больше OT_JUMP от прежней цены сервер
  // принимает только с подтверждением (confirm), форма его спрашивает.
  if (data.action === "offering_today") {
    const oid = cleanStr(data.id, 60);
    if (!oid) return json({ ok: false, error: "no_id" }, 422, cors);
    const clear = data.clear === true;
    let price = null, volume = null;
    if (!clear) {
      price = Number(data.price);
      if (!isFinite(price) || price <= 0 || price > 1000) return json({ ok: false, error: "ot_bad_price" }, 422, cors);
      price = Math.round(price * 100) / 100;
      volume = Number(data.volume);
      if (!Number.isInteger(volume) || volume < 0 || volume > 1e8) return json({ ok: false, error: "ot_bad_volume" }, 422, cors);
    }
    const now = new Date(Date.now() + 3 * 3600 * 1000);
    const stamp = { date: mskDate().key, time: String(now.getUTCHours()).padStart(2, "0") + ":" + String(now.getUTCMinutes()).padStart(2, "0") };
    let res;
    try {
      res = await setOfferingToday(env, { oid, price, volume, clear, by: author, confirm: data.confirm === true, stamp });
    } catch (e) {
      const m = String((e && e.message) || e);
      if (m === "not_found") return json({ ok: false, error: "ot_not_found" }, 404, cors);
      if (m === "big_change") return json({ ok: false, error: "ot_big_change", prev: e.prev }, 409, cors);
      if (m === "github_not_configured") return json({ ok: false, error: "not_configured" }, 503, cors);
      return json({ ok: false, error: "ot_publish_failed" }, 502, cors);
    }
    if (res.unchanged) return json({ ok: true, direct: true, unchanged: true, today: res.today || null }, 200, cors);
    const was = res.prev;
    const fmtT = (t) => t ? String(t.price).replace(".", ",") + "% · " + Number(t.volume).toLocaleString("ru-RU") + " шт." : "не было";
    const otext =
      (clear ? "🧹 <b>Цена и объём сняты с витрины</b>" : "💱 <b>Цена и объём на сегодня</b>") +
      " (без одобрения) · от <b>" + esc(author) + "</b>\n" +
      esc(res.name || oid) + "\n" +
      (clear ? "Было: " + esc(fmtT(was)) : "Стало: <b>" + esc(fmtT(res.today)) + "</b>" + (was ? " · было " + esc(fmtT(was)) : ""));
    let notified = false;
    try {
      const nr = await tg(env, "sendMessage", {
        chat_id: env.ADMIN_CHAT_ID, text: otext, parse_mode: "HTML", disable_web_page_preview: true,
      });
      notified = !!(nr && nr.ok);
    } catch (e) { /* отбивка не критична, цена уже на сайте */ }
    return json({ ok: true, direct: true, today: res.today || null, notified: notified }, 200, cors);
  }

  const section = cleanStr(data.section, 20);
  if (!SUBMIT_SECTIONS[section]) return json({ ok: false, error: "bad_section" }, 422, cors);

  // Снятие продукта с сайта — заявка тоже идёт через аппрув модератора
  if (data.action === "remove") {
    const rmId = cleanStr(data.id, 60);
    const rmName = cleanStr(data.name, 120);
    if (!rmId) return json({ ok: false, error: "no_id" }, 422, cors);
    const rpayload = JSON.stringify({ s: section, by: author, rm: rmId });
    const rtext =
      "🗑 <b>Заявка на снятие</b>\n" +
      "Раздел: <b>" + esc(SUBMIT_SECTIONS[section].label) + "</b> · от <b>" + esc(author) + "</b>\n" +
      esc(rmName || rmId) + "\n\n<pre>" + esc(rpayload) + "</pre>";
    const rr = await tg(env, "sendMessage", {
      chat_id: env.ADMIN_CHAT_ID, text: rtext, parse_mode: "HTML", disable_web_page_preview: true,
      reply_markup: { inline_keyboard: [[
        { text: "✅ Снять", callback_data: "pub" },
        { text: "❌ Отклонить", callback_data: "rej" },
      ]] },
    });
    if (!rr.ok) return json({ ok: false, error: "telegram_failed" }, 502, cors);
    return json({ ok: true, mid: rr.result && rr.result.message_id }, 200, cors);
  }

  // ── Правка размещения: тот же аппрув, но запись не заменяется, а ДОПОЛНЯЕТСЯ ──
  // Форма админки покрывает только простые поля. Корзина, график выплаты, пример
  // расчёта, видео, партнёр и docs в неё не входят — у «Энергетики будущего» это
  // половина карточки. Замена объекта их бы снесла, поэтому правка сливается по
  // НЕПУСТЫМ ключам, а payload помечается ed.
  // Правка продукта доски или размещения. Для доски это важнее всего: раньше
  // опечатка лечилась «снять + завести заново», то есть двумя одобрениями, и у
  // нового продукта появлялся НОВЫЙ id — разосланная клиентам ссылка
  // /p/<id>.html умирала. При правке id не меняется никогда.
  if (data.action === "offering_edit" || data.action === "board_edit") {
    if (section !== "offering" && section !== "board") {
      return json({ ok: false, error: "edit_not_supported" }, 422, cors);
    }
    const { item: eitem } = sanitizeItem(section, data.item || {});
    if (!eitem.id) return json({ ok: false, error: "no_id" }, 422, cors);
    const changed = Object.keys(eitem).filter((k) => k !== "id");
    if (!changed.length) return json({ ok: false, error: "nothing_to_change" }, 422, cors);
    const epayload = JSON.stringify({ s: section, by: author, ed: 1, item: eitem });
    if (epayload.length > 3400) return json({ ok: false, error: "too_long" }, 422, cors);
    const etext =
      "✏️ <b>Правка " + (section === "board" ? "продукта доски" : "размещения") + "</b>\n" +
      "id: <b>" + esc(eitem.id) + "</b> · от <b>" + esc(author) + "</b>\n" +
      "Меняются поля: " + esc(changed.join(", ")) + "\n" +
      "Остальное остаётся как было" + (section === "board" ? "" : " — корзина, график, пример, видео, документы") + ".\n\n" +
      "<pre>" + esc(epayload) + "</pre>";
    const er = await tg(env, "sendMessage", {
      chat_id: env.ADMIN_CHAT_ID, text: etext, parse_mode: "HTML", disable_web_page_preview: true,
      reply_markup: { inline_keyboard: [[
        { text: "✅ Применить", callback_data: "pub" },
        { text: "❌ Отклонить", callback_data: "rej" },
      ]] },
    });
    if (!er.ok) return json({ ok: false, error: "telegram_failed" }, 502, cors);
    return json({ ok: true, mid: er.result && er.result.message_id }, 200, cors);
  }

  const { item, missing } = sanitizeItem(section, data.item || {});
  if (missing.length) return json({ ok: false, error: "missing: " + missing.join(", ") }, 422, cors);

  const payload = JSON.stringify({ s: section, by: author, item });
  if (payload.length > 3400) return json({ ok: false, error: "too_long" }, 422, cors);

  const cfg = SUBMIT_SECTIONS[section];
  const brief = [item.name, item.underlying, item.isin, item.price != null ? "цена " + item.price : null,
    item.quote != null ? "котировка " + item.quote : null,
    item.digitalPct != null ? "выплата " + item.digitalPct + "% при пороге " +
      (item.strike != null ? item.strike : 100) + "%" : null].filter(Boolean).join(" · ");
  const text =
    "🆕 <b>Заявка на публикацию</b>\n" +
    "Раздел: <b>" + esc(cfg.label) + "</b> · от <b>" + esc(author) + "</b>\n" +
    esc(brief) + "\n\n" +
    "<pre>" + esc(payload) + "</pre>";

  const r = await tg(env, "sendMessage", {
    chat_id: env.ADMIN_CHAT_ID, text, parse_mode: "HTML", disable_web_page_preview: true,
    reply_markup: { inline_keyboard: [[
      { text: "✅ Опубликовать", callback_data: "pub" },
      { text: "❌ Отклонить", callback_data: "rej" },
    ]] },
  });
  if (!r.ok) return json({ ok: false, error: "telegram_failed" }, 502, cors);
  return json({ ok: true, mid: r.result && r.result.message_id }, 200, cors);
}

// --- Публикация: правка data-файла в GitHub через Contents API ---
function b64encodeUtf8(str) {
  return b64encodeBytes(new TextEncoder().encode(str));
}
function b64encodeBytes(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(bin);
}
function b64decodeUtf8(b64) {
  const bin = atob(b64.replace(/\n/g, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function ghHeaders(env) {
  return { "Authorization": "Bearer " + env.GITHUB_TOKEN, "Accept": "application/vnd.github+json",
           "User-Agent": "so-leads-worker", "Content-Type": "application/json" };
}

function uniqueId(id, taken) {
  let out = id, n = 2;
  while (taken.has(out)) { out = id + "-" + n; n++; }
  return out;
}

// Транслит-слаг из названия — чтобы сейлз не вводил id руками (id генерится сам).
const TRANSLIT = { а:"a",б:"b",в:"v",г:"g",д:"d",е:"e",ё:"e",ж:"zh",з:"z",и:"i",й:"y",к:"k",л:"l",м:"m",
  н:"n",о:"o",п:"p",р:"r",с:"s",т:"t",у:"u",ф:"f",х:"h",ц:"c",ч:"ch",ш:"sh",щ:"sch",ъ:"",ы:"y",ь:"",э:"e",ю:"yu",я:"ya" };
function slugId(s) {
  const out = String(s || "").toLowerCase().split("").map((ch) => (TRANSLIT[ch] != null ? TRANSLIT[ch] : ch)).join("")
    .replace(/[^\w.-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 50);
  return out || "idea";
}

// Прямая правка data/digest.js в GitHub (для самообслуживания дайджеста, без модерации).
// mutate(obj) меняет объект на месте и возвращает { msg, out }; повтор при устаревшем sha.
async function commitDigestFile(env, mutate) {
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) throw new Error("github_not_configured");
  const branch = env.GITHUB_BRANCH || "main";
  const api = "https://api.github.com/repos/" + env.GITHUB_REPO + "/contents/data/digest.js";
  for (let attempt = 0; attempt < 3; attempt++) {
    const g = await fetch(api + "?ref=" + branch, { headers: ghHeaders(env) });
    if (!g.ok) throw new Error("github_get_" + g.status);
    const meta = await g.json();
    const text = b64decodeUtf8(meta.content);
    const obj = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    if (!obj.draft || !Array.isArray(obj.draft.ideas)) obj.draft = { ideas: [] };
    const { msg, out } = mutate(obj);                    // бросит — прокинется наверх
    const put = await fetch(api, {
      method: "PUT", headers: ghHeaders(env),
      body: JSON.stringify({ message: msg, content: b64encodeUtf8(renderDataFile("data/digest.js", obj)),
                             sha: meta.sha, branch }),
    });
    if (put.ok) return out;
    if (put.status !== 409) throw new Error("github_put_" + put.status);
    // 409 — параллельная правка, sha устарел: перечитываем и повторяем
  }
  throw new Error("github_conflict");
}

// Выпуск разборов в data/research.js: читаем файл, подменяем выпуск за ту же дату,
// пишем обратно. Слияние, а не перезапись: за другие дни там могут лежать записи,
// добавленные руками, и публикация не должна их стирать.
async function commitResearchIssue(env, issue) {
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) throw new Error("github_not_configured");
  const branch = env.GITHUB_BRANCH || "main";
  const api = "https://api.github.com/repos/" + env.GITHUB_REPO + "/contents/data/research.js";
  for (let attempt = 0; attempt < 3; attempt++) {
    let obj = { updated: issue.date, issues: [] }, sha;
    const g = await fetch(api + "?ref=" + branch, { headers: ghHeaders(env) });
    if (g.ok) {
      const meta = await g.json();
      sha = meta.sha;
      const text = b64decodeUtf8(meta.content);
      // Срез от ПРИСВОЕНИЯ, а не от первой скобки: в шапке файла живёт комментарий,
      // и в нём тоже бывают фигурные скобки (шаблон записи).
      const at = text.indexOf("window.RESEARCH");
      const from = at >= 0 ? text.indexOf("{", at) : -1;
      if (from >= 0) {
        try { obj = JSON.parse(text.slice(from, text.lastIndexOf("}") + 1)); }
        catch (e) { /* битый файл не должен ронять публикацию — соберём заново */ }
      }
    }
    if (!Array.isArray(obj.issues)) obj.issues = [];
    obj.issues = [issue].concat(obj.issues.filter((x) => x && x.id !== issue.id)).slice(0, RESEARCH_KEEP);
    obj.updated = issue.date;
    const body = RESEARCH_FILE_HEAD + "window.RESEARCH = " + JSON.stringify(obj, null, 1) + ";\n";
    const put = await fetch(api, {
      method: "PUT", headers: ghHeaders(env),
      body: JSON.stringify({ message: "Разборы: выпуск за " + issue.date,
                             content: b64encodeUtf8(body), sha, branch }),
    });
    if (put.ok) return;
    if (put.status !== 409) throw new Error("research_put_" + put.status);
    // 409 — параллельная правка: перечитываем и повторяем
  }
  throw new Error("research_conflict");
}

// --- Персональные превью продуктов: p/<id>.html с og-тегами + редирект на карточку ---
// Скрапер превью (Telegram) не исполняет JS, поэтому нужна статичная страница на продукт.
// Шаблон 1:1 с make_product_pages.py — чтобы массовая регенерация не давала лишних диффов.
const SHELL_BASE = "https://invest.rumberg.ru";
const SHELL_TYPE_LABEL = { discount: "Дисконтная облигация", protection: "Облигация с защитой капитала", warrant: "Варрант", digital: "Купонный варрант", booster: "Бустер", autocall: "Автоколл", revconv: "Реверс-конвертибл", rcdigital: "Реверс-конвертибл с условным купоном" };
function shellEsc(s) { return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
function shellDesc(item) {
  const tl = SHELL_TYPE_LABEL[item.type] || "Структурный продукт";
  const ua = item.underlying || "";
  const parts = [tl + (ua ? " на " + ua : "")];
  const shellNum = (v) => String(v).replace(".", ",");
  if (item.type === "autocall" || item.type === "revconv") {
    // quote у обоих = КУПОН годовых, не цена входа (вход по номиналу)
    const cpn = item.couponPa != null ? item.couponPa : item.quote;
    if (cpn != null) parts.push("купон " + shellNum(cpn) + "% годовых");
    if (item.type === "revconv") parts.push("страйк " + shellNum(item.strike != null ? item.strike : 100) + "%");
  } else if (item.type === "rcdigital") {
    // купон ЗА СРОК (одна выплата на дату оценки), не годовой; вход по номиналу —
    // без этой ветки превью печатало «котировка 28,5% от номинала», то есть цену входа
    const cpn = item.couponPct != null ? item.couponPct : item.quote;
    if (cpn != null) {
      parts.push("купон " + shellNum(cpn) + "% номинала при уровне от " +
        shellNum(item.strike != null ? item.strike : 100) + "%");
    }
    parts.push("ниже страйка купона нет");
  } else if (item.type === "digital") {
    // у купонного варранта в превью важнее смысл: фиксированная выплата и её порог
    if (item.digitalPct != null) {
      parts.push("выплата " + shellNum(item.digitalPct) + "% номинала при уровне от " +
        shellNum(item.strike != null ? item.strike : 100) + "%");
    }
    if (item.quote != null) parts.push("премия " + shellNum(item.quote) + "%");
  } else if (item.type === "protection") {
    // вход по номиналу; для превью полезнее участие, чем «котировка 100%»
    parts.push("вход по номиналу" + (item.participation
      ? " · участие " + shellNum(Math.round(item.participation * 100)) + "%" : ""));
  } else if (item.quote != null) {
    // у бустера quote = коэффициент участия, не цена (как в make_product_pages.py)
    parts.push(item.type === "booster"
      ? "коэффициент участия " + shellNum(item.quote) + "%"
      : "котировка " + shellNum(item.quote) + "% от номинала");
  }
  parts.push("Rumberg — структурные продукты для квалифицированных инвесторов");
  return parts.join(" · ");
}
// Описание выпуска первички — 1:1 с describe_offering() в make_product_pages.py
function shellDescOffering(o) {
  const kind = o.kind || "Выпуск на размещении";
  const parts = [kind];
  if (o.protection && kind.indexOf(o.protection) < 0) parts.push("защита капитала " + o.protection);
  if (o.participation) parts.push("участие в росте " + o.participation);
  // цена входа — ключевая цифра в превью; на витрине всегда с пометкой «индикативно»
  if (o.price != null) parts.push("цена " + String(o.price).replace(".", ",") + "% номинала · индикативно");
  if (o.tenor) parts.push(o.tenor);
  parts.push("Rumberg — структурные продукты для квалифицированных инвесторов");
  return parts.join(" · ");
}
// Есть ли персональная og-картинка продукта в репо (её рендерит make_og_products.py локально).
// Новый продукт из админки картинки ещё не имеет → отдаём общую обложку, чтобы превью
// не оказалось битым; после локального прогона превью само станет персональным.
// Папка og2/ и имя общей обложки с номером: Telegram кэширует картинку превью по её
// адресу, поэтому новый вид обложек = новые адреса. Те же константы — в
// make_product_pages.py (OG_DIR, OG_FALLBACK) и make_og_products.py.
const OG_DIR = "og2";
const OG_FALLBACK = "og-cover-2.jpg";
async function ogImageFor(env, id, branch) {
  const fallback = OG_FALLBACK;
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) return fallback;
  try {
    const r = await fetch("https://api.github.com/repos/" + env.GITHUB_REPO +
      "/contents/" + OG_DIR + "/" + encodeURIComponent(id) + ".jpg?ref=" + branch, { headers: ghHeaders(env) });
    return r.ok ? OG_DIR + "/" + id + ".jpg" : fallback;
  } catch (e) { return fallback; }
}
// section: "board" → редирект на карточку инструмента, "offering" → на выпуск первички
// ogimg: путь картинки превью относительно корня сайта (см. ogImageFor / og_image в питоне)
function productShell(item, section, ogimg) {
  const id = item.id, B = SHELL_BASE;
  const isOffering = section === "offering";
  const target = isOffering ? "/offerings.html#" + id : "/instrument.html?id=" + id;
  // Редирект СОХРАНЯЕТ строку запроса: без этого метка сейлза (?ref=…) терялась на
  // персональной ссылке и до аналитики не доходила вовсе. У карточки в адресе уже
  // есть ?id=, поэтому метка дописывается через &; у размещения адрес заканчивается
  // якорем, и запрос обязан встать ПЕРЕД ним.
  const redir = isOffering
    ? '"/offerings.html"+location.search+"#' + id + '"'
    : '"/instrument.html?id=' + id + '"+location.search.replace("?","&")';
  // Канонический адрес — страница, куда шелл уводит, а не сам шелл: раньше он
  // объявлял каноническим себя и тут же уводил редиректом. Якорь размещения в
  // canonical не входит. ТО ЖЕ собирает canonical_url() в make_product_pages.py.
  const canon = isOffering ? B + "/offerings.html" : B + "/instrument.html?id=" + id;
  const title = shellEsc(item.name || id);
  const desc = shellEsc(isOffering ? shellDescOffering(item) : shellDesc(item));
  const img = ogimg || OG_FALLBACK;
  return [
    '<!DOCTYPE html>', '<html lang="ru">', '<head>', '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>' + title + ' — Rumberg</title>',
    '<meta name="description" content="' + desc + '">',
    '<meta property="og:type" content="website">', '<meta property="og:site_name" content="Rumberg">',
    '<meta property="og:locale" content="ru_RU">',
    '<meta property="og:title" content="' + title + '">',
    '<meta property="og:description" content="' + desc + '">',
    '<meta property="og:url" content="' + B + '/p/' + id + '.html">',
    '<meta property="og:image" content="' + B + '/' + img + '">',
    '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">',
    '<meta property="og:image:alt" content="Rumberg — структурные продукты">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="theme-color" content="#191A2F">',
    '<link rel="canonical" href="' + canon + '">',
    '<script>location.replace(' + redir + ');</script>',
    "<style>html,body{margin:0;height:100%}body{background:#191A2F;color:rgba(242,243,247,.6);font-family:'Onest',system-ui,sans-serif;display:flex;align-items:center;justify-content:center;gap:8px}a{color:#F06E08}</style>",
    '</head>',
    '<body>Открываем продукт… <a href="' + target + '">перейти вручную</a></body>',
    '</html>', '',
  ].join("\n");
}
// Создать/обновить файл в репо (GET sha при наличии, затем PUT).
async function upsertFile(env, path, contentStr, message, branch) {
  const api = "https://api.github.com/repos/" + env.GITHUB_REPO + "/contents/" + path;
  let sha;
  const g = await fetch(api + "?ref=" + branch, { headers: ghHeaders(env) });
  if (g.ok) sha = (await g.json()).sha;
  const body = { message, content: b64encodeUtf8(contentStr), branch };
  if (sha) body.sha = sha;
  const put = await fetch(api, { method: "PUT", headers: ghHeaders(env), body: JSON.stringify(body) });
  if (!put.ok) throw new Error("shell_put_" + put.status);
}
async function deleteFile(env, path, message, branch) {
  const api = "https://api.github.com/repos/" + env.GITHUB_REPO + "/contents/" + path;
  const g = await fetch(api + "?ref=" + branch, { headers: ghHeaders(env) });
  if (!g.ok) return; // файла нет — нечего удалять
  const del = await fetch(api, { method: "DELETE", headers: ghHeaders(env),
    body: JSON.stringify({ message, sha: (await g.json()).sha, branch }) });
  if (!del.ok) throw new Error("shell_del_" + del.status);
}

const FILE_HEADERS = {
  "data/instruments.js":
    '// Файл сгенерирован update_site.py — руками не править (перезапишется при следующем запуске).\n' +
    '// Продукты с "src": "sales" добавлены через админку и сохраняются при перегенерации.\n',
  "data/offerings.js":
    '// ТЕКУЩИЕ РАЗМЕЩЕНИЯ (первичный рынок): выпуски, которые размещаем сейчас или готовим.\n' +
    '// Файл может обновляться автоматикой (админка сейлзов) — тело window.OFFERINGS должно\n' +
    '// оставаться СТРОГИМ JSON (двойные кавычки, без комментариев внутри). Новый выпуск = объект\n' +
    '// в НАЧАЛО items[]. status: "upcoming" | "live". Материалы кладём в docs/.\n',
  "data/digest.js":
    '// Данные дайджеста. Файл может обновляться автоматикой (админка сейлзов) — руками правь аккуратно:\n' +
    '// тело window.DIGEST_ARCHIVE должно оставаться СТРОГИМ JSON (двойные кавычки, без комментариев внутри).\n' +
    '// Новый недельный выпуск = объект в НАЧАЛО issues. issues[0] — всегда актуальный.\n',
  "data/placements.js":
    '// Файл собирается скриптом выгрузки из бэкофиса и админкой сейлзов — руками не править.\n' +
    '// Выпуски с "src": "sales" добавлены через админку; при перегенерации из бэкофиса они\n' +
    '// сохраняются, пока их ISIN не появится в выгрузке (тогда побеждают данные бэкофиса).\n',
};

function renderDataFile(path, obj) {
  const today = new Date().toISOString().slice(0, 10);
  if (path === "data/instruments.js") {
    obj.updated = today;
    return FILE_HEADERS[path] + "// Обновлено: " + today + "\n" +
      "window.SITE_DATA = " + JSON.stringify(obj, null, 2) + ";\n";
  }
  if (path === "data/offerings.js") {
    obj.updated = today;
    return FILE_HEADERS[path] + "window.OFFERINGS = " + JSON.stringify(obj, null, 1) + ";\n";
  }
  if (path === "data/placements.js") {
    obj.updated = today;
    // indent 1 — как пишет fetch_placements.py, чтобы диффы не пухли от переформатирования
    return FILE_HEADERS[path] + "window.PLACEMENTS_DATA = " + JSON.stringify(obj, null, 1) + ";\n";
  }
  // digest
  return FILE_HEADERS[path] + "window.DIGEST_ARCHIVE = " + JSON.stringify(obj, null, 1) + ";\n\n" +
    "// Обратная совместимость: index.html читает window.DIGEST.date (последний выпуск).\n" +
    "window.DIGEST = window.DIGEST_ARCHIVE.issues[0];\n";
}

async function publishItem(env, payload) {
  const { s: section, by, item } = payload;
  const cfg = SUBMIT_SECTIONS[section];
  if (!cfg) throw new Error("bad_section");
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) throw new Error("github_not_configured");
  const branch = env.GITHUB_BRANCH || "main";
  const api = "https://api.github.com/repos/" + env.GITHUB_REPO + "/contents/" + cfg.file;

  for (let attempt = 0; attempt < 2; attempt++) {
    const g = await fetch(api + "?ref=" + branch, { headers: ghHeaders(env) });
    if (!g.ok) throw new Error("github_get_" + g.status);
    const meta = await g.json();
    const text = b64decodeUtf8(meta.content);
    const obj = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));

    let commitMsg, result;
    if (payload.rm) {
      // Размещения ключуются ISIN-ом; снять можно только сейлзовый выпуск —
      // запись бэкофиса всё равно вернулась бы следующей выгрузкой
      const arr = section === "board" ? obj.instruments
        : section === "offering" ? obj.items
        : section === "placement" ? obj.issues
        : obj.issues[0].ideas;
      const kept = section === "placement"
        ? arr.filter((i) => !(i.src === "sales" && i.isin === payload.rm))
        : arr.filter((i) => i.id !== payload.rm);
      if (kept.length === arr.length) throw new Error("not_found");
      if (section === "board") obj.instruments = kept;
      else if (section === "offering") obj.items = kept;
      else if (section === "placement") obj.issues = kept;
      else obj.issues[0].ideas = kept;
      commitMsg = "Админка: снят " + payload.rm + " (от " + by + ")";
      result = { removed: payload.rm };
    } else {
      if (section === "placement") {
        // Дубль ISIN: сейлзовую запись повторная заявка обновляет (исправление опечатки),
        // запись бэкофиса не трогаем — там живые фиксинги и цены
        const dup = obj.issues.find((i) => i.isin === item.isin);
        if (dup && dup.src !== "sales") throw new Error("isin_in_bo");
        obj.issues = obj.issues.filter((i) => !(i.src === "sales" && i.isin === item.isin));
        obj.issues.unshift(item);
      } else if (section === "board") {
        if (payload.ed) {
          // Правка: дополняем запись по НЕПУСТЫМ полям и НЕ трогаем id — иначе
          // персональная ссылка /p/<id>.html, уже разосланная клиентам, умрёт.
          const cur = obj.instruments.find((i) => i.id === item.id);
          if (!cur) throw new Error("not_found");
          if (cur.src !== "sales") throw new Error("not_editable");
          for (const k of Object.keys(item)) {
            const v = item[k];
            if (k === "id" || v === null || v === undefined || v === "") continue;
            cur[k] = v;
          }
          Object.assign(item, cur);
          obj.instruments = obj.instruments.map((i) => (i.id === cur.id ? cur : i));
        } else {
          const taken = new Set(obj.instruments.map((i) => i.id));
          item.id = uniqueId(item.id, taken);
          item.src = "sales";
          obj.instruments.push(item);
        }
      } else if (section === "offering") {
        if (payload.ed) {
          // Правка: ДОПОЛНЯЕМ существующую запись, ничего не удаляя. Пустые поля формы
          // пропускаем — иначе незаполненное поле стирало бы то, что уже опубликовано.
          const cur = obj.items.find((i) => i.id === item.id);
          if (!cur) throw new Error("not_found");
          for (const k of Object.keys(item)) {
            const v = item[k];
            if (k === "id" || v === null || v === undefined || v === "") continue;
            cur[k] = v;
          }
          // Страница превью p/<id>.html собирается из item — после слияния он должен
          // стать ПОЛНОЙ записью, иначе превью потеряет то, чего не было в форме.
          Object.assign(item, cur);
          obj.items = obj.items.map((i) => (i.id === cur.id ? cur : i));
        } else {
          const taken = new Set(obj.items.map((i) => i.id));
          item.id = uniqueId(item.id, taken);
          obj.items.unshift(item);
        }
      } else {
        const ideas = obj.issues[0].ideas;
        const taken = new Set(ideas.map((i) => i.id));
        item.id = uniqueId(item.id, taken);
        ideas.push(item);
      }
      commitMsg = "Админка: " + (payload.ed ? "правка — " : "") + cfg.label + " — " +
        (item.name || item.id) + " (от " + by + ")";
      result = item;
    }

    const put = await fetch(api, {
      method: "PUT", headers: ghHeaders(env),
      body: JSON.stringify({
        message: commitMsg,
        content: b64encodeUtf8(renderDataFile(cfg.file, obj)),
        sha: meta.sha, branch,
      }),
    });
    if (put.ok) {
      // Доска и первичка: создаём/удаляем страницу превью p/<id>.html (у первички редирект
      // на offerings.html#<id>). Не критично для публикации — если сорвётся, продукт всё равно
      // опубликован, а превью подхватится массовой регенерацией (make_product_pages.py).
      if (section === "board" || section === "offering") {
        try {
          if (payload.rm) await deleteFile(env, "p/" + payload.rm + ".html", "Админка: убрана страница превью " + payload.rm, branch);
          else {
            const ogimg = await ogImageFor(env, item.id, branch);
            await upsertFile(env, "p/" + item.id + ".html", productShell(item, section, ogimg), "Админка: страница превью " + item.id, branch);
          }
        } catch (e) { /* превью — необязательное */ }
      }
      return result;
    }
    if (put.status !== 409 && put.status !== 422) throw new Error("github_put_" + put.status);
    // sha устарел (параллельная правка) — перечитываем и пробуем ещё раз
  }
  throw new Error("github_conflict");
}

// Прикрепление эмиссионного документа: байты забираются из KV (там файл ждал
// одобрения) и коммитятся в docs/ + data/placement_docs.js.
// Размер файла по-человечески — теми же единицами, что уже стоят в data/offerings.js
// («965 КБ», «1,7 МБ»): страница показывает эту строку как есть, рядом с типом.
function docSize(bytes) {
  const kb = bytes / 1024;
  if (kb < 1024) return Math.round(kb) + " КБ";
  return (Math.round(kb / 1024 * 10) / 10).toString().replace(".", ",") + " МБ";
}

// Цена и объём к продаже на сегодня (action "offering_today"): поле today у
// размещения в data/offerings.js — { price: % номинала, volume: штук, date, time
// по МСК }. Пишется сразу коммитом, без одобрения. clear — убрать поле совсем.
// Повтор тех же цифр в тот же день коммита не делает: сейлз жмёт кнопку дважды,
// а история git не должна пухнуть пустыми правками.
const OT_JUMP = 0.25;   // скачок цены больше 25% — только с подтверждением
async function setOfferingToday(env, p) {
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) throw new Error("github_not_configured");
  const branch = env.GITHUB_BRANCH || "main";
  const api = "https://api.github.com/repos/" + env.GITHUB_REPO + "/contents/data/offerings.js";
  for (let attempt = 0; attempt < 3; attempt++) {
    const g = await fetch(api + "?ref=" + branch, { headers: ghHeaders(env) });
    if (!g.ok) throw new Error("github_get_" + g.status);
    const meta = await g.json();
    const text = b64decodeUtf8(meta.content);
    const obj = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    const off = (obj.items || []).find((i) => i.id === p.oid);
    if (!off) throw new Error("not_found");
    const prev = off.today && off.today.price != null ? off.today : null;
    let msg;
    if (p.clear) {
      if (!off.today) return { unchanged: true, name: off.name, today: null };
      delete off.today;
      msg = "Админка: цена и объём сняты — " + (off.name || off.id) + " (от " + p.by + ")";
    } else {
      if (prev && prev.price === p.price && prev.volume === p.volume && prev.date === p.stamp.date) {
        return { unchanged: true, name: off.name, today: prev };
      }
      const ref = prev ? Number(prev.price) : Number(off.price);
      if (!p.confirm && ref > 0 && Math.abs(p.price / ref - 1) > OT_JUMP) {
        const e = new Error("big_change"); e.prev = ref; throw e;
      }
      off.today = { price: p.price, volume: p.volume, date: p.stamp.date, time: p.stamp.time };
      msg = "Админка: цена и объём на сегодня — " + (off.name || off.id) + ": " + p.price + "% · " +
        p.volume + " шт. (от " + p.by + ")";
    }
    const put = await fetch(api, { method: "PUT", headers: ghHeaders(env), body: JSON.stringify({
      message: msg, content: b64encodeUtf8(renderDataFile("data/offerings.js", obj)), sha: meta.sha, branch }) });
    if (put.ok) return { name: off.name, today: off.today || null, prev: prev };
    if (put.status !== 409 && put.status !== 422) throw new Error("github_put_" + put.status);
    // sha устарел (параллельная правка) — перечитываем и пробуем ещё раз
  }
  throw new Error("github_conflict");
}

// Прикрепление документа к РАЗМЕЩЕНИЮ: байты забираются из KV (там файл ждал
// одобрения) и коммитятся в docs/, затем ссылка дописывается в docs[] этого
// размещения в data/offerings.js. Поле top не ставим: без него документ выводится
// строкой со типом и размером — видно, что качаешь, до нажатия.
async function attachOfferingDoc(env, payload) {
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) throw new Error("github_not_configured");
  if (!env.POST_KV) throw new Error("kv_not_configured");
  const buf = await env.POST_KV.get(payload.k, "arrayBuffer");
  // Ключ живёт неделю: если модерация затянулась, файл просят загрузить заново
  if (!buf) throw new Error("файл устарел, попросите загрузить заново");
  const bytes = new Uint8Array(buf);
  const branch = env.GITHUB_BRANCH || "main";

  // 1) сам PDF (перезапись легальна: свежая версия документа заменяет старую)
  {
    const api = "https://api.github.com/repos/" + env.GITHUB_REPO + "/contents/" + payload.file;
    let sha;
    const g = await fetch(api + "?ref=" + branch, { headers: ghHeaders(env) });
    if (g.ok) sha = (await g.json()).sha;
    const body = { message: "Админка: документ " + payload.file.split("/").pop() + " (от " + payload.by + ")",
                   content: b64encodeBytes(bytes), branch };
    if (sha) body.sha = sha;
    const put = await fetch(api, { method: "PUT", headers: ghHeaders(env), body: JSON.stringify(body) });
    if (!put.ok) throw new Error("doc_put_" + put.status);
  }

  // 2) ссылка в docs[] нужного размещения
  const api = "https://api.github.com/repos/" + env.GITHUB_REPO + "/contents/data/offerings.js";
  for (let attempt = 0; attempt < 2; attempt++) {
    const g = await fetch(api + "?ref=" + branch, { headers: ghHeaders(env) });
    if (!g.ok) throw new Error("github_get_" + g.status);
    const meta = await g.json();
    const text = b64decodeUtf8(meta.content);
    const obj = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    const off = (obj.items || []).find((i) => i.id === payload.oid);
    if (!off) throw new Error("размещения " + payload.oid + " нет на сайте");
    // docs у части размещений лежит как null — массив может понадобиться создать
    if (!Array.isArray(off.docs)) off.docs = [];
    const entry = { name: payload.label, file: payload.file, ext: "PDF", size: payload.size };
    // Дедуп по ТИПУ документа, а не по имени файла. Админка называет файлы по id
    // выпуска (kuv-sp-2-79-cb-rub.pdf), а приложенные руками лежат под именем по
    // ISIN (kuv-RU000A10CVJ1.pdf) — при загрузке через админку в карточке
    // появлялся бы ВТОРОЙ КУВ рядом с первым. КУВ, КИД и презентация бывают у
    // выпуска в одном экземпляре, поэтому свежая загрузка заменяет прежнюю
    // запись целиком. Тип «другой документ» дедупим по-прежнему по имени файла:
    // таких у выпуска бывает сколько угодно.
    const base = String(payload.file).split("/").pop() || "";
    const kindPfx = (base.match(/^(kuv|kid|preso)-/) || [])[1] || null;
    let same = off.docs.findIndex((d) => d && d.file === payload.file);
    if (same < 0 && kindPfx) {
      const re = new RegExp("(^|/)" + kindPfx + "-", "i");
      same = off.docs.findIndex((d) => d && typeof d.file === "string" && re.test(d.file));
    }
    if (same >= 0) off.docs[same] = Object.assign({}, off.docs[same], entry);
    else off.docs.push(entry);

    const put = await fetch(api, { method: "PUT", headers: ghHeaders(env), body: JSON.stringify({
      message: "Админка: " + payload.label + " → " + payload.oid + " (от " + payload.by + ")",
      content: b64encodeUtf8(renderDataFile("data/offerings.js", obj)), sha: meta.sha, branch }) });
    if (put.ok) {
      try { await env.POST_KV.delete(payload.k); } catch (e) {}   // файл уже в репозитории
      return;
    }
    if (put.status !== 409 && put.status !== 422) throw new Error("github_put_" + put.status);
    // sha устарел (параллельная правка) — перечитываем и пробуем ещё раз
  }
  throw new Error("github_conflict");
}

// ✅ по выступлению: обложка (у видео) → media/, запись → data/talks.js.
// Обложка коммитится ПЕРВОЙ: запись без файла дала бы на витрине пустой кадр,
// файл без записи никому не мешает.
async function publishTalk(env, payload) {
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) throw new Error("github_not_configured");
  const branch = env.GITHUB_BRANCH || "main";
  const base = "https://api.github.com/repos/" + env.GITHUB_REPO + "/contents/";
  const readTalks = async () => {
    const g = await fetch(base + "data/talks.js?ref=" + branch, { headers: ghHeaders(env) });
    if (!g.ok) throw new Error("github_get_" + g.status);
    const meta = await g.json();
    const text = b64decodeUtf8(meta.content);
    return Object.assign({ sha: meta.sha }, talksSplit(text));
  };

  let item = null, cover = null;
  if (!payload.rm) {
    item = Object.assign({}, payload.item, { links: (payload.item.links || []).slice() });
    if (item.kind !== "press") {
      if (payload.cv === "kv") {
        if (!env.POST_KV || !payload.k) throw new Error("kv_not_configured");
        const buf = await env.POST_KV.get(payload.k, "arrayBuffer");
        if (!buf) throw new Error("обложка устарела, попросите загрузить заново");
        const b = new Uint8Array(buf);
        cover = { bytes: b, ext: talkImgExt(b) || payload.ext || "jpg" };
      } else if (payload.cv) {
        cover = await talkFetchCover(payload.cv);
        if (!cover) throw new Error("не удалось взять кадр с площадки — загрузите обложку вручную");
      } else throw new Error("нет обложки");
    }
    // id — по текущему файлу, чтобы имя обложки и запись совпали
    const cur = await readTalks();
    item.id = uniqueId(item.id, new Set((cur.obj.items || []).map((i) => i.id)));
    if (cover) {
      const path = "media/talk-" + item.id + "." + cover.ext;
      let sha;
      const g = await fetch(base + path + "?ref=" + branch, { headers: ghHeaders(env) });
      if (g.ok) sha = (await g.json()).sha;
      const body = { message: "Админка: обложка выступления " + item.id + " (от " + payload.by + ")",
                     content: b64encodeBytes(cover.bytes), branch };
      if (sha) body.sha = sha;
      const put = await fetch(base + path, { method: "PUT", headers: ghHeaders(env), body: JSON.stringify(body) });
      if (!put.ok) throw new Error("cover_put_" + put.status);
      item.cover = path;
    }
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    const cur = await readTalks();
    const obj = cur.obj;
    if (!Array.isArray(obj.items)) obj.items = [];
    let msg;
    if (payload.rm) {
      const kept = obj.items.filter((i) => i.id !== payload.rm);
      if (kept.length === obj.items.length) throw new Error("записи «" + payload.rm + "» на сайте нет");
      obj.items = kept;
      msg = "Админка: выступление снято — " + payload.rm + " (от " + payload.by + ")";
    } else {
      if (obj.items.some((i) => i.id === item.id)) throw new Error("запись " + item.id + " уже есть");
      // Порядок в файле = порядок на странице: новая встаёт перед первой, что старше её
      const at = obj.items.findIndex((i) => String(i.date || "") < item.date);
      obj.items.splice(at < 0 ? obj.items.length : at, 0, item);
      msg = "Админка: " + (item.kind === "press" ? "публикация" : "выступление") + " — " +
            item.org + ": " + item.title + " (от " + payload.by + ")";
    }
    obj.updated = new Date().toISOString().slice(0, 10);
    const put = await fetch(base + "data/talks.js", { method: "PUT", headers: ghHeaders(env), body: JSON.stringify({
      message: msg, content: b64encodeUtf8(talksRender(cur.head, obj)), sha: cur.sha, branch }) });
    if (put.ok) {
      if (payload.k && env.POST_KV) { try { await env.POST_KV.delete(payload.k); } catch (e) {} }
      return payload.rm ? { removed: payload.rm } : item;
    }
    if (put.status !== 409 && put.status !== 422) throw new Error("github_put_" + put.status);
    // sha устарел — параллельная правка; перечитываем и пробуем ещё раз
  }
  throw new Error("github_conflict");
}

async function attachPlacementDoc(env, payload) {
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) throw new Error("github_not_configured");
  if (!env.POST_KV) throw new Error("kv_not_configured");
  const buf = await env.POST_KV.get(payload.k, "arrayBuffer");
  // Ключ живёт неделю: если модерация затянулась, файл просят загрузить заново
  if (!buf) throw new Error("файл устарел, попросите загрузить заново");
  const bytes = new Uint8Array(buf);

  const branch = env.GITHUB_BRANCH || "main";
  // 1) сам PDF (перезапись легальна: свежая версия документа заменяет старую)
  {
    const api = "https://api.github.com/repos/" + env.GITHUB_REPO + "/contents/" + payload.file;
    let sha;
    const g = await fetch(api + "?ref=" + branch, { headers: ghHeaders(env) });
    if (g.ok) sha = (await g.json()).sha;
    const body = { message: "Админка: документ " + payload.file.split("/").pop() + " (от " + payload.by + ")",
                   content: b64encodeBytes(bytes), branch };
    if (sha) body.sha = sha;
    const put = await fetch(api, { method: "PUT", headers: ghHeaders(env), body: JSON.stringify(body) });
    if (!put.ok) throw new Error("doc_put_" + put.status);
  }
  // 2) запись в data/placement_docs.js — по ней паспорт выпуска показывает ссылки
  const api = "https://api.github.com/repos/" + env.GITHUB_REPO + "/contents/data/placement_docs.js";
  for (let attempt = 0; attempt < 2; attempt++) {
    const g = await fetch(api + "?ref=" + branch, { headers: ghHeaders(env) });
    if (!g.ok) throw new Error("github_get_" + g.status);
    const meta = await g.json();
    const text = b64decodeUtf8(meta.content);
    const obj = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    const list = obj[payload.isin] || (obj[payload.isin] = []);
    const same = list.find((d) => d.file === payload.file);
    if (same) same.name = payload.label;
    else list.push({ name: payload.label, file: payload.file });
    const body = "// Материалы по выпускам (КУВ/КИД), сопоставлены по ISIN. Обновляется скриптом и админкой сейлзов.\n" +
      "window.PLACEMENT_DOCS = " + JSON.stringify(obj, null, 1) + ";\n";
    const put = await fetch(api, { method: "PUT", headers: ghHeaders(env), body: JSON.stringify({
      message: "Админка: " + payload.label + " → " + payload.isin + " (от " + payload.by + ")",
      content: b64encodeUtf8(body), sha: meta.sha, branch }) });
    if (put.ok) {
      try { await env.POST_KV.delete(payload.k); } catch (e) {}   // файл уже в репозитории
      return;
    }
    if (put.status !== 409 && put.status !== 422) throw new Error("github_put_" + put.status);
    // sha устарел (параллельная правка) — перечитываем и пробуем ещё раз
  }
  throw new Error("github_conflict");
}

// --- (опц.) Вебхук бота: клиент нажал «Написать в Telegram» ---
// Кому бот доверяет генерацию постов: Руслан плюс сейлзы из ANALYST_CHAT_ID
// (список через запятую). Свой chat_id человек узнаёт командой /id.
function trustedIds(env) {
  return [env.ADMIN_CHAT_ID].concat(String(env.ANALYST_CHAT_ID || "").split(","))
    .map((s) => String(s || "").trim()).filter(Boolean);
}

async function handleTelegram(request, env, ctx) {
  if (env.WEBHOOK_SECRET && request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET) {
    return new Response("forbidden", { status: 403 });
  }
  let update;
  try { update = await request.json(); } catch { return new Response("ok"); }

  // --- Кнопки модерации админки (✅ Опубликовать / ❌ Отклонить) ---
  const cb = update.callback_query;
  if (cb) {
    const answer = (textMsg, alert) => tg(env, "answerCallbackQuery",
      { callback_query_id: cb.id, text: textMsg || "", show_alert: !!alert });

    // «🔁 Пересобрать» под утренним постом — доступно отправителям статьи (Руслан и
    // сейлзы из ANALYST_CHAT_ID). Статья лежит в KV сутки; дедуп-память сама подставит
    // другие продукты. Ветка ДО модераторской проверки: кнопку жмёт не только Руслан.
    if (cb.data === "morn") {
      if (!trustedIds(env).includes(String(cb.from && cb.from.id))) {
        await answer("Недостаточно прав"); return new Response("ok");
      }
      const chatId = cb.message && cb.message.chat && cb.message.chat.id;
      let article = null;
      if (env.POST_KV && chatId != null) {
        try { article = await env.POST_KV.get("morning:article:" + chatId); } catch (e) {}
      }
      if (!article) { await answer("Статья уже устарела — пришлите её боту заново.", true); return new Response("ok"); }
      await answer("Собираю заново…");
      // Два LLM-вызова держали бы вебхук открытым до минуты — Telegram счёл бы это
      // таймаутом и прислал update повторно (дубль). Отвечаем сразу, работаем после.
      const rejob = sendMorningDraft(env, article, chatId);
      if (ctx) ctx.waitUntil(rejob); else await rejob;
      return new Response("ok");
    }

    // «📢 В канал» — бот публикует утренний пост сам, с выключенным превью.
    // Копипаста так не умеет: свойство «без превью» не переносится с текстом,
    // клиент отправителя строит карточку заново. Доступ — тем же доверенным.
    if (cb.data === "mpub") {
      if (!trustedIds(env).includes(String(cb.from && cb.from.id))) {
        await answer("Недостаточно прав"); return new Response("ok");
      }
      if (!env.CHANNEL_ID) { await answer("Канал не настроен (CHANNEL_ID)", true); return new Response("ok"); }
      const chatId = cb.message && cb.message.chat && cb.message.chat.id;
      let post = null;
      if (env.POST_KV && chatId != null) {
        try {
          // сперва версия, привязанная к этому сообщению; общий ключ — для старых постов
          post = await env.POST_KV.get("morning:post:" + chatId + ":" + cb.message.message_id);
          if (!post) post = await env.POST_KV.get("morning:post:" + chatId);
        } catch (e) {}
      }
      if (!post) { await answer("Пост устарел — пересоберите и публикуйте заново.", true); return new Response("ok"); }
      const r = await tg(env, "sendMessage", { chat_id: env.CHANNEL_ID, text: post, parse_mode: "HTML",
        link_preview_options: { is_disabled: true } });
      let sentOk = false;
      try { sentOk = (await r.json()).ok === true; } catch (e) {}
      if (!sentOk) { await answer("Не удалось опубликовать — бот админ канала?", true); return new Response("ok"); }
      // Кнопку публикации убираем — защита от случайного двойного тапа
      await tg(env, "editMessageReplyMarkup", { chat_id: chatId, message_id: cb.message.message_id,
        reply_markup: { inline_keyboard: [[{ text: "✅ Опубликовано", callback_data: "noop" }]] } });
      await answer("Опубликовано в канал ✅");
      return new Response("ok");
    }
    // «🌐 На сайт» — коммит data/morning.js, колонка «Утро на рынках» на главной.
    // В отличие от «В канал» это НЕ разовая отправка: файл перезаписывается целиком,
    // поэтому повторный тап безопасен и кнопку не гасим — только помечаем.
    if (cb.data === "msite") {
      if (!trustedIds(env).includes(String(cb.from && cb.from.id))) {
        await answer("Недостаточно прав"); return new Response("ok");
      }
      if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) { await answer("GitHub не настроен", true); return new Response("ok"); }
      const chatId = cb.message && cb.message.chat && cb.message.chat.id;
      let payload = null;
      if (env.POST_KV && chatId != null) {
        try {
          payload = await env.POST_KV.get("morning:site:" + chatId + ":" + cb.message.message_id);
          if (!payload) payload = await env.POST_KV.get("morning:site:" + chatId);
        } catch (e) {}
      }
      if (!payload) { await answer("Данные устарели — пересоберите пост.", true); return new Response("ok"); }
      try {
        const obj = JSON.parse(payload);
        // Новый payload состоит из двух частей (главная + разборы), старый был плоским:
        // в KV сутки могут лежать оба, поэтому понимаем и тот и другой.
        const morning = obj.morning || { date: obj.date, news: obj.news, products: obj.products };
        // Файл без даты для главной хуже, чем файл со вчерашней: свежесть считается
        // по date, и без неё колонка прячет новости совсем. Поэтому дату проставляем
        // здесь в любом случае — даже если в KV лежит payload, собранный старым кодом.
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(morning.date || ""))) morning.date = mskDate().key;
        const body = MORNING_FILE_HEAD + "window.MORNING = " + JSON.stringify(morning, null, 1) + ";\n";
        await upsertFile(env, "data/morning.js", body,
          "Главная: утренний обзор за " + morning.date, env.GITHUB_BRANCH || "main");
        // Разборы — отдельным коммитом: если они не лягут, главная уже обновлена,
        // и сейлз должен узнать об этом, а не считать, что выложилось всё.
        let note = "Обзор выложен на главную ✅";
        if (obj.research && Array.isArray(obj.research.items) && obj.research.items.length) {
          try {
            await commitResearchIssue(env, obj.research);
            note = "Обзор на главной, разборы обновлены ✅";
          } catch (e) {
            note = "Главная обновлена, но разборы не легли: " + String((e && e.message) || e).slice(0, 40);
          }
        }
        await tg(env, "editMessageReplyMarkup", { chat_id: chatId, message_id: cb.message.message_id,
          reply_markup: { inline_keyboard: [[{ text: "✅ На сайте", callback_data: "noop" }]] } });
        await answer(note);
      } catch (e) {
        await answer("Не выложилось: " + String((e && e.message) || e).slice(0, 60), true);
      }
      return new Response("ok");
    }
    // «🔁 Пересобрать» под подборкой для ФИ: тема лежит в KV сутки, дедуп (fi:history)
    // сам подставит другие продукты. Права те же, что у утреннего поста.
    if (cb.data === "fi") {
      if (!trustedIds(env).includes(String(cb.from && cb.from.id))) {
        await answer("Недостаточно прав"); return new Response("ok");
      }
      const chatId = cb.message && cb.message.chat && cb.message.chat.id;
      let theme = "";
      if (env.POST_KV && chatId != null) {
        try { theme = (await env.POST_KV.get("fi:theme:" + chatId)) || ""; } catch (e) {}
      }
      await answer("Собираю заново…");
      // Вебхук отвечаем сразу: два вызова LLM держали бы его до минуты и Telegram
      // прислал бы update повторно (см. ту же развязку у «morn»).
      const rejob = sendFiDraft(env, theme, chatId);
      if (ctx) ctx.waitUntil(rejob); else await rejob;
      return new Response("ok");
    }

    // «📢 В канал ФИ» — публикует бот, с выключенным превью. Канал отдельный
    // (FI_CHANNEL_ID): в канале агентов эта подборка не к месту.
    if (cb.data === "fipub") {
      if (!trustedIds(env).includes(String(cb.from && cb.from.id))) {
        await answer("Недостаточно прав"); return new Response("ok");
      }
      if (!env.FI_CHANNEL_ID) { await answer("Канал ФИ не настроен (FI_CHANNEL_ID)", true); return new Response("ok"); }
      const chatId = cb.message && cb.message.chat && cb.message.chat.id;
      let post = null;
      if (env.POST_KV && chatId != null) {
        try {
          post = await env.POST_KV.get("fi:post:" + chatId + ":" + cb.message.message_id);
          if (!post) post = await env.POST_KV.get("fi:post:" + chatId);
        } catch (e) {}
      }
      if (!post) { await answer("Подборка устарела — пересоберите и публикуйте заново.", true); return new Response("ok"); }
      const r = await tg(env, "sendMessage", { chat_id: env.FI_CHANNEL_ID, text: post, parse_mode: "HTML",
        link_preview_options: { is_disabled: true } });
      let sentOk = false;
      try { sentOk = (await r.json()).ok === true; } catch (e) {}
      if (!sentOk) { await answer("Не удалось опубликовать — бот админ канала?", true); return new Response("ok"); }
      await tg(env, "editMessageReplyMarkup", { chat_id: chatId, message_id: cb.message.message_id,
        reply_markup: { inline_keyboard: [[{ text: "✅ Опубликовано", callback_data: "noop" }]] } });
      await answer("Опубликовано в канал ФИ ✅");
      return new Response("ok");
    }
    if (cb.data === "noop") { await answer(""); return new Response("ok"); }

    // жмёт кнопки только модератор
    if (!env.ADMIN_CHAT_ID || String(cb.from && cb.from.id) !== String(env.ADMIN_CHAT_ID)) {
      await answer("Недостаточно прав"); return new Response("ok");
    }
    // Карточка-документ (заявка на эмиссионный PDF) несёт payload в caption, не в text
    const msgText = (cb.message && (cb.message.text || cb.message.caption)) || "";
    // ПОСЛЕДНЕЕ вхождение: payload всегда в замыкающем <pre>, а выше в тексте
    // карточки печатаются свободные строки (название партнёра, продукта) — та же
    // подстрока в них уводила парсер и делала карточку нерешаемой.
    const at = msgText.lastIndexOf('{"s":');
    const end = msgText.lastIndexOf("}");
    if (at < 0 || end < at) { await answer("Не нашёл данные заявки", true); return new Response("ok"); }
    let payload;
    try { payload = JSON.parse(msgText.slice(at, end + 1)); } catch { await answer("Данные повреждены", true); return new Response("ok"); }
    const isDoc = payload.s === "pdoc" || payload.s === "odoc";
    const isTalk = payload.s === "talk";
    const label = payload.s === "pdoc" ? "Документы выпусков"
      : payload.s === "odoc" ? "Документы размещений"
      : payload.s === "talk" ? "Выступления"
      : payload.s === "deal" || payload.s === "dealrm" ? "Сделки партнёров"
      : payload.s === "partner" ? "Партнёры"
      : (SUBMIT_SECTIONS[payload.s] || {}).label || payload.s;
    const title = payload.s === "pdoc" ? payload.isin + " · " + (payload.label || "")
      : payload.s === "odoc" ? payload.oid + " · " + (payload.label || "")
      : payload.s === "talk" ? ((payload.item && (payload.item.org + " · " + payload.item.title)) || payload.rm || "")
      : payload.s === "deal" ? payload.ref + " · " + ((payload.d && payload.d.product) || "")
      : payload.s === "dealrm" ? payload.ref + " · " + payload.id
      : payload.s === "partner" ? payload.ref + " · " + ((payload.p && payload.p.name) || "")
      : (payload.item && payload.item.name) || payload.rm || "";
    const editCard = (html) => tg(env, "editMessageText",
      { chat_id: cb.message.chat.id, message_id: cb.message.message_id, parse_mode: "HTML", text: html });

    if (cb.data === "rej") {
      // отклонённый документ незачем держать в KV до истечения недели
      if ((isDoc || isTalk) && payload.k && env.POST_KV) {
        try { await env.POST_KV.delete(payload.k); } catch (e) {}
      }
      await editCard("❌ <b>Отклонено</b> · " + esc(label) + "\n" + esc(title) + " (от " + esc(payload.by) + ")");
      await reqStatus(env, cb.message.message_id, "rejected");
      await answer("Отклонено");
      return new Response("ok");
    }
    if (cb.data === "pub") {
      try {
        let head, what, tail = "";
        if (payload.s === "deal") {
          // Пишем в тот же ключ KV, что и команда /deal: стол читает список одним get.
          const list = await dealsGet(env, payload.ref);
          list.push(payload.d);
          await dealsPut(env, payload.ref, list);
          head = "🤝 <b>Сделка записана</b> · ";
          what = title;
        } else if (payload.s === "dealrm") {
          const list = (await dealsGet(env, payload.ref)).filter(function (x) { return x.id !== payload.id; });
          await dealsPut(env, payload.ref, list);
          head = "🗑 <b>Сделка снята</b> · ";
          what = title;
        } else if (payload.s === "partner") {
          // Перепроверка при ✅: между заявкой и решением метку могли занять
          // (вторая такая же карточка, ключ в PARTNER_KEYS), а у освободившейся
          // метки могла остаться книга сделок — слепая запись перезаписала бы
          // реквизиты или отдала новому контрагенту чужие вознаграждения.
          // Занятость — про ЧУЖУЮ метку. Свои же реквизиты (первое ✅ записало
          // pinfo, а выдача ключа упала) не должны выглядеть занятостью: иначе
          // повтор отвечает «метка занята», хотя партнёр заведён и сидит без входа.
          const already = await pinfoGet(env, payload.ref);
          const mine = already && JSON.stringify(already) === JSON.stringify(payload.p);
          if ((already && !mine) || knownRefs(env).includes(payload.ref)) {
            throw new Error("метка «" + payload.ref + "» уже занята — партнёр не заведён");
          }
          if ((await dealsGet(env, payload.ref)).length) {
            throw new Error("под меткой «" + payload.ref + "» уже лежат сделки — партнёр не заведён");
          }
          // Тот же ключ, что у команды /partner: стол и админка читают pinfo.
          await env.POST_KV.put("pinfo:" + payload.ref, JSON.stringify(payload.p));
          pinfoInvalidate();
          // Ключ входа выдаётся сразу: в KV — только его хэш, сам ключ показываем
          // здесь и один раз сейлзу в админке. В Cloudflare заходить не нужно.
          const issued = await issueDeskKey(env, payload.ref, payload.by);
          head = "🆕 <b>Партнёр заведён</b> · ";
          what = title + " — сделки можно записывать сразу";
          tail = "\n\n<b>Вход в рабочий стол</b>\nID: <code>" + esc(payload.ref) + "</code>\n" +
                 "Ключ: <code>" + esc(issued) + "</code>\n" +
                 "<i>Ключ показан один раз. Сейлз может забрать его в админке двое суток; " +
                 "потерялся — перевыпустите командой /partnerkey " + esc(payload.ref) + "</i>";
        } else if (isTalk) {
          await publishTalk(env, payload);
          head = payload.rm ? "🗑 <b>Снято</b> · " : "✅ <b>Опубликовано</b> · ";
          what = title;
        } else if (isDoc) {
          if (payload.s === "odoc") await attachOfferingDoc(env, payload);
          else await attachPlacementDoc(env, payload);
          head = "📎 <b>Прикреплено</b> · ";
          what = title;
        } else {
          const published = await publishItem(env, payload);
          head = payload.rm ? "🗑 <b>Снято</b> · " : payload.ed ? "✏️ <b>Правка применена</b> · " : "✅ <b>Опубликовано</b> · ";
          what = payload.rm ? payload.rm : (published.name || published.id);
        }
        // Сделки и партнёры живут в KV — действуют сразу, сайт-пересборка ни при чём.
        const kvOnly = payload.s === "deal" || payload.s === "dealrm" || payload.s === "partner";
        await editCard(head + esc(label) + "\n" + esc(what) + " (от " + esc(payload.by) + ")" +
                       (kvOnly ? "" : "\nСайт обновится через 1–3 минуты.") + tail);
        await reqStatus(env, cb.message.message_id, "published");
        await answer(payload.rm ? "Снято" : payload.s === "partner" ? "Заведено" : "Опубликовано");
      } catch (e) {
        await answer("Ошибка: " + String(e && e.message || e).slice(0, 150), true);
      }
      return new Response("ok");
    }
    await answer("");
    return new Response("ok");
  }

  const msg = update.message;
  if (msg && msg.text) {
    const from = msg.from || {};
    const who = (from.username ? "@" + from.username : [from.first_name, from.last_name].filter(Boolean).join(" ")) || from.id;

    // Свой chat_id — чтобы Руслан добавил человека в ANALYST_CHAT_ID без гаданий.
    // Отвечаем только в личке: в группах команда создавала бы шум.
    if (msg.text.startsWith("/id")) {
      if (msg.chat && msg.chat.type === "private") {
        await tg(env, "sendMessage", { chat_id: msg.chat.id,
          text: "Ваш chat_id: " + msg.chat.id + "\nПередайте его Руслану — он включит вам доступ к утренним постам." });
      }
      return new Response("ok");
    }

    // Утренняя статья: длинный текст в личке от доверенного отправителя (Руслан или
    // любой из списка ANALYST_CHAT_ID, через запятую) → готовый пост ОБРАТНО отправителю,
    // он сам публикует в канал. Порог 600 знаков отделяет статью от обычных сообщений.
    const trusted = trustedIds(env);
    if (trusted.includes(String(from.id)) && msg.chat && msg.chat.type === "private" &&
        !msg.text.startsWith("/") && msg.text.length >= 600) {
      await tg(env, "sendMessage", { chat_id: msg.chat.id,
        text: "⏳ Понял, это утренний обзор. Собираю пост…" });
      // См. комментарий у «Пересобрать»: вебхук отвечает сразу, генерация — после ответа
      const job = sendMorningDraft(env, msg.text, msg.chat.id);
      if (ctx) ctx.waitUntil(job); else await job;
      return new Response("ok");
    }

    // ---- Последние расчёты из чата: /calcs [число | текст]. Руслан и доверенные, в личке.
    if (/^\/calcs(?:@\w+)?(?:\s|$)/.test(msg.text)) {
      if (trusted.includes(String(from.id)) && msg.chat && msg.chat.type === "private") {
        const list = await calcList(env, msg.text.replace(/^\/calcs(?:@\w+)?\s*/, ""));
        await tg(env, "sendMessage", { chat_id: msg.chat.id, text: list, parse_mode: "HTML", disable_web_page_preview: true });
      }
      return new Response("ok");
    }

    // ---- Код расчёта из чата: /calc <код | ссылка на one-pager>. Руслан и доверенные, в личке.
    if (/^\/calc(?:@\w+)?(?:\s|$)/.test(msg.text)) {
      if (trusted.includes(String(from.id)) && msg.chat && msg.chat.type === "private") {
        const card = await calcCard(env, msg.text.replace(/^\/calc(?:@\w+)?\s*/, ""));
        await tg(env, "sendMessage", { chat_id: msg.chat.id, text: card, parse_mode: "HTML", disable_web_page_preview: true });
      }
      return new Response("ok");
    }

    // ---- Ключ истории расчётов для UI рыночных данных: /calcskey. ТОЛЬКО Руслан, в личке.
    if (/^\/calcskey(?:@\w+)?(?:\s|$)/.test(msg.text)) {
      const isAdmin = env.ADMIN_CHAT_ID && String(from.id) === String(env.ADMIN_CHAT_ID);
      if (!isAdmin || !msg.chat || msg.chat.type !== "private") return new Response("ok");
      const say = function (t) {
        return tg(env, "sendMessage", { chat_id: msg.chat.id, text: t, parse_mode: "HTML", disable_web_page_preview: true });
      };
      if (!env.POST_KV) { await say("Хранилище (POST_KV) не подключено — ключ записать некуда."); return new Response("ok"); }
      const ck = makeDeskKey();
      await env.POST_KV.put("ckey:main", JSON.stringify({ h: await keyHash("calcs", ck), ts: Date.now() }));
      await say("<b>Ключ истории расчётов</b>\n<code>" + esc(ck) + "</code>\n\n" +
                "Для UI рыночных данных на сервере: установщик спросит его сам. Прежний ключ перестаёт " +
                "работать (хранилище обновляется до минуты).\n<i>По ключу видны все расчёты клиентов из чата " +
                "вместе с ценой прайсера без маржи — никому не передавайте, в чаты не вставляйте.</i>");
      return new Response("ok");
    }

    // ---- Ключ сводного кабинета: /bosskey. ТОЛЬКО Руслан.
    if (/^\/bosskey(?:@\w+)?(?:\s|$)/.test(msg.text)) {
      const isAdmin = env.ADMIN_CHAT_ID && String(from.id) === String(env.ADMIN_CHAT_ID);
      if (!isAdmin || !msg.chat || msg.chat.type !== "private") return new Response("ok");
      const say = function (t) {
        return tg(env, "sendMessage", { chat_id: msg.chat.id, text: t,
                                        parse_mode: "HTML", disable_web_page_preview: true });
      };
      if (!env.POST_KV) {
        await say("Хранилище (POST_KV) не подключено — ключ записать некуда.");
        return new Response("ok");
      }
      const bk = makeDeskKey();
      await env.POST_KV.put("bkey:main", JSON.stringify({ h: await keyHash("boss", bk), ts: Date.now() }));
      await say("<b>Ключ сводного кабинета</b>\n<code>" + esc(bk) + "</code>\n\n" +
                "Вход: <b>invest.rumberg.ru/boss.html</b>\n" +
                "<i>Прежний ключ перестаёт работать (хранилище обновляется до минуты). " +
                "Кабинет показывает сделки, вознаграждение и активность ВСЕХ агентов — " +
                "ключ никому не передавайте.</i>");
      return new Response("ok");
    }

    // ---- Ключи админки: /adminkey, /adminkeys, /adminkeyrm. ТОЛЬКО Руслан, в личке.
    // Ключ показывается ОДИН раз — в ответе бота; в KV остаётся только хэш.
    if (/^\/adminkey(?:s|rm)?(?:@\w+)?(?:\s|$)/.test(msg.text)) {
      const isAdmin = env.ADMIN_CHAT_ID && String(from.id) === String(env.ADMIN_CHAT_ID);
      if (!isAdmin || !msg.chat || msg.chat.type !== "private") return new Response("ok");
      const say = function (t) {
        return tg(env, "sendMessage", { chat_id: msg.chat.id, text: t, parse_mode: "HTML", disable_web_page_preview: true });
      };
      if (!env.POST_KV) { await say("Хранилище (POST_KV) не подключено — ключ записать некуда."); return new Response("ok"); }

      if (/^\/adminkeys/.test(msg.text)) {
        const rows = [];
        let cursor = null;
        do {
          const r = await env.POST_KV.list({ prefix: "akey:", limit: 100, cursor: cursor || undefined });
          for (const k of r.keys) {
            const md = k.metadata || {};
            rows.push("• <code>" + esc(k.name.slice(5)) + "</code> — " + esc(ADMIN_SCOPE_RU[md.scope] || ADMIN_SCOPE_RU.talks) +
                      (md.ts ? " · выдан " + new Date(md.ts).toISOString().slice(0, 10) : ""));
          }
          cursor = r.list_complete ? null : r.cursor;
        } while (cursor);
        await say(rows.length ? "<b>Ключи админки, выданные ботом</b>\n" + rows.join("\n") +
          "\n\n<i>Ключи сейлзов из секрета SALES_KEYS здесь не показываются.</i>"
          : "Ключей, выданных ботом, пока нет. Выдать: <code>/adminkey имя</code>");
        return new Response("ok");
      }

      const parts = msg.text.replace(/^\/adminkey(?:rm)?(@\w+)?\s*/, "").trim().toLowerCase().split(/\s+/).filter(Boolean);
      const name = parts[0] || "";
      if (/^\/adminkeyrm/.test(msg.text)) {
        if (!name) { await say("Формат: <code>/adminkeyrm имя</code> — ключ перестанет пускать в админку."); return new Response("ok"); }
        const had = await env.POST_KV.get("akey:" + name);
        if (!had) { await say("Ключа «" + esc(name) + "» нет. Все ключи: <code>/adminkeys</code>"); return new Response("ok"); }
        await env.POST_KV.delete("akey:" + name);
        await say("Ключ «" + esc(name) + "» отозван. <i>Хранилище обновляется до минуты.</i>");
        return new Response("ok");
      }

      const scope = parts[1] || "talks";
      if (!name || !REF_SHAPE.test(name) || !ADMIN_SCOPES.hasOwnProperty(scope)) {
        await say("Формат: <code>/adminkey имя</code> — ключ только на «Выступление» (для маркетинга).\n" +
                  "<code>/adminkey имя all</code> — все вкладки, как у сейлза.\n" +
                  "Имя — латиница, цифры, точка, дефис; оно подписывает заявки этого человека.");
        return new Response("ok");
      }
      // Имя сейлза из секрета не занимаем: заявки двух людей подписывались бы одинаково
      if (keyPairs(env.SALES_KEYS).some(function (x) { return x[0] === name; })) {
        await say("Имя «" + esc(name) + "» уже занято ключом сейлза из SALES_KEYS — выберите другое.");
        return new Response("ok");
      }
      const fresh = await adminKeyIssue(env, name, scope);
      await say("<b>Ключ админки</b>\nИмя: <code>" + esc(name) + "</code>\nПрава: " + esc(ADMIN_SCOPE_RU[scope]) +
                "\nКлюч: <code>" + esc(fresh) + "</code>\n\n" +
                "Вход: https://invest.rumberg.ru/admin.html — ключ вписать в поле вверху страницы.\n" +
                "<i>Ключ показан один раз и больше нигде не хранится. Прежний ключ с этим именем перестаёт " +
                "работать (хранилище обновляется до минуты). Отозвать: /adminkeyrm " + esc(name) + "</i>");
      return new Response("ok");
    }

    // ---- Реквизиты партнёров: /partner, /partners, /partnerrm. ТОЛЬКО Руслан.
    // Хранятся в KV, а не в репозитории: репозиторий публичный, список партнёров
    // с ИНН/ОГРН в него попадать не должен.
    if (/^\/partners?(?:@\w+)?(?:\s|$)/.test(msg.text) || /^\/partnerrm(?:@\w+)?(?:\s|$)/.test(msg.text) ||
        /^\/partnerkey(?:@\w+)?(?:\s|$)/.test(msg.text)) {
      const isAdmin = env.ADMIN_CHAT_ID && String(from.id) === String(env.ADMIN_CHAT_ID);
      if (!isAdmin || !msg.chat || msg.chat.type !== "private") return new Response("ok");
      const say = function (t) {
        return tg(env, "sendMessage", { chat_id: msg.chat.id, text: t,
                                        parse_mode: "HTML", disable_web_page_preview: true });
      };
      if (!env.POST_KV) {
        await say("Хранилище (POST_KV) не подключено — реквизиты записать некуда.");
        return new Response("ok");
      }

      // /partnerkey <метка> — перевыпустить ключ входа (прежний перестаёт работать)
      if (/^\/partnerkey/.test(msg.text)) {
        const ref = msg.text.replace(/^\/partnerkey(@\w+)?\s*/, "").trim().toLowerCase();
        if (!ref) {
          await say("Формат: <code>/partnerkey метка</code> — выдать новый ключ входа " +
                    "(прежний сразу перестаёт работать).");
          return new Response("ok");
        }
        if (!(await partnerRefs(env, true)).includes(ref)) {
          await say("Партнёра «" + esc(ref) + "» нет в списке. Посмотреть всех: <code>/partners</code>");
          return new Response("ok");
        }
        const fresh = await issueDeskKey(env, ref, "admin");
        // Ключ из секрета этой командой НЕ гасится: deskLogin проверяет
        // PARTNER_KEYS первым, и утёкшая пара продолжала бы пускать — молчать
        // об этом нельзя, перевыпуск затевают как раз ради такого случая.
        const inSecret = keyPairs(env.PARTNER_KEYS).some(function (x) { return x[0] === ref; });
        await say("<b>Новый ключ входа</b>\nID: <code>" + esc(ref) + "</code>\nКлюч: <code>" +
                  esc(fresh) + "</code>\n\n<i>Прежний выданный ключ перестаёт работать " +
                  "(хранилище обновляется до минуты). Сейлз может забрать этот в админке " +
                  "двое суток.</i>" +
                  (inSecret ? "\n\n⚠️ У метки есть ещё и ключ в секрете <b>PARTNER_KEYS</b> — " +
                              "он продолжает пускать. Уберите пару в Cloudflare." : ""));
        return new Response("ok");
      }

      // /partnerrm <метка> — убрать реквизиты
      if (/^\/partnerrm/.test(msg.text)) {
        const ref = msg.text.replace(/^\/partnerrm(@\w+)?\s*/, "").trim().toLowerCase();
        if (!ref) {
          await say("Формат: <code>/partnerrm метка</code>");
          return new Response("ok");
        }
        await env.POST_KV.delete("pinfo:" + ref);
        // Вместе с реквизитами гасим и вход: иначе ключ продолжал бы пускать на
        // стол партнёра, которого мы только что убрали из реестра.
        await env.POST_KV.delete("pkey:" + ref);
        await env.POST_KV.delete("pshow:" + ref);   // записи прежней схемы, если остались
        pinfoInvalidate();
        await say("Реквизиты партнёра <b>" + esc(ref) + "</b> удалены, ключ входа погашен " +
                  "(хранилище обновляется до минуты). Сделки не тронуты." +
                  (keyPairs(env.PARTNER_KEYS).some(function (x) { return x[0] === ref; })
                    ? "\n\n⚠️ У этой метки есть ещё и ключ в секрете PARTNER_KEYS — уберите его в Cloudflare."
                    : ""));
        return new Response("ok");
      }

      // /partners — что заполнено у всех известных меток
      if (/^\/partners(?:@\w+)?(?:\s|$)/.test(msg.text)) {
        const refs = [...new Set((await partnerRefs(env, true)).concat(knownRefs(env)))];
        if (!refs.length) {
          await say("Партнёров нет — задайте PARTNER_KEYS.");
          return new Response("ok");
        }
        const lines = [];
        for (const ref of refs) {
          const info = await pinfoGet(env, ref);
          lines.push(info ? pinfoText(ref, info) : "<b>" + esc(ref) + "</b>\nреквизиты не заполнены");
        }
        await say(lines.join("\n\n"));
        return new Response("ok");
      }

      // /partner метка | Название | ИНН | ОГРН [| договор ...]
      const line = msg.text.replace(/^\/partner(@\w+)?\s*/, "").trim();
      if (!line) {
        await say("Реквизиты партнёра для рабочего стола.\n\n" +
          "<code>/partner метка | Название | ИНН | ОГРН [| договор № ...]</code>\n\n" +
          "Порядок полей помнить не надо: ИНН, ОГРН и ОГРНИП узнаются по числу цифр " +
          "(10/12, 13, 15), договор — по слову «договор».\n\n" +
          "Пример:\n<code>/partner andrey | ООО «Аркада Капитал» | 7701234567 | 1157746123456 | " +
          "договор П-14 от 03.02.2026</code>\n\n" +
          "Ещё: <code>/partners</code> — у кого что заполнено, " +
          "<code>/partnerkey метка</code> — перевыпустить ключ входа, " +
          "<code>/partnerrm метка</code> — удалить.");
        return new Response("ok");
      }
      const parsed = pinfoParse(env, line, await partnerRefs(env, true));
      if (parsed.error) {
        await say("Не понял: " + esc(parsed.error) + "\n\nПодсказка по формату — просто <code>/partner</code>");
        return new Response("ok");
      }
      await env.POST_KV.put("pinfo:" + parsed.ref, JSON.stringify(parsed.info));
      pinfoInvalidate();
      await say("Реквизиты записаны — партнёр увидит их на столе.\n\n" + pinfoText(parsed.ref, parsed.info));
      return new Response("ok");
    }

    // ---- Сделки партнёров командами: ввод, список, удаление. ТОЛЬКО Руслан
    // (ADMIN_CHAT_ID). С 26.08.2026 сделки заводит и админка (action "deal",
    // без одобрения) — команды остались как ручной канал и для сводки /deals.
    if (/^\/deals?(?:@\w+)?(?:\s|$)/.test(msg.text) || /^\/dealrm(?:@\w+)?(?:\s|$)/.test(msg.text)) {
      const isAdmin = env.ADMIN_CHAT_ID && String(from.id) === String(env.ADMIN_CHAT_ID);
      if (!isAdmin || !msg.chat || msg.chat.type !== "private") return new Response("ok");
      const say = function (t) {
        return tg(env, "sendMessage", { chat_id: msg.chat.id, text: t,
                                        parse_mode: "HTML", disable_web_page_preview: true });
      };
      if (!env.POST_KV) {
        await say("Хранилище (POST_KV) не подключено — сделку записать некуда.");
        return new Response("ok");
      }

      // /dealrm <партнёр> <id> — убрать ошибочную запись
      if (/^\/dealrm/.test(msg.text)) {
        const a = msg.text.replace(/^\/dealrm(@\w+)?\s*/, "").trim().split(/\s+/);
        const ref = (a[0] || "").toLowerCase(), id = a[1] || "";
        if (!ref || !id) {
          await say("Формат: <code>/dealrm партнёр id</code>");
          return new Response("ok");
        }
        const list = await dealsGet(env, ref);
        const keep = list.filter(function (x) { return x.id !== id; });
        if (keep.length === list.length) {
          await say("Сделки <code>" + esc(id) + "</code> у «" + esc(ref) + "» нет.");
          return new Response("ok");
        }
        await dealsPut(env, ref, keep);
        await say("Удалено. У «" + esc(ref) + "» осталось сделок: " + keep.length);
        return new Response("ok");
      }

      // /deals [партнёр] — список
      if (/^\/deals/.test(msg.text)) {
        const ref = msg.text.replace(/^\/deals(@\w+)?\s*/, "").trim().toLowerCase();
        if (!ref) {
          const rows = [];
          for (const r of [...new Set((await partnerRefs(env, true)).concat(knownRefs(env)))]) {
            const list = await dealsGet(env, r);
            if (!list.length) continue;
            const t = dealTotals(list);
            rows.push("<b>" + esc(r) + "</b> — сделок " + list.length + ", " +
              Object.keys(t).map(function (c) {
                return "начислено " + dealMoney(t[c].accrued, c) + ", выплачено " + dealMoney(t[c].paid, c);
              }).join("; "));
          }
          await say(rows.length
            ? "<b>Сделки по партнёрам</b>\n\n" + rows.join("\n")
            : "Сделок пока не заведено ни у кого.\n\nФормат ввода:\n" +
              "<code>/deal партнёр | продукт | ДД.ММ.ГГГГ | объём | вознаграждение</code>");
          return new Response("ok");
        }
        const list = await dealsGet(env, ref);
        if (!list.length) {
          await say("У «" + esc(ref) + "» сделок нет.");
          return new Response("ok");
        }
        const body = list.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; })
          .slice(0, 30).map(dealLine).join("\n");
        await say("<b>" + esc(ref) + "</b> — сделок " + list.length + "\n" +
                  dealTotalsText(dealTotals(list)) + "\n\n" + body +
                  (list.length > 30 ? "\n\n…показаны последние 30" : ""));
        return new Response("ok");
      }

      // /deal партнёр | продукт | дата | объём | вознаграждение [| выплачено] [| USD]
      const line = msg.text.replace(/^\/deal(@\w+)?\s*/, "").trim();
      if (!line) {
        await say("<b>Ввод сделки партнёра</b>\n\n" +
          "<code>/deal партнёр | продукт | ДД.ММ.ГГГГ | объём | вознаграждение</code>\n\n" +
          "Необязательно, в любом месте строки: <code>ISIN</code> выпуска, <code>выплачено</code> " +
          "(по умолчанию «начислено») и валюта <code>USD</code>, <code>EUR</code>, " +
          "<code>CNY</code> (по умолчанию рубли).\n\nПример:\n" +
          "<code>/deal andrey | Дисконтная облигация на ВЭБ.РФ · 3 года | 20.08.2026 | 5 000 000 | 112 500</code>\n\n" +
          "Известные партнёры: " + (knownRefs(env).join(", ") || "ни одного — задайте PARTNER_KEYS") +
          "\nЕщё: <code>/deals</code> — все, <code>/deals партнёр</code> — его сделки, " +
          "<code>/dealrm партнёр id</code> — удалить.");
        return new Response("ok");
      }
      const parsed = dealParse(env, line, await partnerRefs(env, true));
      if (parsed.error) {
        await say("Не понял: " + esc(parsed.error) + "\n\nПодсказка по формату — просто <code>/deal</code>");
        return new Response("ok");
      }
      const list = await dealsGet(env, parsed.ref);
      list.push(parsed.deal);
      await dealsPut(env, parsed.ref, list);
      await say("✅ Записано партнёру <b>" + esc(parsed.ref) + "</b>\n\n" + dealLine(parsed.deal) +
        "\n\n" + dealTotalsText(dealTotals(list)) +
        "\n\nОшиблись — <code>/dealrm " + esc(parsed.ref) + " " + esc(parsed.deal.id) + "</code>");
      return new Response("ok");
    }

    // Команда админа: сгенерировать черновик поста по запросу. Формат: «/post [тема]».
    // Только Руслан (ADMIN_CHAT_ID); чужие /post игнорируем и в группу НЕ пересылаем.
    if (msg.text.startsWith("/post")) {
      if (env.ADMIN_CHAT_ID && String(from.id) === String(env.ADMIN_CHAT_ID)) {
        const theme = msg.text.replace(/^\/post(@\w+)?\s*/, "").trim().slice(0, 300);
        await sendPostDraft(env, theme);
      }
      return new Response("ok");
    }

    // «/fi [тема]» — подборка 5 непересекающихся продуктов для финансовых институтов.
    // Доступна доверенным, ответ уходит вызвавшему в личку: он сам решает, кому слать.
    if (/^\/fi(?:@\w+)?(?:\s|$)/.test(msg.text)) {
      if (trusted.includes(String(from.id)) && msg.chat && msg.chat.type === "private") {
        const theme = msg.text.replace(/^\/fi(@\w+)?\s*/, "").trim().slice(0, 300);
        await tg(env, "sendMessage", { chat_id: msg.chat.id, text: "⏳ Собираю подборку для ФИ…" });
        const job = sendFiDraft(env, theme, msg.chat.id);
        if (ctx) ctx.waitUntil(job); else await job;
      }
      return new Response("ok");
    }

    if (msg.text.startsWith("/start")) {
      const payload = msg.text.split(" ")[1] || "";
      await tg(env, "sendMessage", {
        chat_id: msg.chat.id,
        text: "Здравствуйте! Спасибо за интерес" + (payload ? " к продукту " + esc(payload) : "") +
              ". Напишите ваш вопрос — менеджер ответит в ближайшее время.",
      });
      await tg(env, "sendMessage", {
        chat_id: env.CHAT_ID, parse_mode: "HTML",
        text: "🟠 <b>Лид из Telegram-бота</b>\nКлиент: " + esc(who) +
              (payload ? "\nПродукт: " + esc(payload) : ""),
      });
    } else {
      // Пересылаем сообщение клиента в группу продаж.
      await tg(env, "sendMessage", {
        chat_id: env.CHAT_ID, parse_mode: "HTML",
        text: "💬 <b>Сообщение от клиента</b> (" + esc(who) + "):\n" + esc(msg.text),
      });
    }
  }
  return new Response("ok");
}
