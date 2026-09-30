import sys
import json
import pygame
from simulation import Simulation, make_damage_fn, hex_to_rgb, DEFAULT_COLORS

SIM_W, SIM_H = 800, 600
DIVIDER = 4
FPS = 60

config_path = sys.argv[1] if len(sys.argv) > 1 else "config.json"
with open(config_path) as f:
    cfg = json.load(f)

healths = [int(float(h)) for h in cfg["healths"]]
colors = [hex_to_rgb(DEFAULT_COLORS[i % len(DEFAULT_COLORS)]) for i in range(len(healths))]

sims = [
    Simulation(
        width=SIM_W, height=SIM_H,
        healths=healths,
        damage_fn=make_damage_fn(s["damage_fn"]),
        label=s.get("label", s["damage_fn"]),
        colors=colors,
    )
    for s in cfg["simulations"]
]

pygame.init()
n = len(sims)
screen = pygame.display.set_mode((SIM_W * n + DIVIDER * (n - 1), SIM_H))
pygame.display.set_caption("Factorial Ball")
clock = pygame.time.Clock()

font_small = pygame.font.SysFont(None, 22)
font_large = pygame.font.SysFont(None, 64)
font_mid   = pygame.font.SysFont(None, 36)

for sim in sims:
    sim.start()

running = True
while running:
    dt = clock.tick(FPS) / 1000.0

    for event in pygame.event.get():
        if event.type == pygame.QUIT:
            running = False
        if all(s.elapsed is not None for s in sims) and event.type == pygame.KEYDOWN:
            running = False

    for sim in sims:
        was_done = sim.elapsed is not None
        sim.update(dt)
        if not was_done and sim.elapsed is not None:
            print(f"{sim.label}: {sim.elapsed:.2f}s")

    screen.fill((10, 10, 10))
    x = 0
    for sim in sims:
        screen.blit(sim.draw(font_small, font_large, font_mid), (x, 0))
        x += SIM_W + DIVIDER

    pygame.display.flip()

pygame.quit()
