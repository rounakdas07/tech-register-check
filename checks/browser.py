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


def contrast(page):
    """Check rendered text styles, allowing for the brightest parts of gradients."""
    combos = page.evaluate("""() => {
      const pairs = new Set();
      const backdrop = (el) => {
        for (let b=el; b; b=b.parentElement) {
          const rule=getComputedStyle(b);
          if(b.matches('#atlas')) return 'rgb(13, 70, 96)';
          if(b===document.body) return 'rgb(255, 255, 255)';
          if(!rule.backgroundColor.startsWith('rgba(')) return rule.backgroundColor;
        }
      };
      for (const el of document.querySelectorAll('body *')) {
        if (!el.checkVisibility() || el.closest('.sr,svg,option,script')) continue;
        const hasText=Array.from(el.childNodes).some(n=>n.nodeType===3 && n.nodeValue.trim().length);
        if(hasText || el.matches('select,input'))
           pairs.add(getComputedStyle(el).color + '|' + backdrop(el));
        if(el.matches('input'))
           pairs.add(getComputedStyle(el,'::placeholder').color + '|' + backdrop(el));
      }
      return Array.from(pairs);
    }""")

    def luminance(color):
        assert color.startswith("rgb("), color
        channels = [int(c) / 255 for c in color[4:-1].split(",")]
        linear = [
            v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
            for v in channels
        ]
        return sum(w * v for w, v in zip((0.2126, 0.7152, 0.0722), linear))

    values = []
    for pair in combos:
        low, high = sorted(map(luminance, pair.split("|")))
        values.append(((high + 0.05) / (low + 0.05), pair))
    ratio, pair = min(values)
    print("Contrast", len(values), "pairs, minimum", round(ratio, 2), pair)
    assert ratio >= 4.5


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

    def check_width(width):
        ctx = browser.new_context(
            viewport={"width": width, "height": 850},
            has_touch=width <= 720,
            is_mobile=width <= 720,
            permissions=["clipboard-write", "clipboard-read"],
        )
        tab = ctx.new_page()
        tab.set_default_timeout(2800)
        issues = []
        tab.on("pageerror", lambda e: issues.append(str(e)))
        tab.on("response", lambda r: issues.append(r.url) if r.status >= 400 else None)
        tab.goto(url)
        tab.evaluate("document.fonts.ready")

        def fits():
            assert tab.evaluate("document.documentElement.scrollWidth") <= width
            assert tab.evaluate("""() => {
              const f = document.querySelector('#mapframe').getBoundingClientRect();
              return Array.from(document.querySelectorAll('.callout')).every(b => {
                 const r = b.getBoundingClientRect();
                 return r.left >= f.left - 0.5 && r.right <= f.right + 0.5;
              });
            }"""), ("callouts", width)

        def accessible(state):
            if width in (390, 1440):
                contrast(tab)
            if not os.environ.get("AXE") or width not in (390, 1440):
                return
            if not tab.evaluate("Boolean(window.axe)"):
                tab.add_script_tag(path=os.environ["AXE"])
            results = tab.evaluate("""async()=> {
              const r = await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
              return {issues:r.violations.map(v=>[v.id,v.nodes.slice(0,5).map(n=>n.target),v.nodes[0].failureSummary]),
                contrast:r.passes.filter(v=>v.id==='color-contrast').map(v=>v.nodes.length)};
            }""")
            print("axe", width, state, results)
            assert not results["issues"] and results["contrast"]

        def check_selected(k):
            subset = [r for r in changes if k in r["icb_code"].split(" / ")]
            assert tab.locator("#board").input_value() == k, (
                width,
                k,
                tab.locator("#board").input_value(),
            )
            assert int(tab.locator("#shown").text_content().split()[0]) == len(subset)
            assert int(tab.locator("#ncontracts").text_content()) == sum(
                k == r["icb_code"] for r in contracts
            )
            assert tab.locator(".item code").all_text_contents() == [
                r["ods"] for r in subset
            ]
            if subset:
                assert (
                    tab.locator(".pin[aria-pressed=true]").get_attribute("data-code")
                    == k
                )
                assert (
                    tab.locator("#mapnote strong").text_content() == subset[0]["icb"]
                ), (k, tab.locator("#mapnote").inner_text(), subset[0]["icb"])
                assert f"View {len(subset)} PCN" in tab.locator("#mapnote").inner_text()
            else:
                assert tab.locator("#no-pcns").is_visible()

        def press(loc):
            if width <= 720:
                loc.tap()
            else:
                loc.click()

        assert tab.locator(".brief .label").all_text_contents() == [
            "The problem",
            "What I did",
        ]
        assert "31 GP networks" in tab.locator("h1").inner_text()
        assert tab.locator("#context span").all_text_contents() == ["1,298", "22", "9"]
        assert tab.locator("#groups span").all_text_contents() == ["31", "22", "9"]
        assert not tab.get_by_text("Loading", exact=False).count()
        assert not tab.locator("details[open], .pin").count()
        assert not tab.locator('path[d="undefined"]').count()
        assert tab.locator("#list .item code").all_text_contents()[:3] == [
            "U41025",
            "U09187",
            "U21951",
        ]
        assert (
            tab.locator("#contracts summary").inner_text().strip()
            == "Patient messaging contracts (extra)"
        )
        assert tab.locator("#row-U41025").bounding_box()["y"] < 740
        assert tab.locator("#download").bounding_box()["y"] < 540
        assert tab.locator("#row-U41025 .nhs .mobile").is_visible() == (width <= 760)
        fits()
        accessible("initial")
        # Check each visible number and supplier in the order people see them.
        expected = {}
        for r in changes:
            expected[r["ods"]] = [
                [name, r["register_" + supplier], r["dec_" + supplier]]
                for name, supplier in [
                    ("EMIS", "emis"),
                    ("TPP SystmOne", "tpp"),
                    ("Medicus", "medicus"),
                ]
                if r["register_" + supplier] != r["dec_" + supplier]
            ]
        for section in ("worth checking", "probably timing", ""):
            press(tab.locator(f'#groups button[data-group="{section}"]'))
            seen = []
            while True:
                visible = tab.locator(".item").evaluate_all("""els=>els.map(row=>{
                  const values=selector=>Array.from(row.querySelectorAll(selector+" > span:not(.mobile)"),s=>s.lastChild.nodeValue);
                  const a=values(".count:not(.nhs)"), b=values(".nhs");
                  return [row.querySelector("code").textContent,values(".product").map((name,i)=>[name,a[i],b[i]])];
                })""")
                for code, cells in visible:
                    assert cells == expected[code], (code, cells)
                    seen.append(code)
                fits()
                forward = tab.locator("#pager button").last
                if not forward.count() or forward.is_disabled():
                    break
                press(forward)
            assert seen == [
                r["ods"] for r in changes if not section or r["section"] == section
            ]

        press(tab.locator('#groups button[data-group=""]'))
        press(tab.locator("#toggle-U21951"))
        assert (
            "differs from both NHS months"
            in tab.locator("#detail-U21951 .finding").inner_text()
        )
        assert tab.locator("#detail-U21951 .practicebox thead").is_visible()
        assert tab.locator("#detail-U21951 .evidence a").count() == 3
        fits()
        tab.locator("#search").fill("Grand Union")
        assert tab.locator(".item code").all_text_contents() == ["U41025", "U09187"]
        tab.locator("#toggle-U41025").press("Enter")
        assert (
            tab.locator("#detail-U41025 .finding a").get_attribute("href") == "#U09187"
        )
        fits()
        tab.locator('[data-copy="note"]').click()
        text = tab.evaluate("navigator.clipboard.readText()")
        assert "U41025" in text and "TPP 5" in text and "1 December 2026" in text
        tab.locator('[data-copy="url"]').click()
        assert tab.evaluate("navigator.clipboard.readText()") == url + "#U41025"
        tab.reload()
        assert tab.locator("#detail-U41025").is_visible()
        tab.locator("#detail-U41025 .finding a").click()
        tab.locator("#detail-U09187").wait_for(state="visible")
        tab.locator("#search").fill("U09187")
        assert tab.locator(".item code").all_text_contents() == ["U09187"]
        tab.locator("#search").fill("no such record")
        assert tab.locator("#no-pcns").is_visible()
        press(tab.locator("#reset"))
        press(tab.locator("#locations summary"))
        tab.locator(".pin").first.wait_for(state="visible")
        assert tab.locator(".region").count() == 36
        assert tab.locator(".node.focuspcn").count() == 2
        assert tab.evaluate("""()=> Object.entries(REVIEW.areas).every(([k,[d,x,y]])=>
          document.querySelector('#area-'+k).isPointInFill(new DOMPoint(x,y)))""")
        fits()
        if width in (320, 390, 1440):
            keys = tab.locator(".pin").evaluate_all("els=>els.map(e=>e.dataset.code)")
            assert len(keys) == 19 and set(keys) == {r["icb_code"] for r in changes}
            tab.locator("#atlas").scroll_into_view_if_needed()
            for k in keys:
                pin = tab.locator(f'.pin[data-code="{k}"]')
                if width > 720:
                    pin.hover()
                    assert tab.locator("#mapnote strong").text_content() == next(
                        r["icb"] for r in changes if r["icb_code"] == k
                    )
                press(pin)
                check_selected(k)
                if k == "S1Y5D":
                    accessible("selected")
                press(tab.locator(".dismiss"))
                assert tab.locator("#shown").text_content() == "31 networks"
            for k in ["S1Y5D", "QPM"]:
                press(tab.locator(".label-" + k))
                check_selected(k)
                press(tab.locator(".dismiss"))
            pin = tab.locator('.pin[data-code="QPM"]')
            pin.press("Enter")
            check_selected("QPM")
            pin.press("Escape")
            assert tab.locator("#board").input_value() == ""
            for _ in range(2):
                press(tab.locator("#zoomIn"))
            assert tab.locator("#zoomIn").is_disabled()
            assert tab.locator("#mapframe").evaluate(
                "e=>e.scrollWidth >= 3.9*e.clientWidth"
            )
            for k in ("QMF", "QKK", "QWE", "Z9B2Z"):
                press(tab.locator(f'.pin[data-code="{k}"]'))
                check_selected(k)
                press(tab.locator(".dismiss"))
            for _ in range(2):
                press(tab.locator("#zoomOut"))
            assert tab.locator("#zoomOut").is_disabled()
            press(tab.locator(".label-QPM"))
            press(tab.locator("#mapnote button:not(.dismiss)"))
            assert tab.evaluate("""()=> {
                const u = document.querySelector('#updates').getBoundingClientRect();
                const row = document.querySelector('#row-U09187').getBoundingClientRect();
                const atBottom = scrollY+innerHeight >= document.documentElement.scrollHeight-1;
                return (u.top<90 || atBottom) && row.top>0 && row.bottom<=innerHeight;
            }"""), (width, tab.url, tab.locator("#updates").bounding_box())
            check_selected("QPM")
            tab.locator("#reset").click()
            if width in (390, 1440):
                for k in tab.locator("#board option").evaluate_all(
                    "els=>els.map(e=>e.value).filter(Boolean)"
                ):
                    tab.locator("#board").select_option(k)
                    check_selected(k)
                tab.locator("#board").select_option("")
        press(tab.locator("#bars button").first)
        check_selected(tab.locator("#board").input_value())
        tab.locator("#board").select_option("")
        press(tab.locator("#locations summary"))
        tab.locator("#contracts summary").click()
        assert tab.locator("#notices").is_visible()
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
        tab.locator("#list .item button").first.click()
        fits()
        accessible("expanded")
        for name in ("suggested-updates", "comparison", "contracts"):
            with tab.expect_download() as download:
                tab.locator(f'a[download="{name}.csv"]').click()
            assert (
                Path(download.value.path()).read_bytes()
                == (site / "records" / f"{name}.csv").read_bytes()
            )
        tab.goto(url + "#" + changes[-1]["ods"])
        tab.locator("#detail-" + changes[-1]["ods"]).wait_for(state="visible")
        tab.locator("#contracts summary").click()
        assert not tab.locator("#contracts").evaluate("e=>e.open")
        tab.goto("about:blank")
        tab.goto(url + "#contracts")
        tab.locator("#notices").wait_for(state="visible")
        for fragment, selector in [("method", "#notes"), ("atlas", ".pin")]:
            tab.goto("about:blank")
            tab.goto(url + "#" + fragment)
            tab.locator(selector).first.wait_for(state="visible")
        assert not issues, issues
        print("Passed", width, flush=True)
        ctx.close()

    for viewport in (1440, 390, 320, 720, 768, 1024):
        check_width(viewport)
    browser.close()
http.shutdown()
