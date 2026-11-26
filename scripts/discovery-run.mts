import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { getVacancies, londonDateString } from "../src/lib/vacancies.ts";
import { writeLedger } from "../src/lib/discovery-ledger.ts";
import {
  compareAndSwapDiscoveryState,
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

const repo = process.env.DISCOVERY_STATE_REPO;
if (!repo) {
  console.log("Discovery state repository is not set. Nothing was sent.");
  process.exit(0);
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

const claim = { id: randomUUID(), until: new Date(now.getTime() + 120_000).toISOString() };
const claimed = compareAndSwapDiscoveryState(repo, current.sha, { ledger: current.state.ledger, claim });
if (!claimed.ok) {
  console.log("Another discovery run updated the state first. Nothing was sent.");
  process.exit(1);
}

const directory = await mkdtemp(join(tmpdir(), "jld-discovery-"));
const ledgerPath = join(directory, "ledger.json");
await writeLedger(ledgerPath, current.state.ledger);

const indexNowKey = process.env.INDEXNOW_KEY;
const googleToken = googleIndexingEnabled()
  ? process.env.GOOGLE_INDEXING_SERVICE_ACCOUNT
    ? await googleAccessTokenFromServiceAccount(process.env.GOOGLE_INDEXING_SERVICE_ACCOUNT)
    : process.env.GOOGLE_INDEXING_ACCESS_TOKEN
  : undefined;
const allowSend = indexNowEnabled() || googleIndexingEnabled();

try {
  const cycle = await runDiscoveryCycle({
    vacancies: getVacancies(),
    today: londonDateString(),
    ledger: current.state.ledger,
    ledgerPath,
    allowSend,
    fetchLive: fetchCanonicalLive,
    indexNow: indexNowEnabled() && indexNowKey ? createIndexNowTransport() : undefined,
    google: googleIndexingEnabled() && googleToken ? createGoogleIndexingTransport(googleToken) : undefined,
    indexNowKey,
    now: now.toISOString(),
  });
  const saved = compareAndSwapDiscoveryState(repo, claimed.sha, { ledger: cycle.ledger, claim: null });
  console.log(JSON.stringify({
    baselined: cycle.baselined,
    planned: cycle.plan.indexNow.urlList.length,
    attempted: cycle.attempted,
    sent: cycle.sent,
    persisted: saved.ok,
  }));
  if (!saved.ok) {
    console.log("The provider result could not be persisted. Recover from the claim before running again.");
    process.exit(1);
  }
} finally {
  await rm(directory, { recursive: true, force: true });
}
