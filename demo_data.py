"""Load sample Indian gig workers and their skills."""

from matcher import SkillGraph
from user_manager import UserManager


def load_demo_data(user_manager: UserManager, skill_graph: SkillGraph) -> None:
    """Add eight demo workers, their skills, and sample ratings."""
    workers = (
        ("U001", "Lakshmi Devi", ("house cleaning", "cooking")),
        ("U002", "Rohan Sharma", ("math tutoring", "spoken English")),
        ("U003", "Suresh Patil", ("wiring", "tap repair")),
        ("U004", "Meena Kumari", ("tailoring",)),
        ("U005", "Arjun Nair", ("cooking", "house cleaning")),
        ("U006", "Imran Khan", ("tap repair", "wiring")),
        ("U007", "Priya Menon", ("spoken English", "math tutoring")),
        ("U008", "Ravi Kumar", ("mobile repair",)),
    )

    for user_id, name, _ in workers:
        if not user_manager.add_user(user_id, name):
            raise ValueError(f"could not add demo user {user_id}")

    for user_id, _, skills in workers:
        for skill in skills:
            skill_graph.add_provider_skill(user_id, skill)

    for user_id, rating in (
        ("U001", 4.8),
        ("U002", 4.6),
        ("U003", 4.9),
        ("U005", 4.7),
        ("U007", 4.5),
    ):
        user_manager.update_rating(user_id, rating)


if __name__ == "__main__":
    users = UserManager()
    graph = SkillGraph()
    load_demo_data(users, graph)

    assert len(users.list_users()) == 8
    assert graph.all_skills() == [
        "house cleaning",
        "cooking",
        "math tutoring",
        "spoken English",
        "wiring",
        "tap repair",
        "tailoring",
        "mobile repair",
    ]
    assert graph.find_providers("math tutoring") == ["U002", "U007"]
    assert users.get_user("U003")["rating"] == 4.9
