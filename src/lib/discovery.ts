import {
  emptyLedger,
  hasReceipt,
  readLedger,
  rememberReceipt,
  rollbackReceipts,
  writeLedger,
  type DiscoveryLedger,
  type DiscoveryReceipt,
  type VacancySnapshot,
} from "@/lib/discovery-ledger";

const CANONICAL_ORIGIN = "https://www.jldrecruit.co.uk";

export type DiscoveryAction = "updated" | "deleted";

export type DiscoveryRecord = {
  path: string;
  kind: "job" | "page";
  action: DiscoveryAction;
  version: string;
};

export type LiveJobCheck = {
  status: number;
  noindex: boolean;
  hasJobPosting: boolean;
};

export type DiscoveryPlan = {
  mode: "disabled";
  indexNow: { host: "www.jldrecruit.co.uk"; urlList: string[]; versions: Record<string, string> };
  indexingApi: { url: string; type: "URL_UPDATED" | "URL_DELETED"; version: string }[];
  ignored: { path: string; reason: string }[];
  sent: false;
};

function canonicalUrl(path: string) {
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("?")) {
    throw new Error("Discovery records must use a canonical site path.");
  }
  return `${CANONICAL_ORIGIN}${path}`;
}

export function dedupeDiscoveryRecords(records: DiscoveryRecord[]) {
  const seen = new Set<string>();
  return records.filter((record) => {
    const key = `${record.path}|${record.action}|${record.version}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function indexingOperation(record: DiscoveryRecord, live?: LiveJobCheck) {
  if (record.kind !== "job" || !record.path.startsWith("/jobs/")) return null;
  if (!live) return null;
  if (record.action === "updated" && live.status === 200 && live.hasJobPosting && !live.noindex) {
    return "URL_UPDATED" as const;
  }
  if (live.status === 503) return null;
  if (
    record.action === "deleted" &&
    (live.status === 404 || live.status === 410 || (live.status === 200 && live.noindex && !live.hasJobPosting))
  ) {
    return "URL_DELETED" as const;
  }
  return null;
}

export function deletionIsConfirmed(live?: LiveJobCheck) {
  if (!live || live.status === 503) return false;
  return live.status === 404 || live.status === 410 || (live.status === 200 && live.noindex && !live.hasJobPosting);
}

export function updateIsConfirmed(live?: LiveJobCheck) {
  return Boolean(live && live.status === 200 && !live.noindex);
}

function responseCanBeNotified(record: DiscoveryRecord, live?: LiveJobCheck) {
  if (record.action === "deleted") return deletionIsConfirmed(live);
  return updateIsConfirmed(live);
}

export function shouldRetryDiscoveryStatus(status: number) {
  return status === 429 || status >= 500;
}

export function retryDelayMs(attempt: number) {
  return Math.min(60_000, 1_000 * 2 ** Math.max(0, attempt));
}

export function planDiscovery(
  records: DiscoveryRecord[],
  liveJobs: Record<string, LiveJobCheck> = {}
): DiscoveryPlan {
  const ignored: DiscoveryPlan["ignored"] = [];
  const indexNowUrls: string[] = [];
  const indexNowVersions: Record<string, string> = {};
  const indexingApi: DiscoveryPlan["indexingApi"] = [];

  for (const record of dedupeDiscoveryRecords(records)) {
    const live = liveJobs[record.path];
    if (!responseCanBeNotified(record, live)) {
      ignored.push({ path: record.path, reason: "The public response was not verified." });
      continue;
    }
    const canonical = canonicalUrl(record.path);
    indexNowUrls.push(canonical);
    indexNowVersions[canonical] = record.version;
    const operation = indexingOperation(record, live);
    if (record.kind === "job" && !operation) {
      ignored.push({
        path: record.path,
        reason: "Indexing API is only used for a live eligible job or a removed job that is 404, 410 or noindex.",
      });
    }
    if (operation) {
      indexingApi.push({ url: canonicalUrl(record.path), type: operation, version: record.version });
    }
  }

  return {
    mode: "disabled",
    indexNow: { host: "www.jldrecruit.co.uk", urlList: [...new Set(indexNowUrls)], versions: indexNowVersions },
    indexingApi,
    ignored,
    sent: false,
  };
}

const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
const INDEXING_ENDPOINT = "https://indexing.googleapis.com/v3/urlNotifications:publish";

export type DiscoverySendRequest = {
  service: "indexnow" | "google-indexing";
  endpoint: typeof INDEXNOW_ENDPOINT | typeof INDEXING_ENDPOINT;
  body: Record<string, unknown>;
  version: string;
};

export type DiscoveryTransportResult = { status: number; retryAfterSeconds?: number };

export type DiscoveryTransport = (request: DiscoverySendRequest) => Promise<DiscoveryTransportResult>;

export function discoveryRecordForExpiry(
  slug: string,
  closingOn: string | undefined,
  today: string
): DiscoveryRecord | null {
  if (!closingOn || closingOn >= today) return null;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null;
  return {
    path: `/jobs/${slug}`,
    kind: "job",
    action: "deleted",
    version: `expired-${closingOn}`,
  };
}

function assertCanonicalUrl(url: string) {
  const parsed = new URL(url);
  if (parsed.origin !== CANONICAL_ORIGIN || parsed.search || parsed.hash) {
    throw new Error("Discovery can only send canonical www URLs.");
  }
}

export function indexNowBody(plan: DiscoveryPlan, key: string) {
  if (!/^[A-Za-z0-9-]{8,128}$/.test(key)) {
    throw new Error("IndexNow key format is invalid.");
  }
  for (const url of plan.indexNow.urlList) assertCanonicalUrl(url);
  return {
    host: plan.indexNow.host,
    key,
    keyLocation: `${CANONICAL_ORIGIN}/${key}.txt`,
    urlList: plan.indexNow.urlList,
  };
}

export function indexingApiBody(operation: DiscoveryPlan["indexingApi"][number]) {
  assertCanonicalUrl(operation.url);
  return { url: operation.url, type: operation.type };
}

/**
 * Sends only when the caller passes approved: true and an injected transport.
 * The website entry point never does that on this branch.
 */
export async function dispatchDiscovery(
  plan: DiscoveryPlan,
  transport: DiscoveryTransport,
  options: {
    approved: boolean;
    indexNowKey?: string;
    sleep?: (ms: number) => Promise<void>;
    maxAttempts?: number;
  }
) {
  if (!options.approved) {
    return { sent: false as const, attempted: 0, results: [] as { service: string; status: number }[] };
  }

  const requests: DiscoverySendRequest[] = [];
  if (plan.indexNow.urlList.length > 0) {
    if (!options.indexNowKey) throw new Error("IndexNow needs a verification key before it can send.");
    requests.push({
      service: "indexnow",
      endpoint: INDEXNOW_ENDPOINT,
      body: indexNowBody(plan, options.indexNowKey),
      version: plan.indexingApi.map((item) => item.version).join("|") || plan.indexNow.urlList.join("|"),
    });
  }
  for (const operation of plan.indexingApi) {
    requests.push({
      service: "google-indexing",
      endpoint: INDEXING_ENDPOINT,
      body: indexingApiBody(operation),
      version: operation.version,
    });
  }

  const sleep = options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  const maxAttempts = options.maxAttempts ?? 3;
  const results: { service: string; status: number }[] = [];
  let attempted = 0;

  for (const request of requests) {
    const version = request.version;
    const url = typeof request.body.url === "string"
      ? request.body.url
      : Array.isArray(request.body.urlList)
        ? request.body.urlList.join(",")
        : "";
    const type = typeof request.body.type === "string" ? request.body.type : request.service;
    const key = `${request.service}|${url}|${type}|${version}`;
    if (completedDiscoveryKeys.has(key)) continue;
    let status = 0;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      attempted += 1;
      let retryAfterSeconds: number | undefined;
      try {
        const response = await transport(request);
        status = response.status;
        retryAfterSeconds = response.retryAfterSeconds;
      } catch {
        status = 599;
      }
      if (!shouldRetryDiscoveryStatus(status) || attempt === maxAttempts - 1) break;
      const retryAfterMs = retryAfterSeconds ? Math.min(60_000, Math.max(0, retryAfterSeconds) * 1000) : retryDelayMs(attempt);
      await sleep(retryAfterMs);
    }
    results.push({ service: request.service, status });
    if (status >= 200 && status < 300) completedDiscoveryKeys.add(key);
  }

  return { sent: results.length > 0 && results.every((result) => result.status >= 200 && result.status < 300), attempted, results };
}

const completedDiscoveryKeys = new Set<string>();

export function clearDiscoveryMemory() {
  completedDiscoveryKeys.clear();
}

function hostedDeployment() {
  return process.env.VERCEL_ENV === "production" || process.env.VERCEL_ENV === "preview";
}

/**
 * Runs the full notification path only when a caller supplies a transport.
 * A Vercel deployment never uses that transport, and this function does not call fetch.
 */
export async function deliverDiscovery(
  plan?: DiscoveryPlan,
  options?: {
    transport?: DiscoveryTransport;
    approved?: boolean;
    indexNowKey?: string;
    sleep?: (ms: number) => Promise<void>;
    maxAttempts?: number;
  }
) {
  if (!plan || !options?.transport || hostedDeployment()) {
    return { sent: false as const, attempted: 0, blocked: true as const };
  }

  const result = await dispatchDiscovery(plan, options.transport, {
    approved: options.approved === true,
    indexNowKey: options.indexNowKey,
    sleep: options.sleep,
    maxAttempts: options.maxAttempts,
  });
  return { ...result, blocked: false as const };
}

export type DiscoveryVacancy = {
  slug: string;
  status: string;
  publishedOn?: string;
  closingOn?: string;
  title: string;
  location: string;
  salary?: string;
  summary: string;
};

export function vacancyDiscoveryVersion(vacancy: DiscoveryVacancy) {
  return [
    vacancy.status,
    vacancy.publishedOn ?? "",
    vacancy.closingOn ?? "",
    vacancy.title,
    vacancy.location,
    vacancy.salary ?? "",
    vacancy.summary,
  ].join("|");
}

export function recordsFromVacancies(
  current: DiscoveryVacancy[],
  previous: VacancySnapshot[],
  today: string
) {
  const records: DiscoveryRecord[] = [];
  const next: VacancySnapshot[] = [];

  for (const vacancy of current) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(vacancy.slug)) continue;
    const version = vacancyDiscoveryVersion(vacancy);
    const path = `/jobs/${vacancy.slug}`;
    const open = vacancy.status === "open" && (!vacancy.closingOn || vacancy.closingOn >= today);
    const earlier = previous.find((item) => item.slug === vacancy.slug);
    const state = open ? "open" : "closed";
    next.push({ slug: vacancy.slug, path, version, state });

    if (!earlier) continue;
    if (!open && earlier.state === "open") {
      records.push({ path, kind: "job", action: "deleted", version: `closed-${version}` });
    } else if (open && earlier.state === "closed") {
      records.push({ path, kind: "job", action: "updated", version: `reopened-${version}` });
    } else if (open && earlier.version !== version) {
      records.push({ path, kind: "job", action: "updated", version: `updated-${version}` });
    }
  }

  return { records, next };
}

export function parseLiveDocument(status: number, body: string): LiveJobCheck {
  const noindex = /name="robots"[^>]*content="[^"]*noindex/i.test(body) || /content="[^"]*noindex[^"]*"[^>]*name="robots"/i.test(body);
  return {
    status,
    noindex,
    hasJobPosting: /"@type"\s*:\s*"JobPosting"/.test(body),
  };
}

export function indexNowEnabled() {
  return process.env.DISCOVERY_INDEXNOW === "on";
}

export function googleIndexingEnabled() {
  return process.env.DISCOVERY_GOOGLE === "on";
}

function retryAfterSeconds(header: string | null) {
  if (!header) return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return seconds;
  const date = Date.parse(header);
  if (Number.isNaN(date)) return undefined;
  return Math.max(0, Math.ceil((date - Date.now()) / 1000));
}

export function createIndexNowTransport(fetchImpl: typeof fetch = fetch): DiscoveryTransport {
  return async (request) => {
    const response = await fetchImpl(request.endpoint, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify(request.body),
      signal: AbortSignal.timeout(8000),
    });
    return { status: response.status, retryAfterSeconds: retryAfterSeconds(response.headers.get("retry-after")) };
  };
}

export function createGoogleIndexingTransport(
  accessToken: string,
  fetchImpl: typeof fetch = fetch
): DiscoveryTransport {
  return async (request) => {
    const response = await fetchImpl(request.endpoint, {
      method: "POST",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json; charset=utf-8",
      },
      body: JSON.stringify(request.body),
      signal: AbortSignal.timeout(8000),
    });
    return { status: response.status, retryAfterSeconds: retryAfterSeconds(response.headers.get("retry-after")) };
  };
}

export async function fetchCanonicalLive(path: string, fetchImpl: typeof fetch = fetch): Promise<LiveJobCheck> {
  const response = await fetchImpl(canonicalUrl(path), {
    method: "GET",
    redirect: "manual",
    headers: { accept: "text/html" },
    signal: AbortSignal.timeout(8000),
  });
  const body = response.status === 200 ? await response.text() : "";
  return parseLiveDocument(response.status, body);
}

async function sendWithRetry(
  request: DiscoverySendRequest,
  transport: DiscoveryTransport,
  sleep: (ms: number) => Promise<void>,
  maxAttempts: number
) {
  let status = 0;
  let attempts = 0;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    attempts += 1;
    let retryAfterSeconds: number | undefined;
    try {
      const response = await transport(request);
      status = response.status;
      retryAfterSeconds = response.retryAfterSeconds;
    } catch {
      status = 599;
    }
    if (!shouldRetryDiscoveryStatus(status) || attempt === maxAttempts - 1) break;
    const delay = retryAfterSeconds ? Math.min(60_000, Math.max(0, retryAfterSeconds) * 1000) : retryDelayMs(attempt);
    await sleep(delay);
  }
  return { status, attempts };
}

export async function runDiscoveryCycle(options: {
  vacancies: DiscoveryVacancy[];
  today: string;
  ledger?: DiscoveryLedger;
  ledgerPath?: string;
  allowSend?: boolean;
  live?: Record<string, LiveJobCheck>;
  fetchLive?: (path: string) => Promise<LiveJobCheck>;
  indexNow?: DiscoveryTransport;
  google?: DiscoveryTransport;
  indexNowKey?: string;
  sleep?: (ms: number) => Promise<void>;
  maxAttempts?: number;
  now?: string;
}) {
  const started = options.ledger ?? (options.ledgerPath ? await readLedger(options.ledgerPath) : emptyLedger());
  const plannedRecords = recordsFromVacancies(options.vacancies, started.vacancies, options.today);
  const pending = started.baselined ? plannedRecords.records : [];
  const live: Record<string, LiveJobCheck> = { ...(options.live ?? {}) };

  if (options.fetchLive) {
    for (const record of pending) {
      if (!live[record.path]) live[record.path] = await options.fetchLive(record.path);
    }
  }

  const plan = planDiscovery(pending, live);
  const sleep = options.sleep ?? (async () => {});
  const maxAttempts = options.maxAttempts ?? 3;
  const receivedAt = options.now ?? "1970-01-01T00:00:00.000Z";
  let ledger = started.baselined ? started : { ...started, baselined: true, vacancies: plannedRecords.next };
  const results: { provider: string; url: string; status: number }[] = [];
  let attempted = 0;

  const canSend = options.allowSend === true && Boolean(options.ledgerPath) && started.baselined;

  if (canSend && indexNowEnabled() && options.indexNow && options.indexNowKey) {
    const pendingUrls = plan.indexNow.urlList.filter((url) => {
      const version = plan.indexNow.versions[url];
      return version && !hasReceipt(ledger, { provider: "indexnow", url, type: "indexnow", version });
    });
    if (pendingUrls.length > 0) {
      const request: DiscoverySendRequest = {
        service: "indexnow",
        endpoint: INDEXNOW_ENDPOINT,
        body: indexNowBody({ ...plan, indexNow: { ...plan.indexNow, urlList: pendingUrls } }, options.indexNowKey),
        version: pendingUrls.map((url) => plan.indexNow.versions[url]).join("|"),
      };
      const sent = await sendWithRetry(request, options.indexNow, sleep, maxAttempts);
      attempted += sent.attempts;
      for (const url of pendingUrls) {
        results.push({ provider: "indexnow", url, status: sent.status });
        if (sent.status >= 200 && sent.status < 300) {
          ledger = rememberReceipt(ledger, {
            provider: "indexnow",
            url,
            type: "indexnow",
            version: plan.indexNow.versions[url],
            status: sent.status,
            receivedAt,
          });
        }
      }
    }
  }

  if (canSend && googleIndexingEnabled() && options.google) {
    for (const operation of plan.indexingApi) {
      if (hasReceipt(ledger, { provider: "google-indexing", url: operation.url, type: operation.type, version: operation.version })) {
        continue;
      }
      const request: DiscoverySendRequest = {
        service: "google-indexing",
        endpoint: INDEXING_ENDPOINT,
        body: indexingApiBody(operation),
        version: operation.version,
      };
      const sent = await sendWithRetry(request, options.google, sleep, maxAttempts);
      attempted += sent.attempts;
      results.push({ provider: "google-indexing", url: operation.url, status: sent.status });
      if (sent.status >= 200 && sent.status < 300) {
        ledger = rememberReceipt(ledger, {
          provider: "google-indexing",
          url: operation.url,
          type: operation.type,
          version: operation.version,
          status: sent.status,
          receivedAt,
        });
      }
    }
  }

  ledger = {
    ...ledger,
    baselined: true,
    vacancies: plannedRecords.next.map((snapshot) => {
      const record = pending.find((item) => item.path === snapshot.path);
      if (!record) return snapshot;
      if (ledger.receipts.some((receipt) => receipt.version === record.version)) return snapshot;
      return started.vacancies.find((item) => item.slug === snapshot.slug) ?? snapshot;
    }),
  };

  if (options.ledgerPath && (canSend || !started.baselined)) {
    await writeLedger(options.ledgerPath, ledger);
  }

  return {
    plan,
    ledger,
    attempted,
    results,
    sent: results.length > 0 && results.every((result) => result.status >= 200 && result.status < 300),
    baselined: ledger.baselined,
  };
}

export async function loadLedger(filePath: string) {
  return readLedger(filePath);
}

export function reconcileReceipts(ledger: DiscoveryLedger, live: Record<string, LiveJobCheck>) {
  const stale = ledger.receipts.filter((receipt) => {
    if (receipt.type !== "URL_DELETED") return false;
    const path = receipt.url.replace(CANONICAL_ORIGIN, "");
    const check = live[path];
    return Boolean(check && check.status === 200 && check.hasJobPosting && !check.noindex);
  });
  return { stale };
}

export { rollbackReceipts };
export type { DiscoveryLedger, DiscoveryReceipt };
