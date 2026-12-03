import { createServer } from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { acknowledgementFromJson, acknowledgeDiscoveryOwnership, discoveryCompletionReport, discoveryHoldReport, discoveryRetryAt, runDiscoveryCycle, vacancyDiscoveryVersion } from "../src/lib/discovery.ts";
import { emptyLedger, readLedger } from "../src/lib/discovery-ledger.ts";
import { DISCOVERY_VERCEL_CONFIG, compareAndSwapDiscoveryState, confirmRemoteLease, establishDiscoveryState, readDiscoveryState, renewDiscoveryLease } from "../src/lib/discovery-git.ts";
import { discoveryPageRecords, hashDiscoveryParts, recruitmentDiscoveryParts, sharedDiscoveryChrome } from "../src/lib/discovery-pages.ts";
import { getVacancies, londonDateString } from "../src/lib/vacancies.ts";
import { recruitmentPages } from "../src/lib/recruitment-pages.ts";
const release = "a".repeat(40);
const root = fileURLToPath(new URL("..", import.meta.url));

function git(repo: string, args: string[]) {
  const result = spawnSync("git", args, { cwd: repo, encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr || `git ${args.join(" ")} failed`);
}

async function listen(handler: (request: import("node:http").IncomingMessage, response: import("node:http").ServerResponse) => void) {
  const server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("The synthetic provider did not bind");
  return { server, origin: `http://127.0.0.1:${address.port}` };
}

function stopServer(server: import("node:http").Server) {
  server.closeAllConnections();
  server.close();
}

function currentSnapshots() {
  const today = londonDateString();
  return getVacancies().filter((vacancy) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(vacancy.slug)).map((vacancy) => {
    const open = vacancy.status === "open" && (!vacancy.closingOn || vacancy.closingOn >= today);
    return {
      slug: vacancy.slug,
      path: `/jobs/${vacancy.slug}`,
      version: vacancyDiscoveryVersion(vacancy),
      state: open ? "open" as const : "closed" as const,
      generation: 1,
    };
  });
}

function seededLedger() {
  const pages = discoveryPageRecords().map((page) => (
    page.path === "/about" ? { ...page, hash: "stale-about", generation: 1 } : { ...page, generation: 1 }
  ));
  return { ...emptyLedger(), baselined: true, vacancies: currentSnapshots(), pages };
}

async function pairedState(ledger: ReturnType<typeof seededLedger>) {
  const bare = await mkdtemp(join(tmpdir(), "jld-state-bare-"));
  const work = await mkdtemp(join(tmpdir(), "jld-state-work-"));
  git(bare, ["init", "--bare"]);
  git(work, ["init"]);
  git(work, ["remote", "add", "origin", bare]);
  establishDiscoveryState(work, ledger);
  const tree = spawnSync("git", ["ls-tree", "--name-only", "refs/heads/discovery-state"], { cwd: work, encoding: "utf8" });
  const config = spawnSync("git", ["show", "refs/heads/discovery-state:vercel.json"], { cwd: work, encoding: "utf8" });
  if (tree.stdout !== "state.json\nvercel.json\n" || config.stdout !== DISCOVERY_VERCEL_CONFIG) {
    throw new Error("A new ledger commit did not keep the Vercel exclusion beside state.json.");
  }
  git(work, ["push", "origin", "refs/heads/discovery-state:refs/heads/discovery-state"]);
  return { bare, work };
}

function runEntry(work: string, origin: string, extra: Record<string, string>) {
  return new Promise<{ status: number | null; stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn(process.execPath, [
      "--experimental-strip-types",
      "--import",
      "./scripts/alias-register.mjs",
      "./scripts/discovery-run.mts",
    ], {
      cwd: root,
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        TMPDIR: process.env.TMPDIR,
        DISCOVERY_STATE_REPO: work,
        DISCOVERY_STATE_REMOTE: "origin",
        DISCOVERY_EXPECTED_RELEASE: release,
        DISCOVERY_LIVE_ORIGIN: origin,
        DISCOVERY_INDEXNOW_ORIGIN: origin,
        INDEXNOW_KEY: "local-proof-key",
        ...extra,
      },
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill(), 40_000);
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("exit", (status) => {
      clearTimeout(timer);
      resolve({ status, stdout, stderr });
    });
  });
}

async function proveLeaseRenewal() {
  const ledger = { ...emptyLedger(), baselined: true };
  const bare = await mkdtemp(join(tmpdir(), "jld-lease-bare-"));
  const work = await mkdtemp(join(tmpdir(), "jld-lease-work-"));
  git(bare, ["init", "--bare"]);
  git(work, ["init"]);
  git(work, ["remote", "add", "origin", bare]);
  const previousRemote = process.env.DISCOVERY_STATE_REMOTE;
  process.env.DISCOVERY_STATE_REMOTE = "origin";
  try {
    establishDiscoveryState(work, ledger);
    git(work, ["push", "origin", "refs/heads/discovery-state:refs/heads/discovery-state"]);
    const opened = readDiscoveryState(work);
    if (!opened) throw new Error("The lease fixture has no ledger.");
    const claimId = "worker-lease";
    const shortClaim = { id: claimId, until: new Date(Date.now() + 10_000).toISOString() };
    const claimed = compareAndSwapDiscoveryState(work, opened.sha, { ledger: opened.state.ledger, claim: shortClaim });
    if (!claimed.ok) throw new Error("The short lease could not be stored.");
    git(work, ["push", "origin", "refs/heads/discovery-state:refs/heads/discovery-state"]);
    if (confirmRemoteLease(work, claimed.sha, claimId, 25_000)) {
      throw new Error("A lease with less than 25 seconds remaining was accepted.");
    }
    const moved = compareAndSwapDiscoveryState(work, claimed.sha, { ledger: opened.state.ledger, claim: shortClaim });
    if (!moved.ok) throw new Error("The moved-tip fixture could not be stored.");
    git(work, ["push", "origin", "refs/heads/discovery-state:refs/heads/discovery-state"]);
    if (renewDiscoveryLease(work, claimed.sha, claimId, 25_000, 60_000, Date.now() + 180_000).ok) {
      throw new Error("A lease was extended after the branch tip moved.");
    }
    if (renewDiscoveryLease(work, moved.sha, claimId, 25_000, 60_000, Date.now() + 10_000).ok) {
      throw new Error("A lease was extended when the job deadline cannot cover one request.");
    }
    if (renewDiscoveryLease(work, moved.sha, "other-worker", 25_000, 60_000, Date.now() + 180_000).ok) {
      throw new Error("Another claim extended the lease.");
    }
    const renewed = renewDiscoveryLease(work, moved.sha, claimId, 25_000, 60_000, Date.now() + 180_000);
    if (!renewed.ok || !confirmRemoteLease(work, renewed.sha, claimId, 25_000)) {
      throw new Error("The owner could not extend a short lease.");
    }
    const after = readDiscoveryState(work);
    if (!after || after.sha !== renewed.sha || after.state.claim?.id !== claimId) {
      throw new Error("The extended lease changed the claim identity.");
    }
    if (JSON.stringify(after.state.ledger) !== JSON.stringify(opened.state.ledger)) {
      throw new Error("Extending the lease changed the ledger.");
    }
    const remaining = Date.parse(after.state.claim?.until ?? "") - Date.now();
    if (remaining < 25_000 || remaining > 90_000) throw new Error("The lease extension was not one short step.");
    const tree = spawnSync("git", ["ls-tree", "--name-only", renewed.sha], { cwd: work, encoding: "utf8" }).stdout;
    const config = spawnSync("git", ["show", `${renewed.sha}:vercel.json`], { cwd: work, encoding: "utf8" }).stdout;
    if (tree !== "state.json\nvercel.json\n" || config !== DISCOVERY_VERCEL_CONFIG) {
      throw new Error("The lease extension dropped the Vercel exclusion.");
    }
    const steady = renewDiscoveryLease(work, renewed.sha, claimId, 25_000, 60_000, Date.now() + 180_000);
    if (!steady.ok || steady.sha !== renewed.sha) throw new Error("A lease with time remaining was rewritten.");
    const undated = renewDiscoveryLease(work, renewed.sha, claimId, 25_000, 60_000);
    if (!undated.ok || undated.sha !== renewed.sha) throw new Error("A current lease was rewritten when the job had no deadline.");
  } finally {
    if (previousRemote === undefined) delete process.env.DISCOVERY_STATE_REMOTE;
    else process.env.DISCOVERY_STATE_REMOTE = previousRemote;
    await rm(bare, { recursive: true, force: true });
    await rm(work, { recursive: true, force: true });
  }

  const live = { status: 200, noindex: false, hasJobPosting: true, canonicalOk: true, robotsBlocked: false, releaseOk: true };
  const role = (slug: string) => ({
    slug,
    status: "open" as const,
    publishedOn: "2026-11-26",
    title: "Lease role",
    location: "Test town",
    salary: "£30,000",
    summary: "Synthetic",
    overview: ["One"],
    responsibilities: ["Two"],
    requirements: ["Three"],
  });
  const ledgerPath = join(await mkdtemp(join(tmpdir(), "jld-lease-ledger-")), "ledger.json");
  let ownershipChecks = 0;
  const sent: string[] = [];
  const interrupted = await runDiscoveryCycle({
    vacancies: [role("lease-role-one"), role("lease-role-two")],
    today: "2026-12-03",
    ledger: { ...emptyLedger(), baselined: true },
    ledgerPath,
    allowSend: true,
    live: { "/jobs/lease-role-one": live, "/jobs/lease-role-two": live },
    google: async (request) => {
      sent.push(String(request.body.url));
      return { status: 200 };
    },
    providers: { google: true, indexNow: false },
    initialSubmission: "authorised",
    stillOwner: async () => {
      ownershipChecks += 1;
      return ownershipChecks <= 2;
    },
    persistBeforeSend: async () => true,
  });
  if (sent.length !== 1 || sent[0] !== "https://www.jldrecruit.co.uk/jobs/lease-role-one") {
    throw new Error("A partial batch sent the wrong vacancy.");
  }
  if (!interrupted.held || interrupted.unsent?.url !== "https://www.jldrecruit.co.uk/jobs/lease-role-two") {
    throw new Error("Stopping before the next notification did not record that URL as unsent.");
  }
  if (interrupted.ledger.receipts.some((receipt) => receipt.url.endsWith("lease-role-two"))) {
    throw new Error("An unsent vacancy was given a receipt.");
  }
  if (interrupted.ledger.receipts.filter((receipt) => receipt.outcome === "accepted").length !== 1) {
    throw new Error("The accepted notification was not kept after the interruption.");
  }
  const duplicate = await runDiscoveryCycle({
    vacancies: [role("lease-role-one"), role("lease-role-two")],
    today: "2026-12-03",
    ledger: interrupted.ledger,
    ledgerPath,
    allowSend: true,
    live: { "/jobs/lease-role-one": live, "/jobs/lease-role-two": live },
    google: async (request) => {
      if (String(request.body.url).endsWith("lease-role-one")) throw new Error("An accepted URL was sent again.");
      return { status: 200 };
    },
    providers: { google: true, indexNow: false },
    initialSubmission: "authorised",
    stillOwner: async () => true,
    persistBeforeSend: async () => true,
  });
  if (duplicate.results.some((result) => result.url.endsWith("lease-role-one"))) {
    throw new Error("An accepted receipt did not prevent a repeat submission.");
  }
  if (!duplicate.results.some((result) => result.url.endsWith("lease-role-two") && result.status === 200)) {
    throw new Error("The unsent vacancy was not available for a later run.");
  }
  const partialReport = discoveryHoldReport(interrupted);
  if (!partialReport.partial || partialReport.outcome !== "not-attempted" || !partialReport.detail.startsWith("Partial completion:") || partialReport.detail.includes("Nothing was sent")) {
    throw new Error("A partial batch was described as unsent.");
  }
  const noneReport = discoveryHoldReport({ results: [], ledger: emptyLedger() });
  if (noneReport.partial || noneReport.outcome !== "not-attempted" || !noneReport.detail.includes("Nothing was sent")) {
    throw new Error("A run that sent nothing did not say so.");
  }
  const unknownReport = discoveryHoldReport({
    results: [{ provider: "google-indexing", url: "https://www.jldrecruit.co.uk/jobs/lease-role-one", status: 200 }],
    receiptPending: true,
    ledger: emptyLedger(),
  });
  if (unknownReport.outcome !== "unknown" || !unknownReport.detail.includes("returned 200") || !unknownReport.detail.includes("receipt was not persisted")) {
    throw new Error("An unpersisted provider response was not described as unknown.");
  }
  const ambiguousReport = discoveryHoldReport({
    results: [],
    reservedUnsent: { provider: "google-indexing", url: "https://www.jldrecruit.co.uk/jobs/lettings-manager-ascot" },
    ledger: { receipts: [{ provider: "google-indexing", url: "https://www.jldrecruit.co.uk/jobs/lettings-manager-ascot", outcome: "ambiguous" }] },
  });
  if (ambiguousReport.outcome !== "unknown" || ambiguousReport.detail.includes("not attempted")) {
    throw new Error("An ambiguous reservation was described as not attempted.");
  }
}

async function proveNotificationBatches() {
  const bare = await mkdtemp(join(tmpdir(), "jld-batch-bare-"));
  const work = await mkdtemp(join(tmpdir(), "jld-batch-work-"));
  git(bare, ["init", "--bare"]);
  git(work, ["init"]);
  git(work, ["remote", "add", "origin", bare]);
  const previousRemote = process.env.DISCOVERY_STATE_REMOTE;
  process.env.DISCOVERY_STATE_REMOTE = "origin";
  const live = { status: 200, noindex: false, hasJobPosting: true, canonicalOk: true, robotsBlocked: false, releaseOk: true };
  const role = (slug: string) => ({
    slug,
    status: "open" as const,
    publishedOn: "2026-11-26",
    title: "Batch role",
    location: "Test town",
    salary: "£30,000",
    summary: "Synthetic",
    overview: ["One"],
    responsibilities: ["Two"],
    requirements: ["Three"],
  });
  const roles = (prefix: string, count: number) => Array.from({ length: count }, (_, index) => role(`${prefix}-${index}`));
  const liveFor = (vacancies: { slug: string }[]) => Object.fromEntries(vacancies.map((vacancy) => [`/jobs/${vacancy.slug}`, live]));
  try {
    establishDiscoveryState(work, { ...emptyLedger(), baselined: true });
    git(work, ["push", "origin", "refs/heads/discovery-state:refs/heads/discovery-state"]);
    const opened = readDiscoveryState(work);
    if (!opened) throw new Error("The batch fixture has no ledger.");
    const claim = { id: "batch-worker", until: new Date(Date.now() + 20_000).toISOString() };
    const claimed = compareAndSwapDiscoveryState(work, opened.sha, { ledger: opened.state.ledger, claim });
    if (!claimed.ok) throw new Error("The batch lease could not be stored.");
    git(work, ["push", "origin", "refs/heads/discovery-state:refs/heads/discovery-state"]);
    let stateSha = claimed.sha;
    const originalUntil = claim.until;
    const stillOwner = async () => {
      const renewed = renewDiscoveryLease(work, stateSha, claim.id, 25_000, 60_000, Date.now() + 180_000);
      if (!renewed.ok) return false;
      stateSha = renewed.sha;
      claim.until = renewed.until;
      return true;
    };
    const persistBeforeSend = async (next: ReturnType<typeof emptyLedger>) => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      const saved = compareAndSwapDiscoveryState(work, stateSha, { ledger: next, claim });
      if (!saved.ok) return false;
      stateSha = saved.sha;
      git(work, ["push", "origin", "refs/heads/discovery-state:refs/heads/discovery-state"]);
      return true;
    };
    const runBatch = async (
      vacancies: ReturnType<typeof role>[],
      providers: { google?: boolean; indexNow?: boolean },
      transport: (provider: string) => (request: { body: Record<string, unknown> }) => Promise<{ status: number }>,
    ) => {
      const calls: string[] = [];
      const ledgerPath = join(await mkdtemp(join(tmpdir(), "jld-batch-ledger-")), "ledger.json");
      const current = readDiscoveryState(work);
      if (!current) throw new Error("The batch ledger disappeared.");
      const cycle = await runDiscoveryCycle({
        vacancies,
        today: "2026-12-03",
        ledger: current.state.ledger,
        ledgerPath,
        allowSend: true,
        live: liveFor(vacancies),
        google: providers.google ? async (request) => {
          calls.push(`google ${String(request.body.url)}`);
          return transport("google")(request);
        } : undefined,
        indexNow: providers.indexNow ? async (request) => {
          const urls = request.body.urlList;
          calls.push(`indexnow ${Array.isArray(urls) ? urls.join(",") : ""}`);
          return transport("indexnow")(request);
        } : undefined,
        indexNowKey: "local-proof-key",
        providers: { google: providers.google === true, indexNow: providers.indexNow === true },
        initialSubmission: "authorised",
        stillOwner,
        persistBeforeSend,
      });
      return { cycle, calls };
    };
    const googleBatch = await runBatch(roles("batch-google", 20), { google: true }, () => async () => ({ status: 200 }));
    if (googleBatch.calls.length !== 20 || googleBatch.cycle.held || googleBatch.cycle.results.some((result) => result.status !== 200)) {
      throw new Error("The Google batch of 20 did not complete.");
    }
    const indexBatch = await runBatch(roles("batch-index", 20), { indexNow: true }, () => async () => ({ status: 200 }));
    if (indexBatch.calls.length !== 20 || indexBatch.cycle.held || indexBatch.calls.some((call) => !call.startsWith("indexnow "))) {
      throw new Error("The IndexNow batch of 20 did not complete.");
    }
    const combined = await runBatch(roles("batch-both", 20), { google: true, indexNow: true }, () => async () => ({ status: 200 }));
    if (combined.calls.length !== 40 || combined.calls.filter((call) => call.startsWith("google ")).length !== 20 || combined.calls.filter((call) => call.startsWith("indexnow ")).length !== 20) {
      throw new Error("The combined batch did not send 20 notifications to each provider.");
    }
    const finished = readDiscoveryState(work);
    if (!finished || finished.state.claim?.id !== claim.id || finished.state.claim.until === originalUntil) {
      throw new Error("The batch did not extend the same lease.");
    }
    if (finished.state.ledger.receipts.length !== 80) throw new Error("The batch receipts were not all stored.");
    const repeated = await runBatch(roles("batch-google", 20), { google: true }, () => async () => {
      throw new Error("An accepted batch URL was sent again.");
    });
    if (repeated.calls.length !== 0) throw new Error("Accepted batch receipts did not prevent a repeat.");
    const tree = spawnSync("git", ["ls-tree", "--name-only", "refs/heads/discovery-state"], { cwd: work, encoding: "utf8" }).stdout;
    if (tree !== "state.json\nvercel.json\n") throw new Error("The batch ledger lost the Vercel exclusion.");

    const failedNetwork = await runBatch([role("network-down"), role("network-next")], { google: true }, () => async (request) => {
      if (String(request.body.url).endsWith("network-down")) throw new Error("network down");
      return { status: 200 };
    });
    const unknownReceipt = failedNetwork.cycle.ledger.receipts.find((receipt) => receipt.url.endsWith("network-down"));
    if (unknownReceipt?.outcome !== "ambiguous" || failedNetwork.cycle.results.some((result) => result.url.endsWith("network-down") && result.status !== 0)) {
      throw new Error("A network failure was not stored as an unknown outcome.");
    }
    if (!failedNetwork.cycle.results.some((result) => result.url.endsWith("network-next") && result.status === 200)) {
      throw new Error("A later notification did not continue after a network failure.");
    }
    const rejected = await runBatch([role("rejected-role")], { google: true }, () => async () => ({ status: 403 }));
    if (rejected.cycle.ledger.receipts.find((receipt) => receipt.url.endsWith("rejected-role"))?.outcome !== "rejected") {
      throw new Error("A rejected provider response was not recorded.");
    }
    const ambiguous = await runBatch([role("ambiguous-role")], { indexNow: true }, () => async () => ({ status: 0 }));
    if (ambiguous.cycle.ledger.receipts.find((receipt) => receipt.url.endsWith("ambiguous-role"))?.outcome !== "ambiguous") {
      throw new Error("An ambiguous provider response was not recorded.");
    }
    const retry = await runBatch([role("network-down"), role("rejected-role"), role("fresh-role")], { google: true }, () => async (request) => {
      const url = String(request.body.url ?? "");
      if (url.endsWith("network-down") || url.endsWith("rejected-role")) throw new Error(`A settled receipt was sent again: ${url}`);
      return { status: 200 };
    });
    if (!retry.calls.some((call) => call.includes("fresh-role"))) throw new Error("A vacancy with no receipt was not sent.");
    const indexRetry = await runBatch([role("ambiguous-role"), role("fresh-index")], { indexNow: true }, () => async (request) => {
      const url = String(Array.isArray(request.body.urlList) ? request.body.urlList[0] : "");
      if (url.endsWith("ambiguous-role")) throw new Error("An ambiguous IndexNow receipt was sent again.");
      return { status: 200 };
    });
    if (!indexRetry.calls.some((call) => call.includes("fresh-index"))) throw new Error("A new IndexNow URL was not sent.");
  } finally {
    if (previousRemote === undefined) delete process.env.DISCOVERY_STATE_REMOTE;
    else process.env.DISCOVERY_STATE_REMOTE = previousRemote;
    await rm(bare, { recursive: true, force: true });
    await rm(work, { recursive: true, force: true });
  }
}

async function proveBudgetReporting() {
  const live = { status: 200, noindex: false, hasJobPosting: true, canonicalOk: true, robotsBlocked: false, releaseOk: true };
  const role = (slug: string, salary = "£30,000") => ({
    slug,
    status: "open" as const,
    publishedOn: "2026-11-26",
    title: "Budget role",
    location: "Test town",
    salary,
    summary: "Synthetic",
    overview: ["One"],
    responsibilities: ["Two"],
    requirements: ["Three"],
  });
  const roles = [0, 1, 2].map((index) => role(`budget-role-${index}`));
  const ledgerPath = join(await mkdtemp(join(tmpdir(), "jld-budget-")), "ledger.json");
  await runDiscoveryCycle({
    vacancies: roles,
    today: "2026-12-03",
    ledgerPath,
    establish: true,
    allowSend: true,
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  let calls = 0;
  const stopped = await runDiscoveryCycle({
    vacancies: roles,
    today: "2026-12-03",
    ledgerPath,
    allowSend: true,
    live: Object.fromEntries(roles.map((vacancy) => [`/jobs/${vacancy.slug}`, live])),
    initialSubmission: "authorised",
    budgetMs: 0,
    google: async () => {
      calls += 1;
      return { status: 200 };
    },
    indexNowKey: "local-proof-key",
    providers: { google: true, indexNow: false },
    sleep: async () => {},
  });
  const partial = discoveryCompletionReport(stopped);
  if (calls !== 0 || partial.completion !== "partial" || partial.reason !== "processing-budget" || partial.notAttempted.length !== 3 || partial.outstanding.length !== 3 || partial.accepted.length !== 0 || partial.unknown.length !== 0) {
    throw new Error("An initial submission did not report a budget stop as incomplete.");
  }
  if (!partial.detail.startsWith("Partial completion due to the processing budget.") || !partial.detail.includes("The batch is incomplete.") || !partial.detail.includes("not attempted") || partial.detail.includes("Complete processing")) {
    throw new Error("A budget stop was described as complete processing.");
  }
  const finished = await runDiscoveryCycle({
    vacancies: roles,
    today: "2026-12-03",
    ledgerPath,
    allowSend: true,
    live: Object.fromEntries(roles.map((vacancy) => [`/jobs/${vacancy.slug}`, live])),
    initialSubmission: "authorised",
    google: async () => {
      calls += 1;
      return { status: 200 };
    },
    indexNowKey: "local-proof-key",
    providers: { google: true, indexNow: false },
    sleep: async () => {},
  });
  const complete = discoveryCompletionReport(finished);
  if (calls !== 3 || finished.results.length !== 3 || complete.completion !== "complete" || complete.outstanding.length !== 0 || !complete.detail.startsWith("Complete processing.")) {
    throw new Error("The outstanding initial notifications were not completed on the next run.");
  }
  const repeat = await runDiscoveryCycle({
    vacancies: roles,
    today: "2026-12-03",
    ledgerPath,
    allowSend: true,
    live: Object.fromEntries(roles.map((vacancy) => [`/jobs/${vacancy.slug}`, live])),
    initialSubmission: "authorised",
    google: async () => {
      throw new Error("An accepted budget notification was sent again.");
    },
    indexNowKey: "local-proof-key",
    providers: { google: true, indexNow: false },
    sleep: async () => {},
  });
  if (repeat.results.length !== 0) throw new Error("A completed budget batch was sent again.");

  const scheduledPath = join(await mkdtemp(join(tmpdir(), "jld-budget-scheduled-")), "ledger.json");
  const sample = { slug: "synthetic-budget-role", status: "open" as const, publishedOn: "2026-11-26", title: "Synthetic role", location: "Test town", salary: "£30,000", summary: "Synthetic" };
  await runDiscoveryCycle({ vacancies: [sample], today: "2026-11-26", ledgerPath: scheduledPath, establish: true, allowSend: true, indexNowKey: "local-proof-key", sleep: async () => {} });
  let scheduledCalls = 0;
  const scheduled = await runDiscoveryCycle({
    vacancies: [{ ...sample, salary: "£32,000" }],
    today: "2026-11-27",
    ledgerPath: scheduledPath,
    allowSend: true,
    budgetMs: 0,
    live: { "/jobs/synthetic-budget-role": live },
    providers: { indexNow: true, google: true },
    indexNow: async () => {
      scheduledCalls += 1;
      return { status: 200 };
    },
    google: async () => {
      scheduledCalls += 1;
      return { status: 200 };
    },
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  const scheduledReport = discoveryCompletionReport(scheduled);
  if (scheduledCalls !== 0 || scheduledReport.completion !== "partial" || scheduledReport.notAttempted.length !== 2 || !scheduledReport.notAttempted.some((item) => item.startsWith("indexnow ")) || !scheduledReport.notAttempted.some((item) => item.startsWith("google-indexing "))) {
    throw new Error("A scheduled run did not report both providers as not attempted.");
  }
  const mixed = discoveryCompletionReport({
    results: [{ provider: "google-indexing", url: "https://www.jldrecruit.co.uk/jobs/budget-role-0", status: 0 }, { provider: "google-indexing", url: "https://www.jldrecruit.co.uk/jobs/budget-role-2", status: 200 }],
    budgetDeferred: [{ provider: "google-indexing", url: "https://www.jldrecruit.co.uk/jobs/budget-role-1" }],
  });
  if (mixed.accepted.length !== 1 || mixed.unknown.length !== 1 || mixed.notAttempted.length !== 1 || mixed.outstanding.length !== 1 || mixed.unknown[0] === mixed.notAttempted[0] || !mixed.detail.includes("require investigation") || !mixed.detail.includes("The batch is incomplete.")) {
    throw new Error("An unknown response was not kept separate from a notification that was not attempted.");
  }
}

export async function proveDiscoveryEntry() {
  await proveLeaseRenewal();
  await proveNotificationBatches();
  await proveBudgetReporting();
  const workflow = await readFile(join(root, ".github/workflows/search-notifications.yml"), "utf8");
  const workflowRequirements = [
    "google-github-actions/auth@7c6bc770dae815cd3e89ee6cdf493a5fab2cc093",
    "token_format: access_token",
    "access_token_scopes: https://www.googleapis.com/auth/indexing",
    "access_token_lifetime: 600s",
    "create_credentials_file: false",
    "export_environment_variables: false",
    "id-token: write",
    "contents: write",
    "projects/681777169129/locations/global/workloadIdentityPools/jld-recruit-github/providers/github-actions",
    "jld-recruit-indexing@project-d074aff4-1ff1-48fb-a87.iam.gserviceaccount.com",
    "github.repository == 'jamesld99/jldrecruit'",
    "github.ref == 'refs/heads/main'",
    "github.workflow_ref == 'jamesld99/jldrecruit/.github/workflows/search-notifications.yml@refs/heads/main'",
    "inputs.operation == 'authenticate'",
  ];
  for (const requirement of workflowRequirements) {
    if (!workflow.includes(requirement)) throw new Error(`The search notification workflow is missing ${requirement}`);
  }
  if (workflow.includes("pull_request:") || workflow.includes("credentials_json") || workflow.includes("GOOGLE_INDEXING_SERVICE_ACCOUNT") || workflow.includes("secrets.GOOGLE_INDEXING")) {
    throw new Error("The search notification workflow accepts an untrusted trigger or a stored Google credential");
  }
  if ((workflow.match(/id-token: write/g) ?? []).length !== 2) {
    throw new Error("id-token: write is not limited to the two jobs that request a Google token");
  }

  const pages = discoveryPageRecords();
  for (const path of ["/about", "/how-it-works", "/insights"]) {
    if (!pages.some((page) => page.path === path)) throw new Error(`${path} is missing from discovery`);
  }
  const hgv = recruitmentPages.find((page) => page.slug === "hgv-recruitment");
  if (!hgv || !recruitmentDiscoveryParts(hgv).includes(hgv.metaDescription)) {
    throw new Error("The HGV page hash does not include its metadata");
  }
  const chrome = sharedDiscoveryChrome();
  if (hashDiscoveryParts([chrome, hgv.metaDescription]) === hashDiscoveryParts([`${chrome}x`, hgv.metaDescription])) {
    throw new Error("A shared-component change did not change the page hash");
  }
  if (discoveryRetryAt("30", Date.parse("2026-11-27T20:00:12.000Z")) !== "2026-11-27T20:00:42.000Z") {
    throw new Error("A numeric Retry-After was not counted from the response");
  }
  if (discoveryRetryAt("Fri, 27 Nov 2026 20:02:00 GMT", Date.parse("2026-11-27T20:00:00.000Z")) !== "2026-11-27T20:02:00.000Z") {
    throw new Error("An HTTP-date Retry-After was not kept as that instant");
  }

  const fairPath = join(await mkdtemp(join(tmpdir(), "jld-fair-")), "ledger.json");
  const fairJobs = Array.from({ length: 11 }, (_, index) => ({
    slug: `synthetic-fair-${String(index + 1).padStart(2, "0")}`,
    status: "open",
    publishedOn: "2026-11-26",
    title: "Synthetic role",
    location: "Test town",
    salary: "£30,000",
    summary: "Synthetic",
  }));
  await runDiscoveryCycle({
    vacancies: fairJobs,
    today: "2026-11-26",
    ledgerPath: fairPath,
    establish: true,
    allowSend: true,
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  const seen: string[] = [];
  const live = async (path: string) => {
    seen.push(path);
    return { status: path.endsWith("11") ? 200 : 503, noindex: false, hasJobPosting: true, canonicalOk: true, robotsBlocked: false, releaseOk: true };
  };
  await runDiscoveryCycle({
    vacancies: fairJobs.map((job) => ({ ...job, salary: "£31,000" })),
    today: "2026-11-27",
    ledgerPath: fairPath,
    allowSend: true,
    fetchLive: live,
    liveCheckCap: 10,
    indexNow: async () => ({ status: 200 }),
    google: async () => ({ status: 200 }),
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  const firstPass = seen.splice(0);
  if (firstPass.length !== 10 || firstPass.some((path) => path.endsWith("11"))) {
    throw new Error("The first discovery pass did not keep to its ten-check cap");
  }
  await runDiscoveryCycle({
    vacancies: fairJobs.map((job) => ({ ...job, salary: "£31,000" })),
    today: "2026-11-27",
    ledgerPath: fairPath,
    allowSend: true,
    fetchLive: live,
    liveCheckCap: 10,
    indexNow: async () => ({ status: 200 }),
    google: async () => ({ status: 200 }),
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  if (seen[0] !== "/jobs/synthetic-fair-11") throw new Error("A blocked batch was checked again before the untouched URL");

  const removalPath = join(await mkdtemp(join(tmpdir(), "jld-remove-")), "ledger.json");
  await runDiscoveryCycle({
    vacancies: [],
    pages: [{ path: "/insights/example", hash: "page-a" }],
    today: "2026-11-26",
    ledgerPath: removalPath,
    establish: true,
    allowSend: true,
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  const unavailable = await runDiscoveryCycle({
    vacancies: [],
    pages: [],
    today: "2026-11-27",
    ledgerPath: removalPath,
    allowSend: true,
    live: { "/insights/example": { status: 503, noindex: true, hasJobPosting: false, canonicalOk: false, robotsBlocked: false } },
    indexNow: async () => { throw new Error("A 503 removal was sent"); },
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  if (!unavailable.ledger.pages.some((page) => page.path === "/insights/example" && page.pendingRemoval)) {
    throw new Error("A removed page was dropped before its response was known");
  }
  const wrongRelease = await runDiscoveryCycle({
    vacancies: [],
    pages: [],
    today: "2026-11-27",
    ledger: unavailable.ledger,
    ledgerPath: removalPath,
    allowSend: true,
    live: { "/insights/example": { status: 410, noindex: false, hasJobPosting: false, canonicalOk: false, robotsBlocked: false, releaseOk: false } },
    indexNow: async () => { throw new Error("A 410 from the wrong release was sent"); },
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  if (wrongRelease.attempted !== 0 || !wrongRelease.ledger.pages.some((page) => page.pendingRemoval)) {
    throw new Error("A wrong-release removal was treated as confirmed");
  }
  const confirmed = await runDiscoveryCycle({
    vacancies: [],
    pages: [],
    today: "2026-11-27",
    ledgerPath: removalPath,
    allowSend: true,
    live: { "/insights/example": { status: 410, noindex: false, hasJobPosting: false, canonicalOk: false, robotsBlocked: false, releaseOk: true } },
    indexNow: async () => ({ status: 200 }),
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  if (!confirmed.results.some((result) => result.status === 200) || confirmed.ledger.pages.some((page) => page.path === "/insights/example")) {
    throw new Error("A trusted 410 was not notified and then forgotten");
  }

  const splitPath = join(await mkdtemp(join(tmpdir(), "jld-split-")), "ledger.json");
  const sample = { slug: "synthetic-discovery-role", status: "open", publishedOn: "2026-11-26", title: "Synthetic role", location: "Test town", salary: "£30,000", summary: "Synthetic" };
  await runDiscoveryCycle({ vacancies: [sample], today: "2026-11-26", ledgerPath: splitPath, establish: true, allowSend: true, indexNowKey: "local-proof-key", sleep: async () => {} });
  let googleCalls = 0;
  const indexOnly = await runDiscoveryCycle({
    vacancies: [{ ...sample, salary: "£32,000" }],
    today: "2026-11-27",
    ledgerPath: splitPath,
    allowSend: true,
    live: { "/jobs/synthetic-discovery-role": { status: 200, noindex: false, hasJobPosting: true, canonicalOk: true, robotsBlocked: false, releaseOk: true } },
    providers: { indexNow: true, google: true },
    indexNow: async () => ({ status: 200 }),
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  if (indexOnly.ledger.vacancies[0]?.version.includes("£32,000")) throw new Error("IndexNow acceptance completed the Google notification");
  await runDiscoveryCycle({
    vacancies: [{ ...sample, salary: "£32,000" }],
    today: "2026-11-27",
    ledgerPath: splitPath,
    allowSend: true,
    live: { "/jobs/synthetic-discovery-role": { status: 200, noindex: false, hasJobPosting: true, canonicalOk: true, robotsBlocked: false, releaseOk: true } },
    providers: { indexNow: true, google: true },
    indexNow: async () => { throw new Error("IndexNow was repeated after it had been accepted"); },
    google: async () => { googleCalls += 1; return { status: 200 }; },
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  if (googleCalls !== 1) throw new Error("Google did not catch up after its credential was absent");

  const ownedPath = join(await mkdtemp(join(tmpdir(), "jld-owned-")), "ledger.json");
  await runDiscoveryCycle({ vacancies: [sample], today: "2026-11-26", ledgerPath: ownedPath, establish: true, allowSend: true, indexNowKey: "local-proof-key", sleep: async () => {} });
  const pending = await runDiscoveryCycle({
    vacancies: [{ ...sample, salary: "£33,000" }],
    today: "2026-11-27",
    ledgerPath: ownedPath,
    allowSend: true,
    now: "2026-11-27T20:00:00.000Z",
    live: { "/jobs/synthetic-discovery-role": { status: 200, noindex: false, hasJobPosting: true, canonicalOk: true, robotsBlocked: false, releaseOk: true } },
    indexNow: async () => ({ status: 202 }),
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  const pendingReceipt = pending.ledger.receipts.find((receipt) => receipt.outcome === "ownership-pending");
  if (!pendingReceipt) throw new Error("IndexNow 202 did not stay ownership-pending");
  if (!pendingReceipt.version.includes("|")) throw new Error("The job version no longer contains the separator an old acknowledgement split on");
  const acknowledged = acknowledgementFromJson(pending.ledger, JSON.stringify({
    provider: pendingReceipt.provider,
    url: pendingReceipt.url,
    version: pendingReceipt.version,
  }));
  if (acknowledgeDiscoveryOwnership(pending.ledger, pendingReceipt).receipts.find((receipt) => receipt.version === pendingReceipt.version)?.outcome !== "accepted") {
    throw new Error("IndexNow 202 could not be acknowledged for the full job version");
  }
  const reconciled = await runDiscoveryCycle({
    vacancies: [{ ...sample, salary: "£33,000" }],
    today: "2026-11-27",
    ledger: acknowledged,
    ledgerPath: ownedPath,
    allowSend: true,
    live: { "/jobs/synthetic-discovery-role": { status: 200, noindex: false, hasJobPosting: true, canonicalOk: true, robotsBlocked: false, releaseOk: true } },
    indexNow: async () => { throw new Error("An acknowledged IndexNow result was sent again"); },
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  if (reconciled.attempted !== 0 || reconciled.ledger.vacancies[0]?.version.includes("£30,000")) {
    throw new Error("Acknowledging IndexNow did not complete that version");
  }

  const retryLedger = join(await mkdtemp(join(tmpdir(), "jld-retry-")), "ledger.json");
  await runDiscoveryCycle({ vacancies: [sample], today: "2026-11-26", ledgerPath: retryLedger, establish: true, allowSend: true, indexNowKey: "local-proof-key", sleep: async () => {} });
  const delayed = await runDiscoveryCycle({
    vacancies: [{ ...sample, salary: "£35,000" }],
    today: "2026-11-27",
    ledgerPath: retryLedger,
    allowSend: true,
    now: "2026-11-27T20:00:00.000Z",
    live: { "/jobs/synthetic-discovery-role": { status: 200, noindex: false, hasJobPosting: true, canonicalOk: true, robotsBlocked: false, releaseOk: true } },
    indexNow: async () => ({ status: 429, retryAt: "2026-11-27T20:02:00.000Z" }),
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  if (delayed.ledger.receipts.find((receipt) => receipt.status === 429)?.nextAttemptAt !== "2026-11-27T20:02:00.000Z") {
    throw new Error("The absolute Retry-After was rewritten from the run start");
  }

  const posts: string[] = [];
  let respondedAt = 0;
  const provider = await listen((request, response) => {
    const path = request.url?.split("?")[0] ?? "/";
    if (request.method === "POST") {
      posts.push(path);
      respondedAt = Date.now();
      response.writeHead(request.headers["x-jld-delay"] ? 429 : 200, request.headers["x-jld-delay"] ? { "retry-after": "30" } : {});
      response.end("ok");
      return;
    }
    const canonical = path === "/" ? "https://www.jldrecruit.co.uk" : `https://www.jldrecruit.co.uk${path}`;
    response.writeHead(200, { "content-type": "text/html" });
    response.end(`<link rel="canonical" href="${canonical}"><meta name="jld-release" content="${release}">`);
  });

  const receipt = await pairedState(seededLedger());
  await writeFile(join(receipt.bare, "hooks", "update"), "#!/bin/sh\ncount=$(git rev-list --count \"$3\")\nif [ \"$count\" -gt 3 ]; then exit 1; fi\nexit 0\n", { mode: 0o755 });
  const failedReceipt = await runEntry(receipt.work, provider.origin, { DISCOVERY_INDEXNOW: "on" });
  if (!failedReceipt.stdout.includes("returned 200") || !failedReceipt.stdout.includes("receipt was not persisted") || posts.length !== 1) {
    throw new Error(`A successful provider call with a failed receipt was misreported: ${failedReceipt.stdout}\n${failedReceipt.stderr}`);
  }
  const remoteTip = spawnSync("git", ["ls-remote", "origin", "refs/heads/discovery-state"], { cwd: receipt.work, encoding: "utf8" }).stdout.split(/\s+/)[0];
  const remoteState = spawnSync("git", ["show", `${remoteTip}:state.json`], { cwd: receipt.work, encoding: "utf8" }).stdout;
  if (remoteState.includes("\"outcome\":\"accepted\"")) {
    throw new Error("A failed receipt write left an accepted receipt on the shared state");
  }

  posts.length = 0;
  const remoteLease = await pairedState(seededLedger());
  const opened = readDiscoveryState(remoteLease.work);
  if (!opened) throw new Error("The lease fixture has no local state");
  const claimed = compareAndSwapDiscoveryState(remoteLease.work, opened.sha, {
    ledger: opened.state.ledger,
    claim: { id: "worker-one", until: new Date(Date.now() + 90_000).toISOString() },
  });
  if (!claimed.ok) throw new Error("The lease fixture could not take its claim");
  const updatedTree = spawnSync("git", ["ls-tree", "--name-only", claimed.sha], { cwd: remoteLease.work, encoding: "utf8" });
  if (updatedTree.stdout !== "state.json\nvercel.json\n") throw new Error("A ledger update dropped the Vercel branch exclusion.");
  git(remoteLease.work, ["push", "origin", `refs/heads/discovery-state:refs/heads/discovery-state`]);
  process.env.DISCOVERY_STATE_REMOTE = "origin";
  if (!confirmRemoteLease(remoteLease.work, claimed.sha, "worker-one", 25_000)) {
    throw new Error("A current remote claim was refused");
  }
  const replaced = spawnSync("git", ["commit-tree", spawnSync("git", ["rev-parse", `${claimed.sha}^{tree}`], { cwd: remoteLease.work, encoding: "utf8" }).stdout.trim(), "-p", claimed.sha, "-m", "replaced claim"], {
    cwd: remoteLease.work,
    encoding: "utf8",
    env: { ...process.env, GIT_AUTHOR_NAME: "JLD Recruit discovery", GIT_AUTHOR_EMAIL: "website@jldrecruit.co.uk", GIT_COMMITTER_NAME: "JLD Recruit discovery", GIT_COMMITTER_EMAIL: "website@jldrecruit.co.uk" },
  });
  if (replaced.status !== 0) throw new Error(replaced.stderr);
  git(remoteLease.work, ["push", "--force", "origin", `${replaced.stdout.trim()}:refs/heads/discovery-state`]);
  const stillOwned = confirmRemoteLease(remoteLease.work, claimed.sha, "worker-one", 25_000);
  delete process.env.DISCOVERY_STATE_REMOTE;
  if (stillOwned) throw new Error("A changed remote claim was still treated as owned");

  posts.length = 0;
  const started = Date.now();
  const retryOrigin = await listen((request, response) => {
    const path = request.url?.split("?")[0] ?? "/";
    if (request.method === "POST") {
      setTimeout(() => {
        respondedAt = Date.now();
        response.writeHead(429, { "retry-after": "30" });
        response.end("later");
      }, 1200);
      return;
    }
    const canonical = path === "/" ? "https://www.jldrecruit.co.uk" : `https://www.jldrecruit.co.uk${path}`;
    response.writeHead(200, { "content-type": "text/html" });
    response.end(`<link rel="canonical" href="${canonical}"><meta name="jld-release" content="${release}">`);
  });
  const retryState = await pairedState(seededLedger());
  const retryRun = await runEntry(retryState.work, retryOrigin.origin, { DISCOVERY_INDEXNOW: "on", DISCOVERY_INDEXNOW_ORIGIN: retryOrigin.origin });
  if (retryRun.status !== 0) throw new Error(retryRun.stderr || retryRun.stdout);
  const storedRetry = readDiscoveryState(retryState.work)?.state.ledger.receipts.find((item) => item.status === 429)?.nextAttemptAt;
  if (!storedRetry || Date.parse(storedRetry) < started + 30_500) {
    throw new Error(`Retry-After was stored from the run start: ${storedRetry}`);
  }
  stopServer(retryOrigin.server);

  posts.length = 0;
  const googleState = await pairedState(seededLedger());
  const googleRun = await runEntry(googleState.work, provider.origin, {
    DISCOVERY_INDEXNOW: "on",
    DISCOVERY_GOOGLE: "on",
    GOOGLE_INDEXING_SERVICE_ACCOUNT: "{",
  });
  if (googleRun.status !== 0 || !googleRun.stdout.includes("\"googleUnavailable\":true") || posts.length !== 1) {
    throw new Error(`A Google authentication failure blocked IndexNow: ${googleRun.stdout}\n${googleRun.stderr}`);
  }
  if (readDiscoveryState(googleState.work)?.state.claim) throw new Error("A completed run left the discovery claim in place");

  const postsBeforeToken = posts.length;
  const tokenState = await pairedState(seededLedger());
  const preferredToken = "synthetic-access-token-proof-value";
  const preferred = await runEntry(tokenState.work, provider.origin, {
    DISCOVERY_INDEXNOW: "on",
    DISCOVERY_GOOGLE: "on",
    DISCOVERY_GOOGLE_ORIGIN: provider.origin,
    GOOGLE_INDEXING_ACCESS_TOKEN: preferredToken,
    GOOGLE_INDEXING_SERVICE_ACCOUNT: "{",
  });
  posts.length = postsBeforeToken;
  if (preferred.status !== 0 || !preferred.stdout.includes("\"googleUnavailable\":false") || preferred.stdout.includes(preferredToken) || preferred.stderr.includes(preferredToken)) {
    throw new Error(`A short-lived token was not used ahead of a service-account key: ${preferred.stdout}\n${preferred.stderr}`);
  }

  const quiet = await runEntry(googleState.work, provider.origin, {});
  if (quiet.status !== 0 || posts.length !== 1) throw new Error("Disabled providers sent a notification");

  let setupRequests = 0;
  const setupOrigin = await listen((request, response) => {
    setupRequests += 1;
    response.statusCode = 500;
    response.end(request.url ?? "");
  });
  const setupWork = await mkdtemp(join(tmpdir(), "jld-establish-"));
  git(setupWork, ["init"]);
  const established = await runEntry(setupWork, setupOrigin.origin, {
    DISCOVERY_OPERATION: "establish",
    DISCOVERY_PUBLISH: "local",
  });
  if (established.status !== 0 || setupRequests !== 0 || !established.stdout.includes("\"sent\":false") || !established.stdout.includes("\"operation\":\"establish\"")) {
    throw new Error(`Initialising the ledger contacted a provider or failed: ${established.stdout}\n${established.stderr}`);
  }
  const establishedState = readDiscoveryState(setupWork);
  if (!establishedState?.state.ledger.baselined || establishedState.state.ledger.vacancies.length === 0) {
    throw new Error("The ledger was not established from the deployed vacancy set");
  }
  const establishedAgain = await runEntry(setupWork, setupOrigin.origin, {
    DISCOVERY_OPERATION: "establish",
    DISCOVERY_PUBLISH: "local",
  });
  if (establishedAgain.status !== 0 || setupRequests !== 0 || !establishedAgain.stdout.includes("already exists")) {
    throw new Error("A second initialisation changed an existing ledger");
  }
  const inspected = await runEntry(setupWork, setupOrigin.origin, {
    DISCOVERY_OPERATION: "inspect",
    DISCOVERY_PUBLISH: "local",
  });
  if (inspected.status !== 0 || setupRequests !== 0 || !inspected.stdout.includes("\"operation\":\"inspect\"")) {
    throw new Error(`Inspection contacted a provider or failed: ${inspected.stdout}\n${inspected.stderr}`);
  }
  const recoveryUrl = "https://www.jldrecruit.co.uk/jobs/lift-service-and-call-out-engineer-north-wales";
  const recoveryVersion = "synthetic-recovery";
  const planted = compareAndSwapDiscoveryState(setupWork, establishedState.sha, {
    ledger: {
      ...establishedState.state.ledger,
      receipts: [
        ...establishedState.state.ledger.receipts,
        {
          provider: "google-indexing",
          url: recoveryUrl,
          type: "URL_UPDATED",
          version: recoveryVersion,
          status: 401,
          outcome: "rejected",
          receivedAt: "2026-12-03T00:00:00.000Z",
        },
        {
          provider: "indexnow",
          url: recoveryUrl,
          type: "indexnow",
          version: "synthetic-kept",
          status: 200,
          outcome: "accepted",
          receivedAt: "2026-12-03T00:00:00.000Z",
        },
      ],
    },
    claim: null,
  });
  if (!planted.ok) throw new Error("The recovery fixture could not be stored");
  const recovered = await runEntry(setupWork, setupOrigin.origin, {
    DISCOVERY_OPERATION: "recover",
    DISCOVERY_PUBLISH: "local",
    DISCOVERY_RECOVER_ACTION: "retry",
    DISCOVERY_RECOVER_PROVIDER: "google-indexing",
    DISCOVERY_RECOVER_URL: recoveryUrl,
    DISCOVERY_RECOVER_VERSION: recoveryVersion,
  });
  const afterRecovery = readDiscoveryState(setupWork);
  if (recovered.status !== 0 || setupRequests !== 0 || afterRecovery?.state.ledger.receipts.some((receipt) => receipt.version === recoveryVersion)) {
    throw new Error(`Receipt recovery sent a notification or removed the wrong receipt: ${recovered.stdout}\n${recovered.stderr}`);
  }
  if (afterRecovery?.state.ledger.receipts.find((receipt) => receipt.version === "synthetic-kept")?.outcome !== "accepted") {
    throw new Error("Receipt recovery discarded an accepted receipt");
  }
  stopServer(setupOrigin.server);

  const hang = await listen(() => {});
  const hangRepo = await mkdtemp(join(tmpdir(), "jld-hang-"));
  git(hangRepo, ["init"]);
  git(hangRepo, ["remote", "add", "origin", `${hang.origin}/hang.git`]);
  process.env.DISCOVERY_STATE_REMOTE = "origin";
  process.env.DISCOVERY_GIT_TIMEOUT_MS = "500";
  const hangStarted = Date.now();
  const hung = confirmRemoteLease(hangRepo, release, "claim", 25_000);
  const elapsed = Date.now() - hangStarted;
  delete process.env.DISCOVERY_STATE_REMOTE;
  delete process.env.DISCOVERY_GIT_TIMEOUT_MS;
  if (hung || elapsed > 4_000) throw new Error("A blocked git command was not bounded");

  const authToken = "synthetic-access-token-proof-value";
  const authWork = await mkdtemp(join(tmpdir(), "jld-auth-"));
  let authRequests = 0;
  const authOrigin = await listen(() => {
    authRequests += 1;
  });
  const authenticated = await runEntry(authWork, authOrigin.origin, {
    DISCOVERY_OPERATION: "authenticate",
    GOOGLE_INDEXING_ACCESS_TOKEN: authToken,
    DISCOVERY_GOOGLE: "on",
    DISCOVERY_INDEXNOW: "on",
    INDEXNOW_KEY: "local-proof-key",
  });
  if (authenticated.status !== 0 || authRequests !== 0 || !authenticated.stdout.includes("\"operation\":\"authenticate\"") || !authenticated.stdout.includes("\"sent\":false") || !authenticated.stdout.includes("\"authenticated\":true") || authenticated.stdout.includes(authToken) || authenticated.stderr.includes(authToken) || readDiscoveryState(authWork)) {
    throw new Error(`Authentication mode contacted a provider or changed state: ${authenticated.stdout}\n${authenticated.stderr}`);
  }
  const missingToken = await runEntry(authWork, authOrigin.origin, { DISCOVERY_OPERATION: "authenticate" });
  if (missingToken.status === 0 || authRequests !== 0 || !missingToken.stdout.includes("\"authenticated\":false") || !missingToken.stdout.includes("\"sent\":false")) {
    throw new Error(`Authentication mode succeeded without a token: ${missingToken.stdout}`);
  }
  const rejectedKey = "synthetic-private-key-must-not-appear";
  const keyed = await runEntry(authWork, authOrigin.origin, {
    DISCOVERY_OPERATION: "authenticate",
    GOOGLE_INDEXING_ACCESS_TOKEN: authToken,
    GOOGLE_INDEXING_SERVICE_ACCOUNT: `{"private_key":"${rejectedKey}"}`,
  });
  if (keyed.status === 0 || authRequests !== 0 || keyed.stdout.includes(authToken) || keyed.stdout.includes(rejectedKey) || keyed.stderr.includes(rejectedKey) || !keyed.stdout.includes("\"sent\":false")) {
    throw new Error("Authentication mode accepted a service-account key or printed a credential");
  }
  const ledgerBeforeAuth = await pairedState(seededLedger());
  const ledgerSha = readDiscoveryState(ledgerBeforeAuth.work)?.sha;
  const ledgerAuth = await runEntry(ledgerBeforeAuth.work, authOrigin.origin, {
    DISCOVERY_OPERATION: "authenticate",
    GOOGLE_INDEXING_ACCESS_TOKEN: authToken,
  });
  if (ledgerAuth.status !== 0 || authRequests !== 0 || readDiscoveryState(ledgerBeforeAuth.work)?.sha !== ledgerSha) {
    throw new Error("Authentication mode changed an existing ledger");
  }
  stopServer(authOrigin.server);
  stopServer(provider.server);
  stopServer(hang.server);
  await rm(receipt.bare, { recursive: true, force: true });
  await rm(receipt.work, { recursive: true, force: true });
  await rm(remoteLease.bare, { recursive: true, force: true });
  await rm(remoteLease.work, { recursive: true, force: true });
  await rm(retryState.bare, { recursive: true, force: true });
  await rm(retryState.work, { recursive: true, force: true });
  await rm(googleState.bare, { recursive: true, force: true });
  await rm(googleState.work, { recursive: true, force: true });
  await rm(tokenState.bare, { recursive: true, force: true });
  await rm(tokenState.work, { recursive: true, force: true });
  await rm(authWork, { recursive: true, force: true });
  await rm(ledgerBeforeAuth.bare, { recursive: true, force: true });
  await rm(ledgerBeforeAuth.work, { recursive: true, force: true });
  await rm(hangRepo, { recursive: true, force: true });
}

if (process.argv[1]?.includes("discovery-entry-check")) {
  proveDiscoveryEntry().then(() => {
    console.log("Discovery entry checks passed.");
    process.exit(0);
  }).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
