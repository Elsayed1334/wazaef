#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Merge incoming job batches (incoming/*.json) into jobs.json + skills.json.

Runs inside the GitHub workflow, so the browser only has to upload small batch files.
Each batch file is either a JSON list of job objects or {"jobs": [...]}.

- new ids are appended (skipping duplicates of employer+city+title)
- ids already in jobs.json get verified_at = today
- jobs not verified for more than 7 days are dropped once the list passes 200
- processed batch files are deleted so the commit removes them
"""
import glob
import json
import os
from datetime import date, datetime, timezone

from refresh import skills_in, title_key, same_employer, norm_ar

ROOT = os.path.dirname(os.path.abspath(__file__))
JOBS = os.path.join(ROOT, "jobs.json")
SKILLS = os.path.join(ROOT, "skills.json")
INCOMING = os.path.join(ROOT, "incoming")


def write_jobs(payload):
    with open(JOBS, "w", encoding="utf-8") as f:
        f.write('{"generated_at":%s,"count":%d,"jobs":[\n%s\n]}\n' % (
            json.dumps(payload["generated_at"]), payload["count"],
            ",\n".join(json.dumps(j, ensure_ascii=False, separators=(",", ":")) for j in payload["jobs"])))


def main():
    today = date.today()
    payload = json.load(open(JOBS, encoding="utf-8"))
    jobs = payload.get("jobs", [])
    by_id = {j["id"]: j for j in jobs}

    batch = []
    files = sorted(glob.glob(os.path.join(INCOMING, "*.json")))
    for p in files:
        try:
            d = json.load(open(p, encoding="utf-8"))
        except Exception as e:
            print("skip", p, e)
            continue
        batch += d.get("jobs", []) if isinstance(d, dict) else d

    added = refreshed = dup = 0
    for j in batch:
        jid = str(j.get("id") or "")
        if not jid:
            continue
        if jid in by_id:
            if (by_id[jid].get("verified_at") or "") < today.isoformat():
                by_id[jid]["verified_at"] = today.isoformat()
                refreshed += 1
            continue
        clash = None
        for k in jobs:
            if norm_ar(k.get("city")) == norm_ar(j.get("city")) and same_employer(k.get("company"), j.get("company")) and title_key(k.get("title")) == title_key(j.get("title")):
                clash = k
                break
        if clash:
            dup += 1
            continue
        j["verified_at"] = today.isoformat()
        jobs.append(j)
        by_id[jid] = j
        added += 1

    dropped = 0
    if len(jobs) > 200:
        keep = []
        for j in jobs:
            try:
                age = (today - date.fromisoformat(j.get("verified_at") or j.get("date") or today.isoformat())).days
            except ValueError:
                age = 0
            if age > 7:
                dropped += 1
                continue
            keep.append(j)
        jobs = keep

    jobs.sort(key=lambda x: (x.get("date", ""), x["id"]), reverse=True)
    payload = {
        "generated_at": datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds"),
        "count": len(jobs),
        "jobs": jobs,
    }
    write_jobs(payload)

    sk = {}
    try:
        old = json.load(open(SKILLS, encoding="utf-8"))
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
    with open(SKILLS, "w", encoding="utf-8") as f:
        json.dump({"generated_at": payload["generated_at"], "count": len(jobs), "skills": sk}, f, ensure_ascii=False, separators=(",", ":"))

    for p in files:
        os.remove(p)

    print(f"batches {len(files)}; added {added}; refreshed {refreshed}; dup {dup}; dropped {dropped}; total {len(jobs)}; skills {len(sk)}")


if __name__ == "__main__":
    main()
