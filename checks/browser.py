"""Verify the static site locally. Install Playwright and its Chromium first."""

import csv
import functools
import http.server
import os
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

base = Path(__file__).resolve().parents[1]
site = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else base
changes = list(
    csv.DictReader((site / "records/suggested-updates.csv").open(encoding="utf8"))
)
contracts = list(csv.DictReader((site / "records/contracts.csv").open(encoding="utf8")))


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


http = http.server.ThreadingHTTPServer(
    ("127.0.0.1", 0), functools.partial(Quiet, directory=str(site))
)
threading.Thread(target=http.serve_forever, daemon=True).start()
url = "http://127.0.0.1:" + str(http.server_port) + "/"
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.environ.get("CHROME_BIN"), headless=True
    )
    for width in (320, 390, 720, 768, 1024, 1440):
        ctx = browser.new_context(
            viewport={"width": width, "height": 850},
            permissions=["clipboard-write", "clipboard-read"],
        )
        tab = ctx.new_page()
        tab.set_default_timeout(2800)
        issues = []
        tab.on("pageerror", lambda e: issues.append(str(e)))
        tab.on("response", lambda r: issues.append(r.url) if r.status >= 400 else None)
        tab.goto(url)
        tab.evaluate("document.fonts.ready")
        assert str(len(changes)) in tab.locator("h1").inner_text()
        assert not tab.get_by_text("Loading", exact=False).count()

        def fits():
            assert tab.evaluate("document.body.scrollWidth") <= width

        fits()
        if os.environ.get("AXE") and width in (390, 1440):
            tab.add_script_tag(path=os.environ["AXE"])
            results = tab.evaluate(
                "async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(v=>[v.id,v.nodes[0].target])"
            )
            print("Accessibility", width, results)
        tab.locator("#both").click()
        assert set(tab.locator(".item code").all_text_contents()) == {
            "U41025",
            "U09187",
        }
        tab.locator("#toggle-U41025").press("Enter")
        fits()
        tab.locator('[data-copy="note"]').click()
        text = tab.evaluate("navigator.clipboard.readText()")
        assert "U41025" in text and "TPP 5" in text and "1 December 2026" in text
        tab.locator('[data-copy="url"]').click()
        target = tab.evaluate("navigator.clipboard.readText()")
        assert target == url + "#U41025"
        tab.reload()
        assert tab.locator("#detail-U41025").is_visible()
        tab.locator("#search").fill("U09187")
        assert tab.locator(".item code").all_text_contents() == ["U09187"]
        tab.locator("#search").fill("no such record")
        assert tab.locator("#list .empty").is_visible()
        tab.locator("#list .reset").click()
        tab.locator("#bars button").first.click()
        b = tab.locator("#board").input_value()
        assert int(tab.locator("#shown").inner_text()) == sum(
            b in r["icb_code"] for r in changes
        )
        assert int(tab.locator("#ncontracts").inner_text()) == sum(
            b == r["icb_code"] for r in contracts
        )
        tab.locator("#board").select_option("")
        seen = []
        while True:
            seen.extend(tab.locator(".item code").all_text_contents())
            fits()
            nextbutton = tab.get_by_role("button", name="Next PCNs")
            if not nextbutton.count() or nextbutton.is_disabled():
                break
            nextbutton.click()
        assert seen == [r["ods"] for r in changes]
        seen = []
        while True:
            seen.extend(
                tab.locator("#notices a").evaluate_all("els=>els.map(el=>el.href)")
            )
            fits()
            nextbutton = tab.get_by_role("button", name="Next notices")
            if not nextbutton.count() or nextbutton.is_disabled():
                break
            nextbutton.click()
        assert seen == [r["notice"] for r in contracts]
        tab.locator("#method summary").click()
        for name in ("suggested-updates", "comparison", "contracts"):
            with tab.expect_download() as download:
                tab.locator(f'a[download="{name}.csv"]').click()
            assert (
                Path(download.value.path()).read_bytes()
                == (site / "records" / f"{name}.csv").read_bytes()
            )
        assert not issues, issues
        print("Passed", width, flush=True)
        ctx.close()
    browser.close()
http.shutdown()
