#!/usr/bin/env python3
"""data/gone.js — продукты и выпуски, которые сняты с витрины, а ссылки на них уже у клиентов.

Сейлз отправил /p/<id>.html, продукт потом сняли — и клиент попадал на «ошибка 404» или на
список чужих выпусков. Теперь instrument.html?id=<id> показывает, что это был за продукт,
когда его сняли и что похожего есть сейчас (gone.js), а 404.html, board.html и offerings.html
ведут туда же.

Архив собирается из истории git: последняя версия записи перед тем, как она пропала из
data/instruments.js или data/offerings.js. Цен и условий в архиве НЕТ намеренно — они уже
не действуют. Снова завели продукт с тем же id — он из архива уходит сам.

    python make_gone.py          последние правки (этого хватает заданию на GitHub)
    python make_gone.py --all    вся история заново
    python make_gone.py --check  ничего не писать; код 1, если файл отстал

На GitHub запускается сам после каждой правки этих двух файлов: .github/workflows/gone.yml
"""
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "data", "gone.js")
FILES = (("data/instruments.js", "board", "SITE_DATA"), ("data/offerings.js", "offering", "OFFERINGS"))
RECENT = 40          # сколько последних версий файла смотреть без --all

# Проверочные записи: клиентам их не отправляли
SKIP = {"w-sber-250-s", "d-gazp-20072027-s"}
# Тот же выпуск под новым id — старая ссылка открывает новый
MOVED = {
    "sp-1-43-cb-fx-rub": "sp-1-31-cb-fx-rub",
    "sp-1-43-cb-fx-rub-2": "sp-1-31-cb-fx-rub",
    "sp-1-43-cb-fx-rub-3": "sp-1-31-cb-fx-rub",
}


def git(*args, data=None):
    r = subprocess.run(["git", "-c", "core.quotepath=false", *args], cwd=ROOT, input=data, capture_output=True)
    if r.returncode:
        sys.exit("git %s: %s" % (" ".join(args[:2]), r.stderr.decode("utf-8", "replace").strip()))
    return r.stdout


def body(src, name):
    m = re.search(r"window\." + name + r"\s*=\s*", src)
    if not m:
        return None
    try:
        return json.JSONDecoder().raw_decode(src, m.end())[0]
    except ValueError:
        return None                       # старые версии файла были не строгим JSON


def versions(path, name, limit):
    """[(дата, записи по id)] от старых к новым; последней — рабочая копия."""
    args = ["log", "--first-parent", "--format=%H %ad", "--date=format:%Y-%m-%d"]
    if limit:
        args.append("-%d" % limit)
    log = [l.split() for l in git(*args, "--", path).decode().splitlines()][::-1]
    raw = git("cat-file", "--batch", data="".join("%s:%s\n" % (h, path) for h, _ in log).encode())
    pos, out = 0, []
    for _, date in log:
        end = raw.index(b"\n", pos)
        head = raw[pos:end].split()
        pos = end + 1
        if head[-1] == b"missing":
            continue
        n = int(head[2])
        d = body(raw[pos:pos + n].decode("utf-8", "replace"), name)
        pos += n + 1
        if d:
            out.append((date, by_id(d)))
    with open(os.path.join(ROOT, path), encoding="utf-8") as f:
        d = body(f.read(), name)
    if not d:
        sys.exit(path + ": не разобрать")
    out.append((out[-1][0] if out else "", by_id(d)))
    return out


def by_id(d):
    return {it["id"]: it for it in (d.get("instruments") or d.get("items") or []) if it.get("id")}


def clean(s):
    return re.sub(r"\s+", " ", str(s or "")).strip()


def tenor(s):
    s = clean(s)
    if re.fullmatch(r"\d+(?:[.,]\d+)?", s):          # «3», «1.5» — срок без слова
        v = float(s.replace(",", "."))
        word = "года" if v != int(v) or v in (2, 3, 4) else "год" if v == 1 else "лет"
        return ("%g" % v).replace(".", ",") + " " + word
    return s


def offering_type(o):
    """Порядок проверок важен: «CALL» стоит в названиях у трёх видов сразу."""
    t = clean("%s %s" % (o.get("kind"), o.get("name"))).lower()
    if re.search(r"купонн[а-яё]*\s+варрант|диджитал", t):
        return "digital", None
    if re.search(r"дисконт|\bcln\b", t):
        return "discount", None
    if o.get("payoff") == "track" or "pre-ipo" in t:
        return "track", None
    if "защит" in t:
        return "protection", None
    return "warrant", "cs" if re.search(r"колл-спред|cs\s*\d", t) else None


def asset_class(text):
    for rx, cls in ((r"ОФЗ", "Облигации"), (r"CSI|Hang Seng|S&P|МосБирж", "Индексы"), (r"CNY|USD/?RUB|юан", "Валюта"),
                    (r"в USD|акции США|NVIDIA|Eli Lilly", "Акции США"), (r"ВТБ|VTBR|Сбер|Лукойл|Газпром|Полюс", "Акции РФ")):
        if re.search(rx, text, re.I):
            return cls
    return None


def docs(o):
    out = []
    for d in o.get("docs") or []:
        f = clean(d.get("file"))
        if f and os.path.exists(os.path.join(ROOT, f.split("?")[0])):
            out.append({"name": clean(d.get("name")), "file": f})
    return out


def pack(kind, it, date):
    """Только то, что нужно экрану: что это было и на что похоже. Без цен."""
    r = {"id": it["id"], "from": kind, "off": date, "name": clean(it.get("name"))}
    if kind == "board":
        for k in ("type", "structure", "underlying", "cls", "currency", "strike", "strike2", "basket", "basketMode", "fxGrowth"):
            if it.get(k) not in (None, "", []):
                r[k] = it[k]
        r["tenor"] = tenor(it.get("tenor"))
    else:
        r["type"], st = offering_type(it)
        if st:
            r["structure"] = st
        # Базовый актив сейлз иногда не заполняет — он есть в названии: «Варрант Call 107 на ВТБ»
        m = re.search(r"ОФЗ[\s-]*\d{5}", r["name"]) or re.search(r"(?<=\bна )[А-ЯЁA-Z][^·]*$", r["name"])
        r["underlying"] = clean(it.get("reference")) or (clean(m.group(0)) if m else "")
        r["cls"] = asset_class("%s %s %s" % (it.get("reference"), it.get("name"), it.get("kind")))
        r["tenor"] = tenor(it.get("tenor"))
        r["isin"] = clean(it.get("isin"))
        r["serial"] = re.sub(r"-\s+", "-", clean(it.get("serial")))
        r["docs"] = docs(it)
    return {k: v for k, v in r.items() if v not in (None, "", [])}


def nick(r):
    """Имя, под которым клиент знает выпуск («Космические технологии»), — для паспорта и поиска
    размещённых выпусков: бэкофис знает его только как «СФО РСП СП-1-31-ЦБ-FX-RUB».
    Описания («Варрант CALL 100 CNYRUB», «Купонный варрант… · 1,5 года») именем не считаем."""
    if r["from"] != "offering" or not r.get("isin") or r.get("to"):
        return None
    n = re.split(r"\s+[—–-]\s+структурн", r["name"])[0]
    return None if re.search(r"\d{2,}|варрант|call|put", n, re.I) else n


def build(full):
    old = {}
    if not full and os.path.exists(OUT):
        with open(OUT, encoding="utf-8") as f:
            old = {r["id"]: r for r in (body(f.read(), "GONE_DATA") or {}).get("items", [])}
    live, found = set(), {}
    for path, kind, name in FILES:
        last = {}
        for date, now in versions(path, name, None if full else RECENT):
            for i, it in last.items():
                if i not in now:
                    found[i] = pack(kind, it, date)
            for i in now:
                found.pop(i, None)
            last = now
        live |= set(last)
    # Уже записанное не переписываем: дату снятия и условия правят руками, если нужно
    items = {**found, **old}
    items = [r for i, r in items.items() if i not in live and i not in SKIP]
    for r in items:
        if r["id"] in MOVED:
            r["to"] = MOVED[r["id"]]
    items.sort(key=lambda r: (r["off"], r["id"]), reverse=True)
    bad = [r["id"] for r in items if re.search(r"(?<![а-яё])нот[аыеуо](?![а-яё])", r["name"].lower())]
    if bad:
        sys.exit("слово «нота» в названии: " + ", ".join(bad))
    return items


def main():
    items = build("--all" in sys.argv)
    names = {r["isin"]: nick(r) for r in items if nick(r)}
    text = ("// Снятые с витрины продукты и выпуски: ссылки на них уже у клиентов (gone.js, instrument.html).\n"
            "// Собирает make_gone.py из истории git, на GitHub — сам после каждой правки доски и размещений.\n"
            "window.GONE_DATA = {\"items\": [\n"
            + ",\n".join("  " + json.dumps(r, ensure_ascii=False) for r in items) + "\n]};\n"
            "// ISIN → имя, под которым клиент знает выпуск\n"
            "window.GONE_NICK = " + json.dumps(names, ensure_ascii=False) + ";\n")
    was = ""
    if os.path.exists(OUT):
        with open(OUT, encoding="utf-8") as f:
            was = f.read()
    same = was == text
    if "--check" in sys.argv:
        print("архив снятых: %d, %s" % (len(items), "без изменений" if same else "ОТСТАЛ"))
        sys.exit(0 if same else 1)
    if not same:
        with open(OUT, "w", encoding="utf-8", newline="\n") as f:
            f.write(text)
    print("архив снятых: %d, %s" % (len(items), "без изменений" if same else "записан"))


if __name__ == "__main__":
    main()
