"""Separate public SMS transport awards from patient-facing software."""

import gzip
import json
import re
from collections import Counter
from pathlib import Path

from collect import CACHE, SOURCES, URL, boards, dump, practices, table, tidy

SURFACE = re.compile(
    r"\b(messag(?:e|es|ing)|sms|text(?:ing| messages?)|accu ?rx|i ?plato|huma|anima|econsult|patient (?:communication\w*|contact|engagement|recall)|digital tools?|digital front door|online (?:and video )?consultation\w*|triage|telephony|voip|document management|gp practice electronics? communications?|care navigation|gp digital|gp communications?)\b"
)
SMS = "SMS network / texting service"
TOOL = "Patient communication or triage tool"


def classify(title, desc, suppliers):
    s = tidy(suppliers)
    if re.search(r"\b(british telecommunications|bt)\b", s) and re.search(
        r"\b(smart messaging|sms|text messaging)\b", title
    ):
        return SMS
    if re.search(r"\b(accu ?rx|i ?plato|econsult|huma therapeutics|patchs)\b", s):
        return TOOL
    if re.search(
        r"\b(anima online consultation|gp practice electronics? communications? platform|general practice patient engagement digital platform)\b",
        title,
    ):
        return TOOL
    if (
        re.search(
            r"\b(online consultation|patient messaging|patient communication|digital triage|patient engagement)\b",
            title,
        )
        and re.search(r"\b(general practice|primary care|gp|gps)\b", title + desc)
        and re.search(r"\b(platform|software|solution|tool)\b", title + desc)
    ):
        return TOOL
    return None


def match_board(lookup, buyer, title, desc):
    # Require an explicit board and avoid matching fragments of former ICB names.
    result = set()
    for k, p in lookup.items():
        for field in (buyer, title, desc):
            for suffix in ("icb ", "integrated care board "):
                if (
                    " nhs" + p + suffix in field
                    or field.startswith(p + suffix)
                    or " for" + p + suffix in field
                    or " behalf of" + p + suffix in field
                ):
                    result.add(k)
    return next(iter(result)) if len(result) == 1 else None


def notice(r, a, source):
    urls = [
        v["url"]
        for v in a.get("documents", [])
        if "/notice/" in v.get("url", "").lower()
    ]
    if not urls and source == "Find a Tender" and re.match(r"^\d{6}-\d{4}-", a["id"]):
        urls = ["https://www.find-tender.service.gov.uk/Notice/" + a["id"][:11]]
    if not urls or not re.fullmatch(
        r"https://www\.(contractsfinder|find-tender)\.service\.gov\.uk/[Nn]otice/[a-zA-Z0-9-]+",
        urls[-1],
    ):
        return ""
    return urls[-1]


def extract():
    names = boards(practices())
    lookup = {k: tidy(v) for k, v in names.items()}
    seen = {}
    totals = Counter()
    latest = {}
    stats = {}
    for f in sorted(k for k in URL if k.endswith(".gz")):
        newest = ""
        count = 0
        for raw in gzip.open(CACHE / f):
            count += 1
            totals["processes"] += 1
            d = re.search(rb'"date":\s*"(\d{4}-\d\d-\d\d)', raw[:1800])
            if d:
                newest = max(newest, d[1].decode())
            if not re.search(rb"\b(NHS|ICB|Integrated Care Board|N H S)\b", raw, re.I):
                continue
            rec = json.loads(raw)
            t = rec.get("tender") or {}
            title = " ".join(t.get("title", "").split())
            buyer = rec.get("buyer", {}).get("name", "")
            b, u, v = map(tidy, (buyer, title, t.get("description", "")))
            if " icb " not in b + u + v and " integrated care board " not in b + u + v:
                continue
            active = [
                a
                for a in rec.get("awards", [])
                if a.get("status") in ("active", "pending") and a.get("suppliers")
            ]
            if not active:
                continue
            a = active[-1]
            suppliers = sorted({z["name"] for z in a["suppliers"] if z.get("name")})
            if not suppliers:
                continue
            supplier = " / ".join(suppliers)
            if not SURFACE.search(u + v + tidy(supplier)):
                continue
            totals["topic"] += 1
            board = match_board(lookup, b, u, v)
            if not board:
                totals["other_board"] += 1
                continue
            kind = classify(u, v, supplier)
            if not kind:
                totals["outside_types"] += 1
                if SURFACE.search(u):
                    print("skip", board, title[:87], supplier[:18])
                continue
            source = "Contracts Finder" if f.startswith("oc128") else "Find a Tender"
            link = notice(rec, a, source)
            if not link:
                totals["missing_link"] += 1
                continue
            period = (
                next(
                    (
                        c["period"]
                        for c in rec.get("contracts", [])
                        if c.get("awardID") == a["id"] and c.get("period")
                    ),
                    {},
                )
                or a.get("contractPeriod")
                or {}
            )
            ocid = rec["ocid"]
            if ocid in seen:
                totals["repeat"] += 1
                if rec["date"][:10] <= seen[ocid]["record_date"]:
                    continue
            seen[ocid] = dict(
                icb_code=board,
                icb=names[board],
                type=kind,
                supplier=supplier,
                start=period.get("startDate", "")[:10],
                end=period.get("endDate", "")[:10],
                stage="Proposed award" if a["status"] == "pending" else "Award",
                notice=link,
                title=title,
                buyer=buyer,
                source=source,
                record_date=rec["date"][:10],
                dataset=SOURCES["cf" if f.startswith("oc128") else "fts"],
                archive=f,
                ocid=ocid,
            )
        latest[f] = newest
        stats[f] = count
    rows = sorted(
        seen.values(),
        key=lambda r: (r["icb"], r["type"], r["supplier"], r["record_date"]),
    )
    opened = {
        u.removesuffix("/PDF").lower(): u
        for u in (Path(__file__).parent / "opened-notices.txt").read_text().splitlines()
        if u
    }
    publish = []
    for row in rows:
        if row["notice"].lower() not in opened:
            totals["link_not_confirmed"] += 1
            continue
        row["notice"] = opened[row["notice"].lower()]
        publish.append(row)
    rows = publish
    assert rows and len(rows) == len(opened)
    totals["kept"] = len(rows)
    print(dict(totals), latest)
    dump(
        "procurement.json",
        {"read": stats, "latest_record": latest, "filters": dict(totals)},
    )
    table("contracts.csv", rows[0].keys(), [r.values() for r in rows])


if __name__ == "__main__":
    extract()
