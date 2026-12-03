import { createServer } from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { acknowledgementFromJson, acknowledgeDiscoveryOwnership, discoveryRetryAt, runDiscoveryCycle, vacancyDiscoveryVersion } from "../src/lib/discovery.ts";
import { emptyLedger, readLedger } from "../src/lib/discovery-ledger.ts";
import { compareAndSwapDiscoveryState, confirmRemoteLease, establishDiscoveryState, readDiscoveryState } from "../src/lib/discovery-git.ts";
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

export async function proveDiscoveryEntry() {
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
  retryOrigin.server.close();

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
  setupOrigin.server.close();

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

  provider.server.close();
  hang.server.close();
  await rm(receipt.bare, { recursive: true, force: true });
  await rm(receipt.work, { recursive: true, force: true });
  await rm(remoteLease.bare, { recursive: true, force: true });
  await rm(remoteLease.work, { recursive: true, force: true });
  await rm(retryState.bare, { recursive: true, force: true });
  await rm(retryState.work, { recursive: true, force: true });
  await rm(googleState.bare, { recursive: true, force: true });
  await rm(googleState.work, { recursive: true, force: true });
  await rm(hangRepo, { recursive: true, force: true });
}

if (process.argv[1]?.includes("discovery-entry-check")) {
  proveDiscoveryEntry().then(() => {
    console.log("Discovery entry checks passed.");
  }).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
