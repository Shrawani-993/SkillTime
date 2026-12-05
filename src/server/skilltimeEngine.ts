/**
 * Faithfully implements the five core SkillTime data structures:
 * 1. UserManager (hash map with -2 credit floor and running rating averages)
 * 2. SkillGraph (bipartite adjacency lists with best_match ranking)
 * 3. RequestQueue (binary min-heap with urgency priority and O(1) lazy deletion)
 * 4. TransactionLinkedList & HistoryManager (singly linked list, newest first)
 * 5. UndoStack (LIFO stack reversing balances and linked-list records)
 */

export interface UserRecord {
  name: string;
  balance: number;
  rating: number;
  rating_count: number;
  credits_earned: number;
  available: boolean;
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

export interface QueuedRequest {
  request_id: string;
  requester_id: string;
  skill: string;
  urgent: boolean;
  time: string;
}

export interface ActiveService {
  requester_id: string;
  skill: string;
}

export class UserManager {
  users: Map<string, UserRecord>;

  constructor() {
    this.users = new Map();
  }

  add_user(userId: string, name: string): boolean {
    const cleanId = userId.trim();
    const cleanName = name.trim();
    if (!cleanId || this.users.has(cleanId) || !cleanName) {
      return false;
    }
    this.users.set(cleanId, {
      name: cleanName,
      balance: 2,
      rating: 0.0,
      rating_count: 0,
      credits_earned: 0,
      available: true,
    });
    return true;
  }

  update_balance(userId: string, amount: number, trackEarned = true): boolean {
    const user = this.users.get(userId);
    if (!user) return false;
    const newBalance = user.balance + amount;
    if (newBalance < -2) {
      return false;
    }
    user.balance = newBalance;
    if (trackEarned && amount > 0) {
      user.credits_earned += amount;
    }
    return true;
  }

  deduct_earned(userId: string, amount: number): void {
    if (amount <= 0) return;
    const user = this.users.get(userId);
    if (user) {
      user.credits_earned = Math.max(0, user.credits_earned - amount);
    }
  }

  update_rating(userId: string, rating: number): void {
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      throw new Error("Rating must be a number from 1 to 5.");
    }
    const user = this.users.get(userId);
    if (!user) {
      throw new Error(`Unknown user ID: ${userId}.`);
    }
    const count = user.rating_count;
    user.rating = (user.rating * count + rating) / (count + 1);
    user.rating_count = count + 1;
  }

  set_available(userId: string, available: boolean): void {
    const user = this.users.get(userId);
    if (user) {
      user.available = available;
    }
  }

  get_user(userId: string): UserRecord | null {
    const user = this.users.get(userId);
    return user ? { ...user } : null;
  }

  list_entries(): Array<[string, UserRecord]> {
    return Array.from(this.users.entries()).map(([id, rec]) => [id, { ...rec }]);
  }
}

export class SkillGraph {
  provider_skills: Map<string, string[]>;
  skill_providers: Map<string, string[]>;

  constructor() {
    this.provider_skills = new Map();
    this.skill_providers = new Map();
  }

  add_provider_skill(providerId: string, skill: string): void {
    const cleanSkill = skill.trim();
    if (!cleanSkill) return;

    let skills = this.provider_skills.get(providerId);
    if (!skills) {
      skills = [];
      this.provider_skills.set(providerId, skills);
    }
    if (!skills.includes(cleanSkill)) {
      skills.push(cleanSkill);
    }

    let providers = this.skill_providers.get(cleanSkill);
    if (!providers) {
      providers = [];
      this.skill_providers.set(cleanSkill, providers);
    }
    if (!providers.includes(providerId)) {
      providers.push(providerId);
    }
  }

  find_providers(skill: string): string[] {
    return [...(this.skill_providers.get(skill) ?? [])];
  }

  all_skills(): string[] {
    return Array.from(this.skill_providers.keys());
  }

  best_match(
    skill: string,
    userManager: UserManager,
    excludeId: string | null = null,
  ): string | null {
    let bestProvider: string | null = null;
    let bestRating = -1;
    let bestEarned = -1;

    for (const providerId of this.skill_providers.get(skill) ?? []) {
      if (providerId === excludeId) continue;
      const user = userManager.get_user(providerId);
      if (!user || !user.available) continue;

      if (
        bestProvider === null ||
        user.rating > bestRating ||
        (user.rating === bestRating && user.credits_earned > bestEarned)
      ) {
        bestProvider = providerId;
        bestRating = user.rating;
        bestEarned = user.credits_earned;
      }
    }
    return bestProvider;
  }
}

interface HeapEntry {
  priority: number;
  sequence: number;
  request: QueuedRequest;
}

export class RequestQueue {
  private _heap: HeapEntry[];
  private _counter: number;
  private _cancelled: Set<string>;
  private _pendingIds: Set<string>;

  constructor() {
    this._heap = [];
    this._counter = 0;
    this._cancelled = new Set();
    this._pendingIds = new Set();
  }

  private _compare(a: HeapEntry, b: HeapEntry): number {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return a.sequence - b.sequence;
  }

  private _siftUp(idx: number): void {
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (this._compare(this._heap[idx], this._heap[parent]) < 0) {
        const tmp = this._heap[idx];
        this._heap[idx] = this._heap[parent];
        this._heap[parent] = tmp;
        idx = parent;
      } else {
        break;
      }
    }
  }

  private _siftDown(idx: number): void {
    const len = this._heap.length;
    while (true) {
      const left = idx * 2 + 1;
      const right = idx * 2 + 2;
      let smallest = idx;

      if (left < len && this._compare(this._heap[left], this._heap[smallest]) < 0) {
        smallest = left;
      }
      if (right < len && this._compare(this._heap[right], this._heap[smallest]) < 0) {
        smallest = right;
      }
      if (smallest !== idx) {
        const tmp = this._heap[idx];
        this._heap[idx] = this._heap[smallest];
        this._heap[smallest] = tmp;
        idx = smallest;
      } else {
        break;
      }
    }
  }

  add_request(requesterId: string, skill: string, urgent = false): string {
    this._counter += 1;
    const sequence = this._counter;
    const request_id = `request-${sequence}`;
    const request: QueuedRequest = {
      request_id,
      requester_id: requesterId,
      skill: skill.trim(),
      urgent: Boolean(urgent),
      time: new Date().toISOString(),
    };
    const priority = urgent ? 0 : 1;
    this._heap.push({ priority, sequence, request });
    this._siftUp(this._heap.length - 1);
    this._pendingIds.add(request_id);
    return request_id;
  }

  process_next(): QueuedRequest | null {
    while (this._heap.length > 0) {
      const top = this._heap[0];
      const last = this._heap.pop()!;
      if (this._heap.length > 0) {
        this._heap[0] = last;
        this._siftDown(0);
      }

      const requestId = top.request.request_id;
      if (this._cancelled.has(requestId)) {
        this._cancelled.delete(requestId);
        continue;
      }

      this._pendingIds.delete(requestId);
      return top.request;
    }
    return null;
  }

  cancel_request(requestId: string): boolean {
    if (!this._pendingIds.has(requestId)) {
      return false;
    }
    this._cancelled.add(requestId);
    this._pendingIds.delete(requestId);
    return true;
  }

  list_pending(): QueuedRequest[] {
    return this._heap
      .filter((entry) => !this._cancelled.has(entry.request.request_id))
      .sort((a, b) => this._compare(a, b))
      .map((entry) => ({ ...entry.request }));
  }

  size(): number {
    return this._pendingIds.size;
  }
}

class HistoryNode {
  record: TransactionRecord;
  next: HistoryNode | null;

  constructor(record: TransactionRecord, nextNode: HistoryNode | null = null) {
    this.record = record;
    this.next = nextNode;
  }
}

function recordsEqual(a: TransactionRecord, b: TransactionRecord): boolean {
  return (
    a.requester_id === b.requester_id &&
    a.provider_id === b.provider_id &&
    a.date === b.date &&
    a.partner === b.partner &&
    a.skill === b.skill &&
    a.hours === b.hours &&
    a.credits === b.credits
  );
}

export class TransactionLinkedList {
  head: HistoryNode | null;

  constructor() {
    this.head = null;
  }

  add_transaction(record: TransactionRecord): void {
    this.head = new HistoryNode(record, this.head);
  }

  remove_first_matching(record: TransactionRecord): boolean {
    let previous: HistoryNode | null = null;
    let current = this.head;
    while (current !== null) {
      if (recordsEqual(current.record, record)) {
        if (previous === null) {
          this.head = current.next;
        } else {
          previous.next = current.next;
        }
        return true;
      }
      previous = current;
      current = current.next;
    }
    return false;
  }

  total_hours(): number {
    let total = 0;
    let current = this.head;
    while (current !== null) {
      total += current.record.hours;
      current = current.next;
    }
    return total;
  }

  to_list(): TransactionRecord[] {
    const records: TransactionRecord[] = [];
    let current = this.head;
    while (current !== null) {
      records.push({ ...current.record });
      current = current.next;
    }
    return records;
  }
}

export class HistoryManager {
  histories: Map<string, TransactionLinkedList>;

  constructor() {
    this.histories = new Map();
  }

  get_history(userId: string): TransactionLinkedList {
    let history = this.histories.get(userId);
    if (!history) {
      history = new TransactionLinkedList();
      this.histories.set(userId, history);
    }
    return history;
  }

  add_transaction(userId: string, record: TransactionRecord): void {
    this.get_history(userId).add_transaction(record);
  }
}

export class UndoStack {
  private _stack: TransactionRecord[];

  constructor() {
    this._stack = [];
  }

  push(record: TransactionRecord): void {
    this._stack.push(record);
  }

  pop(): TransactionRecord | null {
    if (this._stack.length === 0) return null;
    return this._stack.pop() ?? null;
  }

  peek(): TransactionRecord | null {
    if (this._stack.length === 0) return null;
    return this._stack[this._stack.length - 1];
  }

  is_empty(): boolean {
    return this._stack.length === 0;
  }

  list_newest_first(): TransactionRecord[] {
    return [...this._stack].reverse().map((r) => ({ ...r }));
  }

  undo_last(
    userManager: UserManager,
    historyManager: HistoryManager,
  ): { ok: boolean; error?: string; record?: TransactionRecord } {
    const record = this.peek();
    if (!record) {
      return { ok: false, error: "Cannot undo: the undo stack is empty." };
    }

    const { requester_id, provider_id, credits } = record;
    const requester = userManager.get_user(requester_id);
    const provider = userManager.get_user(provider_id);
    if (!requester || !provider) {
      return {
        ok: false,
        error: "Cannot undo: requester or provider does not exist.",
      };
    }
    if (provider.balance - credits < -2) {
      return {
        ok: false,
        error: `Cannot undo: ${provider.name}'s balance would fall below -2.`,
      };
    }

    const requesterHistory = historyManager.get_history(requester_id);
    const providerHistory = historyManager.get_history(provider_id);
    const inRequester = requesterHistory
      .to_list()
      .some((item) => recordsEqual(item, record));
    const inProvider = providerHistory
      .to_list()
      .some((item) => recordsEqual(item, record));
    if (!inRequester || !inProvider) {
      return {
        ok: false,
        error: "Cannot undo: transaction is missing from a user history.",
      };
    }

    if (!userManager.update_balance(provider_id, -credits, false)) {
      return { ok: false, error: "Could not reverse provider balance." };
    }
    if (!userManager.update_balance(requester_id, credits, false)) {
      userManager.update_balance(provider_id, credits, false);
      return { ok: false, error: "Could not restore requester balance." };
    }

    userManager.deduct_earned(provider_id, credits);
    requesterHistory.remove_first_matching(record);
    providerHistory.remove_first_matching(record);
    this.pop();
    return { ok: true, record: { ...record } };
  }
}

const DEMO_WORKERS: Array<[string, string, string[]]> = [
  ["U001", "Lakshmi Devi", ["house cleaning", "cooking"]],
  ["U002", "Rohan Sharma", ["math tutoring", "spoken English"]],
  ["U003", "Suresh Patil", ["wiring", "tap repair"]],
  ["U004", "Meena Kumari", ["tailoring"]],
  ["U005", "Arjun Nair", ["cooking", "house cleaning"]],
  ["U006", "Imran Khan", ["tap repair", "wiring"]],
  ["U007", "Priya Menon", ["spoken English", "math tutoring"]],
  ["U008", "Ravi Kumar", ["mobile repair"]],
];

const DEMO_RATINGS: Array<[string, number]> = [
  ["U001", 4.8],
  ["U002", 4.6],
  ["U003", 4.9],
  ["U005", 4.7],
  ["U007", 4.5],
];

export class SkillTimeEngine {
  user_manager: UserManager;
  skill_graph: SkillGraph;
  request_queue: RequestQueue;
  history_manager: HistoryManager;
  undo_stack: UndoStack;
  active_services: Map<string, ActiveService>;
  skill_request_counts: Map<string, number>;

  constructor(preloadDemo = true) {
    this.user_manager = new UserManager();
    this.skill_graph = new SkillGraph();
    this.request_queue = new RequestQueue();
    this.history_manager = new HistoryManager();
    this.undo_stack = new UndoStack();
    this.active_services = new Map();
    this.skill_request_counts = new Map();

    if (preloadDemo) {
      this.load_demo_data();
    }
  }

  reset(withDemo = true): void {
    this.user_manager = new UserManager();
    this.skill_graph = new SkillGraph();
    this.request_queue = new RequestQueue();
    this.history_manager = new HistoryManager();
    this.undo_stack = new UndoStack();
    this.active_services = new Map();
    this.skill_request_counts = new Map();
    if (withDemo) {
      this.load_demo_data();
    }
  }

  load_demo_data(): { ok: boolean; error?: string } {
    for (const [userId] of DEMO_WORKERS) {
      if (this.user_manager.get_user(userId) !== null) {
        return {
          ok: false,
          error: `Demo data already loaded (user ${userId} already exists). Use Reset Demo to start fresh.`,
        };
      }
    }
    for (const [userId, name] of DEMO_WORKERS) {
      this.user_manager.add_user(userId, name);
    }
    for (const [userId, , skills] of DEMO_WORKERS) {
      for (const skill of skills) {
        this.skill_graph.add_provider_skill(userId, skill);
      }
    }
    for (const [userId, rating] of DEMO_RATINGS) {
      this.user_manager.update_rating(userId, rating);
    }

    // Seed realistic completed community exchanges across recent dates
    const seededExchanges: Array<{
      requester_id: string;
      provider_id: string;
      skill: string;
      hours: number;
      date: string;
      rating?: number;
    }> = [
      {
        requester_id: "U004",
        provider_id: "U003",
        skill: "wiring",
        hours: 2,
        date: "2026-12-01",
        rating: 4.9,
      },
      {
        requester_id: "U003",
        provider_id: "U002",
        skill: "math tutoring",
        hours: 2,
        date: "2026-12-02",
        rating: 4.8,
      },
      {
        requester_id: "U008",
        provider_id: "U001",
        skill: "cooking",
        hours: 1,
        date: "2026-12-02",
        rating: 4.9,
      },
      {
        requester_id: "U002",
        provider_id: "U004",
        skill: "tailoring",
        hours: 2,
        date: "2026-12-03",
        rating: 4.7,
      },
      {
        requester_id: "U001",
        provider_id: "U008",
        skill: "mobile repair",
        hours: 1,
        date: "2026-12-04",
        rating: 4.6,
      },
      {
        requester_id: "U007",
        provider_id: "U006",
        skill: "tap repair",
        hours: 1,
        date: "2026-12-04",
        rating: 4.6,
      },
      {
        requester_id: "U005",
        provider_id: "U002",
        skill: "spoken English",
        hours: 2,
        date: "2026-12-05",
      },
    ];

    for (const ex of seededExchanges) {
      const requester = this.user_manager.get_user(ex.requester_id);
      const provider = this.user_manager.get_user(ex.provider_id);
      if (!requester || !provider) continue;

      this.skill_request_counts.set(
        ex.skill,
        (this.skill_request_counts.get(ex.skill) ?? 0) + 1,
      );
      this.user_manager.update_balance(ex.requester_id, -ex.hours);
      this.user_manager.update_balance(ex.provider_id, ex.hours);
      if (ex.rating !== undefined) {
        this.user_manager.update_rating(ex.provider_id, ex.rating);
      }

      const record: TransactionRecord = {
        requester_id: ex.requester_id,
        provider_id: ex.provider_id,
        date: ex.date,
        partner: `${requester.name} / ${provider.name}`,
        skill: ex.skill,
        hours: ex.hours,
        credits: ex.hours,
      };
      this.history_manager.add_transaction(ex.requester_id, record);
      this.history_manager.add_transaction(ex.provider_id, record);
      this.undo_stack.push(record);
    }

    // Seed two active in-progress services and two waiting requests (1 urgent, 1 standard)
    this.request_service("U001", "wiring", false);
    this.request_service("U005", "tap repair", false);
    this.request_service("U004", "wiring", true);
    this.request_service("U008", "tap repair", false);

    return { ok: true };
  }

  register_user(userId: string, name: string) {
    const cleanId = userId.trim();
    const cleanName = name.trim();
    if (!cleanId || !cleanName) {
      return { ok: false, error: "User ID and name are both required." };
    }
    if (!this.user_manager.add_user(cleanId, cleanName)) {
      return {
        ok: false,
        error: `Could not register ${cleanId}; that ID already exists.`,
      };
    }
    return {
      ok: true,
      message: `Registered ${cleanName} (${cleanId}) with 2 starting credits.`,
    };
  }

  private _resolve_skill_name(skill: string): string {
    const clean = skill.trim();
    const lower = clean.toLowerCase();
    for (const existing of this.skill_graph.all_skills()) {
      if (existing.toLowerCase() === lower) {
        return existing;
      }
    }
    return clean;
  }

  add_skill(userId: string, skill: string) {
    const cleanId = userId.trim();
    const cleanSkill = this._resolve_skill_name(skill);
    const user = this.user_manager.get_user(cleanId);
    if (!user) {
      return { ok: false, error: `Unknown user ID: ${cleanId}.` };
    }
    if (!cleanSkill) {
      return { ok: false, error: "Skill name cannot be empty." };
    }
    this.skill_graph.add_provider_skill(cleanId, cleanSkill);
    return {
      ok: true,
      message: `${user.name} (${cleanId}) now offers ${cleanSkill}.`,
    };
  }

  rate_provider(providerId: string, rating: number) {
    const cleanId = providerId.trim();
    const user = this.user_manager.get_user(cleanId);
    if (!user) {
      return { ok: false, error: `Unknown provider ID: ${cleanId}.` };
    }
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      return { ok: false, error: "Rating must be a number from 1 to 5." };
    }
    this.user_manager.update_rating(cleanId, rating);
    const updated = this.user_manager.get_user(cleanId)!;
    return {
      ok: true,
      message: `Saved ${rating.toFixed(1)} rating for ${updated.name}. New average: ${updated.rating.toFixed(2)} (${updated.rating_count} ratings).`,
    };
  }

  preview_match(skill: string, requesterId: string | null) {
    const cleanSkill = this._resolve_skill_name(skill);
    if (!cleanSkill) {
      return { provider_id: null, provider: null, candidates: [] };
    }
    const providerId = this.skill_graph.best_match(
      cleanSkill,
      this.user_manager,
      requesterId,
    );
    const provider = providerId ? this.user_manager.get_user(providerId) : null;
    const candidates = this.skill_graph.find_providers(cleanSkill).map((id) => {
      const u = this.user_manager.get_user(id);
      return {
        user_id: id,
        name: u?.name ?? id,
        rating: u?.rating ?? 0,
        rating_count: u?.rating_count ?? 0,
        credits_earned: u?.credits_earned ?? 0,
        available: u?.available ?? false,
        excluded: id === requesterId,
      };
    });
    return { provider_id: providerId, provider, candidates };
  }

  request_service(requesterId: string, skill: string, urgent = false) {
    const cleanRequester = requesterId.trim();
    const cleanSkill = this._resolve_skill_name(skill);
    const requester = this.user_manager.get_user(cleanRequester);
    if (!requester) {
      return { ok: false, error: `Unknown requester ID: ${cleanRequester}.` };
    }
    if (!cleanSkill) {
      return { ok: false, error: "Requested skill cannot be empty." };
    }

    this.skill_request_counts.set(
      cleanSkill,
      (this.skill_request_counts.get(cleanSkill) ?? 0) + 1,
    );

    const providerId = this.skill_graph.best_match(
      cleanSkill,
      this.user_manager,
      cleanRequester,
    );

    if (providerId !== null) {
      this.user_manager.set_available(providerId, false);
      this.active_services.set(providerId, {
        requester_id: cleanRequester,
        skill: cleanSkill,
      });
      const provider = this.user_manager.get_user(providerId)!;
      return {
        ok: true,
        status: "matched" as const,
        provider_id: providerId,
        provider_name: provider.name,
        message: `Matched ${cleanSkill} to ${provider.name} (${providerId}). Provider is now busy.`,
      };
    }

    const requestId = this.request_queue.add_request(
      cleanRequester,
      cleanSkill,
      Boolean(urgent),
    );
    const priorityLabel = urgent ? "urgent priority" : "standard priority";
    return {
      ok: true,
      status: "queued" as const,
      request_id: requestId,
      urgent: Boolean(urgent),
      message: `No provider available for ${cleanSkill}. Queued ${requestId} (${priorityLabel}).`,
    };
  }

  cancel_request(requestId: string) {
    if (!this.request_queue.cancel_request(requestId)) {
      return {
        ok: false,
        error: `Request ${requestId} is not pending or already cancelled.`,
      };
    }
    return { ok: true, message: `Cancelled queued request ${requestId}.` };
  }

  private _serve_next_for_provider(providerId: string) {
    const offeredSkills = this.skill_graph.provider_skills.get(providerId) ?? [];
    const pending = this.request_queue.list_pending();
    const match = pending.find(
      (req) =>
        offeredSkills.includes(req.skill) && req.requester_id !== providerId,
    );
    if (!match) return null;

    this.request_queue.cancel_request(match.request_id);

    this.active_services.set(providerId, {
      requester_id: match.requester_id,
      skill: match.skill,
    });
    this.user_manager.set_available(providerId, false);
    const requester = this.user_manager.get_user(match.requester_id);
    return {
      request_id: match.request_id,
      requester_id: match.requester_id,
      requester_name: requester?.name ?? match.requester_id,
      skill: match.skill,
      urgent: match.urgent,
    };
  }

  complete_service(providerId: string, hours: number) {
    const cleanProvider = providerId.trim();
    const provider = this.user_manager.get_user(cleanProvider);
    if (!provider) {
      return { ok: false, error: `Unknown provider ID: ${cleanProvider}.` };
    }
    const service = this.active_services.get(cleanProvider);
    if (!service) {
      return {
        ok: false,
        error: `${provider.name} (${cleanProvider}) has no active service to complete.`,
      };
    }
    if (!Number.isInteger(hours) || hours < 1 || hours > 1_000_000) {
      return {
        ok: false,
        error: "Hours must be a whole number of at least 1.",
      };
    }

    const requester = this.user_manager.get_user(service.requester_id);
    if (!requester) {
      return {
        ok: false,
        error: "Cannot complete service: requester no longer exists.",
      };
    }
    if (requester.balance - hours < -2) {
      return {
        ok: false,
        error: `Payment refused: ${requester.name}'s balance (${requester.balance}) cannot go below -2 credits.`,
      };
    }

    if (!this.user_manager.update_balance(service.requester_id, -hours)) {
      return {
        ok: false,
        error: "Payment refused: requester balance could not be updated.",
      };
    }
    if (!this.user_manager.update_balance(cleanProvider, hours)) {
      this.user_manager.update_balance(service.requester_id, hours, false);
      return {
        ok: false,
        error: "Payment failed: provider balance could not be updated.",
      };
    }

    const today = new Date().toISOString().slice(0, 10);
    const record: TransactionRecord = {
      requester_id: service.requester_id,
      provider_id: cleanProvider,
      date: today,
      partner: `${requester.name} / ${provider.name}`,
      skill: service.skill,
      hours,
      credits: hours,
    };

    this.history_manager.add_transaction(service.requester_id, record);
    this.history_manager.add_transaction(cleanProvider, record);
    this.undo_stack.push(record);
    this.active_services.delete(cleanProvider);
    this.user_manager.set_available(cleanProvider, true);

    const assignedNext = this._serve_next_for_provider(cleanProvider);
    const baseMessage = `Completed ${service.skill}: ${requester.name} paid ${hours} ${hours === 1 ? "credit" : "credits"} to ${provider.name}.`;
    const nextMessage = assignedNext
      ? ` Auto-assigned queued ${assignedNext.skill} request from ${assignedNext.requester_name}.`
      : "";

    return {
      ok: true,
      message: baseMessage + nextMessage,
      record,
      assigned_next: assignedNext,
    };
  }

  undo_last_transaction() {
    const result = this.undo_stack.undo_last(
      this.user_manager,
      this.history_manager,
    );
    if (!result.ok) {
      return { ok: false, error: result.error ?? "Undo failed." };
    }
    return {
      ok: true,
      message: `Undid ${result.record!.skill} transaction (${result.record!.credits} credits reversed).`,
      undone_record: result.record,
    };
  }

  get_user_detail(userId: string) {
    const user = this.user_manager.get_user(userId);
    if (!user) return null;
    const historyList = this.history_manager.get_history(userId);
    const active = this.active_services.get(userId);
    const activeRequester = active
      ? this.user_manager.get_user(active.requester_id)
      : null;

    return {
      user_id: userId,
      ...user,
      skills: [...(this.skill_graph.provider_skills.get(userId) ?? [])],
      total_hours: historyList.total_hours(),
      history: historyList.to_list(),
      active_service: active
        ? {
            requester_id: active.requester_id,
            requester_name: activeRequester?.name ?? active.requester_id,
            skill: active.skill,
          }
        : null,
    };
  }

  get_state() {
    const entries = this.user_manager.list_entries();
    const users = entries.map(([userId, user]) => {
      const historyList = this.history_manager.get_history(userId);
      const records = historyList.to_list();
      const active = this.active_services.get(userId);
      const activeRequester = active
        ? this.user_manager.get_user(active.requester_id)
        : null;

      return {
        user_id: userId,
        ...user,
        skills: [...(this.skill_graph.provider_skills.get(userId) ?? [])],
        total_hours: historyList.total_hours(),
        transaction_count: records.length,
        active_service: active
          ? {
              requester_id: active.requester_id,
              requester_name: activeRequester?.name ?? active.requester_id,
              skill: active.skill,
            }
          : null,
      };
    });

    const skills = this.skill_graph.all_skills().map((skill) => {
      const providerIds = this.skill_graph.find_providers(skill);
      const providers = providerIds.map((pid) => {
        const u = this.user_manager.get_user(pid);
        return {
          user_id: pid,
          name: u?.name ?? pid,
          rating: u?.rating ?? 0,
          rating_count: u?.rating_count ?? 0,
          credits_earned: u?.credits_earned ?? 0,
          available: u?.available ?? false,
        };
      });
      return {
        skill,
        request_count: this.skill_request_counts.get(skill) ?? 0,
        providers,
        best_match_id: this.skill_graph.best_match(skill, this.user_manager),
      };
    });

    const active_services = Array.from(this.active_services.entries()).map(
      ([providerId, svc]) => {
        const provider = this.user_manager.get_user(providerId);
        const requester = this.user_manager.get_user(svc.requester_id);
        return {
          provider_id: providerId,
          provider_name: provider?.name ?? providerId,
          requester_id: svc.requester_id,
          requester_name: requester?.name ?? svc.requester_id,
          requester_balance: requester?.balance ?? 0,
          skill: svc.skill,
        };
      },
    );

    const pending_requests = this.request_queue.list_pending().map((req) => {
      const requester = this.user_manager.get_user(req.requester_id);
      return {
        ...req,
        requester_name: requester?.name ?? req.requester_id,
      };
    });

    // Count total hours exchanged once per completed transaction via requester histories
    let total_hours_exchanged = 0;
    for (const [userId, history] of this.history_manager.histories.entries()) {
      for (const rec of history.to_list()) {
        if (rec.requester_id === userId) {
          total_hours_exchanged += rec.hours;
        }
      }
    }

    const top_skills = Array.from(this.skill_request_counts.entries())
      .sort((a, b) => (b[1] !== a[1] ? b[1] - a[1] : a[0].localeCompare(b[0])))
      .slice(0, 6)
      .map(([skill, count]) => ({ skill, count }));

    const undo_stack = this.undo_stack.list_newest_first();
    const available_users = users.filter((u) => u.available).length;
    const demo_loaded = DEMO_WORKERS.every(
      ([id]) => this.user_manager.get_user(id) !== null,
    );

    return {
      users,
      skills,
      active_services,
      pending_requests,
      undo_stack,
      can_undo: !this.undo_stack.is_empty(),
      dashboard: {
        total_hours_exchanged,
        total_users: users.length,
        available_users,
        busy_users: users.length - available_users,
        active_service_count: active_services.length,
        pending_request_count: pending_requests.length,
        urgent_request_count: pending_requests.filter((r) => r.urgent).length,
        total_skills: skills.length,
        top_skills,
      },
      demo_loaded,
    };
  }
}
