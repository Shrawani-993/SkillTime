"""Store per-user transaction histories in singly linked lists."""


class Node:
    """A linked-list node containing one transaction record."""

    def __init__(self, record: dict, next_node=None):
        """Create a node for record and optionally link it to another node."""
        self.record = record
        self.next = next_node


class TransactionLinkedList:
    """A singly linked list of transaction records, newest first."""

    def __init__(self):
        """Create an empty transaction history."""
        self.head = None

    def add_transaction(self, record: dict) -> None:
        """Insert a transaction at the head of the history.

        Time complexity: O(1).
        """
        # Histories are always added at the front, so a linked list inserts
        # each new record in constant time without shifting older records.
        self.head = Node(record, self.head)

    def remove_first_matching(self, record: dict) -> bool:
        """Remove the first record equal to record; return whether found.

        Time complexity: O(n), where n is the number of records.
        """
        previous = None
        current = self.head

        while current is not None:
            if current.record == record:
                if previous is None:
                    self.head = current.next
                else:
                    previous.next = current.next
                return True
            previous = current
            current = current.next

        return False

    def display_history(self) -> None:
        """Print the history as a table, newest transaction first.

        Time complexity: O(n), where n is the number of records.
        """
        headers = ("date", "partner", "skill", "hours", "credits")
        widths = (12, 20, 20, 10, 10)
        header_line = " | ".join(
            header.ljust(width) for header, width in zip(headers, widths)
        )
        separator = "-+-".join("-" * width for width in widths)

        print(header_line)
        print(separator)
        current = self.head
        while current is not None:
            record = current.record
            values = (
                record.get("date", ""),
                record.get("partner", ""),
                record.get("skill", ""),
                record.get("hours", ""),
                record.get("credits", ""),
            )
            print(
                " | ".join(
                    str(value)[:width].ljust(width)
                    for value, width in zip(values, widths)
                )
            )
            current = current.next

    def total_hours(self):
        """Return the sum of the hours in all transaction records.

        Time complexity: O(n), where n is the number of records.
        """
        total = 0
        current = self.head
        while current is not None:
            total += current.record.get("hours", 0)
            current = current.next
        return total

    def to_list(self) -> list:
        """Return transaction records as a list, newest first.

        Time complexity: O(n), where n is the number of records.
        """
        records = []
        current = self.head
        while current is not None:
            records.append(current.record)
            current = current.next
        return records


class HistoryManager:
    """Manage a separate linked-list transaction history for each user."""

    def __init__(self):
        """Create an empty mapping of user IDs to transaction histories."""
        self.histories = {}

    def get_history(self, user_id) -> TransactionLinkedList:
        """Return the user's history, creating an empty one when needed.

        Time complexity: O(1) average.
        """
        if user_id not in self.histories:
            self.histories[user_id] = TransactionLinkedList()
        return self.histories[user_id]

    def add_transaction(self, user_id, record: dict) -> None:
        """Add a record to the user's history, creating it on first use.

        Time complexity: O(1) average.
        """
        self.get_history(user_id).add_transaction(record)


if __name__ == "__main__":
    history = TransactionLinkedList()
    older = {
        "date": "2026-12-01",
        "partner": "Morgan",
        "skill": "Guitar",
        "hours": 1.5,
        "credits": 2,
    }
    newer = {
        "date": "2026-12-02",
        "partner": "Riley",
        "skill": "Cooking",
        "hours": 2,
        "credits": 3,
    }

    history.add_transaction(older)
    history.add_transaction(newer)
    assert history.head.record == newer
    assert history.to_list() == [newer, older]
    assert history.total_hours() == 3.5
    assert history.remove_first_matching(newer)
    assert history.to_list() == [older]
    assert not history.remove_first_matching(newer)

    manager = HistoryManager()
    assert manager.get_history("user-1") is manager.get_history("user-1")
    manager.add_transaction("user-1", newer)
    assert manager.get_history("user-1").to_list() == [newer]
    assert manager.get_history("user-2").to_list() == []
