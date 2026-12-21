/**
 * Faithful JavaScript port of the Factorial Ball physics engine
 * (ball.py, box.py, world.py, simulation.py).
 */

import { getPreset, parseHealth } from "./damage.js";

export const SIM_W = 800;
export const SIM_H = 600;
export const BOX_H = 30;
export const GRAVITY = 980;
export const BALL_RADIUS = 20;
export const BALL_INIT_Y = 100;
export const BALL_INIT_VX = 200;
export const BALL_INIT_VY = 0;
export const FIXED_DT = 1 / 60;

export const DEFAULT_COLORS = Object.freeze([
  "#FFE119", "#F58231", "#911EB4", "#42D4F4", "#F032E6",
  "#BFEF45", "#FABED4", "#469990", "#DCBEFF", "#9A6324",
  "#FFFAC8", "#800000", "#AAFFC3", "#808000", "#FFD8B1",
  "#000075", "#A9A9A9", "#FFD700", "#8B4513", "#D2B48C",
]);

export const DEFAULT_CONFIG = Object.freeze({
  healths: ["1e15", "1e10", "1e3"],
  simulations: [
    { label: "fib(n)", presetId: "fib" },
    { label: "n!", presetId: "factorial" },
  ],
});

/**
 * Python math.copysign(mag, signVal) equivalent.
 * @param {number} mag
 * @param {number} signVal
 * @returns {number}
 */
export function copysign(mag, signVal) {
  const isNeg = signVal < 0 || Object.is(signVal, -0);
  return isNeg ? -Math.abs(mag) : Math.abs(mag);
}

export class Ball {
  constructor(x, y, radius, vx = 0, vy = 0) {
    this.x = x;
    this.y = y;
    this.radius = radius;
    this.vx = vx;
    this.vy = vy;
    this.bounceCount = 0;
    this.E_vertical = 0.0; // set by Simulation after construction
  }

  update(dt, gravity) {
    this.y += this.vy * dt + 0.5 * gravity * dt * dt;
    this.vy += gravity * dt;
    this.x += this.vx * dt;
  }
}

export class Box {
  constructor(x, y, width, height, health) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.health = typeof health === "bigint" ? health : parseHealth(health);
    this.maxHealth = this.health;
    this.hitFlash = 0; // visual-only decay in [0, 1]
  }

  get alive() {
    return this.health > 0n;
  }
}

export class World {
  constructor(width = SIM_W, height = SIM_H, gravity = GRAVITY) {
    this.width = width;
    this.height = height;
    this.gravity = gravity;
  }

  /**
   * Advance ball by dt and resolve collisions.
   * Returns { hitFloor: boolean, hitBox: Box | null }.
   */
  step(ball, dt, boxes = []) {
    ball.update(dt, this.gravity);
    return this._resolve(ball, boxes);
  }

  _normalizeVy(ball) {
    const h = this.height - ball.radius - ball.y;
    const ke = Math.max(0.0, ball.E_vertical - this.gravity * h);
    ball.vy = copysign(Math.sqrt(2.0 * ke), ball.vy);
  }

  _resolve(ball, boxes) {
    const r = ball.radius;
    let hitFloor = false;
    let hitBox = null;

    if (ball.x - r < 0) {
      ball.x = r;
      ball.vx = Math.abs(ball.vx);
    } else if (ball.x + r > this.width) {
      ball.x = this.width - r;
      ball.vx = -Math.abs(ball.vx);
    }

    for (const box of boxes) {
      if (!box.alive) {
        continue;
      }
      const top = box.y;
      const bottom = box.y + box.height;
      if (ball.y + r > top && ball.y - r < bottom) {
        const overTop = (ball.y + r) - top;
        const overBot = bottom - (ball.y - r);
        if (overTop <= overBot && ball.vy > 0) {
          ball.y = top - r;
          ball.vy = -Math.abs(ball.vy);
          this._normalizeVy(ball);
          hitBox = box;
        } else if (overBot < overTop && ball.vy < 0) {
          ball.y = bottom + r;
          ball.vy = Math.abs(ball.vy);
          this._normalizeVy(ball);
          hitBox = box;
        }
        break;
      }
    }

    if (ball.y - r < 0) {
      ball.y = r;
      ball.vy = Math.abs(ball.vy);
      this._normalizeVy(ball);
    } else if (ball.y + r > this.height) {
      ball.y = this.height - r;
      ball.vy = -Math.abs(ball.vy);
      this._normalizeVy(ball);
      hitFloor = true;
    }

    return { hitFloor, hitBox };
  }
}

export class Simulation {
  static BOX_H = BOX_H;

  /**
   * @param {object} opts
   * @param {number} [opts.width=800]
   * @param {number} [opts.height=600]
   * @param {Array<string|number|bigint>} opts.healths  Bottom-to-top box healths
   * @param {string} [opts.presetId]  Safe preset ID from DAMAGE_PRESETS
   * @param {(n: number) => bigint} [opts.damageFn]  Direct damage function (optional override)
   * @param {string} [opts.label]
   * @param {string[]} [opts.colors]
   */
  constructor({
    width = SIM_W,
    height = SIM_H,
    healths,
    presetId,
    damageFn,
    label,
    colors = DEFAULT_COLORS,
  }) {
    const preset = presetId ? getPreset(presetId) : null;
    const resolvedFn = damageFn || (preset ? preset.fn : null);
    if (typeof resolvedFn !== "function") {
      throw new Error("Simulation requires either a valid presetId or damageFn");
    }

    this.width = width;
    this.height = height;
    this.world = new World(width, height, GRAVITY);
    this.ball = new Ball(
      Math.floor(width / 2),
      BALL_INIT_Y,
      BALL_RADIUS,
      BALL_INIT_VX,
      BALL_INIT_VY,
    );

    const parsedHealths = healths.map((h) => parseHealth(h));
    this.boxes = parsedHealths.map(
      (h, i) =>
        new Box(
          0,
          height - Simulation.BOX_H * (i + 1),
          width,
          Simulation.BOX_H,
          h,
        ),
    );
    this.colors = parsedHealths.map((_, i) => colors[i % colors.length]);
    this.presetId = presetId || null;
    this.damageFn = resolvedFn;
    this.label = label || (preset ? preset.label : "custom");

    this.started = false;
    this.simTime = 0;
    this.elapsed = null;
    this.lastDamage = 0n;
    this.nextDamage = this.damageFn(1);

    // Visual-only state (does not affect physics)
    this.trail = [];
    this.impactRings = [];

    // Vertical mechanical energy: conserved exactly at every bounce
    this.ball.E_vertical =
      this.world.gravity * (height - this.ball.radius - this.ball.y) +
      0.5 * this.ball.vy * this.ball.vy;
  }

  start() {
    this.started = true;
  }

  get remainingBoxes() {
    let count = 0;
    for (const b of this.boxes) {
      if (b.alive) count++;
    }
    return count;
  }

  get activeBox() {
    for (let i = this.boxes.length - 1; i >= 0; i--) {
      if (this.boxes[i].alive) return this.boxes[i];
    }
    return null;
  }

  get totalHealthRemaining() {
    let total = 0n;
    for (const b of this.boxes) {
      if (b.alive) total += b.health;
    }
    return total;
  }

  update(dt) {
    if (this.elapsed !== null || !this.started) {
      return;
    }

    this.simTime += dt;

    // Decay visual-only effects
    for (const box of this.boxes) {
      if (box.hitFlash > 0) {
        box.hitFlash = Math.max(0, box.hitFlash - dt * 6);
      }
    }
    for (let i = this.impactRings.length - 1; i >= 0; i--) {
      this.impactRings[i].t += dt * 3.2;
      if (this.impactRings[i].t >= 1) {
        this.impactRings.splice(i, 1);
      }
    }

    const { hitFloor, hitBox } = this.world.step(this.ball, dt, this.boxes);

    // Record subtle trail point
    this.trail.push({ x: this.ball.x, y: this.ball.y });
    if (this.trail.length > 14) {
      this.trail.shift();
    }

    if (hitBox !== null) {
      const n = this.ball.bounceCount + 1;
      const damage = this.damageFn(n);
      hitBox.health -= damage;
      hitBox.hitFlash = 1;
      this.ball.bounceCount += 1;
      this.lastDamage = damage;
      this.nextDamage = this.damageFn(this.ball.bounceCount + 1);
      this.impactRings.push({
        x: this.ball.x,
        y: hitBox.y,
        destroyed: !hitBox.alive,
        t: 0,
      });
    }

    if (hitFloor && !this.boxes.some((b) => b.alive)) {
      this.elapsed = this.simTime;
    }
  }
}
