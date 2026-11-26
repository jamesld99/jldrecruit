import { getJobs } from "../src/lib/jobs.ts";
import { getPublishedInsightArticles } from "../src/lib/insights.ts";
import { closingDateHasPassed, londonDateString } from "../src/lib/vacancies.ts";
import { parseSalaryRange, getJobPostingSchema } from "../src/lib/schema.ts";
import { planDiscovery } from "../src/lib/discovery.ts";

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
]) {
  if (publishedInsights.includes(slug)) {
    throw new Error(`${slug} must stay unpublished until pay figures are verified`);
  }
}

const plan = planDiscovery([
  { path: "/jobs/lift-service-manager-midlands", kind: "job", action: "updated" },
  { path: "/insights/why-lift-engineers-are-difficult-to-recruit", kind: "page", action: "updated" },
]);

if (plan.mode !== "disabled" || plan.sent !== false) {
  throw new Error("Discovery sending must stay disabled");
}
if (plan.indexingApi.length !== 1 || plan.indexNow.length !== 2) {
  throw new Error("Discovery plan did not separate jobs from ordinary pages");
}
if (plan.indexNow.some((url) => !url.startsWith("https://www.jldrecruit.co.uk/"))) {
  throw new Error("Discovery plan included a non-canonical URL");
}

console.log(`SEO checks passed: ${jobs.length} jobs, ${publishedInsights.length} published insights.`);
