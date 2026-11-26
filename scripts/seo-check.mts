import { readFileSync } from "node:fs";
import { getJobs } from "../src/lib/jobs.ts";
import { getPublishedInsightArticles } from "../src/lib/insights.ts";
import { closingDateHasPassed, createFutureVacancy, getVacancyBySlug, LOCAL_EXPIRY_FIXTURE_SLUG, londonDateString } from "../src/lib/vacancies.ts";
import { parseSalaryRange, getJobPostingSchema, outwardPostcode } from "../src/lib/schema.ts";
import { deliverDiscovery, discoveryRecordForExpiry, dispatchDiscovery, indexNowBody, planDiscovery, shouldRetryDiscoveryStatus } from "../src/lib/discovery.ts";
import { closingOnForEarlyClose, closingOnForReopenedVacancy, reviewDueOn, suggestedClosingOn } from "../src/lib/vacancy-lifecycle.ts";
import { isEnquiryMockTransport } from "../src/lib/enquiry.ts";
import { jobsForLocationPage } from "../src/lib/location-jobs.ts";
import { currentLocationIsValid, isRelevantExperience } from "../src/lib/candidate-questions.ts";

const jobs = await getJobs();
const slugs = jobs.map((job) => job.slug);
const unique = new Set(slugs);

if (jobs.length !== 27 || unique.size !== 27) {
  throw new Error(`Expected 27 open jobs, found ${jobs.length}`);
}

if (jobs[0]?.slug !== "lift-service-manager-midlands") {
  throw new Error(`Unexpected first job ${jobs[0]?.slug}`);
}

if (slugs.includes("vehicle-technician-prestige-macclesfield")) {
  throw new Error("Filled Macclesfield vacancy is in the public list");
}

for (const job of jobs) {
  if (job.workPattern !== "Full time" || job.type !== "Permanent") {
    throw new Error(`${job.slug} is missing the confirmed full-time permanent terms`);
  }

  const schema = getJobPostingSchema(job);
  if (!schema || schema["@type"] !== "JobPosting") {
    throw new Error(`${job.slug} has no JobPosting`);
  }

  const hiring = schema.hiringOrganization as { name?: string; sameAs?: string };
  if (hiring.name !== "confidential" || hiring.sameAs) {
    throw new Error(`${job.slug} hiring organisation is not confidential`);
  }

  const encoded = JSON.stringify(schema);
  if (/[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}/.test(encoded)) {
    throw new Error(`${job.slug} schema contains a full postcode`);
  }
}

const midlands = jobs.find((job) => job.slug === "lift-service-manager-midlands");
const hale = jobs.find((job) => job.slug === "security-engineer-hale");
const preston = jobs.find((job) => job.slug === "hgv-technician-preston");

if (parseSalaryRange(midlands?.salary ?? "")?.kind !== "min") {
  throw new Error("Midlands salary must stay minimum-only");
}
if (parseSalaryRange(hale?.salary ?? "")?.kind !== "max") {
  throw new Error("Hale salary must stay maximum-only");
}
if (parseSalaryRange(preston?.salary ?? "") !== null) {
  throw new Error("Preston approximate pay must stay out of base salary");
}
if (parseSalaryRange("£50,000+")?.kind !== "min") {
  throw new Error("A plus salary must not become an exact figure");
}

if (closingDateHasPassed("2026-11-26", "2026-11-26")) {
  throw new Error("The closing day itself must remain open");
}
if (!closingDateHasPassed("2026-11-26", "2026-11-27")) {
  throw new Error("The day after the closing date must be closed");
}
if (londonDateString(new Date("2026-07-15T23:30:00Z")) !== "2026-07-16") {
  throw new Error("UK summer time must move the calendar date after 00:30 BST");
}
if (londonDateString(new Date("2026-01-15T23:30:00Z")) !== "2026-01-15") {
  throw new Error("GMT must keep the same calendar date at 23:30");
}

const publishedInsights = getPublishedInsightArticles().map((article) => article.slug);
for (const slug of [
  "lift-engineer-salary-guide-2026",
  "fire-security-engineer-salary-guide-2026",
  "vehicle-technician-salary-guide-2026",
  "why-lift-engineers-are-difficult-to-recruit",
  "how-to-recruit-fire-security-engineers",
  "why-refrigeration-engineers-are-in-short-supply",
]) {
  if (!publishedInsights.includes(slug)) {
    throw new Error(`${slug} should be published`);
  }
}

for (const slug of [
  "refrigeration-engineer-salary-guide-2026",
  "gate-engineer-salary-guide-2026",
  "hgv-technician-salary-guide-2026",
]) {
  if (!publishedInsights.includes(slug)) {
    throw new Error(`${slug} should be published`);
  }
}

if (suggestedClosingOn("2026-11-12") !== "2027-03-12") {
  throw new Error("A 120-day closing suggestion is wrong");
}
const futureVacancy = createFutureVacancy({
  id: "jld-test-only",
  displayOrder: 999,
  slug: "synthetic-future-role",
  title: "Synthetic role",
  sector: "Test",
  location: "Test town",
  summary: "Synthetic vacancy used only by the regression check.",
  overview: ["This record is not published."],
  responsibilities: ["Stay out of the public site."],
  requirements: ["Do not publish this record."],
  seoTitle: "Synthetic role",
  metaDescription: "Not for publication.",
  approvalNotes: ["Regression fixture."],
  publishedOn: "2026-11-26",
});
if (futureVacancy.closingOn !== "2027-03-26" || futureVacancy.status !== "open") {
  throw new Error("A new vacancy did not receive the 120-day closing date");
}
if ("useStandardClosingWindow" in futureVacancy) {
  throw new Error("The internal closing-window flag leaked onto the vacancy");
}
if (isEnquiryMockTransport()) {
  throw new Error("Mock mail must stay off unless the preview sets it explicitly");
}
if (jobs.some((job) => job.closingDate)) {
  throw new Error("Existing vacancies must not receive an automatic closing date");
}

if (outwardPostcode("PL5") !== "PL5" || outwardPostcode("PL1 1AA") !== undefined) {
  throw new Error("Outward postcode handling is unsafe");
}

const devonJobs = jobsForLocationPage(
  { role: "Vehicle Technician", location: "Devon", region: "the South West" },
  jobs
);
if (!devonJobs.some((job) => job.slug === "vehicle-technician-mot-barnstaple")) {
  throw new Error("Devon should link to the Barnstaple vehicle vacancy");
}

const plan = planDiscovery(
  [
    {
      path: "/jobs/lift-service-manager-midlands",
      kind: "job",
      action: "updated",
      version: "open",
    },
    {
      path: "/jobs/lift-service-manager-midlands",
      kind: "job",
      action: "updated",
      version: "open",
    },
    {
      path: "/insights/hgv-technician-salary-guide-2026",
      kind: "page",
      action: "updated",
      version: "published",
    },
  ],
  {
    "/jobs/lift-service-manager-midlands": { status: 200, noindex: false, hasJobPosting: true },
  }
);
if (plan.sent !== false || plan.mode !== "disabled" || plan.indexingApi.length !== 1) {
  throw new Error("Discovery must stay disabled and deduped");
}
if ((await deliverDiscovery()).attempted !== 0) {
  throw new Error("Discovery delivery attempted a send");
}
if (!shouldRetryDiscoveryStatus(429) || shouldRetryDiscoveryStatus(200)) {
  throw new Error("Retry policy is wrong");
}

if (!currentLocationIsValid("Plymouth") || currentLocationIsValid("Not applicable") || !isRelevantExperience("3 to 5 years")) {
  throw new Error("Candidate location or experience validation changed");
}

if (plan.indexNow.urlList.some((url) => !url.startsWith("https://www.jldrecruit.co.uk/"))) {
  throw new Error("Discovery plan included a non-canonical URL");
}
if (process.env.VACANCY_EXPIRY_FIXTURE || process.env.VACANCY_CLOCK || process.env.DISCOVERY_SEND) {
  throw new Error("Local fixture or discovery switches must stay unset for the normal check");
}
if (getVacancyBySlug(LOCAL_EXPIRY_FIXTURE_SLUG)) {
  throw new Error("The expiry fixture is visible without its local switch");
}

const lock = JSON.parse(readFileSync(new URL("../package-lock.json", import.meta.url), "utf8")) as {
  packages: Record<string, { version?: string }>;
};
for (const [name, version] of [
  ["next", "15.5.29"],
  ["nanoid", "3.3.20"],
  ["postcss", "8.5.33"],
  ["sharp", "0.35.5"],
  ["source-map-js", "1.2.4"],
]) {
  if (lock.packages[`node_modules/${name}`]?.version !== version) {
    throw new Error(`${name} is not pinned to the patched version ${version}`);
  }
}

const gate = getPublishedInsightArticles().find((article) => article.slug === "gate-engineer-salary-guide-2026");
if (!JSON.stringify(gate).includes("not the pay for vehicle gates")) {
  throw new Error("The gate guide must not present the pedestrian-door figure as gate pay");
}
if (closingOnForEarlyClose("2026-11-26") !== "2026-11-25") {
  throw new Error("Early closure did not move the deadline to the previous day");
}
if (closingOnForReopenedVacancy("2026-11-26") !== "2027-03-26") {
  throw new Error("Reopening did not apply a fresh 120-day window");
}
if (reviewDueOn("2026-11-12") !== "2026-12-12") {
  throw new Error("The 30-day review date is wrong");
}
if (discoveryRecordForExpiry("lift-service-manager-midlands", undefined, "2026-11-27") !== null) {
  throw new Error("A vacancy without a deadline must not emit an expiry event");
}
const expiry = discoveryRecordForExpiry("synthetic-expiry-fixture", "2026-11-26", "2026-11-27");
if (expiry?.action !== "deleted" || expiry.version !== "expired-2026-11-26") {
  throw new Error("An expired vacancy did not create a removal event");
}

let transportCalls = 0;
const blocked = await dispatchDiscovery(plan, async () => {
  transportCalls += 1;
  return { status: 200 };
}, { approved: false, indexNowKey: "local-proof-key" });
if (blocked.attempted !== 0 || transportCalls !== 0) {
  throw new Error("A disabled discovery dispatch called its transport");
}
const originalFetch = globalThis.fetch;
let fetchCalls = 0;
globalThis.fetch = (async () => {
  fetchCalls += 1;
  return new Response(null, { status: 599 });
}) as typeof fetch;
try {
  await deliverDiscovery();
  if (fetchCalls !== 0) throw new Error("The website discovery entry point called fetch");
} finally {
  globalThis.fetch = originalFetch;
}
const sent = await dispatchDiscovery(
  planDiscovery([expiry], { "/jobs/synthetic-expiry-fixture": { status: 200, noindex: true, hasJobPosting: false } }),
  async () => ({ status: transportCalls++ === 0 ? 500 : 200 }),
  { approved: true, indexNowKey: "local-proof-key", sleep: async () => {}, maxAttempts: 3 }
);
if (!sent.sent || sent.attempted < 2) {
  throw new Error("The mocked discovery sender did not retry a failed notification");
}
let rejected = false;
try {
  indexNowBody(
    { ...plan, indexNow: { ...plan.indexNow, urlList: ["https://evil.example/jobs"] } },
    "local-proof-key"
  );
} catch {
  rejected = true;
}
if (!rejected) throw new Error("Discovery accepted a non-canonical URL");

console.log(`SEO checks passed: ${jobs.length} jobs, ${publishedInsights.length} published insights.`);
