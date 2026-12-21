"""Read the original HTML as text and the two raw NHS files independently of the build.
Run with the local cache, never issues a request. Prints the sample for visual inspection."""

import csv
import html
import io
import json
import random
import re
import sys
import zipfile
from collections import Counter, defaultdict
from datetime import datetime
from itertools import pairwise
from pathlib import Path

BASE = Path(__file__).resolve().parents[1]
RAW = BASE / ".cache"
OUT = BASE / "records"


def read_nhs(filename):
    by_pcn = defaultdict(list)
    with zipfile.ZipFile(RAW / filename) as z, z.open(z.namelist()[0]) as stream:
        rows = csv.reader(io.TextIOWrapper(stream, encoding="cp1252"))
        h = next(rows)
        for r in rows:
            by_pcn[r[h.index("PCN_CODE")]].append(
                (
                    r[h.index("PRACTICE_CODE")],
                    r[h.index("SUPPLIER_NAME")],
                    r[h.index("ICB_CODE")],
                )
            )
    return by_pcn


def source(file):
    body = file.read_text(encoding="utf8")
    meta = [
        json.loads(x)
        for x in re.findall(
            r'<script type="application/ld\+json">(.*?)</script>', body, re.DOTALL
        )
    ]
    details = next(
        x for x in meta if x.get("@type") == "Organization" and "identifier" in x
    )
    code = details["identifier"]["value"]
    assert code == file.stem
    section = body.split('title="Electronic Health Record">EHR</span>')[1].split(
        "</details>"
    )[0]
    words = " ".join(html.unescape(re.sub("<[^>]+>", " ", section)).split())
    stamps = re.findall(r"Last updated:\s*(\d\d/\d\d/\d{4})", body)
    assert len(stamps) == 1, (code, stamps)
    counts = Counter()
    for label, num in re.findall(
        r"\b(EMIS|TPP SystmOne|Medicus)\s+(\d+)\s+implementation", words
    ):
        counts[label.split()[0]] += int(num)
    assert int(words.split()[0]) == len(counts), (code, words)
    return code, counts, stamps[0], words, details["url"]


def audit():
    dec = read_nhs("map.zip")
    nov = read_nhs("nov.zip")
    preview = "--preview" in sys.argv
    target = RAW / "preview" / "records" if preview else OUT
    csvs = lambda filename: list(
        csv.DictReader((target / filename).open(encoding="utf8"))
    )
    report = json.loads((target / "summary.json").read_text())
    rows = csvs("comparison.csv")
    index = {x["ods"]: x for x in rows}
    changes = csvs("suggested-updates.csv")
    checked = set()
    evidence = {}
    systems = ("EMIS", "TPP", "Medicus")
    dates = Counter()
    increases = Counter()
    sections = Counter()
    moves = Counter()
    changed_both = set()
    with_increase = set()
    for file in sorted((RAW / "pcns").glob("*.html")):
        code, reg, stamp, label, url = source(file)
        if preview and code not in index:
            continue
        row = index[code]
        dates[stamp] += 1
        assert url == row["register_url"], (code, url)
        assert (
            datetime.strptime(stamp, "%d/%m/%Y").date().isoformat()
            == row["last_updated"]
        )
        current = Counter(s for _, s, _ in dec[code])
        previous = Counter(s for _, s, _ in nov[code])
        for prefix, values in (("register", reg), ("dec", current), ("nov", previous)):
            assert all(
                values[s] == int(row[prefix + "_" + s.lower()]) for s in systems
            ), (code, prefix, row)
        assert set(row["icb_code"].split(" / ")) == {i for _, _, i in dec[code]}
        if current != reg:
            checked.add(code)
            section = "probably timing" if previous == reg else "worth checking"
            assert row["section"] == section
            sections[section] += 1
            if current - reg:
                with_increase.add(code)
            increases.update(
                current - reg
            )  # Counter subtraction retains positive terms only.
            if previous == reg:
                old = {p: s for p, s, _ in nov[code]}
                new = {p: s for p, s, _ in dec[code]}
                for p in old.keys() | new.keys():
                    if old.get(p) != new.get(p):
                        moves[old.get(p), new.get(p)] += 1
            elif previous != current:
                changed_both.add(code)
        else:
            assert not row["section"]
        assert bool(row["system_in_one_source"]) == bool(current.keys() ^ reg.keys())
        assert bool(row["shared_system_count_differs"]) == any(
            current[s] != reg[s] for s in current.keys() & reg.keys()
        )
        evidence[code] = (stamp, label)
    assert checked == {r["ods"] for r in changes}
    assert all(index[r["ods"]] == r for r in changes)
    assert len(changes) == len(checked) == report["flagged"]
    assert len(rows) - len(changes) == report["matched"]
    assert sections == report["sections"]
    assert increases.total() == report["positive_changes"]
    print("Positive differences", increases, "in", len(with_increase), "PCNs")
    print(
        "Sections",
        sections,
        "Timing moves",
        moves,
        "Changed and differs twice",
        changed_both,
    )
    sample = random.Random(20261221).sample(sorted(checked), min(15, len(checked)))
    assert sample == report["hand_check_sample"]
    assert len(index) == len(rows) == len(evidence)
    print("All sources", len(rows), "Flags", len(checked), "Dates", dates)
    if not preview:
        assert changed_both == {"U21951"}
        assert [r["ods"] for r in changes[:3]] == ["U41025", "U09187", "U21951"]
        assert sections == {"worth checking": 22, "probably timing": 9}
        assert increases == {"TPP": 16, "Medicus": 10}
        assert moves == {
            ("EMIS", "Medicus"): 5,
            ("EMIS", "TPP"): 2,
            ("EMIS", None): 1,
            ("TPP", None): 1,
        }
        assert set(dec) - set(index) == {"U", "U96190"}
        assert len(dec["U"]) == 52
        starts = list(csv.reader((RAW / "starts.tsv").open(), delimiter="\t"))
        times = [datetime.fromisoformat(r[0]).timestamp() for r in starts]
        if len(times) > 1:
            gap = min(b - a for a, b in pairwise(times))
            print(
                "Requests logged",
                len(starts),
                "Unique",
                len({r[1] for r in starts}),
                "Min spacing",
                round(gap, 4),
            )
            assert gap >= 1
    for c in sample:
        row = index[c]
        print(
            c,
            *evidence[c],
            "|",
            " ".join(f"{k}={s}" for k, s, _ in dec[c]),
            "| output",
            row["register_to_nhs"],
        )


if __name__ == "__main__":
    audit()
