import type { JobListing } from "./jobs";

const ROLE_TERMS: Record<string, string[]> = {
  "Vehicle Technician": ["vehicle", "mot"],
  "HGV Technician": ["hgv"],
  "Lift Engineer": ["lift"],
  "Fire & Security Engineer": ["fire", "security"],
  "Refrigeration Engineer": ["refrigerat", "air conditioning", "hvac"],
  "Gate Engineer": ["gate", "door", "shutter", "barrier"],
};

const SECTOR_TERMS: Record<string, string[]> = {
  "automotive-recruitment": ["vehicle", "mot", "hgv"],
  "vehicle-technician-recruitment": ["vehicle", "mot"],
  "hgv-recruitment": ["hgv"],
  "lift-engineer-recruitment": ["lift"],
  "fire-security-recruitment": ["fire", "security"],
  "refrigeration-recruitment": ["refrigerat", "air conditioning", "hvac"],
  "gate-door-recruitment": ["gate", "door", "shutter", "barrier"],
};

function textOf(job: Pick<JobListing, "title" | "sector" | "location" | "region">) {
  return `${job.title} ${job.sector} ${job.location} ${job.region}`.toLowerCase();
}

function matchesTerms(job: Pick<JobListing, "title" | "sector" | "location" | "region">, terms: string[]) {
  const text = textOf(job);
  return terms.some((term) => text.includes(term));
}

/** A page includes a vacancy based in its named area, including a town inside that county. A town page does not absorb another town. */
export function vacancyIsInArea(
  page: { location: string },
  job: { location: string; region?: string }
) {
  const place = page.location.toLowerCase();
  const workplace = job.location.toLowerCase();
  if (workplace.includes(place)) return true;
  const jobRegion = (job.region ?? "").toLowerCase();
  return jobRegion === place || jobRegion.includes(place);
}

/** A multi-town or regional advert is not labelled as a single workplace. */
export function vacancyGroup(
  page: { location: string },
  job: { location: string; region?: string }
): "workplace" | "regional" | "nearby" {
  const label = job.location.toLowerCase();
  const severalPlaces = /,|\band\b|corridor/.test(label);
  if (vacancyIsInArea(page, job) && !severalPlaces) return "workplace";
  if (severalPlaces || /england|wales|scotland|midlands|yorkshire|corridor|region|surrounding/.test(label)) {
    return "regional";
  }
  return "nearby";
}

export function jobsForLocationPage(
  page: { role: string; location: string; region: string },
  jobs: JobListing[]
) {
  const terms = ROLE_TERMS[page.role] ?? [];
  const place = page.location.toLowerCase();
  const region = page.region.toLowerCase().replace(/^the /, "");
  const regionIsUseful = region !== "" && region !== "uk" && region !== place;

  return jobs.filter((job) => {
    if (!matchesTerms(job, terms)) return false;
    const location = job.location.toLowerCase();
    const jobRegion = job.region.toLowerCase();
    return (
      location.includes(place) ||
      jobRegion.includes(place) ||
      (regionIsUseful && (location.includes(region) || jobRegion.includes(region)))
    );
  });
}

export function jobsForRecruitmentPage(slug: string, jobs: JobListing[]) {
  const terms = SECTOR_TERMS[slug] ?? [];
  if (slug === "vehicle-technician-recruitment") {
    return jobs.filter((job) => matchesTerms(job, terms) && !textOf(job).includes("hgv"));
  }
  if (slug === "automotive-recruitment") {
    return jobs.filter((job) => matchesTerms(job, ["vehicle", "mot", "hgv"]));
  }
  return jobs.filter((job) => matchesTerms(job, terms));
}
