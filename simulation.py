import time
import math
from math import factorial
import pygame
from ball import Ball
from world import World
from box import Box

DEFAULT_COLORS = [
    "#FFE119", "#F58231", "#911EB4", "#42D4F4", "#F032E6",
    "#BFEF45", "#FABED4", "#469990", "#DCBEFF", "#9A6324",
    "#FFFAC8", "#800000", "#AAFFC3", "#808000", "#FFD8B1",
    "#000075", "#A9A9A9", "#FFD700", "#8B4513", "#D2B48C",
]

def hex_to_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

def fib(n):
    a, b = 1, 1
    for _ in range(n - 1):
        a, b = b, a + b
    return a

def fmt_health(h):
    if h <= 0:
        return "0"
    if h < 1_000:
        return str(h)
    exp = len(str(int(h))) - 1
    mantissa = h / 10 ** exp
    return f"{mantissa:.1f}e{exp}"

def make_damage_fn(expr):
    _ns = {"fib": fib, "factorial": factorial, "math": math}
    _ns.update({k: getattr(math, k) for k in dir(math) if not k.startswith("_")})
    _compiled = compile(expr, "<damage_fn>", "eval")
    def fn(n):
        return int(eval(_compiled, {**_ns, "n": n}))
    return fn


class Simulation:
    BOX_H = 30

    def __init__(self, width, height, healths, damage_fn, label, colors):
        self.width = width
        self.height = height
        self.world = World(width, height)
        self.ball = Ball(x=width // 2, y=100, radius=20, vx=200, vy=0)
        self.boxes = [
            Box(x=0, y=height - self.BOX_H * (i + 1), width=width, height=self.BOX_H, health=h)
            for i, h in enumerate(healths)
        ]
        self.colors = colors
        self.damage_fn = damage_fn
        self.label = label
        self.start_time = None
        self.elapsed = None
        self.surface = pygame.Surface((width, height))
        # vertical mechanical energy: conserved exactly at every bounce
        self.ball.E_vertical = (
            self.world.gravity * (height - self.ball.radius - self.ball.y)
            + 0.5 * self.ball.vy ** 2
        )

    def start(self):
        self.start_time = time.time()

    def update(self, dt):
        if self.elapsed is not None or self.start_time is None:
            return
        damage = self.damage_fn(self.ball.bounce_count + 1)
        hit_floor, hit_box = self.world.step(self.ball, dt, self.boxes)
        if hit_box is not None:
            hit_box.health -= damage
            self.ball.bounce_count += 1
        if hit_floor and not any(b.alive for b in self.boxes):
            self.elapsed = time.time() - self.start_time

    def draw(self, font_small, font_large, font_mid):
        surf = self.surface
        surf.fill((30, 30, 30))
        pygame.draw.rect(surf, (200, 200, 200), (0, 0, self.width, self.height), 2)

        lbl = font_mid.render(self.label, True, (200, 200, 200))
        surf.blit(lbl, (self.width // 2 - lbl.get_width() // 2, 8))

        for box, color in zip(self.boxes, self.colors):
            if box.alive:
                pygame.draw.rect(surf, color, (box.x, box.y, box.width, box.height))
                health_lbl = font_small.render(fmt_health(box.health), True, (20, 20, 20))
                surf.blit(health_lbl, (
                    box.x + box.width // 2 - health_lbl.get_width() // 2,
                    box.y + box.height // 2 - health_lbl.get_height() // 2,
                ))

        pygame.draw.circle(surf, (220, 80, 80), (int(self.ball.x), int(self.ball.y)), self.ball.radius)

        if self.elapsed is not None:
            overlay = pygame.Surface((self.width, self.height), pygame.SRCALPHA)
            overlay.fill((0, 0, 0, 160))
            surf.blit(overlay, (0, 0))
            t_surf = font_large.render(f"{self.elapsed:.2f}s", True, (255, 255, 255))
            sub_surf = font_mid.render(self.label, True, (180, 180, 180))
            surf.blit(t_surf, (self.width // 2 - t_surf.get_width() // 2, self.height // 2 - 50))
            surf.blit(sub_surf, (self.width // 2 - sub_surf.get_width() // 2, self.height // 2 + 20))

        return surf
