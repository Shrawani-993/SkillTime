import { useMemo, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import type { CommunityState } from "../types";
import { MemberAvatar } from "./MemberAvatar";

interface SkillNetworkViewProps {
  state: CommunityState;
  onRequestSkill: (skill: string) => void;
}

export function SkillNetworkView({
  state,
  onRequestSkill,
}: SkillNetworkViewProps) {
  const [query, setQuery] = useState("");
  const [selectedSkillName, setSelectedSkillName] = useState<string | null>(
    state.skills[0]?.skill ?? null,
  );

  const filteredSkills = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return state.skills;
    return state.skills.filter(
      (item) =>
        item.skill.toLowerCase().includes(q) ||
        item.providers.some(
          (p) =>
            p.name.toLowerCase().includes(q) || p.user_id.toLowerCase().includes(q),
        ),
    );
  }, [state.skills, query]);

  const activeSkill =
    filteredSkills.find((s) => s.skill === selectedSkillName) ??
    filteredSkills[0] ??
    null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Skills Directory</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            See every offered skill, who is free right now, and who gets matched next.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter skills or members..."
            aria-label="Filter skills or members"
            className="w-full h-9 pl-9 pr-3 text-sm bg-white border border-slate-200 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          />
        </div>
      </div>

      {state.skills.length === 0 ? (
        <div className="bg-white border border-slate-200/90 rounded-xl p-12 text-center text-sm text-slate-500">
          No skills listed yet. Add skills to a member profile to see them here.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <section className="lg:col-span-5 bg-white border border-slate-200/90 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Skills ({filteredSkills.length})</span>
              <span>Free / Total</span>
            </div>

            {filteredSkills.length === 0 ? (
              <div className="px-5 py-8 text-sm text-slate-500 text-center">
                No skills match &ldquo;{query}&rdquo;.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredSkills.map((item) => {
                  const availableCount = item.providers.filter((p) => p.available).length;
                  const isSelected = activeSkill?.skill === item.skill;
                  return (
                    <button
                      key={item.skill}
                      type="button"
                      onClick={() => setSelectedSkillName(item.skill)}
                      className={`w-full px-5 py-3.5 text-left flex items-center justify-between gap-4 transition-colors ${
                        isSelected ? "bg-teal-50/60" : "hover:bg-slate-50/70"
                      }`}
                    >
                      <div>
                        <div className="text-sm font-medium text-slate-900 capitalize">
                          {item.skill}
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          <span className="font-mono tabular-nums">
                            {item.request_count}
                          </span>{" "}
                          {item.request_count === 1 ? "request" : "requests"}
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums text-xs whitespace-nowrap shrink-0">
                        <span
                          className={
                            availableCount > 0
                              ? "text-emerald-700 font-medium"
                              : "text-amber-700 font-medium"
                          }
                        >
                          {availableCount}
                        </span>
                        <span className="text-slate-400">
                          {" "}
                          / {item.providers.length}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="lg:col-span-7 bg-white border border-slate-200/90 rounded-xl overflow-hidden">
            {activeSkill ? (
              <>
                <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 capitalize">
                      {activeSkill.skill}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {activeSkill.providers.length}{" "}
                      {activeSkill.providers.length === 1 ? "provider" : "providers"} ·{" "}
                      {activeSkill.best_match_id
                        ? "Available for immediate booking"
                        : "Currently waitlisted"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRequestSkill(activeSkill.skill)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Book {activeSkill.skill}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="divide-y divide-slate-100">
                  {activeSkill.providers.map((provider) => {
                    const isBest = provider.user_id === activeSkill.best_match_id;
                    return (
                      <div
                        key={provider.user_id}
                        className={`px-6 py-4 flex items-center justify-between gap-4 ${
                          isBest ? "bg-teal-50/35" : ""
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <MemberAvatar name={provider.name} />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {provider.name}
                            </p>
                            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                              {provider.rating_count > 0
                                ? `★ ${provider.rating.toFixed(1)}`
                                : "Unrated"}{" "}
                              · {provider.credits_earned} cr earned
                            </p>
                          </div>
                        </div>

                        <span className="text-xs font-medium whitespace-nowrap shrink-0">
                          {isBest ? (
                            <span className="text-teal-800">Next Match</span>
                          ) : provider.available ? (
                            <span className="text-emerald-700">Available</span>
                          ) : (
                            <span className="text-amber-700">In Session</span>
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="px-6 py-12 text-center text-sm text-slate-500">
                Select a skill to see available providers.
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
