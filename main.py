"""Interactive command-line application for the SkillTime community."""

import math
import sys
from datetime import date

from demo_data import load_demo_data
from matcher import SkillGraph
from request_queue import RequestQueue
from transaction_history import HistoryManager
from undo_stack import UndoStack
from user_manager import UserManager


class SkillTimeApp:
    """Coordinate users, skill matching, requests, histories, and undo."""

    def __init__(self):
        """Create an empty SkillTime application."""
        self.user_manager = UserManager()
        self.skill_graph = SkillGraph()
        self.request_queue = RequestQueue()
        self.history_manager = HistoryManager()
        self.undo_stack = UndoStack()
        self.active_services = {}
        self.skill_request_counts = {}

    @staticmethod
    def _read_required(prompt: str) -> str:
        """Read non-empty text, prompting again for blank input."""
        while True:
            value = input(prompt).strip()
            if value:
                return value
            print("Please enter a value; it cannot be empty.")

    @staticmethod
    def _read_integer(prompt: str, minimum: int, maximum: int) -> int:
        """Read an integer within an inclusive range."""
        while True:
            value = input(prompt).strip()
            try:
                number = int(value)
            except ValueError:
                print("Please enter a whole number.")
                continue
            if minimum <= number <= maximum:
                return number
            print(f"Enter a number from {minimum} to {maximum}.")

    @staticmethod
    def _read_rating() -> float:
        """Read a finite rating from 1 through 5."""
        while True:
            value = input("Rating (1 to 5): ").strip()
            try:
                rating = float(value)
            except ValueError:
                print("Please enter a number from 1 to 5.")
                continue
            if math.isfinite(rating) and 1 <= rating <= 5:
                return rating
            print("Rating must be a number from 1 to 5.")

    @staticmethod
    def _read_yes_no(prompt: str) -> bool:
        """Read a yes/no answer."""
        while True:
            answer = input(prompt).strip().lower()
            if answer in ("yes", "y"):
                return True
            if answer in ("no", "n"):
                return False
            print("Please answer yes or no.")

    def _known_user(self, prompt: str):
        """Return a known user's ID, or None after an unknown ID is entered."""
        user_id = self._read_required(prompt)
        if self.user_manager.get_user(user_id) is None:
            print(f"Unknown user ID: {user_id}.")
            return None
        return user_id

    @staticmethod
    def _show_menu() -> None:
        """Print the available menu actions."""
        print(
            "\nSkillTime Menu\n"
            "1 Register user\n"
            "2 Add a skill offered by a user\n"
            "3 Request a service\n"
            "4 Complete a service\n"
            "5 View balance and history of a user\n"
            "6 View pending requests\n"
            "7 Undo last transaction\n"
            "8 Rate provider (1 to 5)\n"
            "9 Community dashboard\n"
            "10 Load demo data\n"
            "0 Exit"
        )

    def run(self) -> None:
        """Run the interactive menu until the user exits."""
        actions = {
            1: self.register_user,
            2: self.add_skill,
            3: self.request_service,
            4: self.complete_service,
            5: self.view_account,
            6: self.view_pending_requests,
            7: self.undo_transaction,
            8: self.rate_provider,
            9: self.show_dashboard,
            10: self.load_demo,
        }
        while True:
            self._show_menu()
            choice = self._read_integer("Choose an option: ", 0, 10)
            if choice == 0:
                print("Goodbye.")
                return
            actions[choice]()

    def register_user(self) -> None:
        """Handle menu option 1: register a user."""
        # Option 1: collect a non-empty ID and name before registering.
        user_id = self._read_required("User ID: ")
        name = self._read_required("Name: ")
        if self.user_manager.add_user(user_id, name):
            print(f"Registered {name} ({user_id}) with 2 starting credits.")
        else:
            print(f"Could not register {user_id}; that ID may already exist.")

    def add_skill(self) -> None:
        """Handle menu option 2: add a user's offered skill."""
        # Option 2: link the selected user to a non-empty skill.
        user_id = self._known_user("User ID: ")
        if user_id is None:
            return
        skill = self._read_required("Skill offered: ")
        self.skill_graph.add_provider_skill(user_id, skill)
        print(f"{user_id} now offers {skill}.")

    def request_service(self) -> None:
        """Handle menu option 3: match or queue a service request."""
        # Option 3: match now when possible; otherwise ask urgency and queue it.
        requester_id = self._known_user("Requester ID: ")
        if requester_id is None:
            return
        skill = self._read_required("Skill requested: ")
        self.skill_request_counts[skill] = (
            self.skill_request_counts.get(skill, 0) + 1
        )

        provider_id = self.skill_graph.best_match(
            skill, self.user_manager, exclude_id=requester_id
        )
        if provider_id is not None:
            self.user_manager.set_available(provider_id, False)
            self.active_services[provider_id] = {
                "requester_id": requester_id,
                "skill": skill,
            }
            provider = self.user_manager.get_user(provider_id)
            print(
                f"Matched {skill}: provider {provider['name']} ({provider_id}) "
                f"is now busy."
            )
            return

        urgent = self._read_yes_no("No provider is available. Is this urgent? (yes/no): ")
        request_id = self.request_queue.add_request(requester_id, skill, urgent)
        urgency = "urgent" if urgent else "standard priority"
        print(f"Request {request_id} is in the queue ({urgency}).")

    def _serve_next_for_provider(self, provider_id: str) -> None:
        """Assign the first compatible queued request to a newly free provider."""
        offered_skills = self.skill_graph.provider_skills.get(provider_id, [])
        pending = self.request_queue.list_pending()
        match = next(
            (
                request
                for request in pending
                if request["skill"] in offered_skills
                and request["requester_id"] != provider_id
            ),
            None,
        )
        if match is None:
            print("No queued request matches this provider's skills.")
            return

        # Drain in priority order, then restore unmatched requests in that order.
        for _ in pending:
            self.request_queue.process_next()
        for request in pending:
            if request["request_id"] != match["request_id"]:
                self.request_queue.add_request(
                    request["requester_id"],
                    request["skill"],
                    request["urgent"],
                )

        self.active_services[provider_id] = {
            "requester_id": match["requester_id"],
            "skill": match["skill"],
        }
        self.user_manager.set_available(provider_id, False)
        requester = self.user_manager.get_user(match["requester_id"])
        requester_name = requester["name"] if requester else match["requester_id"]
        print(
            f"Queued request for {match['skill']} assigned to {provider_id}; "
            f"requester: {requester_name}."
        )

    def complete_service(self) -> None:
        """Handle menu option 4: complete an active service and record it."""
        # Option 4: settle credits, store the shared record, then serve the queue.
        provider_id = self._known_user("Provider ID: ")
        if provider_id is None:
            return
        service = self.active_services.get(provider_id)
        if service is None:
            print(f"{provider_id} has no active service to complete.")
            return

        hours = self._read_integer("Whole hours to complete: ", 1, 1000000)
        requester_id = service["requester_id"]
        requester = self.user_manager.get_user(requester_id)
        provider = self.user_manager.get_user(provider_id)
        if requester is None or provider is None:
            print("Cannot complete service: requester or provider no longer exists.")
            return
        if requester["balance"] - hours < -2:
            print(
                f"Payment refused: {requester['name']}'s balance cannot go below -2."
            )
            return

        if not self.user_manager.update_balance(requester_id, -hours):
            print("Payment refused: requester balance could not be updated.")
            return
        if not self.user_manager.update_balance(provider_id, hours):
            self.user_manager.update_balance(requester_id, hours)
            print("Payment failed: provider balance could not be updated.")
            return

        record = {
            "requester_id": requester_id,
            "provider_id": provider_id,
            "date": date.today().isoformat(),
            "partner": f"{requester['name']} / {provider['name']}",
            "skill": service["skill"],
            "hours": hours,
            "credits": hours,
        }
        self.history_manager.add_transaction(requester_id, record)
        self.history_manager.add_transaction(provider_id, record)
        self.undo_stack.push(record)
        del self.active_services[provider_id]
        self.user_manager.set_available(provider_id, True)
        print(
            f"Completed {service['skill']} service: {requester['name']} paid "
            f"{hours} credits to {provider['name']}."
        )
        self._serve_next_for_provider(provider_id)

    def view_account(self) -> None:
        """Handle menu option 5: display a user's balance and history."""
        # Option 5: display the selected user's current balance and records.
        user_id = self._known_user("User ID: ")
        if user_id is None:
            return
        user = self.user_manager.get_user(user_id)
        print(f"{user['name']} balance: {user['balance']} credits.")
        self.history_manager.get_history(user_id).display_history()

    def view_pending_requests(self) -> None:
        """Handle menu option 6: list pending requests."""
        # Option 6: show each queued request in priority order.
        pending = self.request_queue.list_pending()
        if not pending:
            print("There are no pending requests.")
            return
        for request in pending:
            requester = self.user_manager.get_user(request["requester_id"])
            requester_name = requester["name"] if requester else request["requester_id"]
            urgency = "URGENT" if request["urgent"] else "standard"
            print(
                f"{request['request_id']}: {request['skill']} requested by "
                f"{requester_name} ({urgency}, {request['time']})."
            )

    def undo_transaction(self) -> None:
        """Handle menu option 7: undo the most recent completed transaction."""
        # Option 7: delegate balance and history rollback to the undo stack.
        if self.undo_stack.undo_last(self.user_manager, self.history_manager):
            print("The last transaction was undone.")

    def rate_provider(self) -> None:
        """Handle menu option 8: add a rating for a known user."""
        # Option 8: validate the provider and rating before updating the average.
        provider_id = self._known_user("Provider ID to rate: ")
        if provider_id is None:
            return
        rating = self._read_rating()
        self.user_manager.update_rating(provider_id, rating)
        user = self.user_manager.get_user(provider_id)
        print(
            f"Rating saved for {user['name']}; new average: "
            f"{user['rating']:.2f} ({user['rating_count']} ratings)."
        )

    def show_dashboard(self) -> None:
        """Handle menu option 9: display community activity."""
        # Option 9: count each completed transaction once from its requester history.
        total_hours = 0
        for user_id, history in self.history_manager.histories.items():
            for record in history.to_list():
                if record.get("requester_id") == user_id:
                    total_hours += record.get("hours", 0)

        top_skills = sorted(
            self.skill_request_counts.items(),
            key=lambda item: (-item[1], item[0]),
        )[:3]
        print("\nCommunity Dashboard")
        print(f"Total hours exchanged: {total_hours}")
        print("Top requested skills:")
        if top_skills:
            for skill, count in top_skills:
                print(f"  {skill}: {count}")
        else:
            print("  No skill requests yet.")
        print(f"Number of users: {len(self.user_manager.users)}")
        print(f"{total_hours} hours of value created without any money.")

    def load_demo(self) -> None:
        """Handle menu option 10: load the sample community."""
        # Option 10: load the bundled users, ratings, and offered skills.
        try:
            load_demo_data(self.user_manager, self.skill_graph)
        except ValueError as error:
            print(f"Demo data was not loaded: {error}")
            return
        print("Demo users, ratings, and skills loaded.")


def _run_smoke_test() -> None:
    """Exercise matching, payment, history logging, and transaction undo."""
    from unittest.mock import patch

    app = SkillTimeApp()
    assert app.user_manager.add_user("requester", "Requester")
    assert app.user_manager.add_user("queued", "Queued requester")
    assert app.user_manager.add_user("provider", "Provider")
    assert app.user_manager.update_balance("requester", -2)
    app.skill_graph.add_provider_skill("provider", "gardening")

    with patch("builtins.input", side_effect=["requester", "gardening"]):
        app.request_service()
    assert app.active_services["provider"]["requester_id"] == "requester"

    with patch(
        "builtins.input", side_effect=["queued", "gardening", "yes"]
    ):
        app.request_service()
    assert app.request_queue.size() == 1

    with patch("builtins.input", side_effect=["provider", "1"]):
        app.complete_service()
    assert app.user_manager.get_user("requester")["balance"] == -1
    assert app.user_manager.get_user("provider")["balance"] == 3
    assert len(app.history_manager.get_history("requester").to_list()) == 1
    assert len(app.history_manager.get_history("provider").to_list()) == 1
    assert app.request_queue.size() == 0
    assert app.active_services["provider"]["requester_id"] == "queued"

    app.undo_transaction()
    assert app.user_manager.get_user("requester")["balance"] == 0
    assert app.user_manager.get_user("provider")["balance"] == 2
    assert app.history_manager.get_history("requester").to_list() == []
    assert app.history_manager.get_history("provider").to_list() == []


def main() -> None:
    """Start the interactive SkillTime application."""
    if sys.argv[1:] == ["--test"]:
        _run_smoke_test()
        print("main.py smoke test passed.")
        return
    SkillTimeApp().run()


if __name__ == "__main__":
    main()
