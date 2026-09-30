class Box:
    def __init__(self, x, y, width, height, health):
        self.x = x
        self.y = y
        self.width = width
        self.height = height
        self.health = health

    @property
    def alive(self):
        return self.health > 0

    def resolve_collision(self, ball, damage):
        """Returns True if ball hit this box."""
        r = ball.radius
        top = self.y
        bottom = self.y + self.height

        if ball.y + r < top or ball.y - r > bottom:
            return False

        overlap_top = (ball.y + r) - top
        overlap_bottom = bottom - (ball.y - r)

        if overlap_top <= overlap_bottom and ball.vy > 0:
            ball.y = top - r
            ball.vy = -abs(ball.vy)
            self.health -= damage
            return True
        elif overlap_bottom < overlap_top and ball.vy < 0:
            ball.y = bottom + r
            ball.vy = abs(ball.vy)
            self.health -= damage
            return True
        return False
