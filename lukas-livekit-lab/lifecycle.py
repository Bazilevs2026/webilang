"""Pure lesson lifecycle used by the independent worker; monotonic seconds."""
class Lifecycle:
    def __init__(self, now, minutes):
        if minutes not in (10, 20, 40, 60):
            raise ValueError("invalid duration")
        self.minutes = minutes
        self.idle_since = now
        self.started_at = None
        self.ended = False

    def tick(self, now, learners):
        if self.ended:
            return "ended"
        # Do not revive a room after the grace deadline, even between poll ticks.
        if self.idle_since is not None and now - self.idle_since >= 300:
            self.ended = True
        if learners:
            self.idle_since = None
        elif self.idle_since is None:
            self.idle_since = now
        if self.started_at is not None and now - self.started_at >= self.minutes * 60:
            self.ended = True
        if self.ended:
            return "ended"
        return "active" if learners else "waiting"

    def start(self, now):
        if self.started_at is None:
            self.started_at = now
