# Tech Register check · 21 December 2026

**1,267 of 1,298 PCNs on the NHS Tech Register match NHS England's December GP system file.** All 31 Register pages that differ predate 1 December.

| Review list | PCNs | What I checked |
| --- | ---: | --- |
| Worth checking | 21 | The two NHS months agree with each other and differ from the Register. Both Grand Union codes come first. |
| Plus Mendip | 1 | The Register differs from both months, and the NHS counts changed too. Mendip sits with the first group. |
| Probably timing | 9 | The Register matches November and differs from December. |

The [download](records/suggested-updates.csv) has 31 distinct ODS codes. Its `section` column marks 22 rows as `worth checking` including Mendip, and 9 as `probably timing`. The first heading shows 21 and a separate **+ Mendip** link so the two cases are easy to distinguish.

## Two networks with the same name

The Register lists two EMIS and five TPP implementations for [Grand Union U41025](https://nhs-tech.6b.health/pcns/442/grand-union-pcn) in Central East. It explicitly lists zero EHR products for [Grand Union U09187](https://nhs-tech.6b.health/pcns/443/grand-union-pcn) in Northamptonshire. Both NHS files put the two EMIS practices under U41025 and five TPP practices under U09187. Matching on the name alone would hide this difference. The two codes are worth checking together.

## Coverage

- The [Register directory](https://nhs-tech.6b.health/register/nhs-pcns) listed 1,299 rows. One was the unallocated group U. All 1,298 remaining pages had a matching ODS code and readable EHR section.
- The [1 December snapshot](https://digital.nhs.uk/data-and-information/publications/statistical/patients-registered-at-a-gp-practice/december-2026) contained 6,119 distinct practice codes. There were 52 unallocated practices and one NHS-only network, Marlow Medical Group PCN (U96190, K82023). Neither entered the comparison.
- 6,066 practices entered the comparison. The 31 PCNs with differences contain 158 NHS practices across 19 ICBs.
- Coast and Country PCN (U41591) spans two boards. I grouped all its practices by PCN code once. The Register name was never a join key.

## Practices with a different system

The card shows **26**. For each PCN and supplier, I subtracted the Register count from the December NHS count. I added only the positive differences. Across 18 PCNs, the increases were 16 for TPP and 10 for Medicus. In Grand Union, the five extra TPP entries under U09187 count once. The decrease under U41025 adds zero.

This estimates the size of the difference. A practice can move between PCN codes without changing its system. Register totals alone cannot identify individual switches.

## Flag rules

I read the EHR section only. Enlivio Health EMIS maps to EMIS, TPP SystmOne to TPP and Doctolib Medicus to Medicus. I checked the number of products declared on each page. A supplier with no listed implementation counts as zero. I counted one supplier per NHS practice.

| Check | PCNs |
| --- | ---: |
| Same supplier counts | 1,267 |
| At least one system in just one source | 13 |
| Same systems with different counts | 18 |
| All possible updates | 31 |
| Updated after 1 December and differs | 0 |
| Updated on 1 December and differs | 0 |
| Updated before 1 December and differs | 31 |
| No page date and differs | 0 |

Every flag has at least one changed count, including changes to or from zero. 26 involve a change in a supplier listed on both sides. 8 of those also have a supplier listed on only one side. I count each PCN once.

Of the 31 flagged pages, 26 show 7 Nov 2026, 3 show 21 Oct 2026, 2 show 21 Aug 2026. The dates apply to whole pages. [6B explains](https://nhs-tech.6b.health/about) that old and new systems can overlap.

I used the [1 November file](https://digital.nhs.uk/data-and-information/publications/statistical/patients-registered-at-a-gp-practice/november-2026) (6,122 practices) as a second reference. Only December determines inclusion.

For [Mendip U21951](https://rounakdas07.github.io/tech-register-check/#U21951), the Register lists five EMIS entries. NHS England lists three EMIS and two Medicus in November, then one EMIS and four Medicus in December.

I matched NHS practice codes across the nine timing cases. Five practices moved from EMIS to Medicus and two from EMIS to TPP. Healthier West Wirral and Viaduct Care each listed one fewer practice in December. The next Register refresh date is unknown.

## 15 source checks

I took a random sample without replacement from the sorted flagged codes, using seed 20261221. I read the original EHR labels, implementation totals, page code and update date alongside the individual supplier entries in the December mapping. All 15 matched the output. The last column identifies the first flag rule that applied.

| PCN and Register source | ODS | Updated | Register | NHS December | Rule |
| --- | --- | --- | --- | --- | --- |
| [Richmondshire PCN](https://nhs-tech.6b.health/pcns/870/richmondshire-pcn) | U03298 | 21 Oct 2026 | TPP 8 | TPP 7 | Count |
| [Wantage PCN](https://nhs-tech.6b.health/pcns/1189/wantage-pcn) | U75375 | 7 Nov 2026 | EMIS 2 | EMIS 1, Medicus 1 | System |
| [Fairlop PCN](https://nhs-tech.6b.health/pcns/389/fairlop-pcn) | U03653 | 7 Nov 2026 | EMIS 8 | EMIS 7 | Count |
| [East Waverley PCN](https://nhs-tech.6b.health/pcns/367/east-waverley-pcn) | U94184 | 7 Nov 2026 | EMIS 5 | EMIS 4, Medicus 1 | System |
| [Grand Union PCN](https://nhs-tech.6b.health/pcns/442/grand-union-pcn) | U41025 | 7 Nov 2026 | EMIS 2, TPP 5 | EMIS 2 | System |
| [Greenwich West PCN](https://nhs-tech.6b.health/pcns/459/greenwich-west-pcn) | U46593 | 7 Nov 2026 | EMIS 4 | EMIS 3, Medicus 1 | System |
| [The Chalfonts PCN](https://nhs-tech.6b.health/pcns/1097/the-chalfonts-pcn) | U92384 | 7 Nov 2026 | EMIS 3 | EMIS 2, Medicus 1 | System |
| [Barrow Together PCN](https://nhs-tech.6b.health/pcns/80/barrow-together-pcn) | U17992 | 7 Nov 2026 | EMIS 7, Medicus 1 | EMIS 6, Medicus 1 | Count |
| [Sapa 5 PCN](https://nhs-tech.6b.health/pcns/902/sapa-5-pcn) | U79313 | 7 Nov 2026 | EMIS 3, TPP 3 | EMIS 2, TPP 4 | Count |
| [Grand Union PCN](https://nhs-tech.6b.health/pcns/443/grand-union-pcn) | U09187 | 21 Aug 2026 | None listed | TPP 5 | System |
| [North Norfolk 1 PCN](https://nhs-tech.6b.health/pcns/757/north-norfolk-1-pcn) | U94681 | 7 Nov 2026 | EMIS 1, TPP 2 | TPP 2, Medicus 1 | System |
| [West-Hill Health PCN](https://nhs-tech.6b.health/pcns/1239/west-hill-health-pcn) | U14482 | 21 Aug 2026 | TPP 10 | TPP 9 | Count |
| [Foundry PCN](https://nhs-tech.6b.health/pcns/414/foundry-pcn) | U20350 | 7 Nov 2026 | EMIS 1, TPP 6 | TPP 7 | System |
| [North Colchester PCN](https://nhs-tech.6b.health/pcns/731/north-colchester-pcn) | U46417 | 7 Nov 2026 | EMIS 2, TPP 5 | EMIS 2, TPP 4 | Count |
| [Frome PCN](https://nhs-tech.6b.health/pcns/418/frome-pcn) | U84175 | 7 Nov 2026 | EMIS 1 | Medicus 1 | System |

The separate source reader also checked the structured ODS identifier, URL, date and all three supplier counts against the original pages and both NHS files for all 1,298 rows. It made no web requests.

## Register access

[Robots](https://nhs-tech.6b.health/robots.txt) allowed all paths. I reviewed [About](https://nhs-tech.6b.health/about), the [privacy policy](https://nhs-tech.6b.health/privacy-policy) and the [terms linked by 6B](https://docs.google.com/document/d/1sgPxm21BE9yzD7upum1bslW7IWyExiZ8/edit?tab=t.0). I found no ban on automated access in those materials. The linked terms covered client services. I found no separate Register terms in its footer.

The [sitemap](https://nhs-tech.6b.health/sitemap.xml) led to the directory. I found no published bulk source with EHR counts and dates. I reused the cached Leigh page and fetched the other 1,297 PCN pages with an identifying user agent, spacing requests by at least one second. I cached the pages locally and visited no individual practice pages for this comparison.

## Messaging and triage

I searched 204,718 compiled processes in the 2025 and 2026 [Contracts Finder](https://data.open-contracting.org/en/publication/128) and [Find a Tender](https://data.open-contracting.org/en/publication/41) archives. The latest records in the extracts were dated 2 December and 17 December respectively.

The search covered messaging, SMS, online consultation, triage, Accurx, telephony, document management, digital access and named platforms. Of 153 candidate processes with a supplier, 45 lacked a single current ICB match and 81 fell outside the two types. I excluded 13 more because I could not confirm their notice links.

I kept 14 records across 11 ICBs. Six cover SMS transport. Eight cover patient tools, including one proposed Huma award for Dorset. Dates come from award or contract period fields. Kent and Medway’s Anima notice supplied a duration without start and end dates. Notices alone cannot confirm local use.

## Map and browser checks

I joined the [April 2026 ONS boundaries](https://www.data.gov.uk/dataset/93789291-7f03-4849-8fb6-97e0b22f3e87/integrated-care-boards-april-2026-boundaries-en-bgc) to all 36 ICBs by code. All 36 marker positions fell inside their own boundaries. The map shows 19 dots, one per ICB with a difference. Size counts both sections. The two brighter rings mark the boards containing the Grand Union PCNs. The lines just connect nearby dots.

- Chromium passed at 320, 390, 720, 768, 1,024 and 1,440 pixels. I tested every dot at 320, 390 and 1,440 pixels, including touch input on the two phone widths. All 36 ICB filter choices returned the expected PCNs and contract counts at 390 and 1,440 pixels.
- I checked zoom, keyboard selection, both Grand Union labels, the Mendip link, search, copied notes, direct links, both lists, the closed contracts section and all 14 notices. All three downloaded CSVs matched the saved files byte for byte.
- At 390 and 1,440 pixels I ran axe-core 4.14.1 and checked rendered text colours against their backgrounds. The lowest tested text contrast was **6.99 to 1** across the initial, selected and expanded views. It passed the [WCAG AA text contrast check](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html). These automated checks cover part of WCAG.

[See all published notices and dates](records/contracts.csv) · [Reproduce the check](checks/reproduce.md)
