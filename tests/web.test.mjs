import test from "node:test";
import assert from "node:assert/strict";

import {
  DAMAGE_PRESETS,
  exp10,
  exp2,
  factorial,
  fib,
  fmtHealth,
  getPreset,
  linear,
  parseHealth,
  polynomial,
} from "../web/js/damage.js";
import {
  BALL_INIT_VX,
  BALL_INIT_Y,
  BALL_RADIUS,
  BOX_H,
  DEFAULT_CONFIG,
  FIXED_DT,
  GRAVITY,
  SIM_H,
  SIM_W,
  Simulation,
  World,
  Ball,
} from "../web/js/physics.js";

test("damage functions match expected mathematical sequences", () => {
  // Fibonacci: 1-indexed matching Python fib(n)
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6, 7, 10].map((n) => fib(n)),
    [1n, 1n, 2n, 3n, 5n, 8n, 13n, 55n],
  );
  assert.equal(fib(72), 498454011879264n);

  // Factorial
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6, 7].map((n) => factorial(n)),
    [1n, 2n, 6n, 24n, 120n, 720n, 5040n],
  );
  assert.equal(factorial(18), 6402373705728000n);
  assert.equal(factorial(20), 2432902008176640000n);

  // Exponential
  assert.equal(exp2(10), 1024n);
  assert.equal(exp10(15), 1000000000000000n);

  // Polynomial
  assert.equal(polynomial(5, 2n), 25n);
  assert.equal(polynomial(5, 3n), 125n);
  assert.equal(polynomial(5, 4n), 625n);

  // Linear
  assert.equal(linear(7, 1n), 7n);
  assert.equal(linear(7, 1000n), 7000n);
});

test("safe preset catalog covers required families and rejects unknown IDs", () => {
  const categories = new Set(DAMAGE_PRESETS.map((p) => p.category));
  for (const required of ["fib", "factorial", "exponential", "polynomial", "linear"]) {
    assert.ok(categories.has(required), `Missing preset category: ${required}`);
  }

  assert.equal(getPreset("fib").fn(7), 13n);
  assert.equal(getPreset("factorial").fn(5), 120n);
  assert.throws(() => getPreset("process.exit(1)"), /Unknown damage preset/);
});

test("parseHealth and fmtHealth handle large BigInts and scientific notation", () => {
  assert.equal(parseHealth("1e15"), 1000000000000000n);
  assert.equal(parseHealth("1e10"), 10000000000n);
  assert.equal(parseHealth("1e3"), 1000n);
  assert.equal(parseHealth("2.5e12"), 2500000000000n);
  assert.equal(parseHealth("1e30"), 10n ** 30n);

  assert.throws(() => parseHealth("0"));
  assert.throws(() => parseHealth("-100"));
  assert.throws(() => parseHealth("abc"));

  assert.equal(fmtHealth(0n), "0");
  assert.equal(fmtHealth(-5n), "0");
  assert.equal(fmtHealth(999n), "999");
  assert.equal(fmtHealth(1000n), "1.0e3");
  assert.equal(fmtHealth(1000000000000000n), "1.0e15");
  assert.equal(fmtHealth(498454011879264n), "5.0e14");
});

test("physics world conserves vertical mechanical energy across bounces", () => {
  const world = new World(SIM_W, SIM_H, GRAVITY);
  const ball = new Ball(SIM_W / 2, BALL_INIT_Y, BALL_RADIUS, BALL_INIT_VX, 0);
  const initialE =
    GRAVITY * (SIM_H - ball.radius - ball.y) + 0.5 * ball.vy * ball.vy;
  ball.E_vertical = initialE;

  let floorHits = 0;
  for (let i = 0; i < 600; i++) {
    const { hitFloor } = world.step(ball, FIXED_DT, []);
    if (hitFloor) {
      floorHits++;
      const currentE =
        GRAVITY * (SIM_H - ball.radius - ball.y) + 0.5 * ball.vy * ball.vy;
      assert.ok(
        Math.abs(currentE - initialE) < 1e-6,
        `Energy drift at floor bounce ${floorHits}: ${currentE} vs ${initialE}`,
      );
    }
  }
  assert.ok(floorHits >= 5, `Expected multiple floor bounces, got ${floorHits}`);
});

test("boxes stack bottom-up with exact Python geometry and constants", () => {
  const sim = new Simulation({
    healths: DEFAULT_CONFIG.healths,
    presetId: "fib",
    label: "fib(n)",
  });

  assert.equal(sim.width, 800);
  assert.equal(sim.height, 600);
  assert.equal(sim.ball.radius, 20);
  assert.equal(sim.ball.vx, 200);
  assert.equal(sim.world.gravity, 980);
  assert.equal(sim.boxes.length, 3);

  // Bottom box (index 0): 1e15 at y = 600 - 30 = 570
  assert.equal(sim.boxes[0].y, SIM_H - BOX_H);
  assert.equal(sim.boxes[0].health, 1000000000000000n);
  // Middle box (index 1): 1e10 at y = 600 - 60 = 540
  assert.equal(sim.boxes[1].y, SIM_H - BOX_H * 2);
  assert.equal(sim.boxes[1].health, 10000000000n);
  // Top box (index 2): 1e3 at y = 600 - 90 = 510
  assert.equal(sim.boxes[2].y, SIM_H - BOX_H * 3);
  assert.equal(sim.boxes[2].health, 1000n);
});

test("default race completes with fib in 72 bounces and factorial in 18 bounces", () => {
  const fibSim = new Simulation({
    healths: DEFAULT_CONFIG.healths,
    presetId: "fib",
    label: "fib(n)",
  });
  const factSim = new Simulation({
    healths: DEFAULT_CONFIG.healths,
    presetId: "factorial",
    label: "n!",
  });

  fibSim.start();
  factSim.start();

  const maxFrames = 60 * 300; // up to 5 minutes of simulated time
  for (let frame = 0; frame < maxFrames; frame++) {
    fibSim.update(FIXED_DT);
    factSim.update(FIXED_DT);
    if (fibSim.elapsed !== null && factSim.elapsed !== null) {
      break;
    }
  }

  assert.notEqual(factSim.elapsed, null, "factorial simulation should finish");
  assert.notEqual(fibSim.elapsed, null, "fib simulation should finish");

  assert.equal(factSim.ball.bounceCount, 18, "factorial should finish in 18 bounces");
  assert.equal(fibSim.ball.bounceCount, 72, "fib should finish in 72 bounces");
  assert.ok(factSim.elapsed < fibSim.elapsed, "factorial should beat fib");
  assert.equal(factSim.remainingBoxes, 0);
  assert.equal(fibSim.remainingBoxes, 0);
});
