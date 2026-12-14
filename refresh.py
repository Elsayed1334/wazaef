#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Collect accounting jobs (Saudi Arabia + Egypt) from Tanqeeb public search pages.

Rules:
- only jobs whose listing still shows as open (data-job-closed == "0")
- only jobs we can re-open on their public page (HTTP 200 + page carries the title)
- title must be an accounting role
- short summary only (first sentences of the description), never the whole ad
Writes ../jobs.json (or the path given as argv[1]).
"""
import difflib
import html
import json
import os
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36")

SITES = {
    "SA": ("https://saudi.tanqeeb.com", "السعودية"),
    "EG": ("https://egypt.tanqeeb.com", "مصر"),
}
QUERIES = ["محاسب", "محاسب عام", "محاسب أول", "accountant"]
PAGES = 3
TITLE_OK = re.compile(r"(محاسب|accountant|bookkeep)", re.I)
MAX_AGE_DAYS = 45
DELAY = 0.4

# skills vocabulary (same list as app.js / match.html)
SKILL_VOCAB = [
    ("excel", ["excel", "اكسل", "إكسل"]),
    ("quickbooks", ["quickbooks"]),
    ("sap", ["sap"]),
    ("odoo", ["odoo"]),
    ("erp", ["erp"]),
    ("ifrs", ["ifrs", "المعايير الدولية"]),
    ("zakat", ["zakat", "زكاة", "الزكوي", "الزكوية"]),
    ("vat", ["vat", "القيمة المضافة"]),
    ("tax", ["ضريبة", "ضرائب", "الضريبية", "tax"]),
    ("reconciliation", ["تسويات", "تسوية", "reconciliation"]),
    ("financial statements", ["القوائم المالية", "قوائم مالية", "financial statements"]),
    ("closing", ["الإقفالات", "إقفال", "closing"]),
    ("payable", ["الدائنة", "الموردين", "payable"]),
    ("receivable", ["المدينة", "العملاء", "receivable"]),
    ("payroll", ["الرواتب", "payroll"]),
    ("cost accounting", ["محاسبة التكاليف", "cost accounting"]),
    ("audit", ["مراجعة", "تدقيق", "audit"]),
    ("inventory", ["المخزون", "المخازن", "inventory"]),
    ("fixed assets", ["الأصول الثابتة", "fixed assets"]),
    ("cash flow", ["التدفقات النقدية", "cash flow"]),
    ("budget", ["الموازنات", "الموازنة", "budget"]),
    ("oracle", ["oracle"]),
    ("power bi", ["power bi"]),
    ("qoyod", ["قيود", "qoyod"]),
    ("icdl", ["icdl"]),
    ("gaap", ["gaap"]),
    ("pos", ["نقاط البيع", "pos"]),
    ("e-archiving", ["الأرشفة الإلكترونية", "الارشفة الالكترونية", "archiving"]),
    ("data analysis", ["تحليل البيانات", "data analysis"]),
    ("cash management", ["إدارة النقدية", "النقدية", "cash management"]),
    ("tax returns", ["الإقرارات الضريبية", "الاقرارات الضريبية", "tax returns"]),
    ("balance sheet", ["الميزانية العمومية", "balance sheet"]),
    ("socpa", ["socpa", "الهيئة السعودية للمراجعين", "acca", "cma"]),
    ("english", ["الإنجليزية", "الانجليزية", "الانليزية", "english"]),
    ("closing2", ["الاقفالات", "الاقفال"]),
    ("tax returns2", ["الاقرارات", "الاقرارات الضريبية"]),
]
SKILL_INDEX = {}


def norm_ar(s):
    s = s or ""
    s = re.sub(r"[\u064B-\u0652\u0670\u0640]", "", s)
    for a, b in (("أ", "ا"), ("إ", "ا"), ("آ", "ا"), ("ٱ", "ا"), ("ى", "ي"), ("ة", "ه"), ("ؤ", "و"), ("ئ", "ي")):
        s = s.replace(a, b)
    s = s.translate(str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")).lower()
    s = re.sub(r"[^\w\u0600-\u06FF]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


for _name, _al in SKILL_VOCAB:
    for _v in _al:
        SKILL_INDEX[norm_ar(_v)] = _name


def page_text(h):
    h = re.sub(r"(?is)<(script|style)[^>]*>.*?</\1>", " ", h)
    h = re.sub(r"<[^>]+>", " ", h)
    return html.unescape(h)


# ---- duplicate guard -------------------------------------------------------
# The same opening is often reposted on Tanqeeb under slightly different titles or
# company spellings (Mrsool / MRSOOL | مرسول / Mrsool Technology). Keep one card
# per opening: same city, same employer, near-same title (or near-same ad text).
CO_GENERIC = {
    "شركه", "مؤسسه", "فرع", "مجموعه", "للتجاره", "التجاره", "القابضه", "الرائده",
    "العامه", "المحدوده", "للمقاولات", "للتقنيه", "للصناعه", "company", "group",
    "holding", "technology", "tech", "ltd", "llc", "for", "and", "the", "co",
    "inc", "jsc", "est", "general",
}
UNKNOWN_EMPLOYER = "جهه العمل غير مفصح عنها"


def company_core(name):
    toks = [t for t in norm_ar(name).split() if len(t) >= 3 and t not in CO_GENERIC]
    return frozenset(toks)


def same_employer(a, b):
    ca, cb = company_core(a), company_core(b)
    if not ca or not cb:
        return False
    if norm_ar(a) == UNKNOWN_EMPLOYER or norm_ar(b) == UNKNOWN_EMPLOYER:
        return False
    if ca == cb or ca <= cb or cb <= ca:
        return True
    return len(ca & cb) / len(ca | cb) >= 0.6


def title_key(title):
    out = set()
    for tok in norm_ar(title).split():
        if tok in ("و", "في", "من", "علي", "او", "and", "the"):
            continue
        if tok.startswith("لل") and len(tok) > 4:
            tok = tok[2:]
        elif tok.startswith("ال") and len(tok) > 3:
            tok = tok[2:]
        out.add(tok)
    return frozenset(out)


def drop_reposts(kept, descs):
    """Keep one card per opening: same employer + city + same title words, or near-identical ad text."""
    kept = sorted(kept, key=lambda x: (x["date"], x["id"]), reverse=True)
    out = []
    for j in kept:
        dup_of = None
        for k in out:
            if norm_ar(j["city"]) != norm_ar(k["city"]) or not same_employer(j["company"], k["company"]):
                continue
            if title_key(j["title"]) == title_key(k["title"]):
                dup_of = k
            else:
                d = difflib.SequenceMatcher(
                    None, descs.get(j["id"], "")[:1200], descs.get(k["id"], "")[:1200]
                ).ratio()
                if descs.get(j["id"]) and descs.get(k["id"]) and d >= 0.85:
                    dup_of = k
            if dup_of:
                break
        if dup_of:
            print("repost dropped", j["id"], j["title"], "==", dup_of["id"], dup_of["title"], file=sys.stderr)
        else:
            out.append(j)
    return out


def job_description(h):
    """The ad text itself, from the page's schema.org JobPosting block (avoids nav/related-ads noise)."""
    m = re.search(r'<script type="application/ld\+json">(.*?)</script>', h, re.S)
    if not m:
        return ""
    try:
        d = json.loads(m.group(1))
    except Exception:  # noqa: BLE001
        return ""
    if isinstance(d, list):
        d = d[0] if d else {}
    return page_text(d.get("description") or "") if isinstance(d, dict) else ""


def skills_in(text):
    n = " " + norm_ar(text) + " "
    out = {}
    for k, name in SKILL_INDEX.items():
        if k and k in n:
            out[name] = 1
    return list(out.keys())


AR_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")
MONTHS = {
    "يناير": 1, "فبراير": 2, "مارس": 3, "أبريل": 4, "ابريل": 4, "مايو": 5,
    "يونيو": 6, "يوليو": 7, "أغسطس": 8, "اغسطس": 8, "سبتمبر": 9,
    "أكتوبر": 10, "اكتوبر": 10, "نوفمبر": 11, "ديسمبر": 12,
}
CITY_FIX = {
    "الإسكندريه": "الإسكندرية", "الاسكندرية": "الإسكندرية", "الاسكندريه": "الإسكندرية",
    "المنطقة الشرقية": "الشرقية", "المنطقه الشرقيه": "الشرقية",
    "المدينه المنوره": "المدينة المنورة", "جده": "جدة", "مكه": "مكة", "مكه المكرمه": "مكة",
    "الرياض ": "الرياض", "القاهره": "القاهرة", "الجيزه": "الجيزة",
}
WEEKDAYS = {"الاثنين": 0, "الإثنين": 0, "الثلاثاء": 1, "الأربعاء": 2, "الاربعاء": 2,
            "الخميس": 3, "الجمعة": 4, "السبت": 5, "الأحد": 6, "الاحد": 6}


def fetch(url, tries=3):
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={
                "User-Agent": UA,
                "Accept-Language": "ar,en;q=0.8",
                "Accept": "text/html,application/xhtml+xml",
            })
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode("utf-8", "replace")
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(1.5 * (i + 1))
    print("fetch failed", url, last, file=sys.stderr)
    return None


def attr(tag, name):
    m = re.search(r'data-' + name + r'="([^"]*)"', tag)
    return html.unescape(m.group(1)).strip() if m else ""


def parse_date(raw, today):
    """Tanqeeb gives either a full date (٢٥ نوفمبر ٢٠٢٦) or a weekday for the last week."""
    if not raw:
        return None, ""
    s = raw.translate(AR_DIGITS).strip()
    m = re.search(r"(\d{1,2})\s+([^\s\d]+)\s+(\d{4})", s)
    if m and m.group(2) in MONTHS:
        try:
            return date(int(m.group(3)), MONTHS[m.group(2)], int(m.group(1))), raw
        except ValueError:
            return None, raw
    if "اليوم" in s or s in ("today",):
        return today, raw
    if "أمس" in s or "امس" in s:
        return today - timedelta(days=1), raw
    for name, wd in WEEKDAYS.items():
        if name in s:
            back = (today.weekday() - wd) % 7
            return today - timedelta(days=back), raw
    return None, raw


def clean_text(h):
    h = html.unescape(h)
    h = re.sub(r"<br\s*/?>", " ", h, flags=re.I)
    h = re.sub(r"<[^>]+>", " ", h)
    h = html.unescape(h)
    h = unicodedata.normalize("NFKC", h)
    h = h.replace("\u200f", " ").replace("\u200e", " ")
    return re.sub(r"\s+", " ", h).strip()


def summarize(desc_html, title):
    txt = clean_text(desc_html)
    if not txt:
        return ""
    # drop a leading repeat of the job title
    t = clean_text(title)
    if t and txt.startswith(t):
        txt = txt[len(t):].lstrip(" |–-:،.")
    txt = re.sub(r"^(الوصف الوظيفي|نبذة عن الدور|تفاصيل الوظيفة|مهام الوظيفة|Job Description|About the role|Job Summary)\s*[:：\-–]?\s*", "", txt, flags=re.I)
    parts = re.split(r"(?<=[.!؟])\s+|\s+[|•·]\s+", txt)
    out = ""
    for p in parts:
        p = p.strip(" .،|")
        if len(p) < 12:
            continue
        if out and len(out) + len(p) > 170:
            break
        out = (out + " " + p).strip() if out else p
        if len(out) > 90:
            break
    out = out.strip()
    if len(out) > 190:
        out = out[:187].rsplit(" ", 1)[0] + "…"
    return out


def parse_salary(raw):
    """Tanqeeb gives salaries like 'ر.س ٤٠٠٠ - ٦٠٠٠' or 'ج.م ٨٠٠٠'."""
    if not raw:
        return None
    t = raw.translate(AR_DIGITS)
    nums = [int(n.replace(",", "")) for n in re.findall(r"\d[\d,]{2,7}", t)]
    if not nums:
        return None
    cur = "SAR" if ("ر.س" in raw or "ريال" in raw or "SAR" in raw.upper()) else ("EGP" if ("ج.م" in raw or "جنيه" in raw or "EGP" in raw.upper()) else "")
    lo, hi = min(nums), max(nums)
    if lo < 500 or hi > 200000:
        return None
    return {"raw": raw, "min": lo, "max": hi, "currency": cur}


def clean_title(t):
    t = re.sub(r"\s+", " ", (t or "")).strip()
    t = t.strip("()[]{} -–—|،,")
    return t.strip()


def norm_company(c):
    c = re.sub(r"[^\w\u0600-\u06FF ]+", " ", (c or "").lower())
    for w in ("شركة", "مجموعة", "مؤسسة", "company", "group", "holding", "co", "ltd", "llc", "inc"):
        c = re.sub(r"\b" + w + r"\b", " ", c)
    return re.sub(r"\s+", " ", c).strip()


def level_of(exp, title):
    e = (exp or "").translate(AR_DIGITS).lower()
    t = (title or "")
    if re.search(r"مبتدئ|junior|trainee|متدرب|assistant|مساعد", t, re.I):
        return "مبتدئ"
    if re.search(r"أول|كبير|رئيس|senior|chief|head|lead|manager|مدير", t, re.I):
        return "خبير"
    if re.search(r"entry|intern|مبتدئ|حتى [12] سنة", e):
        return "مبتدئ"
    if re.search(r"senior|كبير|خبير|lead|chief", e):
        return "خبير"
    nums = [int(n) for n in re.findall(r"\d+", e)]
    if nums:
        hi = max(nums)
        if hi <= 2:
            return "مبتدئ"
        if hi <= 5:
            return "متوسط"
        return "خبير"
    if re.search(r"mid", e):
        return "متوسط"
    return "غير محدد"


def collect():
    today = datetime.now(timezone.utc).date()
    jobs = {}
    for cc, (base, country_ar) in SITES.items():
        for q in QUERIES:
            for page in range(1, PAGES + 1):
                if page == 1:
                    url = f"{base}/ar/jobs/search?keywords={urllib.parse.quote(q)}"
                else:
                    url = f"{base}/ar/jobs/search/page/{page}?keywords={urllib.parse.quote(q)}"
                h = fetch(url)
                time.sleep(DELAY)
                if not h:
                    continue
                arts = re.findall(r'<article[^>]*data-drawer-trigger="job-card".*?</article>', h, re.S)
                if not arts:
                    continue
                for a in arts:
                    tag = a[:a.find(">") + 1]
                    jid = attr(tag, "job-id")
                    title = attr(tag, "job-name") or attr(tag, "job-name-alt")
                    if not jid or not title or not TITLE_OK.search(title + " " + attr(tag, "job-name-alt")):
                        continue
                    if attr(tag, "job-closed") not in ("0", ""):
                        continue
                    d, raw = parse_date(attr(tag, "job-date"), today)
                    if not d or (today - d).days > MAX_AGE_DAYS:
                        continue
                    m = re.search(r'<div class="job-card-description-source[^"]*"[^>]*>(.*?)</div>', a, re.S)
                    summary = summarize(m.group(1), title) if m else ""
                    city = attr(tag, "job-state")
                    city = CITY_FIX.get(city, city)
                    sal = parse_salary(attr(tag, "job-salary"))
                    jobs[jid] = {
                        "id": jid,
                        "title": clean_title(title),
                        "title_en": attr(tag, "job-name-alt"),
                        "company": attr(tag, "job-company") or "جهة عمل غير معلنة",
                        "country": cc,
                        "country_ar": country_ar,
                        "city": city,
                        "workplace": attr(tag, "job-workplace"),
                        "type": attr(tag, "job-type"),
                        "level": level_of(attr(tag, "job-experience"), title),
                        "experience_raw": attr(tag, "job-experience"),
                        "source": attr(tag, "job-source"),
                        "date": d.isoformat(),
                        "date_raw": raw,
                        "url": base + attr(tag, "job-url") if attr(tag, "job-url").startswith("/") else attr(tag, "job-url"),
                        "summary": summary,
                    }
                    if sal:
                        jobs[jid]["salary"] = sal
    return jobs


def verify(job):
    """Re-open the public job page; keep only pages that load and still show the job.

    Returns the page HTML (used to build the skills map) or None.
    """
    h = fetch(job["url"], tries=2)
    time.sleep(DELAY)
    if not h or len(h) < 20000:
        return None
    if "404 - Sorry" in h[:3000]:
        return None
    if "data-job-closed=\"1\"" in h or "هذه الوظيفة مغلقة" in h or "انتهت صلاحية" in h:
        return None
    title = job["title"]
    if title in h or (job.get("title_en") and job["title_en"] in h):
        return h
    return None


def load_prev_skills(out):
    p = os.path.join(os.path.dirname(os.path.abspath(out)) or ".", "skills.json")
    try:
        with open(p, encoding="utf-8") as f:
            return json.load(f).get("skills", {})
    except Exception:  # noqa: BLE001
        return {}


def load_prev(path):
    try:
        with open(path, encoding="utf-8") as f:
            prev = json.load(f)
        return {j["id"]: j for j in prev.get("jobs", [])}
    except Exception:  # noqa: BLE001
        return {}


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else "jobs.json"
    prev = load_prev(out)
    prev_skills = load_prev_skills(out)
    jobs = collect()
    print(f"collected {len(jobs)} candidates", file=sys.stderr)
    if not jobs:
        print("nothing collected; keeping the previous file untouched", file=sys.stderr)
        return
    cands = sorted(jobs.values(), key=lambda x: x["date"], reverse=True)[:130]
    today = date.today()

    def check(j):
        h = verify(j)
        if h:
            j["verified_at"] = today.isoformat()
            desc = job_description(h)
            return j, skills_in(desc or page_text(h)), desc[:1500]
        p = prev.get(j["id"])
        # network hiccup (not a 404 / closed page): carry the earlier confirmation forward briefly
        if p and p.get("verified_at"):
            try:
                age = (today - date.fromisoformat(p["verified_at"])).days
            except ValueError:
                age = 99
            if age <= 7:
                j["verified_at"] = p["verified_at"]
                print("kept (carried)", j["id"], file=sys.stderr)
                return j, prev_skills.get(j["id"], []), ""
        print("dropped", j["id"], j["title"], file=sys.stderr)
        return None

    with ThreadPoolExecutor(max_workers=6) as ex:
        pairs = [x for x in ex.map(check, cands) if x]
    skills_by_id = {j["id"]: s for j, s, _ in pairs}
    descs = {j["id"]: t for j, _, t in pairs}
    kept = [j for j, _, _ in pairs]

    seen, uniq = set(), []
    for j in sorted(kept, key=lambda x: (x["date"], x["id"]), reverse=True):
        key = (re.sub(r"\s+", " ", j["title"]).strip().lower(), norm_company(j["company"]), j["city"])
        if key in seen:
            continue
        seen.add(key)
        uniq.append(j)
    kept = uniq
    kept = drop_reposts(kept, descs)
    if len(kept) < 15:
        print(f"only {len(kept)} verified jobs; keeping the previous file untouched", file=sys.stderr)
        return
    payload = {
        "generated_at": datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds"),
        "count": len(kept),
        "jobs": kept,
    }
    with open(out, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=1)
    print(f"wrote {len(kept)} jobs -> {out}", file=sys.stderr)
    ids = {j["id"] for j in kept}
    sk = {i: v for i, v in skills_by_id.items() if v and i in ids}
    sk_path = os.path.join(os.path.dirname(os.path.abspath(out)) or ".", "skills.json")
    with open(sk_path, "w", encoding="utf-8") as f:
        json.dump({"generated_at": payload["generated_at"], "count": len(kept), "skills": sk},
                  f, ensure_ascii=False, separators=(",", ":"))
    print(f"wrote {len(sk)} skill maps -> {sk_path}", file=sys.stderr)


if __name__ == "__main__":
    main()
