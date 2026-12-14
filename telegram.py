#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Post new accounting jobs to the MIHNA Telegram channel.

Reads jobs.json, keeps a record of what was already posted in posted.json,
and sends only new, still-open jobs through the Telegram Bot API.

Env:
  TELEGRAM_BOT_TOKEN  bot token (GitHub secret)
  TELEGRAM_CHAT_ID    channel username (@name) or numeric id
"""
import html
import json
import os
import sys
import time
import urllib.parse
import urllib.request

TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
CHAT = os.environ.get("TELEGRAM_CHAT_ID", "").strip()
if CHAT and not CHAT.startswith("@") and not CHAT.lstrip("-").isdigit():
    CHAT = "@" + CHAT.lstrip("@")
MAX_PER_RUN = int(os.environ.get("TELEGRAM_MAX_PER_RUN", "12"))


def send(text):
    url = f"https://api.telegram.org/bot{TOKEN}/sendMessage"
    data = urllib.parse.urlencode({
        "chat_id": CHAT,
        "text": text,
        "parse_mode": "HTML",
        "disable_web_page_preview": "false",
    }).encode()
    req = urllib.request.Request(url, data=data)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode())


def fmt(j):
    parts = [f"<b>{html.escape(j.get('title', ''))}</b>"]
    line = html.escape(j.get("company", ""))
    city = j.get("city") or ""
    country = j.get("country_ar") or ("السعودية" if j.get("country") == "SA" else "مصر")
    parts.append(f"{line} — {html.escape(city + '، ' if city else '')}{html.escape(country)}")
    meta = " · ".join(x for x in [j.get("type", ""), j.get("level", "")] if x and x != "غير محدد")
    if meta:
        parts.append(html.escape(meta))
    if j.get("summary"):
        s = j["summary"][:180]
        parts.append(html.escape(s))
    parts.append(f'<a href="{html.escape(j.get("url", ""))}">التفاصيل والتقديم</a>')
    parts.append("#وظائف_محاسبة #مهنة")
    return "\n\n".join(parts)


def main():
    if not TOKEN or not CHAT:
        print("TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID not set — skipping", file=sys.stderr)
        return
    try:
        jobs = json.load(open("jobs.json", encoding="utf-8")).get("jobs", [])
    except Exception as e:  # noqa: BLE001
        print("cannot read jobs.json:", e, file=sys.stderr)
        return
    try:
        posted = json.load(open("posted.json", encoding="utf-8"))
    except Exception:  # noqa: BLE001
        posted = {"ids": []}
    seen = set(posted.get("ids", []))
    fresh = [j for j in jobs if j.get("id") and j["id"] not in seen]
    fresh.sort(key=lambda j: (j.get("date", ""), j.get("id", "")), reverse=True)
    sent = 0
    for j in fresh[:MAX_PER_RUN]:
        try:
            r = send(fmt(j))
            if r.get("ok"):
                posted["ids"].append(j["id"])
                sent += 1
            else:
                print("telegram error", r, file=sys.stderr)
                break
        except Exception as e:  # noqa: BLE001
            print("send failed:", e, file=sys.stderr)
            break
        time.sleep(3)
    posted["ids"] = posted["ids"][-3000:]
    with open("posted.json", "w", encoding="utf-8") as f:
        json.dump(posted, f)
    print(f"posted {sent} new jobs")


if __name__ == "__main__":
    main()
