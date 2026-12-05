import { RotateCcw } from "lucide-react";
import type { CommunityState } from "../types";

interface LedgerViewProps {
  state: CommunityState;
  busyAction: boolean;
  onUndoLast: () => Promise<void>;
}

export function LedgerView({ state, busyAction, onUndoLast }: LedgerViewProps) {
  const { undo_stack, can_undo, dashboard } = state;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Exchange History</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Every completed exchange, newest first. Undo reverses the most recent credit
            transfer.
          </p>
        </div>

        <button
          type="button"
          disabled={!can_undo || busyAction}
          onClick={onUndoLast}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
        >
          <RotateCcw className="w-4 h-4" />
          Undo Last Exchange
        </button>
      </div>

      <section className="bg-white border border-slate-200/90 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="text-sm font-semibold text-slate-900">
            Completed Exchanges ({undo_stack.length})
          </div>
          <div className="text-xs text-slate-500 font-mono tabular-nums">
            {dashboard.total_hours_exchanged}h total
          </div>
        </div>

        {undo_stack.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">No exchanges logged yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Complete an active service to record a credit exchange here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-100 text-xs font-medium text-slate-500">
                  <th className="py-3 pl-6 pr-3">Date</th>
                  <th className="py-3 px-3">Skill</th>
                  <th className="py-3 px-3">Participants</th>
                  <th className="py-3 px-3 text-right">Duration</th>
                  <th className="py-3 pl-3 pr-6 text-right">Credits</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {undo_stack.map((rec, index) => (
                  <tr
                    key={`${rec.date}-${rec.requester_id}-${rec.provider_id}-${index}`}
                    className={
                      index === 0 ? "bg-teal-50/35" : "hover:bg-slate-50/70"
                    }
                  >
                    <td className="py-3.5 pl-6 pr-3 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                      {rec.date}
                      {index === 0 && (
                        <span className="ml-2 text-teal-700 font-sans font-medium">
                          Latest
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-3 font-medium text-slate-900 capitalize">
                      {rec.skill}
                    </td>
                    <td className="py-3.5 px-3 text-slate-700">{rec.partner}</td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-xs text-slate-600">
                      {rec.hours}h
                    </td>
                    <td className="py-3.5 pl-3 pr-6 text-right font-mono tabular-nums font-medium text-slate-900">
                      {rec.credits} cr
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
