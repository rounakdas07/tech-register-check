"""GP system mappings and award archives, adapted from Rounak Das's NHS Pilot Atlas collect.py."""

import csv
import hashlib
import io
import json
import re
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
FILES = ROOT / "records"
CACHE = ROOT / ".cache"
FILES.mkdir(exist_ok=True)
CACHE.mkdir(exist_ok=True)
URL = {
    "area.json": "https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/Integrated_Care_Boards_April_2026_Boundaries_EN_BGC/FeatureServer/0/query?where=1%3D1&outFields=*&outSR=4326&f=geojson",
    "nov.zip": "https://files.digital.nhs.uk/2E/6AD514/gp-reg-pat-prac-map.zip",
    "map.zip": "https://files.digital.nhs.uk/55/EB63B1/gp-reg-pat-prac-map.zip",
    **{
        f"oc{i}-{y}.gz": f"https://data.open-contracting.org/en/publication/{i}/download?name={y}.jsonl.gz"
        for i in (41, 128)
        for y in (2025, 2026)
    },
}
SOURCES = {
    "shape": "https://www.data.gov.uk/dataset/93789291-7f03-4849-8fb6-97e0b22f3e87/integrated-care-boards-april-2026-boundaries-en-bgc",
    "nov": "https://digital.nhs.uk/data-and-information/publications/statistical/patients-registered-at-a-gp-practice/november-2026",
    "map": "https://digital.nhs.uk/data-and-information/publications/statistical/patients-registered-at-a-gp-practice/december-2026",
    "fts": "https://data.open-contracting.org/en/publication/41",
    "cf": "https://data.open-contracting.org/en/publication/128",
    "register": "https://nhs-tech.6b.health/",
}


def fetch(k):
    path = CACHE / k
    if not path.exists():
        print("Fetching", k, flush=True)
        for i in range(3):
            try:
                with urlopen(
                    Request(
                        URL[k],
                        headers={
                            "User-Agent": "RounakDas-TechRegisterCheck/1.0 (+https://github.com/rounakdas07)"
                        },
                    ),
                    timeout=180,
                ) as r:
                    buf = r.read()
                if k.endswith(".gz"):
                    assert buf[:2] == b"\x1f\x8b"
                if k.endswith(".zip"):
                    assert buf[:2] == b"PK"
                path.with_suffix(".part").write_bytes(buf)
                path.with_suffix(".part").replace(path)
                break
            except Exception:
                if i == 2:
                    raise
                time.sleep(i + 2)
    return (k, {"url": URL[k], "sha256": hashlib.sha256(path.read_bytes()).hexdigest()})


def dump(name, d):
    (FILES / name).write_text(
        json.dumps(d, ensure_ascii=False, indent=2) + "\n", encoding="utf8"
    )


def table(name, fields, rows):
    with (FILES / name).open("w", newline="", encoding="utf8") as f:
        w = csv.writer(f)
        w.writerow(fields)
        w.writerows(rows)


def tidy(x):
    return (
        " "
        + re.sub(r"[^a-z0-9]+", " ", x.lower().replace("&", " and "))
        .strip()
        .replace("and and ", "and ")
        + " "
    )


SYSTEMS = ("EMIS", "TPP", "Medicus")


def practices(archive="map.zip"):
    with zipfile.ZipFile(CACHE / archive) as mz:
        practices = list(
            csv.DictReader(
                io.TextIOWrapper(mz.open(mz.namelist()[0]), encoding="cp1252")
            )
        )
    date = "01Dec2026" if archive == "map.zip" else "01Nov2026"
    assert all(x["EXTRACT_DATE"] == date for x in practices)
    bycode = {x["PRACTICE_CODE"]: x for x in practices}
    assert len(practices) == len(bycode) and "" not in bycode
    for x in practices:
        assert x["SUPPLIER_NAME"] in SYSTEMS and x["ICB_CODE"]
        assert x["PCN_CODE"] == "U" or re.fullmatch("U[0-9]{5}", x["PCN_CODE"])
    return practices


def boards(rows):
    return {
        p["ICB_CODE"]: p["ICB_NAME"]
        .removeprefix("NHS ")
        .removesuffix(" Integrated Care Board")
        for p in rows
    }


if __name__ == "__main__":
    with ThreadPoolExecutor(3) as pool:
        data = dict(pool.map(fetch, URL))
    dump("inputs.json", data)
    print(len(practices()), len(practices("nov.zip")))
