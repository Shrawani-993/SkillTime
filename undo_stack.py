"""Undo recent transactions using a last-in, first-out stack."""


class UndoStack:
    """Keep transaction records in the order they can be undone."""

    def __init__(self):
        """Create an empty undo stack."""
        self._stack = []

    def push(self, record: dict) -> None:
        """Add a transaction record to the top of the stack."""
        self._stack.append(record)

    def pop(self):
        """Remove and return the newest record, or None when empty."""
        if self.is_empty():
            return None
        return self._stack.pop()

    def peek(self):
        """Return the newest record without removing it, or None when empty."""
        if self.is_empty():
            return None
        return self._stack[-1]

    def is_empty(self) -> bool:
        """Return whether the stack contains no records."""
        return len(self._stack) == 0

    def undo_last(self, user_manager, history_manager) -> bool:
        """Undo the newest transaction in balances and both user histories.

        The stack's LIFO order matches undo semantics: the most recent action
        must be reversed before earlier actions.
        """
        record = self.peek()
        if record is None:
            print("Cannot undo: the undo stack is empty.")
            return False

        requester_id = record.get("requester_id", record.get("requester"))
        provider_id = record.get("provider_id", record.get("provider"))
        credits = record["credits"]
        if requester_id is None or provider_id is None:
            raise KeyError("transaction must identify requester and provider")
        if isinstance(credits, bool) or not isinstance(credits, int) or credits < 0:
            raise ValueError("transaction credits must be a non-negative integer")

        requester = user_manager.get_user(requester_id)
        provider = user_manager.get_user(provider_id)
        if requester is None or provider is None:
            print("Cannot undo: requester or provider does not exist.")
            return False
        if provider["balance"] - credits < -2:
            print("Cannot undo: provider balance would fall below -2.")
            return False

        requester_history = history_manager.get_history(requester_id)
        provider_history = history_manager.get_history(provider_id)
        if (
            record not in requester_history.to_list()
            or record not in provider_history.to_list()
        ):
            print("Cannot undo: transaction is missing from a user history.")
            return False

        if not user_manager.update_balance(provider_id, -credits, track_earned=False):
            return False
        if not user_manager.update_balance(requester_id, credits, track_earned=False):
            user_manager.update_balance(provider_id, credits, track_earned=False)
            return False

        user_manager.deduct_earned(provider_id, credits)
        requester_history.remove_first_matching(record)
        provider_history.remove_first_matching(record)
        self.pop()
        return True


if __name__ == "__main__":
    from transaction_history import HistoryManager
    from user_manager import UserManager

    users = UserManager()
    assert users.add_user("requester", "Requester")
    assert users.add_user("provider", "Provider")
    assert users.update_balance("requester", -2)
    assert users.update_balance("provider", 2)

    transaction = {
        "requester_id": "requester",
        "provider_id": "provider",
        "date": "2026-12-05",
        "partner": "Provider",
        "skill": "Piano",
        "hours": 1,
        "credits": 2,
    }
    histories = HistoryManager()
    histories.add_transaction("requester", transaction)
    histories.add_transaction("provider", transaction)

    undo_stack = UndoStack()
    assert undo_stack.is_empty()
    undo_stack.push(transaction)
    assert undo_stack.peek() == transaction
    assert undo_stack.undo_last(users, histories)
    assert undo_stack.is_empty()
    assert users.get_user("requester")["balance"] == 2
    assert users.get_user("provider")["balance"] == 2
    assert histories.get_history("requester").to_list() == []
    assert histories.get_history("provider").to_list() == []

    assert not undo_stack.undo_last(users, histories)
