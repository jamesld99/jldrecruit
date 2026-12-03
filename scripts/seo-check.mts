import { readdirSync, readFileSync } from "node:fs";
import { getJobs } from "../src/lib/jobs.ts";
import { getPublishedInsightArticles } from "../src/lib/insights.ts";
import { closingDateHasPassed, createFutureVacancy, getVacancies, getVacancyBySlug, LOCAL_EXPIRY_FIXTURE_SLUG, londonDateString, londonValidThrough } from "../src/lib/vacancies.ts";
import { parseSalaryRange, getJobPostingSchema, outwardPostcode } from "../src/lib/schema.ts";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { clearDiscoveryMemory, createGoogleIndexingTransport, createIndexNowTransport, deliverDiscovery, discoveryRecordForExpiry, dispatchDiscovery, googleAccessTokenFromServiceAccount, googleIndexingEnabled, indexingOperation, indexNowBody, indexNowEnabled, initialSubmissionVersion, parseLiveDocument, planDiscovery, reconcileReceipts, recordsFromVacancies, recoverDiscoveryReceipt, rollbackReceipts, runDiscoveryCycle, shouldRetryDiscoveryStatus, vacancyDiscoveryVersion, initialSubmissionCandidates } from "../src/lib/discovery.ts";
import { createMetadata } from "../src/lib/metadata.ts";
import { emptyLedger, readLedger, writeLedger } from "../src/lib/discovery-ledger.ts";
import { compareAndSwapDiscoveryState, establishDiscoveryState, readDiscoveryState } from "../src/lib/discovery-git.ts";
import { closingOnForEarlyClose, closingOnForReopenedVacancy, reviewDueOn, suggestedClosingOn } from "../src/lib/vacancy-lifecycle.ts";
import { isEnquiryMockTransport, isHostingVariable, localDevelopmentAuthorised, localQaAuthorised, localRequestAuthority, localRequestAuthorityValues, loopbackListenerConfirmed, recordListeningAddress, resetListeningAddresses, reviewFixtureEnabled, reviewsFetchEnabled, setFixtureAuthorityForTests } from "../src/lib/enquiry.ts";
import { phoneFieldPattern } from "../src/lib/form-patterns.ts";
import { recruitmentPages } from "../src/lib/recruitment-pages.ts";
import { enquiryResponse, sendEnquiryEmail } from "../src/lib/enquiry-server.ts";
import { locationPages } from "../src/lib/location-pages.ts";
import { jobsForLocationPage, vacancyGroup, vacancyIsInArea } from "../src/lib/location-jobs.ts";
import { currentLocationIsValid, isRelevantExperience } from "../src/lib/candidate-questions.ts";
import { assertPublishedMetadata } from "./meta-audit.mts";

const originalEnvironment = new Map(Object.entries(process.env));

function hostingNames() {
  return Object.keys(process.env).filter((name) => isHostingVariable(name));
}

function useEnvironment(values: Record<string, string | undefined>) {
  const names = new Set([...Object.keys(values), ...hostingNames(), "JLD_LOCAL_QA", "JLD_QA_BIND"]);
  const saved = new Map<string, string | undefined>();
  for (const name of names) saved.set(name, process.env[name]);
  for (const [name, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  return () => {
    for (const [name, value] of saved) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  };
}

function withoutHosting(): Record<string, undefined> {
  return Object.fromEntries(hostingNames().map((name) => [name, undefined]));
}

const jobs = await getJobs();
const slugs = jobs.map((job) => job.slug);
const unique = new Set(slugs);

if (unique.size !== slugs.length) {
  throw new Error("Public vacancies include a duplicate slug");
}
const midlandsVacancy = getVacancyBySlug("lift-service-manager-midlands");
if (
  !midlandsVacancy ||
  midlandsVacancy.status !== "closed" ||
  midlandsVacancy.salary !== "From £50,000" ||
  midlandsVacancy.closingOn ||
  slugs.includes(midlandsVacancy.slug)
) {
  throw new Error("The Midlands vacancy must stay closed, at its advertised salary, without an invented closing date");
}

for (const vacancy of getVacancies()) {
  if (vacancy.status !== "open" && slugs.includes(vacancy.slug)) {
    throw new Error(`${vacancy.slug} is listed while its status is ${vacancy.status}`);
  }
}

for (const job of jobs) {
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

  if (job.workPattern === "Full time" && schema.employmentType !== "FULL_TIME") {
    throw new Error(`${job.slug} says full time but the structured data does not`);
  }
  if (job.workPattern !== "Full time" && schema.employmentType === "FULL_TIME") {
    throw new Error(`${job.slug} structured data says full time when the advert does not`);
  }

  const places = (Array.isArray(schema.jobLocation) ? schema.jobLocation : [schema.jobLocation]) as {
    address?: { addressLocality?: string; addressRegion?: string; streetAddress?: string; postalCode?: string };
  }[];
  const coverageLabel =
    job.location === "Midlands and M6 corridor" ||
    job.location === "North Wales and North West England" ||
    job.location === "North West England"
      ? job.location
      : "";
  const workplaceRegions: Record<string, string> =
    job.location === "Liverpool, Manchester and Stoke-on-Trent region"
      ? {
          Liverpool: "Merseyside",
          Manchester: "Greater Manchester",
          "Stoke-on-Trent": "Staffordshire",
        }
      : {};
  for (const place of places) {
    if (place.address?.streetAddress || place.address?.postalCode) {
      throw new Error(`${job.slug} schema publishes a street or postcode`);
    }
    if (coverageLabel) {
      if (place.address?.addressLocality || place.address?.addressRegion !== coverageLabel) {
        throw new Error(`${job.slug} coverage was narrowed to a town or county`);
      }
      continue;
    }
    if (Object.keys(workplaceRegions).length > 0) {
      const locality = place.address?.addressLocality ?? "";
      if (workplaceRegions[locality] !== place.address?.addressRegion) {
        throw new Error(`${job.slug} does not keep ${locality || "a workplace"} in its own county`);
      }
      continue;
    }
    if (job.region && place.address?.addressRegion !== job.region) {
      throw new Error(`${job.slug} does not use the region named on the advert`);
    }
    if (!job.region && place.address?.addressRegion) {
      throw new Error(`${job.slug} has a region the advert does not name`);
    }
  }
  if (job.slug === "lift-installation-engineer-liverpool-manchester-stoke") {
    const towns = places.map((place) => place.address?.addressLocality).sort().join(", ");
    if (towns !== "Liverpool, Manchester, Stoke-on-Trent") {
      throw new Error("The three-town lift advert lost a named workplace");
    }
  }
  if (
    job.slug === "fire-security-engineer-manchester" &&
    (places[0]?.address?.addressLocality !== "Manchester" || places[0]?.address?.addressRegion !== "Greater Manchester")
  ) {
    throw new Error("The Manchester advert must keep the city and Greater Manchester");
  }
  if (schema.baseSalary) {
    const salary = schema.baseSalary as {
      "@type"?: string;
      currency?: string;
      value?: { "@type"?: string; unitText?: string };
    };
    if (
      salary["@type"] !== "MonetaryAmount" ||
      salary.currency !== "GBP" ||
      salary.value?.["@type"] !== "QuantitativeValue" ||
      !["HOUR", "DAY", "WEEK", "MONTH", "YEAR"].includes(salary.value.unitText ?? "")
    ) {
      throw new Error(`${job.slug} salary is not in Google's supported format`);
    }
  }
  if (job.slug === "hgv-technician-preston" && schema.baseSalary) {
    throw new Error("The approximate Preston hourly rate must not become an exact salary");
  }
  if (job.salary === "£40,000 to £45,000") {
    const value = (schema.baseSalary as { value?: { minValue?: number; maxValue?: number } } | undefined)?.value;
    if (value?.minValue !== 40000 || value.maxValue !== 45000) {
      throw new Error("A stated salary range must keep both figures");
    }
  }
}

if (parseSalaryRange("From £50,000")?.kind !== "min") {
  throw new Error("A from salary must stay minimum-only");
}
if (parseSalaryRange("Up to £45,000")?.kind !== "max") {
  throw new Error("An up-to salary must stay maximum-only");
}
if (parseSalaryRange("Approximately £24.60 per hour") !== null) {
  throw new Error("Approximate pay must stay out of base salary");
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

const publishedInsights = getPublishedInsightArticles();
for (const article of publishedInsights) {
  const text = JSON.stringify(article);
  if (article.planned || !article.sections?.length || /coming soon/i.test(text)) {
    throw new Error(`${article.slug} is not a finished public article`);
  }
}

if (suggestedClosingOn("2026-11-12") !== "2027-03-12") {
  throw new Error("A 120-day closing suggestion is wrong");
}
if (
  getVacancies().some(
    (vacancy) =>
      vacancy.publishedOn === "2026-11-12" && vacancy.closingOn === suggestedClosingOn("2026-11-12")
  )
) {
  throw new Error("A published November vacancy was given the automatic 120-day closing date");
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

if (outwardPostcode("PL5") !== "PL5" || outwardPostcode("PL1 1AA") !== undefined) {
  throw new Error("Outward postcode handling is unsafe");
}

const devonJobs = jobsForLocationPage(
  { role: "Vehicle Technician", location: "Devon", region: "the South West" },
  jobs
);
if (
  slugs.includes("vehicle-technician-mot-barnstaple") &&
  !devonJobs.some((job) => job.slug === "vehicle-technician-mot-barnstaple")
) {
  throw new Error("Devon should link to the Barnstaple vehicle vacancy while that vacancy is open");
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
    "/jobs/lift-service-manager-midlands": { status: 200, noindex: false, hasJobPosting: true, canonicalOk: true, robotsBlocked: false },
    "/insights/hgv-technician-salary-guide-2026": { status: 200, noindex: false, hasJobPosting: false, canonicalOk: true, robotsBlocked: false },
  }
);
const temporaryRemoval = planDiscovery(
  [{ path: "/jobs/synthetic-expiry-fixture", kind: "job", action: "deleted", version: "expired-2026-11-26" }],
  { "/jobs/synthetic-expiry-fixture": { status: 503, noindex: true, hasJobPosting: false, canonicalOk: false, robotsBlocked: false } }
);
if (temporaryRemoval.indexingApi.length !== 0 || temporaryRemoval.indexNow.urlList.length !== 0) {
  throw new Error("A temporary server response was treated as a removed vacancy");
}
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
if (
  process.env.VACANCY_EXPIRY_FIXTURE ||
  process.env.VACANCY_CLOCK ||
  process.env.DISCOVERY_SEND ||
  process.env.DISCOVERY_INDEXNOW ||
  process.env.DISCOVERY_GOOGLE
) {
  throw new Error("Local fixture or discovery switches must stay unset for the normal check");
}
if (getVacancyBySlug(LOCAL_EXPIRY_FIXTURE_SLUG)) {
  throw new Error("The expiry fixture is visible without its local switch");
}

function versionAtLeast(actual: string | undefined, minimum: string) {
  if (!actual) return false;
  const parts = (value: string) => value.split(".").map((part) => Number.parseInt(part, 10) || 0);
  const left = parts(actual);
  const right = parts(minimum);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const a = left[index] ?? 0;
    const b = right[index] ?? 0;
    if (a !== b) return a > b;
  }
  return true;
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
  ["js-yaml", "4.3.2"],
]) {
  if (!versionAtLeast(lock.packages[`node_modules/${name}`]?.version, version)) {
    throw new Error(`${name} is older than the patched version ${version}`);
  }
}

const minimatchVersions = Object.entries(lock.packages)
  .filter(([packagePath]) => packagePath.endsWith("node_modules/minimatch"))
  .map(([, pkg]) => pkg.version);
for (const version of minimatchVersions) {
  if (version && versionAtLeast(version, "7.0.0") && !versionAtLeast(version, "11.0.1")) {
    throw new Error(`minimatch ${version} is inside the glob amplification advisory`);
  }
}

const gate = publishedInsights.find((article) => article.slug === "gate-engineer-salary-guide-2026");
if (gate && gate.sourceScope?.pedestrianDoorPayIsNotGateEngineerPay !== true) {
  throw new Error("The gate guide must keep pedestrian-door pay separate from gate engineer pay");
}
for (const article of publishedInsights) {
  if (!article.references?.length || !article.relatedLinks?.length) {
    throw new Error(`${article.slug} needs a source link and a related page link`);
  }
}
try {
  createFutureVacancy({
    id: "jld-invalid",
    displayOrder: 1001,
    slug: "synthetic-missing-date",
    title: "Synthetic role",
    sector: "Test",
    location: "Test town",
    summary: "Not published.",
    overview: ["Not published."],
    responsibilities: ["Not published."],
    requirements: ["Not published."],
    seoTitle: "Synthetic role",
    metaDescription: "Not for publication.",
    approvalNotes: ["Regression fixture."],
  });
  throw new Error("A new vacancy was created without a publication date");
} catch (error) {
  if (!(error instanceof Error) || !error.message.includes("confirmed publication date")) throw error;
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
  planDiscovery([expiry], { "/jobs/synthetic-expiry-fixture": { status: 200, noindex: true, hasJobPosting: false, canonicalOk: true, robotsBlocked: false } }),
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

clearDiscoveryMemory();
let delivered = 0;
const restoreLocalDelivery = useEnvironment({ ...withoutHosting(), JLD_LOCAL_QA: "authorised", JLD_QA_BIND: "127.0.0.1" });
try {
  const throughEntry = await deliverDiscovery(plan, {
    approved: true,
    indexNowKey: "local-proof-key",
    sleep: async () => {},
    transport: async (request) => {
      delivered += 1;
      if (!request.endpoint.startsWith("https://api.indexnow.org/") && !request.endpoint.startsWith("https://indexing.googleapis.com/")) {
        throw new Error("Discovery used an unexpected endpoint");
      }
      return { status: 200 };
    },
  });
  if (!throughEntry.sent || delivered < 2) {
    throw new Error("The discovery entry point did not run the mocked IndexNow and Indexing API path");
  }
  const repeat = await deliverDiscovery(plan, {
    approved: true,
    indexNowKey: "local-proof-key",
    sleep: async () => {},
    transport: async () => {
      delivered += 1;
      return { status: 200 };
    },
  });
  if (repeat.attempted !== 0) {
    throw new Error("Discovery sent the same notification twice");
  }
} finally {
  restoreLocalDelivery();
}

if (locationPages.some((page) => page.overview.some((paragraph) => /has no office/i.test(paragraph)))) {
  throw new Error("A location page still says JLD Recruit has no office there");
}
if (!locationPages.some((page) => page.slug === "hgv-recruitment-glasgow")) {
  throw new Error("The Glasgow HGV page is missing");
}

const restoreLocalFixtures = useEnvironment({
  ...withoutHosting(),
  JLD_LOCAL_QA: "authorised",
  JLD_QA_BIND: "127.0.0.1",
  REVIEWS_FIXTURE: "local",
  ENQUIRY_TRANSPORT: "mock",
  VACANCY_EXPIRY_FIXTURE: "local",
  VACANCY_CLOCK: "1999-01-01",
});
try {
  recordListeningAddress("127.0.0.1");
  setFixtureAuthorityForTests(true);
  if (!loopbackListenerConfirmed()) throw new Error("A loopback listener was not recognised");
  if (!reviewFixtureEnabled() || !isEnquiryMockTransport()) throw new Error("The local review fixture did not load");
  if (!getVacancyBySlug(LOCAL_EXPIRY_FIXTURE_SLUG)) throw new Error("The local expiry fixture did not load");
  if (londonDateString() !== "1999-01-01") throw new Error("The local vacancy clock did not load");
  if (!localQaAuthorised()) throw new Error("Explicit local QA was not recognised");
  setFixtureAuthorityForTests(false);
  if (reviewFixtureEnabled() || getVacancyBySlug(LOCAL_EXPIRY_FIXTURE_SLUG) || londonDateString() === "1999-01-01") {
    throw new Error("A public-looking request still rendered a local fixture");
  }
  setFixtureAuthorityForTests(true);
  resetListeningAddresses();
  recordListeningAddress("0.0.0.0");
  if (loopbackListenerConfirmed() || reviewFixtureEnabled() || isEnquiryMockTransport() || getVacancyBySlug(LOCAL_EXPIRY_FIXTURE_SLUG)) {
    throw new Error("A wildcard listener still exposed a local fixture");
  }
  resetListeningAddresses();
  recordListeningAddress("127.0.0.1");

  const hostedIndicators = {
    VERCEL: "1",
    VERCEL_ENV: "production",
    VERCEL_URL: "jldrecruit.vercel.app",
    VERCEL_REGION: "lhr1",
    NOW_REGION: "lhr1",
    VERCEL_TARGET_ENV: "production",
  };
  for (const [name, value] of Object.entries(hostedIndicators)) {
    const restoreIndicator = useEnvironment({
      ...withoutHosting(),
      JLD_LOCAL_QA: "authorised",
      NODE_ENV: "development",
      REVIEWS_FIXTURE: "local",
      ENQUIRY_TRANSPORT: "mock",
      VACANCY_EXPIRY_FIXTURE: "local",
      VACANCY_CLOCK: "1999-01-01",
      [name]: value,
    });
    try {
      if (isEnquiryMockTransport() || reviewFixtureEnabled() || localDevelopmentAuthorised() || localQaAuthorised()) {
        throw new Error(`${name} was treated as a local process`);
      }
      if (getVacancyBySlug(LOCAL_EXPIRY_FIXTURE_SLUG)) throw new Error(`The expiry fixture loaded when ${name} was set`);
      if (londonDateString() === "1999-01-01") throw new Error(`The vacancy clock ran when ${name} was set`);
    } finally {
      restoreIndicator();
    }
  }

  const restoreConflict = useEnvironment({
    ...withoutHosting(),
    VERCEL: "1",
    VERCEL_ENV: "development",
    VERCEL_TARGET_ENV: "preview",
    JLD_LOCAL_QA: "authorised",
    NODE_ENV: "development",
    ENQUIRY_TRANSPORT: "mock",
    REVIEWS_FIXTURE: "local",
  });
  try {
    if (isEnquiryMockTransport() || reviewFixtureEnabled() || localQaAuthorised()) {
      throw new Error("A contradictory Vercel environment enabled a local fixture");
    }
  } finally {
    restoreConflict();
  }

  const restoreHostedDiscovery = useEnvironment({ ...withoutHosting(), VERCEL_ENV: "preview", JLD_LOCAL_QA: "authorised" });
  try {
    let hostedCalls = 0;
    const hosted = await deliverDiscovery(plan, {
      approved: true,
      indexNowKey: "local-proof-key",
      transport: async () => {
        hostedCalls += 1;
        return { status: 200 };
      },
    });
    if (hosted.sent || hostedCalls !== 0) throw new Error("A hosted deployment called the discovery transport");
  } finally {
    restoreHostedDiscovery();
  }
} finally {
  restoreLocalFixtures();
  resetListeningAddresses();
  setFixtureAuthorityForTests(null);
}

const sampleVacancy = {
  slug: "synthetic-discovery-role",
  status: "open",
  publishedOn: "2026-11-26",
  title: "Synthetic role",
  location: "Test town",
  salary: "£30,000",
  summary: "A synthetic vacancy used only by the regression check.",
};
const liveJob = { status: 200, noindex: false, hasJobPosting: true, canonicalOk: true, robotsBlocked: false };
const liveClosed = { status: 200, noindex: true, hasJobPosting: false, canonicalOk: true, robotsBlocked: false };
const ledgerDirectory = await mkdtemp(join(tmpdir(), "jld-discovery-"));
const ledgerPath = join(ledgerDirectory, "ledger.json");
process.env.DISCOVERY_INDEXNOW = "on";
process.env.DISCOVERY_GOOGLE = "on";
try {
  if (!indexNowEnabled() || !googleIndexingEnabled()) throw new Error("Discovery switches did not turn on for the isolated test");
  const missingState = await runDiscoveryCycle({
    vacancies: [sampleVacancy],
    today: "2026-11-26",
    ledgerPath,
    allowSend: true,
    live: { "/jobs/synthetic-discovery-role": liveJob },
    indexNow: async () => { throw new Error("missing state sent"); },
    google: async () => { throw new Error("missing state sent"); },
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  if (missingState.baselined || missingState.attempted !== 0) throw new Error("A missing discovery state was treated as a baseline");
  const baseline = await runDiscoveryCycle({
    vacancies: [sampleVacancy],
    today: "2026-11-26",
    ledgerPath,
    allowSend: true,
    establish: true,
    pages: [{ path: "/insights/hgv-technician-salary-guide-2026", hash: "page-a" }],
    live: { "/jobs/synthetic-discovery-role": liveJob },
    indexNow: async () => { throw new Error("baseline sent"); },
    google: async () => { throw new Error("baseline sent"); },
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  if (baseline.attempted !== 0 || !baseline.baselined) throw new Error("An explicit discovery baseline was not recorded");

  const quiet = await runDiscoveryCycle({
    vacancies: [sampleVacancy],
    today: "2026-11-26",
    ledgerPath,
    allowSend: true,
    live: { "/jobs/synthetic-discovery-role": liveJob },
    indexNow: async () => { throw new Error("unchanged sent"); },
    google: async () => { throw new Error("unchanged sent"); },
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  if (quiet.attempted !== 0) throw new Error("An unchanged vacancy was notified again");

  let indexNowStatus = 500;
  let googleStatus = 200;
  const sleeps: number[] = [];
  const changed = await runDiscoveryCycle({
    vacancies: [{ ...sampleVacancy, salary: "£32,000" }],
    today: "2026-11-27",
    ledgerPath,
    allowSend: true,
    live: { "/jobs/synthetic-discovery-role": liveJob },
    indexNow: async () => ({ status: indexNowStatus, retryAfterSeconds: indexNowStatus === 429 ? 2 : undefined }),
    now: "2026-11-27T12:00:00.000Z",
    google: async () => ({ status: indexNowStatus === 500 ? 503 : googleStatus }),
    indexNowKey: "local-proof-key",
    sleep: async (ms) => { sleeps.push(ms); },
    maxAttempts: 3,
  });
  if (!changed.results.some((result) => result.provider === "google-indexing" && result.status === 503)) {
    throw new Error("An IndexNow failure was allowed to hide the Google result");
  }

  indexNowStatus = 429;
  let indexNowCalls = 0;
  const retried = await runDiscoveryCycle({
    vacancies: [{ ...sampleVacancy, salary: "£32,000" }],
    today: "2026-11-27",
    ledgerPath,
    allowSend: true,
    live: { "/jobs/synthetic-discovery-role": liveJob },
    indexNow: async () => {
      indexNowCalls += 1;
      return indexNowCalls === 1 ? { status: 429, retryAfterSeconds: 2 } : { status: 202 };
    },
    now: "2026-11-27T12:00:03.000Z",
    google: async () => ({ status: 200 }),
    indexNowKey: "local-proof-key",
    sleep: async (ms) => { sleeps.push(ms); },
    maxAttempts: 3,
  });
  if (!retried.results.some((result) => result.provider === "indexnow" && result.status === 202)) {
    throw new Error("IndexNow 202 was not recorded");
  }
  if (!sleeps.includes(2000)) throw new Error("Retry-After was ignored");
  if (!retried.results.some((result) => result.provider === "google-indexing" && result.status === 200)) {
    throw new Error("Google was skipped after IndexNow recovered");
  }
  const pendingOwnership = (await readLedger(ledgerPath)).receipts.find((receipt) => receipt.provider === "indexnow" && receipt.status === 202);
  if (pendingOwnership?.outcome !== "ownership-pending") throw new Error("IndexNow 202 was treated as fully accepted");

  const restarted = await runDiscoveryCycle({
    vacancies: [{ ...sampleVacancy, salary: "£32,000" }],
    today: "2026-11-27",
    ledger: await readLedger(ledgerPath),
    ledgerPath,
    allowSend: true,
    live: { "/jobs/synthetic-discovery-role": liveJob },
    indexNow: async () => { throw new Error("restart sent"); },
    google: async () => { throw new Error("restart sent"); },
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  if (restarted.attempted !== 0) throw new Error("A restarted process repeated a stored notification");

  const expired = await runDiscoveryCycle({
    vacancies: [{ ...sampleVacancy, salary: "£32,000", closingOn: "2026-11-27" }],
    today: "2026-11-28",
    ledgerPath,
    allowSend: true,
    live: { "/jobs/synthetic-discovery-role": { status: 503, noindex: true, hasJobPosting: false, canonicalOk: false, robotsBlocked: false } },
    indexNow: async () => { throw new Error("503 sent"); },
    google: async () => { throw new Error("503 sent"); },
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  if (expired.attempted !== 0) throw new Error("A temporary 503 was notified");

  const removed = await runDiscoveryCycle({
    vacancies: [{ ...sampleVacancy, salary: "£32,000", closingOn: "2026-11-27" }],
    today: "2026-11-28",
    ledgerPath,
    allowSend: true,
    live: { "/jobs/synthetic-discovery-role": liveClosed },
    indexNow: async () => ({ status: 200 }),
    google: async () => ({ status: 200 }),
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  if (!removed.results.some((result) => result.provider === "google-indexing" && result.status === 200)) {
    throw new Error("A verified closure was not sent to Google");
  }

  const reopened = await runDiscoveryCycle({
    vacancies: [{ ...sampleVacancy, salary: "£32,000", closingOn: "2027-03-26" }],
    today: "2026-11-29",
    ledgerPath,
    allowSend: true,
    live: { "/jobs/synthetic-discovery-role": liveJob },
    indexNow: async () => ({ status: 200 }),
    google: async () => ({ status: 200 }),
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  if (!reopened.sent) throw new Error("A reopened vacancy was not notified");

  const stored = await readLedger(ledgerPath);
  const version = stored.receipts.find((receipt) => receipt.provider === "google-indexing")?.version;
  if (!version) throw new Error("The ledger has no Google receipt to roll back");
  const { writeLedger } = await import("../src/lib/discovery-ledger.ts");
  await writeLedger(ledgerPath, rollbackReceipts(stored, version));
  let rolled = 0;
  await runDiscoveryCycle({
    vacancies: [{ ...sampleVacancy, salary: "£32,000", closingOn: "2027-03-26" }],
    today: "2026-11-29",
    ledgerPath,
    allowSend: true,
    live: { "/jobs/synthetic-discovery-role": liveJob },
    indexNow: async () => ({ status: 200 }),
    google: async () => { rolled += 1; return { status: 200 }; },
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  if (rolled === 0) throw new Error("Rollback did not allow the notification to be sent again");

  const closedHtml = `<html><head><meta name="robots" content="noindex"></head><body></body></html>`;
  const parsed = parseLiveDocument(200, closedHtml);
  if (!parsed.noindex || parsed.hasJobPosting) throw new Error("The live HTML parser missed a noindex page");
  const jobHtml = `<script type="application/ld+json">{"@type":"JobPosting"}</script>`;
  if (!parseLiveDocument(200, jobHtml).hasJobPosting) throw new Error("The live HTML parser missed a job posting");
  const reconciled = reconcileReceipts(await readLedger(ledgerPath), { "/jobs/synthetic-discovery-role": liveJob });
  if (reconciled.stale.length === 0) throw new Error("A deletion receipt was not marked stale after the page returned");

  const secondPath = join(ledgerDirectory, "second.json");
  const secondVacancy = { ...sampleVacancy, slug: "synthetic-discovery-role-two" };
  await runDiscoveryCycle({
    vacancies: [sampleVacancy],
    today: "2026-11-26",
    ledgerPath: secondPath,
    establish: true,
    allowSend: true,
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  const added = await runDiscoveryCycle({
    vacancies: [sampleVacancy, secondVacancy],
    today: "2026-11-26",
    ledgerPath: secondPath,
    allowSend: true,
    live: {
      "/jobs/synthetic-discovery-role": liveJob,
      "/jobs/synthetic-discovery-role-two": liveJob,
    },
    indexNow: async () => ({ status: 200 }),
    google: async () => ({ status: 200 }),
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  if (!added.results.some((result) => result.url.endsWith("/jobs/synthetic-discovery-role-two"))) {
    throw new Error("A new vacancy was missed");
  }
  const removedVacancy = await runDiscoveryCycle({
    vacancies: [sampleVacancy],
    today: "2026-11-26",
    ledgerPath: secondPath,
    allowSend: true,
    live: {
      "/jobs/synthetic-discovery-role-two": { status: 404, noindex: false, hasJobPosting: false, canonicalOk: false, robotsBlocked: false, releaseOk: true },
    },
    indexNow: async () => ({ status: 200 }),
    google: async () => ({ status: 200 }),
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  if (!removedVacancy.results.some((result) => result.url.endsWith("/jobs/synthetic-discovery-role-two"))) {
    throw new Error("A removed vacancy was missed");
  }
  if (indexingOperation(
    { path: "/jobs/synthetic-discovery-role-two", kind: "job", action: "deleted", version: "removed" },
    { status: 404, noindex: false, hasJobPosting: false, canonicalOk: false, robotsBlocked: false, releaseOk: false }
  )) {
    throw new Error("A vacancy 404 without the release marker was treated as removed");
  }
  const pageLedger = join(ledgerDirectory, "pages.json");
  await runDiscoveryCycle({
    vacancies: [sampleVacancy],
    pages: [{ path: "/insights/hgv-technician-salary-guide-2026", hash: "page-a" }],
    today: "2026-11-26",
    ledgerPath: pageLedger,
    establish: true,
    allowSend: true,
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  const pageChanged = await runDiscoveryCycle({
    vacancies: [sampleVacancy],
    pages: [{ path: "/insights/hgv-technician-salary-guide-2026", hash: "page-b" }],
    today: "2026-11-26",
    ledgerPath: pageLedger,
    allowSend: true,
    live: {
      "/jobs/synthetic-discovery-role": liveJob,
      "/insights/hgv-technician-salary-guide-2026": { status: 200, noindex: false, hasJobPosting: false, canonicalOk: true, robotsBlocked: false },
    },
    indexNow: async () => ({ status: 200 }),
    google: async () => { throw new Error("A page change was sent to Google"); },
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  if (!pageChanged.results.some((result) => result.provider === "indexnow" && result.url.includes("/insights/"))) {
    throw new Error("An Insight change was missed");
  }
  const badCanonical = await runDiscoveryCycle({
    vacancies: [{ ...sampleVacancy, salary: "£33,000" }],
    today: "2026-11-26",
    ledgerPath: secondPath,
    allowSend: true,
    live: { "/jobs/synthetic-discovery-role": { ...liveJob, canonicalOk: false } },
    indexNow: async () => { throw new Error("A bad canonical was sent"); },
    google: async () => { throw new Error("A bad canonical was sent"); },
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  if (badCanonical.attempted !== 0) throw new Error("A page with the wrong canonical was notified");

  const stateRepo = await mkdtemp(join(tmpdir(), "jld-discovery-git-"));
  const gitInit = await import("node:child_process");
  if (gitInit.spawnSync("git", ["init"], { cwd: stateRepo }).status !== 0) throw new Error("The local discovery repository could not be created");
  const ledger = { ...emptyLedger(), baselined: true as const };
  if (readDiscoveryState(stateRepo)) throw new Error("An empty repository reported discovery state");
  const created = establishDiscoveryState(stateRepo, ledger);
  const first = readDiscoveryState(stateRepo);
  if (!first || first.sha !== created) throw new Error("The established discovery state could not be read");
  const winner = compareAndSwapDiscoveryState(stateRepo, first.sha, { ledger, claim: { id: "one", until: "2026-11-26T12:02:00.000Z" } });
  const loser = compareAndSwapDiscoveryState(stateRepo, first.sha, { ledger, claim: { id: "two", until: "2026-11-26T12:02:00.000Z" } });
  if (!winner.ok || loser.ok) throw new Error("Two discovery writers were both accepted");
  const openSnapshot = [{
    slug: sampleVacancy.slug,
    path: "/jobs/synthetic-discovery-role",
    version: vacancyDiscoveryVersion(sampleVacancy),
    state: "open" as const,
    generation: 1,
  }];
  const firstClosure = recordsFromVacancies([{ ...sampleVacancy, status: "closed" }], openSnapshot, "2026-11-26");
  const reopenedRecord = recordsFromVacancies([sampleVacancy], firstClosure.next, "2026-11-27");
  const secondClosure = recordsFromVacancies([{ ...sampleVacancy, status: "closed" }], reopenedRecord.next, "2026-11-28");
  if (!firstClosure.records[0] || firstClosure.records[0].version === secondClosure.records[0]?.version) {
    throw new Error("A second closure was suppressed");
  }
  const { generateKeyPairSync } = await import("node:crypto");
  const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const rejectedToken = googleAccessTokenFromServiceAccount(
    JSON.stringify({ client_email: "synthetic@example.com", private_key: pair.privateKey.export({ type: "pkcs8", format: "pem" }) }),
    async () => new Response(null, { status: 401 })
  );
  await rejectedToken.then(
    () => { throw new Error("A rejected Google token was accepted"); },
    () => undefined
  );
  await rm(stateRepo, { recursive: true, force: true });

  let providerCalls = 0;
  const adapter = createIndexNowTransport(async () => {
    providerCalls += 1;
    return new Response(null, { status: 202 });
  });
  const googleAdapter = createGoogleIndexingTransport("local-proof-token", async (_url, init) => {
    const headers = new Headers(init?.headers);
    if (headers.get("authorization") !== "Bearer local-proof-token") throw new Error("Google adapter used the wrong token");
    providerCalls += 1;
    return new Response(null, { status: 200 });
  });
  const adapted = await adapter({
    service: "indexnow",
    endpoint: "https://api.indexnow.org/indexnow",
    body: { host: "www.jldrecruit.co.uk", urlList: ["https://www.jldrecruit.co.uk/jobs/synthetic-discovery-role"] },
    version: "adapter",
  });
  if (adapted.status !== 202) throw new Error("The IndexNow adapter did not return 202");
  const googleAdapted = await googleAdapter({
    service: "google-indexing",
    endpoint: "https://indexing.googleapis.com/v3/urlNotifications:publish",
    body: { url: "https://www.jldrecruit.co.uk/jobs/synthetic-discovery-role", type: "URL_UPDATED" },
    version: "adapter",
  });
  if (googleAdapted.status !== 200 || providerCalls !== 2) throw new Error("The provider adapters did not run in isolation");

  const closedBacklog = initialSubmissionCandidates(
    [midlandsVacancy!],
    "2026-12-03",
    { "/jobs/lift-service-manager-midlands": liveJob }
  );
  if (closedBacklog.some((candidate) => candidate.eligible)) {
    throw new Error("A closed vacancy was eligible for the initial submission");
  }

  const backlogDirectory = await mkdtemp(join(tmpdir(), "jld-backlog-"));
  const backlogPath = join(backlogDirectory, "ledger.json");
  const backlogRole = (slug: string, status = "open") => ({
    ...sampleVacancy,
    slug,
    status,
    overview: ["One duty."],
    responsibilities: ["One responsibility."],
    requirements: ["One requirement."],
  });
  const backlogRoles = Array.from({ length: 21 }, (_, index) => backlogRole(`regression-initial-role-${index}`));
  const excludedRoles = [backlogRole("synthetic-expiry-fixture"), backlogRole("regression-closed-role", "closed")];
  const releasedLive = { ...liveJob, releaseOk: true };
  const backlogLive = Object.fromEntries([
    ...backlogRoles.map((role) => [`/jobs/${role.slug}`, releasedLive]),
    ["/jobs/synthetic-expiry-fixture", releasedLive],
    ["/jobs/regression-closed-role", liveClosed],
    ["/jobs/regression-hidden-role", { ...releasedLive, noindex: true, hasJobPosting: false }],
    ["/jobs/regression-wrong-release", { ...releasedLive, releaseOk: false }],
  ]);
  const hiddenRole = backlogRole("regression-hidden-role");
  let backlogCalls = 0;
  const backlogTransport = async () => {
    backlogCalls += 1;
    return { status: 200 };
  };
  await runDiscoveryCycle({
    vacancies: [...backlogRoles, ...excludedRoles, hiddenRole],
    today: "2026-12-03",
    ledgerPath: backlogPath,
    establish: true,
    allowSend: true,
    live: backlogLive,
    indexNow: backlogTransport,
    google: backlogTransport,
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  if (backlogCalls !== 0) throw new Error("The baseline submitted the existing vacancy backlog");
  const preview = await runDiscoveryCycle({
    vacancies: [...backlogRoles, ...excludedRoles, hiddenRole, backlogRoles[0], backlogRole("regression-wrong-release")],
    today: "2026-12-03",
    ledgerPath: backlogPath,
    allowSend: true,
    initialSubmission: "preview",
    live: backlogLive,
    indexNow: backlogTransport,
    google: backlogTransport,
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  const previewRows = "preview" in preview ? preview.preview ?? [] : [];
  if (backlogCalls !== 0 || preview.attempted !== 0) throw new Error("The initial preview sent a notification");
  if (!previewRows.some((candidate) => candidate.path === "/jobs/regression-initial-role-0" && candidate.eligible)) {
    throw new Error("An eligible existing vacancy was left out of the initial preview");
  }
  if (previewRows.some((candidate) => candidate.path === "/jobs/synthetic-expiry-fixture" && candidate.eligible)) {
    throw new Error("A fixture was eligible for the initial submission");
  }
  if (previewRows.some((candidate) => candidate.path === "/jobs/regression-closed-role" && candidate.eligible)) {
    throw new Error("A closed vacancy was eligible for the initial submission");
  }
  if (previewRows.some((candidate) => candidate.path === "/jobs/regression-hidden-role" && candidate.eligible)) {
    throw new Error("A noindex vacancy was eligible for the initial submission");
  }
  if (previewRows.filter((candidate) => candidate.path === "/jobs/regression-initial-role-0" && candidate.eligible).length !== 1) {
    throw new Error("A duplicate vacancy was submitted twice");
  }
  if (previewRows.some((candidate) => candidate.path === "/jobs/regression-wrong-release" && candidate.eligible)) {
    throw new Error("A vacancy from an unexpected release was eligible for submission");
  }
  if (indexingOperation(
    { path: "/jobs/regression-wrong-release", kind: "job", action: "updated", version: "updated-1-unexpected" },
    { ...releasedLive, releaseOk: false }
  ) !== null) {
    throw new Error("An ordinary notification accepted an unexpected release");
  }
  const firstSubmission = await runDiscoveryCycle({
    vacancies: [...backlogRoles, ...excludedRoles, hiddenRole],
    today: "2026-12-03",
    ledgerPath: backlogPath,
    allowSend: true,
    initialSubmission: "authorised",
    live: backlogLive,
    indexNow: backlogTransport,
    google: backlogTransport,
    indexNowKey: "local-proof-key",
    providers: { indexNow: true, google: true },
    sleep: async () => {},
  });
  if (backlogCalls !== 40 || firstSubmission.results.length !== 40) {
    throw new Error(`The initial submission did not stop at the quota: ${backlogCalls}`);
  }
  const secondSubmission = await runDiscoveryCycle({
    vacancies: [...backlogRoles, ...excludedRoles, hiddenRole],
    today: "2026-12-03",
    ledgerPath: backlogPath,
    allowSend: true,
    initialSubmission: "authorised",
    live: backlogLive,
    indexNow: backlogTransport,
    google: backlogTransport,
    indexNowKey: "local-proof-key",
    providers: { indexNow: true, google: true },
    sleep: async () => {},
  });
  if (backlogCalls !== 42 || secondSubmission.results.length !== 2) {
    throw new Error("The initial submission repeated a stored URL or dropped the remainder");
  }
  if (secondSubmission.results.some((result) => !result.url.endsWith("/jobs/regression-initial-role-20"))) {
    throw new Error("A later vacancy stayed behind the URLs that were already processed");
  }
  const onlyIndexNow = await runDiscoveryCycle({
    vacancies: backlogRoles,
    today: "2026-12-03",
    ledgerPath: backlogPath,
    allowSend: true,
    initialSubmission: "authorised",
    live: backlogLive,
    indexNow: backlogTransport,
    google: backlogTransport,
    indexNowKey: "local-proof-key",
    providers: { indexNow: true, google: false },
    sleep: async () => {},
  });
  if (onlyIndexNow.results.some((result) => result.provider === "google-indexing") || backlogCalls !== 42) {
    throw new Error("A disabled Google provider was still called");
  }

  const pacedDirectory = await mkdtemp(join(tmpdir(), "jld-paced-"));
  const pacedPath = join(pacedDirectory, "ledger.json");
  const pacedRoles = [0, 1, 2].map((index) => backlogRole(`regression-paced-${index}`));
  let pacedFetches: string[] = [];
  const pacedFetch = async (path: string) => {
    pacedFetches.push(path);
    return releasedLive;
  };
  await runDiscoveryCycle({
    vacancies: pacedRoles,
    today: "2026-12-03",
    ledgerPath: pacedPath,
    establish: true,
    allowSend: true,
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  const blockedBudget = await runDiscoveryCycle({
    vacancies: pacedRoles,
    today: "2026-12-03",
    ledgerPath: pacedPath,
    allowSend: true,
    initialSubmission: "preview",
    initialCheckCap: 1,
    budgetMs: 0,
    fetchLive: pacedFetch,
    indexNow: async () => { backlogCalls += 1; return { status: 200 }; },
    google: async () => { backlogCalls += 1; return { status: 200 }; },
    indexNowKey: "local-proof-key",
    providers: { indexNow: true, google: true },
    sleep: async () => {},
  });
  if (pacedFetches.length !== 0 || blockedBudget.attempted !== 0 || backlogCalls !== 42) {
    throw new Error("A preview with no remaining time fetched or sent");
  }
  await runDiscoveryCycle({
    vacancies: pacedRoles,
    today: "2026-12-03",
    ledgerPath: pacedPath,
    allowSend: true,
    initialSubmission: "preview",
    initialCheckCap: 1,
    fetchLive: pacedFetch,
    indexNow: async () => { backlogCalls += 1; return { status: 200 }; },
    google: async () => { backlogCalls += 1; return { status: 200 }; },
    indexNowKey: "local-proof-key",
    providers: { indexNow: true, google: true },
    sleep: async () => {},
  });
  await runDiscoveryCycle({
    vacancies: pacedRoles,
    today: "2026-12-03",
    ledgerPath: pacedPath,
    allowSend: true,
    initialSubmission: "preview",
    initialCheckCap: 1,
    fetchLive: pacedFetch,
    indexNow: async () => { backlogCalls += 1; return { status: 200 }; },
    google: async () => { backlogCalls += 1; return { status: 200 }; },
    indexNowKey: "local-proof-key",
    providers: { indexNow: true, google: true },
    sleep: async () => {},
  });
  if (pacedFetches.join(" ") !== "/jobs/regression-paced-0 /jobs/regression-paced-1" || backlogCalls !== 42) {
    throw new Error(`Later vacancies were not reached after a partial check: ${pacedFetches.join(" ")}`);
  }
  const pacedVersion = initialSubmissionVersion(pacedRoles[0]);
  const pacedUrl = "https://www.jldrecruit.co.uk/jobs/regression-paced-0";
  const pacedLedger = await readLedger(pacedPath);
  await writeLedger(pacedPath, {
    ...pacedLedger,
    initialCursor: undefined,
    receipts: [
      ...pacedLedger.receipts,
      { provider: "indexnow", url: pacedUrl, type: "indexnow", version: pacedVersion, status: 200, outcome: "accepted", receivedAt: "2026-12-03T00:00:00.000Z" },
      { provider: "google-indexing", url: pacedUrl, type: "URL_UPDATED", version: pacedVersion, status: 200, outcome: "accepted", receivedAt: "2026-12-03T00:00:00.000Z" },
    ],
  });
  pacedFetches = [];
  await runDiscoveryCycle({
    vacancies: pacedRoles,
    today: "2026-12-03",
    ledgerPath: pacedPath,
    allowSend: true,
    initialSubmission: "preview",
    initialCheckCap: 1,
    fetchLive: pacedFetch,
    indexNow: async () => { backlogCalls += 1; return { status: 200 }; },
    google: async () => { backlogCalls += 1; return { status: 200 }; },
    indexNowKey: "local-proof-key",
    providers: { indexNow: true, google: true },
    sleep: async () => {},
  });
  if (pacedFetches.join(" ") !== "/jobs/regression-paced-1" || backlogCalls !== 42) {
    throw new Error("An already processed URL used the live-check budget");
  }

  const providerDirectory = await mkdtemp(join(tmpdir(), "jld-provider-"));
  const providerPath = join(providerDirectory, "ledger.json");
  const heldRole = backlogRole("regression-provider-role");
  const addedRole = backlogRole("regression-provider-added");
  const owedCalls: string[] = [];
  const providerTransport = async (request: { service: string; version: string }) => {
    owedCalls.push(`${request.service} ${request.version}`);
    return { status: 200 };
  };
  await runDiscoveryCycle({
    vacancies: [heldRole],
    today: "2026-12-03",
    ledgerPath: providerPath,
    establish: true,
    allowSend: true,
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  const providerLive = {
    "/jobs/regression-provider-role": releasedLive,
    "/jobs/regression-provider-added": releasedLive,
  };
  await runDiscoveryCycle({
    vacancies: [heldRole, addedRole],
    today: "2026-12-03",
    ledgerPath: providerPath,
    allowSend: true,
    live: providerLive,
    indexNow: providerTransport,
    google: providerTransport,
    indexNowKey: "local-proof-key",
    providers: { indexNow: true, google: false },
    sleep: async () => {},
  });
  const afterPublish = await readLedger(providerPath);
  const publishOwed = afterPublish.vacancies.find((vacancy) => vacancy.slug === addedRole.slug)?.owed ?? [];
  if (owedCalls.length !== 1 || !owedCalls[0].startsWith("indexnow ") || !publishOwed.some((item) => item.provider === "google-indexing" && item.action === "updated")) {
    throw new Error("Disabling Google dropped the publication instead of keeping it owed");
  }
  await runDiscoveryCycle({
    vacancies: [heldRole, addedRole],
    today: "2026-12-03",
    ledgerPath: providerPath,
    allowSend: true,
    live: providerLive,
    indexNow: providerTransport,
    google: providerTransport,
    indexNowKey: "local-proof-key",
    providers: { indexNow: false, google: false },
    sleep: async () => {},
  });
  const whileDisabled = await readLedger(providerPath);
  if (owedCalls.length !== 1 || !(whileDisabled.vacancies.find((vacancy) => vacancy.slug === addedRole.slug)?.owed ?? []).some((item) => item.provider === "google-indexing")) {
    throw new Error("A later run while Google stayed off discarded the owed publication");
  }
  owedCalls.length = 0;
  await runDiscoveryCycle({
    vacancies: [heldRole, addedRole],
    today: "2026-12-03",
    ledgerPath: providerPath,
    allowSend: true,
    live: providerLive,
    indexNow: providerTransport,
    google: providerTransport,
    indexNowKey: "local-proof-key",
    providers: { indexNow: false, google: true },
    sleep: async () => {},
  });
  if (owedCalls.length !== 1 || !owedCalls[0].startsWith("google-indexing ")) {
    throw new Error("Re-enabling Google did not send the stored publication");
  }
  const changedRole = { ...heldRole, overview: ["A changed duty."] };
  owedCalls.length = 0;
  await runDiscoveryCycle({
    vacancies: [changedRole, addedRole],
    today: "2026-12-03",
    ledgerPath: providerPath,
    allowSend: true,
    live: providerLive,
    indexNow: providerTransport,
    google: providerTransport,
    indexNowKey: "local-proof-key",
    providers: { indexNow: false, google: true },
    sleep: async () => {},
  });
  const afterUpdate = await readLedger(providerPath);
  const updateOwed = afterUpdate.vacancies.find((vacancy) => vacancy.slug === heldRole.slug)?.owed ?? [];
  if (owedCalls.length !== 1 || !owedCalls[0].startsWith("google-indexing ") || !updateOwed.some((item) => item.provider === "indexnow" && item.action === "updated")) {
    throw new Error("Disabling IndexNow dropped the update instead of keeping it owed");
  }
  owedCalls.length = 0;
  await runDiscoveryCycle({
    vacancies: [changedRole, addedRole],
    today: "2026-12-03",
    ledgerPath: providerPath,
    allowSend: true,
    live: providerLive,
    indexNow: providerTransport,
    google: providerTransport,
    indexNowKey: "local-proof-key",
    providers: { indexNow: true, google: false },
    sleep: async () => {},
  });
  if (owedCalls.length !== 1 || !owedCalls[0].startsWith("indexnow ")) {
    throw new Error("Re-enabling IndexNow did not send the stored update");
  }
  owedCalls.length = 0;
  await runDiscoveryCycle({
    vacancies: [{ ...addedRole, status: "closed" }, changedRole],
    today: "2026-12-03",
    ledgerPath: providerPath,
    allowSend: true,
    live: { ...providerLive, "/jobs/regression-provider-added": { ...liveClosed, releaseOk: true } },
    indexNow: providerTransport,
    google: providerTransport,
    indexNowKey: "local-proof-key",
    providers: { indexNow: false, google: true },
    sleep: async () => {},
  });
  const afterClose = await readLedger(providerPath);
  const closeOwed = afterClose.vacancies.find((vacancy) => vacancy.slug === addedRole.slug)?.owed ?? [];
  if (owedCalls.length !== 1 || !owedCalls[0].startsWith("google-indexing ") || !closeOwed.some((item) => item.provider === "indexnow" && item.action === "deleted")) {
    throw new Error("Disabling IndexNow dropped the closure");
  }
  owedCalls.length = 0;
  await runDiscoveryCycle({
    vacancies: [{ ...addedRole, status: "closed" }, changedRole],
    today: "2026-12-03",
    ledgerPath: providerPath,
    allowSend: true,
    live: { ...providerLive, "/jobs/regression-provider-added": { ...liveClosed, releaseOk: true } },
    indexNow: providerTransport,
    google: providerTransport,
    indexNowKey: "local-proof-key",
    providers: { indexNow: true, google: false },
    sleep: async () => {},
  });
  if (owedCalls.length !== 1 || !owedCalls[0].startsWith("indexnow ")) {
    throw new Error("Re-enabling IndexNow did not send the stored closure");
  }
  owedCalls.length = 0;
  await runDiscoveryCycle({
    vacancies: [addedRole, changedRole],
    today: "2026-12-03",
    ledgerPath: providerPath,
    allowSend: true,
    live: providerLive,
    indexNow: providerTransport,
    google: providerTransport,
    indexNowKey: "local-proof-key",
    providers: { indexNow: true, google: false },
    sleep: async () => {},
  });
  const afterReopen = await readLedger(providerPath);
  const reopenOwed = afterReopen.vacancies.find((vacancy) => vacancy.slug === addedRole.slug)?.owed ?? [];
  if (owedCalls.length !== 1 || !owedCalls[0].startsWith("indexnow ") || !reopenOwed.some((item) => item.provider === "google-indexing" && item.action === "updated")) {
    throw new Error("Disabling Google dropped the reopening");
  }
  owedCalls.length = 0;
  await runDiscoveryCycle({
    vacancies: [addedRole, changedRole],
    today: "2026-12-03",
    ledgerPath: providerPath,
    allowSend: true,
    live: providerLive,
    indexNow: providerTransport,
    google: providerTransport,
    indexNowKey: "local-proof-key",
    providers: { indexNow: false, google: true },
    sleep: async () => {},
  });
  if (owedCalls.length !== 1 || !owedCalls[0].startsWith("google-indexing ")) {
    throw new Error("Re-enabling Google did not send the stored reopening");
  }

  const recoveryUrl = "https://www.jldrecruit.co.uk/jobs/regression-initial-role-0";
  const recoveryLedger = {
    ...emptyLedger(),
    baselined: true,
    receipts: [
      { provider: "indexnow" as const, url: recoveryUrl, type: "indexnow", version: "kept", status: 200, outcome: "accepted" as const, receivedAt: "2026-12-03T00:00:00.000Z" },
      { provider: "google-indexing" as const, url: recoveryUrl, type: "URL_UPDATED", version: "auth", status: 401, outcome: "rejected" as const, receivedAt: "2026-12-03T00:00:00.000Z" },
      { provider: "indexnow" as const, url: "https://www.jldrecruit.co.uk/jobs/regression-initial-role-1", type: "indexnow", version: "amb", status: 0, outcome: "ambiguous" as const, receivedAt: "2026-12-03T00:00:00.000Z" },
      { provider: "indexnow" as const, url: "https://www.jldrecruit.co.uk/jobs/regression-initial-role-2", type: "indexnow", version: "own", status: 202, outcome: "ownership-pending" as const, receivedAt: "2026-12-03T00:00:00.000Z" },
    ],
  };
  const recoveredReceipt = recoverDiscoveryReceipt(recoveryLedger, { provider: "google-indexing", url: recoveryUrl, version: "auth", action: "retry" });
  if (recoveredReceipt.receipts.some((receipt) => receipt.version === "auth") || recoveredReceipt.receipts.find((receipt) => receipt.version === "kept")?.outcome !== "accepted") {
    throw new Error("Authorising one rejected retry removed another receipt");
  }
  let acceptedRejection = false;
  try {
    recoverDiscoveryReceipt(recoveryLedger, { provider: "google-indexing", url: recoveryUrl, version: "auth", action: "accept" });
    acceptedRejection = true;
  } catch {
    acceptedRejection = false;
  }
  if (acceptedRejection) throw new Error("A rejected receipt was reconciled without a retry");
  const acceptedAmbiguous = recoverDiscoveryReceipt(recoveryLedger, {
    provider: "indexnow",
    url: "https://www.jldrecruit.co.uk/jobs/regression-initial-role-1",
    version: "amb",
    action: "accept",
  });
  if (acceptedAmbiguous.receipts.find((receipt) => receipt.version === "amb")?.outcome !== "accepted" || acceptedAmbiguous.receipts.find((receipt) => receipt.version === "kept")?.outcome !== "accepted") {
    throw new Error("An investigated ambiguous receipt was not recorded on its own");
  }
  const owned = recoverDiscoveryReceipt(recoveryLedger, {
    provider: "indexnow",
    url: "https://www.jldrecruit.co.uk/jobs/regression-initial-role-2",
    version: "own",
    action: "accept",
  });
  if (owned.receipts.find((receipt) => receipt.version === "own")?.outcome !== "accepted" || owned.receipts.length !== recoveryLedger.receipts.length) {
    throw new Error("An ownership-pending receipt could not be recorded without losing another receipt");
  }
  const authorisedRetry = recoverDiscoveryReceipt(recoveryLedger, {
    provider: "indexnow",
    url: "https://www.jldrecruit.co.uk/jobs/regression-initial-role-1",
    version: "amb",
    action: "retry",
  });
  if (authorisedRetry.receipts.some((receipt) => receipt.version === "amb") || authorisedRetry.receipts.length !== 3) {
    throw new Error("An explicit ambiguous retry did not remove only that receipt");
  }

  const releaseMarker = "b".repeat(40);
  const savedRelease = process.env.VERCEL_GIT_COMMIT_SHA;
  process.env.VERCEL_GIT_COMMIT_SHA = releaseMarker;
  const marked = createMetadata({
    title: "Release marker",
    description: "The deployed commit is available on the page.",
    path: "/jobs/regression-provider-role",
  });
  if (savedRelease === undefined) delete process.env.VERCEL_GIT_COMMIT_SHA;
  else process.env.VERCEL_GIT_COMMIT_SHA = savedRelease;
  if (marked.other?.["jld-release"] !== releaseMarker) {
    throw new Error("The Vercel release marker was not available on the page metadata");
  }
  const layoutSource = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");
  if (!layoutSource.includes('name="jld-release"') && !layoutSource.includes('"jld-release": process.env.VERCEL_GIT_COMMIT_SHA')) {
    throw new Error("The root layout does not emit the Vercel release marker");
  }

  let leaseCalls = 0;
  let ownershipChecks = 0;
  const leaseDirectory = await mkdtemp(join(tmpdir(), "jld-lease-"));
  const leasePath = join(leaseDirectory, "ledger.json");
  await runDiscoveryCycle({
    vacancies: [backlogRole("regression-lease-role")],
    today: "2026-12-03",
    ledgerPath: leasePath,
    establish: true,
    allowSend: true,
    indexNowKey: "local-proof-key",
    sleep: async () => {},
  });
  const releasedLease = await runDiscoveryCycle({
    vacancies: [{ ...backlogRole("regression-lease-role"), salary: "£31,000" }],
    today: "2026-12-04",
    ledgerPath: leasePath,
    allowSend: true,
    live: { "/jobs/regression-lease-role": liveJob },
    indexNow: async () => { leaseCalls += 1; return { status: 200 }; },
    google: async () => { leaseCalls += 1; return { status: 200 }; },
    indexNowKey: "local-proof-key",
    providers: { indexNow: true, google: true },
    persistBeforeSend: async () => true,
    stillOwner: async () => {
      ownershipChecks += 1;
      return ownershipChecks === 1;
    },
    sleep: async () => {},
  });
  if (leaseCalls !== 0 || releasedLease.ledger.receipts.some((receipt) => receipt.outcome === "ambiguous")) {
    throw new Error("A reservation was kept after the lease ended before the request");
  }
  const rejected = await runDiscoveryCycle({
    vacancies: [{ ...backlogRole("regression-lease-role"), salary: "£31,000" }],
    today: "2026-12-04",
    ledgerPath: leasePath,
    allowSend: true,
    live: { "/jobs/regression-lease-role": liveJob },
    indexNow: async () => ({ status: 400 }),
    google: async () => ({ status: 200 }),
    indexNowKey: "local-proof-key",
    providers: { indexNow: true, google: false },
    sleep: async () => {},
  });
  if (!rejected.results.some((result) => result.status === 400)) throw new Error("A rejected request was not recorded");
  const rejectedAgain = await runDiscoveryCycle({
    vacancies: [{ ...backlogRole("regression-lease-role"), salary: "£31,000" }],
    today: "2026-12-04",
    ledgerPath: leasePath,
    allowSend: true,
    live: { "/jobs/regression-lease-role": liveJob },
    indexNow: async () => { throw new Error("rejected request was repeated"); },
    google: async () => ({ status: 200 }),
    indexNowKey: "local-proof-key",
    providers: { indexNow: true, google: false },
    sleep: async () => {},
  });
  if (rejectedAgain.attempted !== 0) throw new Error("A rejected notification was sent again");
  await rm(backlogDirectory, { recursive: true, force: true });
  await rm(leaseDirectory, { recursive: true, force: true });
} finally {
  delete process.env.DISCOVERY_INDEXNOW;
  delete process.env.DISCOVERY_GOOGLE;
  await rm(ledgerDirectory, { recursive: true, force: true });
}

const savedTransport = process.env.ENQUIRY_TRANSPORT;
const savedResend = process.env.RESEND_API_KEY;
delete process.env.ENQUIRY_TRANSPORT;
process.env.RESEND_API_KEY = "local-proof-key";
const isolatedMessage = {
  subject: "Synthetic isolated transport",
  replyTo: "jordan.example@example.com",
  text: "Synthetic body",
  html: "<p>Synthetic body</p>",
};
let isolatedSeen: { from: string; to: string[]; replyTo: string; subject: string } | undefined;
const isolatedAccepted = await sendEnquiryEmail(isolatedMessage, async (sent) => {
  isolatedSeen = sent;
  return { data: { id: "synthetic-acceptance" } };
});
const isolatedBlank = await sendEnquiryEmail(isolatedMessage, async () => ({ data: {} }));
if ("ok" in isolatedBlank && isolatedBlank.ok) throw new Error("A provider response without an acceptance id was reported as success");
if (!isolatedAccepted.ok || !isolatedSeen?.from.includes("jldrecruit.co.uk") || isolatedSeen.replyTo !== isolatedMessage.replyTo) {
  throw new Error("An accepted isolated transport did not keep the enquiry");
}
const isolatedRejected = await sendEnquiryEmail(isolatedMessage, async () => ({ error: { name: "synthetic" } }));
if ("ok" in isolatedRejected && isolatedRejected.ok) throw new Error("A provider failure was reported as success");
delete process.env.RESEND_API_KEY;
const isolatedMissing = await sendEnquiryEmail(isolatedMessage, async () => {
  throw new Error("A missing provider key called the transport");
});
if (!("error" in isolatedMissing)) throw new Error("A missing provider key was treated as success");
const redirectRequest = new Request("http://127.0.0.1/api/enquiry/employer", {
  headers: {
    "x-forwarded-host": "www.jldrecruit.co.uk:0",
    "x-forwarded-proto": "https",
  },
});
const redirectLocation = enquiryResponse(redirectRequest, { ok: true, form: "employer" }).headers.get("location");
const problemLocation = enquiryResponse(redirectRequest, {
  ok: false,
  status: 400,
  error: "rejected",
  reason: "rejected",
}).headers.get("location");
const testLocation = enquiryResponse(redirectRequest, { ok: true, form: "candidate", testMode: true }).headers.get("location");
const jsonResponse = enquiryResponse(
  new Request("http://127.0.0.1/api/enquiry/employer", { headers: { accept: "application/json" } }),
  { ok: true, form: "application" }
);
if (
  redirectLocation !== "/enquiry/submitted?form=employer" ||
  problemLocation !== "/enquiry/problem?reason=rejected" ||
  testLocation !== "/enquiry/submitted?form=candidate&test=1" ||
  jsonResponse.status !== 200 ||
  jsonResponse.headers.get("location")
) {
  throw new Error("A native enquiry redirect took its authority from a forwarded header");
}
if (savedResend === undefined) delete process.env.RESEND_API_KEY;
else process.env.RESEND_API_KEY = savedResend;
if (savedTransport === undefined) delete process.env.ENQUIRY_TRANSPORT;
else process.env.ENQUIRY_TRANSPORT = savedTransport;

const restoreReviews = useEnvironment({
  ...withoutHosting(),
  JLD_LOCAL_QA: "authorised",
  GOOGLE_PLACES_API_KEY: "local-proof-key",
  GOOGLE_REVIEWS_FETCH: "approved",
  GOOGLE_REVIEWS_DAILY_LIMIT: "1",
});
try {
  if (reviewsFetchEnabled()) throw new Error("A daily limit was treated as permission to call Places");
} finally {
  restoreReviews();
}

const areaPage = (slug: string) => {
  const page = locationPages.find((item) => item.slug === slug);
  if (!page) throw new Error(`Missing location page ${slug}`);
  return page;
};
const listedJob = (slug: string) => {
  const job = jobs.find((item) => item.slug === slug);
  if (!job) throw new Error(`Missing vacancy ${slug}`);
  return job;
};
const devonVehicles = areaPage("vehicle-technician-recruitment-devon");
const plymouthVehicles = areaPage("vehicle-technician-recruitment-plymouth");
if (!vacancyIsInArea(devonVehicles, listedJob("vehicle-technician-mot-barnstaple"))) {
  throw new Error("The Barnstaple MOT vacancy was left outside Devon");
}
if (!vacancyIsInArea(devonVehicles, listedJob("vehicle-technician-mot-torquay"))) {
  throw new Error("The Torquay MOT vacancy was left outside Devon");
}
if (vacancyIsInArea(plymouthVehicles, listedJob("vehicle-technician-mot-barnstaple"))) {
  throw new Error("A Barnstaple vacancy was classified as a Plymouth job");
}
if (!vacancyIsInArea(areaPage("fire-security-recruitment-devon"), listedJob("fire-security-engineer-barnstaple"))) {
  throw new Error("The Barnstaple fire vacancy was left outside Devon");
}
if (!vacancyIsInArea(areaPage("fire-security-recruitment-yorkshire"), listedJob("security-systems-engineer-castleford"))) {
  throw new Error("The Castleford vacancy was left outside Yorkshire");
}
if (vacancyGroup(areaPage("lift-engineer-recruitment-manchester"), listedJob("lift-installation-engineer-liverpool-manchester-stoke")) !== "regional") {
  throw new Error("The three-city lift advert was labelled as a single Manchester workplace");
}
if (londonValidThrough("2026-11-26") !== "2026-11-27T00:00:00+00:00") {
  throw new Error("The winter vacancy deadline was not midnight UK time");
}
if (londonValidThrough("2027-07-01") !== "2027-07-02T00:00:00+01:00") {
  throw new Error("The summer vacancy deadline did not use British Summer Time");
}
const companyInformation = readFileSync(new URL("../src/app/company-information/page.tsx", import.meta.url), "utf8");
const officialRegisteredOffice = "Flat A, 615 Wolseley Road, Plymouth, United Kingdom, PL5 1JJ";
if (!companyInformation.includes(officialRegisteredOffice) || companyInformation.includes("PL12 6TT")) {
  throw new Error("The company page does not show the current Companies House registered office");
}
for (const file of ["src/components/Footer.tsx", "src/app/page.tsx", "src/lib/schema.ts", "src/lib/constants.ts", "src/lib/metadata.ts"]) {
  const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  if (source.includes("Wolseley") || source.includes("PL5 1JJ") || source.includes("PL12 6TT")) {
    throw new Error("The registered office was copied outside the company information page");
  }
}
const phonePattern = new RegExp(`^(?:${phoneFieldPattern})$`, "v");
if (!phonePattern.test("07123 456789") || phonePattern.test("123")) {
  throw new Error("The phone pattern does not match a normal UK number");
}
const firePage = recruitmentPages.find((page) => page.slug === "fire-security-recruitment");
if (!firePage || firePage.overview.some((paragraph) => /actively recruiting/i.test(paragraph))) {
  throw new Error("The fire page still claims active vacancies by area");
}
const editorial = /does not invent|does not imply|Say “|Essex is not London|pedestrian-door pay figure/i;
if (locationPages.some((page) => page.overview.some((paragraph) => editorial.test(paragraph)))) {
  throw new Error("A location page still contains an editorial note");
}
if (locationPages.some((page) => page.overview.some((paragraph) => /listed as regional coverage/.test(paragraph)))) {
  throw new Error("The shared job-card explanation is still in the page introduction");
}
const loopbackRequest = (forwarded?: string) => new Request("http://127.0.0.1/", {
  headers: {
    host: "127.0.0.1",
    ...(forwarded === undefined ? {} : { "x-forwarded-host": forwarded }),
  },
});
if (!localRequestAuthority(loopbackRequest())) throw new Error("A plain loopback request was refused");
if (localRequestAuthority(loopbackRequest("127.0.0.1, example.com"))) {
  throw new Error("A conflicting forwarded host was accepted");
}
if (localRequestAuthority(loopbackRequest("example.com, 127.0.0.1"))) {
  throw new Error("A public forwarded host was accepted because it was not first");
}
if (localRequestAuthority(loopbackRequest("127.0.0.1,"))) throw new Error("A malformed forwarded host was accepted");
const forwardedRequest = (forwarded: string) => new Request("http://127.0.0.1/", {
  headers: { host: "127.0.0.1", forwarded },
});
if (!localRequestAuthority(forwardedRequest("host=127.0.0.1"))) {
  throw new Error("A single loopback Forwarded host was refused");
}
if (localRequestAuthority(forwardedRequest("host=127.0.0.1;host=example.com"))) {
  throw new Error("Duplicate conflicting Forwarded host parameters were accepted");
}
if (localRequestAuthority(forwardedRequest("host=")) || localRequestAuthority(forwardedRequest('host=""'))) {
  throw new Error("A blank Forwarded host was accepted");
}
if (localRequestAuthority(forwardedRequest('host="127.0.0.1'))) {
  throw new Error("A malformed Forwarded host was accepted");
}
if (localRequestAuthority(loopbackRequest("")) || localRequestAuthority(forwardedRequest(""))) {
  throw new Error("An explicitly empty forwarding header was accepted");
}
if (!localRequestAuthorityValues("127.0.0.1", "http://127.0.0.1/", null, null)) {
  throw new Error("Absent forwarding headers were treated as empty");
}
if (localRequestAuthorityValues("127.0.0.1", "http://127.0.0.1/", "", null)) {
  throw new Error("An explicitly empty X-Forwarded-Host was treated as absent");
}
if (localRequestAuthorityValues("127.0.0.1", "http://127.0.0.1/", null, "")) {
  throw new Error("An explicitly empty Forwarded header was treated as absent");
}
if (!localRequestAuthority(forwardedRequest("host=127.0.0.1:3210")) || !localRequestAuthority(forwardedRequest('host="[::1]:443"'))) {
  throw new Error("A loopback authority with a valid port was refused");
}
if (
  localRequestAuthority(forwardedRequest("host=127.0.0.1:abc")) ||
  localRequestAuthority(forwardedRequest("host=127.0.0.1:65536")) ||
  localRequestAuthority(forwardedRequest("host=127.0.0.1:0")) ||
  localRequestAuthority(forwardedRequest('host="127.0.0.1:99999"')) ||
  localRequestAuthority(loopbackRequest("127.0.0.1:abc")) ||
  localRequestAuthority(loopbackRequest("127.0.0.1:65536")) ||
  localRequestAuthority(new Request("http://127.0.0.1/", { headers: { host: "127.0.0.1:abc" } }))
) {
  throw new Error("An invalid forwarded or host port was accepted");
}
const editorialPages = [
  ...recruitmentPages.flatMap((page) => page.overview),
  ...getPublishedInsightArticles().flatMap((article) => (article.sections ?? []).map((section) => section.body)),
];
if (editorialPages.some((paragraph) => /keep their own URLs|separate city page|pay figure with pedestrian/i.test(paragraph))) {
  throw new Error("Site-editor wording is still in a recruitment page or Insight");
}

const firstParagraphs = locationPages.map((page) => page.overview[0]);
if (new Set(firstParagraphs).size !== firstParagraphs.length) {
  throw new Error("Two location pages still open with the same paragraph");
}

for (const [name, value] of originalEnvironment) {
  if (process.env[name] !== value) throw new Error(`The check changed ${name} and did not restore it`);
}
for (const name of Object.keys(process.env)) {
  if (!originalEnvironment.has(name)) throw new Error(`The check left ${name} set`);
}

assertPublishedMetadata();

const indexNowKeyFiles = readdirSync("public").filter((name) => /^[A-Za-z0-9-]{8,128}\.txt$/.test(name));
if (indexNowKeyFiles.length !== 1) throw new Error("IndexNow needs exactly one public ownership key");
const indexNowKeyName = indexNowKeyFiles[0].replace(/\.txt$/, "");
if (readFileSync(`public/${indexNowKeyFiles[0]}`, "utf8").trim() !== indexNowKeyName) {
  throw new Error("The IndexNow key file does not contain its own key");
}
if (indexNowEnabled() || googleIndexingEnabled()) {
  throw new Error("A notification provider is enabled in this check");
}

console.log(`SEO checks passed: ${jobs.length} jobs, ${publishedInsights.length} published insights.`);
