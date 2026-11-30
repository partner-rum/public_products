# -*- coding: utf-8 -*-
"""
Генерирует p/<id>.html — лёгкие страницы под каждый продукт доски с ПЕРСОНАЛЬНЫМИ
og-тегами (название + суть + актив) и мгновенным редиректом на instrument.html?id=X.
Нужно потому, что скрапер превью (Telegram и пр.) НЕ исполняет JS: динамические
og в instrument.html он не видит, поэтому все ссылки давали одинаковый превью.

Запуск: python make_product_pages.py   (офлайн, читает уже готовый data/instruments.js)
Гонять после update_site.py / после добавления продуктов. Worker создаёт шелл сам
при публикации через админку — этот скрипт для массовой регенерации.

Заодно ставит дату доски (поле updated в data/instruments.js — подпись «продукты ДД.ММ»
на главной), если доску правили руками: см. sync_board_date().
"""
import json, os, re, glob, subprocess, datetime

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "data", "instruments.js")
OUTDIR = os.path.join(ROOT, "p")
BASE = "https://invest.rumberg.ru"

TYPE_LABEL = {
    "discount": "Дисконтная облигация",
    "protection": "Облигация с защитой капитала",
    "warrant": "Варрант",
    "digital": "Купонный варрант",
    "booster": "Бустер",
    "autocall": "Автоколл",
    "revconv": "Реверс-конвертибл",
    "rcdigital": "Реверс-конвертибл с условным купоном",
}


def esc(s):
    return (str(s).replace("&", "&amp;").replace('"', "&quot;")
            .replace("<", "&lt;").replace(">", "&gt;"))


def num(v):
    # 96.8 -> "96,8"
    return ("%g" % v).replace(".", ",")


def describe(inst):
    tl = TYPE_LABEL.get(inst.get("type"), "Структурный продукт")
    ua = inst.get("underlying", "")
    q = inst.get("quote")
    parts = [tl + (" на " + ua if ua else "")]
    t = inst.get("type")
    if t in ("autocall", "revconv"):
        # quote у обоих = КУПОН годовых, не цена входа (вход по номиналу)
        cpn = inst.get("couponPa", q)
        if cpn is not None:
            parts.append("купон " + num(cpn) + "% годовых")
        if t == "revconv":
            parts.append("страйк " + num(inst.get("strike", 100)) + "%")
    elif t == "rcdigital":
        # Купон ЗА СРОК (одна выплата на дату оценки), а не годовой — «% годовых»
        # рядом с ним завысил бы его во столько раз, сколько лет живёт выпуск.
        cpn = inst.get("couponPct", q)
        if cpn is not None:
            parts.append("купон " + num(cpn) + "% номинала при уровне от "
                         + num(inst.get("strike", 100)) + "%")
        parts.append("ниже страйка купона нет")
    elif t == "digital":
        # У купонного варранта цена входа — премия, но в превью важнее СМЫСЛ продукта:
        # фиксированная выплата и порог, при котором она платится
        pay, k = inst.get("digitalPct"), inst.get("strike", 100)
        if pay is not None:
            parts.append("выплата " + num(pay) + "% номинала при уровне от " + num(k) + "%")
        if q is not None:
            parts.append("премия " + num(q) + "%")
    elif t == "protection":
        # вход по номиналу; для превью полезнее участие, чем «котировка 100%»
        pt = inst.get("participation")
        parts.append("вход по номиналу" + (" · участие " + num(round(pt * 100)) + "%" if pt else ""))
    elif q is not None:
        if t == "booster":
            # у бустера quote = коэффициент участия, не цена
            parts.append("коэффициент участия " + num(q) + "%")
        else:
            parts.append("котировка " + num(q) + "% от номинала")
    parts.append("Rumberg — структурные продукты для квалифицированных инвесторов")
    return " · ".join(parts)


TEMPLATE = """<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} — Rumberg</title>
<meta name="description" content="{desc}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Rumberg">
<meta property="og:locale" content="ru_RU">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{base}/p/{id}.html">
<meta property="og:image" content="{base}/{ogimg}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Rumberg — структурные продукты">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#191A2F">
<link rel="canonical" href="{canonical}">
<script>location.replace({redir});</script>
<style>html,body{{margin:0;height:100%}}body{{background:#191A2F;color:rgba(242,243,247,.6);font-family:'Onest',system-ui,sans-serif;display:flex;align-items:center;justify-content:center;gap:8px}}a{{color:#F06E08}}</style>
</head>
<body>Открываем продукт… <a href="{target}">перейти вручную</a></body>
</html>
"""


def redirect_parts(pid, offering=False):
    """(выражение для location.replace, адрес для запасной ссылки).

    Строку запроса сохраняем: без неё метка сейлза ?ref= терялась на редиректе.
    У карточки в адресе уже есть ?id=, поэтому метка дописывается через &;
    у размещения адрес заканчивается якорем — запрос обязан встать ПЕРЕД ним.
    ВАЖНО: те же две формы собирает productShell() в bot/worker.js — если правишь
    здесь, правь и там, иначе страницы разойдутся.
    """
    if offering:
        return '"/offerings.html"+location.search+"#%s"' % pid, "/offerings.html#%s" % pid
    return ('"/instrument.html?id=%s"+location.search.replace("?","&")' % pid,
            "/instrument.html?id=%s" % pid)


def canonical_url(pid, offering=False):
    """Канонический адрес шелла — страница, куда он уводит, а не сам шелл.

    Раньше шелл объявлял каноническим себя и тут же уводил редиректом: сигнал для
    Google противоречивый. Карточка instrument.html?id=X ставит себе тот же адрес
    (скриптом), у размещения якорь в canonical не входит — это offerings.html.
    ТО ЖЕ собирает productShell() в bot/worker.js — правишь здесь, правь и там.
    """
    if offering:
        return BASE + "/offerings.html"
    return BASE + "/instrument.html?id=" + pid


def load_instruments():
    t = open(SRC, encoding="utf-8").read()
    obj = json.loads(t[t.index("{"):t.rindex("}") + 1])
    return obj["instruments"]


def load_offerings():
    # «На размещении»: шеллы с редиректом на offerings.html#<id> — превью ссылок
    # с названием выпуска (включая скрытые hidden-выпуски: сам шелл нигде не листится)
    path = os.path.join(ROOT, "data", "offerings.js")
    t = open(path, encoding="utf-8").read()
    obj = json.loads(t[t.index("{"):t.rindex("}") + 1])
    return obj.get("items", [])


DATE_LINE = re.compile(r"^// Обновлено: \d{4}-\d{2}-\d{2}\n", re.M)
DATE_FIELD = re.compile(r'("updated":\s*")(\d{4}-\d{2}-\d{2})(")')


def _no_date(text):
    """Файл доски без даты — чтобы понять, менялось ли в нём что-то, кроме самой даты."""
    t = DATE_LINE.sub("", text.replace("\r\n", "\n"))
    return DATE_FIELD.sub(lambda m: m.group(1) + m.group(3), t, count=1)


def sync_board_date():
    """Дата «продукты ДД.ММ» на главной — поле updated в data/instruments.js. Админка (воркер)
    и update_site.py ставят её сами, а при ручной правке доски её забывали: с 19.10 по 23.11.2026
    файл меняли семь раз, а главная писала «продукты 19.10». Если доска в рабочем дереве
    отличается от последнего коммита не только датой — ставим сегодняшнюю (по Москве)."""
    try:
        head = subprocess.run(["git", "-C", ROOT, "show", "HEAD:data/instruments.js"],
                              capture_output=True, check=True).stdout.decode("utf-8")
    except (OSError, subprocess.CalledProcessError, UnicodeDecodeError):
        return
    with open(SRC, encoding="utf-8", newline="") as f:
        cur = f.read()
    if _no_date(cur) == _no_date(head):
        return
    today = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=3))).date().isoformat()
    m = DATE_FIELD.search(cur)
    if not m or m.group(2) == today:
        return
    new = DATE_FIELD.sub(lambda x: x.group(1) + today + x.group(3), cur, count=1)
    new = re.sub(r"^(// Обновлено: )\d{4}-\d{2}-\d{2}", lambda x: x.group(1) + today, new, count=1, flags=re.M)
    with open(SRC, "w", encoding="utf-8", newline="") as f:
        f.write(new)
    print("дата доски:", m.group(2), "->", today, "(доску правили руками)")


def write_if_changed(path, text):
    """Пишет файл, только если содержимое изменилось. True — если записали.

    Сравнение с нормализацией переводов строк: в рабочем дереве файл лежит с
    CRLF, а генератор пишет LF — без нормализации каждый прогон «менял» все
    страницы, и авто-пуш ставок и Bid отменялся из-за них.
    """
    norm = text.replace("\r\n", "\n")
    try:
        with open(path, encoding="utf-8") as f:
            if f.read().replace("\r\n", "\n") == norm:
                return False
    except OSError:
        pass
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(norm)
    return True


def tenor_txt(t):
    """«1.5» -> «1,5 года». Со словом внутри — оставляем как есть."""
    raw = str(t or "").strip()
    if not raw or any("а" <= c.lower() <= "я" for c in raw):
        return raw
    try:
        n = float(raw.replace(",", "."))
    except ValueError:
        return raw
    if abs(n - round(n)) < 1e-9:
        w = int(round(n)); a, b = w % 10, w % 100
        word = "год" if (a == 1 and b != 11) else ("года" if 2 <= a <= 4 and not 12 <= b <= 14 else "лет")
    else:
        word = "года"
    return ("%g" % n).replace(".", ",") + " " + word


def describe_offering(o):
    kind = o.get("kind") or "Выпуск на размещении"
    parts = [kind]
    if o.get("protection") and o["protection"] not in kind:
        parts.append("защита капитала " + o["protection"])
    if o.get("participation"):
        parts.append("участие в росте " + o["participation"])
    if o.get("price") is not None:
        # цена входа — ключевая цифра в превью; на витрине всегда с пометкой «индикативно»
        parts.append("цена " + num(o["price"]) + "% номинала · индикативно")
    if o.get("tenor"):
        parts.append(tenor_txt(o["tenor"]))
    parts.append("Rumberg — структурные продукты для квалифицированных инвесторов")
    return " · ".join(parts)


OG_DIR = "og2"
OG_FALLBACK = "og-cover-2.jpg"


def og_image(pid):
    # персональная картинка превью, если её уже отрендерил make_og_products.py;
    # иначе — общая обложка. ТО ЖЕ правило зашито в ogImageFor() воркера.
    # Папка og2/ и имя общей обложки с номером: Telegram кэширует картинку превью
    # по её адресу, поэтому новый вид обложек = новые адреса (см. make_og_products.py).
    rel = os.path.join(OG_DIR, pid + ".jpg")
    return OG_DIR + "/" + pid + ".jpg" if os.path.exists(os.path.join(ROOT, rel)) else OG_FALLBACK


def main():
    os.makedirs(OUTDIR, exist_ok=True)
    sync_board_date()
    instruments = load_instruments()
    wanted = set()
    personal = 0
    written = 0
    for inst in instruments:
        pid = inst["id"]
        wanted.add(pid)
        img = og_image(pid)
        personal += img != OG_FALLBACK
        redir, target = redirect_parts(pid)
        html = TEMPLATE.format(title=esc(inst.get("name", pid)), desc=esc(describe(inst)),
                               base=BASE, id=pid, ogimg=img, redir=redir, target=target,
                               canonical=canonical_url(pid))
        written += write_if_changed(os.path.join(OUTDIR, pid + ".html"), html)
    for o in load_offerings():
        pid = o["id"]
        wanted.add(pid)
        img = og_image(pid)
        personal += img != OG_FALLBACK
        redir, target = redirect_parts(pid, offering=True)
        canon = canonical_url(pid, offering=True)
        html = TEMPLATE.format(title=esc(o.get("name", pid)), desc=esc(describe_offering(o)),
                               base=BASE, id=pid, ogimg=img, redir=redir, target=target,
                               canonical=canon)
        written += write_if_changed(os.path.join(OUTDIR, pid + ".html"), html)
        # Прежние адреса выпуска (o.aliases): при перевыпуске id меняется, а ссылки
        # /p/<старый id>.html уже разосланы. Шелл под старым id ведёт на новый —
        # без этого чистка ниже удалила бы его как «снятый продукт».
        for alias in o.get("aliases") or []:
            wanted.add(alias)
            html = TEMPLATE.format(title=esc(o.get("name", pid)), desc=esc(describe_offering(o)),
                                   base=BASE, id=alias, ogimg=img, redir=redir, target=target,
                                   canonical=canon)
            written += write_if_changed(os.path.join(OUTDIR, alias + ".html"), html)
    # чистим шеллы снятых продуктов
    removed = 0
    for path in glob.glob(os.path.join(OUTDIR, "*.html")):
        pid = os.path.splitext(os.path.basename(path))[0]
        if pid not in wanted:
            os.remove(path); removed += 1
    print("страниц продуктов:", len(wanted), "| с персональной og-картинкой:", personal,
          "| перезаписано:", written, "| удалено устаревших:", removed)
    if personal < len(wanted):
        print("у остальных — общая обложка; сделать персональные: python make_og_products.py")


if __name__ == "__main__":
    main()
