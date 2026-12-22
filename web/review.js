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
    search: "M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0ZM15.5 15.5 21 21",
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
  const affectedBoards = new Map();
  for (const r of data.rows)
    for (const k of r.boards) affectedBoards.set(k, (affectedBoards.get(k) || 0) + 1);
  const prior = data.hist["Same NHS counts in November"] || 0;
  const recent = data.sections["probably timing"] || 0;
  const first = data.sections["worth checking"];
  $("different").textContent = comma(data.flagged);
  $("total").textContent = comma(data.total);
  $("first-count").textContent = comma(first);
  $("recent-count").textContent = comma(recent);
  $("download").querySelector("span").textContent = `Download all ${data.flagged} records (CSV)`;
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
  const icbs = Object.keys(data.boards).sort((a, b) => data.boards[a].localeCompare(data.boards[b]));
  icbs.forEach((k) => boardSelect.add(new Option(data.boards[k], k)));
  const SIZE = 7,
    CONTRACT_SIZE = 5;
  let page = 0,
    group = "",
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
  // Surface just the differing counts. The whole source breakdown stays in the evidence.
  function row(r) {
    const open = opened === r.code;
    const ix = systems.map((_, i) => i).filter((i) => r.dec[i] !== r.register[i]);
    const stack = (fn) => ix.map((i) => `<span>${fn(i)}</span>`).join(" ");
    const product = (i) => (systems[i] === "TPP" ? "TPP SystmOne" : systems[i]);
    const figures = (side) => stack((i) => `<span class="sr">${product(i)} </span>${r[side][i]}`);
    return `<tr id="row-${r.code}" class="item${open ? " active" : ""}">
      <th scope="row"><button type="button" id="toggle-${r.code}" aria-expanded="${open}" aria-controls="detail-${r.code}">${esc(r.name)}<span class="sub"><code>${r.code}</code> · ${esc(boardName(r))}</span></button></th>
      <td class="product"><span class="mobile" aria-hidden="true">GP software</span>${stack(product)}</td>
      <td class="count"><span class="mobile" aria-hidden="true">6B Register</span>${figures("register")}</td>
      <td class="count nhs"><span class="mobile" aria-hidden="true">NHS England</span>${figures("dec")}</td>
      <td class="date"><span class="mobile" aria-hidden="true">Register updated </span>${date(r.date)}</td>
      <td class="expand">${icon("down")}</td></tr>
      <tr class="extra" id="detail-${r.code}" ${open ? "" : "hidden"}><td colspan="6">${open ? detail(r) : ""}</td></tr>`;
  }
  function insight(r) {
    if (pair && twins.includes(r)) {
      const other = twins.find((t) => t !== r);
      return `Two networks share this name. The Register lists five TPP practices under Central East. Both NHS files list five under Northamptonshire. <a class="textlink" href="#${other.code}">See ${other.code} ${icon("across")}</a>`;
    }
    if (r.code === "U21951")
      return "Mendip differs from both NHS months. Its NHS counts also changed between November and December.";
    if (r.section === "probably timing")
      return "The Register matches November. The NHS counts changed by December, so the difference may reflect timing.";
    return "The NHS counts were the same in November and December. The Register differs from both files.";
  }
  function detail(r) {
    const lines = r.practices
      .map(
        ([id, name, a, b]) =>
          `<tr><td>${esc(visibleName(name))} <code>${esc(id)}</code></td><td>${esc(a || "Not listed")}</td><td class="${a !== b ? "changed" : ""}">${esc(b || "Not listed")}</td></tr>`,
      )
      .join("");
    return `<div class="evidence-row"><p class="finding">${insight(r)}</p><div class="detail"><div class="explain">
      <h3>Full system counts</h3>
      <p>Register (${date(r.date)})<b>${esc(txt(r.register))}</b></p>
      <p>NHS England, 1 Dec<b>${esc(txt(r.dec))}</b></p>
      <p>NHS England, 1 Nov<b>${esc(r.nov.length ? txt(r.nov) : "No entry")}</b></p>
      <div class="evidence">${link(r.url, "Register")}${link(data.sources.map, "December")}${link(data.sources.nov, "November")}</div>
      <div class="actions"><button data-copy="note">${icon("copy")}Copy update note</button><button data-copy="url">${icon("link")}Copy link</button></div>
      </div><div class="practicebox"><h3>NHS England practice records</h3><table><thead><tr><th>Practice · ODS</th><th>1 Nov</th><th>1 Dec</th></tr></thead><tbody>${lines}</tbody></table></div></div></div>`;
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
    const fields = [
      r.name,
      r.code,
      boardName(r),
      ...r.boards,
      txt(r.register),
      txt(r.dec),
      r.register[1] || r.dec[1] ? "SystmOne" : "",
    ]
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
  const groups = [...$("groups").querySelectorAll("button")];
  function renderPCNs() {
    const found = data.rows.filter(matches);
    for (const b of groups) {
      const k = b.dataset.group;
      b.setAttribute("aria-pressed", String(k === group));
      b.querySelector("span").textContent = found.filter((r) => !k || r.section === k).length;
    }
    const rows = found.filter((r) => !group || group === r.section);
    const filter = Boolean(boardSelect.value || query.value.trim());
    $("shown").textContent = rows.length + (rows.length === 1 ? " network" : " networks");
    $("info").hidden = !(group || filter);
    $("reset").hidden = !filter;
    $("explanation").textContent =
      group === "worth checking"
        ? "These counts differ from both the November and December NHS files."
        : group === "probably timing"
          ? "These match November. A later change may explain the difference."
          : `${rows.length} ${rows.length === 1 ? "network" : "networks"}${boardSelect.value ? " in " + data.boards[boardSelect.value] : ""}`;
    $("no-pcns").hidden = !!rows.length;
    $("results").hidden = !rows.length;
    const slice = rows.slice(page * SIZE, (page + 1) * SIZE);
    $("list").innerHTML = slice.map(row).join("");
    for (const r of slice) {
      $("row-" + r.code).onclick = () => toggleRow(r);
      for (const button of $("detail-" + r.code).querySelectorAll("[data-copy]"))
        button.onclick = () => copy(button, r);
    }
    pager(
      $("pager"),
      rows.length,
      page,
      SIZE,
      (p) => {
        page = p;
        opened = null;
        replaceHash("updates");
        renderPCNs();
        inputBox.scrollIntoView({ block: "start" });
        $("list").querySelector("button")?.focus({ preventScroll: true });
      },
      rows.length === 1 ? "network" : "networks",
    );
    for (const b of document.querySelectorAll("#bars button"))
      b.setAttribute("aria-pressed", b.dataset.icb === boardSelect.value);
    atlas?.sync(boardSelect.value);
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
      matching.length === 1 ? "notice" : "notices",
    );
  }
  function replaceHash(hash) {
    if (location.hash !== "#" + hash) history.replaceState(null, "", "#" + hash);
  }
  function refresh() {
    group = "";
    page = 0;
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
  for (const b of groups)
    b.onclick = () => {
      group = b.dataset.group;
      page = 0;
      opened = null;
      renderPCNs();
      replaceHash("updates");
    };
  query.oninput = () => {
    group = "";
    page = 0;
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
  let atlas;
  $("locations").addEventListener("toggle", () => {
    if (!$("locations").open) return;
    $("locations").scrollIntoView({ block: "nearest" });
    if (atlas) return;
    atlas = window.drawEngland(
      data,
      affectedBoards,
      (code) => {
        // Filtering shortens the list above the map. Keep the selected dot in place.
        const before = $("atlas").getBoundingClientRect().top;
        boardSelect.value = code;
        query.value = "";
        refresh();
        window.scrollBy(0, $("atlas").getBoundingClientRect().top - before);
        if (code) $("mapnote").scrollIntoView({ block: "nearest" });
        if (location.hash) replaceHash("atlas");
      },
      () => {
        replaceHash("updates");
        inputBox.scrollIntoView({ block: "start" });
      },
    );
    atlas.sync(boardSelect.value);
  });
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
  <p>${comma(data.matched)} networks match the December file. The Register differs from both NHS months in ${data.sections["worth checking"]} PCNs. NHS counts stayed the same in ${prior}. Mendip also differs, although its NHS counts changed between months. The other ${recent} match the November file. Only 6B can confirm refresh timing.</p>
  <p>For each supplier in each PCN, I subtracted the Register count from December’s NHS count and added only the increases. This gives ${data.positive_changes} across ${data.practices} practices in the flagged networks. A practice can move networks without changing software. The totals cannot identify individual switches.</p>
  <p>The table shows only counts that differ. Open a row to see every system, the practice list and both NHS files. The Register may list two systems during a move. Its update date applies to the whole page.</p>
  <p>The map uses ${link(data.sources.shape, "ONS boundaries, April 2026")}. Each dot counts all PCNs with a difference in that ICB. Lines connect nearby dots for display. Contains ONS data and Ordnance Survey data © Crown copyright and database right 2026.</p>
  <p>${data.unallocated} practices were unallocated. ${data.coverage.map((u) => esc(visibleName(u[1])) + " (" + esc(u[0]) + ") appeared in the " + (u[2] === "NHS only" ? "NHS file only" : "Register only") + ".").join(" ")}</p>
  <p>Notices come from 2025 and 2026 ${link(data.sources.fts, "Find a Tender")} and ${link(data.sources.cf, "Contracts Finder")} records. I kept entries with a named ICB, a supplier and a notice I could open. A notice alone cannot confirm current use.</p>
  <p>Contains information from NHS England, licenced under the current version of the <a class="textlink" href="https://digital.nhs.uk/about-nhs-digital/terms-and-conditions">Open Government Licence</a>.</p>
  <div class="evidence">${link("https://github.com/rounakdas07/tech-register-check/blob/main/QUALITY.md", "Quality checks")}<a class="textlink" download="comparison.csv" href="records/comparison.csv">Full comparison CSV ${icon("download")}</a></div>`;
  function route() {
    const code = location.hash.slice(1),
      pos = data.rows.findIndex((r) => r.code === code);
    if (pos >= 0) {
      query.value = "";
      boardSelect.value = "";
      group = "";
      page = Math.floor(pos / SIZE);
      noticePage = 0;
      opened = code;
      renderPCNs();
      showContracts();
      requestAnimationFrame(() => $("row-" + code).scrollIntoView());
    }
    const section = code === "atlas" ? "locations" : code;
    if (["method", "contracts", "locations"].includes(section)) {
      (section === "method" ? document.querySelector("#method details") : $(section)).open = true;
      requestAnimationFrame(() => $(section).scrollIntoView());
    }
  }
  refresh();
  route();
  window.addEventListener("hashchange", route);
})();
