"use strict";
(() => {
  const data = window.REVIEW;
  const $ = (id) => document.getElementById(id);
  const esc = (value) =>
    String(value).replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const comma = (n) => n.toLocaleString("en-GB");
  const date = (s) =>
    s
      ? new Date(s + "T12:00:00Z").toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        })
      : "Not stated";
  const icons = {
    plus: "M5 12h14M12 5v14",
    minus: "M5 12h14",
    down: "M6 9l6 6 6-6",
    left: "M14 6l-6 6 6 6",
    right: "M9 6l6 6-6 6",
    ext: "M6 18 18 6M7 6h11v11",
    download: "M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4",
    filter: "M3 6h4m4 0h10M3 18h10m4 0h4M11 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm6 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
    search: "M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0ZM15.5 15.5 21 21",
    networks: "M9 3h6v6H9zM3 15h6v6H3zm12 0h6v6h-6zM12 9v3m-6 3v-3h12v3",
    compare: "M4 7h16m-4-4 4 4-4 4m4 6H4m4-4-4 4 4 4",
    clinic: "M4 21V5q0-2 2-2h12q2 0 2 2v16H4Zm6 0v-5h4v5m-4-12h4m-2-2v4",
    copy: "M9 9h11v12H9zM5 15H3V3h11v2",
    tick: "M4 12l5 5L20 6",
    link: "M9 15l6-6M7 10l-2 2a5 5 0 0 0 7 7l2-2m3-3 2-2a5 5 0 0 0-7-7l-2 2",
    across: "M4 12h16m-6-6 6 6-6 6",
  };
  const icon = (k) =>
    `<svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
  for (const tag of document.querySelectorAll("[data-ico]")) tag.outerHTML = icon(tag.dataset.ico);
  const link = (url, label, description = "") =>
    `<a href="${esc(url)}" class="textlink" target="_blank" rel="noopener"${description ? ` aria-label="${esc(label + " · " + description)}"` : ""}>${esc(label)} ${icon("ext")}</a>`;
  const systems = ["EMIS", "TPP", "Medicus"];
  const boardName = (r) => r.boards.map((k) => data.boards[k]).join(" / ");
  const same = (a, b) => a.join(" ") === b.join(" ");
  const txt = (counts) =>
    counts
      .map((n, i) => (n ? systems[i] + " " + n : ""))
      .filter(Boolean)
      .join(", ") || "none listed";
  const neat = (s) =>
    s.replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\b(And|Of|The)\b/g, (c) => c.toLowerCase());
  const visibleName = (s) =>
    s === s.toUpperCase()
      ? neat(s.toLowerCase())
          .replace(/\bPcn\b/g, "PCN")
          .replace(/\bGp\b/g, "GP")
          .replace(/\bNhs\b/g, "NHS")
      : s;
  const codeName = (r) => `${r.name} (${r.code})`;
  const time = (r) =>
    !r.date
      ? "Date unknown"
      : r.date > "2026-12-01"
        ? "After 1 Dec"
        : r.date === "2026-12-01"
          ? "On 1 Dec"
          : "Before 1 Dec";
  const status = (r) =>
    !r.nov.length
      ? "No November entry"
      : same(r.nov, r.dec)
        ? "Same NHS counts in November"
        : same(r.nov, r.register)
          ? "Register matches November"
          : "Different from both months";

  const affectedBoards = new Map();
  for (const r of data.rows)
    for (const k of r.boards) affectedBoards.set(k, (affectedBoards.get(k) || 0) + 1);
  const prior = data.hist["Same NHS counts in November"] || 0;
  const recent = data.sections["probably timing"] || 0;
  $("headline").innerHTML =
    "<em>" +
    comma(data.matched) +
    "</em> of <em>" +
    comma(data.total) +
    "</em> PCNs on the NHS Tech Register match NHS England's December GP system file.";
  $("context").innerHTML =
    "<strong>" +
    prior +
    "</strong> differ in both the November and December NHS files and are worth a check. <strong>" +
    recent +
    "</strong> more changed during November and will likely be picked up by the next refresh.";
  const metric = (name, value, detail, ico) =>
    `<article class="metric"><div><span>${name}</span><b>${comma(value)}</b><small>${esc(detail)}</small></div><i>${icon(ico)}</i></article>`;
  $("metrics").innerHTML = [
    metric(
      "PCNs compared",
      data.total,
      `${comma(data.compared_practices)} practices grouped by PCN code`,
      "networks",
    ),
    metric("PCNs that differ", data.flagged, `${data.presence} with a system in one source only`, "compare"),
    metric(
      "Practices with a different system",
      data.positive_changes,
      `Estimate from positive count changes`,
      "clinic",
    ),
  ].join("");
  const top = [...affectedBoards]
    .sort(([a, x], [b, y]) => y - x || data.boards[a].localeCompare(data.boards[b]))
    .slice(0, 5);
  $("bars").innerHTML = top
    .map(
      ([
        code,
        num,
      ]) => `<button data-icb="${code}" aria-controls="updates" title="Filter by ${esc(data.boards[code])}">
    <span>${esc(data.boards[code])}</span> <i><b style="width:${(num / top[0][1]) * 100}%"></b></i> <strong>${num}<span class="sr"> PCNs</span></strong></button>`,
    )
    .join("");
  const twins = data.rows
    .filter((r) => r.name === "Grand Union PCN")
    .sort((a, b) => b.register[1] - a.register[1]);
  const pair =
    twins.length === 2 &&
    twins[0].register[1] === twins[1].dec[1] &&
    twins[0].register[1] > 0 &&
    !twins[1].register[1] &&
    !twins[0].dec[1];
  const boardSelect = $("board"),
    query = $("search"),
    inputBox = $("updates");
  const shortBoard = (key) => data.boards[key].replace(" and ", " & ");
  if (pair) {
    $("example").innerHTML =
      `<div class="paneltop"><h2>Grand Union PCN · two ODS codes</h2><button class="textlink" id="both">View both ${icon("across")}</button></div>
      <p>Five TPP entries sit under different codes.</p>
      <div class="pair"><span>PCN code · ICB</span><span>Register</span><span>NHS England</span>
      ${twins.map((r) => `<a href="#${r.code}"><b>${r.code}</b> ${esc(shortBoard(r.boards[0]))}</a><strong>${r.register[1]} TPP</strong><strong>${r.dec[1]} TPP</strong>`).join("")}</div>`;
    $("both").onclick = () => choose("", "Grand Union");
  } else {
    $("example").innerHTML = `<h2>When the pages were updated</h2>${Object.entries(data.dates)
      .map(([t, n]) => `<p>${esc(t)} · ${n} PCNs</p>`)
      .join("")}`;
  }
  const icbs = Object.keys(data.boards).sort((a, b) => data.boards[a].localeCompare(data.boards[b]));
  icbs.forEach((k) => boardSelect.add(new Option(data.boards[k], k)));
  const SIZE = 7,
    CONTRACT_SIZE = 5;
  let pages = [0, 0],
    noticePage = 0,
    opened = null;
  function pager(el, n, p, size, fn, label, context = label) {
    if (n === 0) {
      el.hidden = true;
      el.innerHTML = "";
      return;
    }
    el.hidden = false;
    const first = p * size + 1,
      last = Math.min(n, (p + 1) * size);
    el.innerHTML = `<span>${first}–${last} of ${n} ${label}</span>${n > size ? `<div><button aria-label="Previous ${context}" ${p ? "" : "disabled"}>${icon("left")}</button><span>${p + 1} / ${Math.ceil(n / size)}</span><button aria-label="Next ${context}" ${last >= n ? "disabled" : ""}>${icon("right")}</button></div>` : ""}`;
    el.querySelectorAll("button").forEach((b, i) => (b.onclick = () => fn(p + (i ? 1 : -1))));
  }
  const change = (r, i) => r.register[i] !== r.dec[i];
  function counts(r, origin) {
    const a = r[origin],
      b = origin === "register" ? "Register" : "NHS England",
      href = origin === "register" ? r.url : data.sources.map;
    return `<td class="mix"><a target="_blank" rel="noopener" href="${esc(href)}" title="Open ${b} source"><span class="mobile">${b}</span> <span class="products">${systems.map((s, i) => (r.register[i] || r.dec[i] ? `<span class="${change(r, i) ? "changed" : ""}">${s} <b>${a[i]}</b></span>` : "")).join(" ")}</span>${icon("ext")}<span class="sr"> Open ${b} for ${esc(codeName(r))}</span></a></td>`;
  }
  function detail(r) {
    const lines = r.practices
      .map(
        ([id, name, a, b]) =>
          `<tr><td>${esc(visibleName(name))} <code>${esc(id)}</code></td><td>${esc(a || "Not listed")}</td><td class="${a !== b ? "changed" : ""}">${esc(b || "Not listed")}</td></tr>`,
      )
      .join("");
    return `<div class="detail"><div class="explain">
      <h3>${esc(status(r))}</h3>
      <p>Register (${date(r.date)})<b>${esc(txt(r.register))}</b></p>
      <p>NHS England, 1 Dec<b>${esc(txt(r.dec))}</b></p>
      <p>NHS England, 1 Nov<b>${esc(r.nov.length ? txt(r.nov) : "No entry")}</b></p>
      <div class="evidence">${link(r.url, "Register")}${link(data.sources.map, "December")}${link(data.sources.nov, "November")}</div>
      <div class="actions"><button data-copy="note">${icon("copy")}Copy update note</button><button data-copy="url">${icon("link")}Copy link</button></div>
      </div><div class="practicebox"><h3>NHS England practice records</h3><table><thead><tr><th>Practice · ODS</th><th>1 Nov</th><th>1 Dec</th></tr></thead><tbody>${lines}</tbody></table></div></div>`;
  }
  async function copy(button, r) {
    const u = new URL(location.href);
    u.hash = r.code;
    const href =
      u.protocol === "file:" ? "https://rounakdas07.github.io/tech-register-check/#" + r.code : u.href;
    const text =
      button.dataset.copy === "url"
        ? href
        : [
            `Possible update for ${codeName(r)} · ${boardName(r)}`,
            `NHS Tech Register (${date(r.date)}) — ${txt(r.register)}.`,
            `NHS England (1 December 2026) — ${txt(r.dec)}.`,
            r.nov.length ? `NHS England (1 November 2026) — ${txt(r.nov)}.` : "",
            r.url,
            data.sources.map,
            href,
          ]
            .filter(Boolean)
            .join("\n");
    const original = button.innerHTML;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const box = document.createElement("textarea");
      box.value = text;
      box.readOnly = true;
      button.parentElement.after(box);
      box.focus();
      box.select();
      if (!document.execCommand("copy")) return;
      box.remove();
      button.focus();
    }
    button.innerHTML = icon("tick") + "Copied";
    setTimeout(() => (button.innerHTML = original), 1700);
  }
  function matches(r) {
    if (boardSelect.value && !r.boards.includes(boardSelect.value)) return false;
    const q = query.value.trim().toLowerCase();
    const fields = [r.name, r.code, boardName(r), ...r.boards, txt(r.register), txt(r.dec)]
      .join(" ")
      .toLowerCase();
    return q.split(/\s+/).every((word) => fields.includes(word));
  }
  function toggleRow(r) {
    const key = opened === r.code ? null : r.code;
    opened = key;
    replaceHash(key || "updates");
    renderPCNs();
    let el = $("toggle-" + r.code);
    el.focus({ preventScroll: true });
    if (key && el.getBoundingClientRect().top > innerHeight * 0.55)
      $("row-" + r.code).scrollIntoView({ block: "start" });
  }
  const none = (cols, msg) =>
    `<tr><td colspan="${cols}" class="empty">${esc(msg)} <button class="textlink reset">Reset filters</button></td></tr>`;
  const groups = [
    { key: "worth checking", container: "primary", title: "Worth checking", list: "list", pager: "pager" },
    {
      key: "probably timing",
      container: "timing",
      title: "Probably timing",
      list: "timing-list",
      pager: "timing-pager",
    },
  ];
  function renderPCNs() {
    const found = data.rows.filter(matches);
    $("shown").textContent = found.length;
    $("no-pcns").hidden = found.length > 0;
    $("reset").hidden = !boardSelect.value && !query.value;
    const filtered = Boolean(boardSelect.value || query.value.trim());
    for (const [i, g] of groups.entries()) {
      const rows = found.filter((r) => r.section === g.key);
      $(g.container).hidden = rows.length === 0;
      const mendip = rows.some((r) => r.code === "U21951");
      const n = rows.length - Number(mendip);
      $(g.container + "-title").textContent = g.title + " (" + (n || rows.length) + ")";
      if (i === 0) $("special").hidden = !mendip || !n;
      else
        $("timing-label").textContent = filtered
          ? "Register matches November"
          : "changed in November, mostly EMIS to Medicus moves";
      const start = pages[i] * SIZE;
      const slice = rows.slice(start, start + SIZE);
      $(g.list).innerHTML = slice
        .map((r) => {
          const open = opened === r.code;
          return `<tr class="item ${open ? "active" : ""}" id="row-${r.code}">
        <th scope="row"><button id="toggle-${r.code}" aria-expanded="${open}" aria-controls="detail-${r.code}">${esc(r.name)}<code>${r.code}</code></button>${r.code === "U21951" ? '<small class="mendip">Differs from both NHS months</small>' : ""}</th>
        <td class="area">${esc(boardName(r))}</td>${counts(r, "register")}${counts(r, "dec")}
        <td class="date"><span class="mobile">Updated </span>${date(r.date)}${time(r) === "After 1 Dec" ? "<small>After 1 Dec</small>" : ""}</td>
        <td class="expand">${icon("down")}</td>
      </tr><tr class="extra" id="detail-${r.code}" ${open ? "" : "hidden"}><td colspan="6">${open ? detail(r) : ""}</td></tr>`;
        })
        .join("");
      slice.forEach((r) => {
        $("row-" + r.code).onclick = (e) => {
          if (!e.target.closest("a")) toggleRow(r);
        };
        $("detail-" + r.code)
          .querySelectorAll("[data-copy]")
          .forEach((b) => (b.onclick = () => copy(b, r)));
      });

      pager(
        $(g.pager),
        rows.length,
        pages[i],
        SIZE,
        (p) => {
          pages[i] = p;
          opened = null;
          replaceHash("updates");
          renderPCNs();
          $(g.container).scrollIntoView({ block: "start" });
        },
        "PCNs",
        g.key + " PCNs",
      );
    }
    for (const b of document.querySelectorAll("#bars button"))
      b.setAttribute("aria-pressed", b.dataset.icb === boardSelect.value);
    atlas.sync(boardSelect.value);
  }
  function showContracts() {
    const matching = data.contracts.filter((c) => !boardSelect.value || boardSelect.value === c.icb_code);
    $("ncontracts").textContent = matching.length;
    $("notices").innerHTML =
      matching
        .slice(noticePage * CONTRACT_SIZE, (noticePage + 1) * CONTRACT_SIZE)
        .map((c) => {
          const isSMS = c.type.startsWith("SMS");
          const short = c.supplier.startsWith("BRITISH TELECOMMUNICATIONS")
            ? "BT"
            : c.supplier.replace(/ (?:limited|ltd)$/i, "");
          const interval = c.start || c.end ? `${date(c.start)} – ${date(c.end)}` : "Not stated";
          return `<tr><th scope="row">${esc(data.boards[c.icb_code])}</th>
      <td class="supplier" title="${esc(c.supplier)}">${esc(short)}${c.stage === "Proposed award" ? "<small>Proposed award</small>" : ""}</td>
      <td class="kind"><span class="${isSMS ? "sms" : "tool"}">${esc(c.type)}</span></td>
      <td class="term">${interval}</td><td>${link(c.notice, c.notice.endsWith("/PDF") ? "PDF" : "Notice", c.title + " — " + c.source)}</td></tr>`;
        })
        .join("") || none(5, "No checked notices for this ICB.");
    pager(
      $("contractpager"),
      matching.length,
      noticePage,
      CONTRACT_SIZE,
      (p) => {
        noticePage = p;
        showContracts();
        $("contracts").scrollIntoView();
      },
      "notices",
    );
  }
  function replaceHash(hash) {
    if (location.hash !== "#" + hash) history.replaceState(null, "", "#" + hash);
  }
  function refresh() {
    pages = [0, 0];
    noticePage = 0;
    opened = null;
    renderPCNs();
    showContracts();
  }
  function choose(board = "", q = "") {
    boardSelect.value = board;
    query.value = q;
    replaceHash("updates");
    refresh();
    inputBox.scrollIntoView();
  }
  $("bars").onclick = (e) => {
    const el = e.target.closest("button");
    if (el) choose(boardSelect.value === el.dataset.icb ? "" : el.dataset.icb);
  };
  query.oninput = () => {
    pages = [0, 0];
    opened = null;
    renderPCNs();
    replaceHash("updates");
  };
  boardSelect.onchange = () => {
    replaceHash("updates");
    refresh();
  };
  document.addEventListener("click", (e) => {
    if (e.target.closest(".reset, #reset")) choose();
  });
  const atlas = window.drawEngland(
    data,
    affectedBoards,
    (code) => {
      boardSelect.value = code;
      query.value = "";
      refresh();
      if (location.hash) replaceHash("atlas");
    },
    () => {
      replaceHash("updates");
      inputBox.scrollIntoView({ block: "start" });
    },
  );
  const earlier = data.dates["Before 1 Dec"] || 0;
  const timing =
    earlier === data.flagged
      ? "All the differing pages predate 1 December."
      : Object.entries(data.dates)
          .map(([k, n]) => `${n} ${k.toLowerCase()}`)
          .join(" · ") + ".";
  $("notes").innerHTML =
    `<p>On 21 December 2026 I matched ${comma(data.total)} primary care networks by ODS code. I compared EMIS, TPP SystmOne and Medicus implementations on each ${link(data.sources.register, "Register")} page with practices in the ${link(data.sources.map, "1 December file")}.</p>
  <p>${data.presence} PCNs list a system in just one source. ${data.flagged - data.presence} list the same systems with different totals. ${timing} The ${link(data.sources.nov, "1 November file")} gives context only.</p>
  <p>The Register differs from both NHS months in ${data.sections["worth checking"]} PCNs. NHS counts stayed the same in ${prior}. Mendip also differs, although its NHS counts changed between months. The other ${recent} match the November file. Only 6B can confirm refresh timing.</p>
  <p>For each supplier in each PCN, I subtracted the Register count from December’s NHS count and added only the increases. This gives ${data.positive_changes} across ${data.practices} practices in the flagged networks. A network membership change can affect this estimate.</p>
  <p>The map uses ${link(data.sources.shape, "ONS boundaries, April 2026")}. Each dot counts all PCNs with a difference in that ICB. Lines connect nearby dots for display. Contains ONS data and Ordnance Survey data © Crown copyright and database right 2026.</p>
  <p>${data.unallocated} practices were unallocated. ${data.coverage.map((u) => esc(visibleName(u[1])) + " (" + esc(u[0]) + ") appeared in the " + (u[2] === "NHS only" ? "NHS file only" : "Register only") + ".").join(" ")}</p>
  <p>Notices come from 2025 and 2026 ${link(data.sources.fts, "Find a Tender")} and ${link(data.sources.cf, "Contracts Finder")} records. I kept entries with a named ICB, a supplier and a notice I could open.</p>
  <p>Contains information from NHS England, licenced under the current version of the <a class="textlink" href="https://digital.nhs.uk/about-nhs-digital/terms-and-conditions">Open Government Licence</a>.</p>
  <div class="evidence">${link("https://github.com/rounakdas07/tech-register-check/blob/main/QUALITY.md", "Quality checks")}<a class="textlink" download="comparison.csv" href="records/comparison.csv">Full comparison CSV ${icon("download")}</a></div>`;
  function route() {
    const code = location.hash.slice(1),
      pos = data.rows.findIndex((r) => r.code === code);
    if (pos >= 0) {
      query.value = "";
      boardSelect.value = "";
      pages = [0, 0];
      const ix = groups.findIndex((g) => g.key === data.rows[pos].section);
      pages[ix] = Math.floor(
        data.rows.filter((r) => r.section === groups[ix].key).findIndex((r) => r.code === code) / SIZE,
      );
      noticePage = 0;
      opened = code;
      renderPCNs();
      showContracts();
      requestAnimationFrame(() => $("row-" + code).scrollIntoView());
    }
    if (code === "method") document.querySelector("#method details").open = true;
    if (code === "contracts") $("contracts").open = true;
    if (code === "method" || code === "contracts") requestAnimationFrame(() => $(code).scrollIntoView());
  }
  for (const a of document.querySelectorAll("nav a"))
    a.addEventListener("click", () => {
      if (a.hash === "#contracts") $("contracts").open = true;
      if (a.hash === "#method") document.querySelector("#method details").open = true;
    });
  refresh();
  route();
  window.addEventListener("hashchange", route);
})();
