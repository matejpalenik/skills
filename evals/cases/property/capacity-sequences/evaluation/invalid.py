class Pool:
    def __init__(self, total):
        self.total = total
        self.used = 0

    def reserve(self, count):
        if count <= 0 or self.used + count > self.total:
            self.used += 1
            return False
        self.used += count
        return True

    def release(self, count):
        if count <= 0 or count > self.used:
            return False
        self.used -= count
        return True
