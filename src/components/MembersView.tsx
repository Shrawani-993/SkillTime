import { useEffect, useMemo, useState } from "react";
import { Plus, Search, UserPlus } from "lucide-react";
import { api } from "../api";
import type { CommunityState, UserDetail } from "../types";
import { MemberAvatar } from "./MemberAvatar";

interface MembersViewProps {
  state: CommunityState;
  busyAction: boolean;
  onRegisterUser: (userId: string, name: string) => Promise<boolean>;
  onAddSkill: (userId: string, skill: string) => Promise<boolean>;
  onRateProvider: (userId: string, rating: number) => Promise<boolean>;
  onValidationError: (message: string) => void;
}

export function MembersView({
  state,
  busyAction,
  onRegisterUser,
  onAddSkill,
  onRateProvider,
  onValidationError,
}: MembersViewProps) {
  const [search, setSearch] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState<
    "all" | "available" | "busy"
  >("all");
  const [selectedUserId, setSelectedUserId] = useState<string | null>(
    state.users[0]?.user_id ?? null,
  );
  const [userDetail, setUserDetail] = useState<UserDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [newUserId, setNewUserId] = useState("");
  const [newUserName, setNewUserName] = useState("");

  const [newSkill, setNewSkill] = useState("");
  const [ratingValue, setRatingValue] = useState("5");

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.users.filter((user) => {
      if (availabilityFilter === "available" && !user.available) return false;
      if (availabilityFilter === "busy" && user.available) return false;
      if (!q) return true;
      return (
        user.name.toLowerCase().includes(q) ||
        user.user_id.toLowerCase().includes(q) ||
        user.skills.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [state.users, search, availabilityFilter]);

  useEffect(() => {
    if (
      state.users.length > 0 &&
      (!selectedUserId || !state.users.some((u) => u.user_id === selectedUserId))
    ) {
      setSelectedUserId(state.users[0].user_id);
    } else if (state.users.length === 0) {
      setSelectedUserId(null);
      setUserDetail(null);
    }
  }, [state.users, selectedUserId]);

  useEffect(() => {
    if (!selectedUserId) {
      setUserDetail(null);
      return;
    }
    let active = true;
    setLoadingDetail(true);
    api
      .getUserHistory(selectedUserId)
      .then((detail) => {
        if (active) setUserDetail(detail);
      })
      .catch(() => {
        if (active) setUserDetail(null);
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [selectedUserId, state]);

  const suggestNextId = () => {
    let n = state.users.length + 1;
    while (state.users.some((u) => u.user_id === `U${String(n).padStart(3, "0")}`)) {
      n += 1;
    }
    return `U${String(n).padStart(3, "0")}`;
  };

  const handleOpenRegister = () => {
    setShowRegisterForm((prev) => {
      const next = !prev;
      if (next && !newUserId) {
        setNewUserId(suggestNextId());
      }
      return next;
    });
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserId.trim() || !newUserName.trim()) return;
    const idToSelect = newUserId.trim();
    const ok = await onRegisterUser(idToSelect, newUserName.trim());
    if (ok) {
      setSelectedUserId(idToSelect);
      setNewUserId("");
      setNewUserName("");
      setShowRegisterForm(false);
    }
  };

  const handleAddSkillSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId || !newSkill.trim()) return;
    const ok = await onAddSkill(selectedUserId, newSkill.trim());
    if (ok) {
      setNewSkill("");
    }
  };

  const handleRateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId) return;
    const raw = ratingValue.trim();
    const num = raw === "" ? Number.NaN : Number(raw);
    if (!Number.isFinite(num) || num < 1 || num > 5) {
      onValidationError("Rating must be a number from 1 to 5.");
      return;
    }
    await onRateProvider(selectedUserId, num);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Members</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Select any member to inspect their credits, skills, ratings, and history.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenRegister}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          {showRegisterForm ? "Close" : "Add Member"}
        </button>
      </div>

      {showRegisterForm && (
        <section className="bg-white border border-slate-200/90 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900">New Member</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Every new account starts with 2 credits and is immediately available.
          </p>
          <form
            onSubmit={handleRegisterSubmit}
            className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-4 items-end"
          >
            <div className="sm:col-span-3">
              <label
                htmlFor="reg-id"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Member ID
              </label>
              <input
                id="reg-id"
                type="text"
                value={newUserId}
                onChange={(e) => setNewUserId(e.target.value)}
                placeholder="U009"
                required
                className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              />
            </div>
            <div className="sm:col-span-6">
              <label
                htmlFor="reg-name"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Full Name
              </label>
              <input
                id="reg-name"
                type="text"
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                placeholder="Kavita Rao"
                required
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              />
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={busyAction}
                className="w-full h-10 px-4 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                Create Member
              </button>
            </div>
          </form>
        </section>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        <section className="xl:col-span-7 bg-white border border-slate-200/90 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or skill..."
                aria-label="Search members"
                className="w-full h-9 pl-9 pr-3 text-sm bg-white border border-slate-200 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "available", label: "Available" },
                  { id: "busy", label: "In Session" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAvailabilityFilter(tab.id)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    availabilityFilter === tab.id
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredUsers.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500">
              {state.users.length === 0
                ? "No members registered yet."
                : "No members match your filter."}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-100 text-xs font-medium text-slate-500">
                    <th className="py-3 pl-5 pr-3">Member</th>
                    <th className="py-3 px-3">Skills</th>
                    <th className="py-3 px-3 text-right">Rating</th>
                    <th className="py-3 px-3 text-right">Balance</th>
                    <th className="py-3 pl-3 pr-5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredUsers.map((user) => {
                    const isSelected = user.user_id === selectedUserId;
                    return (
                      <tr
                        key={user.user_id}
                        onClick={() => setSelectedUserId(user.user_id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? "bg-teal-50/60" : "hover:bg-slate-50/70"
                        }`}
                      >
                        <td className="py-3.5 pl-5 pr-3">
                          <div className="flex items-center gap-3">
                            <MemberAvatar name={user.name} />
                            <div>
                              <div className="font-medium text-slate-900">
                                {user.name}
                              </div>
                              <div className="text-xs font-mono text-slate-400">
                                {user.user_id}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-xs text-slate-600 max-w-[200px]">
                          {user.skills.length > 0 ? (
                            <span className="capitalize">{user.skills.join(" · ")}</span>
                          ) : (
                            <span className="text-slate-400">None yet</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                          {user.rating_count > 0 ? (
                            <span>★ {user.rating.toFixed(1)}</span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td
                          className={`py-3.5 px-3 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                            user.balance <= -2
                              ? "text-red-600"
                              : user.balance < 0
                                ? "text-amber-700"
                                : "text-slate-900"
                          }`}
                        >
                          {user.balance} cr
                        </td>
                        <td className="py-3.5 pl-3 pr-5 text-right text-xs font-medium whitespace-nowrap">
                          <span
                            className={
                              user.available ? "text-emerald-700" : "text-amber-700"
                            }
                          >
                            {user.available ? "Available" : "In Session"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="xl:col-span-5 bg-white border border-slate-200/90 rounded-xl overflow-hidden">
          {!selectedUserId || !userDetail ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500">
              {loadingDetail ? "Loading profile..." : "Select a member to view details."}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              <div className="px-6 py-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <MemberAvatar name={userDetail.name} size="md" />
                    <div>
                      <h2 className="text-lg font-semibold text-slate-900">
                        {userDetail.name}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        <span className="font-mono">{userDetail.user_id}</span> ·{" "}
                        <span
                          className={
                            userDetail.available
                              ? "text-emerald-700 font-medium"
                              : "text-amber-700 font-medium"
                          }
                        >
                          {userDetail.available ? "Available" : "In Session"}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <div
                      className={`text-2xl font-semibold font-mono tabular-nums ${
                        userDetail.balance <= -2 ? "text-red-600" : "text-slate-900"
                      }`}
                    >
                      {userDetail.balance} cr
                    </div>
                    <div className="text-xs text-slate-400">Balance</div>
                  </div>
                </div>

                {userDetail.active_service && (
                  <p className="mt-4 text-xs text-amber-900 bg-amber-50/90 border border-amber-200/80 rounded-lg px-3.5 py-2.5">
                    Currently providing{" "}
                    <span className="font-medium capitalize">
                      {userDetail.active_service.skill}
                    </span>{" "}
                    for {userDetail.active_service.requester_name}.
                  </p>
                )}

                <div className="mt-5 grid grid-cols-3 gap-4 pt-4 border-t border-slate-100 text-xs">
                  <div>
                    <span className="text-slate-500 block">Earned</span>
                    <span className="mt-0.5 block text-base font-semibold font-mono tabular-nums text-slate-900">
                      {userDetail.credits_earned} cr
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Rating</span>
                    <span className="mt-0.5 block text-base font-semibold font-mono tabular-nums text-slate-900">
                      {userDetail.rating_count > 0
                        ? `★ ${userDetail.rating.toFixed(1)}`
                        : "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Total Hours</span>
                    <span className="mt-0.5 block text-base font-semibold font-mono tabular-nums text-slate-900">
                      {userDetail.total_hours}h
                    </span>
                  </div>
                </div>
              </div>

              <div className="px-6 py-4 space-y-3">
                <h3 className="text-xs font-semibold text-slate-700">Offered Skills</h3>
                <p className="text-sm text-slate-700 capitalize">
                  {userDetail.skills.length > 0
                    ? userDetail.skills.join(" · ")
                    : "No skills listed yet."}
                </p>
                <form onSubmit={handleAddSkillSubmit} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newSkill}
                    onChange={(e) => setNewSkill(e.target.value)}
                    placeholder="Add a skill..."
                    aria-label="Add offered skill"
                    required
                    className="flex-1 h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                  />
                  <button
                    type="submit"
                    disabled={busyAction || !newSkill.trim()}
                    className="inline-flex items-center gap-1 h-9 px-3.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </form>
              </div>

              <div className="px-6 py-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-700">Rate Member</h3>
                  {userDetail.rating_count > 0 && (
                    <span className="text-xs text-slate-400 font-mono tabular-nums">
                      {userDetail.rating_count}{" "}
                      {userDetail.rating_count === 1 ? "review" : "reviews"}
                    </span>
                  )}
                </div>
                <form
                  onSubmit={handleRateSubmit}
                  className="flex flex-wrap items-center gap-2"
                >
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {["1", "2", "3", "4", "5"].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setRatingValue(val)}
                        className={`w-8 h-7 text-xs font-mono font-medium rounded-md transition-colors ${
                          ratingValue === val
                            ? "bg-white text-slate-900 shadow-xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    step={0.1}
                    value={ratingValue}
                    onChange={(e) => setRatingValue(e.target.value)}
                    aria-label="Custom rating from 1 to 5"
                    className="w-18 h-9 px-2.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                  />
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    Submit
                  </button>
                </form>
              </div>

              <div>
                <div className="px-6 py-3.5 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-700">
                    Recent Activity
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    {userDetail.history.length}
                  </span>
                </div>

                {userDetail.history.length === 0 ? (
                  <div className="px-6 py-8 text-center text-xs text-slate-500">
                    No completed exchanges yet.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {userDetail.history.map((rec, i) => {
                      const isProvider = rec.provider_id === userDetail.user_id;
                      return (
                        <div
                          key={`${rec.date}-${rec.skill}-${i}`}
                          className="px-6 py-3 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 capitalize truncate">
                              {rec.skill}
                            </p>
                            <p className="text-slate-500 truncate mt-0.5">
                              {rec.partner} ·{" "}
                              <span className="font-mono tabular-nums">{rec.date}</span>
                            </p>
                          </div>
                          <span
                            className={`font-mono tabular-nums font-medium whitespace-nowrap shrink-0 ${
                              isProvider ? "text-emerald-700" : "text-slate-600"
                            }`}
                          >
                            {isProvider ? "+" : "−"}
                            {rec.credits} cr
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
