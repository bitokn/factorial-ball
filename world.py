import math

class World:
    def __init__(self, width, height, gravity=980):
        self.width = width
        self.height = height
        self.gravity = gravity

    def step(self, ball, dt, boxes=None):
        """Advance ball by dt and resolve collisions.
        Returns (hit_floor, hit_box_or_None).
        """
        if boxes is None:
            boxes = []
        ball.update(dt, self.gravity)
        return self._resolve(ball, boxes)

    def _normalize_vy(self, ball):
        h = self.height - ball.radius - ball.y
        ke = max(0.0, ball.E_vertical - self.gravity * h)
        ball.vy = math.copysign(math.sqrt(2.0 * ke), ball.vy)

    def _resolve(self, ball, boxes):
        r = ball.radius
        hit_floor = False
        hit_box = None

        if ball.x - r < 0:
            ball.x = r
            ball.vx = abs(ball.vx)
        elif ball.x + r > self.width:
            ball.x = self.width - r
            ball.vx = -abs(ball.vx)

        for box in boxes:
            if not box.alive:
                continue
            top = box.y
            bottom = box.y + box.height
            if ball.y + r > top and ball.y - r < bottom:
                over_top = (ball.y + r) - top
                over_bot = bottom - (ball.y - r)
                if over_top <= over_bot and ball.vy > 0:
                    ball.y = top - r
                    ball.vy = -abs(ball.vy)
                    self._normalize_vy(ball)
                    hit_box = box
                elif over_bot < over_top and ball.vy < 0:
                    ball.y = bottom + r
                    ball.vy = abs(ball.vy)
                    self._normalize_vy(ball)
                    hit_box = box
                break

        if ball.y - r < 0:
            ball.y = r
            ball.vy = abs(ball.vy)
            self._normalize_vy(ball)
        elif ball.y + r > self.height:
            ball.y = self.height - r
            ball.vy = -abs(ball.vy)
            self._normalize_vy(ball)
            hit_floor = True

        return hit_floor, hit_box
