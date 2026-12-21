"""Match each network by ODS once. A missing supplier is zero only on a fully read page."""

import csv
import json
import random
import re
import sys
from collections import Counter, defaultdict
from datetime import datetime

from collect import FILES, ROOT, SOURCES, SYSTEMS, boards, dump, practices, table
from lxml import html
from register import DIR, index
from geography import geography

DAY = "2026-12-01"
TIME_ORDER = ["After 1 Dec", "On 1 Dec", "Before 1 Dec", "Undated"]


def timing(d):
    if not d:
        return TIME_ORDER[3]
    return TIME_ORDER[0] if d > DAY else TIME_ORDER[1] if d == DAY else TIME_ORDER[2]


def content(e):
    return " ".join(e.text_content().split())


def parse_page(code, entry):
    url, name, board, n = entry
    root = html.fromstring((DIR / (code + ".html")).read_text(encoding="utf8"))
    assert [
        content(x) for x in root.xpath('//div[dt[normalize-space(.)="ODS code"]]/dd')
    ] == [code], code
    stamp = root.xpath('//span[@class="last-updated"]')
    assert len(stamp) <= 1
    date = (
        datetime.strptime(content(stamp[0]), "Last updated: %d/%m/%Y")
        .date()
        .isoformat()
        if stamp
        else ""
    )
    block = root.xpath('//details[summary/span[normalize-space(.)="EHR"]]')
    assert len(block) == 1, (code, n, len(block))
    c = {}
    for el in root.xpath(
        '//details[summary/span[normalize-space(.)="EHR"]]//div[@class="icb-product-row"]'
    ):
        label = content(el.xpath("a")[0])
        matches = [s for s in SYSTEMS if re.search(r"\b" + s + r"\b", label, re.I)]
        assert len(matches) == 1 and matches[0] not in c, (code, label)
        amount = re.fullmatch(r"(\d+) implementations?", content(el.xpath("span")[0]))
        assert amount, (code, content(el))
        c[matches[0]] = int(amount[1])
    declared = content(block[0].xpath('summary/span[@class="icb-product-count"]')[0])
    assert int(declared.split()[0]) == len(c) and (c or n == 0), (code, declared, c, n)
    return dict(
        ods=code,
        pcn=name,
        register_icb=board,
        directory_practices=n,
        last_updated=date,
        **{s: c.get(s, 0) for s in SYSTEMS},
        register_url=url,
    )


def read_register(partial):
    catalog = index()
    parsed = []
    for k, details in catalog.items():
        if partial and not (DIR / (k + ".html")).exists():
            continue
        parsed.append(parse_page(k, details))
    if not partial:
        assert len(parsed) == len(catalog)
        table("register.csv", parsed[0].keys(), [r.values() for r in parsed])
    return parsed


def group(pr):
    out = defaultdict(list)
    for row in pr:
        if row["PCN_CODE"] != "U":
            out[row["PCN_CODE"]].append(row)
    return out


def mix(rows):
    c = Counter(p["SUPPLIER_NAME"] for p in rows)
    return [c[x] for x in SYSTEMS]


def formatted(counts):
    return ", ".join(f"{s} {n}" for s, n in zip(SYSTEMS, counts) if n) or "None listed"


def assemble(register, partial=False):
    dec = practices()
    nov = practices("nov.zip")
    current = group(dec)
    old = group(nov)
    names = boards(dec)
    reg = {r["ods"]: r for r in register}
    assert len(reg) == len(register)
    missing = current.keys() - reg.keys()
    rows = []
    site = {}
    for code in sorted(current.keys() & reg.keys()):
        r = reg[code]
        icbs = sorted({x["ICB_CODE"] for x in current[code]})
        board = " / ".join(names[b] for b in icbs)
        a = [int(r[s]) for s in SYSTEMS]
        b = mix(current[code])
        prev = mix(old[code]) if code in old else []
        has = [s for s, i, j in zip(SYSTEMS, a, b) if bool(i) != bool(j)]
        changed = [f"{s} {i} → {j}" for s, i, j in zip(SYSTEMS, a, b) if i != j]
        same = [s for s, i, j in zip(SYSTEMS, a, b) if i and j and i != j]
        kind = (
            "System only in one source"
            if has
            else "Count only"
            if changed
            else "Same counts"
        )
        stamp = r["last_updated"]
        time = timing(stamp)
        hist = (
            "No November row"
            if not prev
            else "Same NHS counts in November"
            if prev == b
            else "Register matches November"
            if prev == a
            else "Different from both months"
        )
        section = (
            ("probably timing" if prev == a else "worth checking") if changed else ""
        )
        row = dict(
            ods=code,
            pcn=r["pcn"],
            icb=board,
            icb_code=" / ".join(icbs),
            last_updated=stamp,
            timing=time,
            comparison=kind,
            register_to_nhs=", ".join(changed),
            system_in_one_source=", ".join(has),
            shared_system_count_differs=", ".join(same),
            register=formatted(a),
            nhs_december=formatted(b),
            practices_in_pcn=sum(b),
            nhs_november=formatted(prev) if prev else "",
            november_check=hist,
            section=section,
            register_url=r["register_url"],
            nhs_url=SOURCES["map"],
            november_url=SOURCES["nov"],
        )
        for label, counts in [("register", a), ("dec", b), ("nov", prev)]:
            for s, c in zip(SYSTEMS, counts):
                row[label + "_" + s.lower()] = c
        rows.append(row)
        if not changed:
            continue
        # November and December practice detail is NHS-only evidence. No practice-level Register calls.
        practice_rows = []
        past = {x["PRACTICE_CODE"]: x for x in old[code]}
        today = {x["PRACTICE_CODE"]: x for x in current[code]}
        for k in sorted(past.keys() | today.keys()):
            p = today.get(k, past.get(k))
            practice_rows.append(
                [
                    k,
                    p["PRACTICE_NAME"],
                    past.get(k, {}).get("SUPPLIER_NAME", ""),
                    today.get(k, {}).get("SUPPLIER_NAME", ""),
                ]
            )
        site[code] = dict(
            code=code,
            name=r["pcn"],
            boards=icbs,
            date=stamp,
            section=section,
            systems=has,
            register=a,
            dec=b,
            nov=prev,
            url=r["register_url"],
            practices=practice_rows,
        )
    changes = [r for r in rows if r["register_to_nhs"]]
    changes.sort(
        key=lambda x: (
            x["section"] == "probably timing",
            {"U41025": 0, "U09187": 1, "U21951": 2}.get(x["ods"], 3),
            TIME_ORDER.index(x["timing"]),
            not x["system_in_one_source"],
            x["november_check"] != "Same NHS counts in November",
            -int((x["last_updated"] or "0").replace("-", "")),
            x["pcn"],
            x["ods"],
        )
    )
    summary = dict(
        total=len(rows),
        flagged=len(changes),
        matched=len(rows) - len(changes),
        sections=dict(Counter(c["section"] for c in changes)),
        positive_changes=sum(
            max(0, b - a)
            for r in site.values()
            for a, b in zip(r["register"], r["dec"])
        ),
        presence=sum(bool(c["system_in_one_source"]) for c in changes),
        shared=sum(bool(c["shared_system_count_differs"]) for c in changes),
        dates=dict(Counter(c["timing"] for c in changes)),
        hist=dict(Counter(c["november_check"] for c in changes)),
        dec_practices=len(dec),
        nov_practices=len(nov),
        unallocated=sum(x["PCN_CODE"] == "U" for x in dec),
        networks=len(current),
        register=len(reg),
        compared_practices=sum(r["practices_in_pcn"] for r in rows),
        practices=sum(r["practices_in_pcn"] for r in changes),
    )
    print(summary)
    if partial:
        for r in changes:
            print(
                r["ods"],
                r["pcn"],
                r["register_to_nhs"],
                r["last_updated"],
                r["november_check"],
            )
        return
    assert changes and len(site) == len(changes)
    unmatched = [
        (
            k,
            current[k][0]["PCN_NAME"],
            "NHS only",
            formatted(mix(current[k])),
            SOURCES["map"],
        )
        for k in sorted(missing)
    ]
    unmatched.extend(
        (k, reg[k]["pcn"], "Register only", "", reg[k]["register_url"])
        for k in sorted(reg.keys() - current.keys())
    )
    table("coverage.csv", ["ods", "pcn", "source", "nhs_counts", "url"], unmatched)
    table("comparison.csv", rows[0].keys(), [r.values() for r in rows])
    table("suggested-updates.csv", rows[0].keys(), [r.values() for r in changes])
    sample = random.Random(20261221).sample(sorted(site), min(15, len(site)))
    dump("summary.json", {**summary, "hand_check_sample": sample})
    contracts = list(csv.DictReader((FILES / "contracts.csv").open(encoding="utf8")))
    assert contracts
    outlines = geography(dec)
    assert set(outlines) == set(names)
    public = {
        **summary,
        "rows": [site[c["ods"]] for c in changes],
        "boards": names,
        "areas": outlines,
        "sources": SOURCES,
        "contracts": [
            {
                k: v
                for k, v in c.items()
                if k not in ("icb", "buyer", "archive", "dataset", "record_date")
            }
            for c in contracts
        ],
        "coverage": unmatched,
    }
    (ROOT / "web" / "snapshot.js").write_text(
        "window.REVIEW = "
        + json.dumps(public, ensure_ascii=False, separators=(",", ":")).replace(
            "</", "<\\/"
        )
        + ";\n",
        encoding="utf8",
    )


if __name__ == "__main__":
    partial = "--preview" in sys.argv
    register = (
        read_register(partial)
        if partial or "--parse" in sys.argv
        else list(csv.DictReader((FILES / "register.csv").open(encoding="utf8")))
    )
    assemble(register, partial)
