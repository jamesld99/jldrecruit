export type ReviewQuotaState = {
  day: string;
  dayCount: number;
  period: string;
  periodCount: number;
};

export type ReviewQuotaStore = {
  read: () => Promise<{ sha: string; state: ReviewQuotaState } | null>;
  write: (expectedSha: string, state: ReviewQuotaState) => Promise<{ ok: boolean }>;
};

/**
 * Place Details Enterprise + Atmosphere includes 1,000 free events a month,
 * then USD 25 per 1,000. Google's published way to stay inside that cap is a
 * hard daily quota of 32, because 32 times 31 is 992. The website does not
 * keep this counter: the Cloud quota is the shared limit. The £5 billing
 * alert is not this limit.
 */
export const reviewRequestLimits = { daily: 32, period: 992 };

export function emptyReviewQuota(): ReviewQuotaState {
  return { day: "", dayCount: 0, period: "", periodCount: 0 };
}

function calendarDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function reviewQuotaIsUsable(state: ReviewQuotaState, now: Date) {
  if (!state || typeof state !== "object" || Array.isArray(state) || Number.isNaN(now.getTime())) return false;
  const keys = Object.keys(state);
  if (keys.length !== 4 || keys.some((key) => key !== "day" && key !== "dayCount" && key !== "period" && key !== "periodCount")) return false;
  if (typeof state.day !== "string" || typeof state.period !== "string") return false;
  if (typeof state.dayCount !== "number" || typeof state.periodCount !== "number") return false;
  if (!Number.isInteger(state.dayCount) || state.dayCount < 0 || !Number.isInteger(state.periodCount) || state.periodCount < 0) return false;
  const dayEmpty = state.day === "";
  const periodEmpty = state.period === "";
  if (dayEmpty !== periodEmpty) return false;
  if (dayEmpty) return state.dayCount === 0 && state.periodCount === 0;
  if (!calendarDay(state.day) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(state.period)) return false;
  if (state.period !== state.day.slice(0, 7) || state.dayCount > state.periodCount) return false;
  const today = now.toISOString().slice(0, 10);
  return state.day <= today && state.period <= today.slice(0, 7);
}

export function reviewQuotaDecision(
  state: ReviewQuotaState,
  now: Date,
  limits: { daily: number; period: number }
) {
  if (!reviewQuotaIsUsable(state, now)) return { allowed: false as const, reason: "invalid" as const };
  const day = now.toISOString().slice(0, 10);
  const period = day.slice(0, 7);
  const dayCount = state.day === day ? state.dayCount : 0;
  const periodCount = state.period === period ? state.periodCount : 0;
  if (!Number.isInteger(limits.daily) || limits.daily < 1 || dayCount >= limits.daily) {
    return { allowed: false as const, reason: "daily" as const };
  }
  if (!Number.isInteger(limits.period) || limits.period < 1 || periodCount >= limits.period) {
    return { allowed: false as const, reason: "period" as const };
  }
  return { allowed: true as const, reason: "ok" as const };
}

export function recordReviewQuota(state: ReviewQuotaState, now: Date): ReviewQuotaState {
  const day = now.toISOString().slice(0, 10);
  const period = day.slice(0, 7);
  return {
    day,
    dayCount: (state.day === day ? state.dayCount : 0) + 1,
    period,
    periodCount: (state.period === period ? state.periodCount : 0) + 1,
  };
}

/** A failed or contested write does not allow the request. */
export async function reserveReviewSlot(
  store: ReviewQuotaStore,
  now: Date,
  limits: { daily: number; period: number }
) {
  try {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const current = await store.read();
      if (!current) return { allowed: false as const, reason: "missing" as const };
      if (!reviewQuotaIsUsable(current.state, now)) return { allowed: false as const, reason: "invalid" as const };
      const decision = reviewQuotaDecision(current.state, now, limits);
      if (!decision.allowed) return decision;
      const next = recordReviewQuota(current.state, now);
      if (!reviewQuotaIsUsable(next, now)) return { allowed: false as const, reason: "invalid" as const };
      const saved = await store.write(current.sha, next);
      if (saved.ok) return { allowed: true as const, reason: "reserved" as const };
    }
    return { allowed: false as const, reason: "contended" as const };
  } catch {
    return { allowed: false as const, reason: "unavailable" as const };
  }
}

export function memoryReviewQuotaStore(
  initial: ReviewQuotaState = emptyReviewQuota(),
  now: Date = new Date()
): ReviewQuotaStore & { snapshot: () => ReviewQuotaState } {
  let sha = "0";
  let state = initial;
  return {
    snapshot: () => state,
    async read() {
      return { sha, state };
    },
    async write(expectedSha, next) {
      await Promise.resolve();
      if (expectedSha !== sha || !reviewQuotaIsUsable(next, now)) return { ok: false };
      sha = String(Number(sha) + 1);
      state = next;
      return { ok: true };
    },
  };
}

export function quotaFromUnknown(value: unknown, now: Date): ReviewQuotaState | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (Object.keys(record).length !== 4) return null;
  const state = {
    day: record.day,
    dayCount: record.dayCount,
    period: record.period,
    periodCount: record.periodCount,
  } as ReviewQuotaState;
  return reviewQuotaIsUsable(state, now) ? state : null;
}
