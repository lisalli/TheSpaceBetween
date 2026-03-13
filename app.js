const STORAGE_KEY = "innerStateSurvey_v3";
const FACTORS = [
  "ANXIETY",
  "SELF-ESTEEM",
  "FEAR",
  "DESIRE",
  "RESPONSIBILITY",
  "SOCIAL PRESSURE",
];

const STATE_META = {
  guarded: {
    key: "guarded",
    label: "Guarded｜防护",
    color: "#6f7f9a",
    desc: "You are in a protective mode. Heightened alertness helps you stay safe, but it may also slow your momentum. Stabilize first, then move step by step.",
  },
  ambivalent: {
    key: "ambivalent",
    label: "Ambivalent｜矛盾",
    color: "#8d7b92",
    desc: "You feel a clear pull in two directions: wanting to move closer while still guarding against risk. This tension reflects careful internal negotiation.",
  },
  stabilizing: {
    key: "stabilizing",
    label: "Stabilizing｜维持",
    color: "#95a78f",
    desc: "Your overall state is relatively balanced, with no extreme spikes. Stability is your current strength, and gentle expansion is possible.",
  },
  open: {
    key: "open",
    label: "Open｜开放",
    color: "#e2cf51",
    desc: "You are more open to moving forward. Internal resistance feels lighter, and curiosity currently carries more weight than hesitation.",
  },
  carrying: {
    key: "carrying",
    label: "Carrying｜承载",
    color: "#b56d3e",
    desc: "You are carrying substantial real-world demands. Your drive is still present, but so is a strong sense of load and responsibility.",
  },
  strained: {
    key: "strained",
    label: "Strained｜紧绷",
    color: "#8b4f63",
    desc: "Pressure and vigilance are both elevated right now. Reducing burden and restoring emotional capacity may work better than pushing harder.",
  },
};

function clamp(v, min = 0, max = 100) {
  return Math.max(min, Math.min(max, v));
}

function toRgba(color, alpha = 0.2) {
  if (typeof color !== "string") return `rgba(0,0,0,${alpha})`;
  const c = color.trim();

  if (c.startsWith("#")) {
    let hex = c.slice(1);
    if (hex.length === 3) hex = hex.split("").map((ch) => ch + ch).join("");
    if (hex.length === 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }

  return `rgba(0,0,0,${alpha})`;
}

function createEmptyDB() {
  return {
    submissions: [],
    currentId: null,
  };
}

function loadDB() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = JSON.parse(raw || "null");
    if (!parsed || !Array.isArray(parsed.submissions)) return createEmptyDB();
    return parsed;
  } catch {
    return createEmptyDB();
  }
}

function saveDB(db) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function getCurrentSubmission() {
  const db = loadDB();
  const found = db.submissions.find((s) => s.id === db.currentId);
  return found || null;
}

function setCurrentSubmission(id) {
  const db = loadDB();
  db.currentId = id;
  saveDB(db);
}

function getAllSubmissions() {
  return loadDB().submissions;
}

function inferState(values) {
  const [anxiety, esteem, fear, desire, responsibility, pressure] = values;

  const high = (v) => v >= 68;
  const low = (v) => v <= 38;
  const mid = (v) => v >= 40 && v <= 60;

  if (high(responsibility) && high(pressure) && (high(fear) || high(anxiety))) {
    return STATE_META.strained;
  }
  if (high(responsibility) && high(pressure) && high(desire)) {
    return STATE_META.carrying;
  }
  if (high(fear) && high(anxiety) && low(esteem) && low(desire)) {
    return STATE_META.guarded;
  }
  if ((high(fear) || high(anxiety)) && high(desire)) {
    return STATE_META.ambivalent;
  }
  if (
    mid(fear) &&
    mid(anxiety) &&
    mid(esteem) &&
    mid(responsibility) &&
    mid(pressure) &&
    mid(desire)
  ) {
    return STATE_META.stabilizing;
  }
  if (high(esteem) && low(fear) && low(anxiety) && high(desire) && responsibility <= 65 && pressure <= 65) {
    return STATE_META.open;
  }

  // 默认按接近度回落：中间稳态优先，否则开放
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  if (mean >= 42 && mean <= 62) return STATE_META.stabilizing;
  return STATE_META.open;
}

function createSubmission(values) {
  const safeValues = values.map((v) => clamp(Math.round(v)));
  const state = inferState(safeValues);
  return {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
    values: safeValues,
    stateKey: state.key,
    color: state.color,
  };
}

function addSubmission(values) {
  const db = loadDB();
  const submission = createSubmission(values);
  db.submissions.push(submission);
  db.currentId = submission.id;
  saveDB(db);
  return submission;
}

function createDots(trackEl, n = 24) {
  const palette = ["#8dc0da", "#98c7de", "#e8c179", "#d2b7d5", "#f0c58d", "#7ca3c7", "#92bdd4"];
  for (let i = 0; i < n; i++) {
    const d = document.createElement("span");
    d.className = "dot-cloud";
    d.style.left = `${8 + Math.random() * 90}%`;
    d.style.background = palette[i % palette.length];
    trackEl.appendChild(d);
  }
}

function createDotsFromSubmissions(trackEl, rowIndex, submissions) {
  const palette = ["#8dc0da", "#98c7de", "#e8c179", "#d2b7d5", "#f0c58d", "#7ca3c7", "#92bdd4"];
  submissions.forEach((item, i) => {
    if (!item || !Array.isArray(item.values) || typeof item.values[rowIndex] !== "number") return;
    const d = document.createElement("span");
    d.className = "dot-cloud";
    d.style.left = `${clamp(item.values[rowIndex])}%`;
    d.style.background = palette[(i + rowIndex) % palette.length];
    trackEl.appendChild(d);
  });
}

function drawPath(svg, points, color, options = {}) {
  svg.innerHTML = "";
  if (!points.length) return;
  const ns = "http://www.w3.org/2000/svg";
  const p = document.createElementNS(ns, "path");
  const line = points
    .map((pt, i) => `${i === 0 ? "M" : "L"}${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");
  p.setAttribute("d", line);
  p.setAttribute("fill", "none");
  p.setAttribute("stroke", color);
  p.setAttribute("stroke-width", `${options.strokeWidth || 24}`);
  p.setAttribute("stroke-linecap", "round");
  p.setAttribute("stroke-linejoin", "round");
  p.setAttribute("opacity", `${options.opacity ?? 0.64}`);
  svg.appendChild(p);
}

function pointerX(e) {
  if (e.touches && e.touches[0]) return e.touches[0].clientX;
  return e.clientX;
}

function renderSurveyRows(rootId, options = {}) {
  const root = document.getElementById(rootId);
  const current = getCurrentSubmission();
  const values = (options.values || current?.values || [50, 50, 50, 50, 50, 50]).slice();
  const interactive = !!options.interactive;
  const submissions = getAllSubmissions();

  root.innerHTML = "";

  const rows = [];

  FACTORS.forEach((name, i) => {
    const row = document.createElement("div");
    row.className = "row";

    const label = document.createElement("div");
    label.className = "row-label";
    label.textContent = name;

    const track = document.createElement("div");
    track.className = "track";
    if (options.cloud !== false) {
      if (options.dataDrivenCloud) {
        createDotsFromSubmissions(track, i, submissions);
      } else {
        createDots(track, options.dotCount || 22);
      }
    }

    const glow = document.createElement("span");
    glow.className = "picked-glow";
    glow.style.left = `${values[i]}%`;
    track.appendChild(glow);

    const picked = document.createElement("button");
    picked.className = "picked-dot";
    picked.type = "button";
    picked.style.left = `${values[i]}%`;
    picked.setAttribute("aria-label", `${name} score`);
    track.appendChild(picked);

    const percent = document.createElement("div");
    percent.className = "row-percent";
    percent.textContent = `${Math.round(values[i])}%`;

    row.appendChild(label);
    row.appendChild(track);
    row.appendChild(percent);
    root.appendChild(row);

    rows.push({ track, glow, picked, percent, index: i });
  });

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("blob-svg");
  root.appendChild(svg);

  function refresh() {
    const box = root.getBoundingClientRect();
    svg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
    svg.setAttribute("width", `${box.width}`);
    svg.setAttribute("height", `${box.height}`);

    const points = rows.map(({ picked }) => {
      const r = picked.getBoundingClientRect();
      return {
        x: r.left + r.width / 2 - box.left,
        y: r.top + r.height / 2 - box.top,
      };
    });

    const state = inferState(values);
    const color = options.pathColor || state.color;
    drawPath(svg, points, color, {
      strokeWidth: options.pathStrokeWidth || 24,
      opacity: options.pathOpacity ?? 0.64,
    });

    if (options.glowDots) {
      rows.forEach(({ glow, picked }) => {
        glow.style.opacity = "0";
        const glowColor = toRgba(color, 0.4);
        picked.style.boxShadow = `${glowColor} 0px 0px 10px 15px`;
      });
    } else {
      rows.forEach(({ glow, picked }) => {
        glow.style.opacity = "0";
        picked.style.boxShadow = `0 0 0 2px rgba(0,0,0,.04)`;
      });
    }

    if (typeof options.onChange === "function") {
      options.onChange({ values: values.slice(), state });
    }
  }

  function updateByPointer(rowObj, e) {
    const rect = rowObj.track.getBoundingClientRect();
    const x = pointerX(e);
    const pct = clamp(((x - rect.left) / rect.width) * 100);
    values[rowObj.index] = pct;
    rowObj.picked.style.left = `${pct}%`;
    rowObj.glow.style.left = `${pct}%`;
    rowObj.percent.textContent = `${Math.round(pct)}%`;
    refresh();
  }

  if (interactive) {
    rows.forEach((rowObj) => {
      let dragging = false;

      const start = (e) => {
        dragging = true;
        updateByPointer(rowObj, e);
      };
      const move = (e) => {
        if (!dragging) return;
        updateByPointer(rowObj, e);
      };
      const end = () => {
        dragging = false;
      };

      rowObj.picked.addEventListener("mousedown", start);
      rowObj.track.addEventListener("mousedown", start);
      window.addEventListener("mousemove", move);
      window.addEventListener("mouseup", end);

      rowObj.picked.addEventListener("touchstart", start, { passive: true });
      rowObj.track.addEventListener("touchstart", start, { passive: true });
      window.addEventListener("touchmove", move, { passive: true });
      window.addEventListener("touchend", end);
    });
  }

  requestAnimationFrame(refresh);

  return {
    getValues: () => values.map((v) => Math.round(v)),
    getState: () => inferState(values),
    refresh,
  };
}

function buildShapePoints(values, width, height, padding = {}) {
  const topPad = padding.top ?? 86;
  const bottomPad = padding.bottom ?? 86;
  const leftPad = padding.left ?? 72;
  const rightPad = padding.right ?? 72;
  const usableH = Math.max(10, height - topPad - bottomPad);
  const usableW = Math.max(10, width - leftPad - rightPad);
  return values.map((v, i) => {
    const y = topPad + (usableH * i) / (values.length - 1);
    const x = leftPad + (clamp(v) / 100) * usableW;
    return { x, y };
  });
}

function renderShapeSVG(hostEl, values, color, options = {}) {
  if (!hostEl) return;
  const w = hostEl.clientWidth || 320;
  const h = hostEl.clientHeight || 460;

  hostEl.innerHTML = "";

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.setAttribute("width", `${w}`);
  svg.setAttribute("height", `${h}`);
  svg.style.width = "100%";
  svg.style.height = "100%";

  let points = buildShapePoints(values, w, h, options.padding || {});
  if (options.centerX) {
    const xs = points.map((p) => p.x);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const center = (minX + maxX) / 2;
    const dx = w / 2 - center;
    points = points.map((p) => ({ x: p.x + dx, y: p.y }));
  }

  // 防止左右被裁切：在不改变形状趋势的前提下，自动压缩并留边
  const safePadX = options.safePadX ?? 56;
  const targetMin = safePadX;
  const targetMax = w - safePadX;
  const xsAfterCenter = points.map((p) => p.x);
  const curMin = Math.min(...xsAfterCenter);
  const curMax = Math.max(...xsAfterCenter);
  const curCenter = (curMin + curMax) / 2;
  const targetCenter = (targetMin + targetMax) / 2;
  const curSpan = Math.max(1, curMax - curMin);
  const targetSpan = Math.max(1, targetMax - targetMin);
  const scale = Math.min(1, targetSpan / curSpan);

  points = points.map((p) => ({
    x: (p.x - curCenter) * scale + targetCenter,
    y: p.y,
  }));

  const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
  const filter = document.createElementNS("http://www.w3.org/2000/svg", "filter");
  filter.setAttribute("id", "blurGlow");
  filter.setAttribute("x", "-40%");
  filter.setAttribute("y", "-40%");
  filter.setAttribute("width", "180%");
  filter.setAttribute("height", "180%");
  const blur = document.createElementNS("http://www.w3.org/2000/svg", "feGaussianBlur");
  blur.setAttribute("stdDeviation", "8");
  filter.appendChild(blur);
  defs.appendChild(filter);

  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  const d = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" ");
  path.setAttribute("d", d);
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", color);
  path.setAttribute("stroke-width", `${options.shapeStrokeWidth || 48}`);
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  path.setAttribute("opacity", "0.86");
  path.setAttribute("filter", "url(#blurGlow)");

  const nodes = document.createElementNS("http://www.w3.org/2000/svg", "g");
  nodes.setAttribute("filter", "url(#blurGlow)");
  points.forEach((pt) => {
    const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    dot.setAttribute("cx", `${pt.x}`);
    dot.setAttribute("cy", `${pt.y}`);
    dot.setAttribute("r", `${options.shapeDotRadius || 44}`);
    dot.setAttribute("fill", color);
    dot.setAttribute("opacity", "0.92");
    nodes.appendChild(dot);
  });

  svg.appendChild(defs);
  svg.appendChild(path);
  svg.appendChild(nodes);
  hostEl.appendChild(svg);
}

function renderHeroBlob(el, submission) {
  if (!el || !submission) return;
  renderShapeSVG(el, submission.values, submission.color, {
    padding: { top: 52, bottom: 52, left: 0, right: 0 },
    centerX: true,
    safePadX: 70,
    shapeStrokeWidth: 30,
    shapeDotRadius: 26.25,
  });
}

function randomBlobs(containerId) {
  const host = document.getElementById(containerId);
  if (!host) return;
  host.innerHTML = "";

  const all = getAllSubmissions();
  const source = all.length
    ? all
    : [
        { values: [58, 42, 22, 43, 60, 52], color: "#9fd0de" },
        { values: [46, 55, 70, 68, 35, 40], color: "#8d7b92" },
        { values: [35, 78, 22, 70, 38, 36], color: "#e2cf51" },
        { values: [62, 44, 66, 30, 80, 78], color: "#8b4f63" },
      ];

  const strip = document.createElement("div");
  strip.className = "collective-strip";
  strip.style.display = "flex";
  strip.style.flexDirection = "row";
  strip.style.alignItems = "center";
  strip.style.gap = "36px";
  strip.style.padding = "8px 30px 26px";
  strip.style.width = "max-content";
  strip.style.minWidth = "100%";

  source.forEach((item, i) => {
    const cell = document.createElement("div");
    const w = 340 + ((i * 13) % 36); // 与 page2 近似体感
    const h = 460 + ((i * 17) % 44);

    const vals = item.values || [50, 50, 50, 50, 50, 50];
    cell.className = "collective-shape";
    cell.dataset.values = vals.join(",");
    cell.style.position = "relative";
    cell.style.flex = "0 0 auto";
    cell.style.width = `${w}px`;
    cell.style.height = `${h}px`;
    cell.style.overflow = "visible";

    strip.appendChild(cell);
    renderShapeSVG(cell, vals, item.color || "#c4c0b3", {
      padding: { top: 52, bottom: 52, left: 0, right: 0 },
      centerX: true,
      safePadX: 70,
      shapeStrokeWidth: 30,
      shapeDotRadius: 26.25,
    });
  });

  host.appendChild(strip);
}

function getCurrentStateMeta() {
  const current = getCurrentSubmission();
  if (!current) return STATE_META.stabilizing;
  return STATE_META[current.stateKey] || STATE_META.stabilizing;
}
