"""Flask web server exposing the SkillTime REST API and built frontend.

Run locally after building the frontend (`npm run build`) and installing Flask:
    pip install flask
    python flask_app.py
"""

from datetime import date
import math
import os

from flask import Flask, jsonify, request, send_from_directory

from demo_data import load_demo_data
from matcher import SkillGraph
from request_queue import RequestQueue
from transaction_history import HistoryManager
from undo_stack import UndoStack
from user_manager import UserManager


class SkillTimeWebService:
    """Web-ready service wrapping the original SkillTime Python data structures."""

    def __init__(self, preload_demo: bool = True):
        """Initialize all five data structures and optionally load demo workers."""
        self.user_manager = UserManager()
        self.skill_graph = SkillGraph()
        self.request_queue = RequestQueue()
        self.history_manager = HistoryManager()
        self.undo_stack = UndoStack()
        self.active_services = {}
        self.skill_request_counts = {}
        if preload_demo:
            self.load_demo_with_activity()

    def load_demo_with_activity(self) -> None:
        """Load demo workers and seed realistic recent exchanges, active jobs, and queue."""
        load_demo_data(self.user_manager, self.skill_graph)

        seeded_exchanges = (
            ("U004", "U003", "wiring", 2, "2026-12-01", 4.9),
            ("U003", "U002", "math tutoring", 2, "2026-12-02", 4.8),
            ("U008", "U001", "cooking", 1, "2026-12-02", 4.9),
            ("U002", "U004", "tailoring", 2, "2026-12-03", 4.7),
            ("U001", "U008", "mobile repair", 1, "2026-12-04", 4.6),
            ("U007", "U006", "tap repair", 1, "2026-12-04", 4.6),
            ("U005", "U002", "spoken English", 2, "2026-12-05", None),
        )

        for req_id, prov_id, skill, hours, tx_date, rating in seeded_exchanges:
            requester = self.user_manager.get_user(req_id)
            provider = self.user_manager.get_user(prov_id)
            if not requester or not provider:
                continue
            self.skill_request_counts[skill] = (
                self.skill_request_counts.get(skill, 0) + 1
            )
            self.user_manager.update_balance(req_id, -hours)
            self.user_manager.update_balance(prov_id, hours)
            if rating is not None:
                self.user_manager.update_rating(prov_id, rating)

            record = {
                "requester_id": req_id,
                "provider_id": prov_id,
                "date": tx_date,
                "partner": f"{requester['name']} / {provider['name']}",
                "skill": skill,
                "hours": hours,
                "credits": hours,
            }
            self.history_manager.add_transaction(req_id, record)
            self.history_manager.add_transaction(prov_id, record)
            self.undo_stack.push(record)

        for req_id, skill, urgent in (
            ("U001", "wiring", False),
            ("U005", "tap repair", False),
            ("U004", "wiring", True),
            ("U008", "tap repair", False),
        ):
            self.skill_request_counts[skill] = (
                self.skill_request_counts.get(skill, 0) + 1
            )
            matched_id = self.skill_graph.best_match(
                skill, self.user_manager, exclude_id=req_id
            )
            if matched_id is not None:
                self.user_manager.set_available(matched_id, False)
                self.active_services[matched_id] = {
                    "requester_id": req_id,
                    "skill": skill,
                }
            else:
                self.request_queue.add_request(req_id, skill, urgent)

    def reset(self, with_demo: bool = True) -> None:
        """Reset all in-memory community structures."""
        self.user_manager = UserManager()
        self.skill_graph = SkillGraph()
        self.request_queue = RequestQueue()
        self.history_manager = HistoryManager()
        self.undo_stack = UndoStack()
        self.active_services = {}
        self.skill_request_counts = {}
        if with_demo:
            self.load_demo_with_activity()

    def _resolve_skill_name(self, skill: str) -> str:
        """Resolve skill case-insensitively to an existing canonical name if present."""
        clean = skill.strip()
        lower = clean.lower()
        for existing in self.skill_graph.all_skills():
            if existing.lower() == lower:
                return existing
        return clean

    def _serve_next_for_provider(self, provider_id: str):
        """Assign the first compatible queued request to a newly free provider."""
        offered_skills = self.skill_graph.provider_skills.get(provider_id, [])
        pending = self.request_queue.list_pending()
        match = next(
            (
                req
                for req in pending
                if req["skill"] in offered_skills
                and req["requester_id"] != provider_id
            ),
            None,
        )
        if match is None:
            return None

        self.request_queue.cancel_request(match["request_id"])

        self.active_services[provider_id] = {
            "requester_id": match["requester_id"],
            "skill": match["skill"],
        }
        self.user_manager.set_available(provider_id, False)
        requester = self.user_manager.get_user(match["requester_id"])
        return {
            "request_id": match["request_id"],
            "requester_id": match["requester_id"],
            "requester_name": requester["name"] if requester else match["requester_id"],
            "skill": match["skill"],
            "urgent": match["urgent"],
        }

    def get_state(self) -> dict:
        """Return a complete JSON-serializable snapshot of community state."""
        users = []
        for user_id, user in self.user_manager.users.items():
            history = self.history_manager.get_history(user_id)
            active = self.active_services.get(user_id)
            active_requester = (
                self.user_manager.get_user(active["requester_id"]) if active else None
            )
            users.append(
                {
                    "user_id": user_id,
                    **user,
                    "skills": list(self.skill_graph.provider_skills.get(user_id, [])),
                    "total_hours": history.total_hours(),
                    "transaction_count": len(history.to_list()),
                    "active_service": (
                        {
                            "requester_id": active["requester_id"],
                            "requester_name": (
                                active_requester["name"]
                                if active_requester
                                else active["requester_id"]
                            ),
                            "skill": active["skill"],
                        }
                        if active
                        else None
                    ),
                }
            )

        skills = []
        for skill in self.skill_graph.all_skills():
            providers = []
            for pid in self.skill_graph.find_providers(skill):
                u = self.user_manager.get_user(pid)
                if u:
                    providers.append({"user_id": pid, **u})
            skills.append(
                {
                    "skill": skill,
                    "request_count": self.skill_request_counts.get(skill, 0),
                    "providers": providers,
                    "best_match_id": self.skill_graph.best_match(
                        skill, self.user_manager
                    ),
                }
            )

        active_services = []
        for provider_id, svc in self.active_services.items():
            provider = self.user_manager.get_user(provider_id)
            requester = self.user_manager.get_user(svc["requester_id"])
            active_services.append(
                {
                    "provider_id": provider_id,
                    "provider_name": provider["name"] if provider else provider_id,
                    "requester_id": svc["requester_id"],
                    "requester_name": (
                        requester["name"] if requester else svc["requester_id"]
                    ),
                    "requester_balance": requester["balance"] if requester else 0,
                    "skill": svc["skill"],
                }
            )

        pending_requests = []
        for req in self.request_queue.list_pending():
            requester = self.user_manager.get_user(req["requester_id"])
            pending_requests.append(
                {
                    **req,
                    "requester_name": (
                        requester["name"] if requester else req["requester_id"]
                    ),
                }
            )

        total_hours = 0
        for user_id, history in self.history_manager.histories.items():
            for rec in history.to_list():
                if rec.get("requester_id") == user_id:
                    total_hours += rec.get("hours", 0)

        top_skills = [
            {"skill": skill, "count": count}
            for skill, count in sorted(
                self.skill_request_counts.items(),
                key=lambda item: (-item[1], item[0]),
            )[:6]
        ]

        available_users = sum(1 for u in users if u["available"])
        undo_items = [rec.copy() for rec in reversed(self.undo_stack._stack)]
        demo_ids = ("U001", "U002", "U003", "U004", "U005", "U006", "U007", "U008")

        return {
            "users": users,
            "skills": skills,
            "active_services": active_services,
            "pending_requests": pending_requests,
            "undo_stack": undo_items,
            "can_undo": not self.undo_stack.is_empty(),
            "dashboard": {
                "total_hours_exchanged": total_hours,
                "total_users": len(users),
                "available_users": available_users,
                "busy_users": len(users) - available_users,
                "active_service_count": len(active_services),
                "pending_request_count": len(pending_requests),
                "urgent_request_count": sum(
                    1 for r in pending_requests if r["urgent"]
                ),
                "total_skills": len(skills),
                "top_skills": top_skills,
            },
            "demo_loaded": all(uid in self.user_manager.users for uid in demo_ids),
        }


DIST_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "dist")
app = Flask(__name__, static_folder=DIST_DIR, static_url_path="")
service = SkillTimeWebService(preload_demo=True)


@app.get("/api/state")
def api_state():
    """Return full community state."""
    return jsonify(service.get_state())


@app.get("/api/users/<user_id>/history")
def api_user_history(user_id: str):
    """Return a user's balance, skills, and linked-list transaction history."""
    user = service.user_manager.get_user(user_id)
    if user is None:
        return jsonify({"error": f"Unknown user ID: {user_id}."}), 404
    history = service.history_manager.get_history(user_id)
    active = service.active_services.get(user_id)
    active_requester = (
        service.user_manager.get_user(active["requester_id"]) if active else None
    )
    return jsonify(
        {
            "user_id": user_id,
            **user,
            "skills": list(service.skill_graph.provider_skills.get(user_id, [])),
            "total_hours": history.total_hours(),
            "history": history.to_list(),
            "active_service": (
                {
                    "requester_id": active["requester_id"],
                    "requester_name": (
                        active_requester["name"]
                        if active_requester
                        else active["requester_id"]
                    ),
                    "skill": active["skill"],
                }
                if active
                else None
            ),
        }
    )


@app.post("/api/users")
def api_register_user():
    """Register a new community user with 2 starting credits."""
    payload = request.get_json(silent=True) or {}
    user_id = str(payload.get("user_id", "")).strip()
    name = str(payload.get("name", "")).strip()
    if not user_id or not name:
        return jsonify({"error": "User ID and name are both required."}), 400
    if not service.user_manager.add_user(user_id, name):
        return jsonify({"error": f"Could not register {user_id}; ID may exist."}), 400
    return (
        jsonify(
            {
                "message": f"Registered {name} ({user_id}) with 2 starting credits.",
                "state": service.get_state(),
            }
        ),
        201,
    )


@app.post("/api/users/<user_id>/skills")
def api_add_skill(user_id: str):
    """Link an offered skill to a known user in the bipartite skill graph."""
    user = service.user_manager.get_user(user_id)
    if user is None:
        return jsonify({"error": f"Unknown user ID: {user_id}."}), 404
    payload = request.get_json(silent=True) or {}
    skill = service._resolve_skill_name(str(payload.get("skill", "")))
    if not skill:
        return jsonify({"error": "Skill name cannot be empty."}), 400
    service.skill_graph.add_provider_skill(user_id, skill)
    return jsonify(
        {
            "message": f"{user['name']} ({user_id}) now offers {skill}.",
            "state": service.get_state(),
        }
    )


@app.post("/api/users/<user_id>/rate")
def api_rate_provider(user_id: str):
    """Add a rating (1 to 5) for a known user."""
    user = service.user_manager.get_user(user_id)
    if user is None:
        return jsonify({"error": f"Unknown provider ID: {user_id}."}), 404
    payload = request.get_json(silent=True) or {}
    raw_rating = payload.get("rating")
    if isinstance(raw_rating, bool) or raw_rating is None or raw_rating == "":
        return jsonify({"error": "Rating must be a number from 1 to 5."}), 400
    try:
        rating = float(raw_rating)
    except (TypeError, ValueError):
        return jsonify({"error": "Rating must be a number from 1 to 5."}), 400
    if not math.isfinite(rating) or not 1 <= rating <= 5:
        return jsonify({"error": "Rating must be a number from 1 to 5."}), 400
    service.user_manager.update_rating(user_id, rating)
    updated = service.user_manager.get_user(user_id)
    return jsonify(
        {
            "message": (
                f"Saved {rating:.1f} rating for {updated['name']}. "
                f"New average: {updated['rating']:.2f} ({updated['rating_count']} ratings)."
            ),
            "state": service.get_state(),
        }
    )


@app.get("/api/match-preview")
def api_match_preview():
    """Preview the best available match for a skill without mutating state."""
    skill = service._resolve_skill_name(request.args.get("skill", ""))
    requester_id = request.args.get("requester_id", "").strip() or None
    if not skill:
        return jsonify({"provider_id": None, "provider": None, "candidates": []})
    provider_id = service.skill_graph.best_match(
        skill, service.user_manager, exclude_id=requester_id
    )
    provider = service.user_manager.get_user(provider_id) if provider_id else None
    candidates = []
    for pid in service.skill_graph.find_providers(skill):
        u = service.user_manager.get_user(pid)
        if u:
            candidates.append(
                {
                    "user_id": pid,
                    **u,
                    "excluded": pid == requester_id,
                }
            )
    return jsonify(
        {"provider_id": provider_id, "provider": provider, "candidates": candidates}
    )


@app.post("/api/requests")
def api_request_service():
    """Match an available provider immediately or enqueue into the priority queue."""
    payload = request.get_json(silent=True) or {}
    requester_id = str(payload.get("requester_id", "")).strip()
    skill = service._resolve_skill_name(str(payload.get("skill", "")))
    urgent = bool(payload.get("urgent", False))
    if service.user_manager.get_user(requester_id) is None:
        return jsonify({"error": f"Unknown requester ID: {requester_id}."}), 400
    if not skill:
        return jsonify({"error": "Requested skill cannot be empty."}), 400

    service.skill_request_counts[skill] = (
        service.skill_request_counts.get(skill, 0) + 1
    )
    provider_id = service.skill_graph.best_match(
        skill, service.user_manager, exclude_id=requester_id
    )
    if provider_id is not None:
        service.user_manager.set_available(provider_id, False)
        service.active_services[provider_id] = {
            "requester_id": requester_id,
            "skill": skill,
        }
        provider = service.user_manager.get_user(provider_id)
        return (
            jsonify(
                {
                    "status": "matched",
                    "provider_id": provider_id,
                    "provider_name": provider["name"],
                    "message": (
                        f"Matched {skill} to {provider['name']} ({provider_id}). "
                        "Provider is now busy."
                    ),
                    "state": service.get_state(),
                }
            ),
            201,
        )

    request_id = service.request_queue.add_request(requester_id, skill, urgent)
    priority_label = "urgent priority" if urgent else "standard priority"
    return (
        jsonify(
            {
                "status": "queued",
                "request_id": request_id,
                "urgent": urgent,
                "message": (
                    f"No provider available for {skill}. "
                    f"Queued {request_id} ({priority_label})."
                ),
                "state": service.get_state(),
            }
        ),
        201,
    )


@app.delete("/api/requests/<request_id>")
def api_cancel_request(request_id: str):
    """Cancel a queued request via O(1) lazy deletion."""
    if not service.request_queue.cancel_request(request_id):
        return jsonify({"error": f"Request {request_id} is not pending."}), 404
    return jsonify(
        {
            "message": f"Cancelled queued request {request_id}.",
            "state": service.get_state(),
        }
    )


@app.post("/api/services/<provider_id>/complete")
def api_complete_service(provider_id: str):
    """Complete an active service, settle credits, log history, and serve queue."""
    provider = service.user_manager.get_user(provider_id)
    if provider is None:
        return jsonify({"error": f"Unknown provider ID: {provider_id}."}), 404
    svc = service.active_services.get(provider_id)
    if svc is None:
        return jsonify({"error": f"{provider_id} has no active service."}), 400

    payload = request.get_json(silent=True) or {}
    hours = payload.get("hours")
    if isinstance(hours, bool) or not isinstance(hours, int) or not 1 <= hours <= 1_000_000:
        return (
            jsonify({"error": "Hours must be a whole number from 1 to 1,000,000."}),
            400,
        )

    requester_id = svc["requester_id"]
    requester = service.user_manager.get_user(requester_id)
    if requester is None:
        return jsonify({"error": "Requester no longer exists."}), 400
    if requester["balance"] - hours < -2:
        return (
            jsonify(
                {
                    "error": (
                        f"Payment refused: {requester['name']}'s balance "
                        "cannot go below -2 credits."
                    )
                }
            ),
            400,
        )

    if not service.user_manager.update_balance(requester_id, -hours):
        return jsonify({"error": "Payment refused: requester balance update failed."}), 400
    if not service.user_manager.update_balance(provider_id, hours):
        service.user_manager.update_balance(requester_id, hours, track_earned=False)
        return jsonify({"error": "Payment failed: provider balance update failed."}), 500

    record = {
        "requester_id": requester_id,
        "provider_id": provider_id,
        "date": date.today().isoformat(),
        "partner": f"{requester['name']} / {provider['name']}",
        "skill": svc["skill"],
        "hours": hours,
        "credits": hours,
    }
    service.history_manager.add_transaction(requester_id, record)
    service.history_manager.add_transaction(provider_id, record)
    service.undo_stack.push(record)
    del service.active_services[provider_id]
    service.user_manager.set_available(provider_id, True)

    assigned_next = service._serve_next_for_provider(provider_id)
    msg = (
        f"Completed {svc['skill']}: {requester['name']} paid {hours} credits "
        f"to {provider['name']}."
    )
    if assigned_next:
        msg += (
            f" Auto-assigned queued {assigned_next['skill']} request "
            f"from {assigned_next['requester_name']}."
        )
    return jsonify(
        {
            "message": msg,
            "record": record,
            "assigned_next": assigned_next,
            "state": service.get_state(),
        }
    )


@app.post("/api/undo")
def api_undo():
    """Undo the newest completed transaction using the LIFO undo stack."""
    top = service.undo_stack.peek()
    if not service.undo_stack.undo_last(service.user_manager, service.history_manager):
        return (
            jsonify(
                {
                    "error": (
                        "Cannot undo last transaction (stack empty or provider "
                        "balance would fall below -2)."
                    )
                }
            ),
            400,
        )
    return jsonify(
        {
            "message": (
                f"Undid {top['skill']} transaction ({top['credits']} credits reversed)."
            ),
            "undone_record": top,
            "state": service.get_state(),
        }
    )


@app.post("/api/demo/load")
def api_demo_load():
    """Load the eight bundled demo workers and realistic community activity."""
    try:
        service.load_demo_with_activity()
    except ValueError as exc:
        return jsonify({"error": f"Demo data not loaded: {exc}"}), 400
    return jsonify(
        {
            "message": "Demo users, ratings, and skills loaded.",
            "state": service.get_state(),
        }
    )


@app.post("/api/demo/reset")
def api_demo_reset():
    """Reset workspace to demo state or empty state."""
    payload = request.get_json(silent=True) or {}
    clear_only = bool(payload.get("clear", False))
    service.reset(with_demo=not clear_only)
    return jsonify(
        {
            "message": (
                "Workspace cleared to an empty community."
                if clear_only
                else "Workspace reset with the 8 demo workers and skills."
            ),
            "state": service.get_state(),
        }
    )


@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve_frontend(path: str):
    """Serve the built React frontend from dist/ and return 404 JSON for unknown API paths."""
    if path == "api" or path.startswith("api/"):
        return jsonify({"error": "API route not found."}), 404
    index_path = os.path.join(DIST_DIR, "index.html")
    if not os.path.isfile(index_path):
        return (
            jsonify(
                {
                    "error": "Frontend build not found in dist/. Run `npm run build` first."
                }
            ),
            503,
        )
    target = os.path.join(DIST_DIR, path)
    if path and os.path.isfile(target):
        return send_from_directory(DIST_DIR, path)
    return send_from_directory(DIST_DIR, "index.html")


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", "3000")), debug=False)
