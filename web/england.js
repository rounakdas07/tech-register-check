"use strict";
// Keep the geometry, labels and tap targets in the same projected coordinate system.
window.drawEngland = function (data, counts, filter, jump) {
  const id = (k) => document.getElementById(k);
  const frame = id("mapframe"),
    layer = id("england"),
    tip = id("mapnote"),
    live = id("maplive");
  const vb = [250, -130, 8700, 6880];
  const xPos = (x) => ((x - vb[0]) / vb[2]) * 100;
  const yPos = (y) => ((y - vb[1]) / vb[3]) * 100;
  const grand = { QPM: "U09187", S1Y5D: "U41025" };
  const nodes = [...counts]
    .map(([code, n]) => {
      const [, x, y] = data.areas[code];
      return { code, n, x, y, name: data.boards[code], label: n + " " + (n === 1 ? "PCN" : "PCNs") };
    })
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const byCode = new Map(nodes.map((n) => [n.code, n]));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  // A light mesh between nearby points is decorative. Only dots encode totals.
  const links = new Set();
  for (const a of nodes) {
    const others = nodes.filter((b) => a !== b).sort((b, c) => distance(a, b) - distance(a, c));
    for (const b of others.slice(0, 4)) {
      if (distance(a, b) > 1940) continue;
      const [p, q] = a.code < b.code ? [a, b] : [b, a];
      links.add(`M${p.x} ${p.y}L${q.x} ${q.y}`);
    }
  }
  const shapes = Object.entries(data.areas)
    .map(([k, [d]]) => `<path id="area-${k}" d="${d}" class="region${counts.has(k) ? " affected" : ""}"/>`)
    .join("");
  const callouts = Object.entries(grand)
    .map(([key, code]) => {
      const info = byCode.get(key);
      if (!info) return "";
      return `<button type="button" class="callout label-${key}" data-label="${key}" aria-controls="updates" title="Filter by ${info.name}" aria-pressed="false">${info.name} <span>Grand Union<i> · ${code}</i></span></button>`;
    })
    .join("");
  layer.innerHTML = `<svg class="country" viewBox="${vb.join(" ")}" fill="none" aria-hidden="true">
   <defs><filter id="aura" x="-14%" y="-14%" width="128%" height="128%"><feGaussianBlur stdDeviation="27"/></filter></defs>
   <g id="borders">${shapes}</g>
   <use href="#borders" filter="url(#aura)" class="shimmer"/>
   <path class="mesh" d="${[...links].join("")}"/>
   <path class="leads" d="M4773 3914L3770 3460H3090M5262 4060L6260 2710H6530"/>
   </svg>${callouts}`;
  let selected = "",
    hover = "",
    zoom = 1;
  const pins = [];
  for (const n of nodes) {
    const holder = document.createElement("span");
    holder.style.cssText = `left:${xPos(n.x)}%;top:${yPos(n.y)}%;--mult:${n.n}`;
    holder.className = "node" + (grand[n.code] ? " focuspcn" : "");
    const button = document.createElement("button");
    button.className = "pin";
    button.type = "button";
    button.dataset.code = n.code;
    button.setAttribute(
      "aria-label",
      n.name + " · " + n.label + (grand[n.code] ? " · Grand Union " + grand[n.code] : ""),
    );
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-controls", "updates");
    holder.append(button);
    layer.append(holder);
    pins.push({ n, button, holder });
    n.button = button;
    n.holder = holder;
  }
  // Clip overlapping hit areas along the perpendicular bisector. Every point stays
  // selectable, even where the London ICBs sit only a few pixels apart.
  function sizeTargets() {
    const box = layer.getBoundingClientRect();
    const dx = box.width / vb[2],
      dy = box.height / vb[3];
    for (const { button, n } of pins) {
      const half = button.offsetWidth / 2;
      let poly = [
        [-half, -half],
        [half, -half],
        [half, half],
        [-half, half],
      ];
      for (const b of nodes) {
        if (b === n) continue;
        const x = (b.x - n.x) * dx,
          y = (b.y - n.y) * dy;
        if (Math.hypot(x, y) > half * 3) continue;
        const side = (p) => p[0] * x + p[1] * y - (x * x + y * y) * 0.5;
        const out = [];
        poly.forEach((p, i) => {
          const q = poly[(i + 1) % poly.length],
            a = side(p),
            c = side(q);
          if (a <= 0) out.push(p);
          if (a <= 0 !== c <= 0)
            out.push([p[0] + (a / (a - c)) * (q[0] - p[0]), p[1] + (a / (a - c)) * (q[1] - p[1])]);
        });
        poly = out;
      }
      button.style.clipPath = `polygon(${poly.map(([x, y]) => `${half + x}px ${half + y}px`).join(",")})`;
    }
    placeTip();
  }
  function placeTip() {
    const n = byCode.get(hover || selected);
    // Keep the filter action clear of adjacent markers when a board is selected.
    const dock = selected && zoom === 1;
    id("atlas").classList.toggle("has-selection", !!dock);
    if (!n) {
      tip.hidden = true;
      return;
    }
    if (dock && !hover) {
      tip.hidden = false;
      tip.style.left = "";
      tip.style.top = "";
      return;
    }
    const node = n.holder.getBoundingClientRect(),
      outer = frame.getBoundingClientRect();
    const x = node.left - outer.left,
      y = node.top - outer.top;
    if (x < 0 || y < 0 || x > outer.width || y > outer.height) {
      tip.hidden = true;
      return;
    }
    tip.hidden = false;
    tip.style.left =
      Math.max(3, Math.min(outer.width - tip.offsetWidth - 3, x - tip.offsetWidth * 0.5)) + "px";
    tip.style.top = (y < tip.offsetHeight + 20 ? y + 15 : y - tip.offsetHeight - 15) + "px";
  }
  function show() {
    const n = byCode.get(hover || selected);
    for (const p of nodes) {
      const on = selected === p.code,
        over = hover === p.code;
      p.button.setAttribute("aria-pressed", String(on));
      p.holder.classList.toggle("chosen", on);
      p.holder.classList.toggle("over", over);
      id("area-" + p.code).classList.toggle("lit", on || over);
    }
    for (const el of layer.querySelectorAll(".callout"))
      el.setAttribute("aria-pressed", String(selected === el.dataset.label));
    if (!n) {
      tip.hidden = true;
      tip.replaceChildren();
      placeTip();
      return;
    }
    const active = n.code === selected;
    tip.classList.toggle("chosen", active);
    tip.replaceChildren();
    const title = document.createElement("strong");
    title.textContent = n.name;
    tip.append(title);
    if (active) {
      const go = document.createElement("button");
      go.type = "button";
      go.textContent = `View ${n.label} ↓`;
      go.onclick = jump;
      const clear = document.createElement("button");
      clear.type = "button";
      clear.className = "dismiss";
      clear.setAttribute("aria-label", "Clear map filter");
      clear.textContent = "×";
      clear.onclick = () => {
        hover = "";
        filter("");
      };
      tip.append(go, clear);
    } else {
      const v = document.createElement("span");
      v.textContent = n.label;
      tip.append(v);
    }
    placeTip();
  }
  function bind(button, k) {
    button.onpointerenter = (e) => {
      if (e.pointerType !== "touch" && k !== selected) {
        hover = k;
        show();
      }
    };
    button.onpointerleave = () => {
      if (hover === k) {
        hover = "";
        show();
      }
    };
    button.onfocus = () => {
      if (button.matches(":focus-visible") && selected !== k) {
        hover = k;
        show();
      }
    };
    button.onblur = () => {
      if (hover === k) {
        hover = "";
        show();
      }
    };
    button.onclick = () => {
      hover = "";
      filter(selected === k ? "" : k);
    };
  }
  pins.forEach(({ n, button }) => bind(button, n.code));
  for (const b of layer.querySelectorAll(".callout")) bind(b, b.dataset.label);
  id("atlas").onkeydown = (e) => {
    if (e.key === "Escape") {
      hover = "";
      filter("");
    }
  };
  function setZoom(to) {
    const area = frame.getBoundingClientRect();
    const n = byCode.get(selected);
    const fx = n
      ? xPos(n.x) / 100
      : zoom === 1
        ? 0.562
        : (frame.scrollLeft + area.width / 2) / layer.offsetWidth;
    const fy = n
      ? yPos(n.y) / 100
      : zoom === 1
        ? 0.649
        : (frame.scrollTop + area.height / 2) / layer.offsetHeight;
    zoom = Math.max(1, Math.min(4, to));
    layer.style.width = zoom * 100 + "%";
    layer.style.height = zoom * 100 + "%";
    id("zoomIn").disabled = zoom === 4;
    id("zoomOut").disabled = zoom === 1;
    id("atlas").classList.toggle("zoomed", zoom !== 1);
    frame.scrollLeft = layer.offsetWidth * fx - area.width / 2;
    frame.scrollTop = layer.offsetHeight * fy - area.height / 2;
    sizeTargets();
  }
  id("zoomIn").onclick = () => setZoom(zoom * 2);
  id("zoomOut").onclick = () => setZoom(zoom / 2);
  let drag = null;
  frame.onpointerdown = (e) => {
    if (zoom === 1 || e.pointerType !== "mouse" || e.button !== 0 || e.target.closest("button")) return;
    drag = [e.clientX, e.clientY, frame.scrollLeft, frame.scrollTop];
    frame.setPointerCapture(e.pointerId);
  };
  frame.onpointermove = (e) => {
    if (drag) {
      frame.scrollLeft = drag[2] + drag[0] - e.clientX;
      frame.scrollTop = drag[3] + drag[1] - e.clientY;
    }
  };
  frame.onlostpointercapture =
    frame.onpointerup =
    frame.onpointercancel =
      () => {
        drag = null;
      };
  frame.onscroll = placeTip;
  new ResizeObserver(sizeTargets).observe(frame);
  sizeTargets();
  return {
    sync(code) {
      if (code === selected) return;
      selected = code;
      hover = "";
      const n = byCode.get(code);
      live.textContent = n
        ? n.name + ", " + n.label + " selected"
        : code
          ? data.boards[code] + ", no differences"
          : "All ICBs";
      show();
    },
  };
};
