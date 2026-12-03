import { spawnSync } from "node:child_process";
import type { DiscoveryLedger } from "@/lib/discovery-ledger";

export const DISCOVERY_STATE_REF = "refs/heads/discovery-state";

/**
 * Vercel reads this file from the commit it is asked to deploy. The ledger
 * branch has no website, so the exclusion has to travel with every new
 * ledger commit. The next commit replaces the whole tree.
 */
export const DISCOVERY_VERCEL_CONFIG = '{"git":{"deploymentEnabled":{"discovery-state":false}}}\n';

export type DiscoveryGitState = {
  ledger: DiscoveryLedger;
  claim: { id: string; until: string } | null;
};

const gitIdentity = {
  GIT_AUTHOR_NAME: "JLD Recruit discovery",
  GIT_AUTHOR_EMAIL: "website@jldrecruit.co.uk",
  GIT_COMMITTER_NAME: "JLD Recruit discovery",
  GIT_COMMITTER_EMAIL: "website@jldrecruit.co.uk",
};

function gitTimeoutMs() {
  const configured = Number(process.env.DISCOVERY_GIT_TIMEOUT_MS);
  if (Number.isInteger(configured) && configured >= 200 && configured <= 20_000) return configured;
  return 15_000;
}

function git(repo: string, args: string[], input?: string) {
  const token = process.env.DISCOVERY_STATE_TOKEN?.trim();
  const networked = args.some((arg) => arg === "ls-remote" || arg === "push" || arg === "fetch");
  const command = token && networked ? ["-c", `http.extraheader=AUTHORIZATION: bearer ${token}`, ...args] : args;
  return spawnSync("git", command, {
    cwd: repo,
    input,
    encoding: "utf8",
    timeout: gitTimeoutMs(),
    env: { ...process.env, ...gitIdentity },
  });
}

/** The shared branch tip. A local ref is not evidence of this tip. */
export function remoteDiscoverySha(repo: string, remote: string) {
  const result = git(repo, ["ls-remote", "--heads", remote, "discovery-state"]);
  if (result.status !== 0 || !result.stdout) return null;
  const line = result.stdout.split("\n").find((item) => item.endsWith("refs/heads/discovery-state"));
  const sha = line?.split(/\s+/)[0] ?? "";
  return /^[0-9a-f]{40}$/.test(sha) ? sha : null;
}

/**
 * The worker may dispatch only while the shared tip is still the commit it owns
 * and the claim has time left for one bounded call and its receipt.
 */
export function confirmRemoteLease(
  repo: string,
  ownedSha: string,
  claimId: string,
  minimumRemainingMs: number,
  now = Date.now()
) {
  const entered = Date.now();
  const remoteName = process.env.DISCOVERY_STATE_REMOTE?.trim();
  const sha = remoteName ? remoteDiscoverySha(repo, remoteName) : readDiscoveryState(repo)?.sha;
  if (!sha || sha !== ownedSha) return false;
  const file = git(repo, ["show", `${sha}:state.json`]);
  if (file.status !== 0 || !file.stdout) return false;
  let state: DiscoveryGitState;
  try {
    state = JSON.parse(file.stdout) as DiscoveryGitState;
  } catch {
    return false;
  }
  if (!state.claim || state.claim.id !== claimId) return false;
  const elapsed = Date.now() - entered;
  return Date.parse(state.claim.until) - (now + elapsed) >= minimumRemainingMs;
}

export function pushDiscoveryState(repo: string, expectedSha: string) {
  const remote = process.env.DISCOVERY_STATE_REMOTE?.trim() || "origin";
  const pushed = git(repo, [
    "push",
    `--force-with-lease=refs/heads/discovery-state:${expectedSha}`,
    remote,
    "refs/heads/discovery-state:refs/heads/discovery-state",
  ]);
  return pushed.status === 0;
}

export function readDiscoveryState(repo: string): { sha: string; state: DiscoveryGitState } | null {
  const rev = git(repo, ["rev-parse", "--verify", "--quiet", DISCOVERY_STATE_REF]);
  if (rev.status !== 0) return null;
  const sha = rev.stdout.trim();
  const file = git(repo, ["show", `${sha}:state.json`]);
  if (file.status !== 0) throw new Error("The discovery state branch does not contain state.json.");
  const state = JSON.parse(file.stdout) as DiscoveryGitState;
  if (!state?.ledger?.baselined) throw new Error("The discovery state branch is not an established ledger.");
  return { sha, state };
}

function storedBlob(repo: string, content: string) {
  const blob = git(repo, ["hash-object", "-w", "--stdin"], content);
  const sha = blob.stdout?.trim() ?? "";
  if (blob.status !== 0 || !/^[0-9a-f]{40}$/.test(sha)) throw new Error("The discovery state could not be stored.");
  return sha;
}

function writeCommit(repo: string, state: DiscoveryGitState, parent: string | null) {
  const stateBlob = storedBlob(repo, `${JSON.stringify(state)}\n`);
  const configBlob = storedBlob(repo, DISCOVERY_VERCEL_CONFIG);
  const tree = git(
    repo,
    ["mktree"],
    `100644 blob ${stateBlob}\tstate.json\n100644 blob ${configBlob}\tvercel.json\n`,
  );
  if (tree.status !== 0) throw new Error("The discovery state tree could not be stored.");
  const commitArgs = ["commit-tree", tree.stdout.trim(), "-m", "discovery state"];
  if (parent) commitArgs.push("-p", parent);
  const commit = git(repo, commitArgs);
  if (commit.status !== 0) throw new Error("The discovery state commit could not be stored.");
  return commit.stdout.trim();
}

export function establishDiscoveryState(repo: string, ledger: DiscoveryLedger) {
  if (readDiscoveryState(repo)) throw new Error("Discovery state already exists.");
  const sha = writeCommit(repo, { ledger, claim: null }, null);
  const created = git(repo, ["update-ref", DISCOVERY_STATE_REF, sha]);
  if (created.status !== 0) throw new Error("Discovery state could not be created.");
  return sha;
}

/** First publication of a branch that the remote does not have yet. */
export function publishNewDiscoveryState(repo: string) {
  const remote = process.env.DISCOVERY_STATE_REMOTE?.trim() || "origin";
  const pushed = git(repo, ["push", remote, "refs/heads/discovery-state:refs/heads/discovery-state"]);
  return pushed.status === 0;
}

/** Only one writer can move the branch from expectedSha to the new commit. */
export function compareAndSwapDiscoveryState(repo: string, expectedSha: string, state: DiscoveryGitState) {
  const sha = writeCommit(repo, state, expectedSha);
  const update = git(repo, ["update-ref", DISCOVERY_STATE_REF, sha, expectedSha]);
  return { ok: update.status === 0, sha };
}
