const CANONICAL_ORIGIN = "https://www.jldrecruit.co.uk";

export type DiscoveryAction = "updated" | "deleted";

export type DiscoveryRecord = {
  path: string;
  kind: "job" | "page";
  action: DiscoveryAction;
};

export type DiscoveryPlan = {
  mode: "disabled";
  indexNow: string[];
  indexingApi: { url: string; action: DiscoveryAction }[];
  sent: false;
};

function canonicalUrl(path: string) {
  if (!path.startsWith("/") || path.startsWith("//")) {
    throw new Error("Discovery records must use a site path.");
  }

  return `${CANONICAL_ORIGIN}${path}`;
}

export function planDiscovery(records: DiscoveryRecord[]): DiscoveryPlan {
  const indexNow = [
    ...new Set(
      records
        .filter((record) => record.action === "updated" || record.action === "deleted")
        .map((record) => canonicalUrl(record.path))
    ),
  ];
  const indexingApi = records
    .filter((record) => record.kind === "job" && record.path.startsWith("/jobs/"))
    .map((record) => ({
      url: canonicalUrl(record.path),
      action: record.action,
    }));

  return {
    mode: "disabled",
    indexNow,
    indexingApi,
    sent: false,
  };
}
