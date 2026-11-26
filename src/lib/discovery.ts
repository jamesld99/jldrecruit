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
  indexNow: { host: "www.jldrecruit.co.uk"; urlList: string[] };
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

function responseCanBeNotified(live?: LiveJobCheck) {
  if (!live || live.status === 503) return false;
  return live.status === 200 || live.status === 404 || live.status === 410;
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
  const indexingApi: DiscoveryPlan["indexingApi"] = [];

  for (const record of dedupeDiscoveryRecords(records)) {
    const live = liveJobs[record.path];
    if (!responseCanBeNotified(live)) {
      ignored.push({ path: record.path, reason: "The public response was not verified." });
      continue;
    }
    indexNowUrls.push(canonicalUrl(record.path));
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
    indexNow: { host: "www.jldrecruit.co.uk", urlList: [...new Set(indexNowUrls)] },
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

export type DiscoveryTransport = (request: DiscoverySendRequest) => Promise<{ status: number }>;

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
      try {
        status = (await transport(request)).status;
      } catch {
        status = 599;
      }
      if (!shouldRetryDiscoveryStatus(status) || attempt === maxAttempts - 1) break;
      await sleep(retryDelayMs(attempt));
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
