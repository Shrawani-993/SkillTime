import { useState } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import type { CommunityState, NavSection } from "../types";
import { MemberAvatar } from "./MemberAvatar";

interface OverviewViewProps {
  state: CommunityState;
  busyAction: boolean;
  onNavigate: (section: NavSection, prefillSkill?: string) => void;
  onCompleteService: (providerId: string, hours: number) => Promise<boolean>;
  onUndoLast: () => Promise<void>;
  onLoadDemo: () => Promise<void>;
  onValidationError: (message: string) => void;
}

export function OverviewView({
  state,
  busyAction,
  onNavigate,
  onCompleteService,
  onUndoLast,
  onLoadDemo,
  onValidationError,
}: OverviewViewProps) {
  const [hoursByProvider, setHoursByProvider] = useState<Record<string, string>>({});
  const { dashboard, active_services, pending_requests, undo_stack } = state;
  const maxSkillCount = Math.max(
    1,
    ...dashboard.top_skills.map((item) => item.count),
  );
  const recentExchanges = undo_stack.slice(0, 4);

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

  if (dashboard.total_users === 0) {
    return (
      <div className="bg-white border border-slate-200/90 rounded-xl p-10 max-w-2xl">
        <h1 className="text-xl font-semibold text-slate-900">
          Your community is ready to start
        </h1>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Load our sample neighborhood with eight local service providers and recent
          exchanges, or register your first member from scratch.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busyAction}
            onClick={onLoadDemo}
            className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            Load Sample Community
          </button>
          <button
            type="button"
            onClick={() => onNavigate("members")}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Add First Member
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <section className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
        <div className="px-6 py-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-teal-700">Community Time Bank</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
              <span className="font-mono tabular-nums">
                {dashboard.total_hours_exchanged}
              </span>{" "}
              {dashboard.total_hours_exchanged === 1 ? "hour" : "hours"} of local help
              exchanged without money
            </h1>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("skill-network")}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-teal-700 transition-colors whitespace-nowrap shrink-0"
          >
            Browse all {dashboard.total_skills} skills
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-100">
          <div className="px-6 py-5">
            <p className="text-xs text-slate-500">Hours Exchanged</p>
            <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {dashboard.total_hours_exchanged}h
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {undo_stack.length} completed{" "}
              {undo_stack.length === 1 ? "job" : "jobs"}
            </p>
          </div>

          <div className="px-6 py-5">
            <p className="text-xs text-slate-500">Members</p>
            <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {dashboard.total_users}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              <span className="text-emerald-700 font-medium font-mono tabular-nums">
                {dashboard.available_users}
              </span>{" "}
              available ·{" "}
              <span className="font-mono tabular-nums">{dashboard.busy_users}</span> in
              session
            </p>
          </div>

          <div className="px-6 py-5">
            <p className="text-xs text-slate-500">Active Jobs</p>
            <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {dashboard.active_service_count}
            </p>
            <p className="mt-1 text-xs text-slate-500">Ready to settle credits</p>
          </div>

          <div className="px-6 py-5">
            <p className="text-xs text-slate-500">Waiting List</p>
            <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {dashboard.pending_request_count}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {dashboard.urgent_request_count > 0 ? (
                <span className="text-amber-700 font-medium font-mono tabular-nums">
                  {dashboard.urgent_request_count} urgent
                </span>
              ) : (
                "No urgent requests"
              )}
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-7 bg-white border border-slate-200/90 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900">Active Jobs</h2>
            <button
              type="button"
              onClick={() => onNavigate("service-desk")}
              className="text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0"
            >
              Manage services
            </button>
          </div>

          {active_services.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-800">No jobs in progress</p>
              <p className="mt-1 text-xs text-slate-500">
                Book a service to match an available member right away.
              </p>
              <button
                type="button"
                onClick={() => onNavigate("service-desk")}
                className="mt-4 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Book a Service
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {active_services.map((svc) => (
                <div
                  key={svc.provider_id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <MemberAvatar name={svc.provider_name} />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {svc.provider_name}{" "}
                        <span className="font-normal text-slate-500">
                          helping {svc.requester_name}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 capitalize">
                        {svc.skill} ·{" "}
                        <span className="font-mono tabular-nums normal-case">
                          Requester bal {svc.requester_balance} cr
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <label className="sr-only" htmlFor={`ov-hrs-${svc.provider_id}`}>
                      Hours worked
                    </label>
                    <div className="flex items-center border border-slate-200 rounded-lg bg-white overflow-hidden">
                      <input
                        id={`ov-hrs-${svc.provider_id}`}
                        type="number"
                        min={1}
                        step={1}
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
              ))}
            </div>
          )}

          {pending_requests.length > 0 && (
            <div className="px-6 py-3.5 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-4 text-xs">
              <span className="text-slate-600 truncate">
                Next waiting:{" "}
                <span className="font-medium text-slate-900 capitalize">
                  {pending_requests[0].skill}
                </span>{" "}
                for {pending_requests[0].requester_name} ·{" "}
                <span
                  className={
                    pending_requests[0].urgent
                      ? "text-amber-700 font-medium"
                      : "text-slate-500"
                  }
                >
                  {pending_requests[0].urgent ? "Urgent" : "Standard"}
                </span>
              </span>
              <button
                type="button"
                onClick={() => onNavigate("service-desk")}
                className="font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0"
              >
                View waitlist ({pending_requests.length})
              </button>
            </div>
          )}
        </section>

        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Most Requested Skills
              </h2>
              <span className="text-xs text-slate-400">All time</span>
            </div>

            {dashboard.top_skills.length === 0 ? (
              <div className="px-6 py-8 text-sm text-slate-500">
                No service requests yet.
              </div>
            ) : (
              <div className="px-6 py-5 space-y-4">
                {dashboard.top_skills.slice(0, 5).map((item) => {
                  const pct = Math.max(10, Math.round((item.count / maxSkillCount) * 100));
                  return (
                    <div key={item.skill} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm">
                        <button
                          type="button"
                          onClick={() => onNavigate("service-desk", item.skill)}
                          className="font-medium text-slate-800 hover:text-teal-700 capitalize text-left transition-colors"
                        >
                          {item.skill}
                        </button>
                        <span className="font-mono tabular-nums text-xs text-slate-500">
                          {item.count}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-teal-700 rounded-full transition-all duration-200"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-slate-900">
                Recent Exchanges
              </h2>
              <div className="flex items-center gap-3">
                {recentExchanges.length > 0 && (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={onUndoLast}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0 disabled:opacity-40"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Undo latest
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate("ledger")}
                  className="text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0"
                >
                  View all
                </button>
              </div>
            </div>

            {recentExchanges.length === 0 ? (
              <div className="px-6 py-8 text-sm text-slate-500">
                Completed exchanges will appear here.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentExchanges.map((rec, idx) => (
                  <div
                    key={`${rec.date}-${rec.requester_id}-${rec.provider_id}-${idx}`}
                    className="px-6 py-3.5 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 capitalize truncate">
                        {rec.skill}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {rec.partner} ·{" "}
                        <span className="font-mono tabular-nums">{rec.date}</span>
                      </p>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-medium text-slate-700 whitespace-nowrap shrink-0">
                      {rec.credits} cr
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
