import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getVacancies, londonDateString } from "../src/lib/vacancies.ts";
import { writeLedger } from "../src/lib/discovery-ledger.ts";
import { acknowledgementFromJson } from "../src/lib/discovery.ts";
import { discoveryPageRecords } from "../src/lib/discovery-pages.ts";
import {
  compareAndSwapDiscoveryState,
  confirmRemoteLease,
  pushDiscoveryState,
  readDiscoveryState,
} from "../src/lib/discovery-git.ts";
import {
  createGoogleIndexingTransport,
  createIndexNowTransport,
  fetchCanonicalLive,
  googleAccessTokenFromServiceAccount,
  googleIndexingEnabled,
  indexNowEnabled,
  runDiscoveryCycle,
} from "../src/lib/discovery.ts";

const startedAt = Date.now();
const repo = process.env.DISCOVERY_STATE_REPO?.trim();
if (!repo) {
  console.log("Discovery state repository is not configured. Nothing was sent.");
  process.exit(0);
}

const expectedRelease = process.env.DISCOVERY_EXPECTED_RELEASE?.trim() ?? "";
if (!/^[0-9a-f]{40}$/.test(expectedRelease)) {
  console.log("The serving release was not named. Nothing was sent.");
  process.exit(1);
}

if (process.env.DISCOVERY_PUBLISH !== "local") {
  const home = await fetchCanonicalLive("/");
  if (home.status !== 200 || home.releaseOk !== true || home.canonicalOk !== true) {
    console.log("The serving release did not match this run. Nothing was sent.");
    process.exit(1);
  }
}

const current = readDiscoveryState(repo);
if (!current) {
  console.log("Discovery state is missing. Nothing was sent.");
  process.exit(1);
}

const now = new Date();
if (current.state.claim && current.state.claim.until > now.toISOString()) {
  console.log("Another discovery run holds the state claim. Nothing was sent.");
  process.exit(1);
}

let googleToken: string | undefined;
let googleUnavailable = false;
if (googleIndexingEnabled()) {
  try {
    if (process.env.GOOGLE_INDEXING_SERVICE_ACCOUNT?.trim()) {
      googleToken = await googleAccessTokenFromServiceAccount(process.env.GOOGLE_INDEXING_SERVICE_ACCOUNT);
    } else if (process.env.GOOGLE_INDEXING_ACCESS_TOKEN?.trim()) {
      googleToken = process.env.GOOGLE_INDEXING_ACCESS_TOKEN.trim();
    } else {
      googleUnavailable = true;
    }
  } catch {
    googleUnavailable = true;
  }
}

const leaseMs = 90_000;
const deadline = Number(process.env.DISCOVERY_DEADLINE_MS);
const remainingMs = Number.isFinite(deadline) ? deadline - Date.now() : 150_000 - (Date.now() - startedAt);
if (remainingMs < leaseMs) {
  console.log("Not enough of the job remains after setup to claim the state. Nothing was sent.");
  process.exit(0);
}

const acknowledgement = process.env.DISCOVERY_ACKNOWLEDGE?.trim();
let acknowledged = current.state.ledger;
if (acknowledgement) {
  try {
    acknowledged = acknowledgementFromJson(current.state.ledger, acknowledgement);
  } catch {
    console.log("The provider acknowledgement could not be read. Nothing was sent.");
    process.exit(1);
  }
}

const claim = { id: randomUUID(), until: new Date(now.getTime() + leaseMs).toISOString() };
const claimed = compareAndSwapDiscoveryState(repo, current.sha, { ledger: acknowledged, claim });
if (!claimed.ok) {
  console.log("Another discovery run updated the state first. Nothing was sent.");
  process.exit(1);
}
let stateSha = claimed.sha;

function publishSharedState(expectedSha: string) {
  if (process.env.DISCOVERY_PUBLISH === "local") return "local" as const;
  return pushDiscoveryState(repo!, expectedSha) ? "shared" as const : "failed" as const;
}

if (publishSharedState(current.sha) === "failed") {
  console.log("The shared state did not accept the claim. Nothing was sent.");
  process.exit(1);
}

const pages = discoveryPageRecords();
const directory = await mkdtemp(join(tmpdir(), "jld-discovery-"));
const ledgerPath = join(directory, "ledger.json");
await writeLedger(ledgerPath, acknowledged);

const indexNowKey = process.env.INDEXNOW_KEY;
const allowSend = indexNowEnabled() || googleIndexingEnabled();
const requestedSubmission = process.env.DISCOVERY_INITIAL_SUBMISSION?.trim();
const initialSubmission = requestedSubmission === "preview" || requestedSubmission === "authorised"
  ? requestedSubmission
  : undefined;

try {
  const cycle = await runDiscoveryCycle({
    vacancies: getVacancies(),
    today: londonDateString(),
    ledger: acknowledged,
    ledgerPath,
    allowSend,
    fetchLive: fetchCanonicalLive,
    indexNow: indexNowEnabled() && indexNowKey ? createIndexNowTransport() : undefined,
    google: googleIndexingEnabled() && googleToken ? createGoogleIndexingTransport(googleToken) : undefined,
    providers: { indexNow: indexNowEnabled(), google: googleIndexingEnabled() },
    indexNowKey,
    now: now.toISOString(),
    pages,
    initialSubmission,
    stillOwner: async () => confirmRemoteLease(repo, stateSha, claim.id, 25_000),
    persistBeforeSend: async (ledger) => {
      const saved = compareAndSwapDiscoveryState(repo, stateSha, { ledger, claim });
      if (!saved.ok) return false;
      const previous = stateSha;
      stateSha = saved.sha;
      return publishSharedState(previous) !== "failed";
    },
  });
  if (cycle.held) {
    const last = cycle.results.at(-1);
    if (last && cycle.receiptPending) {
      console.log(JSON.stringify({
        attempted: cycle.results,
        receiptPersisted: false,
        ownershipPending: cycle.ownershipPending ?? [],
      }));
      console.log(`A ${last.provider} call for ${last.url} returned ${last.status}, but the receipt was not persisted. The earlier reservation stays ambiguous and must not be repeated. This is not exactly-once delivery.`);
    } else if (cycle.unsent || cycle.reservedUnsent) {
      const missed = cycle.unsent ?? cycle.reservedUnsent;
      const released = compareAndSwapDiscoveryState(repo, stateSha, { ledger: cycle.ledger, claim: null });
      const shared = released.ok ? publishSharedState(stateSha) : "failed" as const;
      const accepted = cycle.results.filter((result) => result.status >= 200 && result.status < 300 && result.status !== 202);
      const reservationRemains = Boolean(missed && cycle.ledger.receipts.some((receipt) => receipt.provider === missed.provider && receipt.url === missed.url && receipt.outcome === "ambiguous"));
      const reason = cycle.unsent
        ? "was not stored, so that notification was not sent"
        : reservationRemains
          ? "stays ambiguous because a request may already have left this run, and it will not be repeated automatically"
          : "was released because the request had not been sent, so the notification remains pending";
      console.log(JSON.stringify({
        accepted: accepted.map((result) => result.url),
        failed: cycle.results.filter((result) => result.status === 401 || result.status === 403).map((result) => result.url),
        pending: cycle.ownershipPending ?? [],
        unsent: missed ? [`${missed.provider} ${missed.url}`] : [],
        claimReleased: shared === "shared" || shared === "local",
      }));
      console.log(`The reservation for ${missed?.provider} ${missed?.url} ${reason}. ${accepted.length} earlier accepted notification${accepted.length === 1 ? "" : "s"} remain accepted. This is not exactly-once delivery.`);
    } else {
      console.log("The lease was no longer valid before the next notification. Nothing was sent. This is not exactly-once delivery.");
    }
    process.exit(1);
  }
  const saved = compareAndSwapDiscoveryState(repo, stateSha, { ledger: cycle.ledger, claim: null });
  const shared = saved.ok ? publishSharedState(stateSha) : "failed" as const;
  const accepted = cycle.results.filter((result) => result.status >= 200 && result.status < 300 && result.status !== 202);
  const failed = cycle.results.filter((result) => result.status === 401 || result.status === 403 || result.status === 0);
  const pending = cycle.results.filter((result) => result.status === 202 || result.status === 429 || result.status >= 500);
  console.log(JSON.stringify({
    baselined: cycle.baselined,
    planned: cycle.plan.indexNow.urlList.length,
    attempted: cycle.attempted,
    sent: cycle.sent,
    localCommit: saved.ok,
    persisted: shared === "shared",
    shared,
    googleUnavailable,
    accepted: accepted.map((result) => `${result.provider} ${result.url}`),
    failed: failed.map((result) => `${result.provider} ${result.url}`),
    pending: pending.map((result) => `${result.provider} ${result.url}`),
    unsent: googleUnavailable ? cycle.plan.indexingApi.map((operation) => `google-indexing ${operation.url}`) : [],
    ownershipPending: cycle.ownershipPending ?? [],
    pages: pages.length,
    initialSubmission: initialSubmission ?? "off",
    initialEligible: ("preview" in cycle ? cycle.preview ?? [] : []).filter((candidate) => candidate.eligible).map((candidate) => candidate.path),
    initialExcluded: ("preview" in cycle ? cycle.preview ?? [] : []).filter((candidate) => !candidate.eligible).map((candidate) => `${candidate.path} ${candidate.reason}`),
  }));
  if (initialSubmission) {
    console.log("Provider acceptance is not indexing. A preview sends nothing. An authorised initial submission is limited to 20 URLs for each enabled provider.");
  }
  if (!saved.ok || shared === "failed") {
    console.log("The provider result could not be persisted. A provider may already have accepted a notification. Reconcile the claim before running again. This is not exactly-once delivery.");
    process.exit(1);
  }
  if (cycle.results.some((result) => result.status === 401 || result.status === 403)) {
    console.log("A provider refused authorisation. The refusal was stored and will not be repeated for that version.");
    process.exit(1);
  }
} finally {
  await rm(directory, { recursive: true, force: true });
}
