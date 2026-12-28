"""Одна шапка на весь сайт (28.12.2026) и вкладки внизу экрана телефона.

Разметка шапки задана здесь и вписывается в каждую страницу целиком (<header class="nav hd">…</header>):
так она видна сразу, без скрипта, и её читают поисковики. Стили — brand/brand.css (раздел «Шапка»),
поведение (списки разделов, меню телефона, «назад», название при прокрутке) — header.js.

    python make_header.py            переписать шапку на всех страницах
    python make_header.py --check    только сказать, где шапка отстала

Добавить страницу в меню — строка в SECTIONS. Новая страница сайта — строка в PAGES
(раздел, короткое имя для телефона, родитель — если это «страница внутри», как карточка).
Страницы lib-*.html собирает make_library.py из about.html и зовёт apply() отсюда.
"""
import io
import os
import re
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
TG = "https://t.me/+NHbVOoUI5IBkN2Uy"

# Разделы сайта: ключ, имя, главная страница, вкладка на телефоне, страницы (адрес, имя, пояснение)
# Первая страница раздела — та же, куда ведёт имя раздела: на телефоне в списке она не повторяется.
SECTIONS = [
    ("prod", "Продукты", "board.html", "prod", [
        ("board.html", "Все продукты", "Котировки, фильтры и сравнение"),
        ("forecast.html", "Прогноз", "Что даст каждый продукт при вашем сценарии"),
        ("risk.html", "Карта риска", "Сколько теряет каждый продукт при падении"),
    ]),
    ("mkt", "Рынок", "svodka.html", "mkt", [
        ("svodka.html", "Сводка рынка", "Настроение, индексы, главное за сутки"),
        ("research.html", "Утро на рынках", "Разбор дня и продукты под его темы"),
        ("screener.html", "Лучшие ставки", "Вклады, фонды и ОФЗ на срок до года"),
        ("digest.html", "Дайджест", "Инвестидеи выпуска с графиками"),
        ("ideas.html", "Разборы", "Компании и темы подробно"),
    ]),
    ("iss", "Выпуски", "offerings.html", "iss", [
        ("offerings.html", "На размещении", "Можно купить сейчас"),
        ("placements.html", "Размещённые", "Уже в обращении: котировка и документы"),
        ("calendar.html", "Календарь", "Погашения и другие даты выпусков"),
        ("trade.html", "Как купить", "Заявка брокеру: биржа и ОТС с ЦК"),
    ]),
    ("lib", "Библиотека", "about.html", "", [
        ("about.html", "Как устроены продукты", "Формула, график и риск каждого типа"),
        ("map.html", "Карта продуктов", "Все типы рынка с формулами выплат"),
        ("lib-market.html", "Рынок в цифрах", "Объёмы и эмитенты структурных облигаций"),
    ]),
    ("coop", "Сотрудничество", "partners.html", "", [
        ("partners.html", "Институтам и агентам", "Условия и как проходит сделка"),
        ("guide.html", "Путеводитель агента", "Шесть разговоров с клиентом"),
        ("company.html", "О компании", "Юрлица, контакты, выступления"),
        ("events.html", "События", "Встречи и записи"),
        (TG, "Telegram-группа", ""),
    ]),
]

# Страница: (раздел, имя в шапке телефона, родитель)
# Родитель — для страниц «внутри»: по прямой ссылке «‹» ведёт к нему, а не в никуда.
PAGES = {
    "index.html": ("", "", None),
    "board.html": ("prod", "Продукты", None),
    "instrument.html": ("prod", "Продукт", ("Продукты", "board.html", "prod")),
    "forecast.html": ("prod", "Прогноз", None),
    "risk.html": ("prod", "Карта риска", None),
    "product-partners.html": ("prod", "Продукты партнёров", None),
    "backtest-sp500.html": ("prod", "Защита и S&P 500", None),
    "svodka.html": ("mkt", "Сводка рынка", None),
    "research.html": ("mkt", "Утро на рынках", None),
    "screener.html": ("mkt", "Лучшие ставки", None),
    "digest.html": ("mkt", "Дайджест", None),
    "ideas.html": ("mkt", "Разборы", None),
    "offerings.html": ("iss", "На размещении", None),
    "placements.html": ("iss", "Размещённые", None),
    "calendar.html": ("iss", "Календарь", None),
    "trade.html": ("iss", "Как купить", None),
    "about.html": ("lib", "Библиотека", None),
    "map.html": ("lib", "Карта продуктов", None),
    "make_spmap_tpl.html": ("lib", "Карта продуктов", None),
    "market.html": ("lib", "Рынок в цифрах", None),
    "partners.html": ("coop", "Сотрудничество", None),
    "guide.html": ("coop", "Путеводитель", None),
    "company.html": ("coop", "О компании", None),
    "events.html": ("coop", "События", None),
    "me.html": ("coop", "Рабочий стол", None),
    "404.html": ("", "", None),
}
# Страница показывает чужое имя в меню: шаблон карты — это карта, статья о рынке — «Рынок в цифрах»
SAME = {"make_spmap_tpl.html": "map.html", "market.html": "lib-market.html"}

CHEV = '<svg width="10" height="7" viewBox="0 0 10 7" fill="none" aria-hidden="true"><path d="M1 1.2 5 5.2 9 1.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
UPR = '<svg width="{0}" height="{0}" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3.46 10.54 L10.54 3.46 M4.88 3.46 H10.54 V9.12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
BACK = '<svg width="11" height="18" viewBox="0 0 11 18" fill="none" aria-hidden="true"><path d="M9 1.5 1.8 9 9 16.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
LENS = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="7" cy="7" r="5" stroke="currentColor" stroke-width="1.6"/><path d="M11 11 L14.5 14.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'
STAR = '<svg width="20" height="20" viewBox="0 0 26 26" aria-hidden="true"><path d="M13 1 L15.6 10.4 L25 13 L15.6 15.6 L13 25 L10.4 15.6 L1 13 L10.4 10.4 Z" fill="#F06E08"/></svg>'
MENU = '<svg width="20" height="20" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path class="a" d="M2 5h14M2 9h14M2 13h14"/><path class="b" d="M4 4l10 10M14 4L4 14"/></svg>'
MAN = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="8" r="3.4" stroke="currentColor" stroke-width="1.7"/><path d="M5 19.6c0-3.5 3.1-5.4 7-5.4s7 1.9 7 5.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>'


# Вкладки внизу экрана телефона — те же пять, что на главной (tabs.js): без них человек, открывший
# страницу по ссылке, оказывался вне «приложения». Значки — копия из index.html (nav.tg-tb).
TABS = [
    ("home", "Главная", "index.html", """<svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11 12 4.5l8 6.5"/><path d="M6.5 9.5v10h11v-10"/><path d="M10 19.5v-5h4v5"/></svg>"""),
    ("prod", "Продукты", "index.html#prod", """<svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M4 9.5h16M9.5 9.5V20"/></svg>"""),
    ("ai", "AI", "index.html#ai", """<span class="tb-ai-i"><svg viewBox="0 0 26 26" width="19" height="19" aria-hidden="true"><path d="M13 1 L15.6 10.4 L25 13 L15.6 15.6 L13 25 L10.4 15.6 L1 13 L10.4 10.4 Z" fill="currentColor"/></svg></span>"""),
    ("mkt", "Рынок", "index.html#mkt", """<svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 12.5h4l2.5-6 4 11 2.5-5h4"/></svg>"""),
    ("iss", "Выпуски", "index.html#iss", """<svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c3 2 4.5 5.5 4.5 9.5L12 17l-4.5-4.5C7.5 8.5 9 5 12 3z"/><path d="M7.5 12.5 5 15l2 2M16.5 12.5 19 15l-2 2M10 20h4"/></svg>"""),
]
# У главной вкладки свои (tabs.js), у страницы S&P 500 внизу своя панель с кнопкой
NO_TABS = {"index.html", "backtest-sp500.html"}


def tabbar(page):
    if page in NO_TABS:
        return ""
    sec = sec_of(page)[0]
    root = "/" if page == "404.html" else ""
    return "\n<nav class=\"tb\" aria-label=\"Вкладки\">" + "".join(
        '<a href="%s%s" data-tb="%s"%s>%s<span>%s</span></a>' % (root, u, k, ' aria-current="true"' if k == sec else "", svg, n)
        for k, n, u, svg in TABS) + "</nav>"


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace('"', "&quot;")


def sec_of(page):
    if page in PAGES:
        return PAGES[page]
    if page.startswith("lib-"):
        return ("lib", "Библиотека", ("Библиотека", "about.html", ""))
    raise SystemExit("make_header: нет строки в PAGES для " + page)


def header(page, has_chat=True):
    """Разметка шапки для страницы. Адреса у 404.html — от корня: её отдают на любом пути."""
    sec, title, parent = sec_of(page)
    here = SAME.get(page, page)
    if here.startswith("lib-") and here != "lib-market.html":
        here = "about.html"
    root = "/" if page == "404.html" else ""
    url = lambda u: u if u.startswith("http") else root + u
    ext = ' target="_blank" rel="noopener"'
    out = []
    a = out.append
    a('<header class="nav hd"%s%s>' % (' data-sec="%s"' % sec if sec else "", ' data-t="%s"' % esc(title) if title else ""))
    a('  <div class="nav-in hd-in">')
    a('    <a class="hd-back" href="%s"%s%s>%s<span>%s</span></a>' % (
        url(parent[1]) if parent else url("index.html"),
        ' data-tab="%s"' % parent[2] if parent and parent[2] else "",
        ' aria-label="Назад: %s"' % parent[0] if parent else " hidden", BACK, parent[0] if parent else ""))
    a('    <a class="brand" href="%s" aria-label="Rumberg Capital — на главную"><span class="brand-name">Rumberg</span></a>' % url("index.html"))
    a('    <span class="hd-t" aria-hidden="true">%s</span>' % esc(title))
    a('    <nav class="hd-nav" id="hd-nav" aria-label="Разделы сайта">')
    a('      <a class="hd-home" href="%s">Главная</a>' % url("index.html"))
    for key, name, main, tab, pages in SECTIONS:
        on = key == sec
        a('      <div class="hd-s%s">' % (" on" if on else ""))
        a('        <a class="hd-l" href="%s"%s%s>%s</a><button class="hd-x" type="button" aria-expanded="false" aria-label="Страницы раздела «%s»">%s</button>' % (
            url(main), ' data-tab="%s"' % tab if tab else "", ' aria-current="%s"' % ("page" if here == main else "true") if on else "", name, name, CHEV))
        a('        <div class="hd-d">')
        for i, (u, n, d) in enumerate(pages):
            cur = ' aria-current="page"' if u == here else ""
            # btn-tg: по этому классу metrika.js шлёт Руслану отбивку о клике, имя кнопки берёт из её
            # текста — поэтому у Telegram нет пояснения
            cls = ' class="m"' if i == 0 else ' class="btn-tg"' if u == TG else ""
            a('          <a href="%s"%s%s%s><b>%s</b>%s</a>' % (
                url(u), cls, cur, ext if u.startswith("http") else "",
                n + ("&nbsp;" + UPR.format(11) if u.startswith("http") else ""), "<i>%s</i>" % d if d else ""))
        if key == "coop":
            a('          <a class="p" href="%s"%s><b>Кабинет партнёра</b></a>' % (url("me.html"), ' aria-current="page"' if page == "me.html" else ""))
        a("        </div>")
        a("      </div>")
    a("    </nav>")
    a('    <div class="hd-r">')
    if has_chat and page != "index.html":
        a('      <button class="hd-ic hd-ai" type="button" aria-label="Спросить AI-ассистента">%s</button>' % STAR)
    a('      <button class="hd-ic sf-btn" type="button" aria-label="Поиск: продукт, тикер, ISIN" aria-expanded="false" title="Поиск ( / )">%s</button>' % LENS)
    if page == "me.html":
        a('      <button class="hd-me" id="exit" type="button" style="display:none">Выйти</button>')
    else:
        a('      <a class="hd-me" href="%s" aria-label="Личный кабинет партнёра">%s<span>Кабинет</span></a>' % (url("me.html"), MAN))
    if page == "index.html":
        a('      <a class="btn-solar" href="board.html">Открыть доску %s</a>' % UPR.format(13))
    a('      <button class="hd-ic hd-m" type="button" aria-label="Меню" aria-expanded="false" aria-controls="hd-nav">%s</button>' % MENU)
    a("    </div>")
    a("  </div>")
    a("</header>")
    return "\n".join(out)


HEAD = re.compile(r'<header class="nav(?: hd)?"[^>]*>.*?</header>(?:\n<nav class="tb".*?</nav>)?', re.S)


def apply(html, page):
    """Вернуть страницу с нынешней шапкой. Переводы строк — как в файле."""
    nl = "\r\n" if "\r\n" in html else "\n"
    s = html.replace("\r\n", "\n")
    if len(HEAD.findall(s)) != 1:
        raise SystemExit("make_header: на %s должна быть ровно одна шапка <header class=\"nav\">" % page)
    new = header(page, has_chat="chat.js" in s) + tabbar(page)
    s = HEAD.sub(lambda m: new, s)
    return s.replace("\n", nl)


def main():
    check = "--check" in sys.argv
    n = 0
    for page in PAGES:
        p = os.path.join(ROOT, page)
        old = io.open(p, encoding="utf-8", newline="").read()
        new = apply(old, page)
        if new != old:
            n += 1
            print(("отстала: " if check else "записана: ") + page)
            if not check:
                io.open(p, "w", encoding="utf-8", newline="").write(new)
    print("шапок %s: %d из %d" % ("отстало" if check else "переписано", n, len(PAGES)))
    if check and n:
        sys.exit(1)


if __name__ == "__main__":
    main()
