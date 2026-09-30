class Ball:
    def __init__(self, x, y, radius, vx=0, vy=0):
        self.x = x
        self.y = y
        self.radius = radius
        self.vx = vx
        self.vy = vy
        self.bounce_count = 0
        self.E_vertical = 0.0  # set by Simulation after construction

    def update(self, dt, gravity):
        self.y  += self.vy * dt + 0.5 * gravity * dt * dt
        self.vy += gravity * dt
        self.x  += self.vx * dt
