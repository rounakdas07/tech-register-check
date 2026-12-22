# Tech Register check

[Open the comparison](https://rounakdas07.github.io/tech-register-check/) or [download possible updates](records/suggested-updates.csv).

I compared the GP systems on each [NHS Tech Register](https://nhs-tech.6b.health/register/nhs-pcns) page with NHS England’s [December practice file](https://digital.nhs.uk/data-and-information/publications/statistical/patients-registered-at-a-gp-practice/december-2026). Of the 31 networks with different counts, 22 also differ from November. The other 9 match November. Open any row to see the practices, totals and sources.

The contracts table separates texting services from patient tools using [Contracts Finder](https://data.open-contracting.org/en/publication/128) and [Find a Tender](https://data.open-contracting.org/en/publication/41).

I pulled the data on 21 December 2026. To rebuild from the saved Register counts, use Python 3.11 or later.

```sh
python -m pip install -r requirements.txt
python tools/collect.py
python tools/notices.py
python tools/compare.py
```

Open `index.html`. See [how I checked the data](QUALITY.md) and [how to reproduce it](checks/reproduce.md). The raw page cache stays local.

Independent work by Rounak Das. No affiliation with 6B.
