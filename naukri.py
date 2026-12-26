#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Merge Naukrigulf accountant listings (links read in a real browser) into jobs.json.

Usage: python3 naukri.py cards.json [--jobs jobs.json] [--allow allow.json]

Card shape: [{"href": "https://www.naukrigulf.com/<slug>-jobs-in-<city>-<country>-in-<company>-...-jid-<jid>", "title": "Senior Accountant"}]

The URL carries title/city/country/company/experience, and the jid starts with YYMMDD
(the posting date), so the card text is not needed.
"""
import json
import os
import re
import sys
from datetime import date, datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refresh import skills_in, title_key, same_employer, level_of, norm_ar  # noqa: E402
from bayt import city_ar  # noqa: E402

COUNTRY = {
    "uae": ("AE", "الإمارات"),
    "saudi-arabia": ("SA", "السعودية"),
    "egypt": ("EG", "مصر"),
    "qatar": ("QA", "قطر"),
    "kuwait": ("KW", "الكويت"),
    "oman": ("OM", "عُمان"),
    "bahrain": ("BH", "البحرين"),
    "jordan": ("JO", "الأردن"),
    "lebanon": ("LB", "لبنان"),
    "iraq": ("IQ", "العراق"),
    "morocco": ("MA", "المغرب"),
    "algeria": ("DZ", "الجزائر"),
    "tunisia": ("TN", "تونس"),
}
TITLE_OK = re.compile(r"(accountant|accounting|bookkeep|auditor|audit|finance|financial|treasur|payable|receivable|tax|zakat|cost control|inventory|محاسب|مراجع|مالي)", re.I)
EXP = re.compile(r"-(\d+)-to-(\d+)-years")


def parse_card(card, today):
    url = card.get("href") or ""
    if url.startswith("/"):
        url = "https://www.naukrigulf.com" + url
    url = url.split("?")[0]
    m = re.search(r"-jid-(\d+)", url)
    if not m:
        return None
    jid = m.group(1)
    slug = url.rsplit("/", 1)[-1]
    if "-jobs-in-" not in slug:
        return None
    title_slug, rest = slug.split("-jobs-in-", 1)
    title = " ".join(w for w in title_slug.split("-") if w).strip()
    title = " ".join(w[:1].upper() + w[1:] for w in title.split()) if title else ""
    if not title or not TITLE_OK.search(title):
        return None
    # rest: <location>-in-<company>-<exp>-n-cd-<cid>-jid-<jid>
    mc = re.match(r"(.+)-in-(.+)-n-cd-", rest)
    if not mc:
        return None
    location, company_slug = mc.group(1), mc.group(2)
    company_slug = re.sub(r"-\d+-to-\d+-years$", "", company_slug)
    company = " ".join(w for w in company_slug.split("-") if w).strip()
    company = " ".join(w[:1].upper() + w[1:] for w in company.split()) if company else ""
    country, country_ar = "AE", "الإمارات"
    city = ""
    loc_parts = location.split("-")
    for code, (cc, ar) in COUNTRY.items():
        if location.endswith("-" + code) or location == code:
            country, country_ar = cc, ar
            city = " ".join(loc_parts[: -len(code.split("-"))]).strip()
            break
    exp = ""
    me = EXP.search(slug)
    if me:
        exp = f"{me.group(1)} to {me.group(2)} years"
    return {
        "id": "nk" + jid,
        "title": title,
        "title_en": title,
        "company": company,
        "country": country,
        "country_ar": country_ar,
        "city": city_ar(city) if city else "كل المدن",
        "city_en": city.title() if city else "All cities",
        "city_level": "city" if city else "country",
        "workplace": "في الموقع",
        "type": "دوام كامل",
        "level": level_of(exp, title),
        "experience_raw": exp,
        "source": "Naukrigulf",
        "date": today.isoformat(),
        "date_raw": "",
        "url": url,
        "summary": "",
        "verified_at": today.isoformat(),
    }


def write_jobs(path, payload):
    with open(path, "w", encoding="utf-8") as f:
        f.write('{"generated_at":%s,"count":%d,"jobs":[\n%s\n]}\n' % (
            json.dumps(payload["generated_at"]), payload["count"],
            ",\n".join(json.dumps(j, ensure_ascii=False, separators=(",", ":")) for j in payload["jobs"])))


def main():
    today = date.today()
    raw = sys.argv[1:]
    valflags = {"--jobs", "--allow"}
    args, i = [], 0
    while i < len(raw):
        if raw[i] in valflags:
            i += 2
            continue
        if raw[i].startswith("--"):
            i += 1
            continue
        args.append(raw[i])
        i += 1
    out = "jobs.json"
    if "--jobs" in sys.argv:
        out = sys.argv[sys.argv.index("--jobs") + 1]
    allow = None
    if "--allow" in sys.argv:
        a = json.load(open(sys.argv[sys.argv.index("--allow") + 1], encoding="utf-8"))
        allow = set(a if isinstance(a, list) else (a.get("ids") or []))
    cards = []
    for p in args:
        cards += json.load(open(p, encoding="utf-8"))
    parsed = [x for x in (parse_card(c, today) for c in cards) if x]
    print(f"parsed {len(parsed)} of {len(cards)} cards", file=sys.stderr)
    prev = json.load(open(out, encoding="utf-8")) if os.path.exists(out) else {"jobs": []}
    jobs = prev.get("jobs", [])
    by_id = {j["id"]: j for j in jobs}
    added = dup = 0
    for j in parsed:
        if j["id"] in by_id:
            continue
        if allow is not None and j["id"] not in allow:
            continue
        clash = None
        for k in jobs:
            if not same_employer(k.get("company"), j["company"]):
                continue
            if title_key(k.get("title")) != title_key(j["title"]):
                continue
            if norm_ar(k.get("city")) != norm_ar(j["city"]) and j.get("city_level") == "city" and k.get("city_level") == "city":
                continue
            clash = k
            break
        if clash:
            dup += 1
            continue
        jobs.append(j)
        by_id[j["id"]] = j
        added += 1
    jobs.sort(key=lambda x: (x.get("date", ""), x["id"]), reverse=True)
    payload = {
        "generated_at": datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds"),
        "count": len(jobs),
        "jobs": jobs,
    }
    write_jobs(out, payload)
    sk = {}
    try:
        old = json.load(open(os.path.join(os.path.dirname(os.path.abspath(out)) or ".", "skills.json"), encoding="utf-8"))
        sk.update({k: v for k, v in (old.get("skills") or {}).items() if k in {x["id"] for x in jobs}})
    except Exception:
        pass
    for j in jobs:
        if j["id"] in sk:
            continue
        text = " ".join(str(j.get(k) or "") for k in ("title", "title_en", "summary", "type", "level", "city", "country_ar", "company", "experience_raw"))
        s = skills_in(text)
        if s:
            sk[j["id"]] = s
    with open(os.path.join(os.path.dirname(os.path.abspath(out)) or ".", "skills.json"), "w", encoding="utf-8") as f:
        json.dump({"generated_at": payload["generated_at"], "count": len(jobs), "skills": sk}, f, ensure_ascii=False, separators=(",", ":"))
    print(f"added {added}; dup {dup}; total {len(jobs)}; skills {len(sk)}", file=sys.stderr)


if __name__ == "__main__":
    main()
