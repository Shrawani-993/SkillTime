"""Queue skill requests by urgency and arrival order."""

import heapq
from datetime import datetime, timezone
from itertools import count


class RequestQueue:
    """Prioritize urgent requests while preserving first-come-first-served ties."""

    def __init__(self):
        """Create an empty priority queue. Time complexity: O(1)."""
        self._heap = []
        self._counter = count(1)
        self._cancelled = set()
        self._pending_ids = set()

    def add_request(
        self, requester_id: str, skill: str, urgent: bool = False
    ) -> str:
        """Add a request and return its unique ID. Time complexity: O(log n)."""
        sequence = next(self._counter)
        request_id = f"request-{sequence}"
        request = {
            "request_id": request_id,
            "requester_id": requester_id,
            "skill": skill,
            "urgent": urgent,
            "time": datetime.now(timezone.utc).isoformat(),
        }
        priority = 0 if urgent else 1
        heapq.heappush(self._heap, (priority, sequence, request))
        self._pending_ids.add(request_id)
        return request_id

    def process_next(self) -> dict | None:
        """Pop the next uncancelled request, or None if none remain.

        Time complexity: O(log n) per popped heap item; cancelled entries are
        discarded lazily when they reach the top.
        """
        while self._heap:
            _, _, request = heapq.heappop(self._heap)
            request_id = request["request_id"]
            if request_id in self._cancelled:
                self._cancelled.remove(request_id)
                continue

            self._pending_ids.remove(request_id)
            return request
        return None

    def cancel_request(self, request_id: str) -> bool:
        """Mark a pending request cancelled without removing it from the heap.

        Time complexity: O(1) average.
        """
        if request_id not in self._pending_ids:
            return False

        # Lazy deletion keeps cancellation O(1); process_next skips the stale
        # heap entry when it reaches the top.
        self._cancelled.add(request_id)
        self._pending_ids.remove(request_id)
        return True

    def list_pending(self) -> list:
        """Return uncancelled requests in priority order without changing heap.

        Time complexity: O(n log n), where n is the number of queued entries.
        """
        entries = (
            entry for entry in self._heap
            if entry[2]["request_id"] not in self._cancelled
        )
        return [entry[2].copy() for entry in sorted(entries, key=lambda e: e[:2])]

    def size(self) -> int:
        """Return the number of pending requests in O(1) average time."""
        return len(self._pending_ids)


# A plain FIFO queue cannot serve an urgent request ahead of older regular
# requests. This priority queue orders by urgency first and its unique sequence
# counter second, so request dictionaries are never compared.


if __name__ == "__main__":
    from datetime import datetime

    queue = RequestQueue()
    regular_first = queue.add_request("user-1", "Guitar")
    urgent_cancelled = queue.add_request("user-2", "Python", urgent=True)
    urgent_first = queue.add_request("user-3", "Python", urgent=True)
    urgent_second = queue.add_request("user-4", "Cooking", urgent=True)
    regular_second = queue.add_request("user-5", "Design")

    assert len({regular_first, urgent_cancelled, urgent_first, urgent_second,
                regular_second}) == 5
    assert queue.cancel_request(urgent_cancelled)
    assert not queue.cancel_request(urgent_cancelled)
    assert queue.size() == 4
    pending = queue.list_pending()
    assert [request["request_id"] for request in pending] == [
        urgent_first,
        urgent_second,
        regular_first,
        regular_second,
    ]
    assert queue.size() == 4
    assert all(
        set(request) == {"request_id", "requester_id", "skill", "urgent", "time"}
        and isinstance(datetime.fromisoformat(request["time"]), datetime)
        for request in pending
    )
    assert queue.process_next()["request_id"] == urgent_first
    assert queue.process_next()["request_id"] == urgent_second
    assert queue.process_next()["request_id"] == regular_first
    assert queue.process_next()["request_id"] == regular_second
    assert queue.process_next() is None
    assert queue.size() == 0
