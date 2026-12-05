"""Manage users and their balances, ratings, and availability."""


class UserManager:
    """Store users in a dictionary keyed by user ID."""

    def __init__(self):
        """Create an empty user registry."""
        # Time complexity: O(1).
        self.users = {}

    def add_user(self, user_id: str, name: str) -> bool:
        """Add a user, returning False for a duplicate ID or blank name."""
        # Time complexity: O(1) average.
        if user_id in self.users or not isinstance(name, str) or not name.strip():
            return False

        self.users[user_id] = {
            "name": name,
            "balance": 2,
            "rating": 0.0,
            "rating_count": 0,
            "credits_earned": 0,
            "available": True,
        }
        return True

    def update_balance(
        self, user_id: str, amount: int, track_earned: bool = True
    ) -> bool:
        """Apply an amount unless it would put the balance below -2.

        Positive amounts are also added to credits_earned when track_earned is
        True. Returns False without changing the user if the resulting balance
        would be below -2.
        """
        # Time complexity: O(1) average.
        user = self.users[user_id]
        new_balance = user["balance"] + amount
        if new_balance < -2:
            return False

        user["balance"] = new_balance
        if track_earned and amount > 0:
            user["credits_earned"] += amount
        return True

    def deduct_earned(self, user_id: str, amount: int) -> None:
        """Reduce credits_earned without going below zero when undoing a credit.

        Time complexity: O(1) average.
        """
        if amount <= 0:
            return
        user = self.users[user_id]
        user["credits_earned"] = max(0, user["credits_earned"] - amount)

    def update_rating(self, user_id: str, rating: float) -> None:
        """Add a rating from 1 to 5 and recalculate the running average.

        Raises ValueError if rating is outside the inclusive range 1 to 5.
        """
        # Time complexity: O(1) average.
        if (
            isinstance(rating, bool)
            or not isinstance(rating, (int, float))
            or not 1 <= rating <= 5
        ):
            raise ValueError("rating must be between 1 and 5")

        user = self.users[user_id]
        count = user["rating_count"]
        user["rating"] = (user["rating"] * count + rating) / (count + 1)
        user["rating_count"] = count + 1

    def set_available(self, user_id: str, available: bool) -> None:
        """Set a user's availability."""
        # Time complexity: O(1) average.
        self.users[user_id]["available"] = available

    def get_user(self, user_id: str):
        """Return a copy of the user's data, or None if the ID is unknown."""
        # Time complexity: O(1) average.
        user = self.users.get(user_id)
        return None if user is None else user.copy()

    def list_users(self) -> list:
        """Return copies of all user records."""
        # Time complexity: O(n), where n is the number of users.
        return [user.copy() for user in self.users.values()]


if __name__ == "__main__":
    manager = UserManager()

    assert manager.add_user("user-1", "Alex")
    assert not manager.add_user("user-1", "Another Alex")
    assert not manager.add_user("user-2", "   ")

    assert not manager.update_balance("user-1", -5)
    assert manager.get_user("user-1")["balance"] == 2
    assert manager.update_balance("user-1", 3)
    assert manager.get_user("user-1")["credits_earned"] == 3

    try:
        manager.update_rating("user-1", 6)
    except ValueError:
        pass
    else:
        raise AssertionError("an invalid rating should raise ValueError")

    manager.update_rating("user-1", 4)
    manager.update_rating("user-1", 2)
    assert manager.get_user("user-1")["rating"] == 3.0
    assert manager.get_user("user-1")["rating_count"] == 2
