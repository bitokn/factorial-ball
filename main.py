import sys
import time
import pygame
from ball import Ball
from world import World
from box import Box

WIDTH, HEIGHT = 800, 600
BOX_H = 30
FPS = 60

DEFAULT_COLORS = [
    "#FFE119", "#F58231", "#911EB4", "#42D4F4", "#F032E6",
    "#BFEF45", "#FABED4", "#469990", "#DCBEFF", "#9A6324",
    "#FFFAC8", "#800000", "#AAFFC3", "#808000", "#FFD8B1",
    "#000075", "#A9A9A9", "#FFD700", "#8B4513", "#D2B48C",
]

def hex_to_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

def parse_health(s):
    return int(float(s))

def parse_args():
    args = sys.argv[1:]
    if not args:
        return []
    try:
        n = int(args[0])
        healths_raw = [parse_health(a) for a in args[1:]]
    except ValueError:
        print("Usage: python main.py <n_boxes> [h1 h2 ... hn]  (e.g. 3 1e3 1e10 1e15)")
        sys.exit(1)
    if not healths_raw:
        print("Usage: python main.py <n_boxes> <health> [h2 ... hn]")
        sys.exit(1)
    healths = (healths_raw * ((n // len(healths_raw)) + 1))[:n]
    return healths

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
    mantissa = h / 10**exp
    return f"{mantissa:.1f}e{exp}"

pygame.init()
screen = pygame.display.set_mode((WIDTH, HEIGHT))
pygame.display.set_caption("Bouncing Ball")
clock = pygame.time.Clock()
font_small = pygame.font.SysFont(None, 22)
font_large = pygame.font.SysFont(None, 64)
font_mid   = pygame.font.SysFont(None, 36)

world = World(WIDTH, HEIGHT)
ball = Ball(x=WIDTH // 2, y=100, radius=20, vx=200, vy=0)

healths = parse_args()
boxes = [
    Box(x=0, y=HEIGHT - BOX_H * (i + 1), width=WIDTH, height=BOX_H, health=h)
    for i, h in enumerate(healths)
]
colors = [hex_to_rgb(DEFAULT_COLORS[i % len(DEFAULT_COLORS)]) for i in range(len(boxes))]

start_time = time.time()
elapsed = None  # set on game end

running = True
while running:
    dt = clock.tick(FPS) / 1000.0

    for event in pygame.event.get():
        if event.type == pygame.QUIT:
            running = False
        if elapsed is not None and event.type == pygame.KEYDOWN:
            running = False

    if elapsed is None:
        ball.update(dt, world.gravity)
        damage = fib(ball.bounce_count + 1)
        for box in boxes:
            if box.alive:
                if box.resolve_collision(ball, damage):
                    ball.bounce_count += 1
                    break  # one box hit per frame
        hit_floor = world.resolve_collisions(ball)
        all_clear = not any(b.alive for b in boxes)
        if hit_floor and all_clear:
            elapsed = time.time() - start_time
            print(f"Finished in {elapsed:.2f}s")

    # --- draw ---
    screen.fill((30, 30, 30))
    pygame.draw.rect(screen, (200, 200, 200), (0, 0, WIDTH, HEIGHT), 2)

    for box, color in zip(boxes, colors):
        if box.alive:
            pygame.draw.rect(screen, color, (box.x, box.y, box.width, box.height))
            label = font_small.render(fmt_health(box.health), True, (20, 20, 20))
            screen.blit(label, (box.x + box.width // 2 - label.get_width() // 2,
                                 box.y + box.height // 2 - label.get_height() // 2))

    pygame.draw.circle(screen, (220, 80, 80), (int(ball.x), int(ball.y)), ball.radius)

    if elapsed is not None:
        overlay = pygame.Surface((WIDTH, HEIGHT), pygame.SRCALPHA)
        overlay.fill((0, 0, 0, 160))
        screen.blit(overlay, (0, 0))
        t_surf = font_large.render(f"{elapsed:.2f}s", True, (255, 255, 255))
        sub_surf = font_mid.render("press any key to exit", True, (180, 180, 180))
        screen.blit(t_surf, (WIDTH // 2 - t_surf.get_width() // 2, HEIGHT // 2 - 50))
        screen.blit(sub_surf, (WIDTH // 2 - sub_surf.get_width() // 2, HEIGHT // 2 + 20))

    pygame.display.flip()

pygame.quit()
