import { siteConfig } from "@/lib/constants";
import { deliverDiscovery, discoveryRecordForExpiry, planDiscovery, type LiveJobCheck } from "@/lib/discovery";
import {
  assertVacancyDataset,
  closingDateHasPassed,
  getPublishableVacancies,
  getPublicVacancySlugs,
  getVacancies,
  getVacancyBySlug,
  londonDateString,
  type PayFrequency,
  type Vacancy,
  type VacancyStatus,
} from "@/lib/vacancies";

export type JobListing = {
  id: string;
  slug: string;
  title: string;
  location: string;
  region: string;
  salary: string;
  sector: string;
  type: string;
  workPattern: string;
  summary: string;
  overview: string[];
  responsibilities: string[];
  requirements: string[];
  desirable: string[];
  benefits: string[];
  workingHours: string;
  postedDate?: string;
  closingDate?: string;
  employerConfidential: boolean;
  payFrequency?: PayFrequency;
  linkedInUrl?: string;
  status: VacancyStatus;
  seoTitle: string;
  metaDescription: string;
  applicationEmail: string;
};

const UNFINISHED_PUBLIC_WORDING =
  /\b(not confirmed|unconfirmed|to confirm|tbc|todo|lorem|contact us for details|placeholder)\b/i;

export function jobAdvertIsComplete(job: Pick<
  JobListing,
  | "title"
  | "location"
  | "summary"
  | "salary"
  | "workingHours"
  | "overview"
  | "responsibilities"
  | "requirements"
  | "benefits"
>) {
  const publicText = [
    job.title,
    job.location,
    job.summary,
    job.salary,
    job.workingHours,
    ...job.overview,
    ...job.responsibilities,
    ...job.requirements,
    ...job.benefits,
  ];

  if (publicText.some((value) => UNFINISHED_PUBLIC_WORDING.test(value))) {
    return false;
  }

  return (
    job.title.trim().length > 0 &&
    job.location.trim().length > 0 &&
    job.summary.trim().length > 0 &&
    job.overview.length > 0 &&
    job.responsibilities.length > 0 &&
    job.requirements.length > 0
  );
}

function toListing(vacancy: Vacancy): JobListing {
  return {
    id: vacancy.id,
    slug: vacancy.slug,
    title: vacancy.title,
    location: vacancy.location,
    region: vacancy.region ?? "",
    salary: vacancy.salary ?? "",
    sector: vacancy.sector,
    type: vacancy.employmentType ?? "",
    workPattern: vacancy.workPattern ?? "",
    summary: vacancy.summary,
    overview: vacancy.overview,
    responsibilities: vacancy.responsibilities,
    requirements: vacancy.requirements,
    desirable: vacancy.desirable,
    benefits: vacancy.benefits,
    workingHours: vacancy.workingHours ?? "",
    postedDate: vacancy.publishedOn,
    closingDate: vacancy.closingOn,
    employerConfidential: vacancy.employerConfidential,
    payFrequency: vacancy.payFrequency,
    linkedInUrl: vacancy.linkedInUrl,
    status: vacancy.status,
    seoTitle: vacancy.seoTitle,
    metaDescription: vacancy.metaDescription,
    applicationEmail: siteConfig.email,
  };
}

let latestExpiryPlan = 0;

export function latestExpiryNotifications() {
  return latestExpiryPlan;
}

/** Plans removal notifications for vacancies whose closing date has passed. It does not send them. */
export async function publishExpiryEvents() {
  const today = londonDateString();
  const expired = getVacancies()
    .map((vacancy) => discoveryRecordForExpiry(vacancy.slug, vacancy.closingOn, today))
    .filter((record) => record !== null);
  latestExpiryPlan = expired.length;
  if (expired.length === 0) return;

  const live: Record<string, LiveJobCheck> = {};
  for (const record of expired) {
    const vacancy = getVacancyBySlug(record.path.replace("/jobs/", ""));
    live[record.path] = {
      status: 200,
      noindex: !vacancy || vacancy.status !== "open" || closingDateHasPassed(vacancy.closingOn, today),
      hasJobPosting: false,
      canonicalOk: true,
      robotsBlocked: false,
    };
  }
  await deliverDiscovery(planDiscovery(expired, live));
}

export async function getJobs(): Promise<JobListing[]> {
  assertVacancyDataset();
  await publishExpiryEvents();

  return getPublishableVacancies()
    .map(toListing)
    .filter(jobAdvertIsComplete);
}

export async function getJobBySlug(slug: string) {
  assertVacancyDataset();
  await publishExpiryEvents();
  const vacancy = getVacancyBySlug(slug);

  if (!vacancy || vacancy.status === "draft") {
    return undefined;
  }

  return toListing(vacancy);
}

export async function getPublicJobSlugs() {
  assertVacancyDataset();
  return getPublicVacancySlugs();
}
