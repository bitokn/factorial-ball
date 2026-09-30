class World:
    def __init__(self, width, height, gravity=980):
        self.width = width
        self.height = height
        self.gravity = gravity  # pixels/s^2

    def resolve_collisions(self, ball):
        """Returns True if the ball hit the floor this frame."""
        r = ball.radius
        hit_floor = False

        if ball.x - r < 0:
            ball.x = r
            ball.vx = abs(ball.vx)
        elif ball.x + r > self.width:
            ball.x = self.width - r
            ball.vx = -abs(ball.vx)

        if ball.y - r < 0:
            ball.y = r
            ball.vy = abs(ball.vy)
        elif ball.y + r > self.height:
            ball.y = self.height - r
            ball.vy = -abs(ball.vy)
            hit_floor = True

        return hit_floor
