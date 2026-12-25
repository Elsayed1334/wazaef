#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Merge Bayt.com accountant listings (read in a real browser) into jobs.json.

Usage: python3 bayt.py cards_sa.json cards_eg.json [--jobs jobs.json]
"""
import json
import os
import re
import sys
from datetime import date, datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refresh import skills_in, title_key, same_employer, level_of, norm_ar  # noqa: E402

COUNTRY = {
    "saudi-arabia": ("SA", "السعودية"),
    "uae": ("AE", "الإمارات"),
    "kuwait": ("KW", "الكويت"),
    "qatar": ("QA", "قطر"),
    "bahrain": ("BH", "البحرين"),
    "oman": ("OM", "عُمان"),
    "egypt": ("EG", "مصر"),
    "jordan": ("JO", "الأردن"),
    "palestine": ("PS", "فلسطين"),
    "lebanon": ("LB", "لبنان"),
    "syria": ("SY", "سوريا"),
    "iraq": ("IQ", "العراق"),
    "yemen": ("YE", "اليمن"),
    "sudan": ("SD", "السودان"),
    "libya": ("LY", "ليبيا"),
    "tunisia": ("TN", "تونس"),
    "algeria": ("DZ", "الجزائر"),
    "morocco": ("MA", "المغرب"),
    "mauritania": ("MR", "موريتانيا"),
}
REL = re.compile(r"(\d+)\+?\s*(day|hour|week|month)s?\s+ago", re.I)


def rel_date(text, today):
    if "just now" in text.lower() or "today" in text.lower():
        return today
    m = REL.search(text)
    if not m:
        return None
    n, unit = int(m.group(1)), m.group(2).lower()
    days = {"hour": 0, "day": n, "week": n * 7, "month": n * 30}[unit]
    return today - timedelta(days=days)


TITLE_OK = re.compile(r"(accountant|accounting|bookkeep|محاسب)", re.I)

CITY_AR = {
    "riyadh": "الرياض", "jeddah": "جدة", "makkah": "مكة", "mecca": "مكة", "madinah": "المدينة المنورة",
    "medina": "المدينة المنورة", "dammam": "الدمام", "khobar": "الخبر", "dhahran": "الظهران",
    "eastern province": "الشرقية", "qassim": "القصيم", "alqasim": "القصيم", "hail": "حائل",
    "abha": "أبها", "taif": "الطائف", "jubail": "الجبيل", "yanbu": "ينبع", "tabuk": "تبوك",
    "cairo": "القاهرة", "alexandria": "الإسكندرية", "giza": "الجيزة", "new cairo": "القاهرة الجديدة",
    "6th of october": "6 أكتوبر", "port said": "بورسعيد", "suez": "السويس", "ismailia": "الإسماعيلية",
    "mansoura": "المنصورة", "tanta": "طنطا", "zagazig": "الزقازيق", "aswan": "أسوان", "luxor": "الأقصر",
    "sharqia": "الشرقية", "dubai": "دبي", "abu dhabi": "أبوظبي", "doha": "الدوحة", "kuwait city": "الكويت",
    "sharjah": "الشارقة", "ajman": "عجمان", "al ain": "العين", "ras al khaimah": "رأس الخيمة",
    "fujairah": "الفجيرة", "umm al quwain": "أم القيوين", "hawalli": "حولي", "salmiya": "السالمية",
    "farwaniya": "الفروانية", "al ahmadi": "الأحمدي", "al rayyan": "الريان", "al wakrah": "الوكرة",
    "al khor": "الخور", "manama": "المنامة", "muharraq": "المحرق", "riffa": "الرفاع", "isa town": "مدينة عيسى",
    "muscat": "مسقط", "salalah": "صلالة", "sohar": "صحار", "nizwa": "نزوى", "seeb": "السيب", "barka": "بركاء",
    "sur": "صور", "ibri": "عبري",
}


def city_ar(city):
    return CITY_AR.get(city.strip().lower(), city)


def parse_card(card, today):
    url = "https://www.bayt.com" + card["href"].split("?")[0]
    m = re.search(r"-(\d+)/?$", url)
    if not m:
        return None
    lines = [l.strip() for l in card["text"].split("\n") if l.strip()]
    if len(lines) < 2:
        return None
    title, company = lines[0], lines[1]
    summary = ""
    for l in lines:
        if l.lower().startswith("summary:"):
            summary = l.split(":", 1)[1].strip()
            break
    city = ""
    for l in lines:
        mm = re.match(r"^(.+?),\s*(Saudi Arabia|Egypt|United Arab Emirates|Qatar|Kuwait|Bahrain|Oman)$", l)
        if mm:
            city = mm.group(1).strip()
            break
    country, country_ar = "SA", "السعودية"
    mm = re.search(r"/en/([a-z-]+)/jobs/", url)
    if mm and mm.group(1) in COUNTRY:
        country, country_ar = COUNTRY[mm.group(1)]
    if not TITLE_OK.search(title):
        return None
    country_level = not city
    exp = ""
    for l in lines:
        if re.search(r"(Years of Experience|Fresh graduate|Entry level|Mid career|Management)", l, re.I):
            exp = l
            break
    d = rel_date(card["text"], today)
    sal = ""
    for l in lines:
        if re.match(r"^[\$€£]|^SAR|^EGP", l):
            sal = l
            break
    job = {
        "id": m.group(1),
        "title": title,
        "title_en": title if re.search(r"[A-Za-z]", title) else "",
        "company": company,
        "country": country,
        "country_ar": country_ar,
        "city": "كل المدن" if country_level else city_ar(city),
        "city_en": "All cities" if country_level else city,
        "city_level": "country" if country_level else "city",
        "workplace": "في الموقع",
        "type": "دوام كامل",
        "level": level_of(exp, title),
        "experience_raw": exp,
        "source": "بيت.كوم",
        "date": (d or today).isoformat(),
        "date_raw": (REL.search(card["text"]).group(0) if REL.search(card["text"]) else ""),
        "url": url,
        "summary": summary[:400],
        "verified_at": today.isoformat(),
    }
    if sal:
        job["salary_text"] = sal
    return job


def main():
    today = date.today()
    raw = sys.argv[1:]
    valflags = {"--jobs", "--allow", "--emit-candidates"}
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
    cards = []
    for p in args:
        cards += json.load(open(p, encoding="utf-8"))
    parsed = [x for x in (parse_card(c, today) for c in cards) if x]
    print(f"parsed {len(parsed)} cards", file=sys.stderr)
    prev = json.load(open(out, encoding="utf-8")) if os.path.exists(out) else {"jobs": []}
    jobs = prev.get("jobs", [])
    by_id = {j["id"]: j for j in jobs}
    allow = None
    citymap = {}
    if "--allow" in sys.argv:
        a = json.load(open(sys.argv[sys.argv.index("--allow") + 1], encoding="utf-8"))
        if isinstance(a, dict):
            allow = set(a.get("ids") or [])
            citymap = a.get("cities") or {}
        else:
            allow = set(a)
    refreshed = 0
    for jid in {j["id"] for j in parsed}:
        k = by_id.get(jid)
        if k and (k.get("verified_at") or "") < today.isoformat():
            k["verified_at"] = today.isoformat()
            refreshed += 1
    cands = []
    for j in parsed:
        if j["id"] in by_id:
            continue
        if any(norm_ar(k.get("city")) == norm_ar(j["city"]) and same_employer(k.get("company"), j["company"]) and title_key(k.get("title")) == title_key(j["title"]) for k in jobs):
            continue
        cands.append({"id": j["id"], "url": j["url"], "title": j["title"], "company": j["company"], "city": j["city_en"]})
    if "--emit-candidates" in sys.argv:
        json.dump(cands, open(sys.argv[sys.argv.index("--emit-candidates") + 1], "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"candidates {len(cands)}; refreshed {refreshed}", file=sys.stderr)
    added = 0
    rehomed = 0
    for j in parsed:
        if j["id"] in by_id:
            continue
        rh = None
        for k in jobs:
            if "tanqeeb" not in (k.get("url") or ""):
                continue
            if not same_employer(k.get("company"), j["company"]) or title_key(k.get("title")) != title_key(j["title"]):
                continue
            if j.get("city_level") == "city" and norm_ar(k.get("city")) != norm_ar(j["city"]):
                continue
            rh = k
            break
        if rh:
            rh["url"] = j["url"]
            rh["source"] = "بيت.كوم"
            rh["verified_at"] = today.isoformat()
            rh["rehomed_from"] = "تنقيب"
            rehomed += 1
            print("rehomed", rh["id"], rh.get("title", "")[:40], file=sys.stderr)
            continue
        if allow is not None and j["id"] not in allow:
            continue
        ov = citymap.get(j["id"])
        if ov:
            j["city_en"] = ov
            j["city"] = city_ar(ov)
            j["city_level"] = "city"
        dup = None
        for k in jobs:
            if norm_ar(k.get("city")) == norm_ar(j["city"]) and same_employer(k.get("company"), j["company"]) and title_key(k.get("title")) == title_key(j["title"]):
                dup = k
                break
        if dup:
            print("dup skipped", j["id"], j["title"], "==", dup["id"], file=sys.stderr)
            continue
        jobs.append(j)
        by_id[j["id"]] = j
        added += 1
    if len(jobs) > 200:
        keep = []
        for j in jobs:
            try:
                age = (today - date.fromisoformat(j.get("verified_at") or j.get("date") or today.isoformat())).days
            except ValueError:
                age = 0
            if age > 7:
                print("stale dropped", j["id"], j.get("verified_at"), j.get("title", "")[:40], file=sys.stderr)
                continue
            keep.append(j)
        jobs = keep
    jobs.sort(key=lambda x: (x.get("date", ""), x["id"]), reverse=True)
    payload = {
        "generated_at": datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds"),
        "count": len(jobs),
        "jobs": jobs,
    }
    with open(out, "w", encoding="utf-8") as f:
        f.write('{"generated_at":%s,"count":%d,"jobs":[\n%s\n]}\n' % (
            json.dumps(payload["generated_at"]), payload["count"],
            ",\n".join(json.dumps(j, ensure_ascii=False, separators=(",", ":")) for j in payload["jobs"])))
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
    print(f"added {added}; rehomed {rehomed}; total {len(jobs)}; skills {len(sk)}", file=sys.stderr)


if __name__ == "__main__":
    main()
