"""Use the public sitemap and its national index, then fetch only missing PCN counts."""

import asyncio
import fcntl
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from urllib.robotparser import RobotFileParser
from lxml import etree, html


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def download(url):
    try:
        with build_opener(NoRedirect).open(
            Request(url, headers={"User-Agent": UA}), timeout=48
        ) as res:
            return res.status, res.read()
    except HTTPError as e:
        return e.code, b""


ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".cache"
DIR = CACHE / "pcns"
DIR.mkdir(exist_ok=True, parents=True)
UA = "RounakDas-TechRegisterCheck/1.0 (+https://github.com/rounakdas07; independent NHS practice comparison)"
SITE = "https://nhs-tech.6b.health"
HOME = SITE + "/register/nhs-pcns"


def index():
    rows = html.parse(str(CACHE / "register.html")).xpath(
        '//tbody/tr[th/a[contains(@href,"/pcns/")]]'
    )
    out = {}
    for row in rows:
        a = row.xpath("th/a")[0]
        url = a.get("href")
        assert re.fullmatch(
            r"https://nhs-tech\.6b\.health/pcns/\d+/[-a-zA-Z0-9_]+", url
        ), url
        icb, code, count = [e.text_content().strip() for e in row.xpath("td")]
        if code == "U":
            continue
        assert re.fullmatch(r"U[0-9]{5}", code) and code not in out
        out[code] = (url, a.text_content().strip(), icb, int(count))
    return out


class Access:
    def __init__(self):
        stampfile = CACHE / "starts.tsv"
        self.last = 0
        if stampfile.exists() and stampfile.stat().st_size:
            written = stampfile.read_text().splitlines()[-1].split("\t")[0]
            elapsed = time.time() - datetime.fromisoformat(written).timestamp()
            self.last = time.monotonic() - max(0.0, elapsed)
        self.lock = asyncio.Lock()
        self.limits = asyncio.Semaphore(10)
        self.rules = RobotFileParser()
        self.stop = False

    async def get(self, url, path):
        if path.exists():
            return True
        async with self.limits:
            async with self.lock:
                if self.stop or path.exists():
                    return path.exists()
                assert urlsplit(url).hostname == "nhs-tech.6b.health"
                if path.name != "robots.txt" and not self.rules.can_fetch(UA, url):
                    self.stop = True
                    raise SystemExit("Access disallowed by robots.txt")
                await asyncio.sleep(max(0, self.last + 1.035 - time.monotonic()))
                if self.stop:
                    return False
                self.last = time.monotonic()
                stamp = datetime.now(timezone.utc).isoformat()
                with (CACHE / "starts.tsv").open("a") as log:
                    print(stamp, url, sep="\t", file=log)
            try:
                status, content = await asyncio.to_thread(download, url)
                if status in (429, 401, 403):
                    self.stop = True
                if status == 200 and content:
                    dest = path.with_suffix(".part")
                    dest.write_bytes(content)
                    dest.replace(path)
                    result = "cached"
                else:
                    result = str(status)
            except (URLError, OSError, TimeoutError) as exc:
                result = type(exc).__name__
            with (CACHE / "responses.tsv").open("a") as log:
                print(stamp, url, result, sep="\t", file=log)
            if result != "cached":
                print(result, url, flush=True)
            return result == "cached"

    async def run(self):
        if not await self.get(SITE + "/robots.txt", CACHE / "robots.txt"):
            sys.exit("Check robots.txt before continuing")
        self.rules.parse((CACHE / "robots.txt").read_text().splitlines())
        for path, link in [
            ("home.html", "/"),
            ("about.html", "/about"),
            ("policy.html", "/privacy-policy"),
            ("sitemap.xml", "/sitemap.xml"),
        ]:
            if not await self.get(SITE + link, CACHE / path):
                sys.exit("Review access before continuing")
        if "--terms-checked" not in sys.argv:
            sys.exit(
                "Read the current terms and cached policies before continuing. See README."
            )
        links = etree.parse(str(CACHE / "sitemap.xml")).xpath(
            '//*[local-name()="loc"]/text()'
        )
        assert HOME in links
        if not await self.get(HOME, CACHE / "register.html"):
            sys.exit("No PCN index")
        todo = [
            (v[0], DIR / (k + ".html"))
            for k, v in index().items()
            if not (DIR / (k + ".html")).exists()
        ]
        print("Remaining PCNs", len(todo), flush=True)
        for i in range(0, len(todo), 60):
            await asyncio.gather(*(self.get(*pair) for pair in todo[i : i + 60]))
            print(
                datetime.now(timezone.utc).isoformat(),
                len(list(DIR.glob("*.html"))),
                "cached",
                flush=True,
            )
            if self.stop:
                sys.exit("Access paused. Check responses.tsv.")
        if any(not path.exists() for _, path in todo):
            sys.exit("Incomplete. Review responses.tsv and resume missing pages only.")


if __name__ == "__main__":
    with (CACHE / "lock").open("w") as f:
        fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        asyncio.run(Access().run())
