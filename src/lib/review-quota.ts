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
 * then USD 25 per 1,000. Eight a day and 200 a UTC month stay inside that
 * free cap when this is the only use. The £5 billing alert is not this limit.
 */
export const reviewRequestLimits = { daily: 8, period: 200 };

export function emptyReviewQuota(): ReviewQuotaState {
  return { day: "", dayCount: 0, period: "", periodCount: 0 };
}

function calendarDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function reviewQuotaIsUsable(state: ReviewQuotaState) {
  if (!state || typeof state !== "object") return false;
  const keys = Object.keys(state);
  if (keys.some((key) => key !== "day" && key !== "dayCount" && key !== "period" && key !== "periodCount")) return false;
  const dayOk = state.day === "" || calendarDay(state.day);
  const periodOk = state.period === "" || /^\d{4}-(0[1-9]|1[0-2])$/.test(state.period);
  return dayOk && periodOk && Number.isInteger(state.dayCount) && state.dayCount >= 0 && Number.isInteger(state.periodCount) && state.periodCount >= 0;
}

export function reviewQuotaDecision(
  state: ReviewQuotaState,
  now: Date,
  limits: { daily: number; period: number }
) {
  if (!reviewQuotaIsUsable(state)) return { allowed: false as const, reason: "invalid" as const };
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

/** One shared slot is written before a provider request. A failed write does not allow the request. */
export async function reserveReviewSlot(
  store: ReviewQuotaStore,
  now: Date,
  limits: { daily: number; period: number }
) {
  try {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const current = await store.read();
      if (!current) return { allowed: false as const, reason: "missing" as const };
      if (!reviewQuotaIsUsable(current.state)) return { allowed: false as const, reason: "invalid" as const };
      const decision = reviewQuotaDecision(current.state, now, limits);
      if (!decision.allowed) return decision;
      const saved = await store.write(current.sha, recordReviewQuota(current.state, now));
      if (saved.ok) return { allowed: true as const, reason: "reserved" as const };
    }
    return { allowed: false as const, reason: "contended" as const };
  } catch {
    return { allowed: false as const, reason: "unavailable" as const };
  }
}

export function memoryReviewQuotaStore(initial: ReviewQuotaState = emptyReviewQuota()): ReviewQuotaStore & { snapshot: () => ReviewQuotaState } {
  let sha = "0";
  let state = initial;
  return {
    snapshot: () => state,
    async read() {
      return { sha, state };
    },
    async write(expectedSha, next) {
      await Promise.resolve();
      if (expectedSha !== sha || !reviewQuotaIsUsable(next)) return { ok: false };
      sha = String(Number(sha) + 1);
      state = next;
      return { ok: true };
    },
  };
}

function quotaFromUnknown(value: unknown): ReviewQuotaState | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some((key) => key !== "day" && key !== "dayCount" && key !== "period" && key !== "periodCount")) return null;
  const state = {
    day: record.day,
    dayCount: record.dayCount,
    period: record.period,
    periodCount: record.periodCount,
  } as ReviewQuotaState;
  return reviewQuotaIsUsable(state) ? state : null;
}

/** Counts only. The GitHub file must not contain review text, and a lost compare-and-swap does not grant a request. */
export function githubReviewQuotaStore(options: {
  repo: string;
  ref: string;
  token: string;
  fetchImpl?: typeof fetch;
}): ReviewQuotaStore {
  const fetchImpl = options.fetchImpl ?? fetch;
  const endpoint = `https://api.github.com/repos/${options.repo}/contents/quota.json`;
  const headers = {
    accept: "application/vnd.github+json",
    authorization: `Bearer ${options.token}`,
    "content-type": "application/json",
    "user-agent": "jld-review-quota",
  };
  return {
    async read() {
      const response = await fetchImpl(`${endpoint}?ref=${encodeURIComponent(options.ref)}`, {
        headers,
        signal: AbortSignal.timeout(4000),
        cache: "no-store",
      });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error("The review quota could not be read.");
      const body = await response.json() as { sha?: unknown; content?: unknown; encoding?: unknown };
      if (typeof body.sha !== "string" || body.encoding !== "base64" || typeof body.content !== "string") return null;
      const parsed = JSON.parse(Buffer.from(body.content.replace(/\s/g, ""), "base64").toString("utf8")) as unknown;
      const state = quotaFromUnknown(parsed);
      if (!state) return null;
      return { sha: body.sha, state };
    },
    async write(expectedSha, state) {
      if (!reviewQuotaIsUsable(state)) return { ok: false };
      const response = await fetchImpl(endpoint, {
        method: "PUT",
        headers,
        body: JSON.stringify({
          message: "Reserve one Google reviews request",
          content: Buffer.from(JSON.stringify(state)).toString("base64"),
          sha: expectedSha,
          branch: options.ref,
        }),
        signal: AbortSignal.timeout(4000),
        cache: "no-store",
      });
      if (response.status === 409 || response.status === 422) return { ok: false };
      if (!response.ok) throw new Error("The review quota could not be reserved.");
      return { ok: true };
    },
  };
}

export function productionReviewQuotaStore(env: NodeJS.ProcessEnv = process.env): ReviewQuotaStore | null {
  if (env.VERCEL_ENV !== "production") return null;
  const token = env.REVIEW_QUOTA_TOKEN?.trim();
  const repo = env.REVIEW_QUOTA_REPO?.trim();
  const ref = env.REVIEW_QUOTA_REF?.trim() || "review-quota";
  if (!token || !repo || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) return null;
  if (!/^[A-Za-z0-9._-]+$/.test(ref)) return null;
  return githubReviewQuotaStore({ repo, ref, token });
}
