/**
 * Main interactive controller for the Factorial Ball web simulation.
 */

import { DAMAGE_PRESETS, fmtHealth, getPreset, parseHealth } from "./damage.js";
import {
  DEFAULT_COLORS,
  DEFAULT_CONFIG,
  FIXED_DT,
  SIM_H,
  SIM_W,
  Simulation,
} from "./physics.js";
import { renderSimulation } from "./renderer.js";

const SPEED_OPTIONS = [0.25, 0.5, 1, 2, 4, 8];
const MAX_PANELS = 4;
const MAX_BOXES = 10;

/** @type {{ healths: string[], simulations: Array<{ label: string, presetId: string }> }} */
let activeConfig = cloneConfig(DEFAULT_CONFIG);

/** @type {Simulation[]} */
let sims = [];

/** @type {Array<{ canvas: HTMLCanvasElement, bounceEl: HTMLElement, damageEl: HTMLElement, nextEl: HTMLElement, healthEl: HTMLElement, boxesEl: HTMLElement, statusEl: HTMLElement }>} */
let panelRefs = [];

let paused = false;
let speedMultiplier = 1;
let accumulator = 0;
let lastFrameTime = 0;
let winnerIndex = null;
let rafId = null;

// DOM references
const arenaEl = document.getElementById("arena");
const winnerBannerEl = document.getElementById("winner-banner");
const winnerTextEl = document.getElementById("winner-text");
const winnerSubEl = document.getElementById("winner-sub");
const btnRestart = document.getElementById("btn-restart");
const btnPause = document.getElementById("btn-pause");
const speedGroupEl = document.getElementById("speed-group");
const btnToggleConfig = document.getElementById("btn-toggle-config");
const configDrawerEl = document.getElementById("config-drawer");
const healthListEl = document.getElementById("health-list");
const panelConfigListEl = document.getElementById("panel-config-list");
const btnAddHealth = document.getElementById("btn-add-health");
const btnAddPanel = document.getElementById("btn-add-panel");
const btnApplyConfig = document.getElementById("btn-apply-config");
const btnResetConfig = document.getElementById("btn-reset-config");
const configErrorEl = document.getElementById("config-error");

function cloneConfig(cfg) {
  return {
    healths: [...cfg.healths],
    simulations: cfg.simulations.map((s) => ({ ...s })),
  };
}

function buildSpeedButtons() {
  speedGroupEl.innerHTML = "";
  for (const mult of SPEED_OPTIONS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "speed-btn" + (mult === speedMultiplier ? " is-active" : "");
    btn.dataset.speed = String(mult);
    btn.textContent = `${mult}×`;
    btn.setAttribute("aria-pressed", mult === speedMultiplier ? "true" : "false");
    btn.addEventListener("click", () => {
      speedMultiplier = mult;
      for (const child of speedGroupEl.querySelectorAll(".speed-btn")) {
        const active = Number(child.dataset.speed) === mult;
        child.classList.toggle("is-active", active);
        child.setAttribute("aria-pressed", active ? "true" : "false");
      }
    });
    speedGroupEl.appendChild(btn);
  }
}

function createArenaPanels() {
  arenaEl.innerHTML = "";
  arenaEl.style.setProperty("--panel-count", String(sims.length));
  panelRefs = [];

  sims.forEach((sim, idx) => {
    const card = document.createElement("article");
    card.className = "sim-panel";
    card.dataset.panelIndex = String(idx);

    const header = document.createElement("div");
    header.className = "sim-panel-header";

    const titleWrap = document.createElement("div");
    titleWrap.className = "sim-panel-title-wrap";

    const title = document.createElement("h2");
    title.className = "sim-panel-title";
    title.textContent = sim.label;

    const preset = sim.presetId ? getPreset(sim.presetId) : null;
    const desc = document.createElement("span");
    desc.className = "sim-panel-formula";
    desc.textContent = preset ? preset.description : "";

    titleWrap.append(title, desc);

    const statusEl = document.createElement("span");
    statusEl.className = "sim-status";
    statusEl.textContent = "Running";

    header.append(titleWrap, statusEl);

    const canvasWrap = document.createElement("div");
    canvasWrap.className = "canvas-wrap";

    const canvas = document.createElement("canvas");
    canvas.className = "sim-canvas";
    canvas.width = SIM_W;
    canvas.height = SIM_H;
    canvas.setAttribute("aria-label", `${sim.label} physics simulation panel`);
    canvasWrap.appendChild(canvas);

    const readouts = document.createElement("dl");
    readouts.className = "readouts";
    readouts.innerHTML = `
      <div class="readout-item">
        <dt>Bounces</dt>
        <dd class="mono" data-field="bounces">0</dd>
      </div>
      <div class="readout-item">
        <dt>Last Damage</dt>
        <dd class="mono" data-field="damage">0</dd>
      </div>
      <div class="readout-item">
        <dt>Next Hit</dt>
        <dd class="mono" data-field="next">${fmtHealth(sim.nextDamage)}</dd>
      </div>
      <div class="readout-item">
        <dt>Active Box HP</dt>
        <dd class="mono" data-field="health">${sim.activeBox ? fmtHealth(sim.activeBox.health) : "0"}</dd>
      </div>
      <div class="readout-item">
        <dt>Boxes Left</dt>
        <dd class="mono" data-field="boxes">${sim.remainingBoxes}/${sim.boxes.length}</dd>
      </div>
    `;

    card.append(header, canvasWrap, readouts);
    arenaEl.appendChild(card);

    panelRefs.push({
      canvas,
      bounceEl: readouts.querySelector('[data-field="bounces"]'),
      damageEl: readouts.querySelector('[data-field="damage"]'),
      nextEl: readouts.querySelector('[data-field="next"]'),
      healthEl: readouts.querySelector('[data-field="health"]'),
      boxesEl: readouts.querySelector('[data-field="boxes"]'),
      statusEl,
    });
  });
}

function updateReadouts() {
  sims.forEach((sim, idx) => {
    const ref = panelRefs[idx];
    if (!ref) return;
    ref.bounceEl.textContent = String(sim.ball.bounceCount);
    ref.damageEl.textContent = fmtHealth(sim.lastDamage);
    ref.nextEl.textContent = sim.elapsed !== null ? "—" : fmtHealth(sim.nextDamage);
    ref.healthEl.textContent = sim.activeBox ? fmtHealth(sim.activeBox.health) : "0";
    ref.boxesEl.textContent = `${sim.remainingBoxes}/${sim.boxes.length}`;

    if (sim.elapsed !== null) {
      ref.statusEl.textContent = idx === winnerIndex ? `Winner · ${sim.elapsed.toFixed(2)}s` : `Done · ${sim.elapsed.toFixed(2)}s`;
      ref.statusEl.className = "sim-status" + (idx === winnerIndex ? " is-winner" : " is-done");
    } else if (paused) {
      ref.statusEl.textContent = "Paused";
      ref.statusEl.className = "sim-status is-paused";
    } else {
      ref.statusEl.textContent = `${sim.simTime.toFixed(1)}s`;
      ref.statusEl.className = "sim-status";
    }
  });
}

function updateWinnerBanner() {
  if (winnerIndex === null) {
    winnerBannerEl.hidden = true;
    return;
  }

  const winner = sims[winnerIndex];
  const allDone = sims.every((s) => s.elapsed !== null);
  winnerBannerEl.hidden = false;
  winnerTextEl.textContent = `${winner.label} wins in ${winner.elapsed.toFixed(2)}s (${winner.ball.bounceCount} bounces)`;

  if (allDone && sims.length > 1) {
    const others = sims
      .map((s, i) => ({ s, i }))
      .filter(({ i }) => i !== winnerIndex)
      .sort((a, b) => a.s.elapsed - b.s.elapsed)
      .map(({ s }) => `${s.label}: ${s.elapsed.toFixed(2)}s (${s.ball.bounceCount} bounces)`);
    winnerSubEl.textContent = `All finished — ${others.join(" · ")}`;
  } else if (sims.length > 1) {
    const remaining = sims.filter((s) => s.elapsed === null).length;
    winnerSubEl.textContent = `${remaining} simulation${remaining === 1 ? "" : "s"} still running…`;
  } else {
    winnerSubEl.textContent = "Race complete.";
  }
}

function resetRace() {
  winnerIndex = null;
  accumulator = 0;
  paused = false;
  syncPauseButton();

  sims = activeConfig.simulations.map(
    (entry) =>
      new Simulation({
        width: SIM_W,
        height: SIM_H,
        healths: activeConfig.healths,
        presetId: entry.presetId,
        label: entry.label,
        colors: DEFAULT_COLORS,
      }),
  );

  for (const sim of sims) {
    sim.start();
  }

  createArenaPanels();
  updateWinnerBanner();
  updateReadouts();
  renderAll();
}

function renderAll() {
  sims.forEach((sim, idx) => {
    const ref = panelRefs[idx];
    if (ref) {
      renderSimulation(ref.canvas, sim, { isWinner: idx === winnerIndex });
    }
  });
}

function syncPauseButton() {
  btnPause.textContent = paused ? "Resume" : "Pause";
  btnPause.setAttribute("aria-pressed", paused ? "true" : "false");
}

function stepPhysics(dt) {
  let newlyFinished = false;
  for (let i = 0; i < sims.length; i++) {
    const sim = sims[i];
    const wasDone = sim.elapsed !== null;
    sim.update(dt);
    if (!wasDone && sim.elapsed !== null) {
      newlyFinished = true;
      if (winnerIndex === null) {
        winnerIndex = i;
      }
    }
  }
  if (newlyFinished) {
    updateWinnerBanner();
  }
}

function frameLoop(now) {
  if (!lastFrameTime) {
    lastFrameTime = now;
  }
  const rawDt = Math.min((now - lastFrameTime) / 1000, 0.1);
  lastFrameTime = now;

  if (!paused && sims.some((s) => s.elapsed === null)) {
    accumulator += rawDt * speedMultiplier;
    const maxSteps = Math.max(12, Math.ceil(speedMultiplier * 8));
    let steps = 0;
    while (accumulator >= FIXED_DT && steps < maxSteps) {
      stepPhysics(FIXED_DT);
      accumulator -= FIXED_DT;
      steps++;
    }
    if (steps >= maxSteps) {
      accumulator = 0;
    }
  }

  renderAll();
  updateReadouts();
  rafId = requestAnimationFrame(frameLoop);
}

/* ---------- Config Editor ---------- */

function renderConfigEditor(draft) {
  configErrorEl.hidden = true;
  configErrorEl.textContent = "";

  // Render box healths (display top-to-bottom visually, matching stack order, while noting bottom-to-top)
  healthListEl.innerHTML = "";
  for (let i = draft.healths.length - 1; i >= 0; i--) {
    const row = document.createElement("div");
    row.className = "config-row";
    row.dataset.healthIndex = String(i);

    const swatch = document.createElement("span");
    swatch.className = "color-swatch";
    swatch.style.backgroundColor = DEFAULT_COLORS[i % DEFAULT_COLORS.length];

    const layerTag = document.createElement("span");
    layerTag.className = "layer-tag";
    layerTag.textContent =
      i === draft.healths.length - 1
        ? "Top"
        : i === 0
          ? "Bottom"
          : `Layer ${i + 1}`;

    const input = document.createElement("input");
    input.type = "text";
    input.className = "text-input mono";
    input.value = draft.healths[i];
    input.setAttribute("aria-label", `Box layer ${i + 1} health`);
    input.placeholder = "e.g. 1e10";

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "icon-btn";
    removeBtn.textContent = "×";
    removeBtn.title = "Remove box layer";
    removeBtn.disabled = draft.healths.length <= 1;
    removeBtn.addEventListener("click", () => {
      const current = readConfigDraft();
      if (current.healths.length <= 1) return;
      current.healths.splice(i, 1);
      renderConfigEditor(current);
    });

    row.append(swatch, layerTag, input, removeBtn);
    healthListEl.appendChild(row);
  }
  btnAddHealth.disabled = draft.healths.length >= MAX_BOXES;

  // Render simulation panels
  panelConfigListEl.innerHTML = "";
  draft.simulations.forEach((simCfg, idx) => {
    const row = document.createElement("div");
    row.className = "config-row panel-row";
    row.dataset.simIndex = String(idx);

    const select = document.createElement("select");
    select.className = "select-input";
    select.setAttribute("aria-label", `Panel ${idx + 1} damage function`);

    for (const preset of DAMAGE_PRESETS) {
      const opt = document.createElement("option");
      opt.value = preset.id;
      opt.textContent = `${preset.label} — ${preset.category}`;
      if (preset.id === simCfg.presetId) {
        opt.selected = true;
      }
      select.appendChild(opt);
    }

    const labelInput = document.createElement("input");
    labelInput.type = "text";
    labelInput.className = "text-input";
    labelInput.value = simCfg.label;
    labelInput.maxLength = 24;
    labelInput.placeholder = "Panel label";
    labelInput.setAttribute("aria-label", `Panel ${idx + 1} label`);

    select.addEventListener("change", () => {
      const nextPreset = getPreset(select.value);
      const prevPreset = DAMAGE_PRESETS.find((p) => p.label === labelInput.value.trim());
      if (!labelInput.value.trim() || prevPreset) {
        labelInput.value = nextPreset.label;
      }
    });

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "icon-btn";
    removeBtn.textContent = "×";
    removeBtn.title = "Remove simulation panel";
    removeBtn.disabled = draft.simulations.length <= 1;
    removeBtn.addEventListener("click", () => {
      const current = readConfigDraft();
      if (current.simulations.length <= 1) return;
      current.simulations.splice(idx, 1);
      renderConfigEditor(current);
    });

    row.append(select, labelInput, removeBtn);
    panelConfigListEl.appendChild(row);
  });
  btnAddPanel.disabled = draft.simulations.length >= MAX_PANELS;
}

function readConfigDraft() {
  const healthRows = Array.from(healthListEl.querySelectorAll(".config-row"));
  // Rows are displayed top-to-bottom; store bottom-to-top to match config.json
  const healths = healthRows
    .map((row) => ({
      idx: Number(row.dataset.healthIndex),
      val: row.querySelector("input").value.trim(),
    }))
    .sort((a, b) => a.idx - b.idx)
    .map((item) => item.val);

  const simRows = Array.from(panelConfigListEl.querySelectorAll(".panel-row"));
  const simulations = simRows.map((row) => {
    const presetId = row.querySelector("select").value;
    const preset = getPreset(presetId);
    const label = row.querySelector("input").value.trim() || preset.label;
    return { presetId, label };
  });

  return { healths, simulations };
}

function showConfigError(msg) {
  configErrorEl.textContent = msg;
  configErrorEl.hidden = false;
}

function applyConfigDraft() {
  const draft = readConfigDraft();
  if (draft.healths.length === 0) {
    showConfigError("At least one box layer is required.");
    return;
  }
  if (draft.simulations.length === 0) {
    showConfigError("At least one simulation panel is required.");
    return;
  }

  // Validate all healths via BigInt parser
  for (let i = 0; i < draft.healths.length; i++) {
    try {
      parseHealth(draft.healths[i]);
    } catch (err) {
      showConfigError(`Layer ${i + 1}: ${err.message}`);
      return;
    }
  }

  // Validate all presets
  for (const s of draft.simulations) {
    try {
      getPreset(s.presetId);
    } catch (err) {
      showConfigError(err.message);
      return;
    }
  }

  configErrorEl.hidden = true;
  activeConfig = draft;
  configDrawerEl.hidden = true;
  btnToggleConfig.setAttribute("aria-expanded", "false");
  resetRace();
}

/* ---------- Event Wiring ---------- */

btnRestart.addEventListener("click", () => {
  resetRace();
});

btnPause.addEventListener("click", () => {
  paused = !paused;
  syncPauseButton();
  updateReadouts();
});

btnToggleConfig.addEventListener("click", () => {
  const isOpen = !configDrawerEl.hidden;
  configDrawerEl.hidden = isOpen;
  btnToggleConfig.setAttribute("aria-expanded", String(!isOpen));
  if (!isOpen) {
    renderConfigEditor(cloneConfig(activeConfig));
  }
});

btnAddHealth.addEventListener("click", () => {
  const draft = readConfigDraft();
  if (draft.healths.length >= MAX_BOXES) return;
  draft.healths.push("1e3");
  renderConfigEditor(draft);
});

btnAddPanel.addEventListener("click", () => {
  const draft = readConfigDraft();
  if (draft.simulations.length >= MAX_PANELS) return;
  const used = new Set(draft.simulations.map((s) => s.presetId));
  const nextPreset = DAMAGE_PRESETS.find((p) => !used.has(p.id)) || DAMAGE_PRESETS[2];
  draft.simulations.push({ presetId: nextPreset.id, label: nextPreset.label });
  renderConfigEditor(draft);
});

btnApplyConfig.addEventListener("click", applyConfigDraft);

btnResetConfig.addEventListener("click", () => {
  activeConfig = cloneConfig(DEFAULT_CONFIG);
  renderConfigEditor(cloneConfig(activeConfig));
  resetRace();
});

window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) {
    return;
  }
  if (e.code === "Space") {
    e.preventDefault();
    paused = !paused;
    syncPauseButton();
    updateReadouts();
  } else if (e.key === "r" || e.key === "R") {
    resetRace();
  }
});

// Boot
buildSpeedButtons();
renderConfigEditor(cloneConfig(activeConfig));
resetRace();
rafId = requestAnimationFrame(frameLoop);

// Expose clean debug hook without polluting globals
window.__factorialBall = {
  getSimulations: () => sims,
  getConfig: () => cloneConfig(activeConfig),
  resetRace,
};
