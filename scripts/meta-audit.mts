import { readFileSync } from "node:fs";
import { homepageMetaDescription, siteConfig } from "../src/lib/constants.ts";
import { insightArticles, isInsightPublished } from "../src/lib/insights.ts";
import { locationPages } from "../src/lib/location-pages.ts";
import { recruitmentPages } from "../src/lib/recruitment-pages.ts";
import { getJobPostingSchema } from "../src/lib/schema.ts";
import { servicePages } from "../src/lib/services.ts";
import { getPublishableVacancies, type Vacancy } from "../src/lib/vacancies.ts";

const SUFFIX = " | JLD Recruit Ltd";

function renderedTitle(title: string, absolute = false) {
  if (absolute) return title;
  if (title === siteConfig.name) return `${siteConfig.name} | ${siteConfig.tagline}`;
  return `${title}${SUFFIX}`;
}

type Row = { path: string; title: string; description: string };

const rows: Row[] = [
  {
    path: "/",
    title: renderedTitle("Engineering & Automotive Recruitment UK | JLD Recruit", true),
    description: homepageMetaDescription,
  },
  {
    path: "/employers",
    title: renderedTitle("Employers"),
    description:
      "Hiring permanently across England, Scotland, Wales and Northern Ireland for lift, fire & security, gate & door, refrigeration, automotive and HGV engineers.",
  },
  {
    path: "/job-seekers",
    title: renderedTitle("Job Seekers"),
    description:
      "Permanent lift, fire & security, gate & door, refrigeration, automotive and HGV roles across England, Scotland, Wales and Northern Ireland. Speak with James.",
  },
  {
    path: "/jobs",
    title: renderedTitle("Current Jobs & Vacancies"),
    description:
      "Browse current job vacancies with JLD Recruit Ltd. Lift engineering, fire & security, gate & door, refrigeration, vehicle technician and HGV roles UK-wide.",
  },
  {
    path: "/sectors",
    title: renderedTitle("Sectors"),
    description:
      "JLD Recruit Ltd specialises in lift engineering, fire & security, gate & door, refrigeration and automotive & HGV recruitment across the UK.",
  },
  {
    path: "/about",
    title: renderedTitle("About JLD Recruit Ltd"),
    description:
      "Family-run permanent recruitment across England, Scotland, Wales and Northern Ireland for lift, fire & security, gate & door, refrigeration, automotive and HGV.",
  },
  {
    path: "/insights",
    title: renderedTitle("Recruitment Insights"),
    description:
      "Salary guides and hiring notes for lift engineering, fire and security, gates and doors, refrigeration, vehicle technicians and HGV technicians.",
  },
  {
    path: "/uk-coverage",
    title: renderedTitle("UK Coverage"),
    description:
      "Recruitment across England, Scotland, Wales and Northern Ireland for lift, fire & security, gate & door, refrigeration, automotive and HGV businesses.",
  },
  {
    path: "/services/permanent-recruitment",
    title: renderedTitle(servicePages["permanent-recruitment"].metaTitle),
    description: servicePages["permanent-recruitment"].metaDescription,
  },
  {
    path: "/contact",
    title: renderedTitle("Contact"),
    description:
      "Contact JLD Recruit Ltd for UK-wide recruitment support across England, Scotland, Wales and Northern Ireland. Call 07535 961 452 or email james@jldrecruit.co.uk",
  },
  {
    path: "/how-it-works",
    title: renderedTitle("How It Works"),
    description:
      "How JLD Recruit Ltd handles permanent recruitment: agree the vacancy, search, shortlist and place lift, fire & security, automotive and technical staff UK-wide.",
  },
  {
    path: "/privacy-policy",
    title: renderedTitle("Privacy Policy"),
    description:
      "Privacy Policy for JLD Recruit Ltd. Learn how we collect, use and protect your personal data in accordance with UK data protection law.",
  },
  {
    path: "/terms-of-use",
    title: renderedTitle("Terms of Use"),
    description:
      "Terms of Use for the JLD Recruit Ltd website. Read the terms and conditions governing use of our website and recruitment services.",
  },
  {
    path: "/company-information",
    title: renderedTitle("Company Information"),
    description:
      "Company information for JLD Recruit Ltd, company number 17049874, registered in England and Wales.",
  },
];

for (const page of recruitmentPages) {
  rows.push({
    path: `/recruitment/${page.slug}`,
    title: renderedTitle(page.metaTitle, page.absoluteTitle),
    description: page.metaDescription,
  });
}
for (const page of locationPages) {
  rows.push({
    path: `/locations/${page.slug}`,
    title: renderedTitle(page.metaTitle),
    description: page.metaDescription,
  });
}
for (const article of insightArticles.filter((article) => isInsightPublished(article))) {
  rows.push({
    path: `/insights/${article.slug}`,
    title: renderedTitle(article.metaTitle ?? article.title),
    description: article.description,
  });
}

const vacancies = getPublishableVacancies();
for (const vacancy of vacancies) {
  rows.push({
    path: `/jobs/${vacancy.slug}`,
    title: renderedTitle(vacancy.seoTitle),
    description: vacancy.metaDescription,
  });
}

const sourceChecks: [string, string][] = [
  ["src/app/page.tsx", "homepageMetaDescription"],
  ["src/app/employers/page.tsx", rows.find((row) => row.path === "/employers")!.description],
  ["src/app/job-seekers/page.tsx", rows.find((row) => row.path === "/job-seekers")!.description],
  ["src/app/about/page.tsx", rows.find((row) => row.path === "/about")!.description],
  ["src/app/uk-coverage/page.tsx", rows.find((row) => row.path === "/uk-coverage")!.description],
  ["src/app/contact/page.tsx", rows.find((row) => row.path === "/contact")!.description],
  ["src/app/how-it-works/page.tsx", rows.find((row) => row.path === "/how-it-works")!.description],
  ["src/app/jobs/page.tsx", rows.find((row) => row.path === "/jobs")!.description],
  ["src/app/sectors/page.tsx", rows.find((row) => row.path === "/sectors")!.description],
  ["src/app/insights/page.tsx", rows.find((row) => row.path === "/insights")!.description],
  ["src/app/privacy-policy/page.tsx", rows.find((row) => row.path === "/privacy-policy")!.description],
  ["src/app/terms-of-use/page.tsx", rows.find((row) => row.path === "/terms-of-use")!.description],
  ["src/app/company-information/page.tsx", rows.find((row) => row.path === "/company-information")!.description],
];

export function publishedMetadataPaths() {
  return rows.map((row) => row.path);
}

export function assertPublishedMetadata() {
  const problems: string[] = [];
  const published = new Set(rows.map((row) => row.path));
  const approvedSitemapPaths = JSON.parse(
    readFileSync(new URL("./approved-sitemap-paths.json", import.meta.url), "utf8")
  ) as string[];
  if (!Array.isArray(approvedSitemapPaths) || approvedSitemapPaths.length !== 96) {
    problems.push("The approved sitemap list is not the current 96 URLs");
  }
  for (const path of approvedSitemapPaths) {
    if (!published.has(path)) problems.push(`Approved sitemap URL is no longer published: ${path}`);
  }
  const titles = new Map<string, string[]>();
  const descriptions = new Map<string, string[]>();
  for (const row of rows) {
    titles.set(row.title, [...(titles.get(row.title) ?? []), row.path]);
    descriptions.set(row.description, [...(descriptions.get(row.description) ?? []), row.path]);
    if (row.title.length >= 70) problems.push(`${row.path} title is ${row.title.length} characters`);
    if (row.description.length < 25 || row.description.length > 160) {
      problems.push(`${row.path} description is ${row.description.length} characters`);
    }
  }
  for (const [title, paths] of titles) {
    if (paths.length > 1) problems.push(`Duplicate title on ${paths.join(", ")}: ${title}`);
  }
  for (const [description, paths] of descriptions) {
    if (paths.length > 1) problems.push(`Duplicate description on ${paths.join(", ")}`);
  }
  for (const [file, expected] of sourceChecks) {
    if (!readFileSync(file, "utf8").includes(expected)) problems.push(`${file} does not contain its audited description`);
  }
  const lift = recruitmentPages.find((page) => page.slug === "lift-engineer-recruitment");
  if (
    lift?.metaTitle !== "Lift Engineer Recruitment Agency UK | JLD Recruit" ||
    lift.absoluteTitle !== true ||
    lift.metaDescription !==
      "Lift engineer recruitment agency for service, repair, installation and modernisation roles. NVQ Level 3 and Level 4 lift engineers UK-wide."
  ) {
    problems.push("The accepted lift recruitment metadata changed");
  }
  if (homepageMetaDescription.length < 140 || homepageMetaDescription.length > 160) {
    problems.push("Homepage meta description is outside the preferred 140–160 range");
  }
  if (problems.length > 0) throw new Error(problems.join("\n"));
}

function asJob(vacancy: Vacancy) {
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
    status: vacancy.status,
    seoTitle: vacancy.seoTitle,
    metaDescription: vacancy.metaDescription,
    applicationEmail: siteConfig.email,
  };
}

if (process.argv[1]?.includes("meta-audit")) {
  assertPublishedMetadata();
}

if (process.argv[1]?.includes("meta-audit")) for (const vacancy of vacancies) {
  if (vacancy.status !== "open") continue;
  const schema = getJobPostingSchema(asJob(vacancy));
  if (!schema) {
    console.log("NO SCHEMA", vacancy.slug);
    continue;
  }
  const locations = Array.isArray(schema.jobLocation) ? schema.jobLocation : [schema.jobLocation];
  const missingRegion = locations.some((place) => {
    const address = (place as { address?: { addressRegion?: string } }).address;
    return !address?.addressRegion;
  });
  if (missingRegion || !schema.baseSalary) {
    console.log(
      "JOB",
      vacancy.slug,
      missingRegion ? "NO_REGION" : "",
      schema.baseSalary ? "" : "NO_SALARY",
      "|",
      vacancy.location,
      "|",
      vacancy.region ?? "",
      "|",
      vacancy.salary ?? "",
      "|",
      vacancy.payFrequency ?? ""
    );
  }
}
