# Reproducing the December check

Open `index.html` directly to use the saved site. Run the README commands from the root on Linux or macOS to rebuild it. The static page needs no server or API.

## Saved evidence

- `records/register.csv` holds the implementation counts, ODS codes, dates and PCN links pulled on 21 December. The default comparison reads this file without requesting Register pages.
- `tools/collect.py` reuses the practice mapping reader and archive downloads from [NHS Pilot Atlas](https://github.com/rounakdas07/nhs-pilot-atlas). It caches both NHS mapping files and the 2025 and 2026 award archives. Compare the recorded hashes in `records/inputs.json` with the committed file. The publishers can revise their archives.
- `tools/notices.py` searches titles, descriptions and suppliers, then matches the ICB named in the record to the NHS file. It retains the last active or pending supplier award in each compiled process and uses the associated period. A duration is never turned into a date. A proposed award remains labelled as such.
- `tools/opened-notices.txt` records which notice links I could open. It contains no supplier labels. The two service types are assigned by code. A review of any new links is needed before adding them.
- `tools/compare.py` produces the site snapshot and CSVs. Review the full ODS join in `records/comparison.csv` and unmatched codes in `records/coverage.csv`. The system columns run from Register to NHS. Zero means no entry for that product on the page or in the practice file.

## Register access

For a fresh check, first read [robots.txt](https://nhs-tech.6b.health/robots.txt), [About](https://nhs-tech.6b.health/about), [Privacy](https://nhs-tech.6b.health/privacy-policy) and the terms linked from [6B](https://6b.health/). Stop if automated access is prohibited. Check for a published bulk feed before collecting any pages. The [sitemap](https://nhs-tech.6b.health/sitemap.xml) led to the national directory for this run.

The following commands are only needed to collect new source pages. They skip every file already in the local cache. A live collection can differ from this snapshot.

```sh
python tools/register.py --terms-checked
python tools/compare.py --parse
python checks/source_check.py
```

Use the same working directory to resume an interrupted collection. The collector uses a single process lock, identifies Rounak in its user agent and spaces starts by at least one second. It stops on an access refusal. The separate source check reads the structured identifier, raw EHR text, displayed date and both original practice files. Review the printed sample by hand.

## Browser checks

```sh
python -m pip install playwright
python -m playwright install chromium
python checks/browser.py
```

The test serves the page on localhost. It checks six widths, lookup by ODS, the linked Grand Union records, copying, filters, pagination and three downloads. To test a different month, replace the source dates, mapping links, snapshot date, UI wording and fixed coverage checks before publishing.

## Credits

Contains information from NHS England, licenced under the current version of the [Open Government Licence](https://digital.nhs.uk/about-nhs-digital/terms-and-conditions). Procurement records come from the two UK publication archives linked in the README. The Register is published by 6B. Only the factual comparison and links are included. Inter is bundled under its [SIL Open Font Licence](../web/OFL.txt).
