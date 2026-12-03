import { createSign } from "node:crypto";
import { localQaAuthorised } from "@/lib/enquiry";
import {
  emptyLedger,
  readLedger,
  receiptKey,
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
  canonicalOk: boolean;
  robotsBlocked: boolean;
  releaseOk?: boolean;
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
  // The homepage canonical is the origin. Other paths keep their slash.
  if (path === "/") return CANONICAL_ORIGIN;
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
  if (!live || live.status === 503 || live.releaseOk === false) return null;
  if (record.action === "deleted" && (live.status === 404 || live.status === 410)) {
    return live.releaseOk === true ? "URL_DELETED" as const : null;
  }
  if (record.action === "updated" && live.status === 200 && live.hasJobPosting && !live.noindex && live.canonicalOk && !live.robotsBlocked) {
    return "URL_UPDATED" as const;
  }
  if (record.action === "deleted" && live.status === 200 && live.noindex && !live.hasJobPosting && live.canonicalOk) {
    return "URL_DELETED" as const;
  }
  return null;
}

export function deletionIsConfirmed(live?: LiveJobCheck) {
  if (!live || live.status === 503 || live.releaseOk === false) return false;
  if (live.status === 404 || live.status === 410) return live.releaseOk === true;
  return live.status === 200 && live.noindex && !live.hasJobPosting && live.canonicalOk;
}

export function updateIsConfirmed(live?: LiveJobCheck) {
  return Boolean(live && live.status === 200 && !live.noindex && !live.robotsBlocked && live.hasJobPosting && live.canonicalOk);
}

function responseCanBeNotified(record: DiscoveryRecord, live?: LiveJobCheck) {
  if (!live || live.status === 503 || live.releaseOk === false) return false;
  if (record.action === "deleted" && (live.status === 404 || live.status === 410)) return live.releaseOk === true;
  if (!live.canonicalOk || live.robotsBlocked) return false;
  if (record.kind === "page") {
    return record.action === "deleted" ? deletionIsConfirmed(live) : live.status === 200 && !live.noindex;
  }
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

export type DiscoveryTransportResult = { status: number; retryAfterSeconds?: number; retryAt?: string };

/** A numeric delay is counted from the response. An HTTP-date stays that absolute instant. */
export function discoveryRetryAt(header: string | null, receivedAtMs: number) {
  if (!header) return undefined;
  const trimmed = header.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) return new Date(receivedAtMs + Number(trimmed) * 1000).toISOString();
  const date = Date.parse(trimmed);
  if (Number.isNaN(date)) return undefined;
  return new Date(date).toISOString();
}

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
      version: plan.indexNow.urlList.map((url) => plan.indexNow.versions[url] ?? url).join("\n"),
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
    const key = JSON.stringify([request.service, url, type, version]);
    if (completedDiscoveryKeys.has(key)) continue;
    const maxAttempts = options.maxAttempts ?? 1;
    let status = 0;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      attempted += 1;
      try {
        const response = await transport(request);
        status = response.status;
      } catch {
        status = 0;
      }
      if (!shouldRetryDiscoveryStatus(status) && status !== 0) break;
      if (attempt + 1 < maxAttempts && options.sleep) await options.sleep(retryDelayMs(attempt));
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
  return !localQaAuthorised();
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
  region?: string;
  salary?: string;
  workingHours?: string;
  summary: string;
  overview?: string[];
  responsibilities?: string[];
  requirements?: string[];
  benefits?: string[];
};

/** One provider publish per URL, per run. Google's default daily quota stays well above four runs at this cap. */
export const DISCOVERY_SEND_CAP = 20;
/** Live checks allowed while preparing one initial submission. */
export const INITIAL_SUBMISSION_CHECK_CAP = 40;

export type InitialCandidate = {
  path: string;
  url: string;
  version: string;
  eligible: boolean;
  reason: string;
};

export function initialSubmissionVersion(vacancy: DiscoveryVacancy) {
  return `initial-${vacancyDiscoveryVersion(vacancy)}`;
}

export function assessInitialCandidate(
  vacancy: DiscoveryVacancy,
  today: string,
  live?: LiveJobCheck
): InitialCandidate {
  const path = `/jobs/${vacancy.slug}`;
  let url = path;
  try {
    url = canonicalUrl(path);
  } catch {
    url = path;
  }
  const version = initialSubmissionVersion(vacancy);
  const rejected = (reason: string): InitialCandidate => ({ path, url, version, eligible: false, reason });
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(vacancy.slug) || vacancy.slug.startsWith("synthetic-")) {
    return rejected("The URL is a fixture, a preview or not a public vacancy.");
  }
  if (vacancy.status !== "open") return rejected("The vacancy is not open.");
  if (vacancy.closingOn && vacancy.closingOn < today) return rejected("The vacancy closing day has passed.");
  if (!vacancy.overview?.length || !vacancy.responsibilities?.length || !vacancy.requirements?.length) {
    return rejected("The vacancy is not a complete public advert.");
  }
  if (!live) return rejected("The live page was not checked.");
  if (live.releaseOk !== true) return rejected("The live page is not the deployed release.");
  if (!updateIsConfirmed(live)) return rejected("The live page is not an indexable JobPosting with a canonical URL.");
  return { path, url, version, eligible: true, reason: "Eligible for a separately authorised initial submission." };
}

export function initialSubmissionCandidates(
  vacancies: DiscoveryVacancy[],
  today: string,
  live: Record<string, LiveJobCheck> = {}
) {
  const seen = new Set<string>();
  const candidates: InitialCandidate[] = [];
  for (const vacancy of vacancies) {
    const candidate = assessInitialCandidate(vacancy, today, live[ `/jobs/${vacancy.slug}` ]);
    if (seen.has(candidate.url)) {
      candidates.push({ ...candidate, eligible: false, reason: "The canonical URL is already in this submission." });
      continue;
    }
    seen.add(candidate.url);
    candidates.push(candidate);
  }
  return candidates;
}

export function vacancyDiscoveryVersion(vacancy: DiscoveryVacancy) {
  return [
    vacancy.status,
    vacancy.publishedOn ?? "",
    vacancy.closingOn ?? "",
    vacancy.title,
    vacancy.location,
    vacancy.region ?? "",
    vacancy.salary ?? "",
    vacancy.workingHours ?? "",
    vacancy.summary,
    ...(vacancy.overview ?? []),
    ...(vacancy.responsibilities ?? []),
    ...(vacancy.requirements ?? []),
    ...(vacancy.benefits ?? []),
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
    let generation = earlier?.generation ?? 0;
    let event: DiscoveryRecord | null = null;

    if (!earlier && open) {
      generation = 1;
      event = { path, kind: "job", action: "updated", version: `published-${generation}-${version}` };
    } else if (earlier && !open && earlier.state === "open") {
      generation += 1;
      event = { path, kind: "job", action: "deleted", version: `closed-${generation}-${version}` };
    } else if (earlier && open && earlier.state === "closed") {
      generation += 1;
      event = { path, kind: "job", action: "updated", version: `reopened-${generation}-${version}` };
    } else if (earlier && open && earlier.version !== version) {
      generation += 1;
      event = { path, kind: "job", action: "updated", version: `updated-${generation}-${version}` };
    }

    next.push({ slug: vacancy.slug, path, version, state, generation });
    if (event) records.push(event);
  }

  for (const earlier of previous) {
    if (current.some((vacancy) => vacancy.slug === earlier.slug)) continue;
    if (earlier.state !== "open") {
      next.push(earlier);
      continue;
    }
    const generation = earlier.generation + 1;
    records.push({
      path: earlier.path,
      kind: "job",
      action: "deleted",
      version: `removed-${generation}-${earlier.version}`,
    });
    next.push({ ...earlier, state: "closed", generation });
  }

  return { records, next };
}

export function recordsFromPages(
  current: { path: string; hash: string }[],
  previous: { path: string; hash: string; generation?: number; pendingRemoval?: boolean }[]
) {
  const records: DiscoveryRecord[] = [];
  const next: { path: string; hash: string; generation: number; pendingRemoval?: boolean }[] = [];
  for (const page of current) {
    if (!page.path.startsWith("/") || page.path.startsWith("//") || page.path.includes("?")) continue;
    const earlier = previous.find((item) => item.path === page.path);
    const generation = !earlier ? 1 : earlier.hash === page.hash ? earlier.generation ?? 1 : (earlier.generation ?? 1) + 1;
    next.push({ path: page.path, hash: page.hash, generation });
    if (!earlier) records.push({ path: page.path, kind: "page", action: "updated", version: `published-${generation}-${page.hash}` });
    else if (earlier.hash !== page.hash) records.push({ path: page.path, kind: "page", action: "updated", version: `updated-${generation}-${page.hash}` });
  }
  for (const earlier of previous) {
    if (current.some((page) => page.path === earlier.path)) continue;
    const generation = earlier.pendingRemoval ? earlier.generation ?? 1 : (earlier.generation ?? 1) + 1;
    records.push({ path: earlier.path, kind: "page", action: "deleted", version: `removed-${generation}-${earlier.hash}` });
    next.push({ path: earlier.path, hash: earlier.hash, generation, pendingRemoval: true });
  }
  return { records, next };
}

export function acknowledgeDiscoveryOwnership(
  ledger: DiscoveryLedger,
  target: { provider: DiscoveryReceipt["provider"]; url: string; version: string }
) {
  const receipt = ledger.receipts.find((item) => (
    item.provider === target.provider && item.url === target.url && item.version === target.version && item.outcome === "ownership-pending"
  ));
  if (!receipt) return ledger;
  return rememberReceipt(ledger, { ...receipt, outcome: "accepted" });
}

export type ReceiptRecovery = {
  provider: DiscoveryReceipt["provider"];
  url: string;
  version: string;
  action: "accept" | "retry";
};

/** Changes one receipt. Accept records it without sending. Retry removes only that receipt. */
export function recoverDiscoveryReceipt(ledger: DiscoveryLedger, target: ReceiptRecovery): DiscoveryLedger {
  const receipt = ledger.receipts.find((item) => (
    item.provider === target.provider && item.url === target.url && item.version === target.version
  ));
  if (!receipt) throw new Error("That provider, URL and version are not in the ledger.");
  if (target.action === "accept") {
    if (receipt.outcome !== "ownership-pending" && receipt.outcome !== "ambiguous") {
      throw new Error("Only an ownership check or an investigated ambiguous receipt can be recorded as accepted.");
    }
    const { nextAttemptAt: _removed, ...kept } = receipt;
    void _removed;
    return rememberReceipt(ledger, { ...kept, outcome: "accepted" });
  }
  if (target.action === "retry") {
    if (receipt.outcome !== "rejected" && receipt.outcome !== "ambiguous") {
      throw new Error("Only a rejected or ambiguous receipt can be authorised for one later retry.");
    }
    return {
      ...ledger,
      receipts: ledger.receipts.filter((item) => receiptKey(item) !== receiptKey(receipt)),
    };
  }
  throw new Error("Recovery must accept or retry one receipt.");
}

/** Job versions contain "|" so an acknowledgement is JSON, not a split string. */
export function acknowledgementFromJson(ledger: DiscoveryLedger, raw: string) {
  const parsed = JSON.parse(raw) as { provider?: string; url?: string; version?: string; action?: string };
  if ((parsed.provider !== "indexnow" && parsed.provider !== "google-indexing") || !parsed.url || !parsed.version) {
    throw new Error("A discovery acknowledgement must name the provider, URL and version.");
  }
  if (!parsed.action) {
    return acknowledgeDiscoveryOwnership(ledger, {
      provider: parsed.provider,
      url: parsed.url,
      version: parsed.version,
    });
  }
  if (parsed.action !== "accept" && parsed.action !== "retry") {
    throw new Error("Recovery must accept or retry one receipt.");
  }
  return recoverDiscoveryReceipt(ledger, {
    provider: parsed.provider,
    url: parsed.url,
    version: parsed.version,
    action: parsed.action,
  });
}

export function parseLiveDocument(status: number, body: string, robotsHeader = ""): LiveJobCheck {
  const htmlNoindex = /name="robots"[^>]*content="[^"]*noindex/i.test(body) || /content="[^"]*noindex[^"]*"[^>]*name="robots"/i.test(body);
  const noindex = htmlNoindex || /noindex/i.test(robotsHeader);
  const canonical = body.match(/rel="canonical" href="(https:\/\/www\.jldrecruit\.co\.uk[^"]*)"/);
  return {
    status,
    noindex,
    hasJobPosting: /"@type"\s*:\s*"JobPosting"/.test(body),
    canonicalOk: Boolean(canonical),
    robotsBlocked: /noindex/i.test(robotsHeader),
  };
}

export function indexNowEnabled() {
  return process.env.DISCOVERY_INDEXNOW === "on";
}

export function googleIndexingEnabled() {
  return process.env.DISCOVERY_GOOGLE === "on";
}

function loopbackOverride(value: string | undefined) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost" && url.hostname !== "::1") return undefined;
    return url.origin;
  } catch {
    return undefined;
  }
}

export function createIndexNowTransport(fetchImpl: typeof fetch = fetch): DiscoveryTransport {
  return async (request) => {
    const override = loopbackOverride(process.env.DISCOVERY_INDEXNOW_ORIGIN);
    const endpoint = override ? `${override}/indexnow` : request.endpoint;
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify(request.body),
      signal: AbortSignal.timeout(8000),
    });
    const receivedAtMs = Date.now();
    return { status: response.status, retryAt: discoveryRetryAt(response.headers.get("retry-after"), receivedAtMs) };
  };
}

export async function googleAccessTokenFromServiceAccount(serviceAccountJson: string, fetchImpl: typeof fetch = fetch) {
  const account = JSON.parse(serviceAccountJson) as { client_email?: string; private_key?: string };
  if (!account.client_email || !account.private_key) throw new Error("Google service account is incomplete.");
  const issuedAt = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const claim = Buffer.from(JSON.stringify({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/indexing",
    aud: "https://oauth2.googleapis.com/token",
    iat: issuedAt,
    exp: issuedAt + 3600,
  })).toString("base64url");
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claim}`);
  const assertion = `${header}.${claim}.${signer.sign(account.private_key).toString("base64url")}`;
  const response = await fetchImpl("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("Google did not issue an access token.");
  const payload = (await response.json()) as { access_token?: string };
  if (!payload.access_token) throw new Error("Google did not issue an access token.");
  return payload.access_token;
}

export function createGoogleIndexingTransport(
  accessToken: string,
  fetchImpl: typeof fetch = fetch
): DiscoveryTransport {
  return async (request) => {
    const override = loopbackOverride(process.env.DISCOVERY_GOOGLE_ORIGIN);
    const endpoint = override ? `${override}/google-indexing` : request.endpoint;
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json; charset=utf-8",
      },
      body: JSON.stringify(request.body),
      signal: AbortSignal.timeout(8000),
    });
    const receivedAtMs = Date.now();
    return { status: response.status, retryAt: discoveryRetryAt(response.headers.get("retry-after"), receivedAtMs) };
  };
}

export async function fetchCanonicalLive(path: string, fetchImpl: typeof fetch = fetch): Promise<LiveJobCheck> {
  const liveOrigin = loopbackOverride(process.env.DISCOVERY_LIVE_ORIGIN);
  const response = await fetchImpl(liveOrigin ? `${liveOrigin}${path}` : canonicalUrl(path), {
    method: "GET",
    redirect: "manual",
    headers: { accept: "text/html" },
    signal: AbortSignal.timeout(8000),
  });
  const body = response.status === 200 || response.status === 404 || response.status === 410 ? await response.text() : "";
  const parsed = parseLiveDocument(response.status, body, response.headers.get("x-robots-tag") ?? "");
  const expectedRelease = process.env.DISCOVERY_EXPECTED_RELEASE?.trim();
  const servedRelease = body.match(/name="jld-release" content="([^"]+)"/)?.[1];
  const releaseOk = Boolean(expectedRelease) && servedRelease === expectedRelease;
  if (response.status !== 200) return { ...parsed, releaseOk };
  const canonical = body.match(/rel="canonical" href="(https:\/\/www\.jldrecruit\.co\.uk[^"]*)"/)?.[1];
  return {
    ...parsed,
    canonicalOk: canonical === canonicalUrl(path),
    releaseOk,
  };
}

/** Wording for a run that finished or stopped at its processing budget. A budget stop stays available for a later run. */
export function discoveryCompletionReport(cycle: {
  results: { provider: string; url: string; status: number }[];
  budgetDeferred?: { provider: string; url: string }[];
}) {
  const accepted = cycle.results.filter((result) => result.status >= 200 && result.status < 300 && result.status !== 202);
  const unknown = cycle.results.filter((result) => result.status === 0);
  const notAttempted = cycle.budgetDeferred ?? [];
  const label = (item: { provider: string; url: string }) => `${item.provider} ${item.url}`;
  const acceptedText = `${accepted.length} notification${accepted.length === 1 ? "" : "s"} accepted${accepted.length ? `: ${accepted.map(label).join(", ")}` : ""}`;
  const outstandingText = notAttempted.length
    ? `${notAttempted.length} outstanding notification${notAttempted.length === 1 ? "" : "s"} ${notAttempted.length === 1 ? "was" : "were"} not attempted: ${notAttempted.map(label).join(", ")}`
    : "No outstanding notifications.";
  const unknownText = unknown.length
    ? `${unknown.length} ambiguous or unknown response${unknown.length === 1 ? "" : "s"} require investigation: ${unknown.map(label).join(", ")}`
    : "No ambiguous or unknown responses.";
  const partial = notAttempted.length > 0;
  const detail = partial
    ? `Partial completion due to the processing budget. The batch is incomplete. ${acceptedText}. ${outstandingText}. ${unknownText}`
    : unknown.length
      ? `Processing finished. ${acceptedText}. ${outstandingText} ${unknownText}`
      : `Complete processing. ${acceptedText}. ${outstandingText} ${unknownText}`;
  return {
    completion: partial ? "partial" as const : unknown.length ? "investigation" as const : "complete" as const,
    reason: partial ? "processing-budget" as const : null,
    accepted: accepted.map(label),
    outstanding: notAttempted.map(label),
    unknown: unknown.map(label),
    notAttempted: notAttempted.map(label),
    detail,
  };
}

/** Wording for a run that stopped while holding the lease. Accepted work is never described as unsent. */
export function discoveryHoldReport(cycle: {
  results: { provider: string; url: string; status: number }[];
  receiptPending?: boolean;
  unsent?: { provider: string; url: string } | null;
  reservedUnsent?: { provider: string; url: string } | null;
  ledger: { receipts: { provider: string; url: string; outcome: string }[] };
}) {
  const accepted = cycle.results.filter((result) => result.status >= 200 && result.status < 300 && result.status !== 202);
  const last = cycle.results.at(-1);
  const partial = accepted.length > 0;
  if (last && cycle.receiptPending) {
    return {
      outcome: "unknown" as const,
      partial,
      detail: `A ${last.provider} call for ${last.url} returned ${last.status}, but the receipt was not persisted. The outcome is unknown and must not be repeated. ${accepted.length} earlier accepted notification${accepted.length === 1 ? "" : "s"} remain accepted. This is not exactly-once delivery.`,
    };
  }
  const missed = cycle.unsent ?? cycle.reservedUnsent ?? null;
  if (missed) {
    const reservationRemains = cycle.ledger.receipts.some((receipt) => (
      receipt.provider === missed.provider && receipt.url === missed.url && receipt.outcome === "ambiguous"
    ));
    const unknown = !cycle.unsent && reservationRemains;
    const action = unknown
      ? `the outcome for ${missed.provider} ${missed.url} is unknown and must not be repeated`
      : `${missed.provider} ${missed.url} was not attempted`;
    return {
      outcome: unknown ? "unknown" as const : "not-attempted" as const,
      partial,
      detail: partial
        ? `Partial completion: ${accepted.length} notification${accepted.length === 1 ? "" : "s"} accepted. ${action}. This is not exactly-once delivery.`
        : `${action}. Nothing was sent. This is not exactly-once delivery.`,
    };
  }
  if (partial) {
    return {
      outcome: "not-attempted" as const,
      partial: true,
      detail: `Partial completion: ${accepted.length} notification${accepted.length === 1 ? "" : "s"} accepted before the lease ended. The next notification was not attempted. This is not exactly-once delivery.`,
    };
  }
  return {
    outcome: "not-attempted" as const,
    partial: false,
    detail: "The lease was no longer valid before the next notification. Nothing was sent. This is not exactly-once delivery.",
  };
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
  persistBeforeSend?: (ledger: DiscoveryLedger) => Promise<boolean>;
  stillOwner?: () => Promise<boolean>;
  budgetMs?: number;
  liveCheckCap?: number;
  providers?: { indexNow?: boolean; google?: boolean };
  establish?: boolean;
  pages?: { path: string; hash: string }[];
  /** preview lists the backlog and sends nothing. authorised sends only that backlog. */
  initialSubmission?: "preview" | "authorised";
  /** Test hook. Production uses INITIAL_SUBMISSION_CHECK_CAP. */
  initialCheckCap?: number;
}) {
  const started = options.ledger ?? (options.ledgerPath ? await readLedger(options.ledgerPath) : emptyLedger());
  if (!started.baselined) {
    const plannedRecords = recordsFromVacancies(options.vacancies, [], options.today);
    if (options.establish !== true) {
      return {
        plan: planDiscovery([]),
        ledger: started,
        attempted: 0,
        results: [] as { provider: string; url: string; status: number }[],
        sent: false,
        baselined: false,
      };
    }
    const established = {
      ...started,
      baselined: true,
      vacancies: plannedRecords.next,
      pages: options.pages ?? [],
    };
    if (options.ledgerPath) await writeLedger(options.ledgerPath, established);
    return {
      plan: planDiscovery([]),
      ledger: established,
      attempted: 0,
      results: [] as { provider: string; url: string; status: number }[],
      sent: false,
      baselined: true,
    };
  }
  const plannedRecords = recordsFromVacancies(options.vacancies, started.vacancies, options.today);
  const pagePlan = options.pages ? recordsFromPages(options.pages, started.pages) : { records: [], next: started.pages };
  const indexNowSelected = options.providers ? options.providers.indexNow === true : Boolean(options.indexNow);
  const googleSelected = options.providers ? options.providers.google === true : Boolean(options.google);
  const providerOn = (provider: "indexnow" | "google-indexing") => (
    provider === "indexnow" ? indexNowSelected : googleSelected
  );
  const owedRecords = started.vacancies.flatMap((snapshot) => (snapshot.owed ?? []).flatMap((obligation) => {
    if (!providerOn(obligation.provider)) return [];
    if (plannedRecords.records.some((record) => record.path === snapshot.path)) return [];
    return [{ path: snapshot.path, kind: "job" as const, action: obligation.action, version: obligation.version }];
  }));
  const pending = [...plannedRecords.records, ...pagePlan.records, ...owedRecords];
  const live: Record<string, LiveJobCheck> = { ...(options.live ?? {}) };

  const startedAtMs = Date.now();
  const budgetMs = options.budgetMs ?? 90_000;
  const liveCap = options.liveCheckCap ?? 10;
  let liveChecks = 0;
  const withinBudget = () => Date.now() - startedAtMs < budgetMs;
  const cursorIndex = started.cursor ? pending.findIndex((record) => record.path === started.cursor) : -1;
  const checkOrder = cursorIndex >= 0 ? [...pending.slice(cursorIndex + 1), ...pending.slice(0, cursorIndex + 1)] : pending;
  let cursor = started.cursor;

  if (options.fetchLive) {
    for (const record of checkOrder) {
      if (liveChecks >= liveCap || !withinBudget()) break;
      if (!live[record.path]) {
        live[record.path] = await options.fetchLive(record.path);
        liveChecks += 1;
      }
      cursor = record.path;
    }
  }

  const plan = planDiscovery(pending, live);
  const receivedAt = options.now ?? "1970-01-01T00:00:00.000Z";
  let ledger = started;
  const results: { provider: string; url: string; status: number }[] = [];
  let attempted = 0;

  const canSend = options.allowSend === true && Boolean(options.ledgerPath) && started.baselined;
  const receiptBlocksSend = (receipt: DiscoveryLedger["receipts"][number]) => {
    if (receipt.outcome === "retry") return Boolean(receipt.nextAttemptAt && receipt.nextAttemptAt > receivedAt);
    return true;
  };

  const pendingUrls = canSend && indexNowSelected && options.indexNow && options.indexNowKey
    ? plan.indexNow.urlList.filter((url) => {
        const version = plan.indexNow.versions[url];
        if (!version) return false;
        return !ledger.receipts.some((receipt) => {
          if (receipt.provider !== "indexnow" || receipt.url !== url || receipt.version !== version) return false;
          return receiptBlocksSend(receipt);
        });
      })
    : [];
  const googlePending = canSend && googleSelected && options.google
    ? plan.indexingApi.filter((operation) => !ledger.receipts.some((receipt) => {
        if (receipt.provider !== "google-indexing" || receipt.url !== operation.url || receipt.version !== operation.version) return false;
        return receiptBlocksSend(receipt);
      }))
    : [];
  if (cursor) ledger = { ...ledger, cursor };
  const owned = async () => !options.stillOwner || (await options.stillOwner());
  let held = false;
  const budgetDeferred: { provider: "indexnow" | "google-indexing"; url: string }[] = [];
  let unsent: { provider: "indexnow" | "google-indexing"; url: string } | null = null;
  let reservedUnsent: { provider: "indexnow" | "google-indexing"; url: string } | null = null;
  let failedAfterSend = false;

  async function sendOne(
    provider: "indexnow" | "google-indexing",
    url: string,
    version: string,
    type: string,
    request: DiscoverySendRequest,
    transport: DiscoveryTransport
  ) {
    if (!version) return "skipped" as const;
    if (!withinBudget()) return "deferred" as const;
    if (!(await owned())) return "held" as const;
    const beforeReservation = ledger;
    const reserved = rememberReceipt(ledger, {
      provider,
      url,
      type,
      version,
      status: 0,
      outcome: "ambiguous",
      receivedAt,
    });
    if (options.persistBeforeSend && !(await options.persistBeforeSend(reserved))) {
      unsent = { provider, url };
      return "held" as const;
    }
    ledger = reserved;
    if (!(await owned())) {
      ledger = beforeReservation;
      return "reserved" as const;
    }

    let status = 0;
    let retryAfterSeconds: number | undefined;
    let responseRetryAt: string | undefined;
    try {
      const response = await transport(request);
      status = response.status;
      retryAfterSeconds = response.retryAfterSeconds;
      responseRetryAt = response.retryAt;
      attempted += 1;
    } catch {
      results.push({ provider, url, status: 0 });
      return "ambiguous" as const;
    }

    const maxAttempts = options.maxAttempts ?? 1;
    let attempt = 1;
    while (shouldRetryDiscoveryStatus(status) && attempt < maxAttempts && options.sleep) {
      const waitMs = retryAfterSeconds && retryAfterSeconds > 0 ? retryAfterSeconds * 1000 : retryDelayMs(attempt);
      if (waitMs > 60_000 || !withinBudget()) break;
      await options.sleep(waitMs);
      if (!(await owned())) return "reserved" as const;
      attempt += 1;
      attempted += 1;
      try {
        const response = await transport(request);
        status = response.status;
        retryAfterSeconds = response.retryAfterSeconds;
        responseRetryAt = response.retryAt;
      } catch {
        results.push({ provider, url, status: 0 });
        return "ambiguous" as const;
      }
    }

    let outcome: DiscoveryLedger["receipts"][number]["outcome"] = "ambiguous";
    let nextAttemptAt: string | undefined;
    if (provider === "indexnow" && status === 202) outcome = "ownership-pending";
    else if (status >= 200 && status < 300) outcome = "accepted";
    else if (status === 400 || status === 401 || status === 403 || status === 422) outcome = "rejected";
    else if (status === 429 || status >= 500) {
      outcome = "retry";
      const seconds = retryAfterSeconds && retryAfterSeconds > 0 ? retryAfterSeconds : 2;
      nextAttemptAt = responseRetryAt ?? new Date(Date.parse(receivedAt) + seconds * 1000).toISOString();
    }
    ledger = rememberReceipt(ledger, {
      provider,
      url,
      type,
      version,
      status,
      outcome,
      nextAttemptAt,
      receivedAt,
    });
    results.push({ provider, url, status });
    if (options.persistBeforeSend && !(await options.persistBeforeSend(ledger))) {
      failedAfterSend = true;
      return "unpersisted" as const;
    }
    return outcome;
  }

  if (options.initialSubmission) {
    const checked: Record<string, LiveJobCheck> = { ...(options.live ?? {}) };
    const checkCap = options.initialCheckCap ?? INITIAL_SUBMISSION_CHECK_CAP;
    let checks = 0;
    const startAt = started.initialCursor
      ? options.vacancies.findIndex((vacancy) => `/jobs/${vacancy.slug}` === started.initialCursor)
      : -1;
    const ordered = startAt >= 0
      ? [...options.vacancies.slice(startAt + 1), ...options.vacancies.slice(0, startAt + 1)]
      : options.vacancies;
    let initialCursor = started.initialCursor;
    const alreadyRecorded = (vacancy: DiscoveryVacancy) => {
      const url = canonicalUrl(`/jobs/${vacancy.slug}`);
      const version = initialSubmissionVersion(vacancy);
      const needed = [
        indexNowSelected ? "indexnow" as const : null,
        googleSelected ? "google-indexing" as const : null,
      ].filter((provider) => provider !== null);
      if (needed.length === 0) return false;
      return needed.every((provider) => ledger.receipts.some((receipt) => {
        if (receipt.provider !== provider || receipt.url !== url || receipt.version !== version) return false;
        return receiptBlocksSend(receipt);
      }));
    };
    for (const vacancy of ordered) {
      const path = `/jobs/${vacancy.slug}`;
      if (alreadyRecorded(vacancy) || checked[path]) {
        initialCursor = path;
        continue;
      }
      if (!options.fetchLive || checks >= checkCap || !withinBudget()) break;
      checked[path] = await options.fetchLive(path);
      checks += 1;
      initialCursor = path;
    }
    ledger = { ...ledger, ...(initialCursor ? { initialCursor } : {}) };
    const preview = initialSubmissionCandidates(options.vacancies, options.today, checked);
    const eligible = preview.filter((candidate) => candidate.eligible);
    if (options.initialSubmission === "preview" || !canSend) {
      if (options.ledgerPath) await writeLedger(options.ledgerPath, ledger);
      return {
        plan: planDiscovery([]),
        ledger,
        attempted: 0,
        results,
        sent: false,
        baselined: true,
        preview,
      };
    }
    let indexNowSent = 0;
    let googleSent = 0;
    for (const candidate of eligible) {
      if (held) break;
      const blocked = (provider: "indexnow" | "google-indexing") => ledger.receipts.some((receipt) => {
        if (receipt.provider !== provider || receipt.url !== candidate.url || receipt.version !== candidate.version) return false;
        return receiptBlocksSend(receipt);
      });
      if (indexNowSelected && options.indexNow && options.indexNowKey && indexNowSent < DISCOVERY_SEND_CAP && !blocked("indexnow")) {
        const outcome = await sendOne(
          "indexnow",
          candidate.url,
          candidate.version,
          "indexnow",
          {
            service: "indexnow",
            endpoint: INDEXNOW_ENDPOINT,
            body: indexNowBody({ ...plan, indexNow: { host: "www.jldrecruit.co.uk", urlList: [candidate.url], versions: { [candidate.url]: candidate.version } } }, options.indexNowKey),
            version: candidate.version,
          },
          options.indexNow
        );
        indexNowSent += 1;
        if (outcome === "deferred") budgetDeferred.push({ provider: "indexnow", url: candidate.url });
        if (outcome === "held" || outcome === "reserved" || outcome === "unpersisted") {
          held = true;
          if (outcome === "held") unsent ??= { provider: "indexnow", url: candidate.url };
          if (outcome === "reserved") reservedUnsent ??= { provider: "indexnow", url: candidate.url };
        }
      }
      if (!held && googleSelected && options.google && googleSent < DISCOVERY_SEND_CAP && !blocked("google-indexing")) {
        const outcome = await sendOne(
          "google-indexing",
          candidate.url,
          candidate.version,
          "URL_UPDATED",
          {
            service: "google-indexing",
            endpoint: INDEXING_ENDPOINT,
            body: indexingApiBody({ url: candidate.url, type: "URL_UPDATED", version: candidate.version }),
            version: candidate.version,
          },
          options.google
        );
        googleSent += 1;
        if (outcome === "deferred") budgetDeferred.push({ provider: "google-indexing", url: candidate.url });
        if (outcome === "held" || outcome === "reserved" || outcome === "unpersisted") {
          held = true;
          if (outcome === "held") unsent ??= { provider: "google-indexing", url: candidate.url };
          if (outcome === "reserved") reservedUnsent ??= { provider: "google-indexing", url: candidate.url };
        }
      }
    }
    if (options.ledgerPath && canSend) await writeLedger(options.ledgerPath, ledger);
    return {
      plan: planDiscovery([]),
      ledger,
      attempted,
      results,
      sent: results.length > 0 && results.every((result) => result.status >= 200 && result.status < 300 && result.status !== 202),
      baselined: true,
      held,
      preview,
      ownershipPending: ledger.receipts.filter((receipt) => receipt.outcome === "ownership-pending").map((receipt) => receipt.url),
      unsent,
      reservedUnsent,
      budgetDeferred,
      receiptPending: failedAfterSend,
    };
  }

  let indexNowSent = 0;
  for (const url of pendingUrls) {
    if (held || indexNowSent >= DISCOVERY_SEND_CAP) break;
    indexNowSent += 1;
    const version = plan.indexNow.versions[url];
    const outcome = await sendOne(
      "indexnow",
      url,
      version,
      "indexnow",
      {
        service: "indexnow",
        endpoint: INDEXNOW_ENDPOINT,
        body: indexNowBody({ ...plan, indexNow: { ...plan.indexNow, urlList: [url] } }, options.indexNowKey ?? ""),
        version,
      },
      options.indexNow!
    );
    if (outcome === "deferred") budgetDeferred.push({ provider: "indexnow", url });
    if (outcome === "held" || outcome === "reserved" || outcome === "unpersisted") {
      held = true;
      if (outcome === "held") unsent ??= { provider: "indexnow", url };
      if (outcome === "reserved") reservedUnsent ??= { provider: "indexnow", url };
    }
  }

  let googleSent = 0;
  if (!held && options.google) {
    for (const operation of googlePending) {
      if (googleSent >= DISCOVERY_SEND_CAP) break;
      googleSent += 1;
      const outcome = await sendOne(
        "google-indexing",
        operation.url,
        operation.version,
        operation.type,
        {
          service: "google-indexing",
          endpoint: INDEXING_ENDPOINT,
          body: indexingApiBody(operation),
          version: operation.version,
        },
        options.google
      );
      if (outcome === "deferred") budgetDeferred.push({ provider: "google-indexing", url: operation.url });
      if (outcome === "held" || outcome === "reserved" || outcome === "unpersisted") {
        held = true;
        if (outcome === "held") unsent ??= { provider: "google-indexing", url: operation.url };
        if (outcome === "reserved") reservedUnsent ??= { provider: "google-indexing", url: operation.url };
        break;
      }
    }
  }

  ledger = { ...ledger, ...(cursor ? { cursor } : {}) };
  const receiptPending = failedAfterSend;
  if (held) {
    return {
      plan,
      ledger,
      attempted,
      results,
      sent: false,
      baselined: ledger.baselined,
      held: true,
      receiptPending,
      unsent,
      reservedUnsent,
      budgetDeferred,
      ownershipPending: ledger.receipts.filter((receipt) => receipt.outcome === "ownership-pending").map((receipt) => receipt.url),
    };
  }

  const providerRequired = (provider: "indexNow" | "google") => options.providers?.[provider] ?? (
    provider === "indexNow" ? Boolean(indexNowEnabled() && options.indexNow) : Boolean(googleIndexingEnabled() && options.google)
  );

  ledger = {
    ...ledger,
    baselined: true,
    vacancies: plannedRecords.next.flatMap((snapshot) => {
      const record = pending.find((item) => item.path === snapshot.path);
      const earlier = started.vacancies.find((item) => item.slug === snapshot.slug);
      if (!record) return [{ ...snapshot, ...(earlier?.owed?.length ? { owed: earlier.owed } : {}) }];
      const observed = live[record.path];
      if ((options.fetchLive && !observed) || (observed && !responseCanBeNotified(record, observed))) {
        return earlier ? [earlier] : [];
      }
      const accepted = (provider: "indexnow" | "google-indexing") =>
        ledger.receipts.some((receipt) => receipt.provider === provider && receipt.version === record.version && receipt.outcome === "accepted");
      const indexNowApplies = providerRequired("indexNow");
      const googleApplies = providerRequired("google");
      const indexNowReady = !indexNowApplies || accepted("indexnow");
      const googleReady = !googleApplies || accepted("google-indexing");
      if (!(indexNowReady && googleReady)) return earlier ? [earlier] : [];
      const owed = (["indexnow", "google-indexing"] as const).flatMap((provider) => {
        const applies = provider === "indexnow" ? indexNowApplies : googleApplies;
        if (applies || accepted(provider)) return [];
        return [{ provider, version: record.version, action: record.action }];
      });
      return [{ ...snapshot, ...(owed.length > 0 ? { owed } : {}) }];
    }),
    pages: pagePlan.next.flatMap((page) => {
      const record = pagePlan.records.find((item) => item.path === page.path);
      if (!record) return [page];
      const accepted = ledger.receipts.some((receipt) => receipt.provider === "indexnow" && receipt.version === record.version && receipt.outcome === "accepted");
      const indexNowApplies = providerRequired("indexNow");
      const confirmedRemoval = page.pendingRemoval && deletionIsConfirmed(live[page.path]);
      if (page.pendingRemoval) return confirmedRemoval && (!indexNowApplies || accepted) ? [] : [page];
      if (accepted || !indexNowApplies) return accepted ? [page] : (started.pages.find((item) => item.path === page.path) ?? []);
      const earlier = started.pages.find((item) => item.path === page.path);
      return earlier ? [earlier] : [];
    }),
  };

  if (options.ledgerPath && canSend) {
    await writeLedger(options.ledgerPath, ledger);
  }

  return {
    plan,
    ledger,
    attempted,
    results,
    sent: results.length > 0 && results.every((result) => result.status >= 200 && result.status < 300 && result.status !== 202),
    baselined: ledger.baselined,
    ownershipPending: ledger.receipts.filter((receipt) => receipt.outcome === "ownership-pending").map((receipt) => receipt.url),
    budgetDeferred,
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
