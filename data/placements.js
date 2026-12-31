// Файл собирается скриптом выгрузки из бэкофиса и админкой сейлзов — руками не править.
// Выпуски с "src": "sales" добавлены через админку; при перегенерации сохраняются,
// пока их ISIN не появится в выгрузке. Обновлено: 2026-12-31
window.PLACEMENTS_DATA = {
 "updated": "2026-12-31",
 "issues": [
  {
   "isin": "RU000A10E6K5",
   "name": "СП-2-90-CLN-5",
   "serial": "СП-2-90-CLN-5",
   "kind": "coupon",
   "currency": "RUB",
   "issueStart": "2026-02-19",
   "maturity": "2031-02-19",
   "regNumber": "6-24-00761-R-002P",
   "notional": 1000,
   "basket": [
    {
     "n": "Денежное обязательство Контрольного лица",
     "w": 1
    }
   ],
   "payoff": {
    "couponPa": 0,
    "couponPeriodPct": 45
   },
   "src": "sales"
  },
  {
   "isin": "RU000A10E6L3",
   "name": "СП-2-91-CLN-6",
   "serial": "СП-2-91-CLN-6",
   "kind": "coupon",
   "currency": "RUB",
   "issueStart": "2026-03-24",
   "maturity": "2031-03-24",
   "regNumber": "6-25-00761-R-002P",
   "notional": 1000,
   "basket": [
    {
     "n": "Денежное обязательство Контрольного лица",
     "w": 1
    }
   ],
   "payoff": {
    "couponPa": 0,
    "couponPeriodPct": 0
   },
   "src": "sales"
  },
  {
   "isin": "RU000A10EM61",
   "name": "СП-2-31-CLN-3",
   "serial": "СП-2-31-CLN-3",
   "kind": "coupon",
   "currency": "RUB",
   "issueStart": "2026-07-14",
   "maturity": "2031-07-14",
   "regNumber": "6-31-00731-R-002P",
   "notional": 1000,
   "bid": null,
   "basket": [
    {
     "n": "Денежное обязательство Контрольного лица",
     "w": 1
    }
   ],
   "payoff": {
    "couponPa": 41.18
   },
   "src": "sales"
  },
  {
   "isin": "RU000A10DEH9",
   "name": "СФО РСП СП-2-82-ЦБ-RUB",
   "serial": "СФО РСП СП-2-82-ЦБ-RUB",
   "secid": "RU000A10DEH9",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-16-00761-R-002P",
   "issueStart": "2026-12-09",
   "maturity": "2027-06-21",
   "fx": false,
   "bid": 6.25,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "VTBR",
     "n": "ВТБ",
     "w": 1.0,
     "f0": 53.83,
     "px": 52.0,
     "pxTime": "2026-12-30",
     "perfPct": -3.4
    }
   ],
   "dates": {
    "initialFixing": "2026-12-11",
    "expiry": "2027-06-11",
    "settlement": "2027-06-21"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 107.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": -3.4
  },
  {
   "isin": "RU000A10F3V8",
   "name": "РСП СП-1-96-ЦБ-RUB",
   "serial": "РСП СП-1-96-ЦБ-RUB",
   "secid": "RU000A10F3V8",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-67-00761-R-001P",
   "issueStart": "2026-12-08",
   "maturity": "2029-12-13",
   "fx": true,
   "bid": 23.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "Index_RSP_96_Health",
     "n": "Index RSP 96 Health",
     "w": 1.0,
     "f0": 100.0,
     "px": 100.0,
     "pxTime": "2026-12-07",
     "perfPct": 0.0
    }
   ],
   "dates": {
    "initialFixing": "2026-12-30",
    "expiry": "2029-11-05",
    "settlement": "2029-12-13"
   },
   "payoff": {
    "optType": "CALL_SPREAD",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": 200.0,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": 0.0
  },
  {
   "isin": "RU000A10CRW2",
   "name": "РСП СП-1-61",
   "serial": "РСП СП-1-61",
   "secid": "RU000A10CRW2",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-61-00761-R-001P",
   "issueStart": "2026-12-02",
   "maturity": "2029-12-19",
   "fx": true,
   "bid": 25.75,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "RUMEQB",
     "n": "RUMEQB",
     "w": 1.0,
     "f0": 100.0,
     "px": 100.0,
     "pxTime": "2026-11-09",
     "perfPct": 0.0
    }
   ],
   "dates": {
    "initialFixing": "2026-12-10",
    "expiry": "2029-11-09",
    "settlement": "2029-12-19"
   },
   "payoff": {
    "optType": "CALL_SPREAD",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": 200.0,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": 0.0
  },
  {
   "isin": "RU000A10BZ51",
   "name": "РСП СП-1-46-ЦБ-FX-RUB",
   "serial": "РСП СП-1-46-ЦБ-FX-RUB",
   "secid": "RU000A10BZ51",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-46-00761-R-001P",
   "issueStart": "2026-10-28",
   "maturity": "2029-12-13",
   "fx": true,
   "bid": 25.25,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "Index_RSP_46_Quant",
     "n": "Index RSP 46 Quant",
     "w": 1.0,
     "f0": 100.0,
     "px": 100.0,
     "pxTime": "2026-10-05",
     "perfPct": 0.0
    }
   ],
   "dates": {
    "initialFixing": "2026-11-05",
    "expiry": "2029-11-05",
    "settlement": "2029-12-13"
   },
   "payoff": {
    "optType": "CALL_SPREAD",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": 200.0,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": 0.0
  },
  {
   "isin": "RU000A10CVK9",
   "name": "СФО РСП СП-2-80-ЦБ-RUB",
   "serial": "СФО РСП СП-2-80-ЦБ-RUB",
   "secid": "RU000A10CVK9",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-14-00761-R-002P",
   "issueStart": "2026-10-27",
   "maturity": "2028-11-08",
   "fx": false,
   "bid": 6.25,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "DOFZ26238",
     "n": "ОФЗ 26238",
     "w": 1.0,
     "f0": 52.218,
     "px": 49.902,
     "pxTime": "2026-12-30",
     "perfPct": -4.4
    }
   ],
   "dates": {
    "initialFixing": "2026-10-29",
    "expiry": "2028-10-25",
    "settlement": "2028-11-08"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": -4.4
  },
  {
   "isin": "RU000A10B9Y3",
   "name": "СФО РСП СП-1-31-ЦБ-FX-RUB",
   "serial": "СФО РСП СП-1-31-ЦБ-FX-RUB",
   "secid": "RU000A10B9Y3",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-31-00761-R-001P",
   "issueStart": "2026-09-24",
   "maturity": "2029-12-06",
   "fx": true,
   "bid": 25.75,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "Idex_RSP_31_Space",
     "n": "Idex RSP 31 Space",
     "w": 1.0,
     "f0": 100.0,
     "px": 100.0,
     "pxTime": "2026-09-24",
     "perfPct": 0.0
    }
   ],
   "dates": {
    "initialFixing": "2026-10-28",
    "expiry": "2029-10-29",
    "settlement": "2029-12-06"
   },
   "payoff": {
    "optType": "CALL_SPREAD",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": 200.0,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": 0.0
  },
  {
   "isin": "RU000A10CV96",
   "name": "РСП СП-2-70",
   "serial": "РСП СП-2-70",
   "secid": "RU000A10CV96",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-04-00761-R-002P",
   "issueStart": "2026-09-10",
   "maturity": "2028-10-18",
   "fx": true,
   "bid": 1.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "CSI_300",
     "n": "CSI 300 Index",
     "w": 1.0,
     "f0": 4548.39,
     "px": 3979.8,
     "pxTime": "2026-11-16",
     "perfPct": -12.5
    }
   ],
   "dates": {
    "initialFixing": "2026-09-10",
    "expiry": "2028-09-11",
    "settlement": "2028-10-18"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": -12.5
  },
  {
   "isin": "RU000A10CVJ1",
   "name": "РСП СП-2-79-ЦБ-RUB",
   "serial": "РСП СП-2-79-ЦБ-RUB",
   "secid": "RU000A10CVJ1",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-13-00761-R-002P",
   "issueStart": "2026-09-09",
   "maturity": "2028-03-23",
   "fx": false,
   "bid": 7.75,
   "kind": "coupon",
   "wrapper": "WARRANT",
   "basket": [
    {
     "t": "DOFZ26248",
     "n": "ОФЗ 26248",
     "w": 1.0,
     "f0": 81.441,
     "px": 76.607,
     "pxTime": "2026-12-30",
     "perfPct": -5.9
    }
   ],
   "dates": {
    "initialFixing": "2026-09-14",
    "expiry": "2028-03-14",
    "settlement": "2028-03-23"
   },
   "payoff": {
    "couponPa": 19.35,
    "couponPeriodPct": 29.0,
    "couponBarrierPct": 105.0,
    "memory": false,
    "obsCount": 1,
    "acBarrierPct": null,
    "protection": {
     "type": "EKI",
     "strikePct": null,
     "barrierPct": null
    }
   },
   "perfPct": -5.9
  },
  {
   "isin": "RU000A10BZ44",
   "name": "РСП СП-1-45-ЦБ-FX-RUB",
   "serial": "РСП СП-1-45-ЦБ-FX-RUB",
   "secid": "RU000A10BZ44",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-45-00761-R-001P",
   "issueStart": "2026-08-31",
   "maturity": "2027-09-07",
   "fx": true,
   "bid": 6.25,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "CNYRUB",
     "n": "Currency Pair CNY/RUB",
     "w": 1.0,
     "f0": 12.7335,
     "px": 12.65,
     "pxTime": "2026-08-17",
     "perfPct": -0.7
    }
   ],
   "dates": {
    "initialFixing": "2026-08-31",
    "expiry": "2027-08-31",
    "settlement": "2027-09-07"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": -0.7
  },
  {
   "isin": "RU000A10BZ10",
   "name": "RSP СП-1-42-ЦБ-FX-RUB",
   "serial": "СП-1-42-ЦБ-FX-RUB",
   "secid": "RU000A10BZ10",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6- 42-00761-R-001P",
   "issueStart": "2026-08-10",
   "maturity": "2029-09-21",
   "fx": true,
   "bid": 81.25,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "Index_RSP_42_Enregy_AI",
     "n": "Index RSP 42 Enregy AI",
     "w": 1.0,
     "f0": 100.0,
     "px": 100.0,
     "pxTime": "2026-08-10",
     "perfPct": 0.0
    }
   ],
   "dates": {
    "initialFixing": "2026-09-16",
    "expiry": "2029-09-16",
    "settlement": "2029-09-21"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 80.0
   },
   "perfPct": 0.0
  },
  {
   "isin": "RU000A10BZ36",
   "name": "РСП СП-1-44-ЦБ-FX-RUB",
   "serial": "РСП СП-1-44-ЦБ-FX-RUB",
   "secid": "RU000A10BZ36",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-44-00761-R-001P",
   "issueStart": "2026-08-05",
   "maturity": "2027-08-12",
   "fx": true,
   "bid": 8.75,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "CNYRUB",
     "n": "Currency Pair CNY/RUB",
     "w": 1.0,
     "f0": 11.9677,
     "px": 12.65,
     "pxTime": "2026-08-17",
     "perfPct": 5.7
    }
   ],
   "dates": {
    "initialFixing": "2026-08-05",
    "expiry": "2027-08-05",
    "settlement": "2027-08-12"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": 5.7
  },
  {
   "isin": "RU000A10CVH5",
   "name": "RSP СП-2-78-ЦБ-RUB",
   "serial": "СП-2-78-ЦБ-RUB",
   "secid": "RU000A10CVH5",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-12-00761-R-002P",
   "issueStart": "2026-07-02",
   "maturity": "2027-07-14",
   "fx": false,
   "bid": 96.75,
   "kind": "coupon",
   "wrapper": "NOTE",
   "basket": [
    {
     "t": "DOFZ26248",
     "n": "ОФЗ 26248",
     "w": 1.0,
     "f0": 79.969,
     "px": 76.607,
     "pxTime": "2026-12-30",
     "perfPct": -4.2
    }
   ],
   "dates": {
    "initialFixing": "2026-07-06",
    "expiry": "2027-07-02",
    "settlement": "2027-07-14"
   },
   "payoff": {
    "couponPa": 20.22,
    "couponPeriodPct": 20.0,
    "couponBarrierPct": 100.0,
    "memory": true,
    "obsCount": 1,
    "acBarrierPct": null,
    "protection": {
     "type": "EKI",
     "strikePct": 100.0,
     "barrierPct": 100.0
    }
   },
   "perfPct": -4.2
  },
  {
   "isin": "RU000A10CRT8",
   "name": "RSP РСП-1-58",
   "serial": "РСП-1-58",
   "secid": "RU000A10CRT8",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-58-00761-R- 001P",
   "issueStart": "2026-06-25",
   "maturity": "2031-07-31",
   "fx": false,
   "bid": null,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "RUMPREIPO 1",
     "n": "Rumberg Pre-IPO Index 1",
     "w": 1.0,
     "f0": 85.11,
     "px": 85.11,
     "pxTime": "2026-11-25",
     "perfPct": 0.0
    }
   ],
   "dates": {
    "initialFixing": "2026-06-25",
    "expiry": "2031-07-11",
    "settlement": "2031-07-31"
   },
   "payoff": {
    "optType": "TRACKER",
    "style": null,
    "strikePct": null,
    "strike2Pct": null,
    "participationPct": null,
    "protectionPct": 0.0,
    "units": 6.0
   },
   "perfPct": 0.0
  },
  {
   "isin": "RU000A10B9X5",
   "name": "RSP СП-1-30-ЦБ-FX-RUB",
   "serial": "СП-1-30-ЦБ-FX-RUB",
   "secid": "RU000A10B9X5",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-30-00761-R-001P",
   "issueStart": "2026-06-16",
   "maturity": "2029-02-13",
   "fx": true,
   "bid": 32.75,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "Index_AI_RSP_30",
     "n": "Index AI RSP 30",
     "w": 1.0,
     "f0": 100.0,
     "px": 100.0,
     "pxTime": "2026-06-16",
     "perfPct": 0.0
    }
   ],
   "dates": {
    "initialFixing": "2026-07-07",
    "expiry": "2028-12-15",
    "settlement": "2029-02-06"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": 0.0
  },
  {
   "isin": "RU000A10CVG7",
   "name": "RSP СП-2-77-ЦБ-RUB",
   "serial": "СП-2-77-ЦБ-RUB",
   "secid": "RU000A10CVG7",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-11-00761-R-002P",
   "issueStart": "2026-06-08",
   "maturity": "2029-06-18",
   "fx": false,
   "bid": 1.75,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "DOFZ26238",
     "n": "ОФЗ 26238",
     "w": 1.0,
     "f0": 56.51,
     "px": 49.902,
     "pxTime": "2026-12-30",
     "perfPct": -11.7
    }
   ],
   "dates": {
    "initialFixing": "2026-06-10",
    "expiry": "2029-06-06",
    "settlement": "2029-06-18"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": -11.7
  },
  {
   "isin": "RU000A10CVF9",
   "name": "RSP СП-2-76-ЦБ-RUB",
   "serial": "СП-2-76-ЦБ-RUB",
   "secid": "RU000A10CVF9",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-1000761-R-002P",
   "issueStart": "2026-04-23",
   "maturity": "2027-04-29",
   "fx": false,
   "bid": 86.5,
   "kind": "coupon",
   "wrapper": "NOTE",
   "basket": [
    {
     "t": "DOFZ26248",
     "n": "ОФЗ 26248",
     "w": 1.0,
     "f0": 89.873,
     "px": 76.607,
     "pxTime": "2026-12-30",
     "perfPct": -14.8
    }
   ],
   "dates": {
    "initialFixing": "2026-04-23",
    "expiry": "2027-04-19",
    "settlement": "2027-04-29"
   },
   "payoff": {
    "couponPa": 19.97,
    "couponPeriodPct": 19.75,
    "couponBarrierPct": 100.0,
    "memory": true,
    "obsCount": 1,
    "acBarrierPct": null,
    "protection": {
     "type": "EKI",
     "strikePct": 100.0,
     "barrierPct": 100.0
    }
   },
   "perfPct": -14.8
  },
  {
   "isin": "RU000A10CVE2",
   "name": "RSP СП-2-75-ЦБ-RUB",
   "serial": "СП-2-75-ЦБ-RUB",
   "secid": "RU000A10CVE2",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-09-00761-R-002P",
   "issueStart": "2026-03-31",
   "maturity": "2027-04-08",
   "fx": false,
   "bid": 88.75,
   "kind": "coupon",
   "wrapper": "NOTE",
   "basket": [
    {
     "t": "DOFZ26248",
     "n": "ОФЗ 26248",
     "w": 1.0,
     "f0": 88.549,
     "px": 76.607,
     "pxTime": "2026-12-30",
     "perfPct": -13.5
    }
   ],
   "dates": {
    "initialFixing": "2026-04-02",
    "expiry": "2027-03-29",
    "settlement": "2027-04-08"
   },
   "payoff": {
    "couponPa": 21.74,
    "couponPeriodPct": 21.5,
    "couponBarrierPct": 100.0,
    "memory": true,
    "obsCount": 1,
    "acBarrierPct": null,
    "protection": {
     "type": "EKI",
     "strikePct": 100.0,
     "barrierPct": 100.0
    }
   },
   "perfPct": -13.5
  },
  {
   "isin": "RU000A10CVD4",
   "name": "RSP СП-2-74-ЦБ-RUB",
   "serial": "СП-2-74-ЦБ-RUB",
   "secid": "RU000A10CVD4",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-08 00761-R-002P",
   "issueStart": "2026-03-06",
   "maturity": "2027-03-17",
   "fx": false,
   "bid": 87.75,
   "kind": "coupon",
   "wrapper": "NOTE",
   "basket": [
    {
     "t": "DOFZ26248",
     "n": "ОФЗ 26248",
     "w": 1.0,
     "f0": 88.4,
     "px": 76.607,
     "pxTime": "2026-12-30",
     "perfPct": -13.3
    }
   ],
   "dates": {
    "initialFixing": "2026-03-11",
    "expiry": "2027-03-05",
    "settlement": "2027-03-17"
   },
   "payoff": {
    "couponPa": 23.38,
    "couponPeriodPct": 23.0,
    "couponBarrierPct": 100.0,
    "memory": true,
    "obsCount": 1,
    "acBarrierPct": null,
    "protection": {
     "type": "EKI",
     "strikePct": 100.0,
     "barrierPct": 100.0
    }
   },
   "perfPct": -13.3
  },
  {
   "isin": "RU000A10CVC6",
   "name": "RSP СП-2-73-ЦБ-RUB",
   "serial": "СП-2-73-ЦБ-RUB",
   "secid": "RU000A10CVC6",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-07- 00761-R-002P",
   "issueStart": "2026-02-09",
   "maturity": "2027-02-17",
   "fx": false,
   "bid": 90.25,
   "kind": "coupon",
   "wrapper": "NOTE",
   "basket": [
    {
     "t": "DOFZ26248",
     "n": "ОФЗ 26248",
     "w": 1.0,
     "f0": 86.356,
     "px": 76.607,
     "pxTime": "2026-12-30",
     "perfPct": -11.3
    }
   ],
   "dates": {
    "initialFixing": "2026-02-11",
    "expiry": "2027-02-05",
    "settlement": "2027-02-17"
   },
   "payoff": {
    "couponPa": 25.42,
    "couponPeriodPct": 25.0,
    "couponBarrierPct": 100.0,
    "memory": true,
    "obsCount": 1,
    "acBarrierPct": null,
    "protection": {
     "type": "EKI",
     "strikePct": 100.0,
     "barrierPct": 100.0
    }
   },
   "perfPct": -11.3
  },
  {
   "isin": "RU000A10B9W7",
   "name": "RSP СП-1-29-ЦБ-FX-RUB",
   "serial": "СП-1-29-ЦБ-FX-RUB",
   "secid": "RU000A10B9W7",
   "issuer": "SFO-RSP",
   "currency": "USD",
   "notional": 1000.0,
   "regNumber": "6-29-00761-R-001P",
   "issueStart": "2026-01-22",
   "maturity": "2027-02-18",
   "fx": true,
   "bid": 68.0,
   "kind": "coupon",
   "wrapper": "NOTE",
   "basket": [
    {
     "t": "IBIT",
     "n": "iShares Bitcoin Trust ETF",
     "w": 1.0,
     "f0": 40.11,
     "px": 28.125,
     "pxTime": "2026-12-31",
     "perfPct": -29.9
    }
   ],
   "dates": {
    "initialFixing": "2026-02-09",
    "expiry": "2027-01-15",
    "settlement": "2027-02-18"
   },
   "payoff": {
    "couponPa": null,
    "couponPeriodPct": null,
    "couponBarrierPct": 80.0,
    "memory": true,
    "obsCount": 1,
    "acBarrierPct": null,
    "protection": {
     "type": "MULTI",
     "strikePct": 100.0,
     "barrierPct": 500.0
    }
   },
   "perfPct": -29.9
  },
  {
   "isin": "RU000A10ASL7",
   "name": "RSP СП-1-24",
   "serial": "СП-1-24",
   "secid": "RU000A10ASL7",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-24-00761-R-001P",
   "issueStart": "2025-12-25",
   "maturity": "2028-12-25",
   "fx": false,
   "bid": null,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "RWMD",
     "n": "Румберг Широкий Рынок Д",
     "w": 1.0,
     "f0": 91.22
    }
   ],
   "dates": {
    "initialFixing": "2025-12-29",
    "expiry": "2028-12-18",
    "settlement": "2028-12-25"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 110.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": null
  },
  {
   "isin": "RU000A10CBL9",
   "name": "RSP СП-1-55-ЦБ-RUB",
   "serial": "СП-1-55-ЦБ-RUB",
   "secid": "RU000A10CBL9",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-55-00761-R-001P",
   "issueStart": "2025-12-15",
   "maturity": "2026-12-11",
   "fx": false,
   "bid": 0.5,
   "kind": "coupon",
   "wrapper": "NOTE",
   "basket": [
    {
     "t": "DOFZ26248",
     "n": "ОФЗ 26248",
     "w": 1.0,
     "f0": 90.05,
     "px": 76.607,
     "pxTime": "2026-12-30",
     "perfPct": -14.9
    }
   ],
   "dates": {
    "initialFixing": "2025-12-18",
    "expiry": "2026-12-11",
    "settlement": "2026-12-11"
   },
   "payoff": {
    "couponPa": 24.6,
    "couponPeriodPct": null,
    "couponBarrierPct": 100.0,
    "memory": true,
    "obsCount": 1,
    "acBarrierPct": null,
    "protection": {
     "type": "EKI",
     "strikePct": 100.0,
     "barrierPct": 100.0
    }
   },
   "perfPct": -14.9
  },
  {
   "isin": "RU000A10CBK1",
   "name": "RSP СП-1-54-ЦБ-RUB",
   "serial": "СП-1-54-ЦБ-RUB",
   "secid": "RU000A10CBK1",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-54 00761-R-001P",
   "issueStart": "2025-12-10",
   "maturity": "2027-12-20",
   "fx": false,
   "bid": 0.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "DOFZ26230",
     "n": "ОФЗ 26230",
     "w": 1.0,
     "f0": 63.766,
     "px": 54.823,
     "pxTime": "2026-12-30",
     "perfPct": -14.0
    }
   ],
   "dates": {
    "initialFixing": "2025-12-15",
    "expiry": "2027-12-08",
    "settlement": "2027-12-20"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": -14.0
  },
  {
   "isin": "RU000A10CV88",
   "name": "RSP СП-2-69",
   "serial": "СП-2-69",
   "secid": "RU000A10CV88",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-03-00761-R-002P",
   "issueStart": "2025-11-27",
   "maturity": "2026-12-23",
   "fx": true,
   "bid": null,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "RNATGAS",
     "n": "Rumberg Natural Gas",
     "w": 1.0,
     "f0": 4.012,
     "px": 2.96,
     "pxTime": "2025-11-27",
     "perfPct": -26.2
    }
   ],
   "dates": {
    "initialFixing": "2025-12-15",
    "expiry": "2026-11-19",
    "settlement": "2026-12-23"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 27.0,
    "protectionPct": 100.0
   },
   "perfPct": -26.2
  },
  {
   "isin": "RU000A10DER8",
   "name": "RSP СП-2-84-ЦБ-FX-RUB",
   "serial": "СП-2-84-ЦБ-FX-RUB",
   "secid": "RU000A10DER8",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-18-00761-R-002P",
   "issueStart": "2025-11-25",
   "maturity": "2026-12-17",
   "fx": true,
   "bid": null,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "GLD",
     "n": "SPDR Gold Shares (GLD)",
     "w": 1.0,
     "f0": 393.24,
     "px": 326.78,
     "pxTime": "2026-12-31",
     "perfPct": -16.9
    }
   ],
   "dates": {
    "initialFixing": "2025-12-11",
    "expiry": "2026-11-13",
    "settlement": "2026-12-17"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 70.0,
    "protectionPct": 100.0
   },
   "perfPct": -16.9
  },
  {
   "isin": "RU000A10DES6",
   "name": "RSP СП-2-85-ЦБ-FX-RUB",
   "serial": "СП-2-85-ЦБ-FX-RUB",
   "secid": "RU000A10DES6",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-19-00761-R-002P",
   "issueStart": "2025-11-25",
   "maturity": "2026-12-17",
   "fx": true,
   "bid": null,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "SPY",
     "n": "SPDR S&P 500 ETF Trust",
     "w": 1.0,
     "f0": 689.17,
     "px": 722.92,
     "pxTime": "2026-12-31",
     "perfPct": 4.9
    }
   ],
   "dates": {
    "initialFixing": "2025-12-11",
    "expiry": "2026-11-13",
    "settlement": "2026-12-17"
   },
   "payoff": {
    "optType": "PUT",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 70.0,
    "protectionPct": 100.0
   },
   "perfPct": 4.9
  },
  {
   "isin": "RU000A10CV70",
   "name": "RSP СП-2-68",
   "serial": "СП-2-68",
   "secid": "RU000A10CV70",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-02-00761-R-002P",
   "issueStart": "2025-11-20",
   "maturity": "2026-12-17",
   "fx": true,
   "bid": null,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "CSI_300",
     "n": "CSI 300 Index",
     "w": 1.0,
     "f0": 4621.75,
     "px": 3979.8,
     "pxTime": "2026-11-16",
     "perfPct": -13.9
    }
   ],
   "dates": {
    "initialFixing": "2025-12-08",
    "expiry": "2026-11-13",
    "settlement": "2026-12-17"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 80.0,
    "protectionPct": 100.0
   },
   "perfPct": -13.9
  },
  {
   "isin": "RU000A10DEK3",
   "name": "RSP СП-2-83-ЦБ-FX-RUB",
   "serial": "СП-2-83-ЦБ-FX-RUB",
   "secid": "RU000A10DEK3",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-17-00761-R-002P",
   "issueStart": "2025-11-18",
   "maturity": "2026-12-14",
   "fx": true,
   "bid": null,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "URA",
     "n": "Global X Uranium ETF",
     "w": 1.0,
     "f0": 49.2,
     "px": 29.665,
     "pxTime": "2026-12-31",
     "perfPct": -39.7
    }
   ],
   "dates": {
    "initialFixing": "2025-12-04",
    "expiry": "2026-11-10",
    "settlement": "2026-12-14"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 30.0,
    "protectionPct": 100.0
   },
   "perfPct": -39.7
  },
  {
   "isin": "RU000A10CVB8",
   "name": "RSP СП-2-72-ЦБ-RUB",
   "serial": "СП-2-72-ЦБ-RUB",
   "secid": "RU000A10CVB8 ",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-06 00761-R-002P",
   "issueStart": "2025-11-13",
   "maturity": "2026-11-17",
   "fx": false,
   "bid": 0.5,
   "kind": "coupon",
   "wrapper": "NOTE",
   "basket": [
    {
     "t": "DOFZ26238",
     "n": "ОФЗ 26238",
     "w": 1.0,
     "f0": 58.826,
     "px": 49.902,
     "pxTime": "2026-12-30",
     "perfPct": -15.2
    }
   ],
   "dates": {
    "initialFixing": "2025-11-17",
    "expiry": "2026-11-17",
    "settlement": "2026-11-17"
   },
   "payoff": {
    "couponPa": 20.0,
    "couponPeriodPct": null,
    "couponBarrierPct": 110.0,
    "memory": true,
    "obsCount": 1,
    "acBarrierPct": null,
    "protection": null
   },
   "perfPct": -15.2
  },
  {
   "isin": "RU000A10CV62",
   "name": "RSP СП-2-67",
   "serial": "СП-2-67",
   "secid": "RU000A10CV62",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-01-00761-R-002P",
   "issueStart": "2025-11-05",
   "maturity": "2027-10-29",
   "fx": false,
   "bid": 0.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "RWMD",
     "n": "Румберг Широкий Рынок Д",
     "w": 1.0,
     "f0": 86.47
    }
   ],
   "dates": {
    "initialFixing": "2025-11-06",
    "expiry": "2027-10-22",
    "settlement": "2027-10-29"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": null
  },
  {
   "isin": "RU000A10CBJ3",
   "name": "RSP СП-1-53-ЦБ-RUB",
   "serial": "СП-1-53-ЦБ-RUB",
   "secid": "RU000A10CBJ3",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-53 00761-R-001P",
   "issueStart": "2025-10-09",
   "maturity": "2027-10-21",
   "fx": false,
   "bid": 0.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "DOFZ26238",
     "n": "ОФЗ 26238",
     "w": 1.0,
     "f0": 55.449,
     "px": 49.902,
     "pxTime": "2026-12-30",
     "perfPct": -10.0
    }
   ],
   "dates": {
    "initialFixing": "2025-10-13",
    "expiry": "2027-10-13",
    "settlement": "2027-10-21"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": -10.0
  },
  {
   "isin": "RU000A10CBH7",
   "name": "RSP СП-1-52-ЦБ-RUB",
   "serial": "СП-1-52-ЦБ-RUB",
   "secid": "RU000A10CBH7",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-52 00761-R-001P",
   "issueStart": "2025-10-07",
   "maturity": "2026-10-20",
   "fx": false,
   "bid": 0.5,
   "kind": "coupon",
   "wrapper": "NOTE",
   "basket": [
    {
     "t": "DOFZ26248",
     "n": "ОФЗ 26248",
     "w": 1.0,
     "f0": 85.77,
     "px": 76.607,
     "pxTime": "2026-12-30",
     "perfPct": -10.7
    }
   ],
   "dates": {
    "initialFixing": "2025-10-09",
    "expiry": "2026-10-12",
    "settlement": "2026-10-20"
   },
   "payoff": {
    "couponPa": 24.8,
    "couponPeriodPct": null,
    "couponBarrierPct": 100.0,
    "memory": true,
    "obsCount": 1,
    "acBarrierPct": null,
    "protection": {
     "type": "EKI",
     "strikePct": 100.0,
     "barrierPct": 100.0
    }
   },
   "perfPct": -10.7
  },
  {
   "isin": "RU000A10CBG9",
   "name": "RSP СП-1-51-ЦБ-RUB",
   "serial": "СП-1-51-ЦБ-RUB",
   "secid": "RU000A10CBG9",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-51-00761-R-001P",
   "issueStart": "2025-09-25",
   "maturity": "2027-10-06",
   "fx": false,
   "bid": 0.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "DOFZ26238",
     "n": "ОФЗ 26238",
     "w": 1.0,
     "f0": 56.31,
     "px": 49.902,
     "pxTime": "2026-12-30",
     "perfPct": -11.4
    }
   ],
   "dates": {
    "initialFixing": "2025-09-29",
    "expiry": "2027-09-29",
    "settlement": "2027-10-06"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": -11.4
  },
  {
   "isin": "RU000A10CBF1",
   "name": "RSP СП-1-50-ЦБ-RUB",
   "serial": "СП-1-50-ЦБ-RUB",
   "secid": "RU000A10CBF1",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-50 00761-R-001P",
   "issueStart": "2025-09-10",
   "maturity": "2027-09-21",
   "fx": false,
   "bid": 0.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "DOFZ26238",
     "n": "ОФЗ 26238",
     "w": 1.0,
     "f0": 60.2,
     "px": 49.902,
     "pxTime": "2026-12-30",
     "perfPct": -17.1
    }
   ],
   "dates": {
    "initialFixing": "2025-09-12",
    "expiry": "2027-09-14",
    "settlement": "2027-09-21"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": -17.1
  },
  {
   "isin": "RU000A10CBE4",
   "name": "RSP СП-1-49-ЦБ-RUB",
   "serial": "СП-1-49-ЦБ-RUB",
   "secid": "RU000A10CBE4",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-49 00761-R-001P",
   "issueStart": "2025-09-09",
   "maturity": "2027-09-16",
   "fx": false,
   "bid": 0.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "DOFZ26238",
     "n": "ОФЗ 26238",
     "w": 1.0,
     "f0": 60.9,
     "px": 49.902,
     "pxTime": "2026-12-30",
     "perfPct": -18.1
    }
   ],
   "dates": {
    "initialFixing": "2025-09-11",
    "expiry": "2027-09-09",
    "settlement": "2027-09-16"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": -18.1
  },
  {
   "isin": "RU000A10CBD6",
   "name": "RSP СП-1-48-ЦБ-RUB",
   "serial": "СП-1-48-ЦБ-RUB",
   "secid": "RU000A10CBD6",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-48 00761-R-001P",
   "issueStart": "2025-09-04",
   "maturity": "2027-09-15",
   "fx": false,
   "bid": 0.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "DOFZ26238",
     "n": "ОФЗ 26238",
     "w": 1.0,
     "f0": 61.19,
     "px": 49.902,
     "pxTime": "2026-12-30",
     "perfPct": -18.4
    }
   ],
   "dates": {
    "initialFixing": "2025-09-08",
    "expiry": "2027-09-08",
    "settlement": "2027-09-15"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": -18.4
  },
  {
   "isin": "RU000A10ASK9",
   "name": "RSP СП-1-23",
   "serial": "СП-1-23",
   "secid": "RU000A10ASK9",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-23-00761-R-001P",
   "issueStart": "2025-09-03",
   "maturity": "2027-09-09",
   "fx": false,
   "bid": 0.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "RWMD",
     "n": "Румберг Широкий Рынок Д",
     "w": 1.0,
     "f0": 99.96
    }
   ],
   "dates": {
    "initialFixing": "2025-09-04",
    "expiry": "2027-09-02",
    "settlement": "2027-09-09"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": null
  },
  {
   "isin": "RU000A10CBC8",
   "name": "RSP СП-1-47-ЦБ-RUB",
   "serial": "СП-1-47-ЦБ-RUB",
   "secid": "RU000A10CBC8",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-47 00761-R-001P",
   "issueStart": "2025-09-02",
   "maturity": "2027-09-09",
   "fx": false,
   "bid": 0.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "DOFZ26238",
     "n": "ОФЗ 26238",
     "w": 1.0,
     "f0": 61.3,
     "px": 49.902,
     "pxTime": "2026-12-30",
     "perfPct": -18.6
    }
   ],
   "dates": {
    "initialFixing": "2025-09-04",
    "expiry": "2027-09-02",
    "settlement": "2027-09-09"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": -18.6
  },
  {
   "isin": "RU000A10ASJ1",
   "name": "RSP СП-1-22",
   "serial": "СП-1-22",
   "secid": "RU000A10ASJ1",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-22-00761-R-001P",
   "issueStart": "2025-08-22",
   "maturity": "2027-09-01",
   "fx": false,
   "bid": 0.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "RWMD",
     "n": "Румберг Широкий Рынок Д",
     "w": 1.0,
     "f0": 100.92
    }
   ],
   "dates": {
    "initialFixing": "2025-08-25",
    "expiry": "2027-08-25",
    "settlement": "2027-09-01"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": null
  },
  {
   "isin": "RU000A10BUH9",
   "name": "RSP СП-1-41-ЦБ-RUB",
   "serial": "СП-1-41-ЦБ-RUB",
   "secid": "RU000A10BUH9",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-41-00761-R-001P",
   "issueStart": "2025-08-22",
   "maturity": "2027-09-02",
   "fx": false,
   "bid": 0.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "DOFZ26238",
     "n": "ОФЗ 26238",
     "w": 1.0,
     "f0": 60.89,
     "px": 49.902,
     "pxTime": "2026-12-30",
     "perfPct": -18.0
    }
   ],
   "dates": {
    "initialFixing": "2025-08-27",
    "expiry": "2027-08-26",
    "settlement": "2027-09-02"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": -18.0
  },
  {
   "isin": "RU000A10ASH5",
   "name": "RSP СП-1-21",
   "serial": "СП-1-21",
   "secid": "RU000A10ASH5",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-21-00761-R-001P",
   "issueStart": "2025-08-20",
   "maturity": "2027-08-24",
   "fx": false,
   "bid": 0.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "RWMD",
     "n": "Румберг Широкий Рынок Д",
     "w": 1.0,
     "f0": 101.4
    }
   ],
   "dates": {
    "initialFixing": "2025-08-22",
    "expiry": "2027-08-20",
    "settlement": "2027-08-24"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": null
  },
  {
   "isin": "RU000A10BA27",
   "name": "RSP СП-1-36-FX-RUB",
   "serial": "СП-1-36-FX-RUB",
   "secid": "RU000A10BA27",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-36 00761-R-001P",
   "issueStart": "2025-08-14",
   "maturity": "2028-08-22",
   "fx": true,
   "bid": 78.75,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "DOFZ26238",
     "n": "ОФЗ 26238",
     "w": 1.0,
     "f0": 62.65,
     "px": 49.902,
     "pxTime": "2026-12-30",
     "perfPct": -20.3
    }
   ],
   "dates": {
    "initialFixing": "2025-08-15",
    "expiry": "2028-08-15",
    "settlement": "2028-08-22"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 180.0,
    "protectionPct": 100.0
   },
   "perfPct": -20.3
  },
  {
   "isin": "RU000A10A9H9",
   "name": "RSP СП-1-11",
   "serial": "СП-1-11",
   "secid": "RU000A10A9H9",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-16-00761-R001P",
   "issueStart": "2025-08-08",
   "maturity": "2028-08-18",
   "fx": false,
   "bid": 0.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "DOFZ26238",
     "n": "ОФЗ 26238",
     "w": 1.0,
     "f0": 61.175,
     "px": 49.902,
     "pxTime": "2026-12-30",
     "perfPct": -18.4
    }
   ],
   "dates": {
    "initialFixing": "2025-08-12",
    "expiry": "2028-08-11",
    "settlement": "2028-08-18"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": -18.4
  },
  {
   "isin": "RU000A10BUG1",
   "name": "RSP СП-1-40-ЦБ-RUB",
   "serial": "СП-1-40-ЦБ-RUB",
   "secid": "RU000A10BUG1",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-40 00761-R-001P",
   "issueStart": "2025-08-06",
   "maturity": "2028-08-15",
   "fx": false,
   "bid": 83.0,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "DOFZ26246",
     "n": "ОФЗ 26246",
     "w": 1.0,
     "f0": 90.79,
     "px": 78.865,
     "pxTime": "2026-12-30",
     "perfPct": -13.1
    }
   ],
   "dates": {
    "initialFixing": "2025-08-08",
    "expiry": "2028-08-08",
    "settlement": "2028-08-15"
   },
   "payoff": {
    "optType": "CALL_SPREAD",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": 130.0,
    "participationPct": 300.0,
    "protectionPct": 100.0
   },
   "perfPct": -13.1
  },
  {
   "isin": "RU000A10BUF3",
   "name": "RSP СП-1-39-ЦБ-RUB",
   "serial": "СП-1-39-ЦБ-RUB",
   "secid": "RU000A10BUF3",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-39 00761-R-001P",
   "issueStart": "2025-07-22",
   "maturity": "2028-07-31",
   "fx": false,
   "bid": 80.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "DOFZ26238",
     "n": "ОФЗ 26238",
     "w": 1.0,
     "f0": 59.4,
     "px": 49.902,
     "pxTime": "2026-12-30",
     "perfPct": -16.0
    }
   ],
   "dates": {
    "initialFixing": "2025-07-24",
    "expiry": "2028-07-24",
    "settlement": "2028-07-31"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 190.0,
    "protectionPct": 100.0
   },
   "perfPct": -16.0
  },
  {
   "isin": "RU000A10BUD8",
   "name": "RSP СП-1-37-ЦБ-RUB",
   "serial": "СП-1-37-ЦБ-RUB",
   "secid": "RU000A10BUD8",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-37 00761-R-001P",
   "issueStart": "2025-07-16",
   "maturity": "2028-07-25",
   "fx": false,
   "bid": 80.75,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "DOFZ26238",
     "n": "ОФЗ 26238",
     "w": 1.0,
     "f0": 58.857,
     "px": 49.902,
     "pxTime": "2026-12-30",
     "perfPct": -15.2
    }
   ],
   "dates": {
    "initialFixing": "2025-07-18",
    "expiry": "2028-07-18",
    "settlement": "2028-07-25"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 190.0,
    "protectionPct": 100.0
   },
   "perfPct": -15.2
  },
  {
   "isin": "RU000A10BUE6",
   "name": "RSP СП-1-38-ЦБ-RUB",
   "serial": "СП-1-38-ЦБ-RUB",
   "secid": "RU000A10BUE6",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-38 00761-R-001P",
   "issueStart": "2025-07-16",
   "maturity": "2028-07-25",
   "fx": false,
   "bid": 82.25,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "DOFZ26238",
     "n": "ОФЗ 26238",
     "w": 1.0,
     "f0": 58.857,
     "px": 49.902,
     "pxTime": "2026-12-30",
     "perfPct": -15.2
    }
   ],
   "dates": {
    "initialFixing": "2025-07-18",
    "expiry": "2028-07-18",
    "settlement": "2028-07-25"
   },
   "payoff": {
    "optType": "CALL_SPREAD",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": 135.0,
    "participationPct": 300.0,
    "protectionPct": 100.0
   },
   "perfPct": -15.2
  },
  {
   "isin": "RU000A10B9V9",
   "name": "RSP СП-1-28-ЦБ- FX-RUB",
   "serial": "СП-1-28-ЦБ- FX-RUB",
   "secid": "RU000A10B9V9",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "СП-1-28-ЦБ- FX-RUB",
   "issueStart": "2025-06-04",
   "maturity": "2027-02-17",
   "fx": true,
   "bid": 97.25,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "IBIT",
     "n": "iShares Bitcoin Trust ETF",
     "w": 1.0,
     "f0": 58.67,
     "px": 28.125,
     "pxTime": "2026-12-31",
     "perfPct": -52.1
    }
   ],
   "dates": {
    "initialFixing": "2025-06-19",
    "expiry": "2027-01-15",
    "settlement": "2027-02-17"
   },
   "payoff": {
    "optType": "CALL_SPREAD",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": 160.0,
    "participationPct": 100.0,
    "protectionPct": 100.0
   },
   "perfPct": -52.1
  },
  {
   "isin": "RU000A10BA19",
   "name": "RSP СП-1-35-FX-RUB",
   "serial": "СП-1-35-FX-RUB",
   "secid": "RU000A10BA19",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-35- 00761-R-001P",
   "issueStart": "2025-06-03",
   "maturity": "2028-06-12",
   "fx": true,
   "bid": 84.0,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "DOFZ26238",
     "n": "ОФЗ 26238",
     "w": 1.0,
     "f0": 54.73,
     "px": 49.902,
     "pxTime": "2026-12-30",
     "perfPct": -8.8
    }
   ],
   "dates": {
    "initialFixing": "2025-06-03",
    "expiry": "2028-06-05",
    "settlement": "2028-06-12"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 190.0,
    "protectionPct": 100.0
   },
   "perfPct": -8.8
  },
  {
   "isin": "RU000A10BA01",
   "name": "RSP СП-1-34-FX-RUB",
   "serial": "СП-1-34-FX-RUB",
   "secid": "RU000A10BA01",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-34-00761-R-001P",
   "issueStart": "2025-05-06",
   "maturity": "2028-05-19",
   "fx": true,
   "bid": 90.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "DOFZ26238",
     "n": "ОФЗ 26238",
     "w": 1.0,
     "f0": 52.942,
     "px": 49.902,
     "pxTime": "2026-12-30",
     "perfPct": -5.7
    }
   ],
   "dates": {
    "initialFixing": "2025-05-12",
    "expiry": "2028-05-12",
    "settlement": "2028-05-19"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 190.0,
    "protectionPct": 100.0
   },
   "perfPct": -5.7
  },
  {
   "isin": "RU000A10B9Z0",
   "name": "RSP СП-1-33-FX-RUB",
   "serial": "СП-1-33-FX-RUB",
   "secid": "RU000A10B9Z0",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-33-00761-R-001P",
   "issueStart": "2025-04-25",
   "maturity": "2027-05-07",
   "fx": true,
   "bid": 91.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "DOFZ26238",
     "n": "ОФЗ 26238",
     "w": 1.0,
     "f0": 53.078,
     "px": 49.902,
     "pxTime": "2026-12-30",
     "perfPct": -6.0
    }
   ],
   "dates": {
    "initialFixing": "2025-04-30",
    "expiry": "2027-04-30",
    "settlement": "2027-05-07"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 150.0,
    "protectionPct": 95.0
   },
   "perfPct": -6.0
  },
  {
   "isin": "RU000A10B9U1",
   "name": "RSP СП-1-27-ЦБ-FX-RUB",
   "serial": "СП-1-27-ЦБ-FX-RUB",
   "secid": "RU000A10B9U1",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-27-00761-R-001P",
   "issueStart": "2025-04-25",
   "maturity": "2026-05-08",
   "fx": true,
   "bid": null,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "USDRUB",
     "n": "Currency Pair USD/RUB",
     "w": 1.0,
     "f0": 81.5616,
     "px": 84.17,
     "pxTime": "2026-12-31",
     "perfPct": 3.2
    }
   ],
   "dates": {
    "initialFixing": "2025-04-30",
    "expiry": "2026-04-30",
    "settlement": "2026-05-08"
   },
   "payoff": {
    "optType": "CALL_SPREAD",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": 150.0,
    "participationPct": 145.0,
    "protectionPct": 95.0
   },
   "perfPct": 3.2
  },
  {
   "isin": "RU000A10A9F3",
   "name": "RSP СП-1-9",
   "serial": "СП-1-9",
   "secid": "RU000A10A9F3",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 15015.015,
   "regNumber": "6-14-00761-R- 001P",
   "issueStart": "2025-03-27",
   "maturity": "2026-04-06",
   "fx": false,
   "bid": 0.5,
   "kind": "coupon",
   "wrapper": "WARRANT",
   "basket": [
    {
     "t": "HEAD",
     "n": "МКПАО \"Хэдхантер\"",
     "w": 1.0,
     "f0": 3183.0,
     "px": 2413.0,
     "pxTime": "2026-12-30",
     "perfPct": -24.2
    },
    {
     "t": "MOEX",
     "n": "МосБиржа",
     "w": 1.0,
     "f0": 201.8,
     "px": 162.83,
     "pxTime": "2026-12-30",
     "perfPct": -19.3
    },
    {
     "t": "TATN",
     "n": "Татнефть (ао)",
     "w": 1.0,
     "f0": 682.3,
     "px": 548.0,
     "pxTime": "2026-12-30",
     "perfPct": -19.7
    },
    {
     "t": "X5",
     "n": "Корпоративный центр ИКС 5",
     "w": 1.0,
     "f0": 3528.0,
     "px": 1923.0,
     "pxTime": "2026-12-30",
     "perfPct": -45.5
    }
   ],
   "dates": {
    "initialFixing": "2025-03-28",
    "expiry": "2026-04-06",
    "settlement": "2026-04-06"
   },
   "payoff": {
    "couponPa": 37.24,
    "couponPeriodPct": null,
    "couponBarrierPct": 100.0,
    "memory": false,
    "obsCount": 4,
    "acBarrierPct": 100.0,
    "protection": {
     "type": "EKI",
     "strikePct": 100.0,
     "barrierPct": null
    }
   },
   "perfPct": -45.5
  },
  {
   "isin": "RU000A10A9G1",
   "name": "RSP СП-1-10",
   "serial": "СП-1-10",
   "secid": "RU000A10A9G1",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-15-00761-R- 001P",
   "issueStart": "2025-03-26",
   "maturity": "2027-01-29",
   "fx": false,
   "bid": 138.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "SPY",
     "n": "SPDR S&P 500 ETF Trust",
     "w": 1.0,
     "f0": 536.7,
     "px": 722.92,
     "pxTime": "2026-12-31",
     "perfPct": 34.7
    }
   ],
   "dates": {
    "initialFixing": "2025-04-03",
    "expiry": "2027-01-15",
    "settlement": "2027-01-29"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 120.0,
    "protectionPct": 100.0
   },
   "perfPct": 34.7
  },
  {
   "isin": "RU000A10A9C0",
   "name": "RSP СП-1-16",
   "serial": "СП-1-16",
   "secid": "RU000A10A9C0",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-11-00761-R-001P",
   "issueStart": "2025-02-27",
   "maturity": "2027-03-11",
   "fx": false,
   "bid": 0.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "RWMD",
     "n": "Румберг Широкий Рынок Д",
     "w": 1.0,
     "f0": 115.27
    }
   ],
   "dates": {
    "initialFixing": "2025-03-03",
    "expiry": "2027-03-03",
    "settlement": "2027-03-11"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": null
  },
  {
   "isin": "RU000A10A9E6",
   "name": "RSP-СП-1-8",
   "serial": "СП-1-8",
   "secid": "RU000A10A9E6",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-13-00761-R- 001P",
   "issueStart": "2025-02-21",
   "maturity": "2028-03-07",
   "fx": false,
   "bid": 89.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "DOFZ26238",
     "n": "ОФЗ 26238",
     "w": 1.0,
     "f0": 53.34,
     "px": 49.902,
     "pxTime": "2026-12-30",
     "perfPct": -6.4
    }
   ],
   "dates": {
    "initialFixing": "2025-02-24",
    "expiry": "2028-02-24",
    "settlement": "2028-03-07"
   },
   "payoff": {
    "optType": "CALL_SPREAD",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": 140.0,
    "participationPct": 200.0,
    "protectionPct": 100.0
   },
   "perfPct": -6.4
  },
  {
   "isin": "RU000A10A9B2",
   "name": "RSP СП-1-15",
   "serial": "СП-1-15",
   "secid": "RU000A10A9B2",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-10-00761-R-001P",
   "issueStart": "2024-12-27",
   "maturity": "2026-12-25",
   "fx": false,
   "bid": null,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "RWMD",
     "n": "Румберг Широкий Рынок Д",
     "w": 1.0,
     "f0": 105.5
    }
   ],
   "dates": {
    "initialFixing": "2024-12-28",
    "expiry": "2026-12-18",
    "settlement": "2026-12-25"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": null
  },
  {
   "isin": "RU000A109EJ8",
   "name": "RSP СП-1-13",
   "serial": "СП-1-13",
   "secid": "RU000A109EJ8",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-08-00761-R-001P",
   "issueStart": "2024-11-29",
   "maturity": "2026-12-04",
   "fx": false,
   "bid": null,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "RWMD",
     "n": "Румберг Широкий Рынок Д",
     "w": 1.0,
     "f0": 97.83
    }
   ],
   "dates": {
    "initialFixing": "2024-12-02",
    "expiry": "2026-11-27",
    "settlement": "2026-12-04"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": null
  },
  {
   "isin": "RU000A108FA6",
   "name": "RSP СП-1-5",
   "serial": "СП-1-5",
   "secid": "RU000A108FA6",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-05-00761-R-001P",
   "issueStart": "2024-10-14",
   "maturity": "2027-10-26",
   "fx": false,
   "bid": 0.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "RUMOILGAS",
     "n": "Румберг Нефтегазовый Сектор",
     "w": 1.0,
     "f0": 99.95,
     "px": 80.52,
     "pxTime": "2026-11-20",
     "perfPct": -19.4
    }
   ],
   "dates": {
    "initialFixing": "2024-10-15",
    "expiry": "2027-10-19",
    "settlement": "2027-10-26"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": -19.4
  },
  {
   "isin": "RU000A109EH2",
   "name": "RSP СП-1-12",
   "serial": "СП-1-12",
   "secid": "RU000A109EH2",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-07-00761-R-001P",
   "issueStart": "2024-09-25",
   "maturity": "2026-09-30",
   "fx": false,
   "bid": null,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "RWMD",
     "n": "Румберг Широкий Рынок Д",
     "w": 1.0,
     "f0": 110.0
    }
   ],
   "dates": {
    "initialFixing": "2024-09-26",
    "expiry": "2026-09-23",
    "settlement": "2026-09-30"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": null
  },
  {
   "isin": "RU000A108F97",
   "name": "RSP СП-1-4",
   "serial": "СП-1-4",
   "secid": "RU000A108F97",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-04-00761-R-001P",
   "issueStart": "2024-08-05",
   "maturity": "2026-08-03",
   "fx": false,
   "bid": 0.5,
   "kind": "coupon",
   "wrapper": "NOTE",
   "basket": [
    {
     "t": "RTECHTRD",
     "n": "Румберг Технологический Сектор ПДН Д",
     "w": 1.0,
     "f0": 90.17,
     "px": 90.0,
     "pxTime": "2024-08-07",
     "perfPct": -0.2
    }
   ],
   "dates": {
    "initialFixing": "2024-08-06",
    "expiry": "2026-07-27",
    "settlement": "2026-08-03"
   },
   "payoff": {
    "couponPa": 25.58,
    "couponPeriodPct": null,
    "couponBarrierPct": 105.0,
    "memory": true,
    "obsCount": 8,
    "acBarrierPct": 105.0,
    "protection": {
     "type": "EKI",
     "strikePct": 100.0,
     "barrierPct": 100.0
    }
   },
   "perfPct": -0.2
  },
  {
   "isin": "RU000A108F89",
   "name": "RSP СП-1-3",
   "serial": "СП-1-3",
   "secid": "RU000A108F89",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-03-00761-R-001P",
   "issueStart": "2024-08-05",
   "maturity": "2026-08-03",
   "fx": false,
   "bid": null,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "RTECHTRD",
     "n": "Румберг Технологический Сектор ПДН Д",
     "w": 1.0,
     "f0": 90.17,
     "px": 90.0,
     "pxTime": "2024-08-07",
     "perfPct": -0.2
    }
   ],
   "dates": {
    "initialFixing": "2024-08-06",
    "expiry": "2026-07-27",
    "settlement": "2026-08-03"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": -0.2
  },
  {
   "isin": "RU000A108FB4",
   "name": "RSP-СП-1-6",
   "serial": "СП-1-6",
   "secid": "RU000A108FB4",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-06-00761-R-001P",
   "issueStart": "2024-07-08",
   "maturity": "2027-07-13",
   "fx": false,
   "bid": null,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "LANTHANUM.1",
     "n": "Лантаниум 1.0",
     "w": 1.0,
     "f0": 100.0,
     "px": 117.50737404,
     "pxTime": "2026-02-27",
     "perfPct": 17.5
    }
   ],
   "dates": {
    "initialFixing": "2024-07-09",
    "expiry": "2027-07-06",
    "settlement": "2027-07-13"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": 17.5
  },
  {
   "isin": "RU000A108F71",
   "name": "RSP СП-1-2",
   "serial": "СП-1-2",
   "secid": "RU000A108F71",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "СП-1-2",
   "issueStart": "2024-07-02",
   "maturity": "2027-07-06",
   "fx": false,
   "bid": 0.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "RUMBANKS",
     "n": "Румберг Банковский Сектор",
     "w": 1.0,
     "f0": 100.45
    }
   ],
   "dates": {
    "initialFixing": "2024-07-03",
    "expiry": "2027-06-29",
    "settlement": "2027-07-06"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": null
  },
  {
   "isin": "RU000A1087H2",
   "name": "RSP СП-1-1",
   "serial": "СП-1-1",
   "secid": "RU000A1087H2",
   "issuer": "SFO-RSP",
   "currency": "RUB",
   "notional": 1000.0,
   "regNumber": "6-01-00761-R-001P",
   "issueStart": "2024-04-24",
   "maturity": "2027-04-28",
   "fx": false,
   "bid": 0.5,
   "kind": "participation",
   "wrapper": null,
   "basket": [
    {
     "t": "RUMSTEEL",
     "n": "Румберг Отечественная Сталь",
     "w": 1.0,
     "f0": 99.74
    }
   ],
   "dates": {
    "initialFixing": "2024-04-25",
    "expiry": "2027-04-21",
    "settlement": "2027-04-28"
   },
   "payoff": {
    "optType": "CALL",
    "style": "EUROPEAN",
    "strikePct": 100.0,
    "strike2Pct": null,
    "participationPct": 100.0,
    "protectionPct": 0.0
   },
   "perfPct": null
  }
 ]
};
