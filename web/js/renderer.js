/**
 * Canvas 2D renderer for an 800x600 logical Simulation panel.
 */

import { fmtHealth } from "./damage.js";

/**
 * Compute relative luminance of a #RRGGBB hex string to pick readable text color.
 * @param {string} hex
 * @returns {number}
 */
function hexLuminance(hex) {
  const clean = hex.replace("#", "");
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Compute remaining health fraction in [0, 1] safely for arbitrary BigInt values.
 * @param {bigint} current
 * @param {bigint} max
 * @returns {number}
 */
function healthRatio(current, max) {
  if (current <= 0n || max <= 0n) return 0;
  if (current >= max) return 1;
  return Number((current * 1000n) / max) / 1000;
}

/**
 * Configure a canvas element for crisp HiDPI rendering of logical (w x h) coordinates.
 * @param {HTMLCanvasElement} canvas
 * @param {number} logicalW
 * @param {number} logicalH
 */
export function prepareCanvas(canvas, logicalW, logicalH) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(logicalW * dpr);
  const targetH = Math.round(logicalH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

/**
 * Render one Simulation frame onto its canvas.
 * @param {HTMLCanvasElement} canvas
 * @param {import("./physics.js").Simulation} sim
 * @param {{ isWinner?: boolean }} [options]
 */
export function renderSimulation(canvas, sim, options = {}) {
  const { isWinner = false } = options;
  const ctx = prepareCanvas(canvas, sim.width, sim.height);
  const w = sim.width;
  const h = sim.height;

  // Arena background matching Python (30, 30, 30)
  ctx.fillStyle = "#1e1e1e";
  ctx.fillRect(0, 0, w, h);

  // Subtle floor line indicator
  ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, h - 0.5);
  ctx.lineTo(w, h - 0.5);
  ctx.stroke();

  // Panel title at top center
  ctx.save();
  ctx.font = '600 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = "#d4d8de";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(sim.label, w / 2, 12);
  ctx.restore();

  // Boxes stacked bottom-up
  for (let i = 0; i < sim.boxes.length; i++) {
    const box = sim.boxes[i];
    if (!box.alive) continue;

    const color = sim.colors[i];
    const ratio = healthRatio(box.health, box.maxHealth);

    // Depleted track backdrop
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    ctx.fillRect(box.x, box.y, box.width, box.height);

    // Remaining health bar (centered full-width shrink or left-to-right; keep full box tinted + crisp fill)
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(box.x, box.y, box.width, box.height);

    ctx.globalAlpha = 1;
    const fillW = Math.max(2, box.width * ratio);
    ctx.fillRect(box.x, box.y, fillW, box.height);

    // Hit flash highlight
    if (box.hitFlash > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(box.hitFlash * 0.42).toFixed(3)})`;
      ctx.fillRect(box.x, box.y, box.width, box.height);
    }

    // Crisp horizontal separator
    ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
    ctx.fillRect(box.x, box.y, box.width, 1);

    // Health label
    const isLight = hexLuminance(color) > 0.42 && ratio > 0.45;
    ctx.save();
    ctx.font = '700 16px "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace';
    ctx.fillStyle = isLight ? "#141414" : "#f5f7fa";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(fmtHealth(box.health), box.x + box.width / 2, box.y + box.height / 2 + 0.5);
    ctx.restore();
  }

  // Subtle impact rings on bounce
  for (const ring of sim.impactRings) {
    const radius = 14 + ring.t * (ring.destroyed ? 64 : 38);
    const alpha = (1 - ring.t) * (ring.destroyed ? 0.55 : 0.35);
    ctx.save();
    ctx.strokeStyle = ring.destroyed
      ? `rgba(245, 197, 66, ${alpha.toFixed(3)})`
      : `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
    ctx.lineWidth = ring.destroyed ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, radius, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Subtle motion trail
  const trailLen = sim.trail.length;
  for (let i = 0; i < trailLen; i++) {
    const pt = sim.trail[i];
    const frac = (i + 1) / (trailLen + 1);
    ctx.fillStyle = `rgba(220, 80, 80, ${(frac * 0.16).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, sim.ball.radius * (0.45 + 0.45 * frac), 0, Math.PI * 2);
    ctx.fill();
  }

  // Ball matching Python (220, 80, 80) with subtle depth highlight
  const bx = sim.ball.x;
  const by = sim.ball.y;
  const br = sim.ball.radius;
  const grad = ctx.createRadialGradient(
    bx - br * 0.3,
    by - br * 0.3,
    br * 0.12,
    bx,
    by,
    br,
  );
  grad.addColorStop(0, "#f07878");
  grad.addColorStop(0.65, "#dc5050");
  grad.addColorStop(1, "#a83232");

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(bx, by, br, 0, Math.PI * 2);
  ctx.fill();

  // Crisp border frame matching Python (200, 200, 200) at subtle contrast
  ctx.strokeStyle = "#484e57";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, w - 2, h - 2);

  // Completion overlay
  if (sim.elapsed !== null) {
    ctx.fillStyle = "rgba(12, 14, 18, 0.72)";
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    if (isWinner) {
      ctx.font = '700 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = "#34d399";
      ctx.fillText("WINNER", w / 2, h / 2 - 66);
    }

    ctx.font = '700 60px "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace';
    ctx.fillStyle = "#ffffff";
    ctx.fillText(`${sim.elapsed.toFixed(2)}s`, w / 2, h / 2 - 14);

    ctx.font = '600 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillStyle = "#c9d1d9";
    ctx.fillText(sim.label, w / 2, h / 2 + 38);

    ctx.font = '500 16px "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace';
    ctx.fillStyle = "#8b949e";
    ctx.fillText(`${sim.ball.bounceCount} bounces`, w / 2, h / 2 + 70);

    ctx.restore();
  }
}
