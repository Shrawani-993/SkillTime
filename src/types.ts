export interface ActiveServiceSummary {
  requester_id: string;
  requester_name: string;
  skill: string;
}

export interface UserSummary {
  user_id: string;
  name: string;
  balance: number;
  rating: number;
  rating_count: number;
  credits_earned: number;
  available: boolean;
  skills: string[];
  total_hours: number;
  transaction_count: number;
  active_service: ActiveServiceSummary | null;
}

export interface TransactionRecord {
  requester_id: string;
  provider_id: string;
  date: string;
  partner: string;
  skill: string;
  hours: number;
  credits: number;
}

export interface UserDetail extends Omit<UserSummary, "transaction_count"> {
  history: TransactionRecord[];
}

export interface SkillProviderInfo {
  user_id: string;
  name: string;
  rating: number;
  rating_count: number;
  credits_earned: number;
  available: boolean;
}

export interface SkillSummary {
  skill: string;
  request_count: number;
  providers: SkillProviderInfo[];
  best_match_id: string | null;
}

export interface ActiveServiceItem {
  provider_id: string;
  provider_name: string;
  requester_id: string;
  requester_name: string;
  requester_balance: number;
  skill: string;
}

export interface PendingRequestItem {
  request_id: string;
  requester_id: string;
  requester_name: string;
  skill: string;
  urgent: boolean;
  time: string;
}

export interface DashboardMetrics {
  total_hours_exchanged: number;
  total_users: number;
  available_users: number;
  busy_users: number;
  active_service_count: number;
  pending_request_count: number;
  urgent_request_count: number;
  total_skills: number;
  top_skills: Array<{ skill: string; count: number }>;
}

export interface CommunityState {
  users: UserSummary[];
  skills: SkillSummary[];
  active_services: ActiveServiceItem[];
  pending_requests: PendingRequestItem[];
  undo_stack: TransactionRecord[];
  can_undo: boolean;
  dashboard: DashboardMetrics;
  demo_loaded: boolean;
}

export interface MatchPreview {
  provider_id: string | null;
  provider: {
    name: string;
    balance: number;
    rating: number;
    rating_count: number;
    credits_earned: number;
    available: boolean;
  } | null;
  candidates: Array<{
    user_id: string;
    name: string;
    rating: number;
    rating_count: number;
    credits_earned: number;
    available: boolean;
    excluded: boolean;
  }>;
}

export type NavSection =
  | "overview"
  | "service-desk"
  | "members"
  | "skill-network"
  | "ledger";

export interface FeedbackNotice {
  type: "success" | "error";
  text: string;
}
