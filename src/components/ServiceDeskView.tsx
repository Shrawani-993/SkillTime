import { useEffect, useState } from "react";
import { api } from "../api";
import type { CommunityState, MatchPreview } from "../types";
import { MemberAvatar } from "./MemberAvatar";

interface ServiceDeskViewProps {
  state: CommunityState;
  initialSkill?: string;
  busyAction: boolean;
  onRequestService: (
    requesterId: string,
    skill: string,
    urgent: boolean,
  ) => Promise<void>;
  onCompleteService: (providerId: string, hours: number) => Promise<boolean>;
  onCancelRequest: (requestId: string) => Promise<void>;
  onValidationError: (message: string) => void;
}

export function ServiceDeskView({
  state,
  initialSkill,
  busyAction,
  onRequestService,
  onCompleteService,
  onCancelRequest,
  onValidationError,
}: ServiceDeskViewProps) {
  const [requesterId, setRequesterId] = useState<string>(
    state.users[0]?.user_id ?? "",
  );
  const [skill, setSkill] = useState<string>(
    initialSkill || state.skills[0]?.skill || "",
  );
  const [urgent, setUrgent] = useState<boolean>(false);
  const [preview, setPreview] = useState<MatchPreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState<boolean>(false);
  const [hoursByProvider, setHoursByProvider] = useState<Record<string, string>>({});

  useEffect(() => {
    if (initialSkill) {
      setSkill(initialSkill);
    }
  }, [initialSkill]);

  useEffect(() => {
    if (
      state.users.length > 0 &&
      !state.users.some((u) => u.user_id === requesterId)
    ) {
      setRequesterId(state.users[0].user_id);
    }
  }, [state.users, requesterId]);

  useEffect(() => {
    const cleanSkill = skill.trim();
    if (!cleanSkill) {
      setPreview(null);
      return;
    }
    let active = true;
    setLoadingPreview(true);
    api
      .previewMatch(cleanSkill, requesterId)
      .then((res) => {
        if (active) setPreview(res);
      })
      .catch(() => {
        if (active) setPreview(null);
      })
      .finally(() => {
        if (active) setLoadingPreview(false);
      });
    return () => {
      active = false;
    };
  }, [skill, requesterId, state]);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requesterId) {
      onValidationError("Select a registered member first.");
      return;
    }
    if (!skill.trim()) {
      onValidationError("Enter or pick a skill to request.");
      return;
    }
    await onRequestService(requesterId, skill.trim(), urgent);
  };

  const handleComplete = async (providerId: string) => {
    const raw = (hoursByProvider[providerId] ?? "1").trim();
    const parsed = raw === "" ? Number.NaN : Number(raw);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 1_000_000) {
      onValidationError("Hours must be a whole number of at least 1.");
      return;
    }
    const ok = await onCompleteService(providerId, parsed);
    if (ok) {
      setHoursByProvider((prev) => ({ ...prev, [providerId]: "1" }));
    }
  };

  return (
    <div className="space-y-8">
      <section className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-100">
          <h1 className="text-lg font-semibold text-slate-900">Book a Service</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Automatically matches the highest-rated available provider, or adds the
            request to the waitlist.
          </p>
        </div>

        <form onSubmit={handleSubmitRequest} className="p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            <div className="md:col-span-4">
              <label
                htmlFor="req-member"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Who needs help?
              </label>
              <select
                id="req-member"
                value={requesterId}
                onChange={(e) => setRequesterId(e.target.value)}
                disabled={state.users.length === 0}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                {state.users.length === 0 ? (
                  <option value="">No registered members</option>
                ) : (
                  state.users.map((u) => (
                    <option key={u.user_id} value={u.user_id}>
                      {u.name} ({u.balance} cr)
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="md:col-span-5">
              <label
                htmlFor="req-skill"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Skill needed
              </label>
              <input
                id="req-skill"
                type="text"
                list="known-skills-list"
                value={skill}
                onChange={(e) => setSkill(e.target.value)}
                placeholder="e.g., wiring, cooking, math tutoring"
                required
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              />
              <datalist id="known-skills-list">
                {state.skills.map((s) => (
                  <option key={s.skill} value={s.skill} />
                ))}
              </datalist>
            </div>

            <div className="md:col-span-3">
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                Priority if busy
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg h-10">
                <button
                  type="button"
                  onClick={() => setUrgent(false)}
                  className={`text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    !urgent
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Standard
                </button>
                <button
                  type="button"
                  onClick={() => setUrgent(true)}
                  className={`text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    urgent
                      ? "bg-white text-amber-800 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Urgent
                </button>
              </div>
            </div>
          </div>

          {state.skills.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
              <span className="text-slate-400">Popular:</span>
              {state.skills.map((item) => (
                <button
                  key={item.skill}
                  type="button"
                  onClick={() => setSkill(item.skill)}
                  className={`capitalize transition-colors whitespace-nowrap shrink-0 ${
                    skill.trim().toLowerCase() === item.skill.toLowerCase()
                      ? "font-semibold text-teal-800 underline underline-offset-4"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {item.skill}
                </button>
              ))}
            </div>
          )}

          <div className="pt-5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-sm">
              {loadingPreview ? (
                <span className="text-slate-400">Checking availability...</span>
              ) : preview && preview.provider_id && preview.provider ? (
                <p className="text-slate-700">
                  <span className="font-medium text-emerald-700">Available now</span> ·{" "}
                  <span className="font-medium text-slate-900">
                    {preview.provider.name}
                  </span>{" "}
                  ·{" "}
                  <span className="font-mono tabular-nums text-xs text-slate-600">
                    {preview.provider.rating_count > 0
                      ? `★ ${preview.provider.rating.toFixed(1)}`
                      : "New provider"}
                  </span>{" "}
                  ·{" "}
                  <span className="font-mono tabular-nums text-xs text-slate-500">
                    {preview.provider.credits_earned} cr earned
                  </span>
                </p>
              ) : skill.trim() ? (
                <p className="text-slate-700">
                  <span className="font-medium text-amber-700">All providers busy</span> ·
                  Will join waitlist as{" "}
                  <span className="font-medium text-slate-900">
                    {urgent ? "Urgent" : "Standard"}
                  </span>
                </p>
              ) : (
                <span className="text-slate-400">
                  Choose a skill to check who is available.
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={busyAction || !requesterId || !skill.trim()}
              className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {preview?.provider_id ? "Assign Provider" : "Join Waitlist"}
            </button>
          </div>
        </form>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 items-start">
        <section className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Active Jobs</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Completing a job settles credits and auto-assigns waiting requests.
              </p>
            </div>
            <span className="font-mono tabular-nums text-xs text-slate-500">
              {state.active_services.length}
            </span>
          </div>

          {state.active_services.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500">
              No active jobs right now.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {state.active_services.map((svc) => {
                const maxAffordable = Math.max(0, svc.requester_balance + 2);
                return (
                  <div
                    key={svc.provider_id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <MemberAvatar name={svc.provider_name} />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {svc.provider_name}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 capitalize truncate">
                          {svc.skill} · for {svc.requester_name} ·{" "}
                          <span className="font-mono tabular-nums normal-case">
                            max {maxAffordable}h
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <div className="flex items-center border border-slate-200 rounded-lg bg-white overflow-hidden">
                        <input
                          type="number"
                          min={1}
                          step={1}
                          aria-label={`Hours for ${svc.provider_name}`}
                          value={hoursByProvider[svc.provider_id] ?? "1"}
                          onChange={(e) =>
                            setHoursByProvider((prev) => ({
                              ...prev,
                              [svc.provider_id]: e.target.value,
                            }))
                          }
                          className="w-14 px-2.5 py-1.5 text-right font-mono tabular-nums text-xs text-slate-900 focus:outline-none"
                        />
                        <span className="pr-2.5 text-xs text-slate-400">hr</span>
                      </div>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => handleComplete(svc.provider_id)}
                        className="px-3.5 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        Complete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Waiting List</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Urgent requests are served ahead of standard requests.
              </p>
            </div>
            <span className="font-mono tabular-nums text-xs text-slate-500">
              {state.pending_requests.length}
            </span>
          </div>

          {state.pending_requests.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500">
              No one is waiting right now.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {state.pending_requests.map((req, idx) => (
                <div
                  key={req.request_id}
                  className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 text-xs font-mono tabular-nums text-slate-400 shrink-0">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 capitalize truncate">
                        {req.skill}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {req.requester_name} ·{" "}
                        <span
                          className={
                            req.urgent
                              ? "text-amber-700 font-medium"
                              : "text-slate-500"
                          }
                        >
                          {req.urgent ? "Urgent" : "Standard"}
                        </span>
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => onCancelRequest(req.request_id)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
