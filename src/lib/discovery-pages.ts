import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { getPublishedInsightArticles } from "@/lib/insights";
import { locationPages } from "@/lib/location-pages";
import { recruitmentPages, type SeoPageContent } from "@/lib/recruitment-pages";

const ordinaryPages = [
  ["/", "src/app/page.tsx"],
  ["/employers", "src/app/employers/page.tsx"],
  ["/job-seekers", "src/app/job-seekers/page.tsx"],
  ["/contact", "src/app/contact/page.tsx"],
  ["/jobs", "src/app/jobs/page.tsx"],
  ["/company-information", "src/app/company-information/page.tsx"],
  ["/uk-coverage", "src/app/uk-coverage/page.tsx"],
  ["/sectors", "src/app/sectors/page.tsx"],
  ["/about", "src/app/about/page.tsx"],
  ["/how-it-works", "src/app/how-it-works/page.tsx"],
  ["/insights", "src/app/insights/page.tsx"],
  ["/privacy-policy", "src/app/privacy-policy/page.tsx"],
  ["/terms-of-use", "src/app/terms-of-use/page.tsx"],
  ["/services/permanent-recruitment", "src/app/services/permanent-recruitment/page.tsx"],
] as const;

function source(relative: string) {
  return readFileSync(new URL(`../../${relative}`, import.meta.url), "utf8");
}

export function hashDiscoveryParts(parts: string[]) {
  return createHash("sha256").update(parts.join("\n")).digest("hex");
}

/** Shared chrome is part of every page, so a footer or layout change is visible. */
export function sharedDiscoveryChrome() {
  return hashDiscoveryParts([
    source("src/components/Footer.tsx"),
    source("src/components/Header.tsx"),
    source("src/app/layout.tsx"),
  ]);
}

export function recruitmentDiscoveryParts(page: SeoPageContent) {
  return [
    page.metaTitle,
    page.metaDescription,
    page.heroTitle,
    page.heroDescription,
    ...page.overview,
    ...page.faqs.flatMap((item) => [item.question, item.answer]),
    ...page.relatedLinks.flatMap((item) => [item.label, item.href]),
    ...(page.employerPaths ?? []).flatMap((item) => [item.label, item.href]),
    page.vacancyNote ?? "",
  ];
}

export function discoveryPageRecords(chrome = sharedDiscoveryChrome()) {
  const ordinary = ordinaryPages.map(([path, file]) => ({
    path,
    hash: hashDiscoveryParts([chrome, source(file)]),
  }));
  const recruitment = recruitmentPages.map((page) => ({
    path: `/recruitment/${page.slug}`,
    hash: hashDiscoveryParts([chrome, ...recruitmentDiscoveryParts(page)]),
  }));
  const locations = locationPages.map((page) => ({
    path: `/locations/${page.slug}`,
    hash: hashDiscoveryParts([
      chrome,
      page.metaTitle,
      page.metaDescription,
      page.heroTitle,
      page.heroDescription,
      ...page.overview,
      ...page.faqs.flatMap((item) => [item.question, item.answer]),
      ...page.relatedLinks.flatMap((item) => [item.label, item.href]),
    ]),
  }));
  const insights = getPublishedInsightArticles().map((article) => ({
    path: `/insights/${article.slug}`,
    hash: hashDiscoveryParts([
      chrome,
      article.title,
      article.description,
      ...(article.sections ?? []).flatMap((section) => [section.heading, section.body]),
      ...(article.relatedLinks ?? []).flatMap((link) => [link.label, link.href]),
    ]),
  }));
  return [...ordinary, ...recruitment, ...locations, ...insights];
}
