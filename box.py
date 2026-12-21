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
