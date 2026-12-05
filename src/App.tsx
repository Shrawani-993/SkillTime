import { useCallback, useEffect, useState } from "react";
import {
  Briefcase,
  History,
  Layers,
  LayoutDashboard,
  Menu,
  Users,
  X,
} from "lucide-react";
import { api } from "./api";
import { LedgerView } from "./components/LedgerView";
import { MembersView } from "./components/MembersView";
import { OverviewView } from "./components/OverviewView";
import { ServiceDeskView } from "./components/ServiceDeskView";
import { SkillNetworkView } from "./components/SkillNetworkView";
import type { CommunityState, FeedbackNotice, NavSection } from "./types";

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "service-desk", label: "Services", icon: Briefcase },
  { id: "members", label: "Members", icon: Users },
  { id: "skill-network", label: "Skills", icon: Layers },
  { id: "ledger", label: "History", icon: History },
];

const SECTION_TITLES: Record<NavSection, string> = {
  overview: "Overview",
  "service-desk": "Services",
  members: "Members",
  "skill-network": "Skills",
  ledger: "History",
};

export default function App() {
  const [section, setSection] = useState<NavSection>("overview");
  const [prefillSkill, setPrefillSkill] = useState<string | undefined>(undefined);
  const [state, setState] = useState<CommunityState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [notice, setNotice] = useState<FeedbackNotice | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const showNotice = useCallback((type: "success" | "error", text: string) => {
    setNotice({ type, text });
  }, []);

  const fetchInitialState = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const next = await api.getState();
      setState(next);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Unable to load community state.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInitialState();
  }, [fetchInitialState]);

  const handleNavigate = (target: NavSection, skill?: string) => {
    setSection(target);
    if (skill !== undefined) {
      setPrefillSkill(skill);
    }
    setConfirmClear(false);
    setMobileNavOpen(false);
  };

  const runMutation = async (
    action: () => Promise<{ message: string; state: CommunityState }>,
  ): Promise<boolean> => {
    setBusyAction(true);
    try {
      const res = await action();
      setState(res.state);
      showNotice("success", res.message);
      return true;
    } catch (err) {
      showNotice(
        "error",
        err instanceof Error ? err.message : "Operation could not be completed.",
      );
      return false;
    } finally {
      setBusyAction(false);
    }
  };

  const handleRegisterUser = (userId: string, name: string) =>
    runMutation(() => api.registerUser(userId, name));

  const handleAddSkill = (userId: string, skill: string) =>
    runMutation(() => api.addSkill(userId, skill));

  const handleRateProvider = (userId: string, rating: number) =>
    runMutation(() => api.rateProvider(userId, rating));

  const handleRequestService = async (
    requesterId: string,
    skill: string,
    urgent: boolean,
  ) => {
    await runMutation(() => api.requestService(requesterId, skill, urgent));
  };

  const handleCompleteService = (providerId: string, hours: number) =>
    runMutation(() => api.completeService(providerId, hours));

  const handleCancelRequest = async (requestId: string) => {
    await runMutation(() => api.cancelRequest(requestId));
  };

  const handleUndoLast = async () => {
    await runMutation(() => api.undoLastTransaction());
  };

  const handleLoadDemo = async () => {
    await runMutation(() => api.loadDemoData());
  };

  const handleResetDemo = async (clearOnly = false) => {
    setConfirmClear(false);
    await runMutation(() => api.resetDemo(clearOnly));
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200/90">
      <div className="h-16 px-6 flex items-center justify-between border-b border-slate-100">
        <button
          type="button"
          onClick={() => handleNavigate("overview")}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          style={{ fontFamily: "var(--font-display)" }}
        >
          SkillTime
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = section === item.id;
          let countHint: string | null = null;
          if (state) {
            if (item.id === "service-desk") {
              const total =
                state.dashboard.active_service_count +
                state.dashboard.pending_request_count;
              if (total > 0) countHint = String(total);
            } else if (item.id === "members") {
              countHint = String(state.dashboard.total_users);
            } else if (item.id === "ledger" && state.undo_stack.length > 0) {
              countHint = String(state.undo_stack.length);
            }
          }

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? "bg-teal-50/80 text-teal-900"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? "text-teal-700" : "text-slate-400"
                  }`}
                />
                <span>{item.label}</span>
              </span>
              {countHint !== null && (
                <span className="font-mono tabular-nums text-xs text-slate-400">
                  {countHint}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-100 space-y-2.5">
        <p className="text-xs text-slate-400 px-1">Sample Data</p>

        {!confirmClear ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busyAction}
              onClick={() =>
                state?.demo_loaded ? handleResetDemo(false) : handleLoadDemo()
              }
              className="px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {state?.demo_loaded ? "Reset Demo" : "Load Demo"}
            </button>

            <button
              type="button"
              disabled={busyAction || state?.dashboard.total_users === 0}
              onClick={() => setConfirmClear(true)}
              className="px-2.5 py-2 text-xs font-medium text-slate-600 hover:text-red-700 bg-white hover:bg-red-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
            >
              Clear All
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busyAction}
              onClick={() => handleResetDemo(true)}
              className="px-2.5 py-2 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="px-2.5 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-slate-900 flex">
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/35"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative z-50 w-60 max-w-[80vw] h-full">
            {sidebarContent}
          </div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white/95 backdrop-blur-xs border-b border-slate-200/90 px-4 sm:px-8 flex items-center justify-between gap-8 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 whitespace-nowrap">SkillTime</span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {SECTION_TITLES[section]}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleNavigate("service-desk")}
            className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Book Service
          </button>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-8">
          {notice && (
            <div
              role="status"
              className={`mb-6 px-4 py-3 rounded-xl border flex items-center justify-between gap-4 text-sm ${
                notice.type === "success"
                  ? "bg-emerald-50/80 border-emerald-200 text-emerald-900"
                  : "bg-red-50/80 border-red-200 text-red-900"
              }`}
            >
              <div>
                <span className="font-semibold mr-2">
                  {notice.type === "success" ? "Done:" : "Unable to complete:"}
                </span>
                <span>{notice.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss message"
                className="text-xs font-medium underline underline-offset-2 whitespace-nowrap shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {loading ? (
            <div className="space-y-6" aria-busy="true">
              <div className="h-36 bg-white border border-slate-200/90 rounded-xl animate-pulse" />
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <div className="lg:col-span-7 h-64 bg-white border border-slate-200/90 rounded-xl animate-pulse" />
                <div className="lg:col-span-5 h-64 bg-white border border-slate-200/90 rounded-xl animate-pulse" />
              </div>
            </div>
          ) : loadError || !state ? (
            <div className="bg-white border border-slate-200/90 rounded-xl p-10 text-center">
              <h2 className="text-base font-semibold text-slate-900">
                Could not load SkillTime
              </h2>
              <p className="mt-1 text-sm text-slate-600">{loadError}</p>
              <button
                type="button"
                onClick={fetchInitialState}
                className="mt-4 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0"
              >
                Retry
              </button>
            </div>
          ) : (
            <>
              {section === "overview" && (
                <OverviewView
                  state={state}
                  busyAction={busyAction}
                  onNavigate={handleNavigate}
                  onCompleteService={handleCompleteService}
                  onUndoLast={handleUndoLast}
                  onLoadDemo={handleLoadDemo}
                  onValidationError={(msg) => showNotice("error", msg)}
                />
              )}

              {section === "service-desk" && (
                <ServiceDeskView
                  state={state}
                  initialSkill={prefillSkill}
                  busyAction={busyAction}
                  onRequestService={handleRequestService}
                  onCompleteService={handleCompleteService}
                  onCancelRequest={handleCancelRequest}
                  onValidationError={(msg) => showNotice("error", msg)}
                />
              )}

              {section === "members" && (
                <MembersView
                  state={state}
                  busyAction={busyAction}
                  onRegisterUser={handleRegisterUser}
                  onAddSkill={handleAddSkill}
                  onRateProvider={handleRateProvider}
                  onValidationError={(msg) => showNotice("error", msg)}
                />
              )}

              {section === "skill-network" && (
                <SkillNetworkView
                  state={state}
                  onRequestSkill={(skill) => handleNavigate("service-desk", skill)}
                />
              )}

              {section === "ledger" && (
                <LedgerView
                  state={state}
                  busyAction={busyAction}
                  onUndoLast={handleUndoLast}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
