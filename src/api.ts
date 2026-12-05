import type { CommunityState, MatchPreview, UserDetail } from "./types";

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || `Request failed (${response.status})`);
  }
  return data as T;
}

export const api = {
  getState: () => requestJson<CommunityState>("/api/state"),

  getUserHistory: (userId: string) =>
    requestJson<UserDetail>(`/api/users/${encodeURIComponent(userId)}/history`),

  registerUser: (userId: string, name: string) =>
    requestJson<{ message: string; state: CommunityState }>("/api/users", {
      method: "POST",
      body: JSON.stringify({ user_id: userId, name }),
    }),

  addSkill: (userId: string, skill: string) =>
    requestJson<{ message: string; state: CommunityState }>(
      `/api/users/${encodeURIComponent(userId)}/skills`,
      {
        method: "POST",
        body: JSON.stringify({ skill }),
      },
    ),

  rateProvider: (userId: string, rating: number) =>
    requestJson<{ message: string; state: CommunityState }>(
      `/api/users/${encodeURIComponent(userId)}/rate`,
      {
        method: "POST",
        body: JSON.stringify({ rating }),
      },
    ),

  previewMatch: (skill: string, requesterId: string) => {
    const params = new URLSearchParams({
      skill,
      requester_id: requesterId,
    });
    return requestJson<MatchPreview>(`/api/match-preview?${params.toString()}`);
  },

  requestService: (requesterId: string, skill: string, urgent: boolean) =>
    requestJson<{
      status: "matched" | "queued";
      message: string;
      state: CommunityState;
    }>("/api/requests", {
      method: "POST",
      body: JSON.stringify({ requester_id: requesterId, skill, urgent }),
    }),

  cancelRequest: (requestId: string) =>
    requestJson<{ message: string; state: CommunityState }>(
      `/api/requests/${encodeURIComponent(requestId)}`,
      { method: "DELETE" },
    ),

  completeService: (providerId: string, hours: number) =>
    requestJson<{ message: string; state: CommunityState }>(
      `/api/services/${encodeURIComponent(providerId)}/complete`,
      {
        method: "POST",
        body: JSON.stringify({ hours }),
      },
    ),

  undoLastTransaction: () =>
    requestJson<{ message: string; state: CommunityState }>("/api/undo", {
      method: "POST",
    }),

  loadDemoData: () =>
    requestJson<{ message: string; state: CommunityState }>("/api/demo/load", {
      method: "POST",
    }),

  resetDemo: (clear = false) =>
    requestJson<{ message: string; state: CommunityState }>("/api/demo/reset", {
      method: "POST",
      body: JSON.stringify({ clear }),
    }),
};
