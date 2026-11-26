import { spawnSync } from "node:child_process";
import type { DiscoveryLedger } from "@/lib/discovery-ledger";

export const DISCOVERY_STATE_REF = "refs/heads/discovery-state";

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

function git(repo: string, args: string[], input?: string) {
  return spawnSync("git", args, {
    cwd: repo,
    input,
    encoding: "utf8",
    env: { ...process.env, ...gitIdentity },
  });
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

function writeCommit(repo: string, state: DiscoveryGitState, parent: string | null) {
  const blob = git(repo, ["hash-object", "-w", "--stdin"], `${JSON.stringify(state)}\n`);
  if (blob.status !== 0) throw new Error("The discovery state could not be stored.");
  const tree = git(repo, ["mktree"], `100644 blob ${blob.stdout.trim()}\tstate.json\n`);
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

/** Only one writer can move the branch from expectedSha to the new commit. */
export function compareAndSwapDiscoveryState(repo: string, expectedSha: string, state: DiscoveryGitState) {
  const sha = writeCommit(repo, state, expectedSha);
  const update = git(repo, ["update-ref", DISCOVERY_STATE_REF, sha, expectedSha]);
  return { ok: update.status === 0, sha };
}
