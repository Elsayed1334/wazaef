#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Re-verify the oldest jobs by opening their pages again (results gathered with web_fetch).

Usage:
  python3 reverify.py --list 40 [--source bayt]  # print the oldest jobs to re-check as JSON
  python3 reverify.py --apply /tmp/verified.json [--jobs jobs.json]

verified.json shape: {"<id>": {"ok": true, "title": "...", "city": "Cairo"}}
  ok=false means the page did not load or the title no longer matches.

Rules:
  - ok and title matches  -> verified_at = today
  - ok and city given     -> replaces "كل المدن" for country-level jobs
  - not ok                -> verify_fail + 1; the job is dropped on the second consecutive failure
"""
import json
import os
import sys
from datetime import date, datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refresh import title_key, norm_ar  # noqa: E402
from bayt import city_ar  # noqa: E402


def load(path):
    return json.load(open(path, encoding="utf-8"))


def write(path, payload):
    with open(path, "w", encoding="utf-8") as f:
        f.write('{"generated_at":%s,"count":%d,"jobs":[\n%s\n]}\n' % (
            json.dumps(payload["generated_at"]), payload["count"],
            ",\n".join(json.dumps(j, ensure_ascii=False, separators=(",", ":")) for j in payload["jobs"])))


def title_matches(old, new):
    a, b = title_key(old or ""), title_key(new or "")
    if not a or not b:
        return True
    return a == b or a in b or b in a


def main():
    argv = sys.argv[1:]
    out = "jobs.json"
    if "--jobs" in argv:
        out = argv[argv.index("--jobs") + 1]
    payload = load(out)
    jobs = payload["jobs"]
    today = date.today()

    if "--list" in argv:
        n = int(argv[argv.index("--list") + 1])
        src = "bayt" if "--source" not in argv else argv[argv.index("--source") + 1]
        pool = [j for j in jobs if (j.get("verified_at") or "") < today.isoformat()]
        if src != "all":
            pool = [j for j in pool if src in (j.get("url") or "")]
        pool.sort(key=lambda j: (j.get("verified_at") or "", j.get("date") or ""))
        print(json.dumps([{"id": j["id"], "url": j["url"], "verified_at": j.get("verified_at"), "title": j["title"]} for j in pool[:n]], ensure_ascii=False, indent=1))
        return

    if "--apply" in argv:
        res = load(argv[argv.index("--apply") + 1])
        by_id = {j["id"]: j for j in jobs}
        ok = gone = 0
        keep = []
        for j in jobs:
            r = res.get(j["id"])
            if r is None:
                keep.append(j)
                continue
            if r.get("ok") and title_matches(j.get("title"), r.get("title")):
                j["verified_at"] = today.isoformat()
                j["verify_fail"] = 0
                c = (r.get("city") or "").strip()
                if c and j.get("city_level") == "country" and c.lower() not in ("all cities", "egypt", "saudi arabia"):
                    j["city_en"] = c
                    j["city"] = city_ar(c)
                    j["city_level"] = "city"
                ok += 1
                keep.append(j)
            else:
                j["verify_fail"] = int(j.get("verify_fail") or 0) + 1
                if j["verify_fail"] >= 2:
                    gone += 1
                    print("dropped", j["id"], j.get("title", "")[:40], file=sys.stderr)
                    continue
                keep.append(j)
        payload["jobs"] = keep
        payload["count"] = len(keep)
        payload["generated_at"] = datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")
        write(out, payload)
        print(f"verified {ok}; dropped {gone}; total {len(keep)}", file=sys.stderr)
        return

    print(__doc__)


if __name__ == "__main__":
    main()
