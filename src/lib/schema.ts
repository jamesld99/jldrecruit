import { faqs, siteConfig } from "./constants";
import { jobAdvertIsComplete, type JobListing } from "./jobs";
import { closingDateHasPassed, londonValidThrough } from "./vacancies";

type ParsedSalary =
  | { kind: "range"; minValue: number; maxValue: number }
  | { kind: "single"; value: number }
  | { kind: "min"; value: number }
  | { kind: "max"; value: number };

/** An outward postcode only. A full postcode, street or inward code is rejected. */
export function outwardPostcode(value: string | undefined) {
  if (!value) return undefined;
  const compact = value.toUpperCase().replace(/\s+/g, "");
  if (!/^[A-Z]{1,2}\d[A-Z\d]?$/.test(compact)) return undefined;
  return compact;
}

export function parseSalaryRange(salary: string): ParsedSalary | null {
  const minimumMarker = /(?:£\s*\d[\d,]*(?:\.\d+)?\s*\+)|\bfrom\b/i.test(salary);
  const cleaned = salary.replace(/plus overtime/gi, "").replace(/\+/g, "").trim();

  if (/\b(approximately|approx\.?|depending on experience)\b/i.test(cleaned)) {
    return null;
  }

  const matches = cleaned.match(/\d[\d,]*(?:\.\d+)?/g);
  if (!matches || matches.length === 0) {
    return null;
  }

  const values = matches
    .map((match) => Number.parseFloat(match.replace(/,/g, "")))
    .filter((value) => Number.isFinite(value) && value > 0);

  if (values.length === 0 || values.length > 2) {
    return null;
  }

  if (values.length === 1) {
    if (/\bup to\b/i.test(cleaned)) return { kind: "max", value: values[0] };
    if (minimumMarker) return { kind: "min", value: values[0] };
    return { kind: "single", value: values[0] };
  }

  return {
    kind: "range",
    minValue: Math.min(values[0], values[1]),
    maxValue: Math.max(values[0], values[1]),
  };
}

function buildBaseSalarySchema(
  salary: string,
  unitText: "HOUR" | "DAY" | "WEEK" | "MONTH" | "YEAR"
) {
  const parsed = parseSalaryRange(salary);
  if (!parsed) {
    return undefined;
  }

  const value =
    parsed.kind === "single"
      ? { "@type": "QuantitativeValue", value: parsed.value, unitText }
      : parsed.kind === "min"
        ? { "@type": "QuantitativeValue", minValue: parsed.value, unitText }
        : parsed.kind === "max"
          ? { "@type": "QuantitativeValue", maxValue: parsed.value, unitText }
          : {
              "@type": "QuantitativeValue",
              minValue: parsed.minValue,
              maxValue: parsed.maxValue,
              unitText,
            };

  return {
    "@type": "MonetaryAmount",
    currency: "GBP",
    value,
  };
}

export function getOrganizationSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${siteConfig.url}/#organization`,
    name: siteConfig.legalName,
    alternateName: "JLD Recruit",
    url: siteConfig.url,
    logo: {
      "@type": "ImageObject",
      "@id": `${siteConfig.url}/#logo`,
      url: `${siteConfig.url}${siteConfig.logo}`,
      contentUrl: `${siteConfig.url}${siteConfig.logo}`,
      caption: "Official logo of JLD Recruit Ltd",
      width: 405,
      height: 233,
    },
    description: siteConfig.description,
    email: siteConfig.email,
    telephone: `+44${siteConfig.phone.replace(/^0/, "")}`,
    founder: {
      "@type": "Person",
      name: siteConfig.founder,
    },
    identifier: {
      "@type": "PropertyValue",
      propertyID: "UK Companies House",
      value: siteConfig.companiesHouseNumber,
    },
    sameAs: [
      siteConfig.companiesHouseUrl,
      siteConfig.linkedIn,
      siteConfig.facebook,
      siteConfig.instagram,
      ...(siteConfig.googleReviewsUrl ? [siteConfig.googleReviewsUrl] : []),
    ],
    areaServed: [
      { "@type": "Country", name: "United Kingdom" },
      { "@type": "AdministrativeArea", name: "England" },
      { "@type": "AdministrativeArea", name: "Scotland" },
      { "@type": "AdministrativeArea", name: "Wales" },
      { "@type": "AdministrativeArea", name: "Northern Ireland" },
    ],
    makesOffer: [
      "Lift engineer recruitment",
      "Fire and security recruitment",
      "Gate and door recruitment",
      "Refrigeration and HVAC recruitment",
      "Vehicle technician recruitment",
      "HGV technician recruitment",
    ].map((name) => ({
      "@type": "Service",
      name,
      serviceType: "Permanent recruitment",
      areaServed: "United Kingdom",
      provider: { "@id": `${siteConfig.url}/#organization` },
    })),
  };
}

export function getWebSiteSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${siteConfig.url}/#website`,
    name: siteConfig.legalName,
    alternateName: siteConfig.shortName,
    url: siteConfig.url,
    publisher: { "@id": `${siteConfig.url}/#organization` },
  };
}

export function getProfessionalServiceSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "ProfessionalService",
    name: siteConfig.legalName,
    url: siteConfig.url,
    description: siteConfig.description,
    telephone: `+44${siteConfig.phone.replace(/^0/, "")}`,
    email: siteConfig.email,
    areaServed: [
      { "@type": "Country", name: "United Kingdom" },
      { "@type": "AdministrativeArea", name: "England" },
      { "@type": "AdministrativeArea", name: "Scotland" },
      { "@type": "AdministrativeArea", name: "Wales" },
      { "@type": "AdministrativeArea", name: "Northern Ireland" },
    ],
    serviceType: [
      "Permanent recruitment",
      "Fixed-fee recruitment",
      "Exclusive recruitment",
      "Retained recruitment",
      "Lift engineer recruitment",
      "Lift recruitment agency",
      "Fire and security recruitment",
      "Gate engineer recruitment",
      "Automatic door engineer recruitment",
      "Industrial door engineer recruitment",
      "Refrigeration engineer recruitment",
      "HVAC recruitment",
      "Automotive recruitment",
      "Vehicle technician recruitment",
      "HGV technician recruitment",
      "UK-wide engineering recruitment",
      "Headhunting",
      "Candidate sourcing",
    ],
    sameAs: [
      siteConfig.companiesHouseUrl,
      siteConfig.linkedIn,
      siteConfig.facebook,
      siteConfig.instagram,
      ...(siteConfig.googleReviewsUrl ? [siteConfig.googleReviewsUrl] : []),
    ],
  };
}

export function getLocalBusinessSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "@id": `${siteConfig.url}/#localbusiness`,
    name: siteConfig.legalName,
    url: siteConfig.url,
    description: siteConfig.description,
    telephone: `+44${siteConfig.phone.replace(/^0/, "")}`,
    email: siteConfig.email,
    areaServed: [
      { "@type": "Country", name: "United Kingdom" },
      { "@type": "AdministrativeArea", name: "England" },
      { "@type": "AdministrativeArea", name: "Scotland" },
      { "@type": "AdministrativeArea", name: "Wales" },
      { "@type": "AdministrativeArea", name: "Northern Ireland" },
    ],
    sameAs: [
      siteConfig.companiesHouseUrl,
      siteConfig.linkedIn,
      siteConfig.facebook,
      siteConfig.instagram,
      ...(siteConfig.googleReviewsUrl ? [siteConfig.googleReviewsUrl] : []),
    ],
  };
}

export function getFaqSchema(items = faqs) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

export function getBreadcrumbSchema(
  items: { name: string; url: string }[]
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: `${siteConfig.url}${item.url}`,
    })),
  };
}

export function getWebPageSchema(
  title: string,
  description: string,
  url: string
) {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: title,
    description,
    url: `${siteConfig.url}${url}`,
    isPartOf: { "@id": `${siteConfig.url}/#website` },
    about: { "@id": `${siteConfig.url}/#organization` },
  };
}

const SALARY_UNIT = {
  hour: "HOUR",
  day: "DAY",
  week: "WEEK",
  month: "MONTH",
  year: "YEAR",
} as const;

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function htmlList(heading: string, items: string[]) {
  if (items.length === 0) return "";
  return `<h2>${escapeHtml(heading)}</h2><ul>${items
    .map((item) => `<li>${escapeHtml(item)}</li>`)
    .join("")}</ul>`;
}

function jobPostingDescription(job: JobListing) {
  const contract = [job.workPattern, job.type].filter(Boolean).join(", ");
  return [
    `<p>${escapeHtml(job.summary)}</p>`,
    ...job.overview.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`),
    contract ? `<p>${escapeHtml(contract)}</p>` : "",
    job.workingHours ? `<p>Working hours: ${escapeHtml(job.workingHours)}</p>` : "",
    htmlList("Key Responsibilities", job.responsibilities),
    htmlList("Requirements", job.requirements),
    htmlList("Desirable", job.desirable),
    htmlList("Benefits", job.benefits),
  ]
    .filter(Boolean)
    .join("");
}

function verifiedEmploymentType(job: JobListing) {
  const text = `${job.workPattern} ${job.workingHours}`;
  if (/\bfull[-\s]?time\b/i.test(text)) return "FULL_TIME";
  if (/\bpart[-\s]?time\b/i.test(text)) return "PART_TIME";
  return undefined;
}

function hiringOrganization(job: JobListing) {
  if (job.employerConfidential) {
    return {
      "@type": "Organization",
      name: "confidential",
    };
  }

  return {
    "@type": "Organization",
    name: siteConfig.legalName,
    sameAs: siteConfig.url,
    logo: `${siteConfig.url}${siteConfig.logo}`,
  };
}

function postalPlace(address: Record<string, string>) {
  return {
    "@type": "Place" as const,
    address: {
      "@type": "PostalAddress" as const,
      ...address,
      addressCountry: "GB",
    },
  };
}

/** The public advert keeps its coverage label. Schema uses a town, a region, or the named towns. */
function jobPlaces(job: JobListing) {
  const label = job.location.trim();
  const lower = label.toLowerCase();
  const withRegion = (address: Record<string, string>) => {
    if (job.region) address.addressRegion = job.region;
    return postalPlace(address);
  };

  if (lower === "liverpool, manchester and stoke-on-trent region") {
    return [
      { addressLocality: "Liverpool", addressRegion: "Merseyside" },
      { addressLocality: "Manchester", addressRegion: "Greater Manchester" },
      { addressLocality: "Stoke-on-Trent", addressRegion: "Staffordshire" },
    ].map((address) => postalPlace(address));
  }

  if (
    lower === "midlands and m6 corridor" ||
    lower === "north wales and north west england" ||
    lower === "north west england"
  ) {
    return postalPlace({ addressRegion: label });
  }

  const surrounding = /^(.*) and surrounding areas?$/i.exec(label);
  const area = /^(.*) area$/i.exec(label);
  return withRegion({
    addressLocality: (surrounding?.[1] || area?.[1] || label).trim(),
  });
}

export function getJobPostingSchema(job: JobListing) {
  if (
    job.status !== "open" ||
    !job.postedDate ||
    !jobAdvertIsComplete(job) ||
    closingDateHasPassed(job.closingDate)
  ) {
    return null;
  }

  const salaryUnit = job.payFrequency ? SALARY_UNIT[job.payFrequency] : undefined;
  const baseSalary =
    job.salary && salaryUnit ? buildBaseSalarySchema(job.salary, salaryUnit) : undefined;
  const employmentType = verifiedEmploymentType(job);
  const validThrough = job.closingDate ? londonValidThrough(job.closingDate) : undefined;

  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.title,
    description: jobPostingDescription(job),
    datePosted: job.postedDate,
    ...(validThrough ? { validThrough } : {}),
    ...(employmentType ? { employmentType } : {}),
    directApply: true,
    identifier: {
      "@type": "PropertyValue",
      name: job.employerConfidential ? "confidential" : siteConfig.legalName,
      value: job.id,
    },
    hiringOrganization: hiringOrganization(job),
    jobLocation: jobPlaces(job),
    ...(baseSalary ? { baseSalary } : {}),
    url: `${siteConfig.url}/jobs/${job.slug}`,
  };
}

export function getGoogleReviewsSchema(data: {
  rating: number;
  totalReviews: number;
  reviews: {
    authorName: string;
    rating: number;
    text: string;
    publishedAt: string;
  }[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "@id": `${siteConfig.url}/#localbusiness`,
    name: siteConfig.legalName,
    url: siteConfig.url,
    aggregateRating: {
      "@type": "AggregateRating",
      ratingValue: data.rating,
      reviewCount: data.totalReviews,
      bestRating: 5,
      worstRating: 1,
    },
    review: data.reviews.map((review) => ({
      "@type": "Review",
      author: {
        "@type": "Person",
        name: review.authorName,
      },
      datePublished: review.publishedAt,
      reviewRating: {
        "@type": "Rating",
        ratingValue: review.rating,
        bestRating: 5,
        worstRating: 1,
      },
      reviewBody: review.text,
    })),
  };
}

export function getJobListSchema(jobList: JobListing[]) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Current Jobs at JLD Recruit Ltd",
    itemListElement: jobList.filter(jobAdvertIsComplete).map((job, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url: `${siteConfig.url}/jobs/${job.slug}`,
      name: `${job.title} — ${job.location}`,
    })),
  };
}
