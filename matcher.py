"""Match skills to available providers using a bipartite graph."""


class SkillGraph:
    """Track provider-skill relationships in both directions."""

    def __init__(self):
        """Create empty adjacency lists. Time complexity: O(1)."""
        self.provider_skills = {}
        self.skill_providers = {}

    def add_provider_skill(self, provider_id: str, skill: str) -> None:
        """Add a relationship once.

        Time complexity: O(d_p + k), where d_p is this provider's skill count
        and k is the number of providers already listed for this skill.
        """
        skills = self.provider_skills.setdefault(provider_id, [])
        if skill not in skills:
            skills.append(skill)

        providers = self.skill_providers.setdefault(skill, [])
        if provider_id not in providers:
            providers.append(provider_id)

    def find_providers(self, skill: str) -> list:
        """Return provider IDs associated with skill in O(k) time."""
        return self.skill_providers.get(skill, []).copy()

    def all_skills(self) -> list:
        """Return all skills in O(S) time, where S is the number of skills."""
        return list(self.skill_providers)

    def best_match(self, skill: str, user_manager, exclude_id=None):
        """Return the available provider with the best rating and credit total.

        Providers are evaluated in adjacency-list order, so exact ties retain
        the first provider added to the graph. Time complexity: O(k), where k
        is the number of providers of this skill.
        """
        best_provider = None
        best_score = None

        for provider_id in self.skill_providers.get(skill, []):
            if provider_id == exclude_id:
                continue

            user = user_manager.get_user(provider_id)
            if user is None or not user["available"]:
                continue

            score = (user["rating"], user["credits_earned"])
            if best_score is None or score > best_score:
                best_provider = provider_id
                best_score = score

        return best_provider


# A bipartite graph fits this data because providers and skills are two distinct
# sets connected by relationships, and the two adjacency lists let either side
# be queried directly. Traversing the whole graph is O(V + E) in the worst
# case; finding providers for one skill or choosing its best match is O(k),
# where k is the number of providers of that skill.


if __name__ == "__main__":
    from user_manager import UserManager

    users = UserManager()
    for user_id, name in (
        ("user-1", "Ada"),
        ("user-2", "Ben"),
        ("user-3", "Cam"),
        ("user-4", "Dev"),
        ("user-5", "Eli"),
        ("user-6", "Fox"),
    ):
        assert users.add_user(user_id, name)

    graph = SkillGraph()
    for provider_id, skill in (
        ("user-1", "Python"),
        ("user-1", "Guitar"),
        ("user-2", "Python"),
        ("user-2", "Cooking"),
        ("user-3", "Python"),
        ("user-3", "Design"),
        ("user-4", "Guitar"),
        ("user-4", "Cooking"),
        ("user-5", "Design"),
        ("user-5", "Spanish"),
        ("user-6", "Spanish"),
    ):
        graph.add_provider_skill(provider_id, skill)

    users.update_rating("user-1", 4)
    users.update_rating("user-2", 4)
    users.update_rating("user-3", 5)
    assert users.update_balance("user-1", 5)
    assert users.update_balance("user-2", 8)

    assert graph.find_providers("Python") == ["user-1", "user-2", "user-3"]
    assert graph.all_skills() == ["Python", "Guitar", "Cooking", "Design", "Spanish"]
    assert graph.best_match("Python", users) == "user-3"

    users.set_available("user-3", False)
    assert graph.best_match("Python", users) == "user-2"
    assert graph.best_match("Python", users, exclude_id="user-2") == "user-1"
    users.set_available("user-1", False)
    users.set_available("user-2", False)
    assert graph.best_match("Python", users) is None